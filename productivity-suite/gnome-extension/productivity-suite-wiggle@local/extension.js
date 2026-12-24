import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const DBUS_PATH = '/com/thuongbm/ProductivitySuite/Wiggle';
const DBUS_IFACE = 'com.thuongbm.ProductivitySuite.Wiggle';
const DBUS_XML = `
<node>
  <interface name="${DBUS_IFACE}">
    <method name="GetCursorPosition">
      <arg type="i" direction="out" name="x"/>
      <arg type="i" direction="out" name="y"/>
    </method>
    <signal name="WiggleTriggered">
      <arg type="i" name="x"/>
      <arg type="i" name="y"/>
    </signal>
    <signal name="DragReleased"/>
  </interface>
</node>`;

const WINDOW_MS = 420;
const MIN_DRAG_START_PX = 15.0;
const MIN_SEGMENT_PX = 12.0;
const MIN_REVERSAL_STEP_PX = 16.0;
const MAX_REVERSAL_STEP_PX = 320.0;
const REVERSAL_COS_THRESHOLD = -0.45;
const REQUIRED_REVERSALS = 2;
const COOLDOWN_MS = 900;

const BLACKLISTED_WM_CLASSES = [
    'gimp',
    'blender',
    'krita',
    'inkscape',
    'figma',
    'productivity-suite-shelf',
    'productivity-suite-pip',
];

function isSuiteWindow(win) {
    if (!win)
        return false;
    const cls = (win.get_wm_class() || '').toLowerCase();
    const title = (win.get_title() || '').toLowerCase();
    return (
        cls.includes('productivity-suite') ||
        title === 'drop shelf'
    );
}

function shouldKeepAbove(win) {
    if (!win)
        return false;
    const cls = (win.get_wm_class() || '').toLowerCase();
    const title = (win.get_title() || '').toLowerCase();
    return (
        cls.includes('productivity-suite') ||
        title === 'drop shelf'
    );
}

function hypot(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
}

function countValidReversals(samples) {
    let reversals = 0;
    let prev = null;
    for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1];
        const b = samples[i];
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const len = hypot(vx, vy);
        if (len < MIN_REVERSAL_STEP_PX || len > MAX_REVERSAL_STEP_PX)
            continue;
        if (prev) {
            const cosTheta = (prev.vx * vx + prev.vy * vy) / (prev.len * len);
            if (cosTheta < REVERSAL_COS_THRESHOLD)
                reversals += 1;
        }
        prev = {vx, vy, len};
    }
    return reversals;
}

class WiggleDetector {
    constructor() {
        this.dragStart = null;
        this.dragArmed = false;
        this.samples = [];
        this.lastTriggerMs = 0;
    }

    reset() {
        this.dragStart = null;
        this.dragArmed = false;
        this.samples = [];
    }

    feed(x, y, nowMs, button1Down) {
        if (!button1Down) {
            this.reset();
            return false;
        }
        if (!this.dragStart) {
            this.dragStart = {x, y};
            this.dragArmed = false;
            this.samples = [];
            return false;
        }
        if (!this.dragArmed) {
            if (hypot(x - this.dragStart.x, y - this.dragStart.y) < MIN_DRAG_START_PX)
                return false;
            this.dragArmed = true;
            this.samples.push({x, y, t: nowMs});
            return false;
        }
        const last = this.samples[this.samples.length - 1];
        if (!last || hypot(x - last.x, y - last.y) >= MIN_SEGMENT_PX)
            this.samples.push({x, y, t: nowMs});

        while (this.samples.length > 0 && nowMs - this.samples[0].t > WINDOW_MS)
            this.samples.shift();

        if (this.samples.length < 3)
            return false;

        if (
            countValidReversals(this.samples) >= REQUIRED_REVERSALS &&
            nowMs - this.lastTriggerMs >= COOLDOWN_MS
        ) {
            this.lastTriggerMs = nowMs;
            this.reset();
            return true;
        }
        return false;
    }
}

export default class ProductivitySuiteWiggleExtension extends Extension {
    enable() {
        this._detector = new WiggleDetector();
        this._prevButton1 = false;
        this._triggeredInDrag = false;
        this._dragStartWin = null;
        this._timerId = 0;

        // 0. Export DBus helper so Productivity Suite can query true Wayland cursor position.
        this._dbus = Gio.DBusExportedObject.wrapJSObject(DBUS_XML, this);
        try {
            this._dbus.export(Gio.DBus.session, DBUS_PATH);
        } catch (_e) {
            this._dbus = null;
        }

        // 1. Hide Productivity Suite & floating PiP windows from GNOME/Ubuntu Dock.
        this._origIsSkipTaskbar = Meta.Window.prototype.is_skip_taskbar;
        const origSkip = this._origIsSkipTaskbar;
        Meta.Window.prototype.is_skip_taskbar = function () {
            if (isSuiteWindow(this))
                return true;
            return origSkip.call(this);
        };

        // 2. Enforce always-on-top & all-workspaces on Wayland (since Wayland forbids clients from setting it).
        this._winCreatedId = global.display.connect('window-created', (_d, win) => {
            this._applyWindowRules(win);
            win.connect('notify::wm-class', () => this._applyWindowRules(win));
            win.connect('notify::title', () => this._applyWindowRules(win));
        });
        for (const actor of global.get_window_actors()) {
            const w = actor.meta_window;
            if (w)
                this._applyWindowRules(w);
        }

        // 3. Start adaptive global pointer wiggle polling + stage captured-event monitor.
        this._capturedId = global.stage.connect('captured-event', (_actor, event) => {
            const t = event.type();
            if (t === Clutter.EventType.MOTION || t === Clutter.EventType.BUTTON_PRESS || t === Clutter.EventType.BUTTON_RELEASE) {
                const state = event.get_state();
                const button1Down =
                    (t === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1) ||
                    (t === Clutter.EventType.MOTION && (state & Clutter.ModifierType.BUTTON1_MASK) !== 0);
                if (t === Clutter.EventType.BUTTON_RELEASE && event.get_button() === 1) {
                    const [x, y] = event.get_coords();
                    this._processSample(x, y, false, 'event');
                } else if (button1Down || this._prevButton1) {
                    const [x, y] = event.get_coords();
                    this._processSample(x, y, button1Down, 'event');
                }
            }
            return Clutter.EVENT_PROPAGATE;
        });
        this._schedule(180);
    }

