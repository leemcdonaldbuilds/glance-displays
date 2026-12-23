use crate::{DdcInfo, DisplayInfo, Mode, Settings, Target};
use std::collections::HashMap;
use std::mem::size_of;
use windows::Win32::Devices::Display::*;
use windows::Win32::Foundation::{BOOL, FALSE, LPARAM, LUID, RECT, TRUE};
use windows::core::PCWSTR;
use windows::Win32::Graphics::Gdi::*;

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

/// What each monitor said it supports. Asking takes a second or more per monitor, and the
/// answer only changes when the monitors do, so it is asked once and remembered.
static CAPS: std::sync::Mutex<Option<HashMap<String, String>>> = std::sync::Mutex::new(None);

/// Forget what monitors said they support. Call when displays are added or removed.
pub fn forget_capabilities() {
    *CAPS.lock().unwrap() = None;
    *SILENT.lock().unwrap() = None;
}

/// Monitors that would not say what they support: how often in a row, and when last. Asking one
/// takes seconds and most never will, so after a few tries they are left alone for a while.
static SILENT: std::sync::Mutex<Option<HashMap<String, crate::Silence>>> = std::sync::Mutex::new(None);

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
        let key = format!("{},{},{}", (*rect).left, (*rect).top, wide(&{ m.szPhysicalMonitorDescription }));
        let known = CAPS.lock().unwrap().as_ref().and_then(|c| c.get(&key).cloned());
        let caps = known.unwrap_or_else(|| {
            let mut caps = String::new();
            if SILENT.lock().unwrap().as_ref().and_then(|s| s.get(&key)).is_some_and(|s| s.leave_alone()) {
                return caps;
            }
            let mut len = 0u32;
            if GetCapabilitiesStringLength(m.hPhysicalMonitor, &mut len) != 0 && len > 0 {
                let mut buf = vec![0u8; len as usize];
                if CapabilitiesRequestAndCapabilitiesReply(m.hPhysicalMonitor, &mut buf) != 0 {
                    caps = String::from_utf8_lossy(&buf).trim_end_matches('\0').to_string();
                }
            }
            if caps.is_empty() {
                SILENT.lock().unwrap().get_or_insert_with(HashMap::new).entry(key).or_default().again();
            } else {
                CAPS.lock().unwrap().get_or_insert_with(HashMap::new).insert(key, caps.clone());
            }
            caps
        });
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

// ---------------------------------------------------------------------------
// Changing things. Everything above only reads.
// ---------------------------------------------------------------------------

const MODE_IDX_INVALID: u32 = 0xffff_ffff;

/// A full copy of the current desktop layout, so it can be put back.
#[derive(Clone)]
pub struct Saved {
    paths: Vec<DISPLAYCONFIG_PATH_INFO>,
    modes: Vec<DISPLAYCONFIG_MODE_INFO>,
}

unsafe fn query(flags: QUERY_DISPLAY_CONFIG_FLAGS) -> Result<Saved, String> {
    let (mut np, mut nm) = (0u32, 0u32);
    GetDisplayConfigBufferSizes(flags, &mut np, &mut nm).ok().map_err(|e| e.to_string())?;
    let mut paths = vec![DISPLAYCONFIG_PATH_INFO::default(); np as usize];
    let mut modes = vec![DISPLAYCONFIG_MODE_INFO::default(); nm as usize];
    QueryDisplayConfig(flags, &mut np, paths.as_mut_ptr(), &mut nm, modes.as_mut_ptr(), None)
        .ok()
        .map_err(|e| e.to_string())?;
    paths.truncate(np as usize);
    modes.truncate(nm as usize);
    Ok(Saved { paths, modes })
}

fn luid(l: LUID) -> (u32, i32) {
    (l.LowPart, l.HighPart)
}

/// Looks up monitor device paths, remembering answers because the full path list repeats each target many times.
struct Names(HashMap<((u32, i32), u32), String>);
impl Names {
    unsafe fn of(&mut self, p: &DISPLAYCONFIG_PATH_INFO) -> String {
        let key = (luid(p.targetInfo.adapterId), p.targetInfo.id);
        if let Some(n) = self.0.get(&key) {
            return n.clone();
        }
        let mut name = DISPLAYCONFIG_TARGET_DEVICE_NAME::default();
        name.header.r#type = DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME;
        name.header.size = size_of::<DISPLAYCONFIG_TARGET_DEVICE_NAME>() as u32;
        name.header.adapterId = p.targetInfo.adapterId;
        name.header.id = p.targetInfo.id;
        let n = if DisplayConfigGetDeviceInfo(&mut name.header) == 0 { wide(&name.monitorDevicePath) } else { String::new() };
        self.0.insert(key, n.clone());
        n
    }
}

