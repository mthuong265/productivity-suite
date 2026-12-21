"""Chụp Choẹt Photobooth backend: LAN HTTPS phone camera server, localhost preview bridge, offline QR SVG & PNG export."""
import base64
import datetime
import http.server
import json
import os
import platform
import re
import secrets
import shutil
import signal
import socket
import ssl
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "pocket-pet"
SERVER_META = DATA_DIR / "chup_choet_server.json"
CERT_DIR = DATA_DIR / "chup_choet_cert"
BIN_DIR = DATA_DIR / "bin"
PICTURES_DIR = Path.home() / "Pictures" / "ChupChoet"
RELAY_BASE_URL = "https://chup-choet-relay.mochi-booth.workers.dev"
SERVER_VER = 3
IDLE_TIMEOUT_SEC = 20 * 60


def ensure_cloudflared_bin() -> str:
    """Locate system cloudflared or auto-download official standalone Linux binary."""
    found = shutil.which("cloudflared")
    if found:
        return found
    local_bin = BIN_DIR / "cloudflared"
    if local_bin.exists() and local_bin.stat().st_size > 1_000_000 and os.access(local_bin, os.X_OK):
        return str(local_bin)

    arch = (platform.machine() or "").lower()
    if arch in ("x86_64", "amd64"):
        asset = "cloudflared-linux-amd64"
    elif arch in ("aarch64", "arm64"):
        asset = "cloudflared-linux-arm64"
    elif arch in ("armv7l", "armhf"):
        asset = "cloudflared-linux-arm"
    else:
        asset = "cloudflared-linux-amd64"

    BIN_DIR.mkdir(parents=True, exist_ok=True)
    dl_url = f"https://github.com/cloudflare/cloudflared/releases/latest/download/{asset}"
    req = urllib.request.Request(dl_url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=35) as resp:
        data = resp.read()
    if len(data) < 1_000_000:
        raise RuntimeError("cloudflared download too small")
    tmp = local_bin.with_suffix(".tmp")
    tmp.write_bytes(data)
    os.chmod(tmp, 0o755)
    tmp.replace(local_bin)
    return str(local_bin)


def _is_proxied_request(headers) -> bool:
    """Return True if request came through Cloudflare/reverse proxy rather than local desktop."""
    for h in ("CF-Connecting-IP", "Cf-Ray", "X-Forwarded-For"):
        if headers.get(h):
            return True
    host = (headers.get("Host") or "").lower().split(":", 1)[0]
    if host.endswith(".trycloudflare.com"):
        return True
    return False


# ============================================================================
# 1. Pure-Python Offline QR Code Generator (Byte Mode, ECC Level L, V1..V6)
# ============================================================================

_QR_GF_EXP = [0] * 512
_QR_GF_LOG = [0] * 256


def _init_gf_tables():
    x = 1
    for i in range(255):
        _QR_GF_EXP[i] = x
        _QR_GF_LOG[x] = i
        x <<= 1
        if x & 0x100:
            x ^= 0x11D
    for i in range(255, 512):
        _QR_GF_EXP[i] = _QR_GF_EXP[i - 255]


_init_gf_tables()


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _QR_GF_EXP[_QR_GF_LOG[a] + _QR_GF_LOG[b]]


def _rs_gen_poly(degree: int):
    poly = [1]
    for i in range(degree):
        nxt = [0] * (len(poly) + 1)
        g = _QR_GF_EXP[i]
        for j, c in enumerate(poly):
            nxt[j] ^= c
            nxt[j + 1] ^= _gf_mul(c, g)
        poly = nxt
    return poly


def _rs_encode(data: list, ec_count: int) -> list:
    gen = _rs_gen_poly(ec_count)
    res = list(data) + [0] * ec_count
    for i in range(len(data)):
        coef = res[i]
        if coef != 0:
            for j in range(1, len(gen)):
                res[i + j] ^= _gf_mul(gen[j], coef)
    return res[len(data):]


# Version specs for ECC-L: (version, size, total_data_bytes, ec_per_block, num_blocks, align_coords)
_QR_SPECS_L = [
    (1, 21, 19, 7, 1, []),
    (2, 25, 34, 10, 1, [6, 18]),
    (3, 29, 55, 15, 1, [6, 22]),
    (4, 33, 80, 20, 1, [6, 26]),
    (5, 37, 108, 26, 1, [6, 30]),
    (6, 41, 136, 18, 2, [6, 34]),
]


def _qr_encode_matrix(text: str):
    raw = text.encode("utf-8")
    spec = None
    for s in _QR_SPECS_L:
        # 4-bit mode + 8-bit len + payload + 4-bit terminator fits in total_data_bytes
        if len(raw) + 2 <= s[2]:
            spec = s
            break
    if spec is None:
        spec = _QR_SPECS_L[-1]
        raw = raw[: spec[2] - 2]

    ver, size, total_data, ec_per_blk, num_blks, align = spec

    # Build bit stream (Mode 0100 = Byte, 8-bit length for V1..V9)
    bits = [0, 1, 0, 0]
    for b in range(7, -1, -1):
        bits.append((len(raw) >> b) & 1)
    for byte in raw:
        for b in range(7, -1, -1):
            bits.append((byte >> b) & 1)
    max_bits = total_data * 8
    for _ in range(min(4, max_bits - len(bits))):
        bits.append(0)
    while len(bits) % 8 != 0:
        bits.append(0)
    codewords = []
    for i in range(0, len(bits), 8):
        val = 0
        for j in range(8):
            val = (val << 1) | bits[i + j]
        codewords.append(val)
    pad_bytes = [0xEC, 0x11]
    idx = 0
    while len(codewords) < total_data:
        codewords.append(pad_bytes[idx % 2])
        idx += 1

    # Split into blocks and interleave (for V1..V6 L, all blocks have equal data length)
    blk_len = total_data // num_blks
    data_blocks = [codewords[i * blk_len : (i + 1) * blk_len] for i in range(num_blks)]
    ec_blocks = [_rs_encode(b, ec_per_blk) for b in data_blocks]
    final_bytes = []
    for col in range(blk_len):
        for b in data_blocks:
            final_bytes.append(b[col])
    for col in range(ec_per_blk):
        for e in ec_blocks:
            final_bytes.append(e[col])

    # Build matrix: None = unreserved, True/False = module
    mat = [[None] * size for _ in range(size)]
    func = [[False] * size for _ in range(size)]

    def set_mod(r, c, v, is_func=True):
        if 0 <= r < size and 0 <= c < size:
            mat[r][c] = bool(v)
            if is_func:
                func[r][c] = True

    def draw_finder(r0, c0):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                rr, cc = r0 + dr, c0 + dc
                if not (0 <= rr < size and 0 <= cc < size):
                    continue
                if dr in (-1, 7) or dc in (-1, 7):
                    set_mod(rr, cc, False)
                elif dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4):
                    set_mod(rr, cc, True)
                else:
                    set_mod(rr, cc, False)

    draw_finder(0, 0)
    draw_finder(0, size - 7)
    draw_finder(size - 7, 0)

    # Alignment patterns
    for ar in align:
        for ac in align:
            if (ar < 9 and ac < 9) or (ar < 9 and ac > size - 9) or (ar > size - 9 and ac < 9):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    val = abs(dr) == 2 or abs(dc) == 2 or (dr == 0 and dc == 0)
                    set_mod(ar + dr, ac + dc, val)

    # Timing patterns
    for i in range(8, size - 8):
        if not func[6][i]:
            set_mod(6, i, i % 2 == 0)
        if not func[i][6]:
            set_mod(i, 6, i % 2 == 0)

    # Dark module + reserve format info areas
    set_mod(size - 8, 8, True)
    for i in range(9):
        if i != 6:
            func[8][i] = True
            func[i][8] = True
    for i in range(8):
        func[8][size - 1 - i] = True
        func[size - 1 - i][8] = True

    # Place data bits
    bit_stream = []
    for b in final_bytes:
        for k in range(7, -1, -1):
            bit_stream.append((b >> k) & 1)

    b_idx = 0
    up = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not func[r][c]:
                    bit = bit_stream[b_idx] if b_idx < len(bit_stream) else 0
                    b_idx += 1
                    mat[r][c] = bool(bit)
        up = not up
        col -= 2

    # Format bits (ECC L = 01, mask 0..7)
    def format_bits(mask_id: int) -> int:
        data = (0b01 << 3) | mask_id
        d = data << 10
        g = 0x537
        for i in range(14, 9, -1):
            if (d >> i) & 1:
                d ^= g << (i - 10)
        return ((data << 10) | d) ^ 0x5412

    def apply_mask(mask_id: int):
        res = [list(row) for row in mat]
        for r in range(size):
            for c in range(size):
                if func[r][c]:
                    continue
                inv = False
                if mask_id == 0:
                    inv = (r + c) % 2 == 0
                elif mask_id == 1:
                    inv = r % 2 == 0
                elif mask_id == 2:
                    inv = c % 3 == 0
                elif mask_id == 3:
                    inv = (r + c) % 3 == 0
                elif mask_id == 4:
                    inv = (r // 2 + c // 3) % 2 == 0
                elif mask_id == 5:
                    inv = ((r * c) % 2 + (r * c) % 3) == 0
                elif mask_id == 6:
                    inv = (((r * c) % 2) + ((r * c) % 3)) % 2 == 0
                elif mask_id == 7:
                    inv = (((r + c) % 2) + ((r * c) % 3)) % 2 == 0
                if inv:
                    res[r][c] = not res[r][c]

        fmt = format_bits(mask_id)
        coords_1 = [
            (8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8),
            (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8),
        ]
        coords_2 = [
            (size - 1, 8), (size - 2, 8), (size - 3, 8), (size - 4, 8),
            (size - 5, 8), (size - 6, 8), (size - 7, 8),
            (8, size - 8), (8, size - 7), (8, size - 6), (8, size - 5),
            (8, size - 4), (8, size - 3), (8, size - 2), (8, size - 1),
        ]
        for idx in range(15):
            v = bool((fmt >> (14 - idx)) & 1)
            r1, c1 = coords_1[idx]
            r2, c2 = coords_2[idx]
            res[r1][c1] = v
            res[r2][c2] = v
        return res

    def penalty(grid) -> int:
        score = 0
        for r in range(size):
            run = 1
            for c in range(1, size):
                if grid[r][c] == grid[r][c - 1]:
                    run += 1
                else:
                    if run >= 5:
                        score += run - 2
                    run = 1
            if run >= 5:
                score += run - 2
        for c in range(size):
            run = 1
            for r in range(1, size):
                if grid[r][c] == grid[r - 1][c]:
                    run += 1
                else:
                    if run >= 5:
                        score += run - 2
                    run = 1
            if run >= 5:
                score += run - 2
        for r in range(size - 1):
            for c in range(size - 1):
                v = grid[r][c]
                if v == grid[r][c + 1] == grid[r + 1][c] == grid[r + 1][c + 1]:
                    score += 3
        return score

    best_grid = None
    best_score = 10**9
    for m in range(8):
        g = apply_mask(m)
        sc = penalty(g)
        if sc < best_score:
            best_score = sc
            best_grid = g
    return best_grid


def generate_qr_svg(text: str) -> str:
    grid = _qr_encode_matrix(text)
    size = len(grid)
    quiet = 4
    total = size + quiet * 2
    rects = []
    for r in range(size):
        c = 0
        while c < size:
            if grid[r][c]:
                start = c
                while c < size and grid[r][c]:
                    c += 1
                rects.append(f'<rect x="{start + quiet}" y="{r + quiet}" width="{c - start}" height="1"/>')
            else:
                c += 1
    body = "".join(rects)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'shape-rendering="crispEdges" width="100%" height="100%">'
        f'<rect width="{total}" height="{total}" fill="#ffffff"/>'
        f'<g fill="#18181b">{body}</g></svg>'
    )


