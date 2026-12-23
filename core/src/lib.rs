//! Display detection and control. Each system implements the same small surface:
//! Windows in `windows_impl`, macOS in `macos_impl`, Linux in `linux_impl`.

use serde::{Deserialize, Serialize};

pub mod audio;
mod parse;

#[cfg(windows)]
mod windows_impl;
#[cfg(windows)]
pub use windows_impl::{thumbnail, set_mode, set_scale, settings, forget_capabilities, apply_layout, capture, ddc_monitors, displays, restore, set_vcp, Saved};

// The `check-macos` feature builds the macOS code on other systems too, without linking it,
// so that `cargo check --features check-macos` can at least read through it.
#[cfg(any(target_os = "macos", feature = "check-macos"))]
mod macos_impl;
#[cfg(any(target_os = "macos", feature = "check-macos"))]
mod macos_ddc;
#[cfg(target_os = "macos")]
pub use macos_impl::{thumbnail, set_mode, set_scale, settings, forget_capabilities, apply_layout, capture, ddc_monitors, displays, restore, set_vcp, Saved};

// The Linux code only runs other programs, so it builds anywhere. Tests build it everywhere.
#[cfg(any(target_os = "linux", test))]
mod linux_impl;
#[cfg(any(target_os = "linux", test))]
mod run;
#[cfg(target_os = "linux")]
pub use linux_impl::{thumbnail, set_mode, set_scale, settings, forget_capabilities, apply_layout, capture, ddc_monitors, displays, restore, set_vcp, Saved};
#[cfg(target_os = "linux")]
pub use linux_impl::running_modes;

#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
mod other_impl;
#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
pub use other_impl::{thumbnail, set_mode, set_scale, settings, forget_capabilities, apply_layout, capture, ddc_monitors, displays, restore, set_vcp, Saved};

/// A monitor that would not say what it supports: how many times in a row, and when it last did not.
/// One that has only just woken may miss the first question, so it gets three tries close
/// together and then one every ten minutes.
#[derive(Default)]
#[cfg_attr(not(any(windows, target_os = "linux")), allow(dead_code))]
pub(crate) struct Silence {
    times: u32,
    last: Option<std::time::Instant>,
}

#[cfg_attr(not(any(windows, target_os = "linux")), allow(dead_code))]
impl Silence {
    pub(crate) fn again(&mut self) {
        self.times += 1;
        self.last = Some(std::time::Instant::now());
    }
    pub(crate) fn leave_alone(&self) -> bool {
        self.times >= 3 && self.last.is_some_and(|t| t.elapsed().as_secs() < 600)
    }
}

/// Prepare a helper program (xrandr, pactl, ddcutil, a file browser...) to run with the
/// computer's own libraries. Started from an AppImage, Glance runs with paths into its bundle
/// (LD_LIBRARY_PATH and friends) that the bundled WebKit needs, but which break the system's
/// own programs. Every entry that points into the bundle is taken out for the helper. Does
/// nothing anywhere else.
pub fn host_env(cmd: &mut std::process::Command) {
    let Some(appdir) = std::env::var_os("APPDIR").map(|a| a.to_string_lossy().trim_end_matches('/').to_string()) else { return };
    if appdir.is_empty() {
        return;
    }
    for (key, value) in std::env::vars_os() {
        let value = value.to_string_lossy();
        if key == "APPDIR" || !value.contains(&appdir) {
            continue;
        }
        let kept: Vec<&str> = value.split(':').filter(|p| !p.is_empty() && !p.starts_with(&appdir)).collect();
        if kept.is_empty() {
            cmd.env_remove(&key);
        } else {
            cmd.env(&key, kept.join(":"));
        }
    }
}

/// A change is about to be tried, with the user asked to keep it or go back. Until `end_trial`,
/// changes are made so that the system itself does not ask too: on GNOME they are applied as
/// temporary. Does nothing on other systems.
pub fn begin_trial() {
    #[cfg(target_os = "linux")]
    linux_impl::begin_trial();
}

/// The trial started by `begin_trial` is over: `kept` says whether the user kept the change.
/// A kept change is made lasting where the system needs telling (GNOME). Does nothing elsewhere.
pub fn end_trial(kept: bool) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    return linux_impl::end_trial(kept);
    #[cfg(not(target_os = "linux"))]
    {
        let _ = kept;
        Ok(())
    }
}

