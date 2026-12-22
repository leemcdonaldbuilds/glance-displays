//! Looks for a newer release of Glance on GitHub and tells the window about it.
//! Nothing is downloaded or installed here: the user is shown the release page and decides.
//! That keeps this safe while releases are unsigned. docs/RELEASING.md says how to move to
//! real self-updating once a signing key exists.

use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::AppHandle;

/// The GitHub repository releases are published in, as "owner/name".
/// Empty until the project is on GitHub. While it is empty no request is ever made.
const REPO: &str = "lmcdonald18/glance-displays";

/// A release newer than the one running.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct UpdateInfo {
    /// Without a leading "v", for example "0.2.0".
    version: String,
    /// The release's page on GitHub.
    url: String,
    /// When it was published, as GitHub writes it (2026-12-20T10:00:00Z).
    published: Option<String>,
}

/// The few fields we read from GitHub's answer. Everything else is ignored.
#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    published_at: Option<String>,
}

/// Work out from GitHub's answer whether it describes a release newer than `current`.
fn newer(current: &semver::Version, repo: &str, body: &str) -> Result<Option<UpdateInfo>, String> {
    let release: Release = serde_json::from_str(body).map_err(|e| format!("GitHub's answer made no sense: {e}"))?;
    if release.draft || release.prerelease {
        return Ok(None);
    }
    let tag = release.tag_name.trim();
    // A tag that is not a version number (say "nightly") is not something to offer.
    let Ok(version) = semver::Version::parse(tag.trim_start_matches(['v', 'V'])) else { return Ok(None) };
    // 0.2.0-beta.1 not marked as a prerelease on GitHub is still not for everyone.
    if !version.pre.is_empty() || version <= *current {
        return Ok(None);
    }
    // The address is built here instead of taken from the answer, so the window is only ever
    // handed a page of our own repository. A tag that parsed as a version has no odd characters.
    Ok(Some(UpdateInfo { version: version.to_string(), url: format!("https://github.com/{repo}/releases/tag/{tag}"), published: release.published_at }))
}

/// Fetch GitHub's description of a repository's latest release. None when it has none yet.
/// The request carries no cookies, no identifiers and nothing about this PC.
fn fetch(repo: &str) -> Result<Option<String>, String> {
    // The encryption is handed over here because ureq's own default (aws-lc) needs cmake and NASM
    // to build. ring is marked deprecated only for lacking post-quantum key exchange.
    #[allow(deprecated)]
    let crypto = rustls::crypto::ring::default_provider();
    let tls = ureq::tls::TlsConfig::builder().unversioned_rustls_crypto_provider(std::sync::Arc::new(crypto)).build();
    // A short timeout: this runs in the background and nobody is waiting for it.
    let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(8))).tls_config(tls).build().into();
    let answer = agent
        .get(&format!("https://api.github.com/repos/{repo}/releases/latest"))
        .header("User-Agent", "glance-update-check")
        .header("Accept", "application/vnd.github+json")
        .call();
    match answer {
        Ok(mut a) => a.body_mut().read_to_string().map(Some).map_err(|e| e.to_string()),
        // GitHub says 404 when a repository has no published release yet. That is not an error.
        Err(ureq::Error::StatusCode(404)) => Ok(None),
        Err(e) => Err(plain(&e)),
    }
}

/// Why the check failed, in words that fit under "Could not check for a new version".
fn plain(e: &ureq::Error) -> String {
    match e {
        // GitHub allows each home a number of these questions an hour, shared by everything in it.
        ureq::Error::StatusCode(403 | 429) => "GitHub has had too many requests from this network and wants a break".into(),
        ureq::Error::StatusCode(n) => format!("GitHub answered with an error ({n})"),
        ureq::Error::Timeout(_) => "GitHub did not answer in time".into(),
        ureq::Error::HostNotFound | ureq::Error::ConnectionFailed | ureq::Error::Io(_) => "GitHub can't be reached from this computer right now".into(),
        other => format!("GitHub can't be reached ({other})"),
    }
}

/// Ask GitHub for the latest release. Returns it only when it is newer than this copy of Glance.
#[tauri::command(async)]
pub fn check_update(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    if REPO.is_empty() {
        return Ok(None);
    }
    let found = fetch(REPO).and_then(|body| match body {
        Some(body) => newer(&app.package_info().version, REPO, &body),
        None => Ok(None),
    });
    // A check that fails says nothing on screen unless it was asked for by hand, so leave a trace.
    if let Err(why) = &found {
        crate::log(&app, &format!("check for a new version failed: {why}"));
    }
    found
}

