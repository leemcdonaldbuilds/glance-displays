//! macOS, through CoreGraphics' display configuration calls.
//!
//! The system calls are declared here by hand rather than taken from a crate: they are plain C,
//! have not changed in many years, and this way the exact shape Glance relies on is in one place.
//!
//! Things that differ from Windows:
//!
//! * Turning a display off. macOS has no public way to switch off a display that stays plugged
//!   in. The private call that does it (CGSConfigureDisplayEnabled) makes the display vanish
//!   from every list, so there would be no sure way to turn it back on. Glance instead makes an
//!   "off" display mirror the main one, which is public, safe and easy to undo. The display
//!   still shows a picture (a copy of the main display) but takes no desktop space. A display
//!   that mirrors another is reported as not in use.
//! * Positions and sizes are in points, the unit macOS lays the desktop out in. On a Retina
//!   display a point is two pixels.
//! * Scale. macOS has no text size percentage. A display instead offers some sizes in a sharp
//!   form (200) and a plain form (100); that choice is what `scale` reads and sets.
//! * Rotation can be read but not set: there is no public call for it.
//! * Monitor inputs and power (DDC/CI) work on Apple silicon only, and live in `macos_ddc`.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]
#![allow(non_upper_case_globals, non_snake_case)]

use crate::macos_ddc::{self, Line, Socket};
use crate::{DdcInfo, DisplayInfo, Mode, Settings, Target, VCP_INPUT, VCP_POWER};
use std::collections::HashMap;
use std::ffi::{c_char, c_void, CStr};
use std::ptr::{addr_of, null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

type DisplayId = u32;
type CGError = i32;
/// Any CoreFoundation or CoreGraphics object.
pub(crate) type Ref = *const c_void;
type Config = *mut c_void;

#[repr(C)]
#[derive(Clone, Copy)]
struct CGPoint {
    x: f64,
    y: f64,
}

#[repr(C)]
#[derive(Clone, Copy)]
struct CGSize {
    width: f64,
    height: f64,
}

#[repr(C)]
#[derive(Clone, Copy)]
struct CGRect {
    origin: CGPoint,
    size: CGSize,
}

/// Stands for a system table Glance only ever points at.
#[repr(C)]
struct Opaque {
    _private: [u8; 0],
}

#[cfg_attr(target_os = "macos", link(name = "CoreGraphics", kind = "framework"))]
extern "C" {
    fn CGGetOnlineDisplayList(max: u32, displays: *mut DisplayId, count: *mut u32) -> CGError;
    fn CGDisplayBounds(display: DisplayId) -> CGRect;
    fn CGDisplayIsMain(display: DisplayId) -> u32;
    fn CGDisplayIsActive(display: DisplayId) -> u32;
    fn CGDisplayIsBuiltin(display: DisplayId) -> u32;
    fn CGDisplayMirrorsDisplay(display: DisplayId) -> DisplayId;
    fn CGDisplayVendorNumber(display: DisplayId) -> u32;
    fn CGDisplayModelNumber(display: DisplayId) -> u32;
    fn CGDisplaySerialNumber(display: DisplayId) -> u32;
    fn CGDisplayUnitNumber(display: DisplayId) -> u32;
    fn CGDisplayRotation(display: DisplayId) -> f64;

    fn CGDisplayCopyDisplayMode(display: DisplayId) -> Ref;
    fn CGDisplayCopyAllDisplayModes(display: DisplayId, options: Ref) -> Ref;
    fn CGDisplayModeRelease(mode: Ref);
    fn CGDisplayModeGetWidth(mode: Ref) -> usize;
    fn CGDisplayModeGetHeight(mode: Ref) -> usize;
    fn CGDisplayModeGetPixelWidth(mode: Ref) -> usize;
    fn CGDisplayModeGetRefreshRate(mode: Ref) -> f64;
    fn CGDisplayModeGetIODisplayModeID(mode: Ref) -> i32;
    fn CGDisplayModeIsUsableForDesktopGUI(mode: Ref) -> bool;
    static kCGDisplayShowDuplicateLowResolutionModes: Ref;

    fn CGBeginDisplayConfiguration(config: *mut Config) -> CGError;
    fn CGConfigureDisplayOrigin(config: Config, display: DisplayId, x: i32, y: i32) -> CGError;
    fn CGConfigureDisplayWithDisplayMode(config: Config, display: DisplayId, mode: Ref, options: Ref) -> CGError;
    fn CGConfigureDisplayMirrorOfDisplay(config: Config, display: DisplayId, master: DisplayId) -> CGError;
    fn CGCompleteDisplayConfiguration(config: Config, option: u32) -> CGError;
    fn CGCancelDisplayConfiguration(config: Config) -> CGError;

    fn CGColorSpaceCreateDeviceRGB() -> Ref;
    fn CGColorSpaceRelease(space: Ref);
    fn CGBitmapContextCreate(data: *mut c_void, width: usize, height: usize, bits_per_part: usize, bytes_per_row: usize, space: Ref, info: u32) -> Ref;
    fn CGContextDrawImage(context: Ref, rect: CGRect, image: Ref);
    fn CGContextRelease(context: Ref);
    fn CGImageRelease(image: Ref);
}

#[cfg_attr(target_os = "macos", link(name = "CoreFoundation", kind = "framework"))]
extern "C" {
    fn CFRelease(object: Ref);
    fn CFArrayGetCount(array: Ref) -> isize;
    fn CFArrayGetValueAtIndex(array: Ref, index: isize) -> Ref;
    fn CFDictionaryCreate(allocator: Ref, keys: *const Ref, values: *const Ref, count: isize, key_rules: Ref, value_rules: Ref) -> Ref;
    fn CFStringCreateWithCString(allocator: Ref, text: *const c_char, encoding: u32) -> Ref;
    fn CFStringGetLength(string: Ref) -> isize;
    fn CFStringGetMaximumSizeForEncoding(length: isize, encoding: u32) -> isize;
    fn CFStringGetCString(string: Ref, buffer: *mut c_char, size: isize, encoding: u32) -> u8;
    static kCFBooleanTrue: Ref;
    static kCFTypeDictionaryKeyCallBacks: Opaque;
    static kCFTypeDictionaryValueCallBacks: Opaque;
}

// AppKit is only used for display names, by sending messages by name, so nothing is imported
// from it. It is listed so that it is loaded.
#[cfg_attr(target_os = "macos", link(name = "AppKit", kind = "framework"))]
extern "C" {}

#[cfg_attr(target_os = "macos", link(name = "objc"))]
extern "C" {
    fn objc_getClass(name: *const c_char) -> *mut c_void;
    fn sel_registerName(name: *const c_char) -> *mut c_void;
    fn objc_msgSend();
    fn objc_autoreleasePoolPush() -> *mut c_void;
    fn objc_autoreleasePoolPop(pool: *mut c_void);
}

extern "C" {
    /// Looks a system function up by name while running. Used for the few calls that newer or
    /// older versions of macOS may not have, so that Glance still starts without them.
    fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
}
/// "Search everything already loaded", from dlfcn.h.
const RTLD_DEFAULT: *mut c_void = -2isize as *mut c_void;

const UTF8: u32 = 0x0800_0100;
/// Make the change last beyond this login, as the system's own settings do.
const PERMANENTLY: u32 = 2;

/// Copy the text out of a system string. Does not release it.
pub(crate) unsafe fn cf_text(string: Ref) -> Option<String> {
    if string.is_null() {
        return None;
    }
    let size = CFStringGetMaximumSizeForEncoding(CFStringGetLength(string), UTF8) + 1;
    let mut buffer = vec![0u8; size.max(1) as usize];
    if CFStringGetCString(string, buffer.as_mut_ptr() as *mut c_char, size, UTF8) == 0 {
        return None;
    }
    Some(CStr::from_bytes_until_nul(&buffer).ok()?.to_string_lossy().into_owned())
}

pub(crate) unsafe fn cf_release(object: Ref) {
    if !object.is_null() {
        CFRelease(object);
    }
}

// ---------------------------------------------------------------------------
// Which displays there are
// ---------------------------------------------------------------------------

struct Disp {
    did: DisplayId,
    /// Stable id, see `list`.
    id: String,
    /// Part of the desktop in its own right, not a copy of another display.
    on: bool,
}

/// Every display that is plugged in, with an id that stays the same across restarts.
///
/// The number macOS itself uses for a display can change between restarts and ports. The id is
/// built from what the monitor says about itself instead: maker, model and serial number. Many
/// monitors report no serial; then the graphics output it is on tells two of the same model apart.
fn list() -> Result<Vec<Disp>, String> {
    let mut dids = [0 as DisplayId; 32];
    let mut count = 0u32;
    let code = unsafe { CGGetOnlineDisplayList(dids.len() as u32, dids.as_mut_ptr(), &mut count) };
    if code != 0 {
        return Err(format!("macOS would not list the displays (error {code})"));
    }
    let dids = &dids[..(count as usize).min(dids.len())];
    let base: Vec<(String, bool)> = dids
        .iter()
        .map(|&d| unsafe {
            let serial = CGDisplaySerialNumber(d);
            (format!("{:04x}-{:04x}-{:08x}", CGDisplayVendorNumber(d), CGDisplayModelNumber(d), serial), serial != 0)
        })
        .collect();
    Ok(dids
        .iter()
        .zip(&base)
        .map(|(&did, (id, has_serial))| unsafe {
            let unique = *has_serial && base.iter().filter(|b| &b.0 == id).count() == 1;
            Disp { did, id: if unique { id.clone() } else { format!("{id}-u{}", CGDisplayUnitNumber(did)) }, on: CGDisplayIsActive(did) != 0 && CGDisplayMirrorsDisplay(did) == 0 }
        })
        .collect())
}

fn find(all: &[Disp], display_id: &str) -> Result<DisplayId, String> {
    let d = all.iter().find(|d| d.id == display_id).ok_or("That display is not connected")?;
    if !d.on {
        return Err("That display is not in use right now, so its settings cannot be read or changed".into());
    }
    Ok(d.did)
}

type Id = *mut c_void;

/// Send an Objective-C message that takes nothing and gives back an object.
unsafe fn send(object: Id, name: &CStr) -> Id {
    let call: unsafe extern "C" fn(Id, Id) -> Id = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
    call(object, sel_registerName(name.as_ptr()))
}

/// The names macOS shows for the displays in use, by display number.
fn screen_names() -> HashMap<DisplayId, String> {
    let mut names = HashMap::new();
    unsafe {
        let pool = objc_autoreleasePoolPush();
        let screens = send(objc_getClass(c"NSScreen".as_ptr()), c"screens");
        let count: unsafe extern "C" fn(Id, Id) -> usize = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let item: unsafe extern "C" fn(Id, Id, usize) -> Id = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let with: unsafe extern "C" fn(Id, Id, Id) -> Id = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let answers: unsafe extern "C" fn(Id, Id, Id) -> u8 = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let number: unsafe extern "C" fn(Id, Id) -> u32 = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let key = CFStringCreateWithCString(null(), c"NSScreenNumber".as_ptr(), UTF8);
        let total = if screens.is_null() { 0 } else { count(screens, sel_registerName(c"count".as_ptr())) };
        for i in 0..total {
            let screen = item(screens, sel_registerName(c"objectAtIndex:".as_ptr()), i);
            // Display names arrived in macOS 10.15. Before that there is nothing to ask.
            if screen.is_null() || answers(screen, sel_registerName(c"respondsToSelector:".as_ptr()), sel_registerName(c"localizedName".as_ptr())) == 0 {
                break;
            }
            let about = send(screen, c"deviceDescription");
            let which = with(about, sel_registerName(c"objectForKey:".as_ptr()), key as Id);
            let text = send(send(screen, c"localizedName"), c"UTF8String") as *const c_char;
            if !which.is_null() && !text.is_null() {
                names.insert(number(which, sel_registerName(c"unsignedIntValue".as_ptr())), CStr::from_ptr(text).to_string_lossy().into_owned());
            }
        }
        cf_release(key);
        objc_autoreleasePoolPop(pool);
    }
    names
}

/// Names seen so far, by stable id. macOS only names displays that are in use, so a display
/// that has been turned off keeps the name it had.
static NAMES: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);

