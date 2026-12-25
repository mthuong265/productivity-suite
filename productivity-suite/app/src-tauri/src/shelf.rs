//! Dropover-style Drop Shelf backend: staging store, focusless floating window,
//! Drag-In (files, images, text/URL), and Native GTK3 Drag-Out (`text/uri-list` + `UTF8_STRING`).

use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

static ITEM_SEQ: AtomicU64 = AtomicU64::new(1);

#[cfg(target_os = "linux")]
thread_local! {
    static ACTIVE_SHELF_MENU: std::cell::RefCell<Option<gtk::Menu>> =
        const { std::cell::RefCell::new(None) };
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShelfItem {
    pub id: String,
    pub kind: String, // "file" | "image" | "url" | "text"
    pub name: String,
    pub path: Option<String>,
    pub text: Option<String>,
    pub size_bytes: u64,
    pub created_at: u64,
    pub is_temp: bool,
}

pub struct ShelfState {
    pub items: Mutex<Vec<ShelfItem>>,
    pub pending_drag_uris: Arc<Mutex<Vec<String>>>,
    pub pending_drag_text: Arc<Mutex<Option<String>>>,
    pub pending_drag_ids: Arc<Mutex<Vec<String>>>,
    pub last_drag_failed: Arc<AtomicBool>,
    pub drag_signal_connected: AtomicBool,
    pub wiggle_enabled: Arc<AtomicBool>,
    pub screen_locked: Arc<AtomicBool>,
    pub unlock_grace_until_ms: Arc<AtomicU64>,
}

impl ShelfState {
    pub fn new() -> Self {
        Self {
            items: Mutex::new(Vec::new()),
            pending_drag_uris: Arc::new(Mutex::new(Vec::new())),
            pending_drag_text: Arc::new(Mutex::new(None)),
            pending_drag_ids: Arc::new(Mutex::new(Vec::new())),
            last_drag_failed: Arc::new(AtomicBool::new(false)),
            drag_signal_connected: AtomicBool::new(false),
            wiggle_enabled: Arc::new(AtomicBool::new(true)),
            screen_locked: Arc::new(AtomicBool::new(false)),
            unlock_grace_until_ms: Arc::new(AtomicU64::new(0)),
        }
    }
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn next_item_id() -> String {
    let seq = ITEM_SEQ.fetch_add(1, Ordering::Relaxed);
    format!("shelf_{}_{}", now_secs(), seq)
}

pub fn shelf_tmp_dir() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".local/share/productivity-suite/shelf_tmp");
    }
    PathBuf::from("/tmp/productivity_suite_shelf_tmp")
}

/// Remove staged temporary files older than 24 hours.
pub fn cleanup_old_temp_files() {
    let dir = shelf_tmp_dir();
    let Ok(entries) = fs::read_dir(&dir) else {
        return;
    };
    let cutoff = SystemTime::now()
        .checked_sub(Duration::from_secs(24 * 3600))
        .unwrap_or(SystemTime::UNIX_EPOCH);
    for entry in entries.flatten() {
        let path = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                if let Ok(modified) = meta.modified() {
                    if modified < cutoff {
                        let _ = fs::remove_file(path);
                    }
                }
            }
        }
    }
}

/// Convert an absolute filesystem path into a percent-encoded `file://` URI.
pub fn path_to_file_uri(path: &str) -> String {
    let mut out = String::from("file://");
    for b in path.as_bytes() {
        let ch = *b;
        if ch.is_ascii_alphanumeric() || matches!(ch, b'/' | b'-' | b'_' | b'.' | b'~') {
            out.push(ch as char);
        } else {
            use std::fmt::Write;
            let _ = write!(out, "%{ch:02X}");
        }
    }
    out
}

fn is_image_extension(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|s| s.to_str()) else {
        return false;
    };
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "svg" | "avif" | "heic" | "heif"
        | "tif" | "tiff" | "ico"
    )
}

fn emit_shelf_updated(app: &AppHandle, items: &[ShelfItem]) {
    let _ = app.emit("shelf-updated", items);
}

