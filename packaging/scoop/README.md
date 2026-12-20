# Scoop

A manifest for a Scoop bucket. Not published yet.

## How to use

1. Publish the GitHub release.
2. Create a public repository for your bucket, for example `OWNER/scoop-bucket`, with a
   `bucket` folder in it.
3. Copy `glance-displays.json` to `bucket/glance-displays.json` in that repository. Replace `OWNER`, `VERSION`
   and `SHA256_OF_SETUP_EXE` (the SHA256 of `Glance_VERSION_x64-setup.exe`).
4. Try it before you push: `scoop install .\bucket\glance-displays.json`, start Glance from the Start
   menu, then `scoop uninstall glance`.
5. Push. People then install with:

   ```
   scoop bucket add OWNER https://github.com/OWNER/scoop-bucket
   scoop install glance-displays
   ```

## Things to know

- Scoop does not run the installer. It unpacks it and keeps the app in its own folder, so
  nothing is written to Program Files or the registry. The `pre_install` line removes the
  installer's leftovers from the unpacked files.
- A locally built installer does unpack this way with 7-Zip: it holds `glance.exe`,
  `uninstall.exe` and a `$PLUGINSDIR` folder. `scoop install` itself has not been tried yet.
  If it fails to unpack a real release, tell the release workflow to attach the plain `glance.exe` as well
  (`uploadPlainBinary: true` on the tauri-action step) and point `url` at that file instead.
- Glance needs the WebView2 runtime. Windows 11 has it. On Windows 10 it is nearly always
  there already, and if not, Microsoft's installer for it is a small download.
- `checkver` and `autoupdate` let the bucket's update script pick up new releases by itself.
- Settings stay in `%APPDATA%\app.glance.displays`, so they survive updates and uninstalls.