/// Every display that is connected, whether or not it is part of the desktop.
pub fn displays() -> Result<Vec<DisplayInfo>, String> {
    let all = list()?;
    let fresh = screen_names();
    let sockets = macos_ddc::sockets();
    let mut known = NAMES.lock().unwrap();
    let known = known.get_or_insert_with(HashMap::new);
    let mut out: Vec<DisplayInfo> = Vec::new();
    for d in &all {
        if let Some(name) = fresh.get(&d.did) {
            known.insert(d.id.clone(), name.clone());
        }
        let (vendor, model, builtin) = unsafe { (CGDisplayVendorNumber(d.did), CGDisplayModelNumber(d.did), CGDisplayIsBuiltin(d.did) != 0) };
        let name = known.get(&d.id).cloned().unwrap_or_else(|| if builtin { "Built-in Display".to_string() } else { format!("Display {model}") });
        let mut info = DisplayInfo {
            id: d.id.clone(),
            name,
            // Known on Apple silicon, from the monitor end of the cable. Not known on Intel.
            connector: if builtin {
                "Built-in"
            } else {
                match socket_of(&sockets, d.did).and_then(|s| s.downstream.as_deref()) {
                    Some("DP") => "DisplayPort",
                    Some("HDMI") => "HDMI",
                    _ => "Other",
                }
            }
            .to_string(),
            // Windows reports the maker code with its two bytes the other way round; match it.
            manufacturer_id: (vendor as u16).swap_bytes(),
            product_code: model as u16,
            active: d.on,
            primary: false,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            refresh_hz: 0.0,
        };
        if d.on {
            let b = unsafe { CGDisplayBounds(d.did) };
            (info.x, info.y, info.width, info.height) = (b.origin.x as i32, b.origin.y as i32, b.size.width as u32, b.size.height as u32);
            info.primary = unsafe { CGDisplayIsMain(d.did) } != 0;
            info.refresh_hz = current_of(d.did).map(|m| (m.hz * 100.0).round() / 100.0).unwrap_or(0.0);
        }
        out.push(info);
    }
    out.sort_by_key(|d| (!d.active, d.x));
    Ok(out)
}

