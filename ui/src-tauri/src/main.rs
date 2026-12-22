#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod remote;
mod peers;
mod single;
mod tvpower;
mod update;

use glance_core::{DdcInfo, DisplayInfo, Mode, Saved, Settings, Target, VCP_INPUT, VCP_POWER};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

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
    /// See `confirm_deadline`.
    deadline: AtomicU64,
    /// Text sizes from before the last change. They are not part of a saved layout, so they are put back separately.
    scales: Mutex<Vec<(String, u32)>>,
}

#[tauri::command(async)]
fn snapshot(quick: bool) -> Result<Snapshot, String> {
    // `quick` skips asking the monitors themselves, which can take seconds the first time.
    Ok(Snapshot { displays: glance_core::displays()?, ddc: if quick { Vec::new() } else { glance_core::ddc_monitors() } })
}

/// Change the layout. With `revert_after` (seconds) the old layout comes back by itself
/// unless `keep` is called first, so a layout that leaves the user with no picture fixes itself.
/// Resolution, refresh rate, rotation and text size one display should have in a scene.
/// Anything left out stays as it is.
#[derive(serde::Deserialize, Clone)]
struct Tune {
    id: String,
    mode: Option<Mode>,
    rotation: Option<u32>,
    scale: Option<u32>,
}

/// Bring displays to the settings a scene asks for. Returns true if any resolution or rotation changed.
fn tune(list: &[Tune], old_scales: &mut Vec<(String, u32)>) -> Result<bool, String> {
    let mut resized = false;
    for t in list {
        if t.mode.is_none() && t.rotation.is_none() && t.scale.is_none() {
            continue; // nothing asked for, so no need to wait for this display
        }
        // A display that was just turned on can take a moment before Windows will talk about it.
        let mut now = glance_core::settings(&t.id);
        for _ in 0..6 {
            if now.is_ok() {
                break;
            }
            std::thread::sleep(Duration::from_millis(500));
            now = glance_core::settings(&t.id);
        }
        // A display that never came up (off, or showing another computer) is skipped. The rest
        // of the scene should still start.
        let Ok(now) = now else { continue };
        let mode = t.mode.clone().unwrap_or_else(|| now.current.clone());
        let rotation = t.rotation.unwrap_or(now.rotation);
        if mode != now.current || rotation != now.rotation {
            if glance_core::set_mode(&t.id, &mode, rotation).is_ok() {
                resized = true;
            }
        }
        if let (Some(want), Some(have)) = (t.scale, now.scale) {
            if want != have && glance_core::set_scale(&t.id, want).is_ok() {
                old_scales.push((t.id.clone(), have));
            }
        }
    }
    Ok(resized)
}

/// Change the layout. With `revert_after` (seconds) the old layout comes back by itself
/// unless `keep` is called first, so a layout that leaves the user with no picture fixes itself.
#[tauri::command(async)]
fn apply(app: AppHandle, undo: State<'_, Undo>, targets: Vec<Target>, tuning: Option<Vec<Tune>>, revert_after: Option<u64>) -> Result<(), String> {
    let all = glance_core::displays().unwrap_or_default();
    let wanted: Vec<String> = targets
        .iter()
        .map(|t| format!("{}{} at {},{}", all.iter().find(|d| d.id == t.id).map(|d| d.name.as_str()).unwrap_or("a screen that is not connected"), if t.primary { " (main)" } else { "" }, t.x, t.y))
        .collect();
    let sizes = tuning.as_deref().unwrap_or(&[]).iter().filter(|t| t.mode.is_some() || t.rotation.is_some() || t.scale.is_some()).count();
    log(&app, &format!("apply: {} | {} with a size, turn or scale of their own | {} | before: {}", wanted.join("; "), sizes, match revert_after { Some(s) => format!("goes back after {s}s unless kept"), None => "no keep-or-go-back".into() }, describe(&all)));
    let logged = app.clone();
    let done = with_undo(app, &undo, revert_after, |scales| {
        glance_core::apply_layout(&targets, false)?;
        // Sizes can only be set once the displays are on, and positions depend on sizes, so the
        // positions are applied a second time afterwards.
        if tune(tuning.as_deref().unwrap_or(&[]), scales)? {
            glance_core::apply_layout(&targets, false)?;
        }
        Ok(())
    });
    log(&logged, &format!("apply {} | now: {}", outcome(&done), describe(&glance_core::displays().unwrap_or_default())));
    done
}

/// Put back a layout and the text sizes that went with it.
fn put_back(undo: &Undo, saved: &Saved) -> Result<(), String> {
    let r = glance_core::restore(saved);
    for (id, percent) in undo.scales.lock().unwrap().drain(..) {
        let _ = glance_core::set_scale(&id, percent);
    }
    r
}