enum DroppedPayload {
    RawImage(Vec<u8>, &'static str),
    Html(String),
    TextOrUris(String),
    ImageUrlCandidate(String),
}

fn process_dropped_payload(app: &AppHandle, payload: DroppedPayload) -> Result<(), String> {
    match payload {
        DroppedPayload::RawImage(bytes, ext) => {
            add_raw_image_bytes_inner(app, &bytes, ext, None)?;
            Ok(())
        }
        DroppedPayload::Html(html) => {
            if let Some(src) = extract_img_src_from_html(&html) {
                if src.starts_with("data:image/") && src.contains(";base64,") {
                    add_image_data_url_inner(app, &src, None)?;
                    return Ok(());
                }
                if src.starts_with("http://") || src.starts_with("https://") {
                    add_text_or_url_inner(app, &src, true)?;
                    return Ok(());
                }
                if src.starts_with("blob:") {
                    return Err(
                        "Ảnh blob từ web/PWA: hãy dùng Ctrl+V (hoặc Copy ảnh → Dán vào khay)."
                            .to_string(),
                    );
                }
            }
            if !html.trim().is_empty() {
                add_text_or_url_inner(app, &html, false)?;
            }
            Ok(())
        }
        DroppedPayload::TextOrUris(txt) => {
            add_text_or_url_inner(app, &txt, false)?;
            Ok(())
        }
        DroppedPayload::ImageUrlCandidate(url) => {
            add_text_or_url_inner(app, &url, true)?;
            Ok(())
        }
    }
}

#[cfg(target_os = "linux")]
fn configure_shelf_linux_window(win: &tauri::WebviewWindow, app: &AppHandle) {
    use gtk::prelude::{DragContextExtManual, GtkWindowExt, WidgetExt, WidgetExtManual};

    // Keep default Normal window type and WM_CLASS/GTK_APPLICATION_ID so GNOME Blur my Shell
    // blurs the shelf identically to the main launcher, while preventing focus theft on wiggle.
    if let Ok(gtk_win) = win.gtk_window() {
        gtk_win.set_accept_focus(false);
        gtk_win.set_focus_on_map(false);
    }

    let app_motion = app.clone();
    let app_leave = app.clone();
    let app_drop = app.clone();
    let _ = win.with_webview(move |wv| {
        let widget = wv.inner();
        // Prioritize raw image MIME types before text/uri-list so web/PWA drags (Zalo, Chrome)
        // deliver actual image bytes whenever offered, while file managers still use text/uri-list.
        let targets = [
            gtk::TargetEntry::new("image/png", gtk::TargetFlags::empty(), 1),
            gtk::TargetEntry::new("image/jpeg", gtk::TargetFlags::empty(), 2),
            gtk::TargetEntry::new("image/webp", gtk::TargetFlags::empty(), 5),
            gtk::TargetEntry::new("text/uri-list", gtk::TargetFlags::empty(), 0),
            gtk::TargetEntry::new("application/x-moz-file-promise-url", gtk::TargetFlags::empty(), 7),
            gtk::TargetEntry::new("text/x-moz-url", gtk::TargetFlags::empty(), 6),
            gtk::TargetEntry::new("text/html", gtk::TargetFlags::empty(), 3),
            gtk::TargetEntry::new("text/plain;charset=utf-8", gtk::TargetFlags::empty(), 4),
            gtk::TargetEntry::new("UTF8_STRING", gtk::TargetFlags::empty(), 4),
            gtk::TargetEntry::new("text/plain", gtk::TargetFlags::empty(), 4),
        ];
        widget.drag_dest_set(
            gtk::DestDefaults::MOTION | gtk::DestDefaults::HIGHLIGHT,
            &targets,
            gtk::gdk::DragAction::COPY | gtk::gdk::DragAction::MOVE | gtk::gdk::DragAction::LINK,
        );

        let hovered_motion = Arc::new(AtomicBool::new(false));
        let hovered_leave = hovered_motion.clone();
        let hovered_drop = hovered_motion.clone();
        let diag_tried: std::rc::Rc<std::cell::RefCell<std::collections::HashSet<String>>> =
            std::rc::Rc::new(std::cell::RefCell::new(std::collections::HashSet::new()));
        let diag_reset_motion = diag_tried.clone();
        let diag_reset_leave = diag_tried.clone();
        let diag_drop = diag_tried.clone();

        widget.connect_drag_motion(move |_w, _ctx, _x, _y, _time| {
            if !hovered_motion.swap(true, Ordering::SeqCst) {
                diag_reset_motion.borrow_mut().clear();
                let _ = app_motion.emit("shelf-drag-hover", true);
            }
            true
        });

        widget.connect_drag_leave(move |_w, _ctx, _time| {
            if hovered_leave.swap(false, Ordering::SeqCst) {
                diag_reset_leave.borrow_mut().clear();
                let _ = app_leave.emit("shelf-drag-hover", false);
            }
        });

        widget.connect_drag_drop(move |w, ctx, _x, _y, time| {
            diag_drop.borrow_mut().clear();
            let offered = ctx.list_targets();
            let has_moz = offered.iter().any(|a| a.name().as_str() == "text/x-moz-url");
            // Prefer raw image bytes for native/X11 apps (Telegram, Qt, etc.).
            // For Firefox (offers text/x-moz-url), try text/x-moz-url first since
            // Wayland->XWayland often returns 0 bytes for image/png and text/html.
            let priority: &[&str] = if has_moz {
                &[
                    "application/x-moz-file-promise-url",
                    "text/html",
                    "text/x-moz-url",
                    "text/uri-list",
                    "UTF8_STRING",
                    "text/plain",
                    "image/png",
                ]
            } else {
                &[
                    "image/png",
                    "image/jpeg",
                    "image/webp",
                    "text/uri-list",
                    "text/html",
                    "UTF8_STRING",
                    "text/plain",
                ]
            };
            let picked = priority
                .iter()
                .find_map(|wanted| offered.iter().find(|a| a.name().as_str() == *wanted).cloned());
            if let Some(atom) = picked {
                diag_drop.borrow_mut().insert(atom.name().to_string());
                w.drag_get_data(ctx, &atom, time);
                return true;
            }
            false
        });

        widget.connect_drag_data_received(move |w, ctx, _x, _y, sel, _info, time| {
            if hovered_drop.swap(false, Ordering::SeqCst) {
                let _ = app_drop.emit("shelf-drag-hover", false);
            }

            let target_name = sel.target().name().to_string();
            let raw = sel.data();
            diag_tried.borrow_mut().insert(target_name.clone());

            let payload: Option<DroppedPayload> = match target_name.as_str() {
                "image/png" | "image/jpeg" | "image/webp" => {
                    if raw.is_empty() {
                        None
                    } else {
                        let ext = match target_name.as_str() {
                            "image/jpeg" => "jpg",
                            "image/webp" => "webp",
                            _ => "png",
                        };
                        Some(DroppedPayload::RawImage(raw, ext))
                    }
                }
                "text/uri-list" => {
                    let uris = sel.uris();
                    if !uris.is_empty() {
                        let joined = uris
                            .iter()
                            .map(|u| u.as_str())
                            .collect::<Vec<_>>()
                            .join("\n");
                        Some(DroppedPayload::TextOrUris(joined))
                    } else {
                        sel.text().map(|t| DroppedPayload::TextOrUris(t.to_string()))
                    }
                }
                "text/html" => {
                    let html = sel
                        .text()
                        .map(|s| s.to_string())
                        .unwrap_or_else(|| String::from_utf8_lossy(&raw).into_owned());
                    if html.trim().is_empty() {
                        None
                    } else {
                        Some(DroppedPayload::Html(html))
                    }
                }
                "application/x-moz-file-promise-url" | "text/x-moz-url" => {
                    let is_promise_url =
                        target_name.as_str() == "application/x-moz-file-promise-url";
                    let url_str = decode_moz_utf16_or_utf8(&raw)
                        .or_else(|| sel.text().map(|t| t.to_string()));
                    match url_str {
                        Some(u) if !u.trim().is_empty() => {
                            let first_line =
                                u.lines().next().unwrap_or("").trim().trim_matches('\0');
                            if first_line.is_empty() {
                                None
                            } else if is_promise_url
                                && (first_line.starts_with("http://")
                                    || first_line.starts_with("https://"))
                            {
                                Some(DroppedPayload::ImageUrlCandidate(first_line.to_string()))
                            } else {
                                Some(DroppedPayload::TextOrUris(first_line.to_string()))
                            }
                        }
                        _ => None,
                    }
                }
                _ => sel.text().map(|t| DroppedPayload::TextOrUris(t.to_string())),
            };

            if payload.is_none() {
                const FALLBACKS: &[&str] = &[
                    "application/x-moz-file-promise-url",
                    "text/html",
                    "text/x-moz-url",
                    "text/uri-list",
                    "text/plain;charset=utf-8",
                    "UTF8_STRING",
                    "text/plain",
                ];
                let offered = ctx.list_targets();
                let next_atom = FALLBACKS.iter().find_map(|wanted| {
                    if diag_tried.borrow().contains(*wanted) {
                        return None;
                    }
                    offered
                        .iter()
                        .find(|a| a.name().as_str() == *wanted)
                        .cloned()
                });
                if let Some(atom) = next_atom {
                    diag_tried.borrow_mut().insert(atom.name().to_string());
                    w.drag_get_data(ctx, &atom, time);
                    return;
                }
            }

            diag_tried.borrow_mut().clear();

            // Release OS drag-drop immediately so the cursor never freezes or stutters.
            ctx.drag_finish(payload.is_some(), false, time);

            if let Some(p) = payload {
                let app_bg = app_drop.clone();
                let _ = app_bg.emit("shelf-loading", true);
                tauri::async_runtime::spawn_blocking(move || {
                    if let Err(err) = process_dropped_payload(&app_bg, p) {
                        let _ = app_bg.emit("shelf-toast", err);
                    }
                    let _ = app_bg.emit("shelf-loading", false);
                });
            }
        });
    });
}

fn build_shelf_window(
    app_handle: &AppHandle,
    cursor_x: Option<i32>,
    cursor_y: Option<i32>,
) -> Option<tauri::WebviewWindow> {
    let url = tauri::WebviewUrl::App("shelf.html".into());
    let mut builder = tauri::WebviewWindowBuilder::new(app_handle, "shelf", url)
        .title("Drop Shelf")
        .visible(false)
        .decorations(false)
        .transparent(true)
        .skip_taskbar(true)
        .resizable(true)
        .focused(false)
        .disable_drag_drop_handler()
        .inner_size(204.0, 204.0)
        .min_inner_size(190.0, 190.0);

    if let (Some(cx), Some(cy)) = (cursor_x, cursor_y) {
        let x = ((cx + 28).max(16)) as f64;
        let y = ((cy - 60).max(16)) as f64;
        builder = builder.position(x, y);
    } else {
        builder = builder.center();
    }

    let shelf_win = builder.build().ok()?;
    #[cfg(target_os = "linux")]
    configure_shelf_linux_window(&shelf_win, app_handle);
    Some(shelf_win)
}

/// Safely unmap the shelf window by tearing down any active popup menu and clearing
/// sticky/always-on-top X11 hints first so Mutter never retains a stale BadWindow target.
pub(crate) fn hide_shelf_window_safe(win: &tauri::WebviewWindow) {
    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::GtkMenuExt;
        ACTIVE_SHELF_MENU.with(|cell| {
            if let Some(menu) = cell.borrow_mut().take() {
                menu.popdown();
                menu.detach();
            }
        });
    }
    let _ = win.set_visible_on_all_workspaces(false);
    let _ = win.set_always_on_top(false);
    let _ = win.hide();
}

