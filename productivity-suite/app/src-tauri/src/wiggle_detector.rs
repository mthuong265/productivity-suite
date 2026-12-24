//! Global X11 pointer wiggle detector (Dropover-style trigger).
//!
//! Uses adaptive polling (`query_pointer`) so CPU stays near 0% when idle and
//! switches to 60Hz (`16ms`) only while the primary mouse button (`Button1`) is held.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::AppHandle;

const WINDOW_MS: u64 = 420;
const MIN_DRAG_START_PX: f64 = 15.0;
const MIN_SEGMENT_PX: f64 = 12.0;
const MIN_REVERSAL_STEP_PX: f64 = 16.0;
const MAX_REVERSAL_STEP_PX: f64 = 320.0;
const REVERSAL_COS_THRESHOLD: f64 = -0.45; // > ~117 deg reversal
const REQUIRED_REVERSALS: usize = 2;
const COOLDOWN_MS: u64 = 900;

const BLACKLISTED_WM_CLASSES: &[&str] = &[
    "gimp",
    "blender",
    "krita",
    "inkscape",
    "figma",
    "productivity-suite-shelf",
];

#[derive(Debug, Clone, Copy)]
struct Sample {
    x: i16,
    y: i16,
    t_ms: u64,
}

/// Pure state machine for detecting rapid back-and-forth pointer wiggles while dragging.
#[derive(Debug, Default)]
pub struct WiggleState {
    drag_start: Option<(i16, i16)>,
    drag_armed: bool,
    samples: VecDeque<Sample>,
    last_trigger_ms: u64,
}

impl WiggleState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn reset_drag(&mut self) {
        self.drag_start = None;
        self.drag_armed = false;
        self.samples.clear();
    }

    /// Feed a pointer sample `(x, y)` at `now_ms` with current `button1_down` state.
    /// Returns `true` when a valid drag-wiggle gesture is detected.
    pub fn feed(&mut self, x: i16, y: i16, now_ms: u64, button1_down: bool) -> bool {
        if !button1_down {
            self.reset_drag();
            return false;
        }

        let start = match self.drag_start {
            Some(s) => s,
            None => {
                self.drag_start = Some((x, y));
                self.drag_armed = false;
                self.samples.clear();
                return false;
            }
        };

        if !self.drag_armed {
            let dist = hypot(x - start.0, y - start.1);
            if dist < MIN_DRAG_START_PX {
                return false;
            }
            self.drag_armed = true;
            self.samples.push_back(Sample { x, y, t_ms: now_ms });
            return false;
        }

        if let Some(last) = self.samples.back() {
            let step = hypot(x - last.x, y - last.y);
            if step >= MIN_SEGMENT_PX {
                self.samples.push_back(Sample { x, y, t_ms: now_ms });
            }
        } else {
            self.samples.push_back(Sample { x, y, t_ms: now_ms });
        }

        while let Some(front) = self.samples.front() {
            if now_ms.saturating_sub(front.t_ms) > WINDOW_MS {
                self.samples.pop_front();
            } else {
                break;
            }
        }

        if self.samples.len() < 3 {
            return false;
        }

        let reversals = count_valid_reversals(&self.samples);
        if reversals >= REQUIRED_REVERSALS
            && now_ms.saturating_sub(self.last_trigger_ms) >= COOLDOWN_MS
        {
            self.last_trigger_ms = now_ms;
            self.reset_drag();
            return true;
        }

        false
    }
}

fn hypot(dx: i16, dy: i16) -> f64 {
    let fx = dx as f64;
    let fy = dy as f64;
    (fx * fx + fy * fy).sqrt()
}

