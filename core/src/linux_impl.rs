//! Linux. There is no one way to change displays here, so Glance asks the tool that belongs
//! to the desktop in use: `xrandr` on X11, `wlr-randr` on Sway, Hyprland and their relatives,
//! `kscreen-doctor` on KDE Plasma, and GNOME's own display service (through `gdbus`) on GNOME.
//! Monitor inputs and power go through `ddcutil`. Nothing is linked in, so this builds anywhere.
//!
//! Every tool is driven the same way: read the whole desktop, change the part that should
//! change, and hand the whole desktop back in one command.
//!
//! On Wayland, positions and sizes are in the desktop's own scaled units, as the tools report
//! them. On X11 they are pixels.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use crate::parse::{self, DdcDisplay, Edid, OutMode, Output, Want};
use crate::run::{explain, run, Failure};
use crate::{DdcInfo, DisplayInfo, Mode, Settings, Target};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

/// Long enough for a desktop that is busy switching displays, short enough not to look stuck.
const QUICK: Duration = Duration::from_secs(8);
/// Monitors answer over the video cable, slowly, and a first search tries every connector.
const SLOW: Duration = Duration::from_secs(25);

#[derive(Clone, Copy, PartialEq)]
enum Desk {
    X11,
    Wlroots,
    Kde,
    Gnome,
}

/// The desktop's names for itself, lower case. Some ways of starting a program (a service, a
/// script) leave out XDG_CURRENT_DESKTOP, but keep one of the others.
fn desktop_names() -> String {
    ["XDG_CURRENT_DESKTOP", "XDG_SESSION_DESKTOP", "DESKTOP_SESSION"].map(|n| std::env::var(n).unwrap_or_default().to_lowercase()).join(":")
}

fn desk() -> Desk {
    let var = |name: &str| std::env::var(name).unwrap_or_default().to_lowercase();
    let wayland = match var("XDG_SESSION_TYPE").as_str() {
        "wayland" => true,
        "x11" => false,
        _ => !var("WAYLAND_DISPLAY").is_empty(),
    };
    let name = desktop_names();
    if !wayland {
        Desk::X11
    } else if name.contains("gnome") {
        Desk::Gnome
    } else if name.contains("kde") {
        Desk::Kde
    } else {
        Desk::Wlroots
    }
}