# ============================================================================
# 2. Network & Self-Signed TLS Certificate Helpers
# ============================================================================

def _detect_lan_ip() -> str:
    for target in (("8.8.8.8", 80), ("192.168.1.1", 80), ("10.0.0.1", 80)):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.3)
            s.connect(target)
            ip = s.getsockname()[0]
            s.close()
            if ip and not ip.startswith("127."):
                return ip
        except Exception:
            pass
    return "127.0.0.1"


def _alloc_free_port(bind_ip: str = "0.0.0.0") -> int:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind((bind_ip, 0))
    port = s.getsockname()[1]
    s.close()
    return port


def _ensure_self_signed_cert(lan_ip: str):
    CERT_DIR.mkdir(parents=True, exist_ok=True)
    cert_path = CERT_DIR / "cert.pem"
    key_path = CERT_DIR / "key.pem"
    san_file = CERT_DIR / "san_ip.txt"
    if cert_path.exists() and key_path.exists() and san_file.exists():
        if san_file.read_text(encoding="utf-8").strip() == lan_ip:
            return cert_path, key_path

    san_ext = f"subjectAltName=IP:{lan_ip},IP:127.0.0.1"
    cmd = [
        "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
        "-keyout", str(key_path),
        "-out", str(cert_path),
        "-days", "365",
        "-subj", "/CN=ChupChoet Local",
        "-addext", san_ext,
    ]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
    if r.returncode != 0:
        # Fallback for older OpenSSL without -addext
        cmd_fallback = [
            "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
            "-keyout", str(key_path),
            "-out", str(cert_path),
            "-days", "365",
            "-subj", f"/CN={lan_ip}",
        ]
        r2 = subprocess.run(cmd_fallback, capture_output=True, text=True, timeout=15)
        if r2.returncode != 0:
            raise RuntimeError(f"openssl failed: {r2.stderr or r.stderr}")
    os.chmod(key_path, 0o600)
    san_file.write_text(lan_ip, encoding="utf-8")
    return cert_path, key_path


# ============================================================================
# 3. Mobile Camera HTML Page (Served on LAN HTTPS)
# ============================================================================

