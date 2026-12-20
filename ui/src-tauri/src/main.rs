#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use glance_core::{DdcInfo, DisplayInfo, Saved, Target, VCP_INPUT, VCP_POWER};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

/// Everything the window needs to draw the real setup.
#[derive(Serialize, Clone)]
struct Snapshot {
    displays: Vec<DisplayInfo>,
    ddc: Vec<DdcInfo>,
}

#[derive(Default)]
struct Undo {
    /// The layout from before the last change, kept until the user says to keep the new one.
    saved: Mutex<Option<Saved>>,
    /// Goes up with every change, so an old countdown cannot undo a newer change.
    turn: AtomicU64,
}

#[tauri::command(async)]
fn snapshot() -> Result<Snapshot, String> {
    Ok(Snapshot { displays: glance_core::displays()?, ddc: glance_core::ddc_monitors() })
}

/// Change the layout. With `revert_after` (seconds) the old layout comes back by itself
/// unless `keep` is called first, so a layout that leaves the user with no picture fixes itself.
#[tauri::command(async)]
fn apply(app: AppHandle, undo: State<'_, Undo>, targets: Vec<Target>, revert_after: Option<u64>) -> Result<(), String> {
    let before = glance_core::capture()?;
    let turn = undo.turn.fetch_add(1, Ordering::SeqCst) + 1;
    if let Err(e) = glance_core::apply_layout(&targets, false) {
        let _ = glance_core::restore(&before); // a half-applied change is worse than none
        return Err(e);
    }
    match revert_after {
        Some(secs) => {
            *undo.saved.lock().unwrap() = Some(before);
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(secs));
                let undo = app.state::<Undo>();
                if undo.turn.load(Ordering::SeqCst) != turn {
                    return;
                }
                let saved = undo.saved.lock().unwrap().take();
                if let Some(saved) = saved {
                    let _ = glance_core::restore(&saved);
                    let _ = app.emit("reverted", ());
                }
            });
        }
        None => *undo.saved.lock().unwrap() = None,
    }
    Ok(())
}

#[tauri::command]
fn keep(undo: State<'_, Undo>) {
    *undo.saved.lock().unwrap() = None;
}

#[tauri::command(async)]
fn revert(undo: State<'_, Undo>) -> Result<(), String> {
    let saved = undo.saved.lock().unwrap().take();
    match saved {
        Some(saved) => glance_core::restore(&saved),
        None => Ok(()),
    }
}

/// Press a monitor's input button for the user. `code` is the monitor's own input number.
#[tauri::command(async)]
fn set_input(id: String, code: u8) -> Result<(), String> {
    glance_core::set_vcp(&id, VCP_INPUT, code)
}

#[tauri::command(async)]
fn set_power(id: String, on: bool) -> Result<(), String> {
    glance_core::set_vcp(&id, VCP_POWER, if on { 1 } else { 4 })
}

fn state_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("glance.json"))
}

/// The user's names, colours and scenes. The window owns the format; this only stores it.
#[tauri::command]
fn load_state(app: AppHandle) -> Result<Option<String>, String> {
    let file = state_file(&app)?;
    Ok(std::fs::read_to_string(file).ok())
}

#[tauri::command]
fn save_state(app: AppHandle, json: String) -> Result<(), String> {
    let file = state_file(&app)?;
    let tmp = file.with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &file).map_err(|e| e.to_string())
}

#[derive(Deserialize)]
struct TrayItem {
    id: String,
    name: String,
    active: bool,
}

/// Rebuild the tray's right-click menu from the user's scenes.
#[tauri::command]
fn set_tray(app: AppHandle, scenes: Vec<TrayItem>) -> Result<(), String> {
    let e = |e: tauri::Error| e.to_string();
    let menu = Menu::new(&app).map_err(e)?;
    for s in &scenes {
        let label = if s.active { format!("{}  (now)", s.name) } else { s.name.clone() };
        menu.append(&MenuItem::with_id(&app, format!("scene:{}", s.id), label, true, None::<&str>).map_err(e)?).map_err(e)?;
    }
    if !scenes.is_empty() {
        menu.append(&PredefinedMenuItem::separator(&app).map_err(e)?).map_err(e)?;
    }
    menu.append(&MenuItem::with_id(&app, "open", "Open Glance", true, None::<&str>).map_err(e)?).map_err(e)?;
    menu.append(&MenuItem::with_id(&app, "quit", "Quit", true, None::<&str>).map_err(e)?).map_err(e)?;
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_menu(Some(menu)).map_err(e)?;
    }
    Ok(())
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Tell the window whenever the displays change. Checks the display list every two seconds
/// (cheap) and asks the monitors for their input every ten (slow, it goes over the video cable).
fn watch(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last = String::new();
        let mut ddc: Vec<DdcInfo> = Vec::new();
        let mut tick = 0u32;
        loop {
            let displays = glance_core::displays().unwrap_or_default();
            let shape = serde_json::to_string(&displays).unwrap_or_default();
            if tick % 5 == 0 || shape != last.split('\n').next().unwrap_or("") {
                ddc = glance_core::ddc_monitors();
            }
            let now = format!("{}\n{}", shape, serde_json::to_string(&ddc).unwrap_or_default());
            if now != last {
                if !last.is_empty() {
                    let _ = app.emit("displays", Snapshot { displays, ddc: ddc.clone() });
                }
                last = now;
            }
            tick = tick.wrapping_add(1);
            std::thread::sleep(Duration::from_secs(2));
        }
    });
}

fn main() {
    tauri::Builder::default()
        .manage(Undo::default())
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Open Glance", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::with_id("main")
                .icon(app.default_window_icon().expect("window icon").clone())
                .tooltip("Glance")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "quit" => app.exit(0),
                    id => {
                        if let Some(scene) = id.strip_prefix("scene:") {
                            let _ = app.emit("tray-scene", scene.to_string());
                        }
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;
            watch(app.handle().clone());
            Ok(())
        })
        // Closing the window keeps Glance running in the tray.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![snapshot, apply, keep, revert, set_input, set_power, load_state, save_state, set_tray])
        .run(tauri::generate_context!())
        .expect("error while running Glance");
}
