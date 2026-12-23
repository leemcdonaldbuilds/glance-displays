#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod http;
mod notify;
mod private;
mod remote;
mod peers;
#[cfg(target_os = "linux")]
mod raise;
// Only Linux uses it: elsewhere the tray opens Glance's own pop-up.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
mod traymenu;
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
    /// Why no monitor could be asked about its inputs, when this computer is the reason. Linux only.
    #[serde(skip_serializing_if = "Option::is_none")]
    ddc_problem: Option<String>,
    /// Linux: each display's mode in real pixels, as (id, width, height). The sizes in `displays`
    /// are scaled on Wayland, so they alone cannot say which resolution a screen runs at.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    modes: Vec<(String, u32, u32)>,
}

fn modes_now() -> Vec<(String, u32, u32)> {
    #[cfg(target_os = "linux")]
    return glance_core::running_modes().unwrap_or_default();
    #[cfg(not(target_os = "linux"))]
    Vec::new()
}

/// Ask the monitors about their inputs, and if none answered, whether this computer is why.
fn ddc_now() -> (Vec<DdcInfo>, Option<String>) {
    let ddc = glance_core::ddc_monitors();
    let problem = if ddc.is_empty() { glance_core::ddc_problem() } else { None };
    (ddc, problem)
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
    let (ddc, ddc_problem) = if quick { (Vec::new(), None) } else { ddc_now() };
    Ok(Snapshot { displays: glance_core::displays()?, ddc, ddc_problem, modes: modes_now() })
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
    // A change made while the last one still waits for "keep or go back" (a tray click, a
    // shortcut or `glance --scene` during the countdown) goes back to where that one would
    // have, not to the layout still on trial.
    let pending = undo.saved.lock().unwrap().take();
    let was_pending = pending.is_some();
    let before = match pending {
        Some(saved) => saved,
        None => glance_core::capture()?,
    };
    let turn = undo.turn.fetch_add(1, Ordering::SeqCst) + 1;
    // A change that asks "keep or go back" is made so that the system does not ask as well.
    if revert_after.is_some() {
        glance_core::begin_trial();
    }
    let mut scales = Vec::new();
    let done = change(&mut scales);
    {
        let mut kept = undo.scales.lock().unwrap();
        if was_pending {
            // Text sizes from before the change still on trial are the ones to go back to.
            scales.retain(|(id, _)| !kept.iter().any(|(k, _)| k == id));
            kept.extend(scales);
        } else {
            *kept = scales;
        }
    }
    if let Err(e) = done {
        let _ = put_back(undo, &before); // a half-applied change is worse than none
        let _ = glance_core::end_trial(false);
        if was_pending {
            confirm_hide(app.clone());
        }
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
                // If the screens cannot be covered, the main window asks instead, so the
                // change is never undone without the user having been asked.
                let shown = confirm_show(&app);
                log(&app, &format!("keep-or-go-back: asking for {secs}s after waiting {}s for the screens to settle. Cards {}", waited / 2, outcome(&shown)));
                if shown.is_err() {
                    confirm_hide(app.clone());
                    show_main(&app);
                    let _ = app.emit("confirm-fallback", ());
                }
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
                    let _ = glance_core::end_trial(false);
                    confirm_hide(app.clone());
                    log(&app, &format!("keep-or-go-back: nobody answered, went back {} | now: {}", outcome(&back), describe(&glance_core::displays().unwrap_or_default())));
                    let _ = app.emit("reverted", ());
                }
            });
        }
        None => {
            *undo.saved.lock().unwrap() = None;
            // A change that needs no question, made over one that was still asking: the
            // question is over, and the new layout is the one to keep.
            if was_pending {
                undo.scales.lock().unwrap().clear();
                confirm_hide(app.clone());
                let _ = glance_core::end_trial(true);
            }
        }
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

#[tauri::command(async)]
fn keep(app: AppHandle, undo: State<'_, Undo>) -> Result<(), String> {
    log(&app, "keep-or-go-back: kept");
    *undo.saved.lock().unwrap() = None;
    undo.scales.lock().unwrap().clear();
    confirm_hide(app);
    // Where the change was only tried so far (GNOME), now make it last.
    glance_core::end_trial(true)
}

