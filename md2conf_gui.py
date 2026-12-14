#!/usr/bin/env python3
"""Minimalist dark-card GTK3 GUI for md2conf with Default, Loading, and Done (3s auto-reset) states."""

from __future__ import annotations

import argparse
import math
from pathlib import Path
import re
import sys
import threading
from urllib.parse import unquote, urlparse

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
from gi.repository import Gdk, GLib, Gtk

try:
    gi.require_version("AyatanaAppIndicator3", "0.1")
    from gi.repository import AyatanaAppIndicator3 as AppIndicator3
except (ValueError, ImportError):
    try:
        gi.require_version("AppIndicator3", "0.1")
        from gi.repository import AppIndicator3
    except (ValueError, ImportError):
        AppIndicator3 = None

try:
    gi.require_version("Notify", "0.7")
    from gi.repository import Notify
except (ValueError, ImportError):
    Notify = None

from md2conf import (
    compile_markdown_to_html,
    copy_html_to_clipboard,
    prepare_clipboard_html,
)

_SEMANTIC_HTML_RE = re.compile(
    r"<(h[1-6]|table|ul|ol|blockquote|strong|b|em|i|pre|p|a)\b",
    re.IGNORECASE,
)
_RAW_MARKDOWN_RE = re.compile(
    r"(^|\n)(#{1,6}\s|```|\|.+\||>\s|[-*+]\s|\d+\.\s)|\*\*[^*\n]+\*\*",
    re.MULTILINE,
)

DARK_CSS = b"""
window.md2conf-window {
    background-color: #141518;
}
.md2conf-card {
    background-color: #1e2024;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 18px;
}
.md2conf-card-drag {
    background-color: #23262c;
    border: 1px solid rgba(255, 255, 255, 0.28);
    border-radius: 18px;
}
.md2conf-title {
    color: #f3f4f6;
    font-size: 18px;
    font-weight: 700;
}
.md2conf-subtitle {
    color: #9ca3af;
    font-size: 13px;
}
.md2conf-title-done {
    color: #6ee7b7;
    font-size: 18px;
    font-weight: 700;
}
.md2conf-title-error {
    color: #fca5a5;
    font-size: 18px;
    font-weight: 700;
}
button.md2conf-pill {
    background-color: #2a2d34;
    background-image: none;
    color: #e5e7eb;
    border: 1px solid rgba(255, 255, 255, 0.10);
    border-radius: 999px;
    padding: 9px 22px;
    font-size: 13px;
    font-weight: 600;
    box-shadow: none;
}
button.md2conf-pill:hover {
    background-color: #343842;
    border-color: rgba(255, 255, 255, 0.18);
}
button.md2conf-pill:active {
    background-color: #23262c;
}
button.md2conf-pill:disabled {
    opacity: 0.45;
}
"""


def is_rendered_browser_html(html_text: str, plain_text: str) -> bool:
    """Return True when clipboard holds semantic HTML from a browser/Artifact rather than IDE code."""
    if not html_text or not _SEMANTIC_HTML_RE.search(html_text):
        return False
    if plain_text and _RAW_MARKDOWN_RE.search(plain_text):
        return False
    return True


def _rounded_rect(cr, x: float, y: float, w: float, h: float, r: float) -> None:
    """Draw a rounded rectangle path on a Cairo context."""
    cr.new_sub_path()
    cr.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    cr.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    cr.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    cr.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    cr.close_path()


