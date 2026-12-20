use crate::{DdcInfo, DisplayInfo};
use std::mem::size_of;
use windows::Win32::Devices::Display::*;
use windows::Win32::Foundation::{BOOL, LPARAM, RECT, TRUE};
use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, HDC, HMONITOR};

/// Path flag from wingdi.h that the `windows` crate does not export.
const DISPLAYCONFIG_PATH_ACTIVE: u32 = 1;

fn wide(s: &[u16]) -> String {
    let end = s.iter().position(|&c| c == 0).unwrap_or(s.len());
    String::from_utf16_lossy(&s[..end])
}

fn connector(t: DISPLAYCONFIG_VIDEO_OUTPUT_TECHNOLOGY) -> &'static str {
    match t {
        DISPLAYCONFIG_OUTPUT_TECHNOLOGY_HDMI => "HDMI",
        DISPLAYCONFIG_OUTPUT_TECHNOLOGY_DISPLAYPORT_EXTERNAL => "DisplayPort",
        DISPLAYCONFIG_OUTPUT_TECHNOLOGY_DISPLAYPORT_EMBEDDED => "Built-in",
        DISPLAYCONFIG_OUTPUT_TECHNOLOGY_DVI => "DVI",
        DISPLAYCONFIG_OUTPUT_TECHNOLOGY_HD15 => "VGA",
        DISPLAYCONFIG_OUTPUT_TECHNOLOGY_INTERNAL => "Built-in",
        _ => "Other",
    }
}

/// Every display that is connected, whether or not it is part of the desktop.
pub fn displays() -> Result<Vec<DisplayInfo>, String> {
    unsafe {
        let flags = QDC_ALL_PATHS;
        let (mut np, mut nm) = (0u32, 0u32);
        GetDisplayConfigBufferSizes(flags, &mut np, &mut nm).ok().map_err(|e| e.to_string())?;
        let mut paths = vec![DISPLAYCONFIG_PATH_INFO::default(); np as usize];
        let mut modes = vec![DISPLAYCONFIG_MODE_INFO::default(); nm as usize];
        QueryDisplayConfig(flags, &mut np, paths.as_mut_ptr(), &mut nm, modes.as_mut_ptr(), None)
            .ok()
            .map_err(|e| e.to_string())?;
        paths.truncate(np as usize);
        modes.truncate(nm as usize);

        let mut out: Vec<DisplayInfo> = Vec::new();
        for p in &paths {
            if !p.targetInfo.targetAvailable.as_bool() {
                continue;
            }
            let active = p.flags & DISPLAYCONFIG_PATH_ACTIVE != 0;
            let mut name = DISPLAYCONFIG_TARGET_DEVICE_NAME::default();
            name.header.r#type = DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME;
            name.header.size = size_of::<DISPLAYCONFIG_TARGET_DEVICE_NAME>() as u32;
            name.header.adapterId = p.targetInfo.adapterId;
            name.header.id = p.targetInfo.id;
            if DisplayConfigGetDeviceInfo(&mut name.header) != 0 {
                continue;
            }
            let id = wide(&name.monitorDevicePath);
            if id.is_empty() {
                continue;
            }
            let mut info = DisplayInfo {
                id: id.clone(),
                name: wide(&name.monitorFriendlyDeviceName),
                connector: connector(name.outputTechnology).to_string(),
                manufacturer_id: name.edidManufactureId,
                product_code: name.edidProductCodeId,
                active,
                primary: false,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                refresh_hz: 0.0,
            };
            if active {
                let rr = p.targetInfo.refreshRate;
                if rr.Denominator != 0 {
                    info.refresh_hz = (rr.Numerator as f64 / rr.Denominator as f64 * 100.0).round() / 100.0;
                }
                let idx = p.sourceInfo.Anonymous.modeInfoIdx as usize;
                if let Some(m) = modes.get(idx) {
                    if m.infoType == DISPLAYCONFIG_MODE_INFO_TYPE_SOURCE {
                        let s = m.Anonymous.sourceMode;
                        info.width = s.width;
                        info.height = s.height;
                        info.x = s.position.x;
                        info.y = s.position.y;
                        info.primary = s.position.x == 0 && s.position.y == 0;
                    }
                }
            }
            match out.iter_mut().find(|d| d.id == id) {
                Some(existing) if active && !existing.active => *existing = info,
                Some(_) => {}
                None => out.push(info),
            }
        }
        out.sort_by_key(|d| (!d.active, d.x));
        Ok(out)
    }
}

fn parse_caps(caps: &str) -> (Option<String>, Vec<u8>) {
    let model = caps.find("model(").map(|i| {
        let rest = &caps[i + 6..];
        rest[..rest.find(')').unwrap_or(rest.len())].to_string()
    });
    // The input list is the bracket straight after "60" inside vcp(...)
    let mut inputs = Vec::new();
    if let Some(v) = caps.find("vcp(") {
        let body = &caps[v + 4..];
        if let Some(i) = body.find(" 60(").or_else(|| body.strip_prefix("60(").map(|_| 0)) {
            let start = body[i..].find('(').unwrap() + i + 1;
            if let Some(len) = body[start..].find(')') {
                inputs = body[start..start + len]
                    .split_whitespace()
                    .filter_map(|h| u8::from_str_radix(h, 16).ok())
                    .collect();
            }
        }
    }
    (model, inputs)
}

unsafe extern "system" fn each_monitor(h: HMONITOR, _dc: HDC, rect: *mut RECT, data: LPARAM) -> BOOL {
    let out = &mut *(data.0 as *mut Vec<DdcInfo>);
    let mut n = 0u32;
    if GetNumberOfPhysicalMonitorsFromHMONITOR(h, &mut n).is_err() || n == 0 {
        return TRUE;
    }
    let mut phys = vec![PHYSICAL_MONITOR::default(); n as usize];
    if GetPhysicalMonitorsFromHMONITOR(h, &mut phys).is_err() {
        return TRUE;
    }
    for m in &phys {
        let read = |code: u8| -> Option<u8> {
            let (mut cur, mut max) = (0u32, 0u32);
            (GetVCPFeatureAndVCPFeatureReply(m.hPhysicalMonitor, code, None, &mut cur, Some(&mut max)) != 0)
                .then_some((cur & 0xFF) as u8)
        };
        let mut caps = String::new();
        let mut len = 0u32;
        if GetCapabilitiesStringLength(m.hPhysicalMonitor, &mut len) != 0 && len > 0 {
            let mut buf = vec![0u8; len as usize];
            if CapabilitiesRequestAndCapabilitiesReply(m.hPhysicalMonitor, &mut buf) != 0 {
                caps = String::from_utf8_lossy(&buf).trim_end_matches('\0').to_string();
            }
        }
        let (model, inputs) = parse_caps(&caps);
        let desc = m.szPhysicalMonitorDescription;
        out.push(DdcInfo {
            description: wide(&desc),
            desktop_x: (*rect).left,
            desktop_y: (*rect).top,
            model,
            input: read(0x60),
            inputs,
            power: read(0xD6),
        });
    }
    let _ = DestroyPhysicalMonitors(&phys);
    TRUE
}

/// Ask each active monitor what it supports over DDC/CI. Read-only.
pub fn ddc_monitors() -> Vec<DdcInfo> {
    let mut out: Vec<DdcInfo> = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(None, None, Some(each_monitor), LPARAM(&mut out as *mut _ as isize));
    }
    out
}