#[tauri::command(async)]
fn revert(app: AppHandle, undo: State<'_, Undo>) -> Result<(), String> {
    confirm_hide(app.clone());
    let saved = undo.saved.lock().unwrap().take();
    let done = match saved {
        Some(saved) => put_back(&undo, &saved),
        None => Ok(()),
    };
    let _ = glance_core::end_trial(false);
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
fn thumbnails(app: AppHandle) -> Option<Vec<(String, String)>> {
    // The page goes on running while its window is hidden or minimised, and copying every screen
    // takes a while. Nothing is copied when nobody can see it.
    let seen = app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(true) && !w.is_minimized().unwrap_or(false));
    if !seen {
        return None;
    }
    let shots = glance_core::displays()
        .unwrap_or_default()
        .iter()
        .filter(|d| d.active)
        .filter_map(|d| {
            let bmp = glance_core::thumbnail(d.x, d.y, d.width, d.height, 320).ok()?;
            Some((d.id.clone(), format!("data:image/bmp;base64,{}", base64(&bmp))))
        })
        .collect();
    Some(shots)
}

/// Put a window over an area of the desktop, given in the units `glance_core` reports:
/// pixels on Windows and Linux X11, scaled (logical) units on Linux Wayland and macOS.
fn cover(win: &tauri::WebviewWindow, x: i32, y: i32, w: u32, h: u32) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    let logical = true;
    #[cfg(target_os = "linux")]
    let logical = std::env::var_os("WAYLAND_DISPLAY").is_some();
    #[cfg(not(any(target_os = "macos", target_os = "linux")))]
    let logical = false;
    if logical {
        win.set_position(tauri::LogicalPosition::new(x as f64, y as f64))?;
        win.set_size(tauri::LogicalSize::new(w as f64, h as f64))
    } else {
        win.set_position(PhysicalPosition::new(x, y))?;
        win.set_size(PhysicalSize::new(w, h))
    }
}

/// Whether an overlay window is built resizable. GTK keeps a window that can't be resized at its
/// first size (800 by 600) when asked for a smaller one, so on a smaller screen the card was cut
/// off: KDE left the fullscreen window at that size on Wayland, and on X11 the window simply stayed
/// larger than a 640 by 480 screen. Nobody can drag it either way: it has no frame.
fn overlay_resizes() -> bool {
    cfg!(target_os = "linux")
}

/// Put an overlay (the "keep or go back" question, a display's number) over one display, given
/// as `glance_core` reports it. Wayland does not let an app place its own windows, so there the
/// overlay is made fullscreen on that display instead, which the desktop does honour. Everywhere
/// else, X11 included, the window is moved and sized to cover the display as before.
fn overlay(win: &tauri::WebviewWindow, x: i32, y: i32, w: u32, h: u32) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        let monitors: Vec<Area> = win
            .available_monitors()
            .map_err(|e| e.to_string())?
            .iter()
            .map(|m| Area { x: m.position().x as f64, y: m.position().y as f64, w: m.size().width as f64, h: m.size().height as f64, scale: m.scale_factor() })
            .collect();
        let display = Area { x: x as f64, y: y as f64, w: w as f64, h: h as f64, scale: 1.0 };
        let index = monitor_under(&monitors, display).ok_or_else(|| format!("no screen found at {x},{y} {w}x{h}"))?;
        // The display's own size first, so the page is laid out and drawn at that size before
        // the window is shown. Left at its default size, the window appeared as a small picture
        // in one corner, or a black screen, until the page caught up with the fullscreen size.
        win.set_size(tauri::LogicalSize::new(w as f64, h as f64)).map_err(|e| e.to_string())?;
        // Tauri's own set_fullscreen_on_monitor picks the monitor by a point in pixels, and with
        // screens at different scales those areas overlap (a 200% panel 1920 wide covers 0 to
        // 3840, over the next screen's pixels). So ask GTK for the monitor by its number instead.
        // The number is the same one Tauri listed it under: both count GDK's monitors in order.
        let target = win.clone();
        return win
            .run_on_main_thread(move || {
                use gtk::prelude::{GtkWindowExt, WidgetExt};
                if let Ok(gtk) = target.gtk_window() {
                    gtk.fullscreen_on_monitor(&gtk.display().default_screen(), index as i32);
                }
            })
            .map_err(|e| e.to_string());
    }
    cover(win, x, y, w, h).map_err(|e| e.to_string())
}

