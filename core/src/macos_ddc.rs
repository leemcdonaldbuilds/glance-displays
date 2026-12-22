//! Monitor inputs and power on macOS, over DDC/CI.
//!
//! Apple silicon only. macOS has no public call for talking to a monitor over the display cable.
//! On Apple silicon the system's own display driver offers one (IOAVService) that every tool of
//! this kind uses. It is looked up by name while running, so Glance still starts on a Mac or a
//! macOS that does not have it, and simply reports that no monitor can be switched.
//!
//! Intel Macs use a different, older route (IOFramebuffer) that is not written yet, because there
//! was no Intel Mac to try it on.
//!
//! What stops it working even on Apple silicon:
//!
//! * The built-in HDMI socket of the first Apple silicon Macs does not pass the commands on.
//! * Many docks, DisplayLink adapters and some HDMI adapters do not either.
//! * TVs ignore them.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]
#![allow(non_snake_case)]

use crate::macos_impl::{cf_release, cf_text, Ref};
use std::ffi::{c_char, c_void, CStr};
use std::ptr::null;
use std::sync::Mutex;
use std::time::Duration;

#[cfg_attr(target_os = "macos", link(name = "IOKit", kind = "framework"))]
extern "C" {
    fn IOServiceMatching(name: *const c_char) -> Ref;
    fn IOServiceNameMatching(name: *const c_char) -> Ref;
    fn IORegistryEntryGetName(entry: u32, name: *mut c_char) -> i32;
    fn IORegistryEntryGetChildIterator(entry: u32, plane: *const c_char, iterator: *mut u32) -> i32;
    fn IOServiceGetMatchingServices(main_port: u32, matching: Ref, existing: *mut u32) -> i32;
    fn IOIteratorNext(iterator: u32) -> u32;
    fn IOObjectRelease(object: u32) -> i32;
    fn IORegistryEntryGetParentEntry(entry: u32, plane: *const c_char, parent: *mut u32) -> i32;
    fn IORegistryEntryCreateCFProperty(entry: u32, key: Ref, allocator: Ref, options: u32) -> Ref;
    fn IORegistryEntryGetPath(entry: u32, plane: *const c_char, path: *mut c_char) -> i32;
}

#[cfg_attr(target_os = "macos", link(name = "CoreFoundation", kind = "framework"))]
extern "C" {
    fn CFGetTypeID(object: Ref) -> usize;
    fn CFDictionaryGetTypeID() -> usize;
    fn CFStringGetTypeID() -> usize;
    fn CFNumberGetTypeID() -> usize;
    fn CFDictionaryGetValue(dict: Ref, key: Ref) -> Ref;
    fn CFNumberGetValue(number: Ref, kind: isize, out: *mut c_void) -> u8;
    fn CFStringCreateWithCString(allocator: Ref, text: *const c_char, encoding: u32) -> Ref;
}

extern "C" {
    fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
}
const RTLD_DEFAULT: *mut c_void = -2isize as *mut c_void;
const UTF8: u32 = 0x0800_0100;
/// "A 64-bit whole number", for CFNumberGetValue.
const SINT64: isize = 4;
const SERVICE_PLANE: &CStr = c"IOService";

/// The monitor's address on the cable, and the address Glance speaks from. Both are fixed by DDC/CI.
const MONITOR: u32 = 0x37;
const HOST: u32 = 0x51;

type CreateFn = unsafe extern "C" fn(Ref, u32) -> Ref;
type ReadFn = unsafe extern "C" fn(Ref, u32, u32, *mut c_void, u32) -> i32;
type WriteFn = unsafe extern "C" fn(Ref, u32, u32, *const c_void, u32) -> i32;

/// The three system calls, if this Mac has them.
#[derive(Clone, Copy)]
struct Calls {
    create: CreateFn,
    read: ReadFn,
    write: WriteFn,
}