fn strs(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

fn tool(program: &str, args: &[String]) -> Result<String, String> {
    run(program, args, QUICK).map_err(|f| explain(program, "see and change displays", f))
}

/// Call GNOME's display service. `gdbus` comes with GNOME itself, so there is nothing to install.
fn gnome(method: &str, values: &[String]) -> Result<String, String> {
    let mut args = strs(&["call", "--session", "--dest", "org.gnome.Mutter.DisplayConfig", "--object-path", "/org/gnome/Mutter/DisplayConfig", "--method"]);
    args.push(format!("org.gnome.Mutter.DisplayConfig.{method}"));
    args.extend_from_slice(values);
    tool("gdbus", &args)
}

/// The identity block the kernel read from the monitor on this connector.
fn kernel_edid(connector: &str) -> Option<Edid> {
    for entry in std::fs::read_dir("/sys/class/drm").ok()?.flatten() {
        // Entries look like "card0-DP-1".
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.split_once('-').is_some_and(|(card, socket)| card.starts_with("card") && socket == connector) {
            if let Some(e) = std::fs::read(entry.path().join("edid")).ok().and_then(|bytes| parse::edid(&bytes)) {
                return Some(e);
            }
        }
    }
    None
}

/// Every connected output, whichever desktop is running.
fn outputs() -> Result<Vec<Output>, String> {
    let mut outs = match desk() {
        Desk::X11 => parse::xrandr(&tool("xrandr", &strs(&["--query", "--verbose"]))?),
        Desk::Wlroots => parse::wlr_randr(&tool("wlr-randr", &[])?),
        Desk::Kde => parse::kscreen(&tool("kscreen-doctor", &strs(&["--json"]))?)?,
        Desk::Gnome => parse::mutter_state(&gnome("GetCurrentState", &[])?)?.1,
    };
    outs.retain(|o| o.connected);
    for o in &mut outs {
        // The Wayland tools do not pass on the monitor's identity block, but the kernel keeps a
        // copy. Using it everywhere gives a display the same id on every desktop.
        if o.edid.is_none() {
            o.edid = kernel_edid(&o.name);
        }
        if o.label.is_empty() {
            o.label = o.edid.as_ref().and_then(|e| e.name.clone()).unwrap_or_else(|| if o.model.is_empty() { o.name.clone() } else { o.model.clone() });
        }
    }
    Ok(outs)
}

fn position_of(outs: &[Output], id: &str) -> Option<usize> {
    parse::stable_ids(outs).iter().position(|i| i == id)
}

/// An output exactly as it is now.
fn as_is(o: &Output) -> Want {
    Want { name: o.name.clone(), on: o.enabled, x: o.x, y: o.y, mode: o.current_mode().map(|m| m.id.clone()), rotation: o.rotation, scale: o.scale, primary: o.primary }
}

/// The desktop area a display would cover in a given mode.
fn area(m: &OutMode, rotation: u32, scale: f64) -> (u32, u32) {
    let scale = if desk() == Desk::X11 || scale <= 0.0 { 1.0 } else { scale };
    let (w, h) = ((m.width as f64 / scale).round() as u32, (m.height as f64 / scale).round() as u32);
    if rotation == 90 || rotation == 270 {
        (h, w)
    } else {
        (w, h)
    }
}

/// Fill in what a tool insists on being told, so a layout is not refused over a detail.
fn settle(wants: &mut [Want], outs: &[Output]) {
    let gnome = desk() == Desk::Gnome;
    for w in wants.iter_mut().filter(|w| w.on) {
        let Some(o) = outs.iter().find(|o| o.name == w.name) else { continue };
        if w.mode.is_none() {
            w.mode = o.best_mode().map(|m| m.id.clone());
        }
        if w.scale <= 0.0 {
            w.scale = 1.0;
        }
        // GNOME only takes a scale from the list it gave for that mode.
        let allowed = o.modes.iter().find(|m| Some(&m.id) == w.mode.as_ref()).map(|m| m.scales.as_slice()).unwrap_or(&[]);
        if gnome && !allowed.is_empty() {
            let want = w.scale;
            w.scale = allowed.iter().copied().min_by(|a, b| (a - want).abs().total_cmp(&(b - want).abs())).unwrap_or(want);
        }
    }
    // One main display, no more and no fewer.
    let lead = wants.iter().position(|w| w.on && w.primary).or_else(|| wants.iter().position(|w| w.on));
    for (i, w) in wants.iter_mut().enumerate() {
        w.primary = Some(i) == lead;
    }
    // X11 cannot place anything left of or above zero, and the others do not mind.
    let left = wants.iter().filter(|w| w.on).map(|w| w.x).min().unwrap_or(0);
    let top = wants.iter().filter(|w| w.on).map(|w| w.y).min().unwrap_or(0);
    for w in wants.iter_mut().filter(|w| w.on) {
        w.x -= left;
        w.y -= top;
    }
}

/// Set while a change is on trial: shown, but not yet kept. See `begin_trial` and `end_trial`.
///
/// GNOME is always given changes as temporary (ApplyMonitorsConfig method 1), which it neither
/// asks about nor saves. Given them as lasting (method 2), GNOME Shell puts up its own "Keep these
/// display settings?" every time, even for a layout it is already showing, over Glance's question
/// or after it. So Glance saves a kept layout itself, in ~/.config/monitors.xml, which GNOME reads
/// at the next login. A change on trial is saved only once it is kept.
static TRIAL: AtomicBool = AtomicBool::new(false);

/// Changes from now on are on trial until `end_trial`.
pub fn begin_trial() {
    TRIAL.store(true, Ordering::SeqCst);
}

/// The trial is over. If the user kept the change, make it last: on GNOME the layout on screen is
/// saved for the next login (see `TRIAL`). Elsewhere every change lasts already. If the change was
/// undone, the layout put back is the one GNOME has saved, so there is nothing more to do.
pub fn end_trial(kept: bool) -> Result<(), String> {
    let was = TRIAL.swap(false, Ordering::SeqCst);
    if !(was && kept) {
        return Ok(());
    }
    save_kept();
    if desk() == Desk::Gnome {
        save_gnome()
    } else {
        Ok(())
    }
}

// ---------------------------------------------------------------------------
// The kept layout, for desktops that forget it at every restart.
// ---------------------------------------------------------------------------

/// Where the last kept layout is written, on desktops that do not remember one themselves (X11,
/// Sway and the like). `None` where the desktop does (GNOME through monitors.xml, KDE through
/// kscreen), or before `remember_kept_in` is called.
static KEPT: Mutex<Option<std::path::PathBuf>> = Mutex::new(None);

/// One display as it was when a layout was kept. Modes are kept by size and rate, because the
/// ids X11 gives them can change from one start to the next.
#[derive(serde::Serialize, serde::Deserialize, Clone, Debug, PartialEq)]
struct KeptOut {
    id: String,
    on: bool,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    hz: f64,
    rotation: u32,
    scale: f64,
    primary: bool,
}

/// Start keeping layouts in this folder, where the desktop does not keep them itself.
pub fn remember_kept_in(dir: &std::path::Path) {
    let itself = matches!(desk(), Desk::Gnome | Desk::Kde) || desktop_names().contains("kde");
    *KEPT.lock().unwrap() = (!itself).then(|| dir.join("kept-layout.json"));
}

fn kept_now(outs: &[Output]) -> Vec<KeptOut> {
    outs.iter()
        .zip(parse::stable_ids(outs))
        .map(|(o, id)| {
            let m = o.current_mode().filter(|_| o.enabled);
            KeptOut {
                id,
                on: o.enabled,
                x: if o.enabled { o.x } else { 0 },
                y: if o.enabled { o.y } else { 0 },
                width: m.map(|m| m.width).unwrap_or(0),
                height: m.map(|m| m.height).unwrap_or(0),
                hz: m.map(|m| m.hz).unwrap_or(0.0),
                rotation: if o.enabled { o.rotation } else { 0 },
                scale: if o.enabled { o.scale } else { 0.0 },
                primary: o.enabled && o.primary,
            }
        })
        .collect()
}

/// Write down the layout on screen now as the one to put back at the next start.
fn save_kept() {
    let Some(file) = KEPT.lock().unwrap().clone() else { return };
    let Ok(outs) = outputs() else { return };
    if !outs.iter().any(|o| o.enabled) {
        return;
    }
    let Ok(text) = serde_json::to_string_pretty(&kept_now(&outs)) else { return };
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let tmp = file.with_extension("json.tmp");
    if std::fs::write(&tmp, text).is_ok() {
        let _ = std::fs::rename(&tmp, &file);
    }
}

fn kept_file() -> Option<Vec<KeptOut>> {
    let file = KEPT.lock().unwrap().clone()?;
    serde_json::from_str(&std::fs::read_to_string(file).ok()?).ok()
}

/// The kept layout, ready to hand to the tool. `None` when nothing was kept, or when the monitors
/// connected now are not the ones it was kept for.
fn kept_wants(kept: &[KeptOut], outs: &[Output]) -> Option<Vec<Want>> {
    let ids = parse::stable_ids(outs);
    let mut now: Vec<&String> = ids.iter().collect();
    let mut then: Vec<&String> = kept.iter().map(|k| &k.id).collect();
    now.sort();
    then.sort();
    if now != then || !kept.iter().any(|k| k.on) {
        return None;
    }
    let mut wants = Vec::new();
    for (o, id) in outs.iter().zip(&ids) {
        let k = kept.iter().find(|k| &k.id == id)?;
        let mut w = as_is(o);
        w.on = k.on;
        if k.on {
            (w.x, w.y, w.rotation, w.primary) = (k.x, k.y, k.rotation, k.primary);
            if k.scale > 0.0 {
                w.scale = k.scale;
            }
            let fits = o.modes.iter().filter(|m| (m.width, m.height) == (k.width, k.height));
            if let Some(m) = fits.min_by(|a, b| (a.hz - k.hz).abs().total_cmp(&(b.hz - k.hz).abs())) {
                w.mode = Some(m.id.clone());
            }
        }
        wants.push(w);
    }
    Some(wants)
}

/// Whether the screens differ from the kept layout, with the same monitors connected, so that
/// putting it back would change something.
fn differs(kept: &[KeptOut], now: &[KeptOut]) -> bool {
    kept.iter().any(|k| {
        let Some(n) = now.iter().find(|n| n.id == k.id) else { return false };
        if k.on != n.on {
            return true;
        }
        k.on && ((k.x, k.y, k.width, k.height, k.rotation, k.primary) != (n.x, n.y, n.width, n.height, n.rotation, n.primary) || (k.hz - n.hz).abs() > 0.5)
    })
}

pub fn kept_layout_differs() -> bool {
    let Some(kept) = kept_file() else { return false };
    let Ok(outs) = outputs() else { return false };
    kept_wants(&kept, &outs).is_some() && differs(&kept, &kept_now(&outs))
}

/// Put back the layout kept last, if the same monitors are connected.
pub fn restore_kept_layout() -> Result<(), String> {
    let kept = kept_file().ok_or("No layout has been kept yet")?;
    let outs = outputs()?;
    let mut wants = kept_wants(&kept, &outs).ok_or("Other monitors are connected than when the layout was kept")?;
    push(&mut wants, &outs, false)
}

/// Save the layout GNOME is showing now in ~/.config/monitors.xml, in place of the one saved
/// for the same monitors, so it comes back at the next login. The file as it was before Glance
/// first touched it is kept beside it as monitors.xml.before-glance (or, if there was none,
/// monitors.xml.made-by-glance says so).
fn save_gnome() -> Result<(), String> {
    let (_, outs) = parse::mutter_state(&gnome("GetCurrentState", &[])?)?;
    if !outs.iter().any(|o| o.enabled) {
        return Ok(());
    }
    let dir = std::env::var_os("XDG_CONFIG_HOME")
        .map(std::path::PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".config")))
        .ok_or("Glance could not find your settings folder to save the layout")?;
    let file = dir.join("monitors.xml");
    let old = std::fs::read_to_string(&file).ok();
    // The file as it was before Glance first wrote it, so going back is a matter of copying it
    // over. Where there was no file, a note says so instead: going back means deleting it.
    let backup = dir.join("monitors.xml.before-glance");
    let none = dir.join("monitors.xml.made-by-glance");
    if !backup.exists() && !none.exists() {
        let _ = match old {
            Some(_) => std::fs::copy(&file, &backup).map(drop),
            None => std::fs::write(&none, "There was no monitors.xml before Glance saved a layout here. Delete monitors.xml to go back to GNOME's own choice.\n"),
        };
    }
    let text = parse::monitors_xml_merge(old.as_deref(), &parse::mutter_xml_config(&outs));
    let tmp = dir.join("monitors.xml.glance-tmp");
    let fail = |e: std::io::Error| format!("Glance could not save the layout for next time: {e}");
    std::fs::create_dir_all(&dir).map_err(fail)?;
    std::fs::write(&tmp, text).map_err(fail)?;
    std::fs::rename(&tmp, &file).map_err(fail)
}

