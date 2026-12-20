//! Sound output on Windows.
#![allow(non_snake_case)] // the Windows interface below keeps Windows' own method names

use super::{AudioDevice, Level};
use std::ffi::c_void;
use windows::core::{interface, IUnknown, IUnknown_Vtbl, Interface, GUID, HRESULT, HSTRING, PCWSTR};
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eCommunications, eConsole, eMultimedia, eRender, ERole, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ};

// Windows has no public call for choosing the default sound device. This is the interface its
// own sound settings use; it has kept this shape since Windows 7. Only SetDefaultEndpoint is
// called, but the earlier entries must be listed so it sits in the right slot.
#[interface("f8679f50-850a-41cf-9c72-430f290290c8")]
unsafe trait IPolicyConfig: IUnknown {
    fn GetMixFormat(&self, id: PCWSTR, format: *mut *mut c_void) -> HRESULT;
    fn GetDeviceFormat(&self, id: PCWSTR, default: i32, format: *mut *mut c_void) -> HRESULT;
    fn ResetDeviceFormat(&self, id: PCWSTR) -> HRESULT;
    fn SetDeviceFormat(&self, id: PCWSTR, endpoint: *mut c_void, mix: *mut c_void) -> HRESULT;
    fn GetProcessingPeriod(&self, id: PCWSTR, default: i32, a: *mut i64, b: *mut i64) -> HRESULT;
    fn SetProcessingPeriod(&self, id: PCWSTR, period: *mut i64) -> HRESULT;
    fn GetShareMode(&self, id: PCWSTR, mode: *mut c_void) -> HRESULT;
    fn SetShareMode(&self, id: PCWSTR, mode: *mut c_void) -> HRESULT;
    fn GetPropertyValue(&self, id: PCWSTR, store: i32, key: *const c_void, value: *mut c_void) -> HRESULT;
    fn SetPropertyValue(&self, id: PCWSTR, store: i32, key: *const c_void, value: *mut c_void) -> HRESULT;
    fn SetDefaultEndpoint(&self, id: PCWSTR, role: ERole) -> HRESULT;
    fn SetEndpointVisibility(&self, id: PCWSTR, visible: i32) -> HRESULT;
}
const POLICY_CONFIG_CLIENT: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);

unsafe fn id_of(device: &IMMDevice) -> Option<String> {
    let raw = device.GetId().ok()?;
    let id = raw.to_string().ok();
    CoTaskMemFree(Some(raw.0 as *const c_void));
    id
}

/// Playback devices that are plugged in and enabled.
pub fn devices() -> Result<Vec<AudioDevice>, String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let all: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
        let default = all.GetDefaultAudioEndpoint(eRender, eConsole).ok().and_then(|d| id_of(&d));
        let list = all.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE).map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for i in 0..list.GetCount().map_err(|e| e.to_string())? {
            let Ok(device) = list.Item(i) else { continue };
            let Some(id) = id_of(&device) else { continue };
            let name = device
                .OpenPropertyStore(STGM_READ)
                .and_then(|s| s.GetValue(&PKEY_Device_FriendlyName))
                .map(|v| v.to_string())
                .unwrap_or_else(|_| "Sound device".into());
            out.push(AudioDevice { default: Some(&id) == default.as_ref(), id, name });
        }
        Ok(out)
    }
}

/// Make a playback device the default for everything (apps, media and calls).
pub fn set_default(id: &str) -> Result<(), String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let policy: IPolicyConfig = CoCreateInstance(&POLICY_CONFIG_CLIENT, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
        let wide = HSTRING::from(id);
        for role in [eConsole, eMultimedia, eCommunications] {
            policy.SetDefaultEndpoint(PCWSTR(wide.as_ptr()), role).ok().map_err(|e| format!("Windows would not switch sound to that device: {e}"))?;
        }
        Ok(())
    }
}

/// The volume control of one playback device.
unsafe fn control(id: &str) -> Result<IAudioEndpointVolume, String> {
    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    let all: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
    let wide = HSTRING::from(id);
    let device = all.GetDevice(PCWSTR(wide.as_ptr())).map_err(|_| "That sound device is not connected".to_string())?;
    device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).map_err(|e| format!("Windows would not open that device's volume: {e}"))
}

/// How loud a device is set, and whether it is muted.
pub fn level(id: &str) -> Result<Level, String> {
    unsafe {
        let c = control(id)?;
        Ok(Level { volume: c.GetMasterVolumeLevelScalar().map_err(|e| e.to_string())?, muted: c.GetMute().map(|m| m.as_bool()).unwrap_or(false) })
    }
}

/// Set a device's own volume, from 0.0 to 1.0. This is the same slider Windows shows.
pub fn set_volume(id: &str, volume: f32) -> Result<(), String> {
    unsafe { control(id)?.SetMasterVolumeLevelScalar(volume.clamp(0.0, 1.0), std::ptr::null()).map_err(|e| e.to_string()) }
}

pub fn set_muted(id: &str, muted: bool) -> Result<(), String> {
    unsafe { control(id)?.SetMute(muted, std::ptr::null()).map_err(|e| e.to_string()) }
}

// Keeps the unused-import lint quiet where `Interface` is only needed by the macro.
#[allow(dead_code)]
fn _iid() -> GUID {
    IPolicyConfig::IID
}