/// The socket a display is on, for talking to the monitor. See `macos_ddc`.
fn socket_of(sockets: &[Socket], did: DisplayId) -> Option<&Socket> {
    let (vendor, model, serial) = unsafe { (CGDisplayVendorNumber(did), CGDisplayModelNumber(did), CGDisplaySerialNumber(did)) };
    macos_ddc::socket_for(sockets, did, vendor, model, serial)
}

/// What each monitor said it supports, by stable id. Asking takes a second or more per monitor,
/// and the answer only changes when the monitors do, so it is asked once and remembered.
static CAPS: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);

/// Forget what monitors said they support. Call when displays are added or removed.
pub fn forget_capabilities() {
    *CAPS.lock().unwrap() = None;
}

/// Ask each monitor in use what it supports over DDC/CI. Read-only. A monitor that cannot be
/// reached, or does not answer, is left out.
pub fn ddc_monitors() -> Vec<DdcInfo> {
    let Ok(all) = list() else { return Vec::new() };
    let sockets = macos_ddc::sockets();
    let mut out = Vec::new();
    // Only displays with a place of their own on the desktop: the window matches these answers
    // to displays by position, and a display that copies another has that other one's position.
    for d in all.iter().filter(|d| d.on) {
        let Some(socket) = socket_of(&sockets, d.did) else { continue };
        let Some(line) = Line::open(socket) else { continue };
        let Some((input, _)) = line.get(VCP_INPUT) else { continue };
        let known = CAPS.lock().unwrap().as_ref().and_then(|c| c.get(&d.id).cloned());
        let caps = known.or_else(|| {
            let caps = line.capabilities()?;
            CAPS.lock().unwrap().get_or_insert_with(HashMap::new).insert(d.id.clone(), caps.clone());
            Some(caps)
        });
        let (model, inputs) = crate::parse::raw_caps(caps.as_deref().unwrap_or(""));
        let b = unsafe { CGDisplayBounds(d.did) };
        out.push(DdcInfo {
            description: socket.name.clone().unwrap_or_default(),
            desktop_x: b.origin.x as i32,
            desktop_y: b.origin.y as i32,
            model,
            // Some monitors put other things in the top half of the answer. The input is the low byte.
            input: Some(input as u8),
            inputs,
            power: line.get(VCP_POWER).map(|(now, _)| now as u8),
        });
    }
    out
}