/// Hand the whole desktop to the tool. With `check_only` the tool is asked whether it would
/// accept it, where it can say; nothing changes.
fn push(wants: &mut [Want], outs: &[Output], check_only: bool) -> Result<(), String> {
    settle(wants, outs);
    match desk() {
        Desk::X11 | Desk::Wlroots => {
            let x11 = desk() == Desk::X11;
            let mut args = if x11 { parse::xrandr_args(wants) } else { parse::wlr_args(wants) };
            if check_only {
                args.insert(0, "--dryrun".into());
            }
            tool(if x11 { "xrandr" } else { "wlr-randr" }, &args).map(drop)
        }
        // KDE's tool has no way to ask without doing.
        Desk::Kde if check_only => Ok(()),
        Desk::Kde => tool("kscreen-doctor", &parse::kscreen_args(wants)).map(drop),
        Desk::Gnome => {
            // GNOME only takes a change that quotes the serial number of the state it was based on.
            let (serial, _) = parse::mutter_state(&gnome("GetCurrentState", &[])?)?;
            // 0 asks whether the layout would be accepted, 1 applies it for now. 2 would apply it
            // and remember it, but makes GNOME Shell ask the user to confirm (see `TRIAL`).
            let how = if check_only { "0" } else { "1" };
            gnome("ApplyMonitorsConfig", &[serial.to_string(), how.to_string(), parse::mutter_config(wants), "{}".to_string()])?;
            if !check_only && !TRIAL.load(Ordering::SeqCst) {
                // Not on trial, so already kept: save it for the next login. The change itself
                // worked, so a file that cannot be written is not worth failing it for.
                let _ = save_gnome();
            }
            Ok(())
        }
    }?;
    // Not on trial, so already kept: where the desktop forgets layouts, Glance writes it down.
    if !check_only && !TRIAL.load(Ordering::SeqCst) {
        save_kept();
    }
    Ok(())
}