fn count_valid_reversals(samples: &VecDeque<Sample>) -> usize {
    let mut reversals = 0usize;
    let mut prev_vec: Option<(f64, f64, f64)> = None;

    for i in 1..samples.len() {
        let a = samples[i - 1];
        let b = samples[i];
        let vx = (b.x - a.x) as f64;
        let vy = (b.y - a.y) as f64;
        let len = (vx * vx + vy * vy).sqrt();
        if len < MIN_REVERSAL_STEP_PX || len > MAX_REVERSAL_STEP_PX {
            continue;
        }
        if let Some((px, py, plen)) = prev_vec {
            let cos_theta = (px * vx + py * vy) / (plen * len);
            if cos_theta < REVERSAL_COS_THRESHOLD {
                reversals += 1;
            }
        }
        prev_vec = Some((vx, vy, len));
    }

    reversals
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(target_os = "linux")]
fn get_active_window_xid(
    conn: &impl x11rb::connection::Connection,
    root: u32,
    active_window_atom: Option<u32>,
) -> Option<u32> {
    use x11rb::protocol::xproto::{AtomEnum, ConnectionExt};

    let atom = active_window_atom?;
    let prop_reply = conn
        .get_property(false, root, atom, AtomEnum::WINDOW, 0, 1)
        .ok()?
        .reply()
        .ok()?;
    let xid = prop_reply.value32().and_then(|mut it| it.next())?;
    if xid == 0 {
        None
    } else {
        Some(xid)
    }
}

#[cfg(target_os = "linux")]
fn get_window_rect(
    conn: &impl x11rb::connection::Connection,
    root: u32,
    xid: u32,
) -> Option<(i16, i16, u16, u16)> {
    use x11rb::protocol::xproto::ConnectionExt;

    let geom = conn.get_geometry(xid).ok()?.reply().ok()?;
    let trans = conn.translate_coordinates(xid, root, 0, 0).ok()?.reply().ok()?;
    Some((trans.dst_x, trans.dst_y, geom.width, geom.height))
}

#[cfg(target_os = "linux")]
fn is_active_window_blacklisted(
    conn: &impl x11rb::connection::Connection,
    active_xid: Option<u32>,
) -> bool {
    use x11rb::protocol::xproto::{AtomEnum, ConnectionExt};

    let Some(xid) = active_xid else {
        return false;
    };
    let Ok(wm_class_cookie) = conn.get_property(
        false,
        xid,
        AtomEnum::WM_CLASS,
        AtomEnum::STRING,
        0,
        256,
    ) else {
        return false;
    };
    let Ok(wm_class_reply) = wm_class_cookie.reply() else {
        return false;
    };
    let raw = String::from_utf8_lossy(&wm_class_reply.value).to_lowercase();
    BLACKLISTED_WM_CLASSES.iter().any(|b| raw.contains(b))
}

/// Monitor GNOME ScreenSaver lock state over session DBus so wiggle polling pauses and
/// any visible Drop Shelf is safely unmapped before the screen locks.
#[cfg(target_os = "linux")]
pub fn start_screen_lock_monitor(
    app: AppHandle,
    screen_locked: Arc<AtomicBool>,
    unlock_grace_until_ms: Arc<AtomicU64>,
) {
    let app_main = app.clone();
    let _ = app_main.run_on_main_thread(move || {
        let Ok(conn) = gtk::gio::bus_get_sync(
            gtk::gio::BusType::Session,
            gtk::gio::Cancellable::NONE,
        ) else {
            return;
        };
        let app_cb = app.clone();
        let sub = conn.subscribe_to_signal(
            Some("org.gnome.ScreenSaver"),
            Some("org.gnome.ScreenSaver"),
            Some("ActiveChanged"),
            Some("/org/gnome/ScreenSaver"),
            None,
            gtk::gio::DBusSignalFlags::NONE,
            move |signal_ref| {
                let locked = signal_ref.parameters.child_value(0).get::<bool>().unwrap_or(false);
                screen_locked.store(locked, Ordering::Relaxed);
                if locked {
                    crate::shelf::hide_shelf_for_screen_lock(&app_cb);
                } else {
                    unlock_grace_until_ms.store(now_millis() + 2500, Ordering::Relaxed);
                }
            },
        );
        std::mem::forget(sub);
        std::mem::forget(conn);
    });
}