/// Run a change to the displays so that it can be undone, by hand or by the countdown.
fn with_undo(app: AppHandle, undo: &Undo, revert_after: Option<u64>, change: impl FnOnce(&mut Vec<(String, u32)>) -> Result<(), String>) -> Result<(), String> {
    let before = glance_core::capture()?;
    let turn = undo.turn.fetch_add(1, Ordering::SeqCst) + 1;
    let mut scales = Vec::new();
    let done = change(&mut scales);
    *undo.scales.lock().unwrap() = scales;
    if let Err(e) = done {
        let _ = put_back(undo, &before); // a half-applied change is worse than none
        return Err(e);
    }
    match revert_after {
        Some(secs) => {
            *undo.saved.lock().unwrap() = Some(before);
            undo.deadline.store(0, Ordering::SeqCst);
            std::thread::spawn(move || {
                let undo = app.state::<Undo>();
                let current = || undo.turn.load(Ordering::SeqCst) == turn && undo.saved.lock().unwrap().is_some();
                // Windows can take many seconds to bring several displays up, moving things about as
                // it goes. Ask nothing until the layout has stayed the same for two seconds.
                let (mut last, mut same, mut waited) = (String::new(), 0, 0);
                while same < 4 && waited < 60 && current() {
                    std::thread::sleep(Duration::from_millis(500));
                    let now = serde_json::to_string(&glance_core::displays().unwrap_or_default()).unwrap_or_default();
                    same = if now == last { same + 1 } else { 0 };
                    last = now;
                    waited += 1;
                }
                if !current() {
                    log(&app, "keep-or-go-back: dropped before asking, because something else changed the screens or it was already answered");
                    return;
                }
                // Only now put the question on every screen and start the one countdown they all show.
                let shown = confirm_show(&app);
                log(&app, &format!("keep-or-go-back: asking for {secs}s after waiting {}s for the screens to settle. Cards {}", waited / 2, outcome(&shown)));
                std::thread::sleep(Duration::from_millis(700)); // let the question appear first
                undo.deadline.store(now_ms() + secs * 1000, Ordering::SeqCst);
                while now_ms() < undo.deadline.load(Ordering::SeqCst) {
                    std::thread::sleep(Duration::from_millis(200));
                }
                if undo.turn.load(Ordering::SeqCst) != turn {
                    return;
                }
                let saved = undo.saved.lock().unwrap().take();
                if let Some(saved) = saved {
                    let back = put_back(&undo, &saved);
                    confirm_hide(app.clone());
                    log(&app, &format!("keep-or-go-back: nobody answered, went back {} | now: {}", outcome(&back), describe(&glance_core::displays().unwrap_or_default())));
                    let _ = app.emit("reverted", ());
                }
            });
        }
        None => *undo.saved.lock().unwrap() = None,
    }
    Ok(())
}

fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// When the layout goes back by itself, in milliseconds since 1970. 0 while still waiting for
/// the screens to settle. Every "keep or go back" card reads this, so they all count the same.
#[tauri::command]
fn confirm_deadline(undo: State<'_, Undo>) -> u64 {
    undo.deadline.load(Ordering::SeqCst)
}

#[tauri::command]
fn keep(app: AppHandle, undo: State<'_, Undo>) {
    log(&app, "keep-or-go-back: kept");
    *undo.saved.lock().unwrap() = None;
    undo.scales.lock().unwrap().clear();
    confirm_hide(app);
}

#[tauri::command(async)]
fn revert(app: AppHandle, undo: State<'_, Undo>) -> Result<(), String> {
    confirm_hide(app.clone());
    let saved = undo.saved.lock().unwrap().take();
    let done = match saved {
        Some(saved) => put_back(&undo, &saved),
        None => Ok(()),
    };
    log(&app, &format!("keep-or-go-back: asked to go back, {} | now: {}", outcome(&done), describe(&glance_core::displays().unwrap_or_default())));
    done
}

/// What one display is set to and what it offers: resolution, refresh rate, rotation, scale.
#[tauri::command(async)]
fn display_settings(id: String) -> Result<Settings, String> {
    glance_core::settings(&id)
}

/// Change resolution, refresh rate and rotation, with the same safety net as a layout change.
#[tauri::command(async)]
fn set_mode(app: AppHandle, undo: State<'_, Undo>, id: String, mode: Mode, rotation: u32, revert_after: Option<u64>) -> Result<(), String> {
    let logged = app.clone();
    let done = with_undo(app, &undo, revert_after, |_| glance_core::set_mode(&id, &mode, rotation));
    log(&logged, &format!("size: {} to {}x{} {}Hz turned {rotation}, {}", name_of(&id), mode.width, mode.height, mode.hz, outcome(&done)));
    done
}