fn calls() -> Option<Calls> {
    unsafe {
        let create = dlsym(RTLD_DEFAULT, c"IOAVServiceCreateWithService".as_ptr());
        let read = dlsym(RTLD_DEFAULT, c"IOAVServiceReadI2C".as_ptr());
        let write = dlsym(RTLD_DEFAULT, c"IOAVServiceWriteI2C".as_ptr());
        if create.is_null() || read.is_null() || write.is_null() {
            return None;
        }
        Some(Calls { create: std::mem::transmute::<*mut c_void, CreateFn>(create), read: std::mem::transmute::<*mut c_void, ReadFn>(read), write: std::mem::transmute::<*mut c_void, WriteFn>(write) })
    }
}

/// True where this Mac can talk to monitors at all. False on Intel Macs.
pub fn available() -> bool {
    calls().is_some()
}

/// A text key for looking things up in the system's device list. Released when dropped.
struct Key(Ref);

impl Key {
    fn new(name: &CStr) -> Key {
        Key(unsafe { CFStringCreateWithCString(null(), name.as_ptr(), UTF8) })
    }
}

impl Drop for Key {
    fn drop(&mut self) {
        unsafe { cf_release(self.0) }
    }
}

unsafe fn is_dict(object: Ref) -> bool {
    !object.is_null() && CFGetTypeID(object) == CFDictionaryGetTypeID()
}

/// A value from a system dictionary. Not retained: only good while the dictionary is.
unsafe fn value(dict: Ref, name: &CStr) -> Ref {
    if !is_dict(dict) {
        return null();
    }
    CFDictionaryGetValue(dict, Key::new(name).0)
}

unsafe fn number(object: Ref) -> Option<i64> {
    if object.is_null() || CFGetTypeID(object) != CFNumberGetTypeID() {
        return None;
    }
    let mut out = 0i64;
    (CFNumberGetValue(object, SINT64, &mut out as *mut i64 as *mut c_void) != 0).then_some(out)
}

unsafe fn text(object: Ref) -> Option<String> {
    if object.is_null() || CFGetTypeID(object) != CFStringGetTypeID() {
        return None;
    }
    cf_text(object)
}

/// One property of a device, as the caller's to release.
unsafe fn property(entry: u32, name: &CStr) -> Ref {
    IORegistryEntryCreateCFProperty(entry, Key::new(name).0, null(), 0)
}

/// One external display socket that has a monitor on it and a way to talk to that monitor.
pub struct Socket {
    /// The system's handle for the talking end. Released when dropped.
    service: u32,
    /// What the monitor says it is, in the numbers CoreGraphics also reports.
    pub vendor: u32,
    pub model: u32,
    pub serial: u32,
    pub name: Option<String>,
    /// "DP" or "HDMI": what the monitor end of the cable is.
    pub downstream: Option<String>,
    /// Where the socket's display driver sits in the system's device list.
    pub location: String,
}

impl Drop for Socket {
    fn drop(&mut self) {
        unsafe {
            IOObjectRelease(self.service);
        }
    }
}

/// Every external socket with a monitor on it. Empty on Macs without the calls.
pub fn sockets() -> Vec<Socket> {
    let mut out = Vec::new();
    if !available() {
        return out;
    }
    unsafe {
        let mut iterator = 0u32;
        // The matching dictionary is used up by the call, so it is not released here.
        if IOServiceGetMatchingServices(0, IOServiceMatching(c"DCPAVServiceProxy".as_ptr()), &mut iterator) != 0 {
            return out;
        }
        loop {
            let service = IOIteratorNext(iterator);
            if service == 0 {
                break;
            }
            let place = property(service, c"Location");
            let external = text(place).as_deref() == Some("External");
            cf_release(place);
            match external.then(|| describe(service)).flatten() {
                Some(socket) => out.push(socket),
                None => {
                    IOObjectRelease(service);
                }
            }
        }
        IOObjectRelease(iterator);
    }
    out
}

/// The notes the system keeps on a display driver about the monitor plugged into it, as the
/// caller's to release. Null for anything that is not a display driver, or has no monitor.
unsafe fn notes(entry: u32) -> Ref {
    let about = property(entry, c"DisplayAttributes");
    if is_dict(about) {
        return about;
    }
    cf_release(about);
    null()
}

