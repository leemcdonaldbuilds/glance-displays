# Template. Replace OWNER, VERSION and SHA256_OF_DMG. See README.md in this folder.
cask "glance-displays" do
  version "VERSION"
  sha256 "SHA256_OF_DMG"

  url "https://github.com/leemcdonaldbuilds/glance-displays/releases/download/v#{version}/Glance_#{version}_universal.dmg"
  name "Glance"
  desc "Display scenes from the menu bar"
  homepage "https://github.com/leemcdonaldbuilds/glance-displays"

  livecheck do
    url :url
    strategy :github_latest
  end

  depends_on macos: ">= :catalina"

  app "Glance.app"

  zap trash: [
    "~/Library/Application Support/app.glance.displays",
    "~/Library/Caches/app.glance.displays",
    "~/Library/LaunchAgents/Glance.plist",
    "~/Library/WebKit/app.glance.displays",
  ]

  # Remove this once releases are signed with a Developer ID and notarised.
  caveats <<~EOS
    Glance is not yet signed with an Apple Developer ID. The first time you open it,
    macOS will refuse. Open System Settings, go to Privacy & Security, and choose
    "Open Anyway" next to the message about Glance.
  EOS
end
