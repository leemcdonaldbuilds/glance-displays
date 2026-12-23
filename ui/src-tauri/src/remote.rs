//! A small web page and API on the home network, so a phone, a Stream Deck or Home Assistant
//! can switch scenes and monitor inputs. Every request needs the key.
//!
//!   GET  /                      the phone page (reads the key from the part of the link after #)
//!   GET  /api/state             scenes and screens
//!   POST /api/scene             {"scene": id or name}
//!   POST /api/input             {"display": id or name, "input": code, label or what is plugged in}
//!   POST /api/power             {"display": id or name, "on": false}
//!   POST /api/sound             {"id": output, "use": true} or {"id", "volume": 0 to 1} or {"id", "muted"}
//!
//! For the machine page of another Glance. The window answers these, because it owns the setup:
//!
//!   GET  /api/config            the setup, each part with a mark of what it says now
//!   POST /api/config            {"changes": [{what, id, rev, value}]}. `rev` is the mark the part
//!                               had when it was read. If it has changed since, nothing is changed
//!                               and the answer is 409 with the parts that clash.
//!
//! For the phone page, which only holds this computer's key:
//!
//!   GET  /api/peers             the linked computers, by id and name. Never their links or keys
//!   GET  /api/art/<scene id>    the scene's picture, made small for a phone
//!   ...  /api/peer/<id>/<what>  passes state, scene, input, power, sound or art on to one of them.
//!                               Never config, and never further than one computer.
//!
//! Two more, for another computer running Glance. Neither needs the key, because their job is
//! to hand it over safely:
//!
//!   POST /api/pair/start        {"name": who is asking}. This computer shows a six-digit PIN.
//!   POST /api/pair/finish       {"pin", "name", "key"?}. With the right PIN the answer holds
//!                               this computer's key. Five wrong tries, or two minutes, and the
//!                               PIN is thrown away.
//!
//! And on UDP port 7421 Glance answers "is anyone there?" from the same network with its name,
//! which is how computers find each other. It never puts the key in that answer.
//!
//! The key goes in an "Authorization: Bearer <key>" header, or as ?key= for tools that can
//! only open a link. Scene, input and power also work as GET with ?scene= / ?display=&input= etc.

/// A scene's picture as a small JPEG.
#[derive(Deserialize)]
pub struct SceneArt {
    scene: String,
    bytes: Vec<u8>,
}

use serde::{Deserialize, Serialize};
use std::collections::hash_map::RandomState;
use std::collections::HashMap;
use std::hash::{BuildHasher, Hasher};
use std::io::Read;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

pub const PORT: u16 = 7420;

pub struct Remote {
    /// What the main window last said about scenes and screens, as JSON.
    pub state: Mutex<String>,
    pub key: Mutex<String>,
    pub on: Mutex<bool>,
    /// A PIN that is waiting to be typed on another computer.
    pub pair: Mutex<Option<Pairing>>,
    /// Made new each time Glance starts. Lets a computer ignore its own answer when it searches.
    pub id: String,
    /// Linked computers, as the window last gave them. The links hold keys and stay in here.
    pub peers: Mutex<Vec<Linked>>,
    /// Questions the window has been asked and not answered yet.
    asked: Mutex<HashMap<u64, mpsc::Sender<Answer>>>,
    next: AtomicU64,
    /// Scene pictures, phone sized, by scene.
    art: Mutex<Vec<SceneArt>>,
}

#[derive(Deserialize, Clone)]
pub struct Linked {
    pub id: String,
    pub name: String,
    pub link: String,
}

/// What to send back over the network: a status code and some JSON or plain words.
pub struct Answer {
    code: u16,
    body: String,
}

impl Default for Remote {
    fn default() -> Self {
        Remote { state: Mutex::default(), key: Mutex::default(), on: Mutex::default(), pair: Mutex::default(), id: format!("{:016x}", RandomState::new().build_hasher().finish()), peers: Mutex::default(), art: Mutex::default(), asked: Mutex::default(), next: AtomicU64::new(1) }
    }
}

pub struct Pairing {
    pin: String,
    tries: u8,
    started: std::time::Instant,
    /// The address that asked, so only it can finish.
    from: std::net::IpAddr,
}

pub const FIND_PORT: u16 = 7421;
pub const FIND_ASK: &[u8] = b"glance-find/1";

/// The name this computer goes by, from what the window last published.
pub fn my_name(r: &Remote) -> String {
    serde_json::from_str::<serde_json::Value>(&r.state.lock().unwrap()).ok().and_then(|v| v.get("name").and_then(|n| n.as_str().map(str::to_string))).unwrap_or_else(|| "A computer".into())
}

/// This computer's own key, while the remote is on.
pub fn my_key(r: &Remote) -> Option<String> {
    r.on.lock().unwrap().then(|| r.key.lock().unwrap().clone())
}

fn home(ip: std::net::IpAddr) -> bool {
    matches!(ip, std::net::IpAddr::V4(v) if v.is_private() || v.is_loopback() || v.is_link_local())
}

fn new_pin() -> String {
    format!("{:06}", RandomState::new().build_hasher().finish() % 1_000_000)
}

/// The socket on port 7421 that answers searches. A search is sent from it too, so the answers
/// come back to 7421, the port a firewall has been told to let in. Sent from any other port, the
/// answers are dropped by a firewall such as firewalld: it cannot tell they answer a question
/// that went to everyone on the network.
pub static FIND_SOCK: std::sync::OnceLock<std::net::UdpSocket> = std::sync::OnceLock::new();
/// Answers heard on that socket, with where each came from, while a search is under way.
/// `None` when nobody is searching.
pub static HEARD: Mutex<Option<Vec<(Vec<u8>, std::net::SocketAddr)>>> = Mutex::new(None);

