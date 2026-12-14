#!/usr/bin/env python3
"""CLI tool to compile Markdown to HTML and copy it to the OS clipboard as Rich Text (text/html)."""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys

RED = "\033[91m"
GREEN = "\033[92m"
RESET = "\033[0m"

MARKDOWN_EXTENSIONS = [
    "tables",
    "fenced_code",
    "nl2br",
    "sane_lists",
]

HTML_TEMPLATE = """<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
</head>
<body>
<div>
<!-- Bắt đầu đoạn HTML được dịch từ Markdown -->
{html_content}
<!-- Kết thúc -->
</div>
</body>
</html>"""


def print_error(message: str) -> None:
    """Print an error message in red to stderr."""
    print(f"{RED}❌ Lỗi: {message}{RESET}", file=sys.stderr)


def print_success(filename: str) -> None:
    """Print the green success message to stdout."""
    print(
        f"{GREEN}✅ Đã biên dịch {filename} và sao chép vào Clipboard dưới định dạng Rich Text. "
        f"Hãy mở Confluence và nhấn Ctrl+V (Cmd+V).{RESET}"
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse CLI arguments."""
    parser = argparse.ArgumentParser(
        description="Biên dịch file Markdown (.md) sang HTML và sao chép vào Clipboard dạng Rich Text (Confluence)."
    )
    parser.add_argument(
        "markdown_file",
        help="Đường dẫn tới file Markdown (.md) cần biên dịch.",
    )
    return parser.parse_args(argv)


def read_markdown_file(file_path: Path) -> str:
    """Validate and read a Markdown file using UTF-8 encoding."""
    if not file_path.exists():
        raise FileNotFoundError(f"Không tìm thấy file: {file_path}")
    if not file_path.is_file():
        raise IsADirectoryError(f"Đường dẫn không phải là file hợp lệ: {file_path}")
    return file_path.read_text(encoding="utf-8")


_CONFLUENCE_TAG_STYLES = {
    "table": 'class="confluenceTable" border="1" style="border-collapse: collapse; margin: 8px 0;"',
    "th": 'class="confluenceTh" style="border: 1px solid #c1c7d0; padding: 6px 10px; background-color: #f4f5f7; font-weight: bold; text-align: left;"',
    "td": 'class="confluenceTd" style="border: 1px solid #c1c7d0; padding: 6px 10px;"',
    "blockquote": 'style="border-left: 3px solid #dfe1e6; padding-left: 12px; color: #5e6c84; margin: 8px 0;"',
}


def enhance_html_for_confluence(html_body: str) -> str:
    """Add Confluence-compatible classes and inline styles to tables, blockquotes, and code blocks."""

    def _inject_attrs(match: re.Match[str]) -> str:
        tag = match.group(1).lower()
        rest = match.group(2)
        # Strip existing class/style/border so browser-copied tags don't get duplicate attributes.
        cleaned_rest = re.sub(
            r'\s+(?:class|style|border)\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)',
            "",
            rest,
            flags=re.IGNORECASE,
        )
        attrs = _CONFLUENCE_TAG_STYLES[tag]
        return f"<{tag} {attrs}{cleaned_rest}>"

    pattern = re.compile(r"<(table|th|td|blockquote)(\b[^>]*)>", re.IGNORECASE)
    html_body = pattern.sub(_inject_attrs, html_body)

    def _replace_code_block(match: re.Match[str]) -> str:
        code_inner = match.group(1)
        return (
            '<table class="confluenceTable" border="1" style="border-collapse: collapse; width: 100%; margin: 8px 0;">'
            "<tbody><tr>"
            '<td class="confluenceTd" style="border: 1px solid #c1c7d0; background-color: #f4f5f7; padding: 8px 12px;">'
            f'<pre style="margin: 0; font-family: monospace; white-space: pre-wrap;">{code_inner}</pre>'
            "</td></tr></tbody></table>"
        )

    return re.sub(
        r'<pre><code(?:\s+class="language-[^"]+")?>(.*?)</code></pre>',
        _replace_code_block,
        html_body,
        flags=re.DOTALL,
    )


_LATEX_SYMBOLS = {
    r"\leq": "≤",
    r"\le": "≤",
    r"\geq": "≥",
    r"\ge": "≥",
    r"\neq": "≠",
    r"\ne": "≠",
    r"\approx": "≈",
    r"\rightarrow": "→",
    r"\to": "→",
    r"\leftarrow": "←",
    r"\Rightarrow": "⇒",
    r"\times": "×",
    r"\cdot": "·",
    r"\pm": "±",
    r"\infty": "∞",
    r"\alpha": "α",
    r"\beta": "β",
    r"\gamma": "γ",
    r"\delta": "δ",
    r"\Delta": "Δ",
    r"\theta": "θ",
    r"\lambda": "λ",
    r"\mu": "μ",
    r"\pi": "π",
    r"\sigma": "σ",
    r"\phi": "φ",
    r"\omega": "ω",
}


def _extract_braced(text: str, pos: int) -> tuple[str, int] | None:
    """Extract content inside balanced {...} starting at pos."""
    if pos >= len(text) or text[pos] != "{":
        return None
    depth = 0
    start = pos + 1
    for i in range(pos, len(text)):
        if text[i] == "{":
            depth += 1
        elif text[i] == "}":
            depth -= 1
            if depth == 0:
                return text[start:i], i + 1
    return None


def _latex_expr_to_html(expr: str) -> str:
    """Convert a LaTeX math expression into clean Unicode/HTML for Confluence."""
    s = expr.strip()
    for cmd in (r"\text", r"\mathrm", r"\mathbf", r"\operatorname"):
        while cmd + "{" in s:
            idx = s.find(cmd + "{")
            extracted = _extract_braced(s, idx + len(cmd))
            if not extracted:
                break
            inner, end = extracted
            s = s[:idx] + inner + s[end:]

    while r"\frac{" in s:
        idx = s.find(r"\frac{")
        num_res = _extract_braced(s, idx + 5)
        if not num_res:
            break
        num, after_num = num_res
        den_res = _extract_braced(s, after_num)
        if not den_res:
            break
        den, after_den = den_res
        s = f"{s[:idx]}{num} / {den}{s[after_den:]}"

    for cmd, sym in _LATEX_SYMBOLS.items():
        s = re.sub(re.escape(cmd) + r"(?![A-Za-z])", sym, s)

    s = re.sub(r"_\{([^{}]+)\}", r"<sub>\1</sub>", s)
    s = re.sub(r"\^\{([^{}]+)\}", r"<sup>\1</sup>", s)
    s = re.sub(r"_([A-Za-z0-9])", r"<sub>\1</sub>", s)
    s = re.sub(r"\^([A-Za-z0-9])", r"<sup>\1</sup>", s)
    return s


def convert_latex_math(markdown_text: str) -> str:
    """Convert $$...$$ and $...$ math outside code blocks/inline code to HTML."""
    code_spans: list[str] = []

    def _save_code(match: re.Match[str]) -> str:
        code_spans.append(match.group(0))
        return f"\x00CODE{len(code_spans) - 1}\x00"

    text = re.sub(r"```[\s\S]*?```|`[^`\n]+`", _save_code, markdown_text)
    text = re.sub(
        r"\$\$([\s\S]+?)\$\$",
        lambda m: f'<p style="text-align: center;">{_latex_expr_to_html(m.group(1))}</p>',
        text,
    )
    text = re.sub(
        r"(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$",
        lambda m: _latex_expr_to_html(m.group(1)),
        text,
    )
    for idx, original in enumerate(code_spans):
        text = text.replace(f"\x00CODE{idx}\x00", original)
    return text


def prepare_clipboard_html(raw_html: str) -> str:
    """Extract body/fragment from browser clipboard HTML and enhance it for Confluence."""
    body_match = re.search(r"<body\b[^>]*>([\s\S]*?)</body>", raw_html, flags=re.IGNORECASE)
    inner = body_match.group(1) if body_match else raw_html
    inner = re.sub(r"<(style|script)\b[^>]*>[\s\S]*?</\1>", "", inner, flags=re.IGNORECASE)
    inner = re.sub(r"<meta\b[^>]*>", "", inner, flags=re.IGNORECASE)
    inner = inner.replace("<!--StartFragment-->", "").replace("<!--EndFragment-->", "").strip()
    enhanced = enhance_html_for_confluence(inner)
    return HTML_TEMPLATE.format(html_content=enhanced)


def compile_markdown_to_html(markdown_text: str) -> str:
    """Compile Markdown text to wrapped HTML compatible with Confluence."""
    try:
        import markdown
    except ImportError as exc:
        raise RuntimeError(
            "Thiếu thư viện 'markdown'. Hãy cài đặt bằng lệnh: pip install -r requirements.txt"
        ) from exc

    processed_md = convert_latex_math(markdown_text)
    html_body = markdown.markdown(
        processed_md,
        extensions=MARKDOWN_EXTENSIONS,
        tab_length=2,
    )
    html_body = enhance_html_for_confluence(html_body)
    return HTML_TEMPLATE.format(html_content=html_body)


def build_windows_cf_html(html: str) -> bytes:
    """Wrap HTML in the Windows CF_HTML clipboard header with UTF-8 byte offsets."""
    fragment = f"<!--StartFragment-->{html}<!--EndFragment-->"
    header_template = (
        "Version:0.9\r\n"
        "StartHTML:{start_html:010d}\r\n"
        "EndHTML:{end_html:010d}\r\n"
        "StartFragment:{start_fragment:010d}\r\n"
        "EndFragment:{end_fragment:010d}\r\n"
    )
    dummy_header = header_template.format(
        start_html=0, end_html=0, start_fragment=0, end_fragment=0
    )
    start_html = len(dummy_header.encode("utf-8"))
    fragment_bytes = fragment.encode("utf-8")
    start_fragment = start_html + len("<!--StartFragment-->".encode("utf-8"))
    end_fragment = start_html + len(fragment_bytes) - len("<!--EndFragment-->".encode("utf-8"))
    end_html = start_html + len(fragment_bytes)

    header = header_template.format(
        start_html=start_html,
        end_html=end_html,
        start_fragment=start_fragment,
        end_fragment=end_fragment,
    )
    return header.encode("utf-8") + fragment_bytes


def copy_html_windows(html: str) -> None:
    """Copy HTML to Windows clipboard using win32clipboard (HTML Format)."""
    try:
        import win32clipboard
    except ImportError as exc:
        raise RuntimeError(
            "Thiếu thư viện 'pywin32' cho Windows. Hãy cài đặt: pip install pywin32"
        ) from exc

    cf_html = win32clipboard.RegisterClipboardFormat("HTML Format")
    payload = build_windows_cf_html(html)

    win32clipboard.OpenClipboard()
    try:
        win32clipboard.EmptyClipboard()
        win32clipboard.SetClipboardData(cf_html, payload)
    finally:
        win32clipboard.CloseClipboard()


def copy_html_macos(html: str) -> None:
    """Copy HTML to macOS pasteboard via AppKit, falling back to osascript."""
    try:
        from AppKit import NSPasteboard, NSPasteboardTypeHTML

        pasteboard = NSPasteboard.generalPasteboard()
        pasteboard.clearContents()
        ok = pasteboard.setString_forType_(html, NSPasteboardTypeHTML)
        if not ok:
            raise RuntimeError("Không thể ghi dữ liệu HTML vào NSPasteboard.")
        return
    except ImportError:
        pass

    hex_html = html.encode("utf-8").hex()
    script = f'set the clipboard to «data HTML{hex_html}»'
    try:
        subprocess.run(
            ["osascript", "-e", script],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
    except FileNotFoundError as exc:
        raise RuntimeError(
            "Không tìm thấy 'osascript' hoặc thư viện 'pyobjc-framework-Cocoa' trên macOS."
        ) from exc
    except subprocess.CalledProcessError as exc:
        err = exc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"osascript thất bại khi ghi clipboard: {err}") from exc


def _run_gtk_clipboard_daemon() -> int:
    """Serve text/html and text/plain on Linux X11/Wayland clipboard until replaced."""
    payload = json.loads(sys.stdin.read())
    html = payload["html"]
    plain_text = payload["plain"]

    import gi

    gi.require_version("Gtk", "3.0")
    gi.require_version("Gdk", "3.0")
    from gi.repository import Gdk, GLib, Gtk

    ok, _ = Gtk.init_check([])
    if not ok:
        print("Khong the ket noi X11/Wayland display (kiem tra bien DISPLAY/WAYLAND_DISPLAY).", flush=True)
        return 1

    html_bytes = html.encode("utf-8")
    plain_bytes = plain_text.encode("utf-8")
    html_atom = Gdk.Atom.intern("text/html", False)

    widget = Gtk.Invisible()
    widget.realize()

    Gtk.selection_add_target(widget, Gdk.SELECTION_CLIPBOARD, html_atom, 1)
    Gtk.selection_add_target(widget, Gdk.SELECTION_CLIPBOARD, Gdk.Atom.intern("UTF8_STRING", False), 2)
    Gtk.selection_add_target(
        widget, Gdk.SELECTION_CLIPBOARD, Gdk.Atom.intern("text/plain;charset=utf-8", False), 2
    )
    Gtk.selection_add_target(widget, Gdk.SELECTION_CLIPBOARD, Gdk.Atom.intern("text/plain", False), 2)

    def on_selection_get(_widget, selection_data, info, _time):
        if info == 1:
            selection_data.set(html_atom, 8, html_bytes)
        else:
            selection_data.set_text(plain_text, len(plain_bytes))

    widget.connect("selection-get", on_selection_get)
    widget.connect("selection-clear-event", lambda *_args: Gtk.main_quit())

    if not Gtk.selection_owner_set(widget, Gdk.SELECTION_CLIPBOARD, Gdk.CURRENT_TIME):
        print("Gtk.selection_owner_set that bai.", flush=True)
        return 1

    def notify_parent():
        print("OK", flush=True)
        devnull = os.open(os.devnull, os.O_RDWR)
        for fd in (0, 1, 2):
            os.dup2(devnull, fd)
        if devnull > 2:
            os.close(devnull)
        return False

    GLib.idle_add(notify_parent)
    Gtk.main()
    return 0


def _copy_html_linux_gtk(html: str, plain_text: str) -> None:
    """Spawn a clean GTK3 background process to serve text/html and text/plain."""
    if importlib.util.find_spec("gi") is None:
        raise ImportError("PyGObject (gi) is not installed.")

    proc = subprocess.Popen(
        [sys.executable, os.path.abspath(__file__), "--_gtk-daemon"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        start_new_session=True,
    )
    assert proc.stdin is not None and proc.stdout is not None
    proc.stdin.write(json.dumps({"html": html, "plain": plain_text}))
    proc.stdin.close()

    status = proc.stdout.readline().strip()
    proc.stdout.close()
    if status == "OK":
        return

    err = proc.stderr.read().strip() if proc.stderr else ""
    proc.wait()
    raise RuntimeError(status or err or "GTK Clipboard không thể khởi tạo.")


def copy_html_linux(html: str, plain_text: str = "") -> None:
    """Copy HTML to Linux clipboard as text/html (GTK3 primary, wl-copy/xclip fallback)."""
    try:
        _copy_html_linux_gtk(html, plain_text)
        return
    except ImportError:
        pass

    if os.environ.get("WAYLAND_DISPLAY") and shutil.which("wl-copy"):
        try:
            subprocess.run(
                ["wl-copy", "--type", "text/html"],
                input=html.encode("utf-8"),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
                check=True,
            )
            return
        except subprocess.CalledProcessError as exc:
            err = exc.stderr.decode("utf-8", errors="replace").strip()
            raise RuntimeError(f"wl-copy thất bại khi ghi vào clipboard: {err}") from exc

    try:
        # stdout=subprocess.DEVNULL prevents hanging when xclip forks to serve X11 clipboard.
        subprocess.run(
            ["xclip", "-selection", "clipboard", "-t", "text/html"],
            input=html.encode("utf-8"),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            check=True,
        )
    except FileNotFoundError as exc:
        raise RuntimeError(
            "Không tìm thấy 'python3-gi' (GTK3) hoặc 'xclip'. Hãy cài đặt: sudo apt install python3-gi xclip"
        ) from exc
    except subprocess.CalledProcessError as exc:
        err = exc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(
            f"xclip thất bại khi ghi vào clipboard (kiểm tra biến môi trường DISPLAY): {err}"
        ) from exc


def copy_html_to_clipboard(html: str, plain_text: str = "") -> None:
    """Detect OS via platform.system() and inject HTML into clipboard."""
    os_name = platform.system()
    if os_name == "Linux":
        copy_html_linux(html, plain_text)
    elif os_name == "Windows":
        copy_html_windows(html)
    elif os_name == "Darwin":
        copy_html_macos(html)
    else:
        raise NotImplementedError(f"Hệ điều hành không được hỗ trợ: {os_name}")


def main(argv: list[str] | None = None) -> int:
    """CLI entry point."""
    if argv is None:
        argv = sys.argv[1:]
    if argv == ["--_gtk-daemon"]:
        return _run_gtk_clipboard_daemon()

    args = parse_args(argv)
    file_path = Path(args.markdown_file)

    try:
        md_content = read_markdown_file(file_path)
        html_content = compile_markdown_to_html(md_content)
        copy_html_to_clipboard(html_content, md_content)
    except (FileNotFoundError, IsADirectoryError, NotImplementedError, RuntimeError, OSError) as exc:
        print_error(str(exc))
        return 1

    print_success(file_path.name)
    return 0


if __name__ == "__main__":
    sys.exit(main())
