"""Music playback control, MPRIS status reading, rhythm analysis & album art."""
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import time
import urllib.request
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "pocket-pet"

def _decode_c_octal_utf8(text: str) -> str:
    """Decode C-style octal UTF-8 escapes (e.g. pactl \303\232 -> Ú)."""
    if not text or "\\" not in text:
        return text
    def _repl(m):
        raw = bytes(int(o, 8) for o in re.findall(r"\\([0-7]{3})", m.group(0)))
        return raw.decode("utf-8", errors="replace")
    text = re.sub(r"(?:\\[0-7]{3})+", _repl, text)
    return text.replace('\\"', '"').replace("\\\\", "\\")


def analyze_track_rhythm(title="", artist="", genre=""):
    """Estimate BPM, energy, and Mochi dance style from track metadata & genre."""
    blob = f"{title} {artist} {genre}".lower()
    h = sum((idx + 1) * ord(ch) for idx, ch in enumerate(blob[:80])) if blob.strip() else 42

    rave_kw = ("edm", "house", "techno", "trance", "vinahouse", "remix", "nonstop", "dubstep",
               "dnb", "drum and bass", "hardstyle", "electro", "club", "hyperpop", "nightcore", "phonk")
    headbang_kw = ("rap", "hip hop", "hip-hop", "trap", "drill", "rock", "metal", "punk",
                   "grunge", "alt rock", "boom bap", "cypher", "freestyle", "banger")
    chill_kw = ("lofi", "lo-fi", "chill", "ballad", "acoustic", "piano", "jazz", "ambient",
                "rain", "sleep", "study", "slow", "soft", "r&b", "soul", "bossa", "folk",
                "mưa", "buồn", "đêm", "thư giãn", "nhẹ nhàng", "lullaby")
    bounce_kw = ("pop", "k-pop", "kpop", "v-pop", "vpop", "j-pop", "city pop", "funk",
                 "disco", "dance", "synth", "indie", "groovy", "summer", "vibe", "upbeat")

    if any(k in blob for k in rave_kw):
        style = "rave"
        bpm = 128 + (h % 23)        # 128-150 BPM
        energy = 0.92
    elif any(k in blob for k in headbang_kw):
        style = "headbang"
        bpm = 88 + (h % 26)         # 88-113 BPM (or double-time feel)
        energy = 0.78
    elif any(k in blob for k in chill_kw):
        style = "chill"
        bpm = 72 + (h % 21)         # 72-92 BPM
        energy = 0.42
    elif any(k in blob for k in bounce_kw):
        style = "bounce"
        bpm = 104 + (h % 21)        # 104-124 BPM
        energy = 0.72
    else:
        # Deterministic tasteful spread across chill / bounce / headbang
        bucket = h % 3
        if bucket == 0:
            style, bpm, energy = "chill", 78 + (h % 14), 0.48
        elif bucket == 1:
            style, bpm, energy = "bounce", 106 + (h % 18), 0.70
        else:
            style, bpm, energy = "headbang", 92 + (h % 18), 0.76
    return {"bpm": int(bpm), "dance_style": style, "energy": round(energy, 2)}


def _resolve_art_url(raw_url):
    u = (raw_url or "").strip()
    if not u:
        return ""
    if u.startswith("file://"):
        try:
            p = Path(urllib.parse.unquote(u[7:]))
            if p.is_file() and p.stat().st_size <= 380_000:
                ext = p.suffix.lower().lstrip(".")
                mime = "image/png" if ext == "png" else ("image/webp" if ext == "webp" else "image/jpeg")
                b64 = base64.b64encode(p.read_bytes()).decode("ascii")
                return f"data:{mime};base64,{b64}"
        except Exception:
            return ""
    if u.startswith("https://") or u.startswith("http://"):
        # Cache remote thumbnail as data URI in /tmp so WebView canvas can sample pixels with zero CORS errors!
        try:
            cache_dir = Path("/tmp/pocket_pet_art_cache")
            cache_dir.mkdir(parents=True, exist_ok=True)
            key = hashlib.md5(u.encode("utf-8")).hexdigest()[:16]
            cfile = cache_dir / f"{key}.txt"
            if cfile.is_file():
                cached = cfile.read_text(encoding="utf-8")
                if cached.startswith("data:image/"):
                    return cached
            req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=0.65) as resp:
                data = resp.read(280_000)
                ctype = (resp.headers.get("Content-Type") or "image/jpeg").split(";")[0].strip().lower()
                if data and ctype.startswith("image/"):
                    uri = f"data:{ctype};base64,{base64.b64encode(data).decode('ascii')}"
                    try:
                        cfile.write_text(uri, encoding="utf-8")
                    except Exception:
                        pass
                    return uri
        except Exception:
            pass
        return u[:512]
    return ""


