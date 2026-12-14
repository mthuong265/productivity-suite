//! Linux `.desktop` application scanner and detached launcher.
//! Supports Ubuntu (GNOME / Snap), Linux Mint (Cinnamon / Flatpak), and Kubuntu (KDE Plasma).

use serde::Serialize;
use std::collections::HashSet;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::OnceLock;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct DesktopApp {
    pub id: String,
    pub name: String,
    pub exec: String,
    pub icon_name: String,
    pub keywords: Vec<String>,
    pub desktop_path: String,
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    out
}

fn detect_active_icon_themes() -> Vec<String> {
    let mut themes = Vec::new();

    // 1. GNOME / Ubuntu / Cinnamon gsettings
    if let Ok(out) = Command::new("gsettings")
        .args(["get", "org.gnome.desktop.interface", "icon-theme"])
        .output()
    {
        if out.status.success() {
            let name = String::from_utf8_lossy(&out.stdout)
                .trim()
                .trim_matches('\'')
                .trim_matches('"')
                .to_string();
            if !name.is_empty() {
                themes.push(name);
            }
        }
    }

    // 2. GTK3 settings.ini fallback
    if themes.is_empty() {
        if let Ok(home) = env::var("HOME") {
            let ini = PathBuf::from(home).join(".config/gtk-3.0/settings.ini");
            if let Ok(text) = fs::read_to_string(ini) {
                for line in text.lines() {
                    if let Some((k, v)) = line.split_once('=') {
                        if k.trim() == "gtk-icon-theme-name" {
                            let name = v.trim().trim_matches('"').to_string();
                            if !name.is_empty() {
                                themes.push(name);
                                break;
                            }
                        }
                    }
                }
            }
        }
    }

    // Expand Inherits= from index.theme (e.g. WhiteSur-dark -> WhiteSur -> Adwaita)
    let base_roots = icon_base_roots();
    let mut idx = 0;
    while idx < themes.len() && themes.len() < 8 {
        let cur = themes[idx].clone();
        for root in &base_roots {
            let index_file = root.join(&cur).join("index.theme");
            if let Ok(content) = fs::read_to_string(index_file) {
                for line in content.lines() {
                    if let Some(rest) = line.strip_prefix("Inherits=") {
                        for parent in rest.split(',').map(str::trim).filter(|s| !s.is_empty()) {
                            let p = parent.to_string();
                            if !themes.contains(&p) {
                                themes.push(p);
                            }
                        }
                        break;
                    }
                }
                break;
            }
        }
        idx += 1;
    }

    if !themes.iter().any(|t| t == "hicolor") {
        themes.push("hicolor".to_string());
    }
    themes
}

fn icon_base_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Ok(home) = env::var("HOME") {
        let h = PathBuf::from(home);
        roots.push(h.join(".local/share/icons"));
        roots.push(h.join(".icons"));
    }
    roots.push(PathBuf::from("/usr/share/icons"));
    roots.push(PathBuf::from("/usr/local/share/icons"));
    roots.push(PathBuf::from("/var/lib/flatpak/exports/share/icons"));
    roots
}

fn cached_theme_search_dirs() -> &'static Vec<PathBuf> {
    static DIRS: OnceLock<Vec<PathBuf>> = OnceLock::new();
    DIRS.get_or_init(|| {
        let themes = detect_active_icon_themes();
        let roots = icon_base_roots();
        let subdirs = [
            "apps/scalable",
            "scalable/apps",
            "apps/64",
            "64x64/apps",
            "apps/48",
            "48x48/apps",
            "apps/128",
            "128x128/apps",
            "apps/256",
            "256x256/apps",
            "apps/svg",
            "apps/32",
            "32x32/apps",
        ];

        let mut dirs = Vec::new();
        for theme in &themes {
            for root in &roots {
                let theme_dir = root.join(theme);
                if !theme_dir.is_dir() {
                    continue;
                }
                for sub in subdirs {
                    let cand = theme_dir.join(sub);
                    if cand.is_dir() {
                        dirs.push(cand);
                    }
                }
            }
        }
        dirs.push(PathBuf::from("/usr/share/pixmaps"));
        dirs
    })
}