#[tauri::command(async)]
fn set_scale(app: AppHandle, id: String, percent: u32) -> Result<(), String> {
    let done = glance_core::set_scale(&id, percent);
    log(&app, &format!("scale: {} to {percent}, {}", name_of(&id), outcome(&done)));
    done
}

fn base64(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len() / 3 * 4 + 4);
    for c in data.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if c.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if c.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

/// A small picture of what each display in use is showing right now, as (display id, image).
/// Stays on this PC: it goes to the app's own window and nowhere else.
#[tauri::command(async)]
fn thumbnails() -> Vec<(String, String)> {
    glance_core::displays()
        .unwrap_or_default()
        .iter()
        .filter(|d| d.active)
        .filter_map(|d| {
            let bmp = glance_core::thumbnail(d.x, d.y, d.width, d.height, 320).ok()?;
            Some((d.id.clone(), format!("data:image/bmp;base64,{}", base64(&bmp))))
        })
        .collect()
}

/// Put a window over an area of the desktop, given in the units `glance_core` reports:
/// pixels on Windows and Linux, points on macOS.
fn cover(win: &tauri::WebviewWindow, x: i32, y: i32, w: u32, h: u32) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    {
        win.set_position(tauri::LogicalPosition::new(x as f64, y as f64))?;
        win.set_size(tauri::LogicalSize::new(w as f64, h as f64))
    }
    #[cfg(not(target_os = "macos"))]
    {
        win.set_position(PhysicalPosition::new(x, y))?;
        win.set_size(PhysicalSize::new(w, h))
    }
}

/// Cover every screen in use with a large "keep or go back" question, so it cannot be missed.
fn confirm_show(app: &AppHandle) -> Result<(), String> {
    confirm_hide(app.clone());
    let e = |e: tauri::Error| e.to_string();
    let mut made = Vec::new();
    for (i, d) in glance_core::displays()?.iter().filter(|d| d.active).enumerate() {
        let win = WebviewWindowBuilder::new(app, format!("confirm-{i}"), WebviewUrl::App("index.html?popup=confirm".into()))
            .title("Glance")
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .resizable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .visible(false)
            .build()
            .map_err(e)?;
        cover(&win, d.x, d.y, d.width, d.height).map_err(e)?;
        made.push((win, d.primary));
    }
    // Show them together once all are in place, so none is seen moving.
    for (win, primary) in made {
        win.show().map_err(e)?;
        if primary {
            let _ = win.set_focus();
        }
    }
    Ok(())
}

#[tauri::command]
fn confirm_hide(app: AppHandle) {
    for (label, win) in app.webview_windows() {
        if label.starts_with("confirm-") {
            let _ = win.destroy();
        }
    }
}

