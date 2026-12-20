//! Sound output on Linux, through `pactl`. That is PulseAudio's own tool, and PipeWire
//! answers it too (through pipewire-pulse), so one way covers nearly every desktop.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use super::{AudioDevice, Level};
use crate::parse;
use crate::run::{explain, run};
use std::time::Duration;

fn pactl(args: &[&str]) -> Result<String, String> {
    let args: Vec<String> = args.iter().map(|a| a.to_string()).collect();
    run("pactl", &args, Duration::from_secs(5)).map_err(|f| explain("pactl", "choose where sound comes out", f))
}

/// Playback devices the sound system knows about.
pub fn devices() -> Result<Vec<AudioDevice>, String> {
    let sinks = parse::pactl_sinks(&pactl(&["list", "sinks"])?);
    let default = parse::pactl_default(&pactl(&["info"])?);
    Ok(sinks.into_iter().map(|(id, name)| AudioDevice { default: Some(&id) == default.as_ref(), name: if name.is_empty() { id.clone() } else { name }, id }).collect())
}

/// Make a playback device the default, and move whatever is playing over to it.
pub fn set_default(id: &str) -> Result<(), String> {
    pactl(&["set-default-sink", id])?;
    // PipeWire moves sound that is already playing by itself. Plain PulseAudio leaves it where
    // it was, so each stream is moved by hand. Failing to move one is not worth an error.
    for stream in parse::pactl_playing(&pactl(&["list", "short", "sink-inputs"]).unwrap_or_default()) {
        let _ = pactl(&["move-sink-input", &stream, id]);
    }
    Ok(())
}

/// How loud a device is set. `pactl get-sink-volume` prints a percentage for each channel;
/// the first one is taken.
pub fn level(id: &str) -> Result<Level, String> {
    let text = pactl(&["get-sink-volume", id])?;
    let percent = text.split('%').next().and_then(|before| before.split_whitespace().last()).and_then(|n| n.parse::<f32>().ok()).ok_or("The sound system did not say how loud that device is")?;
    let muted = pactl(&["get-sink-mute", id]).map(|m| m.contains("yes")).unwrap_or(false);
    Ok(Level { volume: (percent / 100.0).clamp(0.0, 1.0), muted })
}

pub fn set_volume(id: &str, volume: f32) -> Result<(), String> {
    let percent = format!("{}%", (volume.clamp(0.0, 1.0) * 100.0).round() as u32);
    pactl(&["set-sink-volume", id, &percent]).map(|_| ())
}

pub fn set_muted(id: &str, muted: bool) -> Result<(), String> {
    pactl(&["set-sink-mute", id, if muted { "1" } else { "0" }]).map(|_| ())
}
