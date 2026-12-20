# winget

Three manifest files that describe one version of Glance to the Windows Package Manager.
Not submitted yet.

## How to use

1. Publish the GitHub release.
2. Replace `OWNER`, `VERSION`, `SHA256_OF_SETUP_EXE` and `RELEASE_DATE` in all three files.
   The SHA256 is of `Glance_VERSION_x64-setup.exe`.
3. Rename the files, replacing `OWNER` in each file name.
4. Check them: `winget validate --manifest .` then try an install with
   `winget install --manifest .` (this needs local manifests turned on once:
   `winget settings --enable LocalManifestFiles`, in an admin terminal).
5. Fork `microsoft/winget-pkgs`, put the three files in
   `manifests/o/OWNER/GlanceDisplays/VERSION/` (the first folder is the first letter of `OWNER`, lower case),
   and open a pull request.

For later versions, `wingetcreate update OWNER.GlanceDisplays --version VERSION --urls <installer url> --submit`
does all of this in one go.

## Things to know

- The package identifier `OWNER.GlanceDisplays` has to be unique. Search winget for "Glance" first.
- The reviewers' checks run the installer on a clean machine. An unsigned installer is accepted,
  but it can be held up by SmartScreen or antivirus checks. Signing the installer avoids that.
- The manifest points at the per-user installer, so `winget install` needs no admin rights.