/// Hide the shelf window cleanly when the GNOME screen locks.
pub fn hide_shelf_for_screen_lock(app: &AppHandle) {
    let h = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(win) = h.get_webview_window("shelf") {
            if win.is_visible().unwrap_or(false) {
                hide_shelf_window_safe(&win);
            }
        }
    });
}

fn raise_shelf_window(app: &AppHandle, win: &tauri::WebviewWindow) {
    // On Mutter/X11, a focused always-on-top window (`main`) stays above an unfocused
    // always-on-top window (`shelf`). Lower `main` to Normal layer while `shelf` is shown.
    if let Some(main_win) = app.get_webview_window("main") {
        if main_win.is_visible().unwrap_or(false) {
            let _ = main_win.set_always_on_top(false);
        }
    }
    let _ = win.show();
    let _ = win.set_always_on_top(true);
    let _ = win.set_visible_on_all_workspaces(true);
    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::WidgetExt;
        if let Ok(gtk_win) = win.gtk_window() {
            if let Some(gdk_win) = gtk_win.window() {
                gdk_win.raise();
            }
        }
    }
}

/// Hide the shelf window after a short delay so X11 XDND (`X_SendEvent`) and GTK3 popup
/// menus finish tearing down before the X11 window is unmapped (prevents Mutter BadWindow).
fn schedule_hide_shelf_safe(app: &AppHandle, delay_ms: u64) {
    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(delay_ms));
        let h = app_handle.clone();
        let _ = app_handle.run_on_main_thread(move || {
            let is_empty = h
                .state::<ShelfState>()
                .items
                .lock()
                .map(|g| g.is_empty())
                .unwrap_or(false);
            if is_empty {
                if let Some(win) = h.get_webview_window("shelf") {
                    hide_shelf_window_safe(&win);
                }
            }
        });
    });
}

/// Show (or create) the Drop Shelf window near `(cursor_x, cursor_y)` without stealing focus.
pub fn open_or_move_shelf(app: &AppHandle, cursor_x: Option<i32>, cursor_y: Option<i32>) {
    if app.state::<ShelfState>().screen_locked.load(Ordering::Relaxed) {
        return;
    }
    let app_handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(win) = app_handle.get_webview_window("shelf") {
            let was_visible = win.is_visible().unwrap_or(false);
            if let (Some(cx), Some(cy)) = (cursor_x, cursor_y) {
                if !was_visible {
                    let x = (cx + 28).max(16);
                    let y = (cy - 60).max(16);
                    let _ = win.set_position(tauri::Position::Physical(
                        tauri::PhysicalPosition::new(x, y),
                    ));
                }
            }
            raise_shelf_window(&app_handle, &win);
            return;
        }

        if let Some(shelf_win) = build_shelf_window(&app_handle, cursor_x, cursor_y) {
            raise_shelf_window(&app_handle, &shelf_win);
        }
    });
}

pub fn notify_wiggle_drag_released(app: &AppHandle) {
    let _ = app.emit("shelf-wiggle-released", ());
}

pub fn trigger_shelf_at_cursor(app: &AppHandle, x: i32, y: i32) {
    open_or_move_shelf(app, Some(x), Some(y));
}

pub fn open_shelf_center(app: &AppHandle) {
    open_or_move_shelf(app, None, None);
}

pub fn handle_dropped_paths(app: &AppHandle, paths: Vec<PathBuf>) {
    let state = app.state::<ShelfState>();
    let mut added = false;
    let snapshot = {
        let Ok(mut items) = state.items.lock() else {
            return;
        };
        for p in paths {
            let path_str = p.to_string_lossy().into_owned();
            if path_str.is_empty() {
                continue;
            }
            if items.iter().any(|it| it.path.as_deref() == Some(path_str.as_str())) {
                continue;
            }
            let name = p
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("File")
                .to_string();
            let size_bytes = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
            let kind = if is_image_extension(&p) {
                "image".to_string()
            } else {
                "file".to_string()
            };
            items.push(ShelfItem {
                id: next_item_id(),
                kind,
                name,
                path: Some(path_str),
                text: None,
                size_bytes,
                created_at: now_secs(),
                is_temp: false,
            });
            added = true;
        }
        items.clone()
    };
    if added {
        emit_shelf_updated(app, &snapshot);
    }
}

#[tauri::command]
pub fn shelf_open(app: AppHandle) {
    open_shelf_center(&app);
}

#[tauri::command]
pub fn shelf_hide(app: AppHandle) {
    if let Some(win) = app.get_webview_window("shelf") {
        hide_shelf_window_safe(&win);
    }
}

#[tauri::command]
pub fn shelf_list_items(state: State<'_, ShelfState>) -> Result<Vec<ShelfItem>, String> {
    let items = state
        .items
        .lock()
        .map_err(|_| "Shelf state lock failed.".to_string())?;
    Ok(items.clone())
}

#[tauri::command]
pub fn shelf_add_paths(
    paths: Vec<String>,
    app: AppHandle,
    state: State<'_, ShelfState>,
) -> Result<Vec<ShelfItem>, String> {
    let parsed: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    handle_dropped_paths(&app, parsed);
    let items = state
        .items
        .lock()
        .map_err(|_| "Shelf state lock failed.".to_string())?;
    Ok(items.clone())
}

fn decode_moz_utf16_or_utf8(raw: &[u8]) -> Option<String> {
    if raw.is_empty() {
        return None;
    }
    if raw.len() >= 2 && raw[0] == 0xFF && raw[1] == 0xFE {
        let u16s: Vec<u16> = raw[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        return Some(String::from_utf16_lossy(&u16s).trim_matches('\0').to_string());
    }
    if raw.len() >= 4 && raw.iter().skip(1).step_by(2).take(12).filter(|&&b| b == 0).count() >= 6 {
        let u16s: Vec<u16> = raw
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        return Some(String::from_utf16_lossy(&u16s).trim_matches('\0').to_string());
    }
    Some(String::from_utf8_lossy(raw).trim_matches('\0').to_string())
}

fn normalize_extracted_url(raw: &str) -> Option<String> {
    let unescaped = raw
        .trim()
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#38;", "&");
    if unescaped.is_empty() {
        return None;
    }
    if unescaped.starts_with("//") {
        return Some(format!("https:{unescaped}"));
    }
    Some(unescaped)
}

fn extract_attr_value(tag_slice: &str, tag_lower: &str, attr_name: &str) -> Option<String> {
    for quote in ['"', '\''] {
        let needle = format!("{attr_name}={quote}");
        if let Some(pos) = tag_lower.find(&needle) {
            let val_start = pos + needle.len();
            if let Some(end) = tag_slice[val_start..].find(quote) {
                let candidate = &tag_slice[val_start..val_start + end];
                if let Some(clean) = normalize_extracted_url(candidate) {
                    return Some(clean);
                }
            }
        }
    }
    None
}

fn first_url_from_srcset(srcset: &str) -> Option<String> {
    // Pick the last/highest-resolution or first valid entry from srcset.
    let mut best: Option<String> = None;
    for part in srcset.split(',') {
        let url_token = part.split_whitespace().next().unwrap_or("").trim();
        if let Some(clean) = normalize_extracted_url(url_token) {
            if clean.starts_with("http://")
                || clean.starts_with("https://")
                || clean.starts_with("data:image/")
            {
                best = Some(clean);
            }
        }
    }
    best
}

pub fn extract_img_src_from_html(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    if let Some(img_idx) = lower.find("<img") {
        let tag_end_rel = lower[img_idx..].find('>').unwrap_or(lower.len() - img_idx);
        let tag_slice = &html[img_idx..img_idx + tag_end_rel];
        let tag_lower = &lower[img_idx..img_idx + tag_end_rel];

        for attr in ["src", "data-src", "data-original", "data-lazy-src"] {
            if let Some(val) = extract_attr_value(tag_slice, tag_lower, attr) {
                return Some(val);
            }
        }
        if let Some(srcset) = extract_attr_value(tag_slice, tag_lower, "srcset") {
            if let Some(val) = first_url_from_srcset(&srcset) {
                return Some(val);
            }
        }
    }
    if let Some(src_idx) = lower.find("<source") {
        let tag_end_rel = lower[src_idx..].find('>').unwrap_or(lower.len() - src_idx);
        let tag_slice = &html[src_idx..src_idx + tag_end_rel];
        let tag_lower = &lower[src_idx..src_idx + tag_end_rel];
        if let Some(srcset) = extract_attr_value(tag_slice, tag_lower, "srcset") {
            if let Some(val) = first_url_from_srcset(&srcset) {
                return Some(val);
            }
        }
    }
    None
}

pub fn detect_image_ext_from_bytes(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        return Some("png");
    }
    if bytes.len() >= 3 && bytes[0..3] == [0xFF, 0xD8, 0xFF] {
        return Some("jpg");
    }
    if bytes.len() >= 6 && (&bytes[0..6] == b"GIF87a" || &bytes[0..6] == b"GIF89a") {
        return Some("gif");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("webp");
    }
    if bytes.len() >= 12 && &bytes[4..8] == b"ftyp" {
        let brand = &bytes[8..12];
        if brand == b"avif" || brand == b"avis" {
            return Some("avif");
        }
        if brand == b"heic" || brand == b"heix" || brand == b"hevc" || brand == b"hevx" || brand == b"mif1" {
            return Some("heic");
        }
    }
    if bytes.len() >= 2 && &bytes[0..2] == b"BM" {
        return Some("bmp");
    }
    if bytes.len() >= 4
        && (&bytes[0..4] == b"II*\x00" || &bytes[0..4] == b"MM\x00*")
    {
        return Some("tiff");
    }
    if bytes.len() >= 4 && &bytes[0..4] == b"\x00\x00\x01\x00" {
        return Some("ico");
    }
    // Careful SVG detection: only match real SVG documents, never HTML/JSON.
    let head_len = bytes.len().min(512);
    if let Ok(head) = std::str::from_utf8(&bytes[..head_len]) {
        let trimmed = head.trim_start_matches('\u{feff}').trim_start();
        let lower = trimmed.to_ascii_lowercase();
        if lower.starts_with("<svg")
            || (lower.starts_with("<?xml") && lower.contains("<svg"))
        {
            return Some("svg");
        }
    }
    None
}