    disable() {
        if (this._timerId) {
            GLib.Source.remove(this._timerId);
            this._timerId = 0;
        }
        if (this._capturedId) {
            global.stage.disconnect(this._capturedId);
            this._capturedId = 0;
        }
        if (this._winCreatedId) {
            global.display.disconnect(this._winCreatedId);
            this._winCreatedId = 0;
        }
        if (this._origIsSkipTaskbar) {
            Meta.Window.prototype.is_skip_taskbar = this._origIsSkipTaskbar;
            this._origIsSkipTaskbar = null;
        }
        if (this._dbus) {
            try {
                this._dbus.unexport();
            } catch (_e) {
                // ignore
            }
            this._dbus = null;
        }
        this._detector = null;
        this._dragStartWin = null;
    }

    GetCursorPosition() {
        const [x, y] = global.get_pointer();
        return [Math.round(x), Math.round(y)];
    }

    _applyWindowRules(win) {
        if (!shouldKeepAbove(win))
            return;
        try {
            if (win.is_override_redirect && win.is_override_redirect())
                return;
            if (!win.is_above())
                win.make_above();
            if (!win.is_on_all_workspaces())
                win.stick();
        } catch (_e) {
            // ignore if window already destroyed
        }
    }

    _schedule(delayMs) {
        if (this._timerId)
            GLib.Source.remove(this._timerId);
        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delayMs, () => {
            this._timerId = 0;
            const nextMs = this._tick();
            this._schedule(nextMs);
            return GLib.SOURCE_REMOVE;
        });
    }

    _tick() {
        const [x, y, mods] = global.get_pointer();
        const button1Down = (mods & Clutter.ModifierType.BUTTON1_MASK) !== 0;
        this._processSample(x, y, button1Down, 'poll');
        return button1Down ? 20 : 120;
    }

    _processSample(x, y, button1Down, _source) {
        const nowMs = Math.floor(GLib.get_monotonic_time() / 1000);

        if (button1Down && !this._prevButton1) {
            const win = global.display.focus_window;
            if (win) {
                const r = win.get_frame_rect();
                this._dragStartWin = {win, x: r.x, y: r.y, w: r.width, h: r.height};
            } else {
                this._dragStartWin = null;
            }
        } else if (!button1Down) {
            this._dragStartWin = null;
            if (this._triggeredInDrag) {
                this._triggeredInDrag = false;
                this._emitDragReleased();
            }
        }
        this._prevButton1 = button1Down;

        if (this._detector.feed(x, y, nowMs, button1Down)) {
            if (!this._windowMovedOrResized() && !this._isFocusedBlacklisted()) {
                this._triggeredInDrag = true;
                this._emitTriggered(x, y);
            }
        }
    }

    _windowMovedOrResized() {
        if (!this._dragStartWin)
            return false;
        const {win, x, y, w, h} = this._dragStartWin;
        try {
            const r = win.get_frame_rect();
            return (
                Math.abs(r.x - x) > 2 ||
                Math.abs(r.y - y) > 2 ||
                Math.abs(r.width - w) > 2 ||
                Math.abs(r.height - h) > 2
            );
        } catch (_e) {
            return false;
        }
    }

    _isFocusedBlacklisted() {
        const win = global.display.focus_window;
        if (!win)
            return false;
        const wmClass = (win.get_wm_class() || '').toLowerCase();
        return BLACKLISTED_WM_CLASSES.some(b => wmClass.includes(b));
    }

    _emitTriggered(x, y) {
        try {
            Gio.DBus.session.emit_signal(
                null,
                DBUS_PATH,
                DBUS_IFACE,
                'WiggleTriggered',
                new GLib.Variant('(ii)', [Math.round(x), Math.round(y)])
            );
        } catch (_e) {
            // ignore DBus emit errors
        }
    }

    _emitDragReleased() {
        try {
            Gio.DBus.session.emit_signal(
                null,
                DBUS_PATH,
                DBUS_IFACE,
                'DragReleased',
                null
            );
        } catch (_e) {
            // ignore DBus emit errors
        }
    }
}
