"""Tu Tien (LV 50+) cultivation realms, Qi progression & drop tables."""
import random
import time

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

