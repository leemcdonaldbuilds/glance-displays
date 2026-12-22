//! Linux: Glance's messages go out as the desktop's own notifications.
//!
//! On Windows and macOS the messages are pills in a small window by the tray. A Wayland desktop
//! does not let an app put a window where it likes, so there the pill came up in the middle of
//! the screen (and on KDE in the taskbar too). The desktop's notifications have a place of their
//! own, so on Linux they carry the same words, and the same button where a pill has one.
//! These commands do nothing elsewhere; only the Linux window calls them.

use tauri::AppHandle;

#[cfg(target_os = "linux")]
use std::{collections::HashMap, sync::Mutex};

/// The notification on screen for each pill, by the pill's id, so a pill whose words change
/// (a job moving on) replaces its notification rather than adding another.
#[cfg(target_os = "linux")]
#[derive(Default)]
pub struct Shown(Mutex<HashMap<u64, Note>>);

#[cfg(target_os = "linux")]
struct Note {
    id: u32,
    /// Kept while nothing waits on the button, so the notification can be taken away early.
    handle: Option<notify_rust::NotificationHandle>,
    /// Counts the times it has been shown, so only the newest one's button does anything.
    turn: u64,
}

/// Show a pill as a desktop notification, or update the one already showing it.
/// `action` is the pill's button: its label and the scene it starts.
#[tauri::command(async)]
#[allow(unused_variables)]
pub fn notify(app: AppHandle, id: u64, title: String, action: Option<(String, String)>, busy: bool) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        use notify_rust::{Hint, Notification, Timeout, Urgency};
        use tauri::{Emitter, Manager};
        let shown = app.state::<Shown>();
        let (old, turn) = {
            let all = shown.0.lock().unwrap();
            all.get(&id).map(|n| (Some(n.id), n.turn + 1)).unwrap_or((None, 0))
        };
        let mut n = Notification::new();
        // Same times as the pills: a job stays until it is done, a question 14 seconds, a message 8.
        // GNOME keeps its own times and ignores these.
        let ms = if busy { 90_000 } else if action.is_some() { 14_000 } else { 8_000 };
        n.appname("Glance")
            .summary(&title)
            .icon("glance")
            .hint(Hint::DesktopEntry("Glance".into()))
            // Like a pill, it goes away once seen rather than piling up in the desktop's list.
            .hint(Hint::Transient(true))
            .urgency(Urgency::Normal)
            .timeout(Timeout::Milliseconds(ms));
        if let Some(old) = old {
            n.id(old);
        }
        if let Some((label, _)) = &action {
            n.action("go", label);
        }
        let handle = n.show().map_err(|e| e.to_string())?;
        let nid = handle.id();
        let keep = match action {
            Some((_, scene)) => {
                let app = app.clone();
                std::thread::spawn(move || {
                    handle.wait_for_action(|key| {
                        // The button still works after the pill has gone, but not once a newer
                        // message has taken this one's place.
                        let newest = app.state::<Shown>().0.lock().unwrap().get(&id).map_or(true, |n| n.turn == turn);
                        if key == "go" && newest {
                            let _ = app.emit("ui-action", serde_json::json!({ "do": "start", "scene": scene }));
                        }
                    });
                });
                None
            }
            None => Some(handle),
        };
        shown.0.lock().unwrap().insert(id, Note { id: nid, handle: keep, turn });
    }
    Ok(())
}

/// The pill has gone: take its notification away too, where it can still be reached.
#[tauri::command(async)]
#[allow(unused_variables)]
pub fn notify_close(app: AppHandle, id: u64) {
    #[cfg(target_os = "linux")]
    {
        use tauri::Manager;
        let gone = app.state::<Shown>().0.lock().unwrap().remove(&id);
        if let Some(Note { handle: Some(h), .. }) = gone {
            h.close();
        }
    }
}
