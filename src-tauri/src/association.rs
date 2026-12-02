//! Optional, per-user (HKCU) "Open with mditor" registration for .md files.
//! Windows 11 does not let programs set the default app; the user confirms that in Settings.

use serde::Serialize;

pub const PROG_ID: &str = "mditor.md";
pub const EXTENSIONS: &[&str] = &[".md", ".markdown"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AssociationStatus {
    /// Registered for this exe.
    Registered,
    /// Registered, but for an exe at another location (the portable folder moved).
    Stale,
    None,
}

pub fn open_command(exe: &str) -> String {
    format!("\"{exe}\" \"%1\"")
}

pub fn status_from_command(registered: Option<&str>, exe: &str) -> AssociationStatus {
    match registered {
        None => AssociationStatus::None,
        Some(cmd) if cmd.eq_ignore_ascii_case(&open_command(exe)) => AssociationStatus::Registered,
        Some(_) => AssociationStatus::Stale,
    }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    fn classes() -> std::io::Result<RegKey> {
        RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags("Software\\Classes", winreg::enums::KEY_ALL_ACCESS)
    }

    pub fn status(exe: &str) -> AssociationStatus {
        let cmd: Option<String> = classes()
            .and_then(|c| c.open_subkey(format!("{PROG_ID}\\shell\\open\\command")))
            .and_then(|k| k.get_value(""))
            .ok();
        status_from_command(cmd.as_deref(), exe)
    }

    pub fn register(exe: &str) -> std::io::Result<()> {
        let classes = classes()?;
        let (prog, _) = classes.create_subkey(PROG_ID)?;
        prog.set_value("", &"Markdown 문서 (mditor)")?;
        let (icon, _) = prog.create_subkey("DefaultIcon")?;
        icon.set_value("", &format!("\"{exe}\",0"))?;
        let (cmd, _) = prog.create_subkey("shell\\open\\command")?;
        cmd.set_value("", &open_command(exe))?;
        for ext in EXTENSIONS {
            let (list, _) = classes.create_subkey(format!("{ext}\\OpenWithProgids"))?;
            list.set_value(PROG_ID, &"")?;
        }
        notify_shell();
        Ok(())
    }

    pub fn unregister() -> std::io::Result<()> {
        let classes = classes()?;
        let _ = classes.delete_subkey_all(PROG_ID);
        for ext in EXTENSIONS {
            if let Ok(list) = classes.open_subkey_with_flags(format!("{ext}\\OpenWithProgids"), winreg::enums::KEY_ALL_ACCESS) {
                let _ = list.delete_value(PROG_ID);
            }
        }
        notify_shell();
        Ok(())
    }

    fn notify_shell() {
        use windows_sys::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
        // SAFETY: documented call with null item pointers for SHCNE_ASSOCCHANGED.
        unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED as i32, SHCNF_IDLIST, std::ptr::null(), std::ptr::null()) };
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;
    pub fn status(_exe: &str) -> AssociationStatus {
        AssociationStatus::None
    }
    pub fn register(_exe: &str) -> std::io::Result<()> {
        Err(std::io::Error::other("Windows 전용 기능입니다"))
    }
    pub fn unregister() -> std::io::Result<()> {
        Ok(())
    }
}

pub use imp::{register, status, unregister};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_compares_command_case_insensitively() {
        let exe = "D:\\Tools\\mditor.exe";
        assert_eq!(status_from_command(None, exe), AssociationStatus::None);
        assert_eq!(status_from_command(Some("\"d:\\tools\\MDITOR.exe\" \"%1\""), exe), AssociationStatus::Registered);
        assert_eq!(status_from_command(Some("\"E:\\old\\mditor.exe\" \"%1\""), exe), AssociationStatus::Stale);
    }
}
