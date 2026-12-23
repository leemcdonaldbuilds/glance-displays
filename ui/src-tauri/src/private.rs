//! Files that hold keys: the settings (linked computers' links, a TV's pass) and this computer's
//! own key. Only the person whose files they are may read them.

use std::path::Path;

/// Write a file that other accounts on this computer cannot read. On Windows the folder it sits
/// in, inside the person's own profile, already sees to that.
pub fn write(path: &Path, text: &str) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        use std::io::Write;
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
        let mut f = std::fs::OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(path)?;
        // One written by an older Glance keeps the access it was made with until it is told otherwise.
        f.set_permissions(std::fs::Permissions::from_mode(0o600))?;
        f.write_all(text.as_bytes())
    }
    #[cfg(not(unix))]
    std::fs::write(path, text)
}

#[cfg(all(test, unix))]
mod tests {
    #[test]
    fn only_the_owner_can_read_it() {
        use std::os::unix::fs::PermissionsExt;
        let f = std::env::temp_dir().join(format!("glance-private-{}", std::process::id()));
        std::fs::write(&f, "old").unwrap();
        std::fs::set_permissions(&f, std::fs::Permissions::from_mode(0o644)).unwrap();
        super::write(&f, "new").unwrap();
        assert_eq!(std::fs::metadata(&f).unwrap().permissions().mode() & 0o777, 0o600);
        assert_eq!(std::fs::read_to_string(&f).unwrap(), "new");
        std::fs::remove_file(&f).unwrap();
    }
}
