//! Linux: the tray menu. A tray icon there (AppIndicator / StatusNotifierItem) cannot say it was
//! clicked or where it is, so Glance's own pop-up cannot open from it. The desktop's own menu
//! stands in, with what the pop-up has: the scenes, the starred sound outputs and the volume,
//! sending monitors to linked computers and bringing them back, a monitor's other inputs, each
//! linked computer with its scenes and monitors, Identify, and a way to the pop-up itself
//! ("Quick controls…"), which has the rest.
//!
//! An AppIndicator menu does not change while it is attached, so it is built again whenever what
//! it shows changes. The window sends the whole picture each time; the menu is only replaced
//! when something in it is really different, so a volume change made elsewhere does not make
//! the menu flicker.

use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Deserialize, Serialize, Clone, PartialEq)]
pub struct TrayScene {
    pub id: String,
    pub name: String,
    pub active: bool,
}

/// A starred sound output, as the pop-up lists it.
#[derive(Deserialize, Serialize, Clone, PartialEq)]
pub struct TraySound {
    pub id: String,
    pub name: String,
    pub default: bool,
}

/// The output sound plays through now, for the volume submenu.
#[derive(Deserialize, Serialize, Clone, PartialEq)]
pub struct TrayVolume {
    pub id: String,
    pub name: String,
    pub volume: Option<f32>,
    pub muted: bool,
    /// Loudest it may go, 0 to 1.
    pub cap: Option<f32>,
}

/// "Send Dell to Work laptop", "Bring Dell back": a monitor input to switch to.
#[derive(Deserialize, Serialize, Clone, PartialEq)]
pub struct TrayInput {
    pub display: String,
    pub code: String,
    pub label: String,
    /// The input the monitor is on now: shown ticked, and not clickable.
    #[serde(default)]
    pub now: bool,
}

/// A linked computer: what it is doing, its scenes, and the monitors it can move.
#[derive(Deserialize, Serialize, Clone, PartialEq)]
pub struct TrayMachine {
    pub id: String,
    pub name: String,
    /// "Using Desk", "Not reachable" and the like.
    pub status: String,
    pub ok: bool,
    #[serde(default)]
    pub scenes: Vec<TrayScene>,
    /// Send and bring back, for the monitors it shares.
    #[serde(default)]
    pub inputs: Vec<TrayInput>,
    /// Its monitors' other sockets.
    #[serde(default)]
    pub others: Vec<TrayInput>,
}

#[derive(Deserialize, Serialize, Clone, PartialEq, Default)]
pub struct TrayState {
    pub scenes: Vec<TrayScene>,
    #[serde(default)]
    pub sound: Vec<TraySound>,
    #[serde(default)]
    pub volume: Option<TrayVolume>,
    #[serde(default)]
    pub inputs: Vec<TrayInput>,
    /// Sockets with no linked computer on them, under "Other inputs".
    #[serde(default)]
    pub others: Vec<TrayInput>,
    #[serde(default)]
    pub machines: Vec<TrayMachine>,
    /// Whether any display is on, so Identify has something to show.
    #[serde(default)]
    pub identify: bool,
}

/// What the menu shows now, so it is only rebuilt when that changes.
#[derive(Default)]
pub struct TrayMenu(Mutex<Option<TrayState>>);

const STEPS: [u32; 4] = [100, 75, 50, 25];

/// Volume to the nearest 5%, as the menu shows it. Rounding here keeps small changes (a slider
/// being dragged elsewhere) from rebuilding the menu each time.
fn percent(v: f32) -> u32 {
    ((v.clamp(0.0, 1.0) * 100.0 / 5.0).round() * 5.0) as u32
}

/// The menu as it would be drawn, without volume detail finer than it shows.
fn shown(s: &TrayState) -> TrayState {
    let mut s = s.clone();
    if let Some(v) = s.volume.as_mut() {
        v.volume = v.volume.map(|x| percent(x) as f32 / 100.0);
    }
    s
}

