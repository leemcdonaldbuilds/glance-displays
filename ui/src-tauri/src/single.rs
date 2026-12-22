//! One copy of Glance at a time. Two copies would share one settings folder, put two icons in the
//! tray and fight over the phone link's port.
//!
//! The lock's name comes from the app's identifier, not from where the file is, so the installed
//! copy and a build run from another folder keep each other out too. A second copy hands over what
//! it was started with and ends while its plugins load: that is before `setup`, so it has not
//! opened the settings, the port, the tray or a window. Copies up to 0.2.3 know nothing of the lock.

use tauri::{plugin::TauriPlugin, Wry};

/// Whether a second start should bring the window forward. Not when it was the start at sign-in,
/// which stays in the tray when it comes first and so should do nothing when it comes second.
#[cfg_attr(target_os = "linux", allow(dead_code))]
fn wants_window(args: &[String]) -> bool {
    !args.iter().any(|a| a == "--hidden")
}

/// Tauri lets go of the lock itself before it exits, restarts or hands over to the update's
/// installer, so the copy that starts next is not turned away.
#[cfg(not(target_os = "linux"))]
pub fn plugin() -> TauriPlugin<Wry> {
    tauri_plugin_single_instance::init(|app, args, _cwd| {
        let show = wants_window(&args);
        crate::log(app, if show { "started again while running: showing the window" } else { "started again while running, with no window: nothing to do" });
        if show {
            crate::show_main(app);
        }
    })
}

/// Linux has its own on the linux-build branch, which also takes `--scene`. Asking for the lock
/// twice in one copy would make it turn itself away, so this one does nothing there.
#[cfg(target_os = "linux")]
pub fn plugin() -> TauriPlugin<Wry> {
    tauri::plugin::Builder::new("one-copy").build()
}

#[cfg(test)]
mod tests {
    use super::wants_window;

    #[test]
    fn a_second_start_at_sign_in_stays_quiet() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(wants_window(&args(&["glance.exe"])));
        assert!(!wants_window(&args(&["glance.exe", "--hidden"])));
    }
}
