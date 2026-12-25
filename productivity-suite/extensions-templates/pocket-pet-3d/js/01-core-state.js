// ============================================================
// Pocket Pet 3D — Mochi | Module: 01-core-state.js
// Core State, Catalogs, Backend Bridge, Pomodoro & Tu Tiên (Cultivation)
// ============================================================
window.MochiModules = window.MochiModules || {
  loaded: [],
  errors: Object.create(null),
  markLoaded(name) { if (!this.loaded.includes(name)) this.loaded.push(name); },
  safeRun(name, fn) {
    try { const r = fn(); this.markLoaded(name); return r; }
    catch (err) {
      this.errors[name] = String(err && err.message ? err.message : err);
      console.error('[Mochi Module:' + name + '] Isolated error:', err);
      return null;
    }
  }
};
const THREE = window.THREE;
const stageEl = document.getElementById('stage');
const loadingEl = document.getElementById('loadingOverlay');
let _sceneReady = false;
let _pendingShellAppearance = null;
const SHELL_REGISTRY = Object.create(null);
const SHELL_BUILD_ERRORS = Object.create(null);
function safeBuildShell(id, fn) {
  try {
    fn();
    return true;
  } catch (err) {
    SHELL_BUILD_ERRORS[id] = String(err && err.message ? err.message : err);
    console.error('[Mochi Shell:' + id + '] Build failed (isolated, fallback -> classic):', err);
    return false;
  }
}

// ============================================================
// 1. STATE & BACKEND BRIDGE + PERSISTENT POMODORO
// ============================================================
const ALL_AURAS = [
  { id: 'none',       name: 'Tắt hào quang',  price: 0,   min_lv: 1,  col: '#64748b' },
  { id: 'sparkles',   name: 'Bụi Sao Tiên',   price: 80,  min_lv: 3,  col: '#fde047' },
  { id: 'sakura',     name: 'Hoa Anh Đào',    price: 120, min_lv: 6,  col: '#f9a8d4' },
  { id: 'flame',      name: 'Lửa Siêu Cấp',   price: 200, min_lv: 12, col: '#38bdf8' },
  { id: 'cyber_ring', name: 'Vòng Cyber',     price: 300, min_lv: 18, col: '#2dd4bf' },
  { id: 'galaxy',     name: 'Tinh Vân VIP',   price: 450, min_lv: 25, col: '#c084fc' },
  { id: 'deadline',   name: 'Cháy Deadline',  price: 180, min_lv: 5,  col: '#ef4444' },
  { id: 'mua_tien',   name: 'Mưa Tiền 500K',  price: 250, min_lv: 8,  col: '#22c55e' },
  { id: 'nhang_khoi', name: 'Khói Nhang Độ',  price: 350, min_lv: 15, col: '#f59e0b' },
];
const ALL_VIP_SHELLS = [
  { id: 'mint',           name: 'Bạc Hà (Mặc định)', price: 0,   min_lv: 1,  col: '#14b89c' },
  { id: 'matcha_shell',   name: 'Matcha Kem',        price: 90,  min_lv: 1,  col: '#84cc16' },
  { id: 'taro_shell',     name: 'Khoai Môn Sữa',     price: 100, min_lv: 1,  col: '#c084fc' },
  { id: 'coral_shell',    name: 'Cam Đào San Hô',    price: 110, min_lv: 2,  col: '#fb7185' },
  { id: 'midnight_shell', name: 'Xanh Đêm Đậm',      price: 140, min_lv: 4,  col: '#1e3a8a', face: 0xdbeafe },
  { id: 'sakura_shell',   name: 'Hồng Sakura',       price: 150, min_lv: 5,  col: '#f472b6', face: 0xfff1f2 },
  { id: 'sunset_grad',    name: 'Hoàng Hôn Đà Lạt',  price: 180, min_lv: 5,  col: '#f97316', grad: ['#f97316', '#ec4899', '#6366f1'] },
  { id: 'cotton_grad',    name: 'Kẹo Bông Pastel',   price: 190, min_lv: 6,  col: '#f9a8d4', grad: ['#f9a8d4', '#fde68a', '#93c5fd'], face: 0xfffdf7 },
  { id: 'aurora_grad',    name: 'Cực Quang Băng',    price: 210, min_lv: 8,  col: '#06b6d4', grad: ['#06b6d4', '#34d399', '#a855f7'] },
  { id: 'vapor_grad',     name: 'Vaporwave 90s',     price: 260, min_lv: 12, col: '#ec4899', grad: ['#ec4899', '#8b5cf6', '#06b6d4'], face: 0x1e1b4b },
  { id: 'sticker_kawaii', name: 'Sticker Kawaii',    price: 200, min_lv: 5,  col: '#f472b6', grad: ['#fbcfe8', '#fde68a'], face: 0xfff9f2, stickers: ['star_kawaii', 'strawberry', 'cat_paw', 'cloud_smile', 'heart_pixel'] },
  { id: 'sticker_boba',   name: 'Sticker Trà Sữa',   price: 220, min_lv: 7,  col: '#d6b287', grad: ['#d6b287', '#f5deb3'], face: 0xfdf6ec, stickers: ['boba_cup', 'flan', 'strawberry', 'smile_flower', 'star_kawaii'] },
  { id: 'sticker_saigon', name: 'Sticker Sài Gòn',   price: 240, min_lv: 8,  col: '#14b8a6', grad: ['#14b8a6', '#fbbf24'], face: 0xf8f0dc, stickers: ['ca_phe', 'banh_mi', 'vn_star', 'frog_cute', 'smile_flower'] },
  { id: 'sticker_y2k',    name: 'Sticker Y2K',       price: 260, min_lv: 10, col: '#38bdf8', grad: ['#38bdf8', '#c084fc', '#f472b6'], face: 0xf1f5f9, stickers: ['bolt_y2k', 'sparkle_y2k', 'disc_cd', 'heart_pixel', 'star_kawaii'] },
  { id: 'cyber_shell',    name: 'Carbon Neon',       price: 220, min_lv: 10, col: '#1e293b', face: 0x1e293b },
  { id: 'gold_shell',     name: 'Vàng 24K',          price: 280, min_lv: 15, col: '#eab308' },
  { id: 'holo_shell',     name: 'Pha Lê Bạc',        price: 380, min_lv: 22, col: '#cbd5e1', grad: ['#e2e8f0', '#bae6fd', '#f5d0fe'] },
  { id: 'retro_pro',      name: 'Retro Studio',      price: 320, min_lv: 10, col: '#e7dfd3' },
];
const ALL_SHELL_MODELS = [
  { id: 'classic',       name: 'Mẫu gốc',         price: 0,    min_lv: 1,  col: '#14b89c' },
  { id: 'desk_pc',       name: 'Máy Tính Bàn',    price: 600,  min_lv: 3,  col: '#8ec5ff' },
  { id: 'crt_tv',        name: 'TV Cổ Điển',      price: 1000, min_lv: 6,  col: '#cbd5e1' },
  { id: 'retro_pro',     name: 'Máy Retro',       price: 1600, min_lv: 10, col: '#e7dfd3' },
  { id: 'crystal_heart', name: 'Trái Tim Pha Lê', price: 2400, min_lv: 14, col: '#93c5fd' },
  { id: 'y2k_bear',      name: 'Gấu Y2K',         price: 3500, min_lv: 18, col: '#c8beb3' },
];
const ALL_SHELL_COLORS = [
  { id: 'mint',           name: 'Bạc Hà',           price: 0,    min_lv: 1,  col: '#14b89c' },
  { id: 'sky_blue',       name: 'Xanh Bầu Trời',    price: 220,  min_lv: 1,  col: '#8ec5ff', face: 0xeff6ff },
  { id: 'matcha_shell',   name: 'Matcha Kem',       price: 260,  min_lv: 2,  col: '#84cc16' },
  { id: 'taro_shell',     name: 'Khoai Môn Sữa',    price: 320,  min_lv: 3,  col: '#c084fc' },
  { id: 'coral_shell',    name: 'Cam Đào San Hô',   price: 400,  min_lv: 4,  col: '#fb7185' },
  { id: 'midnight_shell', name: 'Xanh Đêm Đậm',     price: 520,  min_lv: 5,  col: '#1e3a8a', face: 0xdbeafe },
  { id: 'sakura_shell',   name: 'Hồng Sakura',      price: 650,  min_lv: 6,  col: '#f472b6', face: 0xfff1f2 },
  { id: 'sunset_grad',    name: 'Hoàng Hôn Đà Lạt', price: 850,  min_lv: 8,  col: '#f97316', grad: ['#f97316', '#ec4899', '#6366f1'] },
  { id: 'cotton_grad',    name: 'Kẹo Bông Pastel',  price: 1050, min_lv: 10, col: '#f9a8d4', grad: ['#f9a8d4', '#fde68a', '#93c5fd'], face: 0xfffdf7 },
  { id: 'aurora_grad',    name: 'Cực Quang Băng',   price: 1300, min_lv: 12, col: '#06b6d4', grad: ['#06b6d4', '#34d399', '#a855f7'] },
  { id: 'cyber_shell',    name: 'Carbon Neon',      price: 1550, min_lv: 14, col: '#1e293b', face: 0x1e293b },
  { id: 'vapor_grad',     name: 'Vaporwave 90s',    price: 1850, min_lv: 16, col: '#ec4899', grad: ['#ec4899', '#8b5cf6', '#06b6d4'], face: 0x1e1b4b },
  { id: 'gold_shell',     name: 'Vàng 24K',         price: 2400, min_lv: 20, col: '#eab308' },
  { id: 'holo_shell',     name: 'Pha Lê Bạc',       price: 3200, min_lv: 25, col: '#cbd5e1', grad: ['#e2e8f0', '#bae6fd', '#f5d0fe'] },
];
const ALL_SHELL_STICKERS = [
  { id: 'none',           name: 'Không dán',       price: 0,    min_lv: 1,  col: '#94a3b8', stickers: [] },
  { id: 'sticker_kawaii', name: 'Sticker Kawaii',  price: 350,  min_lv: 2,  col: '#f472b6', stickers: ['star_kawaii', 'strawberry', 'cat_paw', 'cloud_smile', 'heart_pixel'] },
  { id: 'sticker_boba',   name: 'Sticker Trà Sữa', price: 550,  min_lv: 5,  col: '#d6b287', stickers: ['boba_cup', 'flan', 'strawberry', 'smile_flower', 'star_kawaii'] },
  { id: 'sticker_saigon', name: 'Sticker Sài Gòn', price: 850,  min_lv: 8,  col: '#14b8a6', stickers: ['ca_phe', 'banh_mi', 'vn_star', 'frog_cute', 'smile_flower'] },
  { id: 'sticker_y2k',    name: 'Sticker Y2K',     price: 1250, min_lv: 12, col: '#38bdf8', stickers: ['bolt_y2k', 'sparkle_y2k', 'disc_cd', 'heart_pixel', 'star_kawaii'] },
];
let shellSubTab = 'models'; // 'models' | 'colors' | 'stickers'