fn set(paths: &[DISPLAYCONFIG_PATH_INFO], modes: Option<&[DISPLAYCONFIG_MODE_INFO]>, flags: SET_DISPLAY_CONFIG_FLAGS) -> Result<(), String> {
    let code = unsafe { SetDisplayConfig(Some(paths), modes, flags) };
    match code {
        0 => Ok(()),
        87 => Err("Windows rejected that layout (invalid combination)".into()),
        1610 => Err("Windows says that layout is not possible with these displays".into()),
        31 => Err("The graphics driver refused the change".into()),
        5 => Err("Glance is not allowed to change displays from here (remote or locked session)".into()),
        n => Err(format!("Windows could not apply the layout (error {n})")),
    }
}

/// Remember the layout as it is now.
pub fn capture() -> Result<Saved, String> {
    unsafe { query(QDC_ONLY_ACTIVE_PATHS) }
}

/// Put back a layout taken with `capture`.
pub fn restore(saved: &Saved) -> Result<(), String> {
    set(&saved.paths, Some(&saved.modes), SDC_APPLY | SDC_USE_SUPPLIED_DISPLAY_CONFIG | SDC_ALLOW_CHANGES | SDC_SAVE_TO_DATABASE)
}

/// Turn on exactly the displays in `targets`, at those positions, and turn the rest off.
/// With `test_only` nothing changes: Windows is only asked whether it would accept the layout.
pub fn apply_layout(targets: &[Target], test_only: bool) -> Result<(), String> {
    if targets.is_empty() {
        return Err("A layout needs at least one display".into());
    }
    // Windows wants the main display at 0,0.
    let origin = targets.iter().find(|t| t.primary).unwrap_or(&targets[0]);
    let (ox, oy) = (origin.x, origin.y);
    let act = if test_only { SDC_VALIDATE } else { SDC_APPLY };

    unsafe {
        let mut names = Names(HashMap::new());
        let active = query(QDC_ONLY_ACTIVE_PATHS)?;
        let mut now: Vec<String> = active.paths.iter().map(|p| names.of(p)).collect();
        now.sort();
        let mut want: Vec<String> = targets.iter().map(|t| t.id.clone()).collect();
        want.sort();

        // Step 1: change which displays are on, if that differs. Windows picks the modes.
        if now != want {
            let all = query(QDC_ALL_PATHS)?;
            let mut chosen: Vec<DISPLAYCONFIG_PATH_INFO> = Vec::new();
            let mut used: Vec<((u32, i32), u32)> = Vec::new();
            for t in targets {
                let mut pick: Option<DISPLAYCONFIG_PATH_INFO> = None;
                for p in &all.paths {
                    if !p.targetInfo.targetAvailable.as_bool() || names.of(p) != t.id {
                        continue;
                    }
                    let src = (luid(p.sourceInfo.adapterId), p.sourceInfo.id);
                    if used.contains(&src) {
                        continue; // each display needs its own source, or it would mirror another
                    }
                    let is_active = p.flags & DISPLAYCONFIG_PATH_ACTIVE != 0;
                    if pick.is_none() || is_active {
                        pick = Some(*p);
                    }
                    if is_active {
                        break;
                    }
                }
                let mut p = pick.ok_or_else(|| format!("Display is not connected: {}", t.id))?;
                used.push((luid(p.sourceInfo.adapterId), p.sourceInfo.id));
                p.flags = DISPLAYCONFIG_PATH_ACTIVE;
                p.sourceInfo.Anonymous.modeInfoIdx = MODE_IDX_INVALID;
                p.targetInfo.Anonymous.modeInfoIdx = MODE_IDX_INVALID;
                chosen.push(p);
            }
            let supplied = set(&chosen, None, act | SDC_USE_SUPPLIED_DISPLAY_CONFIG | SDC_ALLOW_CHANGES | SDC_SAVE_TO_DATABASE);
            if supplied.is_err() {
                // Fall back to a layout Windows has seen before for this set of displays.
                set(&chosen, None, act | SDC_TOPOLOGY_SUPPLIED | SDC_ALLOW_PATH_ORDER_CHANGES).map_err(|_| supplied.unwrap_err())?;
            }
            if test_only {
                return Ok(()); // positions can only be checked once the displays are really on
            }
        }

        // Step 2: positions and sizes.
        let mut cur = query(QDC_ONLY_ACTIVE_PATHS)?;
        let mut changed = false;
        for p in &cur.paths {
            let id = names.of(p);
            let Some(t) = targets.iter().find(|t| t.id == id) else { continue };
            let idx = p.sourceInfo.Anonymous.modeInfoIdx as usize;
            let Some(m) = cur.modes.get_mut(idx) else { continue };
            if m.infoType != DISPLAYCONFIG_MODE_INFO_TYPE_SOURCE {
                continue;
            }
            let s = &mut m.Anonymous.sourceMode;
            let (x, y) = (t.x - ox, t.y - oy);
            let (w, h) = (t.width.unwrap_or(s.width), t.height.unwrap_or(s.height));
            if s.position.x != x || s.position.y != y || s.width != w || s.height != h {
                s.position.x = x;
                s.position.y = y;
                s.width = w;
                s.height = h;
                changed = true;
            }
        }
        if changed {
            set(&cur.paths, Some(&cur.modes), act | SDC_USE_SUPPLIED_DISPLAY_CONFIG | SDC_ALLOW_CHANGES | SDC_SAVE_TO_DATABASE)?;
        }
        Ok(())
    }
}

