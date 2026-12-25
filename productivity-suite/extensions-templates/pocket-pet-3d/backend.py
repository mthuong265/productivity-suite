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


# Local modular imports (stdlib-only)
_EXT_DIR = str(Path(__file__).resolve().parent)
if _EXT_DIR not in sys.path:
    sys.path.insert(0, _EXT_DIR)
from modules.catalog import *  # noqa: E402,F401,F403
from modules.core_db import *  # noqa: E402,F401,F403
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
        "theme": "xmas_village",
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
    if not pet.get("xmas_2026_gifted"):
        pet["xmas_2026_gifted"] = True
        pet["theme"] = "xmas_village"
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
        prefer_codec = "auto"
        skip_innertube = False
        while arg.startswith("--"):
            toks = arg.split(None, 1)
            flag = toks[0].lower()
            rest = toks[1].strip() if len(toks) > 1 else ""
            if flag == "--fresh":
                force_fresh = True
            elif flag == "--webm":
                prefer_codec = "webm"
            elif flag == "--h264":
                prefer_codec = "h264"
            elif flag == "--alt":
                skip_innertube = True
                force_fresh = True
            else:
                break
            arg = rest
        url, vid = extract_youtube_id(arg)
        target_url = url or arg
        if not target_url:
            print(json.dumps({"ok": False, "error": "empty_url"}, ensure_ascii=False))
            return
        res = resolve_youtube_stream(
            target_url,
            force_fresh=force_fresh,
            prefer_codec=prefer_codec,
            skip_innertube=skip_innertube,
        )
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