fn looks_like_image_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    let base = lower.split(&['?', '#'][..]).next().unwrap_or(&lower);
    if [
        ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".avif", ".heic", ".heif", ".tif",
        ".tiff", ".ico", ".svg",
    ]
    .iter()
    .any(|ext| base.ends_with(ext))
    {
        return true;
    }
    [
        "format=png",
        "format=jpg",
        "format=jpeg",
        "format=webp",
        "format=avif",
        "fm=jpg",
        "fm=png",
        "fm=webp",
        "fm=avif",
        "/_next/image",
        "zdn.vn/",
        "fbcdn.net/",
        "googleusercontent.com/",
        "twimg.com/",
        "pinimg.com/",
        "cdninstagram.com/",
        "imgur.com/",
        "redd.it/",
        "unsplash.com/",
        "pexels.com/",
    ]
    .iter()
    .any(|pat| lower.contains(pat))
}

fn probe_url_is_image(url: &str) -> bool {
    let out = Command::new("curl")
        .args([
            "-sSLI",
            "--connect-timeout",
            "2",
            "--max-time",
            "3",
            "-A",
            "Mozilla/5.0 (X11; Linux x86_64)",
            url,
        ])
        .output();
    let Ok(out) = out else {
        return false;
    };
    if !out.status.success() {
        return false;
    }
    let headers = String::from_utf8_lossy(&out.stdout).to_ascii_lowercase();
    // Inspect the last Content-Type header (after any redirects).
    headers
        .lines()
        .rev()
        .find(|line| line.starts_with("content-type:"))
        .map(|line| line.contains("image/"))
        .unwrap_or(false)
}

fn try_download_image_url(url: &str) -> Option<(Vec<u8>, &'static str, String)> {
    let out = Command::new("curl")
        .args([
            "-sS",
            "-L",
            "--connect-timeout",
            "3",
            "--max-time",
            "8",
            "--max-filesize",
            "15728640",
            "-A",
            "Mozilla/5.0 (X11; Linux x86_64)",
            "-H",
            "Accept: image/avif,image/webp,image/png,image/jpeg,image/svg+xml,image/*,*/*;q=0.8",
            url,
        ])
        .output()
        .ok()?;
    if !out.status.success() || out.stdout.is_empty() {
        return None;
    }
    let ext = detect_image_ext_from_bytes(&out.stdout)?;
    let raw_name = url
        .split(&['?', '#'][..])
        .next()
        .and_then(|s| s.rsplit('/').next())
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 80 && !s.contains(':'))
        .map(str::to_string)
        .unwrap_or_else(|| format!("image.{ext}"));
    let name = if raw_name.contains('.') {
        raw_name
    } else {
        format!("{raw_name}.{ext}")
    };
    Some((out.stdout, ext, name))
}

fn add_text_or_url_inner(
    app: &AppHandle,
    raw_text: &str,
    force_image_check: bool,
) -> Result<Vec<ShelfItem>, String> {
    let state = app.state::<ShelfState>();
    let trimmed = raw_text.trim();
    if trimmed.is_empty() {
        let items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        return Ok(items.clone());
    }

    if trimmed.starts_with("data:image/") && trimmed.contains(";base64,") {
        if let Ok(items) = add_image_data_url_inner(app, trimmed, None) {
            return Ok(items);
        }
    }

    if trimmed.starts_with("blob:") {
        return Err(
            "Ảnh blob từ web/PWA: hãy dùng Ctrl+V (hoặc Copy ảnh → Dán vào khay).".to_string(),
        );
    }

    // Extract local file:// URIs and/or http(s):// URLs from URI lists.
    if trimmed.starts_with("file://") {
        let mut local_paths = Vec::new();
        for line in trimmed.lines() {
            let l = line.trim();
            if let Some(rest) = l.strip_prefix("file://") {
                let decoded = urlencoding_decode_lossy(rest);
                let pb = PathBuf::from(decoded);
                if pb.exists() {
                    local_paths.push(pb);
                }
            }
        }
        if !local_paths.is_empty() {
            handle_dropped_paths(app, local_paths);
            let items = state
                .items
                .lock()
                .map_err(|_| "Shelf state lock failed.".to_string())?;
            return Ok(items.clone());
        }
    }

    let first_line = trimmed.lines().next().unwrap_or(trimmed).trim();
    let is_url = first_line.starts_with("http://") || first_line.starts_with("https://");
    if is_url && (force_image_check || looks_like_image_url(first_line) || probe_url_is_image(first_line)) {
        if let Some((bytes, ext, name)) = try_download_image_url(first_line) {
            return add_raw_image_bytes_inner(app, &bytes, ext, Some(&name));
        }
    }

    let kind = if is_url { "url" } else { "text" }.to_string();
    let id = next_item_id();

    let dir = shelf_tmp_dir();
    let _ = fs::create_dir_all(&dir);
    let ext = if is_url { "url.txt" } else { "txt" };
    let tmp_path = dir.join(format!("{id}.{ext}"));
    let _ = fs::write(&tmp_path, trimmed.as_bytes());
    let size_bytes = trimmed.len() as u64;

    let preview: String = first_line.chars().take(60).collect();
    let item = ShelfItem {
        id,
        kind,
        name: preview,
        path: Some(tmp_path.to_string_lossy().into_owned()),
        text: Some(trimmed.to_string()),
        size_bytes,
        created_at: now_secs(),
        is_temp: true,
    };

    let snapshot = {
        let mut items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        items.push(item);
        items.clone()
    };
    emit_shelf_updated(app, &snapshot);
    Ok(snapshot)
}