class Md2ConfWindow(Gtk.Window):
    """Minimalist dark-card application window with Default, Loading, Done states and System Tray."""

    def __init__(self, enable_tray: bool = True) -> None:
        super().__init__(title="MD2Confluence")
        self.set_default_size(360, 470)
        self.set_resizable(False)
        self.set_border_width(18)
        self.set_position(Gtk.WindowPosition.CENTER)
        self.set_keep_above(True)
        self.get_style_context().add_class("md2conf-window")
        self._apply_app_icon()

        self._apply_css()

        self._state = "default"
        self._spinner_angle = 0.0
        self._spinner_timer_id: int | None = None
        self._reset_timer_id: int | None = None
        self._drag_active = False
        self._tray_enabled = False
        self._indicator = None
        self._toggle_item = None

        if Notify is not None:
            Notify.init("MD2Confluence")

        # Outer card container
        self.card = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0)
        self.card.get_style_context().add_class("md2conf-card")
        self.add(self.card)

        # Top visual area (architectural grid + minimalist folder/state icon)
        self.canvas = Gtk.DrawingArea()
        self.canvas.set_size_request(320, 230)
        self.canvas.connect("draw", self._on_draw_canvas)
        self.card.pack_start(self.canvas, True, True, 0)

        # Bottom content area
        content_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=8)
        content_box.set_margin_start(26)
        content_box.set_margin_end(26)
        content_box.set_margin_bottom(26)
        content_box.set_margin_top(6)
        self.card.pack_start(content_box, False, False, 0)

        self.title_label = Gtk.Label()
        self.title_label.set_xalign(0.0)
        self.title_label.set_line_wrap(True)
        self.title_label.get_style_context().add_class("md2conf-title")
        content_box.pack_start(self.title_label, False, False, 0)

        self.subtitle_label = Gtk.Label()
        self.subtitle_label.set_xalign(0.0)
        self.subtitle_label.set_line_wrap(True)
        self.subtitle_label.set_max_width_chars(34)
        self.subtitle_label.get_style_context().add_class("md2conf-subtitle")
        content_box.pack_start(self.subtitle_label, False, False, 0)

        btn_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        btn_row.set_margin_top(12)
        self.action_btn = Gtk.Button(label="Select file")
        self.action_btn.get_style_context().add_class("md2conf-pill")
        self.action_btn.connect("clicked", self._on_open_clicked)
        btn_row.pack_start(self.action_btn, False, False, 0)
        content_box.pack_start(btn_row, False, False, 0)

        # Drag & Drop support (accepts file URIs from file managers and IDEs)
        self.drag_dest_set(
            Gtk.DestDefaults.ALL,
            [
                Gtk.TargetEntry.new("text/uri-list", 0, 0),
                Gtk.TargetEntry.new("text/plain", 0, 1),
            ],
            Gdk.DragAction.COPY | Gdk.DragAction.MOVE | Gdk.DragAction.LINK,
        )
        self.connect("drag-motion", self._on_drag_motion)
        self.connect("drag-leave", self._on_drag_leave)
        self.connect("drag-data-received", self._on_drag_data_received)
        self.connect("key-press-event", self._on_key_press)
        self.connect("delete-event", self._on_delete_event)

        if enable_tray and AppIndicator3 is not None:
            self._setup_tray()

        self._set_state("default")

    def _apply_app_icon(self) -> None:
        local_icon = Path(__file__).resolve().parent / "assets" / "md2conf.svg"
        if local_icon.is_file():
            try:
                self.set_icon_from_file(str(local_icon))
                return
            except Exception:
                pass
        self.set_icon_name("md2conf")

    def _setup_tray(self) -> None:
        """Create the system tray indicator (works on Ubuntu GNOME, Mint Cinnamon, Kubuntu KDE)."""
        assets_dir = Path(__file__).resolve().parent / "assets"
        tray_icon_file = assets_dir / "md2conf-tray.svg"

        if tray_icon_file.is_file():
            self._indicator = AppIndicator3.Indicator.new_with_path(
                "md2conf-tray",
                "md2conf-tray",
                AppIndicator3.IndicatorCategory.APPLICATION_STATUS,
                str(assets_dir),
            )
        else:
            self._indicator = AppIndicator3.Indicator.new(
                "md2conf-tray",
                "md2conf-tray",
                AppIndicator3.IndicatorCategory.APPLICATION_STATUS,
            )
        self._indicator.set_status(AppIndicator3.IndicatorStatus.ACTIVE)
        self._indicator.set_title("MD2Confluence")

        menu = Gtk.Menu()

        convert_item = Gtk.MenuItem(label="Convert Clipboard")
        convert_item.connect("activate", lambda _item: self._paste_clipboard_and_copy(from_tray=True))
        menu.append(convert_item)

        self._toggle_item = Gtk.MenuItem(label="Hide Window")
        self._toggle_item.connect("activate", lambda _item: self._toggle_window())
        menu.append(self._toggle_item)

        menu.append(Gtk.SeparatorMenuItem())

        quit_item = Gtk.MenuItem(label="Quit")
        quit_item.connect("activate", lambda _item: self._quit_app())
        menu.append(quit_item)

        menu.show_all()
        self._indicator.set_menu(menu)
        self._tray_enabled = True

    def _update_tray_toggle_label(self, visible: bool) -> None:
        if self._toggle_item is not None:
            self._toggle_item.set_label("Hide Window" if visible else "Show Window")

    def _toggle_window(self) -> None:
        if self.get_visible():
            self.hide()
            self._update_tray_toggle_label(False)
        else:
            self.show_all()
            self.present()
            self._update_tray_toggle_label(True)

    def _on_delete_event(self, _widget: Gtk.Widget, _event: Gdk.Event) -> bool:
        if self._tray_enabled:
            self.hide()
            self._update_tray_toggle_label(False)
            return True
        return False

    def _quit_app(self) -> None:
        self._cancel_timers()
        if Notify is not None:
            Notify.uninit()
        Gtk.main_quit()

    def _send_notification(self, title: str, body: str) -> None:
        if Notify is None:
            return
        try:
            note = Notify.Notification.new(title, body, "edit-paste-symbolic")
            note.show()
        except Exception:
            pass

    def _apply_css(self) -> None:
        provider = Gtk.CssProvider()
        provider.load_from_data(DARK_CSS)
        screen = Gdk.Screen.get_default()
        if screen is not None:
            Gtk.StyleContext.add_provider_for_screen(
                screen, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
            )

    def _cancel_timers(self) -> None:
        if self._reset_timer_id is not None:
            GLib.source_remove(self._reset_timer_id)
            self._reset_timer_id = None
        if self._spinner_timer_id is not None:
            GLib.source_remove(self._spinner_timer_id)
            self._spinner_timer_id = None

    def _tick_spinner(self) -> bool:
        if self._state != "loading":
            self._spinner_timer_id = None
            return False
        self._spinner_angle = (self._spinner_angle + 0.22) % (2 * math.pi)
        self.canvas.queue_draw()
        return True

    def _set_state(self, state: str, detail: str | None = None) -> None:
        self._cancel_timers()
        self._state = state

        ctx = self.title_label.get_style_context()
        ctx.remove_class("md2conf-title")
        ctx.remove_class("md2conf-title-done")
        ctx.remove_class("md2conf-title-error")

        if state == "default":
            ctx.add_class("md2conf-title")
            self.title_label.set_text("Markdown to Confluence")
            self.subtitle_label.set_text(
                "Drop a .md file here or press Ctrl+V to convert and copy."
            )
            self.action_btn.set_sensitive(True)
        elif state == "loading":
            ctx.add_class("md2conf-title")
            self.title_label.set_text("Converting...")
            self.subtitle_label.set_text(
                detail or "Formatting content and copying Rich Text to clipboard."
            )
            self.action_btn.set_sensitive(False)
            self._spinner_timer_id = GLib.timeout_add(30, self._tick_spinner)
        elif state == "done":
            ctx.add_class("md2conf-title-done")
            self.title_label.set_text("Done")
            self.subtitle_label.set_text(
                detail or "Copied to clipboard. Press Ctrl+V in Confluence."
            )
            self.action_btn.set_sensitive(True)
            self._reset_timer_id = GLib.timeout_add_seconds(3, self._reset_to_default)
        elif state == "error":
            ctx.add_class("md2conf-title-error")
            self.title_label.set_text("Conversion Failed")
            self.subtitle_label.set_text(detail or "Unable to process the input.")
            self.action_btn.set_sensitive(True)
            self._reset_timer_id = GLib.timeout_add_seconds(3, self._reset_to_default)

        self.canvas.queue_draw()

    def _reset_to_default(self) -> bool:
        self._reset_timer_id = None
        self._set_state("default")
        return False

    def _on_draw_canvas(self, widget: Gtk.DrawingArea, cr) -> bool:
        w = widget.get_allocated_width()
        h = widget.get_allocated_height()

        # Subtle architectural grid lines matching dark card aesthetic
        cr.set_source_rgba(1, 1, 1, 0.05)
        cr.set_line_width(1.0)
        for gx in (w * 0.25, w * 0.5, w * 0.75):
            cr.move_to(gx, 24)
            cr.line_to(gx, h - 14)
            cr.stroke()
        for gy in (h * 0.28, h * 0.52, h * 0.76):
            cr.move_to(24, gy)
            cr.line_to(w - 24, gy)
            cr.stroke()

        # Minimalist folder card in center
        fw, fh = 128.0, 92.0
        fx, fy = (w - fw) / 2.0, (h - fh) / 2.0 + 6.0

        # Folder tab
        cr.set_source_rgba(1, 1, 1, 0.04)
        _rounded_rect(cr, fx, fy - 12, 48, 20, 6)
        cr.fill()

        # Folder body
        cr.set_source_rgba(1, 1, 1, 0.045 if not self._drag_active else 0.08)
        _rounded_rect(cr, fx, fy, fw, fh, 12)
        cr.fill_preserve()
        cr.set_source_rgba(1, 1, 1, 0.16 if not self._drag_active else 0.35)
        cr.set_line_width(1.2)
        cr.stroke()

        # Inner left preview panel (subtle document lines)
        _rounded_rect(cr, fx + 10, fy + 12, 62, 68, 7)
        cr.set_source_rgba(1, 1, 1, 0.03)
        cr.fill_preserve()
        cr.set_source_rgba(1, 1, 1, 0.10)
        cr.stroke()

        cr.set_source_rgba(1, 1, 1, 0.22)
        cr.set_line_width(2.0)
        cr.set_line_cap(1)  # CAIRO_LINE_CAP_ROUND
        for idx, line_w in enumerate((34, 42, 26, 38)):
            ly = fy + 27 + idx * 12
            cr.move_to(fx + 20, ly)
            cr.line_to(fx + 20 + line_w, ly)
            cr.stroke()

        # Inner top-right mini tile
        _rounded_rect(cr, fx + 80, fy + 12, 38, 28, 7)
        cr.set_source_rgba(1, 1, 1, 0.03)
        cr.fill_preserve()
        cr.set_source_rgba(1, 1, 1, 0.10)
        cr.set_line_width(1.0)
        cr.stroke()

        # Inner bottom-right state tile
        tx, ty, tw, th = fx + 80, fy + 46, 38, 34
        _rounded_rect(cr, tx, ty, tw, th, 7)
        if self._state == "done":
            cr.set_source_rgba(0.18, 0.65, 0.45, 0.22)
        elif self._state == "error":
            cr.set_source_rgba(0.80, 0.25, 0.25, 0.22)
        else:
            cr.set_source_rgba(1, 1, 1, 0.06)
        cr.fill_preserve()
        cr.set_source_rgba(1, 1, 1, 0.20)
        cr.stroke()

        cx, cy = tx + tw / 2.0, ty + th / 2.0
        cr.set_line_width(2.0)

        if self._state == "loading":
            cr.set_source_rgba(0.95, 0.96, 0.98, 0.9)
            cr.arc(cx, cy, 8.0, self._spinner_angle, self._spinner_angle + 4.2)
            cr.stroke()
        elif self._state == "done":
            cr.set_source_rgba(0.43, 0.91, 0.72, 1.0)
            cr.move_to(cx - 6, cy)
            cr.line_to(cx - 1.5, cy + 4.5)
            cr.line_to(cx + 6.5, cy - 4.5)
            cr.stroke()
        elif self._state == "error":
            cr.set_source_rgba(0.98, 0.65, 0.65, 1.0)
            cr.move_to(cx - 5, cy - 5)
            cr.line_to(cx + 5, cy + 5)
            cr.move_to(cx + 5, cy - 5)
            cr.line_to(cx - 5, cy + 5)
            cr.stroke()
        else:
            # Subtle forward/share arrow
            cr.set_source_rgba(0.95, 0.96, 0.98, 0.85)
            cr.move_to(cx - 6, cy + 2)
            cr.line_to(cx + 5, cy + 2)
            cr.move_to(cx + 1, cy - 3)
            cr.line_to(cx + 6, cy + 2)
            cr.line_to(cx + 1, cy + 7)
            cr.stroke()

        return False

    def _run_async_conversion(
        self, work_fn, done_detail: str, notify_user: bool = False
    ) -> None:
        if self._state == "loading":
            return
        self._set_state("loading")

        def _worker() -> None:
            try:
                work_fn()
            except Exception as exc:
                err_msg = str(exc)
                GLib.idle_add(self._set_state, "error", err_msg)
                if notify_user:
                    GLib.idle_add(self._send_notification, "Conversion Failed", err_msg)
                return
            GLib.idle_add(self._set_state, "done", done_detail)
            if notify_user:
                GLib.idle_add(self._send_notification, "MD2Confluence - Done", done_detail)

        threading.Thread(target=_worker, daemon=True).start()

    def _load_file_and_copy(self, path: Path) -> None:
        def _work() -> None:
            md_text = path.read_text(encoding="utf-8")
            if not md_text.strip():
                raise ValueError("The selected file is empty.")
            html = compile_markdown_to_html(md_text)
            copy_html_to_clipboard(html, md_text)

        self._run_async_conversion(
            _work,
            f"Copied {path.name} as Rich Text. Press Ctrl+V in Confluence.",
        )

    def _read_clipboard_html(self, clipboard: Gtk.Clipboard) -> str:
        selection = clipboard.wait_for_contents(Gdk.Atom.intern("text/html", False))
        if selection is None:
            return ""
        raw_bytes = selection.get_data()
        if not raw_bytes:
            return ""
        if raw_bytes.startswith((b"\xff\xfe", b"\xfe\xff")) or b"\x00" in raw_bytes[:20]:
            return raw_bytes.decode("utf-16", errors="replace").lstrip("\ufeff")
        return raw_bytes.decode("utf-8", errors="replace")

    def _paste_clipboard_and_copy(self, from_tray: bool = False) -> None:
        clipboard = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
        plain_text = clipboard.wait_for_text() or ""
        html_text = self._read_clipboard_html(clipboard)

        if is_rendered_browser_html(html_text, plain_text):
            def _work_html() -> None:
                final_html = prepare_clipboard_html(html_text)
                copy_html_to_clipboard(final_html, plain_text)

            self._run_async_conversion(
                _work_html,
                "Normalized Rich Text and copied. Press Ctrl+V in Confluence.",
                notify_user=from_tray,
            )
            return

        if not plain_text.strip():
            msg = "Clipboard does not contain Markdown text."
            self._set_state("error", msg)
            if from_tray:
                self._send_notification("MD2Confluence", msg)
            return

        def _work_md() -> None:
            html = compile_markdown_to_html(plain_text)
            copy_html_to_clipboard(html, plain_text)

        self._run_async_conversion(
            _work_md,
            "Converted Markdown and copied. Press Ctrl+V in Confluence.",
            notify_user=from_tray,
        )

    def _on_key_press(self, _widget: Gtk.Widget, event: Gdk.EventKey) -> bool:
        ctrl = bool(event.state & Gdk.ModifierType.CONTROL_MASK)
        if ctrl and event.keyval in (Gdk.KEY_v, Gdk.KEY_V):
            self._paste_clipboard_and_copy()
            return True
        if event.keyval == Gdk.KEY_Escape and self._tray_enabled:
            self.hide()
            self._update_tray_toggle_label(False)
            return True
        return False

    def _on_open_clicked(self, _button: Gtk.Button) -> None:
        dialog = Gtk.FileChooserDialog(
            title="Select Markdown File",
            parent=self,
            action=Gtk.FileChooserAction.OPEN,
        )
        dialog.add_buttons(
            Gtk.STOCK_CANCEL, Gtk.ResponseType.CANCEL,
            Gtk.STOCK_OPEN, Gtk.ResponseType.OK,
        )
        md_filter = Gtk.FileFilter()
        md_filter.set_name("Markdown files (*.md, *.markdown)")
        md_filter.add_pattern("*.md")
        md_filter.add_pattern("*.markdown")
        dialog.add_filter(md_filter)

        all_filter = Gtk.FileFilter()
        all_filter.set_name("All files")
        all_filter.add_pattern("*")
        dialog.add_filter(all_filter)

        response = dialog.run()
        filename = dialog.get_filename()
        dialog.destroy()
        if response == Gtk.ResponseType.OK and filename:
            self._load_file_and_copy(Path(filename))

    def _on_drag_motion(self, _widget, _ctx, _x, _y, _time) -> bool:
        if not self._drag_active:
            self._drag_active = True
            self.card.get_style_context().remove_class("md2conf-card")
            self.card.get_style_context().add_class("md2conf-card-drag")
            self.canvas.queue_draw()
        # Return False so Gtk.DestDefaults.ALL handles Gdk.drag_status and accepts the drop.
        return False

    def _on_drag_leave(self, _widget, _ctx, _time) -> None:
        if self._drag_active:
            self._drag_active = False
            self.card.get_style_context().remove_class("md2conf-card-drag")
            self.card.get_style_context().add_class("md2conf-card")
            self.canvas.queue_draw()

    def _on_drag_data_received(
        self,
        _widget: Gtk.Widget,
        _drag_context: Gdk.DragContext,
        _x: int,
        _y: int,
        data: Gtk.SelectionData,
        _info: int,
        _time: int,
    ) -> None:
        self._on_drag_leave(_widget, _drag_context, _time)
        uris = data.get_uris()
        if uris:
            parsed = urlparse(uris[0])
            if parsed.scheme != "file":
                self._set_state("error", "Only local files are supported.")
                return
            file_path = Path(unquote(parsed.path))
        else:
            raw_text = (data.get_text() or "").strip()
            if not raw_text:
                self._set_state("error", "No valid file received.")
                return
            first_line = raw_text.splitlines()[0].strip()
            if first_line.startswith("file://"):
                file_path = Path(unquote(urlparse(first_line).path))
            else:
                file_path = Path(first_line)
        if not file_path.is_file():
            self._set_state("error", f"Not a valid file: {file_path.name}")
            return
        self._load_file_and_copy(file_path)


def main(argv: list[str] | None = None) -> int:
    """Launch the GTK3 GUI application with optional --tray minimized startup."""
    parser = argparse.ArgumentParser(description="MD2Confluence Desktop App")
    parser.add_argument(
        "--tray",
        action="store_true",
        help="Start minimized in the system tray.",
    )
    args = parser.parse_args(argv)

    win = Md2ConfWindow(enable_tray=True)
    win.connect("destroy", lambda _w: win._quit_app())

    if args.tray and win._tray_enabled:
        win._update_tray_toggle_label(False)
    else:
        win.show_all()
        win._update_tray_toggle_label(True)

    Gtk.main()
    return 0


if __name__ == "__main__":
    sys.exit(main())