/// A monitor's area as Tauri gives it (pixels) with its scale, or a display's area in logical units.
#[cfg(target_os = "linux")]
#[derive(Clone, Copy)]
struct Area {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    scale: f64,
}

/// Wayland: which monitor is under a display. `glance_core` gives Wayland displays in logical
/// units, and GTK lays its monitors out in logical units too (Tauri's pixels are those times the
/// monitor's scale), so the monitor is the one whose logical area overlaps the display most.
#[cfg(target_os = "linux")]
fn monitor_under(monitors: &[Area], d: Area) -> Option<usize> {
    let shared = |m: &Area| {
        let s = if m.scale > 0.0 { m.scale } else { 1.0 };
        let (mx, my, mw, mh) = (m.x / s, m.y / s, m.w / s, m.h / s);
        let across = ((d.x + d.w).min(mx + mw) - d.x.max(mx)).max(0.0);
        let down = ((d.y + d.h).min(my + mh) - d.y.max(my)).max(0.0);
        across * down
    };
    let (best, area) = monitors.iter().map(shared).enumerate().max_by(|a, b| a.1.total_cmp(&b.1))?;
    (area > 0.0).then_some(best)
}

#[cfg(all(test, target_os = "linux"))]
mod overlay_tests {
    use super::{monitor_under, Area};
    fn a(x: f64, y: f64, w: f64, h: f64, scale: f64) -> Area {
        Area { x, y, w, h, scale }
    }

    #[test]
    fn picks_the_monitor_under_the_display() {
        let mons = [a(0.0, 0.0, 1920.0, 1080.0, 1.0), a(1920.0, 0.0, 2560.0, 1440.0, 1.0)];
        assert_eq!(monitor_under(&mons, a(1920.0, 0.0, 2560.0, 1440.0, 1.0)), Some(1));
        assert_eq!(monitor_under(&mons, a(0.0, 0.0, 1920.0, 1080.0, 1.0)), Some(0));
        assert_eq!(monitor_under(&mons, a(9000.0, 0.0, 100.0, 100.0, 1.0)), None);
        assert_eq!(monitor_under(&[], a(0.0, 0.0, 100.0, 100.0, 1.0)), None);
    }

    #[test]
    fn mixed_scales_compare_in_logical_units() {
        // A 4K laptop panel at 200% (1920 by 1080 logical) with a 1080p screen to its right at
        // logical x 1920. In Tauri's pixels the panel spans 0 to 3840, over the second screen.
        let mons = [a(0.0, 0.0, 3840.0, 2160.0, 2.0), a(1920.0, 0.0, 1920.0, 1080.0, 1.0)];
        assert_eq!(monitor_under(&mons, a(1920.0, 0.0, 1920.0, 1080.0, 1.0)), Some(1));
        assert_eq!(monitor_under(&mons, a(0.0, 0.0, 1920.0, 1080.0, 1.0)), Some(0));
        // The same the other way round: the 200% screen on the right, at logical x 1920.
        let mons = [a(0.0, 0.0, 1920.0, 1080.0, 1.0), a(3840.0, 0.0, 3840.0, 2160.0, 2.0)];
        assert_eq!(monitor_under(&mons, a(1920.0, 0.0, 1920.0, 1080.0, 1.0)), Some(1));
    }
}

