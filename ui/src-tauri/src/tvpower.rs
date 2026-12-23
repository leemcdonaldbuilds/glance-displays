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

pub(crate) fn home(host: &str) -> Result<Ipv4Addr, String> {
    let ip: Ipv4Addr = host.trim().parse().map_err(|_| "That is not a network address".to_string())?;
    if ip.is_private() || ip.is_link_local() {
        Ok(ip)
    } else {
        Err("Glance only talks to TVs on your home network".into())
    }
}

/// "02:00:5E:10:00:01" or "02-00-5e-10-00-01" as six bytes.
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
    let (code, text) = post_raw(ip, port, path, extra, body, wait)?;
    Ok((code, text.split_once("\r\n\r\n").map(|(_, b)| b.to_string()).unwrap_or_default()))
}

/// The same request, with the answer's header lines left on.
fn post_raw(ip: Ipv4Addr, port: u16, path: &str, extra: &str, body: &str, wait: Duration) -> Result<(u16, String), String> {
    let mut s = TcpStream::connect_timeout(&(ip, port).into(), wait).map_err(|e| e.to_string())?;
    let _ = s.set_read_timeout(Some(wait));
    let _ = s.set_write_timeout(Some(wait));
    write!(s, "POST {path} HTTP/1.1\r\nHost: {ip}\r\nContent-Type: application/json\r\n{extra}Content-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).map_err(|e| e.to_string())?;
    let mut reply = Vec::new();
    let _ = s.take(16384).read_to_end(&mut reply);
    let text = String::from_utf8_lossy(&reply).to_string();
    let code = text.split_whitespace().nth(1).and_then(|c| c.parse().ok()).ok_or("no answer")?;
    Ok((code, text))
}

/// The header line that proves who is asking. A key is either the pass a Sony handed over when
/// it was paired with a PIN (it starts "auth="), or a key its owner typed into the TV.
fn proof(key: &str) -> String {
    // It goes in a header line, so it must not be able to start a new one.
    let safe: String = key.trim().chars().filter(|c| c.is_ascii_graphic()).collect();
    if safe.is_empty() {
        String::new()
    } else if safe.starts_with("auth=") {
        format!("Cookie: {safe}\r\n")
    } else {
        format!("X-Auth-PSK: {safe}\r\n")
    }
}

fn base64(bytes: &[u8]) -> String {
    const ABC: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let n = (chunk[0] as u32) << 16 | (*chunk.get(1).unwrap_or(&0) as u32) << 8 | *chunk.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i <= chunk.len() { ABC[(n >> (18 - 6 * i) & 63) as usize] as char } else { '=' });
        }
    }
    out
}

const REGISTER: &str = r#"{"method":"actRegister","params":[{"clientid":"Glance:app.glance.displays","nickname":"Glance","level":"private"},[{"value":"yes","function":"WOL"}]],"id":8,"version":"1.0"}"#;

/// The pass in a Sony's answer to a pairing request.
fn pass_in(answer: &str) -> Option<String> {
    let head = answer.split_once("\r\n\r\n").map(|(h, _)| h).unwrap_or(answer);
    head.lines().find_map(|line| {
        let (name, value) = line.split_once(':')?;
        if !name.eq_ignore_ascii_case("set-cookie") {
            return None;
        }
        let pass = value.trim().split(';').next()?.trim();
        pass.starts_with("auth=").then(|| pass.to_string())
    })
}

/// Ask a Sony to pair. It must be switched on: it shows a four-digit PIN on its screen.
/// If it already knows Glance it hands the pass over straight away, and that is the answer.
#[tauri::command(async)]
pub fn tv_pair_start(host: String) -> Result<Option<String>, String> {
    let ip = home(&host)?;
    match post_raw(ip, 80, "/sony/accessControl", "", REGISTER, Duration::from_millis(4000)) {
        Ok((200, text)) if text.contains("40005") => Err("Switch the TV on first, so it can show the PIN on its screen".into()),
        Ok((200, text)) => pass_in(&text).map(Some).ok_or_else(|| "The TV would not start pairing".to_string()),
        Ok((401, _)) => Ok(None),
        Ok(_) => Err("The TV would not start pairing. It has to be switched on, and pairing has to be allowed in its network settings.".into()),
        Err(_) => Err("The TV did not answer. Is it switched on?".into()),
    }
}

