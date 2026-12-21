"""Mini TV YouTube resolver, stream cache, local Range proxy & clipboard extractor."""
import hashlib
import http.client
import json
import os
import random
import re
import shutil
import socket
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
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
TV_PROXY_VER = 12
YT_STREAM_CACHE = DATA_DIR / "yt_stream_cache.json"

# Upstream chunking & head cache tuning for instant seek on long YouTube videos (>5 min)
_FIRST_CHUNK_BYTES = 512 * 1024       # 512 KB initial burst -> minimal TTFB on seek/start
_SECOND_CHUNK_BYTES = 2 * 1024 * 1024 # 2 MB ramp-up chunk
_STEADY_CHUNK_BYTES = 4 * 1024 * 1024 # 4 MB steady chunks (bypasses open-ended CDN throttling)
_HEAD_CACHE_MAX = 1024 * 1024         # Cache first 1 MB (ftyp/moov/sidx atoms) in RAM for 0ms re-reads


def _parse_range_header(range_hdr: str, total_len: int):
    """Parse HTTP Range header ('bytes=start-end' or 'bytes=start-'). Returns (start, end) or None."""
    if not range_hdr:
        return None
    m = re.match(r"^bytes=(\d*)-(\d*)$", range_hdr.strip())
    if not m:
        return None
    s_raw, e_raw = m.group(1), m.group(2)
    if not s_raw and not e_raw:
        return None
    if not s_raw:
        # Suffix range: bytes=-N
        suffix = int(e_raw)
        if suffix <= 0 or total_len <= 0:
            return None
        start = max(0, total_len - suffix)
        end = total_len - 1
        return start, end
    start = int(s_raw)
    if e_raw:
        end = int(e_raw)
        if total_len > 0:
            end = min(end, total_len - 1)
    else:
        end = (total_len - 1) if total_len > 0 else -1
    return start, end


def _extract_total_len(headers) -> int:
    cr = headers.get("Content-Range") or ""
    if "/" in cr:
        tail = cr.split("/")[-1].strip()
        if tail.isdigit():
            return int(tail)
    cl = headers.get("Content-Length") or ""
    if cl.isdigit():
        return int(cl)
    return 0