// ============================================================
// HỆ THỐNG TU TIÊN (LV 50+): 18 ĐẠI CẢNH GIỚI × 10 TẦNG = 180 CẤP
// ============================================================
const CULT_UNLOCK_LV = 50;
const CULT_REALMS_UI = [
  { id: 'luyen_khi',   name: 'Luyện Khí',             short: 'Luyện Khí',   col: '#34d399', glow: '#10b981', icon: '🌿', base_qi: 100,  req_minor: { linh_thach: 2 }, req_major: { linh_thach: 5, linh_thao: 2, truc_co_dan: 1 }, rate_minor: 80, rate_major: 58 },
  { id: 'truc_co',     name: 'Trúc Cơ',               short: 'Trúc Cơ',     col: '#38bdf8', glow: '#0284c7', icon: '💎', base_qi: 150,  req_minor: { linh_thach: 3, linh_thao: 1 }, req_major: { linh_thach: 8, truc_co_dan: 2, yeu_dan: 1 }, rate_minor: 76, rate_major: 54 },
  { id: 'kim_dan',     name: 'Kim Đan',               short: 'Kim Đan',     col: '#fbbf24', glow: '#d97706', icon: '☀️', base_qi: 220,  req_minor: { linh_thach: 4, truc_co_dan: 1 }, req_major: { linh_thach: 10, truc_co_dan: 2, yeu_dan: 2 }, rate_minor: 72, rate_major: 50 },
  { id: 'nguyen_anh',  name: 'Nguyên Anh',            short: 'Nguyên Anh',  col: '#c084fc', glow: '#9333ea', icon: '🔮', base_qi: 300,  req_minor: { linh_thao: 3, yeu_dan: 1 }, req_major: { truc_co_dan: 3, yeu_dan: 3, thien_loi_thach: 1 }, rate_minor: 68, rate_major: 46 },
  { id: 'hoa_than',    name: 'Hóa Thần',              short: 'Hóa Thần',    col: '#fb7185', glow: '#e11d48', icon: '🔥', base_qi: 400,  req_minor: { yeu_dan: 2, linh_thao: 3 }, req_major: { yeu_dan: 4, thien_loi_thach: 2, linh_thach: 12 }, rate_minor: 64, rate_major: 42 },
  { id: 'luyen_hu',    name: 'Luyện Hư',              short: 'Luyện Hư',    col: '#2dd4bf', glow: '#0d9488', icon: '🌀', base_qi: 520,  req_minor: { yeu_dan: 2, thien_loi_thach: 1 }, req_major: { yeu_dan: 4, thien_loi_thach: 3, phuong_hoang_vu: 1 }, rate_minor: 61, rate_major: 39 },
  { id: 'hop_the',     name: 'Hợp Thể',               short: 'Hợp Thể',     col: '#fb923c', glow: '#ea580c', icon: '☯️', base_qi: 660,  req_minor: { thien_loi_thach: 2, truc_co_dan: 2 }, req_major: { thien_loi_thach: 4, phuong_hoang_vu: 2, yeu_dan: 4 }, rate_minor: 58, rate_major: 36 },
  { id: 'dai_thua',    name: 'Đại Thừa',              short: 'Đại Thừa',    col: '#818cf8', glow: '#4f46e5', icon: '🌌', base_qi: 820,  req_minor: { thien_loi_thach: 2, phuong_hoang_vu: 1 }, req_major: { thien_loi_thach: 5, phuong_hoang_vu: 3, tien_ngoc: 1 }, rate_minor: 55, rate_major: 34 },
  { id: 'do_kiep',     name: 'Độ Kiếp',               short: 'Độ Kiếp',     col: '#facc15', glow: '#ca8a04', icon: '⚡', base_qi: 1000, req_minor: { thien_loi_thach: 3, phuong_hoang_vu: 1 }, req_major: { thien_loi_thach: 6, phuong_hoang_vu: 3, tien_ngoc: 2 }, rate_minor: 52, rate_major: 30 },
  { id: 'dia_tien',    name: 'Địa Tiên',              short: 'Địa Tiên',    col: '#4ade80', glow: '#16a34a', icon: '🪷', base_qi: 1220, req_minor: { phuong_hoang_vu: 2, tien_ngoc: 1 }, req_major: { phuong_hoang_vu: 4, tien_ngoc: 3, thien_loi_thach: 4 }, rate_minor: 50, rate_major: 29 },
  { id: 'thien_tien',  name: 'Thiên Tiên',            short: 'Thiên Tiên',  col: '#e2e8f0', glow: '#94a3b8', icon: '☁️', base_qi: 1460, req_minor: { phuong_hoang_vu: 2, tien_ngoc: 2 }, req_major: { phuong_hoang_vu: 5, tien_ngoc: 4, hon_don_chau: 1 }, rate_minor: 48, rate_major: 28 },
  { id: 'chan_tien',   name: 'Chân Tiên',             short: 'Chân Tiên',   col: '#22d3ee', glow: '#0891b2', icon: '✨', base_qi: 1740, req_minor: { tien_ngoc: 2, phuong_hoang_vu: 2 }, req_major: { tien_ngoc: 5, phuong_hoang_vu: 5, hon_don_chau: 2 }, rate_minor: 46, rate_major: 27 },
  { id: 'huyen_tien',  name: 'Huyền Tiên',            short: 'Huyền Tiên',  col: '#a855f7', glow: '#7e22ce', icon: '🌙', base_qi: 2050, req_minor: { tien_ngoc: 3, hon_don_chau: 1 }, req_major: { tien_ngoc: 6, hon_don_chau: 3, phuong_hoang_vu: 4 }, rate_minor: 44, rate_major: 26 },
  { id: 'kim_tien',    name: 'Kim Tiên',              short: 'Kim Tiên',    col: '#f59e0b', glow: '#b45309', icon: '👑', base_qi: 2400, req_minor: { tien_ngoc: 4, hon_don_chau: 1 }, req_major: { tien_ngoc: 7, hon_don_chau: 4, thien_loi_thach: 5 }, rate_minor: 42, rate_major: 25 },
  { id: 'thai_at',     name: 'Thái Ất Kim Tiên',      short: 'Thái Ất',     col: '#f472b6', glow: '#db2777', icon: '🌸', base_qi: 2800, req_minor: { tien_ngoc: 4, hon_don_chau: 2 }, req_major: { tien_ngoc: 8, hon_don_chau: 5, phuong_hoang_vu: 5 }, rate_minor: 40, rate_major: 24 },
  { id: 'dai_la',      name: 'Đại La Kim Tiên',       short: 'Đại La',      col: '#ec4899', glow: '#be185d', icon: '💫', base_qi: 3250, req_minor: { tien_ngoc: 5, hon_don_chau: 2 }, req_major: { tien_ngoc: 9, hon_don_chau: 6, thien_loi_thach: 6 }, rate_minor: 38, rate_major: 23 },
  { id: 'chuan_thanh', name: 'Chuẩn Thánh',           short: 'Chuẩn Thánh', col: '#6366f1', glow: '#4338ca', icon: '🔱', base_qi: 3800, req_minor: { tien_ngoc: 6, hon_don_chau: 3 }, req_major: { tien_ngoc: 10, hon_don_chau: 8, phuong_hoang_vu: 6 }, rate_minor: 36, rate_major: 22 },
  { id: 'thanh_nhan',  name: 'Hỗn Nguyên Thánh Nhân', short: 'Thánh Nhân',  col: '#fde047', glow: '#eab308', icon: '🌟', base_qi: 4500, req_minor: { tien_ngoc: 8, hon_don_chau: 4 }, req_major: { tien_ngoc: 12, hon_don_chau: 10, thien_loi_thach: 8 }, rate_minor: 34, rate_major: 20 },
];
const CULT_ITEMS_UI = [
  { id: 'linh_thach',      name: 'Linh Thạch',        icon: '💎', price: 18,  tier: 0, kind: 'mat' },
  { id: 'linh_thao',       name: 'Cửu Diệp Thảo',     icon: '🌿', price: 26,  tier: 0, kind: 'mat' },
  { id: 'truc_co_dan',     name: 'Trúc Cơ Đan',       icon: '💊', price: 55,  tier: 0, kind: 'mat' },
  { id: 'yeu_dan',         name: 'Yêu Đan Ngàn Năm',  icon: '🔴', price: 85,  tier: 1, kind: 'mat' },
  { id: 'thien_loi_thach', name: 'Thiên Lôi Thạch',   icon: '⚡', price: 120, tier: 3, kind: 'mat' },
  { id: 'phuong_hoang_vu', name: 'Phượng Hoàng Vũ',   icon: '🪶', price: 170, tier: 5, kind: 'mat' },
  { id: 'tien_ngoc',       name: 'Tiên Ngọc',         icon: '✨', price: 240, tier: 7, kind: 'mat' },
  { id: 'hon_don_chau',    name: 'Hỗn Độn Châu',      icon: '🔮', price: 340, tier: 10, kind: 'mat' },
  { id: 'ho_tam_phu',      name: 'Hộ Tâm Phù',        icon: '🧿', price: 65,  tier: 0, kind: 'boost' },
  { id: 'van_khi_dan',     name: 'Vận Khí Đan',       icon: '🍀', price: 95,  tier: 0, kind: 'boost' },
];
const CULT_ITEM_BY_ID = Object.fromEntries(CULT_ITEMS_UI.map(i => [i.id, i]));