/// Answer other computers that are looking for Glance on this network, and collect the answers
/// to this computer's own searches.
fn listen_for_searches(app: AppHandle) {
    std::thread::spawn(move || {
        let Ok(sock) = std::net::UdpSocket::bind(("0.0.0.0", FIND_PORT)) else {
            eprintln!("remote: port {FIND_PORT} is in use, other computers cannot find this one");
            return;
        };
        if let Ok(shared) = sock.try_clone() {
            let _ = FIND_SOCK.set(shared);
        }
        let mut buf = [0u8; 512];
        loop {
            let Ok((n, from)) = sock.recv_from(&mut buf) else { continue };
            if !home(from.ip()) {
                continue;
            }
            if &buf[..n] != FIND_ASK {
                if let Some(heard) = HEARD.lock().unwrap().as_mut() {
                    heard.push((buf[..n].to_vec(), from));
                }
                continue;
            }
            let r = app.state::<Remote>();
            if !*r.on.lock().unwrap() {
                continue;
            }
            let answer = serde_json::json!({ "glance": 1, "name": my_name(&r), "port": PORT, "id": r.id });
            let _ = sock.send_to(answer.to_string().as_bytes(), from);
        }
    });
}

#[derive(Serialize, Deserialize, Default)]
struct Saved {
    key: String,
    on: bool,
}

fn file(app: &AppHandle) -> Option<std::path::PathBuf> {
    let dir = app.path().app_config_dir().ok()?;
    std::fs::create_dir_all(&dir).ok()?;
    Some(dir.join("remote.json"))
}

fn new_key() -> String {
    // RandomState is seeded by the operating system's random source.
    (0..2).map(|_| format!("{:016x}", RandomState::new().build_hasher().finish())).collect()
}

fn save(app: &AppHandle, r: &Remote) {
    if let Some(f) = file(app) {
        let s = Saved { key: r.key.lock().unwrap().clone(), on: *r.on.lock().unwrap() };
        let _ = std::fs::write(f, serde_json::to_string(&s).unwrap_or_default());
    }
}

/// This PC's address on the home network. Nothing is sent; this only asks Windows which of its
/// own addresses it would use to reach a typical router. A VPN takes over the default route, so
/// asking about the wider internet would give the VPN's address, which a phone cannot reach.
pub fn lan_ip() -> Option<String> {
    let local = |target: &str| -> Option<std::net::Ipv4Addr> {
        let s = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
        s.connect((target, 9)).ok()?;
        match s.local_addr().ok()?.ip() {
            std::net::IpAddr::V4(ip) => Some(ip),
            _ => None,
        }
    };
    let mut routers: Vec<String> = (0..=255).map(|n| format!("192.168.{n}.1")).collect();
    routers.extend(["10.0.0.1", "10.0.1.1", "10.1.1.1", "172.16.0.1"].map(String::from));
    for r in &routers {
        let Some(ip) = local(r) else { continue };
        let want: std::net::Ipv4Addr = r.parse().ok()?;
        // Only an address on the same network as the router counts as "on the home network".
        if ip.octets()[..3] == want.octets()[..3] {
            return Some(ip.to_string());
        }
    }
    local("192.168.255.255").map(|ip| ip.to_string())
}

#[derive(Serialize)]
pub struct Info {
    on: bool,
    /// The link to open on a phone, key included. `None` while off.
    link: Option<String>,
    address: Option<String>,
}

fn info(r: &Remote) -> Info {
    let on = *r.on.lock().unwrap();
    let address = lan_ip().map(|ip| format!("http://{ip}:{PORT}"));
    Info { on, link: if on { address.as_ref().map(|a| format!("{a}/#{}", r.key.lock().unwrap())) } else { None }, address }
}

#[tauri::command]
pub fn remote_info(r: tauri::State<'_, Remote>) -> Info {
    info(&r)
}

#[tauri::command]
pub fn remote_set(app: AppHandle, r: tauri::State<'_, Remote>, on: bool, new_key_too: bool) -> Info {
    *r.on.lock().unwrap() = on;
    if new_key_too {
        *r.key.lock().unwrap() = new_key();
    }
    save(&app, &r);
    info(&r)
}

#[tauri::command]
pub fn remote_state(r: tauri::State<'_, Remote>, json: String) {
    *r.state.lock().unwrap() = json;
}

/// The window's list of linked computers, so the phone page can reach them through this one.
#[tauri::command]
pub fn remote_peers(r: tauri::State<'_, Remote>, list: Vec<Linked>) {
    *r.peers.lock().unwrap() = list;
}

/// Every scene picture a phone may ask for, already made small by the window. Replaces the last list.
#[tauri::command]
pub fn remote_art(r: tauri::State<'_, Remote>, list: Vec<SceneArt>) {
    *r.art.lock().unwrap() = list;
}

/// The window's answer to a "remote-ask" event.
#[tauri::command]
pub fn remote_answer(r: tauri::State<'_, Remote>, id: u64, code: u16, body: String) {
    answer(&r, id, code, body);
}

fn answer(r: &Remote, id: u64, code: u16, body: String) {
    if let Some(waiting) = r.asked.lock().unwrap().remove(&id) {
        let _ = waiting.send(Answer { code, body });
    }
}