/// Send one DDC/CI setting to a display, for example input source (0x60) or power (0xD6).
pub fn set_vcp(display_id: &str, code: u8, value: u8) -> Result<(), String> {
    let all = list()?;
    let d = all.iter().find(|d| d.id == display_id).ok_or("That display is not connected")?;
    if !macos_ddc::available() {
        return Err("Switching a monitor's input or power only works on Macs with Apple silicon for now".into());
    }
    let sockets = macos_ddc::sockets();
    let unreachable = "This Mac cannot send commands to that display. Some sockets, docks and adapters do not pass them on, and TVs ignore them";
    let line = socket_of(&sockets, d.did).and_then(Line::open).ok_or(unreachable)?;
    if line.set(code, value as u16) {
        Ok(())
    } else {
        Err("The display did not accept the command".into())
    }
}

// ---------------------------------------------------------------------------
// Modes
// ---------------------------------------------------------------------------

struct ModeInfo {
    /// Only good while the `Modes` it came from is alive. Null for a mode read on its own.
    mode: Ref,
    /// Size in points.
    width: u32,
    height: u32,
    pixels_wide: u32,
    hz: f64,
    /// macOS' own number for the mode, the same every time it is listed.
    number: i32,
}

impl ModeInfo {
    unsafe fn read(mode: Ref) -> ModeInfo {
        let hz = CGDisplayModeGetRefreshRate(mode);
        ModeInfo {
            mode,
            width: CGDisplayModeGetWidth(mode) as u32,
            height: CGDisplayModeGetHeight(mode) as u32,
            pixels_wide: CGDisplayModeGetPixelWidth(mode) as u32,
            // Built-in panels often report no refresh rate at all. They run at 60.
            hz: if hz < 1.0 { 60.0 } else { hz },
            number: CGDisplayModeGetIODisplayModeID(mode),
        }
    }

