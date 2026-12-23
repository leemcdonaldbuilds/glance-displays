//! The small web server behind the remote (remote.rs). It answers one request on each connection
//! and then closes it.
//!
//! Anyone on the network can connect before the key is checked, so everything here has a limit:
//! how long a request may take to arrive, how large it may be, how many connections may be open,
//! and how many of those one address may hold. Nothing is set aside for a body because of the size
//! a request claims to have. Memory is only used for what has really arrived.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{IpAddr, Shutdown, TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// The first line and the headers together.
const HEAD: usize = 16 * 1024;
/// How long the whole request may take to arrive, however slowly it trickles in.
const ARRIVE: Duration = Duration::from_secs(10);
/// How long an answer may take to be collected.
const LEAVE: Duration = Duration::from_secs(10);
/// Connections open at once, in all and from one address.
const CROWD: usize = 64;
const EACH: usize = 16;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Method {
    Get,
    Post,
    Other,
}

/// Why there is no body to read.
#[derive(Debug, PartialEq)]
pub enum Body {
    TooLong,
    Broken,
}

pub struct Request {
    stream: TcpStream,
    pub method: Method,
    pub url: String,
    pub from: IpAddr,
    headers: Vec<(String, String)>,
    length: u64,
    /// What arrived along with the headers and belongs to the body.
    early: Vec<u8>,
    until: Instant,
}

/// Read some more, but never past `until`.
fn read_by(stream: &mut TcpStream, buf: &mut [u8], until: Instant) -> std::io::Result<usize> {
    let left = until.saturating_duration_since(Instant::now());
    if left.is_zero() {
        return Err(std::io::ErrorKind::TimedOut.into());
    }
    stream.set_read_timeout(Some(left))?;
    stream.read(buf)
}

impl Request {
    /// Read up to the end of the headers. The error is the code to answer with, or `None` when
    /// there is nobody worth answering.
    fn read(stream: &mut TcpStream, from: IpAddr) -> Result<Request, Option<u16>> {
        let until = Instant::now() + ARRIVE;
        let mut got: Vec<u8> = Vec::new();
        let mut buf = [0u8; 2048];
        loop {
            let n = read_by(stream, &mut buf, until).map_err(|_| None)?;
            if n == 0 {
                return Err(None);
            }
            got.extend_from_slice(&buf[..n]);
            let mut space = [httparse::EMPTY_HEADER; 64];
            let mut head = httparse::Request::new(&mut space);
            let end = match head.parse(&got) {
                Ok(httparse::Status::Complete(end)) if end <= HEAD => end,
                Ok(httparse::Status::Partial) if got.len() <= HEAD => continue,
                Ok(_) | Err(httparse::Error::TooManyHeaders) => return Err(Some(431)),
                Err(_) => return Err(Some(400)),
            };
            let headers: Vec<(String, String)> = head.headers.iter().map(|h| (h.name.to_string(), String::from_utf8_lossy(h.value).trim().to_string())).collect();
            let method = match head.method {
                Some("GET") => Method::Get,
                Some("POST") => Method::Post,
                _ => Method::Other,
            };
            let url = head.path.unwrap_or("/").to_string();
            // A body sent in chunks does not say how long it is. Nothing that talks to Glance needs that.
            if headers.iter().any(|(k, _)| k.eq_ignore_ascii_case("Transfer-Encoding")) {
                return Err(Some(411));
            }
            let mut lengths = headers.iter().filter(|(k, _)| k.eq_ignore_ascii_case("Content-Length")).map(|(_, v)| v.parse::<u64>());
            let length = match (lengths.next(), lengths.next()) {
                (None, _) => 0,
                (Some(Ok(n)), None) => n,
                _ => return Err(Some(400)),
            };
            let stream = stream.try_clone().map_err(|_| None)?;
            return Ok(Request { stream, method, url, from, headers, length, early: got.split_off(end), until });
        }
    }

    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers.iter().find(|(k, _)| k.eq_ignore_ascii_case(name)).map(|(_, v)| v.as_str())
    }

    /// The body, if it is no longer than `limit`. A longer one is refused before any of it is read.
    pub fn body(&mut self, limit: u64) -> Result<String, Body> {
        if self.length > limit {
            return Err(Body::TooLong);
        }
        let length = self.length as usize;
        if self.early.len() < length && self.header("Expect").is_some_and(|v| v.eq_ignore_ascii_case("100-continue")) {
            let _ = self.stream.set_write_timeout(Some(LEAVE));
            self.stream.write_all(b"HTTP/1.1 100 Continue\r\n\r\n").map_err(|_| Body::Broken)?;
        }
        let mut body = std::mem::take(&mut self.early);
        let mut buf = [0u8; 8192];
        while body.len() < length {
            match read_by(&mut self.stream, &mut buf, self.until) {
                Ok(n) if n > 0 => body.extend_from_slice(&buf[..n]),
                _ => return Err(Body::Broken),
            }
        }
        body.truncate(length);
        self.length = 0;
        String::from_utf8(body).map_err(|_| Body::Broken)
    }

    pub fn answer(mut self, code: u16, headers: &[(&str, &str)], body: &[u8]) {
        send(&mut self.stream, code, headers, body);
    }
}

