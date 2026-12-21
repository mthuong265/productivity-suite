//! Shared cross-platform Rich Text clipboard engine.
//! Provides a single clipboard abstraction for all modules in the Productivity Suite.

use arboard::{Clipboard, ImageData};
use image::{ImageFormat, RgbaImage};
use std::borrow::Cow;
use std::io::Cursor;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};

/// Persistent clipboard handle so X11/Wayland ownership stays alive for the lifetime of the app.
static CLIPBOARD: OnceLock<Mutex<Option<Clipboard>>> = OnceLock::new();

fn with_clipboard<T>(f: impl FnOnce(&mut Clipboard) -> Result<T, String>) -> Result<T, String> {
    let lock = CLIPBOARD.get_or_init(|| Mutex::new(None));
    let mut guard = lock
        .lock()
        .map_err(|_| "Clipboard mutex poisoned.".to_string())?;
    if guard.is_none() {
        *guard = Some(Clipboard::new().map_err(|e| format!("Failed to open clipboard: {e}"))?);
    }
    f(guard.as_mut().unwrap())
}

/// Snapshot of clipboard contents read from the OS.
#[derive(Debug, Clone, Default)]
pub struct ClipboardSnapshot {
    pub html: Option<String>,
    pub plain: String,
}

/// Captured clipboard image encoded as PNG bytes.
#[derive(Debug, Clone)]
pub struct ClipboardImage {
    pub width: usize,
    pub height: usize,
    pub png_bytes: Vec<u8>,
}

/// Read both optional `text/html` (when available on Linux via xclip/wl-paste) and `text/plain`.
pub fn read_clipboard() -> Result<ClipboardSnapshot, String> {
    let plain = with_clipboard(|cb| Ok(cb.get_text().unwrap_or_default()))?;
    let html = read_html_best_effort();
    Ok(ClipboardSnapshot { html, plain })
}

/// Fast sample hash of raw RGBA bytes so unchanged clipboard images skip PNG encoding.
fn fast_rgba_sample_hash(bytes: &[u8]) -> u64 {
    let len = bytes.len();
    let mut h: u64 = 0xcbf29ce484222325 ^ (len as u64);
    if len == 0 {
        return h;
    }
    let step = (len / 64).max(1);
    let mut i = 0;
    while i < len {
        h ^= bytes[i] as u64;
        h = h.wrapping_mul(0x100000001b3);
        i += step;
    }
    h
}

/// Read an image from the OS clipboard ONLY if its raw `(width, height, sample_hash)` changed
/// compared to `last_raw_sig`. Avoids expensive multi-MB PNG encoding every poll cycle.
pub fn read_clipboard_image_if_new(
    last_raw_sig: &mut Option<(usize, usize, u64)>,
) -> Result<Option<ClipboardImage>, String> {
    with_clipboard(|cb| {
        let Ok(img) = cb.get_image() else {
            *last_raw_sig = None;
            return Ok(None);
        };
        if img.width == 0 || img.height == 0 {
            *last_raw_sig = None;
            return Ok(None);
        }
        let raw_bytes = img.bytes.into_owned();
        let sig = (img.width, img.height, fast_rgba_sample_hash(&raw_bytes));
        if *last_raw_sig == Some(sig) {
            return Ok(None);
        }
        let Some(rgba) = RgbaImage::from_raw(img.width as u32, img.height as u32, raw_bytes) else {
            return Ok(None);
        };
        let mut cursor = Cursor::new(Vec::new());
        rgba.write_to(&mut cursor, ImageFormat::Png)
            .map_err(|e| format!("Failed to encode clipboard image as PNG: {e}"))?;
        *last_raw_sig = Some(sig);
        Ok(Some(ClipboardImage {
            width: img.width,
            height: img.height,
            png_bytes: cursor.into_inner(),
        }))
    })
}

/// Read an image from the OS clipboard (if present) and encode it to PNG bytes.
pub fn read_clipboard_image() -> Result<Option<ClipboardImage>, String> {
    with_clipboard(|cb| {
        let Ok(img) = cb.get_image() else {
            return Ok(None);
        };
        if img.width == 0 || img.height == 0 {
            return Ok(None);
        }
        let Some(rgba) = RgbaImage::from_raw(
            img.width as u32,
            img.height as u32,
            img.bytes.into_owned(),
        ) else {
            return Ok(None);
        };
        let mut cursor = Cursor::new(Vec::new());
        rgba.write_to(&mut cursor, ImageFormat::Png)
            .map_err(|e| format!("Failed to encode clipboard image as PNG: {e}"))?;
        Ok(Some(ClipboardImage {
            width: img.width,
            height: img.height,
            png_bytes: cursor.into_inner(),
        }))
    })
}

/// Write a PNG byte buffer back to the OS clipboard as an image.
pub fn write_image_png(png_bytes: &[u8]) -> Result<(), String> {
    let decoded = image::load_from_memory_with_format(png_bytes, ImageFormat::Png)
        .map_err(|e| format!("Failed to decode PNG image: {e}"))?
        .to_rgba8();
    let (w, h) = decoded.dimensions();
    let img_data = ImageData {
        width: w as usize,
        height: h as usize,
        bytes: Cow::Owned(decoded.into_raw()),
    };
    with_clipboard(|cb| {
        cb.set_image(img_data)
            .map_err(|e| format!("Failed to set clipboard image: {e}"))
    })
}

/// Write plain text to the OS clipboard without wrapping in HTML.
pub fn write_plain_text(plain: &str) -> Result<(), String> {
    with_clipboard(|cb| {
        cb.set_text(plain.to_string())
            .map_err(|e| format!("Failed to set clipboard text: {e}"))
    })
}

/// Write Rich Text HTML + plain-text fallback to the OS clipboard natively.
pub fn write_rich_html(html: &str, alt_plain: &str) -> Result<(), String> {
    with_clipboard(|cb| {
        cb.set_html(html, Some(alt_plain))
            .map_err(|e| format!("Failed to set HTML clipboard: {e}"))
    })
}

#[cfg(target_os = "linux")]
fn read_html_best_effort() -> Option<String> {
    if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        if let Ok(out) = Command::new("timeout")
            .args(["-k", "0.05", "0.08", "wl-paste", "--type", "text/html"])
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).into_owned();
                if !s.is_empty() {
                    return Some(s);
                }
            }
            return None;
        }
    }

    if let Ok(out) = Command::new("timeout")
        .args([
            "-k",
            "0.05",
            "0.08",
            "xclip",
            "-selection",
            "clipboard",
            "-o",
            "-t",
            "text/html",
        ])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
    {
        if out.status.success() {
            let s = String::from_utf8_lossy(&out.stdout).into_owned();
            if !s.is_empty() {
                return Some(s);
            }
        }
    }
    None
}

#[cfg(not(target_os = "linux"))]
fn read_html_best_effort() -> Option<String> {
    None
}