struct VcpWrite {
    x: i32,
    y: i32,
    code: u8,
    value: u32,
    done: bool,
}

unsafe extern "system" fn write_monitor(h: HMONITOR, _dc: HDC, rect: *mut RECT, data: LPARAM) -> BOOL {
    let w = &mut *(data.0 as *mut VcpWrite);
    if (*rect).left != w.x || (*rect).top != w.y {
        return TRUE;
    }
    let mut n = 0u32;
    if GetNumberOfPhysicalMonitorsFromHMONITOR(h, &mut n).is_err() || n == 0 {
        return FALSE;
    }
    let mut phys = vec![PHYSICAL_MONITOR::default(); n as usize];
    if GetPhysicalMonitorsFromHMONITOR(h, &mut phys).is_ok() {
        for m in &phys {
            if SetVCPFeature(m.hPhysicalMonitor, w.code, w.value) != 0 {
                w.done = true;
            }
        }
        let _ = DestroyPhysicalMonitors(&phys);
    }
    FALSE
}

/// Send one DDC/CI setting to a display, for example input source (0x60) or power (0xD6).
/// The display has to be part of the desktop, because Windows only talks DDC to active displays.
pub fn set_vcp(display_id: &str, code: u8, value: u8) -> Result<(), String> {
    let d = displays()?.into_iter().find(|d| d.id == display_id).ok_or("That display is not connected")?;
    if !d.active {
        return Err("That display is not in use by Windows right now, so it cannot be reached".into());
    }
    let mut w = VcpWrite { x: d.x, y: d.y, code, value: value as u32, done: false };
    unsafe {
        let _ = EnumDisplayMonitors(None, None, Some(write_monitor), LPARAM(&mut w as *mut _ as isize));
    }
    if w.done { Ok(()) } else { Err("The display did not accept the command".into()) }
}

// ---------------------------------------------------------------------------
// Resolution, refresh rate, rotation and scale of one display.
// ---------------------------------------------------------------------------

/// Windows' own name for the desktop area a display shows ("\\.\DISPLAY1"), plus its source ids.
unsafe fn source_of(display_id: &str) -> Result<(Vec<u16>, LUID, u32), String> {
    let mut names = Names(HashMap::new());
    let active = query(QDC_ONLY_ACTIVE_PATHS)?;
    for p in &active.paths {
        if names.of(p) != display_id {
            continue;
        }
        let mut src = DISPLAYCONFIG_SOURCE_DEVICE_NAME::default();
        src.header.r#type = DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME;
        src.header.size = size_of::<DISPLAYCONFIG_SOURCE_DEVICE_NAME>() as u32;
        src.header.adapterId = p.sourceInfo.adapterId;
        src.header.id = p.sourceInfo.id;
        if DisplayConfigGetDeviceInfo(&mut src.header) != 0 {
            return Err("Windows would not name that display".into());
        }
        return Ok((src.viewGdiDeviceName.to_vec(), p.sourceInfo.adapterId, p.sourceInfo.id));
    }
    Err("That display is not in use right now, so its settings cannot be read or changed".into())
}

fn blank_mode() -> DEVMODEW {
    DEVMODEW { dmSize: size_of::<DEVMODEW>() as u16, ..Default::default() }
}

