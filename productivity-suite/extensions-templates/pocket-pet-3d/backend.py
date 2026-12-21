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
from datetime import datetime, timezone, timedelta
import base64
import hashlib
import urllib.request
import json
import sqlite3
import uuid
import urllib.parse
import os
import random
import re
import shutil
try:
    import fcntl
except ImportError:
    fcntl = None
import struct
import subprocess
import sys
import time
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "pocket-pet"
TASK_BOARD_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "task-board"
SHARED_CORE_DB = Path.home() / ".local" / "share" / "productivity-suite" / "core.db"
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
    {"id": "nonla",      "name": "Nón Lá Shipper",  "kind": "acc"},
    {"id": "dieucay",    "name": "Điếu Cày Lào Cai","kind": "acc"},
    {"id": "mu_coi",     "name": "Mũ Cối Chiến",    "kind": "acc"},
    {"id": "dep_lao",    "name": "Dép Lào Chọi",    "kind": "acc"},
    {"id": "hoa_toc",    "name": "Còn Thở Còn Gỡ",  "kind": "acc"},
    {"id": "banhmi",     "name": "Bánh Mì Full",    "kind": "acc"},
    {"id": "xichvang",   "name": "Xích Vàng 9999",  "kind": "acc"},
    {"id": "ao_mua",     "name": "Áo Mưa Tiện Lợi", "kind": "acc"},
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
    {"id": "deadline",   "name": "Cháy Deadline",   "price": 180, "min_lv": 5,  "col": "#ef4444"},
    {"id": "mua_tien",   "name": "Mưa Tiền 500K",   "price": 250, "min_lv": 8,  "col": "#22c55e"},
    {"id": "nhang_khoi", "name": "Khói Nhang Độ",   "price": 350, "min_lv": 15, "col": "#f59e0b"},
]

ALL_VIP_SHELLS = [
    {"id": "sakura_shell", "name": "Hồng Sakura",  "price": 150, "min_lv": 5,  "col": "#f472b6"},
    {"id": "cyber_shell",  "name": "Carbon Neon",  "price": 220, "min_lv": 10, "col": "#1e293b"},
    {"id": "gold_shell",   "name": "Vàng 24K",     "price": 280, "min_lv": 15, "col": "#eab308"},
    {"id": "holo_shell",     "name": "Pha Lê Bạc",       "price": 380, "min_lv": 22, "col": "#cbd5e1"},
    {"id": "matcha_shell",   "name": "Matcha Kem",       "price": 90,  "min_lv": 1,  "col": "#84cc16"},
    {"id": "taro_shell",     "name": "Khoai Môn Sữa",    "price": 100, "min_lv": 1,  "col": "#c084fc"},
    {"id": "coral_shell",    "name": "Cam Đào San Hô",   "price": 110, "min_lv": 2,  "col": "#fb7185"},
    {"id": "midnight_shell", "name": "Xanh Đêm Đậm",     "price": 140, "min_lv": 4,  "col": "#1e3a8a"},
    {"id": "sunset_grad",    "name": "Hoàng Hôn Đà Lạt", "price": 180, "min_lv": 5,  "col": "#f97316"},
    {"id": "aurora_grad",    "name": "Cực Quang Băng",   "price": 210, "min_lv": 8,  "col": "#06b6d4"},
    {"id": "cotton_grad",    "name": "Kẹo Bông Pastel",  "price": 190, "min_lv": 6,  "col": "#f9a8d4"},
    {"id": "vapor_grad",     "name": "Vaporwave 90s",    "price": 260, "min_lv": 12, "col": "#ec4899"},
    {"id": "sticker_kawaii", "name": "Sticker Kawaii",   "price": 200, "min_lv": 5,  "col": "#f472b6"},
    {"id": "sticker_boba",   "name": "Sticker Trà Sữa",  "price": 220, "min_lv": 7,  "col": "#d6b287"},
    {"id": "sticker_y2k",    "name": "Sticker Y2K",      "price": 260, "min_lv": 10, "col": "#38bdf8"},
    {"id": "sticker_saigon", "name": "Sticker Sài Gòn",  "price": 240, "min_lv": 8,  "col": "#14b8a6"},
    {"id": "retro_pro",    "name": "Retro Studio", "price": 320, "min_lv": 10, "col": "#e7dfd3"},
]

ALL_SHELL_MODELS = [
    {"id": "classic",       "name": "Mẫu gốc",          "price": 0,    "min_lv": 1,  "col": "#14b89c"},
    {"id": "desk_pc",       "name": "Máy Tính Bàn",     "price": 600,  "min_lv": 3,  "col": "#8ec5ff"},
    {"id": "crt_tv",        "name": "TV Cổ Điển",       "price": 1000, "min_lv": 6,  "col": "#cbd5e1"},
    {"id": "retro_pro",     "name": "Máy Retro",        "price": 1600, "min_lv": 10, "col": "#e7dfd3"},
    {"id": "crystal_heart", "name": "Trái Tim Pha Lê",  "price": 2400, "min_lv": 14, "col": "#93c5fd"},
    {"id": "y2k_bear",      "name": "Gấu Y2K",          "price": 3500, "min_lv": 18, "col": "#c8beb3"},
]

ALL_SHELL_COLORS = [
    {"id": "mint",           "name": "Bạc Hà",           "price": 0,    "min_lv": 1,  "col": "#14b89c"},
    {"id": "sky_blue",       "name": "Xanh Bầu Trời",    "price": 220,  "min_lv": 1,  "col": "#8ec5ff"},
    {"id": "matcha_shell",   "name": "Matcha Kem",       "price": 260,  "min_lv": 2,  "col": "#84cc16"},
    {"id": "taro_shell",     "name": "Khoai Môn Sữa",    "price": 320,  "min_lv": 3,  "col": "#c084fc"},
    {"id": "coral_shell",    "name": "Cam Đào San Hô",   "price": 400,  "min_lv": 4,  "col": "#fb7185"},
    {"id": "midnight_shell", "name": "Xanh Đêm Đậm",     "price": 520,  "min_lv": 5,  "col": "#1e3a8a"},
    {"id": "sakura_shell",   "name": "Hồng Sakura",      "price": 650,  "min_lv": 6,  "col": "#f472b6"},
    {"id": "sunset_grad",    "name": "Hoàng Hôn Đà Lạt", "price": 850,  "min_lv": 8,  "col": "#f97316"},
    {"id": "cotton_grad",    "name": "Kẹo Bông Pastel",  "price": 1050, "min_lv": 10, "col": "#f9a8d4"},
    {"id": "aurora_grad",    "name": "Cực Quang Băng",   "price": 1300, "min_lv": 12, "col": "#06b6d4"},
    {"id": "cyber_shell",    "name": "Carbon Neon",      "price": 1550, "min_lv": 14, "col": "#1e293b"},
    {"id": "vapor_grad",     "name": "Vaporwave 90s",    "price": 1850, "min_lv": 16, "col": "#ec4899"},
    {"id": "gold_shell",     "name": "Vàng 24K",         "price": 2400, "min_lv": 20, "col": "#eab308"},
    {"id": "holo_shell",     "name": "Pha Lê Bạc",       "price": 3200, "min_lv": 25, "col": "#cbd5e1"},
]

ALL_SHELL_STICKERS = [
    {"id": "none",           "name": "Không dán",       "price": 0,    "min_lv": 1,  "col": "#94a3b8"},
    {"id": "sticker_kawaii", "name": "Sticker Kawaii",  "price": 350,  "min_lv": 2,  "col": "#f472b6"},
    {"id": "sticker_boba",   "name": "Sticker Trà Sữa", "price": 550,  "min_lv": 5,  "col": "#d6b287"},
    {"id": "sticker_saigon", "name": "Sticker Sài Gòn", "price": 850,  "min_lv": 8,  "col": "#14b8a6"},
    {"id": "sticker_y2k",    "name": "Sticker Y2K",     "price": 1250, "min_lv": 12, "col": "#38bdf8"},
]


# Local modular imports (stdlib-only)
_EXT_DIR = str(Path(__file__).resolve().parent)
if _EXT_DIR not in sys.path:
    sys.path.insert(0, _EXT_DIR)