/// Cover every screen in use with a large "keep or go back" question, so it cannot be missed.
fn confirm_show(app: &AppHandle) -> Result<(), String> {
    confirm_hide(app.clone());
    let e = |e: tauri::Error| e.to_string();
    // Closing a window finishes later, on the window system's own thread. A fresh name each
    // time means one still closing can never stop the new question from opening.
    static ROUND: AtomicU64 = AtomicU64::new(0);
    let round = ROUND.fetch_add(1, Ordering::SeqCst);
    let mut made = Vec::new();
    for (i, d) in glance_core::displays()?.iter().filter(|d| d.active).enumerate() {
        // Titles of their own, so the desktop can be asked to keep these in front and to give the
        // one on the main screen the keyboard.
        #[cfg(target_os = "linux")]
        let title = if d.primary { raise::PRIMARY_TITLE } else { raise::OTHER_TITLE };
        #[cfg(not(target_os = "linux"))]
        let title = "Glance";
        let win = WebviewWindowBuilder::new(app, format!("confirm-{round}-{i}"), WebviewUrl::App("index.html?popup=confirm".into()))
            .title(title)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .resizable(overlay_resizes())
            .always_on_top(true)
            .skip_taskbar(true)
            .visible(false)
            .build()
            .map_err(e)?;
        overlay(&win, d.x, d.y, d.width, d.height)?;
        made.push((win, d.primary));
    }
    // Show them together once all are in place and drawn, so none is seen moving or empty.
    let labels: Vec<String> = made.iter().map(|(w, _)| w.label().to_string()).collect();
    wait_drawn(app, &labels, Duration::from_secs(6));
    for (win, primary) in &made {
        win.show().map_err(e)?;
        // GTK forgets the taskbar hint when a hidden window is shown (see popup_show).
        #[cfg(target_os = "linux")]
        let _ = win.set_skip_taskbar(true);
        if *primary {
            let _ = win.set_focus();
        }
    }
    // Wayland: the desktop may have left the question behind the window in use. Bring it forward.
    #[cfg(target_os = "linux")]
    raise::raise(made.iter().find(|(_, p)| *p).or(made.first()).map(|(w, _)| w));
    Ok(())
}

/// Overlays (the "keep or go back" question, a display's number) whose page has drawn itself,
/// by window label. A window is only shown once its page is ready, so nobody sees an empty sheet
/// while a slow machine is still starting the page.
#[derive(Default)]
struct Drawn {
    labels: Mutex<std::collections::HashSet<String>>,
    ready: std::sync::Condvar,
}

/// An overlay's page says it has drawn itself. Returns once the window is on screen, so the page
/// can start its animation then and not while nobody can see it.
#[tauri::command(async)]
fn overlay_ready(window: tauri::WebviewWindow, drawn: State<'_, Drawn>) {
    drawn.labels.lock().unwrap().insert(window.label().to_string());
    drawn.ready.notify_all();
    for _ in 0..200 {
        if window.is_visible().unwrap_or(true) {
            return;
        }
        std::thread::sleep(Duration::from_millis(25));
    }
}

/// The label under which an overlay's page says it has been drawn with its window on screen.
fn painted_key(label: &str) -> String {
    format!("{label}#painted")
}

/// An overlay's page has been drawn with its window on screen. A window can be on screen a
/// while before its first picture is: Linux without a graphics card took two seconds to draw a
/// full-screen page on KDE, so a number shown for a fixed time from when its window appeared
/// had faded before it was ever seen.
#[tauri::command(async)]
fn overlay_painted(window: tauri::WebviewWindow, drawn: State<'_, Drawn>) {
    drawn.labels.lock().unwrap().insert(painted_key(window.label()));
    drawn.ready.notify_all();
}

/// Wait until every one of these overlays has drawn itself, or until `limit` has passed, so a page
/// that never says so still gets shown.
fn wait_drawn(app: &AppHandle, labels: &[String], limit: Duration) {
    let drawn = app.state::<Drawn>();
    let end = std::time::Instant::now() + limit;
    let mut set = drawn.labels.lock().unwrap();
    while !labels.iter().all(|l| set.contains(l)) {
        let now = std::time::Instant::now();
        if now >= end {
            break;
        }
        set = drawn.ready.wait_timeout(set, end - now).unwrap().0;
    }
    for l in labels {
        set.remove(l);
    }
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
    let ip = tvpower::home(host)?;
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
    private::write(&tmp, &json).map_err(|e| e.to_string())?;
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
    open_with_system(backup_dir(&app)?, false)
}

