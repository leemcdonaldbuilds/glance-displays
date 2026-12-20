//! Sound output: list the playback devices and choose the default one.
//! Each system has its own way; they all offer the same calls.

use serde::{Deserialize, Serialize};

/// One place sound can come out of.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioDevice {
    pub id: String,
    pub name: String,
    pub default: bool,
}

/// How loud one device is: 0.0 is silent and 1.0 is full.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Level {
    pub volume: f32,
    pub muted: bool,
}

/// One app that has sound open, as the Windows volume mixer lists them.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSound {
    /// Every process of the app that has sound open. A browser has several.
    pub pids: Vec<u32>,
    pub name: String,
    pub volume: f32,
    pub muted: bool,
    /// Making sound right now, not just holding a session open.
    pub playing: bool,
}

#[cfg(windows)]
mod apps_windows;
#[cfg(windows)]
pub use self::apps_windows::{apps, icon as app_icon, set_app_muted, set_app_volume};

/// Only Windows has a volume for each app that Glance can reach so far.
#[cfg(not(windows))]
mod no_apps {
    use super::AppSound;

    pub fn apps() -> Result<Vec<AppSound>, String> {
        Ok(Vec::new())
    }

    pub fn set_app_volume(_pids: &[u32], _volume: f32) -> Result<(), String> {
        Err("A volume for each app is only on Windows so far".into())
    }

    pub fn set_app_muted(_pids: &[u32], _muted: bool) -> Result<(), String> {
        Err("A volume for each app is only on Windows so far".into())
    }

    pub fn app_icon(_pid: u32) -> Option<Vec<u8>> {
        None
    }
}
#[cfg(not(windows))]
pub use self::no_apps::{app_icon, apps, set_app_muted, set_app_volume};

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use self::windows::{devices, level, set_default, set_muted, set_volume};

#[cfg(any(target_os = "macos", feature = "check-macos"))]
mod macos;
#[cfg(target_os = "macos")]
pub use self::macos::{devices, level, set_default, set_muted, set_volume};

// Also built for tests on other systems, so that it is at least compiled wherever tests run.
#[cfg(any(target_os = "linux", test))]
mod linux;
#[cfg(target_os = "linux")]
pub use self::linux::{devices, level, set_default, set_muted, set_volume};

#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
mod other {
    use super::{AudioDevice, Level};

    pub fn level(_id: &str) -> Result<Level, String> {
        Err("Changing the volume is not supported on this system yet".into())
    }

    pub fn set_volume(_id: &str, _volume: f32) -> Result<(), String> {
        Err("Changing the volume is not supported on this system yet".into())
    }

    pub fn set_muted(_id: &str, _muted: bool) -> Result<(), String> {
        Err("Changing the volume is not supported on this system yet".into())
    }

    pub fn devices() -> Result<Vec<AudioDevice>, String> {
        Err("Choosing where sound comes out is not supported on this system yet".into())
    }

    pub fn set_default(_id: &str) -> Result<(), String> {
        Err("Choosing where sound comes out is not supported on this system yet".into())
    }
}
#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
pub use self::other::{devices, level, set_default, set_muted, set_volume};