/// Open a release page in the user's browser. Only pages of our own repository's releases are
/// opened, so the window cannot be used to open anything else.
/// Whether this copy can replace itself. Only a copy that came from one of our own
/// installers can: one put there by Scoop, apt, dnf or a build from source is left to
/// whatever installed it, and Glance only says a new version exists.
#[tauri::command]
pub fn can_self_update() -> bool {
    use tauri::utils::{config::BundleType, platform::bundle_type};
    let exe = std::env::current_exe().map(|p| p.to_string_lossy().to_lowercase()).unwrap_or_default();
    if exe.contains("\\scoop\\") || exe.contains("\\target\\") || exe.contains("/target/") || exe.contains("/homebrew/") || exe.contains("/caskroom/") {
        return false;
    }
    match bundle_type() {
        Some(BundleType::Nsis | BundleType::Msi) => true,
        Some(BundleType::AppImage) => std::env::var_os("APPIMAGE").is_some(),
        Some(BundleType::App) => exe.contains(".app/contents/macos/"),
        _ => false,
    }
}

/// Download the newest release, check it carries our signature, install it and start again.
/// The window hears "update-progress" with a whole number of per cent while it downloads.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    use tauri::Emitter;
    use tauri_plugin_updater::UpdaterExt;
    if !can_self_update() {
        return Err("This copy of Glance was not installed by its own installer, so update it the way you installed it".into());
    }
    let plain = |e: tauri_plugin_updater::Error| format!("The update could not be installed: {e}");
    let found = app.updater().map_err(plain)?.check().await.map_err(plain)?;
    let Some(update) = found else { return Err("Glance is already up to date".into()) };
    let mut got: u64 = 0;
    let mut last = 0u64;
    let window = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                got += chunk as u64;
                let pct = total.map(|t| got * 100 / t.max(1)).unwrap_or(0).min(100);
                if pct != last {
                    last = pct;
                    let _ = window.emit("update-progress", pct);
                }
            },
            || {},
        )
        .await
        .map_err(plain)?;
    // On Windows the installer has already taken over by now. Elsewhere the new files are in place.
    app.restart();
}

#[tauri::command(async)]
pub fn open_release(url: String) -> Result<(), String> {
    let ours = format!("https://github.com/{REPO}/releases/");
    let plain = url.chars().all(|c| c.is_ascii_alphanumeric() || "/:.-+_".contains(c));
    if REPO.is_empty() || !plain || !url.starts_with(&ours) {
        return Err("That is not a Glance release page".into());
    }
    open::that_detached(&url).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(current: &str, body: &str) -> Option<UpdateInfo> {
        newer(&semver::Version::parse(current).unwrap(), "someone/glance", body).unwrap()
    }

    #[test]
    fn offers_a_newer_release() {
        let got = check("0.1.0", r#"{"tag_name":"v0.2.0","draft":false,"prerelease":false,"published_at":"2026-12-20T10:00:00Z","html_url":"https://example.com/ignored"}"#).unwrap();
        assert_eq!(got.version, "0.2.0");
        assert_eq!(got.url, "https://github.com/someone/glance/releases/tag/v0.2.0");
        assert_eq!(got.published.as_deref(), Some("2026-12-20T10:00:00Z"));
    }

    #[test]
    fn compares_numbers_not_text() {
        assert!(check("0.9.0", r#"{"tag_name":"0.10.0"}"#).is_some());
        assert!(check("0.10.0", r#"{"tag_name":"v0.9.0"}"#).is_none());
    }

    #[test]
    fn says_nothing_about_the_same_or_older() {
        assert!(check("0.2.0", r#"{"tag_name":"v0.2.0"}"#).is_none());
        assert!(check("0.2.1", r#"{"tag_name":"v0.2.0"}"#).is_none());
    }

    #[test]
    fn skips_drafts_prereleases_and_odd_tags() {
        assert!(check("0.1.0", r#"{"tag_name":"v0.2.0","draft":true}"#).is_none());
        assert!(check("0.1.0", r#"{"tag_name":"v0.2.0","prerelease":true}"#).is_none());
        assert!(check("0.1.0", r#"{"tag_name":"v0.2.0-beta.1"}"#).is_none());
        assert!(check("0.1.0", r#"{"tag_name":"nightly"}"#).is_none());
    }

    #[test]
    fn says_plainly_why_it_failed() {
        assert_eq!(plain(&ureq::Error::StatusCode(403)), "GitHub has had too many requests from this network and wants a break");
        assert_eq!(plain(&ureq::Error::StatusCode(502)), "GitHub answered with an error (502)");
        assert_eq!(plain(&ureq::Error::HostNotFound), "GitHub can't be reached from this computer right now");
    }

    #[test]
    fn a_broken_answer_is_an_error() {
        assert!(newer(&semver::Version::new(0, 1, 0), "someone/glance", "<html>").is_err());
    }

    /// Talks to the real GitHub, so it only runs when asked: `cargo test -p glance -- --ignored`.
    #[test]
    #[ignore]
    fn reads_a_real_release() {
        let body = fetch("tauri-apps/tauri").unwrap().expect("that repository has releases");
        assert!(body.contains("\"tag_name\""));
        assert_eq!(fetch("tauri-apps/no-such-repository-here").unwrap(), None);
    }

    #[test]
    fn only_opens_our_own_release_pages() {
        // REPO is empty in the source, so every address is refused. This also holds once it is filled in.
        assert!(open_release("https://example.com/".into()).is_err());
        assert!(open_release("file:///C:/Windows/System32/calc.exe".into()).is_err());
    }
}