function getCultStageInfoUI(stage) {
  const st = Math.max(0, Math.floor(stage || 0));
  const maxSt = CULT_REALMS_UI.length * 10;
  if (st >= maxSt) {
    return {
      stage: st, realm_idx: CULT_REALMS_UI.length - 1, realm_name: 'Chí Tôn Vô Thượng', realm_short: 'Chí Tôn',
      sub_layer: st - maxSt + 1, phase: 'Vô Thượng', full_title: `Chí Tôn Vô Thượng · Trọng ${st - maxSt + 1}`,
      col: '#fde047', glow: '#f59e0b', icon: '👑', is_major: true,
      qi_max: 5200 + (st - maxSt) * 600, req_items: { tien_ngoc: 10, hon_don_chau: 8, thien_loi_thach: 6 }, base_rate: 18,
    };
  }
  const rIdx = Math.floor(st / 10);
  const sub = (st % 10) + 1;
  const r = CULT_REALMS_UI[rIdx];
  const phase = sub <= 3 ? 'Sơ Kỳ' : (sub <= 6 ? 'Trung Kỳ' : (sub <= 9 ? 'Hậu Kỳ' : 'Đỉnh Phong'));
  const is_major = sub === 10;
  const qi_max = Math.round(r.base_qi * (1 + (sub - 1) * 0.22) * (is_major ? 1.35 : 1));
  const req_items = { ...(is_major ? r.req_major : r.req_minor) };
  if (!is_major && sub >= 7) {
    Object.keys(req_items).forEach(k => { req_items[k] += 1; });
  }
  const base_rate = is_major ? r.rate_major : Math.max(28, r.rate_minor - (sub - 1) * 2);
  return {
    stage: st, realm_idx: rIdx, realm_name: r.name, realm_short: r.short, sub_layer: sub, phase,
    full_title: is_major ? `${r.name} · Đỉnh Phong` : `${r.name} · Tầng ${sub} (${phase})`,
    col: r.col, glow: r.glow, icon: r.icon, is_major, qi_max, req_items, base_rate,
  };
}

function ensureClientCultivation(p) {
  if (!p.cultivation) {
    const bag = {};
    CULT_ITEMS_UI.forEach(it => { bag[it.id] = 0; });
    p.cultivation = {
      unlocked: p.level >= CULT_UNLOCK_LV, unlock_lv: CULT_UNLOCK_LV, stage: Math.max(0, p.level - CULT_UNLOCK_LV),
      total_stages: CULT_REALMS_UI.length * 10, qi: 0, qi_max: 100, pity: 0, fails: 0, successes: 0,
      use_talisman: false, use_luck_pill: false, bag, info: getCultStageInfoUI(0),
      effective_rate: 80, has_mats: false, can_break: false, last_event: null,
    };
  }
  const c = p.cultivation;
  if (!c.bag) { c.bag = {}; CULT_ITEMS_UI.forEach(it => { c.bag[it.id] = 0; }); }
  if (!c.unlocked && p.level >= CULT_UNLOCK_LV) {
    c.unlocked = true;
    c.bag.linh_thach = (c.bag.linh_thach || 0) + 4;
    c.bag.linh_thao = (c.bag.linh_thao || 0) + 2;
    c.bag.ho_tam_phu = (c.bag.ho_tam_phu || 0) + 1;
  }
  const info = getCultStageInfoUI(c.stage || 0);
  c.info = info;
  c.qi_max = info.qi_max;
  const useTal = Boolean(c.use_talisman) && (c.bag.ho_tam_phu || 0) > 0;
  const useLuck = Boolean(c.use_luck_pill) && (c.bag.van_khi_dan || 0) > 0;
  c.use_talisman = useTal;
  c.use_luck_pill = useLuck;
  c.effective_rate = Math.min(95, info.base_rate + (c.pity || 0) + (useTal ? 15 : 0) + (useLuck ? 20 : 0));
  c.has_mats = Object.entries(info.req_items).every(([k, v]) => (c.bag[k] || 0) >= v);
  c.can_break = Boolean(c.unlocked) && (c.qi || 0) >= info.qi_max && c.has_mats;
  if (c.unlocked) {
    p.level = CULT_UNLOCK_LV + (c.stage || 0);
    p.level_title = info.is_major ? `${info.realm_short} Đỉnh` : `${info.realm_short} T${info.sub_layer}`;
  }
  return c;
}

// Live Xianxia FX timers, toggleable effects, passive idle Qi & random screen drops
const CULT_FX_KEY = 'pocket_pet_cult_fx_v1';
function loadCultFxPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(CULT_FX_KEY) || '{}');
    return {
      bagua: raw.bagua !== false,
      lotus: raw.lotus !== false,
      particles: raw.particles !== false,
    };
  } catch (e) {
    return { bagua: true, lotus: true, particles: true };
  }
}
let cultFx = loadCultFxPrefs();
function toggleCultFx(key) {
  cultFx[key] = !cultFx[key];
  try { localStorage.setItem(CULT_FX_KEY, JSON.stringify(cultFx)); } catch (e) {}
  sfx('click');
  const names = { bagua: 'Vòng Bát Quái', lotus: 'Đài Sen Thiền', particles: 'Hạt Linh Khí & Tiên Quang' };
  showSpeech(`${cultFx[key] ? '✨ Đã BẬT' : '🌑 Đã TẮT'} hiệu ứng ${names[key] || key}!`, 2200);
  lastLcdDraw = 0;
}

let meditateFxUntil = 0;
let forageFxUntil = 0;
let charredUntil = 0;
let ascendUntil = 0;
let tribulationFx = null; // { startAt, outcome: 'ok'|'fail', isMajor, msg, resolved }
let lastCultEventTs = 0;
let cultBagPage = 0;
let cultRealmPage = 0;
let lastPassiveQiAt = 0;
let nextCultDropAt = 0;
let screenCultDrops = []; // [{ id, itemId, icon, name, x, y, col, bornAt, expiresAt }]
let floatingQiTexts = []; // [{ text, x, y, col, bornAt, dur }]

function spawnFloatingQi(text, x, y, col = '#fde047') {
  floatingQiTexts.push({ text, x, y, col, bornAt: performance.now(), dur: 1500 });
  if (floatingQiTexts.length > 8) floatingQiTexts.shift();
}

function pickCultDropItem(c) {
  const reqKeys = Object.keys(c.info.req_items || {});
  const eligible = CULT_ITEMS_UI.filter(i => i.kind === 'mat' && i.tier <= c.info.realm_idx + 1).map(i => i.id);
  if (Math.random() < 0.14) return Math.random() < 0.62 ? 'ho_tam_phu' : 'van_khi_dan';
  const pool = [...reqKeys, ...reqKeys, ...reqKeys, ...eligible];
  return pool[Math.floor(Math.random() * pool.length)] || 'linh_thach';
}

function spawnScreenCultDrop(now) {
  const c = ensureClientCultivation(S.pet);
  if (!c.unlocked || screenCultDrops.length >= 2) return;
  const itemId = pickCultDropItem(c);
  const it = CULT_ITEM_BY_ID[itemId] || CULT_ITEMS_UI[0];
  const leftSide = !showMusicDeck() && Math.random() < 0.5;
  const x = leftSide ? (74 + Math.random() * 125) : (360 + Math.random() * 200);
  const y = 248 + Math.random() * 70;
  screenCultDrops.push({
    id: 'cdrop_' + Math.floor(now) + '_' + Math.floor(Math.random() * 999),
    itemId: it.id,
    icon: it.icon,
    name: it.name,
    x: Math.round(x),
    y: Math.round(y),
    col: it.kind === 'boost' ? '#facc15' : (c.info ? c.info.col : '#38bdf8'),
    bornAt: now,
    expiresAt: now + 38000,
  });
}

function triggerCultEventFx(ev) {
  if (!ev || !ev.ts || ev.ts === lastCultEventTs) return;
  lastCultEventTs = ev.ts;
  const now = performance.now();
  if (ev.kind === 'meditate') {
    meditateFxUntil = now + 2600;
    sfx(ev.crit ? 'win' : 'jump');
  } else if (ev.kind === 'forage') {
    forageFxUntil = now + 2200;
    sfx('gift');
  } else if (ev.kind === 'break_ok') {
    tribulationFx = { startAt: now, outcome: 'ok', isMajor: Boolean(ev.is_major), title: ev.new_title || '', chance: ev.chance || 50 };
    ascendUntil = now + 7200;
    sfx('win');
    impulseCharms(0.45);
  } else if (ev.kind === 'break_fail') {
    tribulationFx = { startAt: now, outcome: 'fail', isMajor: Boolean(ev.is_major), lostQi: ev.lost_qi || 0, pity: ev.pity_now || 0, chance: ev.chance || 50 };
    charredUntil = now + 11500;
    sfx('fail');
    impulseCharms(0.55);
  }
}