fn send(stream: &mut TcpStream, code: u16, headers: &[(&str, &str)], body: &[u8]) {
    let why = match code {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        409 => "Conflict",
        410 => "Gone",
        411 => "Length Required",
        413 => "Content Too Large",
        422 => "Unprocessable Content",
        429 => "Too Many Requests",
        431 => "Request Header Fields Too Large",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        _ => "Answer",
    };
    let mut out = format!("HTTP/1.1 {code} {why}\r\nContent-Length: {}\r\nConnection: close\r\n", body.len());
    for (k, v) in headers {
        out.push_str(&format!("{k}: {v}\r\n"));
    }
    out.push_str("\r\n");
    let mut out = out.into_bytes();
    out.extend_from_slice(body);

    let until = Instant::now() + LEAVE;
    let mut rest = &out[..];
    while !rest.is_empty() {
        let left = until.saturating_duration_since(Instant::now());
        if left.is_zero() || stream.set_write_timeout(Some(left)).is_err() {
            return;
        }
        match stream.write(rest) {
            Ok(n) if n > 0 => rest = &rest[n..],
            _ => return,
        }
    }
    // Closing with part of the request unread makes the system throw away the answer before the
    // other side has seen it. So say this side is done, and take in a little more first.
    let _ = stream.shutdown(Shutdown::Write);
    let until = Instant::now() + Duration::from_secs(1);
    let (mut buf, mut more) = ([0u8; 8192], 1024 * 1024usize);
    while more > 0 {
        match read_by(stream, &mut buf, until) {
            Ok(n) if n > 0 => more = more.saturating_sub(n),
            _ => return,
        }
    }
}

/// Connections open now, by address.
type Open = Arc<Mutex<HashMap<IpAddr, usize>>>;

/// One connection's place. Given back when it is dropped, whatever became of the connection.
struct Place(Open, IpAddr);
impl Place {
    fn take(open: &Open, from: IpAddr) -> Option<Place> {
        let mut all = open.lock().unwrap_or_else(|e| e.into_inner());
        if all.values().sum::<usize>() >= CROWD || all.get(&from).copied().unwrap_or(0) >= EACH {
            return None;
        }
        *all.entry(from).or_default() += 1;
        Some(Place(open.clone(), from))
    }
}
impl Drop for Place {
    fn drop(&mut self) {
        let mut all = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(n) = all.get_mut(&self.1) {
            *n -= 1;
            if *n == 0 {
                all.remove(&self.1);
            }
        }
    }
}

