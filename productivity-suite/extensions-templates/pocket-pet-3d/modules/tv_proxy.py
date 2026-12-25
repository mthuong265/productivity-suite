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
    m = re.search(
        r'(https?://(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com/(?:watch\?[^\s]*v=|shorts/|live/|embed/)|youtu\.be/)([A-Za-z0-9_-]{11})[^\s]*)',
        text,
    )
    if not m:
        return None, None
    return m.group(1).strip(), m.group(2)


_YTDLP_UPDATE_STAMP = DATA_DIR / "bin" / ".ytdlp_updated_ts"


def _download_latest_ytdlp(min_interval_sec: int = 1800) -> bool:
    """Download latest official yt-dlp standalone zipapp into DATA_DIR/bin/yt-dlp (no sudo needed)."""
    local_bin = DATA_DIR / "bin" / "yt-dlp"
    try:
        if min_interval_sec > 0 and _YTDLP_UPDATE_STAMP.exists():
            last_ts = float(_YTDLP_UPDATE_STAMP.read_text(encoding="utf-8").strip() or 0)
            if time.time() - last_ts < min_interval_sec:
                return False
    except Exception:
        pass
    try:
        local_bin.parent.mkdir(parents=True, exist_ok=True)
        dl_url = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
        req = urllib.request.Request(dl_url, headers={"User-Agent": "Mozilla/5.0"})
        ctx = ssl.create_default_context()
        with urllib.request.urlopen(req, timeout=18, context=ctx) as resp:
            data = resp.read()
        if len(data) > 500_000:
            tmp = local_bin.with_suffix(".tmp")
            tmp.write_bytes(data)
            os.chmod(tmp, 0o755)
            tmp.replace(local_bin)
            try:
                _YTDLP_UPDATE_STAMP.write_text(str(time.time()), encoding="utf-8")
            except Exception:
                pass
            return True
    except Exception:
        pass
    return False


def _build_ytdlp_env() -> dict:
    """Ensure node/deno/local bin directories are on PATH so yt-dlp can solve YouTube JS player challenges."""
    env = dict(os.environ)
    extra_dirs = [
        str(Path.home() / ".deno" / "bin"),
        str(Path.home() / ".local" / "bin"),
        "/usr/local/bin",
        "/usr/bin",
    ]
    nvm_dir = Path.home() / ".nvm" / "versions" / "node"
    if nvm_dir.is_dir():
        try:
            vers = sorted((p for p in nvm_dir.iterdir() if p.is_dir()), reverse=True)
            if vers:
                extra_dirs.insert(0, str(vers[0] / "bin"))
        except Exception:
            pass
    cur_path = env.get("PATH", "")
    parts = [p for p in cur_path.split(os.pathsep) if p]
    for d in extra_dirs:
        if d not in parts and os.path.isdir(d):
            parts.append(d)
    env["PATH"] = os.pathsep.join(parts)
    return env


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
    if _download_latest_ytdlp(min_interval_sec=0):
        return [sys.executable, str(local_bin)]
    return [sys.executable, "-m", "yt_dlp"]


TV_PROXY_META = DATA_DIR / "tv_proxy.json"
TV_PROXY_VER = 24
YT_STREAM_CACHE = DATA_DIR / "yt_stream_cache.json"

# Upstream chunking & head cache tuning for instant seek on long YouTube videos (>5 min)
_FIRST_CHUNK_BYTES = 256 * 1024         # 256 KB initial burst -> minimal TTFB on seek/start
_SECOND_CHUNK_BYTES = 1024 * 1024       # 1 MB ramp-up chunk
_STEADY_CHUNK_BYTES = 1536 * 1024       # 1.5 MB steady chunks (fast, zero timeout stall)
_HEAD_CACHE_MAX = 1024 * 1024           # Cache first 1 MB (ftyp/moov/sidx atoms) in RAM for 0ms re-reads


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


def _extract_total_len(headers, url: str = "") -> int:
    cr = headers.get("Content-Range") or ""
    if cr:
        if "/" in cr:
            tail = cr.split("/")[-1].strip()
            if tail.isdigit():
                return int(tail)
    else:
        cl = headers.get("Content-Length") or ""
        if cl.isdigit():
            return int(cl)
    if url:
        m = re.search(r"[?&]clen=(\d+)", url)
        if m:
            return int(m.group(1))
    return 0