/// Ask a Sony TV over the network whether it is on. Many TVs keep their HDMI link alive in
/// standby, so Windows goes on believing the screen is there; the TV itself knows better.
/// Returns "active", "standby", or an error when nothing answers.
fn tv_status(host: &str, wait_ms: u64) -> Result<String, String> {
    use std::io::{Read, Write};
    let ip: std::net::Ipv4Addr = host.parse().map_err(|_| "not an address".to_string())?;
    let wait = Duration::from_millis(wait_ms);
    let mut s = std::net::TcpStream::connect_timeout(&(ip, 80).into(), wait).map_err(|e| e.to_string())?;
    let _ = s.set_read_timeout(Some(wait));
    let _ = s.set_write_timeout(Some(wait));
    let body = r#"{"method":"getPowerStatus","params":[],"id":1,"version":"1.0"}"#;
    write!(s, "POST /sony/system HTTP/1.1\r\nHost: {ip}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).map_err(|e| e.to_string())?;
    let mut reply = Vec::new();
    let _ = s.take(8192).read_to_end(&mut reply);
    let text = String::from_utf8_lossy(&reply);
    let at = text.find("\"status\":\"").ok_or("no answer")? + 10;
    Ok(text[at..].split('"').next().unwrap_or("").to_string())
}

#[tauri::command(async)]
fn tv_power(host: String) -> Result<String, String> {
    tv_status(&host, 1500)
}

/// Look for TVs on the home network that answer the question above.
#[tauri::command(async)]
fn find_tvs() -> Vec<String> {
    let Some(me) = remote::lan_ip() else { return Vec::new() };
    let Some((net, _)) = me.rsplit_once('.') else { return Vec::new() };
    let hands: Vec<_> = (1..255u8)
        .map(|n| {
            let host = format!("{net}.{n}");
            std::thread::spawn(move || tv_status(&host, 700).ok().map(|_| host))
        })
        .collect();
    hands.into_iter().filter_map(|h| h.join().ok().flatten()).collect()
}

/// Places sound can come out of, with the one in use marked.
#[tauri::command(async)]
fn audio_devices() -> Result<Vec<Sound>, String> {
    Ok(glance_core::audio::devices()?
        .into_iter()
        .map(|d| {
            let level = glance_core::audio::level(&d.id).ok();
            Sound { volume: level.map(|l| l.volume), muted: level.map(|l| l.muted).unwrap_or(false), id: d.id, name: d.name, default: d.default }
        })
        .collect())
}

/// A sound output with how loud it is. `volume` is missing where the system cannot say.
#[derive(serde::Serialize)]
struct Sound {
    id: String,
    name: String,
    default: bool,
    volume: Option<f32>,
    muted: bool,
}

#[tauri::command(async)]
fn set_volume(id: String, volume: f32) -> Result<(), String> {
    match app_pids(&id) {
        Some(pids) => glance_core::audio::set_app_volume(&pids, volume),
        None => glance_core::audio::set_volume(&id, volume),
    }
}

#[tauri::command(async)]
fn set_muted(id: String, muted: bool) -> Result<(), String> {
    match app_pids(&id) {
        Some(pids) => glance_core::audio::set_app_muted(&pids, muted),
        None => glance_core::audio::set_muted(&id, muted),
    }
}

/// Apps share the outputs' sliders, so an app's id is "app:" and its process numbers: "app:412,9880".
fn app_pids(id: &str) -> Option<Vec<u32>> {
    Some(id.strip_prefix("app:")?.split(',').filter_map(|p| p.parse().ok()).collect())
}

/// Apps with sound open, for the mixer. Empty on systems where Glance cannot reach them.
#[tauri::command(async)]
fn audio_apps() -> Result<Vec<AppRow>, String> {
    Ok(glance_core::audio::apps()?
        .into_iter()
        .map(|a| AppRow { id: format!("app:{}", a.pids.iter().map(u32::to_string).collect::<Vec<_>>().join(",")), name: a.name, volume: a.volume, muted: a.muted, playing: a.playing })
        .collect())
}

/// An app's own icon as 32 by 32 dots of red, green, blue and see-through, for the window to draw.
#[tauri::command(async)]
fn audio_app_icon(id: String) -> Option<Vec<u8>> {
    glance_core::audio::app_icon(*app_pids(&id)?.first()?)
}

#[derive(serde::Serialize)]
struct AppRow {
    id: String,
    name: String,
    volume: f32,
    muted: bool,
    playing: bool,
}

/// Send sound to a device. A TV's sound output only exists once the TV is on, so this keeps
/// trying for a while. `name` is a fallback for when Windows has given the device a new id.
#[tauri::command(async)]
fn set_audio(app: AppHandle, id: String, name: Option<String>) -> Result<(), String> {
    for _ in 0..24 {
        let list = glance_core::audio::devices()?;
        let found = list.iter().find(|d| d.id == id).or_else(|| list.iter().find(|d| Some(&d.name) == name.as_ref()));
        if let Some(d) = found {
            if d.default {
                return Ok(());
            }
            let done = glance_core::audio::set_default(&d.id);
            log(&app, &format!("sound: to {}, {}", d.name, outcome(&done)));
            return done;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
    let gone = format!("{} is not available for sound right now", name.unwrap_or_else(|| "That device".into()));
    log(&app, &format!("sound: {gone}"));
    Err(gone)
}

/// Press a monitor's input button for the user. `code` is the monitor's own input number.
#[tauri::command(async)]
fn set_input(app: AppHandle, id: String, code: u8) -> Result<(), String> {
    let name = name_of(&id);
    let done = glance_core::set_vcp(&id, VCP_INPUT, code);
    log(&app, &format!("input: {name} to {code:02X}, {}", outcome(&done)));
    done
}

#[tauri::command(async)]
fn set_power(app: AppHandle, id: String, on: bool) -> Result<(), String> {
    let name = name_of(&id);
    let done = glance_core::set_vcp(&id, VCP_POWER, if on { 1 } else { 4 });
    log(&app, &format!("power: {name} {}, {}", if on { "on" } else { "off" }, outcome(&done)));
    done
}

fn state_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("glance.json"))
}

/// The user's names, colours and scenes. The window owns the format; this only stores it.
#[tauri::command(async)]
fn load_state(app: AppHandle) -> Result<Option<String>, String> {
    let file = state_file(&app)?;
    Ok(std::fs::read_to_string(file).ok())
}

#[tauri::command(async)]
fn save_state(app: AppHandle, json: String) -> Result<(), String> {
    let file = state_file(&app)?;
    let tmp = file.with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &file).map_err(|e| e.to_string())
}

