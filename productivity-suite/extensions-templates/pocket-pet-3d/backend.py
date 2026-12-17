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

# ============================================================
# HỆ THỐNG TU TIÊN (LV 50+): 18 ĐẠI CẢNH GIỚI × 10 TẦNG = 180 CẤP
# ============================================================
CULT_UNLOCK_LEVEL = 50
CULT_UNLOCK_XP = (CULT_UNLOCK_LEVEL - 1) * 25  # 1225 XP -> LV 50

CULT_REALMS = [
    {"id": "luyen_khi",   "name": "Luyện Khí",            "short": "Luyện Khí",   "col": "#34d399", "glow": "#10b981", "icon": "🌿", "base_qi": 100,  "req_minor": {"linh_thach": 2}, "req_major": {"linh_thach": 5, "linh_thao": 2, "truc_co_dan": 1}, "rate_minor": 80, "rate_major": 58},
    {"id": "truc_co",     "name": "Trúc Cơ",              "short": "Trúc Cơ",     "col": "#38bdf8", "glow": "#0284c7", "icon": "💎", "base_qi": 150,  "req_minor": {"linh_thach": 3, "linh_thao": 1}, "req_major": {"linh_thach": 8, "truc_co_dan": 2, "yeu_dan": 1}, "rate_minor": 76, "rate_major": 54},
    {"id": "kim_dan",     "name": "Kim Đan",              "short": "Kim Đan",     "col": "#fbbf24", "glow": "#d97706", "icon": "☀️", "base_qi": 220,  "req_minor": {"linh_thach": 4, "truc_co_dan": 1}, "req_major": {"linh_thach": 10, "truc_co_dan": 2, "yeu_dan": 2}, "rate_minor": 72, "rate_major": 50},
    {"id": "nguyen_anh",  "name": "Nguyên Anh",           "short": "Nguyên Anh",  "col": "#c084fc", "glow": "#9333ea", "icon": "🔮", "base_qi": 300,  "req_minor": {"linh_thao": 3, "yeu_dan": 1}, "req_major": {"truc_co_dan": 3, "yeu_dan": 3, "thien_loi_thach": 1}, "rate_minor": 68, "rate_major": 46},
    {"id": "hoa_than",    "name": "Hóa Thần",             "short": "Hóa Thần",    "col": "#fb7185", "glow": "#e11d48", "icon": "🔥", "base_qi": 400,  "req_minor": {"yeu_dan": 2, "linh_thao": 3}, "req_major": {"yeu_dan": 4, "thien_loi_thach": 2, "linh_thach": 12}, "rate_minor": 64, "rate_major": 42},
    {"id": "luyen_hu",    "name": "Luyện Hư",             "short": "Luyện Hư",    "col": "#2dd4bf", "glow": "#0d9488", "icon": "🌀", "base_qi": 520,  "req_minor": {"yeu_dan": 2, "thien_loi_thach": 1}, "req_major": {"yeu_dan": 4, "thien_loi_thach": 3, "phuong_hoang_vu": 1}, "rate_minor": 61, "rate_major": 39},
    {"id": "hop_the",     "name": "Hợp Thể",              "short": "Hợp Thể",     "col": "#fb923c", "glow": "#ea580c", "icon": "☯️", "base_qi": 660,  "req_minor": {"thien_loi_thach": 2, "truc_co_dan": 2}, "req_major": {"thien_loi_thach": 4, "phuong_hoang_vu": 2, "yeu_dan": 4}, "rate_minor": 58, "rate_major": 36},
    {"id": "dai_thua",    "name": "Đại Thừa",             "short": "Đại Thừa",    "col": "#818cf8", "glow": "#4f46e5", "icon": "🌌", "base_qi": 820,  "req_minor": {"thien_loi_thach": 2, "phuong_hoang_vu": 1}, "req_major": {"thien_loi_thach": 5, "phuong_hoang_vu": 3, "tien_ngoc": 1}, "rate_minor": 55, "rate_major": 34},
    {"id": "do_kiep",     "name": "Độ Kiếp",              "short": "Độ Kiếp",     "col": "#facc15", "glow": "#ca8a04", "icon": "⚡", "base_qi": 1000, "req_minor": {"thien_loi_thach": 3, "phuong_hoang_vu": 1}, "req_major": {"thien_loi_thach": 6, "phuong_hoang_vu": 3, "tien_ngoc": 2}, "rate_minor": 52, "rate_major": 30},
    {"id": "dia_tien",    "name": "Địa Tiên",             "short": "Địa Tiên",    "col": "#4ade80", "glow": "#16a34a", "icon": "🪷", "base_qi": 1220, "req_minor": {"phuong_hoang_vu": 2, "tien_ngoc": 1}, "req_major": {"phuong_hoang_vu": 4, "tien_ngoc": 3, "thien_loi_thach": 4}, "rate_minor": 50, "rate_major": 29},
    {"id": "thien_tien",  "name": "Thiên Tiên",           "short": "Thiên Tiên",  "col": "#e2e8f0", "glow": "#94a3b8", "icon": "☁️", "base_qi": 1460, "req_minor": {"phuong_hoang_vu": 2, "tien_ngoc": 2}, "req_major": {"phuong_hoang_vu": 5, "tien_ngoc": 4, "hon_don_chau": 1}, "rate_minor": 48, "rate_major": 28},
    {"id": "chan_tien",   "name": "Chân Tiên",            "short": "Chân Tiên",   "col": "#22d3ee", "glow": "#0891b2", "icon": "✨", "base_qi": 1740, "req_minor": {"tien_ngoc": 2, "phuong_hoang_vu": 2}, "req_major": {"tien_ngoc": 5, "phuong_hoang_vu": 5, "hon_don_chau": 2}, "rate_minor": 46, "rate_major": 27},
    {"id": "huyen_tien",  "name": "Huyền Tiên",           "short": "Huyền Tiên",  "col": "#a855f7", "glow": "#7e22ce", "icon": "🌙", "base_qi": 2050, "req_minor": {"tien_ngoc": 3, "hon_don_chau": 1}, "req_major": {"tien_ngoc": 6, "hon_don_chau": 3, "phuong_hoang_vu": 4}, "rate_minor": 44, "rate_major": 26},
    {"id": "kim_tien",    "name": "Kim Tiên",             "short": "Kim Tiên",    "col": "#f59e0b", "glow": "#b45309", "icon": "👑", "base_qi": 2400, "req_minor": {"tien_ngoc": 4, "hon_don_chau": 1}, "req_major": {"tien_ngoc": 7, "hon_don_chau": 4, "thien_loi_thach": 5}, "rate_minor": 42, "rate_major": 25},
    {"id": "thai_at",     "name": "Thái Ất Kim Tiên",     "short": "Thái Ất",     "col": "#f472b6", "glow": "#db2777", "icon": "🌸", "base_qi": 2800, "req_minor": {"tien_ngoc": 4, "hon_don_chau": 2}, "req_major": {"tien_ngoc": 8, "hon_don_chau": 5, "phuong_hoang_vu": 5}, "rate_minor": 40, "rate_major": 24},
    {"id": "dai_la",      "name": "Đại La Kim Tiên",      "short": "Đại La",      "col": "#ec4899", "glow": "#be185d", "icon": "💫", "base_qi": 3250, "req_minor": {"tien_ngoc": 5, "hon_don_chau": 2}, "req_major": {"tien_ngoc": 9, "hon_don_chau": 6, "thien_loi_thach": 6}, "rate_minor": 38, "rate_major": 23},
    {"id": "chuan_thanh", "name": "Chuẩn Thánh",          "short": "Chuẩn Thánh", "col": "#6366f1", "glow": "#4338ca", "icon": "🔱", "base_qi": 3800, "req_minor": {"tien_ngoc": 6, "hon_don_chau": 3}, "req_major": {"tien_ngoc": 10, "hon_don_chau": 8, "phuong_hoang_vu": 6}, "rate_minor": 36, "rate_major": 22},
    {"id": "thanh_nhan",  "name": "Hỗn Nguyên Thánh Nhân","short": "Thánh Nhân",  "col": "#fde047", "glow": "#eab308", "icon": "🌟", "base_qi": 4500, "req_minor": {"tien_ngoc": 8, "hon_don_chau": 4}, "req_major": {"tien_ngoc": 12, "hon_don_chau": 10, "thien_loi_thach": 8}, "rate_minor": 34, "rate_major": 20},
]

