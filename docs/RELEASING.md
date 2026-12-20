# Releasing Glance

How to cut a release, what the automation does, and what is still to set up.

Where things stand today:

- The repository is at `lmcdonald18/glance-displays`. Both workflows have run and passed. The
  first release built was 0.2.0.
- Each release also carries the Stream Deck plugin, packed by the release workflow.
- Nothing is signed. The installers work, but Windows and macOS warn people before running them.
  The section on signing below says what each system shows and what it takes to fix.
- Glance tells people when a newer version exists and opens the release page. It does not
  download or install anything itself. The last section says how to change that later.

## Before the first release

1. Put the repository on GitHub.
2. Open `ui/src-tauri/src/update.rs` and fill in `REPO` with the owner and name, for example:

   ```rust
   const REPO: &str = "lmcdonald18/glance-displays";
   ```

   While `REPO` is empty, Glance never asks GitHub anything and the "Check for new versions"
   setting does nothing. This one line turns the check on.
3. Add a licence file if there is not one yet. The packaging templates need its name.
4. Push to `main` and look at the CI run. The Windows job must pass. The macOS and Linux jobs
   are allowed to fail for now. They show a warning instead of failing the run. Once one of them
   passes, remove its `experimental: true` line in `.github/workflows/ci.yml` so it counts.

## Cutting a release

1. Pick the version number, for example `0.2.0`. Use three numbers. The Windows MSI installer
   does not accept anything else.
2. Change the version in these three places so they all say the same:

   | File | Line |
   | --- | --- |
   | `ui/src-tauri/tauri.conf.json` | `"version": "0.2.0"` |
   | `ui/src-tauri/Cargo.toml` | `version = "0.2.0"` |
   | `ui/package.json` | `"version": "0.2.0"` |

   The one in `tauri.conf.json` is the one that matters: it names the installers and it is what
   the update check compares against. The other two are kept the same to avoid confusion.
   `core/Cargo.toml` has its own version and does not need to follow.
3. Run `build.cmd check -p glance` so `Cargo.lock` picks up the new number.
4. Commit, then tag and push:

   ```
   git commit -am "Glance 0.2.0"
   git tag v0.2.0
   git push origin main v0.2.0
   ```

5. Wait for the Release workflow (about 15 to 25 minutes). Then open the repository's Releases
   page. There is a draft called "Glance 0.2.0" with the installers attached and notes made
   from the commits and pull requests since the last release.
6. Download the installer for your own system and try it. Edit the notes so they say what
   changed in plain words.
7. Press Publish. From then on, copies of Glance with "Check for new versions" on will tell
   their users within a day.

If the workflow fails, fix the problem, then move the tag and push it again
(`git tag -f v0.2.0` and `git push -f origin v0.2.0`). The draft is reused. Only do this while
the release is still a draft.

## What the workflows do

### `ci.yml`, on every push to main and every pull request

- Front end: `npm ci`, `npx tsc --noEmit`, `npx vite build`.
- Rust: `cargo check` and `cargo test` for the whole workspace on Windows, macOS and Linux.
  Only Windows can fail the run for now, as described above.

### `release.yml`, on a tag that starts with v

1. Checks the tag matches the version in `tauri.conf.json`, and stops if not.
2. Creates the draft release with generated notes.
3. On Windows, macOS and Linux at the same time: builds Glance and its installers with the
   official `tauri-apps/tauri-action`, and attaches them to the draft.

| System | Files | Notes |
| --- | --- | --- |
| Windows | `Glance_0.2.0_x64-setup.exe` | Installs for the current user. No admin needed. Fetches Microsoft's WebView2 if the PC lacks it |
| Windows | `Glance_0.2.0_x64_en-US.msi` | Installs for all users. Needs admin. For people who deploy with MSI |
| macOS | `Glance_0.2.0_universal.dmg` | One app for Apple silicon and Intel. macOS 10.15 or later |
| Linux | `Glance_0.2.0_amd64.deb` | Debian, Ubuntu, Mint |
| Linux | `Glance-0.2.0-1.x86_64.rpm` | Fedora, openSUSE |
| Linux | `Glance_0.2.0_amd64.AppImage` | Any distribution. Nothing to install |