    /// 200 for a sharp (Retina) mode, 100 for a plain one.
    fn sharpness(&self) -> u32 {
        (self.pixels_wide as f64 / self.width.max(1) as f64 * 100.0).round() as u32
    }

    fn as_mode(&self) -> Mode {
        Mode { width: self.width, height: self.height, hz: self.hz.round() as u32 }
    }
}

/// All the modes of one display. Holds the system's list open for as long as it lives.
struct Modes {
    array: Ref,
    list: Vec<ModeInfo>,
}

impl Drop for Modes {
    fn drop(&mut self) {
        unsafe { cf_release(self.array) }
    }
}

fn modes_of(did: DisplayId) -> Modes {
    unsafe {
        // Without this option macOS leaves out the sharp (Retina) form of each size.
        let keys = [kCGDisplayShowDuplicateLowResolutionModes];
        let values = [kCFBooleanTrue];
        let options = CFDictionaryCreate(null(), keys.as_ptr(), values.as_ptr(), 1, addr_of!(kCFTypeDictionaryKeyCallBacks) as Ref, addr_of!(kCFTypeDictionaryValueCallBacks) as Ref);
        let array = CGDisplayCopyAllDisplayModes(did, options);
        cf_release(options);
        let mut list = Vec::new();
        if !array.is_null() {
            for i in 0..CFArrayGetCount(array) {
                let mode = CFArrayGetValueAtIndex(array, i);
                if !mode.is_null() && CGDisplayModeIsUsableForDesktopGUI(mode) {
                    list.push(ModeInfo::read(mode));
                }
            }
        }
        Modes { array, list }
    }
}

fn current_of(did: DisplayId) -> Option<ModeInfo> {
    unsafe {
        let mode = CGDisplayCopyDisplayMode(did);
        if mode.is_null() {
            return None;
        }
        let info = ModeInfo { mode: null(), ..ModeInfo::read(mode) };
        CGDisplayModeRelease(mode);
        Some(info)
    }
}