def _with_yt_range_param(url: str, start: int, end: int):
    """For googlevideo.com/videoplayback URLs without an existing range= param,
    return URL with &range=start-end (unthrottled CDN fast path); else None."""
    try:
        sp = urllib.parse.urlsplit(url)
        host = (sp.hostname or "").lower()
        if "googlevideo.com" not in host:
            return None
        if re.search(r"(?:^|&)range=", sp.query or ""):
            return None
        sep = "&" if sp.query else ""
        new_q = f"{sp.query}{sep}range={start}-{end}"
        return urllib.parse.urlunsplit((sp.scheme, sp.netloc, sp.path, new_q, sp.fragment))
    except Exception:
        return None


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
            resp = urllib.request.urlopen(req, timeout=12)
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
                        "v_ext": data.get("v_ext") or "mp4",
                        "a_ext": data.get("a_ext") or "m4a",
                        "v_head": bytearray(),
                        "a_head": bytearray(),
                        "_head_lock": threading.Lock(),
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
            total = _extract_total_len({"Content-Range": hmap.get("content-range", ""), "Content-Length": hmap.get("content-length", "")}, target)
            raw_ct = (hmap.get("content-type") or "").split(";", 1)[0].strip().lower()
            ext_hint = str(entry.get(f"{kind}_ext") or "").lower()
            if not raw_ct or raw_ct == "application/octet-stream":
                if ext_hint == "webm":
                    ct = "audio/webm" if kind == "a" else "video/webm"
                else:
                    ct = "audio/mp4" if kind == "a" else "video/mp4"
            else:
                ct = raw_ct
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

            clean_path = self.path.split("?", 1)[0].strip("/")
            parts = clean_path.split("/")
            kind_raw = parts[2].split(".", 1)[0] if len(parts) == 3 else ""
            if not (len(parts) == 3 and parts[0] == "s" and kind_raw in ("v", "a")):
                self._send_empty(404)
                return

            with store_lock:
                entry = store.get(parts[1])
            if not entry or not entry.get(kind_raw):
                self._send_empty(404)
                return

            kind = kind_raw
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

            class _UpstreamFetchError(Exception):
                pass

            def _open_chunk(target_url: str, start_b: int, end_b: int):
                # Standard HTTP Range header path (preserves signed googlevideo.com URLs intact)
                st, hm, rp, rl, _ = upstream.open_range(target_url, ua, f"bytes={start_b}-{end_b}")
                if start_b > 0 and st == 200:
                    rl(keep=False)
                    raise _UpstreamFetchError("upstream_ignored_range")
                return st, hm, rp, rl

            try:
                # 1. Serve instantly from RAM head_cache if request starts inside cached prefix (0..1MB)
                head_buf = entry.get(head_key)
                head_lock = entry.get("_head_lock")
                if head_lock is None:
                    head_lock = threading.Lock()
                    entry["_head_lock"] = head_lock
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

                # 2. Stream remaining bytes in bounded upstream Range chunks with automatic retry & strict byte cap
                empty_retries = 0
                while cur <= req_end:
                    if chunk_idx == 0:
                        win = _FIRST_CHUNK_BYTES
                    elif chunk_idx == 1:
                        win = _SECOND_CHUNK_BYTES
                    else:
                        win = _STEADY_CHUNK_BYTES
                    c_end = min(req_end, cur + win - 1)
                    last_up_err = None
                    status, hmap, resp, rel = 0, {}, None, None
                    for _rtry in range(3):
                        try:
                            status, hmap, resp, rel = _open_chunk(entry[kind], cur, c_end)
                            last_up_err = None
                            break
                        except urllib.error.HTTPError as he:
                            last_up_err = he
                            if he.code in (403, 404, 410) or _rtry >= 2:
                                break
                            time.sleep(0.18)
                        except Exception as _ue:
                            last_up_err = _ue
                            if _rtry < 2:
                                time.sleep(0.18)
                    if last_up_err is not None or resp is None:
                        if isinstance(last_up_err, urllib.error.HTTPError):
                            raise last_up_err
                        raise _UpstreamFetchError(str(last_up_err or "upstream_failed"))
                    _send_stream_headers()
                    wrote_any = False
                    client_gone = False
                    upstream_err = False
                    chunk_rem = c_end - cur + 1
                    try:
                        while chunk_rem > 0 and cur <= req_end:
                            to_read = min(65536, chunk_rem, req_end - cur + 1)
                            try:
                                buf = resp.read(to_read)
                            except Exception:
                                upstream_err = True
                                break
                            if not buf:
                                break
                            if len(buf) > chunk_rem:
                                buf = buf[:chunk_rem]
                            wrote_any = True
                            # Populate sequential RAM head cache for first 1MB (ftyp/moov/sidx)
                            if head_buf is not None:
                                with head_lock:
                                    if cur == len(head_buf) and len(head_buf) < _HEAD_CACHE_MAX:
                                        need = _HEAD_CACHE_MAX - len(head_buf)
                                        head_buf.extend(buf[:need])
                            self.wfile.write(buf)
                            blen = len(buf)
                            cur += blen
                            chunk_rem -= blen
                            last_activity[0] = time.time()
                    except (BrokenPipeError, ConnectionResetError, OSError):
                        client_gone = True
                    finally:
                        rel(keep=(not client_gone and not upstream_err and wrote_any and chunk_rem == 0))
                    if client_gone:
                        break
                    if upstream_err or not wrote_any:
                        empty_retries += 1
                        if empty_retries <= 3:
                            time.sleep(0.18)
                            continue
                        break
                    empty_retries = 0
                    chunk_idx += 1
            except urllib.error.HTTPError as he:
                if not headers_sent:
                    self._send_empty(he.code)
            except _UpstreamFetchError:
                if not headers_sent:
                    self._send_empty(502)
            except (BrokenPipeError, ConnectionResetError, OSError):
                if not headers_sent:
                    self._send_empty(502)
            except Exception:
                if not headers_sent:
                    self._send_empty(502)

        def do_HEAD(self):
            self._proxy_stream(head_only=True)

        def do_GET(self):
            self._proxy_stream(head_only=False)

    class _FastThreadingHTTPServer(ThreadingHTTPServer):
        allow_reuse_address = True
        daemon_threads = True
        request_queue_size = 64

    srv = _FastThreadingHTTPServer(("127.0.0.1", port), ProxyHandler)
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


