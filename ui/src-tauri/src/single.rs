//! One copy of Glance at a time, on Windows, macOS and Linux. Two copies would share one settings
//! folder, put two icons in the tray and fight over the phone link's port.
//!
//! The lock's name comes from the app's identifier, not from where the file is, so the installed
//! copy and a build run from another folder keep each other out too. A second copy hands over what
//! it was started with and ends while its plugins load: that is before `setup`, so it has not
//! opened the settings, the port, the tray or a window. Copies up to 0.2.3 know nothing of the lock.
//!
//! What the second copy was started with decides what the running one does:
//! `glance --scene Gaming` starts that scene (a desktop's own keyboard shortcut can be bound to
//! it), `glance --hidden` (the start at sign-in) does nothing, and anything else brings the
//! window forward.

use tauri::{plugin::TauriPlugin, Emitter, Wry};

/// What a second start asks the running copy to do.
#[derive(Debug, PartialEq)]
enum Ask {
    Scene(String),
    Window,
    Nothing,
}

fn ask(args: &[String]) -> Ask {
    if let Some(scene) = crate::scene_arg(args) {
        Ask::Scene(scene)
    } else if args.iter().any(|a| a == "--hidden") {
        // The start at sign-in stays in the tray when it comes first, so it should do nothing
        // when it comes second.
        Ask::Nothing
    } else {
        Ask::Window
    }
}

/// Tauri lets go of the lock itself before it exits, restarts or hands over to the update's
/// installer, so the copy that starts next is not turned away.
pub fn plugin() -> TauriPlugin<Wry> {
    tauri_plugin_single_instance::init(|app, args, _cwd| match ask(&args) {
        Ask::Scene(scene) => {
            crate::log(app, "started again while running, with a scene to start");
            // The desktop's activation token the second copy left, so the scene's question can come forward.
            #[cfg(target_os = "linux")]
            crate::raise::take_handoff();
            let _ = app.emit("ui-action", serde_json::json!({ "do": "start", "scene": scene }));
        }
        Ask::Window => {
            crate::log(app, "started again while running: showing the window");
            crate::show_main(app);
        }
        Ask::Nothing => crate::log(app, "started again while running, with no window: nothing to do"),
    })
}

#[cfg(test)]
mod tests {
    use super::{ask, Ask};

    fn args(a: &[&str]) -> Vec<String> {
        a.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn a_second_start_at_sign_in_stays_quiet() {
        assert_eq!(ask(&args(&["glance.exe"])), Ask::Window);
        assert_eq!(ask(&args(&["glance.exe", "--hidden"])), Ask::Nothing);
    }

    #[test]
    fn a_second_start_with_a_scene_starts_it() {
        assert_eq!(ask(&args(&["glance", "--scene", "Gaming"])), Ask::Scene("Gaming".into()));
        assert_eq!(ask(&args(&["glance", "--scene=Work desk"])), Ask::Scene("Work desk".into()));
        assert_eq!(ask(&args(&["glance", "--scene"])), Ask::Window);
    }
}
