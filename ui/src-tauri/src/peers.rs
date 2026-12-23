//! Other computers running Glance on the same home network.
//!
//! Each Glance already answers a small API (remote.rs). Linking is nothing more than this
//! computer holding another one's link, which is its address and key. With it, this Glance
//! can ask the other what scenes it has and tell it to switch.
//!
//! Only addresses on a private network are ever contacted, so a pasted link cannot make
//! Glance send a key out to the internet.
use crate::remote::{self, Remote};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::Duration;

/// Split "http://192.168.1.50:7420/#key" into the address part and the key.
fn split(link: &str) -> Result<(String, String), String> {
    let bad = || "That does not look like a Glance link".to_string();
    let rest = link.trim().strip_prefix("http://").ok_or_else(bad)?;
    let (host, key) = rest.split_once("/#").ok_or_else(bad)?;
    let addr: SocketAddr = host.parse().map_err(|_| bad())?;
    let home = match addr.ip() {
        IpAddr::V4(ip) => ip.is_private() || ip.is_loopback() || ip.is_link_local(),
        IpAddr::V6(_) => false,
    };
    if !home {
        return Err("Glance only links to computers on your home network".into());
    }
    if key.len() < 32 || !key.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(bad());
    }
    Ok((format!("http://{addr}"), key.to_string()))
}

fn agent() -> ureq::Agent {
    // Short, because the other computer is in the same house or it is asleep. Glance never sends
    // anyone elsewhere, so an answer that does is not followed: it could lead off the home network.
    ureq::Agent::config_builder().max_redirects(0).timeout_global(Some(Duration::from_secs(3))).build().into()
}

fn explain(e: ureq::Error) -> String {
    match e {
        ureq::Error::StatusCode(401) => "That computer made a new key. Link it again".into(),
        ureq::Error::StatusCode(403) => "The remote is switched off on that computer".into(),
        ureq::Error::StatusCode(n) => format!("That computer answered with an error ({n})"),
        _ => "Not reachable".into(),
    }
}

/// Ask a linked computer something, or with a body tell it something. The answer comes back
/// whatever its code; only "nobody answered" is an error.
pub fn talk(link: &str, path: &str, body: Option<&str>, secs: u64) -> Result<(u16, String), String> {
    let (base, key) = split(link)?;
    let agent: ureq::Agent = ureq::Agent::config_builder().max_redirects(0).timeout_global(Some(Duration::from_secs(secs))).http_status_as_error(false).build().into();
    let (url, auth) = (format!("{base}{path}"), format!("Bearer {key}"));
    let sent = match body {
        Some(b) => agent.post(url).header("Authorization", auth).header("Content-Type", "application/json").send(b),
        None => agent.get(url).header("Authorization", auth).call(),
    };
    let mut res = sent.map_err(explain)?;
    let text = res.body_mut().read_to_string().map_err(|_| "Not reachable".to_string())?;
    Ok((res.status().as_u16(), text))
}

/// A linked computer's picture for one of its scenes. `None` if it has none, or is too old to send one.
pub fn picture(link: &str, scene: &str) -> Result<Option<Vec<u8>>, String> {
    let (base, key) = split(link)?;
    let agent: ureq::Agent = ureq::Agent::config_builder().max_redirects(0).timeout_global(Some(Duration::from_secs(4))).http_status_as_error(false).build().into();
    let mut res = agent.get(format!("{base}/api/art/{scene}")).header("Authorization", format!("Bearer {key}")).call().map_err(explain)?;
    match res.status().as_u16() {
        200 => res.body_mut().with_config().limit(512 * 1024).read_to_vec().map(Some).map_err(|_| "Not reachable".to_string()),
        404 => Ok(None),
        code => Err(good((code, String::new())).err().unwrap_or_default()),
    }
}

/// The answer if all went well, or why it did not.
pub fn good((code, text): (u16, String)) -> Result<String, String> {
    match code {
        200..=299 => Ok(text),
        // Asked for something this Glance knows and that one does not.
        404 => Err("Glance there is too old for this. Update it first".into()),
        503 => Err("That computer is busy. Try again in a moment".into()),
        n => Err(explain(ureq::Error::StatusCode(n))),
    }
}

/// What the other computer says about itself: its name, scenes and screens, as JSON.
#[tauri::command(async)]
pub fn peer_state(link: String) -> Result<String, String> {
    good(talk(&link, "/api/state", None, 3)?)
}

/// Tell the other computer that something changed here, so it asks again now and does not wait for its next check.
#[tauri::command(async)]
pub fn peer_nudge(link: String) -> Result<(), String> {
    good(talk(&link, "/api/nudge", Some("{}"), 3)?).map(|_| ())
}