#[cfg(target_os = "linux")]
pub fn start_wiggle_detector(
    app: AppHandle,
    enabled: Arc<AtomicBool>,
    screen_locked: Arc<AtomicBool>,
    unlock_grace_until_ms: Arc<AtomicU64>,
) {
    let _ = std::thread::Builder::new()
        .name("productivity-suite-wiggle-detector".to_string())
        .spawn(move || {
            use x11rb::connection::Connection;
            use x11rb::protocol::xproto::{ConnectionExt, KeyButMask};

            let Ok((conn, screen_num)) = x11rb::connect(None) else {
                // Non-X11 (e.g. pure Wayland without XWayland): degrade gracefully.
                return;
            };
            let Some(screen) = conn.setup().roots.get(screen_num) else {
                return;
            };
            let root = screen.root;
            let active_window_atom = conn
                .intern_atom(false, b"_NET_ACTIVE_WINDOW")
                .ok()
                .and_then(|c| c.reply().ok())
                .map(|r| r.atom);
            let mut state = WiggleState::new();
            let mut prev_button1 = false;
            let mut wiggle_triggered_in_drag = false;
            let mut drag_start_win_rect: Option<(u32, i16, i16, u16, u16)> = None;

            loop {
                if !enabled.load(Ordering::Relaxed)
                    || screen_locked.load(Ordering::Relaxed)
                    || now_millis() < unlock_grace_until_ms.load(Ordering::Relaxed)
                {
                    state.reset_drag();
                    prev_button1 = false;
                    wiggle_triggered_in_drag = false;
                    drag_start_win_rect = None;
                    std::thread::sleep(Duration::from_millis(300));
                    continue;
                }

                let Ok(cookie) = conn.query_pointer(root) else {
                    std::thread::sleep(Duration::from_millis(220));
                    continue;
                };
                let Ok(reply) = cookie.reply() else {
                    std::thread::sleep(Duration::from_millis(220));
                    continue;
                };

                let button1_down = (reply.mask.bits() & u16::from(KeyButMask::BUTTON1)) != 0;
                if button1_down && !prev_button1 {
                    drag_start_win_rect = get_active_window_xid(&conn, root, active_window_atom)
                        .and_then(|xid| {
                            get_window_rect(&conn, root, xid).map(|(x, y, w, h)| (xid, x, y, w, h))
                        });
                } else if !button1_down {
                    drag_start_win_rect = None;
                    if wiggle_triggered_in_drag {
                        wiggle_triggered_in_drag = false;
                        crate::shelf::notify_wiggle_drag_released(&app);
                    }
                }
                prev_button1 = button1_down;

                if state.feed(reply.root_x, reply.root_y, now_millis(), button1_down) {
                    let window_moved_or_resized = drag_start_win_rect
                        .and_then(|(xid, sx, sy, sw, sh)| {
                            get_window_rect(&conn, root, xid).map(|(cx, cy, cw, ch)| {
                                (cx - sx).abs() > 2
                                    || (cy - sy).abs() > 2
                                    || (cw as i32 - sw as i32).abs() > 2
                                    || (ch as i32 - sh as i32).abs() > 2
                            })
                        })
                        .unwrap_or(false);

                    let active_xid = drag_start_win_rect
                        .map(|t| t.0)
                        .or_else(|| get_active_window_xid(&conn, root, active_window_atom));

                    if !window_moved_or_resized && !is_active_window_blacklisted(&conn, active_xid) {
                        wiggle_triggered_in_drag = true;
                        crate::shelf::trigger_shelf_at_cursor(
                            &app,
                            reply.root_x as i32,
                            reply.root_y as i32,
                        );
                    }
                }

                let sleep_ms = if button1_down { 20 } else { 180 };
                std::thread::sleep(Duration::from_millis(sleep_ms));
            }
        });
}

