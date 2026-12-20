//! Sound output on macOS, through CoreAudio's hardware object properties.
//! As with the display code, the few C calls needed are declared here by hand.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]
#![allow(non_snake_case)]

use super::{AudioDevice, Level};
use crate::macos_impl::{cf_release, cf_text, Ref};
use std::ffi::c_void;
use std::mem::size_of;
use std::ptr::null;

/// Which property of which part of a sound object is meant.
#[repr(C)]
struct Address {
    selector: u32,
    scope: u32,
    element: u32,
}

#[cfg_attr(target_os = "macos", link(name = "CoreAudio", kind = "framework"))]
extern "C" {
    fn AudioObjectGetPropertyDataSize(object: u32, address: *const Address, qualifier_size: u32, qualifier: *const c_void, size: *mut u32) -> i32;
    fn AudioObjectGetPropertyData(object: u32, address: *const Address, qualifier_size: u32, qualifier: *const c_void, size: *mut u32, data: *mut c_void) -> i32;
    fn AudioObjectSetPropertyData(object: u32, address: *const Address, qualifier_size: u32, qualifier: *const c_void, size: u32, data: *const c_void) -> i32;
}

/// CoreAudio names its properties with four letters packed into a number.
const fn code(letters: &[u8; 4]) -> u32 {
    u32::from_be_bytes(*letters)
}

/// The object that stands for the whole sound system.
const SYSTEM: u32 = 1;
const DEVICES: u32 = code(b"dev#");
const DEFAULT_OUTPUT: u32 = code(b"dOut");
/// Where alerts and other system sounds go.
const DEFAULT_SYSTEM_OUTPUT: u32 = code(b"sOut");
const STREAMS: u32 = code(b"stm#");
const NAME: u32 = code(b"lnam");
const UID: u32 = code(b"uid ");
const GLOBAL: u32 = code(b"glob");
const OUTPUT: u32 = code(b"outp");

unsafe fn size_of_property(object: u32, selector: u32, scope: u32) -> Option<u32> {
    let address = Address { selector, scope, element: 0 };
    let mut size = 0u32;
    (AudioObjectGetPropertyDataSize(object, &address, 0, null(), &mut size) == 0).then_some(size)
}

unsafe fn number(object: u32, selector: u32) -> Option<u32> {
    let address = Address { selector, scope: GLOBAL, element: 0 };
    let (mut size, mut value) = (size_of::<u32>() as u32, 0u32);
    (AudioObjectGetPropertyData(object, &address, 0, null(), &mut size, &mut value as *mut u32 as *mut c_void) == 0).then_some(value)
}

unsafe fn text(object: u32, selector: u32) -> Option<String> {
    let address = Address { selector, scope: GLOBAL, element: 0 };
    let mut size = size_of::<Ref>() as u32;
    let mut string: Ref = null();
    if AudioObjectGetPropertyData(object, &address, 0, null(), &mut size, &mut string as *mut Ref as *mut c_void) != 0 {
        return None;
    }
    // The string is handed over to the caller, who must let go of it.
    let out = cf_text(string);
    cf_release(string);
    out
}

/// Every sound device that can play, as (CoreAudio's number for it, its lasting id, its name).
unsafe fn outputs() -> Result<Vec<(u32, String, String)>, String> {
    let size = size_of_property(SYSTEM, DEVICES, GLOBAL).ok_or("macOS would not list the sound devices")?;
    let mut ids = vec![0u32; size as usize / size_of::<u32>()];
    let address = Address { selector: DEVICES, scope: GLOBAL, element: 0 };
    let mut size = (ids.len() * size_of::<u32>()) as u32;
    if !ids.is_empty() && AudioObjectGetPropertyData(SYSTEM, &address, 0, null(), &mut size, ids.as_mut_ptr() as *mut c_void) != 0 {
        return Err("macOS would not list the sound devices".into());
    }
    ids.truncate(size as usize / size_of::<u32>());
    let mut out = Vec::new();
    for id in ids {
        // The list also holds microphones. Only devices with something to play through count.
        if size_of_property(id, STREAMS, OUTPUT).unwrap_or(0) == 0 {
            continue;
        }
        let Some(uid) = text(id, UID) else { continue };
        out.push((id, uid, text(id, NAME).unwrap_or_else(|| "Sound device".into())));
    }
    Ok(out)
}

/// Playback devices that are plugged in.
pub fn devices() -> Result<Vec<AudioDevice>, String> {
    unsafe {
        let default = number(SYSTEM, DEFAULT_OUTPUT);
        Ok(outputs()?.into_iter().map(|(number, id, name)| AudioDevice { id, name, default: Some(number) == default }).collect())
    }
}

/// Make a playback device the default for everything, alerts included.
pub fn set_default(id: &str) -> Result<(), String> {
    unsafe {
        let device = outputs()?.into_iter().find(|d| d.1 == id).map(|d| d.0).ok_or("That sound device is not connected")?;
        let set = |selector: u32| {
            let address = Address { selector, scope: GLOBAL, element: 0 };
            AudioObjectSetPropertyData(SYSTEM, &address, 0, null(), size_of::<u32>() as u32, &device as *const u32 as *const c_void)
        };
        match set(DEFAULT_OUTPUT) {
            0 => {
                // Some devices cannot carry alerts. Sound still goes where it was asked to.
                let _ = set(DEFAULT_SYSTEM_OUTPUT);
                Ok(())
            }
            code => Err(format!("macOS would not switch sound to that device (error {code})")),
        }
    }
}

// Volume is not written for macOS yet. Devices differ in whether they have one main volume or
// one per channel, and that needs a real Mac to get right.
pub fn level(_id: &str) -> Result<Level, String> {
    Err("Changing the volume is not supported on macOS yet".into())
}

pub fn set_volume(_id: &str, _volume: f32) -> Result<(), String> {
    Err("Changing the volume is not supported on macOS yet".into())
}

pub fn set_muted(_id: &str, _muted: bool) -> Result<(), String> {
    Err("Changing the volume is not supported on macOS yet".into())
}