const ALL_ACCESSORIES = [
  { id: 'bow', name: 'Nơ hồng' },
  { id: 'crown', name: 'Vương miện' },
  { id: 'shades', name: 'Kính râm' },
  { id: 'cap', name: 'Mũ lưỡi trai' },
  { id: 'headphones', name: 'Tai nghe' },
  { id: 'halo', name: 'Vòng thiên thần' },
  { id: 'evisu', name: 'Áo Evisu' },
  { id: 'baothu', name: 'Bộ Báo Thủ' },
  { id: 'phonglon', name: 'Phóng Lợn' },
  { id: 'toong', name: 'Tổ Ong Trà Đá' },
  { id: 'nonla', name: 'Nón Lá Shipper' },
  { id: 'dieucay', name: 'Điếu Cày Lào Cai' },
  { id: 'mu_coi', name: 'Mũ Cối Chiến' },
  { id: 'dep_lao', name: 'Dép Lào Chọi' },
  { id: 'hoa_toc', name: 'Còn Thở Còn Gỡ' },
  { id: 'banhmi', name: 'Bánh Mì Full' },
  { id: 'xichvang', name: 'Xích Vàng 9999' },
  { id: 'ao_mua', name: 'Áo Mưa Tiện Lợi' },
];
const ALL_THEMES = [
  { id: 'xmas_village', name: 'Giáng Sinh 🎄',     sub: 'Quà tặng Noel · Tuyết rơi', col: '#dc2626' },
  { id: 'konbini_711',  name: 'Tiệm 7-Eleven',     sub: 'Góc phố & 2 bé mèo',        col: '#16a34a' },
  { id: 'sakura_bench', name: 'Ghế Đá Hoa Đào',    sub: 'Cánh đào rơi & đèn vàng',   col: '#f472b6' },
  { id: 'fuji_lawson',  name: 'Lawson Phú Sĩ',     sub: 'Tuyết rơi đêm & Phú Sĩ',    col: '#3b82f6' },
  { id: 'pastel',       name: 'Rừng Nấm',          sub: 'Đom đóm phát sáng',         col: '#22c55e' },
  { id: 'beach',        name: 'Bãi Biển',          sub: 'Hoàng hôn sóng vỗ',         col: '#f97316' },
  { id: 'meadow',       name: 'Đồi Hoa',           sub: 'Cánh hoa anh đào',          col: '#f472b6' },
  { id: 'space',        name: 'Vũ Trụ',            sub: 'Tinh vân & sao',            col: '#a855f7' },
  { id: 'office',       name: 'Phòng Deadline',    sub: 'Code & cà phê đêm',         col: '#38bdf8' },
  { id: 'sky',          name: 'Trên Tầng Mây',     sub: 'Cầu vồng & mây bay',        col: '#60a5fa' },
  { id: 'underwater',   name: 'Đáy Đại Dương',     sub: 'Kho báu & sứa biển',        col: '#06b6d4' },
  { id: 'volcano',      name: 'Miệng Núi Lửa',     sub: 'This is fine ☕',           col: '#ef4444' },
  { id: 'fridge',       name: 'Trong Tủ Lạnh',     sub: 'Sữa, phô mai & lạnh',       col: '#93c5fd' },
  { id: 'toilet',       name: 'Toilet VIP',        sub: 'Bồn vàng & vịt cao su',     col: '#facc15' },
  { id: 'moon',         name: 'Mặt Trăng Phô Mai', sub: 'Hố phô mai & Trái Đất',     col: '#fde047' },
  { id: 'cafe',         name: 'Quán Cà Phê',       sub: 'Đèn vàng & mưa rơi',        col: '#d97706' },
];

const SPECIES_LIST = [
  { id: 'mochi',    name: 'Mochi',       reqLv: 1 },
  { id: 'puddlop',  name: 'Giọt Sương',  reqLv: 1 },
  { id: 'sprig',    name: 'Mầm Non',     reqLv: 1 },
  { id: 'fuzzle',   name: 'Bông Bụi',    reqLv: 4 },
  { id: 'shroomp',  name: 'Bé Nấm',      reqLv: 7 },
  { id: 'nimbo',    name: 'Mây Bồng',    reqLv: 10 },
  { id: 'cragling', name: 'Đá Cuội',     reqLv: 13 },
  { id: 'unibean',  name: 'Kỳ Lân Đậu',  reqLv: 17 },
];
const BODY_COLORS = [
  '#ef4444', '#f472b6', '#fb923c', '#eab308', '#65a30d', '#14b8a6', '#38bdf8',
  '#64748b', '#a78bfa', '#7c3aed', '#f3e8c8', '#d3dfee',
];
const ACCENT_COLORS = [
  '#facc15', '#fef3c7', '#ef4444', '#f472b6', '#a3e635',
  '#6ee7b7', '#7dd3fc', '#c4b5fd', '#ffffff', '#334155',
];
const PATTERN_LIST = [
  { id: 'plain',   name: 'Trơn' },
  { id: 'belly',   name: 'Bụng' },
  { id: 'spots',   name: 'Đốm' },
  { id: 'stripes', name: 'Sọc' },
];
const EYE_LIST = [
  { id: 'round',   name: 'Tròn' },
  { id: 'sparkle', name: 'Long lanh' },
  { id: 'sleepy',  name: 'Ngái ngủ' },
  { id: 'dot',     name: 'Chấm' },
];
const LS_APP_KEY = 'pocket_pet_3d_app_v1';
function loadLocalApp() {
  try { return JSON.parse(localStorage.getItem(LS_APP_KEY) || '{}'); } catch (e) { return {}; }
}
function saveLocalApp(app) {
  try { localStorage.setItem(LS_APP_KEY, JSON.stringify(app)); } catch (e) {}
}
const DEFAULT_APP = { species: 'mochi', color: '#d3dfee', accent: '#a3e635', pattern: 'belly', eyes: 'round', ...loadLocalApp() };

const LS_FOCUS_KEY = 'pocket_pet_3d_focus_v1';
function loadLocalFocus() {
  try { return JSON.parse(localStorage.getItem(LS_FOCUS_KEY) || '{}'); } catch (e) { return {}; }
}
function saveLocalFocus(minutes, endTs, totalSec) {
  try { localStorage.setItem(LS_FOCUS_KEY, JSON.stringify({ minutes, endTs, totalSec })); } catch (e) {}
}
function focusReward(mins) {
  const m = Math.max(5, Math.min(25, Math.round(mins / 5) * 5));
  return { coins: 10 + (m / 5) * 10, xp: 8 + (m / 5) * 4 };
}

const savedFocus = loadLocalFocus();
let S = {
  pet: {
    name: 'Mochi', hunger: 82, mood: 85, energy: 90, xp: 30, level: 2, coins: 50,
    form: 'kitten', form_name: 'Mochi Bé', unlocked_forms: ['egg', 'kitten'], total_forms: 6,
    level_title: 'Tân Binh',
    accessories: ['evisu', 'baothu', 'phonglon', 'toong'], equipped: 'none',
    auras: [], equipped_aura: 'none',
    vip_shells: [], equipped_shell: '', shell_models: ['classic'], equipped_model: 'classic', shell_colors: ['mint'], equipped_color: 'mint', shell_stickers: ['none'], equipped_sticker: 'none',
    themes: ALL_THEMES.map(t => t.id), theme: 'xmas_village',
    appearance: { ...DEFAULT_APP },
    sleeping: false, traveling: false, travel_dest: '',
    best_guess: 0, best_dino: 0, best_catch: 0, best_pop: 0, best_snake: 0, best_flappy: 0, best_2048: 0, best_sudoku: 0, best_tetris: 0, best_mines: 0, focus_done: 0,
    focus_minutes: savedFocus.minutes || 5,
    focus_end_ts: savedFocus.endTs || 0,
    focus_total_sec: savedFocus.totalSec || 0,
    quests: {
      feed: { cur: 0, goal: 2, reward: 15, done: false },
      play: { cur: 0, goal: 1, reward: 15, done: false },
      pet:  { cur: 0, goal: 3, reward: 10, done: false },
    },
    hourly_quests: {
      hour: new Date().toISOString().slice(0, 13),
      water:   { cur: 0, goal: 1, reward: 10, done: false },
      stretch: { cur: 0, goal: 2, reward: 10, done: false },
      focus:   { cur: 0, goal: 1, reward: 15, done: false },
    },
    last_water_ts: Date.now() / 1000
  },
  task_board: { month: '2026-12', count: 4, today_count: 0, total_act: 18.5, latest_task: 'Review tiến độ tuần', recent_tasks: ['Review tiến độ tuần'], role_hint: 'general', day_of_month: new Date().getDate(), kpi_grade: 'A2', below_a4: true },
  system: { cpu: 18, ram: 44, hour: new Date().getHours(), period: 'day' },
  notice: ''
};

let soundOn = true;
let screen = 'main';
let petOnlyMode = false;
let miniPillMode = false;
let eatItem = 'onigiri';
let animUntil = 0;
let flashUntil = 0;
let cleanX = 640;
let hasPoop = false;
let giftAvailable = Math.random() < 0.45;
let shopAccIdx = 0;
let shopBgIdx = 0;
let customScroll = 0;
let customMaxScroll = 0;
let themePage = 0;
let accPage = 0, auraPage = 0, shellPage = 0;

// In-screen pixel speech bubble state (with auto-pagination for AI chat replies)
let speechText = '';
let speechUntil = 0;
let speechPage = 0;
let chatOpen = false;
let chatBusy = false;
let chatHistory = [];
let chatScroll = 0;
let chatMaxScroll = 0;
let chatReplyUntil = 0;
let isImeComposing = false;
const LS_VN_IME_MODE = 'pocket_pet_vn_ime_mode';
let vnImeMode = 'telex'; // 'telex' | 'vni' | 'off'
try {
  const savedIme = localStorage.getItem(LS_VN_IME_MODE);
  if (savedIme === 'telex' || savedIme === 'vni' || savedIme === 'off') vnImeMode = savedIme;
} catch (_) {}
function cycleVnImeMode() {
  vnImeMode = vnImeMode === 'telex' ? 'vni' : (vnImeMode === 'vni' ? 'off' : 'telex');
  try { localStorage.setItem(LS_VN_IME_MODE, vnImeMode); } catch (_) {}
  lastLcdDraw = 0;
}
let imeCompText = '';
const DEMO_PLAYLIST = [
  { title: 'Lạ Lùng (Lo-Fi Ver.)', artist: 'Vũ.', genre: 'lo-fi chill', bpm: 82, dance_style: 'chill', energy: 0.44, length: 224 },
  { title: 'Chạy Ngay Đi (City Pop)', artist: 'Sơn Tùng M-TP', genre: 'city pop', bpm: 116, dance_style: 'bounce', energy: 0.74, length: 248 },
  { title: 'Lối Nhỏ (Boom Bap)', artist: 'Đen Vâu', genre: 'hip-hop rap', bpm: 94, dance_style: 'headbang', energy: 0.78, length: 252 },
  { title: 'Waiting For You (Remix)', artist: 'MONO', genre: 'vinahouse edm', bpm: 138, dance_style: 'rave', energy: 0.94, length: 215 },
];
let demoTrackIdx = 1;
let musicState = { playing: false, paused: false, player: '', mpris_id: '', title: '', artist: '', genre: '', position: 0, length: 0, bpm: 108, dance_style: 'bounce', energy: 0.7 };
let musicSyncAt = performance.now();
let manualMusicChill = false;
let musicPollBusy = false;
let musicCtrlSeq = 0;
let lastMusicCtrlAt = 0;
let musicFollowupTimer = null;
let musicStyleOverride = 'auto'; // 'auto' | 'chill' | 'bounce' | 'headbang' | 'rave'
let tapTempoTimes = [];
let tapBpm = 0;
let beatOriginAt = performance.now();
let albumArtImg = null;
let albumArtSrc = '';
let albumArtReady = false;