/// Take a new picture from the window and rebuild the menu if it shows something different.
pub fn update(app: &AppHandle, next: TrayState) -> Result<(), String> {
    let state = app.state::<TrayMenu>();
    {
        let mut now = state.0.lock().unwrap();
        let same = now.as_ref().is_some_and(|n| shown(n) == shown(&next));
        *now = Some(next);
        if same {
            return Ok(());
        }
    }
    rebuild(app)
}

/// Build the menu again from what it last showed. Needed after a click as well: GTK ticks or
/// unticks a check item by itself when it is clicked, whatever Glance then does.
pub fn rebuild(app: &AppHandle) -> Result<(), String> {
    let s = app.state::<TrayMenu>().0.lock().unwrap().clone().unwrap_or_default();
    let menu = build(app, &s).map_err(|e| e.to_string())?;
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Rebuild a moment later, off the menu's own click handler: replacing a menu from inside its
/// own signal is asking for trouble.
fn rebuild_soon(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(80));
        let _ = rebuild(&app);
    });
}

pub fn build(app: &AppHandle, s: &TrayState) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;
    let sep = || PredefinedMenuItem::separator(app);
    for sc in &s.scenes {
        menu.append(&CheckMenuItem::with_id(app, format!("scene:{}", sc.id), &sc.name, true, sc.active, None::<&str>)?)?;
    }
    if !s.scenes.is_empty() {
        menu.append(&sep()?)?;
    }
    for o in &s.sound {
        menu.append(&CheckMenuItem::with_id(app, format!("sound:{}", o.id), &o.name, true, o.default, None::<&str>)?)?;
    }
    if let Some(v) = &s.volume {
        let level = v.volume.map(percent);
        let title = match (v.muted, level) {
            (true, _) => "Volume: muted".to_string(),
            (false, Some(p)) => format!("Volume: {p}%"),
            (false, None) => "Volume".to_string(),
        };
        let sub = Submenu::with_id(app, "volume", title, true)?;
        // Named, so it is clear which output the levels are for when none is starred.
        sub.append(&MenuItem::with_id(app, "volume-name", &v.name, false, None::<&str>)?)?;
        sub.append(&CheckMenuItem::with_id(app, "mute", "Mute", true, v.muted, None::<&str>)?)?;
        sub.append(&sep()?)?;
        let cap = v.cap.filter(|c| *c > 0.0 && *c < 1.0).map(percent);
        for step in STEPS {
            let over = cap.is_some_and(|c| step > c);
            let label = if over { format!("{step}% (limited to {}%)", cap.unwrap_or(100)) } else { format!("{step}%") };
            sub.append(&CheckMenuItem::with_id(app, format!("vol:{step}"), label, !over, !v.muted && level == Some(step), None::<&str>)?)?;
        }
        if let Some(c) = cap.filter(|c| !STEPS.contains(c)) {
            sub.append(&CheckMenuItem::with_id(app, format!("vol:{c}"), format!("{c}% (the most it may go)"), true, !v.muted && level == Some(c), None::<&str>)?)?;
        }
        menu.append(&sub)?;
    }
    if !s.sound.is_empty() || s.volume.is_some() {
        menu.append(&sep()?)?;
    }
    for (i, inp) in s.inputs.iter().enumerate() {
        menu.append(&MenuItem::with_id(app, format!("input:{i}"), &inp.label, true, None::<&str>)?)?;
    }
    if !s.others.is_empty() {
        let sub = Submenu::with_id(app, "others", "Other inputs", true)?;
        append_others(app, &sub, "other", &s.others, true)?;
        menu.append(&sub)?;
    }
    if s.identify {
        menu.append(&MenuItem::with_id(app, "identify", "Identify screens", true, None::<&str>)?)?;
    }
    if !s.machines.is_empty() {
        menu.append(&sep()?)?;
        menu.append(&MenuItem::with_id(app, "machines-head", "Other computers", false, None::<&str>)?)?;
        for (mi, m) in s.machines.iter().enumerate() {
            let sub = Submenu::with_id(app, format!("machine:{mi}"), &m.name, true)?;
            sub.append(&MenuItem::with_id(app, format!("mstatus:{mi}"), &m.status, false, None::<&str>)?)?;
            if !m.scenes.is_empty() {
                sub.append(&sep()?)?;
            }
            for sc in &m.scenes {
                sub.append(&CheckMenuItem::with_id(app, format!("mscene:{mi}:{}", sc.id), &sc.name, m.ok, sc.active, None::<&str>)?)?;
            }
            if !m.inputs.is_empty() || !m.others.is_empty() {
                sub.append(&sep()?)?;
            }
            for (i, inp) in m.inputs.iter().enumerate() {
                sub.append(&MenuItem::with_id(app, format!("minput:{mi}:{i}"), &inp.label, m.ok, None::<&str>)?)?;
            }
            if !m.others.is_empty() {
                let others = Submenu::with_id(app, format!("mothers:{mi}"), "Other inputs", m.ok)?;
                append_others(app, &others, &format!("mother:{mi}"), &m.others, m.ok)?;
                sub.append(&others)?;
            }
            sub.append(&sep()?)?;
            sub.append(&MenuItem::with_id(app, format!("mopen:{mi}"), format!("Open {}…", m.name), true, None::<&str>)?)?;
            menu.append(&sub)?;
        }
    }
    menu.append(&MenuItem::with_id(app, "quick", "Quick controls…", true, None::<&str>)?)?;
    menu.append(&sep()?)?;
    menu.append(&MenuItem::with_id(app, "open", "Open Glance", true, None::<&str>)?)?;
    menu.append(&MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?)?;
    Ok(menu)
}

