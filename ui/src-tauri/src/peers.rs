//! Other computers running Glance on the same home network.
//!
//! Each Glance already answers a small API (remote.rs). Linking is nothing more than this
//! computer holding another one's link, which is its address and key. With it, this Glance
//! can ask the other what scenes it has and tell it to switch.
//!
//! Only addresses on a private network are ever contacted, so a pasted link cannot make
//! Glance send a key out to the internet.
use std::net::{IpAddr, SocketAddr};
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

/// Ask the other computer to switch to one of its scenes.
#[tauri::command(async)]
pub fn peer_scene(link: String, scene: String) -> Result<(), String> {
    let (base, key) = split(&link)?;
    let body = serde_json::json!({ "scene": scene }).to_string();
    agent().post(format!("{base}/api/scene")).header("Authorization", format!("Bearer {key}")).header("Content-Type", "application/json").send(body).map_err(explain)?;
    Ok(())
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