from modules.cultivation import *  # noqa: E402,F401,F403
from modules.music import *  # noqa: E402,F401,F403
from modules.tv_proxy import *  # noqa: E402,F401,F403
from modules.funfact import get_daily_funfact  # noqa: E402
from modules.chup_choet import (  # noqa: E402
    run_chup_choet_server,
    start_booth_server,
    start_booth_tunnel,
    stop_booth_server,
    get_booth_status,
)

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
    tasks = []
    # 1. Primary source: shared Core v2 SQLite (core.db) — KPI-counted tasks (stage=3 or act_hours>0)
    if SHARED_CORE_DB.exists():
        try:
            conn = get_shared_core_db(init_schema=False)
            try:
                rows = conn.execute(
                    """SELECT title, kpi_code, start_date, end_date, est_hours, act_hours, nc_cost, updated_at, created_at
                       FROM tasks
                       WHERE month_key = ? AND stage != -1 AND (stage = 3 OR COALESCE(act_hours, 0) > 0)
                       ORDER BY start_date ASC, created_at ASC, id ASC""",
                    (month_key,),
                ).fetchall()
                for r in rows:
                    tasks.append({
                        "task": r["title"],
                        "code": r["kpi_code"] or "DGN-RF",
                        "date": r["end_date"] or r["start_date"] or "",
                        "start_date": r["start_date"] or "",
                        "end_date": r["end_date"] or "",
                        "est": r["est_hours"] or 0,
                        "act": r["act_hours"] or 0,
                        "nc_cost": r["nc_cost"] or 0,
                        "updated_at": r["updated_at"] or "",
                        "created_at": r["created_at"] or "",
                    })
            finally:
                conn.close()
        except Exception:
            tasks = []
    # 2. Fallback: legacy JSON file if core.db has no rows for this month yet
    if not tasks and tb_file.exists():
        try:
            loaded = json.loads(tb_file.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                tasks = loaded
        except Exception:
            tasks = []
    if tasks:
        try:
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
        "best_snake": 0,
        "best_flappy": 0, "best_2048": 0, "best_sudoku": 0, "best_tetris": 0, "best_mines": 0,
        "focus_done": 0,
        "focus_minutes": 5,
        "focus_end_ts": 0.0,
        "focus_total_sec": 0,
        "quests": fresh_daily_quests(),
        "hourly_quests": fresh_hourly_quests(),
        "last_water_ts": now,
        "rewarded_tasks": {},
        "cultivation": default_cultivation(),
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
    sync_cultivation_unlock_and_qi(pet)
    # Migrate legacy vip_shells / equipped_shell into 3 separate dimensions
    legacy_owned = set(pet.get("vip_shells", []) or [])
    legacy_eq = str(pet.get("equipped_shell", "") or "").strip()
    model_ids = {x["id"] for x in ALL_SHELL_MODELS}
    color_ids = {x["id"] for x in ALL_SHELL_COLORS}
    sticker_ids = {x["id"] for x in ALL_SHELL_STICKERS}

    models = list(dict.fromkeys(["classic"] + [x for x in (pet.get("shell_models") or []) if x in model_ids] + [x for x in legacy_owned if x in model_ids]))
    colors = list(dict.fromkeys(["mint"] + [x for x in (pet.get("shell_colors") or []) if x in color_ids] + [x for x in legacy_owned if x in color_ids]))
    stickers = list(dict.fromkeys(["none"] + [x for x in (pet.get("shell_stickers") or []) if x in sticker_ids] + [x for x in legacy_owned if x in sticker_ids]))
    pet["shell_models"] = models
    pet["shell_colors"] = colors
    pet["shell_stickers"] = stickers
    if not pet.get("equipped_model") or pet["equipped_model"] not in model_ids:
        pet["equipped_model"] = legacy_eq if legacy_eq in model_ids else "classic"
    if not pet.get("equipped_color") or pet["equipped_color"] not in color_ids:
        pet["equipped_color"] = legacy_eq if legacy_eq in color_ids else "mint"
    if not pet.get("equipped_sticker") or pet["equipped_sticker"] not in sticker_ids:
        pet["equipped_sticker"] = legacy_eq if legacy_eq in sticker_ids else "none"
    return pet


def _acquire_pet_lock():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if fcntl is None:
        return None
    lock_path = DATA_DIR / "pet.lock"
    f = open(lock_path, "a+", encoding="utf-8")
    fcntl.flock(f.fileno(), fcntl.LOCK_EX)
    return f


def _release_pet_lock(lock_f):
    if lock_f is None:
        return
    try:
        if fcntl is not None:
            fcntl.flock(lock_f.fileno(), fcntl.LOCK_UN)
    except Exception:
        pass
    try:
        lock_f.close()
    except Exception:
        pass


def load_pet():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        try:
            pet = json.loads(DB_PATH.read_text(encoding="utf-8"))
            if isinstance(pet, dict) and "hunger" in pet:
                return _ensure_fields(pet)
        except Exception:
            try:
                bak = DB_PATH.with_suffix(".json.bak")
                if not bak.exists():
                    shutil.copy2(DB_PATH, bak)
            except Exception:
                pass
    pet = default_pet()
    save_pet(pet)
    return pet


def save_pet(pet):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    pet["last_ts"] = time.time()
    pet["coins"] = max(0, int(pet.get("coins", 0)))
    tmp_path = DB_PATH.with_suffix(".json.tmp")
    payload = json.dumps(pet, ensure_ascii=False, indent=2)
    with open(tmp_path, "w", encoding="utf-8") as f:
        f.write(payload)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp_path, DB_PATH)