/// What the person ticked in the installer. Read once, on the first run, then removed.
#[tauri::command(async)]
fn install_choices(app: AppHandle) -> Option<String> {
    let file = state_file(&app).ok()?.with_file_name("install-choices.json");
    let text = std::fs::read_to_string(&file).ok();
    let _ = std::fs::remove_file(file);
    text
}

/// Backups live in Documents so they are easy to find, copy to another PC, or keep elsewhere.
fn backup_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().document_dir().map_err(|e| e.to_string())?.join("Glance backups");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// A backup is named by the window and only ever sits inside the backups folder, so a name
/// is checked before use: letters, digits, dashes and dots, ending in .json.
fn backup_path(app: &AppHandle, name: &str) -> Result<std::path::PathBuf, String> {
    let ok = name.ends_with(".json") && !name.contains("..") && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.' || c == '_');
    if !ok {
        return Err("That is not a Glance backup".into());
    }
    Ok(backup_dir(app)?.join(name))
}

#[derive(Serialize)]
struct Backup {
    name: String,
    /// When it was written, in milliseconds since 1970.
    when: u64,
    size: u64,
}

/// Copy the current settings into the backups folder. Returns the file's name.
#[tauri::command(async)]
fn backup_save(app: AppHandle, name: String) -> Result<String, String> {
    let to = backup_path(&app, &name)?;
    std::fs::copy(state_file(&app)?, &to).map_err(|_| "There are no settings to back up yet".to_string())?;
    Ok(name)
}

#[tauri::command(async)]
fn backup_list(app: AppHandle) -> Result<Vec<Backup>, String> {
    let mut out = Vec::new();
    for entry in std::fs::read_dir(backup_dir(&app)?).map_err(|e| e.to_string())?.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        let Ok(meta) = entry.metadata() else { continue };
        if !name.ends_with(".json") || !meta.is_file() {
            continue;
        }
        let when = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0);
        out.push(Backup { name, when, size: meta.len() });
    }
    out.sort_by(|a, b| b.when.cmp(&a.when));
    Ok(out)
}

/// Put a backup in place of the current settings. The window reloads itself afterwards.
#[tauri::command(async)]
fn backup_restore(app: AppHandle, name: String) -> Result<(), String> {
    let from = backup_path(&app, &name)?;
    let text = std::fs::read_to_string(&from).map_err(|_| "That backup could not be read".to_string())?;
    // Refuse a file that is not settings at all, before it replaces the real ones.
    let parsed: serde_json::Value = serde_json::from_str(&text).map_err(|_| "That file is not a Glance backup".to_string())?;
    if !parsed.get("scenes").map(|s| s.is_array()).unwrap_or(false) {
        return Err("That file is not a Glance backup".into());
    }
    save_state(app, text)
}

/// Forget the settings, so Glance starts as it would on a new PC. The window saves a backup first.
#[tauri::command(async)]
fn state_reset(app: AppHandle) -> Result<(), String> {
    let file = state_file(&app)?;
    if file.exists() {
        std::fs::remove_file(file).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command(async)]
fn backup_folder(app: AppHandle) -> Result<(), String> {
    open::that(backup_dir(&app)?).map_err(|e| e.to_string())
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
    // Kept built but not attached: Glance's own pop-up is the menu for both mouse buttons.
    // Linux is the exception. A tray icon there cannot report clicks, so its menu is the only way in.
    #[cfg(target_os = "linux")]
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_menu(Some(menu)).map_err(e)?;
    }
    #[cfg(not(target_os = "linux"))]
    let _ = menu;
    Ok(())
}