class _UpstreamPool:
    """Thread-safe HTTP/1.1 Keep-Alive connection pool for fast bounded Range fetches.
    Automatically falls back to urllib when a system HTTP/HTTPS proxy is configured."""

    def __init__(self):
        self._lock = threading.Lock()
        self._pools = {}  # (scheme, host, port) -> list[HTTPConnection]
        self._ssl_ctx = ssl.create_default_context()
        self._ssl_ctx.check_hostname = False
        self._ssl_ctx.verify_mode = ssl.CERT_NONE
        self._use_urllib = bool(urllib.request.getproxies())

    def _acquire(self, scheme: str, host: str, port: int):
        key = (scheme, host, port)
        with self._lock:
            lst = self._pools.get(key)
            if lst:
                return lst.pop()
        if scheme == "https":
            conn = http.client.HTTPSConnection(host, port, timeout=12, context=self._ssl_ctx)
        else:
            conn = http.client.HTTPConnection(host, port, timeout=12)
        return conn

    def _release(self, scheme: str, host: str, port: int, conn):
        if conn is None or conn.sock is None:
            return
        key = (scheme, host, port)
        with self._lock:
            lst = self._pools.setdefault(key, [])
            if len(lst) < 6:
                lst.append(conn)
            else:
                try:
                    conn.close()
                except Exception:
                    pass

    def open_range(self, url: str, ua: str, range_val: str):
        """Open a GET request with Range header.
        Returns (status, headers_dict, reader_obj, release_fn, final_url)."""
        hdrs = {
            "User-Agent": ua or "Mozilla/5.0",
            "Accept-Encoding": "identity",
            "Connection": "keep-alive",
        }
        if range_val:
            hdrs["Range"] = range_val

        if self._use_urllib:
            req = urllib.request.Request(url, headers=hdrs, method="GET")
            resp = urllib.request.urlopen(req, timeout=14)
            final_url = resp.geturl() or url
            hmap = {k.lower(): v for k, v in resp.headers.items()}
            def _close_urllib(keep=False):
                try:
                    resp.close()
                except Exception:
                    pass
            return resp.status, hmap, resp, _close_urllib, final_url

        cur_url = url
        for _hop in range(5):
            parsed = urllib.parse.urlsplit(cur_url)
            scheme = (parsed.scheme or "https").lower()
            host = parsed.hostname or ""
            port = parsed.port or (443 if scheme == "https" else 80)
            path = parsed.path or "/"
            if parsed.query:
                path = f"{path}?{parsed.query}"

            last_exc = None
            for attempt in range(2):
                conn = self._acquire(scheme, host, port)
                try:
                    conn.request("GET", path, headers=hdrs)
                    resp = conn.getresponse()
                    break
                except Exception as exc:
                    last_exc = exc
                    try:
                        conn.close()
                    except Exception:
                        pass
                    if attempt == 1:
                        raise last_exc
            else:
                raise last_exc or OSError("upstream_failed")

            hmap = {k.lower(): v for k, v in resp.getheaders()}
            if resp.status in (301, 302, 303, 307, 308) and hmap.get("location"):
                loc = urllib.parse.urljoin(cur_url, hmap["location"])
                try:
                    resp.read()
                except Exception:
                    pass
                if hmap.get("connection", "").lower() != "close":
                    self._release(scheme, host, port, conn)
                else:
                    try:
                        conn.close()
                    except Exception:
                        pass
                cur_url = loc
                continue

            if resp.status >= 400:
                try:
                    resp.read()
                except Exception:
                    pass
                if hmap.get("connection", "").lower() != "close":
                    self._release(scheme, host, port, conn)
                else:
                    try:
                        conn.close()
                    except Exception:
                        pass
                raise urllib.error.HTTPError(cur_url, resp.status, resp.reason, resp.headers, None)

            def _make_release(_scheme=scheme, _host=host, _port=port, _conn=conn, _resp=resp, _hmap=hmap):
                def _rel(keep=True):
                    if keep and not _resp.isclosed():
                        # Only reuse if fully drained
                        keep = False
                    if keep and _hmap.get("connection", "").lower() != "close":
                        self._release(_scheme, _host, _port, _conn)
                    else:
                        try:
                            _conn.close()
                        except Exception:
                            pass
                return _rel

            return resp.status, hmap, resp, _make_release(), cur_url

        raise OSError("too_many_redirects")