fn degrees(o: DEVMODE_DISPLAY_ORIENTATION) -> u32 {
    match o {
        DMDO_90 => 90,
        DMDO_180 => 180,
        DMDO_270 => 270,
        _ => 0,
    }
}

// Windows has no public call for per-display scale. These two request numbers are what its own
// settings page uses; they have been stable since Windows 10.
const DPI_GET: DISPLAYCONFIG_DEVICE_INFO_TYPE = DISPLAYCONFIG_DEVICE_INFO_TYPE(-3);
const DPI_SET: DISPLAYCONFIG_DEVICE_INFO_TYPE = DISPLAYCONFIG_DEVICE_INFO_TYPE(-4);
const SCALES: [u32; 12] = [100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];

#[repr(C)]
struct DpiGet {
    header: DISPLAYCONFIG_DEVICE_INFO_HEADER,
    min_rel: i32,
    cur_rel: i32,
    max_rel: i32,
}

#[repr(C)]
struct DpiSet {
    header: DISPLAYCONFIG_DEVICE_INFO_HEADER,
    rel: i32,
}

/// (current, recommended, allowed) scale percentages.
unsafe fn scale_of(adapter: LUID, source: u32) -> Option<(u32, u32, Vec<u32>)> {
    let mut g = DpiGet { header: Default::default(), min_rel: 0, cur_rel: 0, max_rel: 0 };
    g.header.r#type = DPI_GET;
    g.header.size = size_of::<DpiGet>() as u32;
    g.header.adapterId = adapter;
    g.header.id = source;
    if DisplayConfigGetDeviceInfo(&mut g.header) != 0 {
        return None;
    }
    // Steps are counted from the recommended value, which sits -min_rel steps up the list.
    let rec = (-g.min_rel) as usize;
    let cur = (rec as i32 + g.cur_rel.clamp(g.min_rel, g.max_rel)) as usize;
    let top = (rec as i32 + g.max_rel) as usize;
    Some((*SCALES.get(cur)?, *SCALES.get(rec)?, SCALES.iter().take(top + 1).copied().collect()))
}

/// What a display is set to and what it could be set to.
pub fn settings(display_id: &str) -> Result<Settings, String> {
    unsafe {
        let (name, adapter, source) = source_of(display_id)?;
        let mut now = blank_mode();
        if !EnumDisplaySettingsW(PCWSTR(name.as_ptr()), ENUM_CURRENT_SETTINGS, &mut now).as_bool() {
            return Err("Windows would not report that display's settings".into());
        }
        let rotation = degrees(now.Anonymous1.Anonymous2.dmDisplayOrientation);
        let turned = rotation == 90 || rotation == 270;
        let flat = |w: u32, h: u32| if turned { (h, w) } else { (w, h) };
        let (cw, ch) = flat(now.dmPelsWidth, now.dmPelsHeight);
        let mut modes: Vec<Mode> = Vec::new();
        let mut i = 0u32;
        loop {
            let mut m = blank_mode();
            if !EnumDisplaySettingsW(PCWSTR(name.as_ptr()), ENUM_DISPLAY_SETTINGS_MODE(i), &mut m).as_bool() {
                break;
            }
            i += 1;
            let (w, h) = flat(m.dmPelsWidth, m.dmPelsHeight);
            let mode = Mode { width: w, height: h, hz: m.dmDisplayFrequency };
            if m.dmBitsPerPel == 32 && w >= 800 && !modes.contains(&mode) {
                modes.push(mode);
            }
        }
        modes.sort_by(|a, b| (b.width, b.height, b.hz).cmp(&(a.width, a.height, a.hz)));
        let scale = scale_of(adapter, source);
        Ok(Settings {
            current: Mode { width: cw, height: ch, hz: now.dmDisplayFrequency },
            modes,
            rotation,
            scale: scale.as_ref().map(|s| s.0),
            scale_recommended: scale.as_ref().map(|s| s.1),
            scales: scale.map(|s| s.2).unwrap_or_default(),
        })
    }
}

