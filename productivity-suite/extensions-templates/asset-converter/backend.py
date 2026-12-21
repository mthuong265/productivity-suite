#!/usr/bin/env python3
"""Backend for Productivity Suite Asset Studio (Compress & Convert Images + PDF)."""
from __future__ import annotations

import base64
import io
import json
import os
import shutil
import subprocess
import sys
import urllib.parse
from pathlib import Path

try:
    from PIL import Image, ImageColor, ImageOps
    HAS_PIL = True
except Exception:
    HAS_PIL = False

try:
    from pypdf import PdfReader, PdfWriter
    HAS_PYPDF = True
except Exception:
    HAS_PYPDF = False

HAS_GS = shutil.which("gs") is not None
HAS_QPDF = shutil.which("qpdf") is not None
SOFFICE_BIN = (
    shutil.which("soffice")
    or shutil.which("libreoffice")
    or ("/snap/bin/libreoffice" if Path("/snap/bin/libreoffice").exists() else None)
)
PANDOC_BIN = shutil.which("pandoc")
CHROME_BIN = (
    shutil.which("google-chrome")
    or shutil.which("chromium")
    or shutil.which("chromium-browser")
    or shutil.which("microsoft-edge")
)
DEFAULT_OUT_DIR = Path.home() / "Pictures" / "AssetConverter"
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff", ".tif", ".gif"}
DOC_EXTS = {".docx", ".doc", ".odt", ".rtf"}
VALID_EXTS = IMAGE_EXTS | {".pdf", ".svg"} | DOC_EXTS


def get_query() -> str:
    if len(sys.argv) > 1 and sys.argv[1].strip():
        return sys.argv[1].strip()
    return os.environ.get("PS_QUERY", "").strip()


def respond(payload: dict):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False))
    sys.stdout.flush()


def unique_dest(dest: Path) -> Path:
    if not dest.exists():
        return dest
    stem, suffix, parent = dest.stem, dest.suffix, dest.parent
    idx = 1
    while True:
        cand = parent / f"{stem}_{idx}{suffix}"
        if not cand.exists():
            return cand
        idx += 1


def make_thumb_b64(path: Path, max_dim: int = 72) -> str:
    if path.suffix.lower() in (".pdf", ".svg") or path.suffix.lower() in DOC_EXTS or not HAS_PIL:
        return ""
    try:
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im)
            im.thumbnail((max_dim, max_dim))
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
            buf = io.BytesIO()
            im.save(buf, format="WEBP", quality=70)
            return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:
        return ""


def file_to_data_url(path: Path, max_dim: int = 900) -> str:
    ext = path.suffix.lower()
    if ext == ".svg":
        try:
            raw_svg = path.read_bytes()
            if len(raw_svg) <= 2 * 1024 * 1024:
                return "data:image/svg+xml;base64," + base64.b64encode(raw_svg).decode("ascii")
        except Exception:
            return ""
        return ""
    if not HAS_PIL or ext == ".pdf" or ext in DOC_EXTS:
        return ""
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im)
        if max(im.width, im.height) > max_dim:
            im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def inspect_paths(raw_json: str) -> dict:
    try:
        paths = json.loads(raw_json)
    except Exception as e:
        return {"ok": False, "error": f"Danh sách đường dẫn không hợp lệ: {e}"}

    if not isinstance(paths, list):
        return {"ok": False, "error": "Cần truyền mảng đường dẫn."}

    files = []
    for raw in paths:
        p = Path(str(raw)).expanduser()
        if p.is_file() and p.suffix.lower() in VALID_EXTS:
            files.append({
                "name": p.name,
                "path": str(p),
                "ext": p.suffix.lower().lstrip("."),
                "folder": p.parent.name,
                "size": p.stat().st_size,
                "thumb": make_thumb_b64(p),
            })
    return {"ok": True, "files": files}