_PHONE_HTML = """<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"/>
<title>Mochi Booth • Camera</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
    background: #09090b; color: #fafafa;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
  }
  .wrap { position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; }
  video {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
    background: #000; transition: filter 0.18s ease;
  }
  video.mirrored { transform: scaleX(-1); }

  /* Subtle Rule-of-Thirds Grid */
  .vf-grid {
    position: absolute; inset: 0; z-index: 2; pointer-events: none;
    background-image:
      linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px);
    background-size: 33.333% 33.333%;
  }

  /* Minimal Top Glass Bar */
  .top-hud {
    position: relative; z-index: 6;
    padding: max(12px, env(safe-area-inset-top)) 14px 8px;
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    background: linear-gradient(180deg, rgba(0,0,0,0.68) 0%, transparent 100%);
  }
  .glass-pill {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 11px; border-radius: 999px; font-size: 12px; font-weight: 700;
    background: rgba(20, 20, 24, 0.56); border: 1px solid rgba(255,255,255,0.16);
    color: #fafafa; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    cursor: pointer; user-select: none;
  }
  .glass-pill:active { transform: scale(0.96); }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 8px #22c55e; }
  .dot.err { background: #ef4444; box-shadow: 0 0 8px #ef4444; }
  .cfg-pill { border-color: rgba(251, 191, 36, 0.45); color: #fef3c7; }
  .dots-row { display: inline-flex; align-items: center; gap: 4px; }
  .s-dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,0.28); transition: all 0.2s; }
  .s-dot.done { background: #fb7185; box-shadow: 0 0 6px #fb7185; transform: scale(1.15); }

  /* Bottom Slide Sheet for Layout & Countdown */
  .cfg-backdrop {
    position: fixed; inset: 0; z-index: 25;
    background: rgba(0, 0, 0, 0.52); backdrop-filter: blur(3px);
    display: none;
  }
  .cfg-backdrop.open { display: block; }
  .cfg-drawer {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 30;
    padding: 14px 14px max(20px, env(safe-area-inset-bottom));
    border-radius: 22px 22px 0 0;
    background: rgba(18, 18, 22, 0.96); border-top: 1px solid rgba(255,255,255,0.16);
    backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px);
    box-shadow: 0 -16px 40px rgba(0,0,0,0.58);
    display: flex; flex-direction: column; gap: 12px;
    transform: translateY(105%);
    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    pointer-events: none;
  }
  .cfg-drawer.open { transform: translateY(0); pointer-events: auto; }
  .sheet-head { display: flex; align-items: center; justify-content: space-between; }
  .sheet-title { font-size: 15px; font-weight: 800; color: #fafafa; }
  .sheet-close {
    width: 30px; height: 30px; border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.08);
    color: #e4e4e7; font-size: 14px; font-weight: 700; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
  }
  .layout-carousel {
    display: flex; gap: 10px; overflow-x: auto; scroll-snap-type: x mandatory;
    padding: 4px 2px 6px; scrollbar-width: none; -ms-overflow-style: none;
  }
  .layout-carousel::-webkit-scrollbar { display: none; }
  .layout-card {
    flex: 0 0 132px; scroll-snap-align: start;
    border-radius: 16px; background: #ffffff; color: #18181b;
    border: 2px solid #27272a; padding: 6px; position: relative;
    display: flex; flex-direction: column; gap: 6px; cursor: pointer;
    text-align: left; transition: transform 0.14s, border-color 0.14s, box-shadow 0.14s;
  }
  .layout-card:active { transform: scale(0.97); }
  .layout-card.active {
    border-color: #2563eb;
    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.38);
  }
  .lc-check {
    position: absolute; top: -6px; right: -6px; width: 22px; height: 22px;
    border-radius: 50%; background: #2563eb; color: #fff; font-size: 12px; font-weight: 900;
    display: none; align-items: center; justify-content: center;
    border: 2px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.3); z-index: 2;
  }
  .layout-card.active .lc-check { display: flex; }
  .lc-preview {
    height: 112px; border-radius: 11px; border: 1.5px solid #18181b;
    display: flex; align-items: center; justify-content: center;
    position: relative; overflow: hidden;
  }
  .lc-spark {
    position: absolute; left: 6px; bottom: 5px; font-size: 12px; line-height: 1;
    filter: drop-shadow(0 1px 0 #18181b);
  }
  .mini-frame {
    background: #fff; border: 1.5px solid #18181b; border-radius: 3px;
    padding: 3px; box-shadow: 2px 3px 0 rgba(24,24,27,0.22);
    display: flex; flex-direction: column; align-items: center; gap: 2px;
  }
  .mini-frame.dark { background: #18181b; border-color: #09090b; }
  .mini-grid { display: grid; gap: 2px; }
  .mini-cell { background: #cbd5e1; border-radius: 1px; }
  .mini-frame.dark .mini-cell { background: #52525b; }
  .mini-foot { font-size: 5px; font-weight: 800; letter-spacing: 0.3px; color: #52525b; line-height: 1; }
  .mini-frame.dark .mini-foot { color: #d4d4d8; }
  .lc-title { font-size: 13px; font-weight: 800; color: #18181b; line-height: 1.15; padding: 0 2px; }
  .lc-sub { font-size: 10px; font-weight: 600; color: #71717a; line-height: 1.2; padding: 0 2px 2px; }

  .cfg-label { font-size: 11px; font-weight: 800; letter-spacing: 0.3px; color: #d4d4d8; }
  .cfg-hint { font-size: 11px; color: #a1a1aa; margin-top: -6px; }
  .seg-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .seg-btn {
    padding: 9px 4px; border-radius: 11px; border: 1px solid rgba(255,255,255,0.14);
    background: rgba(255,255,255,0.07); color: #e4e4e7; font-size: 12px; font-weight: 700;
    cursor: pointer; text-align: center;
  }
  .seg-btn.active { background: #e11d48; border-color: #fb7185; color: #fff; }

  /* Subtle Pose Prompt & Toast */
  .pose-pill {
    position: relative; z-index: 5; margin: 6px auto 0; max-width: 86%;
    padding: 6px 14px; border-radius: 999px; text-align: center;
    background: rgba(18, 18, 22, 0.52); color: #f4f4f5;
    border: 1px solid rgba(255,255,255,0.16); backdrop-filter: blur(10px);
    font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .toast-pill {
    position: absolute; top: 108px; left: 50%; transform: translateX(-50%) translateY(-6px);
    z-index: 15; padding: 7px 14px; border-radius: 999px;
    background: rgba(24, 24, 27, 0.88); color: #fff; border: 1px solid rgba(255,255,255,0.2);
    font-size: 12px; font-weight: 700; opacity: 0; pointer-events: none;
    transition: opacity 0.18s, transform 0.18s; white-space: nowrap;
  }
  .toast-pill.show { opacity: 1; transform: translateX(-50%) translateY(0); }

  .countdown-overlay {
    position: absolute; inset: 0; z-index: 8; pointer-events: none;
    display: none; align-items: center; justify-content: center;
    font-size: 118px; font-weight: 900; color: #fff;
    text-shadow: 0 4px 24px rgba(225,29,72,0.75), 0 2px 8px rgba(0,0,0,0.65);
  }
  .countdown-overlay.show { display: flex; }
  .flash {
    position: absolute; inset: 0; z-index: 12; background: #fff;
    opacity: 0; pointer-events: none; transition: opacity 0.14s ease-out;
  }
  .flash.on { opacity: 0.96; transition: none; }

  /* Bottom Pro Control Deck */
  .bottom-dock {
    position: relative; z-index: 6; margin-top: auto;
    padding: 14px 12px max(22px, env(safe-area-inset-bottom));
    display: flex; flex-direction: column; gap: 12px;
    background: linear-gradient(0deg, rgba(0,0,0,0.88) 55%, transparent 100%);
  }
  .film-strip {
    display: flex; gap: 7px; overflow-x: auto; padding: 2px 4px;
    scrollbar-width: none; -ms-overflow-style: none; scroll-snap-type: x proximity;
  }
  .film-strip::-webkit-scrollbar { display: none; }
  .film-chip {
    flex-shrink: 0; scroll-snap-align: center;
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 11px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.18); background: rgba(24,24,27,0.72);
    color: #e4e4e7; font-size: 11px; font-weight: 700; cursor: pointer;
    backdrop-filter: blur(8px);
  }
  .film-chip.active { background: #fafafa; color: #18181b; border-color: #ffffff; }
  .swatch { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; border: 1px solid rgba(255,255,255,0.4); }

  .shutter-row {
    display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; padding: 0 6px;
  }
  .cluster { display: flex; align-items: center; gap: 8px; }
  .cluster.left { justify-self: start; }
  .cluster.right { justify-self: end; }
  .round-btn {
    width: 44px; height: 44px; border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.2); background: rgba(28,28,32,0.78);
    color: #fff; font-size: 17px; display: flex; align-items: center; justify-content: center;
    cursor: pointer; backdrop-filter: blur(8px);
  }
  .round-btn.active { border-color: #fbbf24; background: rgba(251,191,36,0.2); color: #fde68a; }
  .round-btn.pulsing { border-color: #fb7185; background: rgba(225,29,72,0.35); animation: pulse 1s infinite; }
  @keyframes pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.07); } }

  /* Double-ring Pro Shutter */
  .shutter-outer {
    width: 74px; height: 74px; border-radius: 50%; padding: 4px;
    border: 3.5px solid #ffffff; background: transparent;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; flex-shrink: 0;
  }
  .shutter-inner {
    width: 100%; height: 100%; border-radius: 50%;
    background: linear-gradient(145deg, #fb7185, #e11d48);
    transition: transform 0.08s ease;
  }
  .shutter-outer:active .shutter-inner { transform: scale(0.88); }

  .err-box {
    position: absolute; inset: 0; z-index: 20; display: none;
    flex-direction: column; align-items: center; justify-content: center;
    padding: 24px; text-align: center; background: #18181b; gap: 12px;
  }
  .err-box.show { display: flex; }
  .err-btn { padding: 11px 22px; border-radius: 999px; border: 0; background: #e11d48; color: #fff; font-weight: 800; font-size: 15px; }

  .phase-overlay {
    position: absolute; inset: 0; z-index: 18; display: none;
    flex-direction: column; align-items: center; justify-content: center;
    padding: 28px; text-align: center; gap: 12px;
    background: rgba(9, 9, 11, 0.82);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  }
  .phase-overlay.show { display: flex; }
  .phase-badge {
    width: 68px; height: 68px; border-radius: 50%;
    background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18);
    display: flex; align-items: center; justify-content: center; font-size: 32px;
  }
  .phase-title { font-size: 18px; font-weight: 800; color: #fafafa; }
  .phase-desc { font-size: 13px; color: #a1a1aa; max-width: 290px; line-height: 1.45; }
  .phase-final-wrap {
    display: none; flex-direction: column; align-items: center; gap: 10px;
    margin-top: 4px;
  }
  .phase-final-wrap.show { display: flex; }
  .phase-final-img {
    max-height: 54vh; max-width: 82vw; border-radius: 10px;
    box-shadow: 0 12px 32px rgba(0,0,0,0.55);
    border: 2px solid rgba(255,255,255,0.22); object-fit: contain;
    background: #fff;
  }
  .final-save-btn {
    padding: 11px 22px; border-radius: 999px; border: 0;
    background: linear-gradient(135deg, #fb7185, #e11d48);
    color: #fff; font-weight: 800; font-size: 14px; cursor: pointer;
    box-shadow: 0 6px 20px rgba(225,29,72,0.42);
  }
  .final-save-btn:active { transform: scale(0.96); }
  .final-hint { font-size: 11px; color: #a1a1aa; }
</style>
</head>
<body>
<div class="wrap">
  <video id="vid" class="mirrored" autoplay playsinline muted></video>
  <div class="vf-grid"></div>

  <div class="top-hud">
    <div class="glass-pill" id="privBtn" title="Thông tin bảo mật">
      <span class="dot" id="dot"></span>
      <span id="statusTxt">Mochi</span>
      <span style="opacity:0.75">🔒</span>
    </div>
    <button class="glass-pill cfg-pill" id="cfgToggleBtn" type="button">
      <span id="cfgGridIcon" style="display:inline-flex;align-items:center"></span>
      <span id="cfgLabel">1 dải</span>
      <span style="opacity:0.55">·</span>
      <span>⏱ <span id="cfgPaceTxt">3s</span></span>
      <span style="opacity:0.7">▾</span>
    </button>
    <div class="glass-pill" id="shotPill">
      <span class="dots-row" id="dotsRow"></span>
      <span id="shotTxt">0/4</span>
    </div>
  </div>

  <div class="cfg-backdrop" id="cfgBackdrop"></div>
  <div class="cfg-drawer" id="cfgDrawer">
    <div class="sheet-head">
      <div class="sheet-title">Kiểu in</div>
      <button class="sheet-close" id="cfgCloseBtn" type="button" aria-label="Đóng">✕</button>
    </div>
    <div class="layout-carousel" id="layoutSeg">
      <button class="layout-card active" data-layout="strip4" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#fce7f3">
          <div class="mini-frame" style="transform:rotate(-4deg)">
            <div class="mini-grid" style="grid-template-columns:1fr">
              <div class="mini-cell" style="width:22px;height:14px"></div>
              <div class="mini-cell" style="width:22px;height:14px"></div>
              <div class="mini-cell" style="width:22px;height:14px"></div>
              <div class="mini-cell" style="width:22px;height:14px"></div>
            </div>
            <div class="mini-foot">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">1 dải</div>
        <div class="lc-sub">4 kiểu · 1 dải dọc</div>
      </button>

      <button class="layout-card" data-layout="grid4" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#e0e7ff">
          <div class="mini-frame" style="transform:rotate(-3deg)">
            <div class="mini-grid" style="grid-template-columns:1fr 1fr">
              <div class="mini-cell" style="width:24px;height:28px"></div>
              <div class="mini-cell" style="width:24px;height:28px"></div>
              <div class="mini-cell" style="width:24px;height:28px"></div>
              <div class="mini-cell" style="width:24px;height:28px"></div>
            </div>
            <div class="mini-foot">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">Lưới 2×2</div>
        <div class="lc-sub">4 kiểu · in 1 tờ</div>
      </button>

      <button class="layout-card" data-layout="sheet8" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#fef3c7">
          <div class="mini-frame dark" style="transform:rotate(3deg)">
            <div class="mini-grid" style="grid-template-columns:1fr 1fr;gap:3px">
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
            </div>
            <div class="mini-foot">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">2 dải</div>
        <div class="lc-sub">8 kiểu · 2 dải</div>
      </button>

      <button class="layout-card" data-layout="one" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#d1fae5">
          <div class="mini-frame" style="transform:rotate(-2deg);padding:5px">
            <div class="mini-grid" style="grid-template-columns:1fr">
              <div class="mini-cell" style="width:52px;height:54px"></div>
            </div>
            <div class="mini-foot" style="margin-top:3px">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">1 tấm</div>
        <div class="lc-sub">1 kiểu · ảnh vuông</div>
      </button>
    </div>

    <div class="cfg-label">⏱ Đếm ngược khi chụp tự động (⏳)</div>
    <div class="cfg-hint">Tự đếm ngược giữa mỗi tấm cho tới khi đủ khung</div>
    <div class="seg-row" id="paceSeg">
      <button class="seg-btn active" data-pace="3" type="button">3 giây</button>
      <button class="seg-btn" data-pace="5" type="button">5 giây</button>
      <button class="seg-btn" data-pace="10" type="button">10 giây</button>
    </div>
  </div>

  <div class="pose-pill" id="poseBanner">✨ Nghiêng đầu cười tươi! · chạm đổi</div>
  <div class="toast-pill" id="toastPill"></div>
  <div class="countdown-overlay" id="cdOverlay"></div>
  <div class="flash" id="flash"></div>

  <div class="bottom-dock">
    <div class="film-strip" id="filterRow">
      <button class="film-chip active" data-filter="natural" data-css="none" type="button"><span class="swatch" style="background:#e4e4e7"></span>Tự nhiên</button>
      <button class="film-chip" data-filter="sg400" data-css="contrast(1.06) saturate(1.12) sepia(0.14) brightness(1.03)" type="button"><span class="swatch" style="background:#f59e0b"></span>Sài Gòn 400</button>
      <button class="film-chip" data-filter="film9x" data-css="contrast(0.92) saturate(0.9) sepia(0.12) hue-rotate(6deg) brightness(1.05)" type="button"><span class="swatch" style="background:#10b981"></span>Phim 9x</button>
      <button class="film-chip" data-filter="sunset" data-css="saturate(1.2) sepia(0.2) brightness(1.04)" type="button"><span class="swatch" style="background:#fb7185"></span>Nắng chiều</button>
      <button class="film-chip" data-filter="dreamy" data-css="brightness(1.08) saturate(1.06) contrast(0.9)" type="button"><span class="swatch" style="background:#f472b6"></span>Mộng mơ</button>
      <button class="film-chip" data-filter="mint" data-css="hue-rotate(12deg) saturate(1.05) brightness(1.05)" type="button"><span class="swatch" style="background:#2dd4bf"></span>Bạc hà</button>
      <button class="film-chip" data-filter="vintage" data-css="sepia(0.32) contrast(0.96) brightness(1.02)" type="button"><span class="swatch" style="background:#d97706"></span>Cổ điển</button>
      <button class="film-chip" data-filter="bw" data-css="grayscale(1) contrast(1.12) brightness(1.02)" type="button"><span class="swatch" style="background:#52525b"></span>Đen trắng</button>
      <button class="film-chip" data-filter="night" data-css="contrast(1.12) saturate(1.18) hue-rotate(-10deg)" type="button"><span class="swatch" style="background:#38bdf8"></span>Phố đêm</button>
    </div>

    <div class="shutter-row">
      <div class="cluster left">
        <button class="round-btn" id="flipBtn" type="button" title="Lật camera">🔄</button>
        <button class="round-btn active" id="mirrorBtn" type="button" title="Gương">🪞</button>
      </div>
      <button class="shutter-outer" id="shutterBtn" type="button" aria-label="Chụp">
        <span class="shutter-inner"></span>
      </button>
      <div class="cluster right">
        <button class="round-btn" id="autoBtn" type="button" title="Chụp chuỗi tự động">⏳</button>
        <button class="round-btn" id="layoutQuickBtn" type="button" title="Chọn kiểu khung ảnh"></button>
      </div>
    </div>
  </div>

  <div class="phase-overlay" id="phaseOverlay">
    <div class="phase-badge" id="phaseIcon">✨</div>
    <div class="phase-title" id="phaseTitle">Đang chỉnh ảnh trên máy tính</div>
    <div class="phase-desc" id="phaseDesc">Chọn bộ lọc, khung ảnh & sticker trên máy tính. Điện thoại sẽ tự mở lại khi bạn bấm Chụp lại.</div>
    <div class="phase-final-wrap" id="phaseFinalWrap">
      <img class="phase-final-img" id="phaseFinalImg" alt="Mochi Booth"/>
      <button class="final-save-btn" id="saveFinalBtn" type="button">💾 Lưu ảnh về điện thoại</button>
      <div class="final-hint">Nhấn giữ vào ảnh nếu muốn lưu nhanh vào Thư viện</div>
    </div>
  </div>

  <div class="err-box" id="errBox">
    <div style="font-size:40px">📷</div>
    <div style="font-size:17px;font-weight:800">Cần quyền mở Camera</div>
    <div style="font-size:13px;color:#a1a1aa;max-width:290px" id="errDesc">Hãy cho phép trình duyệt truy cập camera để kết nối trực tiếp với Mochi Booth.</div>
    <button class="err-btn" id="retryBtn" type="button">Thử lại</button>
  </div>
</div>
<script>
(function() {
  const qs = new URLSearchParams(location.search);
  const TOKEN = qs.get('t') || qs.get('token') || '';
  const vid = document.getElementById('vid');
  const dot = document.getElementById('dot');
  const statusTxt = document.getElementById('statusTxt');
  const cfgToggleBtn = document.getElementById('cfgToggleBtn');
  const cfgBackdrop = document.getElementById('cfgBackdrop');
  const cfgDrawer = document.getElementById('cfgDrawer');
  const cfgCloseBtn = document.getElementById('cfgCloseBtn');
  const cfgGridIcon = document.getElementById('cfgGridIcon');
  const cfgLabel = document.getElementById('cfgLabel');
  const cfgPaceTxt = document.getElementById('cfgPaceTxt');
  const layoutQuickBtn = document.getElementById('layoutQuickBtn');
  const dotsRow = document.getElementById('dotsRow');
  const shotTxt = document.getElementById('shotTxt');
  const poseBanner = document.getElementById('poseBanner');
  const toastPill = document.getElementById('toastPill');
  const cdOverlay = document.getElementById('cdOverlay');
  const flashEl = document.getElementById('flash');
  const flipBtn = document.getElementById('flipBtn');
  const mirrorBtn = document.getElementById('mirrorBtn');
  const shutterBtn = document.getElementById('shutterBtn');
  const autoBtn = document.getElementById('autoBtn');
  const errBox = document.getElementById('errBox');
  const errDesc = document.getElementById('errDesc');
  const retryBtn = document.getElementById('retryBtn');
  const phaseOverlay = document.getElementById('phaseOverlay');
  const phaseIcon = document.getElementById('phaseIcon');
  const phaseTitle = document.getElementById('phaseTitle');
  const phaseDesc = document.getElementById('phaseDesc');
  const phaseFinalWrap = document.getElementById('phaseFinalWrap');
  const phaseFinalImg = document.getElementById('phaseFinalImg');
  const saveFinalBtn = document.getElementById('saveFinalBtn');

  const POSES = [
    '✨ Nghiêng đầu cười tươi!', '✌️ Giơ tay chữ V!', '😎 Mặt ngầu không chớp mắt!',
    '🫶 Tạo hình trái tim!', '🤪 Làm mặt lầy lội!', '🌸 Chống cằm dễ thương!',
    '🐱 Giả vờ làm mèo Mochi!', '☕ Cầm ly cà phê ảo!', '👑 Tạo dáng sang chảnh!'
  ];
  const LAYOUT_COUNTS = { strip4: 4, grid4: 4, sheet8: 8, one: 1 };
  const LAYOUT_NAMES = { strip4: '1 dải', grid4: 'Lưới 2×2', sheet8: '2 dải', one: '1 tấm' };

  let facingMode = 'user';
  let mirrored = true;
  let stream = null;
  let lastTriggerId = -1;
  let shotCount = 0;
  let previewBusy = false;
  let autoBusy = false;
  let curLayout = 'strip4';
  let curPace = 3;
  let curFilter = 'natural';
  let curPoseIdx = 0;
  let resetSeq = 0;
  let toastTimer = null;
  let desktopPhase = 'booth';
  let lastRoundId = 0;
  let shotBusy = false;
  let ws = null;
  let wsOpen = false;
  let lastHttpPollAt = 0;
  let lastFinalSeq = 0;
  let finalBlob = null;
  let finalBlobUrl = '';

  const pCanvas = document.createElement('canvas');
  const pCtx = pCanvas.getContext('2d');
  const sCanvas = document.createElement('canvas');
  const sCtx = sCanvas.getContext('2d');

  function showToast(msg) {
    toastPill.textContent = msg;
    toastPill.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastPill.classList.remove('show'), 2200);
  }

  function renderGridIconSvg(id, size) {
    const s = size || 14;
    if (id === 'strip4') {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
        '<rect x="5" y="1" width="6" height="3" rx="0.7" fill="currentColor"/>' +
        '<rect x="5" y="4.8" width="6" height="3" rx="0.7" fill="currentColor"/>' +
        '<rect x="5" y="8.6" width="6" height="3" rx="0.7" fill="currentColor"/>' +
        '<rect x="5" y="12.4" width="6" height="2.6" rx="0.7" fill="currentColor"/>' +
        '</svg>';
    }
    if (id === 'grid4') {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
        '<rect x="1.5" y="1.5" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '<rect x="8.7" y="1.5" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '<rect x="1.5" y="8.7" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '<rect x="8.7" y="8.7" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '</svg>';
    }
    if (id === 'sheet8') {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
        '<rect x="2.2" y="1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="2.2" y="4.7" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="4.7" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="2.2" y="8.4" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="8.4" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="2.2" y="12.1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="12.1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '</svg>';
    }
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
      '<rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor"/>' +
      '</svg>';
  }

  function updateShotUI() {
    const total = LAYOUT_COUNTS[curLayout] || 4;
    shotTxt.textContent = shotCount + '/' + total;
    dotsRow.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const sp = document.createElement('span');
      sp.className = 's-dot' + (i < shotCount ? ' done' : '');
      dotsRow.appendChild(sp);
    }
    cfgGridIcon.innerHTML = renderGridIconSvg(curLayout, 14);
    cfgLabel.textContent = LAYOUT_NAMES[curLayout] || '1 dải';
    cfgPaceTxt.textContent = curPace + 's';
    layoutQuickBtn.innerHTML = renderGridIconSvg(curLayout, 18);
  }

  async function pushPhoneState(patch) {
    if (ws && ws.readyState === 1) {
      try {
        ws.send(JSON.stringify({ type: 'phone_state', data: patch }));
        return;
      } catch (_) {}
    }
    try {
      await fetch('/api/phone_state?t=' + encodeURIComponent(TOKEN), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
    } catch (_) {}
  }

  async function loadFinalPrint(seq) {
    try {
      const r = await fetch('/api/final.jpg?t=' + encodeURIComponent(TOKEN) + '&seq=' + encodeURIComponent(seq || 0), { cache: 'no-store' });
      if (r.status !== 200) return;
      const blob = await r.blob();
      if (!blob || !blob.size) return;
      if (finalBlobUrl) { try { URL.revokeObjectURL(finalBlobUrl); } catch (_) {} }
      finalBlob = blob;
      finalBlobUrl = URL.createObjectURL(blob);
      lastFinalSeq = Number(seq || lastFinalSeq || 1);
      phaseFinalImg.src = finalBlobUrl;
      phaseFinalWrap.classList.add('show');
      phaseIcon.style.display = 'none';
      phaseTitle.textContent = '🎉 Đã nhận ảnh từ Mochi Booth!';
      phaseDesc.textContent = 'Bạn có thể lưu ảnh trực tiếp về máy hoặc bấm Chụp mới trên máy tính.';
    } catch (_) {}
  }

  function handleDesktopCmd(d) {
    if (!d) return;
    applyDesktopPhase(d.phase || 'booth');
    const fseq = Number(d.final_seq || 0);
    if (d.phase === 'print' && fseq > 0 && (fseq > lastFinalSeq || !finalBlobUrl)) {
      loadFinalPrint(fseq);
    }
    const rid = Number(d.round_id || 0);
    if (rid > lastRoundId) {
      const hadRound = lastRoundId > 0;
      lastRoundId = rid;
      if (hadRound) {
        shotCount = 0;
        updateShotUI();
        showToast('📸 Sẵn sàng chụp lượt mới!');
      }
    }
    if (desktopPhase === 'booth' && !shotBusy) {
      const rc = Number(d.received_count || 0);
      if (rc > shotCount) {
        shotCount = rc;
        updateShotUI();
      }
    }
    if (d.pose && !autoBusy) { poseBanner.textContent = d.pose + ' · chạm đổi'; }
    const tid = Number(d.trigger_id || 0);
    if (lastTriggerId === -1) lastTriggerId = tid;
    else if (tid > lastTriggerId) { lastTriggerId = tid; captureShot(); }
  }

  function connectWs() {
    if (!TOKEN || typeof WebSocket === 'undefined') return;
    try {
      const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
      ws = new WebSocket(proto + location.host + '/ws?t=' + encodeURIComponent(TOKEN) + '&role=phone');
      ws.onopen = () => {
        wsOpen = true;
        pushPhoneState({ layout: curLayout, pace: curPace, filter: curFilter, pose: POSES[curPoseIdx] });
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.type === 'desktop_cmd' && msg.cmd) handleDesktopCmd(msg.cmd);
          else if (msg && msg.type === 'final_ready') loadFinalPrint(msg.final_seq);
        } catch (_) {}
      };
      ws.onclose = () => {
        wsOpen = false;
        ws = null;
        setTimeout(connectWs, 1500);
      };
      ws.onerror = () => {
        try { ws.close(); } catch (_) {}
      };
    } catch (_) {
      wsOpen = false;
    }
  }

  async function startCamera() {
    errBox.classList.remove('show');
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false
      });
      vid.srcObject = stream;
      await vid.play();
      dot.classList.remove('err');
      statusTxt.textContent = 'Mochi';
      pushPhoneState({ layout: curLayout, pace: curPace, filter: curFilter, pose: POSES[curPoseIdx] });
    } catch (e) {
      dot.classList.add('err');
      statusTxt.textContent = 'Lỗi cam';
      errDesc.textContent = (e && e.message) ? e.message : 'Không truy cập được camera.';
      errBox.classList.add('show');
    }
  }

  function applyMirror() {
    vid.classList.toggle('mirrored', mirrored);
    mirrorBtn.classList.toggle('active', mirrored);
  }

  document.getElementById('privBtn').addEventListener('click', () => {
    showToast('🔒 Ảnh chỉ qua RAM tạm, tự xóa khi đóng');
  });

  function openCfg(open) {
    cfgDrawer.classList.toggle('open', !!open);
    cfgBackdrop.classList.toggle('open', !!open);
  }

  cfgToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openCfg(!cfgDrawer.classList.contains('open'));
  });
  layoutQuickBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openCfg(!cfgDrawer.classList.contains('open'));
  });
  cfgBackdrop.addEventListener('click', () => openCfg(false));
  cfgCloseBtn.addEventListener('click', () => openCfg(false));

  document.getElementById('layoutSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.layout-card[data-layout]'); if (!b) return;
    curLayout = b.dataset.layout;
    document.querySelectorAll('#layoutSeg .layout-card').forEach(x => x.classList.toggle('active', x === b));
    shotCount = 0;
    resetSeq = Date.now();
    updateShotUI();
    pushPhoneState({ layout: curLayout, reset_seq: resetSeq });
    showToast('Khung ' + LAYOUT_NAMES[curLayout] + ' (' + LAYOUT_COUNTS[curLayout] + ' ảnh)');
    setTimeout(() => openCfg(false), 180);
  });

  document.getElementById('paceSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn[data-pace]'); if (!b) return;
    curPace = Number(b.dataset.pace);
    document.querySelectorAll('#paceSeg .seg-btn').forEach(x => x.classList.toggle('active', x === b));
    updateShotUI();
    pushPhoneState({ pace: curPace });
  });

  flipBtn.addEventListener('click', () => {
    facingMode = facingMode === 'user' ? 'environment' : 'user';
    mirrored = (facingMode === 'user');
    applyMirror();
    startCamera();
  });
  mirrorBtn.addEventListener('click', () => { mirrored = !mirrored; applyMirror(); });

  poseBanner.addEventListener('click', () => {
    curPoseIdx = (curPoseIdx + 1) % POSES.length;
    poseBanner.textContent = POSES[curPoseIdx] + ' · chạm đổi';
    pushPhoneState({ pose: POSES[curPoseIdx] });
  });

  document.getElementById('filterRow').addEventListener('click', (e) => {
    const b = e.target.closest('.film-chip[data-filter]'); if (!b) return;
    curFilter = b.dataset.filter;
    document.querySelectorAll('#filterRow .film-chip').forEach(x => x.classList.toggle('active', x === b));
    vid.style.filter = b.dataset.css || 'none';
    pushPhoneState({ filter: curFilter });
  });

  function applyDesktopPhase(p) {
    const next = p || 'booth';
    desktopPhase = next;
    const locked = (next === 'studio' || next === 'print');
    if (locked) {
      if (autoBusy) {
        autoBusy = false;
        cdOverlay.classList.remove('show');
        autoBtn.classList.remove('pulsing');
      }
      openCfg(false);
      if (next === 'print') {
        if (finalBlobUrl) {
          phaseIcon.style.display = 'none';
          phaseFinalWrap.classList.add('show');
          phaseTitle.textContent = '🎉 Đã nhận ảnh từ Mochi Booth!';
          phaseDesc.textContent = 'Bạn có thể lưu ảnh trực tiếp về máy hoặc bấm Chụp mới trên máy tính.';
        } else {
          phaseIcon.style.display = 'flex';
          phaseIcon.textContent = '🖨️';
          phaseTitle.textContent = 'Đang in & gửi ảnh sang điện thoại...';
          phaseDesc.textContent = 'Chờ xíu nhé, ảnh sẽ tự động hiện ngay tại đây!';
          phaseFinalWrap.classList.remove('show');
        }
      } else {
        phaseIcon.style.display = 'flex';
        phaseIcon.textContent = '✨';
        phaseTitle.textContent = 'Đang chỉnh ảnh trên máy tính';
        phaseDesc.textContent = 'Chọn bộ lọc, khung ảnh & sticker trên máy tính. Điện thoại sẽ tự mở lại khi bạn bấm Chụp lại.';
        phaseFinalWrap.classList.remove('show');
      }
      phaseOverlay.classList.add('show');
    } else {
      phaseFinalWrap.classList.remove('show');
      phaseIcon.style.display = 'flex';
      if (finalBlobUrl) {
        try { URL.revokeObjectURL(finalBlobUrl); } catch (_) {}
        finalBlobUrl = '';
        finalBlob = null;
      }
      phaseOverlay.classList.remove('show');
    }
  }

  saveFinalBtn.addEventListener('click', async () => {
    if (!finalBlob) return;
    const fname = 'mochi-booth-' + Date.now() + '.jpg';
    try {
      const file = new File([finalBlob], fname, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Mochi Booth' });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = finalBlobUrl;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('💾 Đang tải ảnh xuống (hoặc nhấn giữ ảnh để Lưu)');
  });

  async function captureShot() {
    if (shotBusy || desktopPhase === 'studio' || desktopPhase === 'print') return false;
    if (!vid.videoWidth || !vid.videoHeight) return false;
    shotBusy = true;
    shutterBtn.style.opacity = '0.6';
    try {
      flashEl.classList.add('on');
      setTimeout(() => flashEl.classList.remove('on'), 120);
      const maxSide = 1280;
      const scale = Math.min(1, maxSide / Math.max(vid.videoWidth, vid.videoHeight));
      const w = Math.round(vid.videoWidth * scale);
      const h = Math.round(vid.videoHeight * scale);
      sCanvas.width = w; sCanvas.height = h;
      sCtx.save();
      if (mirrored) { sCtx.translate(w, 0); sCtx.scale(-1, 1); }
      sCtx.drawImage(vid, 0, 0, w, h);
      sCtx.restore();
      const blob = await new Promise(res => sCanvas.toBlob(res, 'image/jpeg', 0.92));
      if (!blob) return false;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fetch('/api/shot?t=' + encodeURIComponent(TOKEN), {
            method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob
          });
          if (r.status === 409) {
            let errD = {};
            try { errD = await r.json(); } catch (_) {}
            applyDesktopPhase(errD.phase || 'studio');
            return false;
          }
          if (r.ok) {
            let okD = {};
            try { okD = await r.json(); } catch (_) {}
            shotCount = Math.max(shotCount + 1, Number(okD.shot_count || 0));
            updateShotUI();
            showToast('📸 Đã chụp ' + shotCount + '/' + (LAYOUT_COUNTS[curLayout] || 4));
            return true;
          }
        } catch (_) {}
        if (attempt < 2) await new Promise(res => setTimeout(res, 450));
      }
      showToast('⚠️ Gửi ảnh thất bại, hãy thử bấm lại!');
      return false;
    } finally {
      shotBusy = false;
      shutterBtn.style.opacity = '1';
    }
  }

  shutterBtn.addEventListener('click', captureShot);

  autoBtn.addEventListener('click', async () => {
    if (autoBusy) {
      autoBusy = false;
      cdOverlay.classList.remove('show');
      autoBtn.classList.remove('pulsing');
      pushPhoneState({ countdown: 0 });
      showToast('Đã dừng chụp tự động');
      return;
    }
    autoBusy = true; autoBtn.classList.add('pulsing');
    const total = LAYOUT_COUNTS[curLayout] || 4;
    try {
      while (shotCount < total && autoBusy) {
        curPoseIdx = (curPoseIdx + 1) % POSES.length;
        poseBanner.textContent = POSES[curPoseIdx] + ' · chạm đổi';
        for (let c = curPace; c >= 1 && autoBusy; c--) {
          cdOverlay.textContent = String(c);
          cdOverlay.classList.add('show');
          pushPhoneState({ countdown: c, pose: POSES[curPoseIdx] });
          await new Promise(r => setTimeout(r, 950));
        }
        cdOverlay.classList.remove('show');
        pushPhoneState({ countdown: 0 });
        if (!autoBusy) break;
        await captureShot();
        await new Promise(r => setTimeout(r, 450));
      }
    } finally {
      autoBusy = false; autoBtn.classList.remove('pulsing');
    }
  });

  retryBtn.addEventListener('click', startCamera);

  setInterval(async () => {
    if (previewBusy || shotBusy || desktopPhase === 'studio' || desktopPhase === 'print' || !vid.videoWidth || !vid.videoHeight) return;
    previewBusy = true;
    try {
      const targetW = 300;
      const targetH = Math.max(160, Math.round(300 * (vid.videoHeight / vid.videoWidth)));
      pCanvas.width = targetW; pCanvas.height = targetH;
      pCtx.save();
      if (mirrored) { pCtx.translate(targetW, 0); pCtx.scale(-1, 1); }
      pCtx.drawImage(vid, 0, 0, targetW, targetH);
      pCtx.restore();
      const blob = await new Promise(res => pCanvas.toBlob(res, 'image/jpeg', 0.42));
      if (blob) {
        if (ws && ws.readyState === 1) {
          if (ws.bufferedAmount <= 48000) ws.send(blob);
        } else {
          await fetch('/api/preview?t=' + encodeURIComponent(TOKEN), {
            method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob
          });
        }
      }
    } catch (_) {}
    previewBusy = false;
  }, 140);

  setInterval(async () => {
    const nowMs = Date.now();
    if (wsOpen && (nowMs - lastHttpPollAt) < 1500) return;
    lastHttpPollAt = nowMs;
    try {
      const r = await fetch('/api/phone_poll?t=' + encodeURIComponent(TOKEN), { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      handleDesktopCmd(d);
    } catch (_) {}
  }, 240);

  updateShotUI();
  applyMirror();
  connectWs();
  startCamera();
})();
</script>
</body>
</html>"""


