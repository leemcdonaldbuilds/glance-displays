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