def compute_game_reward(gname: str, raw_score: int) -> int:
    s = max(0, int(raw_score))
    if gname == "guess":
        return min(50, s)
    if gname == "dino":
        return min(60, s * 2)
    if gname in ("catch", "pop"):
        return min(60, s)
    if gname == "snake":
        return min(80, s * 2)
    if gname == "flappy":
        return min(80, s * 3)
    if gname == "2048":
        return min(60, max(4, s // 40)) if s > 0 else 0
    if gname == "tetris":
        return min(80, max(4, s // 25)) if s > 0 else 0
    if gname == "sudoku":
        return min(150, max(15, (s + 50) // 100)) if s > 0 else 0
    if gname == "mines":
        return 30 if s > 0 else 0
    return min(60, s)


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
    last_ts = float(pet.get("last_ts", now))
    elapsed_sec = max(0.0, now - last_ts)
    if elapsed_sec < 1.0:
        return pet
    elapsed_hrs = elapsed_sec / 3600.0
    if elapsed_hrs >= 48.0 and not pet.get("sleeping") and not pet.get("traveling"):
        pet["traveling"] = True
        pet["travel_dest"] = random.choice(TRAVEL_DESTS)
        pet["neglect_hits"] = int(pet.get("neglect_hits", 0)) + 1
        pet["last_neglect_ts"] = now
    elif not pet.get("traveling"):
        pet["hunger"] = clamp(float(pet.get("hunger", 80.0)) - elapsed_hrs * 6.0)
        if pet.get("sleeping"):
            pet["energy"] = clamp(float(pet.get("energy", 80.0)) + elapsed_hrs * 20.0)
        else:
            pet["energy"] = clamp(float(pet.get("energy", 80.0)) - elapsed_hrs * 4.5)
            drop = elapsed_hrs * (7.5 if pet["hunger"] < 30 else 3.5)
            pet["mood"] = clamp(float(pet.get("mood", 80.0)) - drop)
            if pet["hunger"] < 20:
                last_neg = float(pet.get("last_neglect_ts", 0.0))
                if now - last_neg >= 3600.0:
                    pet["neglect_hits"] = int(pet.get("neglect_hits", 0)) + 1
                    pet["last_neglect_ts"] = now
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
    cult = sync_cultivation_unlock_and_qi(pet)
    lv = effective_level(pet)
    cinfo = cult_stage_info(cult.get("stage", 0))
    bag = cult.get("bag", {})
    use_tal = bool(cult.get("use_talisman")) and int(bag.get("ho_tam_phu", 0)) > 0
    use_luck = bool(cult.get("use_luck_pill")) and int(bag.get("van_khi_dan", 0)) > 0
    eff_rate = min(95, cinfo["base_rate"] + int(cult.get("pity", 0)) + (15 if use_tal else 0) + (20 if use_luck else 0))
    has_mats = all(int(bag.get(k, 0)) >= v for k, v in cinfo["req_items"].items())
    can_break = bool(cult.get("unlocked")) and int(cult.get("qi", 0)) >= cinfo["qi_max"] and has_mats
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
            "shell_models": pet.get("shell_models", ["classic"]),
            "equipped_model": pet.get("equipped_model", "classic"),
            "shell_colors": pet.get("shell_colors", ["mint"]),
            "equipped_color": pet.get("equipped_color", "mint"),
            "shell_stickers": pet.get("shell_stickers", ["none"]),
            "equipped_sticker": pet.get("equipped_sticker", "none"),
            "charms": pet["charms"] if isinstance(pet.get("charms"), list) else ["mushroom", "berry", "donut"],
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
            "best_snake": int(pet.get("best_snake", 0)),
            "best_flappy": int(pet.get("best_flappy", 0)),
            "best_2048": int(pet.get("best_2048", 0)),
            "best_sudoku": int(pet.get("best_sudoku", 0)),
            "best_tetris": int(pet.get("best_tetris", 0)),
            "best_mines": int(pet.get("best_mines", 0)),
            "focus_done": int(pet.get("focus_done", 0)),
            "focus_minutes": clamp_focus_minutes(pet.get("focus_minutes", 5)),
            "focus_end_ts": end_ts,
            "focus_total_sec": int(pet.get("focus_total_sec", 0) or 0),
            "focus_remaining_sec": rem_sec,
            "quests": pet.get("quests", fresh_daily_quests()),
            "hourly_quests": pet.get("hourly_quests", fresh_hourly_quests()),
            "last_water_ts": float(pet.get("last_water_ts", time.time())),
            "cultivation": {
                "unlocked": bool(cult.get("unlocked")),
                "unlock_lv": CULT_UNLOCK_LEVEL,
                "stage": int(cult.get("stage", 0)),
                "total_stages": len(CULT_REALMS) * 10,
                "qi": int(cult.get("qi", 0)),
                "qi_max": cinfo["qi_max"],
                "pity": int(cult.get("pity", 0)),
                "fails": int(cult.get("fails", 0)),
                "successes": int(cult.get("successes", 0)),
                "use_talisman": use_tal,
                "use_luck_pill": use_luck,
                "bag": bag,
                "info": cinfo,
                "effective_rate": eff_rate,
                "has_mats": has_mats,
                "can_break": can_break,
                "last_event": cult.get("last_event"),
            },
        },
        "cult_items": CULT_ITEMS,
        "cult_realms": [{"id": r["id"], "name": r["name"], "short": r["short"], "col": r["col"], "icon": r["icon"]} for r in CULT_REALMS],
        "task_board": tb_info,
        "all_accessories": ALL_ACCESSORIES,
        "all_themes": ALL_THEMES,
        "all_auras": ALL_AURAS,
        "all_vip_shells": ALL_VIP_SHELLS,
        "all_shell_models": ALL_SHELL_MODELS,
        "all_shell_colors": ALL_SHELL_COLORS,
        "all_shell_stickers": ALL_SHELL_STICKERS,
        "system": sys_info,
        "music": music_info,
        "notice": notice,
    }



# ============================================================
# MOCHI CORE BRIDGE (Shared SQLite core.db v2 + Local Nudge/Check-in)
# ============================================================
CORE_DB_PATH = DATA_DIR / "mochi_core.json"
CORE_STAGE_NAMES = {-1: "backlog", 0: "research", 1: "in_progress", 2: "finalize", 3: "released"}

def get_shared_core_db(init_schema: bool = True):
    SHARED_CORE_DB.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(SHARED_CORE_DB), timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA foreign_keys = ON;")
    if init_schema:
        ensure_shared_core_schema(conn)
    return conn

def ensure_shared_core_schema(conn):
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            parent_project_id TEXT,
            name TEXT NOT NULL,
            project_type TEXT NOT NULL DEFAULT 'finite',
            status TEXT NOT NULL DEFAULT 'active',
            status_entered_at TEXT,
            last_activity_at TEXT,
            review_at TEXT,
            closed_at TEXT,
            reopen_count INTEGER NOT NULL DEFAULT 0,
            last_nudged_at TEXT,
            snooze_until TEXT,
            created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL DEFAULT 'proj_general',
            parent_missed_req_id TEXT,
            title TEXT NOT NULL,
            duration_tier TEXT NOT NULL DEFAULT 'fast_track',
            entry_mode TEXT NOT NULL DEFAULT 'live',
            stage INTEGER NOT NULL DEFAULT 1,
            est_hours REAL DEFAULT NULL,
            act_hours REAL DEFAULT NULL,
            stage_entered_at TEXT,
            started_at TEXT,
            released_at TEXT,
            release_outcome TEXT,
            last_nudged_at TEXT,
            snooze_until TEXT,
            created_at TEXT,
            kpi_code TEXT NOT NULL DEFAULT 'DGN-RF',
            nc_cost REAL NOT NULL DEFAULT 0.0,
            start_date TEXT,
            end_date TEXT,
            month_key TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (project_id) REFERENCES projects(id)
        );
        CREATE TABLE IF NOT EXISTS missed_reqs (
            id TEXT PRIMARY KEY,
            source_task_id TEXT NOT NULL,
            project_id TEXT NOT NULL,
            note TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'open',
            followup_task_id TEXT,
            last_nudged_at TEXT,
            snooze_until TEXT,
            created_at TEXT,
            resolved_at TEXT,
            FOREIGN KEY (source_task_id) REFERENCES tasks(id) ON DELETE CASCADE,
            FOREIGN KEY (project_id) REFERENCES projects(id)
        );
        CREATE TABLE IF NOT EXISTS stage_history (
            id TEXT PRIMARY KEY,
            entity_type TEXT NOT NULL,
            entity_id TEXT NOT NULL,
            from_state TEXT,
            to_state TEXT NOT NULL,
            changed_at TEXT NOT NULL
        );
    """)
    uv = int(conn.execute("PRAGMA user_version;").fetchone()[0] or 0)
    if uv < 2:
        cols = {r[1] for r in conn.execute("PRAGMA table_info(tasks);").fetchall()}
        alters = [
            ("kpi_code", "TEXT NOT NULL DEFAULT 'DGN-RF'"),
            ("nc_cost", "REAL NOT NULL DEFAULT 0.0"),
            ("start_date", "TEXT"),
            ("end_date", "TEXT"),
            ("month_key", "TEXT NOT NULL DEFAULT ''"),
            ("updated_at", "TEXT NOT NULL DEFAULT ''"),
        ]
        for cname, cdef in alters:
            if cname not in cols:
                conn.execute(f"ALTER TABLE tasks ADD COLUMN {cname} {cdef};")
        conn.execute("""
            UPDATE tasks
            SET
                start_date = COALESCE(start_date, substr(started_at, 1, 10)),
                end_date   = COALESCE(end_date, substr(released_at, 1, 10), substr(started_at, 1, 10)),
                month_key  = CASE WHEN COALESCE(month_key, '') = '' THEN COALESCE(substr(started_at, 1, 7), '') ELSE month_key END,
                updated_at = CASE WHEN COALESCE(updated_at, '') = '' THEN COALESCE(released_at, stage_entered_at, created_at, '') ELSE updated_at END;
        """)
        conn.execute("UPDATE stage_history SET from_state = 'finalize' WHERE from_state = 'upd_doc';")
        conn.execute("UPDATE stage_history SET to_state = 'finalize' WHERE to_state = 'upd_doc';")
        conn.execute("""
            INSERT OR IGNORE INTO projects (
                id, parent_project_id, name, project_type, status,
                status_entered_at, last_activity_at, created_at
            ) VALUES (
                'proj_general', NULL, 'Vận hành chung', 'ongoing', 'active',
                datetime('now', 'localtime'), datetime('now', 'localtime'), datetime('now', 'localtime')
            );
        """)
        conn.execute("DROP INDEX IF EXISTS idx_tasks_month_key;")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key, stage);")
        conn.execute("PRAGMA user_version = 2;")
    else:
        # Ensure composite index (month_key, stage) and proj_general always exist
        idx_cols = [r[2] for r in conn.execute("PRAGMA index_info(idx_tasks_month_key);").fetchall()]
        if idx_cols != ["month_key", "stage"]:
            conn.execute("DROP INDEX IF EXISTS idx_tasks_month_key;")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key, stage);")
        conn.execute("""
            INSERT OR IGNORE INTO projects (
                id, parent_project_id, name, project_type, status,
                status_entered_at, last_activity_at, created_at
            ) VALUES (
                'proj_general', NULL, 'Vận hành chung', 'ongoing', 'active',
                datetime('now', 'localtime'), datetime('now', 'localtime'), datetime('now', 'localtime')
            );
        """)
    conn.commit()

def _mark_daily_checkin_reported(conn):
    try:
        has_tbl = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='daily_checkins';"
        ).fetchone()
        if has_tbl:
            dkey = dt.date.today().isoformat()
            cur = conn.execute(
                "UPDATE daily_checkins SET user_reported_today = 1 WHERE date_key = ?;",
                (dkey,),
            )
            if cur.rowcount == 0:
                conn.execute(
                    "INSERT OR IGNORE INTO daily_checkins (date_key, user_reported_today) VALUES (?, 1);",
                    (dkey,),
                )
    except Exception:
        pass

def default_core_db():
    return {
        "projects": [],
        "tasks": [],
        "nudge_logs": [],
        "stage_labels": {},
        "closed_groups": {},
        "checkin": {
            "date": today_str(),
            "morning_asked": False,
            "evening_asked": False,
            "user_reported_today": 0,
            "consecutive_ignored": 0,
        },
    }

def load_core_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    base = default_core_db()
    if CORE_DB_PATH.exists():
        try:
            d = json.loads(CORE_DB_PATH.read_text(encoding="utf-8"))
            if isinstance(d, dict):
                base["nudge_logs"] = d.get("nudge_logs") or []
                base["stage_labels"] = d.get("stage_labels") or {}
                base["closed_groups"] = d.get("closed_groups") or {}
                ck = d.get("checkin") or base["checkin"]
                if ck.get("date") != today_str():
                    ck["date"] = today_str()
                    ck["morning_asked"] = False
                    ck["evening_asked"] = False
                    ck["user_reported_today"] = 0
                base["checkin"] = ck
        except Exception:
            pass

    # Load live projects, tasks & open missed_reqs directly from shared core.db (Core v2)
    try:
        conn = get_shared_core_db(init_schema=True)
        try:
            prows = conn.execute(
                "SELECT * FROM projects ORDER BY COALESCE(last_activity_at, created_at) DESC, id ASC;"
            ).fetchall()
            base["projects"] = [
                {
                    "id": r["id"],
                    "name": r["name"],
                    "project_type": r["project_type"] or "finite",
                    "status": r["status"] or "active",
                    "reopen_count": int(r["reopen_count"] or 0),
                    "updated_at": r["last_activity_at"] or r["created_at"] or "",
                }
                for r in prows
            ]
            # Map open missed_reqs by source_task_id
            mr_map = {}
            for mr in conn.execute("SELECT source_task_id, note FROM missed_reqs WHERE status = 'open';").fetchall():
                mr_map.setdefault(mr["source_task_id"], []).append(mr["note"])

            trows = conn.execute(
                """SELECT t.*, COALESCE(p.name, 'Vận hành chung') AS project_name
                   FROM tasks t
                   LEFT JOIN projects p ON p.id = t.project_id
                   ORDER BY
                     CASE WHEN t.stage < 3 THEN 0 ELSE 1 END ASC,
                     COALESCE(t.updated_at, t.released_at, t.created_at, t.start_date) DESC,
                     t.id DESC
                   LIMIT 120;"""
            ).fetchall()
            stage_labels = base.get("stage_labels") or {}
            tasks_out = []
            for r in trows:
                st = int(r["stage"] if r["stage"] is not None else 3)
                tid = r["id"]
                tasks_out.append({
                    "id": tid,
                    "project_id": r["project_id"] or "proj_general",
                    "project_name": r["project_name"] or "Vận hành chung",
                    "title": r["title"] or "",
                    "entry_mode": r["entry_mode"] or ("retroactive" if st >= 3 else "live"),
                    "stage": st,
                    "stage_name": CORE_STAGE_NAMES.get(st, "in_progress"),
                    "stage_label": stage_labels.get(tid) if st == 2 else None,
                    "duration_tier": r["duration_tier"] or "fast_track",
                    "est_hours": float(r["est_hours"]) if r["est_hours"] is not None else None,
                    "act_hours": float(r["act_hours"]) if r["act_hours"] is not None else None,
                    "kpi_code": r["kpi_code"] or "DGN-RF",
                    "nc_cost": float(r["nc_cost"]) if r["nc_cost"] is not None else 0.0,
                    "start_date": r["start_date"] or "",
                    "end_date": r["end_date"] or "",
                    "month_key": r["month_key"] or "",
                    "missed_req_notes": mr_map.get(tid, []),
                    "release_outcome": r["release_outcome"],
                    "created_at": r["created_at"] or "",
                    "updated_at": r["updated_at"] or r["released_at"] or r["created_at"] or "",
                })
            base["tasks"] = tasks_out
        finally:
            conn.close()
    except Exception:
        pass
    return base

def save_core_db(db):
    """Save Mochi-local nudge logs, stage labels, and check-in flags (tasks/projects live in core.db)."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    local_only = {
        "nudge_logs": db.get("nudge_logs") or [],
        "stage_labels": db.get("stage_labels") or {},
        "closed_groups": db.get("closed_groups") or {},
        "checkin": db.get("checkin") or default_core_db()["checkin"],
    }
    CORE_DB_PATH.write_text(json.dumps(local_only, ensure_ascii=False, indent=2), encoding="utf-8")

def _core_upsert_project_and_task(parsed, db):
    """Write Mochi chat-ingested task & project directly into shared SQLite core.db (Core v2)."""
    now_dt = datetime.now()
    now_iso = now_dt.isoformat(timespec="seconds")
    today_iso = now_dt.date().isoformat()

    task_obj = parsed.get("task") if isinstance(parsed.get("task"), dict) else {}
    proj_obj = parsed.get("project") if isinstance(parsed.get("project"), dict) else {}

    def _pick(key, *alts):
        for k in (key, *alts):
            if k in task_obj and task_obj[k] is not None:
                return task_obj[k]
            if k in parsed and parsed[k] is not None:
                return parsed[k]
        return None

    proj_name = str(proj_obj.get("name") or parsed.get("project_name") or "").strip()
    match_pid = proj_obj.get("match_id") or parsed.get("project_match_id") or parsed.get("match_id")
    proj_type = proj_obj.get("project_type") or parsed.get("project_type") or "finite"

    def _opt_hours(val):
        if val is None:
            return None
        if isinstance(val, str) and not val.strip():
            return None
        try:
            return float(val)
        except Exception:
            return None

    raw_stage = _pick("stage")
    raw_act = _pick("act_hours")
    raw_est = _pick("est_hours")
    est_h = _opt_hours(raw_est)
    act_h = _opt_hours(raw_act)
    stage = int(raw_stage) if raw_stage is not None else (3 if (act_h is not None and act_h > 0) else 1)
    stage_label = str(_pick("stage_label") or "").strip() or None
    entry_mode = _pick("entry_mode") or ("retroactive" if stage >= 3 else "live")
    dur_tier = _pick("duration_tier") or ("fast_track" if (est_h is not None and 0 < est_h <= 21) else "standard")
    missed = [str(x).strip() for x in (_pick("missed_req_notes") or []) if str(x).strip()]
    outcome = ("has_missed_reqs" if missed else (_pick("release_outcome") or "clean")) if stage >= 3 else None

    kpi_code = str(_pick("kpi_code", "code") or "DGN-RF").strip() or "DGN-RF"
    raw_nc = _pick("nc_cost")
    nc_cost = float(raw_nc) if raw_nc is not None else 0.0
    raw_start = str(_pick("start_date") or "").strip()[:10]
    start_date = raw_start if len(raw_start) == 10 else ("" if stage == -1 else today_iso)
    raw_end = str(_pick("end_date") or "").strip()[:10]
    end_date = raw_end if len(raw_end) == 10 else (start_date if stage == 3 else None)
    month_key = "" if stage == -1 else (start_date[:7] if len(start_date) >= 7 else now_dt.strftime("%Y-%m"))

    conn = get_shared_core_db(init_schema=True)
    try:
        proj_row = None
        if match_pid:
            proj_row = conn.execute("SELECT * FROM projects WHERE id = ?;", (match_pid,)).fetchone()
        if not proj_row and proj_name and proj_name.lower() not in ("chung", "vận hành chung", "general"):
            proj_row = conn.execute("SELECT * FROM projects WHERE LOWER(name) = LOWER(?);", (proj_name,)).fetchone()
            if not proj_row:
                pid = f"p_{uuid.uuid4().hex[:8]}"
                conn.execute(
                    """INSERT INTO projects (id, parent_project_id, name, project_type, status, status_entered_at, last_activity_at, created_at)
                       VALUES (?, NULL, ?, ?, 'active', ?, ?, ?);""",
                    (pid, proj_name, proj_type, now_iso, now_iso, now_iso),
                )
                proj_row = conn.execute("SELECT * FROM projects WHERE id = ?;", (pid,)).fetchone()
        if not proj_row:
            proj_row = conn.execute("SELECT * FROM projects WHERE id = 'proj_general';").fetchone()

        pid = proj_row["id"]
        pname = proj_row["name"]
        pstatus = proj_row["status"]

        # Project auto-reopen / activity rules (Core v2 spec)
        if 0 <= stage < 3 and pstatus != "active":
            is_closed = str(pstatus).startswith("closed")
            conn.execute(
                """UPDATE projects
                   SET status = 'active', status_entered_at = ?, last_activity_at = ?,
                       reopen_count = reopen_count + ?, closed_at = CASE WHEN ? THEN NULL ELSE closed_at END
                   WHERE id = ?;""",
                (now_iso, now_iso, 1 if is_closed else 0, 1 if is_closed else 0, pid),
            )
            conn.execute(
                "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'project', ?, ?, 'active', ?);",
                (uuid.uuid4().hex[:10], pid, pstatus, now_iso),
            )
        elif pstatus == "active":
            conn.execute("UPDATE projects SET last_activity_at = ? WHERE id = ?;", (now_iso, pid))

        task_id = _pick("task_id", "id")
        existing = conn.execute("SELECT * FROM tasks WHERE id = ?;", (task_id,)).fetchone() if task_id else None
        if not existing:
            raw_title = str(_pick("title") or "").strip()
            if raw_title and stage == -1:
                existing = conn.execute(
                    "SELECT * FROM tasks WHERE project_id = ? AND LOWER(TRIM(title)) = LOWER(?) ORDER BY updated_at DESC LIMIT 1;",
                    (pid, raw_title),
                ).fetchone()
        if existing:
            old_stage = int(existing["stage"] if existing["stage"] is not None else 1)
            existing_est = _opt_hours(existing["est_hours"])
            existing_act = _opt_hours(existing["act_hours"])
            new_est = est_h if est_h is not None else (existing_est if (existing_est is not None and existing_est > 0) else None)
            new_act = act_h if act_h is not None else (existing_act if (existing_act is not None and existing_act > 0) else None)
            new_kpi = kpi_code if _pick("kpi_code", "code") is not None else (existing["kpi_code"] or "DGN-RF")
            new_nc = nc_cost if raw_nc is not None else float(existing["nc_cost"] or 0.0)
            new_start = "" if stage == -1 else (raw_start if len(raw_start) == 10 else (existing["start_date"] or start_date))
            rel_at = None if stage == -1 else (now_iso if stage >= 3 else existing["released_at"])
            if len(raw_end) == 10:
                end_d = raw_end
            elif stage >= 3 and not existing["end_date"]:
                end_d = today_iso
            else:
                end_d = existing["end_date"]
            new_mk = "" if stage == -1 else ((existing["month_key"] or "").strip() or (new_start[:7] if len(new_start) >= 7 else month_key))
            conn.execute(
                """UPDATE tasks
                   SET stage = ?, est_hours = ?, act_hours = ?, stage_entered_at = ?,
                       released_at = ?, release_outcome = COALESCE(?, release_outcome),
                       kpi_code = ?, nc_cost = ?, start_date = ?, end_date = ?, month_key = ?, updated_at = ?
                   WHERE id = ?;""",
                (stage, new_est, new_act, now_iso if stage != old_stage else existing["stage_entered_at"],
                 rel_at, outcome, new_kpi, new_nc, new_start, end_d, new_mk, now_iso, existing["id"]),
            )
            if stage != old_stage:
                if stage == -1:
                    cols = {r[1] for r in conn.execute("PRAGMA table_info(tasks);").fetchall()}
                    if "backlog_nudge_count" in cols:
                        conn.execute("UPDATE tasks SET backlog_nudge_count = 0 WHERE id = ?;", (existing["id"],))
                conn.execute(
                    "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                    (uuid.uuid4().hex[:10], existing["id"], CORE_STAGE_NAMES.get(old_stage, "in_progress"), CORE_STAGE_NAMES.get(stage, "in_progress"), now_iso),
                )
            tid = existing["id"]
        else:
            tid = uuid.uuid4().hex[:8]
            title = str(_pick("title") or "Task mới").strip()
            rel_at = now_iso if stage >= 3 else None
            conn.execute(
                """INSERT INTO tasks (
                       id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                       stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                       release_outcome, created_at, kpi_code, nc_cost, start_date, end_date, month_key, updated_at
                   ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);""",
                (tid, pid, title, dur_tier, entry_mode, stage, est_h, act_h, now_iso, now_iso, rel_at,
                 outcome, now_iso, kpi_code, nc_cost, start_date, end_date, month_key, now_iso),
            )
            conn.execute(
                "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, NULL, ?, ?);",
                (uuid.uuid4().hex[:10], tid, CORE_STAGE_NAMES.get(stage, "in_progress"), now_iso),
            )

        for note in missed:
            conn.execute(
                """INSERT INTO missed_reqs (id, source_task_id, project_id, note, status, created_at)
                   VALUES (?, ?, ?, ?, 'open', ?);""",
                (uuid.uuid4().hex[:8], tid, pid, note, now_iso),
            )

        _mark_daily_checkin_reported(conn)
        conn.commit()

        # Store optional user stage_label locally for stage 2 display
        sl = db.setdefault("stage_labels", {})
        if stage == 2 and stage_label:
            sl[tid] = stage_label
        elif stage != 2 and tid in sl:
            sl.pop(tid, None)

        return tid, {"id": pid, "name": pname}
    finally:
        conn.close()

def _core_mutate_task_or_project(tid=None, pid=None, aid=""):
    """Apply Mochi task/project action directly to shared core.db."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    today_iso = dt.date.today().isoformat()
    conn = get_shared_core_db(init_schema=True)
    try:
        if tid:
            row = conn.execute("SELECT * FROM tasks WHERE id = ?;", (tid,)).fetchone()
            if row:
                cur_st = int(row["stage"] if row["stage"] is not None else 1)
                new_st = cur_st
                if aid == "drop_backlog_task":
                    conn.execute("DELETE FROM tasks WHERE id = ?;", (tid,))
                    conn.execute(
                        "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, 'backlog', 'dropped', ?);",
                        (uuid.uuid4().hex[:10], tid, now_iso),
                    )
                    conn.commit()
                    return
                if aid == "start_from_backlog":
                    new_st = 1
                    mk_now = today_iso[:7]
                    conn.execute(
                        "UPDATE tasks SET stage = ?, stage_entered_at = ?, started_at = COALESCE(started_at, ?), start_date = ?, month_key = ?, updated_at = ? WHERE id = ?;",
                        (new_st, now_iso, now_iso, today_iso, mk_now, now_iso, tid),
                    )
                    conn.execute(
                        "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                        (uuid.uuid4().hex[:10], tid, CORE_STAGE_NAMES.get(cur_st, "backlog"), CORE_STAGE_NAMES.get(new_st, "in_progress"), now_iso),
                    )
                    # Auto-reopen project if closed
                    proj_id_row = row["project_id"]
                    if proj_id_row and proj_id_row != "proj_general":
                        prow_b = conn.execute("SELECT status FROM projects WHERE id = ?;", (proj_id_row,)).fetchone()
                        if prow_b and str(prow_b["status"] or "") != "active":
                            old_ps = str(prow_b["status"])
                            is_cl = old_ps.startswith("closed")
                            conn.execute(
                                "UPDATE projects SET status = 'active', status_entered_at = ?, last_activity_at = ?, reopen_count = reopen_count + ?, closed_at = CASE WHEN ? THEN NULL ELSE closed_at END WHERE id = ?;",
                                (now_iso, now_iso, 1 if is_cl else 0, 1 if is_cl else 0, proj_id_row),
                            )
                    _mark_daily_checkin_reported(conn)
                    conn.commit()
                    return
                if aid == "next_stage":
                    new_st = min(3, cur_st + 1)
                elif aid == "prev_stage":
                    new_st = max(-1, cur_st - 1)
                elif aid in ("release", "release_clean", "release_task"):
                    new_st = 3
                elif aid in ("clear_missed", "create_missed_task", "wont_do"):
                    conn.execute(
                        "UPDATE missed_reqs SET status = 'wont_do', resolved_at = ? WHERE source_task_id = ? AND status = 'open';",
                        (now_iso, tid),
                    )
                    conn.execute("UPDATE tasks SET release_outcome = 'clean', updated_at = ? WHERE id = ?;", (now_iso, tid))
                if new_st != cur_st or aid in ("release", "release_clean", "release_task"):
                    if new_st == -1:
                        rel_at = None
                        end_d = row["end_date"]
                        mk = ""
                    elif cur_st >= 3 and new_st < 3:
                        rel_at = None
                        end_d = row["end_date"]
                        mk = (row["month_key"] or "").strip()
                        if not mk:
                            sd = (row["start_date"] or "").strip()
                            mk = sd[:7] if len(sd) >= 7 else today_iso[:7]
                    else:
                        rel_at = (row["released_at"] or now_iso) if new_st >= 3 else row["released_at"]
                        end_d = today_iso if (new_st >= 3 and not row["end_date"]) else row["end_date"]
                        mk = (row["month_key"] or "").strip()
                        if not mk:
                            sd = (row["start_date"] or "").strip()
                            mk = sd[:7] if len(sd) >= 7 else today_iso[:7]
                    stage_entered = now_iso if new_st != cur_st else row["stage_entered_at"]
                    rel_out = None if (new_st == -1 or (cur_st >= 3 and new_st < 3)) else row["release_outcome"]
                    conn.execute(
                        "UPDATE tasks SET stage = ?, stage_entered_at = ?, released_at = ?, release_outcome = ?, end_date = ?, month_key = ?, updated_at = ? WHERE id = ?;",
                        (new_st, stage_entered, rel_at, rel_out, end_d, mk, now_iso, tid),
                    )
                    if new_st != cur_st:
                        conn.execute(
                            "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                            (uuid.uuid4().hex[:10], tid, CORE_STAGE_NAMES.get(cur_st, "in_progress"), CORE_STAGE_NAMES.get(new_st, "in_progress"), now_iso),
                        )
                    if new_st >= 3:
                        _mark_daily_checkin_reported(conn)
                else:
                    conn.execute("UPDATE tasks SET updated_at = ? WHERE id = ?;", (now_iso, tid))
        if pid:
            prow = conn.execute("SELECT * FROM projects WHERE id = ?;", (pid,)).fetchone()
            if prow:
                old_p = prow["status"]
                new_p = None
                if aid == "park_project": new_p = "parked"
                elif aid == "close_project": new_p = "closed_completed"
                elif aid == "reopen_project": new_p = "active"
                elif aid == "drop_project": new_p = "closed_dropped"
                if new_p and new_p != old_p:
                    closed_at = now_iso if new_p.startswith("closed") else None
                    reopen_inc = 1 if (new_p == "active" and str(old_p).startswith("closed")) else 0
                    conn.execute(
                        "UPDATE projects SET status = ?, status_entered_at = ?, last_activity_at = ?, closed_at = ?, reopen_count = reopen_count + ? WHERE id = ?;",
                        (new_p, now_iso, now_iso, closed_at, reopen_inc, pid),
                    )
                    conn.execute(
                        "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'project', ?, ?, ?, ?);",
                        (uuid.uuid4().hex[:10], pid, old_p, new_p, now_iso),
                    )
        conn.commit()
    finally:
        conn.close()

def is_quiet_hours(now_dt=None):
    dt = now_dt or datetime.now()
    if dt.weekday() >= 5:
        return True
    mins = dt.hour * 60 + dt.minute
    return mins >= 21 * 60 or mins < 8 * 60 + 30

def compute_checkin_due(db, now_dt=None):
    dt = now_dt or datetime.now()
    if dt.weekday() >= 5:
        return None
    ck = db.get("checkin") or {}
    if int(ck.get("consecutive_ignored", 0)) >= 2:
        return None
    mins = dt.hour * 60 + dt.minute
    # Nhắc đầu ngày: lần đầu tiên mở Mochi trong ngày (trước 17:00)
    if mins < 17 * 60 and not ck.get("morning_asked"):
        return "morning"
    # Nhắc cuối ngày: đúng mốc 17:00 (trước Quiet Hours 21:00)
    if 17 * 60 <= mins < 21 * 60 and not ck.get("evening_asked"):
        return "evening"
    return None

def build_morning_brief(db, logs=None, now_dt=None):
    dt = now_dt or datetime.now()
    today_iso = dt.strftime("%Y-%m-%d")
    all_tasks = db.get("tasks", [])
    open_tasks = [t for t in all_tasks if 0 <= int(t.get("stage", 1)) < 3]
    backlog_tasks = [t for t in all_tasks if int(t.get("stage", 1)) == -1]
    nudge_list = logs if logs is not None else apply_stale_check(db)
    pending_nudges = [n for n in nudge_list if n.get("status") in ("unread", "read") and not n.get("stale")]
    sla_task_ids = {
        n.get("task_id")
        for n in pending_nudges
        if n.get("rule_code") in ("fast_track_cap", "task_stuck") and n.get("task_id")
    }

    overdue_tasks = []
    due_today_tasks = []
    missing_est_count = 0
    for t in open_tasks:
        end_d = str(t.get("end_date") or "").strip()[:10]
        tid = t.get("id")
        is_overdue = (bool(end_d) and end_d < today_iso) or (tid in sla_task_ids)
        if is_overdue:
            overdue_tasks.append(t)
        elif end_d and end_d == today_iso:
            due_today_tasks.append(t)
        if float(t.get("est_hours") or 0.0) <= 0.0:
            missing_est_count += 1

    logged_today_count = sum(
        1 for t in all_tasks
        if str(t.get("start_date") or "").strip()[:10] == today_iso
    )
    top_nudge = pending_nudges[0] if pending_nudges else None
    top_nudge_msg = ""
    if top_nudge:
        top_nudge_msg = (
            top_nudge.get("generated_message")
            or top_nudge.get("task_title")
            or top_nudge.get("project_name")
            or ""
        )

    due_mode = compute_checkin_due(db, now_dt=dt)
    brief_mode = due_mode if due_mode in ("morning", "evening") else ("evening" if dt.hour >= 17 else "morning")
    should_show = due_mode in ("morning", "evening")
    return {
        "should_show": should_show,
        "mode": brief_mode,
        "date_key": today_iso,
        "date_label": dt.strftime("%d/%m"),
        "open_count": len(open_tasks),
        "backlog_count": len(backlog_tasks),
        "logged_today_count": logged_today_count,
        "overdue_count": len(overdue_tasks),
        "overdue_titles": [t.get("title") or "Task không tên" for t in overdue_tasks[:2]],
        "due_today_count": len(due_today_tasks),
        "due_today_titles": [t.get("title") or "Task không tên" for t in due_today_tasks[:2]],
        "missing_est_count": missing_est_count,
        "pending_nudge_count": len(pending_nudges),
        "top_nudge_msg": top_nudge_msg,
    }

def apply_stale_check(db):
    tasks_by_id = {t.get("id"): t for t in db.get("tasks", [])}
    projs_by_id = {p.get("id"): p for p in db.get("projects", [])}
    out = []
    for n in db.get("nudge_logs", []):
        item = dict(n)
        if item.get("status") != "resolved":
            tid = item.get("task_id")
            pid = item.get("project_id")
            rc = item.get("rule_code", "")
            stale = False
            if tid and tid in tasks_by_id:
                t = tasks_by_id[tid]
                if rc in ("fast_track_cap", "task_stuck") and int(t.get("stage", 1)) >= 3:
                    stale = True
                if rc == "missed_req_untracked" and not t.get("missed_req_notes"):
                    stale = True
                if rc == "backlog_review" and int(t.get("stage", 1)) != -1:
                    stale = True
            if pid and pid in projs_by_id:
                p = projs_by_id[pid]
                p_st = str(p.get("status") or "")
                if rc in ("project_stale", "project_ready_to_close") and (p_st.startswith("closed") or p_st in ("closed", "dropped")):
                    stale = True
            item["stale"] = stale
            if stale:
                item["resolved_label"] = "Đã được cập nhật"
        out.append(item)
    return out



def build_core_payload(db):
    logs = apply_stale_check(db)
    pending = [n for n in logs if n.get("status") in ("unread", "read") and not n.get("stale")]
    unread = [n for n in pending if n.get("status") == "unread"]
    all_tasks = db.get("tasks", [])[:60]
    open_tasks = [t for t in all_tasks if 0 <= int(t.get("stage", 1)) < 3]
    backlog_tasks = [t for t in all_tasks if int(t.get("stage", 1)) == -1]
    return {
        "existing_projects": db.get("projects", []),
        "open_tasks": open_tasks,
        "backlog_tasks": backlog_tasks,
        "backlog_count": len(backlog_tasks),
        "all_tasks": all_tasks,
        "nudge_logs": logs[:40],
        "pending_nudge": unread[0] if unread else None,
        "unread_count": len(unread),
        "pending_count": len(pending),
        "checkin_due": compute_checkin_due(db),
        "morning_brief": build_morning_brief(db, logs=logs),
        "quiet_hours": is_quiet_hours(),
        "checkin": db.get("checkin", {}),
        "closed_groups": db.get("closed_groups") or {},
    }


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "_tv_proxy":
        _run_tv_proxy_server(int(sys.argv[2]))
        return

    if len(sys.argv) > 5 and sys.argv[1] == "_chup_choet":
        run_chup_choet_server(int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5])
        return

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

    if cmd == "vendor_three_js":
        try:
            vpath = Path(__file__).resolve().parent / "vendor" / "three.min.js"
            code = vpath.read_text(encoding="utf-8")
            print(json.dumps({"ok": True, "code": code}, ensure_ascii=False))
        except Exception as e:
            print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False))
        return

    if cmd == "clip_yt":
        clip = read_clipboard_text()
        url, vid = extract_youtube_id(clip)
        print(json.dumps({"ok": True, "url": url, "video_id": vid}, ensure_ascii=False))
        return

    if cmd == "booth_start":
        print(json.dumps(start_booth_server(), ensure_ascii=False))
        return

    if cmd == "booth_tunnel":
        print(json.dumps(start_booth_tunnel(), ensure_ascii=False))
        return

    if cmd == "booth_status":
        print(json.dumps(get_booth_status(), ensure_ascii=False))
        return

    if cmd == "booth_stop":
        print(json.dumps(stop_booth_server(), ensure_ascii=False))
        return

    if cmd == "yt_next":
        parts_n = arg.split(None, 1)
        vid_n = parts_n[0].strip() if parts_n else ""
        excl_raw = parts_n[1].strip() if len(parts_n) > 1 else ""
        exclude = {x.strip() for x in excl_raw.split(",") if x.strip()}
        if vid_n:
            exclude.add(vid_n)
        if not vid_n:
            print(json.dumps({"ok": False, "error": "missing_video_id"}, ensure_ascii=False))
            return
        base_cmd = ensure_ytdlp_cmd()
        mix_url = f"https://www.youtube.com/watch?v={vid_n}&list=RD{vid_n}"
        try:
            r = subprocess.run(
                base_cmd + ["--flat-playlist", "--playlist-end", "8", "--no-warnings", "--no-check-certificates", "--socket-timeout", "10", "-J", mix_url],
                capture_output=True, text=True, timeout=14
            )
            out = (r.stdout or "").strip()
            for ln in reversed(out.splitlines()):
                ln = ln.strip()
                if ln.startswith("{") and ln.endswith("}"):
                    info = json.loads(ln)
                    for ent in (info.get("entries") or []):
                        eid = str(ent.get("id") or "").strip()
                        if len(eid) == 11 and eid not in exclude:
                            print(json.dumps({
                                "ok": True,
                                "video_id": eid,
                                "url": f"https://www.youtube.com/watch?v={eid}",
                                "title": str(ent.get("title") or "Video tiếp theo")[:80],
                            }, ensure_ascii=False))
                            return
        except Exception:
            pass
        print(json.dumps({"ok": False, "error": "no_next_video"}, ensure_ascii=False))
        return

    if cmd == "yt_stream":
        force_fresh = False
        if arg.startswith("--fresh "):
            force_fresh = True
            arg = arg[8:].strip()
        url, vid = extract_youtube_id(arg)
        target_url = url or arg
        if not target_url:
            print(json.dumps({"ok": False, "error": "empty_url"}, ensure_ascii=False))
            return
        res = resolve_youtube_stream(target_url, force_fresh=force_fresh)
        res["url"] = target_url
        res["video_id"] = vid
        print(json.dumps(res, ensure_ascii=False))
        return

    if cmd == "sfx":
        spawn_sfx(arg or "click")
        print(json.dumps({"ok": True}))
        return

    if cmd == "music":
        if (arg or "").strip().lower() == "fast":
            print(json.dumps({
                "music": read_music_status(),
            }, ensure_ascii=False))
            return
        print(json.dumps({
            "music": read_music_status(),
            "active_app": read_active_app(),
            "task_board": read_task_board_snapshot(),
        }, ensure_ascii=False))
        return

    if cmd == "music_ctrl":
        parts = (arg or "play-pause").strip().split(None, 1)
        m_act = parts[0] if parts else "play-pause"
        m_target = parts[1].strip() if len(parts) > 1 else ""
        before = read_music_status()
        ok = control_music_playback(m_act, m_target)
        after = before
        act_low = m_act.lower()
        if ok:
            # Wait briefly in short ticks so Spotify/YouTube Music/Chrome can settle MPRIS state
            for _ in range(4):
                time.sleep(0.10)
                after = read_music_status()
                if act_low in ("next", "previous", "prev"):
                    if after.get("title") != before.get("title") or after.get("position", 0) < before.get("position", 0):
                        break
                else:
                    if after.get("playing") != before.get("playing"):
                        break
        else:
            after = read_music_status()
        print(json.dumps({
            "ok": ok,
            "music": after,
        }, ensure_ascii=False))
        return

    if cmd == "notify":
        title, _, body = arg.partition("|")
        ok = send_desktop_notification(title.strip() or "Pocket Pet 3D", body.strip() or "Mochi nhắc bạn nè!")
        print(json.dumps({"ok": ok}))
        return


    lock_f = _acquire_pet_lock()
    try:
        pet = apply_time_decay(load_pet())
        _run_pet_locked(cmd, arg, pet)
    finally:
        _release_pet_lock(lock_f)


def _run_pet_locked(cmd, arg, pet):
    sys_info = read_system_stats()
    tb_info = read_task_board_snapshot()
    notice = sync_task_board_rewards(pet, tb_info)

    # Check if an offline Pomodoro completed while window was closed
    if cmd not in ("focus_cancel", "focus_done", "focus_pause", "focus_resume"):
        f_done_msg = check_pending_focus(pet)
        if f_done_msg:
            notice = f_done_msg
            save_pet(pet)
    if notice:
        save_pet(pet)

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
        pet["focus_paused_sec"] = 0
        pet["sleeping"] = False
        notice = f"Tập trung {m} phút cùng {pet.get('name', 'Mochi')}!"
    elif cmd == "focus_pause":
        end_ts = float(pet.get("focus_end_ts", 0) or 0)
        if end_ts > 0:
            rem = max(1, int(round(end_ts - time.time())))
            pet["focus_paused_sec"] = rem
            pet["focus_end_ts"] = 0.0
    elif cmd == "focus_resume":
        rem = int(pet.get("focus_paused_sec", 0) or 0)
        if rem > 0:
            pet["focus_end_ts"] = time.time() + rem
            pet["focus_paused_sec"] = 0
            pet["sleeping"] = False
    elif cmd == "focus_cancel":
        pet["focus_end_ts"] = 0.0
        pet["focus_total_sec"] = 0
        pet["focus_paused_sec"] = 0
        notice = "Đã hủy phiên Pomodoro."
    elif cmd == "focus_done":
        had_active = float(pet.get("focus_end_ts", 0) or 0) > 0 or int(pet.get("focus_paused_sec", 0) or 0) > 0
        if had_active:
            m = clamp_focus_minutes(arg or (int(pet.get("focus_total_sec", 0) or 0) // 60) or pet.get("focus_minutes", 5))
            coins, xp = focus_reward_for(m)
            pet["focus_done"] = int(pet.get("focus_done", 0)) + 1
            pet["coins"] += coins
            pet["xp"] += xp
            pet["mood"] = clamp(pet["mood"] + 12)
            pet["focus_end_ts"] = 0.0
            pet["focus_total_sec"] = 0
            pet["focus_paused_sec"] = 0
            hq_msg = progress_hourly_quest(pet, "focus")
            send_desktop_notification(
                f"Pomodoro {m}p hoàn thành! 🎉",
                f"{pet.get('name', 'Mochi')} đã xong phiên tập trung (+{coins} Xu, +{xp} XP)",
            )
            notice = f"Xong Pomodoro {m}p! (+{coins} Xu, +{xp} XP)" + hq_msg
        else:
            notice = "Không có phiên Pomodoro đang chạy."
    elif cmd == "play":
        toks = arg.split()
        gname = toks[0].lower() if len(toks) >= 2 else "guess"
        try:
            raw_score = max(0, int(toks[-1])) if toks else 10
        except ValueError:
            raw_score = 0
        pts = compute_game_reward(gname, raw_score)
        pet["sleeping"] = False
        pet["traveling"] = False
        pet["mood"] = clamp(pet["mood"] + min(30, 8 + pts // 2))
        pet["energy"] = clamp(pet["energy"] - 8)
        gained_xp = max(4, pts // 3) if pts > 0 else 2
        pet["xp"] += gained_xp
        pet["coins"] = max(0, int(pet.get("coins", 0)) + pts)
        best_key = f"best_{gname}"
        if gname == "mines":
            if raw_score > 0:
                pet[best_key] = int(pet.get(best_key, 0)) + 1
        elif best_key in pet and raw_score > int(pet.get(best_key, 0)):
            pet[best_key] = raw_score
        notice = f"+{pts} Xu · +{gained_xp} XP" + progress_quest(pet, "play")
        cult = sync_cultivation_unlock_and_qi(pet)
        if cult.get("unlocked") and pts > 0:
            cinfo = cult_stage_info(cult.get("stage", 0))
            d_cnt = 2 if pts >= 25 else 1
            drops = roll_cult_drops(pet, count=d_cnt, bonus_boost_chance=0.24 if pts >= 25 else 0.14)
            qi_bonus = max(8, int(round(cinfo["qi_max"] * 0.05)))
            cult["qi"] = min(cinfo["qi_max"], int(cult.get("qi", 0)) + qi_bonus)
            d_txt = ", ".join(f"{v}×{CULT_ITEM_MAP[k]['icon']}{CULT_ITEM_MAP[k]['name']}" for k, v in drops.items())
            notice += f" · +{qi_bonus} Linh Khí · Nhặt {d_txt}!"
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
    elif cmd in ("buy_model", "equip_model", "buy_color", "equip_color", "buy_sticker", "equip_sticker"):
        item_id = arg.strip().lower()
        lv = 1 + int(pet.get("xp", 0)) // 25
        if cmd.endswith("_model"):
            cat, owned_key, eq_key, def_id, label = ALL_SHELL_MODELS, "shell_models", "equipped_model", "classic", "kiểu vỏ"
        elif cmd.endswith("_color"):
            cat, owned_key, eq_key, def_id, label = ALL_SHELL_COLORS, "shell_colors", "equipped_color", "mint", "màu vỏ"
        else:
            cat, owned_key, eq_key, def_id, label = ALL_SHELL_STICKERS, "shell_stickers", "equipped_sticker", "none", "sticker"
        owned = list(pet.get(owned_key, [def_id]))
        found = next((x for x in cat if x["id"] == item_id), None)
        if not found:
            notice = f"Không tìm thấy {label}!"
        elif found["price"] == 0 or item_id in owned:
            if item_id not in owned:
                owned.append(item_id)
                pet[owned_key] = owned
            pet[eq_key] = item_id
            notice = f"Đã đổi {label}: {found['name']}!"
        elif lv < found["min_lv"]:
            notice = f"Cần LV {found['min_lv']} để mở {found['name']}!"
        elif pet["coins"] < found["price"]:
            notice = f"Cần {found['price']} Xu để mua {found['name']}!"
        else:
            pet["coins"] -= found["price"]
            owned.append(item_id)
            pet[owned_key] = owned
            pet[eq_key] = item_id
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
    elif cmd == "set_charms":
        valid = {"mushroom", "berry", "donut", "star"}
        raw_c = arg.strip().lower()
        if raw_c in ("", "none", "off"):
            pet["charms"] = []
        else:
            picked_c = []
            for part in raw_c.split(","):
                cid = part.strip()
                if cid in valid and cid not in picked_c:
                    picked_c.append(cid)
            pet["charms"] = picked_c[:3]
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
        if pet.get("traveling"):
            dest = pet.get("travel_dest") or "Đà Lạt"
            pet["traveling"] = False
            pet["travel_dest"] = ""
            pet["hunger"] = max(pet["hunger"], 65.0)
            pet["mood"] = 95.0
            pet["energy"] = 90.0
            pet["coins"] += 10
            souvenirs = {
                "Đà Lạt": "mang dâu tây & bánh tráng nướng về tặng cậu nè",
                "Phú Quốc": "mang nước mắm & ngọc trai lấp lánh về nè",
                "Sapa": "mang mây trắng & đồ nướng Sapa về cho cậu nè",
                "Tokyo": "mang mochi trà xanh & bùa may mắn Tokyo về nè",
                "Đà Nẵng": "mang quà biển Mỹ Khê về tặng cậu nè",
            }
            gift_msg = souvenirs.get(dest, f"mang quà kỷ niệm từ {dest} về nè")
            notice = f"{pet.get('name', 'Mochi')} từ {dest} về nhà, {gift_msg} (+10 Xu)!"
        else:
            notice = f"{pet.get('name', 'Mochi')} đang ở nhà rồi mà~"
    elif cmd == "travel":
        pet["traveling"] = True
        pet["travel_dest"] = random.choice(TRAVEL_DESTS)
    elif cmd == "cultivate_meditate":
        cult = sync_cultivation_unlock_and_qi(pet)
        if not cult.get("unlocked"):
            notice = f"Cần đạt LV {CULT_UNLOCK_LEVEL} mới khai mở Linh Căn Tu Tiên nha!"
        elif pet["energy"] < 6:
            notice = "Hết Pin linh lực rồi! Cho Mochi ăn hoặc ngủ chút rồi đả tọa tiếp nha~"
        else:
            pet["sleeping"] = False
            pet["energy"] = clamp(pet["energy"] - 6)
            pet["mood"] = clamp(pet["mood"] + 4)
            info = cult_stage_info(cult.get("stage", 0))
            base_gain = max(24, int(round(info["qi_max"] * random.uniform(0.18, 0.28))))
            crit = random.random() < 0.18
            gain = int(round(base_gain * 1.65)) if crit else base_gain
            cult["qi"] = min(info["qi_max"], int(cult.get("qi", 0)) + gain)
            drop_txt = ""
            if random.random() < 0.30:
                drop_id = "linh_thach" if random.random() < 0.65 else "linh_thao"
                cult["bag"][drop_id] = int(cult["bag"].get(drop_id, 0)) + 1
                drop_txt = f" + nhặt 1 {CULT_ITEM_MAP[drop_id]['icon']}{CULT_ITEM_MAP[drop_id]['name']}"
            cult["last_event"] = {"kind": "meditate", "crit": crit, "qi_gain": gain, "ts": time.time()}
            notice = (f"✨ Đốn Ngộ! +{gain} Linh Khí{drop_txt}" if crit else f"🧘 Đả tọa tụ linh: +{gain} Linh Khí{drop_txt}")
            if cult["qi"] >= info["qi_max"]:
                notice += " (Tu Vi đã đầy — sẵn sàng Đột Phá!)"

    elif cmd == "cultivate_forage":
        cult = sync_cultivation_unlock_and_qi(pet)
        if not cult.get("unlocked"):
            notice = f"Cần đạt LV {CULT_UNLOCK_LEVEL} để vào Bí Cảnh tầm bảo!"
        elif pet["energy"] < 10:
            notice = "Thiếu Pin rồi! Nghỉ xíu hoặc ăn sushi rồi vào Bí Cảnh nha!"
        elif int(pet.get("coins", 0)) < 15:
            notice = "Cần 15 Xu lộ phí vào Bí Cảnh!"
        else:
            pet["sleeping"] = False
            pet["energy"] = clamp(pet["energy"] - 10)
            pet["coins"] = int(pet.get("coins", 0)) - 15
            info = cult_stage_info(cult.get("stage", 0))
            r_idx = info["realm_idx"]
            req_keys = list(info["req_items"].keys())
            eligible = [it["id"] for it in CULT_ITEMS if it["kind"] == "mat" and it["tier"] <= r_idx + 1]
            pool = req_keys * 3 + eligible
            drops = {}
            for _ in range(3 if random.random() < 0.35 else 2):
                picked = random.choice(pool)
                drops[picked] = drops.get(picked, 0) + 1
            if random.random() < 0.24:
                b_pick = "ho_tam_phu" if random.random() < 0.62 else "van_khi_dan"
                drops[b_pick] = drops.get(b_pick, 0) + 1
            for k, v in drops.items():
                cult["bag"][k] = int(cult["bag"].get(k, 0)) + v
            summary = ", ".join(f"{v}×{CULT_ITEM_MAP[k]['icon']}{CULT_ITEM_MAP[k]['name']}" for k, v in drops.items())
            cult["last_event"] = {"kind": "forage", "drops": drops, "ts": time.time()}
            notice = f"🗺️ Bí Cảnh thu hoạch: {summary}!"

    elif cmd == "cultivate_toggle":
        cult = sync_cultivation_unlock_and_qi(pet)
        what = (arg or "").strip().lower()
        if what == "talisman":
            cult["use_talisman"] = not bool(cult.get("use_talisman"))
            notice = "🧿 Đã bật Hộ Tâm Phù (+15% & giảm tụt Tu Vi)" if cult["use_talisman"] else "Đã tắt Hộ Tâm Phù"
        elif what == "luck_pill":
            cult["use_luck_pill"] = not bool(cult.get("use_luck_pill"))
            notice = "🍀 Đã bật Vận Khí Đan (+20% tỷ lệ đột phá)" if cult["use_luck_pill"] else "Đã tắt Vận Khí Đan"

    elif cmd == "cultivate_buy":
        cult = sync_cultivation_unlock_and_qi(pet)
        item_id = (arg or "").strip().lower()
        it = CULT_ITEM_MAP.get(item_id)
        if not it:
            notice = "Không tìm thấy linh vật này trong Tiên Bảo Các!"
        elif int(pet.get("coins", 0)) < it["price"]:
            notice = f"Cần {it['price']} Xu để mua {it['icon']} {it['name']}!"
        else:
            pet["coins"] = int(pet.get("coins", 0)) - it["price"]
            cult["bag"][item_id] = int(cult["bag"].get(item_id, 0)) + 1
            notice = f"🏺 Mua thành công 1 {it['icon']} {it['name']} (-{it['price']} Xu)!"

    elif cmd == "cultivate_break":
        cult = sync_cultivation_unlock_and_qi(pet)
        if not cult.get("unlocked"):
            notice = f"Cần đạt LV {CULT_UNLOCK_LEVEL} mới có thể Độ Kiếp Đột Phá!"
        else:
            info = cult_stage_info(cult.get("stage", 0))
            bag = cult["bag"]
            missing = [f"{CULT_ITEM_MAP[k]['icon']}{CULT_ITEM_MAP[k]['name']} ({int(bag.get(k,0))}/{v})" for k, v in info["req_items"].items() if int(bag.get(k, 0)) < v]
            if int(cult.get("qi", 0)) < info["qi_max"]:
                notice = f"Tu Vi chưa viên mãn ({int(cult.get('qi',0))}/{info['qi_max']})! Hãy Đả Tọa thêm nhé!"
            elif missing:
                notice = "Thiếu linh vật đột phá: " + ", ".join(missing)
            else:
                use_tal = bool(cult.get("use_talisman")) and int(bag.get("ho_tam_phu", 0)) > 0
                use_luck = bool(cult.get("use_luck_pill")) and int(bag.get("van_khi_dan", 0)) > 0
                for k, v in info["req_items"].items():
                    bag[k] = max(0, int(bag.get(k, 0)) - v)
                if use_tal:
                    bag["ho_tam_phu"] = max(0, int(bag.get("ho_tam_phu", 0)) - 1)
                if use_luck:
                    bag["van_khi_dan"] = max(0, int(bag.get("van_khi_dan", 0)) - 1)
                chance = min(95, info["base_rate"] + int(cult.get("pity", 0)) + (15 if use_tal else 0) + (20 if use_luck else 0))
                roll = random.randint(1, 100)
                if roll <= chance:
                    cult["stage"] = int(cult.get("stage", 0)) + 1
                    cult["qi"] = 0
                    cult["pity"] = 0
                    cult["successes"] = int(cult.get("successes", 0)) + 1
                    new_info = cult_stage_info(cult["stage"])
                    reward_coins = 80 if info["is_major"] else 30
                    pet["coins"] = int(pet.get("coins", 0)) + reward_coins
                    pet["mood"] = clamp(pet["mood"] + 25)
                    cult["last_event"] = {
                        "kind": "break_ok",
                        "is_major": info["is_major"],
                        "chance": chance,
                        "roll": roll,
                        "new_title": new_info["full_title"],
                        "ts": time.time(),
                    }
                    notice = (
                        f"⚡ PHI THĂNG THÀNH CÔNG! Bước vào {new_info['icon']} {new_info['full_title']} (+{reward_coins} Xu)!"
                        if info["is_major"]
                        else f"✨ Đột phá thành công! Lên {new_info['icon']} {new_info['full_title']} (+{reward_coins} Xu)!"
                    )
                else:
                    loss_ratio = 0.14 if use_tal else (0.34 if info["is_major"] else 0.25)
                    lost_qi = max(15, int(round(info["qi_max"] * loss_ratio)))
                    cult["qi"] = max(0, int(cult.get("qi", 0)) - lost_qi)
                    cult["pity"] = min(40, int(cult.get("pity", 0)) + 8)
                    cult["fails"] = int(cult.get("fails", 0)) + 1
                    pet["mood"] = clamp(pet["mood"] - 8)
                    fail_quips = [
                        "⚡ BÙM! Thiên Lôi đánh cháy xém bộ lông Mochi rồi!!",
                        "💀 Tẩu hỏa nhập ma vì mải hóng drama lúc độ kiếp!",
                        "🔥 Sét giật dựng tóc gáy, mất sạch đan dược rồi ní ơi!!",
                        "⚡ Độ kiếp xịt! May mà đạo tâm vẫn ngộ ra +8% tỷ lệ!",
                    ]
                    cult["last_event"] = {
                        "kind": "break_fail",
                        "is_major": info["is_major"],
                        "chance": chance,
                        "roll": roll,
                        "lost_qi": lost_qi,
                        "pity_now": cult["pity"],
                        "ts": time.time(),
                    }
                    notice = f"{random.choice(fail_quips)} (-{lost_qi} Tu Vi, +8% Đạo Tâm)"

    elif cmd == "cultivate_passive":
        cult = sync_cultivation_unlock_and_qi(pet)
        if cult.get("unlocked") and not pet.get("sleeping") and not pet.get("traveling"):
            info = cult_stage_info(cult.get("stage", 0))
            prev_qi = int(cult.get("qi", 0))
            if prev_qi < info["qi_max"]:
                gain = max(6, int(round(info["qi_max"] * random.uniform(0.055, 0.085))))
                cult["qi"] = min(info["qi_max"], prev_qi + gain)
                if prev_qi < info["qi_max"] and cult["qi"] >= info["qi_max"]:
                    notice = f"✨ Tu Vi viên mãn ({info['qi_max']}/{info['qi_max']})! Bấm ⚡ Đột Phá trên màn hình ngay nè!"

    elif cmd == "cultivate_pickup":
        cult = sync_cultivation_unlock_and_qi(pet)
        if cult.get("unlocked"):
            info = cult_stage_info(cult.get("stage", 0))
            item_id = (arg or "").strip().lower()
            if item_id in CULT_ITEM_MAP:
                cult["bag"][item_id] = int(cult["bag"].get(item_id, 0)) + 1
                it = CULT_ITEM_MAP[item_id]
                qi_bonus = max(5, int(round(info["qi_max"] * 0.03)))
                cult["qi"] = min(info["qi_max"], int(cult.get("qi", 0)) + qi_bonus)
                notice = f"✨ Nhặt được {it['icon']} {it['name']} (+{qi_bonus} Linh Khí)!"
            else:
                drops = roll_cult_drops(pet, count=1, bonus_boost_chance=0.15)
                d_txt = ", ".join(f"{v}×{CULT_ITEM_MAP[k]['icon']}{CULT_ITEM_MAP[k]['name']}" for k, v in drops.items())
                notice = f"✨ Nhặt được {d_txt}!"

    elif cmd == "cultivate_unlock_demo":
        if int(pet.get("xp", 0)) < CULT_UNLOCK_XP:
            pet["xp"] = CULT_UNLOCK_XP
        sync_cultivation_unlock_and_qi(pet)
        notice = "☯️ Linh Căn thức tỉnh! Mochi đã chính thức bước vào Luyện Khí Tầng 1!"

    elif cmd == "core_context":
        db = load_core_db()
        print(json.dumps({"ok": True, "core": build_core_payload(db)}, ensure_ascii=False))
        return

    elif cmd == "core_list_backlog":
        db = load_core_db()
        try:
            req = json.loads(arg or "{}")
        except Exception:
            req = {}
        filter_pid = str(req.get("projectId") or req.get("project_id") or "").strip()
        items = [
            t for t in db.get("tasks", [])
            if int(t.get("stage", 1)) == -1 and (not filter_pid or t.get("project_id") == filter_pid)
        ]
        print(json.dumps({"ok": True, "backlog": items, "count": len(items)}, ensure_ascii=False))
        return

    elif cmd == "core_ingest":
        db = load_core_db()
        try:
            parsed = json.loads(arg or "{}")
        except Exception:
            parsed = {}
        tid, proj = _core_upsert_project_and_task(parsed, db)
        db["checkin"]["user_reported_today"] = 1
        db["checkin"]["consecutive_ignored"] = 0
        save_core_db(db)
        db = load_core_db()
        task = next((t for t in db["tasks"] if t.get("id") == tid), None) or {"id": tid}
        stage = int(task.get("stage", 1))
        pet["coins"] = int(pet.get("coins", 0)) + 12
        pet["xp"] = int(pet.get("xp", 0)) + 8
        save_pet(pet)
        print(json.dumps({
            "ok": True,
            "task": task,
            "project": proj,
            "ask_next_step": (stage >= 3),
            "core": build_core_payload(db),
            "coins": pet["coins"],
        }, ensure_ascii=False))
        return

    elif cmd == "core_save_nudge":
        db = load_core_db()
        try:
            nd = json.loads(arg or "{}")
        except Exception:
            nd = {}
        nid = nd.get("id") or f"n_{int(time.time()*1000)%1000000}"
        existing = next((x for x in db["nudge_logs"] if x.get("id") == nid), None)
        if existing:
            existing["generated_message"] = nd.get("generated_message") or existing.get("generated_message", "")
        else:
            entry = {
                "id": nid,
                "rule_code": nd.get("rule_code") or "task_stuck",
                "task_id": nd.get("task_id"),
                "project_id": nd.get("project_id"),
                "title": nd.get("title") or "",
                "project_name": nd.get("project_name") or "",
                "generated_message": nd.get("generated_message") or "",
                "available_actions": nd.get("available_actions") or [],
                "status": "unread",
                "resolved_label": "",
                "created_at": nd.get("created_at") or datetime.now().isoformat(timespec="seconds"),
                "resolved_at": None,
            }
            db["nudge_logs"].insert(0, entry)
            db["nudge_logs"] = db["nudge_logs"][:50]
        save_core_db(db)
        print(json.dumps({"ok": True, "core": build_core_payload(db)}, ensure_ascii=False))
        return

    elif cmd == "core_exec_action":
        db = load_core_db()
        try:
            req = json.loads(arg or "{}")
        except Exception:
            req = {}
        nid = req.get("nudge_id")
        aid = req.get("action_id") or ""
        alabel = req.get("action_label") or aid
        now_str = datetime.now().strftime("%H:%M")
        target = next((x for x in db["nudge_logs"] if x.get("id") == nid), None)
        mutated = False
        if target and target.get("status") != "resolved":
            target["status"] = "resolved"
            target["resolved_at"] = datetime.now().isoformat(timespec="seconds")
            target["resolved_label"] = f"{alabel} · {now_str}"
            # Apply state mutation to linked task/project if present
            _core_mutate_task_or_project(target.get("task_id"), target.get("project_id"), aid)
            mutated = True
        save_core_db(db)
        db = load_core_db()
        if mutated:
            pet["coins"] = int(pet.get("coins", 0)) + 8
            pet["xp"] = int(pet.get("xp", 0)) + 5
        save_pet(pet)
        print(json.dumps({"ok": True, "core": build_core_payload(db), "coins": pet["coins"]}, ensure_ascii=False))
        return

    elif cmd == "core_task_action":
        db = load_core_db()
        try:
            req = json.loads(arg or "{}")
        except Exception:
            req = {}
        tid = req.get("task_id")
        pid = req.get("project_id")
        gkey = str(req.get("group_key") or "").strip().lower()
        aid = req.get("action_id") or "next_stage"
        mutated = False
        if tid or (pid and pid != "proj_general"):
            _core_mutate_task_or_project(tid=tid, pid=(pid if pid != "proj_general" else None), aid=aid)
            mutated = True
            if tid and aid in ("release", "release_clean", "release_task"):
                db["checkin"]["user_reported_today"] = 1
        if gkey:
            cg = db.setdefault("closed_groups", {})
            if aid in ("close_project", "drop_project"):
                cg[gkey] = True
                mutated = True
            elif aid == "reopen_project":
                cg.pop(gkey, None)
                mutated = True
        save_core_db(db)
        db = load_core_db()
        if mutated:
            pet["coins"] = int(pet.get("coins", 0)) + 6
            pet["xp"] = int(pet.get("xp", 0)) + 4
        save_pet(pet)
        print(json.dumps({"ok": True, "core": build_core_payload(db), "coins": pet["coins"]}, ensure_ascii=False))
        return

    elif cmd == "core_mark_read":
        db = load_core_db()
        nid = (arg or "").strip()
        for x in db["nudge_logs"]:
            if (not nid or x.get("id") == nid) and x.get("status") == "unread":
                x["status"] = "read"
        save_core_db(db)
        print(json.dumps({"ok": True, "core": build_core_payload(db)}, ensure_ascii=False))
        return

    elif cmd == "core_checkin_ack":
        db = load_core_db()
        mode = (arg or "").strip()
        if mode == "morning": db["checkin"]["morning_asked"] = True
        elif mode == "evening": db["checkin"]["evening_asked"] = True
        elif mode == "ignored": db["checkin"]["consecutive_ignored"] = int(db["checkin"].get("consecutive_ignored", 0)) + 1
        save_core_db(db)
        print(json.dumps({"ok": True, "core": build_core_payload(db)}, ensure_ascii=False))
        return

    elif cmd == "load_games":
        sg_path = DATA_DIR / "saved_games.json"
        games = {}
        if sg_path.exists():
            try:
                loaded = json.loads(sg_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    games = loaded
            except Exception:
                games = {}
        print(json.dumps({"ok": True, "games": games}, ensure_ascii=False))
        return

    elif cmd == "save_games":
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        sg_path = DATA_DIR / "saved_games.json"
        try:
            payload = json.loads(arg) if arg else {}
            if not isinstance(payload, dict):
                payload = {}
            sg_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            print(json.dumps({"ok": True, "count": len(payload)}, ensure_ascii=False))
        except Exception as e:
            print(json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False))
        return

    elif cmd == "funfact":
        print(json.dumps(get_daily_funfact(Path(__file__).resolve().parent), ensure_ascii=False))
        return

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