# ============================================================================
# 4. Dual-Listener Detached Server (LAN HTTPS + Localhost HTTP)
# ============================================================================

def _copy_png_to_clipboard(png_path: Path) -> bool:
    cmds = []
    if os.environ.get("WAYLAND_DISPLAY") and shutil.which("wl-copy"):
        cmds.append(["wl-copy", "--type", "image/png"])
    if shutil.which("xclip"):
        cmds.append(["xclip", "-selection", "clipboard", "-t", "image/png", "-i", str(png_path)])
    if shutil.which("wl-copy") and not os.environ.get("WAYLAND_DISPLAY"):
        cmds.append(["wl-copy", "--type", "image/png"])
    for c in cmds:
        try:
            if c[0] == "wl-copy":
                r = subprocess.run(c, input=png_path.read_bytes(), timeout=2)
            else:
                r = subprocess.run(c, capture_output=True, timeout=2)
            if r.returncode == 0:
                return True
        except Exception:
            continue
    return False


def run_chup_choet_server(https_port: int, local_port: int, token: str, lan_ip: str):
    cert_path, key_path = _ensure_self_signed_cert(lan_ip)

    lock = threading.Lock()
    state = {
        "started_at": time.time(),
        "last_activity": time.time(),
        "phone_connected_at": 0.0,
        "phone_ua": "",
        "latest_preview_jpg": b"",
        "preview_seq": 0,
        "final_print_jpg": b"",
        "final_print_seq": 0,
        "shots": {},       # shot_id -> bytes
        "shot_order": [],  # list of shot_id
        "shot_seq": 0,
        "latest_shot_id": "",
        "phone_state": {"layout": "strip4", "pace": 3, "filter": "natural", "pose": "", "countdown": 0, "go_studio_seq": 0, "reset_seq": 0},
        "desktop_cmd": {
            "phase": "lobby",
            "countdown": 0,
            "pose": "",
            "shot_index": 0,
            "total_shots": 4,
            "trigger_id": 0,
            "round_id": 1,
            "received_count": 0,
            "final_seq": 0,
        },
        "tunnel_proc": None,
        "tunnel_url": "",
        "tunnel_error": "",
        "net_mode": "cloud",
        "shutdown": False,
    }

    def check_token(path: str):
        parsed = urllib.parse.urlparse(path)
        qs = urllib.parse.parse_qs(parsed.query)
        t = (qs.get("t") or qs.get("token") or [""])[0]
        return parsed.path, secrets.compare_digest(t, token)

    class LanHttpsHandler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):
            pass

        def _send(self, code: int, ctype: str, body: bytes):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if body:
                self.wfile.write(body)

        def do_GET(self):
            path, ok = check_token(self.path)
            if not ok:
                self._send(403, "text/plain; charset=utf-8", b"Forbidden: invalid token")
                return
            if path in ("/", "/index.html"):
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_ua"] = self.headers.get("User-Agent", "")[:120]
                self._send(200, "text/html; charset=utf-8", _PHONE_HTML.encode("utf-8"))
                return
            if path == "/api/phone_poll":
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_connected_at"] = time.time()
                    cmd = dict(state["desktop_cmd"])
                self._send(200, "application/json; charset=utf-8", json.dumps(cmd).encode("utf-8"))
                return
            if path == "/api/final.jpg":
                with lock:
                    jpg = state["final_print_jpg"]
                if not jpg:
                    self._send(204, "image/jpeg", b"")
                else:
                    self._send(200, "image/jpeg", jpg)
                return
            self._send(404, "text/plain", b"Not Found")

        def do_POST(self):
            path, ok = check_token(self.path)
            if not ok:
                self._send(403, "text/plain; charset=utf-8", b"Forbidden: invalid token")
                return
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 12 * 1024 * 1024:
                self._send(400, "application/json", b'{"ok":false,"error":"bad_length"}')
                return
            body = self.rfile.read(length)
            if path == "/api/phone_state":
                try:
                    pdata = json.loads(body.decode("utf-8"))
                except Exception:
                    pdata = {}
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_connected_at"] = time.time()
                    prev_reset = int(state["phone_state"].get("reset_seq") or 0)
                    next_reset = int(pdata.get("reset_seq") or 0)
                    if "reset_seq" in pdata and next_reset > 0 and next_reset != prev_reset:
                        state["shots"].clear()
                        state["shot_order"].clear()
                        state["latest_shot_id"] = ""
                        state["desktop_cmd"]["received_count"] = 0
                    for k in ("layout", "pace", "filter", "pose", "countdown", "go_studio_seq", "reset_seq"):
                        if k in pdata:
                            state["phone_state"][k] = pdata[k]
                self._send(200, "application/json", b'{"ok":true}')
                return
            if path == "/api/preview":
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_connected_at"] = time.time()
                    state["latest_preview_jpg"] = body
                    state["preview_seq"] += 1
                self._send(200, "application/json", b'{"ok":true}')
                return
            if path == "/api/shot":
                locked_phase = None
                with lock:
                    cur_phase = state["desktop_cmd"].get("phase")
                    if cur_phase in ("studio", "print"):
                        locked_phase = cur_phase
                    else:
                        state["last_activity"] = time.time()
                        state["phone_connected_at"] = time.time()
                        state["shot_seq"] += 1
                        sid = f"s{state['shot_seq']}_{int(time.time() * 1000)}"
                        state["shots"][sid] = body
                        state["shot_order"].append(sid)
                        while len(state["shot_order"]) > 24:
                            old = state["shot_order"].pop(0)
                            state["shots"].pop(old, None)
                        state["latest_shot_id"] = sid
                        shot_count = len(state["shot_order"])
                if locked_phase:
                    self._send(409, "application/json", json.dumps({"ok": False, "error": "phase_locked", "phase": locked_phase}).encode("utf-8"))
                    return
                self._send(200, "application/json", json.dumps({"ok": True, "shot_id": sid, "shot_count": shot_count}).encode("utf-8"))
                return
            self._send(404, "text/plain", b"Not Found")

    class LocalHttpHandler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):
            pass

        def _send(self, code: int, ctype: str, body: bytes):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if body:
                self.wfile.write(body)

        def do_OPTIONS(self):
            self._send(204, "text/plain", b"")

        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            proxied = _is_proxied_request(self.headers)
            if parsed.path == "/ping":
                if proxied:
                    self._send(403, "application/json", b'{"ok":false,"error":"forbidden"}')
                    return
                self._send(200, "application/json", json.dumps({"ok": True, "ver": SERVER_VER}).encode("utf-8"))
                return
            path, ok = check_token(self.path)
            if not ok:
                self._send(403, "application/json", b'{"ok":false,"error":"forbidden"}')
                return
            # Phone-facing endpoints (allowed via Cloudflare Tunnel & localhost)
            if path in ("/", "/index.html"):
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_ua"] = self.headers.get("User-Agent", "")[:120]
                self._send(200, "text/html; charset=utf-8", _PHONE_HTML.encode("utf-8"))
                return
            if path == "/api/phone_poll":
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_connected_at"] = time.time()
                    cmd = dict(state["desktop_cmd"])
                self._send(200, "application/json; charset=utf-8", json.dumps(cmd).encode("utf-8"))
                return
            if path == "/api/final.jpg":
                with lock:
                    jpg = state["final_print_jpg"]
                if not jpg:
                    self._send(204, "image/jpeg", b"")
                else:
                    self._send(200, "image/jpeg", jpg)
                return
            # Desktop-only endpoints (blocked if proxied from internet)
            if proxied:
                self._send(403, "application/json", b'{"ok":false,"error":"forbidden"}')
                return
            if path == "/status":
                with lock:
                    state["last_activity"] = time.time()
                    mode = state["net_mode"]
                if mode == "cloud":
                    try:
                        req = urllib.request.Request(
                            f"{RELAY_BASE_URL}/api/desktop/status?t={token}",
                            headers={"User-Agent": "ChupChoet/3"},
                        )
                        with urllib.request.urlopen(req, timeout=4.0) as rr:
                            payload = json.loads(rr.read().decode("utf-8"))
                        payload["lan_url"] = f"https://{lan_ip}:{https_port}/?t={token}"
                        payload["cloud_url"] = f"{RELAY_BASE_URL}/?t={token}"
                        payload["net_mode"] = "cloud"
                        self._send(200, "application/json", json.dumps(payload).encode("utf-8"))
                    except Exception as ex:
                        self._send(200, "application/json", json.dumps({
                            "ok": True,
                            "connected": False,
                            "net_mode": "cloud",
                            "relay_error": str(ex),
                            "lan_url": f"https://{lan_ip}:{https_port}/?t={token}",
                            "cloud_url": f"{RELAY_BASE_URL}/?t={token}",
                        }).encode("utf-8"))
                    return
                with lock:
                    connected = (time.time() - state["phone_connected_at"]) < 3.5
                    payload = {
                        "ok": True,
                        "connected": connected,
                        "net_mode": "lan",
                        "phone_ua": state["phone_ua"],
                        "preview_seq": state["preview_seq"],
                        "shot_seq": state["shot_seq"],
                        "latest_shot_id": state["latest_shot_id"],
                        "shot_ids": list(state["shot_order"]),
                        "phone_state": dict(state["phone_state"]),
                        "lan_url": f"https://{lan_ip}:{https_port}/?t={token}",
                        "cloud_url": f"{RELAY_BASE_URL}/?t={token}",
                    }
                self._send(200, "application/json", json.dumps(payload).encode("utf-8"))
                return
            if path == "/preview.jpg":
                with lock:
                    mode = state["net_mode"]
                if mode == "cloud":
                    try:
                        req = urllib.request.Request(
                            f"{RELAY_BASE_URL}/api/desktop/preview.jpg?t={token}",
                            headers={"User-Agent": "ChupChoet/3"},
                        )
                        with urllib.request.urlopen(req, timeout=3.5) as rr:
                            if rr.status == 204:
                                self._send(204, "image/jpeg", b"")
                            else:
                                self._send(200, "image/jpeg", rr.read())
                    except Exception:
                        self._send(204, "image/jpeg", b"")
                    return
                with lock:
                    jpg = state["latest_preview_jpg"]
                if not jpg:
                    self._send(204, "image/jpeg", b"")
                else:
                    self._send(200, "image/jpeg", jpg)
                return
            if path.startswith("/shot/") and path.endswith(".jpg"):
                sid = path[len("/shot/"):-len(".jpg")]
                with lock:
                    mode = state["net_mode"]
                if mode == "cloud":
                    try:
                        req = urllib.request.Request(
                            f"{RELAY_BASE_URL}/api/desktop/shot/{urllib.parse.quote(sid)}.jpg?t={token}",
                            headers={"User-Agent": "ChupChoet/3"},
                        )
                        with urllib.request.urlopen(req, timeout=8.0) as rr:
                            self._send(200, "image/jpeg", rr.read())
                    except Exception:
                        self._send(404, "application/json", b'{"ok":false}')
                    return
                with lock:
                    jpg = state["shots"].get(sid)
                if not jpg:
                    self._send(404, "application/json", b'{"ok":false}')
                else:
                    self._send(200, "image/jpeg", jpg)
                return
            self._send(404, "application/json", b'{"ok":false}')

        def do_POST(self):
            proxied = _is_proxied_request(self.headers)
            path, ok = check_token(self.path)
            if not ok:
                self._send(403, "application/json", b'{"ok":false,"error":"forbidden"}')
                return
            length = int(self.headers.get("Content-Length") or 0)
            if length < 0 or length > 40 * 1024 * 1024:
                self._send(400, "application/json", b'{"ok":false,"error":"bad_length"}')
                return
            raw = self.rfile.read(length) if length > 0 else b"{}"
            # Phone-facing endpoints
            if path == "/api/phone_state":
                try:
                    pdata = json.loads(raw.decode("utf-8"))
                except Exception:
                    pdata = {}
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_connected_at"] = time.time()
                    prev_reset = int(state["phone_state"].get("reset_seq") or 0)
                    next_reset = int(pdata.get("reset_seq") or 0)
                    if "reset_seq" in pdata and next_reset > 0 and next_reset != prev_reset:
                        state["shots"].clear()
                        state["shot_order"].clear()
                        state["latest_shot_id"] = ""
                        state["desktop_cmd"]["received_count"] = 0
                    for k in ("layout", "pace", "filter", "pose", "countdown", "go_studio_seq", "reset_seq"):
                        if k in pdata:
                            state["phone_state"][k] = pdata[k]
                self._send(200, "application/json", b'{"ok":true}')
                return
            if path == "/api/preview":
                with lock:
                    state["last_activity"] = time.time()
                    state["phone_connected_at"] = time.time()
                    state["latest_preview_jpg"] = raw
                    state["preview_seq"] += 1
                self._send(200, "application/json", b'{"ok":true}')
                return
            if path == "/api/shot":
                locked_phase = None
                with lock:
                    cur_phase = state["desktop_cmd"].get("phase")
                    if cur_phase in ("studio", "print"):
                        locked_phase = cur_phase
                    else:
                        state["last_activity"] = time.time()
                        state["phone_connected_at"] = time.time()
                        state["shot_seq"] += 1
                        sid = f"s{state['shot_seq']}_{int(time.time() * 1000)}"
                        state["shots"][sid] = raw
                        state["shot_order"].append(sid)
                        while len(state["shot_order"]) > 24:
                            old = state["shot_order"].pop(0)
                            state["shots"].pop(old, None)
                        state["latest_shot_id"] = sid
                        shot_count = len(state["shot_order"])
                if locked_phase:
                    self._send(409, "application/json", json.dumps({"ok": False, "error": "phase_locked", "phase": locked_phase}).encode("utf-8"))
                    return
                self._send(200, "application/json", json.dumps({"ok": True, "shot_id": sid, "shot_count": shot_count}).encode("utf-8"))
                return
            # Desktop-only endpoints
            if proxied:
                self._send(403, "application/json", b'{"ok":false,"error":"forbidden"}')
                return
            if path == "/tunnel_start":
                with lock:
                    state["last_activity"] = time.time()
                    tp = state["tunnel_proc"]
                    turl = state["tunnel_url"]
                if tp is not None and tp.poll() is None and turl:
                    self._send(200, "application/json", json.dumps({
                        "ok": True,
                        "tunnel_url": turl,
                        "qr_svg": generate_qr_svg(turl),
                    }).encode("utf-8"))
                    return
                try:
                    cf_bin = ensure_cloudflared_bin()
                    if tp is not None and tp.poll() is None:
                        try:
                            tp.terminate()
                        except Exception:
                            pass
                    proc = subprocess.Popen(
                        [cf_bin, "tunnel", "--no-autoupdate", "--protocol", "http2", "--url", f"http://127.0.0.1:{local_port}"],
                        stdin=subprocess.DEVNULL,
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.PIPE,
                        text=True,
                        errors="replace",
                    )
                    found_ev = threading.Event()
                    found_url = {"url": "", "err": ""}

                    def _read_cf():
                        try:
                            for line in proc.stderr:
                                m = re.search(r"https://(?!api\.|www\.|update\.)[a-zA-Z0-9-]+\.trycloudflare\.com", line)
                                if m and not found_url["url"]:
                                    found_url["url"] = f"{m.group(0)}/?t={token}"
                                    found_ev.set()
                        except Exception as ex:
                            found_url["err"] = str(ex)
                        finally:
                            found_ev.set()

                    threading.Thread(target=_read_cf, daemon=True).start()
                    found_ev.wait(timeout=10.0)
                    if found_url["url"] and proc.poll() is None:
                        with lock:
                            state["tunnel_proc"] = proc
                            state["tunnel_url"] = found_url["url"]
                            state["tunnel_error"] = ""
                        self._send(200, "application/json", json.dumps({
                            "ok": True,
                            "tunnel_url": found_url["url"],
                            "qr_svg": generate_qr_svg(found_url["url"]),
                        }).encode("utf-8"))
                        return
                    try:
                        proc.terminate()
                    except Exception:
                        pass
                    self._send(502, "application/json", json.dumps({
                        "ok": False,
                        "error": found_url["err"] or "tunnel_timeout",
                    }).encode("utf-8"))
                except Exception as e:
                    self._send(500, "application/json", json.dumps({"ok": False, "error": str(e)}).encode("utf-8"))
                return
            if path == "/mode":
                try:
                    data = json.loads(raw.decode("utf-8"))
                except Exception:
                    data = {}
                m = "lan" if data.get("mode") == "lan" else "cloud"
                with lock:
                    state["last_activity"] = time.time()
                    state["net_mode"] = m
                self._send(200, "application/json", json.dumps({"ok": True, "net_mode": m}).encode("utf-8"))
                return
            if path == "/cmd":
                try:
                    data = json.loads(raw.decode("utf-8"))
                except Exception:
                    data = {}
                with lock:
                    state["last_activity"] = time.time()
                    mode = state["net_mode"]
                    if data.get("clear_shots"):
                        state["shots"].clear()
                        state["shot_order"].clear()
                        state["latest_shot_id"] = ""
                        state["final_print_jpg"] = b""
                    for k in ("phase", "countdown", "pose", "shot_index", "total_shots", "trigger_id", "round_id", "received_count"):
                        if k in data:
                            state["desktop_cmd"][k] = data[k]
                if mode == "cloud":
                    try:
                        req = urllib.request.Request(
                            f"{RELAY_BASE_URL}/api/desktop/cmd?t={token}",
                            data=raw,
                            headers={"Content-Type": "application/json", "User-Agent": "ChupChoet/3"},
                            method="POST",
                        )
                        urllib.request.urlopen(req, timeout=4.0).read()
                    except Exception:
                        pass
                self._send(200, "application/json", b'{"ok":true}')
                return
            if path == "/final":
                if not raw:
                    self._send(400, "application/json", b'{"ok":false,"error":"empty"}')
                    return
                with lock:
                    state["last_activity"] = time.time()
                    mode = state["net_mode"]
                    state["final_print_jpg"] = raw
                    state["final_print_seq"] += 1
                    seq = state["final_print_seq"]
                    state["desktop_cmd"]["final_seq"] = seq
                if mode == "cloud":
                    try:
                        req = urllib.request.Request(
                            f"{RELAY_BASE_URL}/api/desktop/final?t={token}",
                            data=raw,
                            headers={"Content-Type": "image/jpeg", "User-Agent": "ChupChoet/3"},
                            method="POST",
                        )
                        urllib.request.urlopen(req, timeout=8.0).read()
                    except Exception:
                        pass
                self._send(200, "application/json", json.dumps({"ok": True, "final_seq": seq}).encode("utf-8"))
                return
            if path == "/save":
                try:
                    data = json.loads(raw.decode("utf-8"))
                    data_url = str(data.get("data_url") or "")
                    copy_cb = bool(data.get("copy_clipboard"))
                    if "," not in data_url:
                        raise ValueError("invalid data_url")
                    b64 = data_url.split(",", 1)[1]
                    png_bytes = base64.b64decode(b64)
                    PICTURES_DIR.mkdir(parents=True, exist_ok=True)
                    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M")
                    out_path = PICTURES_DIR / f"chup-choet-{stamp}.png"
                    idx = 2
                    while out_path.exists():
                        out_path = PICTURES_DIR / f"chup-choet-{stamp}-{idx}.png"
                        idx += 1
                    out_path.write_bytes(png_bytes)
                    copied = _copy_png_to_clipboard(out_path) if copy_cb else False
                    self._send(200, "application/json", json.dumps({
                        "ok": True,
                        "path": str(out_path),
                        "copied": copied,
                    }).encode("utf-8"))
                except Exception as e:
                    self._send(500, "application/json", json.dumps({"ok": False, "error": str(e)}).encode("utf-8"))
                return
            if path == "/shutdown":
                self._send(200, "application/json", b'{"ok":true}')
                with lock:
                    state["shutdown"] = True
                return
            self._send(404, "application/json", b'{"ok":false}')

    https_srv = http.server.ThreadingHTTPServer(("0.0.0.0", https_port), LanHttpsHandler)
    https_srv.daemon_threads = True
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(certfile=str(cert_path), keyfile=str(key_path))
    https_srv.socket = ctx.wrap_socket(https_srv.socket, server_side=True)

    local_srv = http.server.ThreadingHTTPServer(("127.0.0.1", local_port), LocalHttpHandler)
    local_srv.daemon_threads = True

    t_https = threading.Thread(target=https_srv.serve_forever, daemon=True)
    t_local = threading.Thread(target=local_srv.serve_forever, daemon=True)
    t_https.start()
    t_local.start()

    try:
        signal.signal(signal.SIGTERM, lambda *_: state.__setitem__("shutdown", True))
    except Exception:
        pass

    try:
        while True:
            time.sleep(0.5)
            with lock:
                should_stop = state["shutdown"] or ((time.time() - state["last_activity"]) > IDLE_TIMEOUT_SEC)
            if should_stop:
                break
    finally:
        try:
            req = urllib.request.Request(
                f"{RELAY_BASE_URL}/api/desktop/clear?t={token}",
                data=b"{}",
                headers={"User-Agent": "ChupChoet/3"},
                method="POST",
            )
            urllib.request.urlopen(req, timeout=2.0).read()
        except Exception:
            pass
        with lock:
            tp = state.get("tunnel_proc")
        if tp is not None:
            try:
                tp.terminate()
                tp.wait(timeout=2)
            except Exception:
                try:
                    tp.kill()
                except Exception:
                    pass
        try:
            https_srv.shutdown()
            local_srv.shutdown()
        except Exception:
            pass
        try:
            if SERVER_META.exists():
                meta = json.loads(SERVER_META.read_text(encoding="utf-8"))
                if meta.get("token") == token:
                    SERVER_META.unlink(missing_ok=True)
        except Exception:
            pass


