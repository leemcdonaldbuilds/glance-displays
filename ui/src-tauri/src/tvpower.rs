//! Switching a TV on and off over the home network.
//!
//! On: a Wake-on-LAN "magic packet". Nearly every network TV wakes to one once the option is
//! switched on in its own settings (Sony calls it Remote start, LG calls it Mobile TV On).
//! The packet needs the TV's hardware address, which Glance learns while the TV is reachable.
//!
//! Off, and a second way on: the TV's own control. Sony and Roku have ones simple enough to
//! speak here. A Sony wants a key the owner chose in the TV's settings.
//!
//! Nothing here talks to an address outside the home network.

use std::io::{Read, Write};
use std::net::{Ipv4Addr, TcpStream, UdpSocket};
use std::time::{Duration, Instant};

fn home(host: &str) -> Result<Ipv4Addr, String> {
    let ip: Ipv4Addr = host.trim().parse().map_err(|_| "That is not a network address".to_string())?;
    if ip.is_private() || ip.is_link_local() {
        Ok(ip)
    } else {
        Err("Glance only talks to TVs on your home network".into())
    }
}

/// "AC:9B:0A:C1:71:F4" or "ac-9b-0a-c1-71-f4" as six bytes.
pub fn parse_mac(text: &str) -> Option<[u8; 6]> {
    let hex: String = text.chars().filter(|c| c.is_ascii_hexdigit()).collect();
    if hex.len() != 12 || text.chars().any(|c| !(c.is_ascii_hexdigit() || c == ':' || c == '-')) {
        return None;
    }
    let mut mac = [0u8; 6];
    for (i, byte) in mac.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&hex[i * 2..i * 2 + 2], 16).ok()?;
    }
    (mac != [0; 6] && mac != [0xff; 6]).then_some(mac)
}

/// Six bytes of 0xFF, then the hardware address sixteen times.
pub fn magic(mac: [u8; 6]) -> Vec<u8> {
    let mut packet = vec![0xffu8; 6];
    for _ in 0..16 {
        packet.extend_from_slice(&mac);
    }
    packet
}

