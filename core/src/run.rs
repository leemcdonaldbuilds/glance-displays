//! Running other programs. Every command Glance starts on Linux goes through `run`, so there
//! is one place that sets the time limit and one place to check how arguments are passed.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use std::io::Read;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

pub enum Failure {
    /// The program is not installed.
    Missing,
    /// It ran and said no. Holds what it printed as the reason.
    Refused(String),
    TimedOut,
}

/// Run a program and return what it printed.
///
/// Arguments are handed over one by one and never pass through a shell, so nothing in a
/// display or device name can be read as a command.
pub fn run(program: &str, args: &[String], limit: Duration) -> Result<String, Failure> {
    let mut cmd = Command::new(program);
    crate::host_env(&mut cmd);
    let mut child = cmd
        .args(args)
        // Ask for plain English output, which is what the readers in parse.rs expect.
        .env("LC_ALL", "C")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| if e.kind() == std::io::ErrorKind::NotFound { Failure::Missing } else { Failure::Refused(e.to_string()) })?;

    // Read both streams as they come. A program that fills one while nobody reads would hang.
    let drain = |mut stream: Box<dyn Read + Send>| {
        std::thread::spawn(move || {
            let mut bytes = Vec::new();
            let _ = stream.read_to_end(&mut bytes);
            String::from_utf8_lossy(&bytes).into_owned()
        })
    };
    let out = child.stdout.take().map(|s| drain(Box::new(s)));
    let err = child.stderr.take().map(|s| drain(Box::new(s)));

    let start = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if start.elapsed() < limit => std::thread::sleep(Duration::from_millis(15)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(Failure::TimedOut);
            }
        }
    };
    let text = |h: Option<std::thread::JoinHandle<String>>| h.and_then(|h| h.join().ok()).unwrap_or_default();
    let (out, err) = (text(out), text(err));
    if status.success() {
        Ok(out)
    } else {
        let said = if err.trim().is_empty() { out } else { err };
        Err(Failure::Refused(said.trim().lines().last().unwrap_or_default().to_string()))
    }
}

/// Turn a failure into words for the user. `need` says what the program is for, to finish the
/// sentence "Glance needs the <program> program to <need>".
pub fn explain(program: &str, need: &str, f: Failure) -> String {
    match f {
        Failure::Missing => format!("Glance needs the {program} program to {need}. Please install it and try again."),
        Failure::Refused(why) if why.is_empty() => format!("{program} could not do that"),
        Failure::Refused(why) => format!("{program} could not do that: {why}"),
        Failure::TimedOut => format!("{program} took too long to answer"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn a_missing_program_is_reported_as_missing() {
        let r = run("glance-no-such-program-here", &[], Duration::from_secs(2));
        assert!(matches!(r, Err(Failure::Missing)));
        let said = explain("xrandr", "change displays", Failure::Missing);
        assert_eq!(said, "Glance needs the xrandr program to change displays. Please install it and try again.");
    }

    #[test]
    fn output_is_returned_and_failure_noticed() {
        // The one program sure to exist wherever the tests run.
        let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".into());
        let out = run(&cargo, &args(&["--version"]), Duration::from_secs(30));
        assert!(matches!(&out, Ok(text) if text.starts_with("cargo ")));
        let bad = run(&cargo, &args(&["--no-such-flag-in-cargo"]), Duration::from_secs(30));
        assert!(matches!(bad, Err(Failure::Refused(why)) if !why.is_empty()));
    }
}