/// Open a folder or web page in the program the system uses for it. Started from an AppImage on
/// Linux, the opener is given the system's own library paths, not the bundle's. `detached`
/// returns at once rather than waiting for the opener.
pub fn open_with_system(what: impl AsRef<std::ffi::OsStr>, detached: bool) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let _ = detached;
        let mut last = "Nothing on this computer could open it".to_string();
        for mut cmd in open::commands(what) {
            glance_core::host_env(&mut cmd);
            cmd.stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
            match cmd.spawn() {
                Ok(mut child) => {
                    std::thread::spawn(move || child.wait());
                    return Ok(());
                }
                Err(e) => last = e.to_string(),
            }
        }
        Err(last)
    }
    #[cfg(not(target_os = "linux"))]
    {
        if detached { open::that_detached(what) } else { open::that(what) }.map_err(|e| e.to_string())
    }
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
    // Linux has a fuller menu of its own (tray_menu).
    let _ = menu;
    Ok(())
}

/// Linux: rebuild the tray menu from everything the pop-up would show (traymenu.rs).
/// Does nothing elsewhere, where the tray opens Glance's own pop-up.
#[tauri::command]
fn tray_menu(app: AppHandle, state: traymenu::TrayState) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    return traymenu::update(&app, state);
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (app, state);
        Ok(())
    }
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
        // GTK forgets the taskbar hint when a window is hidden and shown again, so a pop-up
        // turned up in the taskbar on KDE. Set it again each time.
        #[cfg(target_os = "linux")]
        if show {
            let _ = win.set_skip_taskbar(true);
        }
    }
}

/// On a small screen the window's first size can be taller than the space the desktop leaves
/// for windows (1280 by 800 with a panel, say). Shrink it to fit and put it in the middle.
///
/// Wayland does not tell an app where the panels are (the "work area" is the whole screen) and
/// draws the title bar outside the window, so there the window cannot be sized to fit by
/// arithmetic. Where it might not fit, it is maximised instead, which every desktop fits to the
/// space it leaves. Only the first time it is shown: after that the user's own size stands.
#[cfg(target_os = "linux")]
fn fit_main(app: &AppHandle) {
    static FITTED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if FITTED.swap(true, Ordering::SeqCst) {
        return;
    }
    let Some(win) = app.get_webview_window("main") else { return };
    let monitor = win.current_monitor().ok().flatten().or_else(|| app.primary_monitor().ok().flatten()).or_else(|| app.available_monitors().ok().and_then(|m| m.into_iter().next()));
    let Some(monitor) = monitor else { return };
    let area = monitor.work_area();
    let scale = monitor.scale_factor();
    let Ok(size) = win.outer_size() else { return };
    let Ok(inner) = win.inner_size() else { return };
    if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        // Room for a panel and a title bar the desktop draws, in the screen's own units.
        let spare = (110.0 * scale) as u32;
        if inner.width + (40.0 * scale) as u32 > monitor.size().width || inner.height + spare > monitor.size().height {
            let _ = win.maximize();
        }
        return;
    }
    // The frame the desktop adds (title bar and borders), which the work area has to hold too.
    let (fw, fh) = (size.width.saturating_sub(inner.width), size.height.saturating_sub(inner.height));
    let (aw, ah) = (area.size.width, area.size.height);
    if size.width <= aw && size.height <= ah {
        return;
    }
    let w = inner.width.min(aw.saturating_sub(fw));
    // The window's minimum height still applies, so the bottom may be cut off on a really small screen.
    let h = inner.height.min(ah.saturating_sub(fh)).max((640.0 * scale) as u32);
    let _ = win.set_size(PhysicalSize::new(w, h));
    let x = area.position.x + (aw.saturating_sub(w + fw) / 2) as i32;
    let y = area.position.y + (ah.saturating_sub(h + fh) / 2) as i32;
    let _ = win.set_position(PhysicalPosition::new(x, y));
}