/// Size a pop-up to its contents and put it as close to the tray icon as the screen allows,
/// so it lands in the right corner whichever edge the taskbar is on.
fn place(app: &AppHandle, label: &str, w: f64, h: f64) -> tauri::Result<()> {
    let Some(win) = app.get_webview_window(label) else { return Ok(()) };
    let tray = app.tray_by_id("main").and_then(|t| t.rect().ok().flatten());
    let centre = tray.map(|r| {
        let p = r.position.to_physical::<f64>(1.0);
        let s = r.size.to_physical::<f64>(1.0);
        (p.x + s.width / 2.0, p.y + s.height / 2.0)
    });
    let monitor = match centre {
        Some((x, y)) => app.monitor_from_point(x, y)?,
        None => None,
    };
    let Some(monitor) = monitor.or(app.primary_monitor()?) else { return Ok(()) };
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let (left, top) = (area.position.x as f64, area.position.y as f64);
    let (right, bottom) = (left + area.size.width as f64, top + area.size.height as f64);
    let (w, h) = ((w * scale).ceil(), (h * scale).ceil());
    let (cx, cy) = centre.unwrap_or((right, bottom));
    let x = (cx - w / 2.0).min(right - w).max(left);
    let y = (cy - h / 2.0).min(bottom - h).max(top);
    win.set_size(PhysicalSize::new(w as u32, h as u32))?;
    win.set_position(PhysicalPosition::new(x as i32, y as i32))?;
    Ok(())
}

/// A pop-up tells us how big its contents are; we size and place its window to match.
#[tauri::command]
fn popup_fit(app: AppHandle, label: String, w: f64, h: f64) -> Result<(), String> {
    place(&app, &label, w, h).map_err(|e| e.to_string())
}

#[tauri::command]
fn popup_show(app: AppHandle, label: String, show: bool) {
    if let Some(win) = app.get_webview_window(&label) {
        let _ = if show { win.show() } else { win.hide() };
    }
}

/// Flash a display's number on the display itself, with a glow round its edge.
#[tauri::command(async)]
fn identify(app: AppHandle, x: i32, y: i32, w: u32, h: u32, n: String, name: String, tint: String) -> Result<(), String> {
    let e = |e: tauri::Error| e.to_string();
    // Each one gets a name of its own, so several can be up at once: one on each screen, if
    // Identify is pressed for one screen after another. Each takes itself away again.
    static COUNT: AtomicU64 = AtomicU64::new(0);
    let label = format!("identify-{}", COUNT.fetch_add(1, Ordering::SeqCst));
    let enc = |s: &str| s.bytes().map(|b| if b.is_ascii_alphanumeric() { (b as char).to_string() } else { format!("%{b:02X}") }).collect::<String>();
    let url = format!("index.html?popup=identify&n={}&name={}&tint={}", enc(&n), enc(&name), enc(&tint));
    let win = WebviewWindowBuilder::new(&app, label, WebviewUrl::App(url.into()))
        .title("Glance")
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(e)?;
    cover(&win, x, y, w, h).map_err(e)?;
    win.set_ignore_cursor_events(true).map_err(e)?;
    win.show().map_err(e)?;
    // Take it away again from a thread of its own, so this returns at once and the next
    // Identify does not have to wait behind it.
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(2600));
        let _ = win.destroy();
    });
    Ok(())
}

/// Profiles saved by Monitor Profile Switcher, as (name, file contents), so they can be brought across.
#[tauri::command(async)]
fn old_profiles() -> Vec<(String, String)> {
    // Monitor Profile Switcher only exists on Windows, so there is nothing to look for elsewhere.
    if !cfg!(windows) {
        return Vec::new();
    }
    let Some(dir) = std::env::var_os("APPDATA").map(|a| std::path::PathBuf::from(a).join("MonitorSwitcher").join("Profiles")) else { return Vec::new() };
    let Ok(files) = std::fs::read_dir(dir) else { return Vec::new() };
    files
        .flatten()
        .filter(|f| f.path().extension().is_some_and(|e| e.eq_ignore_ascii_case("xml")))
        .filter_map(|f| Some((f.path().file_stem()?.to_string_lossy().into_owned(), std::fs::read_to_string(f.path()).ok()?)))
        .collect()
}

/// The date and time as "2026-12-22 18:03:11.123", in UTC, for the log.
fn stamp(ms: u64) -> String {
    let (secs, days) = (ms / 1000, (ms / 86_400_000) as i64);
    // Days since 1970 to a calendar date (Howard Hinnant's method).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let (d, m) = (doy - (153 * mp + 2) / 5 + 1, if mp < 10 { mp + 3 } else { mp - 9 });
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}.{:03}", secs / 3600 % 24, secs / 60 % 60, secs % 60, ms % 1000)
}

/// Write a line to glance.log beside the settings: what Glance did, what it was asked to do and
/// what the screens did, each with the time (UTC). It is how a problem that only shows up in
/// daily use can be worked out afterwards. Nothing secret goes in: no keys, no PINs.
pub(crate) fn log(app: &AppHandle, text: &str) {
    use std::io::Write;
    static WRITING: Mutex<()> = Mutex::new(());
    let _one_at_a_time = WRITING.lock().unwrap_or_else(|e| e.into_inner());
    let when = stamp(now_ms());
    eprintln!("{when} {text}");
    let Ok(dir) = app.path().app_data_dir() else { return };
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("glance.log");
    // Once the log is large, keep it as the one older file and start again, so it can never fill the disk.
    if std::fs::metadata(&path).map(|m| m.len() > 512 * 1024).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("glance.old.log"));
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(f, "{when} {text}");
    }
}