def read_clipboard_uris() -> dict:
    raw = ""
    for cmd in (
        ["wl-paste", "--type", "text/uri-list"],
        ["xclip", "-selection", "clipboard", "-o", "-t", "text/uri-list"],
        ["xsel", "--clipboard", "--output"],
    ):
        if shutil.which(cmd[0]):
            try:
                res = subprocess.run(cmd, capture_output=True, text=True, timeout=2)
                if res.returncode == 0 and res.stdout.strip():
                    raw = res.stdout.strip()
                    break
            except Exception:
                pass

    files = []
    for line in raw.splitlines():
        line = line.strip()
        p = None
        if line.startswith("file://"):
            p = Path(urllib.parse.unquote(line[7:]))
        elif line.startswith("/"):
            p = Path(line)
        if p and p.is_file() and p.suffix.lower() in VALID_EXTS:
            files.append({
                "name": p.name,
                "path": str(p),
                "ext": p.suffix.lower().lstrip("."),
                "size": p.stat().st_size,
                "thumb": make_thumb_b64(p),
            })
    return {"ok": True, "files": files}


def open_dir(raw_path: str) -> dict:
    target = Path(raw_path).expanduser() if raw_path else DEFAULT_OUT_DIR
    target.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.Popen(
            ["xdg-open", str(target)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        return {"ok": True, "dir": str(target)}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def handle_preview(raw_json: str) -> dict:
    try:
        req = json.loads(raw_json)
        orig_path = req.get("orig_path")
        out_path = req.get("out_path")
        return {
            "ok": True,
            "orig_url": file_to_data_url(Path(orig_path).expanduser()) if orig_path else "",
            "out_url": file_to_data_url(Path(out_path).expanduser()) if out_path else "",
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}



def _extract_docx_blocks(docx_path: Path) -> list[tuple[str, str]]:
    """Zero-dependency .docx XML parser returning [(kind, text), ...]."""
    import xml.etree.ElementTree as ET
    import zipfile

    blocks = []
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with zipfile.ZipFile(docx_path, "r") as zf:
        if "word/document.xml" not in zf.namelist():
            return blocks
        root = ET.fromstring(zf.read("word/document.xml"))
    body = root.find("w:body", ns)
    if body is None:
        return blocks

    def para_text(p):
        parts = []
        for elem in p.iter():
            tag = elem.tag.split("}")[-1]
            if tag == "t" and elem.text:
                parts.append(elem.text)
            elif tag == "tab":
                parts.append("    ")
            elif tag in ("br", "cr"):
                parts.append("\n")
        return "".join(parts).strip()

    for child in body:
        tag = child.tag.split("}")[-1]
        if tag == "p":
            txt = para_text(child)
            if not txt:
                blocks.append(("blank", ""))
                continue
            pstyle = ""
            pPr = child.find("w:pPr", ns)
            if pPr is not None:
                ps = pPr.find("w:pStyle", ns)
                if ps is not None:
                    pstyle = ps.attrib.get(f"{{{ns['w']}}}val", "")
                numPr = pPr.find("w:numPr", ns)
                if numPr is not None and not txt.startswith("•"):
                    txt = "• " + txt
            if pstyle.lower().startswith("heading1") or pstyle.lower() == "title":
                blocks.append(("h1", txt))
            elif pstyle.lower().startswith("heading"):
                blocks.append(("h2", txt))
            else:
                blocks.append(("p", txt))
        elif tag == "tbl":
            for tr in child.findall("w:tr", ns):
                cells = []
                for tc in tr.findall("w:tc", ns):
                    c_parts = [para_text(p) for p in tc.findall("w:p", ns)]
                    cells.append(" ".join(x for x in c_parts if x))
                line = "  |  ".join(cells).strip()
                if line:
                    blocks.append(("p", line))
            blocks.append(("blank", ""))
    return blocks


def _docx_to_html(blocks: list[tuple[str, str]], title: str) -> str:
    import html as _html
    body_parts = []
    for kind, txt in blocks:
        esc = _html.escape(txt).replace("\n", "<br/>")
        if kind == "h1":
            body_parts.append(f"<h1>{esc}</h1>")
        elif kind == "h2":
            body_parts.append(f"<h2>{esc}</h2>")
        elif kind == "blank":
            body_parts.append("<div class='sp'></div>")
        else:
            body_parts.append(f"<p>{esc}</p>")
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><title>{_html.escape(title)}</title>
<style>
  @page {{ size: A4; margin: 20mm 18mm; }}
  body {{ font-family: 'Noto Sans', 'DejaVu Sans', 'Liberation Sans', sans-serif; font-size: 11pt; line-height: 1.55; color: #18181b; }}
  h1 {{ font-size: 18pt; margin: 0 0 10pt; font-weight: 700; color: #09090b; }}
  h2 {{ font-size: 13.5pt; margin: 14pt 0 6pt; font-weight: 600; color: #18181b; }}
  p {{ margin: 0 0 6pt; }}
  .sp {{ height: 6pt; }}
</style></head><body>{"".join(body_parts)}</body></html>"""


def _find_unicode_font(bold: bool = False) -> str | None:
    candidates = (
        [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
            "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
        ]
        if bold
        else [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
            "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
        ]
    )
    for c in candidates:
        if Path(c).exists():
            return c
    return None


def _render_blocks_pillow_pdf(blocks: list[tuple[str, str]], dest: Path):
    from PIL import ImageDraw, ImageFont
    W, H = 1240, 1754  # A4 @ 150 DPI
    MX, MY = 110, 110
    MAX_W = W - MX * 2
    reg_path = _find_unicode_font(False)
    bold_path = _find_unicode_font(True) or reg_path
    f_p = ImageFont.truetype(reg_path, 24) if reg_path else ImageFont.load_default()
    f_h1 = ImageFont.truetype(bold_path, 38) if bold_path else f_p
    f_h2 = ImageFont.truetype(bold_path, 29) if bold_path else f_p

    pages = []
    cur = Image.new("RGB", (W, H), (255, 255, 255))
    draw = ImageDraw.Draw(cur)
    y = MY

    def new_page():
        nonlocal cur, draw, y
        pages.append(cur)
        cur = Image.new("RGB", (W, H), (255, 255, 255))
        draw = ImageDraw.Draw(cur)
        y = MY

    def wrap_text(text: str, font) -> list[str]:
        lines = []
        for raw_line in text.split("\n"):
            words = raw_line.split(" ")
            line = ""
            for w in words:
                cand = f"{line} {w}".strip()
                if draw.textlength(cand, font=font) <= MAX_W:
                    line = cand
                else:
                    if line:
                        lines.append(line)
                    line = w
            if line:
                lines.append(line)
        return lines or [""]

    for kind, txt in blocks:
        if kind == "blank":
            y += 14
            if y > H - MY:
                new_page()
            continue
        font = f_h1 if kind == "h1" else (f_h2 if kind == "h2" else f_p)
        step = 50 if kind == "h1" else (38 if kind == "h2" else 34)
        for line in wrap_text(txt, font):
            if y + step > H - MY:
                new_page()
            draw.text((MX, y), line, fill=(20, 20, 24), font=font)
            y += step
        y += 10 if kind in ("h1", "h2") else 6

    pages.append(cur)
    pages[0].save(dest, "PDF", resolution=150.0, save_all=True, append_images=pages[1:])


def convert_word_to_pdf(src_bytes: bytes | None, src_path: Path | None, dest: Path, src_ext: str) -> int:
    import tempfile
    src_ext = (src_ext or "").lower().lstrip(".")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        if src_path is not None and src_path.is_file():
            in_file = src_path
        else:
            in_file = tmp / f"input.{src_ext or 'docx'}"
            in_file.write_bytes(src_bytes or b"")

        # 1. Best fidelity: LibreOffice / soffice
        if SOFFICE_BIN:
            try:
                profile_dir = tmp / "lo_profile"
                out_dir = tmp / "out"
                out_dir.mkdir(parents=True, exist_ok=True)
                cmd = [
                    SOFFICE_BIN, "--headless", "--norestore",
                    f"-env:UserInstallation=file://{profile_dir}",
                    "--convert-to", "pdf", "--outdir", str(out_dir), str(in_file),
                ]
                res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
                pdfs = list(out_dir.glob("*.pdf"))
                if res.returncode == 0 and pdfs:
                    shutil.move(str(pdfs[0]), str(dest))
                    return dest.stat().st_size
            except Exception:
                pass

        # 2. Pandoc fallback
        if PANDOC_BIN and src_ext in ("docx", "odt", "rtf"):
            try:
                res = subprocess.run([PANDOC_BIN, str(in_file), "-o", str(dest)], capture_output=True, text=True, timeout=60)
                if res.returncode == 0 and dest.exists() and dest.stat().st_size > 0:
                    return dest.stat().st_size
            except Exception:
                pass

        # 3. Pure-Python .docx fallback (WeasyPrint -> Headless Chrome -> Pillow Unicode PDF)
        if src_ext == "docx":
            blocks = _extract_docx_blocks(in_file)
            if not blocks:
                blocks = [("p", "(Empty document)")]
            html_str = _docx_to_html(blocks, in_file.stem)
            try:
                import weasyprint
                weasyprint.HTML(string=html_str).write_pdf(str(dest))
                if dest.exists() and dest.stat().st_size > 0:
                    return dest.stat().st_size
            except Exception:
                pass
            if CHROME_BIN:
                try:
                    html_path = tmp / "doc.html"
                    chrome_profile = tmp / "chrome_profile"
                    html_path.write_text(html_str, encoding="utf-8")
                    cmd = [
                        CHROME_BIN, "--headless=new", "--disable-gpu", "--no-sandbox",
                        f"--user-data-dir={chrome_profile}",
                        f"--print-to-pdf={dest}", "--no-pdf-header-footer", str(html_path),
                    ]
                    res = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
                    if res.returncode == 0 and dest.exists() and dest.stat().st_size > 0:
                        return dest.stat().st_size
                except Exception:
                    pass
            if HAS_PIL:
                _render_blocks_pillow_pdf(blocks, dest)
                if dest.exists() and dest.stat().st_size > 0:
                    return dest.stat().st_size

        raise RuntimeError("Cần LibreOffice (sudo apt install libreoffice-writer) cho định dạng .doc/.odt/.rtf.")


def compress_pdf(src_bytes: bytes | None, src_path: Path | None, dest: Path, pdf_preset: str) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    temp_in = None
    try:
        if src_path is None:
            temp_in = dest.parent / f".tmp_{dest.stem}.pdf"
            temp_in.write_bytes(src_bytes or b"")
            in_file = temp_in
        else:
            in_file = src_path

        preset_map = {
            "screen": "/screen",
            "ebook": "/ebook",
            "printer": "/printer",
        }
        gs_setting = preset_map.get(pdf_preset, "/ebook")

        if HAS_GS:
            cmd = [
                "gs",
                "-sDEVICE=pdfwrite",
                "-dCompatibilityLevel=1.4",
                f"-dPDFSETTINGS={gs_setting}",
                "-dNOPAUSE",
                "-dQUIET",
                "-dBATCH",
                f"-sOutputFile={dest}",
                str(in_file),
            ]
            res = subprocess.run(cmd, capture_output=True, text=True)
            if res.returncode == 0 and dest.exists():
                return dest.stat().st_size

        if HAS_QPDF:
            cmd = ["qpdf", "--recompress-flate", "--object-streams=generate", str(in_file), str(dest)]
            res = subprocess.run(cmd, capture_output=True, text=True)
            if res.returncode == 0 and dest.exists():
                return dest.stat().st_size

        if HAS_PYPDF:
            reader = PdfReader(str(in_file))
            writer = PdfWriter()
            for page in reader.pages:
                writer.add_page(page)
            for page in writer.pages:
                page.compress_content_streams()
            if hasattr(writer, "compress_identical_objects"):
                writer.compress_identical_objects(remove_identicals=True, remove_orphans=True)
            with open(dest, "wb") as f:
                writer.write(f)
            return dest.stat().st_size

        raise RuntimeError("Thiếu Ghostscript (gs), qpdf hoặc pypdf để nén PDF.")
    finally:
        if temp_in and temp_in.exists():
            temp_in.unlink(missing_ok=True)


def resize_image(im: Image.Image, max_width: int, scale_pct: int) -> Image.Image:
    w, h = im.width, im.height
    if scale_pct and 0 < scale_pct < 100:
        w = max(1, int(round(w * (scale_pct / 100.0))))
        h = max(1, int(round(h * (scale_pct / 100.0))))
        im = im.resize((w, h), Image.Resampling.LANCZOS)
    if max_width and max_width > 0 and im.width > max_width:
        ratio = max_width / float(im.width)
        new_h = max(1, int(round(im.height * ratio)))
        im = im.resize((max_width, new_h), Image.Resampling.LANCZOS)
    return im


def save_single_format(
    im: Image.Image,
    dest: Path,
    fmt: str,
    quality: int,
    lossless: bool,
    tiny_png: bool,
    bg_color: str,
    keep_icc: bool,
    jpg_progressive: bool = True,
) -> tuple[int, int, int]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    icc = im.info.get("icc_profile") if keep_icc else None

    if fmt == "webp":
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        kw = {"format": "WEBP", "method": 6}
        if icc:
            kw["icc_profile"] = icc
        if lossless:
            kw["lossless"] = True
            kw["quality"] = 100
        else:
            kw["quality"] = max(1, min(100, int(quality)))
        im.save(dest, **kw)
        return dest.stat().st_size, im.width, im.height

    if fmt == "png":
        work = im
        if work.mode not in ("RGB", "RGBA", "P"):
            work = work.convert("RGBA" if "A" in work.getbands() else "RGB")
        if tiny_png:
            if work.mode == "RGBA":
                work = work.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
            elif work.mode == "RGB":
                work = work.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        kw = {"format": "PNG", "optimize": True, "compress_level": 9}
        if icc and work.mode != "P":
            kw["icc_profile"] = icc
        work.save(dest, **kw)
        return dest.stat().st_size, im.width, im.height

    if fmt in ("jpeg", "jpg"):
        rgb_bg = ImageColor.getrgb(bg_color or "#ffffff")
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            canvas = Image.new("RGB", rgba.size, rgb_bg)
            canvas.paste(rgba, mask=rgba.split()[3])
            work = canvas
        else:
            work = im.convert("RGB")
        q_val = max(1, min(100, int(quality)))
        kw = {
            "format": "JPEG",
            "quality": q_val,
            "optimize": True,
            "progressive": bool(jpg_progressive),
            "subsampling": 2 if q_val <= 90 else 0,
        }
        if icc:
            kw["icc_profile"] = icc
        work.save(dest, **kw)
        return dest.stat().st_size, work.width, work.height

    if fmt == "pdf":
        rgb_bg = ImageColor.getrgb(bg_color or "#ffffff")
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            canvas = Image.new("RGB", rgba.size, rgb_bg)
            canvas.paste(rgba, mask=rgba.split()[3])
            work = canvas
        else:
            work = im.convert("RGB")
        work.save(dest, format="PDF", resolution=150.0)
        return dest.stat().st_size, work.width, work.height

    if fmt == "ico":
        rgba = im.convert("RGBA")
        side = max(rgba.width, rgba.height, 256)
        square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        rgba.thumbnail((side, side), Image.Resampling.LANCZOS)
        square.paste(rgba, ((side - rgba.width) // 2, (side - rgba.height) // 2))
        sizes = [(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
        square.save(dest, format="ICO", sizes=sizes)
        return dest.stat().st_size, 256, 256

    raise ValueError(f"Định dạng chưa hỗ trợ: {fmt}")


def handle_convert(raw_json: str) -> dict:
    try:
        req = json.loads(raw_json)
    except Exception as e:
        return {"ok": False, "error": f"Payload không hợp lệ: {e}"}

    items = req.get("items") or []
    if not items:
        return {"ok": False, "error": "Chưa có file nào để xử lý."}

    intent = str(req.get("intent", "convert")).lower()  # "compress" | "convert"
    target_fmt = str(req.get("format", "webp")).lower()
    quality = int(req.get("quality", 82))
    lossless = bool(req.get("lossless", False))
    tiny_png = bool(req.get("tiny_png", True))
    jpg_progressive = bool(req.get("jpg_progressive", True))
    pdf_preset = str(req.get("pdf_preset", "ebook")).lower()
    bg_color = str(req.get("bg_color", "#ffffff"))
    keep_icc = bool(req.get("keep_icc", False))
    max_width = int(req.get("max_width", 0) or 0)
    scale_pct = int(req.get("scale_pct", 100) or 100)
    suffix = str(req.get("suffix", "") or "").strip()
    out_mode = req.get("out_mode", "custom")
    custom_dir = Path(req.get("out_dir") or DEFAULT_OUT_DIR).expanduser()
    retina_fmt = str(req.get("retina_format", "png")).lower()

    results = []
    total_orig = 0
    total_out = 0
    last_dir = str(custom_dir)

    for item in items:
        src_path_str = item.get("path")
        data_url = item.get("data_url")
        name = item.get("name") or (Path(src_path_str).name if src_path_str else "file.png")
        stem = Path(name).stem
        src_ext = Path(name).suffix.lower().lstrip(".")

        try:
            src_path = Path(src_path_str).expanduser() if src_path_str else None
            if src_path and not data_url:
                if not src_path.is_file():
                    raise FileNotFoundError(f"Không tìm thấy file: {src_path}")
                img_bytes = src_path.read_bytes()
                target_dir = src_path.parent if out_mode == "alongside" else custom_dir
            elif data_url:
                _, b64 = data_url.split(",", 1) if "," in data_url else ("", data_url)
                img_bytes = base64.b64decode(b64)
                target_dir = src_path.parent if (src_path and out_mode == "alongside") else custom_dir
            else:
                raise ValueError("Thiếu dữ liệu file đầu vào")

            orig_bytes = int(item.get("orig_bytes") or len(img_bytes))

            # Word / Document -> PDF handling
            if f".{src_ext}" in DOC_EXTS:
                if intent == "convert" and target_fmt != "pdf":
                    raise ValueError("File Word chỉ hỗ trợ chuyển sang PDF")
                dest = unique_dest(target_dir / f"{stem}{suffix}.pdf")
                last_dir = str(dest.parent)
                out_bytes = convert_word_to_pdf(img_bytes, src_path if not data_url else None, dest, src_ext)
                saved_pct = round((1.0 - (out_bytes / orig_bytes)) * 100, 1) if orig_bytes > 0 else 0.0
                total_orig += orig_bytes
                total_out += out_bytes
                results.append({
                    "ok": True,
                    "name": name,
                    "out_name": dest.name,
                    "out_path": str(dest),
                    "orig_bytes": orig_bytes,
                    "out_bytes": out_bytes,
                    "saved_pct": saved_pct,
                    "width": 0,
                    "height": 0,
                    "is_pdf": True,
                })
                continue

            # PDF handling
            if src_ext == "pdf":
                if intent != "compress":
                    raise ValueError("PDF chỉ hỗ trợ ở chế độ Nén nhẹ")
                dest = unique_dest(target_dir / f"{stem}{suffix or '-min'}.pdf")
                last_dir = str(dest.parent)
                out_bytes = compress_pdf(img_bytes, src_path if not data_url else None, dest, pdf_preset)
                saved_pct = round((1.0 - (out_bytes / orig_bytes)) * 100, 1) if orig_bytes > 0 else 0.0
                total_orig += orig_bytes
                total_out += out_bytes
                results.append({
                    "ok": True,
                    "name": name,
                    "out_name": dest.name,
                    "out_path": str(dest),
                    "orig_bytes": orig_bytes,
                    "out_bytes": out_bytes,
                    "saved_pct": saved_pct,
                    "width": 0,
                    "height": 0,
                    "is_pdf": True,
                })
                continue

            if not HAS_PIL:
                raise RuntimeError("Thiếu thư viện Pillow (chạy: pip install pillow).")

            # Determine format for this image
            if intent == "compress":
                c_fmt = str(req.get("compress_format", "auto")).lower()
                if c_fmt in ("jpeg", "jpg", "png", "webp"):
                    fmt = "jpeg" if c_fmt in ("jpeg", "jpg") else c_fmt
                else:
                    fmt = "jpeg" if src_ext in ("jpg", "jpeg") else ("webp" if src_ext == "webp" else "png")
            else:
                fmt = target_fmt

            if src_ext == "svg" and not data_url:
                results.append({"ok": False, "name": name, "error": "Chưa hỗ trợ chuyển đổi trực tiếp file SVG khi không có bản raster preview."})
                continue

            with Image.open(io.BytesIO(img_bytes)) as raw_im:
                im = ImageOps.exif_transpose(raw_im)
                if fmt == "retina":
                    base_w, base_h = im.width, im.height
                    ext = "webp" if retina_fmt == "webp" else "png"
                    retina_bytes = 0
                    primary_dest = None
                    for mult, tag in ((3, "@3x"), (2, "@2x"), (1, "")):
                        rw = max(1, int(round(base_w * (mult / 3.0))))
                        rh = max(1, int(round(base_h * (mult / 3.0))))
                        scaled = im.resize((rw, rh), Image.Resampling.LANCZOS) if mult < 3 else im
                        dest = unique_dest(target_dir / f"{stem}{suffix}{tag}.{ext}")
                        sz, _, _ = save_single_format(scaled, dest, ext, quality, lossless, tiny_png, bg_color, keep_icc, jpg_progressive)
                        retina_bytes += sz
                        if mult == 3:
                            primary_dest = dest
                    last_dir = str(target_dir)
                    saved_pct = round((1.0 - (retina_bytes / orig_bytes)) * 100, 1) if orig_bytes > 0 else 0.0
                    total_orig += orig_bytes
                    total_out += retina_bytes
                    results.append({
                        "ok": True,
                        "name": name,
                        "out_name": f"{stem}{suffix}(@1x..3x).{ext}",
                        "out_path": str(primary_dest),
                        "orig_bytes": orig_bytes,
                        "out_bytes": retina_bytes,
                        "saved_pct": saved_pct,
                        "width": base_w,
                        "height": base_h,
                    })
                else:
                    im = resize_image(im, max_width, scale_pct)
                    ext = "jpg" if fmt in ("jpeg", "jpg") else fmt
                    use_suffix = suffix if suffix else ("-min" if intent == "compress" and out_mode == "alongside" else "")
                    dest = unique_dest(target_dir / f"{stem}{use_suffix}.{ext}")
                    last_dir = str(dest.parent)
                    out_bytes, w, h = save_single_format(im, dest, fmt, quality, lossless, tiny_png, bg_color, keep_icc, jpg_progressive)
                    saved_pct = round((1.0 - (out_bytes / orig_bytes)) * 100, 1) if orig_bytes > 0 else 0.0
                    total_orig += orig_bytes
                    total_out += out_bytes
                    results.append({
                        "ok": True,
                        "name": name,
                        "out_name": dest.name,
                        "out_path": str(dest),
                        "orig_bytes": orig_bytes,
                        "out_bytes": out_bytes,
                        "saved_pct": saved_pct,
                        "width": w,
                        "height": h,
                    })
        except Exception as e:
            results.append({"ok": False, "name": name, "error": str(e)})

    overall_saved = round((1.0 - (total_out / total_orig)) * 100, 1) if total_orig > 0 else 0.0
    return {
        "ok": True,
        "results": results,
        "total_orig": total_orig,
        "total_out": total_out,
        "overall_saved_pct": overall_saved,
        "out_dir": last_dir,
    }


def main():
    query = get_query()
    if not query or query == "info":
        respond({
            "ok": True,
            "has_pil": HAS_PIL,
            "has_gs": HAS_GS,
            "has_qpdf": HAS_QPDF,
            "has_pypdf": HAS_PYPDF,
            "has_soffice": bool(SOFFICE_BIN),
            "default_out_dir": str(DEFAULT_OUT_DIR),
        })
    elif query.startswith("inspect:"):
        respond(inspect_paths(query[len("inspect:"):]))
    elif query == "read_clipboard":
        respond(read_clipboard_uris())
    elif query.startswith("preview:"):
        respond(handle_preview(query[len("preview:"):]))
    elif query.startswith("open_dir:"):
        respond(open_dir(query[len("open_dir:"):]))
    elif query.startswith("convert:"):
        respond(handle_convert(query[len("convert:"):]))
    else:
        respond({"ok": False, "error": f"Unknown command: {query}"})


if __name__ == "__main__":
    main()
