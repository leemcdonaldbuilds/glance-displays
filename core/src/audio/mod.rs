//! Sound output: list the playback devices and choose the default one.
//! Each system has its own way; they all offer the same two calls.

use serde::{Deserialize, Serialize};

/// One place sound can come out of.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioDevice {
    pub id: String,
    pub name: String,
    pub default: bool,
}

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use self::windows::{devices, set_default};

#[cfg(any(target_os = "macos", feature = "check-macos"))]
mod macos;
#[cfg(target_os = "macos")]
pub use self::macos::{devices, set_default};

// Also built for tests on other systems, so that it is at least compiled wherever tests run.
#[cfg(any(target_os = "linux", test))]
mod linux;
#[cfg(target_os = "linux")]
pub use self::linux::{devices, set_default};

#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
mod other {
    use super::AudioDevice;

    pub fn devices() -> Result<Vec<AudioDevice>, String> {
        Err("Choosing where sound comes out is not supported on this system yet".into())
    }

    pub fn set_default(_id: &str) -> Result<(), String> {
        Err("Choosing where sound comes out is not supported on this system yet".into())
    }
}
#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
pub use self::other::{devices, set_default};