/// This computer's own name, which other computers running Glance see it by. Empty if unknown.
#[tauri::command(async)]
fn host_name() -> String {
    #[cfg(target_os = "linux")]
    let name = std::fs::read_to_string("/proc/sys/kernel/hostname").unwrap_or_default();
    #[cfg(windows)]
    let name = std::env::var("COMPUTERNAME").unwrap_or_default();
    #[cfg(not(any(target_os = "linux", windows)))]
    let name = std::process::Command::new("hostname").output().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default();
    let name = name.trim();
    name.strip_suffix(".local").unwrap_or(name).chars().filter(|c| !c.is_control()).take(60).collect()
}

/// Flash a display's number on the display itself, with a glow round its edge.
#[tauri::command(async)]
fn identify(app: AppHandle, x: i32, y: i32, w: u32, h: u32, n: String, name: String, tint: String, slot: Option<u32>) -> Result<(), String> {
    let e = |e: tauri::Error| e.to_string();
    // Several can be up at once: one on each screen, if Identify is pressed for one screen after
    // another. The Linux tray menu names a slot for each screen, so pressing it again for the same
    // screen replaces that one. Each takes itself away again.
    static COUNT: AtomicU64 = AtomicU64::new(0);
    let label = slot.map_or_else(|| format!("identify-n{}", COUNT.fetch_add(1, Ordering::SeqCst)), |s| format!("identify-{s}"));
    if let Some(old) = app.get_webview_window(&label) {
        let _ = old.destroy();
    }
    {
        let drawn = app.state::<Drawn>();
        let mut drawn = drawn.labels.lock().unwrap();
        drawn.remove(&label);
        drawn.remove(&painted_key(&label));
    }
    let enc = |s: &str| s.bytes().map(|b| if b.is_ascii_alphanumeric() { (b as char).to_string() } else { format!("%{b:02X}") }).collect::<String>();
    let url = format!("index.html?popup=identify&n={}&name={}&tint={}", enc(&n), enc(&name), enc(&tint));
    let win = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(url.into()))
        .title("Glance")
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(overlay_resizes())
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(e)?;
    overlay(&win, x, y, w, h)?;
    // Shown once the number is drawn, so the screen never goes blank first.
    wait_drawn(&app, &[label.clone()], Duration::from_secs(5));
    // On Linux the window has nothing on screen to let clicks through until it is shown, and
    // asking before then brings down the window system's thread, so there it waits until after.
    #[cfg(not(target_os = "linux"))]
    win.set_ignore_cursor_events(true).map_err(e)?;
    win.show().map_err(e)?;
    #[cfg(target_os = "linux")]
    {
        let _ = win.set_ignore_cursor_events(true);
        let _ = win.set_skip_taskbar(true);
    }
    // The page starts its fade once it has been drawn on screen, so the time on screen counts
    // from then, not from when the window appeared. Taken away from a thread of its own, so this
    // returns at once and the next Identify does not have to wait behind it.
    std::thread::spawn(move || {
        wait_drawn(&app, &[painted_key(&label)], Duration::from_secs(4));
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
    #[cfg(target_os = "linux")]
    fit_main(app);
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
        let mut problem: Option<String> = None;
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
                (ddc, problem) = ddc_now();
                if serde_json::to_string(&ddc).unwrap_or_default() != before {
                    let said: Vec<String> = ddc.iter().map(|m| format!("{} input {} power {}", m.model.clone().unwrap_or_else(|| m.description.clone()), m.input.map(|i| format!("{i:02X}")).unwrap_or_else(|| "?".into()), m.power.map(|p| p.to_string()).unwrap_or_else(|| "?".into()))).collect();
                    log(&app, &format!("monitors say: {}", if said.is_empty() { "nothing".into() } else { said.join("; ") }));
                }
            }
            let now = format!("{}\n{}\n{:?}", shape, serde_json::to_string(&ddc).unwrap_or_default(), problem);
            if now != last {
                if !last.is_empty() {
                    let _ = app.emit("displays", Snapshot { displays, ddc: ddc.clone(), ddc_problem: problem.clone(), modes: modes_now() });
                }
                last = now;
            }
            tick = tick.wrapping_add(1);
            std::thread::sleep(Duration::from_secs(2));
        }
    });
}