/// The screens in a few words, for the log: "Dell A (main) 2560x1440 at 0,0 60Hz; Dell B not in use".
fn describe(displays: &[DisplayInfo]) -> String {
    let one = |d: &DisplayInfo| {
        if d.active {
            format!("{}{} {}x{} at {},{} {}Hz", d.name, if d.primary { " (main)" } else { "" }, d.width, d.height, d.x, d.y, d.refresh_hz.round())
        } else {
            format!("{} not in use", d.name)
        }
    };
    if displays.is_empty() { "none".into() } else { displays.iter().map(one).collect::<Vec<_>>().join("; ") }
}

/// A screen's name for the log. Its id is not used there, because an id can hold a serial number.
fn name_of(id: &str) -> String {
    glance_core::displays().ok().and_then(|all| all.into_iter().find(|d| d.id == id)).map(|d| d.name).unwrap_or_else(|| "a screen that is not connected".into())
}

/// The same for a screen given by id or by name, as the phone remote and linked computers do.
/// Text that matches no connected screen is not repeated, in case it is an id.
pub(crate) fn screen_for_log(given: &str) -> String {
    let all = glance_core::displays().unwrap_or_default();
    let low = given.to_lowercase();
    all.iter().find(|d| d.id == given).or_else(|| all.iter().find(|d| d.name.to_lowercase() == low)).map(|d| d.name.clone()).unwrap_or_else(|| "a screen named in the request".into())
}

/// How a command went, for the log.
fn outcome<T>(r: &Result<T, String>) -> String {
    match r {
        Ok(_) => "ok".into(),
        Err(e) => format!("failed: {e}"),
    }
}

/// Lets the windows add to the log: what they decided and anything that went wrong in the page.
#[tauri::command(async)]
fn note(app: AppHandle, text: String) {
    log(&app, &format!("window: {text}"));
}

#[tauri::command]
fn open_main(app: AppHandle) {
    show_main(&app);
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

fn toggle_menu(app: &AppHandle) {
    let Some(win) = app.get_webview_window("menu") else { return };
    if win.is_visible().unwrap_or(false) {
        let _ = win.hide();
        return;
    }
    if let Ok(size) = win.outer_size() {
        let scale = win.scale_factor().unwrap_or(1.0);
        let _ = place(app, "menu", size.width as f64 / scale, size.height as f64 / scale);
    }
    let _ = win.show();
    let _ = win.set_focus();
}

fn popup(app: &tauri::App, label: &str, focusable: bool) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(format!("index.html?popup={label}").into()))
        .title("Glance")
        .inner_size(280.0, 120.0)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(focusable)
        .focused(false)
        .visible(false)
        .build()?;
    Ok(())
}

/// On a Mac, Glance is in the Dock only while its window is open, like other menu bar apps.
#[cfg(target_os = "macos")]
fn in_dock(app: &AppHandle, yes: bool) {
    let _ = app.set_activation_policy(if yes { tauri::ActivationPolicy::Regular } else { tauri::ActivationPolicy::Accessory });
}