fn add_raw_image_bytes_inner(
    app: &AppHandle,
    bytes: &[u8],
    ext: &str,
    filename: Option<&str>,
) -> Result<Vec<ShelfItem>, String> {
    let state = app.state::<ShelfState>();
    let id = next_item_id();
    let dir = shelf_tmp_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create shelf_tmp: {e}"))?;
    let tmp_path = dir.join(format!("{id}.{ext}"));
    fs::write(&tmp_path, bytes).map_err(|e| format!("Failed to write staged image: {e}"))?;

    let name = filename
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| format!("image.{ext}"));

    let item = ShelfItem {
        id,
        kind: "image".to_string(),
        name,
        path: Some(tmp_path.to_string_lossy().into_owned()),
        text: None,
        size_bytes: bytes.len() as u64,
        created_at: now_secs(),
        is_temp: true,
    };

    let snapshot = {
        let mut items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        items.push(item);
        items.clone()
    };
    emit_shelf_updated(app, &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub async fn shelf_add_text_or_url(
    raw_text: String,
    app: AppHandle,
) -> Result<Vec<ShelfItem>, String> {
    let _ = app.emit("shelf-loading", true);
    let res = tauri::async_runtime::spawn_blocking(move || {
        let r = add_text_or_url_inner(&app, &raw_text, false);
        let _ = app.emit("shelf-loading", false);
        r
    })
    .await
    .map_err(|e| format!("Shelf task failed: {e}"))?;
    res
}

fn add_image_data_url_inner(
    app: &AppHandle,
    data_url: &str,
    filename: Option<&str>,
) -> Result<Vec<ShelfItem>, String> {
    let Some((header, b64)) = data_url.split_once(";base64,") else {
        return Err("Invalid base64 image data URL.".to_string());
    };
    let ext = if header.contains("jpeg") || header.contains("jpg") {
        "jpg"
    } else if header.contains("webp") {
        "webp"
    } else {
        "png"
    };
    let bytes = crate::base64_decode_bytes(b64)?;
    add_raw_image_bytes_inner(app, &bytes, ext, filename)
}

#[tauri::command]
pub fn shelf_add_image_data_url(
    data_url: String,
    filename: Option<String>,
    app: AppHandle,
) -> Result<Vec<ShelfItem>, String> {
    add_image_data_url_inner(&app, &data_url, filename.as_deref())
}

#[tauri::command]
pub fn shelf_add_from_clipboard(app: AppHandle) -> Result<Vec<ShelfItem>, String> {
    if let Ok(Some(img)) = core_clipboard::read_clipboard_image() {
        return add_raw_image_bytes_inner(&app, &img.png_bytes, "png", Some("clipboard.png"));
    }
    if let Ok(snap) = core_clipboard::read_clipboard() {
        if !snap.plain.trim().is_empty() {
            return add_text_or_url_inner(&app, &snap.plain, false);
        }
    }
    Err("Clipboard không có ảnh hoặc văn bản.".to_string())
}

#[tauri::command]
pub fn shelf_remove_item(
    id: String,
    app: AppHandle,
    state: State<'_, ShelfState>,
) -> Result<Vec<ShelfItem>, String> {
    let mut removed_temp_path: Option<String> = None;
    let snapshot = {
        let mut items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        if let Some(pos) = items.iter().position(|it| it.id == id) {
            let removed = items.remove(pos);
            if removed.is_temp {
                removed_temp_path = removed.path;
            }
        }
        items.clone()
    };
    if let Some(p) = removed_temp_path {
        let _ = fs::remove_file(p);
    }
    emit_shelf_updated(&app, &snapshot);
    if snapshot.is_empty() {
        schedule_hide_shelf_safe(&app, 180);
    }
    Ok(snapshot)
}

fn clear_shelf_inner(app: &AppHandle) -> Result<Vec<ShelfItem>, String> {
    let state = app.state::<ShelfState>();
    let temp_paths: Vec<String> = {
        let mut items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        let temps = items
            .iter()
            .filter(|it| it.is_temp)
            .filter_map(|it| it.path.clone())
            .collect();
        items.clear();
        temps
    };
    for p in temp_paths {
        let _ = fs::remove_file(p);
    }
    emit_shelf_updated(app, &[]);
    schedule_hide_shelf_safe(app, 180);
    Ok(Vec::new())
}

#[tauri::command]
pub fn shelf_clear(app: AppHandle) -> Result<Vec<ShelfItem>, String> {
    clear_shelf_inner(&app)
}

#[tauri::command]
pub async fn shelf_get_item_preview_data_url(
    id: String,
    state: State<'_, ShelfState>,
) -> Result<Option<String>, String> {
    let item = {
        let items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        items.iter().find(|it| it.id == id).cloned()
    };
    let Some(item) = item else {
        return Ok(None);
    };
    if item.kind != "image" {
        return Ok(None);
    }
    let Some(path_str) = item.path else {
        return Ok(None);
    };

    let res = tauri::async_runtime::spawn_blocking(move || {
        if let Some(thumb) = crate::generate_file_thumbnail_data_url(&path_str) {
            return Some(thumb);
        }
        let path = Path::new(&path_str);
        let meta = fs::metadata(path).ok()?;
        if meta.len() > 512 * 1024 {
            return None;
        }
        let bytes = fs::read(path).ok()?;
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let mime = match ext.as_str() {
            "jpg" | "jpeg" => "image/jpeg",
            "webp" => "image/webp",
            "gif" => "image/gif",
            "svg" => "image/svg+xml",
            _ => "image/png",
        };
        Some(format!(
            "data:{mime};base64,{}",
            crate::base64_encode_bytes(&bytes)
        ))
    })
    .await
    .unwrap_or(None);
    Ok(res)
}

fn copy_item_inner(item: &ShelfItem) -> Result<String, String> {
    if let Some(txt) = &item.text {
        core_clipboard::write_plain_text(txt)
            .map_err(|e| format!("Clipboard write failed: {e}"))?;
        return Ok("Copied text to clipboard".to_string());
    }
    if let Some(path) = &item.path {
        core_clipboard::write_plain_text(path)
            .map_err(|e| format!("Clipboard write failed: {e}"))?;
        return Ok("Copied file path to clipboard".to_string());
    }
    Err("Nothing to copy.".to_string())
}

fn open_item_inner(item: &ShelfItem) -> Result<(), String> {
    let target = item
        .text
        .as_ref()
        .filter(|t| t.starts_with("http://") || t.starts_with("https://"))
        .or(item.path.as_ref())
        .ok_or_else(|| "Item has no openable target.".to_string())?;

    Command::new("xdg-open")
        .arg(target)
        .spawn()
        .map_err(|e| format!("Failed to open item: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn shelf_copy_item(id: String, state: State<'_, ShelfState>) -> Result<String, String> {
    let item = {
        let items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        items
            .iter()
            .find(|it| it.id == id)
            .cloned()
            .ok_or_else(|| "Shelf item not found.".to_string())?
    };
    copy_item_inner(&item)
}

#[tauri::command]
pub fn shelf_open_item(id: String, state: State<'_, ShelfState>) -> Result<(), String> {
    let item = {
        let items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        items
            .iter()
            .find(|it| it.id == id)
            .cloned()
            .ok_or_else(|| "Shelf item not found.".to_string())?
    };
    open_item_inner(&item)
}

fn find_asset_converter_backend() -> Option<PathBuf> {
    if let Ok(home) = env::var("HOME") {
        let user_ext = PathBuf::from(home)
            .join(".config/productivity-suite/extensions/asset-converter/backend.py");
        if user_ext.is_file() {
            return Some(user_ext);
        }
    }
    let sys_ext = PathBuf::from("/usr/share/productivity-suite/extensions-templates/asset-converter/backend.py");
    if sys_ext.is_file() {
        return Some(sys_ext);
    }
    let dev_ext = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../extensions-templates/asset-converter/backend.py");
    if dev_ext.is_file() {
        return Some(dev_ext);
    }
    None
}

fn is_convertible_extension(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|s| s.to_str()) else {
        return false;
    };
    matches!(
        ext.to_ascii_lowercase().as_str(),
        "png"
            | "jpg"
            | "jpeg"
            | "webp"
            | "bmp"
            | "gif"
            | "tif"
            | "tiff"
            | "svg"
            | "pdf"
            | "docx"
            | "doc"
            | "odt"
            | "rtf"
    )
}

fn default_downloads_dir() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        let dl = PathBuf::from(home).join("Downloads");
        if dl.is_dir() || fs::create_dir_all(&dl).is_ok() {
            return dl;
        }
    }
    shelf_tmp_dir()
}