/// Every display that is connected, whether or not it is part of the desktop.
pub fn displays() -> Result<Vec<DisplayInfo>, String> {
    let outs = outputs()?;
    let ids = parse::stable_ids(&outs);
    let mut list: Vec<DisplayInfo> = outs
        .iter()
        .zip(ids)
        .map(|(o, id)| DisplayInfo {
            id,
            name: o.label.clone(),
            connector: parse::connector_kind(&o.name).to_string(),
            manufacturer_id: o.edid.as_ref().map(|e| e.manufacturer_id).unwrap_or(0),
            product_code: o.edid.as_ref().map(|e| e.product).unwrap_or(0),
            active: o.enabled,
            primary: o.enabled && o.primary,
            x: if o.enabled { o.x } else { 0 },
            y: if o.enabled { o.y } else { 0 },
            width: if o.enabled { o.width } else { 0 },
            height: if o.enabled { o.height } else { 0 },
            refresh_hz: o.current_mode().filter(|_| o.enabled).map(|m| (m.hz * 100.0).round() / 100.0).unwrap_or(0.0),
        })
        .collect();
    // Some desktops have no idea of a main display. The one at the top left stands in, so there is always one.
    if !list.iter().any(|d| d.primary) {
        if let Some(d) = list.iter_mut().filter(|d| d.active).min_by_key(|d| (d.x, d.y)) {
            d.primary = true;
        }
    }
    list.sort_by_key(|d| (!d.active, d.x));
    Ok(list)
}

