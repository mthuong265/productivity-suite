//! Remote Updater for Productivity Suite (App Core + Zero-Restart Extensions).
//! Uses GitHub Releases (`latest.json` + `.deb`/`.AppImage` + `SHA256SUMS.txt`) and
//! `extensions-registry.json` via `curl`, `sha256sum`, `unzip`, and `pkexec`.
//! User data in `~/.local/share/productivity-suite/` is never modified.

use crate::extensions;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter};

pub const OFFICIAL_UPDATE_REPO: &str = "mthuong265/productivity-suite";
static UPDATE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
static UPDATE_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppUpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub install_kind: String, // "appimage" | "deb"
    pub notes: String,
    pub pub_date: String,
    pub download_url: String,
    pub sha256: String,
    pub signature: String,
    pub repo: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgressEvent {
    pub target: String, // "app" | "extension"
    pub id: String,
    pub stage: String, // "downloading" | "verifying" | "installing" | "done" | "error"
    pub percent: u8,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionRegistryEntry {
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub zip_url: String,
    #[serde(default)]
    pub sha256: String,
    #[serde(default)]
    pub changelog: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExtensionUpdateItem {
    pub id: String,
    pub name: String,
    pub current_version: String,
    pub latest_version: String,
    pub installed: bool,
    pub has_update: bool,
    pub zip_url: String,
    pub sha256: String,
    pub changelog: String,
}

fn emit_progress(app: &AppHandle, target: &str, id: &str, stage: &str, percent: u8, message: &str) {
    let _ = app.emit(
        "update://progress",
        UpdateProgressEvent {
            target: target.to_string(),
            id: id.to_string(),
            stage: stage.to_string(),
            percent,
            message: message.to_string(),
        },
    );
}

pub fn parse_semver(s: &str) -> (u64, u64, u64) {
    let clean = s.trim().trim_start_matches(['v', 'V']);
    let core = clean.split(['-', '+']).next().unwrap_or("");
    let mut parts = core.split('.').map(|p| p.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    let l = parse_semver(latest);
    l != (0, 0, 0) && l > parse_semver(current)
}

pub fn validate_safe_ext_id(id: &str) -> Result<(), String> {
    let t = id.trim();
    if t.is_empty()
        || t.len() > 64
        || !t
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(format!("Invalid extension id: {id}"));
    }
    Ok(())
}

pub fn detect_install_kind() -> &'static str {
    if std::env::var("APPIMAGE")
        .ok()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false)
    {
        "appimage"
    } else {
        "deb"
    }
}

fn normalize_repo(repo: &str) -> Result<String, String> {
    let r = repo.trim().trim_matches('/').to_string();
    if r.is_empty() || r == "OWNER/REPO" || !r.contains('/') {
        return Err(
            "GitHub update repo is not configured (set OWNER/REPO in Settings -> Updates)."
                .to_string(),
        );
    }
    Ok(r)
}

fn fetch_text(url: &str, timeout_secs: u64) -> Result<String, String> {
    let out = Command::new("curl")
        .args([
            "-fsSL",
            "--connect-timeout",
            "8",
            "--max-time",
            &timeout_secs.to_string(),
            "-A",
            "ProductivitySuite-Updater/1.0",
            url,
        ])
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("Failed to invoke curl: {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() {
            format!("HTTP request failed for {url}")
        } else {
            err
        });
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

fn download_file(
    app: &AppHandle,
    url: &str,
    dest: &Path,
    target: &str,
    id: &str,
) -> Result<(), String> {
    emit_progress(app, target, id, "downloading", 10, "Downloading package...");
    let out = Command::new("curl")
        .args([
            "-fsSL",
            "--connect-timeout",
            "10",
            "--max-time",
            "180",
            "-A",
            "ProductivitySuite-Updater/1.0",
            "-o",
            dest.to_str().ok_or("Invalid temp path")?,
            url,
        ])
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("Download failed: {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        let _ = fs::remove_file(dest);
        return Err(if err.is_empty() {
            format!("Failed to download {url}")
        } else {
            format!("Download error: {err}")
        });
    }
    emit_progress(app, target, id, "downloading", 65, "Download complete.");
    Ok(())
}