CULT_ITEMS = [
    {"id": "linh_thach",      "name": "Linh Thạch",       "icon": "💎", "price": 18,  "tier": 0, "kind": "mat",   "desc": "Đá tụ linh khí cơ bản"},
    {"id": "linh_thao",       "name": "Cửu Diệp Thảo",    "icon": "🌿", "price": 26,  "tier": 0, "kind": "mat",   "desc": "Thảo dược luyện đan"},
    {"id": "truc_co_dan",     "name": "Trúc Cơ Đan",      "icon": "💊", "price": 55,  "tier": 0, "kind": "mat",   "desc": "Đan dược khai mở đạo cơ"},
    {"id": "yeu_dan",         "name": "Yêu Đan Ngàn Năm", "icon": "🔴", "price": 85,  "tier": 1, "kind": "mat",   "desc": "Nội đan linh thú cổ đại"},
    {"id": "thien_loi_thach", "name": "Thiên Lôi Thạch",  "icon": "⚡", "price": 120, "tier": 3, "kind": "mat",   "desc": "Hấp thu thiên lôi độ kiếp"},
    {"id": "phuong_hoang_vu", "name": "Phượng Hoàng Vũ",  "icon": "🪶", "price": 170, "tier": 5, "kind": "mat",   "desc": "Lông vũ bất tử thần điểu"},
    {"id": "tien_ngoc",       "name": "Tiên Ngọc Cửu Thiên","icon": "✨","price": 240, "tier": 7, "kind": "mat",   "desc": "Ngọc tiên giới thuần khiết"},
    {"id": "hon_don_chau",    "name": "Hỗn Độn Đạo Châu", "icon": "🔮", "price": 340, "tier": 10,"kind": "mat",   "desc": "Bảo châu khai thiên tích địa"},
    {"id": "ho_tam_phu",      "name": "Hộ Tâm Phù",       "icon": "🧿", "price": 65,  "tier": 0, "kind": "boost", "desc": "+15% tỷ lệ & giảm 50% tụt Tu Vi"},
    {"id": "van_khi_dan",     "name": "Vận Khí Đan",      "icon": "🍀", "price": 95,  "tier": 0, "kind": "boost", "desc": "+20% tỷ lệ đột phá kế tiếp"},
]
CULT_ITEM_MAP = {it["id"]: it for it in CULT_ITEMS}