def _run_tv_proxy_server(port: int):
    """High-speed HTTP/1.1 local CORS proxy with Keep-Alive upstream pooling,
    adaptive bounded Range chunking (512KB -> 2MB -> 4MB) to bypass YouTube CDN
    throttling on long videos, and 1MB RAM header cache for instant seeking."""
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    store = {}
    store_lock = threading.Lock()
    upstream = _UpstreamPool()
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

        def _send_empty(self, code: int, extra_headers=None):
            try:
                self.send_response(code)
                self._cors()
                if extra_headers:
                    for k, v in extra_headers.items():
                        self.send_header(k, v)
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
                with store_lock:
                    store[tok] = {
                        "v": data.get("v") or "",
                        "a": data.get("a") or "",
                        "ua": data.get("ua") or "Mozilla/5.0",
                        "v_len": int(data.get("v_len") or 0),
                        "a_len": int(data.get("a_len") or 0),
                        "v_ct": data.get("v_ct") or "",
                        "a_ct": data.get("a_ct") or "",
                        "v_head": bytearray(),
                        "a_head": bytearray(),
                    }
                    if len(store) > 16:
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

        def _ensure_meta(self, entry: dict, kind: str):
            """Ensure total_len & content_type are cached for this stream."""
            len_k, ct_k = f"{kind}_len", f"{kind}_ct"
            if entry.get(len_k, 0) > 0 and entry.get(ct_k):
                return entry[len_k], entry[ct_k]
            target = entry.get(kind) or ""
            status, hmap, resp, rel, final_url = upstream.open_range(target, entry.get("ua"), "bytes=0-0")
            try:
                resp.read()
                rel(keep=True)
            except Exception:
                rel(keep=False)
            if final_url and final_url != target:
                entry[kind] = final_url
            total = _extract_total_len({"Content-Range": hmap.get("content-range", ""), "Content-Length": hmap.get("content-length", "")})
            ct = hmap.get("content-type") or ("audio/mp4" if kind == "a" else "video/mp4")
            if total > 0:
                entry[len_k] = total
            entry[ct_k] = ct
            return total, ct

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
            if not (len(parts) == 3 and parts[0] == "s" and parts[2] in ("v", "a")):
                self._send_empty(404)
                return

            with store_lock:
                entry = store.get(parts[1])
            if not entry or not entry.get(parts[2]):
                self._send_empty(404)
                return

            kind = parts[2]
            ua = entry.get("ua") or "Mozilla/5.0"
            head_key = f"{kind}_head"

            try:
                total_len, content_type = self._ensure_meta(entry, kind)
            except urllib.error.HTTPError as he:
                self._send_empty(he.code)
                return
            except Exception:
                self._send_empty(502)
                return

            if head_only:
                self.send_response(200)
                self._cors()
                if content_type:
                    self.send_header("Content-Type", content_type)
                if total_len > 0:
                    self.send_header("Content-Length", str(total_len))
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Connection", "close")
                self.end_headers()
                return

            range_hdr = self.headers.get("Range")
            parsed_rng = _parse_range_header(range_hdr, total_len) if range_hdr else None
            if range_hdr and parsed_rng is None:
                self._send_empty(416, {"Content-Range": f"bytes */{total_len}"})
                return

            if parsed_rng is not None:
                req_start, req_end = parsed_rng
                if total_len > 0 and (req_start >= total_len or req_start > req_end):
                    self._send_empty(416, {"Content-Range": f"bytes */{total_len}"})
                    return
                is_partial = True
            else:
                req_start = 0
                req_end = (total_len - 1) if total_len > 0 else -1
                is_partial = False

            # Fallback for streams without known total_len (rare)
            if total_len <= 0 or req_end < 0:
                try:
                    status, hmap, resp, rel, final_url = upstream.open_range(entry[kind], ua, range_hdr or "")
                    if final_url and final_url != entry[kind]:
                        entry[kind] = final_url
                    self.send_response(status)
                    self._cors()
                    for k in ("content-type", "content-length", "content-range", "accept-ranges"):
                        if hmap.get(k):
                            self.send_header(k.title(), hmap[k])
                    if not hmap.get("accept-ranges"):
                        self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Connection", "close")
                    self.end_headers()
                    try:
                        while True:
                            buf = resp.read(16384)
                            if not buf:
                                break
                            self.wfile.write(buf)
                            last_activity[0] = time.time()
                        rel(keep=True)
                    except (BrokenPipeError, ConnectionResetError, OSError):
                        rel(keep=False)
                except urllib.error.HTTPError as he:
                    self._send_empty(he.code)
                except Exception:
                    self._send_empty(502)
                return

            resp_len = req_end - req_start + 1
            headers_sent = False
            cur = req_start
            chunk_idx = 0

            def _send_stream_headers():
                nonlocal headers_sent
                if headers_sent:
                    return
                self.send_response(206 if is_partial else 200)
                self._cors()
                if content_type:
                    self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(resp_len))
                if is_partial:
                    self.send_header("Content-Range", f"bytes {req_start}-{req_end}/{total_len}")
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Connection", "close")
                self.end_headers()
                headers_sent = True

            try:
                # 1. Serve instantly from RAM head_cache if request starts inside cached prefix (0..1MB)
                head_buf = entry.get(head_key)
                head_lock = entry.setdefault("_head_lock", threading.Lock())
                cached_slice = None
                if head_buf is not None:
                    with head_lock:
                        if cur < len(head_buf):
                            avail_end = min(req_end, len(head_buf) - 1)
                            cached_slice = bytes(head_buf[cur : avail_end + 1])
                            cur = avail_end + 1
                if cached_slice:
                    _send_stream_headers()
                    self.wfile.write(cached_slice)
                    last_activity[0] = time.time()

                # 2. Stream remaining bytes in fast bounded upstream Range chunks over Keep-Alive pool
                while cur <= req_end:
                    if chunk_idx == 0:
                        win = _FIRST_CHUNK_BYTES
                    elif chunk_idx == 1:
                        win = _SECOND_CHUNK_BYTES
                    else:
                        win = _STEADY_CHUNK_BYTES
                    c_end = min(req_end, cur + win - 1)
                    status, hmap, resp, rel, final_url = upstream.open_range(
                        entry[kind], ua, f"bytes={cur}-{c_end}"
                    )
                    if final_url and final_url != entry[kind]:
                        entry[kind] = final_url
                    _send_stream_headers()
                    wrote_any = False
                    client_gone = False
                    try:
                        while True:
                            buf = resp.read(16384)
                            if not buf:
                                break
                            wrote_any = True
                            # Populate sequential RAM head cache for first 1MB (ftyp/moov/sidx)
                            if head_buf is not None:
                                with head_lock:
                                    if cur == len(head_buf) and len(head_buf) < _HEAD_CACHE_MAX:
                                        need = _HEAD_CACHE_MAX - len(head_buf)
                                        head_buf.extend(buf[:need])
                            self.wfile.write(buf)
                            cur += len(buf)
                            last_activity[0] = time.time()
                    except (BrokenPipeError, ConnectionResetError, OSError):
                        client_gone = True
                    finally:
                        rel(keep=not client_gone)
                    if client_gone or not wrote_any:
                        break
                    chunk_idx += 1
            except urllib.error.HTTPError as he:
                if not headers_sent:
                    self._send_empty(he.code)
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            except Exception:
                if not headers_sent:
                    self._send_empty(502)

        def do_HEAD(self):
            self._proxy_stream(head_only=True)

        def do_GET(self):
            self._proxy_stream(head_only=False)

    srv = ThreadingHTTPServer(("127.0.0.1", port), ProxyHandler)
    srv.daemon_threads = True
    srv.serve_forever()