pub(crate) fn show_main(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    in_dock(app, true);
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
            let moved = shape != last.split('\n').next().unwrap_or("");
            if moved {
                glance_core::forget_capabilities();
                log(&app, &format!("screens: {}", describe(&displays)));
            }
            if tick % 5 == 0 || moved {
                let before = serde_json::to_string(&ddc).unwrap_or_default();
                ddc = glance_core::ddc_monitors();
                if serde_json::to_string(&ddc).unwrap_or_default() != before {
                    let said: Vec<String> = ddc.iter().map(|m| format!("{} input {} power {}", m.model.clone().unwrap_or_else(|| m.description.clone()), m.input.map(|i| format!("{i:02X}")).unwrap_or_else(|| "?".into()), m.power.map(|p| p.to_string()).unwrap_or_else(|| "?".into()))).collect();
                    log(&app, &format!("monitors say: {}", if said.is_empty() { "nothing".into() } else { said.join("; ") }));
                }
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
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .plugin(single::plugin()) // a second copy ends here, before setup below touches anything
        .manage(Undo::default())
        .manage(remote::Remote::default())
        .setup(|app| {
            log(app.handle(), &format!("started: Glance {} on {} {}{}", app.package_info().version, std::env::consts::OS, std::env::consts::ARCH, if std::env::args().any(|a| a == "--hidden") { ", with no window" } else { "" }));
            // First, so its settings are loaded before any window asks about them.
            remote::start(app.handle().clone());
            let open = MenuItem::with_id(app, "open", "Open Glance", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let _menu = Menu::with_items(app, &[&open, &quit])?; // the plain Windows menu, no longer attached to the tray
            let icon = app.default_window_icon().expect("window icon").clone();
            // The menu bar draws icons in one colour that it picks itself, dark or light to suit
            // the wallpaper behind it. Handing the icon over as a template lets it do that.
            #[cfg(target_os = "macos")]
            let tray = TrayIconBuilder::with_id("main").icon_templated(icon);
            #[cfg(not(target_os = "macos"))]
            let tray = TrayIconBuilder::with_id("main").icon(icon);
            tray.tooltip("Glance")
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
                    // Left and right click both open Glance's own menu. The plain Windows menu is no longer used.
                    if let TrayIconEvent::Click { button: MouseButton::Left | MouseButton::Right, button_state: MouseButtonState::Up, .. } = event {
                        toggle_menu(tray.app_handle());
                    }
                })
                .build(app)?;
            // A tray icon on Linux cannot report clicks, only show a menu, so it gets the plain one.
            #[cfg(target_os = "linux")]
            if let Some(tray) = app.tray_by_id("main") {
                tray.set_menu(Some(_menu.clone()))?;
            }
            // Started with Windows: stay in the tray. Started by hand: show the window.
            if !std::env::args().any(|a| a == "--hidden") {
                show_main(app.handle());
            } else {
                // No window, so no place in the Dock either.
                #[cfg(target_os = "macos")]
                in_dock(app.handle(), false);
            }
            popup(app, "menu", true)?;
            popup(app, "pill", false)?;
            watch(app.handle().clone());
            // For checking the small windows without clicking: GLANCE_SHOW=menu opens the tray menu at start.
            if let Ok(view) = std::env::var("GLANCE_VIEW") {
                // GLANCE_VIEW=wiring or connect opens that screen at start, for checking it.
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(4));
                    let _ = handle.emit("show-view", view);
                });
            }
            if std::env::var("GLANCE_SHOW").as_deref() == Ok("menu") {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(5));
                    toggle_menu(&handle);
                });
            }
            Ok(())
        })
        // Closing the window keeps Glance running in the tray.
        .on_window_event(|window, event| {
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = window.hide();
                    #[cfg(target_os = "macos")]
                    if window.label() == "main" {
                        in_dock(window.app_handle(), false);
                    }
                }
                // The tray menu goes away when you click anywhere else.
                WindowEvent::Focused(false) if window.label() == "menu" => {
                    let _ = window.hide();
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![snapshot, audio_app_icon, tvpower::tv_wake_info, tvpower::tv_switch, tvpower::tv_input, tvpower::tv_pair_start, tvpower::tv_pair_finish, tvpower::tv_renew, tvpower::tv_showing, audio_apps, update::can_self_update, update::install_update, peers::peer_state, peers::peer_scene, peers::peer_input, peers::peer_power, peers::peer_config, peers::peer_change, peers::peer_sound, remote::remote_peers, remote::remote_art, remote::remote_answer, peers::peer_nudge, peers::peers_find, peers::peer_pair_start, peers::peer_pair_finish, install_choices, backup_save, backup_list, backup_restore, backup_folder, state_reset, set_volume, set_muted, apply, keep, revert, set_input, set_power, load_state, save_state, set_tray, popup_fit, popup_show, open_main, quit, identify, note, old_profiles, display_settings, set_mode, set_scale, confirm_deadline, confirm_hide, audio_devices, set_audio, tv_power, find_tvs, thumbnails, remote::remote_info, remote::remote_set, remote::remote_state, update::check_update, update::open_release])
        .build(tauri::generate_context!())
        .expect("error while running Glance")
        .run(|app, event| {
            // Clicking Glance in the Dock, or opening it again from Finder or Spotlight while it
            // is already running, should bring its window back. Only macOS sends this.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                show_main(app);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}

#[cfg(test)]
mod tests {
    #[test]
    fn log_times_read_as_dates() {
        assert_eq!(super::stamp(0), "1970-01-01 00:00:00.000");
        assert_eq!(super::stamp(951_782_400_000), "2000-02-29 00:00:00.000");
        assert_eq!(super::stamp(1_797_963_071_123), "2026-12-22 18:11:11.123");
    }
}
