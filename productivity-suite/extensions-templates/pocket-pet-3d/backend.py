#!/usr/bin/env python3
"""Backend for Pocket Pet 3D (Mochi) — Three.js Pocketling Edition:
- Shares persistent state with Pocket Pet (~/.local/share/productivity-suite/pocket-pet/pet.json)
- Deep integration with 03-task-board.py (reads live monthly task count, hours, latest task & awards +15 Xu/task)
- Persistent Pomodoro / Focus Timer (5-25 min, step 5 min, survives window/app close & auto-rewards)
- 3 Food menu items (Onigiri, Sushi, Coffee)
- 4 Mini-games high scores (Guess, Dino Jump, Star Catch, Pop Stars)
- Branching Evolution (6 forms) + Album + Daily Quests
- Gacha Shop (6 Accessories + 4 Room Themes)
- Travel/Vacation mode + Rename + Native Ubuntu piezo SFX
"""

import datetime as dt
import json
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import time
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "pocket-pet"
TASK_BOARD_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "task-board"
DB_PATH = DATA_DIR / "pet.json"

ALL_ACCESSORIES = [
    {"id": "bow",        "name": "Nơ hồng",         "kind": "acc"},
    {"id": "crown",      "name": "Vương miện",      "kind": "acc"},
    {"id": "shades",     "name": "Kính râm",        "kind": "acc"},
    {"id": "cap",        "name": "Mũ lưỡi trai",    "kind": "acc"},
    {"id": "headphones", "name": "Tai nghe",        "kind": "acc"},
    {"id": "halo",       "name": "Vòng thiên thần", "kind": "acc"},
    {"id": "evisu",      "name": "Áo Evisu",        "kind": "acc"},
    {"id": "baothu",     "name": "Bộ Báo Thủ",      "kind": "acc"},
    {"id": "phonglon",   "name": "Phóng Lợn",       "kind": "acc"},
    {"id": "toong",      "name": "Tổ Ong Trà Đá",   "kind": "acc"},
]

ALL_THEMES = [
    {"id": "pastel",     "name": "Rừng Nấm",         "kind": "bg"},
    {"id": "beach",      "name": "Bãi Biển",         "kind": "bg"},
    {"id": "meadow",     "name": "Đồi Hoa",          "kind": "bg"},
    {"id": "space",      "name": "Vũ Trụ",           "kind": "bg"},
    {"id": "office",     "name": "Phòng Deadline",   "kind": "bg"},
    {"id": "sky",        "name": "Trên Tầng Mây",    "kind": "bg"},
    {"id": "underwater", "name": "Đáy Đại Dương",    "kind": "bg"},
    {"id": "volcano",    "name": "Miệng Núi Lửa",    "kind": "bg"},
    {"id": "fridge",     "name": "Trong Tủ Lạnh",    "kind": "bg"},
    {"id": "toilet",     "name": "Toilet VIP",       "kind": "bg"},
    {"id": "moon",       "name": "Mặt Trăng Phô Mai","kind": "bg"},
    {"id": "cafe",       "name": "Quán Cà Phê",      "kind": "bg"},
]

SPECIES_LEVELS = {
    "mochi": 1,
    "puddlop": 1,
    "sprig": 1,
    "fuzzle": 4,
    "shroomp": 7,
    "nimbo": 10,
    "cragling": 13,
    "unibean": 17,
}

ALL_AURAS = [
    {"id": "sparkles",   "name": "Bụi Sao Tiên",    "price": 80,  "min_lv": 3,  "col": "#fde047"},
    {"id": "sakura",     "name": "Hoa Anh Đào",     "price": 120, "min_lv": 6,  "col": "#f9a8d4"},
    {"id": "flame",      "name": "Lửa Siêu Cấp",    "price": 200, "min_lv": 12, "col": "#38bdf8"},
    {"id": "cyber_ring", "name": "Vòng Cyber",      "price": 300, "min_lv": 18, "col": "#2dd4bf"},
    {"id": "galaxy",     "name": "Tinh Vân VIP",    "price": 450, "min_lv": 25, "col": "#c084fc"},
]

ALL_VIP_SHELLS = [
    {"id": "sakura_shell", "name": "Hồng Sakura",  "price": 150, "min_lv": 5,  "col": "#f472b6"},
    {"id": "cyber_shell",  "name": "Carbon Neon",  "price": 220, "min_lv": 10, "col": "#1e293b"},
    {"id": "gold_shell",   "name": "Vàng 24K",     "price": 280, "min_lv": 15, "col": "#eab308"},
    {"id": "holo_shell",   "name": "Pha Lê Bạc",   "price": 380, "min_lv": 22, "col": "#cbd5e1"},
    {"id": "retro_pro",    "name": "Retro Studio", "price": 320, "min_lv": 10, "col": "#e7dfd3"},
]

def level_title(lv: int) -> str:
    if lv >= 30:
        return "Thần Thú Bất Bại"
    if lv >= 25:
        return "Huyền Thoại Sống"
    if lv >= 20:
        return "Trùm Cuối Deadline"
    if lv >= 15:
        return "Bậc Thầy KPI"
    if lv >= 10:
        return "Chiến Thần Task"
    if lv >= 5:
        return "Chạy Deadline"
    return "Tân Binh"