pub fn verify_sha256(path: &Path, expected_hex: &str) -> Result<(), String> {
    let expected = expected_hex.trim().to_lowercase();
    if expected.len() != 64 || !expected.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Missing or invalid SHA-256 checksum in release metadata.".to_string());
    }
    let out = Command::new("sha256sum")
        .arg(path)
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("Failed to run sha256sum: {e}"))?;
    if !out.status.success() {
        return Err("sha256sum failed to hash downloaded file.".to_string());
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    let actual = stdout.split_whitespace().next().unwrap_or("").to_lowercase();
    if actual != expected {
        return Err(format!(
            "SHA-256 checksum mismatch! Expected {expected}, got {actual}."
        ));
    }
    Ok(())
}

fn parse_sha256sums_file(content: &str, filename_suffix: &str) -> Option<String> {
    for line in content.lines() {
        let mut parts = line.split_whitespace();
        let hash = parts.next()?.trim().to_lowercase();
        let file = parts.next()?.trim().trim_start_matches('*');
        if hash.len() == 64 && file.ends_with(filename_suffix) {
            return Some(hash);
        }
    }
    None
}

pub fn check_app_update_inner(repo: &str) -> Result<AppUpdateInfo, String> {
    let repo = normalize_repo(repo)?;
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let install_kind = detect_install_kind().to_string();

    let latest_url = format!("https://github.com/{repo}/releases/latest/download/latest.json");
    if let Ok(raw) = fetch_text(&latest_url, 10) {
        if let Ok(v) = serde_json::from_str::<Value>(&raw) {
            let latest_version = v
                .get("version")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .trim_start_matches(['v', 'V'])
                .to_string();
            let notes = v.get("notes").and_then(|x| x.as_str()).unwrap_or("").to_string();
            let pub_date = v
                .get("pub_date")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();

            let (download_url, sha256, signature) = if install_kind == "appimage" {
                let plat = v
                    .get("platforms")
                    .and_then(|p| p.get("linux-x86_64"))
                    .cloned()
                    .unwrap_or(Value::Null);
                (
                    plat.get("url").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    plat.get("sha256").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    plat.get("signature").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                )
            } else {
                let plat_deb = v
                    .get("platforms")
                    .and_then(|p| p.get("linux-x86_64-deb"))
                    .cloned()
                    .unwrap_or(Value::Null);
                let url = v
                    .get("deb_url")
                    .and_then(|x| x.as_str())
                    .or_else(|| plat_deb.get("url").and_then(|x| x.as_str()))
                    .unwrap_or("")
                    .to_string();
                let sha = v
                    .get("deb_sha256")
                    .and_then(|x| x.as_str())
                    .or_else(|| plat_deb.get("sha256").and_then(|x| x.as_str()))
                    .unwrap_or("")
                    .to_string();
                (url, sha, String::new())
            };

            if !latest_version.is_empty() {
                let has_update = is_newer_version(&current_version, &latest_version);
                return Ok(AppUpdateInfo {
                    current_version,
                    latest_version,
                    has_update,
                    install_kind,
                    notes,
                    pub_date,
                    download_url,
                    sha256,
                    signature,
                    repo,
                });
            }
        }
    }

    // Fallback: GitHub Releases API + SHA256SUMS.txt
    let api_url = format!("https://api.github.com/repos/{repo}/releases/latest");
    let raw = fetch_text(&api_url, 10)?;
    let rel: Value =
        serde_json::from_str(&raw).map_err(|e| format!("Invalid GitHub release JSON: {e}"))?;
    let latest_version = rel
        .get("tag_name")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .trim_start_matches(['v', 'V'])
        .to_string();
    let notes = rel.get("body").and_then(|x| x.as_str()).unwrap_or("").to_string();
    let pub_date = rel
        .get("published_at")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();

    let suffix = if install_kind == "appimage" {
        ".AppImage"
    } else {
        "_amd64.deb"
    };
    let mut download_url = String::new();
    let mut sums_url = String::new();
    if let Some(assets) = rel.get("assets").and_then(|x| x.as_array()) {
        for a in assets {
            let name = a.get("name").and_then(|x| x.as_str()).unwrap_or("");
            let url = a
                .get("browser_download_url")
                .and_then(|x| x.as_str())
                .unwrap_or("");
            if name.ends_with(suffix) && download_url.is_empty() {
                download_url = url.to_string();
            } else if name == "SHA256SUMS.txt" {
                sums_url = url.to_string();
            }
        }
    }
    let sha256 = if !sums_url.is_empty() {
        fetch_text(&sums_url, 8)
            .ok()
            .and_then(|txt| parse_sha256sums_file(&txt, suffix))
            .unwrap_or_default()
    } else {
        String::new()
    };

    let has_update = is_newer_version(&current_version, &latest_version);
    Ok(AppUpdateInfo {
        current_version,
        latest_version,
        has_update,
        install_kind,
        notes,
        pub_date,
        download_url,
        sha256,
        signature: String::new(),
        repo,
    })
}

