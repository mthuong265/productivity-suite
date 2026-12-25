"""Static catalogs for Pocket Pet 3D — Mochi (accessories, themes, auras, shells, stickers, forms, travel)."""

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
    {"id": "xmas_village", "name": "Giáng Sinh 🎄",    "kind": "bg"},
    {"id": "konbini_711",  "name": "Tiệm 7-Eleven",    "kind": "bg"},
    {"id": "sakura_bench", "name": "Ghế Đá Hoa Đào",   "kind": "bg"},
    {"id": "fuji_lawson",  "name": "Lawson Phú Sĩ",    "kind": "bg"},
    {"id": "pastel",       "name": "Rừng Nấm",         "kind": "bg"},
    {"id": "beach",        "name": "Bãi Biển",         "kind": "bg"},
    {"id": "meadow",       "name": "Đồi Hoa",          "kind": "bg"},
    {"id": "space",        "name": "Vũ Trụ",           "kind": "bg"},
    {"id": "office",       "name": "Phòng Deadline",   "kind": "bg"},
    {"id": "sky",          "name": "Trên Tầng Mây",    "kind": "bg"},
    {"id": "underwater",   "name": "Đáy Đại Dương",    "kind": "bg"},
    {"id": "volcano",      "name": "Miệng Núi Lửa",    "kind": "bg"},
    {"id": "fridge",       "name": "Trong Tủ Lạnh",    "kind": "bg"},
    {"id": "toilet",       "name": "Toilet VIP",       "kind": "bg"},
    {"id": "moon",         "name": "Mặt Trăng Phô Mai","kind": "bg"},
    {"id": "cafe",         "name": "Quán Cà Phê",      "kind": "bg"},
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

FORM_NAMES = {
    "egg":       "Trứng Pastel",
    "kitten":    "Mochi Bé",
    "royal":     "Mochi Hoàng Gia",
    "night_owl": "Mochi Cú Đêm",
    "cyber":     "Mochi Hacker",
    "rebel":     "Mochi Quạu",
}

TRAVEL_DESTS = ["Đà Lạt", "Phú Quốc", "Sapa", "Tokyo", "Đà Nẵng"]
