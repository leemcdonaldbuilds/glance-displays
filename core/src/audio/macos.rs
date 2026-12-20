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

// Volume. macOS devices come in three kinds: ones with a single main volume, ones with a
// volume on each channel and no main one (most USB and built-in outputs), and ones with none
// at all (HDMI and DisplayPort, where the screen sets the volume). The "virtual main volume"
// is what the system's own slider uses and covers the first two, so it is tried first.
const VIRTUAL_MAIN_VOLUME: u32 = code(b"vmvc");
const VOLUME: u32 = code(b"volm");
const MUTE: u32 = code(b"mute");
const STEREO_CHANNELS: u32 = code(b"dch2");

unsafe fn get<T: Copy + Default>(object: u32, selector: u32, element: u32) -> Option<T> {
    let address = Address { selector, scope: OUTPUT, element };
    let (mut size, mut value) = (size_of::<T>() as u32, T::default());
    (AudioObjectGetPropertyData(object, &address, 0, null(), &mut size, &mut value as *mut T as *mut c_void) == 0 && size as usize == size_of::<T>()).then_some(value)
}

unsafe fn set<T: Copy>(object: u32, selector: u32, element: u32, value: T) -> bool {
    let address = Address { selector, scope: OUTPUT, element };
    AudioObjectSetPropertyData(object, &address, 0, null(), size_of::<T>() as u32, &value as *const T as *const c_void) == 0
}

/// The left and right channel numbers, for devices that only have a volume on each channel.
unsafe fn stereo(object: u32) -> [u32; 2] {
    get::<[u32; 2]>(object, STEREO_CHANNELS, 0).filter(|c| c[0] != 0).unwrap_or([1, 2])
}

unsafe fn find(id: &str) -> Result<u32, String> {
    outputs()?.into_iter().find(|d| d.1 == id).map(|d| d.0).ok_or_else(|| "That sound device is not connected".to_string())
}

unsafe fn read_volume(object: u32) -> Option<f32> {
    if let Some(v) = get::<f32>(object, VIRTUAL_MAIN_VOLUME, 0).or_else(|| get::<f32>(object, VOLUME, 0)) {
        return Some(v);
    }
    let both: Vec<f32> = stereo(object).iter().filter_map(|c| get::<f32>(object, VOLUME, *c)).collect();
    // Two channels at different levels: report the louder, as the system slider does.
    both.into_iter().reduce(f32::max)
}

unsafe fn read_muted(object: u32) -> bool {
    match get::<u32>(object, MUTE, 0) {
        Some(m) => m != 0,
        None => {
            let each: Vec<u32> = stereo(object).iter().filter_map(|c| get::<u32>(object, MUTE, *c)).collect();
            !each.is_empty() && each.iter().all(|m| *m != 0)
        }
    }
}

/// How loud a playback device is, and whether it is muted.
pub fn level(id: &str) -> Result<Level, String> {
    unsafe {
        let device = find(id)?;
        let volume = read_volume(device).ok_or("This device has no volume macOS can set")?;
        Ok(Level { volume: volume.clamp(0.0, 1.0), muted: read_muted(device) })
    }
}

pub fn set_volume(id: &str, volume: f32) -> Result<(), String> {
    unsafe {
        let device = find(id)?;
        let v = volume.clamp(0.0, 1.0);
        if set(device, VIRTUAL_MAIN_VOLUME, 0, v) || set(device, VOLUME, 0, v) {
            return Ok(());
        }
        let done = stereo(device).iter().filter(|c| set(device, VOLUME, **c, v)).count();
        if done > 0 { Ok(()) } else { Err("This device has no volume macOS can set".into()) }
    }
}

pub fn set_muted(id: &str, muted: bool) -> Result<(), String> {
    unsafe {
        let device = find(id)?;
        let m = muted as u32;
        if set(device, MUTE, 0, m) {
            return Ok(());
        }
        let done = stereo(device).iter().filter(|c| set(device, MUTE, **c, m)).count();
        if done > 0 { Ok(()) } else { Err("This device cannot be muted from the computer".into()) }
    }
}