fn same(a: &str, b: &str) -> bool {
    // Compare every byte so the time taken does not leak how much of a guess was right.
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn query(url: &str, name: &str) -> Option<String> {
    let q = url.split_once('?')?.1;
    q.split('&').find_map(|kv| {
        let (k, v) = kv.split_once('=')?;
        (k == name).then(|| {
            let v = v.replace('+', " ");
            let mut out = Vec::new();
            let b = v.as_bytes();
            let mut i = 0;
            while i < b.len() {
                if b[i] == b'%' && i + 2 < b.len() && v.is_char_boundary(i + 1) && v.is_char_boundary(i + 3) {
                    if let Ok(n) = u8::from_str_radix(&v[i + 1..i + 3], 16) {
                        out.push(n);
                        i += 3;
                        continue;
                    }
                }
                out.push(b[i]);
                i += 1;
            }
            String::from_utf8_lossy(&out).into_owned()
        })
    })
}

fn reply(req: tiny_http::Request, code: u16, kind: &str, body: &str) {
    let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], kind.as_bytes()).unwrap();
    // A phone must never show an old copy of the page or of what the screens are doing.
    let fresh = tiny_http::Header::from_bytes(&b"Cache-Control"[..], &b"no-store"[..]).unwrap();
    let mark = tiny_http::Header::from_bytes(&b"X-Glance-Page"[..], page_mark().as_bytes()).unwrap();
    let _ = req.respond(tiny_http::Response::from_string(body).with_status_code(code).with_header(header).with_header(fresh).with_header(mark));
}

/// The part of a source file from the first mark up to the next one after it, both included.
fn part<'a>(text: &'a str, from: &str, to: &str) -> &'a str {
    let Some(at) = text.find(from) else { return "" };
    let rest = &text[at..];
    rest[from.len()..].find(to).map_or("", |n| &rest[..from.len() + n + to.len()])
}

/// The phone page and its mark. Its colours and icons are the app's own, taken from the same files,
/// so the two cannot drift apart. The page calls this computer "the PC", which on a Mac is the wrong word.
fn built() -> &'static (String, String) {
    static PAGE: std::sync::OnceLock<(String, String)> = std::sync::OnceLock::new();
    PAGE.get_or_init(|| {
        let css = include_str!("../../src/styles.css");
        let icons = include_str!("../../src/icons.ts");
        let colours = format!("{}\n{}", part(css, ":root {", "\n}"), part(css, ":root[data-theme=\"light\"] {", "\n}"));
        let shapes = part(icons, "ICON_PATHS: Record<string, string> = {", "\n}").split_once('=').map_or("{}", |(_, o)| o.trim());
        let mut html = include_str!("remote.html").replace("/*COLOURS*/", &colours).replace("{/*ICONS*/}", shapes);
        if cfg!(target_os = "macos") {
            html = html.replace("Glance on the PC", "Glance on the Mac").replace("Cannot reach the PC", "Cannot reach the Mac");
        }
        let mut hash: u32 = 2166136261;
        for b in html.bytes() {
            hash = (hash ^ b as u32).wrapping_mul(16777619);
        }
        let mark = format!("{hash:08x}");
        (html.replace("__PAGE__", &mark), mark)
    })
}

/// A short mark that changes whenever the phone page does. The page carries its own mark and every
/// answer about the screens carries the app's, so a phone still showing an old page loads the new one.
fn page_mark() -> &'static str {
    &built().1
}

fn page() -> &'static str {
    &built().0
}

/// What the network side needs from the rest of Glance. The tests stand in for it.
pub trait Desk: Send + Sync + 'static {
    fn remote(&self) -> &Remote;
    /// Send an event to the window.
    fn tell(&self, event: &str, what: serde_json::Value);
    fn note(&self, line: &str);
    /// Bring the window to the front, so a PIN can be read.
    fn raise(&self);
    /// A name for a screen that is safe to write in the log.
    fn screen(&self, given: &str) -> String;
}

struct AppDesk(AppHandle);

impl Desk for AppDesk {
    fn remote(&self) -> &Remote {
        self.0.state::<Remote>().inner()
    }
    fn tell(&self, event: &str, what: serde_json::Value) {
        let _ = self.0.emit(event, what);
    }
    fn note(&self, line: &str) {
        crate::log(&self.0, line);
    }
    fn raise(&self) {
        crate::show_main(&self.0);
    }
    fn screen(&self, given: &str) -> String {
        crate::screen_for_log(given)
    }
}

/// How long the window gets to answer. It is quick unless it is starting or stuck.
const PATIENCE: Duration = Duration::from_secs(4);
/// The setup of a desk with many scenes is some tens of kilobytes.
const BIG: u64 = 256 * 1024;
/// Requests being worked on at once, past which new slow ones are turned away.
const CROWD: usize = 16;

/// Ask the window something and wait for what it says.
fn ask(desk: &dyn Desk, what: &str, body: serde_json::Value) -> Answer {
    let r = desk.remote();
    let id = r.next.fetch_add(1, Ordering::Relaxed);
    let (tx, rx) = mpsc::channel();
    r.asked.lock().unwrap().insert(id, tx);
    desk.tell("remote-ask", serde_json::json!({ "id": id, "what": what, "body": body }));
    rx.recv_timeout(PATIENCE).unwrap_or_else(|_| {
        r.asked.lock().unwrap().remove(&id);
        Answer { code: 503, body: "Glance is busy there. Try again in a moment".into() }
    })
}