/// Each display in use with the mode it runs, in real pixels before rotation and scale, by id.
/// The sizes `displays` gives are in the desktop's scaled units on Wayland, where 1920 by 1200
/// at 200% and 960 by 600 at 100% look the same; this tells them apart.
pub fn running_modes() -> Result<Vec<(String, u32, u32)>, String> {
    let outs = outputs()?;
    let ids = parse::stable_ids(&outs);
    Ok(outs.iter().zip(ids).filter(|(o, _)| o.enabled).filter_map(|(o, id)| o.current_mode().map(|m| (id, m.width, m.height))).collect())
}

/// What each monitor said it supports, by its bus number. Asking takes a second or more per
/// monitor, and the answer only changes when the monitors do, so it is asked once and remembered.
static CAPS: Mutex<Option<HashMap<u32, String>>> = Mutex::new(None);
/// Monitors that would not say, by bus number, so they are not asked every few seconds for ever.
static SILENT: Mutex<Option<HashMap<u32, crate::Silence>>> = Mutex::new(None);
/// The monitors ddcutil found. Searching is slow too.
static FOUND: Mutex<Option<Vec<DdcDisplay>>> = Mutex::new(None);

/// Forget what monitors said they support. Call when displays are added or removed.
pub fn forget_capabilities() {
    *CAPS.lock().unwrap() = None;
    *SILENT.lock().unwrap() = None;
    *FOUND.lock().unwrap() = None;
}

fn ddc_found() -> Result<Vec<DdcDisplay>, Failure> {
    if let Some(known) = FOUND.lock().unwrap().clone() {
        return Ok(known);
    }
    let found = parse::ddcutil_detect(&run("ddcutil", &strs(&["detect"]), SLOW)?);
    *FOUND.lock().unwrap() = Some(found.clone());
    Ok(found)
}

fn ddc(bus: u32, rest: &[&str]) -> Result<String, Failure> {
    let mut args = vec!["--bus".to_string(), bus.to_string()];
    args.extend(strs(rest));
    run("ddcutil", &args, SLOW)
}

/// Why no monitor can be asked about its inputs, when the reason is on this computer rather than
/// the monitor: "missing" (ddcutil is not installed), "no-i2c" (the i2c-dev module is not
/// loaded, so there is nothing to talk through) or, when the i2c devices exist but this user may
/// not open them, "access" (there is an i2c group to join), "access-rule" (no group, but ddcutil's
/// udev rule is installed, which takes effect after a restart) or "access-norule" (neither).
/// `None` when none of these is the trouble.
pub fn ddc_problem() -> Option<String> {
    if matches!(run("ddcutil", &strs(&["--version"]), QUICK), Err(Failure::Missing)) {
        return Some("missing".into());
    }
    let buses: Vec<_> = std::fs::read_dir("/dev").ok()?.flatten().filter(|e| e.file_name().to_string_lossy().starts_with("i2c-")).map(|e| e.path()).collect();
    if buses.is_empty() {
        return Some("no-i2c".into());
    }
    let usable = buses.iter().any(|b| std::fs::OpenOptions::new().read(true).write(true).open(b).is_ok());
    if usable {
        return None;
    }
    // Most systems let the i2c group use the devices. Some (Fedora) have no such group and give
    // them to whoever is at the screen through a udev rule, which ddcutil may have installed.
    let group = ["/etc/group", "/usr/lib/group"].iter().any(|f| std::fs::read_to_string(f).is_ok_and(|t| t.lines().any(|l| l.starts_with("i2c:"))));
    let rule = ["/etc/udev/rules.d", "/usr/lib/udev/rules.d", "/lib/udev/rules.d"].iter().any(|d| std::path::Path::new(d).join("60-ddcutil-i2c.rules").exists());
    Some(if group { "access" } else if rule { "access-rule" } else { "access-norule" }.into())
}