def default_cultivation():
    return {
        "unlocked": False,
        "stage": 0,
        "qi": 0,
        "pity": 0,
        "fails": 0,
        "successes": 0,
        "use_talisman": False,
        "use_luck_pill": False,
        "last_xp_synced": CULT_UNLOCK_XP,
        "bag": {it["id"]: 0 for it in CULT_ITEMS},
        "last_event": None,
    }

def cult_stage_info(stage: int):
    st = max(0, int(stage))
    max_stages = len(CULT_REALMS) * 10
    if st >= max_stages:
        return {
            "stage": st,
            "realm_idx": len(CULT_REALMS) - 1,
            "realm_id": "chi_ton",
            "realm_name": "Chí Tôn Vô Thượng",
            "realm_short": "Chí Tôn",
            "sub_layer": st - max_stages + 1,
            "phase": "Vô Thượng",
            "full_title": f"Chí Tôn Vô Thượng · Trọng {st - max_stages + 1}",
            "col": "#fde047",
            "glow": "#f59e0b",
            "icon": "👑",
            "is_major": True,
            "qi_max": 5200 + (st - max_stages) * 600,
            "req_items": {"tien_ngoc": 10, "hon_don_chau": 8, "thien_loi_thach": 6},
            "base_rate": 18,
        }
    r_idx = st // 10
    sub = (st % 10) + 1
    r = CULT_REALMS[r_idx]
    phase = "Sơ Kỳ" if sub <= 3 else ("Trung Kỳ" if sub <= 6 else ("Hậu Kỳ" if sub <= 9 else "Đỉnh Phong"))
    is_major = (sub == 10)
    qi_max = int(round(r["base_qi"] * (1.0 + (sub - 1) * 0.22) * (1.35 if is_major else 1.0)))
    req_items = dict(r["req_major"] if is_major else r["req_minor"])
    if not is_major and sub >= 7:
        for k in list(req_items.keys()):
            req_items[k] = req_items[k] + 1
    base_rate = r["rate_major"] if is_major else max(28, r["rate_minor"] - (sub - 1) * 2)
    return {
        "stage": st,
        "realm_idx": r_idx,
        "realm_id": r["id"],
        "realm_name": r["name"],
        "realm_short": r["short"],
        "sub_layer": sub,
        "phase": phase,
        "full_title": f"{r['name']} · Tầng {sub} ({phase})" if not is_major else f"{r['name']} · Đỉnh Phong",
        "col": r["col"],
        "glow": r["glow"],
        "icon": r["icon"],
        "is_major": is_major,
        "qi_max": qi_max,
        "req_items": req_items,
        "base_rate": base_rate,
    }