/// Finish pairing with the PIN from the TV's screen. The answer is the pass to keep.
#[tauri::command(async)]
pub fn tv_pair_finish(host: String, pin: String) -> Result<String, String> {
    let ip = home(&host)?;
    let digits: String = pin.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() != 4 {
        return Err("The PIN is the four digits on the TV's screen".into());
    }
    let extra = format!("Authorization: Basic {}\r\n", base64(format!(":{digits}").as_bytes()));
    match post_raw(ip, 80, "/sony/accessControl", &extra, REGISTER, Duration::from_millis(4000)) {
        Ok((200, text)) => pass_in(&text).ok_or_else(|| "The TV accepted the PIN but gave nothing back".to_string()),
        Ok(_) => Err("The TV did not accept that PIN".into()),
        Err(_) => Err("The TV did not answer".into()),
    }
}

/// A pass runs out after a couple of weeks. Asking again with the old one gets a new one.
#[tauri::command(async)]
pub fn tv_renew(host: String, key: String) -> Option<String> {
    let ip = home(&host).ok()?;
    if !key.starts_with("auth=") {
        return None;
    }
    match post_raw(ip, 80, "/sony/accessControl", &proof(&key), REGISTER, Duration::from_millis(3000)) {
        Ok((200, text)) => pass_in(&text),
        _ => None,
    }
}

/// Which HDMI socket a Sony is showing, when it is showing one. It only says for its key.
#[tauri::command(async)]
pub fn tv_showing(host: String, key: String) -> Option<u8> {
    let ip = home(&host).ok()?;
    let ask = r#"{"method":"getPlayingContentInfo","params":[],"id":1,"version":"1.0"}"#;
    let (_, body) = post(ip, 80, "/sony/avContent", &proof(&key), ask, Duration::from_millis(1500)).ok()?;
    if !body.contains("\"result\"") {
        return None;
    }
    // Anything that is not an HDMI socket (an app, the tuner) counts as socket 0.
    Some(body.split("extInput:hdmi?port=").nth(1).and_then(|rest| rest.chars().take_while(|c| c.is_ascii_digit()).collect::<String>().parse().ok()).unwrap_or(0))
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
        glance_core::host_env(&mut c);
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
    let extra = proof(key);
    let (code, text) = post(ip, 80, "/sony/system", &extra, &body, Duration::from_millis(2500))?;
    Ok(code == 200 && text.contains("\"result\""))
}

/// Put a Sony on one of its HDMI sockets. It only does this for its key.
#[tauri::command(async)]
pub fn tv_input(host: String, port: u8, key: String) -> Result<(), String> {
    let ip = home(&host)?;
    if proof(&key).is_empty() {
        return Err("Pair with the TV first, so it lets Glance change its input".into());
    }
    let body = format!(r#"{{"method":"setPlayContent","params":[{{"uri":"extInput:hdmi?port={}"}}],"id":13,"version":"1.0"}}"#, port.clamp(1, 8));
    match post(ip, 80, "/sony/avContent", &proof(&key), &body, Duration::from_millis(2500)) {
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
            Ok(false) if key.trim().is_empty() => Err("The TV only switches off for something it is paired with. Pair with it on the TV's page in Glance.".into()),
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
    Err("The TV got the wake-up message but stayed off. Pair with the TV on this page and Glance can switch it on directly.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hardware_addresses() {
        assert_eq!(parse_mac("02:00:5E:10:00:01"), Some([0x02, 0x00, 0x5e, 0x10, 0x00, 0x01]));
        assert_eq!(parse_mac("02-00-5e-10-00-01"), Some([0x02, 0x00, 0x5e, 0x10, 0x00, 0x01]));
        assert_eq!(parse_mac("192.168.1.50"), None);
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
    fn pairing_bits() {
        assert_eq!(base64(b":1234"), "OjEyMzQ=");
        assert_eq!(pass_in("HTTP/1.1 200 OK\r\nSet-Cookie: auth=abc123; Path=/sony/; Max-Age=1209600\r\n\r\n{}"), Some("auth=abc123".into()));
        assert_eq!(pass_in("HTTP/1.1 401 Unauthorized\r\n\r\n{}"), None);
        assert_eq!(proof("auth=abc"), "Cookie: auth=abc\r\n");
        assert_eq!(proof("my key"), "X-Auth-PSK: mykey\r\n");
        assert_eq!(proof(""), "");
    }

    #[test]
    fn only_home_addresses() {
        assert!(home("192.168.1.50").is_ok());
        assert!(home("8.8.8.8").is_err());
        assert!(home("tv.example.com").is_err());
    }
}