/// A monitor's other sockets, ticked where it is now. That one cannot be clicked: it is already there.
fn append_others(app: &AppHandle, sub: &Submenu<tauri::Wry>, prefix: &str, list: &[TrayInput], enabled: bool) -> tauri::Result<()> {
    for (i, inp) in list.iter().enumerate() {
        sub.append(&CheckMenuItem::with_id(app, format!("{prefix}:{i}"), &inp.label, enabled && !inp.now, inp.now, None::<&str>)?)?;
    }
    Ok(())
}

/// "3:7" from "minput:3:7": which linked computer, and which of its items.
fn pair(rest: &str) -> Option<(usize, &str)> {
    let (m, what) = rest.split_once(':')?;
    Some((m.parse().ok()?, what))
}

/// A click in the menu. Returns false for ids this menu does not own ("open", "quit"), which
/// the caller handles as on every system.
pub fn clicked(app: &AppHandle, id: &str) -> bool {
    let s = app.state::<TrayMenu>().0.lock().unwrap().clone().unwrap_or_default();
    if let Some(scene) = id.strip_prefix("scene:") {
        let _ = app.emit("tray-scene", scene.to_string());
        rebuild_soon(app);
    } else if let Some(out) = id.strip_prefix("sound:") {
        let _ = app.emit("ui-action", serde_json::json!({ "do": "sound", "id": out }));
        rebuild_soon(app);
    } else if id == "mute" || id.starts_with("vol:") {
        if let Some(v) = s.volume {
            let app = app.clone();
            let id = id.to_string();
            std::thread::spawn(move || {
                if id == "mute" {
                    let _ = glance_core::audio::set_muted(&v.id, !v.muted);
                } else if let Some(step) = id.strip_prefix("vol:").and_then(|n| n.parse::<u32>().ok()) {
                    let mut level = step as f32 / 100.0;
                    if let Some(cap) = v.cap.filter(|c| *c > 0.0 && *c < 1.0) {
                        level = level.min(cap);
                    }
                    let _ = glance_core::audio::set_volume(&v.id, level);
                    // Picking a level means wanting to hear it.
                    if v.muted {
                        let _ = glance_core::audio::set_muted(&v.id, false);
                    }
                }
                // The window reads the levels again and sends the menu its new picture. Rebuilt
                // here as well, in case nothing changed (the same level picked again).
                let _ = app.emit("ui-hello", ());
                std::thread::sleep(Duration::from_millis(80));
                let _ = rebuild(&app);
            });
        }
    } else if let Some(i) = id.strip_prefix("input:").and_then(|n| n.parse::<usize>().ok()) {
        if let Some(inp) = s.inputs.get(i) {
            let _ = app.emit("ui-action", serde_json::json!({ "do": "input", "display": inp.display, "code": inp.code }));
        }
    } else if let Some(i) = id.strip_prefix("other:").and_then(|n| n.parse::<usize>().ok()) {
        if let Some(inp) = s.others.get(i).filter(|i| !i.now) {
            let _ = app.emit("ui-action", serde_json::json!({ "do": "input", "display": inp.display, "code": inp.code }));
        }
        rebuild_soon(app);
    } else if let Some((mi, scene)) = id.strip_prefix("mscene:").and_then(pair) {
        if let Some(m) = s.machines.get(mi) {
            if !m.scenes.iter().any(|x| x.id == scene && x.active) {
                let _ = app.emit("ui-action", serde_json::json!({ "do": "peer-scene", "peer": m.id, "scene": scene }));
            }
        }
        rebuild_soon(app);
    } else if let Some((mi, i)) = id.strip_prefix("minput:").and_then(pair) {
        if let Some(inp) = s.machines.get(mi).zip(i.parse::<usize>().ok()).and_then(|(m, i)| m.inputs.get(i).map(|inp| (m, inp))) {
            let _ = app.emit("ui-action", serde_json::json!({ "do": "peer-input", "peer": inp.0.id, "display": inp.1.display, "code": inp.1.code }));
        }
    } else if let Some((mi, i)) = id.strip_prefix("mother:").and_then(pair) {
        if let Some((m, inp)) = s.machines.get(mi).zip(i.parse::<usize>().ok()).and_then(|(m, i)| m.others.get(i).map(|inp| (m, inp))).filter(|(_, inp)| !inp.now) {
            let _ = app.emit("ui-action", serde_json::json!({ "do": "peer-input", "peer": m.id, "display": inp.display, "code": inp.code }));
        }
        rebuild_soon(app);
    } else if let Some(mi) = id.strip_prefix("mopen:").and_then(|n| n.parse::<usize>().ok()) {
        if let Some(m) = s.machines.get(mi) {
            let _ = app.emit("ui-action", serde_json::json!({ "do": "peer-open", "peer": m.id }));
            crate::show_main(app);
        }
    } else if id == "identify" {
        let _ = app.emit("tray-identify", ());
    } else if id == "quick" {
        quick_controls(app);
    } else {
        return false;
    }
    true
}