// YouTube Music-style Adaptive Color Palette Engine
const _artSampleCanvas = document.createElement('canvas');
_artSampleCanvas.width = 24;
_artSampleCanvas.height = 24;
const _artSampleCtx = _artSampleCanvas.getContext('2d', { willReadFrequently: true });

function _rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s, l];
}
function _hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(hue2rgb(h + 1 / 3) * 255), Math.round(hue2rgb(h) * 255), Math.round(hue2rgb(h - 1 / 3) * 255)];
}
function _rgbHex(rgb) {
  return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function buildYtMusicTheme(h, s) {
  const sat = Math.max(0.16, Math.min(0.88, s));
  const h2 = (h + 28) % 360;    // analogous warm/cool shift
  const h3 = (h + 52) % 360;    // horizon shift
  const hComp = (h + 165) % 360; // split-complementary harmony
  const hTri = (h + 225) % 360;  // secondary neon accent
  return {
    header:    _hslToRgb(h, Math.min(0.46, sat * 0.58), 0.115),
    panelTop:  _hslToRgb(h, Math.min(0.50, sat * 0.64), 0.185),
    panelMid:  _hslToRgb(h, Math.min(0.46, sat * 0.58), 0.155),
    panelBot:  _hslToRgb(h, Math.min(0.42, sat * 0.52), 0.125),
    plinth:    _hslToRgb(h, Math.min(0.42, sat * 0.50), 0.245),
    plinthHi:  _hslToRgb(h, Math.min(0.36, sat * 0.44), 0.36),
    btnIdle:   _hslToRgb(h, Math.min(0.38, sat * 0.46), 0.26),
    accent:    _hslToRgb(h, Math.max(0.52, Math.min(0.88, sat * 1.08)), 0.64),
    subText:   _hslToRgb(h, Math.min(0.28, sat * 0.35), 0.74),
    trackBg:   _hslToRgb(h, Math.min(0.32, sat * 0.40), 0.28),
    // Cohesive Right-Stage Background Tokens inspired by thumbnail palette!
    stPastel1: _hslToRgb(h, Math.min(0.62, sat * 0.78), 0.74),
    stPastel2: _hslToRgb(h2, Math.min(0.58, sat * 0.72), 0.81),
    stPastel3: _hslToRgb(h3, Math.min(0.64, sat * 0.76), 0.84),
    stPastel4: _hslToRgb((h + 70) % 360, Math.min(0.60, sat * 0.72), 0.86),
    stDeep1:   _hslToRgb(h, Math.min(0.54, sat * 0.70), 0.11),
    stDeep2:   _hslToRgb(h2, Math.min(0.58, sat * 0.75), 0.18),
    stDeep3:   _hslToRgb(h3, Math.min(0.55, sat * 0.72), 0.27),
    stFloorHi: _hslToRgb(hComp, Math.min(0.54, sat * 0.68), 0.62),
    stFloorMd: _hslToRgb(hComp, Math.min(0.50, sat * 0.64), 0.46),
    stFloorDk: _hslToRgb(hComp, Math.min(0.46, sat * 0.58), 0.34),
    stSun:     _hslToRgb((h + 45) % 360, Math.max(0.68, sat), 0.70),
    stSunBand: _hslToRgb(h, Math.max(0.62, sat), 0.56),
    stNeon1:   _hslToRgb(h, Math.max(0.70, sat), 0.62),
    stNeon2:   _hslToRgb(hComp, Math.max(0.68, sat), 0.58),
    stNeon3:   _hslToRgb(hTri, Math.max(0.68, sat), 0.64),
    stDarkFl1: _hslToRgb(h, Math.min(0.34, sat * 0.45), 0.26),
    stDarkFl2: _hslToRgb(h, Math.min(0.32, sat * 0.42), 0.17),
  };
}
const DEFAULT_STYLE_HUES = { chill: [330, 0.52], bounce: [200, 0.58], headbang: [248, 0.56], rave: [292, 0.68] };
let ytTargetTheme = buildYtMusicTheme(215, 0.22);
let ytCurTheme = JSON.parse(JSON.stringify(ytTargetTheme));
let ytHasArtTheme = false;

function extractYtPaletteFromImage(img) {
  try {
    _artSampleCtx.clearRect(0, 0, 24, 24);
    _artSampleCtx.drawImage(img, 0, 0, 24, 24);
    const data = _artSampleCtx.getImageData(0, 0, 24, 24).data;
    // 18 Hue buckets (20 deg each) — YouTube Music / Material You vibrant-dominant scoring
    const buckets = Array.from({ length: 18 }, () => ({ count: 0, hSum: 0, sSum: 0, lSum: 0 }));
    let fallbackSum = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 180) continue;
      const [h, s, l] = _rgbToHsl(data[i], data[i + 1], data[i + 2]);
      fallbackSum[0] += data[i]; fallbackSum[1] += data[i + 1]; fallbackSum[2] += data[i + 2]; fallbackSum[3]++;
      if (l < 0.08 || l > 0.92 || s < 0.11) continue;
      const bi = Math.min(17, Math.floor(h / 20));
      const b = buckets[bi];
      b.count++;
      b.hSum += h;
      b.sSum += s;
      b.lSum += l;
    }
    let bestScore = -1, bestH = 215, bestS = 0.25;
    for (const b of buckets) {
      if (b.count < 3) continue;
      const avgS = b.sSum / b.count;
      const avgL = b.lSum / b.count;
      const score = b.count * (0.35 + 1.55 * avgS) * (1.0 - Math.abs(avgL - 0.50) * 1.05);
      if (score > bestScore) {
        bestScore = score;
        bestH = b.hSum / b.count;
        bestS = avgS;
      }
    }
    if (bestScore < 0 && fallbackSum[3] > 0) {
      const [fh, fs] = _rgbToHsl(fallbackSum[0] / fallbackSum[3], fallbackSum[1] / fallbackSum[3], fallbackSum[2] / fallbackSum[3]);
      bestH = fh; bestS = Math.max(0.16, fs);
    }
    ytTargetTheme = buildYtMusicTheme(bestH, bestS);
    ytHasArtTheme = true;
  } catch (_) {
    ytHasArtTheme = false;
  }
}

function stepYtThemeLerp(style) {
  if (!ytHasArtTheme) {
    const hs = DEFAULT_STYLE_HUES[style] || [215, 0.24];
    ytTargetTheme = buildYtMusicTheme(hs[0], hs[1]);
  }
  const alpha = 0.12;
  const out = {};
  for (const k of Object.keys(ytTargetTheme)) {
    const cur = ytCurTheme[k], tgt = ytTargetTheme[k];
    for (let i = 0; i < 3; i++) cur[i] += (tgt[i] - cur[i]) * alpha;
    out[k] = _rgbHex(cur);
  }
  return out;
}

function syncAlbumArt(url) {
  const clean = (url || '').trim();
  if (clean === albumArtSrc) return;
  albumArtSrc = clean;
  albumArtReady = false;
  albumArtImg = null;
  ytHasArtTheme = false;
  if (!clean) return;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (albumArtSrc === clean && img.naturalWidth > 0) {
      albumArtImg = img;
      albumArtReady = true;
      extractYtPaletteFromImage(img);
      lastLcdDraw = 0;
    }
  };
  img.onerror = () => { if (albumArtSrc === clean) { albumArtReady = false; ytHasArtTheme = false; } };
  img.src = clean;
}

let musicQuipText = '';
let musicQuipUntil = 0;
let musicQuipBusy = false;
let lastMusicQuips = [];

function showMusicQuip(msg, ms = 4200) {
  if (!msg) return;
  musicQuipText = String(msg).replace(/\s+/g, ' ').trim().slice(0, 110);
  musicQuipUntil = performance.now() + ms;
  lastLcdDraw = 0;
}