/// Ask the other computer to switch to one of its scenes.
#[tauri::command(async)]
pub fn peer_scene(link: String, scene: String) -> Result<(), String> {
    good(talk(&link, "/api/scene", Some(&serde_json::json!({ "scene": scene }).to_string()), 3)?).map(|_| ())
}

/// Ask the other computer to put one of its screens on another input. This is how a monitor that
/// has stopped answering this computer is fetched: the one that has it still can.
#[tauri::command(async)]
pub fn peer_input(link: String, display: String, input: String) -> Result<(), String> {
    good(talk(&link, "/api/input", Some(&serde_json::json!({ "display": display, "input": input }).to_string()), 3)?).map(|_| ())
}

/// The other computer's setup, for its page here.
#[tauri::command(async)]
pub fn peer_config(link: String) -> Result<String, String> {
    good(talk(&link, "/api/config", None, 8)?)
}

/// Change the other computer's setup. A clash is an answer, not a failure: the page shows both
/// versions and asks which to keep.
#[tauri::command(async)]
pub fn peer_change(link: String, changes: serde_json::Value) -> Result<serde_json::Value, String> {
    let (code, body) = talk(&link, "/api/config", Some(&serde_json::json!({ "changes": changes }).to_string()), 8)?;
    match code {
        409 => Ok(serde_json::json!({ "code": 409, "body": serde_json::from_str::<serde_json::Value>(&body).unwrap_or_default() })),
        413 | 422 => Err(body.chars().take(200).collect()),
        _ => good((code, body)).map(|b| serde_json::json!({ "code": 200, "body": serde_json::from_str::<serde_json::Value>(&b).unwrap_or_default() })),
    }
}

/// Change the sound on the other computer: which output, how loud, muted or not.
#[tauri::command(async)]
pub fn peer_sound(link: String, body: serde_json::Value) -> Result<(), String> {
    good(talk(&link, "/api/sound", Some(&body.to_string()), 3)?).map(|_| ())
}

/// Turn one of the other computer's screens on or off.
#[tauri::command(async)]
pub fn peer_power(link: String, display: String, on: bool) -> Result<(), String> {
    good(talk(&link, "/api/power", Some(&serde_json::json!({ "display": display, "on": on }).to_string()), 3)?).map(|_| ())
}

#[derive(serde::Serialize)]
pub struct Found {
    name: String,
    /// "192.168.1.50", the address the answer came from.
    address: String,
}

/// Ask the home network who is running Glance. Takes a little over a second.
///
/// The question goes out from port 7421, the one other computers answer from, so their answers
/// come back to a port the firewall lets in (see `remote::FIND_SOCK`). Only if this computer could
/// not have that port is the question sent from any free port, as older versions did.
#[tauri::command(async)]
pub fn peers_find(r: tauri::State<'_, Remote>) -> Result<Vec<Found>, String> {
    let shared = remote::FIND_SOCK.get();
    let own;
    let sock = match shared {
        Some(s) => s,
        None => {
            own = std::net::UdpSocket::bind(("0.0.0.0", 0)).map_err(|e| e.to_string())?;
            own.set_read_timeout(Some(Duration::from_millis(250))).map_err(|e| e.to_string())?;
            &own
        }
    };
    sock.set_broadcast(true).map_err(|e| e.to_string())?;
    // To everyone, and to this network's own broadcast address, since some routers only pass one of them.
    let mut targets = vec![Ipv4Addr::BROADCAST];
    if let Some(Ok(IpAddr::V4(me))) = remote::lan_ip().map(|s| s.parse()) {
        let o = me.octets();
        targets.push(Ipv4Addr::new(o[0], o[1], o[2], 255));
    }
    if shared.is_some() {
        *remote::HEARD.lock().unwrap() = Some(Vec::new());
    }
    for _ in 0..2 {
        for t in &targets {
            let _ = sock.send_to(remote::FIND_ASK, (*t, remote::FIND_PORT));
        }
        std::thread::sleep(Duration::from_millis(120));
    }
    let until = std::time::Instant::now() + Duration::from_millis(1100);
    let mut answers: Vec<(Vec<u8>, SocketAddr)> = Vec::new();
    if shared.is_some() {
        // The listening thread collects them.
        std::thread::sleep(until.saturating_duration_since(std::time::Instant::now()));
        answers = remote::HEARD.lock().unwrap().take().unwrap_or_default();
    } else {
        let mut buf = [0u8; 512];
        while std::time::Instant::now() < until {
            if let Ok((n, from)) = sock.recv_from(&mut buf) {
                answers.push((buf[..n].to_vec(), from));
            }
        }
    }
    let mut found: Vec<Found> = Vec::new();
    for (bytes, from) in answers {
        let Ok(v) = serde_json::from_slice::<serde_json::Value>(&bytes) else { continue };
        if v.get("glance").is_none() || v.get("id").and_then(|i| i.as_str()) == Some(r.id.as_str()) {
            continue;
        }
        let address = from.ip().to_string();
        if !from.ip().is_ipv4() || found.iter().any(|f| f.address == address) {
            continue;
        }
        let name: String = v.get("name").and_then(|n| n.as_str()).unwrap_or("A computer").chars().filter(|c| !c.is_control()).take(60).collect();
        found.push(Found { name, address });
    }
    found.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(found)
}