def _ensure_tv_proxy_port():
    """Return port of running local CORS proxy, spawning detached daemon if needed."""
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


def _wrap_via_cors_proxy(stream_url: str, audio_url: str = None, ua: str = "Mozilla/5.0", v_len: int = 0, v_ct: str = ""):
    port = _ensure_tv_proxy_port()
    if not port:
        return stream_url, audio_url
    try:
        payload = json.dumps({
            "v": stream_url,
            "a": audio_url or "",
            "ua": ua,
            "v_len": int(v_len or 0),
            "v_ct": v_ct or "",
        }).encode("utf-8")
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


def _probe_stream_meta(url: str, ua: str = "Mozilla/5.0"):
    """Fast 1-byte Range probe returning (ok, total_len, content_type)."""
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": ua or "Mozilla/5.0", "Range": "bytes=0-1", "Accept-Encoding": "identity"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=5) as r:
            if r.status in (200, 206):
                total = _extract_total_len(r.headers)
                ct = r.headers.get("Content-Type") or ""
                return True, total, ct
            return False, 0, ""
    except Exception:
        return False, 0, ""


def resolve_youtube_stream(url: str, force_fresh: bool = False):
    """Resolve verified ad-free H.264 stream (proven default client first + 1-byte probe + 25m cache)."""
    _, vid = extract_youtube_id(url)
    if not force_fresh:
        cached = _load_yt_cache(vid)
        if cached and cached.get("raw_stream_url"):
            v_url, a_url = cached["raw_stream_url"], cached.get("raw_audio_url")
            if cached.get("mode") != "hls":
                v_url, a_url = _wrap_via_cors_proxy(
                    v_url, a_url, cached.get("ua") or "Mozilla/5.0",
                    v_len=cached.get("v_len") or 0, v_ct=cached.get("v_ct") or "",
                )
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
                            v_len, v_ct = 0, ""
                            if picked["mode"] != "hls":
                                ok_p, v_len, v_ct = _probe_stream_meta(raw_v, ua)
                                if not ok_p:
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
                                "v_len": v_len,
                                "v_ct": v_ct,
                            })
                            v_url, a_url = raw_v, raw_a
                            if picked["mode"] != "hls":
                                v_url, a_url = _wrap_via_cors_proxy(v_url, a_url, ua, v_len=v_len, v_ct=v_ct)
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


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "_tv_proxy":
        _run_tv_proxy_server(int(sys.argv[2]))