async function triggerMusicTapQuip() {
  sfx('jump');
  spawnParticles(484, 286, 'spark', 8);
  if (musicQuipBusy) return;
  const mb = getMusicBeatInfo(performance.now());
  const title = (musicState && musicState.title) ? musicState.title : 'bài này';
  const artist = (musicState && musicState.artist) ? musicState.artist : '';
  const songLabel = artist ? `"${title}" của ${artist}` : `"${title}"`;

  const fallbackPool = {
    chill: [
      `Nghe ${title} xong tao muốn bỏ làm đi ngủ luôn má ơi~`,
      `Nhạc này chill vãi chưởng, đúng gu mấy đứa lười chạy deadline!`,
      `Bài ${title} sâu lắng ghê, làm tao nhớ người yêu cũ dù chưa có bồ.`,
      `Tắt máy đi ngủ đi ní, nghe ${title} sao làm việc nổi nữa!`,
    ],
    bounce: [
      `Bài ${title} cuốn vãi ò, nhún muốn rớt cái tai nghe luôn!`,
      `Đỉnh vãi ní ơi! Mở ${title} lên là hết thấy mệt với sếp liền!`,
      `Nhạc gì nghe yêu đời vãi đạn, cho tao xin thêm đĩa nữa cốt ơi!`,
      `Tay thì gõ phím mà mông tao tự giật theo ${title} luôn rồi nè!`,
    ],
    headbang: [
      `Bass bài ${title} đập rớt não luôn má ơi, gắt vãi chưởng!`,
      `Gật muốn trật cổ với ${title} rồi nè, chất chơi quá tình iu!`,
      `Mở ${title} cỡ này thì KPI cũng phải né sang một bên nha mày!`,
      `Nhạc căng đét, tao đang rap nhẩm theo mà thiếu hơi quá cốt ơi!`,
    ],
    rave: [
      `Quẩy ${title} muốn tụt quần luôn ní ơi!! Hết nước chấm!!`,
      `Lên nóc nhà là lên nóc nhà! Bài này đập banh cái máy tao mất!`,
      `Ê mày mở ${title} giờ này là tính cho tao bay màu khỏi bàn làm việc hả?!`,
      `Quẩy căng vãi đạn!! Ai cản được Mochi lúc này nữa!!`,
    ],
  };
  const pickFallback = () => {
    const list = fallbackPool[mb.style] || fallbackPool.bounce;
    const fresh = list.filter(q => !lastMusicQuips.includes(q));
    const pool = fresh.length ? fresh : list;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    lastMusicQuips.push(picked);
    if (lastMusicQuips.length > 4) lastMusicQuips.shift();
    return picked;
  };

  if (window.ps && typeof window.ps.askAi === 'function') {
    musicQuipBusy = true;
    showMusicQuip('Đang phiêu...', 1800);
    try {
      const recent = lastMusicQuips.slice(-3).map(s => `"${s}"`).join(' | ');
      const prompt = [
        `Bạn là ${S.pet.name}, thú ảo GenZ siêu lầy lội, cợt nhã đang đeo tai nghe nhảy theo bài hát ${songLabel} (vibe: ${mb.style}).`,
        `User vừa chọc vào người bạn trên sàn nhảy.`,
        `Hãy nói ĐÚNG 1 câu ngắn (tối đa 16 từ tiếng Việt) thật vui, lầy, cà khịa/tục nhẹ kiểu GenZ thân thiết (tao/mày, ní, bồ, cốt, vãi chưởng, má ơi...) bình luận trực tiếp về bài hát này hoặc tâm trạng đang nghe bài này.`,
        `KHÔNG mở đầu rào đón, KHÔNG giải thích, KHÔNG lặp lại câu cũ.`,
        recent ? `Tránh lặp lại: ${recent}` : '',
      ].filter(Boolean).join('\n');
      const res = await window.ps.askAi(prompt, `Bài đang phát: ${songLabel}`);
      const ans = res && res.answer ? String(res.answer).replace(/^["'\s]+|["'\s]+$/g, '').trim() : '';
      if (ans) {
        lastMusicQuips.push(ans);
        if (lastMusicQuips.length > 4) lastMusicQuips.shift();
        showMusicQuip(ans, 4500);
      } else {
        showMusicQuip(pickFallback(), 4200);
      }
    } catch (_) {
      showMusicQuip(pickFallback(), 4200);
    } finally {
      musicQuipBusy = false;
    }
  } else {
    showMusicQuip(pickFallback(), 4200);
  }
}

let musicMinimized = false;
function hasActiveMusic() {
  return (Boolean(musicState && (musicState.playing || musicState.paused)) || manualMusicChill)
    && !S.pet.sleeping && !S.pet.traveling && screen === 'main';
}
function showMusicDeck() {
  return !musicMinimized && hasActiveMusic();
}
function isChillingMusic() {
  return (Boolean(musicState && musicState.playing) || (manualMusicChill && !musicState.paused))
    && !S.pet.sleeping && !S.pet.traveling && screen === 'main';
}
function getMusicBeatInfo(now) {
  const playing = isChillingMusic();
  const rawBpm = tapBpm > 0 ? tapBpm : (Number(musicState && musicState.bpm) || 108);
  const bpm = Math.max(60, Math.min(180, Math.round(rawBpm)));
  const autoStyle = (musicState && musicState.dance_style) || (bpm >= 126 ? 'rave' : (bpm <= 92 ? 'chill' : 'bounce'));
  const style = musicStyleOverride === 'auto' ? autoStyle : musicStyleOverride;
  const beatMs = 60000 / bpm;
  const elapsed = Math.max(0, now - beatOriginAt);
  const beatFloat = elapsed / beatMs;
  const beatIdx = Math.floor(beatFloat);
  const beatPhase = beatFloat - beatIdx; // 0..1
  const beatKick = playing ? Math.pow(1 - beatPhase, 3) : 0;
  return { playing, bpm, style, beatPhase, beatKick, beatIdx, beatFloat };
}
function tapMusicTempo() {
  const now = performance.now();
  sfx('click');
  tapTempoTimes = tapTempoTimes.filter(t => now - t < 2400);
  tapTempoTimes.push(now);
  beatOriginAt = now;
  if (tapTempoTimes.length >= 2) {
    let sum = 0;
    for (let i = 1; i < tapTempoTimes.length; i++) sum += (tapTempoTimes[i] - tapTempoTimes[i - 1]);
    const avgMs = sum / (tapTempoTimes.length - 1);
    if (avgMs > 300 && avgMs < 1100) {
      tapBpm = Math.max(60, Math.min(180, Math.round(60000 / avgMs)));
      showSpeech(`Nhịp bắt được: ${tapBpm} BPM!`, 1800);
    }
  }
  lastLcdDraw = 0;
}
function cycleDanceStyle() {
  const order = ['auto', 'chill', 'bounce', 'headbang', 'rave'];
  const next = order[(order.indexOf(musicStyleOverride) + 1) % order.length];
  musicStyleOverride = next;
  sfx('click');
  const names = { auto: 'Tự động theo nhạc', chill: 'Chill Lắc Lư', bounce: 'Bounce Nhún Nhảy', headbang: 'Headbang Cực Cháy', rave: 'Rave Quẩy Tới Bến' };
  showSpeech(`Điệu nhảy: ${names[next]}!`, 2000);
  lastLcdDraw = 0;
}
function syncMusicShellUI() {
  const playBtn = document.getElementById('mPlayBtn');
  if (!playBtn) return;
  const active = isChillingMusic();
  playBtn.textContent = active ? '❚❚' : '▶';
  playBtn.classList.toggle('playing', active);
}
function loadDemoTrack(idx, autoPlay = true) {
  demoTrackIdx = (idx + DEMO_PLAYLIST.length) % DEMO_PLAYLIST.length;
  const tr = DEMO_PLAYLIST[demoTrackIdx];
  manualMusicChill = true;
  tapBpm = 0;
  musicState = {
    playing: autoPlay,
    paused: !autoPlay,
    player: 'Pocket Hi-Fi',
    title: tr.title,
    artist: tr.artist,
    genre: tr.genre,
    position: 18,
    length: tr.length,
    bpm: tr.bpm,
    dance_style: tr.dance_style,
    energy: tr.energy,
  };
  musicSyncAt = performance.now();
  beatOriginAt = performance.now();
  syncMusicShellUI();
  lastLcdDraw = 0;
}
async function controlMusic(action) {
  sfx('click');
  S.pet.sleeping = false;
  musicMinimized = false;
  musicCtrlSeq += 1;
  const mySeq = musicCtrlSeq;
  lastMusicCtrlAt = performance.now();
  if (musicFollowupTimer) { clearTimeout(musicFollowupTimer); musicFollowupTimer = null; }

  if (window.ps && typeof window.ps.run === 'function' && !manualMusicChill) {
    const hadDesktopTrack = Boolean(musicState && (musicState.playing || musicState.paused || musicState.title || musicState.mpris_id));
    const targetId = (musicState && musicState.mpris_id) ? String(musicState.mpris_id).trim() : '';
    // Optimistic instant UI feedback for play-pause so button never feels sluggish
    if (hadDesktopTrack && (action === 'play-pause' || action === 'toggle')) {
      const willPlay = !musicState.playing;
      musicState.playing = willPlay;
      musicState.paused = !willPlay;
      musicSyncAt = performance.now();
      if (willPlay) beatOriginAt = performance.now();
      syncMusicShellUI();
      lastLcdDraw = 0;
    }
    try {
      const cmdStr = targetId ? `music_ctrl ${action} ${targetId}` : `music_ctrl ${action}`;
      const res = await window.ps.run(cmdStr);
      if (mySeq !== musicCtrlSeq) return;
      if (res && res.json && res.json.music && (res.json.music.playing || res.json.music.paused || res.json.music.title)) {
        musicState = res.json.music;
        syncAlbumArt(musicState.art_url || "");
        musicSyncAt = performance.now();
        tapBpm = 0;
        syncMusicShellUI();
        lastLcdDraw = 0;
        if (action === 'next' || action === 'previous') {
          musicFollowupTimer = setTimeout(() => {
            musicFollowupTimer = null;
            if (mySeq === musicCtrlSeq) pollSystemMusic(true);
          }, 480);
        }
        return;
      }
      if (res && res.json && res.json.ok) {
        musicFollowupTimer = setTimeout(() => {
          musicFollowupTimer = null;
          if (mySeq === musicCtrlSeq) pollSystemMusic(true);
        }, 360);
        return;
      }
    } catch (e) {}
  }
  // Fallback / Demo Pocket Hi-Fi mode when no desktop player is running or in preview
  if (action === 'next') {
    loadDemoTrack(demoTrackIdx + 1, true);
  } else if (action === 'previous') {
    loadDemoTrack(demoTrackIdx - 1, true);
  } else {
    if (!manualMusicChill && !musicState.playing && !musicState.paused) {
      loadDemoTrack(demoTrackIdx, true);
    } else {
      const willPlay = !musicState.playing;
      musicState.playing = willPlay;
      musicState.paused = !willPlay;
      musicSyncAt = performance.now();
      beatOriginAt = performance.now();
      syncMusicShellUI();
      lastLcdDraw = 0;
    }
  }
}
function showSpeech(msg, ms = 4000) {
  if (!msg) return;
  speechText = String(msg).replace(/\s+/g, ' ').trim();
  speechPage = 0;
  speechUntil = performance.now() + ms;
  lastLcdDraw = 0;
}

// Work-contextualized Mischief & Prank System
let mischief = null;
let nextMischiefAt = performance.now() + 14000 + Math.random() * 8000;
let idleAntic = null;
let nextAnticAt = performance.now() + 8000 + Math.random() * 6000;

function triggerIdleAntic() {
  if (screen !== 'main' || S.pet.sleeping || S.pet.traveling || isChillingMusic() || mischief) return;
  const now = performance.now();
  const anticKinds = ['headstand', 'juggle', 'dizzy', 'tantrum'];
  const kind = anticKinds[Math.floor(Math.random() * anticKinds.length)];
  idleAntic = { type: kind, startedAt: now, until: now + 5200 };
  if (kind === 'headstand') showSpeech('Xem tao trồng cây chuối chống đau lưng nè! 🤸', 3600);
  else if (kind === 'juggle') showSpeech('Tung hứng Xu, cơm nắm & cà phê siêu đẳng! 🤹', 3600);
  else if (kind === 'dizzy') showSpeech('Xoay tít mù luôn... ối giời ơi chóng mặt quá 😵‍💫', 3600);
  else showSpeech('Chán quáaa, lăn ra ăn vạ đây!! 😭', 3600);
  nextAnticAt = now + 13000 + Math.random() * 9000;
}
let caughtUntil = 0;
let screenDoodles = [];
let doodleSeq = 1;

// Personalized AI Roast Pool (reads user's real task logs & refreshes when a new task is logged)
const AI_ROAST_KEY = 'pocket_pet_ai_roasts_v1';
let aiRoastPool = { sig: '', labels: [], quips: [] };
try {
  const savedRoast = localStorage.getItem(AI_ROAST_KEY);
  if (savedRoast) {
    const parsed = JSON.parse(savedRoast);
    if (parsed && Array.isArray(parsed.labels) && Array.isArray(parsed.quips)) aiRoastPool = parsed;
  }
} catch (_) {}
let lastSeenTaskSig = '';
let aiRoastBusy = false;

async function refreshAiRoasts(tb, reactNow = false) {
  if (aiRoastBusy || !(window.ps && typeof window.ps.askAi === 'function')) return;
  const recent = Array.isArray(tb.recent_tasks) && tb.recent_tasks.length
    ? tb.recent_tasks
    : (tb.latest_task ? [tb.latest_task] : []);
  if (!recent.length) return;
  const sig = `${tb.month || ''}|${tb.count || 0}|${tb.latest_task || ''}`;
  aiRoastBusy = true;
  try {
    const hour = (S.system && typeof S.system.hour === 'number') ? S.system.hour : new Date().getHours();
    const prompt = [
      `Bạn là ${S.pet.name}, thú ảo 3D lầy lội, cợt nhã kiểu GenZ (xưng hô linh hoạt tao/mày, tui/bồ, ní, tình iu, cốt... cho tự nhiên, không văn mẫu khuyên uống nước hay Pomodoro).`,
      `Dựa vào các task thật người dùng vừa log để đoán đúng nghề (Dev, BA, Designer, QA, PM, Marketing... — không đoán bừa). Xưng hô nhất quán 'mình' - 'bạn':`,
      `Task mới nhất: "${tb.latest_task || recent[0]}".`,
      `Các task gần đây: ${recent.map((t, i) => `${i + 1}) ${t}`).join(' ; ')}.`,
      `Tình trạng tháng: ${tb.count || 0} task (${tb.total_act || 0}h, hạng ${tb.kpi_grade || 'A4'}${tb.below_a4 ? ' - dưới A4' : ''}), hôm nay log ${tb.today_count || 0} task, hiện tại ${hour}h.`,
      `Trả về DUY NHẤT 1 JSON hợp lệ (không giải thích thêm):`,
      `{"labels":["10 cụm chữ cực ngắn IN HOA <=22 ký tự dán sticker lên kính, mỗi cái 1 góc nhìn khác nhau"],"quips":["10 câu trêu nhẹ/đồng cảm KHÁC HẲN NHAU <=100 ký tự, tự nhiên, không lặp motif uống nước hay Pomodoro"]}`
    ].join('\n');
    const res = await window.ps.askAi(prompt, `Role hint: ${tb.role_hint || 'general'}`);
    const raw = res && res.answer ? String(res.answer) : '';
    const jm = raw.match(/\{[\s\S]*\}/);
    if (jm) {
      const obj = JSON.parse(jm[0]);
      const labels = Array.isArray(obj.labels)
        ? obj.labels.map(s => String(s || '').trim().toUpperCase()).filter(s => s && s.length <= 28).slice(0, 12)
        : [];
      const quips = Array.isArray(obj.quips)
        ? obj.quips.map(s => String(s || '').trim()).filter(s => s && s.length <= 150).slice(0, 12)
        : [];
      if (labels.length || quips.length) {
        aiRoastPool = { sig, labels, quips };
        try { localStorage.setItem(AI_ROAST_KEY, JSON.stringify(aiRoastPool)); } catch (_) {}
        if (reactNow && quips.length && screen === 'main' && !S.pet.sleeping && !isChillingMusic()) {
          showSpeech(quips[0], 6200);
        }
      }
    }
  } catch (_) {
  } finally {
    aiRoastBusy = false;
  }
}

function syncTaskBoardRoasts(tb) {
  if (!tb || !tb.latest_task) return;
  const sig = `${tb.month || ''}|${tb.count || 0}|${tb.latest_task || ''}`;
  const hadPrev = Boolean(lastSeenTaskSig);
  const changed = sig !== lastSeenTaskSig;
  lastSeenTaskSig = sig;
  const needFetch = changed || aiRoastPool.sig !== sig || !(aiRoastPool.quips && aiRoastPool.quips.length);
  if (needFetch) {
    refreshAiRoasts(tb, hadPrev && changed);
  }
}

function triggerMischief(forceKind = null) {
  if (screen !== 'main' || S.pet.sleeping || S.pet.traveling || isChillingMusic()) return;
  const now = performance.now();
  const latestTask = (S.task_board && S.task_board.latest_task) ? S.task_board.latest_task : 'công việc hôm nay';
  const shortTask = latestTask.length > 22 ? latestTask.slice(0, 20) + '…' : latestTask;
  const cpu = (S.system && typeof S.system.cpu === 'number') ? S.system.cpu : 18;
  const hour = (S.system && typeof S.system.hour === 'number') ? S.system.hour : new Date().getHours();
  const waterAgeMin = S.pet.last_water_ts ? Math.floor((Date.now() / 1000 - S.pet.last_water_ts) / 60) : 999;
  const tb = S.task_board || {};
  const todayCount = typeof tb.today_count === 'number' ? tb.today_count : 1;
  const dayOfMonth = typeof tb.day_of_month === 'number' ? tb.day_of_month : new Date().getDate();
  const kpiGrade = tb.kpi_grade || 'A4';
  const belowA4 = Boolean(tb.below_a4);
  const totalAct = tb.total_act || 0;
  const lateDayNoTask = (hour >= 17 && todayCount === 0);
  const lateMonthBelowA4 = (dayOfMonth >= 22 && belowA4);

  const kinds = ['doodle', 'doodle', 'bonk', 'steal_coin', 'work_prank'];
  const kind = forceKind || kinds[Math.floor(Math.random() * kinds.length)];

  const roleHint = tb.role_hint || 'general';
  const hasAiPool = aiRoastPool && aiRoastPool.sig === `${tb.month || ''}|${tb.count || 0}|${tb.latest_task || ''}`;
  const aiLabels = hasAiPool && Array.isArray(aiRoastPool.labels) ? aiRoastPool.labels : [];
  const aiQuips = hasAiPool && Array.isArray(aiRoastPool.quips) ? aiRoastPool.quips : [];

  if (kind === 'doodle') {
    const roleLabels = roleHint === 'dev'
      ? ['BUG NỮA RỒI ĐM 😭', 'FIX XONG CHƯA MÁ?', 'CODE CÁI ĐÉO GÌ THẾ?', 'DEPLOY ĐÊ SẾP ĐỢI!']
      : (roleHint === 'ba'
        ? ['CHỐT SPEC LẸ ĐI MÁ!', 'UAT ĐỔI NỮA À 😭', 'NGHIỆP VỤ ĐÂU RỒI?', 'VIẾT FLOW XONG CHƯA?']
        : (roleHint === 'designer'
          ? ['XẤU VÃI, LÀM LẠI!', 'CHỈNH PADDING 1PX À?', 'XUẤT FIGMA CHƯA MÁ?', 'ĐỔI FONT NỮA HẢ 😭']
          : ['DEADLINE SÁT ĐÍT KÌA!', 'LÀM XONG CHƯA MÁ?', 'CHĂM CHỈ ĐÂU RỒI?']));
    const trollLabels = [
      ...(aiLabels.length ? aiLabels : roleLabels),
      'VL LẠI LƯỚT WEB À?',
      '404: CHĂM CHỈ',
      'ÉO LOG TASK À BỒ?',
      'SẾP ĐANG NHÌN ĐÓ 👀',
      'NHÌN GÌ MÀ NHÌN 😜',
      'TRẢ TAO 10 XU!',
      'NGỒI THẲNG LƯNG LÊN!',
      'ĐỪNG CẦM ĐT NỮA 👀',
      'CHỐT DEADLINE CHƯA?',
      'CÀ PHÊ CHƯA MÁ ƠI ☕',
      'LẠI MỞ 20 TAB À?!',
      'THỞ ĐỀU ĐỪNG QUẠU 😤',
      'BẬT POMODORO ĐÊ 🍅',
      'SẮP HẾT GIỜ RỒI KÌA!'
    ];
    if (hour >= 21 || hour < 6) trollLabels.push('NGỦ ĐÊ MẸ KIẾP! 🌙', 'MẮT THÂM VÃI RỒI 🐼');
    if (cpu >= 60) trollLabels.push('MÁY LAG VÃI CHƯỞNG 🔥');
    if (waterAgeMin >= 45) trollLabels.push('KHÔ HÉO RỒI UỐNG ĐÊ!');
    if (lateDayNoTask) trollLabels.push('HẾT NGÀY RỒI CHƯA LOG TASK?!', 'TRẮNG BẢNG TASK HÔM NAY 💀');
    if (lateMonthBelowA4) trollLabels.push(`DƯỚI A4 (${kpiGrade}) RỒI ĐM 😭`, 'CỨU KPI CUỐI THÁNG!');

    if (!window._mochiRecentLabels) window._mochiRecentLabels = [];
    const activeLbls = new Set(screenDoodles.map(d => d.label));
    let freshLbls = trollLabels.filter(l => !activeLbls.has(l) && !window._mochiRecentLabels.includes(l));
    if (!freshLbls.length) freshLbls = trollLabels.filter(l => !activeLbls.has(l));
    if (!freshLbls.length) freshLbls = trollLabels;
    const chosenText = freshLbls[Math.floor(Math.random() * freshLbls.length)];
    window._mochiRecentLabels.push(chosenText);
    if (window._mochiRecentLabels.length > 8) window._mochiRecentLabels.shift();
    if (screenDoodles.length >= 5) screenDoodles.shift();
    screenDoodles.push({
      id: doodleSeq++,
      kind: Math.random() < 0.8 ? 'note' : ['bug', 'glasses', 'star'][Math.floor(Math.random() * 3)],
      x: 80 + Math.round(Math.random() * 290),
      y: 92 + Math.round(Math.random() * 125),
      tilt: (Math.random() - 0.5) * 0.16,
      col: ['#fb7185', '#fde047', '#38bdf8', '#c084fc', '#4ade80'][Math.floor(Math.random() * 5)],
      label: chosenText
    });
    mischief = { type: 'doodle', until: now + 6500 };
    const trollQuips = aiQuips.length
      ? [
          ...aiQuips,
          `Đm mình dán chữ "${chosenText}" lên kính cho "${shortTask}" nè! 😜`
        ]
      : [
          `Đm mình dán chữ "${chosenText}" lên kính cho bạn tỉnh ngủ nè! 😜`,
          `Tác phẩm để đời về "${shortTask}" đó, giỏi thì chọt vào mà xóa! 😼`,
          `Cay chưa? Mình viết bút lông lên kính rồi, bấm 🚿 hoặc chọt để lau nha 😝`
        ];
    if (lateDayNoTask) {
      trollQuips.push(
        `${hour}h chiều rồi mà hôm nay chưa log task nào luôn hả má?! Định tàng hình à? 👀`,
        `Gần hết ngày rồi mà Task Board hôm nay vẫn 0 đồng, log lẹ không sếp hỏi thăm đó! 😭`
      );
    }
    if (lateMonthBelowA4) {
      trollQuips.push(
        `Ngày ${dayOfMonth} cuối tháng rồi mà mới ${kpiGrade} (${totalAct}h) dưới A4 luôn hả trời?! Cày bù lẹ đi má! 🔥`,
        `Báo động đỏ! Cuối tháng rồi mà vẫn lẹt đẹt ${kpiGrade} dưới A4, log bù task đi không toang KPI! 💀`
      );
    }
    if (!window._mochiRecentQuips) window._mochiRecentQuips = [];
    let freshQuips = trollQuips.filter(q => !window._mochiRecentQuips.includes(q));
    if (!freshQuips.length) freshQuips = trollQuips;
    const pickedQuip = freshQuips[Math.floor(Math.random() * freshQuips.length)];
    window._mochiRecentQuips.push(pickedQuip);
    if (window._mochiRecentQuips.length > 6) window._mochiRecentQuips.shift();
    showSpeech(pickedQuip, 5600);
  } else if (kind === 'bonk') {
    mischief = { type: 'bonk', until: now + 6500 };
    let msg = aiQuips.length
      ? aiQuips[Math.floor(Math.random() * aiQuips.length)]
      : `Làm "${shortTask}" tới đâu rồi? Mochi áp mặt soi đó nha! 👀`;
    if (lateMonthBelowA4) msg = `Ngày ${dayOfMonth} rồi mà mới ${kpiGrade} (${totalAct}h) dưới A4 kìa! Cày bù đi má ơi! 🔥`;
    else if (lateDayNoTask) msg = `Ê sen, ${hour}h rồi mà hôm nay chưa log một task nào luôn hả?! 😭`;
    else if (waterAgeMin >= 45) msg = `Uống ngụm nước đi má ơi, mình áp kính canh bạn nè! 💧`;
    else if (focusEndEpoch === 0) msg = `Lướt ít thôi trời ơi, bật Pomodoro đi không mình cào nát kính! 😼`;
    showSpeech(msg, 5500);
  } else if (kind === 'steal_coin') {
    mischief = { type: 'steal_coin', until: now + 8500 };
    showSpeech(`Chôm 1 Xu rồi nha con sen! Bắt được tao đi rồi trả (+5 Xu) 😜`, 6500);
  } else {
    let prop = 'duck';
    let msg = aiQuips.length
      ? aiQuips[Math.floor(Math.random() * aiQuips.length)]
      : (roleHint === 'dev'
        ? `Vịt cao su & mình nghe bạn chửi thầm khi debug "${shortTask}" nè! 🦆`
        : `Vịt cao su & mình đang hóng bạn xử lý "${shortTask}" tới đâu rồi nè! 🦆`);
    if (cpu >= 60) {
      prop = 'pan';
      msg = `CPU ${cpu}% nóng vãi chưởng, chiên trứng được luôn rồi đó! 🍳`;
    } else if (hour >= 21 || hour < 6) {
      prop = 'late';
      msg = `${hour}h rồi cày cái đéo gì nữa, đi ngủ không mình rút dây mạng! 🌙`;
    }
    mischief = { type: 'work_prank', prop, until: now + 7500 };
    showSpeech(msg, 6000);
  }
  nextMischiefAt = now + 18000 + Math.random() * 12000;
}

function drawScreenDoodles(now) {
  if (!screenDoodles.length) return;
  for (const d of screenDoodles) {
    const wob = Math.sin(now * 0.006 + d.id) * 1.5;
    const dx = Math.round(d.x);
    const dy = Math.round(d.y + wob);
    ctx.save();
    ctx.strokeStyle = d.col;
    ctx.fillStyle = d.col;
    ctx.lineWidth = 3;
    if (d.kind === 'bug') {
      px(dx, dy, 18, 14, d.col);
      px(dx + 4, dy + 4, 4, 4, '#ffffff');
      px(dx + 10, dy + 4, 4, 4, '#ffffff');
      px(dx - 6, dy + 2, 6, 3, d.col); px(dx + 18, dy + 2, 6, 3, d.col);
      px(dx - 6, dy + 10, 6, 3, d.col); px(dx + 18, dy + 10, 6, 3, d.col);
    } else if (d.kind === 'glasses') {
      ctx.strokeRect(dx, dy, 16, 12);
      ctx.strokeRect(dx + 22, dy, 16, 12);
      px(dx + 16, dy + 5, 6, 3, d.col);
    } else if (d.kind === 'star') {
      px(dx + 8, dy, 4, 20, d.col);
      px(dx, dy + 8, 20, 4, d.col);
      px(dx + 4, dy + 4, 12, 12, d.col);
    } else {
      ctx.font = '800 15px "Inter", "Segoe UI", system-ui, sans-serif';
      const tw = Math.ceil(ctx.measureText(d.label).width);
      const bw = tw + 20;
      const bh = 28;
      ctx.translate(dx + bw / 2, dy);
      ctx.rotate(d.tilt || 0);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.strokeStyle = d.col;
      ctx.lineWidth = 3;
      ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
      // Tiny tape strip at top
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-14, -bh / 2 - 4, 28, 6);
      ctx.fillStyle = d.col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.label, 0, 1);
      d._hitW = bw + 12;
    }
    ctx.restore();
    if (screen === 'main') {
      const hitW = d.kind === 'note' ? (d._hitW || 160) : 56;
      const hitX = d.kind === 'note' ? dx - 6 : dx - 10;
      touchHotspots.push({
        id: 'doodle_' + d.id,
        x: hitX,
        y: dy - 22,
        w: hitW,
        h: 44,
        action: () => {
          screenDoodles = screenDoodles.filter(item => item.id !== d.id);
          S.pet.coins = (S.pet.coins || 0) + 2;
          spawnParticles(dx + hitW * 0.4, dy, 'bubble', 8);
          sfx('win');
          const eraseQuips = [
            'Ơ đm xóa tác phẩm nghệ thuật của tui à?! (+2 Xu)',
            'Cay vãi chưa? Tí tao vẽ câu khác bựa hơn! 😜 (+2 Xu)',
            'Xóa được chữ chứ éo xóa được deadline đâu nha! (+2 Xu)'
          ];
          showSpeech(eraseQuips[Math.floor(Math.random() * eraseQuips.length)], 3200);
          updateHud();
        }
      });
    }
  }
}