fn private_update_dir() -> PathBuf {
    let dir = if let Ok(home) = std::env::var("HOME") {
        PathBuf::from(home).join(".local/share/productivity-suite/updates")
    } else {
        std::env::temp_dir().join(format!("ps-updates-{}", std::process::id()))
    };
    let _ = fs::create_dir_all(&dir);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&dir, fs::Permissions::from_mode(0o700));
    }
    dir
}

pub fn install_app_update_inner(app: &AppHandle, repo: &str) -> Result<String, String> {
    let _guard = UPDATE_LOCK
        .try_lock()
        .map_err(|_| "Another update is already in progress.".to_string())?;
    let info = check_app_update_inner(repo)?;
    if !info.has_update {
        return Ok(format!("Already on latest version v{}.", info.current_version));
    }
    if info.download_url.trim().is_empty() {
        return Err(format!(
            "Release v{} does not contain a {} asset.",
            info.latest_version, info.install_kind
        ));
    }

    if info.install_kind == "appimage" {
        let target_appimage = std::env::var("APPIMAGE")
            .map_err(|_| "APPIMAGE path not found.".to_string())?;
        let seq = UPDATE_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let tmp = private_update_dir().join(format!(
            "productivity-suite-update-{}-{}.AppImage",
            std::process::id(),
            seq
        ));
        download_file(app, &info.download_url, &tmp, "app", "core")?;

        emit_progress(app, "app", "core", "verifying", 75, "Verifying SHA-256 checksum...");
        if let Err(e) = verify_sha256(&tmp, &info.sha256) {
            let _ = fs::remove_file(&tmp);
            emit_progress(app, "app", "core", "error", 0, &e);
            return Err(e);
        }

        emit_progress(app, "app", "core", "installing", 90, "Replacing AppImage...");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o755));
        }
        let dest = PathBuf::from(&target_appimage);
        let staged = dest.with_extension("AppImage.new");
        fs::copy(&tmp, &staged).map_err(|e| format!("Failed to stage AppImage: {e}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&staged, fs::Permissions::from_mode(0o755));
        }
        fs::rename(&staged, &dest).map_err(|e| format!("Failed to replace AppImage: {e}"))?;
        let _ = fs::remove_file(&tmp);
        emit_progress(app, "app", "core", "done", 100, "Updated! Restarting...");
        app.restart();
    } else {
        let tmp = private_update_dir().join(format!(
            "productivity-suite-update-{}.deb",
            std::process::id()
        ));
        download_file(app, &info.download_url, &tmp, "app", "core")?;

        emit_progress(app, "app", "core", "verifying", 75, "Verifying SHA-256 checksum...");
        if let Err(e) = verify_sha256(&tmp, &info.sha256) {
            let _ = fs::remove_file(&tmp);
            emit_progress(app, "app", "core", "error", 0, &e);
            return Err(e);
        }

        emit_progress(
            app,
            "app",
            "core",
            "installing",
            88,
            "Waiting for Polkit authorization (pkexec)...",
        );
        let tmp_str = tmp.to_string_lossy().into_owned();
        let status = Command::new("pkexec")
            .args(["apt", "install", "-y", &tmp_str])
            .stdin(Stdio::null())
            .status()
            .map_err(|e| format!("Failed to launch pkexec: {e}"))?;
        let _ = fs::remove_file(&tmp);
        if !status.success() {
            let msg = "Update cancelled or failed during Polkit installation.".to_string();
            emit_progress(app, "app", "core", "error", 0, &msg);
            return Err(msg);
        }

        emit_progress(app, "app", "core", "done", 100, "Installed! Restarting...");
        app.restart();
    }
}

