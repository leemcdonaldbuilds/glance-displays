//! Sound output on Linux, through `pactl`. That is PulseAudio's own tool, and PipeWire
//! answers it too (through pipewire-pulse), so one way covers nearly every desktop.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use super::AudioDevice;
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