FORM_NAMES = {
    "egg":       "Trứng Pastel",
    "kitten":    "Mochi Bé",
    "royal":     "Mochi Hoàng Gia",
    "night_owl": "Mochi Cú Đêm",
    "cyber":     "Mochi Hacker",
    "rebel":     "Mochi Quạu",
}

TRAVEL_DESTS = ["Đà Lạt", "Phú Quốc", "Sapa", "Tokyo", "Đà Nẵng"]


def clamp(v, lo=0.0, hi=100.0):
    return max(lo, min(hi, float(v)))


def clamp_focus_minutes(val):
    try:
        m = int(val)
    except Exception:
        m = 5
    m = max(5, min(25, ((m + 2) // 5) * 5))
    return m


def focus_reward_for(minutes):
    m = clamp_focus_minutes(minutes)
    coins = 10 + (m // 5) * 10   # 5m->20, 10m->30, 15m->40, 20m->50, 25m->60
    xp = 8 + (m // 5) * 4        # 5m->12, 10m->16, 15m->20, 20m->24, 25m->28
    return coins, xp


def today_str():
    return dt.date.today().strftime("%Y-%m-%d")


def read_system_stats():
    cpu_pct, ram_pct = 12, 42
    try:
        load1 = float(Path("/proc/loadavg").read_text().split()[0])
        cores = os.cpu_count() or 4
        cpu_pct = int(clamp((load1 / cores) * 100, 1, 100))
    except Exception:
        pass
    try:
        meminfo = {}
        for line in Path("/proc/meminfo").read_text().splitlines():
            parts = line.split()
            if len(parts) >= 2:
                meminfo[parts[0].rstrip(":")] = int(parts[1])
        total = meminfo.get("MemTotal", 0)
        avail = meminfo.get("MemAvailable", meminfo.get("MemFree", 0))
        if total > 0:
            ram_pct = int(clamp(((total - avail) / total) * 100, 1, 100))
    except Exception:
        pass
    hour = dt.datetime.now().hour
    period = "night" if (hour >= 22 or hour < 6) else ("morning" if hour < 12 else "day")
    return {"cpu": cpu_pct, "ram": ram_pct, "hour": hour, "period": period, "active_app": read_active_app()}


def read_active_app():
    """Best-effort detection of focused desktop app on Ubuntu (X11 xdotool)."""
    if not shutil.which("xdotool"):
        return ""
    try:
        title = subprocess.check_output(
            ["xdotool", "getactivewindow", "getwindowname"],
            stderr=subprocess.DEVNULL, text=True, timeout=0.4
        ).strip().lower()
        if not title:
            return ""
        if "figma" in title:
            return "figma"
        if any(k in title for k in ("visual studio code", "vscode", "cursor", "windsurf", "intellij", "pycharm", "webstorm", "neovim")):
            return "code"
        if any(k in title for k in ("terminal", "konsole", "alacritty", "kitty", "wezterm", "gnome-terminal")):
            return "terminal"
        if any(k in title for k in ("chrome", "firefox", "brave", "edge", "chromium")):
            return "browser"
        if any(k in title for k in ("spotify", "youtube music", "rhythmbox")):
            return "music"
    except Exception:
        pass
    return "" 


def _decode_c_octal_utf8(text: str) -> str:
    """Decode C-style octal UTF-8 escapes (e.g. pactl \303\232 -> Ú)."""
    if not text or "\\" not in text:
        return text
    def _repl(m):
        raw = bytes(int(o, 8) for o in re.findall(r"\\([0-7]{3})", m.group(0)))
        return raw.decode("utf-8", errors="replace")
    text = re.sub(r"(?:\\[0-7]{3})+", _repl, text)
    return text.replace('\\"', '"').replace("\\\\", "\\")


def read_music_status():
    """Detect active desktop music/audio playback on Ubuntu/Linux via MPRIS (playerctl/busctl) or PipeWire/PulseAudio (pactl)."""
    idle = {"playing": False, "player": "", "title": "", "artist": ""}

    # 1. Fast path: playerctl (if installed)
    if shutil.which("playerctl"):
        try:
            out = subprocess.check_output(
                ["playerctl", "-a", "metadata", "--format", "{{status}}\t{{playerName}}\t{{title}}\t{{artist}}"],
                stderr=subprocess.DEVNULL, text=True, timeout=0.35
            )
            for line in out.splitlines():
                cols = line.split("\t")
                if cols and cols[0].strip().lower() == "playing":
                    player = (cols[1].strip() if len(cols) > 1 else "")[:24]
                    title = (cols[2].strip() if len(cols) > 2 else "")[:48]
                    artist = (cols[3].strip() if len(cols) > 3 else "")[:36]
                    if "pocket pet" in title.lower() or "pocket-pet" in player.lower():
                        continue
                    return {"playing": True, "player": player, "title": title, "artist": artist}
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
                    if '"Playing"' in st:
                        parts = svc.split(".")
                        player = (parts[3] if len(parts) > 3 else "music")[:24]
                        title, artist = "", ""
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
                        except Exception:
                            pass
                        if "pocket pet" in title.lower() or "pocket pet" in player.lower():
                            continue
                        return {"playing": True, "player": player, "title": title, "artist": artist}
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
                return {
                    "playing": True,
                    "player": (app_name or bin_name or "audio")[:24],
                    "title": media_name[:48],
                    "artist": "",
                }
        except Exception:
            pass

    return idle


def read_task_board_snapshot():
    today = dt.date.today()
    today_iso = today.isoformat()
    today_dmy = today.strftime("%d/%m")
    month_key = today.strftime("%Y-%m")
    tb_file = TASK_BOARD_DIR / f"{month_key}.json"
    info = {
        "month": month_key,
        "count": 0,
        "today_count": 0,
        "total_act": 0.0,
        "latest_task": "",
        "recent_tasks": [],
        "role_hint": "general",
        "day_of_month": today.day,
        "kpi_grade": "A1",
        "below_a4": True,
    }
    if tb_file.exists():
        try:
            tasks = json.loads(tb_file.read_text(encoding="utf-8"))
            if isinstance(tasks, list) and tasks:
                info["count"] = len(tasks)
                tot = 0.0
                today_cnt = 0
                has_date_field = False
                for t in tasks:
                    try:
                        tot += float(t.get("act") or 0)
                    except Exception:
                        pass
                    d_raw = str(t.get("date") or t.get("day") or t.get("created_at") or t.get("updated_at") or "")
                    if d_raw:
                        has_date_field = True
                        if today_iso in d_raw or today_dmy in d_raw:
                            today_cnt += 1
                if not has_date_field:
                    try:
                        if dt.date.fromtimestamp(tb_file.stat().st_mtime) == today:
                            today_cnt = 1
                    except Exception:
                        pass
                info["today_count"] = today_cnt
                info["total_act"] = round(tot, 1)
                info["latest_task"] = str(tasks[-1].get("task") or "")[:48]
                recent = []
                for t in reversed(tasks):
                    name = str(t.get("task") or "").strip()[:48]
                    if name and name not in recent:
                        recent.append(name)
                    if len(recent) >= 5:
                        break
                info["recent_tasks"] = recent
                joined = " ".join(recent).lower()
                if any(k in joined for k in ("api", "bug", "fix", "deploy", "code", "refactor", "backend", "frontend", "sql", "db", "pr", "test", "unit", "build", "debug")):
                    info["role_hint"] = "dev"
                elif any(k in joined for k in ("ba", "srs", "brd", "uat", "spec", "requirement", "nghiệp vụ", "tài liệu", "flow", "use case", "user story", "backlog", "acceptance")):
                    info["role_hint"] = "ba"
                elif any(k in joined for k in ("figma", "ui", "ux", "design", "mockup", "wireframe", "prototype", "banner", "layout", "icon")):
                    info["role_hint"] = "designer"
                elif any(k in joined for k in ("sprint", "meeting", "plan", "roadmap", "kpi", "sync", "report", "báo cáo", "quản lý")):
                    info["role_hint"] = "pm"
        except Exception:
            pass
    # Estimate monthly KPI tier (A1..A6 based on 160h monthly baseline)
    ratio = info["total_act"] / 160.0
    if ratio >= 1.0:
        grade = "A6"
    elif ratio >= 0.90:
        grade = "A5"
    elif ratio >= 0.80:
        grade = "A4"
    elif ratio >= 0.65:
        grade = "A3"
    elif ratio >= 0.50:
        grade = "A2"
    else:
        grade = "A1"
    info["kpi_grade"] = grade
    info["below_a4"] = grade in ("A1", "A2", "A3")
    return info


def hour_str():
    return dt.datetime.now().strftime("%Y-%m-%d %H")


def fresh_hourly_quests():
    return {
        "hour": hour_str(),
        "water":   {"cur": 0, "goal": 1, "reward": 10, "done": False},
        "stretch": {"cur": 0, "goal": 2, "reward": 10, "done": False},
        "focus":   {"cur": 0, "goal": 1, "reward": 15, "done": False},
    }


def send_desktop_notification(title, body, urgency="normal"):
    """Fire a non-blocking native Ubuntu/Linux desktop notification via notify-send."""
    if not shutil.which("notify-send"):
        return False
    try:
        subprocess.Popen(
            ["notify-send", "-a", "Pocket Pet 3D", "-i", "face-smile", "-u", urgency, str(title), str(body)],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
        return True
    except Exception:
        return False


def fresh_daily_quests():
    return {
        "date": today_str(),
        "feed": {"cur": 0, "goal": 2, "reward": 15, "done": False},
        "play": {"cur": 0, "goal": 1, "reward": 15, "done": False},
        "pet":  {"cur": 0, "goal": 3, "reward": 10, "done": False},
    }


def default_pet():
    now = time.time()
    return {
        "name": "Mochi",
        "hunger": 82.0,
        "mood": 85.0,
        "energy": 90.0,
        "xp": 30,
        "coins": 50,
        "sleeping": False,
        "traveling": False,
        "travel_dest": "",
        "form": "kitten",
        "unlocked_forms": ["egg", "kitten"],
        "accessories": [],
        "equipped": "none",
        "themes": [t["id"] for t in ALL_THEMES],
        "theme": "pastel",
        "appearance": {
            "species": "mochi",
            "color": "#d3dfee",
            "accent": "#a3e635",
            "pattern": "belly",
            "eyes": "round",
        },
        "late_night_hits": 0,
        "high_cpu_hits": 0,
        "neglect_hits": 0,
        "best_guess": 0,
        "best_dino": 0,
        "best_catch": 0,
        "best_pop": 0,
        "focus_done": 0,
        "focus_minutes": 5,
        "focus_end_ts": 0.0,
        "focus_total_sec": 0,
        "quests": fresh_daily_quests(),
        "hourly_quests": fresh_hourly_quests(),
        "last_water_ts": now,
        "rewarded_tasks": {},
        "born_at": now,
        "last_ts": now,
    }


def _ensure_fields(pet):
    d = default_pet()
    for k, v in d.items():
        if k not in pet:
            pet[k] = v
    if not isinstance(pet.get("quests"), dict) or pet["quests"].get("date") != today_str():
        pet["quests"] = fresh_daily_quests()
    if not isinstance(pet.get("hourly_quests"), dict) or pet["hourly_quests"].get("hour") != hour_str():
        pet["hourly_quests"] = fresh_hourly_quests()
    if pet.get("theme") == "plain":
        pet["theme"] = "pastel"
    all_t_ids = [t["id"] for t in ALL_THEMES]
    themes = [t if t != "plain" else "pastel" for t in pet.get("themes", all_t_ids)]
    for tid in all_t_ids:
        if tid not in themes:
            themes.append(tid)
    pet["themes"] = list(dict.fromkeys(themes))
    if not isinstance(pet.get("appearance"), dict):
        pet["appearance"] = dict(d["appearance"])
    else:
        for ak, av in d["appearance"].items():
            pet["appearance"].setdefault(ak, av)
    pet["focus_minutes"] = clamp_focus_minutes(pet.get("focus_minutes", 5))
    return pet


def load_pet():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        try:
            pet = json.loads(DB_PATH.read_text(encoding="utf-8"))
            if isinstance(pet, dict) and "hunger" in pet:
                return _ensure_fields(pet)
        except Exception:
            pass
    pet = default_pet()
    save_pet(pet)
    return pet


def save_pet(pet):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    pet["last_ts"] = time.time()
    DB_PATH.write_text(json.dumps(pet, ensure_ascii=False, indent=2), encoding="utf-8")


def progress_hourly_quest(pet, key, delta=1):
    hq = pet.setdefault("hourly_quests", fresh_hourly_quests())
    q = hq.get(key)
    if not q or q.get("done"):
        return ""
    q["cur"] = min(q["goal"], int(q["cur"]) + delta)
    if q["cur"] >= q["goal"]:
        q["done"] = True
        pet["coins"] = int(pet.get("coins", 0)) + int(q["reward"])
        return f" · Xong NV giờ (+{q['reward']} Xu!)"
    return ""


def progress_quest(pet, key, delta=1):
    q = pet["quests"].get(key)
    if not q or q.get("done"):
        return ""
    q["cur"] = min(q["goal"], int(q["cur"]) + delta)
    if q["cur"] >= q["goal"]:
        q["done"] = True
        pet["coins"] = int(pet.get("coins", 0)) + int(q["reward"])
        return f" · Xong NV ngày (+{q['reward']} Xu!)"
    return ""


def sync_task_board_rewards(pet, tb_info):
    month_key = tb_info["month"]
    count = tb_info["count"]
    rewarded = pet.get("rewarded_tasks", {})
    prev = int(rewarded.get(month_key, 0))
    if count > prev:
        diff = count - prev
        gained_coins = diff * 15
        pet["coins"] = int(pet.get("coins", 0)) + gained_coins
        pet["xp"] = int(pet.get("xp", 0)) + diff * 5
        rewarded[month_key] = count
        pet["rewarded_tasks"] = rewarded
        return f"Log {diff} task mới → +{gained_coins} Xu!"
    return ""


def check_pending_focus(pet):
    """If a Pomodoro finished while the window was closed, auto-complete and reward."""
    end_ts = float(pet.get("focus_end_ts", 0.0) or 0.0)
    if end_ts > 0 and time.time() >= end_ts:
        mins = clamp_focus_minutes(int(pet.get("focus_total_sec", 300) or 300) // 60)
        coins, xp = focus_reward_for(mins)
        pet["focus_done"] = int(pet.get("focus_done", 0)) + 1
        pet["coins"] = int(pet.get("coins", 0)) + coins
        pet["xp"] = int(pet.get("xp", 0)) + xp
        pet["mood"] = clamp(pet["mood"] + 12)
        pet["focus_end_ts"] = 0.0
        pet["focus_total_sec"] = 0
        progress_hourly_quest(pet, "focus")
        send_desktop_notification(
            f"Pomodoro {mins}p hoàn thành! 🎉",
            f"{pet.get('name', 'Mochi')} đã xong phiên tập trung (+{coins} Xu, +{xp} XP)",
        )
        return f"Xong Pomodoro {mins}p! (+{coins} Xu, +{xp} XP)"
    return ""


def evaluate_evolution(pet, sys_info):
    xp = int(pet.get("xp", 0))
    if sys_info["period"] == "night":
        pet["late_night_hits"] = int(pet.get("late_night_hits", 0)) + 1
    if sys_info["cpu"] >= 65:
        pet["high_cpu_hits"] = int(pet.get("high_cpu_hits", 0)) + 1

    if xp < 20:
        target = "egg"
    elif xp < 60:
        target = "kitten"
    else:
        if pet.get("form") in ("egg", "kitten"):
            if int(pet.get("neglect_hits", 0)) >= 3:
                target = "rebel"
            elif int(pet.get("high_cpu_hits", 0)) >= 3:
                target = "cyber"
            elif int(pet.get("late_night_hits", 0)) >= 3:
                target = "night_owl"
            else:
                target = "royal"
        else:
            target = pet["form"]

    evo_msg = ""
    if target != pet.get("form"):
        pet["form"] = target
        evo_msg = f"{pet.get('name', 'Mochi')} tiến hóa thành {FORM_NAMES.get(target, target)}!"
    unlocked = list(pet.get("unlocked_forms", []))
    if target not in unlocked:
        unlocked.append(target)
        pet["unlocked_forms"] = unlocked
    return evo_msg


def apply_time_decay(pet):
    now = time.time()
    elapsed_hrs = max(0.0, (now - float(pet.get("last_ts", now))) / 3600.0)
    if elapsed_hrs >= 48.0 and not pet.get("sleeping") and not pet.get("traveling"):
        pet["traveling"] = True
        pet["travel_dest"] = random.choice(TRAVEL_DESTS)
        pet["neglect_hits"] = int(pet.get("neglect_hits", 0)) + 1
    elif elapsed_hrs > 0.02 and not pet.get("traveling"):
        pet["hunger"] = clamp(pet["hunger"] - elapsed_hrs * 4.0)
        if pet.get("sleeping"):
            pet["energy"] = clamp(pet["energy"] + elapsed_hrs * 18.0)
        else:
            pet["energy"] = clamp(pet["energy"] - elapsed_hrs * 3.0)
            drop = elapsed_hrs * (5.5 if pet["hunger"] < 30 else 2.0)
            pet["mood"] = clamp(pet["mood"] - drop)
            if pet["hunger"] < 20:
                pet["neglect_hits"] = int(pet.get("neglect_hits", 0)) + 1
    pet["last_ts"] = now
    return pet


def _play_piezo_tones(tones):
    sr = 44100
    cmd = None
    if shutil.which("paplay"):
        cmd = ["paplay", "--raw", f"--rate={sr}", "--channels=1", "--format=s16le"]
    elif shutil.which("aplay"):
        cmd = ["aplay", "-t", "raw", "-f", "S16_LE", "-r", str(sr), "-c", "1", "-q", "-"]
    elif shutil.which("pw-cat"):
        cmd = ["pw-cat", "-p", "--raw", "--rate", str(sr), "--channels", "1", "--format", "s16", "-"]
    if not cmd:
        return
    pcm = bytearray()
    for freq, dur_ms in tones:
        n = int(sr * (dur_ms / 1000.0))
        if freq <= 0:
            pcm.extend(b"\x00\x00" * n)
            continue
        period = sr / float(freq)
        for i in range(n):
            env = 1.0 - (i / float(n)) * 0.65
            val = int((6000 if (i % period) < (period * 0.5) else -6000) * env)
            pcm.extend(struct.pack("<h", val))
    try:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        proc.stdin.write(bytes(pcm))
        proc.stdin.close()
    except Exception:
        pass


def spawn_sfx(kind):
    child_env = dict(os.environ)
    child_env.pop("PS_QUERY", None)
    try:
        subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), "_sfx", kind],
            env=child_env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
    except Exception:
        pass


def build_payload(pet, sys_info, tb_info, notice="", music_info=None):
    form = pet.get("form", "kitten")
    lv = 1 + int(pet.get("xp", 0)) // 25
    end_ts = float(pet.get("focus_end_ts", 0.0) or 0.0)
    rem_sec = max(0, int(round(end_ts - time.time()))) if end_ts > 0 else 0
    return {
        "pet": {
            "name": pet.get("name", "Mochi"),
            "hunger": round(pet["hunger"]),
            "mood": round(pet["mood"]),
            "energy": round(pet["energy"]),
            "xp": int(pet.get("xp", 0)),
            "level": lv,
            "coins": int(pet.get("coins", 0)),
            "form": form,
            "form_name": FORM_NAMES.get(form, form),
            "unlocked_forms": pet.get("unlocked_forms", ["egg", "kitten"]),
            "total_forms": len(FORM_NAMES),
            "level_title": level_title(lv),
            "accessories": pet.get("accessories", []),
            "equipped": pet.get("equipped", "none"),
            "auras": pet.get("auras", []),
            "equipped_aura": pet.get("equipped_aura", "none"),
            "vip_shells": pet.get("vip_shells", []),
            "equipped_shell": pet.get("equipped_shell", ""),
            "themes": pet.get("themes", [t["id"] for t in ALL_THEMES]),
            "theme": pet.get("theme", "pastel"),
            "appearance": pet.get("appearance", default_pet()["appearance"]),
            "sleeping": bool(pet.get("sleeping", False)),
            "traveling": bool(pet.get("traveling", False)),
            "travel_dest": pet.get("travel_dest", ""),
            "best_guess": int(pet.get("best_guess", 0)),
            "best_dino": int(pet.get("best_dino", 0)),
            "best_catch": int(pet.get("best_catch", 0)),
            "best_pop": int(pet.get("best_pop", 0)),
            "focus_done": int(pet.get("focus_done", 0)),
            "focus_minutes": clamp_focus_minutes(pet.get("focus_minutes", 5)),
            "focus_end_ts": end_ts,
            "focus_total_sec": int(pet.get("focus_total_sec", 0) or 0),
            "focus_remaining_sec": rem_sec,
            "quests": pet.get("quests", fresh_daily_quests()),
            "hourly_quests": pet.get("hourly_quests", fresh_hourly_quests()),
            "last_water_ts": float(pet.get("last_water_ts", time.time())),
        },
        "task_board": tb_info,
        "all_accessories": ALL_ACCESSORIES,
        "all_themes": ALL_THEMES,
        "all_auras": ALL_AURAS,
        "all_vip_shells": ALL_VIP_SHELLS,
        "system": sys_info,
        "music": music_info if music_info is not None else {"playing": False, "player": "", "title": "", "artist": ""},
        "notice": notice,
    }


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "_sfx":
        k = sys.argv[2]
        presets = {
            "click": [(1760, 32)],
            "jump":  [(1046, 26), (1568, 36)],
            "win":   [(1320, 44), (0, 10), (1760, 44), (0, 10), (2093, 84)],
            "fail":  [(660, 70), (0, 10), (440, 120)],
            "sleep": [(1100, 50), (0, 12), (880, 75)],
            "gift":  [(1568, 40), (0, 10), (2093, 40), (0, 10), (2637, 85)],
        }
        _play_piezo_tones(presets.get(k, [(1760, 32)]))
        return

    raw = (os.environ.get("PS_QUERY") or (sys.argv[1] if len(sys.argv) > 1 else "status")).strip()
    parts = raw.split(None, 1)
    cmd = parts[0].lower() if parts else "status"
    arg = parts[1].strip() if len(parts) > 1 else ""

    if cmd == "sfx":
        spawn_sfx(arg or "click")
        print(json.dumps({"ok": True}))
        return

    if cmd == "music":
        print(json.dumps({
            "music": read_music_status(),
            "active_app": read_active_app(),
            "task_board": read_task_board_snapshot(),
        }, ensure_ascii=False))
        return

    if cmd == "notify":
        title, _, body = arg.partition("|")
        ok = send_desktop_notification(title.strip() or "Pocket Pet 3D", body.strip() or "Mochi nhắc bạn nè!")
        print(json.dumps({"ok": ok}))
        return


    pet = apply_time_decay(load_pet())
    sys_info = read_system_stats()
    tb_info = read_task_board_snapshot()
    notice = sync_task_board_rewards(pet, tb_info)

    # Check if an offline Pomodoro completed while window was closed
    if cmd != "focus_cancel":
        f_done_msg = check_pending_focus(pet)
        if f_done_msg:
            notice = f_done_msg

    if cmd == "feed":
        item = (arg or "onigiri").lower()
        pet["sleeping"] = False
        pet["traveling"] = False
        if item == "sushi":
            if pet["coins"] < 10:
                notice = "Cần 10 Xu cho Sushi cá hồi!"
            else:
                pet["coins"] -= 10
                pet["hunger"] = clamp(pet["hunger"] + 40)
                pet["mood"] = clamp(pet["mood"] + 18)
                pet["xp"] += 12
                notice = "Ăn Sushi (+40 No, +12 XP)" + progress_quest(pet, "feed")
        elif item == "coffee":
            if pet["coins"] < 12:
                notice = "Cần 12 Xu cho Cà phê sữa đá!"
            else:
                pet["coins"] -= 12
                pet["energy"] = clamp(pet["energy"] + 38)
                pet["mood"] = clamp(pet["mood"] + 10)
                pet["xp"] += 10
                notice = "Uống Cà phê (+38 Pin, +10 XP)" + progress_quest(pet, "feed")
        else:
            pet["hunger"] = clamp(pet["hunger"] + 22)
            pet["mood"] = clamp(pet["mood"] + 6)
            pet["xp"] += 5
            notice = "Ăn Cơm nắm (+22 No, +5 XP)" + progress_quest(pet, "feed")
    elif cmd == "pet":
        pet["mood"] = clamp(pet["mood"] + 5)
        pet["xp"] += 1
        q_msg = progress_quest(pet, "pet") + progress_hourly_quest(pet, "stretch")
        notice = (f"{pet.get('name', 'Mochi')} thích lắm! ♥" + q_msg) if q_msg else f"{pet.get('name', 'Mochi')} thích lắm! ♥"
    elif cmd == "water":
        pet["sleeping"] = False
        pet["last_water_ts"] = time.time()
        pet["mood"] = clamp(pet["mood"] + 8)
        pet["energy"] = clamp(pet["energy"] + 10)
        pet["xp"] += 5
        hq_msg = progress_hourly_quest(pet, "water")
        notice = "💧 Đã uống nước mát! (+5 XP)" + hq_msg
    elif cmd == "focus_set":
        m = clamp_focus_minutes(arg or pet.get("focus_minutes", 5))
        pet["focus_minutes"] = m
    elif cmd == "focus_start":
        m = clamp_focus_minutes(arg or pet.get("focus_minutes", 5))
        pet["focus_minutes"] = m
        pet["focus_total_sec"] = m * 60
        pet["focus_end_ts"] = time.time() + m * 60
        pet["sleeping"] = False
        notice = f"Tập trung {m} phút cùng {pet.get('name', 'Mochi')}!"
    elif cmd == "focus_cancel":
        pet["focus_end_ts"] = 0.0
        pet["focus_total_sec"] = 0
        notice = "Đã hủy phiên Pomodoro."
    elif cmd == "focus_done":
        m = clamp_focus_minutes(arg or (int(pet.get("focus_total_sec", 0) or 0) // 60) or pet.get("focus_minutes", 5))
        coins, xp = focus_reward_for(m)
        pet["focus_done"] = int(pet.get("focus_done", 0)) + 1
        pet["coins"] += coins
        pet["xp"] += xp
        pet["mood"] = clamp(pet["mood"] + 12)
        pet["focus_end_ts"] = 0.0
        pet["focus_total_sec"] = 0
        hq_msg = progress_hourly_quest(pet, "focus")
        send_desktop_notification(
            f"Pomodoro {m}p hoàn thành! 🎉",
            f"{pet.get('name', 'Mochi')} đã xong phiên tập trung (+{coins} Xu, +{xp} XP)",
        )
        notice = f"Xong Pomodoro {m}p! (+{coins} Xu, +{xp} XP)" + hq_msg
    elif cmd == "play":
        toks = arg.split()
        gname = toks[0].lower() if len(toks) >= 2 else "guess"
        try:
            pts = max(0, min(500, int(toks[-1]))) if toks else 10
        except ValueError:
            pts = 0
        pet["sleeping"] = False
        pet["traveling"] = False
        pet["mood"] = clamp(pet["mood"] + min(30, 8 + pts // 2))
        pet["energy"] = clamp(pet["energy"] - 8)
        gained_xp = max(4, pts // 3)
        pet["xp"] += gained_xp
        pet["coins"] += pts
        best_key = f"best_{gname}"
        if best_key in pet and pts > int(pet.get(best_key, 0)):
            pet[best_key] = pts
        notice = f"+{pts} Xu · +{gained_xp} XP" + progress_quest(pet, "play")
    elif cmd == "gift":
        bonus = random.choice([10, 15, 20, 25])
        pet["coins"] += bonus
        pet["mood"] = clamp(pet["mood"] + 10)
        notice = f"Mở hộp quà: +{bonus} Xu!"
    elif cmd == "gacha":
        cost = 25
        owned_acc = list(pet.get("accessories", []))
        owned_bg = list(pet.get("themes", ["pastel"]))
        pool = [a for a in ALL_ACCESSORIES if a["id"] not in owned_acc] + [
            t for t in ALL_THEMES if t["id"] not in owned_bg
        ]
        if not pool:
            lucky_cost = 30
            if pet["coins"] < lucky_cost:
                notice = f"Cần {lucky_cost} Xu để quay Gacha Hên Xui!"
            else:
                pet["coins"] -= lucky_cost
                roll = random.random()
                if roll < 0.45:
                    win_coins = random.choice([40, 50, 65, 90])
                    pet["coins"] += win_coins
                    notice = f"Nổ hũ Gacha! +{win_coins} Xu!"
                elif roll < 0.80:
                    gain_xp = random.choice([25, 35, 50])
                    pet["xp"] += gain_xp
                    notice = f"Trúng Bình Kinh Nghiệm! +{gain_xp} XP!"
                else:
                    pet["hunger"] = 100
                    pet["mood"] = 100
                    pet["energy"] = 100
                    notice = "Trúng Buff Thần Thánh! Đầy 100% Pin/No/Vui!"
        elif pet["coins"] < cost:
            notice = f"Cần {cost} Xu để quay Gacha (có {pet['coins']} Xu)"
        else:
            pet["coins"] -= cost
            won = random.choice(pool)
            if won["kind"] == "acc":
                owned_acc.append(won["id"])
                pet["accessories"] = owned_acc
                pet["equipped"] = won["id"]
                notice = f"Trúng phụ kiện: {won['name']}!"
            else:
                owned_bg.append(won["id"])
                pet["themes"] = owned_bg
                pet["theme"] = won["id"]
                notice = f"Trúng phòng mới: {won['name']}!"
    elif cmd == "buy_acc":
        item = arg.strip().lower()
        found = next((a for a in ALL_ACCESSORIES if a["id"] == item), None)
        owned_acc = list(pet.get("accessories", []))
        if found:
            if item in owned_acc:
                pet["equipped"] = item
                notice = f"Đã đeo {found['name']}!"
            elif pet["coins"] < 70:
                notice = f"Cần 70 Xu để mua {found['name']}!"
            else:
                pet["coins"] -= 70
                owned_acc.append(item)
                pet["accessories"] = owned_acc
                pet["equipped"] = item
                notice = f"Mua & đeo {found['name']} (-70 Xu)!"
    elif cmd in ("buy_aura", "equip_aura"):
        aura_id = arg.strip().lower()
        owned_auras = list(pet.get("auras", []))
        if aura_id == "none":
            pet["equipped_aura"] = "none"
            notice = "Đã tắt hào quang"
        else:
            found = next((a for a in ALL_AURAS if a["id"] == aura_id), None)
            lv = 1 + int(pet.get("xp", 0)) // 25
            if found:
                if aura_id in owned_auras:
                    pet["equipped_aura"] = aura_id
                    notice = f"Bật hào quang: {found['name']}!"
                elif lv < found["min_lv"]:
                    notice = f"Cần LV {found['min_lv']} để mở {found['name']}!"
                elif pet["coins"] < found["price"]:
                    notice = f"Cần {found['price']} Xu để mua {found['name']}!"
                else:
                    pet["coins"] -= found["price"]
                    owned_auras.append(aura_id)
                    pet["auras"] = owned_auras
                    pet["equipped_aura"] = aura_id
                    notice = f"Mở khóa {found['name']} (-{found['price']} Xu)!"
    elif cmd in ("buy_shell", "equip_shell"):
        sh_id = arg.strip().lower()
        owned_shells = list(pet.get("vip_shells", []))
        if sh_id in ("", "none", "mint", "coral", "lavender", "cream"):
            pet["equipped_shell"] = "" if sh_id in ("", "none") else sh_id
            notice = "Đã đổi vỏ máy!"
        else:
            found = next((s for s in ALL_VIP_SHELLS if s["id"] == sh_id), None)
            lv = 1 + int(pet.get("xp", 0)) // 25
            if found:
                if sh_id in owned_shells:
                    pet["equipped_shell"] = sh_id
                    notice = f"Trang bị vỏ {found['name']}!"
                elif lv < found["min_lv"]:
                    notice = f"Cần LV {found['min_lv']} để mở vỏ {found['name']}!"
                elif pet["coins"] < found["price"]:
                    notice = f"Cần {found['price']} Xu để mua vỏ {found['name']}!"
                else:
                    pet["coins"] -= found["price"]
                    owned_shells.append(sh_id)
                    pet["vip_shells"] = owned_shells
                    pet["equipped_shell"] = sh_id
                    notice = f"Mở khóa vỏ {found['name']} (-{found['price']} Xu)!"
    elif cmd == "party":
        cost = 50
        if pet["coins"] < cost:
            notice = f"Cần {cost} Xu để mở Tiệc VIP!"
        else:
            pet["coins"] -= cost
            pet["hunger"] = 100
            pet["mood"] = 100
            pet["energy"] = 100
            pet["xp"] += 25
            notice = "Tiệc VIP! +25 XP & Đầy 100% chỉ số (-50 Xu)!"
    elif cmd == "equip":
        item = arg.strip().lower()
        if item == "none" or item in pet.get("accessories", []):
            pet["equipped"] = item
            notice = "Đã tháo phụ kiện" if item == "none" else "Đã đổi phụ kiện!"
    elif cmd == "equip_bg":
        bg = arg.strip().lower()
        if bg in pet.get("themes", [t["id"] for t in ALL_THEMES]):
            pet["theme"] = bg
            tname = next((t["name"] for t in ALL_THEMES if t["id"] == bg), bg)
            notice = f"Phòng: {tname}"
    elif cmd == "customize":
        try:
            cfg = json.loads(arg) if arg.startswith("{") else {}
        except Exception:
            cfg = {}
        if isinstance(cfg, dict):
            app = dict(pet.get("appearance") or default_pet()["appearance"])
            lv = 1 + int(pet.get("xp", 0)) // 25
            sp = str(cfg.get("species", app.get("species", "mochi"))).lower()
            if sp in SPECIES_LEVELS and lv >= SPECIES_LEVELS[sp]:
                app["species"] = sp
            if isinstance(cfg.get("color"), str) and cfg["color"].startswith("#"):
                app["color"] = cfg["color"][:16]
            if isinstance(cfg.get("accent"), str) and cfg["accent"].startswith("#"):
                app["accent"] = cfg["accent"][:16]
            if cfg.get("pattern") in ("plain", "belly", "spots", "stripes"):
                app["pattern"] = cfg["pattern"]
            if cfg.get("eyes") in ("round", "sparkle", "sleepy", "dot"):
                app["eyes"] = cfg["eyes"]
            pet["appearance"] = app
            notice = "Đã lưu ngoại hình mới!"
    elif cmd == "sleep":
        pet["traveling"] = False
        pet["sleeping"] = not bool(pet.get("sleeping", False))
        if not pet["sleeping"]:
            pet["energy"] = clamp(pet["energy"] + 15)
    elif cmd == "wake":
        pet["traveling"] = False
        pet["sleeping"] = False
        pet["energy"] = clamp(pet["energy"] + 10)
    elif cmd == "recall":
        dest = pet.get("travel_dest") or "Đà Lạt"
        pet["traveling"] = False
        pet["travel_dest"] = ""
        pet["hunger"] = max(pet["hunger"], 65.0)
        pet["mood"] = 95.0
        pet["energy"] = 90.0
        pet["coins"] += 10
        notice = f"{pet.get('name', 'Mochi')} từ {dest} về nhà (+10 Xu)!"
    elif cmd == "travel":
        pet["traveling"] = True
        pet["travel_dest"] = random.choice(TRAVEL_DESTS)
    elif cmd == "rename" and arg:
        pet["name"] = arg[:18]
        notice = f"Đã đổi tên thành {pet['name']}!"

    evo_msg = evaluate_evolution(pet, sys_info)
    if evo_msg:
        notice = evo_msg

    save_pet(pet)
    music_info = read_music_status() if cmd == "status" else None
    print(json.dumps(build_payload(pet, sys_info, tb_info, notice=notice, music_info=music_info), ensure_ascii=False))


if __name__ == "__main__":
    main()