The Linux packages say what they need. The build tool adds the web view (WebKitGTK 4.1), GTK 3
and the tray library (libayatana-appindicator) as requirements by itself. `tauri.conf.json` adds
the tools Glance runs as recommendations: one of xrandr, wlr-randr or kscreen-doctor for
layouts, ddcutil for monitor inputs, and pactl for sound. An AppImage cannot declare any of
this, so its users install those tools themselves.

### Installers and local builds

Installers are switched off in `tauri.conf.json` (`"active": false`), so `dev.cmd build` does
what it always did: it builds `target\release\glance.exe` and nothing more. The release
workflow switches them on by passing a second config file. To build an installer on your own PC:

```
dev.cmd build --config src-tauri/tauri.bundle.conf.json --bundles nsis
```

The result is in `target\release\bundle\nsis\`. The first time, the build tool downloads NSIS
(a few megabytes) to `%LOCALAPPDATA%\tauri`. Quit Glance first if you are running it from
`target\release`, because the build replaces that file.

## Signing, and what people see without it

### Windows

Without signing, a downloaded installer gets a blue "Windows protected your PC" box from
SmartScreen. People have to click "More info" and then "Run anyway". PCs with Smart App Control
turned on refuse it outright. Some antivirus tools are also more suspicious of unsigned installers.

To fix it you need a code signing certificate. Two things to know before buying one:

- A certificate does not make the warning go away on day one. SmartScreen trusts a publisher
  once enough people have run its files. That holds for the dearer "EV" certificates too since 2024.
  Signing every release with the same certificate is what builds that trust.
- Certificates sold now keep their key on a hardware token or in a cloud service. They cannot be
  exported to a file, so the simplest route in a workflow is a cloud signing service. Microsoft's
  own is Azure Artifact Signing (it used to be called Trusted Signing), which costs under ten pounds a month.

The workflow has an optional step for a certificate file. It runs only when these secrets exist:

| Secret | What it is |
| --- | --- |
| `WINDOWS_CERTIFICATE` | The `.pfx` file, base64 encoded |
| `WINDOWS_CERTIFICATE_PASSWORD` | Its password |

For a cloud service, set `bundle.windows.signCommand` in `tauri.conf.json` instead, as the
[Tauri guide to Windows signing](https://v2.tauri.app/distribute/sign/windows/) describes, and
add that service's secrets to the build step.

### macOS

The workflow gives the app an "ad-hoc" signature (`"signingIdentity": "-"`). Apple silicon Macs
will not run an app with no signature at all, and this is the kind that needs no account. It
does not satisfy Gatekeeper. When someone opens a downloaded copy, macOS says it could not
verify the app and offers no button to open it. They have to go to System Settings, Privacy &
Security, scroll down and click "Open Anyway", then confirm. This is needed once per version.

To fix it you need an Apple Developer Program membership (about 79 pounds a year), a
"Developer ID Application" certificate, and notarisation, which is Apple scanning each build.
The workflow does all of it when these secrets exist:

| Secret | What it is |
| --- | --- |
| `APPLE_CERTIFICATE` | The Developer ID Application certificate exported as `.p12`, base64 encoded |
| `APPLE_CERTIFICATE_PASSWORD` | The password set when exporting it |
| `KEYCHAIN_PASSWORD` | Any long random text. Used only inside the build machine |
| `APPLE_SIGNING_IDENTITY` | The certificate's name, for example `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | The Apple account's email address |
| `APPLE_PASSWORD` | An app-specific password made at account.apple.com. Not the account's own password |
| `APPLE_TEAM_ID` | The ten-character team id |