/// One small web request to the TV, with the answer's body. `extra` is extra header lines.
fn post(ip: Ipv4Addr, port: u16, path: &str, extra: &str, body: &str, wait: Duration) -> Result<(u16, String), String> {
    let mut s = TcpStream::connect_timeout(&(ip, port).into(), wait).map_err(|e| e.to_string())?;
    let _ = s.set_read_timeout(Some(wait));
    let _ = s.set_write_timeout(Some(wait));
    write!(s, "POST {path} HTTP/1.1\r\nHost: {ip}\r\nContent-Type: application/json\r\n{extra}Content-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).map_err(|e| e.to_string())?;
    let mut reply = Vec::new();
    let _ = s.take(16384).read_to_end(&mut reply);
    let text = String::from_utf8_lossy(&reply).to_string();
    let code = text.split_whitespace().nth(1).and_then(|c| c.parse().ok()).ok_or("no answer")?;
    Ok((code, text.split_once("\r\n\r\n").map(|(_, b)| b.to_string()).unwrap_or_default()))
}

/// The hardware address this computer already knows for an address, from its own table.
fn arp(ip: Ipv4Addr) -> Option<String> {
    let mut cmd = if cfg!(windows) {
        let mut c = std::process::Command::new("arp");
        c.args(["-a", &ip.to_string()]);
        c
    } else if cfg!(target_os = "macos") {
        let mut c = std::process::Command::new("arp");
        c.args(["-n", &ip.to_string()]);
        c
    } else {
        let mut c = std::process::Command::new("ip");
        c.args(["neigh", "show", &ip.to_string()]);
        c
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // no console window flashing up
    }
    let out = cmd.output().ok()?;
    String::from_utf8_lossy(&out.stdout)
        .split(|c: char| c.is_whitespace())
        .find_map(|word| parse_mac(word).map(|m| m.map(|b| format!("{b:02X}")).join(":")))
}

/// The TV's hardware address, for waking it later. A Sony says it outright; for any other TV
/// this computer's own table has it once the two have spoken.
#[tauri::command(async)]
pub fn tv_wake_info(host: String) -> Result<String, String> {
    let ip = home(&host)?;
    let ask = r#"{"method":"getSystemSupportedFunction","params":[],"id":1,"version":"1.0"}"#;
    if let Ok((_, body)) = post(ip, 80, "/sony/system", "", ask, Duration::from_millis(1500)) {
        if let Some(at) = body.find("\"WOL\"") {
            if let Some(mac) = body[at..].split('"').find_map(|part| parse_mac(part).map(|_| part.to_uppercase())) {
                return Ok(mac);
            }
        }
    }
    // Speaking to it first makes sure the table has an entry.
    let _ = TcpStream::connect_timeout(&(ip, 80).into(), Duration::from_millis(600));
    arp(ip).ok_or_else(|| "The TV's hardware address is not known yet. Switch the TV on once and Glance will learn it.".to_string())
}

fn wake(ip: Ipv4Addr, mac: [u8; 6]) -> Result<(), String> {
    let packet = magic(mac);
    let socket = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
    socket.set_broadcast(true).map_err(|e| e.to_string())?;
    let o = ip.octets();
    let nearby = Ipv4Addr::new(o[0], o[1], o[2], 255);
    let mut sent = false;
    // TVs differ in which port and which address they listen on while asleep, so try the usual ones.
    for _ in 0..3 {
        for to in [Ipv4Addr::BROADCAST, nearby, ip] {
            for port in [9u16, 7] {
                sent |= socket.send_to(&packet, (to, port)).is_ok();
            }
        }
        std::thread::sleep(Duration::from_millis(120));
    }
    if sent {
        Ok(())
    } else {
        Err("This computer would not send the wake-up message".into())
    }
}

/// "active", "standby", or nothing when the TV does not answer the Sony question.
fn sony_status(ip: Ipv4Addr) -> Option<String> {
    let ask = r#"{"method":"getPowerStatus","params":[],"id":1,"version":"1.0"}"#;
    let (_, body) = post(ip, 80, "/sony/system", "", ask, Duration::from_millis(900)).ok()?;
    let at = body.find("\"status\":\"")? + 10;
    Some(body[at..].split('"').next().unwrap_or("").to_string())
}

/// Ask a Sony to change power. Ok(true) means it agreed, Ok(false) means it wants a key.
fn sony_set(ip: Ipv4Addr, on: bool, key: &str) -> Result<bool, String> {
    let body = format!(r#"{{"method":"setPowerStatus","params":[{{"status":{on}}}],"id":55,"version":"1.0"}}"#);
    // The key goes in a header line, so it must not be able to start a new one.
    let safe: String = key.chars().filter(|c| c.is_ascii_graphic()).collect();
    let extra = if safe.is_empty() { String::new() } else { format!("X-Auth-PSK: {safe}\r\n") };
    let (code, text) = post(ip, 80, "/sony/system", &extra, &body, Duration::from_millis(2500))?;
    Ok(code == 200 && text.contains("\"result\""))
}

/// Put a Sony on one of its HDMI sockets. It only does this for its key.
#[tauri::command(async)]
pub fn tv_input(host: String, port: u8, key: String) -> Result<(), String> {
    let ip = home(&host)?;
    let safe: String = key.chars().filter(|c| c.is_ascii_graphic()).collect();
    if safe.is_empty() {
        return Err("The TV wants its key before it will change input".into());
    }
    let body = format!(r#"{{"method":"setPlayContent","params":[{{"uri":"extInput:hdmi?port={}"}}],"id":13,"version":"1.0"}}"#, port.clamp(1, 8));
    match post(ip, 80, "/sony/avContent", &format!("X-Auth-PSK: {safe}\r\n"), &body, Duration::from_millis(2500)) {
        Ok((200, text)) if text.contains("\"result\"") => Ok(()),
        Ok(_) => Err("The TV would not change input. Check the key and which HDMI socket this computer is on.".into()),
        Err(_) => Err("The TV did not answer".into()),
    }
}

fn roku(ip: Ipv4Addr, on: bool) -> bool {
    let path = if on { "/keypress/PowerOn" } else { "/keypress/PowerOff" };
    matches!(post(ip, 8060, path, "", "", Duration::from_millis(900)), Ok((200, _)))
}

/// Switch a TV on or off. Answers with a short sentence on what happened, for the window to show.
#[tauri::command(async)]
pub fn tv_switch(host: String, on: bool, mac: Option<String>, key: Option<String>) -> Result<String, String> {
    let ip = home(&host)?;
    let key = key.unwrap_or_default();
    if !on {
        return match sony_set(ip, false, &key) {
            Ok(true) => Ok("The TV is switching off".into()),
            Ok(false) if key.trim().is_empty() => Err("The TV wants a key before it will switch off. Set one on the TV and type it on the TV's page in Glance.".into()),
            Ok(false) => Err("The TV did not accept that key".into()),
            Err(_) if roku(ip, false) => Ok("The TV is switching off".into()),
            Err(_) => Err("The TV did not answer, so Glance could not switch it off".into()),
        };
    }
    if sony_status(ip).as_deref() == Some("active") {
        return Ok("The TV is already on".into());
    }
    let woke = match mac.as_deref().and_then(parse_mac) {
        Some(m) => wake(ip, m).is_ok(),
        None => false,
    };
    let asked = matches!(sony_set(ip, true, &key), Ok(true)) || roku(ip, true);
    if !woke && !asked {
        return Err("Glance does not know this TV's hardware address yet, so it cannot wake it. Switch the TV on once with its remote and Glance will learn it.".into());
    }
    // A Sony says when it is awake. For other TVs there is nothing to ask, so the message is what we have.
    let until = Instant::now() + Duration::from_secs(12);
    while Instant::now() < until {
        match sony_status(ip) {
            Some(s) if s == "active" => return Ok("The TV is on".into()),
            Some(_) => std::thread::sleep(Duration::from_millis(700)),
            None => return Ok("Glance sent the TV its wake-up message".into()),
        }
    }
    Err("The TV got the wake-up message but stayed off. It has to be allowed on the TV first. On a Sony that is Settings, Network, Remote start. Or set a key on the TV and type it on this page.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hardware_addresses() {
        assert_eq!(parse_mac("AC:9B:0A:C1:71:F4"), Some([0xac, 0x9b, 0x0a, 0xc1, 0x71, 0xf4]));
        assert_eq!(parse_mac("ac-9b-0a-c1-71-f4"), Some([0xac, 0x9b, 0x0a, 0xc1, 0x71, 0xf4]));
        assert_eq!(parse_mac("192.168.1.17"), None);
        assert_eq!(parse_mac("00:00:00:00:00:00"), None);
        assert_eq!(parse_mac("dynamic"), None);
    }

    #[test]
    fn wake_packet_shape() {
        let p = magic([1, 2, 3, 4, 5, 6]);
        assert_eq!(p.len(), 102);
        assert_eq!(&p[..6], &[0xff; 6]);
        assert_eq!(&p[96..], &[1, 2, 3, 4, 5, 6]);
    }

    #[test]
    fn only_home_addresses() {
        assert!(home("192.168.1.17").is_ok());
        assert!(home("8.8.8.8").is_err());
        assert!(home("tv.example.com").is_err());
    }
}
