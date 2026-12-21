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

/// Read plain text only from the OS clipboard (`text/plain`).
pub fn read_clipboard_plain_only() -> Result<String, String> {
    with_clipboard(|cb| Ok(cb.get_text().unwrap_or_default()))
}

/// Read optional `text/html` from the OS clipboard without spawning `xclip`.
pub fn read_clipboard_html_only() -> Option<String> {
    read_html_best_effort()
}

/// Read both optional `text/html` (when available on Linux) and `text/plain`.
pub fn read_clipboard() -> Result<ClipboardSnapshot, String> {
    let plain = read_clipboard_plain_only()?;
    let html = read_clipboard_html_only();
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
mod x11_selection {
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use x11rb::connection::Connection;
    use x11rb::protocol::xproto::{
        AtomEnum, ConnectionExt, CreateWindowAux, WindowClass,
    };
    use x11rb::protocol::Event;
    use x11rb::rust_connection::RustConnection;

    struct PersistentX11Reader {
        conn: RustConnection,
        win: u32,
        clipboard: u32,
        primary: u32,
        utf8_string: u32,
        text_html: u32,
        incr: u32,
        prop: u32,
    }

    impl PersistentX11Reader {
        fn connect() -> Option<Self> {
            let (conn, screen_num) = RustConnection::connect(None).ok()?;
            let root = conn.setup().roots.get(screen_num)?.root;
            let win = conn.generate_id().ok()?;
            let aux = CreateWindowAux::new();
            conn.create_window(
                0,
                win,
                root,
                -10,
                -10,
                1,
                1,
                0,
                WindowClass::INPUT_ONLY,
                0,
                &aux,
            )
            .ok()?;

            let clipboard = conn.intern_atom(false, b"CLIPBOARD").ok()?.reply().ok()?.atom;
            let primary = conn.intern_atom(false, b"PRIMARY").ok()?.reply().ok()?.atom;
            let utf8_string = conn.intern_atom(false, b"UTF8_STRING").ok()?.reply().ok()?.atom;
            let text_html = conn.intern_atom(false, b"text/html").ok()?.reply().ok()?.atom;
            let incr = conn.intern_atom(false, b"INCR").ok()?.reply().ok()?.atom;
            let prop = conn.intern_atom(false, b"_PS_SEL_DATA").ok()?.reply().ok()?.atom;
            let _ = conn.flush();

            Some(Self {
                conn,
                win,
                clipboard,
                primary,
                utf8_string,
                text_html,
                incr,
                prop,
            })
        }

        fn read_selection(
            &mut self,
            selection: u32,
            target: u32,
            max_wait_ms: u64,
            max_bytes: usize,
        ) -> Result<Option<String>, ()> {
            let owner = self
                .conn
                .get_selection_owner(selection)
                .map_err(|_| ())?
                .reply()
                .map_err(|_| ())?
                .owner;
            if owner == 0 {
                return Ok(None);
            }

            while let Ok(Some(_)) = self.conn.poll_for_event() {}
            let _ = self.conn.delete_property(self.win, self.prop);
            self.conn
                .convert_selection(self.win, selection, target, self.prop, x11rb::CURRENT_TIME)
                .map_err(|_| ())?;
            self.conn.flush().map_err(|_| ())?;

            let deadline = Instant::now() + Duration::from_millis(max_wait_ms);
            loop {
                match self.conn.poll_for_event() {
                    Ok(Some(Event::SelectionNotify(ev)))
                        if ev.requestor == self.win && ev.selection == selection =>
                    {
                        if ev.property == 0 {
                            return Ok(None);
                        }
                        let reply = self
                            .conn
                            .get_property(
                                true,
                                self.win,
                                self.prop,
                                AtomEnum::ANY,
                                0,
                                (max_bytes / 4) as u32,
                            )
                            .map_err(|_| ())?
                            .reply()
                            .map_err(|_| ())?;
                        if reply.type_ == self.incr || reply.value.is_empty() {
                            return Ok(None);
                        }
                        return Ok(Some(String::from_utf8_lossy(&reply.value).into_owned()));
                    }
                    Ok(Some(_)) => continue,
                    Ok(None) => {
                        if Instant::now() >= deadline {
                            // Never destroy self.win on timeout: any late SelectionNotify
                            // from Mutter lands harmlessly on this persistent window.
                            return Ok(None);
                        }
                        std::thread::sleep(Duration::from_millis(2));
                    }
                    Err(_) => return Err(()),
                }
            }
        }
    }

    static X11_READER: OnceLock<Mutex<Option<PersistentX11Reader>>> = OnceLock::new();

    fn with_reader(f: impl FnOnce(&mut PersistentX11Reader) -> Result<Option<String>, ()>) -> Option<String> {
        let lock = X11_READER.get_or_init(|| Mutex::new(None));
        let mut guard = lock.lock().ok()?;
        if guard.is_none() {
            *guard = PersistentX11Reader::connect();
        }
        let reader = guard.as_mut()?;
        match f(reader) {
            Ok(val) => val,
            Err(()) => {
                *guard = None;
                None
            }
        }
    }

    pub fn read_clipboard_html(max_wait_ms: u64) -> Option<String> {
        with_reader(|r| r.read_selection(r.clipboard, r.text_html, max_wait_ms, 512 * 1024))
    }

    pub fn read_primary_utf8(max_wait_ms: u64) -> Option<String> {
        with_reader(|r| r.read_selection(r.primary, r.utf8_string, max_wait_ms, 64 * 1024))
    }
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

    x11_selection::read_clipboard_html(120).filter(|s| !s.is_empty())
}

#[cfg(not(target_os = "linux"))]
fn read_html_best_effort() -> Option<String> {
    None
}

/// Read Linux PRIMARY selection without spawning `xclip` (persistent X11 window on X11,
/// `wl-paste` on Wayland).
#[cfg(target_os = "linux")]
pub fn read_primary_selection_fast() -> Option<String> {
    let raw = if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        let out = Command::new("timeout")
            .args(["-k", "0.05", "0.08", "wl-paste", "--primary", "--no-newline"])
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        String::from_utf8_lossy(&out.stdout).into_owned()
    } else {
        x11_selection::read_primary_utf8(120)?
    };
    let text = raw.trim();
    if text.len() < 2 {
        return None;
    }
    Some(text.chars().take(8000).collect())
}

#[cfg(not(target_os = "linux"))]
pub fn read_primary_selection_fast() -> Option<String> {
    None
}