def sync_cultivation_unlock_and_qi(pet):
    cult = pet.setdefault("cultivation", default_cultivation())
    if not isinstance(cult.get("bag"), dict):
        cult["bag"] = {it["id"]: 0 for it in CULT_ITEMS}
    for it in CULT_ITEMS:
        cult["bag"].setdefault(it["id"], 0)
    xp = int(pet.get("xp", 0))
    if not cult.get("unlocked") and xp >= CULT_UNLOCK_XP:
        cult["unlocked"] = True
        cult["last_xp_synced"] = xp
        cult["bag"]["linh_thach"] = int(cult["bag"].get("linh_thach", 0)) + 4
        cult["bag"]["linh_thao"] = int(cult["bag"].get("linh_thao", 0)) + 2
        cult["bag"]["ho_tam_phu"] = int(cult["bag"].get("ho_tam_phu", 0)) + 1
    elif cult.get("unlocked"):
        last_synced = int(cult.get("last_xp_synced", xp))
        if xp > last_synced:
            delta_xp = xp - last_synced
            info = cult_stage_info(cult.get("stage", 0))
            cult["qi"] = min(info["qi_max"], int(cult.get("qi", 0)) + delta_xp * 5)
            cult["last_xp_synced"] = xp
    return cult

def effective_level(pet) -> int:
    cult = pet.get("cultivation") or {}
    if cult.get("unlocked"):
        return CULT_UNLOCK_LEVEL + int(cult.get("stage", 0))
    return min(CULT_UNLOCK_LEVEL - 1, 1 + int(pet.get("xp", 0)) // 25)

def level_title(lv: int) -> str:
    if lv >= CULT_UNLOCK_LEVEL:
        info = cult_stage_info(lv - CULT_UNLOCK_LEVEL)
        return f"{info['realm_short']} T{info['sub_layer']}" if not info["is_major"] else f"{info['realm_short']} Đỉnh"
    if lv >= 45:
        return "Bán Bộ Tu Tiên"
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
                       WHERE month_key = ? AND (stage = 3 OR COALESCE(act_hours, 0) > 0)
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



def roll_cult_drops(pet, count=1, bonus_boost_chance=0.18):
    cult = sync_cultivation_unlock_and_qi(pet)
    info = cult_stage_info(cult.get("stage", 0))
    r_idx = info["realm_idx"]
    req_keys = list(info["req_items"].keys())
    eligible = [it["id"] for it in CULT_ITEMS if it["kind"] == "mat" and it["tier"] <= r_idx + 1]
    pool = req_keys * 3 + eligible
    drops = {}
    for _ in range(max(1, count)):
        picked = random.choice(pool)
        drops[picked] = drops.get(picked, 0) + 1
    if random.random() < bonus_boost_chance:
        b_pick = "ho_tam_phu" if random.random() < 0.62 else "van_khi_dan"
        drops[b_pick] = drops.get(b_pick, 0) + 1
    for k, v in drops.items():
        cult["bag"][k] = int(cult["bag"].get(k, 0)) + v
    return drops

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
        "system": sys_info,
        "music": music_info if music_info is not None else {"playing": False, "player": "", "title": "", "artist": ""},
        "notice": notice,
    }