/// Pass a request on to a linked computer. Only what a phone needs, and only one step: the
/// path is built here from a short list, so it cannot name another computer beyond that one.
fn pass_on(r: &Remote, path: &str, post: bool, body: &str) -> Answer {
    let no = |code, why: &str| Answer { code, body: why.into() };
    let Some((id, what)) = path.strip_prefix("/api/peer/").and_then(|p| p.split_once('/')) else { return no(404, "Not found") };
    let target = match (what, post) {
        ("state", false) => "/api/state",
        ("scene", true) => "/api/scene",
        ("input", true) => "/api/input",
        ("power", true) => "/api/power",
        ("sound", true) => "/api/sound",
        ("state" | "scene" | "input" | "power" | "sound", _) => return no(405, "Wrong method"),
        _ => return no(404, "Not found"),
    };
    let Some(p) = r.peers.lock().unwrap().iter().find(|p| p.id == id).cloned() else { return no(404, "That computer is not linked any more") };
    match crate::peers::talk(&p.link, target, post.then_some(body), 3) {
        Ok((code @ 200..=299, body)) => Answer { code, body },
        Ok((404, _)) => no(502, &format!("Update Glance on {}", p.name)),
        // Its own 401 must not look like this computer refusing the phone's key.
        Ok(other) => no(502, &crate::peers::good(other).err().unwrap_or_default()),
        Err(e) => no(502, &e),
    }
}

