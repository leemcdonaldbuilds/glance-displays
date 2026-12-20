# Packaging templates

Templates for the places people install apps from. None of these are published yet. Each one
needs a finished GitHub release to point at, so do them after the first release is public.

| Folder | For | Where it goes |
| --- | --- | --- |
| `winget/` | Windows, `winget install` | A pull request to `microsoft/winget-pkgs` |
| `scoop/` | Windows, `scoop install` | Your own bucket repository |
| `homebrew/` | macOS, `brew install --cask` | Your own tap repository |
| `aur/` | Arch Linux, `yay -S` | The Arch User Repository |
| `flatpak/` | Linux | Deferred. The note in the folder says why |

## Placeholders

Every template uses the same placeholders. Replace all of them before you submit anything.

| Placeholder | Replace with | Example |
| --- | --- | --- |
| `OWNER` | The GitHub user or organisation that owns the repository | `leesmith` |
| `VERSION` | The release version, without a leading v | `0.2.0` |
| `SHA256_OF_...` | The SHA256 of the named release file | 64 hex characters |
| `RELEASE_DATE` | The day the release was published | `2026-12-20` |

To get a file's SHA256:

- Windows: `Get-FileHash .\Glance_0.2.0_x64-setup.exe` in PowerShell
- macOS: `shasum -a 256 Glance_0.2.0_universal.dmg`
- Linux: `sha256sum Glance_0.2.0_amd64.deb`

## File names in a release

The release workflow attaches these files. The templates rely on the names.

| File | What it is |
| --- | --- |
| `Glance_VERSION_x64-setup.exe` | Windows installer. Installs for the current user, no admin needed |
| `Glance_VERSION_x64_en-US.msi` | Windows MSI. Installs for all users, needs admin |
| `Glance_VERSION_universal.dmg` | macOS disk image for Apple silicon and Intel |
| `Glance_VERSION_amd64.deb` | Debian, Ubuntu, Mint |
| `Glance-VERSION-1.x86_64.rpm` | Fedora, openSUSE |
| `Glance_VERSION_amd64.AppImage` | Any Linux |

Check the names against the first real release before you submit. They come from the build
tool and have not been confirmed by a real run of the workflow yet.

## The name

The app is called Glance. Other software uses that name too, including a well-known
self-hosted dashboard, so anywhere a name has to be unique it is `glance-displays`:

- Homebrew cask and Scoop manifest: `glance-displays`
- AUR: `glance-displays-bin`
- winget: `OWNER.GlanceDisplays`
- App identifier: `app.glance.displays`

Search each registry for the name before the first submission, in case it is taken there.
