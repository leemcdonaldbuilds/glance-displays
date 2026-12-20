//! Per-app volume on Windows: the same list the Windows volume mixer shows.
//!
//! Windows keeps one "session" per app per output. An app that has played through two outputs
//! has two sessions, so everything here works on all of an app's sessions together.

use super::AppSound;
use windows::core::{Interface, PWSTR};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::Media::Audio::{
    eRender, AudioSessionStateActive, AudioSessionStateExpired, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};

/// One session: which process owns it, whether it is making sound now, and its volume control.
struct Session {
    pid: u32,
    playing: bool,
    volume: ISimpleAudioVolume,
}

/// Every live session on every output. The "system sounds" session is left out: it has no app.
unsafe fn sessions() -> Result<Vec<Session>, String> {
    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    let all: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(|e| e.to_string())?;
    let outputs = all.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE).map_err(|e| e.to_string())?;
    let mut found = Vec::new();
    for i in 0..outputs.GetCount().map_err(|e| e.to_string())? {
        let Ok(output) = outputs.Item(i) else { continue };
        let Ok(manager) = output.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else { continue };
        let Ok(list) = manager.GetSessionEnumerator() else { continue };
        for n in 0..list.GetCount().unwrap_or(0) {
            let Ok(control) = list.GetSession(n) else { continue };
            let Ok(control) = control.cast::<IAudioSessionControl2>() else { continue };
            let Ok(state) = control.GetState() else { continue };
            if state == AudioSessionStateExpired || control.IsSystemSoundsSession().0 == 0 {
                continue;
            }
            let Ok(pid) = control.GetProcessId() else { continue };
            let Ok(volume) = control.cast::<ISimpleAudioVolume>() else { continue };
            if pid != 0 {
                found.push(Session { pid, playing: state == AudioSessionStateActive, volume });
            }
        }
    }
    Ok(found)
}

/// "C:\...\chrome.exe" becomes "Chrome". Good enough to recognise an app by.
fn nice(path: &str) -> String {
    let file = path.rsplit(['\\', '/']).next().unwrap_or(path);
    let stem = file.strip_suffix(".exe").or_else(|| file.strip_suffix(".EXE")).unwrap_or(file);
    let mut letters = stem.chars();
    match letters.next() {
        Some(first) => first.to_uppercase().chain(letters).collect(),
        None => "An app".into(),
    }
}

unsafe fn name_of(pid: u32) -> String {
    let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return format!("App {pid}") };
    let mut text = [0u16; 1024];
    let mut len = text.len() as u32;
    let ok = QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(text.as_mut_ptr()), &mut len).is_ok();
    let _ = CloseHandle(process);
    if ok {
        nice(&String::from_utf16_lossy(&text[..len as usize]))
    } else {
        format!("App {pid}")
    }
}

/// Every running process with its parent, so Glance can recognise its own helpers.
unsafe fn parents() -> Vec<(u32, u32)> {
    let mut list = Vec::new();
    let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return list };
    let mut entry = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
    if Process32FirstW(snap, &mut entry).is_ok() {
        loop {
            list.push((entry.th32ProcessID, entry.th32ParentProcessID));
            if Process32NextW(snap, &mut entry).is_err() {
                break;
            }
        }
    }
    let _ = CloseHandle(snap);
    list
}

/// Is this process ours, or started by ours? Glance's window runs in helper processes, and
/// its own volume chime should not show up in its own mixer.
fn ours(pid: u32, parents: &[(u32, u32)]) -> bool {
    let me = std::process::id();
    let mut at = pid;
    for _ in 0..6 {
        if at == me {
            return true;
        }
        match parents.iter().find(|(child, _)| *child == at) {
            Some((_, parent)) if *parent != 0 && *parent != at => at = *parent,
            _ => return false,
        }
    }
    false
}

/// Apps that have a sound session open, one entry per app, the ones playing now first.
pub fn apps() -> Result<Vec<AppSound>, String> {
    unsafe {
        let mut out: Vec<AppSound> = Vec::new();
        let family = parents();
        for s in sessions()? {
            if ours(s.pid, &family) {
                continue;
            }
            let name = name_of(s.pid);
            let volume = s.volume.GetMasterVolume().unwrap_or(1.0);
            let muted = s.volume.GetMute().map(|m| m.as_bool()).unwrap_or(false);
            // A browser is many processes. They share a name, so they share a row.
            match out.iter_mut().find(|a| a.name == name) {
                Some(a) => {
                    a.playing |= s.playing;
                    a.pids.push(s.pid);
                }
                None => out.push(AppSound { pids: vec![s.pid], name, volume, muted, playing: s.playing }),
            }
        }
        out.sort_by(|a, b| b.playing.cmp(&a.playing).then(a.name.to_lowercase().cmp(&b.name.to_lowercase())));
        Ok(out)
    }
}

/// Set the volume of every session those processes own, from 0.0 to 1.0.
pub fn set_app_volume(pids: &[u32], volume: f32) -> Result<(), String> {
    unsafe {
        for s in sessions()?.iter().filter(|s| pids.contains(&s.pid)) {
            s.volume.SetMasterVolume(volume.clamp(0.0, 1.0), std::ptr::null()).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

pub fn set_app_muted(pids: &[u32], muted: bool) -> Result<(), String> {
    unsafe {
        for s in sessions()?.iter().filter(|s| pids.contains(&s.pid)) {
            s.volume.SetMute(muted, std::ptr::null()).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::nice;

    /// Needs a PC with sound, so it only runs when asked: `cargo test -p glance-core -- --ignored --nocapture apps`.
    #[test]
    #[ignore]
    fn lists_apps_on_this_pc() {
        for a in super::apps().expect("the list of apps") {
            println!("{:<28} {:>3}% muted={} playing={} pids={:?}", a.name, (a.volume * 100.0).round(), a.muted, a.playing, a.pids);
        }
    }

    #[test]
    fn names_come_from_the_file() {
        assert_eq!(nice(r"C:\Program Files\Google\Chrome\Application\chrome.exe"), "Chrome");
        assert_eq!(nice("Spotify.exe"), "Spotify");
        assert_eq!(nice(""), "An app");
    }
}