/// Ask each active monitor what it supports over DDC/CI. Read-only.
/// Empty when `ddcutil` is not installed or may not use the monitors.
pub fn ddc_monitors() -> Vec<DdcInfo> {
    let Ok(found) = ddc_found() else { return Vec::new() };
    if found.is_empty() {
        return Vec::new();
    }
    let Ok(outs) = outputs() else { return Vec::new() };
    let mut list = Vec::new();
    for d in &found {
        let Some(o) = parse::ddc_match(d, &outs).map(|i| &outs[i]).filter(|o| o.enabled) else { continue };
        let known = CAPS.lock().unwrap().as_ref().and_then(|c| c.get(&d.bus).cloned());
        let caps = known.unwrap_or_else(|| {
            if SILENT.lock().unwrap().as_ref().and_then(|s| s.get(&d.bus)).is_some_and(|s| s.leave_alone()) {
                return String::new();
            }
            let caps = ddc(d.bus, &["capabilities"]).unwrap_or_default();
            if caps.is_empty() {
                SILENT.lock().unwrap().get_or_insert_with(HashMap::new).entry(d.bus).or_default().again();
            } else {
                CAPS.lock().unwrap().get_or_insert_with(HashMap::new).insert(d.bus, caps.clone());
            }
            caps
        });
        let (model, inputs) = parse::ddcutil_caps(&caps);
        let read = |code: &str| ddc(d.bus, &["--brief", "getvcp", code]).ok().and_then(|text| parse::ddcutil_value(&text));
        list.push(DdcInfo {
            description: o.label.clone(),
            desktop_x: o.x,
            desktop_y: o.y,
            model: model.or_else(|| Some(d.model.clone()).filter(|m| !m.is_empty())),
            input: read("60"),
            inputs,
            power: read("D6"),
        });
    }
    list
}

// ---------------------------------------------------------------------------
// Changing things. Everything above only reads.
// ---------------------------------------------------------------------------

/// A full copy of the current desktop layout, so it can be put back.
#[derive(Clone)]
pub struct Saved {
    outs: Vec<Output>,
}

/// Remember the layout as it is now.
pub fn capture() -> Result<Saved, String> {
    Ok(Saved { outs: outputs()? })
}

/// Put back a layout taken with `capture`.
pub fn restore(saved: &Saved) -> Result<(), String> {
    let now = outputs()?;
    // Outputs are matched by connector. One plugged in since the copy was taken stays as it is.
    let mut wants: Vec<Want> = now.iter().map(|o| as_is(saved.outs.iter().find(|s| s.name == o.name).unwrap_or(o))).collect();
    push(&mut wants, &now, false)
}

/// The mode that gives a display this much desktop area. `None` when it already has it, or
/// nothing fits, in which case the mode is left alone.
fn mode_for_area(o: &Output, width: u32, height: u32) -> Option<&OutMode> {
    if o.enabled && (o.width, o.height) == (width, height) {
        return None;
    }
    let now = o.current_mode().map(|m| m.hz);
    let fits = o.modes.iter().filter(|m| area(m, o.rotation, o.scale) == (width, height));
    match now {
        // Stay as near the present refresh rate as the new size allows.
        Some(hz) => fits.min_by(|a, b| (a.hz - hz).abs().total_cmp(&(b.hz - hz).abs())),
        None => fits.max_by(|a, b| a.hz.total_cmp(&b.hz)),
    }
}

/// Turn on exactly the displays in `targets`, at those positions, and turn the rest off.
/// With `test_only` nothing changes: the desktop is only asked whether it would accept the
/// layout, where it has a way to say.
pub fn apply_layout(targets: &[Target], test_only: bool) -> Result<(), String> {
    if targets.is_empty() {
        return Err("A layout needs at least one display".into());
    }
    let outs = outputs()?;
    let ids = parse::stable_ids(&outs);
    if let Some(gone) = targets.iter().find(|t| !ids.contains(&t.id)) {
        return Err(format!("Display is not connected: {}", gone.id));
    }
    let lead = targets.iter().find(|t| t.primary).unwrap_or(&targets[0]);
    let mut wants: Vec<Want> = outs
        .iter()
        .zip(&ids)
        .map(|(o, id)| {
            let mut w = as_is(o);
            match targets.iter().find(|t| &t.id == id) {
                Some(t) => {
                    (w.on, w.x, w.y, w.primary) = (true, t.x, t.y, t.id == lead.id);
                    if let (Some(width), Some(height)) = (t.width, t.height) {
                        if let Some(m) = mode_for_area(o, width, height) {
                            w.mode = Some(m.id.clone());
                        }
                    }
                }
                None => w.on = false,
            }
            w
        })
        .collect();
    push(&mut wants, &outs, test_only)
}