def _normalize_media_ct(ct: str, ext: str, is_audio: bool = False) -> str:
    base = (ct or "").split(";", 1)[0].strip().lower()
    if base and base != "application/octet-stream":
        return base
    if str(ext or "").lower() == "webm":
        return "audio/webm" if is_audio else "video/webm"
    return "audio/mp4" if is_audio else "video/mp4"


def _wrap_via_cors_proxy(
    stream_url: str,
    audio_url: str = None,
    ua: str = "Mozilla/5.0",
    v_len: int = 0,
    v_ct: str = "",
    a_len: int = 0,
    a_ct: str = "",
    v_ext: str = "mp4",
    a_ext: str = "m4a",
):
    v_ext_clean = "webm" if ("webm" in str(v_ct or "").lower() or str(v_ext or "").lower() == "webm") else "mp4"
    a_ext_clean = "webm" if ("webm" in str(a_ct or "").lower() or str(a_ext or "").lower() == "webm") else "m4a"
    v_ct_norm = _normalize_media_ct(v_ct, v_ext_clean, is_audio=False)
    a_ct_norm = _normalize_media_ct(a_ct, a_ext_clean, is_audio=True) if audio_url else ""

    for _attempt in range(2):
        port = _ensure_tv_proxy_port()
        if not port:
            continue
        try:
            payload = json.dumps({
                "v": stream_url,
                "a": audio_url or "",
                "ua": ua,
                "v_len": int(v_len or 0),
                "v_ct": v_ct_norm,
                "a_len": int(a_len or 0),
                "a_ct": a_ct_norm,
                "v_ext": v_ext_clean,
                "a_ext": a_ext_clean,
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
                    v_local = f"http://127.0.0.1:{port}/s/{tok}/v.{v_ext_clean}"
                    a_local = f"http://127.0.0.1:{port}/s/{tok}/a.{a_ext_clean}" if audio_url else None
                    return v_local, a_local
        except Exception:
            try:
                if TV_PROXY_META.exists():
                    TV_PROXY_META.unlink()
            except Exception:
                pass
    return stream_url, audio_url


def _pick_stream_candidates_from_info(info: dict, prefer_codec: str = "auto"):
    """Return prioritized multi-codec stream candidates (H.264 MP4 + WebM VP9/VP8+Opus + HLS).
    Allows instant E4 failover on Linux WebKitGTK systems missing GStreamer H.264/AAC plugins."""
    if not isinstance(info, dict):
        return []
    fmts = info.get("formats") or []
    http_fmts = [
        f for f in fmts
        if isinstance(f.get("url"), str) and f["url"].startswith("http")
        and f.get("protocol") not in ("mhtml", "storyboard")
    ]

    def is_h264(f):
        vc = str(f.get("vcodec") or "").lower()
        return ("avc1" in vc or "h264" in vc or "mp4v" in vc)

    def is_webm_v(f):
        vc = str(f.get("vcodec") or "").lower()
        return ("vp9" in vc or "vp09" in vc or "vp8" in vc)

    def is_av1(f):
        vc = str(f.get("vcodec") or "").lower()
        return "av01" in vc

    def fmt_ua(f):
        return ((f.get("http_headers") or {}).get("User-Agent")
                or (info.get("http_headers") or {}).get("User-Agent")
                or "Mozilla/5.0")

    dur_sec = float(info.get("duration") or 0)
    is_long_video = dur_sec > 300

    muxed_all = [
        f for f in http_fmts
        if f.get("vcodec") not in (None, "none")
        and f.get("acodec") not in (None, "none")
        and "m3u8" not in str(f.get("protocol") or "")
        and ".m3u8" not in f["url"]
        and not is_av1(f)
    ]
    vids_all = [
        f for f in http_fmts
        if f.get("vcodec") not in (None, "none")
        and f.get("acodec") in (None, "none")
        and "m3u8" not in str(f.get("protocol") or "")
        and ".m3u8" not in f["url"]
        and not is_av1(f)
    ]
    auds_all = [
        f for f in http_fmts
        if f.get("acodec") not in (None, "none")
        and f.get("vcodec") in (None, "none")
        and "m3u8" not in str(f.get("protocol") or "")
        and ".m3u8" not in f["url"]
    ]

    def pick_muxed(subset, codec_tag, ext_default):
        if not subset:
            return None
        subset.sort(key=lambda f: (
            0 if f.get("ext") == ext_default else 1,
            abs((f.get("height") or 360) - 360) if is_long_video else (0 if (f.get("height") or 0) <= 720 else 1),
            0 if is_long_video else -(f.get("height") or 0),
        ))
        best = subset[0]
        return {
            "mode": "muxed",
            "codec": codec_tag,
            "v_ext": "webm" if (codec_tag == "webm" or best.get("ext") == "webm") else "mp4",
            "a_ext": "",
            "stream_url": best["url"],
            "audio_url": None,
            "height": best.get("height") or 360,
            "ua": fmt_ua(best),
            "v_len": int(best.get("filesize") or best.get("filesize_approx") or 0),
            "a_len": 0,
        }

    def pick_dual(v_subset, a_subset, codec_tag, v_ext_def, a_ext_def):
        if not v_subset or not a_subset:
            return None
        def v_rank(f):
            h = int(f.get("height") or 0)
            h_pen = 0 if 300 <= h <= 480 else (1 if h <= 720 else 2)
            return (h_pen, abs(h - 360))
        def a_rank(f):
            br = float(f.get("abr") or f.get("tbr") or 128)
            return abs(br - 128.0)
        v_subset.sort(key=v_rank)
        a_subset.sort(key=a_rank)
        return {
            "mode": "dual",
            "codec": codec_tag,
            "v_ext": v_ext_def,
            "a_ext": a_ext_def,
            "stream_url": v_subset[0]["url"],
            "audio_url": a_subset[0]["url"],
            "height": v_subset[0].get("height") or 480,
            "ua": fmt_ua(v_subset[0]),
            "v_len": int(v_subset[0].get("filesize") or v_subset[0].get("filesize_approx") or 0),
            "a_len": int(a_subset[0].get("filesize") or a_subset[0].get("filesize_approx") or 0),
        }

    # H.264 / MP4 candidates
    h264_muxed = pick_muxed([f for f in muxed_all if is_h264(f)], "h264", "mp4")
    auds_aac = [f for f in auds_all if "mp4a" in str(f.get("acodec") or "").lower() or f.get("ext") == "m4a"]
    h264_dual = pick_dual([f for f in vids_all if is_h264(f)], auds_aac or auds_all, "h264", "mp4", "m4a")

    # WebM (VP9 / VP8 + Opus / Vorbis) candidates — native on Ubuntu/Mint without gstreamer1.0-libav!
    webm_muxed = pick_muxed([f for f in muxed_all if is_webm_v(f)], "webm", "webm")
    auds_webm = [
        f for f in auds_all
        if "opus" in str(f.get("acodec") or "").lower()
        or "vorbis" in str(f.get("acodec") or "").lower()
        or f.get("ext") == "webm"
    ]
    webm_dual = pick_dual([f for f in vids_all if is_webm_v(f)], auds_webm or auds_all, "webm", "webm", "webm")

    # Any other non-AV1 progressive fallback
    other_muxed = None
    if not h264_muxed and not webm_muxed and muxed_all:
        other_muxed = pick_muxed(list(muxed_all), "other", "mp4")

    # HLS (.m3u8) — absolute last resort (frequently fails CORS/hlsdemux on WebKitGTK)
    hls_cand = None
    hls = [
        f for f in http_fmts
        if f.get("vcodec") not in (None, "none")
        and ("m3u8" in str(f.get("protocol") or "") or ".m3u8" in f["url"])
    ]
    if hls:
        hls.sort(key=lambda f: (0 if is_h264(f) else 1, abs((f.get("height") or 480) - 480)))
        hls_cand = {
            "mode": "hls",
            "codec": "hls",
            "v_ext": "mp4",
            "a_ext": "",
            "stream_url": hls[0]["url"],
            "audio_url": None,
            "height": hls[0].get("height") or 480,
            "ua": fmt_ua(hls[0]),
        }

    if prefer_codec == "webm":
        ordered = [webm_muxed, webm_dual, h264_muxed, h264_dual, other_muxed, hls_cand]
    else:
        ordered = [h264_muxed, h264_dual, webm_muxed, webm_dual, other_muxed, hls_cand]

    candidates = [c for c in ordered if c is not None]

    if not candidates and isinstance(info.get("url"), str) and info["url"].startswith("http"):
        candidates.append({
            "mode": "muxed",
            "codec": "h264",
            "v_ext": "mp4",
            "a_ext": "",
            "stream_url": info["url"],
            "audio_url": None,
            "height": info.get("height") or 360,
            "ua": fmt_ua(info),
        })
    return candidates


def _pick_streams_from_info(info: dict, prefer_codec: str = "auto"):
    """Universal format picker supporting H.264 MP4 and WebM VP9/VP8+Opus."""
    cands = _pick_stream_candidates_from_info(info, prefer_codec=prefer_codec)
    return cands[0] if cands else None


def _load_yt_cache(vid: str, prefer_codec: str = "auto"):
    if not vid or not YT_STREAM_CACHE.exists():
        return None
    try:
        cache = json.loads(YT_STREAM_CACHE.read_text(encoding="utf-8"))
        key = f"{vid}:{prefer_codec or 'auto'}"
        item = cache.get(key)
        if item and int(item.get("v") or 0) >= 7 and (time.time() - float(item.get("ts") or 0)) < 1500:
            return item
    except Exception:
        pass
    return None


def _save_yt_cache(vid: str, data: dict, prefer_codec: str = "auto"):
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
        cache = {k: v for k, v in cache.items() if int(v.get("v") or 0) >= 7 and now - float(v.get("ts") or 0) < 1800}
        entry = dict(data)
        entry["v"] = 7
        entry["ts"] = now
        key = f"{vid}:{prefer_codec or 'auto'}"
        cache[key] = entry
        YT_STREAM_CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass


def _probe_stream_meta(url: str, ua: str = "Mozilla/5.0"):
    """Fast Range probe verifying BOTH head (bytes=0-1) AND 80% tail seekability (rejects 60s-capped 403 URLs).
    Returns (ok, total_len, content_type)."""
    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        req = urllib.request.Request(
            url,
            headers={"User-Agent": ua or "Mozilla/5.0", "Range": "bytes=0-1", "Accept-Encoding": "identity"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=7, context=ctx) as r:
            if r.status not in (200, 206):
                return False, 0, ""
            total = _extract_total_len(r.headers, url)
            ct = r.headers.get("Content-Type") or ""
        # Critical check for long videos (>2 MB): verify seeking deep into the file (80%) does NOT 403!
        if total > 2_000_000:
            tail_off = min(total - 2, max(1_500_000, int(total * 0.80)))
            req_tail = urllib.request.Request(
                url,
                headers={"User-Agent": ua or "Mozilla/5.0", "Range": f"bytes={tail_off}-{tail_off + 1}", "Accept-Encoding": "identity"},
                method="GET",
            )
            with urllib.request.urlopen(req_tail, timeout=7, context=ctx) as rt:
                if rt.status != 206:
                    return False, 0, ""
        return True, total, ct
    except Exception:
        return False, 0, ""


def _parse_innertube_mime(mime_type: str):
    """Parse Innertube mimeType like 'video/mp4; codecs="avc1.42001E, mp4a.40.2"' -> (ext, vcodec, acodec)."""
    mt = str(mime_type or "")
    base = mt.split(";", 1)[0].strip().lower()
    ext = "mp4"
    if "webm" in base:
        ext = "webm"
    elif "audio/mp4" in base:
        ext = "m4a"
    m_c = re.search(r'codecs="([^"]+)"', mt)
    codecs = [c.strip() for c in m_c.group(1).split(",")] if m_c else []
    vcodec, acodec = "none", "none"
    if base.startswith("video/"):
        if len(codecs) >= 2:
            vcodec, acodec = codecs[0], codecs[1]
        elif len(codecs) == 1:
            vcodec = codecs[0]
        else:
            vcodec = "avc1"
    elif base.startswith("audio/"):
        acodec = codecs[0] if codecs else "mp4a"
    return ext, vcodec, acodec


def _iter_innertube_infos(vid: str):
    """Yield YouTube Innertube player info dicts from full-length seekable clients
    (VISIONOS -> IOS with params=2AMB -> ANDROID with params=2AMB), avoiding the 60s-capped ANDROID_VR wall."""
    if not vid or len(vid) != 11:
        return
    clients = [
        {
            "ua": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
            "client_id": "101",
            "params": "",
            "client": {
                "clientName": "VISIONOS",
                "clientVersion": "1.02",
                "deviceMake": "Apple",
                "deviceModel": "RealityDevice14,1",
                "osName": "visionOS",
                "osVersion": "2.0",
                "hl": "vi",
                "gl": "VN",
            },
        },
        {
            "ua": "com.google.ios.youtube/21.03.2 (iPhone16,2; U; CPU iOS 18_7_2 like Mac OS X;)",
            "client_id": "5",
            "params": "2AMB",
            "client": {
                "clientName": "IOS",
                "clientVersion": "21.03.2",
                "deviceMake": "Apple",
                "deviceModel": "iPhone16,2",
                "osName": "iPhone",
                "osVersion": "18.7.2.22H124",
                "hl": "vi",
                "gl": "VN",
            },
        },
        {
            "ua": "com.google.android.youtube/20.10.38 (Linux; U; Android 15) gzip",
            "client_id": "3",
            "params": "2AMB",
            "client": {
                "clientName": "ANDROID",
                "clientVersion": "20.10.38",
                "osName": "Android",
                "osVersion": "15",
                "androidSdkVersion": 35,
                "hl": "vi",
                "gl": "VN",
            },
        },
    ]
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    endpoint = "https://youtubei.googleapis.com/youtubei/v1/player?prettyPrint=false"

    for cfg in clients:
        try:
            payload = {
                "context": {"client": cfg["client"]},
                "videoId": vid,
                "contentCheckOk": True,
                "racyCheckOk": True,
            }
            if cfg.get("params"):
                payload["params"] = cfg["params"]
            body = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(
                endpoint,
                data=body,
                headers={
                    "Content-Type": "application/json",
                    "User-Agent": cfg["ua"],
                    "X-YouTube-Client-Name": cfg["client_id"],
                    "X-YouTube-Client-Version": cfg["client"]["clientVersion"],
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8, context=ctx) as resp:
                data = json.loads(resp.read().decode("utf-8", "ignore"))
            status = ((data.get("playabilityStatus") or {}).get("status") or "").upper()
            if status != "OK":
                continue
            sdata = data.get("streamingData") or {}
            vdet = data.get("videoDetails") or {}
            norm_fmts = []
            for raw_f in (sdata.get("formats") or []) + (sdata.get("adaptiveFormats") or []):
                f_url = raw_f.get("url")
                if not isinstance(f_url, str) or not f_url.startswith("http"):
                    continue
                ext, vc, ac = _parse_innertube_mime(raw_f.get("mimeType") or "")
                if raw_f in (sdata.get("formats") or []) and ac == "none":
                    ac = "mp4a"
                norm_fmts.append({
                    "url": f_url,
                    "ext": ext,
                    "vcodec": vc,
                    "acodec": ac,
                    "height": int(raw_f.get("height") or 0),
                    "filesize": int(raw_f.get("contentLength") or 0),
                    "abr": float(raw_f.get("bitrate") or 0) / 1000.0 if raw_f.get("bitrate") else 128.0,
                    "tbr": float(raw_f.get("bitrate") or 0) / 1000.0 if raw_f.get("bitrate") else 0.0,
                    "protocol": "https",
                    "http_headers": {"User-Agent": cfg["ua"]},
                })
            hls_url = sdata.get("hlsManifestUrl")
            if isinstance(hls_url, str) and hls_url.startswith("http"):
                norm_fmts.append({
                    "url": hls_url,
                    "ext": "mp4",
                    "vcodec": "avc1",
                    "acodec": "mp4a",
                    "height": 480,
                    "protocol": "m3u8_native",
                    "http_headers": {"User-Agent": cfg["ua"]},
                })
            if not norm_fmts:
                continue
            yield {
                "title": vdet.get("title") or "YouTube Mini-TV",
                "uploader": vdet.get("author") or "",
                "duration": int(vdet.get("lengthSeconds") or 0),
                "formats": norm_fmts,
                "http_headers": {"User-Agent": cfg["ua"]},
            }
        except Exception:
            continue


def _detect_installed_browsers():
    """Detect locally installed browsers with profile directories for --cookies-from-browser fallback."""
    home = Path.home()
    checks = [
        ("chrome", [home / ".config" / "google-chrome", home / "Library" / "Application Support" / "Google" / "Chrome"]),
        ("chromium", [home / ".config" / "chromium"]),
        ("brave", [home / ".config" / "BraveSoftware" / "Brave-Browser"]),
        ("firefox", [home / ".mozilla" / "firefox", home / "snap" / "firefox" / "common" / ".mozilla" / "firefox"]),
        ("edge", [home / ".config" / "microsoft-edge"]),
    ]
    found = []
    for name, paths in checks:
        if any(p.is_dir() for p in paths):
            found.append(name)
    return found


def _is_player_extraction_error(err_text: str) -> bool:
    low = (err_text or "").lower()
    markers = (
        "player",
        "signature",
        "nsig",
        "js challenge",
        "requested format is not available",
        "unable to extract",
        "failed to extract",
        "403",
        "precondition check failed",
    )
    return any(m in low for m in markers)


def _friendly_yt_error(raw_err: str) -> str:
    low = (raw_err or "").lower()
    if not low:
        return "Không lấy được luồng video, bấm Thử lại nhé"
    if "private video" in low:
        return "Video này đang để chế độ riêng tư"
    if "video unavailable" in low or "this video is not available" in low:
        return "Video không khả dụng hoặc đã bị xóa"
    if "sign in to confirm" in low or "not a bot" in low:
        return "YouTube yêu cầu xác minh (mở Chrome đăng nhập YouTube rồi Thử lại)"
    if "age" in low and ("confirm" in low or "sign in" in low):
        return "Video giới hạn độ tuổi — cần đăng nhập YouTube trên trình duyệt"
    if "timeout" in low or "quá thời gian" in low:
        return "Quá thời gian kết nối YouTube (timeout)"
    if "player" in low or "signature" in low or "nsig" in low:
        return "YouTube vừa đổi player — bấm Thử lại để đồng bộ yt-dlp mới nhất"
    return raw_err[:140]


def _finalize_from_info(info: dict, vid: str, prefer_codec: str = "auto"):
    """Validate picked candidates with a 1-byte Range probe, cache, and wrap primary + alternate-codec fallbacks via local CORS proxy."""
    cands = _pick_stream_candidates_from_info(info, prefer_codec=prefer_codec)
    last_probe_err = ""
    verified = []
    seen_sig = set()

    for picked in cands:
        # Collect primary + up to 2 distinct fallbacks (prioritizing alternate codec e.g. WebM vs H.264)
        if len(verified) >= 3:
            break
        sig = (picked["mode"], picked.get("codec") or "")
        if sig in seen_sig:
            continue
        # Don't add HLS fallback if we already have at least one verified progressive/DASH stream
        if picked["mode"] == "hls" and verified:
            continue
        ua = picked.get("ua") or (info.get("http_headers") or {}).get("User-Agent") or "Mozilla/5.0"
        raw_v, raw_a = picked["stream_url"], picked["audio_url"]
        v_len, v_ct = int(picked.get("v_len") or 0), ""
        a_len, a_ct = int(picked.get("a_len") or 0), ""
        if picked["mode"] != "hls":
            ok_v, p_v_len, v_ct = _probe_stream_meta(raw_v, ua)
            if not ok_v:
                last_probe_err = "Luồng bị YouTube từ chối (403), đang thử cách khác"
                continue
            if p_v_len > 0:
                v_len = p_v_len
            if picked["mode"] == "dual" and raw_a:
                ok_a, p_a_len, a_ct = _probe_stream_meta(raw_a, ua)
                if not ok_a:
                    last_probe_err = "Luồng âm thanh bị YouTube từ chối (403), đang thử cách khác"
                    continue
                if p_a_len > 0:
                    a_len = p_a_len
        seen_sig.add(sig)
        verified.append({
            "mode": picked["mode"],
            "codec": picked.get("codec") or "h264",
            "v_ext": picked.get("v_ext") or "mp4",
            "a_ext": picked.get("a_ext") or "m4a",
            "raw_stream_url": raw_v,
            "raw_audio_url": raw_a,
            "height": picked["height"],
            "ua": ua,
            "v_len": v_len,
            "v_ct": v_ct,
            "a_len": a_len,
            "a_ct": a_ct,
        })
        # Once we have a primary and at least one alternate-codec fallback, stop probing extra candidates for speed
        if len(verified) >= 2 and verified[0]["codec"] != verified[-1]["codec"]:
            break

    if not verified:
        return None, last_probe_err

    title = str(info.get("title") or "YouTube Mini-TV")[:80]
    uploader = str(info.get("uploader") or info.get("channel") or "")[:40]
    duration = info.get("duration") or 0

    def _wrap_entry(ent):
        v_u, a_u = ent["raw_stream_url"], ent["raw_audio_url"]
        if ent["mode"] != "hls":
            v_u, a_u = _wrap_via_cors_proxy(
                v_u, a_u, ent["ua"],
                v_len=ent["v_len"], v_ct=ent["v_ct"],
                a_len=ent["a_len"], a_ct=ent["a_ct"],
                v_ext=ent["v_ext"], a_ext=ent["a_ext"],
            )
        return {
            "mode": ent["mode"],
            "codec": ent["codec"],
            "stream_url": v_u,
            "audio_url": a_u,
            "height": ent["height"],
        }

    primary = verified[0]
    _save_yt_cache(vid, {
        "title": title,
        "uploader": uploader,
        "duration": duration,
        "candidates": verified,
    }, prefer_codec=prefer_codec)

    wrapped_primary = _wrap_entry(primary)
    wrapped_fallbacks = [_wrap_entry(ent) for ent in verified[1:]]

    return {
        "ok": True,
        "title": title,
        "uploader": uploader,
        "duration": duration,
        "mode": wrapped_primary["mode"],
        "codec": wrapped_primary["codec"],
        "stream_url": wrapped_primary["stream_url"],
        "audio_url": wrapped_primary["audio_url"],
        "height": wrapped_primary["height"],
        "fallbacks": wrapped_fallbacks,
    }, ""


def _run_ytdlp_json(cmd: list, env: dict, timeout: int = 20):
    """Run yt-dlp -J and return (info_dict_or_None, err_str, missing_ytdlp_bool)."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=env)
        out = (r.stdout or "").strip()
        if out:
            for ln in reversed(out.splitlines()):
                ln = ln.strip()
                if ln.startswith("{") and ln.endswith("}"):
                    try:
                        return json.loads(ln), "", False
                    except Exception:
                        continue
        err_lines = [ln.strip() for ln in (r.stderr or "").splitlines() if ln.strip() and not ln.strip().startswith("WARNING")]
        last_err = err_lines[-1] if err_lines else (r.stderr or "").strip()
        if "No module named yt_dlp" in last_err or "FileNotFoundError" in last_err:
            return None, "missing_ytdlp", True
        return None, last_err, False
    except FileNotFoundError:
        return None, "missing_ytdlp", True
    except subprocess.TimeoutExpired:
        return None, "Quá thời gian kết nối YouTube (timeout)", False
    except Exception as e:
        return None, str(e), False


def resolve_youtube_stream(url: str, force_fresh: bool = False, prefer_codec: str = "auto", skip_innertube: bool = False):
    """Resolve verified ad-free stream with multi-codec (H.264 MP4 + WebM VP9/Opus) & multi-tier resilience:
    1. Live-probed 25m cache -> 2. Direct Innertube (ANDROID_VR/IOS, <1s)
    -> 3. yt-dlp modern client matrix -> 4. Auto-update yt-dlp on player failure -> 5. Detected browser cookies."""
    _, vid = extract_youtube_id(url)
    target_url = f"https://www.youtube.com/watch?v={vid}" if vid else url
    pref = prefer_codec if prefer_codec in ("auto", "h264", "webm") else "auto"

    if not force_fresh and not skip_innertube:
        cached = _load_yt_cache(vid, prefer_codec=pref)
        cands_cached = (cached or {}).get("candidates") or []
        if cached and cands_cached:
            first = cands_cached[0]
            ok_live = True
            if first.get("mode") != "hls":
                ok_live, _, _ = _probe_stream_meta(first.get("raw_stream_url") or "", first.get("ua") or "Mozilla/5.0")
            if ok_live:
                wrapped_list = []
                for ent in cands_cached:
                    v_u, a_u = ent["raw_stream_url"], ent.get("raw_audio_url")
                    if ent.get("mode") != "hls":
                        v_u, a_u = _wrap_via_cors_proxy(
                            v_u, a_u, ent.get("ua") or "Mozilla/5.0",
                            v_len=ent.get("v_len") or 0, v_ct=ent.get("v_ct") or "",
                            a_len=ent.get("a_len") or 0, a_ct=ent.get("a_ct") or "",
                            v_ext=ent.get("v_ext") or "mp4", a_ext=ent.get("a_ext") or "m4a",
                        )
                    wrapped_list.append({
                        "mode": ent.get("mode") or "muxed",
                        "codec": ent.get("codec") or "h264",
                        "stream_url": v_u,
                        "audio_url": a_u,
                        "height": ent.get("height") or 360,
                    })
                p0 = wrapped_list[0]
                return {
                    "ok": True,
                    "title": cached.get("title") or "YouTube Mini-TV",
                    "uploader": cached.get("uploader") or "",
                    "duration": cached.get("duration") or 0,
                    "mode": p0["mode"],
                    "codec": p0["codec"],
                    "stream_url": p0["stream_url"],
                    "audio_url": p0["audio_url"],
                    "height": p0["height"],
                    "fallbacks": wrapped_list[1:],
                }

    last_err = ""

    # Tier 1: Fast zero-dependency Innertube API (VISIONOS -> IOS+2AMB -> ANDROID+2AMB) with 80% tail seek verification!
    if vid and not skip_innertube:
        for it_info in _iter_innertube_infos(vid):
            res, p_err = _finalize_from_info(it_info, vid, prefer_codec=pref)
            if res:
                return res
            if p_err:
                last_err = p_err

    # Tier 2: yt-dlp with modern full-length player clients (avoids 60s-capped android_vr)
    base_cmd = ensure_ytdlp_cmd()
    yt_env = _build_ytdlp_env()
    fast_flags = ["--no-playlist", "--no-warnings", "--no-check-certificates", "--socket-timeout", "12", "--skip-download"]
    primary_attempts = [
        base_cmd + fast_flags + ["-J", target_url],
        base_cmd + fast_flags + ["--extractor-args", "youtube:player_client=visionos,tv", "-J", target_url],
        base_cmd + fast_flags + ["--extractor-args", "youtube:player_client=tv,web_safari", "-J", target_url],
        base_cmd + fast_flags + ["--extractor-args", "youtube:player_client=ios,mweb", "-J", target_url],
    ]

    saw_missing = False
    for cmd in primary_attempts:
        info, err, is_missing = _run_ytdlp_json(cmd, yt_env, timeout=20)
        if is_missing:
            saw_missing = True
            break
        if info:
            res, p_err = _finalize_from_info(info, vid, prefer_codec=pref)
            if res:
                return res
            if p_err:
                last_err = p_err
        elif err:
            last_err = err

    # Tier 3: Self-heal stale yt-dlp (e.g. outdated /usr/bin/yt-dlp or old local bin) when player extraction fails
    if saw_missing or _is_player_extraction_error(last_err):
        if _download_latest_ytdlp(min_interval_sec=0 if saw_missing else 1800):
            fresh_cmd = ensure_ytdlp_cmd()
            for retry_cmd in (
                fresh_cmd + fast_flags + ["-J", target_url],
                fresh_cmd + fast_flags + ["--extractor-args", "youtube:player_client=visionos,tv", "-J", target_url],
            ):
                info, err, is_missing = _run_ytdlp_json(retry_cmd, yt_env, timeout=20)
                if info:
                    res, p_err = _finalize_from_info(info, vid, prefer_codec=pref)
                    if res:
                        return res
                    if p_err:
                        last_err = p_err
                elif err:
                    last_err = err
            base_cmd = fresh_cmd
            saw_missing = False

    if saw_missing:
        return {"ok": False, "error": "missing_ytdlp", "install_hint": "sudo apt install yt-dlp"}

    # Tier 4: Detected installed browser cookies fallback (for age-restricted / bot-check videos)
    for browser in _detect_installed_browsers()[:2]:
        c_cmd = base_cmd + fast_flags + ["--cookies-from-browser", browser, "-J", target_url]
        info, err, _ = _run_ytdlp_json(c_cmd, yt_env, timeout=20)
        if info:
            res, p_err = _finalize_from_info(info, vid, prefer_codec=pref)
            if res:
                return res
            if p_err:
                last_err = p_err
        elif err:
            last_err = err

    return {"ok": False, "error": _friendly_yt_error(last_err)}


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "_tv_proxy":
        _run_tv_proxy_server(int(sys.argv[2]))
