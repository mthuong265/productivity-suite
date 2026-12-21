"""Music playback control, MPRIS status reading, rhythm analysis & album art."""
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "pocket-pet"
LAST_PLAYER_FILE = Path("/tmp/pocket_pet_last_player.json")

# Dedicated music apps get priority over generic browser tabs when multiple MPRIS players exist.
DEDICATED_PLAYERS = (
    "spotify", "spotifyd", "ncspot",
    "youtube-music", "youtubemusic", "pear-desktop", "ytmdesktop", "yt-music",
    "rhythmbox", "vlc", "audacious", "strawberry", "clementine", "mpv",
    "lollypop", "amberol", "elisa", "g4music", "cmus", "deadbeef",
    "cider", "tidal", "apple-music", "nuclear", "feishin", "sonixd",
)
IGNORED_PLAYERS = (
    "pocket pet", "pocket-pet", "webkitwebprocess", "speech-dispatcher",
)


def _decode_c_octal_utf8(text: str) -> str:
    """Decode C-style octal UTF-8 escapes (e.g. pactl \\303\\232 -> Ú)."""
    if not text or "\\" not in text:
        return text

    def _repl(m):
        raw = bytes(int(o, 8) for o in re.findall(r"\\([0-7]{3})", m.group(0)))
        return raw.decode("utf-8", errors="replace")

    text = re.sub(r"(?:\\[0-7]{3})+", _repl, text)
    return text.replace('\\"', '"').replace("\\\\", "\\")


def _is_ignored_player(player_or_id: str, title: str = "") -> bool:
    p = (player_or_id or "").lower()
    t = (title or "").lower()
    if any(k in p for k in IGNORED_PLAYERS):
        return True
    if "pocket pet" in t:
        return True
    return False


def _is_dedicated_player(player_or_id: str) -> bool:
    low = (player_or_id or "").lower()
    return any(k in low for k in DEDICATED_PLAYERS)


def _norm_mpris_key(name: str) -> str:
    s = (name or "").strip()
    if s.startswith("org.mpris.MediaPlayer2."):
        return s[len("org.mpris.MediaPlayer2."):]
    return s


def _save_last_player(mpris_id: str, player_name: str = ""):
    mid = (mpris_id or "").strip()
    if not mid:
        return
    try:
        payload = {
            "mpris_id": mid,
            "key": _norm_mpris_key(mid),
            "player": (player_name or "").strip(),
            "ts": time.time(),
        }
        LAST_PLAYER_FILE.write_text(json.dumps(payload), encoding="utf-8")
    except Exception:
        pass


def _load_last_player() -> str:
    try:
        if not LAST_PLAYER_FILE.is_file():
            return ""
        data = json.loads(LAST_PLAYER_FILE.read_text(encoding="utf-8"))
        ts = float(data.get("ts") or 0)
        if time.time() - ts > 12 * 3600:
            return ""
        return str(data.get("key") or data.get("mpris_id") or "").strip()
    except Exception:
        return ""


def _mpris_match(candidate: str, target: str) -> bool:
    if not candidate or not target:
        return False
    c = _norm_mpris_key(candidate).lower()
    t = _norm_mpris_key(target).lower()
    if c == t:
        return True
    # Match base player name when instance suffix changed (e.g. spotify vs spotify.instance123)
    c_base = c.split(".", 1)[0]
    t_base = t.split(".", 1)[0]
    if c_base == t_base and c_base and c_base not in ("chromium", "chrome", "firefox", "brave", "edge"):
        return True
    return False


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
        bpm = 88 + (h % 26)         # 88-113 BPM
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
            with urllib.request.urlopen(req, timeout=0.55) as resp:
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