unsafe fn name_of(entry: u32) -> String {
    let mut name = [0 as c_char; 128];
    if IORegistryEntryGetName(entry, name.as_mut_ptr()) != 0 {
        return String::new();
    }
    CStr::from_ptr(name.as_ptr()).to_string_lossy().into_owned()
}

/// Find the display driver that goes with a talking end, as (driver, its notes), both the
/// caller's to release.
///
/// The two sit in different branches of the system's device list. What joins them is a name:
/// the talking end hangs off something called "dispext1:dcpav-service-epic:0", and the driver
/// hangs off the device called "dispext1".
unsafe fn driver_of(service: u32) -> Option<(u32, Ref)> {
    let mut parent = 0u32;
    if IORegistryEntryGetParentEntry(service, SERVICE_PLANE.as_ptr(), &mut parent) != 0 || parent == 0 {
        return None;
    }
    let name = name_of(parent);
    IOObjectRelease(parent);
    let pipe = std::ffi::CString::new(name.split(':').next().filter(|p| !p.is_empty())?).ok()?;
    let mut devices = 0u32;
    if IOServiceGetMatchingServices(0, IOServiceNameMatching(pipe.as_ptr()), &mut devices) != 0 {
        return None;
    }
    let mut found = None;
    loop {
        let device = IOIteratorNext(devices);
        if device == 0 {
            break;
        }
        let mut children = 0u32;
        if found.is_none() && IORegistryEntryGetChildIterator(device, SERVICE_PLANE.as_ptr(), &mut children) == 0 {
            loop {
                let child = IOIteratorNext(children);
                if child == 0 {
                    break;
                }
                let about = if found.is_none() { notes(child) } else { null() };
                if about.is_null() {
                    IOObjectRelease(child);
                } else {
                    found = Some((child, about));
                }
            }
            IOObjectRelease(children);
        }
        IOObjectRelease(device);
    }
    IOObjectRelease(devices);
    found
}

/// What is plugged into the socket a talking end belongs to. Nothing when the socket is empty.
unsafe fn describe(service: u32) -> Option<Socket> {
    let (driver, about) = driver_of(service)?;
    let product = value(about, c"ProductAttributes");
    let num = |name: &CStr| number(value(product, name)).unwrap_or(0) as u32;
    let transport = property(driver, c"Transport");
    let mut path = [0 as c_char; 512];
    let location = if IORegistryEntryGetPath(driver, SERVICE_PLANE.as_ptr(), path.as_mut_ptr()) == 0 { CStr::from_ptr(path.as_ptr()).to_string_lossy().into_owned() } else { String::new() };
    let socket = Socket {
        service,
        vendor: num(c"LegacyManufacturerID"),
        model: num(c"ProductID"),
        serial: num(c"SerialNumber"),
        name: text(value(product, c"ProductName")),
        downstream: text(value(transport, c"Downstream")),
        location,
    };
    cf_release(transport);
    cf_release(about);
    IOObjectRelease(driver);
    Some(socket)
}

/// Where macOS says a display's driver sits in its device list, which is the surest way to tell
/// which socket a display is on. Not every macOS has the call; then there is no answer.
pub fn location_of(display: u32) -> Option<String> {
    unsafe {
        let call = dlsym(RTLD_DEFAULT, c"CoreDisplay_DisplayCreateInfoDictionary".as_ptr());
        if call.is_null() {
            return None;
        }
        let call: unsafe extern "C" fn(u32) -> Ref = std::mem::transmute(call);
        let about = call(display);
        let place = text(value(about, c"IODisplayLocation"));
        cf_release(about);
        place
    }
}