/// Send one DDC/CI setting to a display, for example input source (0x60) or power (0xD6).
pub fn set_vcp(display_id: &str, code: u8, value: u8) -> Result<(), String> {
    let outs = outputs()?;
    let at = position_of(&outs, display_id).ok_or("That display is not connected")?;
    let found = ddc_found().map_err(|f| explain("ddcutil", "switch a monitor's input or power", f))?;
    let d = found
        .iter()
        .find(|d| parse::ddc_match(d, &outs) == Some(at))
        .ok_or("That display does not answer control commands. Check that DDC/CI is on in the monitor's own menu and that your user may use ddcutil (the i2c group).")?;
    // After an input switch the monitor is showing another computer and cannot confirm, so no answer is waited for.
    ddc(d.bus, &["--noverify", "setvcp", &format!("{code:02X}"), &format!("0x{value:02x}")]).map(drop).map_err(|f| match f {
        Failure::Refused(_) | Failure::TimedOut => "The display did not accept the command".to_string(),
        missing => explain("ddcutil", "switch a monitor's input or power", missing),
    })
}

// ---------------------------------------------------------------------------
// Resolution, refresh rate, rotation and scale of one display.
// ---------------------------------------------------------------------------

fn in_use<'a>(outs: &'a [Output], display_id: &str) -> Result<(usize, &'a Output), String> {
    let at = position_of(outs, display_id).ok_or("That display is not connected")?;
    if !outs[at].enabled {
        return Err("That display is not in use right now, so its settings cannot be read or changed".into());
    }
    Ok((at, &outs[at]))
}

fn as_mode(m: &OutMode) -> Mode {
    Mode { width: m.width, height: m.height, hz: m.hz.round() as u32 }
}

fn percent(scale: f64) -> u32 {
    (scale * 100.0).round() as u32
}

/// What a display is set to and what it could be set to.
pub fn settings(display_id: &str) -> Result<Settings, String> {
    let outs = outputs()?;
    let (_, o) = in_use(&outs, display_id)?;
    let now = o.current_mode().ok_or("The desktop would not report that display's settings")?;
    let mut modes: Vec<Mode> = Vec::new();
    for m in o.modes.iter().map(as_mode) {
        if m.width >= 640 && !modes.contains(&m) {
            modes.push(m);
        }
    }
    modes.sort_by(|a, b| (b.width, b.height, b.hz).cmp(&(a.width, a.height, a.hz)));
    // X11 has one text size for the whole desktop, set by the desktop's own settings.
    let scaled = desk() != Desk::X11;
    let mut scales: Vec<u32> = if !scaled {
        Vec::new()
    } else if now.scales.is_empty() {
        vec![100, 125, 150, 175, 200, percent(o.scale)]
    } else {
        now.scales.iter().map(|s| percent(*s)).collect()
    };
    scales.sort();
    scales.dedup();
    Ok(Settings {
        current: as_mode(now),
        modes,
        rotation: o.rotation,
        scale: scaled.then(|| percent(o.scale)),
        scale_recommended: now.preferred_scale.filter(|_| scaled).map(percent),
        scales,
    })
}

/// Change one display and move its neighbours along, so a display that grows or shrinks does
/// not end up overlapping the next one or leaving a gap. Some desktops refuse a layout with either.
fn reshape(outs: &[Output], at: usize, change: impl FnOnce(&mut Want)) -> Result<(), String> {
    let mut wants: Vec<Want> = outs.iter().map(as_is).collect();
    change(&mut wants[at]);
    let o = &outs[at];
    let mode = o.modes.iter().find(|m| Some(&m.id) == wants[at].mode.as_ref());
    if let Some((w, h)) = mode.map(|m| area(m, wants[at].rotation, wants[at].scale)) {
        let (right, bottom) = (o.x + o.width as i32, o.y + o.height as i32);
        let (wider, taller) = (w as i32 - o.width as i32, h as i32 - o.height as i32);
        for (i, other) in wants.iter_mut().enumerate() {
            if i == at || !other.on {
                continue;
            }
            if other.x >= right {
                other.x += wider;
            }
            if other.y >= bottom {
                other.y += taller;
            }
        }
    }
    push(&mut wants, outs, false)
}