fn pair_base(address: &str) -> Result<String, String> {
    let ip: Ipv4Addr = address.parse().map_err(|_| "That is not an address on your network".to_string())?;
    if !(ip.is_private() || ip.is_loopback() || ip.is_link_local()) {
        return Err("Glance only links to computers on your home network".into());
    }
    Ok(format!("http://{ip}:{}", remote::PORT))
}

/// Ask the other computer to show a PIN on its screen.
#[tauri::command(async)]
pub fn peer_pair_start(r: tauri::State<'_, Remote>, address: String) -> Result<(), String> {
    let body = serde_json::json!({ "name": remote::my_name(&r) }).to_string();
    agent().post(format!("{}/api/pair/start", pair_base(&address)?)).header("Content-Type", "application/json").send(body).map_err(|e| match e {
        ureq::Error::StatusCode(429) => "That computer needs a rest between tries. Wait a little and try again".to_string(),
        ureq::Error::StatusCode(403) => "The remote is switched off on that computer".to_string(),
        ureq::Error::StatusCode(404) => "That computer has an older Glance. Update it first".to_string(),
        other => explain(other),
    })?;
    Ok(())
}

/// Send the PIN the person read off the other screen. The answer is a link to that computer.
/// This computer's own key goes with it, so the other one is linked back in the same step.
#[tauri::command(async)]
pub fn peer_pair_finish(r: tauri::State<'_, Remote>, address: String, pin: String) -> Result<String, String> {
    let base = pair_base(&address)?;
    let body = serde_json::json!({ "pin": pin.trim(), "name": remote::my_name(&r), "key": remote::my_key(&r) }).to_string();
    let mut res = agent().post(format!("{base}/api/pair/finish")).header("Content-Type", "application/json").send(body).map_err(|e| match e {
        ureq::Error::StatusCode(401) => "That PIN is not right. Check the other screen".to_string(),
        ureq::Error::StatusCode(410) => "That PIN has run out. Press Pair again".to_string(),
        other => explain(other),
    })?;
    let text = res.body_mut().read_to_string().map_err(|_| "Not reachable".to_string())?;
    let key = serde_json::from_str::<serde_json::Value>(&text).ok().and_then(|v| v.get("key").and_then(|k| k.as_str().map(str::to_string))).ok_or("That computer gave an answer Glance did not understand")?;
    let link = format!("{base}/#{key}");
    split(&link)?;
    Ok(link)
}

#[cfg(test)]
mod tests {
    use super::split;
    const KEY: &str = "0123456789abcdef0123456789abcdef";

    #[test]
    fn takes_a_home_link_apart() {
        let (base, key) = split(&format!(" http://192.168.1.50:7420/#{KEY}\n")).unwrap();
        assert_eq!(base, "http://192.168.1.50:7420");
        assert_eq!(key, KEY);
    }

    #[test]
    fn refuses_anything_off_the_home_network() {
        assert!(split(&format!("http://8.8.8.8:7420/#{KEY}")).is_err());
        assert!(split(&format!("http://example.com:7420/#{KEY}")).is_err());
        assert!(split(&format!("https://192.168.1.50:7420/#{KEY}")).is_err());
    }

    #[test]
    fn is_not_sent_elsewhere() {
        use std::io::{Read, Write};
        let far = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let away = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        away.set_nonblocking(true).unwrap();
        let (at, to) = (far.local_addr().unwrap(), away.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut c, _) = far.accept().unwrap();
            let _ = c.read(&mut [0; 2048]);
            write!(c, "HTTP/1.1 302 Found\r\nLocation: http://{to}/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").unwrap();
        });
        let got = super::talk(&format!("http://{at}/#{KEY}"), "/api/state", None, 3);
        assert!(got.and_then(super::good).is_err());
        assert!(away.accept().is_err());
    }

    #[test]
    fn refuses_a_link_without_a_real_key() {
        assert!(split("http://192.168.1.50:7420/#short").is_err());
        assert!(split("http://192.168.1.50:7420/").is_err());
    }
}