fn fetch_extension_registry(repo: &str) -> Result<Vec<ExtensionRegistryEntry>, String> {
    let repo = normalize_repo(repo)?;
    let store_url =
        format!("https://github.com/{repo}/releases/download/extensions-store/extensions-registry.json");
    let text = fetch_text(&store_url, 10)
        .or_else(|_| {
            let rel_url =
                format!("https://github.com/{repo}/releases/latest/download/extensions-registry.json");
            fetch_text(&rel_url, 10)
        })
        .or_else(|_| {
            let raw_url = format!("https://raw.githubusercontent.com/{repo}/main/extensions-registry.json");
            fetch_text(&raw_url, 10)
        })?;
    let val: Value =
        serde_json::from_str(&text).map_err(|e| format!("Invalid extensions-registry.json: {e}"))?;
    let list_val = val.get("extensions").cloned().unwrap_or(Value::Array(vec![]));
    serde_json::from_value(list_val).map_err(|e| format!("Invalid registry entries: {e}"))
}

pub fn check_extension_updates_inner(repo: &str) -> Result<Vec<ExtensionUpdateItem>, String> {
    let registry = fetch_extension_registry(repo)?;
    let local = extensions::list_extensions();
    let mut local_map: HashMap<String, String> = HashMap::new();
    for ext in local {
        local_map.insert(ext.manifest_id.clone(), ext.version.clone());
        local_map.insert(
            ext.id.trim_start_matches("ext:").to_string(),
            ext.version.clone(),
        );
    }

    let mut out = Vec::new();
    for entry in registry {
        if validate_safe_ext_id(&entry.id).is_err() {
            continue;
        }
        let installed_ver = local_map.get(&entry.id).cloned();
        let installed = installed_ver.is_some();
        let current_version = installed_ver.unwrap_or_else(|| "0.0.0".to_string());
        let has_update = !installed || is_newer_version(&current_version, &entry.version);
        out.push(ExtensionUpdateItem {
            id: entry.id,
            name: if entry.name.trim().is_empty() {
                "Extension".to_string()
            } else {
                entry.name
            },
            current_version,
            latest_version: entry.version,
            installed,
            has_update,
            zip_url: entry.zip_url,
            sha256: entry.sha256,
            changelog: entry.changelog,
        });
    }
    Ok(out)
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("Failed to create dir {}: {e}", dst.display()))?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let ty = entry.file_type().map_err(|e| e.to_string())?;
        if ty.is_symlink() {
            return Err("Refusing symlink inside extension archive.".to_string());
        }
        let target = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_recursive(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), &target).map_err(|e| e.to_string())?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let ext = target
                    .extension()
                    .and_then(|s| s.to_str())
                    .unwrap_or("");
                if matches!(ext, "py" | "sh" | "js" | "mjs") {
                    let _ = fs::set_permissions(&target, fs::Permissions::from_mode(0o755));
                }
            }
        }
    }
    Ok(())
}