fn reveal_item_in_folder(item: &ShelfItem) -> Result<(), String> {
    let p_str = item
        .path
        .as_deref()
        .ok_or_else(|| "Item chưa có đường dẫn file.".to_string())?;
    let path = Path::new(p_str);
    if Command::new("nautilus")
        .arg("--select")
        .arg(path)
        .spawn()
        .is_ok()
    {
        return Ok(());
    }
    let dir = path.parent().unwrap_or(path);
    Command::new("xdg-open")
        .arg(dir)
        .spawn()
        .map_err(|e| format!("Không mở được thư mục: {e}"))?;
    Ok(())
}

pub fn run_asset_converter_on_shelf(app: AppHandle, intent: String, format: String) {
    let Some(backend) = find_asset_converter_backend() else {
        let _ = app.emit("shelf-toast", "Chưa tìm thấy extension Asset Converter.");
        return;
    };

    let tmp_dir = shelf_tmp_dir();
    let targets: Vec<(String, String, String, u64, bool)> = {
        let state = app.state::<ShelfState>();
        let Ok(items) = state.items.lock() else {
            return;
        };
        items
            .iter()
            .filter_map(|it| {
                let p = it.path.as_deref()?;
                let pb = Path::new(p);
                if pb.is_file() && is_convertible_extension(pb) {
                    let is_staged_temp = it.is_temp || pb.starts_with(&tmp_dir);
                    Some((it.id.clone(), p.to_string(), it.name.clone(), it.size_bytes, is_staged_temp))
                } else {
                    None
                }
            })
            .collect()
    };

    if targets.is_empty() {
        let _ = app.emit("shelf-toast", "Không có ảnh/PDF/Word phù hợp để xử lý.");
        return;
    }

    let _ = app.emit("shelf-toast", "Đang xử lý bằng Asset Studio...");
    let _ = app.emit("shelf-loading", true);
    let all_real_files = targets.iter().all(|t| !t.4);
    let out_mode = if all_real_files { "alongside" } else { "custom" };
    let fallback_dir = default_downloads_dir();

    tauri::async_runtime::spawn_blocking(move || {
        let payload_items: Vec<serde_json::Value> = targets
            .iter()
            .map(|(_, path, name, size, _)| {
                serde_json::json!({
                    "path": path,
                    "name": name,
                    "orig_bytes": size,
                })
            })
            .collect();

        let payload = serde_json::json!({
            "items": payload_items,
            "intent": intent,
            "format": format,
            "quality": 82,
            "tiny_png": true,
            "jpg_progressive": true,
            "pdf_preset": "ebook",
            "out_mode": out_mode,
            "out_dir": fallback_dir.to_string_lossy(),
        });

        let query = format!("convert:{}", payload);
        let output = Command::new("python3")
            .arg(&backend)
            .arg(&query)
            .output();

        let Ok(out) = output else {
            let _ = app.emit("shelf-toast", "Không chạy được python3 Asset Converter.");
            return;
        };
        if !out.status.success() {
            let _ = app.emit("shelf-loading", false);
            let err = String::from_utf8_lossy(&out.stderr);
            let _ = app.emit("shelf-toast", format!("Lỗi Asset Studio: {}", err.trim()));
            return;
        }

        let Ok(json) = serde_json::from_slice::<serde_json::Value>(&out.stdout) else {
            let _ = app.emit("shelf-loading", false);
            let _ = app.emit("shelf-toast", "Asset Studio trả về dữ liệu không hợp lệ.");
            return;
        };

        if !json.get("ok").and_then(|v| v.as_bool()).unwrap_or(false) {
            let _ = app.emit("shelf-loading", false);
            let msg = json
                .get("error")
                .and_then(|v| v.as_str())
                .unwrap_or("Xử lý thất bại.");
            let _ = app.emit("shelf-toast", msg);
            return;
        }

        let results = json
            .get("results")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();

        let mut ok_count = 0usize;
        let mut last_out_dir = String::new();
        let mut old_temps = Vec::new();
        let state = app.state::<ShelfState>();
        let snapshot = {
            let Ok(mut items) = state.items.lock() else {
                return;
            };
            for ((item_id, _, _, _, _), res) in targets.iter().zip(results.iter()) {
                if !res.get("ok").and_then(|v| v.as_bool()).unwrap_or(false) {
                    continue;
                }
                let Some(out_path) = res.get("out_path").and_then(|v| v.as_str()) else {
                    continue;
                };
                let out_name = res
                    .get("out_name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("converted")
                    .to_string();
                let out_bytes = res
                    .get("out_bytes")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(0);

                if let Some(parent_name) = Path::new(out_path)
                    .parent()
                    .and_then(|p| p.file_name())
                    .and_then(|s| s.to_str())
                {
                    last_out_dir = parent_name.to_string();
                }

                if let Some(it) = items.iter_mut().find(|x| &x.id == item_id) {
                    if it.is_temp {
                        if let Some(old_p) = it.path.take() {
                            old_temps.push(old_p);
                        }
                    }
                    it.path = Some(out_path.to_string());
                    it.name = out_name;
                    it.size_bytes = out_bytes;
                    it.is_temp = false;
                    it.text = None;
                    it.kind = if is_image_extension(Path::new(out_path)) {
                        "image".to_string()
                    } else {
                        "file".to_string()
                    };
                    ok_count += 1;
                }
            }
            items.clone()
        };

        for p in old_temps {
            let _ = fs::remove_file(p);
        }

        let _ = app.emit("shelf-loading", false);
        if ok_count > 0 {
            emit_shelf_updated(&app, &snapshot);
            let saved_pct = json
                .get("total_saved_pct")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let dest_hint = if last_out_dir.is_empty() {
                String::new()
            } else {
                format!(" → {last_out_dir}")
            };
            let msg = if saved_pct > 0.0 {
                format!("Đã xử lý {ok_count} file (-{saved_pct:.0}%){dest_hint}")
            } else {
                format!("Đã xử lý {ok_count} file{dest_hint}")
            };
            let _ = app.emit("shelf-toast", msg);
        } else {
            let first_err = results
                .iter()
                .find_map(|r| r.get("error").and_then(|v| v.as_str()))
                .unwrap_or("Không thể xử lý file đã chọn.");
            let _ = app.emit("shelf-toast", first_err);
        }
    });
}

#[tauri::command]
pub fn shelf_popup_menu(x: Option<i32>, y: Option<i32>, app: AppHandle) {
    #[cfg(target_os = "linux")]
    {
        let app_handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            use gtk::gdk::prelude::SeatExt;
            use gtk::prelude::{
                CheckMenuItemExt, GtkMenuExt, GtkMenuItemExt, MenuShellExt, ObjectExt, WidgetExt,
            };

            let Some(win) = app_handle.get_webview_window("shelf") else {
                return;
            };
            let Ok(gtk_win) = win.gtk_window() else {
                return;
            };
            let Some(gdk_win) = gtk_win.window() else {
                return;
            };

            let state = app_handle.state::<ShelfState>();
            let items_snapshot = state
                .items
                .lock()
                .map(|g| g.clone())
                .unwrap_or_default();
            let has_items = !items_snapshot.is_empty();
            let has_convertible = items_snapshot.iter().any(|it| {
                it.path
                    .as_deref()
                    .map(|p| is_convertible_extension(Path::new(p)))
                    .unwrap_or(false)
            });
            let wiggle_on = state.wiggle_enabled.load(Ordering::Relaxed);
            let pinned = win.is_always_on_top().unwrap_or(true);

            let menu = gtk::Menu::new();

            if has_items {
                let expand_item = gtk::MenuItem::with_label("Xem danh sách / Lưới");
                let app_exp = app_handle.clone();
                expand_item.connect_activate(move |_| {
                    let _ = app_exp.emit("shelf-toggle-expand", ());
                });
                menu.append(&expand_item);
            }

            if has_convertible {
                let conv_root = gtk::MenuItem::with_label("Nén / Convert (Asset Studio)");
                let sub = gtk::Menu::new();
                let actions = [
                    ("Nén nhẹ (Ảnh / PDF)", "compress", "auto"),
                    ("Chuyển sang WebP", "convert", "webp"),
                    ("Chuyển sang PNG", "convert", "png"),
                    ("Chuyển sang JPEG", "convert", "jpeg"),
                    ("Chuyển sang PDF (Word)", "convert", "pdf"),
                ];
                for (label, intent, fmt) in actions {
                    let mi = gtk::MenuItem::with_label(label);
                    let app_act = app_handle.clone();
                    let intent_s = intent.to_string();
                    let fmt_s = fmt.to_string();
                    mi.connect_activate(move |_| {
                        run_asset_converter_on_shelf(
                            app_act.clone(),
                            intent_s.clone(),
                            fmt_s.clone(),
                        );
                    });
                    sub.append(&mi);
                }
                conv_root.set_submenu(Some(&sub));
                menu.append(&conv_root);
            }

            let paste_item = gtk::MenuItem::with_label("Dán từ Clipboard (Ctrl+V)");
            let app_paste = app_handle.clone();
            paste_item.connect_activate(move |_| {
                if let Err(err) = shelf_add_from_clipboard(app_paste.clone()) {
                    let _ = app_paste.emit("shelf-toast", err);
                }
            });
            menu.append(&paste_item);

            if let Some(top_item) = items_snapshot.last().cloned() {
                let copy_item = gtk::MenuItem::with_label("Copy nội dung");
                let app_cp = app_handle.clone();
                let item_cp = top_item.clone();
                copy_item.connect_activate(move |_| match copy_item_inner(&item_cp) {
                    Ok(msg) => {
                        let _ = app_cp.emit("shelf-toast", msg);
                    }
                    Err(e) => {
                        let _ = app_cp.emit("shelf-toast", e);
                    }
                });
                menu.append(&copy_item);

                let open_item = gtk::MenuItem::with_label("Mở bằng app mặc định");
                let app_op = app_handle.clone();
                let item_op = top_item.clone();
                open_item.connect_activate(move |_| {
                    if let Err(e) = open_item_inner(&item_op) {
                        let _ = app_op.emit("shelf-toast", e);
                    }
                });
                menu.append(&open_item);

                if top_item.path.is_some() {
                    let reveal_item = gtk::MenuItem::with_label("Mở thư mục chứa file");
                    let app_rev = app_handle.clone();
                    let item_rev = top_item;
                    reveal_item.connect_activate(move |_| {
                        if let Err(e) = reveal_item_in_folder(&item_rev) {
                            let _ = app_rev.emit("shelf-toast", e);
                        }
                    });
                    menu.append(&reveal_item);
                }
            }

            menu.append(&gtk::SeparatorMenuItem::new());

            let wiggle_item = gtk::CheckMenuItem::with_label("Lắc chuột để mở (Wiggle)");
            wiggle_item.set_active(wiggle_on);
            let app_wig = app_handle.clone();
            wiggle_item.connect_toggled(move |chk| {
                let active = chk.is_active();
                crate::set_wiggle_setting_persisted(&app_wig, active);
                let _ = app_wig.emit(
                    "shelf-toast",
                    if active { "Đã bật Wiggle" } else { "Đã tắt Wiggle" },
                );
            });
            menu.append(&wiggle_item);

            let pin_item = gtk::CheckMenuItem::with_label("Luôn nổi trên cùng");
            pin_item.set_active(pinned);
            let win_pin = win.clone();
            pin_item.connect_toggled(move |chk| {
                let _ = win_pin.set_always_on_top(chk.is_active());
            });
            menu.append(&pin_item);

            if has_items {
                menu.append(&gtk::SeparatorMenuItem::new());
                let clear_item = gtk::MenuItem::with_label("Xóa khay");
                let app_clr = app_handle.clone();
                clear_item.connect_activate(move |_| {
                    let _ = clear_shelf_inner(&app_clr);
                });
                menu.append(&clear_item);
            }

            menu.set_property("attach-widget", &gtk_win);
            ACTIVE_SHELF_MENU.with(|cell| {
                *cell.borrow_mut() = Some(menu.clone());
            });
            menu.show_all();

            let mut event = gtk::gdk::Event::new(gtk::gdk::EventType::ButtonPress);
            event.set_device(
                gdk_win
                    .display()
                    .default_seat()
                    .and_then(|s| s.pointer())
                    .as_ref(),
            );
            let px = x.unwrap_or(170).max(4);
            let py = y.unwrap_or(32).max(4);
            menu.popup_at_rect(
                &gdk_win,
                &gtk::gdk::Rectangle::new(px, py, 0, 0),
                gtk::gdk::Gravity::NorthWest,
                gtk::gdk::Gravity::NorthWest,
                Some(&event),
            );
        });
    }
}

