#![windows_subsystem = "windows"]

use std::env;
use std::ffi::c_void;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[link(name = "user32")]
unsafe extern "system" {
    fn MessageBoxW(window: *mut c_void, text: *const u16, caption: *const u16, kind: u32) -> i32;
}

fn safe_version(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 80
        && value.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '+')
        })
}

fn read_version(path: &Path) -> Option<String> {
    let value = fs::read_to_string(path).ok()?.trim().to_owned();
    safe_version(&value).then_some(value)
}

fn versioned_executable(root: &Path, version: &str) -> PathBuf {
    root.join("versions").join(version).join("GusearchApp.exe")
}

fn find_app(launcher_dir: &Path) -> Option<PathBuf> {
    if let Some(local) = env::var_os("LOCALAPPDATA") {
        let local_root = PathBuf::from(local).join("Gusearch");
        if let Some(version) = read_version(&local_root.join("active-version.txt")) {
            let app = versioned_executable(&local_root, &version);
            if app.is_file() {
                return Some(app);
            }
        }
    }

    let initial = read_version(&launcher_dir.join("initial-version.txt"))?;
    let app = versioned_executable(launcher_dir, &initial);
    app.is_file().then_some(app)
}

fn show_error(message: &str) {
    let message: Vec<u16> = message.encode_utf16().chain(Some(0)).collect();
    let title: Vec<u16> = "Gusearch".encode_utf16().chain(Some(0)).collect();
    unsafe {
        MessageBoxW(std::ptr::null_mut(), message.as_ptr(), title.as_ptr(), 0x10);
    }
}

fn main() {
    let launcher = match env::current_exe() {
        Ok(path) => path,
        Err(_) => {
            show_error("Der Gusearch-Starter konnte seinen Speicherort nicht bestimmen.");
            return;
        }
    };
    let launcher_dir = match launcher.parent() {
        Some(path) => path,
        None => {
            show_error("Der Gusearch-Starter liegt nicht in einem gültigen Ordner.");
            return;
        }
    };
    let Some(app) = find_app(launcher_dir) else {
        show_error("Die Gusearch-Programmdateien fehlen. Bitte installiere Gusearch erneut.");
        return;
    };
    let mut command = Command::new(&app);
    command
        .args(env::args_os().skip(1))
        .current_dir(app.parent().unwrap_or(launcher_dir))
        .env("GUSEARCH_LAUNCHER", &launcher)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    if command.spawn().is_err() {
        show_error("Gusearch konnte nicht gestartet werden. Bitte installiere die aktuelle Version erneut.");
    }
}

#[cfg(test)]
mod tests {
    use super::{safe_version, versioned_executable};
    use std::path::Path;

    #[test]
    fn accepts_version_labels_but_rejects_path_components() {
        assert!(safe_version("1.2.3"));
        assert!(safe_version("1.2.3-beta.4"));
        assert!(!safe_version("../outside"));
        assert!(!safe_version("1/2/3"));
    }

    #[test]
    fn builds_a_version_scoped_executable_path() {
        assert_eq!(
            versioned_executable(Path::new("C:\\Gusearch"), "1.2.3"),
            Path::new("C:\\Gusearch\\versions\\1.2.3\\GusearchApp.exe"),
        );
    }
}