/// Glance's tray pop-up, opened from the menu as a small window of its own. With no tray icon
/// position to go by, X11 puts it in the bottom-right corner of the main screen's work area,
/// where trays usually are. Wayland does not let an app place its windows, so there the
/// desktop puts it where it puts new windows. It goes away when it loses focus, or on Esc.
pub fn quick_controls(app: &AppHandle) {
    let Some(win) = app.get_webview_window("menu") else { return };
    let _ = app.emit("ui-hello", ()); // fresh volumes, as when the pop-up opens on Windows
    if let Ok(size) = win.outer_size() {
        let scale = win.scale_factor().unwrap_or(1.0);
        let _ = crate::place(app, "menu", size.width as f64 / scale, size.height as f64 / scale);
    }
    let _ = win.show();
    // GTK forgets the taskbar hint when a hidden window is shown again (see popup_show).
    let _ = win.set_skip_taskbar(true);
    let _ = win.set_focus();
    #[cfg(target_os = "linux")]
    {
        crate::raise::focus(&win);
        // The tray menu hands the keyboard back to the window that had it as it closes, which
        // can be after this one took it (Cinnamon). Ask again while it has not got it.
        std::thread::spawn(move || {
            for wait in [150, 350] {
                std::thread::sleep(Duration::from_millis(wait));
                if !win.is_visible().unwrap_or(false) || win.is_focused().unwrap_or(true) {
                    break;
                }
                crate::raise::focus(&win);
            }
        });
    }
}