pub fn install_extension_update_inner(
    app: &AppHandle,
    repo: &str,
    ext_id: &str,
) -> Result<String, String> {
    validate_safe_ext_id(ext_id)?;
    let _guard = UPDATE_LOCK
        .try_lock()
        .map_err(|_| "Another update is already in progress.".to_string())?;
    let registry = fetch_extension_registry(repo)?;
    let entry = registry
        .into_iter()
        .find(|e| e.id == ext_id)
        .ok_or_else(|| format!("Extension '{ext_id}' not found in remote registry."))?;
    if entry.zip_url.trim().is_empty() {
        return Err(format!("Extension '{ext_id}' has no zip_url."));
    }

    let seq = UPDATE_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let work_dir = private_update_dir().join(format!("ext-{ext_id}-{}-{seq}", std::process::id()));
    let _ = fs::remove_dir_all(&work_dir);
    fs::create_dir_all(&work_dir).map_err(|e| e.to_string())?;
    let tmp_zip = work_dir.join(format!("ps-ext-{ext_id}.zip"));
    let unpack_dir = work_dir.join("unpack");

    download_file(app, &entry.zip_url, &tmp_zip, "extension", ext_id)?;

    emit_progress(
        app,
        "extension",
        ext_id,
        "verifying",
        75,
        "Verifying extension SHA-256...",
    );
    if let Err(e) = verify_sha256(&tmp_zip, &entry.sha256) {
        let _ = fs::remove_dir_all(&work_dir);
        emit_progress(app, "extension", ext_id, "error", 0, &e);
        return Err(e);
    }

    emit_progress(
        app,
        "extension",
        ext_id,
        "installing",
        88,
        "Extracting extension...",
    );
    fs::create_dir_all(&unpack_dir).map_err(|e| e.to_string())?;
    let unzip_out = Command::new("unzip")
        .args([
            "-oq",
            tmp_zip.to_str().ok_or("Invalid zip path")?,
            "-d",
            unpack_dir.to_str().ok_or("Invalid unpack path")?,
        ])
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("Failed to invoke unzip: {e}"))?;
    let _ = fs::remove_file(&tmp_zip);
    if !unzip_out.status.success() {
        let _ = fs::remove_dir_all(&unpack_dir);
        return Err(format!(
            "Failed to unzip extension: {}",
            String::from_utf8_lossy(&unzip_out.stderr).trim()
        ));
    }

    // Support both flat zip (manifest.json at root) and single-folder zip (<id>/manifest.json)
    let source_root = if unpack_dir.join("manifest.json").is_file() {
        unpack_dir.clone()
    } else if unpack_dir.join(ext_id).is_dir() {
        unpack_dir.join(ext_id)
    } else {
        let mut dirs: Vec<PathBuf> = fs::read_dir(&unpack_dir)
            .map_err(|e| e.to_string())?
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.is_dir())
            .collect();
        if dirs.len() == 1 {
            dirs.remove(0)
        } else {
            unpack_dir.clone()
        }
    };

    let ext_root = extensions::extensions_dir();
    let stage_dir = ext_root.join(format!(".staging-{ext_id}-{seq}"));
    let _ = fs::remove_dir_all(&stage_dir);
    let copy_res = copy_dir_recursive(&source_root, &stage_dir);
    let _ = fs::remove_dir_all(&work_dir);
    if let Err(e) = copy_res {
        let _ = fs::remove_dir_all(&stage_dir);
        return Err(e);
    }

    let dest_dir = ext_root.join(ext_id);
    for old_ext in extensions::list_extensions() {
        let folder_id = old_ext.id.trim_start_matches("ext:");
        if old_ext.manifest_id == ext_id && folder_id != ext_id {
            let old_dir = ext_root.join(folder_id);
            if old_dir.is_dir() {
                let _ = fs::remove_dir_all(&old_dir);
            }
        }
    }
    let _ = fs::remove_dir_all(&dest_dir);
    if let Err(e) = fs::rename(&stage_dir, &dest_dir) {
        let _ = fs::remove_dir_all(&stage_dir);
        return Err(format!("Failed to finalize extension install: {e}"));
    }

    emit_progress(
        app,
        "extension",
        ext_id,
        "done",
        100,
        &format!("Updated {} to v{}", entry.name, entry.version),
    );
    Ok(format!("Updated {} to v{}", entry.name, entry.version))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_cleanly() {
        assert!(is_newer_version("2.9.4", "2.10.0"));
        assert!(is_newer_version("2.10.0", "v2.10.1"));
        assert!(!is_newer_version("2.10.0", "2.10.0"));
        assert!(!is_newer_version("2.10.0", "2.9.9"));
        assert!(is_newer_version("0.0.0", "1.0.0"));
    }

    #[test]
    fn validates_safe_extension_ids() {
        assert!(validate_safe_ext_id("pocket-pet").is_ok());
        assert!(validate_safe_ext_id("04_kanban_board").is_ok());
        assert!(validate_safe_ext_id("../etc").is_err());
        assert!(validate_safe_ext_id("a/b").is_err());
        assert!(validate_safe_ext_id("").is_err());
    }

    #[test]
    fn verifies_sha256_and_parses_sums() {
        let tmp = std::env::temp_dir().join("ps_sha256_test.txt");
        fs::write(&tmp, b"hello productivity suite\n").unwrap();
        let out = Command::new("sha256sum").arg(&tmp).output().unwrap();
        let expected = String::from_utf8_lossy(&out.stdout)
            .split_whitespace()
            .next()
            .unwrap()
            .to_string();
        assert!(verify_sha256(&tmp, &expected).is_ok());
        assert!(verify_sha256(&tmp, &"0".repeat(64)).is_err());
        let _ = fs::remove_file(&tmp);

        let sums = format!("{expected}  productivity-suite_2.10.0_amd64.deb\n");
        assert_eq!(
            parse_sha256sums_file(&sums, "_amd64.deb").as_deref(),
            Some(expected.as_str())
        );
    }
}