#[tauri::command]
pub fn shelf_get_wiggle_enabled(state: State<'_, ShelfState>) -> bool {
    state.wiggle_enabled.load(Ordering::Relaxed)
}

#[tauri::command]
pub fn shelf_set_wiggle_enabled(enabled: bool, app: AppHandle) -> bool {
    crate::set_wiggle_setting_persisted(&app, enabled);
    enabled
}

/// Initiate a native GTK3 OS drag-out session (`text/uri-list` + `UTF8_STRING`)
/// so the user can drop Shelf items directly into Nautilus, Telegram, Chrome, or Slack.
#[tauri::command]
pub fn shelf_start_drag_out(
    ids: Vec<String>,
    app: AppHandle,
    state: State<'_, ShelfState>,
) -> Result<(), String> {
    let selected: Vec<ShelfItem> = {
        let items = state
            .items
            .lock()
            .map_err(|_| "Shelf state lock failed.".to_string())?;
        if ids.is_empty() {
            items.clone()
        } else {
            items
                .iter()
                .filter(|it| ids.iter().any(|id| id == &it.id))
                .cloned()
                .collect()
        }
    };

    if selected.is_empty() {
        return Err("No items selected to drag.".to_string());
    }

    let uris: Vec<String> = selected
        .iter()
        .filter_map(|it| it.path.as_deref())
        .map(path_to_file_uri)
        .collect();

    let text_parts: Vec<String> = selected
        .iter()
        .filter_map(|it| it.text.clone().or_else(|| it.path.clone()))
        .collect();
    let fallback_text = if text_parts.is_empty() {
        None
    } else {
        Some(text_parts.join("\n"))
    };

    let dragged_ids: Vec<String> = selected.iter().map(|it| it.id.clone()).collect();
    if let Ok(mut guard) = state.pending_drag_uris.lock() {
        *guard = uris;
    }
    if let Ok(mut guard) = state.pending_drag_text.lock() {
        *guard = fallback_text;
    }
    if let Ok(mut guard) = state.pending_drag_ids.lock() {
        *guard = dragged_ids;
    }
    state.last_drag_failed.store(false, Ordering::SeqCst);

    #[cfg(target_os = "linux")]
    {
        let app_handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            use gtk::prelude::WidgetExt;

            let Some(win) = app_handle.get_webview_window("shelf") else {
                return;
            };
            let Ok(gtk_win) = win.gtk_window() else {
                return;
            };
            let st = app_handle.state::<ShelfState>();
            if st
                .drag_signal_connected
                .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                .is_ok()
            {
                let uris_arc = st.pending_drag_uris.clone();
                let text_arc = st.pending_drag_text.clone();
                gtk_win.connect_drag_data_get(move |_widget, _ctx, selection_data, info, _time| {
                    if info == 0 {
                        if let Ok(uris) = uris_arc.lock() {
                            if !uris.is_empty() {
                                let refs: Vec<&str> = uris.iter().map(String::as_str).collect();
                                let _ = selection_data.set_uris(&refs);
                                return;
                            }
                        }
                    }
                    if let Ok(txt_guard) = text_arc.lock() {
                        if let Some(txt) = txt_guard.as_deref() {
                            let _ = selection_data.set_text(txt);
                        }
                    }
                });

                let failed_for_fail = st.last_drag_failed.clone();
                gtk_win.connect_drag_failed(move |_widget, _ctx, _result| {
                    failed_for_fail.store(true, Ordering::SeqCst);
                    gtk::glib::Propagation::Proceed
                });

                let app_for_end = app_handle.clone();
                let ids_for_end = st.pending_drag_ids.clone();
                let failed_for_end = st.last_drag_failed.clone();
                gtk_win.connect_drag_end(move |_widget, _ctx| {
                    let failed = failed_for_end.swap(false, Ordering::SeqCst);
                    if !failed {
                        let dragged_ids: Vec<String> = ids_for_end
                            .lock()
                            .map(|mut g| std::mem::take(&mut *g))
                            .unwrap_or_default();
                        if !dragged_ids.is_empty() {
                            let st_end = app_for_end.state::<ShelfState>();
                            let mut removed_temps = Vec::new();
                            let snapshot = st_end.items.lock().ok().map(|mut items| {
                                items.retain(|it| {
                                    let drop_it = dragged_ids.iter().any(|id| id == &it.id);
                                    if drop_it && it.is_temp {
                                        if let Some(p) = &it.path {
                                            removed_temps.push(p.clone());
                                        }
                                    }
                                    !drop_it
                                });
                                items.clone()
                            });
                            for p in removed_temps {
                                let _ = fs::remove_file(p);
                            }
                            if let Some(snap) = snapshot {
                                emit_shelf_updated(&app_for_end, &snap);
                                if snap.is_empty() {
                                    schedule_hide_shelf_safe(&app_for_end, 180);
                                }
                            }
                        }
                    }
                    let _ = app_for_end.emit("shelf-drag-out-finished", ());
                });
            }

            let targets = gtk::TargetList::new(&[
                gtk::TargetEntry::new("text/uri-list", gtk::TargetFlags::empty(), 0),
                gtk::TargetEntry::new("UTF8_STRING", gtk::TargetFlags::empty(), 1),
                gtk::TargetEntry::new("text/plain", gtk::TargetFlags::empty(), 1),
            ]);
            let _ = gtk_win.drag_begin_with_coordinates(
                &targets,
                gtk::gdk::DragAction::COPY | gtk::gdk::DragAction::MOVE,
                1,
                None,
                -1,
                -1,
            );
        });
    }

    Ok(())
}