/// Change a display's resolution, refresh rate and rotation in one go.
pub fn set_mode(display_id: &str, mode: &Mode, rotation: u32) -> Result<(), String> {
    let outs = outputs()?;
    let (at, o) = in_use(&outs, display_id)?;
    let fits = |m: &&OutMode| as_mode(m) == *mode;
    // Several real modes can round to the same numbers. The one in use wins, so that a change
    // of rotation alone leaves the mode untouched.
    let pick = o.modes.iter().filter(fits).find(|m| m.current).or_else(|| o.modes.iter().find(fits)).ok_or("The display cannot run at that setting")?;
    let id = pick.id.clone();
    reshape(&outs, at, |w| {
        w.mode = Some(id);
        w.rotation = rotation;
    })
}

/// Change text and app size on one display, in percent.
pub fn set_scale(display_id: &str, percent_wanted: u32) -> Result<(), String> {
    if desk() == Desk::X11 {
        return Err("On X11 the text size is one setting for every display. Change it in your desktop's own display settings.".into());
    }
    let outs = outputs()?;
    let (at, o) = in_use(&outs, display_id)?;
    let allowed = o.current_mode().map(|m| m.scales.clone()).unwrap_or_default();
    if !allowed.is_empty() && !allowed.iter().any(|s| percent(*s) == percent_wanted) {
        return Err("That scale is not offered for this display".into());
    }
    // Take the desktop's own exact figure where it gave one (it may be 1.7518 for "175").
    let scale = allowed.iter().copied().find(|s| percent(*s) == percent_wanted).unwrap_or(percent_wanted as f64 / 100.0);
    reshape(&outs, at, |w| w.scale = scale)
}

/// Copy an area of the desktop as a small picture. Not available on Linux: Wayland does not
/// let one app look at the screen without asking the user each time, and the app copes without.
pub fn thumbnail(_x: i32, _y: i32, _width: u32, _height: u32, _out_w: u32) -> Result<Vec<u8>, String> {
    Err("Pictures of what each display is showing are not available on Linux yet".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn out(name: &str, x: i32, w: u32, h: u32, primary: bool) -> Output {
        let mode = OutMode { id: format!("{w}x{h}"), width: w, height: h, hz: 60.0, current: true, preferred: true, ..Default::default() };
        let small = OutMode { id: "1280x720".into(), width: 1280, height: 720, hz: 60.0, ..Default::default() };
        Output { name: name.into(), connected: true, enabled: true, primary, x, y: 0, width: w, height: h, modes: vec![mode, small], ..Default::default() }
    }

    #[test]
    fn settling_gives_one_main_display_and_starts_at_zero() {
        let outs = [out("A", -1920, 1920, 1080, false), out("B", 0, 2560, 1440, false)];
        let mut wants: Vec<Want> = outs.iter().map(as_is).collect();
        wants[1].mode = None;
        settle(&mut wants, &outs);
        assert_eq!((wants[0].x, wants[1].x), (0, 1920));
        assert_eq!((wants[0].primary, wants[1].primary), (true, false));
        assert_eq!(wants[1].mode.as_deref(), Some("2560x1440"));

        // A display that is off is never the main one.
        let mut wants: Vec<Want> = outs.iter().map(as_is).collect();
        wants[0].on = false;
        wants[0].primary = true;
        settle(&mut wants, &outs);
        assert_eq!((wants[0].primary, wants[1].primary), (false, true));
    }

    #[test]
    fn a_kept_layout_comes_back_only_to_the_same_monitors() {
        let outs = [out("A", 0, 1920, 1080, true), out("B", 1920, 2560, 1440, false)];
        let mut kept = kept_now(&outs);
        // Kept with B at 1280 by 720 and A switched off.
        kept[1].width = 1280;
        kept[1].height = 720;
        kept[0].on = false;
        assert!(differs(&kept, &kept_now(&outs)));
        let wants = kept_wants(&kept, &outs).unwrap();
        assert!(!wants[0].on);
        assert_eq!(wants[1].mode.as_deref(), Some("1280x720"));
        assert!(!differs(&kept_now(&outs), &kept_now(&outs)));
        // A different set of monitors: nothing is put back.
        assert!(kept_wants(&kept, &outs[..1]).is_none());
        let mut other = kept.clone();
        other[1].id = "someone-else".into();
        assert!(kept_wants(&other, &outs).is_none());
    }

    #[test]
    fn a_mode_is_found_for_an_area() {
        let o = out("A", 0, 1920, 1080, true);
        assert!(mode_for_area(&o, 1920, 1080).is_none()); // already that size
        assert_eq!(mode_for_area(&o, 1280, 720).unwrap().id, "1280x720");
        assert!(mode_for_area(&o, 1234, 567).is_none());
        let turned = Output { rotation: 90, width: 1080, height: 1920, ..o };
        assert_eq!(mode_for_area(&turned, 720, 1280).unwrap().id, "1280x720");
    }
}
