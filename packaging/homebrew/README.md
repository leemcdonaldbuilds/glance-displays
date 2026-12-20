# Homebrew cask

A cask for a Homebrew tap. Not published yet.

## How to use

1. Publish the GitHub release.
2. Create a public repository named `homebrew-tap` under your account, with a `Casks` folder.
3. Copy `glance-displays.rb` to `Casks/glance-displays.rb` in that repository. Replace `OWNER`, `VERSION` and
   `SHA256_OF_DMG` (the SHA256 of `Glance_VERSION_universal.dmg`).
4. Check it: `brew audit --cask --new OWNER/tap/glance-displays` and `brew install --cask OWNER/tap/glance-displays`.
5. Push. People then install with:

   ```
   brew install --cask OWNER/tap/glance-displays
   ```

## Things to know

- Until Glance is signed with an Apple Developer ID and notarised, macOS refuses to open it
  after a Homebrew install, the same as after a download in a browser. The user has to allow
  it once in System Settings, under Privacy & Security, with "Open Anyway". The cask's
  `caveats` text tells them so. Remove the caveats once releases are notarised.
- Homebrew's own cask repository does not accept apps that fail that check, so use your own
  tap until then.
- Homebrew already has other software called "glance". In your own tap the name is yours, but
  people must type the full `OWNER/tap/glance-displays` to get this one.
- The paths under `zap` are where Glance keeps its settings. `brew uninstall --zap` removes them.
  Check them against a real Mac install before relying on them.
