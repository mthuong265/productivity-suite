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
    {"id": "bow",        "name": "Nơ hồng",        "kind": "acc"},
    {"id": "crown",      "name": "Vương miện",     "kind": "acc"},
    {"id": "shades",     "name": "Kính râm",       "kind": "acc"},
    {"id": "cap",        "name": "Mũ lưỡi trai",   "kind": "acc"},
    {"id": "headphones", "name": "Tai nghe",       "kind": "acc"},
    {"id": "halo",       "name": "Vòng thiên thần","kind": "acc"},
]

ALL_THEMES = [
    {"id": "pastel", "name": "Rừng Nấm",   "kind": "bg"},
    {"id": "beach",  "name": "Bãi biển",   "kind": "bg"},
    {"id": "meadow", "name": "Đồi hoa",    "kind": "bg"},
    {"id": "space",  "name": "Vũ trụ",     "kind": "bg"},
]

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
    return {"cpu": cpu_pct, "ram": ram_pct, "hour": hour, "period": period}


def read_task_board_snapshot():
    month_key = dt.date.today().strftime("%Y-%m")
    tb_file = TASK_BOARD_DIR / f"{month_key}.json"
    info = {"month": month_key, "count": 0, "total_act": 0.0, "latest_task": ""}
    if not tb_file.exists():
        return info
    try:
        tasks = json.loads(tb_file.read_text(encoding="utf-8"))
        if isinstance(tasks, list) and tasks:
            info["count"] = len(tasks)
            tot = 0.0
            for t in tasks:
                try:
                    tot += float(t.get("act") or 0)
                except Exception:
                    pass
            info["total_act"] = round(tot, 1)
            info["latest_task"] = str(tasks[-1].get("task") or "")[:36]
    except Exception:
        pass
    return info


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
        "themes": ["pastel"],
        "theme": "pastel",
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
    if pet.get("theme") == "plain":
        pet["theme"] = "pastel"
    themes = [t if t != "plain" else "pastel" for t in pet.get("themes", ["pastel"])]
    if "pastel" not in themes:
        themes.insert(0, "pastel")
    pet["themes"] = list(dict.fromkeys(themes))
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


def build_payload(pet, sys_info, tb_info, notice=""):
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
            "accessories": pet.get("accessories", []),
            "equipped": pet.get("equipped", "none"),
            "themes": pet.get("themes", ["pastel"]),
            "theme": pet.get("theme", "pastel"),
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
        },
        "task_board": tb_info,
        "all_accessories": ALL_ACCESSORIES,
        "all_themes": ALL_THEMES,
        "system": sys_info,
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
        q_msg = progress_quest(pet, "pet")
        notice = (f"{pet.get('name', 'Mochi')} thích lắm! ♥" + q_msg) if q_msg else f"{pet.get('name', 'Mochi')} thích lắm! ♥"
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
        notice = f"Xong Pomodoro {m}p! (+{coins} Xu, +{xp} XP)"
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
            notice = "Bạn đã sưu tầm đủ 100% đồ & phông nền!"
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
    elif cmd == "equip":
        item = arg.strip().lower()
        if item == "none" or item in pet.get("accessories", []):
            pet["equipped"] = item
            notice = "Đã tháo phụ kiện" if item == "none" else "Đã đổi phụ kiện!"
    elif cmd == "equip_bg":
        bg = arg.strip().lower()
        if bg in pet.get("themes", ["pastel"]):
            pet["theme"] = bg
            tname = next((t["name"] for t in ALL_THEMES if t["id"] == bg), bg)
            notice = f"Phòng: {tname}"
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
    print(json.dumps(build_payload(pet, sys_info, tb_info, notice=notice), ensure_ascii=False))


if __name__ == "__main__":
    main()