# ============================================================
# MOCHI CORE BRIDGE (Shared SQLite core.db v2 + Local Nudge/Check-in)
# ============================================================
CORE_DB_PATH = DATA_DIR / "mochi_core.json"
CORE_STAGE_NAMES = {0: "research", 1: "in_progress", 2: "finalize", 3: "released"}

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
            est_hours REAL DEFAULT 0.0,
            act_hours REAL DEFAULT 0.0,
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
            month_key TEXT,
            updated_at TEXT,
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
    uv = conn.execute("PRAGMA user_version;").fetchone()[0]
    if int(uv or 0) < 2:
        cols = {r[1] for r in conn.execute("PRAGMA table_info(tasks);").fetchall()}
        alters = [
            ("kpi_code", "TEXT NOT NULL DEFAULT 'DGN-RF'"),
            ("nc_cost", "REAL NOT NULL DEFAULT 0.0"),
            ("start_date", "TEXT"),
            ("end_date", "TEXT"),
            ("month_key", "TEXT"),
            ("updated_at", "TEXT"),
        ]
        for cname, cdef in alters:
            if cname not in cols:
                conn.execute(f"ALTER TABLE tasks ADD COLUMN {cname} {cdef};")
        conn.execute("UPDATE stage_history SET from_state = 'finalize' WHERE from_state = 'upd_doc';")
        conn.execute("UPDATE stage_history SET to_state = 'finalize' WHERE to_state = 'upd_doc';")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key);")
        conn.execute("PRAGMA user_version = 2;")
    else:
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key);")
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
                    "stage_label": stage_labels.get(tid) if st == 2 else None,
                    "duration_tier": r["duration_tier"] or "fast_track",
                    "est_hours": float(r["est_hours"]) if r["est_hours"] is not None else 0.0,
                    "act_hours": float(r["act_hours"]) if r["act_hours"] is not None else 0.0,
                    "kpi_code": r["kpi_code"] or "DGN-RF",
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
        "checkin": db.get("checkin") or default_core_db()["checkin"],
    }
    CORE_DB_PATH.write_text(json.dumps(local_only, ensure_ascii=False, indent=2), encoding="utf-8")

