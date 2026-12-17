"""Mini TV YouTube resolver, stream cache, local Range proxy & clipboard extractor."""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "pocket-pet"

def read_clipboard_text():
    """Fast non-blocking clipboard reader for Ubuntu Wayland (wl-paste) & X11 (xclip/xsel)."""
    cmds = []
    if os.environ.get("WAYLAND_DISPLAY") and shutil.which("wl-paste"):
        cmds.append(["wl-paste", "--no-newline"])
    if shutil.which("xclip"):
        cmds.append(["xclip", "-o", "-selection", "clipboard"])
    if shutil.which("xsel"):
        cmds.append(["xsel", "-ob"])
    if shutil.which("wl-paste") and not os.environ.get("WAYLAND_DISPLAY"):
        cmds.append(["wl-paste", "--no-newline"])
    for c in cmds:
        try:
            r = subprocess.run(c, capture_output=True, text=True, timeout=0.35)
            if r.returncode == 0 and r.stdout:
                return r.stdout.strip()
        except Exception:
            continue
    return ""


def extract_youtube_id(text: str):
    if not text:
        return None, None
    m = re.search(r'(https?://(?:www\.|m\.|music\.)?(?:youtube\.com/(?:watch\?[^\s]*v=|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})[^\s]*)', text)
    if not m:
        return None, None
    return m.group(1).strip(), m.group(2)


