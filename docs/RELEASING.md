# Releasing Glance

How to cut a release, what the automation does, and what is still to set up.

Where things stand today:

- The repository is at `leemcdonaldbuilds/glance-displays`. Both workflows have run and passed. The
  first release built was 0.2.0.
- Each release also carries the Stream Deck plugin, packed by the release workflow.
- Nothing is signed. The installers work, but Windows and macOS warn people before running them.
  The section on signing below says what each system shows and what it takes to fix.
- Glance tells people when a newer version exists and can install it. The last section says how.

## Before the first release

1. Put the repository on GitHub.
2. Open `ui/src-tauri/src/update.rs` and fill in `REPO` with the owner and name, for example:

   ```rust
   const REPO: &str = "leemcdonaldbuilds/glance-displays";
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
8. Point the website's download buttons at the new files. In `netlify.toml`, change the version in
   the five `/download/` addresses (it appears twice in each) and push. Do this after publishing,
   because the files cannot be downloaded while the release is a draft.
9. Add the version to the What's new page. Put an entry at the top of `RELEASES` in
   `tools/site/pages.py`, and change the two `Latest release` rows for Glance in the same file.
   Then run `python tools/site/build.py` and push it with step 8.

If one job never starts, GitHub had no machine free for it. The job shows as cancelled after
about 15 minutes with no steps run, and the others finish as normal. This happened to the macOS
job three times in a row on 22 December 2026. Nothing is wrong with the build. Open the run in the
Actions tab and press "Re-run failed jobs", then or later. That runs only the missing job and
keeps the files the others attached. Do not publish until every system's files are there: a
release with no macOS files tells Macs an update exists that they then cannot install.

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

## Updates from inside the app

Glance can download and install a new version itself, from 0.2.1 onwards. The pieces:

- **A signing key of our own**, separate from any Windows or Apple certificate. The public half
  is in `ui/src-tauri/tauri.conf.json` under `plugins.updater.pubkey`. The private half and its
  password are the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. GitHub does not show a secret again, so keep a copy of
  both in a password manager. If they are lost, installed copies can never update themselves again and
  people have to install the next version by hand.
- **The release build** uses `ui/src-tauri/tauri.release.conf.json`, which makes a `.sig` file
  beside each installer and a `latest.json` that lists them. All of it is attached to the release.
- **The app** asks `https://github.com/leemcdonaldbuilds/glance-displays/releases/latest/download/latest.json`,
  downloads the file for its system, checks the signature against the public key and installs it.
  The code is in `ui/src-tauri/src/update.rs`.

Things to know:

- GitHub's "latest" skips pre-releases. A pre-release is never offered as an update. Publish a
  normal release when you want installed copies to move.
- Only copies from the Windows installers, the macOS disk image and the AppImage update
  themselves. Copies from a `.deb`, an `.rpm`, Scoop, Homebrew or a build from source only get
  the notice, and are told to update the way they were installed.
- 0.2.0 has no updater in it. People on 0.2.0 install the next version by hand, once.
- To build an installer locally without the key, use `--config src-tauri/tauri.bundle.conf.json`.
  With the release config the build stops if the key is not in the environment.
- This key proves an update came from this project. It does nothing about the Windows
  SmartScreen or macOS Gatekeeper warnings, which need the certificates described above.
