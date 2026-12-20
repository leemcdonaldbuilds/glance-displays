//! A small web page and API on the home network, so a phone, a Stream Deck or Home Assistant
//! can switch scenes and monitor inputs. Every request needs the key.
//!
//!   GET  /                      the phone page (reads the key from the part of the link after #)
//!   GET  /api/state             scenes and screens
//!   POST /api/scene             {"scene": id or name}
//!   POST /api/input             {"display": id or name, "input": code, label or what is plugged in}
//!   POST /api/power             {"display": id or name, "on": false}
//!
//! The key goes in an "Authorization: Bearer <key>" header, or as ?key= for tools that can
//! only open a link. The same three actions also work as GET with ?scene= / ?display=&input= etc.

use serde::{Deserialize, Serialize};
use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::io::Read;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

pub const PORT: u16 = 7420;

#[derive(Default)]
pub struct Remote {
    /// What the main window last said about scenes and screens, as JSON.
    pub state: Mutex<String>,
    pub key: Mutex<String>,
    pub on: Mutex<bool>,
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
    let _ = req.respond(tiny_http::Response::from_string(body).with_status_code(code).with_header(header));
}

/// Start listening. Runs for the life of the app; while switched off every request is refused.
pub fn start(app: AppHandle) {
    let r = app.state::<Remote>();
    // On unless the user has switched it off; it does nothing without the key.
    let saved: Saved = file(&app).and_then(|f| std::fs::read_to_string(f).ok()).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Saved { key: String::new(), on: true });
    *r.key.lock().unwrap() = if saved.key.len() >= 32 { saved.key } else { new_key() };
    *r.on.lock().unwrap() = saved.on;
    save(&app, &r);

    std::thread::spawn(move || {
        let Ok(server) = tiny_http::Server::http(("0.0.0.0", PORT)) else {
            eprintln!("remote: port {PORT} is in use, remote control is unavailable");
            return;
        };
        for mut req in server.incoming_requests() {
            let r = app.state::<Remote>();
            if !*r.on.lock().unwrap() {
                reply(req, 403, "text/plain", "Remote control is switched off in Glance");
                continue;
            }
            let url = req.url().to_string();
            let path = url.split('?').next().unwrap_or("/").to_string();
            if path == "/" && *req.method() == tiny_http::Method::Get {
                reply(req, 200, "text/html; charset=utf-8", include_str!("remote.html"));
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
                    let _ = app.emit("ui-action", a);
                    reply(req, 200, "application/json", "{\"ok\":true}");
                }
                None => reply(req, 400, "text/plain", "Missing a value"),
            }
        }
    });
}