# ============================================================================
# 5. Control API Called from backend.py
# ============================================================================

def _local_opener():
    return urllib.request.build_opener(urllib.request.ProxyHandler({}))


def _read_active_meta():
    if not SERVER_META.exists():
        return None
    try:
        meta = json.loads(SERVER_META.read_text(encoding="utf-8"))
        local_port = int(meta.get("local_port") or 0)
        if local_port <= 1024 or int(meta.get("ver") or 0) < SERVER_VER:
            return None
        with _local_opener().open(f"http://127.0.0.1:{local_port}/ping", timeout=0.45) as r:
            if r.status == 200:
                return meta
    except Exception:
        pass
    return None


def start_booth_server() -> dict:
    meta = _read_active_meta()
    if meta:
        lan_url = f"https://{meta['lan_ip']}:{meta['https_port']}/?t={meta['token']}"
        cloud_url = f"{RELAY_BASE_URL}/?t={meta['token']}"
        cloud_qr = generate_qr_svg(cloud_url)
        return {
            "ok": True,
            "lan_ip": meta["lan_ip"],
            "lan_url": lan_url,
            "lan_qr_svg": generate_qr_svg(lan_url),
            "cloud_url": cloud_url,
            "cloud_qr_svg": cloud_qr,
            "local_base": f"http://127.0.0.1:{meta['local_port']}",
            "token": meta["token"],
            "qr_svg": cloud_qr,
        }

    lan_ip = _detect_lan_ip()
    _ensure_self_signed_cert(lan_ip)
    https_port = _alloc_free_port("0.0.0.0")
    local_port = _alloc_free_port("127.0.0.1")
    token = secrets.token_hex(8)

    backend_py = Path(__file__).resolve().parent.parent / "backend.py"
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(
        [sys.executable, str(backend_py), "_chup_choet", str(https_port), str(local_port), token, lan_ip],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    meta = {
        "pid": proc.pid,
        "lan_ip": lan_ip,
        "https_port": https_port,
        "local_port": local_port,
        "token": token,
        "started_at": time.time(),
        "ver": SERVER_VER,
    }
    SERVER_META.write_text(json.dumps(meta), encoding="utf-8")

    for _ in range(25):
        time.sleep(0.08)
        try:
            with _local_opener().open(f"http://127.0.0.1:{local_port}/ping", timeout=0.3) as r:
                if r.status == 200:
                    lan_url = f"https://{lan_ip}:{https_port}/?t={token}"
                    cloud_url = f"{RELAY_BASE_URL}/?t={token}"
                    cloud_qr = generate_qr_svg(cloud_url)
                    return {
                        "ok": True,
                        "lan_ip": lan_ip,
                        "lan_url": lan_url,
                        "lan_qr_svg": generate_qr_svg(lan_url),
                        "cloud_url": cloud_url,
                        "cloud_qr_svg": cloud_qr,
                        "local_base": f"http://127.0.0.1:{local_port}",
                        "token": token,
                        "qr_svg": cloud_qr,
                    }
        except Exception:
            pass
    return {"ok": False, "error": "server_boot_timeout"}


def stop_booth_server() -> dict:
    if SERVER_META.exists():
        try:
            meta = json.loads(SERVER_META.read_text(encoding="utf-8"))
            local_port = int(meta.get("local_port") or 0)
            token = meta.get("token") or ""
            pid = int(meta.get("pid") or 0)
            if local_port > 1024 and token:
                try:
                    req = urllib.request.Request(
                        f"http://127.0.0.1:{local_port}/shutdown?t={token}",
                        data=b"{}",
                        method="POST",
                    )
                    _local_opener().open(req, timeout=0.8).read()
                except Exception:
                    pass
            if pid > 0:
                alive = True
                for _ in range(10):
                    try:
                        os.kill(pid, 0)
                        time.sleep(0.1)
                    except ProcessLookupError:
                        alive = False
                        break
                    except Exception:
                        break
                if alive:
                    try:
                        os.kill(pid, signal.SIGTERM)
                    except Exception:
                        pass
        except Exception:
            pass
        SERVER_META.unlink(missing_ok=True)
    return {"ok": True}


def start_booth_tunnel() -> dict:
    base = start_booth_server()
    if not base.get("ok"):
        return base
    return {
        "ok": True,
        "tunnel_url": base["cloud_url"],
        "qr_svg": base["cloud_qr_svg"],
        "lan_url": base["lan_url"],
        "lan_qr_svg": base["lan_qr_svg"],
        "local_base": base["local_base"],
        "token": base["token"],
    }


def get_booth_status() -> dict:
    meta = _read_active_meta()
    if not meta:
        return {"ok": True, "running": False}
    lan_url = f"https://{meta['lan_ip']}:{meta['https_port']}/?t={meta['token']}"
    return {
        "ok": True,
        "running": True,
        "lan_ip": meta["lan_ip"],
        "lan_url": lan_url,
        "local_base": f"http://127.0.0.1:{meta['local_port']}",
        "token": meta["token"],
        "qr_svg": generate_qr_svg(lan_url),
    }