def _enrich_music_payload(playing, paused, player, title, artist, genre="", position=0.0, length=0.0, art_url=""):
    rhythm = analyze_track_rhythm(title, artist, genre)
    return {
        "playing": bool(playing),
        "paused": bool(paused),
        "player": (player or "")[:24],
        "title": (title or "")[:48],
        "artist": (artist or "")[:36],
        "genre": (genre or "")[:24],
        "position": max(0, int(round(position or 0))),
        "length": max(0, int(round(length or 0))),
        "art_url": _resolve_art_url(art_url),
        "bpm": rhythm["bpm"],
        "dance_style": rhythm["dance_style"],
        "energy": rhythm["energy"],
    }


def control_music_playback(action):
    """Send PlayPause, Next, or Previous command to active desktop player via playerctl or busctl MPRIS2."""
    act = (action or "").strip().lower()
    pctl_map = {
        "play-pause": "play-pause", "playpause": "play-pause", "toggle": "play-pause",
        "next": "next",
        "previous": "previous", "prev": "previous",
    }
    dbus_map = {
        "play-pause": "PlayPause", "playpause": "PlayPause", "toggle": "PlayPause",
        "next": "Next",
        "previous": "Previous", "prev": "Previous",
    }
    p_cmd = pctl_map.get(act)
    d_cmd = dbus_map.get(act)
    if not p_cmd:
        return False

    if shutil.which("playerctl"):
        try:
            subprocess.run(["playerctl", p_cmd], stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=0.6)
            return True
        except Exception:
            pass

    if shutil.which("busctl"):
        try:
            lst = subprocess.check_output(
                ["busctl", "--user", "--no-legend", "--no-pager", "list"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.4
            )
            services = [
                line.split(None, 1)[0]
                for line in lst.splitlines()
                if line.strip() and line.split(None, 1)[0].startswith("org.mpris.MediaPlayer2.")
            ]
            # Prefer a currently Playing service, else first available MPRIS service
            target = None
            for svc in services[:6]:
                try:
                    st = subprocess.check_output(
                        ["busctl", "--user", "get-property", svc, "/org/mpris/MediaPlayer2",
                         "org.mpris.MediaPlayer2.Player", "PlaybackStatus"],
                        stderr=subprocess.DEVNULL, text=True, timeout=0.25
                    )
                    if '"Playing"' in st:
                        target = svc
                        break
                    if target is None:
                        target = svc
                except Exception:
                    continue
            if target:
                subprocess.run(
                    ["busctl", "--user", "call", target, "/org/mpris/MediaPlayer2",
                     "org.mpris.MediaPlayer2.Player", d_cmd],
                    stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=0.6
                )
                return True
        except Exception:
            pass
    return False


def read_music_status():
    """Detect active desktop music/audio playback on Ubuntu/Linux via MPRIS (playerctl/busctl) or PipeWire/PulseAudio (pactl)."""
    idle = _enrich_music_payload(False, False, "", "", "")
    paused_fallback = None

    # 1. Fast path: playerctl (if installed)
    if shutil.which("playerctl"):
        try:
            out = subprocess.check_output(
                ["playerctl", "-a", "metadata", "--format",
                 "{{status}}\t{{playerName}}\t{{title}}\t{{artist}}\t{{xesam:genre}}\t{{position}}\t{{mpris:length}}\t{{mpris:artUrl}}"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.38
            )
            for line in out.splitlines():
                cols = line.split("\t")
                st = cols[0].strip().lower() if cols else ""
                if st not in ("playing", "paused"):
                    continue
                player = cols[1].strip() if len(cols) > 1 else ""
                title = cols[2].strip() if len(cols) > 2 else ""
                artist = cols[3].strip() if len(cols) > 3 else ""
                genre = cols[4].strip() if len(cols) > 4 else ""
                try:
                    pos_s = float(cols[5].strip()) / 1_000_000.0 if len(cols) > 5 and cols[5].strip() else 0.0
                except Exception:
                    pos_s = 0.0
                try:
                    len_s = float(cols[6].strip()) / 1_000_000.0 if len(cols) > 6 and cols[6].strip() else 0.0
                except Exception:
                    len_s = 0.0
                if "pocket pet" in title.lower() or "pocket-pet" in player.lower():
                    continue
                art_url = cols[7].strip() if len(cols) > 7 else ""
                if st == "playing":
                    return _enrich_music_payload(True, False, player, title, artist, genre, pos_s, len_s, art_url)
                elif paused_fallback is None and title:
                    paused_fallback = _enrich_music_payload(False, True, player, title, artist, genre, pos_s, len_s, art_url)
        except Exception:
            pass

    # 2. Built-in Ubuntu systemd D-Bus MPRIS2 via busctl (zero extra deps)
    if shutil.which("busctl"):
        try:
            lst = subprocess.check_output(
                ["busctl", "--user", "--no-legend", "--no-pager", "list"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.35
            )
            services = []
            for line in lst.splitlines():
                name = line.split(None, 1)[0] if line.strip() else ""
                if name.startswith("org.mpris.MediaPlayer2."):
                    services.append(name)
            for svc in services[:5]:
                try:
                    st = subprocess.check_output(
                        ["busctl", "--user", "get-property", svc, "/org/mpris/MediaPlayer2",
                         "org.mpris.MediaPlayer2.Player", "PlaybackStatus"],
                        stderr=subprocess.DEVNULL, text=True, timeout=0.25
                    )
                    is_playing = '"Playing"' in st
                    is_paused = '"Paused"' in st
                    if not (is_playing or is_paused):
                        continue
                    parts = svc.split(".")
                    player = (parts[3] if len(parts) > 3 else "music")[:24]
                    title, artist, genre, art_url = "", "", "", ""
                    pos_s, len_s = 0.0, 0.0
                    try:
                        meta = subprocess.check_output(
                            ["busctl", "--user", "get-property", svc, "/org/mpris/MediaPlayer2",
                             "org.mpris.MediaPlayer2.Player", "Metadata"],
                            stderr=subprocess.DEVNULL, text=True, timeout=0.25
                        )
                        m_title = re.search(r'"xesam:title"\s+s\s+"((?:\\.|[^"])*)"', meta)
                        if m_title:
                            title = _decode_c_octal_utf8(m_title.group(1)).strip()[:48]
                        m_art = re.search(r'"xesam:artist"\s+as\s+\d+\s+"((?:\\.|[^"])*)"', meta)
                        if m_art:
                            artist = _decode_c_octal_utf8(m_art.group(1)).strip()[:36]
                        m_gen = re.search(r'"xesam:genre"\s+as\s+\d+\s+"((?:\\.|[^"])*)"', meta)
                        if m_gen:
                            genre = _decode_c_octal_utf8(m_gen.group(1)).strip()[:24]
                        m_len = re.search(r'"mpris:length"\s+[xt]\s+(\d+)', meta)
                        if m_len:
                            len_s = float(m_len.group(1)) / 1_000_000.0
                        m_art_u = re.search(r'"mpris:artUrl"\s+s\s+"((?:\\.|[^"])*)"', meta)
                        if m_art_u:
                            art_url = _decode_c_octal_utf8(m_art_u.group(1)).strip()
                    except Exception:
                        pass
                    try:
                        pos_out = subprocess.check_output(
                            ["busctl", "--user", "get-property", svc, "/org/mpris/MediaPlayer2",
                             "org.mpris.MediaPlayer2.Player", "Position"],
                            stderr=subprocess.DEVNULL, text=True, timeout=0.2
                        )
                        m_pos = re.search(r'[xt]\s+(\d+)', pos_out)
                        if m_pos:
                            pos_s = float(m_pos.group(1)) / 1_000_000.0
                    except Exception:
                        pass
                    if "pocket pet" in title.lower() or "pocket pet" in player.lower():
                        continue
                    if is_playing:
                        return _enrich_music_payload(True, False, player, title, artist, genre, pos_s, len_s, art_url)
                    elif paused_fallback is None and title:
                        paused_fallback = _enrich_music_payload(False, True, player, title, artist, genre, pos_s, len_s, art_url)
                except Exception:
                    continue
        except Exception:
            pass

    # 3. Fallback: PipeWire / PulseAudio active uncorked sink-inputs via pactl
    if shutil.which("pactl"):
        try:
            out = subprocess.check_output(
                ["pactl", "list", "sink-inputs"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.35
            )
            ignore_apps = {"paplay", "aplay", "pw-cat", "canberra-gtk-play", "speech-dispatcher", "webkitwebprocess"}
            for block in out.split("Sink Input #")[1:]:
                if "Corked: no" not in block or "Mute: yes" in block:
                    continue
                m_app = re.search(r'application\.name\s*=\s*"((?:\\.|[^"])+)"', block)
                m_bin = re.search(r'application\.process\.binary\s*=\s*"((?:\\.|[^"])+)"', block)
                m_med = re.search(r'media\.name\s*=\s*"((?:\\.|[^"])+)"', block)
                bin_name = (_decode_c_octal_utf8(m_bin.group(1)).strip().lower() if m_bin else "")
                app_name = (_decode_c_octal_utf8(m_app.group(1)).strip() if m_app else "")
                media_name = (_decode_c_octal_utf8(m_med.group(1)).strip() if m_med else "")
                app_low = app_name.lower()
                med_low = media_name.lower()
                if (
                    bin_name in ignore_apps
                    or app_low in ignore_apps
                    or app_low.startswith("alsa")
                    or med_low == "alsa playback"
                    or "pocket pet" in med_low
                    or "pocket pet" in app_low
                ):
                    continue
                if med_low in ("playback", "audio stream", "output"):
                    media_name = ""
                return _enrich_music_payload(True, False, app_name or bin_name or "audio", media_name, "")
        except Exception:
            pass

    return paused_fallback if paused_fallback else idle