/// Change a display's resolution, refresh rate and rotation in one go.
pub fn set_mode(display_id: &str, mode: &Mode, rotation: u32) -> Result<(), String> {
    unsafe {
        let (name, _, _) = source_of(display_id)?;
        let mut m = blank_mode();
        if !EnumDisplaySettingsW(PCWSTR(name.as_ptr()), ENUM_CURRENT_SETTINGS, &mut m).as_bool() {
            return Err("Windows would not report that display's settings".into());
        }
        let turned = rotation == 90 || rotation == 270;
        m.dmPelsWidth = if turned { mode.height } else { mode.width };
        m.dmPelsHeight = if turned { mode.width } else { mode.height };
        m.dmDisplayFrequency = mode.hz;
        m.Anonymous1.Anonymous2.dmDisplayOrientation = match rotation {
            90 => DMDO_90,
            180 => DMDO_180,
            270 => DMDO_270,
            _ => DMDO_DEFAULT,
        };
        m.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY | DM_DISPLAYORIENTATION;
        let r = ChangeDisplaySettingsExW(PCWSTR(name.as_ptr()), Some(&m), None, CDS_UPDATEREGISTRY, None);
        match r {
            DISP_CHANGE_SUCCESSFUL => Ok(()),
            DISP_CHANGE_BADMODE => Err("The display cannot run at that setting".into()),
            DISP_CHANGE_RESTART => Err("Windows wants a restart before that setting can apply".into()),
            other => Err(format!("Windows refused the change ({})", other.0)),
        }
    }
}

/// Change text and app size on one display, in percent.
pub fn set_scale(display_id: &str, percent: u32) -> Result<(), String> {
    unsafe {
        let (_, adapter, source) = source_of(display_id)?;
        let (_, rec, allowed) = scale_of(adapter, source).ok_or("Windows would not report this display's scale")?;
        if !allowed.contains(&percent) {
            return Err("That scale is not offered for this display".into());
        }
        let pos = |p: u32| SCALES.iter().position(|&s| s == p).unwrap_or(0) as i32;
        let mut s = DpiSet { header: Default::default(), rel: pos(percent) - pos(rec) };
        s.header.r#type = DPI_SET;
        s.header.size = size_of::<DpiSet>() as u32;
        s.header.adapterId = adapter;
        s.header.id = source;
        if DisplayConfigSetDeviceInfo(&s.header) != 0 {
            return Err("Windows refused the scale change".into());
        }
        Ok(())
    }
}

// ---------------------------------------------------------------------------
// A small picture of what a display is showing, for the miniature in the app.
// ---------------------------------------------------------------------------

/// Copy an area of the desktop, shrunk to `out_w` pixels wide, as the bytes of a BMP file.
pub fn thumbnail(x: i32, y: i32, width: u32, height: u32, out_w: u32) -> Result<Vec<u8>, String> {
    if width == 0 || height == 0 {
        return Err("Nothing to capture".into());
    }
    let out_h = (out_w as u64 * height as u64 / width as u64).max(1) as u32;
    unsafe {
        let screen = GetDC(None);
        let mem = CreateCompatibleDC(screen);
        let bmp = CreateCompatibleBitmap(screen, out_w as i32, out_h as i32);
        let old = SelectObject(mem, bmp);
        SetStretchBltMode(mem, HALFTONE);
        let ok = StretchBlt(mem, 0, 0, out_w as i32, out_h as i32, screen, x, y, width as i32, height as i32, SRCCOPY).as_bool();
        SelectObject(mem, old);

        let stride = ((out_w * 3 + 3) / 4 * 4) as usize;
        let mut pixels = vec![0u8; stride * out_h as usize];
        let mut info = BITMAPINFO::default();
        info.bmiHeader.biSize = size_of::<BITMAPINFOHEADER>() as u32;
        info.bmiHeader.biWidth = out_w as i32;
        info.bmiHeader.biHeight = out_h as i32; // bottom-up, as BMP files want
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 24;
        let lines = if ok { GetDIBits(mem, bmp, 0, out_h, Some(pixels.as_mut_ptr() as *mut _), &mut info, DIB_RGB_COLORS) } else { 0 };
        let _ = DeleteObject(bmp);
        let _ = DeleteDC(mem);
        ReleaseDC(None, screen);
        if lines == 0 {
            return Err("Windows would not let the screen be copied".into());
        }

        let mut file = Vec::with_capacity(54 + pixels.len());
        file.extend_from_slice(b"BM");
        file.extend_from_slice(&((54 + pixels.len()) as u32).to_le_bytes());
        file.extend_from_slice(&[0; 4]);
        file.extend_from_slice(&54u32.to_le_bytes());
        file.extend_from_slice(&40u32.to_le_bytes());
        file.extend_from_slice(&(out_w as i32).to_le_bytes());
        file.extend_from_slice(&(out_h as i32).to_le_bytes());
        file.extend_from_slice(&1u16.to_le_bytes());
        file.extend_from_slice(&24u16.to_le_bytes());
        file.extend_from_slice(&[0; 24]);
        file.extend_from_slice(&pixels);
        Ok(file)
    }
}