/// The mode of this size closest to `like` in sharpness and then refresh rate. With nothing
/// to compare against, the sharpest and fastest.
fn pick<'a>(all: &'a Modes, width: u32, height: u32, hz: Option<u32>, like: Option<&ModeInfo>) -> Option<&'a ModeInfo> {
    let score = |m: &ModeInfo| match like {
        Some(l) => (m.sharpness() as f64 - l.sharpness() as f64).abs() * 1000.0 + (m.hz - l.hz).abs(),
        None => -(m.sharpness() as f64) * 1000.0 - m.hz,
    };
    all.list.iter().filter(|m| m.width == width && m.height == height && hz.map_or(true, |hz| m.hz.round() as u32 == hz)).min_by(|a, b| score(a).total_cmp(&score(b)))
}

// ---------------------------------------------------------------------------
// Changing things. Everything above only reads.
// ---------------------------------------------------------------------------

fn refused(code: CGError) -> String {
    match code {
        1001 => "macOS rejected that layout (invalid combination)".into(),
        1004 => "macOS could not finish the change. It may be busy with another display change".into(),
        n => format!("macOS could not apply the change (error {n})"),
    }
}

/// Make several display changes as one step, so the screens rearrange once. `change` queues
/// them and returns the first error it met, or 0.
fn configure(change: impl FnOnce(Config) -> CGError) -> Result<(), String> {
    unsafe {
        let mut config: Config = null_mut();
        let code = CGBeginDisplayConfiguration(&mut config);
        if code != 0 {
            return Err(refused(code));
        }
        let code = change(config);
        if code != 0 {
            CGCancelDisplayConfiguration(config);
            return Err(refused(code));
        }
        match CGCompleteDisplayConfiguration(config, PERMANENTLY) {
            0 => Ok(()),
            code => Err(refused(code)),
        }
    }
}

/// Keep the first error of a run of calls.
fn note(first: &mut CGError, code: CGError) {
    if *first == 0 {
        *first = code;
    }
}

#[derive(Clone)]
struct SavedDisplay {
    id: String,
    x: i32,
    y: i32,
    /// The display this one was copying, if it was.
    mirrors: Option<String>,
    mode: Option<i32>,
}

/// A full copy of the current desktop layout, so it can be put back.
#[derive(Clone)]
pub struct Saved {
    displays: Vec<SavedDisplay>,
}

/// Remember the layout as it is now.
pub fn capture() -> Result<Saved, String> {
    let all = list()?;
    let displays = all
        .iter()
        .map(|d| unsafe {
            let b = CGDisplayBounds(d.did);
            let master = CGDisplayMirrorsDisplay(d.did);
            SavedDisplay { id: d.id.clone(), x: b.origin.x as i32, y: b.origin.y as i32, mirrors: all.iter().find(|m| master != 0 && m.did == master).map(|m| m.id.clone()), mode: current_of(d.did).map(|m| m.number) }
        })
        .collect();
    Ok(Saved { displays })
}

/// Put back a layout taken with `capture`.
pub fn restore(saved: &Saved) -> Result<(), String> {
    let all = list()?;
    let did_of = |id: &str| all.iter().find(|d| d.id == id).map(|d| d.did);
    // Mode lists must stay open until the change is complete.
    let lists: Vec<(DisplayId, Modes)> = all.iter().map(|d| (d.did, modes_of(d.did))).collect();
    configure(|config| unsafe {
        let mut first = 0;
        for s in &saved.displays {
            let Some(did) = did_of(&s.id) else { continue };
            if let Some(master) = s.mirrors.as_deref().and_then(did_of) {
                note(&mut first, CGConfigureDisplayMirrorOfDisplay(config, did, master));
                continue;
            }
            note(&mut first, CGConfigureDisplayMirrorOfDisplay(config, did, 0));
            let was = lists.iter().find(|l| l.0 == did).and_then(|l| l.1.list.iter().find(|m| Some(m.number) == s.mode));
            if let Some(m) = was.filter(|m| current_of(did).map(|now| now.number) != Some(m.number)) {
                note(&mut first, CGConfigureDisplayWithDisplayMode(config, did, m.mode, null()));
            }
            note(&mut first, CGConfigureDisplayOrigin(config, did, s.x, s.y));
        }
        first
    })
}