/// The socket a display is on. `display` is CoreGraphics' number for it and the other three are
/// what CoreGraphics reports about it. Gives nothing when two sockets fit equally well, because
/// switching the wrong monitor is worse than switching none.
pub fn socket_for(all: &[Socket], display: u32, vendor: u32, model: u32, serial: u32) -> Option<&Socket> {
    if let Some(place) = location_of(display).filter(|p| !p.is_empty()) {
        if let Some(s) = all.iter().find(|s| s.location == place) {
            return Some(s);
        }
    }
    // macOS would not say where the display is, so go by what the monitor says about itself.
    let same: Vec<&Socket> = all.iter().filter(|s| s.vendor == vendor && s.model == model).collect();
    if same.len() <= 1 {
        return same.first().copied();
    }
    let mut by_serial = same.into_iter().filter(|s| s.serial == serial);
    match (by_serial.next(), by_serial.next()) {
        (Some(s), None) => Some(s),
        _ => None,
    }
}

// ---------------------------------------------------------------------------
// Talking to one monitor
// ---------------------------------------------------------------------------

/// Only one conversation at a time. Two at once on the same cable garble each other.
static BUS: Mutex<()> = Mutex::new(());

/// An open line to one monitor.
pub struct Line {
    calls: Calls,
    av: Ref,
}

impl Drop for Line {
    fn drop(&mut self) {
        unsafe { cf_release(self.av) }
    }
}

fn pause(ms: u64) {
    std::thread::sleep(Duration::from_millis(ms));
}

impl Line {
    pub fn open(socket: &Socket) -> Option<Line> {
        let calls = calls()?;
        let av = unsafe { (calls.create)(null(), socket.service) };
        (!av.is_null()).then_some(Line { calls, av })
    }

    /// Send one message. Sent twice, a moment apart, because monitors often miss the first.
    fn send(&self, message: &[u8]) -> bool {
        let packet = crate::parse::ddc_packet(message);
        let mut sent = false;
        for _ in 0..2 {
            pause(10);
            sent |= unsafe { (self.calls.write)(self.av, MONITOR, HOST, packet.as_ptr() as *const c_void, packet.len() as u32) } == 0;
        }
        sent
    }

    /// Send a question and read the answer, trying again if the monitor answers with nonsense.
    fn ask(&self, question: &[u8], longest: usize) -> Option<Vec<u8>> {
        for _ in 0..4 {
            if self.send(question) {
                pause(50);
                let mut reply = vec![0u8; longest];
                let read = unsafe { (self.calls.read)(self.av, MONITOR, HOST, reply.as_mut_ptr() as *mut c_void, reply.len() as u32) } == 0;
                if let Some(answer) = read.then(|| crate::parse::ddc_reply(&reply)).flatten() {
                    return Some(answer);
                }
            }
            pause(40);
        }
        None
    }

    /// Read one setting: what it is now and the most it can be.
    pub fn get(&self, code: u8) -> Option<(u16, u16)> {
        let _bus = BUS.lock().unwrap_or_else(|e| e.into_inner());
        crate::parse::ddc_value(&self.ask(&[0x01, code], 12)?, code)
    }

    /// Change one setting. Monitors do not confirm, so true only means it was sent.
    pub fn set(&self, code: u8, value: u16) -> bool {
        let _bus = BUS.lock().unwrap_or_else(|e| e.into_inner());
        self.send(&[0x03, code, (value >> 8) as u8, value as u8])
    }

    /// What the monitor says it supports, in its own wording. It arrives a few dozen letters at
    /// a time, so this takes a second or two.
    pub fn capabilities(&self) -> Option<String> {
        let _bus = BUS.lock().unwrap_or_else(|e| e.into_inner());
        let mut all: Vec<u8> = Vec::new();
        // 4096 letters is several times the longest answer any monitor gives.
        while all.len() < 4096 {
            let at = all.len() as u16;
            let answer = self.ask(&[0xF3, (at >> 8) as u8, at as u8], 40)?;
            let piece = crate::parse::ddc_caps_piece(&answer, at)?;
            if piece.is_empty() {
                break;
            }
            all.extend_from_slice(piece);
            pause(50);
        }
        let text = String::from_utf8_lossy(&all).trim_end_matches('\0').trim().to_string();
        (!text.is_empty()).then_some(text)
    }
}
