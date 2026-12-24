# Contributing to Glance

Thanks for wanting to help. Glance is a small project and contributions are welcome, including your first one to any project.

## The short version

- Small pull requests are easier to review and merge than big ones.
- For a big change, open an issue first so we can agree on the shape before you write it.
- Say what you tested and on what hardware. Displays vary a lot.
- Be kind.

## Ways to help

- **Tell us how it behaves on your screens.** Glance has run on very few setups. A report that says "works on these two monitors over DisplayPort" is useful, and so is one that says it does not.
- **Fix a bug or a rough edge.** Typos and unclear wording count.
- **Test Linux or an Intel Mac.** Linux has only run in virtual machines, and the macOS version on one Mac with Apple silicon. [docs/TESTING.md](docs/TESTING.md) says what to check.
- **Try the Stream Deck plugin** on a physical Stream Deck, or help the TV standby check work with makes other than Sony.
- **Suggest a feature.** Describe your desk and what you were trying to do.

## Building and running

You need [Rust](https://rustup.rs), [Node.js](https://nodejs.org) and, on Windows, the Visual Studio C++ build tools.

```sh
cd ui
npm install
npm run dev            # the interface, on http://localhost:5273
```

In a second terminal:

```sh
cargo build -p glance  # builds target\debug\glance.exe, which loads the interface from the dev server
```

`npx tauri build` in `ui/` makes the standalone app at `target\release\glance.exe`. It is one file and needs no installer. Windows 11 already has the WebView2 runtime the window uses.

On Windows, settings are saved to `%APPDATA%\app.glance.displays\glance.json`, with a log next to it.

If Rust picks a Visual Studio linker you do not have installed, `build.cmd` and `dev.cmd` in the repository root run the same commands inside the Visual Studio 2019 build tools environment: `build.cmd build -p glance` and `dev.cmd build`.

### Working on the interface without touching your screens

Open `http://localhost:5273/?demo=home` in a browser. The real interface runs against a made-up desk and nothing happens to your displays. Other desks: `wfh`, `tv`, `stream`, `dock`. The top of `ui/src/demo.ts` lists the other address options, such as `&theme=light`, `&view=wiring` and `&popup=menu`.

### Checks

```sh
cd ui && npx tsc --noEmit   # must pass
cargo test                  # from the repository root
```

`glance-core` has read-only commands that are safe to run on any machine:

```sh
cargo run -p glance-core -- list       # what this PC can see, as JSON
cargo run -p glance-core -- ddc        # what each monitor reports over DDC/CI
cargo run -p glance-core -- check dell # would Windows accept a layout of the displays with "dell" in their name?
cargo run -p glance-core -- settings   # resolution, rotation and scale of each display in use
cargo run -p glance-core -- audio      # sound outputs
```

### Pictures

No picture in the documentation shows a real desktop. They come from the demo desks above, and [`docs/take-screenshots.sh`](docs/take-screenshots.sh) retakes them all.

The moving pictures are drawings. Each one is a small HTML scene in [`site/anim/`](site/anim/), and [`tools/anim/README.md`](tools/anim/README.md) says how to turn them into the GIFs. On Windows the icons come from Segoe Fluent Icons, which Windows provides. Elsewhere [`tools/icons/build-font.py`](tools/icons/build-font.py) builds a small font from Fluent UI System Icons.

## Where things live

| Path | What it is |
| --- | --- |
| `core/` | Reads displays, applies and restores layouts, sends DDC/CI commands, lists sound outputs. One implementation per platform behind the same small surface. |
| `ui/src-tauri/` | The app: tray icon, main window, the small windows by the tray, the phone remote (`remote.rs`), saving settings. |
| `ui/src/` | The interface, in React and TypeScript. `App.tsx` is the main window, `Stage.tsx` the map, `Wiring.tsx` the cables screen, `Popup.tsx` the small windows. |
| `ui/src/live.ts` | The join between the interface and the real displays. |
| `ui/src/demo.ts` | Made-up desks for screenshots and for working on the interface in a browser. |
| `packaging/` | Templates for package managers. None is published yet. |
| `docs/` | The long versions of the README ([features](docs/features.md), [HTTP API](docs/api.md), [platforms and testing](docs/platforms.md)), its pictures and the script that retakes them. |

The main window holds the state and stays loaded while hidden. The tray menu and the pop-ups are separate small windows that only draw what the main window tells them.

## Pull requests

- Keep each one to one thing.
- Say what you changed and why in plain words.
- Say what you tested, and on what: operating system, graphics card, monitor models and how they are connected. "Not tested on real screens" is an honest answer and better than silence.
- If you changed how something looks, add a picture. Use demo mode, not your real desktop, so nothing private ends up in the repository.
- Text in the interface is plain speech: say what the thing does. UK spelling.

Every pull request is read by a person before it is merged.

## AI-assisted contributions

You are welcome to use AI tools to help write code or text. The rule is the same as for code from anywhere else: you opened the pull request, so you have read it, you understand it, and you have run it. If a reviewer asks why a line is there, "the model wrote it" is not an answer.

Please do not send changes you have not tested, whoever or whatever wrote them.

## Reporting a bug

Use the bug report template. The most useful things to include are your operating system, graphics card, monitor models, how each one is connected, and the output of `glance-core list`. Remove anything you would not want public before you paste it.

## Conduct

Be kind and assume good intent. Everyone here is giving their own time. Rudeness, harassment and personal attacks are not welcome and will be removed.

## Licence

Glance is under the [MIT licence](LICENSE). By opening a pull request you agree that your contribution is too.