/// The scene named on the command line with `--scene <name>` or `--scene=<name>`, by name or id.
/// Lets a desktop's own keyboard shortcut switch scenes where Glance's shortcuts cannot work
/// (GNOME on Wayland): bind it to `glance --scene Gaming`.
pub(crate) fn scene_arg(args: &[String]) -> Option<String> {
    let mut it = args.iter().skip(1);
    while let Some(a) = it.next() {
        if a == "--scene" {
            return it.next().cloned().filter(|s| !s.is_empty());
        }
        if let Some(name) = a.strip_prefix("--scene=") {
            return Some(name.to_string()).filter(|s| !s.is_empty());
        }
    }
    None
}

/// "wayland" or "x11" on Linux, empty elsewhere. On Wayland the desktop may not let an app
/// have keyboard shortcuts of its own, and the window says so.
#[tauri::command]
fn session() -> &'static str {
    if !cfg!(target_os = "linux") {
        return "";
    }
    let kind = std::env::var("XDG_SESSION_TYPE").unwrap_or_default().to_lowercase();
    if kind == "wayland" || (kind != "x11" && std::env::var_os("WAYLAND_DISPLAY").is_some()) { "wayland" } else { "x11" }
}

/// Linux: give the start-at-login entry a TryExec line naming Glance's program. Removing the
/// package cannot remove a file in the user's home, and without TryExec the desktop would go on
/// trying to start a program that is gone at every login. With it, the entry is skipped quietly.
#[tauri::command(async)]
fn autostart_tidy() {
    #[cfg(target_os = "linux")]
    {
        let Some(home) = std::env::var_os("HOME") else { return };
        let file = std::path::PathBuf::from(home).join(".config/autostart/Glance.desktop");
        let Ok(text) = std::fs::read_to_string(&file) else { return };
        if text.lines().any(|l| l.starts_with("TryExec=")) {
            return;
        }
        // An AppImage is started through its own file, not the copy unpacked while it runs.
        let exe = std::env::var("APPIMAGE").ok().filter(|p| !p.is_empty()).or_else(|| std::env::current_exe().ok().map(|p| p.display().to_string()));
        let Some(exe) = exe.filter(|e| !e.contains('\n')) else { return };
        let tidy = text.replacen("[Desktop Entry]\n", &format!("[Desktop Entry]\nTryExec={exe}\n"), 1);
        if tidy != text {
            let _ = std::fs::write(&file, tidy);
        }
    }
}

/// At login, put back the layout last kept in Glance, if the same monitors are connected and the
/// desktop has not already done so. Tried again a little later, because some desktops set up
/// their screens a few seconds into the session, over what Glance did. The window is told first,
/// so it does not take the change for one it should undo.
#[cfg(target_os = "linux")]
fn restore_kept(app: AppHandle) {
    for wait in [2, 6] {
        std::thread::sleep(Duration::from_secs(wait));
        if !glance_core::kept_layout_differs() {
            continue;
        }
        let _ = app.emit("layout-restoring", ());
        match glance_core::restore_kept_layout() {
            Ok(_) => note(app.clone(), "start: put back the layout kept last time".into()),
            Err(e) => note(app.clone(), format!("start: could not put back the kept layout: {e}")),
        }
        let _ = app.emit("layout-restored", ());
    }
}

/// A scene asked for on the command line at start, waiting for the window to be ready for it.
#[derive(Default)]
struct Launch(Mutex<Option<String>>);

/// The window asks once it is listening. Returns the scene to start, if one was asked for.
#[tauri::command]
fn launch_scene(launch: State<'_, Launch>) -> Option<String> {
    launch.0.lock().unwrap().take()
}