// 2x ULTRA-CRISP PIXEL ART RESOLUTION (640 x 432)
const W = 640, H = 432;
const GROUND_Y = 334;

let touchHotspots = [];
let hoveredHotspotId = null;
let lcdPointer = { inside: false, x: -1, y: -1 };

// Mini-game states
let gRound = 0, gWins = 0, gActual = null, gRevealUntil = 0;
let dinoY = 0, dinoVy = 0, dinoScore = 0, cacti = [], dinoRun = false;
// Snake (Rắn Săn Mồi - Nokia/GameBoy classic)
const SNAKE_COLS = 24, SNAKE_ROWS = 13, SNAKE_CELL = 22, SNAKE_OX = 56, SNAKE_OY = 104;
let snakeBody = [], snakeDir = { x: 1, y: 0 }, snakeNextDir = { x: 1, y: 0 }, snakeFood = { x: 16, y: 6 };
let snakeScore = 0, snakeRun = false, snakeTickAcc = 0;
// Flappy Mochi (Flappy Bird legend)
let flappyY = 200, flappyVy = 0, flappyPipes = [], flappyScore = 0, flappyRun = false, flappyStarted = false, flappyScroll = 0;
let lcdDirty = true;


window.MochiModules && window.MochiModules.markLoaded('01-core-state.js');
