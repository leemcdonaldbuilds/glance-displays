# Arch User Repository

A PKGBUILD that installs the release's `.deb` contents on Arch Linux. It builds nothing from
source, which is what the `-bin` ending means. Not published yet.

## How to use

1. Publish the GitHub release.
2. In `PKGBUILD`, replace `OWNER`, `VERSION` and `SHA256_OF_DEB` (the SHA256 of
   `Glance_VERSION_amd64.deb`), and fill in the maintainer line and the licence.
3. On an Arch system, in this folder: `makepkg -si` to build and install it, then start Glance
   and check the tray icon appears. `namcap PKGBUILD` points out common mistakes.
4. Make an AUR account, add your SSH key, then:

   ```
   git clone ssh://aur@aur.archlinux.org/glance-displays-bin.git
   cp PKGBUILD glance-displays-bin/
   cd glance-displays-bin
   makepkg --printsrcinfo > .SRCINFO
   git add PKGBUILD .SRCINFO
   git commit -m "Initial upload: VERSION"
   git push
   ```

5. People then install with an AUR helper, for example `yay -S glance-displays-bin`.

For each new release, change `pkgver` and the checksum, set `pkgrel` back to 1, write
`.SRCINFO` again and push.

## Things to know

- The package is called `glance-displays-bin` because the AUR already has unrelated packages
  named after "glance". Search the AUR before you upload, and change the name if you prefer another.
- `depends` lists what Glance cannot start without. `optdepends` lists the tools Glance runs
  to read and change displays. Which of them a person needs depends on their desktop.
- Reading and changing monitor inputs goes through `ddcutil`, which needs the `i2c-dev` kernel
  module loaded and the user allowed to use the i2c devices (the `i2c` group).
- The Linux display code is new. Do not upload until someone has run Glance on a real Arch desktop.