def ensure_ytdlp_cmd():
    """Find yt-dlp in local bin / PATH, or auto-download the official standalone binary (no sudo needed)."""
    local_bin = DATA_DIR / "bin" / "yt-dlp"
    if local_bin.exists() and local_bin.stat().st_size > 500_000:
        return [sys.executable, str(local_bin)]
    for c in [Path.home() / ".local" / "bin" / "yt-dlp", Path("/usr/local/bin/yt-dlp"), Path("/usr/bin/yt-dlp")]:
        if c.exists() and os.access(c, os.X_OK):
            return [str(c)]
    found = shutil.which("yt-dlp")
    if found:
        return [found]
    try:
        local_bin.parent.mkdir(parents=True, exist_ok=True)
        dl_url = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
        req = urllib.request.Request(dl_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = resp.read()
        if len(data) > 500_000:
            tmp = local_bin.with_suffix(".tmp")
            tmp.write_bytes(data)
            os.chmod(tmp, 0o755)
            tmp.replace(local_bin)
            return [sys.executable, str(local_bin)]
    except Exception:
        pass
    return [sys.executable, "-m", "yt_dlp"]


TV_PROXY_META = DATA_DIR / "tv_proxy.json"
TV_PROXY_VER = 10
YT_STREAM_CACHE = DATA_DIR / "yt_stream_cache.json"


def _run_tv_proxy_server(port: int):
    """Proven urllib-based HTTP/1.1 local CORS proxy (full system-proxy/TLS support)
    with fast 16KB chunk streaming, TCP_NODELAY, and safe GET-based HEAD probing."""
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    import socket
    import threading
    import urllib.error

    store = {}
    last_activity = [time.time()]

    def watchdog():
        while True:
            time.sleep(30)
            if time.time() - last_activity[0] > 1800:
                os._exit(0)

    threading.Thread(target=watchdog, daemon=True).start()

    class ProxyHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def setup(self):
            super().setup()
            try:
                self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            except Exception:
                pass

        def log_message(self, fmt, *args):
            pass

        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Range, Content-Type")
            self.send_header("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges")
            self.send_header("Cache-Control", "no-store")

        def _send_empty(self, code: int):
            try:
                self.send_response(code)
                self._cors()
                self.send_header("Content-Length", "0")
                self.send_header("Connection", "close")
                self.end_headers()
            except Exception:
                pass

        def do_OPTIONS(self):
            last_activity[0] = time.time()
            self._send_empty(204)

        def do_POST(self):
            last_activity[0] = time.time()
            if self.path == "/register":
                ln = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(ln) if ln > 0 else b"{}"
                try:
                    data = json.loads(raw.decode("utf-8"))
                except Exception:
                    data = {}
                tok = hashlib.sha1(f"{time.time()}{random.random()}".encode()).hexdigest()[:12]
                store[tok] = {
                    "v": data.get("v") or "",
                    "a": data.get("a") or "",
                    "ua": data.get("ua") or "Mozilla/5.0",
                }
                if len(store) > 32:
                    oldest = next(iter(store))
                    store.pop(oldest, None)
                body = json.dumps({"ok": True, "token": tok}).encode("utf-8")
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Connection", "close")
                self.end_headers()
                self.wfile.write(body)
                return
            self._send_empty(404)

        def _proxy_stream(self, head_only: bool = False):
            last_activity[0] = time.time()
            if self.path == "/ping":
                body = f"ok-v{TV_PROXY_VER}".encode("utf-8")
                self.send_response(200)
                self._cors()
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Connection", "close")
                self.end_headers()
                if not head_only:
                    self.wfile.write(body)
                return
            parts = self.path.strip("/").split("/")
            if len(parts) == 3 and parts[0] == "s" and parts[1] in store and parts[2] in ("v", "a"):
                entry = store[parts[1]]
                target = entry.get(parts[2])
                if not target:
                    self._send_empty(404)
                    return
                hdrs = {
                    "User-Agent": entry.get("ua") or "Mozilla/5.0",
                    "Accept-Encoding": "identity",
                }
                if head_only:
                    hdrs["Range"] = "bytes=0-0"
                elif self.headers.get("Range"):
                    hdrs["Range"] = self.headers["Range"]
                try:
                    import socket as _sock
                    self.connection.setsockopt(_sock.IPPROTO_TCP, _sock.TCP_NODELAY, 1)
                except Exception:
                    pass
                req = urllib.request.Request(target, headers=hdrs, method="GET")
                try:
                    _resp_obj = None
                    for _attempt in range(2):
                        try:
                            _resp_obj = urllib.request.urlopen(req, timeout=15)
                            break
                        except urllib.error.HTTPError:
                            raise
                        except Exception:
                            if _attempt == 1:
                                raise
                            time.sleep(0.15)
                    with _resp_obj as resp:
                        if head_only:
                            self.send_response(200)
                            self._cors()
                            ct = resp.headers.get("Content-Type")
                            if ct:
                                self.send_header("Content-Type", ct)
                            cr = resp.headers.get("Content-Range") or ""
                            total_len = cr.split("/")[-1].strip() if "/" in cr else (resp.headers.get("Content-Length") or "")
                            if total_len.isdigit():
                                self.send_header("Content-Length", total_len)
                            self.send_header("Accept-Ranges", "bytes")
                            self.send_header("Connection", "close")
                            self.end_headers()
                            return
                        self.send_response(resp.status)
                        self._cors()
                        for k in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
                            val = resp.headers.get(k)
                            if val:
                                self.send_header(k, val)
                        if not resp.headers.get("Accept-Ranges"):
                            self.send_header("Accept-Ranges", "bytes")
                        self.send_header("Connection", "close")
                        self.end_headers()
                        while True:
                            chunk = resp.read(65536)
                            if not chunk:
                                break
                            try:
                                self.wfile.write(chunk)
                                last_activity[0] = time.time()
                            except (BrokenPipeError, ConnectionResetError, OSError):
                                break
                except urllib.error.HTTPError as he:
                    try:
                        self.send_response(he.code)
                        self._cors()
                        if he.headers:
                            for k in ("Content-Range", "Accept-Ranges"):
                                v = he.headers.get(k)
                                if v:
                                    self.send_header(k, v)
                        self.send_header("Content-Length", "0")
                        self.send_header("Connection", "close")
                        self.end_headers()
                    except Exception:
                        pass
                except Exception:
                    self._send_empty(502)
                return
            self._send_empty(404)

        def do_HEAD(self):
            self._proxy_stream(head_only=True)

        def do_GET(self):
            self._proxy_stream(head_only=False)

    srv = ThreadingHTTPServer(("127.0.0.1", port), ProxyHandler)
    srv.daemon_threads = True
    srv.serve_forever()


def _ensure_tv_proxy_port():
    """Return port of running local CORS proxy (v2), spawning detached daemon if needed."""
    import socket
    try:
        if TV_PROXY_META.exists():
            meta = json.loads(TV_PROXY_META.read_text(encoding="utf-8"))
            port = int(meta.get("port") or 0)
            ver = int(meta.get("ver") or 1)
            if port > 1024 and ver >= TV_PROXY_VER:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/ping", timeout=0.35) as r:
                    if r.status == 200 and f"v{TV_PROXY_VER}" in r.read().decode("utf-8", "ignore"):
                        return port
    except Exception:
        pass
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    TV_PROXY_META.write_text(json.dumps({"port": port, "ver": TV_PROXY_VER}), encoding="utf-8")
    subprocess.Popen(
        [sys.executable, str(Path(__file__).resolve()), "_tv_proxy", str(port)],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    for _ in range(18):
        time.sleep(0.08)
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/ping", timeout=0.25) as r:
                if r.status == 200:
                    return port
        except Exception:
            pass
    return 0


def _wrap_via_cors_proxy(stream_url: str, audio_url: str = None, ua: str = "Mozilla/5.0"):
    port = _ensure_tv_proxy_port()
    if not port:
        return stream_url, audio_url
    try:
        payload = json.dumps({"v": stream_url, "a": audio_url or "", "ua": ua}).encode("utf-8")
        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/register",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=1.5) as r:
            j = json.loads(r.read().decode("utf-8"))
            tok = j.get("token")
            if tok:
                v_local = f"http://127.0.0.1:{port}/s/{tok}/v"
                a_local = f"http://127.0.0.1:{port}/s/{tok}/a" if audio_url else None
                return v_local, a_local
    except Exception:
        pass
    return stream_url, audio_url


def _pick_streams_from_info(info: dict):
    """Universal format picker prioritizing fast progressive H.264/avc1 MP4 (instant start & seek)."""
    if not isinstance(info, dict):
        return None
    fmts = info.get("formats") or []
    http_fmts = [
        f for f in fmts
        if isinstance(f.get("url"), str) and f["url"].startswith("http")
        and f.get("protocol") not in ("mhtml", "storyboard")
    ]

    def codec_rank(vc: str):
        vc = str(vc or "").lower()
        if "avc1" in vc or "h264" in vc:
            return 0
        if "mp4v" in vc:
            return 1
        if "vp9" in vc or "vp09" in vc or "vp8" in vc:
            return 2
        if "av01" in vc:
            return 4
        return 3

    def fmt_ua(f):
        return ((f.get("http_headers") or {}).get("User-Agent")
                or (info.get("http_headers") or {}).get("User-Agent")
                or "Mozilla/5.0")

    # 1. Muxed progressive H.264 MP4 (e.g. itag 18: 360p H.264+AAC -> fastest start & rock-solid seeking!)
    muxed = [
        f for f in http_fmts
        if f.get("vcodec") not in (None, "none")
        and f.get("acodec") not in (None, "none")
        and "m3u8" not in str(f.get("protocol") or "")
    ]
    dur_sec = float(info.get("duration") or 0)
    is_long_video = dur_sec > 300
    if muxed:
        muxed.sort(key=lambda f: (
            codec_rank(f.get("vcodec")),
            0 if f.get("ext") == "mp4" else 1,
            abs((f.get("height") or 360) - 360) if is_long_video else (0 if (f.get("height") or 0) <= 720 else 1),
            0 if is_long_video else -(f.get("height") or 0),
        ))
        best = muxed[0]
        return {
            "mode": "muxed",
            "stream_url": best["url"],
            "audio_url": None,
            "height": best.get("height") or 360,
            "ua": fmt_ua(best),
        }

    # 2. Split DASH (strictly prefer H.264/avc1 MP4 <=480p/720p + M4A/AAC audio)
    vids = [
        f for f in http_fmts
        if f.get("vcodec") not in (None, "none")
        and f.get("acodec") in (None, "none")
        and "m3u8" not in str(f.get("protocol") or "")
    ]
    auds = [
        f for f in http_fmts
        if f.get("acodec") not in (None, "none")
        and f.get("vcodec") in (None, "none")
        and "m3u8" not in str(f.get("protocol") or "")
    ]
    if vids and auds:
        def v_rank(f):
            h = int(f.get("height") or 0)
            cr = codec_rank(f.get("vcodec"))
            h_pen = 0 if 300 <= h <= 400 else (1 if h <= 480 else 2)
            return (cr, h_pen, abs(h - 360))
        def a_rank(f):
            ac = str(f.get("acodec") or "").lower()
            is_aac = 0 if ("mp4a" in ac or f.get("ext") == "m4a") else 1
            br = float(f.get("abr") or f.get("tbr") or 128)
            return (is_aac, abs(br - 128.0))
        vids.sort(key=v_rank)
        auds.sort(key=a_rank)
        return {
            "mode": "dual",
            "stream_url": vids[0]["url"],
            "audio_url": auds[0]["url"],
            "height": vids[0].get("height") or 480,
            "ua": fmt_ua(vids[0]),
        }

    # 3. HLS (.m3u8)
    hls = [
        f for f in http_fmts
        if f.get("vcodec") not in (None, "none")
        and ("m3u8" in str(f.get("protocol") or "") or ".m3u8" in f["url"])
    ]
    if hls:
        hls.sort(key=lambda f: (codec_rank(f.get("vcodec")), abs((f.get("height") or 480) - 480)))
        return {"mode": "hls", "stream_url": hls[0]["url"], "audio_url": None, "height": hls[0].get("height") or 480, "ua": fmt_ua(hls[0])}

    if isinstance(info.get("url"), str) and info["url"].startswith("http"):
        return {"mode": "muxed", "stream_url": info["url"], "audio_url": None, "height": info.get("height") or 360, "ua": fmt_ua(info)}
    return None


def _load_yt_cache(vid: str):
    if not vid or not YT_STREAM_CACHE.exists():
        return None
    try:
        cache = json.loads(YT_STREAM_CACHE.read_text(encoding="utf-8"))
        item = cache.get(vid)
        if item and int(item.get("v") or 0) >= 3 and (time.time() - float(item.get("ts") or 0)) < 1500:
            return item
    except Exception:
        pass
    return None


def _save_yt_cache(vid: str, data: dict):
    if not vid:
        return
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        cache = {}
        if YT_STREAM_CACHE.exists():
            try:
                cache = json.loads(YT_STREAM_CACHE.read_text(encoding="utf-8"))
            except Exception:
                cache = {}
        now = time.time()
        cache = {k: v for k, v in cache.items() if int(v.get("v") or 0) >= 3 and now - float(v.get("ts") or 0) < 1800}
        entry = dict(data)
        entry["v"] = 3
        entry["ts"] = now
        cache[vid] = entry
        YT_STREAM_CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass


def _probe_stream_ok(url: str, ua: str = "Mozilla/5.0") -> bool:
    """Fast 1-byte Range probe to ensure googlevideo URL is playable (not 403 PO-token blocked)."""
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": ua or "Mozilla/5.0", "Range": "bytes=0-1", "Accept-Encoding": "identity"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status in (200, 206)
    except Exception:
        return False


def resolve_youtube_stream(url: str, force_fresh: bool = False):
    """Resolve verified ad-free H.264 stream (proven default client first + 1-byte probe + 25m cache)."""
    _, vid = extract_youtube_id(url)
    if not force_fresh:
        cached = _load_yt_cache(vid)
        if cached and cached.get("raw_stream_url"):
            v_url, a_url = cached["raw_stream_url"], cached.get("raw_audio_url")
            if cached.get("mode") != "hls":
                v_url, a_url = _wrap_via_cors_proxy(v_url, a_url, cached.get("ua") or "Mozilla/5.0")
            return {
                "ok": True,
                "title": cached.get("title") or "YouTube Mini-TV",
                "uploader": cached.get("uploader") or "",
                "duration": cached.get("duration") or 0,
                "mode": cached.get("mode") or "muxed",
                "stream_url": v_url,
                "audio_url": a_url,
                "height": cached.get("height") or 360,
            }

    base_cmd = ensure_ytdlp_cmd()
    fast_flags = ["--no-playlist", "--no-warnings", "--no-check-certificates", "--socket-timeout", "12", "--skip-download"]
    # Proven working default client FIRST (never blocked by Android/iOS PO-token 403!)
    attempts = [
        base_cmd + fast_flags + ["-J", url],
        base_cmd + fast_flags + ["--extractor-args", "youtube:player_client=tv_embedded,web_safari", "-J", url],
        base_cmd + fast_flags + ["--cookies-from-browser", "chrome", "-J", url],
    ]
    last_err = ""
    for cmd in attempts:
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=22)
            out = (r.stdout or "").strip()
            if out:
                for ln in reversed(out.splitlines()):
                    ln = ln.strip()
                    if ln.startswith("{") and ln.endswith("}"):
                        info = json.loads(ln)
                        picked = _pick_streams_from_info(info)
                        if picked:
                            ua = picked.get("ua") or (info.get("http_headers") or {}).get("User-Agent") or "Mozilla/5.0"
                            raw_v, raw_a = picked["stream_url"], picked["audio_url"]
                            if picked["mode"] != "hls" and not _probe_stream_ok(raw_v, ua):
                                last_err = "Luồng bị YouTube từ chối (403), đang thử cách khác"
                                continue
                            title = str(info.get("title") or "YouTube Mini-TV")[:80]
                            uploader = str(info.get("uploader") or info.get("channel") or "")[:40]
                            duration = info.get("duration") or 0
                            _save_yt_cache(vid, {
                                "title": title,
                                "uploader": uploader,
                                "duration": duration,
                                "mode": picked["mode"],
                                "raw_stream_url": raw_v,
                                "raw_audio_url": raw_a,
                                "height": picked["height"],
                                "ua": ua,
                            })
                            v_url, a_url = raw_v, raw_a
                            if picked["mode"] != "hls":
                                v_url, a_url = _wrap_via_cors_proxy(v_url, a_url, ua)
                            return {
                                "ok": True,
                                "title": title,
                                "uploader": uploader,
                                "duration": duration,
                                "mode": picked["mode"],
                                "stream_url": v_url,
                                "audio_url": a_url,
                                "height": picked["height"],
                            }
            err_lines = [ln.strip() for ln in (r.stderr or "").splitlines() if ln.strip() and not ln.strip().startswith("WARNING")]
            last_err = err_lines[-1] if err_lines else (r.stderr or "").strip()
            if "No module named yt_dlp" in last_err or "FileNotFoundError" in last_err:
                return {"ok": False, "error": "missing_ytdlp", "install_hint": "sudo apt install yt-dlp"}
        except FileNotFoundError:
            return {"ok": False, "error": "missing_ytdlp", "install_hint": "sudo apt install yt-dlp"}
        except subprocess.TimeoutExpired:
            last_err = "Quá thời gian kết nối YouTube (timeout)"
        except Exception as e:
            last_err = str(e)
    return {"ok": False, "error": last_err[:140] or "resolve_failed"}
