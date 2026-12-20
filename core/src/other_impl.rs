//! Systems Glance has not been taught yet. Everything answers with the same plain message,
//! so the app starts and says what is wrong instead of failing to build.

use crate::{DdcInfo, DisplayInfo, Mode, Settings, Target};

const NOT_YET: &str = "Glance is not supported on this system yet";

/// Stands in for a saved layout. There is never one to save.
#[derive(Clone)]
pub struct Saved;

pub fn displays() -> Result<Vec<DisplayInfo>, String> {
    Err(NOT_YET.into())
}

pub fn ddc_monitors() -> Vec<DdcInfo> {
    Vec::new()
}

pub fn forget_capabilities() {}

pub fn capture() -> Result<Saved, String> {
    Err(NOT_YET.into())
}

pub fn restore(_saved: &Saved) -> Result<(), String> {
    Err(NOT_YET.into())
}

pub fn apply_layout(_targets: &[Target], _test_only: bool) -> Result<(), String> {
    Err(NOT_YET.into())
}

pub fn set_vcp(_display_id: &str, _code: u8, _value: u8) -> Result<(), String> {
    Err(NOT_YET.into())
}

pub fn settings(_display_id: &str) -> Result<Settings, String> {
    Err(NOT_YET.into())
}

pub fn set_mode(_display_id: &str, _mode: &Mode, _rotation: u32) -> Result<(), String> {
    Err(NOT_YET.into())
}

pub fn set_scale(_display_id: &str, _percent: u32) -> Result<(), String> {
    Err(NOT_YET.into())
}

pub fn thumbnail(_x: i32, _y: i32, _width: u32, _height: u32, _out_w: u32) -> Result<Vec<u8>, String> {
    Err(NOT_YET.into())
}
