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
    // Short, because the other computer is in the same house or it is asleep.
    ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(3))).build().into()
}

fn explain(e: ureq::Error) -> String {
    match e {
        ureq::Error::StatusCode(401) => "That computer made a new key. Link it again".into(),
        ureq::Error::StatusCode(403) => "The remote is switched off on that computer".into(),
        ureq::Error::StatusCode(n) => format!("That computer answered with an error ({n})"),
        _ => "Not reachable".into(),
    }
}

/// What the other computer says about itself: its name, scenes and screens, as JSON.
#[tauri::command(async)]
pub fn peer_state(link: String) -> Result<String, String> {
    let (base, key) = split(&link)?;
    let mut res = agent().get(format!("{base}/api/state")).header("Authorization", format!("Bearer {key}")).call().map_err(explain)?;
    res.body_mut().read_to_string().map_err(|_| "Not reachable".to_string())
}

/// Tell the other computer that something changed here, so it asks again now and does not wait for its next check.
#[tauri::command(async)]
pub fn peer_nudge(link: String) -> Result<(), String> {
    let (base, key) = split(&link)?;
    agent().post(format!("{base}/api/nudge")).header("Authorization", format!("Bearer {key}")).header("Content-Type", "application/json").send("{}").map_err(explain)?;
    Ok(())
}

/// Ask the other computer to switch to one of its scenes.
#[tauri::command(async)]
pub fn peer_scene(link: String, scene: String) -> Result<(), String> {
    let (base, key) = split(&link)?;
    let body = serde_json::json!({ "scene": scene }).to_string();
    agent().post(format!("{base}/api/scene")).header("Authorization", format!("Bearer {key}")).header("Content-Type", "application/json").send(body).map_err(explain)?;
    Ok(())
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
        ureq::Error::StatusCode(429) => "Wait a few seconds and try again".to_string(),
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
    fn refuses_a_link_without_a_real_key() {
        assert!(split("http://192.168.1.50:7420/#short").is_err());
        assert!(split("http://192.168.1.50:7420/").is_err());
    }
}