/// Resolve a freedesktop `Icon=` name or path into a `data:image/...;base64,...` URL,
/// prioritizing the user's active custom GNOME/GTK icon theme.
pub fn resolve_icon_data_url(icon_name: &str) -> Option<String> {
    let trimmed = icon_name.trim();
    if trimmed.is_empty() {
        return None;
    }

    let path = if trimmed.starts_with('/') {
        // First check if the user's custom icon theme overrides this icon by stem name.
        let p = PathBuf::from(trimmed);
        let themed = p
            .file_stem()
            .and_then(|s| s.to_str())
            .and_then(find_icon_path);
        themed.or_else(|| if p.is_file() { Some(p) } else { None })
    } else {
        find_icon_path(trimmed)
    }?;

    let bytes = fs::read(&path).ok()?;
    if bytes.is_empty() || bytes.len() > 512_000 {
        return None;
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let mime = match ext.as_str() {
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        _ => return None,
    };

    Some(format!("data:{mime};base64,{}", base64_encode(&bytes)))
}

fn find_icon_path(name: &str) -> Option<PathBuf> {
    let dirs = cached_theme_search_dirs();
    let candidates = [name.to_string(), name.to_lowercase()];
    for dir in dirs {
        for cname in &candidates {
            for ext in ["svg", "png"] {
                let candidate = dir.join(format!("{cname}.{ext}"));
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }
    }
    None
}

/// Strip freedesktop Exec field codes (%u, %U, %f, %F, %i, %c, %k, etc.).
pub fn clean_exec_command(raw: &str) -> String {
    let mut tokens = Vec::new();
    for part in raw.split_whitespace() {
        if part.starts_with('%') && part.len() == 2 {
            continue;
        }
        tokens.push(part);
    }
    tokens.join(" ")
}

/// Parse a single `.desktop` file into a `DesktopApp` if it is a visible Application entry.
pub fn parse_desktop_file(path: &Path) -> Option<DesktopApp> {
    let content = fs::read_to_string(path).ok()?;
    let mut in_main_section = false;
    let mut entry_type = String::new();
    let mut name = String::new();
    let mut exec = String::new();
    let mut icon_name = String::new();
    let mut keywords = Vec::new();
    let mut no_display = false;
    let mut hidden = false;
    let mut terminal = false;

    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            in_main_section = line == "[Desktop Entry]";
            continue;
        }
        if !in_main_section {
            continue;
        }
        let Some((k, v)) = line.split_once('=') else {
            continue;
        };
        let key = k.trim();
        let val = v.trim();
        match key {
            "Type" => entry_type = val.to_string(),
            "Name" if name.is_empty() => name = val.to_string(),
            "Exec" if exec.is_empty() => exec = clean_exec_command(val),
            "Icon" if icon_name.is_empty() => icon_name = val.to_string(),
            "Keywords" => {
                keywords = val
                    .split(';')
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(|s| s.to_lowercase())
                    .collect();
            }
            "NoDisplay" => no_display = val.eq_ignore_ascii_case("true"),
            "Hidden" => hidden = val.eq_ignore_ascii_case("true"),
            "Terminal" => terminal = val.eq_ignore_ascii_case("true"),
            _ => {}
        }
    }

    if entry_type != "Application" || no_display || hidden || terminal {
        return None;
    }
    if name.is_empty() || exec.is_empty() {
        return None;
    }

    let id = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(&name)
        .to_string();

    Some(DesktopApp {
        id,
        name,
        exec,
        icon_name,
        keywords,
        desktop_path: path.to_string_lossy().into_owned(),
    })
}

/// Scan standard XDG, Snap, and Flatpak application directories on Linux.
pub fn scan_applications() -> Vec<DesktopApp> {
    let mut dirs = vec![
        PathBuf::from("/usr/share/applications"),
        PathBuf::from("/usr/local/share/applications"),
        PathBuf::from("/var/lib/flatpak/exports/share/applications"),
        PathBuf::from("/var/lib/snapd/desktop/applications"),
    ];

    if let Ok(home) = env::var("HOME") {
        let home_path = PathBuf::from(home);
        dirs.insert(0, home_path.join(".local/share/applications"));
        dirs.push(home_path.join(".local/share/flatpak/exports/share/applications"));
    }

    let mut seen_names: HashSet<String> = HashSet::new();
    let mut apps = Vec::new();

    for dir in dirs {
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("desktop") {
                continue;
            }
            if let Some(app) = parse_desktop_file(&path) {
                let key = app.name.to_lowercase();
                if seen_names.insert(key) {
                    apps.push(app);
                }
            }
        }
    }

    apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    apps
}

/// Launch a desktop application detached from the current process.
pub fn launch_app(exec_cmd: &str) -> Result<(), String> {
    let cleaned = clean_exec_command(exec_cmd);
    if cleaned.is_empty() {
        return Err("Empty Exec command.".to_string());
    }

    Command::new("sh")
        .arg("-c")
        .arg(format!("nohup {cleaned} >/dev/null 2>&1 &"))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to launch application: {e}"))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_field_codes_from_exec() {
        assert_eq!(
            clean_exec_command("/usr/bin/google-chrome-stable %U"),
            "/usr/bin/google-chrome-stable"
        );
        assert_eq!(
            clean_exec_command("code --new-window %F"),
            "code --new-window"
        );
    }

    #[test]
    fn parses_valid_desktop_entry_and_skips_nodisplay() {
        let tmp = env::temp_dir().join("md2conf_test_app.desktop");
        fs::write(
            &tmp,
            "[Desktop Entry]\nType=Application\nName=Sample Editor\nExec=/usr/bin/sample %f\nKeywords=code;text;\n",
        )
        .unwrap();
        let parsed = parse_desktop_file(&tmp).expect("should parse valid app");
        assert_eq!(parsed.name, "Sample Editor");
        assert_eq!(parsed.exec, "/usr/bin/sample");
        assert_eq!(parsed.keywords, vec!["code", "text"]);
        let _ = fs::remove_file(&tmp);

        let hidden = env::temp_dir().join("md2conf_test_hidden.desktop");
        fs::write(
            &hidden,
            "[Desktop Entry]\nType=Application\nName=Hidden Tool\nExec=/bin/true\nNoDisplay=true\n",
        )
        .unwrap();
        assert!(parse_desktop_file(&hidden).is_none());
        let _ = fs::remove_file(&hidden);
    }
}