fn main() {
    // The window's id on Wayland, and its class on X11, must match the desktop file's name
    // (Glance.desktop) for the desktop to show Glance's icon on its title bar and in the taskbar.
    #[cfg(target_os = "linux")]
    gtk::glib::set_prgname(Some("Glance"));
    // Before GTK starts: keep a desktop's activation token for the "keep or go back" question.
    #[cfg(target_os = "linux")]
    raise::take_launch_token(scene_arg(&std::env::args().collect::<Vec<_>>()).is_some());
    // A second copy ends here, before setup below touches anything (single.rs).
    let builder = tauri::Builder::default().plugin(single::plugin());
    // Messages go out as desktop notifications on Linux (notify.rs), which remembers what it showed.
    #[cfg(target_os = "linux")]
    let builder = builder.manage(notify::Shown::default());
    builder
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .manage(Undo::default())
        .manage(Drawn::default())
        .manage(Launch(Mutex::new(scene_arg(&std::env::args().collect::<Vec<_>>()))))
        .manage(remote::Remote::default())
        .manage(traymenu::TrayMenu::default())
        .setup(|app| {
            log(app.handle(), &format!("started: Glance {} on {} {}{}", app.package_info().version, std::env::consts::OS, std::env::consts::ARCH, if std::env::args().any(|a| a == "--hidden") { ", with no window" } else { "" }));
            // This copy stays running, so a token its own start left for a running copy is not needed.
            #[cfg(target_os = "linux")]
            raise::forget_handoff();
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
                    #[cfg(target_os = "linux")]
                    id if traymenu::clicked(app, id) => {}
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
            // A tray icon on Linux cannot report clicks, only show a menu. Until the window sends
            // the scenes and sound outputs, it has Quick controls, Open Glance and Quit.
            #[cfg(target_os = "linux")]
            let _ = traymenu::rebuild(app.handle());
            // Started with Windows: stay in the tray. Started by hand: show the window. Started to
            // switch scene: stay in the tray too, the scene's own question appears if it needs one.
            if !std::env::args().any(|a| a == "--hidden") && app.state::<Launch>().0.lock().unwrap().is_none() {
                show_main(app.handle());
            } else {
                // No window, so no place in the Dock either.
                #[cfg(target_os = "macos")]
                in_dock(app.handle(), false);
            }
            popup(app, "menu", true)?;
            // On Linux the pills are the desktop's own notifications instead (notify.rs).
            #[cfg(not(target_os = "linux"))]
            popup(app, "pill", false)?;
            std::thread::spawn(autostart_tidy);
            // Desktops that do not remember a layout themselves (X11, Sway and the like) lose the
            // one kept in Glance at every restart. Glance keeps it, and puts it back at login.
            #[cfg(target_os = "linux")]
            if let Ok(dir) = app.path().app_config_dir() {
                glance_core::remember_kept_layout(&dir);
                if std::env::args().any(|a| a == "--hidden") {
                    let handle = app.handle().clone();
                    std::thread::spawn(move || restore_kept(handle));
                }
            }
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
        .invoke_handler(tauri::generate_handler![snapshot, audio_app_icon, tvpower::tv_wake_info, tvpower::tv_switch, tvpower::tv_input, tvpower::tv_pair_start, tvpower::tv_pair_finish, tvpower::tv_renew, tvpower::tv_showing, audio_apps, update::can_self_update, update::install_update, peers::peer_state, peers::peer_scene, peers::peer_input, peers::peer_power, peers::peer_config, peers::peer_change, peers::peer_sound, remote::remote_peers, remote::remote_art, remote::remote_answer, peers::peer_nudge, peers::peers_find, peers::peer_pair_start, peers::peer_pair_finish, install_choices, backup_save, backup_list, backup_restore, backup_folder, state_reset, set_volume, set_muted, apply, keep, revert, set_input, set_power, load_state, save_state, set_tray, popup_fit, popup_show, open_main, quit, identify, note, old_profiles, display_settings, set_mode, set_scale, confirm_deadline, confirm_hide, audio_devices, set_audio, tv_power, find_tvs, thumbnails, remote::remote_info, remote::remote_set, remote::remote_state, update::check_update, update::open_release, tray_menu, launch_scene, session, autostart_tidy, notify::notify, notify::notify_close, overlay_ready, overlay_painted, host_name])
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