/// Turn on exactly the displays in `targets`, at those positions, and turn the rest "off" (see
/// the top of this file for what off means on macOS).
/// macOS cannot be asked in advance whether it would accept a layout, so `test_only` checks
/// that the displays are connected and changes nothing.
pub fn apply_layout(targets: &[Target], test_only: bool) -> Result<(), String> {
    if targets.is_empty() {
        return Err("A layout needs at least one display".into());
    }
    let all = list()?;
    if let Some(gone) = targets.iter().find(|t| !all.iter().any(|d| d.id == t.id)) {
        return Err(format!("Display is not connected: {}", gone.id));
    }
    if test_only {
        return Ok(());
    }
    // macOS makes whichever display sits at 0,0 the main one.
    let lead = targets.iter().find(|t| t.primary).unwrap_or(&targets[0]);
    let lead_did = all.iter().find(|d| d.id == lead.id).map(|d| d.did).unwrap_or(0);
    let lists: Vec<(DisplayId, Modes)> = all.iter().map(|d| (d.did, modes_of(d.did))).collect();
    configure(|config| unsafe {
        let mut first = 0;
        for d in &all {
            let Some(t) = targets.iter().find(|t| t.id == d.id) else {
                note(&mut first, CGConfigureDisplayMirrorOfDisplay(config, d.did, lead_did));
                continue;
            };
            if !d.on {
                note(&mut first, CGConfigureDisplayMirrorOfDisplay(config, d.did, 0));
            }
            if let (Some(width), Some(height)) = (t.width, t.height) {
                let b = CGDisplayBounds(d.did);
                let now = current_of(d.did);
                let modes = lists.iter().find(|l| l.0 == d.did).map(|l| &l.1);
                let wanted = modes.and_then(|m| pick(m, width, height, None, now.as_ref()));
                // A display that was copying another has that display's size, so it always needs setting.
                if let Some(m) = wanted.filter(|_| !d.on || (b.size.width as u32, b.size.height as u32) != (width, height)) {
                    note(&mut first, CGConfigureDisplayWithDisplayMode(config, d.did, m.mode, null()));
                }
            }
            note(&mut first, CGConfigureDisplayOrigin(config, d.did, t.x - lead.x, t.y - lead.y));
        }
        first
    })
}

// ---------------------------------------------------------------------------
// Resolution, refresh rate, rotation and scale of one display.
// ---------------------------------------------------------------------------

fn rotation_of(did: DisplayId) -> u32 {
    (unsafe { CGDisplayRotation(did) }.round() as u32) % 360
}

/// What a display is set to and what it could be set to.
/// Sizes are in points, as macOS' own settings show them ("looks like 1920 x 1080").
pub fn settings(display_id: &str) -> Result<Settings, String> {
    let did = find(&list()?, display_id)?;
    let now = current_of(did).ok_or("macOS would not report that display's settings")?;
    let all = modes_of(did);
    let mut modes: Vec<Mode> = Vec::new();
    for m in all.list.iter().map(ModeInfo::as_mode) {
        if m.width >= 640 && !modes.contains(&m) {
            modes.push(m);
        }
    }
    modes.sort_by(|a, b| (b.width, b.height, b.hz).cmp(&(a.width, a.height, a.hz)));
    let mut scales: Vec<u32> = all.list.iter().filter(|m| m.as_mode() == now.as_mode()).map(ModeInfo::sharpness).chain([now.sharpness()]).collect();
    scales.sort();
    scales.dedup();
    Ok(Settings { current: now.as_mode(), modes, rotation: rotation_of(did), scale: Some(now.sharpness()), scale_recommended: scales.last().copied(), scales })
}

fn switch(did: DisplayId, mode: &ModeInfo) -> Result<(), String> {
    configure(|config| unsafe { CGConfigureDisplayWithDisplayMode(config, did, mode.mode, null()) })
}

/// Change a display's resolution and refresh rate. Rotation cannot be changed on macOS.
pub fn set_mode(display_id: &str, mode: &Mode, rotation: u32) -> Result<(), String> {
    let did = find(&list()?, display_id)?;
    if rotation != rotation_of(did) {
        return Err("Turning the picture round is not supported on macOS yet. It can be done in System Settings, Displays.".into());
    }
    let all = modes_of(did);
    let now = current_of(did);
    let wanted = pick(&all, mode.width, mode.height, Some(mode.hz), now.as_ref()).ok_or("The display cannot run at that setting")?;
    switch(did, wanted)
}