/// Keep the last layout the user kept in this folder, on desktops that forget it at every restart
/// (Linux on X11, Sway and the like), so `restore_kept_layout` can put it back. Does nothing where
/// the system remembers layouts itself (Windows, macOS, GNOME, KDE).
pub fn remember_kept_layout(dir: &std::path::Path) {
    #[cfg(target_os = "linux")]
    linux_impl::remember_kept_in(dir);
    #[cfg(not(target_os = "linux"))]
    let _ = dir;
}

/// Whether the screens differ from the kept layout while the same monitors are connected, so
/// that `restore_kept_layout` would change something. Always false where nothing is kept.
pub fn kept_layout_differs() -> bool {
    #[cfg(target_os = "linux")]
    return linux_impl::kept_layout_differs();
    #[cfg(not(target_os = "linux"))]
    false
}

/// Put back the layout kept last, if the same monitors are connected.
pub fn restore_kept_layout() -> Result<(), String> {
    #[cfg(target_os = "linux")]
    return linux_impl::restore_kept_layout();
    #[cfg(not(target_os = "linux"))]
    Err("Nothing to put back here".into())
}

/// Why monitors cannot be asked about their inputs, when the reason is on this computer and the
/// user can fix it. Only Linux has such reasons ("missing", "no-i2c", "access"); see
/// `linux_impl::ddc_problem`. `None` everywhere else.
pub fn ddc_problem() -> Option<String> {
    #[cfg(target_os = "linux")]
    return linux_impl::ddc_problem();
    #[cfg(not(target_os = "linux"))]
    None
}

/// One physical display the graphics card can currently see.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DisplayInfo {
    /// Stable id that survives reboots. On Windows the monitor device path; elsewhere built
    /// from what the monitor says about itself (maker, model, serial).
    pub id: String,
    pub name: String,
    pub connector: String,
    pub manufacturer_id: u16,
    pub product_code: u16,
    /// True when it is part of the desktop right now.
    pub active: bool,
    pub primary: bool,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub refresh_hz: f64,
}

/// What a monitor reports about itself over DDC/CI.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DdcInfo {
    pub description: String,
    pub desktop_x: i32,
    pub desktop_y: i32,
    pub model: Option<String>,
    /// Current input source (VCP 0x60), if the monitor answered.
    pub input: Option<u8>,
    /// Input sources the monitor says it supports.
    pub inputs: Vec<u8>,
    /// Power mode (VCP 0xD6): 1 is on, 4 and 5 are off.
    pub power: Option<u8>,
}

/// Where one display should sit in a layout. Displays left out of the list are turned off.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Target {
    /// Same id as `DisplayInfo::id`.
    pub id: String,
    pub x: i32,
    pub y: i32,
    #[serde(default)]
    pub primary: bool,
    /// Resolution to set; `None` keeps whatever the system picks.
    #[serde(default)]
    pub width: Option<u32>,
    #[serde(default)]
    pub height: Option<u32>,
}

/// One resolution and refresh rate a display can run at.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Mode {
    pub width: u32,
    pub height: u32,
    pub hz: u32,
}

/// Everything adjustable about one active display, and what it is set to now.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    pub current: Mode,
    /// Modes the display offers, biggest first. Sizes are as seen with no rotation.
    pub modes: Vec<Mode>,
    /// 0, 90, 180 or 270 degrees.
    pub rotation: u32,
    /// Text and app size in percent, as in Windows display settings. `None` if the system would
    /// not say or has no such setting per display.
    pub scale: Option<u32>,
    pub scale_recommended: Option<u32>,
    pub scales: Vec<u32>,
}

/// DDC/CI control codes Glance writes.
pub const VCP_INPUT: u8 = 0x60;
pub const VCP_POWER: u8 = 0xD6;

/// Human names for the standard MCCS input source codes.
pub fn input_label(code: u8) -> &'static str {
    match code {
        0x01 => "VGA 1",
        0x02 => "VGA 2",
        0x03 => "DVI 1",
        0x04 => "DVI 2",
        0x0F => "DisplayPort 1",
        0x10 => "DisplayPort 2",
        0x11 => "HDMI 1",
        0x12 => "HDMI 2",
        0x1B => "USB-C",
        _ => "Other",
    }
}

#[cfg(test)]
mod silence_tests {
    #[test]
    fn a_monitor_gets_three_tries_before_it_is_left_alone() {
        let mut s = super::Silence::default();
        for _ in 0..3 {
            assert!(!s.leave_alone());
            s.again();
        }
        assert!(s.leave_alone());
    }
}