The identity in the secret takes the place of the ad-hoc one in `tauri.conf.json`. Check this
on the first signed run: the build log names the identity it signs with. The
[Tauri guide to macOS signing](https://v2.tauri.app/distribute/sign/macos/) has the details.

### Linux

Nothing warns on Linux. The `.deb` and `.rpm` are not signed. That only matters if you later
host them in a package repository of your own, which needs a GPG key.

## Other ways to install

`packaging/` has templates for winget, Scoop, Homebrew and the AUR, with a README in each folder.
None are published. They all need a public release to point at first.

## Moving to real self-updating later

Today's notice is deliberately simple: one question to GitHub, then a link. Tauri's updater
plugin can download and install the new version from inside the app instead. It needs its own
signing key, separate from the Windows and Apple ones, so that Glance only ever installs
updates that came from you. Do not turn it on without that key.

The steps:

1. Make the key pair on your own PC, with a password:

   ```
   cd ui
   npx tauri signer generate -w %USERPROFILE%\.tauri\glance.key
   ```

   This writes the private key to that file and prints the public key. Keep the private key
   and its password somewhere safe, such as a password manager. If you lose them, copies of
   Glance already installed can never be updated this way again. People would have to install
   the next version by hand.
2. Add two repository secrets on GitHub: `TAURI_SIGNING_PRIVATE_KEY` (the contents of the key
   file) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. The release workflow already passes them to
   the build when they exist.
3. In `ui/src-tauri/tauri.conf.json`, tell the build to make update files, and tell the app
   where to look and which key to trust:

   ```json
   "bundle": {
     "createUpdaterArtifacts": true
   },
   "plugins": {
     "updater": {
       "pubkey": "THE PUBLIC KEY TEXT FROM STEP 1",
       "endpoints": ["https://github.com/lmcdonald18/glance-displays/releases/latest/download/latest.json"]
     }
   }
   ```

   Put `createUpdaterArtifacts` next to the other `bundle` settings. The workflow's build step
   uploads `latest.json` and the `.sig` signature files to the release by itself once this is on.
   From then on a build with installers fails unless the private key is present, which is
   another reason installers stay off for local builds.
4. Add the plugin: `tauri-plugin-updater` in `ui/src-tauri/Cargo.toml`, `@tauri-apps/plugin-updater`
   and `@tauri-apps/plugin-process` in `ui/package.json`, `.plugin(tauri_plugin_updater::Builder::new().build())`
   in `main.rs`, and `"updater:default"` in `ui/src-tauri/capabilities/default.json`.
5. In `ui/src/App.tsx`, replace the call to `check_update` with the plugin's `check()`, and make
   the "See what's new" button offer to install: `downloadAndInstall()` followed by `relaunch()`.
   Keep it something the user chooses. Glance changes screen layouts, so restarting it in the
   middle of someone's work is not a nice surprise.
6. Release as usual. Publish the release, not just the draft: `latest.json` is only reachable
   at the address above once the release is public.

Things to know before you start:

- Updates work for the Windows installers, the macOS app and the Linux AppImage. A `.deb` or
  `.rpm` install cannot update itself. Keep today's notice for those.
- People who installed through winget, Scoop, Homebrew or the AUR should update through those.
  The in-app notice still helps them know there is something to fetch.
- Sign the Windows and macOS builds first if you can. An update that installs itself and then
  trips SmartScreen or Gatekeeper is worse than a link to a download page.
- The [Tauri updater guide](https://v2.tauri.app/plugin/updater/) is the reference. Check it
  when you do this, because the details change between versions.

## Placeholders and secrets in one place

| What | Where | Needed for |
| --- | --- | --- |
| `REPO` | `ui/src-tauri/src/update.rs` | The update notice. Empty means off |
| `OWNER`, `VERSION`, `SHA256_OF_...`, `RELEASE_DATE`, `MIT` | `packaging/` | Submitting to winget, Scoop, Homebrew, AUR |
| `WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD` | GitHub secrets | Optional. Signed Windows installers |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `KEYCHAIN_PASSWORD`, `APPLE_SIGNING_IDENTITY` | GitHub secrets | Optional. Signed macOS app |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | GitHub secrets | Optional. Notarised macOS app |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | GitHub secrets | Optional. Self-updating, later |

The release workflow needs no secrets to run. It uses the token GitHub gives every workflow.