def _enrich_music_payload(playing, paused, player, title, artist, genre="", position=0.0, length=0.0, art_url="", mpris_id=""):
    rhythm = analyze_track_rhythm(title, artist, genre)
    return {
        "playing": bool(playing),
        "paused": bool(paused),
        "player": (player or "")[:24],
        "mpris_id": (mpris_id or "")[:120],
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


def _score_candidate(cand: dict, last_key: str) -> tuple:
    """Higher tuple wins: Playing > Paused, last_player match, dedicated music app, has title."""
    is_playing = 1 if cand.get("playing") else 0
    is_last = 1 if (last_key and _mpris_match(cand.get("mpris_id", ""), last_key)) else 0
    is_ded = 1 if _is_dedicated_player(cand.get("mpris_id") or cand.get("player", "")) else 0
    has_title = 1 if cand.get("title") else 0
    # When playing: dedicated > last > has_title; when paused: last > dedicated > has_title
    if is_playing:
        return (2, is_ded, is_last, has_title)
    return (1, is_last, is_ded, has_title)


def _list_busctl_mpris_services() -> list:
    if not shutil.which("busctl"):
        return []
    try:
        lst = subprocess.check_output(
            ["busctl", "--user", "--no-legend", "--no-pager", "list"],
            stderr=subprocess.DEVNULL, text=True, timeout=0.32
        )
        svcs = []
        for line in lst.splitlines():
            if not line.strip():
                continue
            name = line.split(None, 1)[0]
            if name.startswith("org.mpris.MediaPlayer2.") and not _is_ignored_player(name):
                svcs.append(name)
        return svcs
    except Exception:
        return []


def _read_busctl_player_props(svc: str):
    """Read PlaybackStatus, Metadata, Position in ONE busctl GetAll call (fast)."""
    parts = svc.split(".")
    player = (parts[3] if len(parts) > 3 else "music")[:24]

    # Fast single-call JSON path (systemd >= 245, Ubuntu 24.04 built-in)
    try:
        raw = subprocess.check_output(
            ["busctl", "--user", "--json=short", "call", svc, "/org/mpris/MediaPlayer2",
             "org.freedesktop.DBus.Properties", "GetAll", "s", "org.mpris.MediaPlayer2.Player"],
            stderr=subprocess.DEVNULL, text=True, timeout=0.25
        )
        obj = json.loads(raw)
        data_arr = obj.get("data") or []
        props = data_arr[0] if data_arr and isinstance(data_arr[0], dict) else {}
        st_val = str((props.get("PlaybackStatus") or {}).get("data") or "").strip().lower()
        if st_val not in ("playing", "paused"):
            return None
        meta = (props.get("Metadata") or {}).get("data") or {}
        if not isinstance(meta, dict):
            meta = {}
        title = str((meta.get("xesam:title") or {}).get("data") or "").strip()[:48]
        artist_d = (meta.get("xesam:artist") or {}).get("data")
        if isinstance(artist_d, list):
            artist = ", ".join(str(x).strip() for x in artist_d if x).strip()[:36]
        else:
            artist = str(artist_d or "").strip()[:36]
        genre_d = (meta.get("xesam:genre") or {}).get("data")
        if isinstance(genre_d, list):
            genre = ", ".join(str(x).strip() for x in genre_d if x).strip()[:24]
        else:
            genre = str(genre_d or "").strip()[:24]
        art_url = str((meta.get("mpris:artUrl") or {}).get("data") or "").strip()
        try:
            len_s = float((meta.get("mpris:length") or {}).get("data") or 0) / 1_000_000.0
        except Exception:
            len_s = 0.0
        try:
            pos_s = float((props.get("Position") or {}).get("data") or 0) / 1_000_000.0
        except Exception:
            pos_s = 0.0
        if _is_ignored_player(player, title):
            return None
        return {
            "playing": st_val == "playing",
            "paused": st_val == "paused",
            "player": player,
            "mpris_id": svc,
            "title": title,
            "artist": artist,
            "genre": genre,
            "position": pos_s,
            "length": len_s,
            "art_url": art_url,
        }
    except Exception:
        pass

    # Fallback: classic get-property calls
    try:
        st = subprocess.check_output(
            ["busctl", "--user", "get-property", svc, "/org/mpris/MediaPlayer2",
             "org.mpris.MediaPlayer2.Player", "PlaybackStatus"],
            stderr=subprocess.DEVNULL, text=True, timeout=0.22
        )
        is_playing = '"Playing"' in st
        is_paused = '"Paused"' in st
        if not (is_playing or is_paused):
            return None
        title, artist, genre, art_url = "", "", "", ""
        pos_s, len_s = 0.0, 0.0
        try:
            meta = subprocess.check_output(
                ["busctl", "--user", "get-property", svc, "/org/mpris/MediaPlayer2",
                 "org.mpris.MediaPlayer2.Player", "Metadata"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.22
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
                stderr=subprocess.DEVNULL, text=True, timeout=0.18
            )
            m_pos = re.search(r'[xt]\s+(\d+)', pos_out)
            if m_pos:
                pos_s = float(m_pos.group(1)) / 1_000_000.0
        except Exception:
            pass
        if _is_ignored_player(player, title):
            return None
        return {
            "playing": is_playing,
            "paused": is_paused,
            "player": player,
            "mpris_id": svc,
            "title": title,
            "artist": artist,
            "genre": genre,
            "position": pos_s,
            "length": len_s,
            "art_url": art_url,
        }
    except Exception:
        return None


def control_music_playback(action, target_player=""):
    """Send targeted PlayPause, Play, Pause, Next, or Previous command to the exact MPRIS2 player."""
    act = (action or "").strip().lower()
    pctl_map = {
        "play-pause": "play-pause", "playpause": "play-pause", "toggle": "play-pause",
        "play": "play",
        "pause": "pause",
        "next": "next",
        "previous": "previous", "prev": "previous",
    }
    dbus_map = {
        "play-pause": "PlayPause", "playpause": "PlayPause", "toggle": "PlayPause",
        "play": "Play",
        "pause": "Pause",
        "next": "Next",
        "previous": "Previous", "prev": "Previous",
    }
    p_cmd = pctl_map.get(act)
    d_cmd = dbus_map.get(act)
    if not p_cmd:
        return False

    target_key = _norm_mpris_key(target_player)
    last_key = _load_last_player()

    # 1. Targeted playerctl path (preferred when installed)
    if shutil.which("playerctl"):
        try:
            # Query all instances + statuses in one fast call
            out = subprocess.check_output(
                ["playerctl", "-a", "metadata", "--format", "{{playerInstance}}\t{{status}}"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.35
            )
            instances = []
            for line in out.splitlines():
                cols = line.split("\t")
                inst = cols[0].strip() if cols else ""
                st = cols[1].strip().lower() if len(cols) > 1 else ""
                if inst and not _is_ignored_player(inst):
                    instances.append((inst, st))

            if not instances:
                lst_out = subprocess.check_output(
                    ["playerctl", "-l"], stderr=subprocess.DEVNULL, text=True, timeout=0.25
                )
                instances = [
                    (ln.strip(), "")
                    for ln in lst_out.splitlines()
                    if ln.strip() and not _is_ignored_player(ln.strip())
                ]

            chosen = None
            chosen_st = ""
            # Priority 1: explicit target_player
            if target_key:
                for inst, st in instances:
                    if _mpris_match(inst, target_key):
                        chosen, chosen_st = inst, st
                        break
            # Priority 2: currently Playing (dedicated app first)
            if not chosen:
                playing_list = [(inst, st) for inst, st in instances if st == "playing"]
                if playing_list:
                    playing_list.sort(key=lambda x: (1 if _is_dedicated_player(x[0]) else 0, 1 if _mpris_match(x[0], last_key) else 0), reverse=True)
                    chosen, chosen_st = playing_list[0]
            # Priority 3: last active player (so Pause -> Play targets the same app!)
            if not chosen and last_key:
                for inst, st in instances:
                    if _mpris_match(inst, last_key):
                        chosen, chosen_st = inst, st
                        break
            # Priority 4: dedicated music app, else first available
            if not chosen and instances:
                instances.sort(key=lambda x: (1 if _is_dedicated_player(x[0]) else 0, 1 if x[1] == "paused" else 0), reverse=True)
                chosen, chosen_st = instances[0]

            if chosen:
                cmd_to_run = p_cmd
                # Explicit Play/Pause is often more reliable than PlayPause on Chromium/Electron MPRIS wrappers
                if p_cmd == "play-pause" and chosen_st in ("playing", "paused"):
                    cmd_to_run = "pause" if chosen_st == "playing" else "play"
                proc = subprocess.run(
                    ["playerctl", "-p", chosen, cmd_to_run],
                    stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=0.55
                )
                if proc.returncode != 0 and cmd_to_run != p_cmd:
                    proc = subprocess.run(
                        ["playerctl", "-p", chosen, p_cmd],
                        stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=0.55
                    )
                if proc.returncode == 0:
                    _save_last_player(chosen, chosen.split(".", 1)[0])
                    return True
        except Exception:
            pass

    # 2. Targeted D-Bus MPRIS2 via busctl (zero extra deps)
    services = _list_busctl_mpris_services()
    if services:
        try:
            # Sort so target_player, last_player, and dedicated music apps are inspected first
            services.sort(
                key=lambda s: (
                    1 if (target_key and _mpris_match(s, target_key)) else 0,
                    1 if (last_key and _mpris_match(s, last_key)) else 0,
                    1 if _is_dedicated_player(s) else 0,
                ),
                reverse=True,
            )
            chosen_svc = None
            chosen_st = ""

            # If explicit target is present, check its status directly
            if target_key and _mpris_match(services[0], target_key):
                chosen_svc = services[0]
                try:
                    st_out = subprocess.check_output(
                        ["busctl", "--user", "get-property", chosen_svc, "/org/mpris/MediaPlayer2",
                         "org.mpris.MediaPlayer2.Player", "PlaybackStatus"],
                        stderr=subprocess.DEVNULL, text=True, timeout=0.22
                    )
                    if '"Playing"' in st_out:
                        chosen_st = "playing"
                    elif '"Paused"' in st_out:
                        chosen_st = "paused"
                except Exception:
                    pass
            else:
                # Inspect up to 8 services to prefer currently Playing, else last_player/dedicated
                for svc in services[:8]:
                    try:
                        st_out = subprocess.check_output(
                            ["busctl", "--user", "get-property", svc, "/org/mpris/MediaPlayer2",
                             "org.mpris.MediaPlayer2.Player", "PlaybackStatus"],
                            stderr=subprocess.DEVNULL, text=True, timeout=0.2
                        )
                        if '"Playing"' in st_out:
                            chosen_svc, chosen_st = svc, "playing"
                            break
                        if chosen_svc is None and '"Paused"' in st_out:
                            chosen_svc, chosen_st = svc, "paused"
                    except Exception:
                        continue
                if chosen_svc is None:
                    chosen_svc = services[0]

            if chosen_svc:
                method = d_cmd
                if d_cmd == "PlayPause" and chosen_st in ("playing", "paused"):
                    method = "Pause" if chosen_st == "playing" else "Play"
                proc = subprocess.run(
                    ["busctl", "--user", "call", chosen_svc, "/org/mpris/MediaPlayer2",
                     "org.mpris.MediaPlayer2.Player", method],
                    stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=0.55
                )
                if proc.returncode != 0 and method != d_cmd:
                    proc = subprocess.run(
                        ["busctl", "--user", "call", chosen_svc, "/org/mpris/MediaPlayer2",
                         "org.mpris.MediaPlayer2.Player", d_cmd],
                        stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=0.55
                    )
                if proc.returncode == 0:
                    parts = chosen_svc.split(".")
                    _save_last_player(chosen_svc, parts[3] if len(parts) > 3 else "music")
                    return True
        except Exception:
            pass
    return False


def read_music_status():
    """Detect active desktop music/audio playback on Ubuntu/Linux via MPRIS (playerctl/busctl) or PipeWire/PulseAudio (pactl)."""
    idle = _enrich_music_payload(False, False, "", "", "")
    last_key = _load_last_player()
    candidates = []

    # 1. Fast path: playerctl (single subprocess call for all players!)
    if shutil.which("playerctl"):
        try:
            out = subprocess.check_output(
                ["playerctl", "-a", "metadata", "--format",
                 "{{status}}\t{{playerName}}\t{{playerInstance}}\t{{title}}\t{{artist}}\t{{xesam:genre}}\t{{position}}\t{{mpris:length}}\t{{mpris:artUrl}}"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.35
            )
            for line in out.splitlines():
                cols = line.split("\t")
                st = cols[0].strip().lower() if cols else ""
                if st not in ("playing", "paused"):
                    continue
                player = cols[1].strip() if len(cols) > 1 else ""
                mpris_id = cols[2].strip() if len(cols) > 2 else player
                title = cols[3].strip() if len(cols) > 3 else ""
                artist = cols[4].strip() if len(cols) > 4 else ""
                genre = cols[5].strip() if len(cols) > 5 else ""
                try:
                    pos_s = float(cols[6].strip()) / 1_000_000.0 if len(cols) > 6 and cols[6].strip() else 0.0
                except Exception:
                    pos_s = 0.0
                try:
                    len_s = float(cols[7].strip()) / 1_000_000.0 if len(cols) > 7 and cols[7].strip() else 0.0
                except Exception:
                    len_s = 0.0
                art_url = cols[8].strip() if len(cols) > 8 else ""
                if _is_ignored_player(mpris_id or player, title):
                    continue
                if st == "paused" and not title:
                    continue
                candidates.append({
                    "playing": st == "playing",
                    "paused": st == "paused",
                    "player": player,
                    "mpris_id": mpris_id,
                    "title": title,
                    "artist": artist,
                    "genre": genre,
                    "position": pos_s,
                    "length": len_s,
                    "art_url": art_url,
                })
        except Exception:
            pass

    # 2. Built-in Ubuntu systemd D-Bus MPRIS2 via busctl (only if playerctl wasn't available or returned nothing)
    if not candidates and shutil.which("busctl"):
        services = _list_busctl_mpris_services()
        services.sort(
            key=lambda s: (
                1 if (last_key and _mpris_match(s, last_key)) else 0,
                1 if _is_dedicated_player(s) else 0,
            ),
            reverse=True,
        )
        for svc in services[:6]:
            cand = _read_busctl_player_props(svc)
            if not cand:
                continue
            if cand["paused"] and not cand["title"]:
                continue
            candidates.append(cand)

    if candidates:
        candidates.sort(key=lambda c: _score_candidate(c, last_key), reverse=True)
        best = candidates[0]
        if best["playing"] and best.get("mpris_id"):
            _save_last_player(best["mpris_id"], best.get("player", ""))
        return _enrich_music_payload(
            best["playing"], best["paused"], best["player"],
            best["title"], best["artist"], best["genre"],
            best["position"], best["length"], best["art_url"],
            mpris_id=best.get("mpris_id", ""),
        )

    # 3. Fallback: PipeWire / PulseAudio active uncorked sink-inputs via pactl (only when no MPRIS player matched)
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

    return idle