def _core_upsert_project_and_task(parsed, db):
    """Write Mochi chat-ingested task & project directly into shared SQLite core.db (Core v2)."""
    now_dt = datetime.now()
    now_iso = now_dt.isoformat(timespec="seconds")
    today_iso = now_dt.date().isoformat()
    month_key = now_dt.strftime("%Y-%m")

    proj_name = (parsed.get("project_name") or "").strip()
    match_pid = parsed.get("project_match_id") or parsed.get("match_id")

    stage = int(parsed["stage"]) if parsed.get("stage") is not None else (3 if parsed.get("act_hours") is not None else 1)
    stage_label = (parsed.get("stage_label") or "").strip() or None
    entry_mode = parsed.get("entry_mode") or ("retroactive" if stage >= 3 else "live")
    est_h = float(parsed["est_hours"]) if parsed.get("est_hours") is not None else 0.0
    act_h = float(parsed["act_hours"]) if parsed.get("act_hours") is not None else 0.0
    dur_tier = parsed.get("duration_tier") or ("fast_track" if (0 < est_h <= 21) else "standard")
    missed = [str(x).strip() for x in (parsed.get("missed_req_notes") or []) if str(x).strip()]
    outcome = ("has_missed_reqs" if missed else (parsed.get("release_outcome") or "clean")) if stage >= 3 else None

    conn = get_shared_core_db(init_schema=True)
    try:
        proj_row = None
        if match_pid:
            proj_row = conn.execute("SELECT * FROM projects WHERE id = ?;", (match_pid,)).fetchone()
        if not proj_row and proj_name and proj_name.lower() not in ("chung", "vận hành chung", "general"):
            proj_row = conn.execute("SELECT * FROM projects WHERE LOWER(name) = LOWER(?);", (proj_name,)).fetchone()
            if not proj_row:
                pid = f"p_{uuid.uuid4().hex[:8]}"
                ptype = parsed.get("project_type") or "finite"
                conn.execute(
                    """INSERT INTO projects (id, parent_project_id, name, project_type, status, status_entered_at, last_activity_at, created_at)
                       VALUES (?, NULL, ?, ?, 'active', ?, ?, ?);""",
                    (pid, proj_name, ptype, now_iso, now_iso, now_iso),
                )
                proj_row = conn.execute("SELECT * FROM projects WHERE id = ?;", (pid,)).fetchone()
        if not proj_row:
            proj_row = conn.execute("SELECT * FROM projects WHERE id = 'proj_general';").fetchone()

        pid = proj_row["id"]
        pname = proj_row["name"]
        pstatus = proj_row["status"]

        # Project auto-reopen / activity rules (Core v2 spec)
        if stage < 3 and pstatus != "active":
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

        task_id = parsed.get("task_id")
        existing = conn.execute("SELECT * FROM tasks WHERE id = ?;", (task_id,)).fetchone() if task_id else None
        if existing:
            old_stage = int(existing["stage"] if existing["stage"] is not None else 1)
            new_est = est_h if parsed.get("est_hours") is not None else float(existing["est_hours"] or 0.0)
            new_act = act_h if parsed.get("act_hours") is not None else float(existing["act_hours"] or 0.0)
            rel_at = now_iso if stage >= 3 else existing["released_at"]
            end_d = today_iso if (stage >= 3 and not existing["end_date"]) else existing["end_date"]
            conn.execute(
                """UPDATE tasks
                   SET stage = ?, est_hours = ?, act_hours = ?, stage_entered_at = ?,
                       released_at = ?, release_outcome = COALESCE(?, release_outcome),
                       end_date = ?, updated_at = ?
                   WHERE id = ?;""",
                (stage, new_est, new_act, now_iso if stage != old_stage else existing["stage_entered_at"],
                 rel_at, outcome, end_d, now_iso, existing["id"]),
            )
            if stage != old_stage:
                conn.execute(
                    "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                    (uuid.uuid4().hex[:10], existing["id"], CORE_STAGE_NAMES.get(old_stage, "in_progress"), CORE_STAGE_NAMES.get(stage, "in_progress"), now_iso),
                )
            tid = existing["id"]
        else:
            tid = uuid.uuid4().hex[:8]
            title = (parsed.get("title") or "Task mới").strip()
            kpi_code = (parsed.get("kpi_code") or parsed.get("code") or "DGN-RF").strip()
            rel_at = now_iso if stage >= 3 else None
            conn.execute(
                """INSERT INTO tasks (
                       id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                       stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                       release_outcome, created_at, kpi_code, nc_cost, start_date, end_date, month_key, updated_at
                   ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.0, ?, ?, ?, ?);""",
                (tid, pid, title, dur_tier, entry_mode, stage, est_h, act_h, now_iso, now_iso, rel_at,
                 outcome, now_iso, kpi_code, today_iso, today_iso, month_key, now_iso),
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
                if aid == "next_stage":
                    new_st = min(3, cur_st + 1)
                elif aid == "prev_stage":
                    new_st = max(0, cur_st - 1)
                elif aid in ("release", "release_clean"):
                    new_st = 3
                elif aid in ("clear_missed", "create_missed_task", "wont_do"):
                    conn.execute(
                        "UPDATE missed_reqs SET status = 'wont_do', resolved_at = ? WHERE source_task_id = ? AND status = 'open';",
                        (now_iso, tid),
                    )
                    conn.execute("UPDATE tasks SET release_outcome = 'clean', updated_at = ? WHERE id = ?;", (now_iso, tid))
                if new_st != cur_st:
                    rel_at = now_iso if new_st >= 3 else row["released_at"]
                    end_d = today_iso if (new_st >= 3 and not row["end_date"]) else row["end_date"]
                    conn.execute(
                        "UPDATE tasks SET stage = ?, stage_entered_at = ?, released_at = ?, end_date = ?, updated_at = ? WHERE id = ?;",
                        (new_st, now_iso, rel_at, end_d, now_iso, tid),
                    )
                    conn.execute(
                        "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                        (uuid.uuid4().hex[:10], tid, CORE_STAGE_NAMES.get(cur_st, "in_progress"), CORE_STAGE_NAMES.get(new_st, "in_progress"), now_iso),
                    )
                    if new_st >= 3:
                        _mark_daily_checkin_reported(conn)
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
    open_live = [t for t in db.get("tasks", []) if t.get("stage", 1) < 3 and t.get("entry_mode") == "live"]
    if 8 * 60 + 30 <= mins <= 9 * 60 and not ck.get("morning_asked"):
        return "morning"
    if 17 * 60 <= mins <= 17 * 60 + 30 and not ck.get("evening_asked"):
        if int(ck.get("user_reported_today", 0)) == 0 and len(open_live) > 0:
            return "evening"
    return None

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
            if pid and pid in projs_by_id:
                p = projs_by_id[pid]
                if rc in ("project_stale", "project_ready_to_close") and p.get("status") in ("closed", "dropped"):
                    stale = True
            item["stale"] = stale
            if stale:
                item["resolved_label"] = "Đã được cập nhật"
        out.append(item)
    return out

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

def build_core_payload(db):
    logs = apply_stale_check(db)
    pending = [n for n in logs if n.get("status") in ("unread", "read") and not n.get("stale")]
    unread = [n for n in pending if n.get("status") == "unread"]
    all_tasks = db.get("tasks", [])[:60]
    open_tasks = [t for t in all_tasks if int(t.get("stage", 1)) < 3]
    return {
        "existing_projects": db.get("projects", []),
        "open_tasks": open_tasks,
        "all_tasks": all_tasks,
        "nudge_logs": logs[:40],
        "pending_nudge": unread[0] if unread else None,
        "unread_count": len(unread),
        "pending_count": len(pending),
        "checkin_due": compute_checkin_due(db),
        "quiet_hours": is_quiet_hours(),
        "checkin": db.get("checkin", {}),
    }


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "_tv_proxy":
        _run_tv_proxy_server(int(sys.argv[2]))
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

    if cmd == "clip_yt":
        clip = read_clipboard_text()
        url, vid = extract_youtube_id(clip)
        print(json.dumps({"ok": True, "url": url, "video_id": vid}, ensure_ascii=False))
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
        print(json.dumps({
            "music": read_music_status(),
            "active_app": read_active_app(),
            "task_board": read_task_board_snapshot(),
        }, ensure_ascii=False))
        return

    if cmd == "music_ctrl":
        ok = control_music_playback(arg or "play-pause")
        time.sleep(0.14)
        print(json.dumps({
            "ok": ok,
            "music": read_music_status(),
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
        if target:
            target["status"] = "resolved"
            target["resolved_at"] = datetime.now().isoformat(timespec="seconds")
            target["resolved_label"] = f"{alabel} · {now_str}"
            # Apply state mutation to linked task/project if present
            _core_mutate_task_or_project(target.get("task_id"), target.get("project_id"), aid)
        save_core_db(db)
        db = load_core_db()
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
        aid = req.get("action_id") or "next_stage"
        if tid:
            _core_mutate_task_or_project(tid=tid, aid=aid)
            if aid in ("release", "release_clean"):
                db["checkin"]["user_reported_today"] = 1
        save_core_db(db)
        db = load_core_db()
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

    elif cmd == "funfact":
        facts_path = Path(__file__).resolve().parent / "funfacts.json"
        facts = []
        if facts_path.exists():
            try:
                loaded = json.loads(facts_path.read_text(encoding="utf-8"))
                if isinstance(loaded, list):
                    facts = [f for f in loaded if isinstance(f, dict) and f.get("text")]
            except Exception:
                facts = []
        if not facts:
            print(json.dumps({"ok": False, "error": "Chưa có dữ liệu funfacts.json"}, ensure_ascii=False))
            return
        # Deterministic daily index in Vietnam timezone (UTC+7)
        vn_now = datetime.now(timezone(timedelta(hours=7)))
        date_key = vn_now.strftime("%Y-%m-%d")
        date_label = vn_now.strftime("%d/%m")
        day_num = vn_now.toordinal()
        total = len(facts)
        idx = day_num % total
        fact = facts[idx]
        print(json.dumps({
            "ok": True,
            "date": date_key,
            "date_label": date_label,
            "index": idx + 1,
            "total": total,
            "cat": fact.get("cat", "khoa_hoc"),
            "text": fact.get("text", ""),
        }, ensure_ascii=False))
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
