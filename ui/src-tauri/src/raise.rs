//! Linux on Wayland: bring the "keep or go back" question in front of every other window.
//!
//! A Wayland desktop decides which window comes to the front, and it does not let an app that
//! the user is not using push its own window over the one in use. So a question opened after
//! `glance --scene Gaming` was run from a terminal, or while Firefox had the focus, could open
//! behind Firefox (KDE), where nobody sees it before the countdown puts the screens back.
//!
//! Two ways round it:
//! - The standard one: whatever started `glance --scene` (a desktop shortcut, a launcher) may hand
//!   it an activation token in `XDG_ACTIVATION_TOKEN`. That token lets the question take the
//!   front. The copy started by the shortcut passes the token on to the copy already running.
//! - On KDE, where a command typed in a terminal brings no token: a small KWin script, the way
//!   KDE lets a user's own tools arrange windows, keeps the question above the others and gives
//!   it the keyboard.

use std::sync::Mutex;

/// The token this copy of Glance was started with, or was handed by a later start, until the
/// question uses it. A token works once.
static TOKEN: Mutex<Option<String>> = Mutex::new(None);

/// The titles of the question windows, so the KWin script can find them, and give the one on the
/// main screen the keyboard.
pub const PRIMARY_TITLE: &str = "Glance: keep this?";
pub const OTHER_TITLE: &str = "Glance: keep this? (another screen)";

fn wayland() -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_some()
}

/// Where a start hands its token to the copy already running. The single-instance plugin only
/// passes the command line on, and a token on the command line would show in the process list.
fn handoff_file() -> Option<std::path::PathBuf> {
    let dir = std::env::var_os("XDG_RUNTIME_DIR").filter(|d| !d.is_empty())?;
    Some(std::path::PathBuf::from(dir).join("glance-activation-token"))
}

/// First thing at start, before GTK reads the environment. When started to switch a scene,
/// take the activation token for the question that will follow, rather than let GTK spend it on
/// the main window (which stays hidden), and leave it where the copy already running, if there
/// is one, will look for it.
pub fn take_launch_token(switching: bool) {
    if !switching || !wayland() {
        return;
    }
    let token = ["XDG_ACTIVATION_TOKEN", "DESKTOP_STARTUP_ID"].iter().find_map(|k| std::env::var(k).ok().filter(|t| !t.is_empty() && !t.contains('\n')));
    let Some(token) = token else { return };
    // Nothing else is running yet, so changing the environment here is safe.
    std::env::remove_var("XDG_ACTIVATION_TOKEN");
    std::env::remove_var("DESKTOP_STARTUP_ID");
    if let Some(file) = handoff_file() {
        let _ = std::fs::write(file, &token);
    }
    *TOKEN.lock().unwrap() = Some(token);
}

/// This copy is the one that stays running: a token left for it by its own start is not needed.
pub fn forget_handoff() {
    if let Some(file) = handoff_file() {
        let _ = std::fs::remove_file(file);
    }
}

/// A later start asked for a scene: pick up the token it left, if any. An older token, not used
/// because no question followed, is dropped either way.
pub fn take_handoff() {
    let Some(file) = handoff_file() else { return };
    let token = std::fs::read_to_string(&file).ok();
    let _ = std::fs::remove_file(&file);
    *TOKEN.lock().unwrap() = token.map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
}

/// Put the question in front, with the keyboard on the one on the main screen. Call once the
/// question windows are on screen.
pub fn raise(primary: Option<&tauri::WebviewWindow>) {
    if !wayland() {
        // X11: "always on top" keeps it in front, but the window manager may still leave the
        // keyboard with the window in use (Cinnamon did, now and then), so Enter and Esc missed.
        if let Some(win) = primary {
            let target = win.clone();
            let _ = win.run_on_main_thread(move || present_x11(&target));
        }
        return;
    }
    let token = TOKEN.lock().unwrap().take();
    if let Some(win) = primary {
        let target = win.clone();
        let _ = win.run_on_main_thread(move || present(&target, token));
    }
    let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default();
    if desktop.split(':').any(|d| d.eq_ignore_ascii_case("KDE")) {
        let win = primary.cloned();
        std::thread::spawn(move || {
            // Once the windows are mapped; again if the question still hasn't got the keyboard,
            // as KWin can still be finishing the fullscreen change the first time.
            for (i, wait) in [150, 500, 1000].into_iter().enumerate() {
                std::thread::sleep(std::time::Duration::from_millis(wait));
                if i > 0 && win.as_ref().is_some_and(|w| w.is_focused().unwrap_or(false)) {
                    break;
                }
                kwin_raise();
            }
        });
    }
}