/// Switch between the sharp (200) and plain (100) form of the size a display is showing.
pub fn set_scale(display_id: &str, percent: u32) -> Result<(), String> {
    let did = find(&list()?, display_id)?;
    let now = current_of(did).ok_or("macOS would not report that display's settings")?;
    let all = modes_of(did);
    let wanted = all.list.iter().find(|m| m.as_mode() == now.as_mode() && m.sharpness() == percent).ok_or("That scale is not offered for this display")?;
    switch(did, wanted)
}

// ---------------------------------------------------------------------------
// A small picture of what a display is showing, for the miniature in the app.
// ---------------------------------------------------------------------------

/// Set once the user has been asked for the Screen Recording permission, so they are asked once.
static ASKED: AtomicBool = AtomicBool::new(false);

unsafe fn lookup(name: &CStr) -> *mut c_void {
    dlsym(RTLD_DEFAULT, name.as_ptr())
}

/// Copy an area of the desktop, shrunk to `out_w` pixels wide, as the bytes of a BMP file.
/// Needs the Screen Recording permission.
pub fn thumbnail(x: i32, y: i32, width: u32, height: u32, out_w: u32) -> Result<Vec<u8>, String> {
    if width == 0 || height == 0 || out_w == 0 {
        return Err("Nothing to capture".into());
    }
    let out_h = (out_w as u64 * height as u64 / width as u64).max(1) as u32;
    unsafe {
        // macOS 10.15 and later hand over only the wallpaper unless the user has allowed screen
        // recording, so it is better to say so than to show the wrong picture.
        let allowed = lookup(c"CGPreflightScreenCaptureAccess");
        if !allowed.is_null() {
            let allowed: unsafe extern "C" fn() -> bool = std::mem::transmute(allowed);
            if !allowed() {
                let ask = lookup(c"CGRequestScreenCaptureAccess");
                if !ask.is_null() && !ASKED.swap(true, Ordering::SeqCst) {
                    let ask: unsafe extern "C" fn() -> bool = std::mem::transmute(ask);
                    ask();
                }
                return Err("Glance is not allowed to see the screen. To show what each display is showing, turn Glance on in System Settings, Privacy and Security, Screen Recording, then start Glance again.".into());
            }
        }
        // The plain screen copy call. Apple has marked it as outdated in favour of a much larger
        // interface, and may take it away, so it is looked up by name and its absence is an error
        // rather than a failure to start.
        let copy = lookup(c"CGWindowListCreateImage");
        if copy.is_null() {
            return Err("This version of macOS does not let Glance copy the screen".into());
        }
        let copy: unsafe extern "C" fn(CGRect, u32, u32, u32) -> Ref = std::mem::transmute(copy);
        let area = CGRect { origin: CGPoint { x: x as f64, y: y as f64 }, size: CGSize { width: width as f64, height: height as f64 } };
        // 1: only what is on screen. 0: every window. 16: one pixel per point is plenty for a miniature.
        let image = copy(area, 1, 0, 16);
        if image.is_null() {
            return Err("macOS would not let the screen be copied".into());
        }
        let mut pixels = vec![0u8; out_w as usize * out_h as usize * 4];
        let space = CGColorSpaceCreateDeviceRGB();
        // 8 bits each of red, green and blue, then one unused byte (5 is "no alpha, skip last").
        let context = CGBitmapContextCreate(pixels.as_mut_ptr() as *mut c_void, out_w as usize, out_h as usize, 8, out_w as usize * 4, space, 5);
        if !context.is_null() {
            let whole = CGRect { origin: CGPoint { x: 0.0, y: 0.0 }, size: CGSize { width: out_w as f64, height: out_h as f64 } };
            CGContextDrawImage(context, whole, image);
            CGContextRelease(context);
        }
        CGColorSpaceRelease(space);
        CGImageRelease(image);
        if context.is_null() {
            return Err("macOS would not let the screen be copied".into());
        }
        Ok(crate::parse::bmp(&pixels, out_w, out_h))
    }
}