fn urlencoding_decode_lossy(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((h << 4) | l);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_path_to_file_uri_encodes_spaces_and_utf8() {
        assert_eq!(
            path_to_file_uri("/home/user/My Docs/báo cáo.pdf"),
            "file:///home/user/My%20Docs/b%C3%A1o%20c%C3%A1o.pdf"
        );
    }

    #[test]
    fn test_urlencoding_decode_lossy_roundtrip() {
        assert_eq!(
            urlencoding_decode_lossy("/home/user/My%20Docs/test%201.png"),
            "/home/user/My Docs/test 1.png"
        );
    }

    #[test]
    fn test_detect_extended_image_formats() {
        assert_eq!(detect_image_ext_from_bytes(b"\x00\x00\x00\x1cftypavif\x00\x00\x00\x00"), Some("avif"));
        assert_eq!(detect_image_ext_from_bytes(b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00"), Some("heic"));
        assert_eq!(detect_image_ext_from_bytes(b"BM\x36\x00\x00\x00"), Some("bmp"));
        assert_eq!(detect_image_ext_from_bytes(b"II*\x00\x08\x00\x00\x00"), Some("tiff"));
        assert_eq!(detect_image_ext_from_bytes(b"MM\x00*\x00\x00\x00\x08"), Some("tiff"));
        assert_eq!(detect_image_ext_from_bytes(b"\x00\x00\x01\x00\x01\x00"), Some("ico"));
        assert_eq!(detect_image_ext_from_bytes(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>"), Some("svg"));
        assert_eq!(detect_image_ext_from_bytes(b"<?xml version='1.0'?><svg></svg>"), Some("svg"));
        // Must NOT false-positive on HTML/JSON
        assert_eq!(detect_image_ext_from_bytes(b"<!DOCTYPE html><html><svg></svg></html>"), None);
        assert_eq!(detect_image_ext_from_bytes(b"{\"ok\":true}"), None);
    }

    #[test]
    fn test_extract_img_src_variants() {
        assert_eq!(
            extract_img_src_from_html(r#"<img src="https://cdn.example.com/a.jpg?x=1&amp;y=2">"#).as_deref(),
            Some("https://cdn.example.com/a.jpg?x=1&y=2")
        );
        assert_eq!(
            extract_img_src_from_html(r#"<img src="//cdn.example.com/b.webp">"#).as_deref(),
            Some("https://cdn.example.com/b.webp")
        );
        assert_eq!(
            extract_img_src_from_html(r#"<img data-src="https://cdn.example.com/lazy.png">"#).as_deref(),
            Some("https://cdn.example.com/lazy.png")
        );
        assert_eq!(
            extract_img_src_from_html(r#"<picture><source srcset="https://cdn.example.com/1x.avif 1x, https://cdn.example.com/2x.avif 2x"></picture>"#).as_deref(),
            Some("https://cdn.example.com/2x.avif")
        );
    }

    #[test]
    fn test_looks_like_image_url_cdns() {
        assert!(looks_like_image_url("https://pbs.twimg.com/media/Abc123?format=avif&name=large"));
        assert!(looks_like_image_url("https://i.pinimg.com/originals/aa/bb/cc"));
        assert!(looks_like_image_url("https://example.com/_next/image?url=%2Fhero.png&w=1080"));
        assert!(!looks_like_image_url("https://github.com/openai/openai-cookbook"));
    }

    #[test]
    fn test_decode_moz_utf16_or_utf8() {
        let utf16_bytes: Vec<u8> = "https://scontent.example/a.jpg\nTitle"
            .encode_utf16()
            .flat_map(|u| u.to_le_bytes())
            .collect();
        assert_eq!(
            decode_moz_utf16_or_utf8(&utf16_bytes).as_deref(),
            Some("https://scontent.example/a.jpg\nTitle")
        );
        assert_eq!(
            decode_moz_utf16_or_utf8(b"https://scontent.example/b.png").as_deref(),
            Some("https://scontent.example/b.png")
        );
    }

    #[test]
    fn test_extract_img_src_from_html() {
        let html = r#"<div class="msg"><IMG alt="x" src="https://example.com/a.png" /></div>"#;
        assert_eq!(
            extract_img_src_from_html(html).as_deref(),
            Some("https://example.com/a.png")
        );
    }

    #[test]
    fn test_detect_image_ext_from_bytes() {
        assert_eq!(detect_image_ext_from_bytes(b"\x89PNG\r\n\x1a\nxxxx"), Some("png"));
        assert_eq!(detect_image_ext_from_bytes(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("jpg"));
        assert_eq!(detect_image_ext_from_bytes(b"RIFF1234WEBP"), Some("webp"));
        assert_eq!(detect_image_ext_from_bytes(b"GIF89a..."), Some("gif"));
        assert_eq!(detect_image_ext_from_bytes(b"<html>hello</html>"), None);
    }
}