/// Answer requests for as long as the app runs. Each has a thread of its own, so a slow one holds
/// up nobody else.
pub fn serve(listener: TcpListener, handle: impl Fn(Request) + Send + Sync + 'static) {
    let handle = Arc::new(handle);
    let open = Open::default();
    for stream in listener.incoming() {
        let Ok(mut stream) = stream else {
            std::thread::sleep(Duration::from_millis(50)); // out of sockets, say: do not spin
            continue;
        };
        let Ok(from) = stream.peer_addr().map(|a| a.ip()) else { continue };
        let Some(place) = Place::take(&open, from) else { continue };
        let handle = handle.clone();
        let _ = std::thread::Builder::new().name("remote".into()).spawn(move || {
            let _place = place;
            match Request::read(&mut stream, from) {
                Ok(req) => handle(req),
                Err(Some(code)) => send(&mut stream, code, &[("Content-Type", "text/plain")], b"Glance did not understand that request"),
                Err(None) => {}
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A server that answers with the body it was sent.
    fn echo() -> std::net::SocketAddr {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let at = l.local_addr().unwrap();
        std::thread::spawn(move || {
            serve(l, |mut r| match r.body(100) {
                Ok(b) => r.answer(200, &[], b.as_bytes()),
                Err(Body::TooLong) => r.answer(413, &[], b""),
                Err(Body::Broken) => r.answer(400, &[], b""),
            })
        });
        at
    }
    fn say(at: std::net::SocketAddr, text: &str) -> String {
        let mut c = TcpStream::connect(at).unwrap();
        c.write_all(text.as_bytes()).unwrap();
        c.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        let mut out = String::new();
        let _ = c.read_to_string(&mut out);
        out
    }
    fn code(at: std::net::SocketAddr, text: &str) -> String {
        say(at, text).split(' ').nth(1).unwrap_or("none").to_string()
    }

    #[test]
    fn a_body_arrives_whole_even_in_pieces() {
        let at = echo();
        let mut c = TcpStream::connect(at).unwrap();
        for piece in ["POST / HT", "TP/1.1\r\ncontent-length: 5\r\n", "\r\nab", "cde"] {
            c.write_all(piece.as_bytes()).unwrap();
            std::thread::sleep(Duration::from_millis(30));
        }
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        assert!(out.starts_with("HTTP/1.1 200 ") && out.ends_with("\r\n\r\nabcde"), "{out}");
    }

    #[test]
    fn a_claimed_size_costs_nothing() {
        let at = echo();
        for n in ["101", "1000000000000000", "18446744073709551615"] {
            assert_eq!(code(at, &format!("POST / HTTP/1.1\r\nContent-Length: {n}\r\n\r\nabc")), "413", "{n}");
        }
        assert_eq!(code(at, "GET / HTTP/1.1\r\n\r\n"), "200");
    }

    #[test]
    fn odd_requests_are_turned_away() {
        let at = echo();
        assert_eq!(code(at, "POST / HTTP/1.1\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n"), "411");
        assert_eq!(code(at, "POST / HTTP/1.1\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\nab"), "400");
        assert_eq!(code(at, "POST / HTTP/1.1\r\nContent-Length: -1\r\n\r\n"), "400");
        assert_eq!(code(at, "nonsense\r\n\r\n"), "400");
        assert_eq!(code(at, &format!("GET / HTTP/1.1\r\nX: {}\r\n\r\n", "x".repeat(HEAD))), "431");
        assert_eq!(code(at, &format!("GET / HTTP/1.1\r\n{}\r\n", "X: y\r\n".repeat(65))), "431");
    }

    #[test]
    fn curl_is_told_to_go_on() {
        let at = echo();
        assert!(say(at, "POST / HTTP/1.1\r\nExpect: 100-continue\r\nContent-Length: 2\r\n\r\n").starts_with("HTTP/1.1 100 Continue\r\n\r\n"));
    }

    #[test]
    fn one_address_cannot_take_every_place() {
        let open = Open::default();
        let ip = |n: u8| IpAddr::from([192, 168, 1, n]);
        let held: Vec<_> = (0..EACH).map(|_| Place::take(&open, ip(1)).unwrap()).collect();
        assert!(Place::take(&open, ip(1)).is_none());
        assert!(Place::take(&open, ip(2)).is_some());
        drop(held);
        assert!(open.lock().unwrap().is_empty());
    }
}