/// Give a small window the keyboard as it opens (Quick controls, from the tray menu), so it can
/// close again when it loses it, and on Esc. Without this, Cinnamon left the keyboard where it was.
pub fn focus(win: &tauri::WebviewWindow) {
    let target = win.clone();
    let x11 = !wayland();
    let _ = win.run_on_main_thread(move || if x11 { present_x11(&target) } else { present(&target, None) });
    // The window having the keyboard is not enough for Esc to reach the page: the web view
    // inside it has to have it too, and a window that opened without focus does not pass it on.
    let _ = win.with_webview(|w| {
        use gtk::prelude::WidgetExt;
        w.inner().grab_focus();
    });
}

/// Ask GTK to bring the window forward. With a token the desktop agrees; without one GTK asks
/// for one itself, which the desktop grants only if Glance was the app in use, and otherwise at
/// least marks the window as wanting attention.
fn present(win: &tauri::WebviewWindow, token: Option<String>) {
    use gtk::glib::object::ObjectExt;
    use gtk::glib::translate::ToGlibPtr;
    use gtk::prelude::{GtkWindowExt, WidgetExt};
    let Ok(gtk) = win.gtk_window() else { return };
    if let Some(token) = token.and_then(|t| std::ffi::CString::new(t).ok()) {
        let display = gtk.display();
        // Only a Wayland display has the token setter; the call on any other would write
        // into the wrong structure.
        if display.type_().name() == "GdkWaylandDisplay" {
            extern "C" {
                fn gdk_wayland_display_set_startup_notification_id(display: *mut gtk::gdk::ffi::GdkDisplay, startup_id: *const std::os::raw::c_char);
            }
            // SAFETY: a live GdkWaylandDisplay, and GTK copies the string.
            unsafe { gdk_wayland_display_set_startup_notification_id(display.to_glib_none().0, token.as_ptr()) };
        }
    }
    gtk.present();
}

/// X11: ask for the keyboard with the X server's time now. A plain request carries the time of
/// Glance's own last input, older than the user's typing in the window in use, and a window
/// manager that guards against focus stealing turns that down.
fn present_x11(win: &tauri::WebviewWindow) {
    use gtk::glib::object::ObjectExt;
    use gtk::glib::translate::ToGlibPtr;
    use gtk::prelude::{GtkWindowExt, WidgetExt};
    let Ok(gtk) = win.gtk_window() else { return };
    let Some(gdk_window) = gtk.window() else { return };
    if gtk.display().type_().name() != "GdkX11Display" {
        return;
    }
    extern "C" {
        fn gdk_x11_get_server_time(window: *mut gtk::gdk::ffi::GdkWindow) -> u32;
    }
    // SAFETY: a live, realised GdkX11Window.
    let now = unsafe { gdk_x11_get_server_time(gdk_window.to_glib_none().0) };
    gtk.present_with_time(now);
}

/// KDE: run a one-off KWin script that keeps Glance's question windows above the rest and gives
/// the one on the main screen the keyboard. Uses `gdbus`, part of GLib, which GTK needs anyway.
fn kwin_raise() {
    use std::process::{Command, Stdio};
    let Some(dir) = std::env::var_os("XDG_RUNTIME_DIR").filter(|d| !d.is_empty()) else { return };
    let pid = std::process::id();
    let name = format!("glance-raise-{pid}");
    let file = std::path::PathBuf::from(dir).join(format!("{name}.js"));
    let script = format!(
        r#"const list = workspace.windowList ? workspace.windowList() : workspace.clientList();
let main = null;
for (const w of list) {{
    if (w.pid !== {pid} || String(w.caption).indexOf("{PRIMARY_TITLE}") !== 0) continue;
    w.keepAbove = true;
    if (w.caption === "{PRIMARY_TITLE}" || !main) main = w;
}}
if (main) {{
    if ("activeWindow" in workspace) workspace.activeWindow = main; else workspace.activeClient = main;
}}
"#
    );
    if std::fs::write(&file, script).is_err() {
        return;
    }
    let call = |method: &str, args: &[&str]| {
        Command::new("gdbus")
            .args(["call", "--session", "--dest", "org.kde.KWin", "--object-path", "/Scripting", "--method"])
            .arg(format!("org.kde.kwin.Scripting.{method}"))
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    };
    let path = file.to_string_lossy().to_string();
    call("unloadScript", &[&name]);
    if call("loadScript", &[&path, &name]) {
        call("start", &[]);
        // The script runs a moment after it is started; unloading it straight away stops it.
        std::thread::sleep(std::time::Duration::from_secs(1));
        call("unloadScript", &[&name]);
    }
    let _ = std::fs::remove_file(&file);
}