/// Listen for GNOME Wayland pointer-wiggle DBus signals emitted by the
/// `productivity-suite-wiggle@local` Shell extension so Drop Shelf works natively
/// on Wayland without root/`input` group permissions.
#[cfg(target_os = "linux")]
pub fn start_wayland_gnome_wiggle_listener(
    app: AppHandle,
    enabled: Arc<AtomicBool>,
    screen_locked: Arc<AtomicBool>,
    unlock_grace_until_ms: Arc<AtomicU64>,
) {
    let app_main = app.clone();
    let _ = app_main.run_on_main_thread(move || {
        let Ok(conn) = gtk::gio::bus_get_sync(
            gtk::gio::BusType::Session,
            gtk::gio::Cancellable::NONE,
        ) else {
            return;
        };

        let triggered_in_drag = Arc::new(AtomicBool::new(false));
        let app_trig = app.clone();
        let enabled_trig = enabled.clone();
        let locked_trig = screen_locked.clone();
        let grace_trig = unlock_grace_until_ms.clone();
        let trig_flag = triggered_in_drag.clone();

        let sub_trigger = conn.subscribe_to_signal(
            None,
            Some("com.thuongbm.ProductivitySuite.Wiggle"),
            Some("WiggleTriggered"),
            Some("/com/thuongbm/ProductivitySuite/Wiggle"),
            None,
            gtk::gio::DBusSignalFlags::NONE,
            move |signal_ref| {
                if !enabled_trig.load(Ordering::Relaxed)
                    || locked_trig.load(Ordering::Relaxed)
                    || now_millis() < grace_trig.load(Ordering::Relaxed)
                {
                    return;
                }
                let x = signal_ref.parameters.child_value(0).get::<i32>().unwrap_or(0);
                let y = signal_ref.parameters.child_value(1).get::<i32>().unwrap_or(0);
                trig_flag.store(true, Ordering::Relaxed);
                crate::shelf::trigger_shelf_at_cursor(&app_trig, x, y);
            },
        );

        let app_rel = app.clone();
        let sub_release = conn.subscribe_to_signal(
            None,
            Some("com.thuongbm.ProductivitySuite.Wiggle"),
            Some("DragReleased"),
            Some("/com/thuongbm/ProductivitySuite/Wiggle"),
            None,
            gtk::gio::DBusSignalFlags::NONE,
            move |_signal_ref| {
                if triggered_in_drag.swap(false, Ordering::Relaxed) {
                    crate::shelf::notify_wiggle_drag_released(&app_rel);
                }
            },
        );

        std::mem::forget(sub_trigger);
        std::mem::forget(sub_release);
        std::mem::forget(conn);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_wiggle_triggers_on_rapid_back_and_forth() {
        let mut ws = WiggleState::new();
        let mut t = 1_000u64;
        // Start drag
        assert!(!ws.feed(500, 500, t, true));
        t += 20;
        // Arm drag (> 15px)
        assert!(!ws.feed(530, 500, t, true));
        // Rapid reversals: left, right, left, right
        let path = [(450, 505), (540, 502), (455, 506), (545, 500)];
        let mut triggered = false;
        for (x, y) in path {
            t += 55;
            if ws.feed(x, y, t, true) {
                triggered = true;
                break;
            }
        }
        assert!(triggered, "Expected wiggle to trigger on rapid back-and-forth");
    }

    #[test]
    fn test_straight_drag_does_not_trigger() {
        let mut ws = WiggleState::new();
        let mut t = 1_000u64;
        for step in 0..15 {
            t += 20;
            assert!(!ws.feed(100 + step * 35, 300 + step * 5, t, true));
        }
    }

    #[test]
    fn test_wiggle_without_button1_does_not_trigger() {
        let mut ws = WiggleState::new();
        let mut t = 1_000u64;
        let path = [(500, 500), (530, 500), (450, 500), (540, 500), (455, 500), (545, 500)];
        for (x, y) in path {
            t += 50;
            assert!(!ws.feed(x, y, t, false));
        }
    }

    #[test]
    fn test_cooldown_prevents_double_trigger() {
        let mut ws = WiggleState::new();
        let mut t = 2_000u64;
        let wiggle = [(500, 500), (530, 500), (450, 502), (540, 504), (455, 501), (545, 500)];

        let mut count1 = 0;
        for (x, y) in wiggle {
            t += 50;
            if ws.feed(x, y, t, true) {
                count1 += 1;
            }
        }
        assert_eq!(count1, 1);

        // Immediate second wiggle within cooldown (< 900ms) should not trigger
        let mut count2 = 0;
        for (x, y) in wiggle {
            t += 50;
            if ws.feed(x, y, t, true) {
                count2 += 1;
            }
        }
        assert_eq!(count2, 0);
    }
}