/// Counts a slow request for as long as it runs.
struct Turn(Arc<AtomicUsize>);
impl Turn {
    fn take(n: &Arc<AtomicUsize>) -> Option<Turn> {
        let turn = Turn(n.clone());
        (n.fetch_add(1, Ordering::SeqCst) < CROWD).then_some(turn)
    }
}
impl Drop for Turn {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

/// The scene a picture request is for. Ids are plain letters, digits and dashes, so anything else
/// is refused here and never becomes part of a request to another computer.
fn scene_id(id: &str) -> Option<&str> {
    (!id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')).then_some(id)
}

/// Send a scene's picture. It goes out as a JPEG and nothing else, whoever it came from.
fn picture(req: tiny_http::Request, bytes: Option<Vec<u8>>) {
    let Some(bytes) = bytes.filter(|b| b.starts_with(&[0xff, 0xd8, 0xff])) else { return reply(req, 404, "text/plain", "No picture") };
    let mut res = tiny_http::Response::from_data(bytes);
    // Not kept by the browser: the picture can be the owner's own, and the phone page holds it while it is open.
    for (k, v) in [("Content-Type", "image/jpeg"), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")] {
        res.add_header(tiny_http::Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap());
    }
    let _ = req.respond(res);
}

/// The body, or nothing if it is longer than allowed.
fn read(req: &mut tiny_http::Request, limit: u64) -> Option<String> {
    let mut body = String::new();
    req.as_reader().take(limit + 1).read_to_string(&mut body).ok()?;
    (body.len() as u64 <= limit).then_some(body)
}

/// Things that wait for the window or for another computer. Each gets its own thread, so a
/// computer that is asleep does not hold up everybody else. The key has been checked by now.
fn slow(mut req: tiny_http::Request, desk: &dyn Desk, path: &str, who: &str) {
    let r = desk.remote();
    let post = *req.method() == tiny_http::Method::Post;
    if !post && *req.method() != tiny_http::Method::Get {
        return reply(req, 405, "text/plain", "Wrong method");
    }
    // A linked computer's scene picture, fetched with this computer's key for it.
    if let Some((id, scene)) = path.strip_prefix("/api/peer/").and_then(|p| p.split_once("/art/")) {
        if post {
            return reply(req, 405, "text/plain", "Wrong method");
        }
        let link = r.peers.lock().unwrap().iter().find(|p| p.id == id).map(|p| p.link.clone());
        let bytes = link.zip(scene_id(scene)).map(|(link, scene)| crate::peers::picture(&link, scene));
        return match bytes {
            Some(Err(why)) => reply(req, 502, "text/plain", &why),
            Some(Ok(bytes)) => picture(req, bytes),
            None => reply(req, 404, "text/plain", "Not found"),
        };
    }
    let Some(body) = read(&mut req, if path == "/api/config" { BIG } else { 4096 }) else { return reply(req, 413, "text/plain", "That is too much at once") };
    let a = if path != "/api/config" {
        if post {
            desk.note(&format!("passing on a request from {who} to a linked computer"));
        }
        pass_on(r, path, post, &body)
    } else if post {
        match serde_json::from_str::<serde_json::Value>(&body).ok().filter(|v| v.get("changes").is_some_and(|c| c.is_array())) {
            Some(v) => {
                let a = ask(desk, "change", v["changes"].clone());
                desk.note(&format!("{who} asked to change the setup: {}", match a.code { 200 => "done", 409 => "refused, it had changed here since", 503 => "the window did not answer", _ => "refused, not a change Glance can make" }));
                a
            }
            None => Answer { code: 400, body: "Missing a value".into() },
        }
    } else {
        ask(desk, "config", serde_json::Value::Null)
    };
    let kind = if a.body.starts_with('{') { "application/json" } else { "text/plain; charset=utf-8" };
    reply(req, a.code, kind, &a.body);
}

/// What a sound request asks for, if it makes sense.
fn sound(json: &serde_json::Value) -> Option<serde_json::Value> {
    let id = json.get("id")?.as_str()?;
    if let Some(v) = json.get("volume").and_then(|v| v.as_f64()) {
        return (0.0..=1.0).contains(&v).then(|| serde_json::json!({ "do": "volume", "id": id, "volume": v }));
    }
    if let Some(m) = json.get("muted").and_then(|m| m.as_bool()) {
        return Some(serde_json::json!({ "do": "mute", "id": id, "muted": m }));
    }
    (json.get("use")? == &serde_json::Value::Bool(true)).then(|| serde_json::json!({ "do": "sound", "id": id }))
}

/// Start listening. Runs for the life of the app; while switched off every request is refused.
pub fn start(app: AppHandle) {
    let r = app.state::<Remote>();
    // On unless the user has switched it off; it does nothing without the key.
    let saved: Saved = file(&app).and_then(|f| std::fs::read_to_string(f).ok()).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Saved { key: String::new(), on: true });
    *r.key.lock().unwrap() = if saved.key.len() >= 32 { saved.key } else { new_key() };
    *r.on.lock().unwrap() = saved.on;
    save(&app, &r);
    listen_for_searches(app.clone());

    std::thread::spawn(move || {
        let Ok(server) = tiny_http::Server::http(("0.0.0.0", PORT)) else {
            eprintln!("remote: port {PORT} is in use, remote control is unavailable");
            return;
        };
        serve(server, Arc::new(AppDesk(app)));
    });
}

/// Answer requests until the server is closed.
fn serve(server: tiny_http::Server, desk: Arc<dyn Desk>) {
    let busy = Arc::new(AtomicUsize::new(0));
    for mut req in server.incoming_requests() {
        let r = desk.remote();
        if !*r.on.lock().unwrap() {
            reply(req, 403, "text/plain", "Remote control is switched off in Glance");
            continue;
        }
        let url = req.url().to_string();
        let path = url.split('?').next().unwrap_or("/").to_string();
        if path == "/" && *req.method() == tiny_http::Method::Get {
            reply(req, 200, "text/html; charset=utf-8", page());
            continue;
        }
        let from = req.remote_addr().map(|a| a.ip());
        if path.starts_with("/api/pair/") {
            let mut body = String::new();
            let _ = req.as_reader().take(4096).read_to_string(&mut body);
            let json: serde_json::Value = serde_json::from_str(&body).unwrap_or(serde_json::Value::Null);
            let text = |name: &str| json.get(name).and_then(|v| v.as_str()).unwrap_or_default().chars().filter(|c| !c.is_control()).take(80).collect::<String>();
            let Some(from) = from.filter(|ip| home(*ip)) else {
                reply(req, 403, "text/plain", "Pairing only works on the home network");
                continue;
            };
            if *req.method() != tiny_http::Method::Post {
                reply(req, 405, "text/plain", "Use POST");
                continue;
            }
            let mut pair = r.pair.lock().unwrap();
            if path == "/api/pair/start" {
                // One at a time, and not in a flurry: each one puts a PIN on this screen.
                if pair.as_ref().is_some_and(|p| p.started.elapsed().as_secs() < 5) {
                    drop(pair);
                    reply(req, 429, "text/plain", "Wait a few seconds and try again");
                    continue;
                }
                let pin = new_pin();
                let asker = text("name");
                *pair = Some(Pairing { pin: pin.clone(), tries: 0, started: std::time::Instant::now(), from });
                drop(pair);
                desk.raise();
                desk.tell("pair-pin", serde_json::json!({ "pin": pin, "from": if asker.is_empty() { "Another computer".to_string() } else { asker } }));
                reply(req, 200, "application/json", &serde_json::json!({ "ok": true, "name": my_name(&r) }).to_string());
                continue;
            }
            if path == "/api/pair/finish" {
                let live = pair.as_ref().is_some_and(|p| p.started.elapsed().as_secs() < 120 && p.tries < 5 && p.from == from);
                if !live {
                    *pair = None;
                    drop(pair);
                    desk.tell("pair-pin", serde_json::Value::Null);
                    reply(req, 410, "text/plain", "That PIN has run out. Start again");
                    continue;
                }
                let right = same(&text("pin"), &pair.as_ref().unwrap().pin);
                if !right {
                    pair.as_mut().unwrap().tries += 1;
                    drop(pair);
                    reply(req, 401, "text/plain", "Wrong PIN");
                    continue;
                }
                *pair = None;
                drop(pair);
                // The other computer may hand over its own key in the same breath, so one PIN
                // links both ways. Its address is taken from the connection, never from what it says.
                let theirs = text("key");
                let link = (theirs.len() >= 32 && theirs.chars().all(|c| c.is_ascii_hexdigit())).then(|| format!("http://{from}:{PORT}/#{theirs}"));
                desk.tell("peer-paired", serde_json::json!({ "name": text("name"), "link": link }));
                reply(req, 200, "application/json", &serde_json::json!({ "key": *r.key.lock().unwrap(), "name": my_name(&r) }).to_string());
                continue;
            }
            drop(pair);
            reply(req, 404, "text/plain", "Not found");
            continue;
        }
        let given = req
            .headers()
            .iter()
            .find(|h| h.field.equiv("Authorization"))
            .and_then(|h| h.value.as_str().strip_prefix("Bearer ").map(str::to_string))
            .or_else(|| query(&url, "key"))
            .unwrap_or_default();
        if !same(&given, &r.key.lock().unwrap()) {
            reply(req, 401, "text/plain", "Wrong or missing key");
            continue;
        }
        let who = from.map(|ip| ip.to_string()).unwrap_or_else(|| "an unknown address".into());
        if path == "/api/config" || path.starts_with("/api/peer/") {
            let Some(turn) = Turn::take(&busy) else {
                reply(req, 503, "text/plain", "Glance is busy. Try again in a moment");
                continue;
            };
            let desk = desk.clone();
            std::thread::spawn(move || {
                let _turn = turn;
                slow(req, &*desk, &path, &who);
            });
            continue;
        }
        let post = *req.method() == tiny_http::Method::Post;
        if let Some(scene) = path.strip_prefix("/api/art/") {
            if post {
                reply(req, 405, "text/plain", "Wrong method");
                continue;
            }
            let bytes = r.art.lock().unwrap().iter().find(|a| a.scene == scene).map(|a| a.bytes.clone());
            picture(req, bytes);
            continue;
        }
        let mut body = String::new();
        let _ = req.as_reader().take(4096).read_to_string(&mut body);
        let json: serde_json::Value = serde_json::from_str(&body).unwrap_or(serde_json::Value::Null);
        let arg = |name: &str| json.get(name).and_then(|v| v.as_str().map(str::to_string)).or_else(|| query(&url, name));
        let action = match path.as_str() {
            "/api/state" => {
                let state = r.state.lock().unwrap().clone();
                reply(req, 200, "application/json", if state.is_empty() { "{\"scenes\":[],\"displays\":[]}" } else { &state });
                continue;
            }
            "/api/peers" => {
                // Only the phone page asks this, so it is how the window knows a phone has connected.
                desk.tell("phone-seen", serde_json::Value::Null);
                let list: Vec<_> = r.peers.lock().unwrap().iter().map(|p| serde_json::json!({ "id": p.id, "name": p.name })).collect();
                reply(req, 200, "application/json", &serde_json::json!({ "peers": list }).to_string());
                continue;
            }
            "/api/sound" if !post => {
                reply(req, 405, "text/plain", "Use POST");
                continue;
            }
            "/api/sound" => sound(&json),
            // A linked computer saying "something changed here, ask me again".
            "/api/nudge" => Some(serde_json::json!({ "do": "nudge" })),
            "/api/scene" => arg("scene").map(|scene| serde_json::json!({ "do": "start", "scene": scene, "remote": true })),
            "/api/input" => arg("display").zip(arg("input")).map(|(display, code)| serde_json::json!({ "do": "input", "display": display, "code": code, "remote": true })),
            "/api/power" => arg("display").map(|display| {
                let on = json.get("on").and_then(|v| v.as_bool()).unwrap_or_else(|| query(&url, "on").as_deref() == Some("true"));
                serde_json::json!({ "do": "power", "display": display, "on": on })
            }),
            _ => {
                reply(req, 404, "text/plain", "Not found");
                continue;
            }
        };
        match action {
            Some(a) => {
                // The log names a screen and never gives its id, which can hold a serial number.
                let mut shown = a.clone();
                if let Some(given) = a.get("display").and_then(|d| d.as_str()) {
                    shown["display"] = serde_json::json!(desk.screen(given));
                }
                desk.note(&format!("asked over the network by {who}: {shown}"));
                desk.tell("ui-action", a);
                reply(req, 200, "application/json", "{\"ok\":true}");
            }
            None => reply(req, 400, "text/plain", "Missing a value"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};

    const KEY: &str = "0123456789abcdef0123456789abcdef";

    const JPEG: &[u8] = &[0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9];

    /// A pretend rest-of-Glance: remembers what it was told and answers the way the window would.
    struct Fake {
        remote: Remote,
        told: Mutex<Vec<(String, Value)>>,
        notes: Mutex<Vec<String>>,
        /// What the window says when asked. `None` is a window that is stuck.
        says: Option<(u16, &'static str)>,
    }
    impl Desk for Fake {
        fn remote(&self) -> &Remote {
            &self.remote
        }
        fn tell(&self, event: &str, what: Value) {
            if event == "remote-ask" {
                if let Some((code, body)) = self.says {
                    answer(&self.remote, what["id"].as_u64().unwrap(), code, body.into());
                }
            }
            self.told.lock().unwrap().push((event.into(), what));
        }
        fn note(&self, line: &str) {
            self.notes.lock().unwrap().push(line.into());
        }
        fn raise(&self) {}
        fn screen(&self, _: &str) -> String {
            "a screen".into()
        }
    }

    /// A real server on a spare port of this computer only, with the pretend Glance behind it.
    fn open(says: Option<(u16, &'static str)>, peers: Vec<Linked>) -> (String, Arc<Fake>) {
        let remote = Remote::default();
        *remote.key.lock().unwrap() = KEY.into();
        *remote.on.lock().unwrap() = true;
        *remote.state.lock().unwrap() = r#"{"name":"Desk","scenes":[],"displays":[]}"#.into();
        *remote.peers.lock().unwrap() = peers;
        *remote.art.lock().unwrap() = vec![SceneArt { scene: "s1".into(), bytes: JPEG.to_vec() }, SceneArt { scene: "bad".into(), bytes: b"<svg onload=x>".to_vec() }];
        let desk = Arc::new(Fake { remote, told: Mutex::default(), notes: Mutex::default(), says });
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let at = format!("http://{}", server.server_addr().to_ip().unwrap());
        let d = desk.clone();
        std::thread::spawn(move || serve(server, d));
        (at, desk)
    }
    fn call(url: String, key: Option<&str>, body: Option<&str>) -> (u16, String) {
        let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(10))).http_status_as_error(false).build().into();
        let auth = key.map(|k| format!("Bearer {k}")).unwrap_or_default();
        let mut res = match body {
            Some(b) => agent.post(url).header("Authorization", auth).send(b).unwrap(),
            None => agent.get(url).header("Authorization", auth).call().unwrap(),
        };
        (res.status().as_u16(), res.body_mut().read_to_string().unwrap())
    }
    fn linked(at: &str) -> Linked {
        Linked { id: "p1".into(), name: "Mac".into(), link: format!("{at}/#{KEY}") }
    }

    const PATHS: [&str; 15] = ["/api/art/s1", "/api/peer/p1/art/s1", "/api/state", "/api/nudge", "/api/scene", "/api/input", "/api/power", "/api/sound", "/api/config", "/api/peers", "/api/peer/p1/state", "/api/peer/p1/scene", "/api/peer/p1/input", "/api/peer/p1/power", "/api/peer/p1/sound"];

    #[test]
    fn nothing_works_without_the_key() {
        let (far, far_desk) = open(Some((200, "{}")), vec![]);
        let (at, desk) = open(Some((200, "{}")), vec![linked(&far)]);
        for path in PATHS {
            for key in [None, Some("wrong"), Some("0123456789abcdef0123456789abcdee")] {
                assert_eq!(call(format!("{at}{path}"), key, None).0, 401, "GET {path}");
                assert_eq!(call(format!("{at}{path}"), key, Some(r#"{"changes":[],"id":"a","use":true,"scene":"x","display":"x","input":"0F"}"#)).0, 401, "POST {path}");
            }
        }
        assert!(desk.told.lock().unwrap().is_empty());
        assert!(far_desk.told.lock().unwrap().is_empty());
    }

    #[test]
    fn nothing_works_while_switched_off() {
        let (at, desk) = open(Some((200, "{}")), vec![]);
        *desk.remote.on.lock().unwrap() = false;
        for path in PATHS {
            assert_eq!(call(format!("{at}{path}"), Some(KEY), None).0, 403, "{path}");
        }
        assert!(desk.told.lock().unwrap().is_empty());
    }

    #[test]
    fn the_setup_is_read_and_changed_through_the_window() {
        let (at, desk) = open(Some((409, r#"{"clashes":["scene:s1"]}"#)), vec![]);
        assert_eq!(call(format!("{at}/api/config"), Some(KEY), None).0, 409);
        let sent = r#"{"changes":[{"what":"scene","id":"s1","rev":"abc","value":null}]}"#;
        assert_eq!(call(format!("{at}/api/config"), Some(KEY), Some(sent)), (409, r#"{"clashes":["scene:s1"]}"#.into()));
        let told = desk.told.lock().unwrap();
        assert_eq!((told[0].1["what"].as_str(), told[1].1["what"].as_str()), (Some("config"), Some("change")));
        assert_eq!(told[1].1["body"][0]["id"], "s1");
    }

    #[test]
    fn a_bad_or_huge_change_never_reaches_the_window() {
        let (at, desk) = open(Some((200, "{}")), vec![]);
        assert_eq!(call(format!("{at}/api/config"), Some(KEY), Some("not json")).0, 400);
        assert_eq!(call(format!("{at}/api/config"), Some(KEY), Some(r#"{"changes":"all"}"#)).0, 400);
        assert_eq!(call(format!("{at}/api/config"), Some(KEY), Some(&"x".repeat(BIG as usize + 1))).0, 413);
        assert!(desk.told.lock().unwrap().is_empty());
    }

    #[test]
    fn a_stuck_window_gives_an_answer_and_does_not_hold_up_others() {
        let (at, _desk) = open(None, vec![]);
        let slow = { let at = at.clone(); std::thread::spawn(move || call(format!("{at}/api/config"), Some(KEY), None).0) };
        std::thread::sleep(Duration::from_millis(200));
        let t = std::time::Instant::now();
        assert_eq!(call(format!("{at}/api/state"), Some(KEY), None).0, 200);
        assert!(t.elapsed() < Duration::from_secs(2));
        assert_eq!(slow.join().unwrap(), 503);
    }

    #[test]
    fn sound_requests_are_checked() {
        let (at, desk) = open(None, vec![]);
        let s = |b: &str| call(format!("{at}/api/sound"), Some(KEY), Some(b)).0;
        assert_eq!((s(r#"{"id":"a","use":true}"#), s(r#"{"id":"a","volume":0.4}"#), s(r#"{"id":"a","muted":true}"#)), (200, 200, 200));
        assert_eq!((s(r#"{"id":"a","volume":4}"#), s(r#"{"id":"a"}"#), s(r#"{"volume":0.4}"#)), (400, 400, 400));
        assert_eq!(call(format!("{at}/api/sound?id=a&use=true"), Some(KEY), None).0, 405);
        let told = desk.told.lock().unwrap();
        assert_eq!(told.iter().map(|t| t.1["do"].as_str().unwrap()).collect::<Vec<_>>(), ["sound", "volume", "mute"]);
    }

    #[test]
    fn a_phone_reaches_a_linked_computer_without_ever_seeing_its_key() {
        let (far, far_desk) = open(None, vec![]);
        let (at, desk) = open(None, vec![linked(&far)]);
        let (code, list) = call(format!("{at}/api/peers"), Some(KEY), None);
        assert_eq!(serde_json::from_str::<Value>(&list).unwrap(), json!({ "peers": [{ "id": "p1", "name": "Mac" }] }));
        assert_eq!(code, 200);
        assert!(call(format!("{at}/api/peer/p1/state"), Some(KEY), None).1.contains("Desk"));
        assert_eq!(call(format!("{at}/api/peer/p1/scene"), Some(KEY), Some(r#"{"scene":"s1"}"#)).0, 200);
        assert_eq!(far_desk.told.lock().unwrap()[0].1["scene"], "s1");
        // The window hears that a phone is there, and nothing else.
        assert_eq!(*desk.told.lock().unwrap(), vec![("phone-seen".to_string(), Value::Null)]);
        for d in [&desk, &far_desk] {
            assert!(!d.notes.lock().unwrap().iter().any(|n| n.contains(KEY)));
        }
    }

    #[test]
    fn a_phone_cannot_go_further_than_that() {
        let (far, far_desk) = open(Some((200, "{}")), vec![linked("http://127.0.0.1:9")]);
        let (at, _desk) = open(None, vec![linked(&far)]);
        for path in ["p1/config", "p1/peers", "p1/peer/p1/state", "p1/../config", "p1/pair/start", "nobody/state", "p1", ""] {
            assert_eq!(call(format!("{at}/api/peer/{path}"), Some(KEY), None).0, 404, "{path}");
        }
        assert_eq!(call(format!("{at}/api/peer/p1/scene"), Some(KEY), None).0, 405);
        assert!(far_desk.told.lock().unwrap().is_empty());
    }

    #[test]
    fn a_linked_computer_that_fails_is_explained() {
        let (far, far_desk) = open(None, vec![]);
        let (at, _desk) = open(None, vec![linked(&far)]);
        *far_desk.remote.key.lock().unwrap() = "f".repeat(32);
        let (code, why) = call(format!("{at}/api/peer/p1/state"), Some(KEY), None);
        assert_eq!((code, why.as_str()), (502, "That computer made a new key. Link it again"));
    }

    #[test]
    fn an_older_glance_is_asked_to_update() {
        // Glance 0.2.3 answers 404 to anything it does not know.
        let old = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let far = format!("http://{}", old.server_addr().to_ip().unwrap());
        std::thread::spawn(move || old.incoming_requests().for_each(|r| reply(r, 404, "text/plain", "Not found")));
        let (at, _desk) = open(None, vec![linked(&far)]);
        assert_eq!(call(format!("{at}/api/peer/p1/sound"), Some(KEY), Some(r#"{"id":"a","use":true}"#)), (502, "Update Glance on Mac".into()));
    }

    fn fetch(url: String) -> (u16, String, Vec<u8>) {
        let agent: ureq::Agent = ureq::Agent::config_builder().http_status_as_error(false).build().into();
        let mut res = agent.get(url).header("Authorization", format!("Bearer {KEY}")).call().unwrap();
        let kind = res.headers().get("content-type").map(|v| v.to_str().unwrap().to_string()).unwrap_or_default();
        (res.status().as_u16(), kind, res.body_mut().read_to_vec().unwrap())
    }

    #[test]
    fn scene_pictures_come_whole_from_here_and_from_a_linked_computer() {
        let (far, _far_desk) = open(None, vec![]);
        let (at, desk) = open(None, vec![linked(&far)]);
        *desk.remote.art.lock().unwrap() = vec![];
        assert_eq!(fetch(format!("{far}/api/art/s1")), (200, "image/jpeg".into(), JPEG.to_vec()));
        assert_eq!(fetch(format!("{at}/api/peer/p1/art/s1")), (200, "image/jpeg".into(), JPEG.to_vec()));
        for path in ["art/s1", "art/", "peer/p1/art/none", "peer/p1/art/", "peer/p1/art/../state", "peer/p1/art/..%2fstate", "peer/p1/art/s1?x=/y/z", "peer/nobody/art/s1"] {
            let want = if path.contains('?') { 200 } else { 404 }; // what follows a ? is dropped, not passed on
            assert_eq!(fetch(format!("{at}/api/{path}")).0, want, "{path}");
        }
        assert_eq!(call(format!("{at}/api/peer/p1/art/s1"), Some(KEY), Some("{}")).0, 405);
        assert_eq!(call(format!("{far}/api/art/s1"), Some(KEY), Some("{}")).0, 405);
    }

    #[test]
    fn only_a_jpeg_is_ever_sent_as_a_picture() {
        let (far, _far_desk) = open(None, vec![]);
        let (at, _desk) = open(None, vec![linked(&far)]);
        assert_eq!(fetch(format!("{at}/api/art/bad")).0, 404);
        assert_eq!(fetch(format!("{at}/api/peer/p1/art/bad")).0, 404);
    }

    #[test]
    fn the_key_cannot_be_changed_or_read_over_the_network() {
        let (at, desk) = open(Some((200, "{}")), vec![]);
        for path in ["key", "remote", "remote_set", "remote_info", "new-key", "art"] {
            for key in [None, Some("wrong")] {
                assert_eq!(call(format!("{at}/api/{path}"), key, Some(r#"{"on":true,"newKeyToo":true}"#)).0, 401, "{path}");
            }
            let (code, text) = call(format!("{at}/api/{path}"), Some(KEY), Some(r#"{"on":true,"newKeyToo":true}"#));
            assert_eq!(code, 404, "{path}");
            assert!(!text.contains(KEY));
        }
        assert_eq!(*desk.remote.key.lock().unwrap(), KEY);
        assert!(desk.told.lock().unwrap().is_empty());
    }

    #[test]
    fn the_phone_page_is_put_together_and_holds_no_key() {
        let (at, _desk) = open(None, vec![]);
        let (code, html) = call(at, None, None);
        assert_eq!(code, 200);
        for left in ["/*COLOURS*/", "/*ICONS*/", "__PAGE__", KEY] {
            assert!(!html.contains(left), "{left}");
        }
        for has in ["--accent: #4cc2ff", "data-theme=\"light\"", "--accent: #005fb8", "E73E: '"] {
            assert!(html.contains(has), "{has}");
        }
    }
}
