// ============================================================
// Pocket Pet 3D — Mochi | Module: 04-lcd-engine.js
// 640x432 2x Pixel-Art LCD Engine, Themes & Travel Postcard
// ============================================================
// ============================================================
// 2. 640x432 2X CRISP PIXEL ART LCD + IN-SCREEN DIALOG BUBBLE
// ============================================================
const lcdCanvas = document.createElement('canvas');
lcdCanvas.width = W; lcdCanvas.height = H;
let ctx = lcdCanvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const bgCache = {};
const fireflies = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 83 + 31) % W,
  y: 64 + ((i * 59) % 268),
  sp: 0.45 + (i % 5) * 0.22,
  ph: i * 1.37,
  size: i % 3 === 0 ? 5 : 3,
}));

function pxOn(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawDetailedMushroom(c, x, y, sc, flip = false) {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  if (flip) c.scale(-1, 1);
  const p = (dx, dy, w, h, col) => pxOn(c, dx * sc, dy * sc, w * sc, h * sc, col);
  p(-16, 0, 32, 6, 'rgba(5,18,14,0.48)');
  p(-7, -21, 14, 23, '#5d5345');
  p(-6, -21, 12, 22, '#bfb39a');
  p(-4, -20, 8, 21, '#dfd5be');
  p(-2, -19, 4, 19, '#f6efe0');
  p(-18, -23, 36, 5, '#4c262b');
  p(-16, -22, 32, 3, '#9a8478');
  for (let gx = -14; gx <= 12; gx += 4) p(gx, -22, 1, 3, '#6d574e');
  p(-22, -29, 44, 8, '#5c101c');
  p(-20, -35, 40, 8, '#7d1626');
  p(-16, -40, 32, 7, '#a31e31');
  p(-11, -44, 22, 5, '#c42b3f');
  p(-19, -30, 38, 6, '#9e1c2f');
  p(-16, -35, 32, 6, '#c4283d');
  p(-12, -39, 24, 5, '#df3c50');
  p(-7, -42, 14, 3, '#f2576b');
  const spot = (sx, sy, sw, sh) => {
    p(sx, sy + 1, sw, sh, '#c8b6a6');
    p(sx, sy, sw, sh - 1, '#fffaf0');
  };
  spot(-14, -32, 5, 4); spot(-5, -39, 6, 4); spot(7, -37, 5, 4); spot(12, -30, 4, 4); spot(-1, -30, 5, 4);
  c.restore();
}

function drawFoliageCluster(c, cx, cy, r, dark, mid, light) {
  const p = (x, y, w, h, col) => pxOn(c, x, y, w, h, col);
  p(cx - r, cy - r * 0.6, r * 2, r * 1.2, dark);
  p(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.4, dark);
  p(cx - r * 0.75, cy - r * 0.72, r * 1.5, r * 1.05, mid);
  p(cx - r * 0.55, cy - r * 0.65, r * 1.05, r * 0.55, light);
}

function getTimePeriod() {
  const h = new Date().getHours();
  if (h >= 6 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

function buildThemeBg(theme, period = 'day') {
  const off = document.createElement('canvas');
  off.width = W; off.height = H;
  const c = off.getContext('2d');
  c.imageSmoothingEnabled = false;
  const p = (x, y, w, h, col) => pxOn(c, x, y, w, h, col);
  const isNight = period === 'night';
  const isEve = period === 'evening';
  const isMorn = period === 'morning';

  if (theme === 'pastel') {
    const bands = isNight
      ? ['#040d11', '#07181d', '#0b242a', '#0f3035', '#133c3d', '#184944']
      : isEve
      ? ['#2b142c', '#4a1d3d', '#6d2948', '#442b48', '#263845', '#1e4a47']
      : isMorn
      ? ['#1a2e3b', '#274957', '#38666e', '#2d635c', '#255c50', '#1f5244']
      : ['#0f2e33', '#164244', '#1d5650', '#236858', '#27745c', '#297c5f'];
    bands.forEach((col, i) => p(0, i * 48, W, 52, col));
    [32, 96, 156, 228, 316, 396, 472, 548, 604].forEach((tx, idx) => {
      const tw = 20 + (idx % 3) * 8;
      p(tx, 36, tw, 264, isNight ? '#061317' : '#0d262b');
      p(tx + 4, 36, 6, 264, isNight ? '#0c2227' : '#163b40');
    });
    c.save();
    c.fillStyle = isNight ? 'rgba(167, 243, 208, 0.05)' : (isEve ? 'rgba(253, 186, 116, 0.11)' : 'rgba(254, 240, 138, 0.11)');
    c.beginPath(); c.moveTo(310, 36); c.lineTo(408, 36); c.lineTo(264, 356); c.lineTo(168, 356); c.fill();
    c.beginPath(); c.moveTo(436, 36); c.lineTo(500, 36); c.lineTo(384, 356); c.lineTo(316, 356); c.fill();
    c.restore();
    for (let i = 0; i < 16; i++) drawFoliageCluster(c, i * 44 + 8, 276 + (i % 3) * 8, 32, '#0b2b27', '#14443a', '#216350');
    for (let i = 0; i < 14; i++) drawFoliageCluster(c, i * 52 - 8, 44 + (i % 3) * 12, 36, '#082422', '#12403a', '#1e6052');
    p(0, 292, W, 140, '#133b2f'); p(0, 300, W, 132, '#1b4f3d'); p(0, 328, W, 104, '#226149');
    p(0, 364, W, 68, '#184736'); p(0, 396, W, 36, '#103125');
    // Mossy rocks & wooden signpost
    p(218, 276, 36, 22, '#475569'); p(222, 276, 28, 8, '#4ade80');
    drawDetailedMushroom(c, 72, 336, 3.1, false);
    drawDetailedMushroom(c, 148, 352, 1.44, false);
    drawDetailedMushroom(c, 564, 332, 3.04, true);
    drawDetailedMushroom(c, 488, 356, 1.52, true);
  } else if (theme === 'beach') {
    const sky = isNight
      ? ['#020617', '#0f172a', '#1e1b4b', '#1e293b', '#312e81']
      : isEve
      ? ['#7c2d12', '#c2410c', '#ea580c', '#f97316', '#fdba74']
      : isMorn
      ? ['#f472b6', '#fb7185', '#fdba74', '#fde68a', '#bae6fd']
      : ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#bae6fd'];
    sky.forEach((col, i) => p(0, i * 44, W, 48, col));
    // Sun or Moon
    if (isNight) {
      p(292, 74, 52, 52, '#fef9c3'); p(306, 78, 38, 38, '#1e1b4b');
    } else {
      const sy = isEve ? 136 : (isMorn ? 114 : 74);
      p(284, sy, 72, 72, '#fde047'); p(296, sy + 12, 48, 48, '#fef9c3');
    }
    // Ocean + reflection
    p(0, 216, W, 84, isNight ? '#0f172a' : '#0369a1');
    p(0, 232, W, 68, isNight ? '#1e293b' : '#0284c7');
    p(0, 256, W, 44, isNight ? '#1e3a5f' : '#0ea5e9');
    for (let y = 224; y < 292; y += 10) {
      const rw = 84 - (y - 224) * 0.6;
      p(320 - rw / 2, y, rw, 4, isNight ? '#cbd5e1' : '#fef08a');
    }
    // Golden sand + Striped Beach Umbrella + Surfboard!
    p(0, 292, W, 140, isNight ? '#92784a' : '#fde68a');
    p(0, 306, W, 126, isNight ? '#78613a' : '#fcd34d');
    p(0, 356, W, 76, isNight ? '#5c492b' : '#f59e0b');
    // Beach umbrella on left
    p(148, 198, 6, 108, '#f8fafc');
    p(98, 178, 106, 24, '#ef4444'); p(118, 178, 22, 24, '#ffffff'); p(162, 178, 22, 24, '#ffffff');
    // Surfboard stuck in sand on right
    p(468, 216, 22, 92, '#38bdf8'); p(476, 216, 6, 92, '#fde047');
    // Palm trees
    for (let i = 0; i < 12; i++) p(32 + i * 2.8, 308 - i * 16, 20, 18, i % 2 ? '#78350f' : '#92400e');
    drawFoliageCluster(c, 64, 112, 48, '#14532d', '#15803d', '#22c55e');
    for (let i = 0; i < 11; i++) p(592 - i * 2.8, 308 - i * 16, 20, 18, i % 2 ? '#78350f' : '#92400e');
    drawFoliageCluster(c, 560, 120, 44, '#14532d', '#15803d', '#22c55e');
  } else if (theme === 'meadow') {
    const sky = isNight
      ? ['#090d1f', '#111936', '#1e293b', '#312e81']
      : isEve
      ? ['#7c2d12', '#ea580c', '#fb923c', '#fde68a']
      : isMorn
      ? ['#fbcfe8', '#fde68a', '#bae6fd', '#e0f2fe']
      : ['#0ea5e9', '#38bdf8', '#7dd3fc', '#bae6fd'];
    sky.forEach((col, i) => p(0, i * 62, W, 66, col));
    c.fillStyle = isNight ? '#14532d' : '#86efac'; c.beginPath(); c.arc(180, 420, 240, Math.PI, 0); c.fill();
    c.fillStyle = isNight ? '#166534' : '#4ade80'; c.beginPath(); c.arc(480, 432, 260, Math.PI, 0); c.fill();
    p(0, 296, W, 136, isNight ? '#14532d' : '#22c55e'); p(0, 344, W, 88, isNight ? '#052e16' : '#16a34a');
    // Windmill on right hill!
    p(492, 168, 44, 128, '#f8fafc'); p(486, 146, 56, 24, '#ef4444');
    p(462, 178, 104, 10, '#78350f'); p(509, 132, 10, 104, '#78350f');
    // Wooden farm fence
    for (let fx = 160; fx < 460; fx += 44) p(fx, 272, 10, 30, '#92400e');
    p(150, 280, 310, 6, '#b45309');
    // Sakura tree on left
    p(40, 148, 32, 172, '#713f12');
    drawFoliageCluster(c, 56, 124, 64, '#db2777', '#f472b6', '#fbcfe8');
    drawFoliageCluster(c, 128, 148, 44, '#db2777', '#f472b6', '#fce7f3');
    for (let i = 0; i < 24; i++) {
      const fx = (i * 73 + 30) % (W - 24) + 12, fy = 312 + (i % 5) * 22;
      p(fx, fy, 8, 8, '#ffffff'); p(fx + 2, fy + 2, 4, 4, '#facc15');
    }
  } else if (theme === 'office') {
    const wallCol = isNight ? '#0b1120' : (isEve ? '#1e1b2e' : '#334155');
    const winSky = isNight ? '#020617' : (isEve ? '#ea580c' : (isMorn ? '#fde68a' : '#38bdf8'));
    p(0, 0, W, 300, wallCol);
    p(0, 296, W, 136, '#1e293b'); p(0, 296, W, 8, '#475569');
    // Big Window with City Skyline!
    p(36, 58, 168, 142, '#0f172a'); p(44, 66, 152, 126, winSky);
    // City buildings
    p(52, 132, 28, 60, '#1e293b'); p(84, 108, 34, 84, '#0f172a'); p(122, 124, 30, 68, '#1e293b'); p(156, 140, 32, 52, '#0f172a');
    if (isNight || isEve) {
      [[60,144],[92,118],[102,134],[130,136],[164,152]].forEach(([wx,wy]) => p(wx, wy, 6, 8, '#fde047'));
    }
    p(118, 66, 4, 126, '#0f172a'); p(44, 128, 152, 4, '#0f172a');
    // Sticky notes "BUG" & "DEADLINE"
    p(222, 82, 54, 48, '#fde047'); p(228, 94, 36, 5, '#854d0e'); p(228, 106, 26, 5, '#854d0e');
    p(288, 74, 54, 48, '#fb7185'); p(294, 86, 38, 5, '#881337'); p(294, 98, 28, 5, '#881337');
    // Desk & Lamp + Dual Monitors
    p(56, 246, 528, 50, '#78350f'); p(56, 246, 528, 8, '#92400e');
    // Warm Desk Lamp on right (glows brightly at evening/night!)
    p(536, 136, 28, 20, '#f59e0b'); p(554, 156, 6, 90, '#475569'); p(530, 238, 42, 8, '#334155');
    if (isNight || isEve) {
      c.fillStyle = 'rgba(253, 224, 71, 0.16)';
      c.beginPath(); c.moveTo(536, 156); c.lineTo(564, 156); c.lineTo(584, 246); c.lineTo(488, 246); c.fill();
    }
    // Dual monitors with UI & code
    p(362, 138, 144, 88, '#0f172a'); p(370, 146, 128, 72, '#0369a1');
    p(380, 156, 64, 6, '#38bdf8'); p(380, 168, 92, 6, '#a7f3d0'); p(380, 180, 48, 6, '#fde047'); p(380, 192, 76, 6, '#f472b6');
    p(422, 226, 24, 20, '#334155');
    // Coffee Mug
    p(106, 214, 30, 32, '#f8fafc'); p(136, 220, 8, 18, '#cbd5e1'); p(110, 218, 22, 6, '#451a03');
  } else if (theme === 'sky') {
    const sky = isNight
      ? ['#020617', '#0f172a', '#1e1b4b', '#312e81']
      : isEve
      ? ['#7c2d12', '#c2410c', '#f97316', '#fde047']
      : isMorn
      ? ['#f472b6', '#fb923c', '#7dd3fc', '#e0f2fe']
      : ['#0284c7', '#0ea5e9', '#38bdf8', '#bae6fd'];
    sky.forEach((col, i) => p(0, i * 76, W, 80, col));
    if (!isNight) {
      const rb = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];
      rb.forEach((col, i) => {
        c.strokeStyle = col; c.lineWidth = 8;
        c.beginPath(); c.arc(320, 320, 220 - i * 8, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      });
    }
    // Hot Air Balloon!
    p(496, 86, 52, 56, '#ef4444'); p(508, 86, 28, 56, '#fde047');
    p(514, 152, 16, 14, '#78350f');
    p(512, 142, 3, 12, '#cbd5e1'); p(529, 142, 3, 12, '#cbd5e1');
    const cloud = (cx, cy, r) => {
      const cc = isNight ? '#475569' : (isEve ? '#fed7aa' : '#ffffff');
      p(cx - r, cy - r * 0.4, r * 2, r * 0.8, cc);
      p(cx - r * 0.6, cy - r * 0.8, r * 1.2, r * 0.6, cc);
    };
    cloud(120, 124, 48);
    p(0, 308, W, 124, isNight ? '#334155' : '#f8fafc');
    for (let x = 20; x < W; x += 88) cloud(x + 24, 308, 46);
  } else if (theme === 'underwater') {
    const sea = isNight
      ? ['#020617', '#042f2e', '#083344', '#0e7490']
      : ['#083344', '#0e7490', '#0284c7', '#0369a1'];
    sea.forEach((col, i) => p(0, i * 78, W, 82, col));
    if (!isNight) {
      c.fillStyle = isEve ? 'rgba(253, 186, 116, 0.10)' : 'rgba(186, 230, 253, 0.14)';
      c.beginPath(); c.moveTo(140, 0); c.lineTo(240, 0); c.lineTo(150, 340); c.lineTo(60, 340); c.fill();
      c.beginPath(); c.moveTo(390, 0); c.lineTo(480, 0); c.lineTo(420, 340); c.lineTo(310, 340); c.fill();
    }
    // Sunken Ship Mast & Anchor silhouette
    p(148, 134, 10, 168, '#1e293b'); p(118, 168, 70, 8, '#1e293b');
    p(92, 232, 120, 70, '#334155');
    p(0, 300, W, 132, isNight ? '#92784a' : '#fde68a'); p(0, 328, W, 104, isNight ? '#78613a' : '#fcd34d');
    for (let sx = 40; sx < 130; sx += 28) { p(sx, 200, 12, 104, '#15803d'); p(sx + 4, 212, 4, 88, '#22c55e'); }
    p(510, 240, 18, 64, '#f43f5e'); p(494, 256, 16, 16, '#fb7185'); p(528, 250, 18, 16, '#fb7185');
    // Glowing Treasure Chest
    p(428, 266, 64, 38, '#78350f'); p(428, 266, 64, 12, '#b45309');
    p(436, 274, 48, 8, '#facc15'); p(454, 276, 12, 14, '#fef08a');
  } else if (theme === 'volcano') {
    const sky = isNight
      ? ['#1c0606', '#3b0a0a', '#5c1111', '#7f1d1d']
      : isEve
      ? ['#450a0a', '#7f1d1d', '#b91c1c', '#ea580c']
      : ['#7f1d1d', '#991b1b', '#c2410c', '#fb923c'];
    sky.forEach((col, i) => p(0, i * 76, W, 80, col));
    // Erupting volcano cone + lava fall
    p(210, 120, 220, 180, '#292524'); p(250, 80, 140, 50, '#44403c');
    p(274, 80, 92, 20, '#f97316'); p(290, 80, 60, 12, '#fde047');
    p(304, 100, 26, 200, '#ea580c'); p(312, 100, 10, 200, '#fde047');
    p(0, 296, W, 136, '#1c1917'); p(0, 304, W, 18, '#44403c');
    p(0, 366, W, 38, '#ea580c'); p(0, 374, W, 20, '#facc15');
    // "THIS IS FINE" table & coffee mug
    p(92, 268, 72, 10, '#92400e'); p(100, 278, 8, 24, '#78350f'); p(148, 278, 8, 24, '#78350f');
    p(118, 244, 20, 24, '#ffffff'); p(138, 250, 6, 12, '#e2e8f0');
  } else if (theme === 'fridge') {
    p(0, 0, W, 432, isNight ? '#93c5fd' : '#dbeafe');
    p(20, 46, W - 40, 254, isNight ? '#dbeafe' : '#eff6ff');
    // Top Fridge Bulb Cone
    p(292, 46, 56, 16, '#fef08a');
    c.fillStyle = isNight ? 'rgba(254, 240, 138, 0.22)' : 'rgba(255, 255, 255, 0.16)';
    c.beginPath(); c.moveTo(292, 62); c.lineTo(348, 62); c.lineTo(440, 300); c.lineTo(200, 300); c.fill();
    p(20, 162, W - 40, 8, '#93c5fd'); p(20, 296, W - 40, 12, '#60a5fa');
    p(0, 308, W, 124, '#bfdbfe');
    // Giant "MILK" Carton + Cheese + Soda Cans
    p(62, 178, 66, 118, '#ffffff'); p(62, 178, 66, 36, '#3b82f6'); p(74, 158, 42, 20, '#eff6ff');
    p(74, 226, 42, 32, '#93c5fd');
    p(474, 222, 88, 74, '#facc15'); p(488, 236, 16, 16, '#ca8a04'); p(524, 256, 20, 20, '#ca8a04');
    p(156, 86, 22, 54, '#f43f5e'); p(164, 140, 6, 22, '#d97706');
    p(196, 86, 22, 54, '#22c55e'); p(204, 140, 6, 22, '#d97706');
    p(496, 98, 28, 56, '#ef4444'); p(532, 98, 28, 56, '#38bdf8');
  } else if (theme === 'toilet') {
    for (let y = 44; y < 300; y += 32) {
      for (let x = 0; x < W; x += 32) {
        const c1 = isNight ? '#cbd5e1' : '#f1f5f9', c2 = isNight ? '#94a3b8' : '#e2e8f0';
        p(x, y, 32, 32, ((x / 32 + y / 32) % 2 === 0) ? c1 : c2);
      }
    }
    p(0, 296, W, 136, isNight ? '#94a3b8' : '#cbd5e1'); p(0, 296, W, 8, '#64748b');
    // Wall Mirror with reflection
    p(254, 72, 132, 96, '#475569'); p(262, 80, 116, 80, '#bae6fd');
    p(274, 92, 18, 56, 'rgba(255,255,255,0.55)');
    // Golden VIP Toilet + Toilet Paper Roll + Bathtub & Duck
    p(58, 174, 52, 62, '#facc15'); p(64, 180, 40, 50, '#fef08a');
    p(50, 236, 76, 20, '#eab308'); p(66, 256, 44, 44, '#ca8a04');
    p(166, 198, 34, 28, '#ffffff'); p(166, 212, 14, 34, '#f8fafc'); p(194, 206, 8, 12, '#94a3b8');
    p(456, 236, 132, 64, '#ffffff'); p(450, 228, 144, 12, '#e2e8f0');
    p(500, 208, 28, 22, '#facc15'); p(524, 214, 10, 6, '#f97316');
  } else if (theme === 'moon') {
    p(0, 0, W, 304, isNight ? '#02040a' : '#090d24');
    c.fillStyle = '#2563eb'; c.beginPath(); c.arc(124, 128, 42, 0, Math.PI * 2); c.fill();
    p(108, 110, 22, 16, '#22c55e'); p(130, 126, 18, 20, '#22c55e'); p(100, 134, 16, 10, '#ffffff');
    // Retro Rocket Lander on left!
    p(44, 176, 36, 72, '#e2e8f0'); p(52, 152, 20, 24, '#ef4444');
    p(36, 228, 14, 34, '#ef4444'); p(74, 228, 14, 34, '#ef4444');
    p(54, 194, 16, 16, '#38bdf8');
    p(0, 292, W, 140, '#fde047'); p(0, 320, W, 112, '#eab308');
    const crater = (cx, cy, rw, rh) => { p(cx, cy, rw, rh, '#ca8a04'); p(cx + 4, cy + 4, rw - 8, rh - 8, '#a16207'); };
    crater(72, 338, 64, 24); crater(460, 346, 82, 28); crater(260, 386, 54, 18);
    p(508, 174, 6, 122, '#e2e8f0'); p(514, 178, 56, 36, '#ef4444'); p(534, 188, 16, 16, '#fde047');
  } else if (theme === 'cafe') {
    p(0, 0, W, 298, isNight ? '#2e1002' : '#451a03');
    for (let y = 52; y < 290; y += 28) p(0, y, W, 3, '#1f0b01');
    // Rainy/Sunny Window reflecting time of day
    const winCol = isNight ? '#0f172a' : (isEve ? '#ea580c' : (isMorn ? '#fde68a' : '#7dd3fc'));
    p(52, 74, 172, 138, '#78350f'); p(62, 84, 152, 118, winCol);
    p(136, 84, 4, 118, '#78350f');
    // Glowing Edison string lights!
    for (let lx = 60; lx < 580; lx += 84) {
      p(lx, 54, 6, 14, '#1c1917');
      p(lx - 4, 68, 14, 14, (isNight || isEve) ? '#fde047' : '#fed7aa');
    }
    // Espresso Machine & Menu Board
    p(392, 82, 184, 96, '#1c1917'); p(398, 88, 172, 84, '#09090b');
    p(414, 104, 84, 6, '#fde047'); p(414, 122, 120, 5, '#e2e8f0'); p(414, 138, 96, 5, '#5eead4');
    p(448, 224, 92, 72, '#475569'); p(460, 232, 68, 20, '#94a3b8'); p(476, 266, 20, 22, '#f8fafc');
    p(0, 296, W, 136, '#78350f'); p(0, 296, W, 10, '#92400e');
  } else if (theme === 'xmas_village') {
    // 🎄 CHRISTMAS GIFT THEME: Starry winter night, cozy cabin, giant twinkling pine tree, snowman & gifts!
    ['#081026', '#0e1b3d', '#152754', '#1e356d'].forEach((col, i) => p(0, i * 74, W, 78, col));
    // Glowing crescent moon (top-center-right)
    p(312, 68, 34, 34, '#fef08a'); p(322, 66, 28, 28, '#0e1b3d');
    // Distant snowy pine hills
    for (let tx = 0; tx < W; tx += 36) {
      const th = 42 + ((tx * 17) % 34);
      p(tx, 296 - th, 28, th, '#102446');
      p(tx + 6, 296 - th - 14, 16, 16, '#152e58');
      p(tx + 8, 296 - th - 14, 12, 5, '#cbd5e1');
    }
    // Snowy ground & curved path
    p(0, 296, W, 136, '#e2e8f0');
    p(0, 314, W, 118, '#f1f5f9');
    p(0, 352, W, 80, '#cbd5e1');
    // Cozy Wooden Holiday Cabin (left)
    p(56, 122, 24, 52, '#7f1d1d'); p(52, 118, 32, 8, '#f8fafc'); // Brick chimney
    // Pitched snow-covered red roof
    for (let r = 0; r < 14; r++) {
      p(22 + r * 6, 202 - r * 5, 196 - r * 12, 7, r < 3 ? '#f8fafc' : '#991b1b');
    }
    p(18, 202, 204, 10, '#f8fafc'); p(26, 210, 188, 6, '#bae6fd');
    // Cabin log walls
    p(36, 212, 168, 96, '#78350f');
    for (let ly = 222; ly < 304; ly += 14) p(36, ly, 168, 3, '#451a03');
    // Warm glowing windows + snow sills
    const drawWin = (wx, wy) => {
      p(wx - 4, wy - 4, 44, 44, '#451a03');
      p(wx, wy, 36, 36, '#fbbf24'); p(wx + 4, wy + 4, 28, 24, '#fef08a');
      p(wx + 16, wy, 4, 36, '#78350f'); p(wx, wy + 16, 36, 4, '#78350f');
      p(wx - 4, wy + 36, 44, 6, '#f8fafc');
    };
    drawWin(50, 232); drawWin(152, 232);
    // Wooden cabin door + holly wreath
    p(100, 240, 40, 68, '#451a03'); p(104, 244, 32, 64, '#92400e');
    p(112, 254, 16, 16, '#15803d'); p(116, 258, 8, 8, '#92400e'); p(117, 252, 6, 5, '#ef4444');
    p(130, 278, 4, 4, '#fde047');
    // Cute Snowman (center-left)
    p(248, 282, 34, 28, '#f8fafc'); p(252, 258, 26, 26, '#ffffff'); p(256, 238, 18, 22, '#ffffff');
    p(252, 232, 26, 6, '#1e293b'); p(256, 218, 18, 14, '#1e293b'); p(256, 228, 18, 4, '#dc2626'); // Top hat
    p(260, 245, 3, 3, '#0f172a'); p(268, 245, 3, 3, '#0f172a'); p(264, 249, 10, 4, '#f97316'); // Face + carrot
    p(252, 258, 26, 7, '#dc2626'); p(272, 262, 6, 16, '#ef4444'); // Red scarf
    // Giant Layered Pixel Christmas Tree (right)
    p(474, 276, 36, 38, '#5c2d0c');
    const tiers = [
      { y: 248, w: 152, h: 36 }, { y: 214, w: 128, h: 38 },
      { y: 180, w: 102, h: 38 }, { y: 148, w: 76, h: 36 },
      { y: 120, w: 50, h: 32 }, { y: 98, w: 26, h: 26 },
    ];
    tiers.forEach((tr) => {
      const lx = 492 - tr.w / 2;
      p(lx, tr.y, tr.w, tr.h, '#065f46');
      p(lx + 6, tr.y + 4, tr.w - 12, tr.h - 10, '#047857');
      p(lx + 10, tr.y, tr.w - 20, 6, '#e2e8f0'); // Snow dusting
    });
    // Golden star topper
    p(486, 80, 12, 18, '#fde047'); p(480, 86, 24, 8, '#fef08a');
    // Wrapped Gift Boxes under the tree
    const gift = (gx, gy, gw, gh, c1, c2) => {
      p(gx, gy, gw, gh, c1); p(gx + gw / 2 - 3, gy, 6, gh, c2); p(gx, gy + gh / 2 - 3, gw, 6, c2);
      p(gx + gw / 2 - 6, gy - 5, 12, 5, c2);
    };
    gift(424, 294, 34, 26, '#dc2626', '#fde047');
    gift(466, 298, 28, 24, '#0284c7', '#f472b6');
    gift(518, 292, 38, 28, '#9333ea', '#fde047');
    gift(558, 302, 24, 20, '#16a34a', '#ef4444');
    // Festive garland cord draped along top
    for (let gx = 0; gx < W; gx += 8) {
      const sag = Math.round(Math.sin((gx % 160) / 160 * Math.PI) * 18);
      p(gx, 48 + sag, 8, 3, '#1e293b');
    }
  } else if (theme === 'konbini_711') {
    // 🏪 7-ELEVEN PIXEL STREET CORNER (modeled after ảnh.webp)
    p(0, 0, W, 160, '#94a3b8');
    // Lush layered pixel tree canopy behind store
    for (let tx = 64; tx < W + 40; tx += 44) {
      p(tx - 30, 0, 72, 134, '#064e3b');
      p(tx - 22, 8, 56, 110, '#15803d');
      p(tx - 12, 14, 36, 76, '#22c55e');
      p(tx - 4, 20, 16, 24, '#4ade80');
    }
    // Overhead diagonal utility wires
    for (let wx = 44; wx < W; wx += 10) {
      const wy1 = 22 + Math.round(Math.sin((wx / W) * Math.PI) * 18);
      p(wx, wy1, 10, 3, '#1e293b');
      p(wx, wy1 + 14, 10, 3, '#0f172a');
    }
    // Shaded back alley & left brick building
    p(80, 128, 100, 180, '#334155');
    p(122, 132, 22, 104, '#0f172a');
    p(0, 0, 84, 308, '#786252');
    for (let by = 8; by < 304; by += 12) p(0, by, 84, 3, '#57463a');
    p(0, 74, 84, 62, '#cbd5e1'); // Left pale concrete sign panel
    // Streetlamp pole (far left)
    p(10, 0, 14, 308, '#64748b'); p(14, 0, 4, 308, '#94a3b8');
    p(4, 82, 26, 12, '#f59e0b'); p(8, 86, 18, 6, '#fef08a');
    // Directional green street sign pole ("HAPPY" / "2000F")
    p(84, 126, 8, 182, '#7c3f23');
    p(32, 138, 76, 22, '#f8fafc'); p(36, 141, 68, 16, '#1f6f68');
    c.fillStyle = '#f8fafc'; c.font = 'bold 11px monospace'; c.fillText('HAPPY', 48, 153);
    p(72, 164, 72, 22, '#f8fafc'); p(76, 167, 64, 16, '#1f6f68');
    c.fillStyle = '#f8fafc'; c.fillText('2000F', 88, 179);
    // 7-ELEVEN Main Storefront Building (x = 176..640)
    p(172, 96, 468, 212, '#57463a');
    p(172, 96, 468, 48, '#cbd5e1'); // Fascia frame
    // Iconic Orange / White / Green / Red horizontal stripes!
    p(182, 104, 458, 6, '#f97316');
    p(182, 114, 458, 10, '#15803d');
    p(182, 128, 458, 7, '#dc2626');
    // Center white "7 ELEVEN" badge box
    p(398, 98, 44, 44, '#f8fafc');
    p(414, 104, 14, 5, '#f97316'); p(420, 109, 6, 10, '#dc2626'); p(414, 122, 16, 4, '#15803d'); p(418, 128, 6, 10, '#dc2626');
    // Brick header strip above windows
    p(182, 144, 458, 26, '#856d56');
    for (let bx = 186; bx < W; bx += 22) p(bx, 154, 12, 4, '#6b5642');
    // Light-blue glass storefront panes + stocked shelves inside
    p(198, 170, 442, 126, '#e2e8f0');
    const panes = [204, 268, 368, 424, 480, 566];
    panes.forEach((px0, idx) => {
      const pw = (idx === 2 || idx === 3) ? 50 : (idx === 5 ? 68 : 58);
      p(px0, 178, pw, 110, '#bae6fd');
      p(px0 + 4, 184, pw - 8, 98, '#dbeafe');
      // Stocked interior snack shelves
      p(px0 + 6, 224, pw - 12, 5, '#94a3b8');
      p(px0 + 6, 250, pw - 12, 5, '#94a3b8');
      for (let sx = px0 + 8; sx < px0 + pw - 14; sx += 10) {
        p(sx, 214, 6, 10, (sx % 20 === 0) ? '#ef4444' : '#3b82f6');
        p(sx, 240, 6, 10, (sx % 20 === 0) ? '#22c55e' : '#f59e0b');
      }
    });
    // "GOOD FOOD" posters & twin "7" door decals
    p(214, 194, 38, 56, '#15803d'); p(220, 200, 26, 20, '#b45309'); p(218, 224, 30, 18, '#f8fafc');
    p(278, 194, 42, 56, '#dc2626'); p(284, 200, 30, 22, '#fef08a'); p(282, 226, 34, 16, '#f8fafc');
    p(378, 196, 30, 34, '#15803d'); p(386, 202, 14, 6, '#f97316'); p(392, 208, 6, 16, '#dc2626');
    p(434, 196, 30, 34, '#15803d'); p(442, 202, 14, 6, '#f97316'); p(448, 208, 6, 16, '#dc2626');
    p(514, 194, 38, 56, '#15803d'); p(520, 200, 26, 20, '#b45309'); p(518, 224, 30, 18, '#f8fafc');
    // Black trash bin + lush potted pixel bush
    p(334, 250, 26, 54, '#1e293b'); p(338, 256, 18, 6, '#e2e8f0'); p(342, 268, 10, 8, '#ef4444');
    p(484, 286, 26, 20, '#1e293b'); p(476, 242, 42, 46, '#15803d'); p(482, 246, 30, 34, '#22c55e'); p(490, 250, 14, 14, '#4ade80');
    // Yellow pedestrian crossing sign (foreground left of store)
    p(248, 128, 8, 180, '#7c3f23');
    c.fillStyle = '#facc15';
    c.beginPath(); c.moveTo(252, 134); c.lineTo(276, 158); c.lineTo(252, 182); c.lineTo(228, 158); c.closePath(); c.fill();
    p(249, 148, 6, 6, '#0f172a'); p(248, 156, 8, 10, '#0f172a'); p(246, 166, 4, 8, '#0f172a'); p(254, 166, 4, 8, '#0f172a');
    // Sidewalk, yellow painted curbs & zebra crosswalk road
    p(0, 304, W, 24, '#cbd5e1');
    p(0, 314, 122, 16, '#facc15'); p(0, 326, 122, 5, '#ca8a04');
    p(218, 314, 422, 16, '#facc15'); p(218, 326, 422, 5, '#ca8a04');
    p(0, 330, W, 102, '#94a3b8');
    p(0, 336, W, 4, '#e2e8f0'); p(0, 360, W, 4, '#cbd5e1');
    // Perspective white zebra crosswalk stripes (left)
    for (let zi = 0; zi < 6; zi++) {
      const zy = 338 + zi * 16;
      p(108 - zi * 10, zy, 128 + zi * 20, 9, '#f1f5f9');
    }
  } else if (theme === 'sakura_bench') {
    // 🌸 GIANT SAKURA TREE, WARM PARK LANTERN & WOODEN BENCH (modeled after ảnh (1).webp)
    ['#0f3d3e', '#1a5c58', '#2a7b72', '#499e8e'].forEach((col, i) => p(0, i * 84, W, 88, col));
    // Misty silhouetted forest trees in background
    for (let bx = 24; bx < W; bx += 78) {
      p(bx, 110, 26, 234, '#1b5350');
      p(bx + 42, 140, 18, 204, '#236862');
    }
    // Petal-strewn grassy clearing & sunlit stone path
    p(0, 332, W, 100, '#166534');
    p(0, 342, W, 56, '#4d7c58');
    p(140, 354, 460, 28, '#a7c4a0');
    p(200, 360, 360, 14, '#d6d3c4');
    // Scattered fallen pink sakura petals on the ground
    for (let px0 = 24; px0 < W - 20; px0 += 18) {
      const py0 = 342 + ((px0 * 13) % 72);
      p(px0, py0, 10, 4, (px0 % 36 === 0) ? '#fbcfe8' : '#f472b6');
    }
    // Massive Gnarled Cherry Blossom Tree Trunk & Sweeping Arching Branches (left -> right)
    p(48, 240, 74, 128, '#1e1614'); p(104, 248, 18, 102, '#4a3525'); // Warm lantern-lit bark edge
    p(22, 336, 134, 28, '#1e1614'); // Spreading roots
    // Main diagonal trunk & arching boughs across sky
    for (let s = 0; s < 14; s++) {
      p(64 + s * 14, 246 - s * 12, 54 - s * 2, 26, '#231815');
      p(94 + s * 14, 252 - s * 12, 10, 16, '#5c4028');
    }
    for (let b = 0; b < 18; b++) {
      p(160 + b * 22, 116 + Math.round(Math.sin(b * 0.25) * 18), 32, 14, '#231815');
      p(210 + b * 20, 160 + Math.round(b * 2.2), 24, 10, '#291c18');
    }
    // Lush Multi-Toned Pixel Cherry Blossom Canopy (filling entire top arch!)
    const blossoms = [
      [0,0,170,118],[130,0,190,148],[280,0,210,168],[440,0,200,196],
      [36,68,140,86],[190,84,180,104],[350,92,190,124],[500,112,140,128],
    ];
    blossoms.forEach(([bx, by, bw, bh]) => {
      p(bx, by, bw, bh, '#9d174d');
      p(bx + 8, by + 6, bw - 16, bh - 18, '#db2777');
      p(bx + 18, by + 10, bw - 36, bh - 34, '#f472b6');
      p(bx + 28, by + 16, bw - 64, bh - 56, '#fbcfe8');
      p(bx + 42, by + 22, Math.max(20, bw - 108), Math.max(14, bh - 82), '#fff1f2');
    });
    // Vintage Park Street Lantern (under tree on left)
    p(170, 264, 6, 86, '#1f2937'); p(162, 340, 22, 12, '#374151');
    p(156, 240, 34, 8, '#3f2318'); p(162, 234, 22, 6, '#573021'); // Lantern cap
    p(160, 248, 26, 20, '#451a03'); p(164, 250, 18, 16, '#fef08a'); p(172, 250, 2, 16, '#78350f');
    // Weathered Slatted Wooden Park Bench
    p(202, 336, 8, 24, '#1f2937'); p(318, 336, 8, 24, '#1f2937'); // Iron legs
    p(196, 300, 134, 9, '#7c3f23'); p(198, 312, 132, 9, '#92400e'); p(200, 324, 130, 9, '#78350f');
    p(190, 334, 146, 8, '#b45309'); // Seat plank
    p(220, 330, 10, 4, '#fbcfe8'); p(286, 330, 12, 4, '#f9a8d4'); // Petals on bench!
  } else if (theme === 'fuji_lawson') {
    // 🗻 SNOWY MOUNT FUJI + GLOWING LAWSON KONBINI (modeled after ảnh (2).webp)
    ['#243356', '#2e3f69', '#3d4c77', '#5d537a'].forEach((col, i) => p(0, i * 62, W, 66, col));
    // Majestic Mount Fuji centered behind store
    for (let row = 0; row < 38; row++) {
      const fy = 78 + row * 5;
      const fw = 52 + row * 15;
      const fx = Math.round(W / 2 - fw / 2);
      p(fx, fy, fw, 6, row < 12 ? '#64748b' : '#2e385c');
      if (row < 16) {
        // Crisp snow cap & streaks
        p(fx + 8, fy, fw - 16, 6, '#94a3b8');
        p(fx + 18, fy, Math.max(12, fw - 38), 5, '#cbd5e1');
      }
    }
    // Distant snowy village rooftops & pines on left/right horizon
    p(0, 266, 94, 48, '#283454'); p(0, 262, 68, 8, '#cbd5e1');
    p(538, 262, 102, 52, '#283454'); p(552, 258, 88, 8, '#cbd5e1');
    // Snowy road foreground
    p(0, 316, W, 116, '#4c577d');
    p(0, 344, W, 18, '#647099');
    p(0, 366, W, 66, '#546087');
    // Iconic LAWSON Storefront (centered x = 92..500)
    p(88, 208, 412, 140, '#3e4661'); // Roof & brick frame
    p(84, 224, 420, 24, '#f8fafc'); // Glowing fascia box
    p(90, 228, 408, 5, '#facc15');  // Yellow top accent
    p(90, 234, 408, 8, '#0284c7');  // Signature Lawson blue stripe
    p(90, 243, 408, 4, '#f472b6');  // Pink bottom stripe
    // Center white LAWSON nameplate
    p(230, 224, 128, 24, '#f8fafc');
    c.fillStyle = '#0284c7'; c.font = 'bold 17px monospace'; c.textAlign = 'center';
    c.fillText('LAWSON', 294, 242); c.textAlign = 'left';
    // Warm golden interior glass windows + stocked colorful shelves
    p(108, 254, 372, 86, '#334155');
    p(114, 258, 360, 78, '#fef3c7');
    p(114, 258, 360, 22, '#fde68a'); // Ceiling fluorescent warmth
    for (let sx = 122; sx < 464; sx += 18) {
      if (sx > 258 && sx < 326) continue; // Keep sliding doors open/clear
      p(sx, 286, 12, 14, (sx % 36 === 0) ? '#ef4444' : '#38bdf8');
      p(sx, 306, 12, 14, (sx % 36 === 0) ? '#22c55e' : '#f59e0b');
      p(sx, 322, 12, 10, '#f472b6');
    }
    // Window mullions & center glass sliding doors
    [166, 224, 266, 322, 364, 422].forEach(mx => p(mx, 256, 5, 84, '#334155'));
    p(292, 256, 4, 84, '#475569');
    // Sidewalk A-frame promo signs
    p(228, 316, 26, 32, '#1e293b'); p(232, 320, 18, 22, '#38bdf8');
    p(334, 316, 26, 32, '#1e293b'); p(338, 320, 18, 22, '#fb923c');
    // Cute Parked Red Kei-Truck on the right (x = 496..568)
    p(502, 294, 58, 44, '#991b1b'); p(508, 298, 46, 18, '#38bdf8'); // Cab + windshield
    p(504, 324, 12, 6, '#fef08a'); p(546, 324, 12, 6, '#fef08a'); // Headlights
    p(506, 336, 12, 10, '#0f172a'); p(544, 336, 12, 10, '#0f172a'); // Tires
    // Two Symmetrical Vintage Streetlamps (left x=36, right x=596)
    [38, 598].forEach((lx) => {
      p(lx - 4, 206, 8, 152, '#1e293b');
      p(lx - 14, 222, 28, 4, '#1e293b');
      p(lx - 14, 182, 28, 8, '#1e293b'); p(lx - 8, 176, 16, 6, '#1e293b');
      p(lx - 10, 190, 20, 18, '#fef08a'); p(lx - 6, 192, 12, 14, '#ffffff');
    });
  } else {
    // Space
    const sky = isNight
      ? ['#050312', '#0b0622', '#130b33', '#1c1147']
      : ['#0f0a2a', '#1b1347', '#261a61', '#312178'];
    sky.forEach((col, i) => p(0, i * 76, W, 80, col));
    c.fillStyle = 'rgba(192, 132, 252, 0.16)';
    c.beginPath(); c.ellipse(180, 152, 140, 56, -0.3, 0, Math.PI * 2); c.fill();
    p(456, 88, 68, 68, '#a855f7'); p(468, 100, 40, 40, '#d8b4fe');
    p(424, 118, 132, 10, '#f472b6');
    // Pixel UFO!
    p(122, 104, 36, 16, '#38bdf8'); p(104, 118, 72, 14, '#94a3b8'); p(116, 122, 10, 6, '#fde047'); p(154, 122, 10, 6, '#fde047');
    p(0, 296, W, 136, '#1e1b4b'); p(0, 304, W, 12, '#6366f1'); p(0, 316, W, 116, '#312e81');
    for (let x = 0; x < W; x += 64) p(x, 316, 4, 116, 'rgba(129, 140, 248, 0.25)');
  }
  return off;
}

function px(x, y, w, h, col) { pxOn(ctx, x, y, w, h, col); }

function drawBackground(now) {
  const theme = S.pet.theme || 'pastel';
  const period = getTimePeriod();
  const key = `${theme}_${period}`;
  if (!bgCache[key]) bgCache[key] = buildThemeBg(theme, period);
  ctx.drawImage(bgCache[key], 0, 0);

  for (const f of fireflies) {
    if (theme === 'pastel') {
      const fx = (f.x + Math.sin(now * 0.0009 * f.sp + f.ph) * 28 + W) % W;
      const fy = f.y + Math.cos(now * 0.0012 * f.sp + f.ph) * 14;
      const a = 0.25 + 0.72 * (0.5 + 0.5 * Math.sin(now * 0.0032 + f.ph));
      ctx.fillStyle = `rgba(187, 247, 208, ${a.toFixed(2)})`;
      ctx.fillRect(Math.round(fx), Math.round(fy), f.size, f.size);
    } else if (theme === 'meadow') {
      const fx = (f.x + now * 0.04 * f.sp) % W;
      const fy = (f.y + now * 0.024 * f.sp) % 360;
      px(fx, fy, 8, 5, '#fbcfe8');
    } else if (theme === 'space') {
      const bright = Math.sin(now * 0.004 + f.ph) > 0.1;
      px(f.x, f.y * 0.82, bright ? 6 : 4, bright ? 6 : 4, bright ? '#fef08a' : '#94a3b8');
    } else if (theme === 'beach') {
      const wx = (f.x + now * 0.03 * f.sp) % W;
      if (f.y > 216 && f.y < 288) px(wx, f.y, 24, 4, 'rgba(255,255,255,0.45)');
    } else if (theme === 'underwater') {
      const by = H - ((f.y + now * 0.045 * f.sp) % (H - 46));
      const bx = f.x + Math.sin(now * 0.003 + f.ph) * 8;
      px(bx, by, 7, 7, 'rgba(224, 242, 254, 0.55)');
    } else if (theme === 'volcano') {
      const ey = H - ((f.y + now * 0.06 * f.sp) % (H - 46));
      const ex = f.x + Math.sin(now * 0.005 + f.ph) * 14;
      px(ex, ey, 5, 5, Math.sin(now * 0.01 + f.ph) > 0 ? '#fde047' : '#fb923c');
    } else if (theme === 'fridge') {
      const fy = 46 + ((f.y + now * 0.025 * f.sp) % 260);
      px(f.x, fy, 4, 4, 'rgba(255,255,255,0.85)');
    } else if (theme === 'moon') {
      const bright = Math.sin(now * 0.004 + f.ph) > 0.2;
      if (f.y < 280) px(f.x, f.y, 4, 4, bright ? '#ffffff' : '#64748b');
    } else if (theme === 'cafe') {
      if (f.x > 64 && f.x < 210 && f.y > 86 && f.y < 196) {
        const ry = 86 + ((f.y + now * 0.14 * f.sp) % 110);
        px(f.x, ry, 2, 10, 'rgba(147, 197, 253, 0.55)');
      }
    } else if (theme === 'sky') {
      const cx = (f.x + now * 0.02 * f.sp) % W;
      if (f.y < 160) px(cx, f.y, 16, 4, 'rgba(255,255,255,0.45)');
    } else if (theme === 'office') {
      if (f.x % 4 === 0 && f.y < 240) {
        px(494, 152 + (f.ph % 3) * 10, 4, 4, Math.sin(now * 0.01 + f.ph) > 0 ? '#4ade80' : '#ef4444');
      }
    } else if (theme === 'toilet') {
      const sy = 230 - ((now * 0.03 * f.sp + f.ph * 20) % 42);
      if (f.x > 460 && f.x < 576) px(f.x, sy, 6, 6, 'rgba(255,255,255,0.45)');
    } else if (theme === 'xmas_village') {
      // Multi-depth gentle falling pixel snow
      const sy = 44 + ((f.y + now * 0.032 * f.sp) % (H - 44));
      const sx = (f.x + Math.sin(now * 0.0014 * f.sp + f.ph) * 20 + W) % W;
      const sz = (f.size > 4) ? 5 : 3;
      px(sx, sy, sz, sz, 'rgba(255,255,255,0.88)');
    } else if (theme === 'sakura_bench') {
      // Multi-depth spiraling pink cherry blossom petals + golden forest motes
      const sy = 44 + ((f.y + now * 0.028 * f.sp) % (H - 58));
      const sx = (f.x + now * 0.022 * f.sp + Math.sin(now * 0.0022 + f.ph) * 18) % W;
      const pCol = (f.ph > 4.0) ? '#fff1f2' : ((f.ph > 2.0) ? '#fbcfe8' : '#f472b6');
      px(sx, sy, 6, 4, pCol);
    } else if (theme === 'fuji_lawson') {
      // Multi-layered winter snow falling across Mt. Fuji & Lawson
      const sy = 44 + ((f.y + now * 0.036 * f.sp) % (H - 44));
      const sx = (f.x + Math.sin(now * 0.0011 + f.ph) * 14 + W) % W;
      const sz = (f.size > 4) ? 6 : 4;
      px(sx, sy, sz, sz, 'rgba(241,245,249,0.90)');
    } else if (theme === 'konbini_711') {
      // Occasional gentle drifting green street leaves from tree canopy
      if (f.ph < 1.8) {
        const ly = 54 + ((f.y + now * 0.020 * f.sp) % 248);
        const lx = (f.x + Math.sin(now * 0.002 + f.ph) * 24 + W) % W;
        px(lx, ly, 5, 3, '#4ade80');
      }
    }
  }

  // Rich scene-specific hero idle animations for the 4 new pixel-art backgrounds
  if (theme === 'xmas_village') {
    // 1. Twinkling Christmas tree fairy lights (alternating festive colors)
    const bulbCols = ['#ef4444', '#fde047', '#38bdf8', '#4ade80'];
    const bulbs = [
      [492,114],[476,136],[506,138],[462,164],[490,162],[518,166],
      [448,196],[478,192],[506,198],[532,194],[438,230],[468,226],
      [498,232],[528,228],[430,262],[462,258],[494,264],[530,260],[554,264]
    ];
    const phase = Math.floor(now / 420);
    bulbs.forEach(([bx, by], i) => {
      const on = ((phase + i) % 3) !== 0;
      px(bx, by, on ? 7 : 5, on ? 7 : 5, on ? bulbCols[i % 4] : '#1e293b');
    });
    // 2. Overhead festive string garland lights twinkling
    for (let gi = 0; gi < 16; gi++) {
      const gx = 20 + gi * 40;
      const sag = Math.round(Math.sin((gx % 160) / 160 * Math.PI) * 18);
      const on = ((phase + gi) % 2) === 0;
      px(gx, 51 + sag, 6, 8, on ? bulbCols[gi % 4] : '#475569');
    }
    // 3. Rising pixel smoke puffs from cabin chimney
    for (let si = 0; si < 4; si++) {
      const age = ((now * 0.025 + si * 22) % 88);
      const sx = 64 + Math.sin(age * 0.09 + si) * 8 + age * 0.25;
      const sy = 114 - age;
      const alpha = Math.max(0, 0.55 - age / 150);
      ctx.fillStyle = `rgba(226,232,240,${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), 10 + Math.floor(age / 18), 8 + Math.floor(age / 24));
    }
    // 4. Warm flickering window halo + subtle golden star pulse
    const glowA = 0.14 + 0.06 * Math.sin(now * 0.004);
    ctx.fillStyle = `rgba(254, 240, 138, ${glowA.toFixed(2)})`;
    ctx.fillRect(42, 224, 52, 52); ctx.fillRect(144, 224, 52, 52);
    ctx.fillRect(476, 74, 32, 28);
    // 5. Tiny Santa sleigh silhouette gliding far across moonlit sky periodically
    const sleighCycle = (now * 0.045) % 1400;
    if (sleighCycle < W + 90) {
      const sx = W + 40 - sleighCycle;
      const sy = 76 + Math.sin(now * 0.004) * 5;
      px(sx, sy, 18, 7, '#0f172a'); px(sx + 4, sy - 5, 8, 5, '#dc2626');
      px(sx - 18, sy + 2, 12, 4, '#0f172a'); px(sx - 24, sy, 6, 4, '#ef4444');
    }
  } else if (theme === 'konbini_711') {
    // 1. Roof White-Spotted Cat patrolling & tail-swishing on 7-Eleven roofline!
    const catT = (now * 0.00055) % (Math.PI * 2);
    const catX = 278 + Math.sin(catT) * 56;
    const catDir = Math.cos(catT) >= 0 ? 1 : -1;
    const legStep = Math.floor(now / 180) % 2;
    const tailWag = Math.round(Math.sin(now * 0.007) * 4);
    px(catX, 82, 18, 10, '#f8fafc'); // Body
    px(catX + 6, 84, 5, 5, '#334155'); // Cute dark spot
    px(catX + (catDir > 0 ? 14 : -4), 76, 10, 9, '#f8fafc'); // Head
    px(catX + (catDir > 0 ? 15 : -3), 72, 3, 4, '#f8fafc'); // Ear 1
    px(catX + (catDir > 0 ? 20 : 2), 72, 3, 4, '#334155');  // Ear 2
    px(catX + (catDir > 0 ? -6 : 18), 76 + tailWag, 6, 4, '#cbd5e1'); // Swishing tail
    px(catX + 2 + legStep * 2, 92, 4, 5, '#e2e8f0'); px(catX + 12 - legStep * 2, 92, 4, 5, '#e2e8f0');
    // 2. Alley Orange Tabby Cat sitting & blinking by left street pole!
    const blink = (Math.floor(now / 260) % 14) === 0;
    const oTail = Math.round(Math.sin(now * 0.006 + 1.2) * 3);
    px(44, 290, 18, 12, '#f59e0b'); px(48, 294, 10, 8, '#fef3c7');
    px(42, 280, 14, 11, '#f59e0b'); px(42, 276, 4, 4, '#d97706'); px(52, 276, 4, 4, '#d97706');
    if (!blink) { px(45, 284, 2, 2, '#0f172a'); px(51, 284, 2, 2, '#0f172a'); }
    px(62, 286 + oTail, 6, 12, '#f59e0b');
    // 3. Soft warm streetlamp glow + subtle sliding glass sheen
    const lampA = 0.16 + 0.06 * Math.sin(now * 0.004);
    ctx.fillStyle = `rgba(254, 240, 138, ${lampA.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(17, 88, 22, 0, Math.PI * 2); ctx.fill();
    const sheenX = 204 + ((now * 0.04) % 420);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(Math.round(sheenX), 178, 12, 110);
  } else if (theme === 'sakura_bench') {
    // Warm breathing park lantern halo + glowing firefly motes
    const rGlow = 42 + Math.sin(now * 0.003) * 6;
    const g = ctx.createRadialGradient(173, 258, 6, 173, 258, rGlow);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    g.addColorStop(0.5, 'rgba(251, 191, 36, 0.14)');
    g.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(173, 258, rGlow, 0, Math.PI * 2); ctx.fill();
    for (let mi = 0; mi < 8; mi++) {
      const mx = 140 + mi * 58 + Math.sin(now * 0.0014 + mi * 1.7) * 20;
      const my = 240 + Math.cos(now * 0.0018 + mi * 2.1) * 34;
      const ma = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.004 + mi));
      ctx.fillStyle = `rgba(254, 249, 195, ${ma.toFixed(2)})`;
      ctx.fillRect(Math.round(mx), Math.round(my), 4, 4);
    }
  } else if (theme === 'fuji_lawson') {
    // Warm pulsing golden streetlamp halos + cozy Lawson window spill + kei-truck blink
    const pulse = 0.34 + 0.08 * Math.sin(now * 0.0035);
    [38, 598].forEach((lx) => {
      const g = ctx.createRadialGradient(lx, 198, 6, lx, 198, 44);
      g.addColorStop(0, `rgba(254, 240, 138, ${pulse.toFixed(2)})`);
      g.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lx, 198, 44, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = `rgba(254, 243, 199, ${(0.08 + 0.03 * Math.sin(now * 0.0025)).toFixed(2)})`;
    ctx.fillRect(104, 336, 380, 26); // Warm light spill on snowy sidewalk
    if ((Math.floor(now / 650) % 4) === 0) {
      px(504, 324, 12, 6, '#facc15'); px(546, 324, 12, 6, '#facc15');
    }
  }

  if (S.pet.sleeping) {
    ctx.fillStyle = 'rgba(6, 10, 26, 0.56)';
    ctx.fillRect(0, 0, W, H);
  }
}

function drawPixelHudIcon(x, y, kind) {
  if (kind === 'food') {
    px(x + 6, y + 2, 8, 3, '#1e293b'); px(x + 4, y + 5, 12, 3, '#1e293b'); px(x + 2, y + 8, 16, 9, '#1e293b');
    px(x + 7, y + 4, 6, 3, '#ffffff'); px(x + 5, y + 7, 10, 4, '#ffffff'); px(x + 4, y + 11, 12, 4, '#f1f5f9');
    px(x + 6, y + 11, 8, 6, '#0f172a'); px(x + 8, y + 12, 4, 3, '#1e3a2f');
  } else if (kind === 'heart') {
    px(x + 3, y + 3, 6, 6, '#be123c'); px(x + 11, y + 3, 6, 6, '#be123c');
    px(x + 2, y + 5, 16, 6, '#f43f5e'); px(x + 4, y + 11, 12, 3, '#f43f5e');
    px(x + 6, y + 14, 8, 2, '#f43f5e'); px(x + 8, y + 16, 4, 2, '#be123c');
    px(x + 4, y + 5, 3, 3, '#fecdd3');
  } else if (kind === 'energy') {
    px(x + 10, y + 1, 6, 3, '#ca8a04'); px(x + 7, y + 4, 7, 3, '#facc15');
    px(x + 4, y + 7, 12, 4, '#fef08a'); px(x + 8, y + 11, 7, 3, '#facc15');
    px(x + 6, y + 14, 6, 3, '#eab308'); px(x + 5, y + 17, 4, 2, '#ca8a04');
  } else if (kind === 'coin') {
    px(x + 4, y + 2, 10, 16, '#b45309'); px(x + 2, y + 4, 14, 12, '#b45309');
    px(x + 4, y + 4, 10, 12, '#facc15'); px(x + 6, y + 6, 6, 8, '#fef08a');
    px(x + 8, y + 7, 2, 6, '#ca8a04');
  }
}

function drawTopHud() {
  px(0, 0, W, 44, 'rgba(9, 15, 24, 0.80)');
  px(0, 44, W, 2, 'rgba(255, 255, 255, 0.18)');

  const drawMeter = (x, kind, val, fillCol, hiCol) => {
    drawPixelHudIcon(x, 12, kind);
    const segs = Math.max(0, Math.min(5, Math.ceil((val / 100) * 5)));
    for (let i = 0; i < 5; i++) {
      const sx = x + 26 + i * 14;
      px(sx, 14, 11, 18, 'rgba(255,255,255,0.16)');
      if (i < segs) {
        px(sx, 14, 11, 18, fillCol);
        px(sx, 14, 11, 4, hiCol);
      }
    }
  };

  drawMeter(18,  'food',   S.pet.hunger, '#f59e0b', '#fde68a');
  drawMeter(138, 'heart',  S.pet.mood,   '#22c55e', '#86efac');
  drawMeter(258, 'energy', S.pet.energy, '#38bdf8', '#bae6fd');

  const UI_FONT = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
  drawPixelHudIcon(378, 12, 'coin');
  ctx.font = `800 21px ${UI_FONT}`;
  ctx.fillStyle = '#fde047';
  ctx.fillText(`${S.pet.coins}`, 402, 30);

  const xpPct = (S.pet.xp % 25) / 25;
  px(472, 17, 78, 12, 'rgba(255,255,255,0.18)');
  px(472, 17, Math.round(78 * xpPct), 12, '#f59e0b');
  px(472, 17, Math.round(78 * xpPct), 4, '#fde68a');

  px(560, 7, 66, 30, '#7c3aed');
  px(560, 7, 66, 4, '#a78bfa');
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 19px ${UI_FONT}`;
  ctx.fillText(`LV${S.pet.level}`, 569, 29);
}

// Retro Pixel-Art Speech Dialog INSIDE the LCD Screen (supports multi-page AI chat replies!)
function drawInScreenSpeech(now) {
  if (screen !== 'main' || showMusicDeck()) return;
  if (!speechText || now > speechUntil) return;
  const fade = Math.min(1, (speechUntil - now) / 350);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = '700 22px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

  const maxW = W - 110;
  const words = speechText.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);

  const perPage = 3;
  const totalPages = Math.max(1, Math.ceil(lines.length / perPage));
  if (speechPage >= totalPages) speechPage = 0;
  const shown = lines.slice(speechPage * perPage, (speechPage + 1) * perPage);

  const textW = Math.max(...shown.map(l => ctx.measureText(l).width));
  const extraPagerW = totalPages > 1 ? 66 : 0;
  const bw = Math.min(W - 44, Math.max(210, Math.ceil(textW) + 46 + extraPagerW));
  const bh = shown.length * 30 + (totalPages > 1 ? 30 : 24);
  const bx = Math.max(22, Math.min(W - 22 - bw, Math.round(petX - bw / 2)));
  const by = 54;

  px(bx + 5, by + 5, bw, bh, 'rgba(0,0,0,0.45)');
  px(bx - 3, by, bw + 6, bh, '#161e2e');
  px(bx, by - 3, bw, bh + 6, '#161e2e');
  px(bx, by, bw, bh, '#fffdf6');
  px(bx + 4, by + 4, bw - 8, 4, '#f1ece1');

  if (['main', 'happy', 'eating', 'clean', 'focus'].includes(screen)) {
    const tx = Math.max(bx + 22, Math.min(bx + bw - 30, Math.round(petX) - 6));
    px(tx - 3, by + bh, 18, 9, '#161e2e');
    px(tx, by + bh - 2, 12, 9, '#fffdf6');
    px(tx + 2, by + bh + 7, 8, 6, '#161e2e');
    px(tx + 4, by + bh + 5, 4, 6, '#fffdf6');
  }

  ctx.fillStyle = '#161e2e';
  shown.forEach((ln, i) => {
    ctx.fillText(ln, bx + 20, by + 31 + i * 30);
  });

  // Tappable page flip badge when AI answer spans multiple pages
  if (totalPages > 1) {
    const pBox = {
      id: 'speech_next', x: bx + bw - 62, y: by + bh - 30, w: 54, h: 24,
      action: () => {
        sfx('click');
        speechPage = (speechPage + 1) % totalPages;
        speechUntil = performance.now() + 12000;
        lastLcdDraw = 0;
      }
    };
    touchHotspots.push(pBox);
    const hov = hoveredHotspotId === 'speech_next';
    px(pBox.x, pBox.y, pBox.w, pBox.h, hov ? '#0f766e' : '#161e2e');
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${speechPage + 1}/${totalPages} ▶`, pBox.x + 7, pBox.y + 17);
  }
  ctx.restore();
}

function shadeHex(hex, amt) {
  if (!hex || hex[0] !== '#' || (hex.length !== 7)) return hex || '#cbd5e1';
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function drawMochi(cx, cy, now, happy = false, moodOverride = null) {
  const form = S.pet.form || 'kitten';
  const sleeping = S.pet.sleeping && !happy;
  const chilling = !sleeping && !happy && isChillingMusic();
  const mBeat = getMusicBeatInfo(now);
  const beat = mBeat.beatFloat * Math.PI * 2;
  let danceBob = 0;
  let chillSwayX = 0;
  if (chilling) {
    const ph = mBeat.beatPhase;
    const kick = mBeat.beatKick;
    const side = (mBeat.beatIdx % 2 === 0) ? 1 : -1;
    if (mBeat.style === 'chill') {
      danceBob = Math.sin(mBeat.beatFloat * Math.PI) * 3.5;
      chillSwayX = Math.sin(mBeat.beatFloat * Math.PI * 0.5) * 6.5;
    } else if (mBeat.style === 'bounce') {
      danceBob = -Math.sin(ph * Math.PI) * 11.0;
      chillSwayX = side * Math.sin(ph * Math.PI) * 9.0;
    } else if (mBeat.style === 'headbang') {
      danceBob = kick * 11.5 - 3.0;
      chillSwayX = Math.sin(mBeat.beatFloat * Math.PI) * 4.5;
    } else { // rave
      danceBob = -Math.abs(Math.sin(ph * Math.PI * 2)) * 15.0;
      chillSwayX = side * Math.sin(ph * Math.PI) * 14.0;
    }
  }
  const bob = sleeping
    ? Math.sin(now * 0.0024) * 2.8
    : (chilling ? danceBob : Math.sin(now * 0.0065) * 5.2);
  const walkHop = petMoving && !sleeping && !happy && !chilling ? -Math.abs(Math.sin(now * 0.016)) * 10 : 0;
  const jump = happy ? -Math.abs(Math.sin(now * 0.015)) * 28 : 0;
  const x = Math.round(cx + chillSwayX);
  const y = Math.round(cy + bob + walkHop + jump);

  // Live Pixel Aura — BACK LAYER (wide radiant halo extending generously past Mochi!)
  const auraId = S.pet.equipped_aura || 'none';
  if (auraId !== 'none' && !sleeping) {
    ctx.save();
    if (auraId === 'sparkles') {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
      ctx.beginPath(); ctx.ellipse(x, y - 10, 68, 62, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 8; i++) {
        const ang = now * 0.003 + i * (Math.PI / 4);
        const ax = Math.round(x + Math.cos(ang) * 68);
        const ay = Math.round(y - 14 + Math.sin(ang) * 50);
        px(ax - 2, ay - 6, 4, 12, '#fde047'); px(ax - 6, ay - 2, 12, 4, '#fde047');
        px(ax - 2, ay - 2, 4, 4, '#ffffff');
      }
    } else if (auraId === 'sakura') {
      ctx.fillStyle = 'rgba(249, 168, 212, 0.18)';
      ctx.beginPath(); ctx.ellipse(x, y - 10, 68, 58, 0, 0, Math.PI * 2); ctx.fill();
    } else if (auraId === 'flame') {
      for (let i = 0; i < 12; i++) {
        const phase = ((now * 0.0022 + i * 0.19) % 1);
        const spread = Math.sin(i * 2.1) * 64;
        const ax = Math.round(x + spread);
        const ay = Math.round(y + 26 - phase * 110);
        const sz = Math.max(4, Math.round((1 - phase) * 14));
        px(ax - sz / 2, ay - sz, sz, sz * 1.6, i % 2 === 0 ? '#38bdf8' : '#fef08a');
      }
    } else if (auraId === 'cyber_ring') {
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y + 24, 68, 20, Math.sin(now * 0.003) * 0.08, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y - 22, 64, 18, -0.15, Math.PI, Math.PI * 2);
      ctx.stroke();
    } else if (auraId === 'galaxy') {
      ctx.fillStyle = 'rgba(168, 85, 247, 0.16)';
      ctx.beginPath(); ctx.ellipse(x, y - 12, 74, 54, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y - 12, 74, 28, -0.28, Math.PI, Math.PI * 2);
      ctx.stroke();
    } else if (auraId === 'deadline') {
      const flash = (Math.floor(now / 180) % 2 === 0);
      ctx.fillStyle = flash ? 'rgba(239, 68, 68, 0.24)' : 'rgba(249, 115, 22, 0.14)';
      ctx.beginPath(); ctx.ellipse(x, y - 10, 72, 62, 0, 0, Math.PI * 2); ctx.fill();
      px(x - 68, y - 48, 10, 26, '#ef4444'); px(x - 68, y - 16, 10, 10, '#ef4444');
      px(x + 58, y - 54, 10, 26, '#facc15'); px(x + 58, y - 22, 10, 10, '#facc15');
    } else if (auraId === 'mua_tien') {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
      ctx.beginPath(); ctx.ellipse(x, y - 10, 70, 60, 0, 0, Math.PI * 2); ctx.fill();
    } else if (auraId === 'nhang_khoi') {
      const rot = now * 0.0012;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath(); ctx.arc(x, y - 16, 66, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y - 16, 62, 0, Math.PI * 2); ctx.stroke();
      for (let r = 0; r < 12; r++) {
        const a = rot + r * (Math.PI / 6);
        px(Math.round(x + Math.cos(a) * 66) - 3, Math.round(y - 16 + Math.sin(a) * 66) - 3, 6, 6, r % 2 === 0 ? '#fde047' : '#f59e0b');
      }
    }
    ctx.restore();
  }

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x, Math.round(cy + 36), happy ? 40 : 52, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  if (form === 'egg') {
    px(x - 32, y - 52, 64, 76, '#1a202c'); px(x - 36, y - 36, 72, 48, '#1a202c');
    px(x - 28, y - 48, 56, 68, '#fef3c7'); px(x - 32, y - 32, 64, 40, '#fef3c7');
    px(x - 20, y - 40, 12, 12, '#ffffff'); px(x - 16, y - 16, 12, 12, '#f472b6'); px(x + 8, y - 4, 12, 12, '#38bdf8');
    return;
  }

  const app = S.pet.appearance || DEFAULT_APP;
  const bodyCol = app.color || '#d3dfee';
  const bodyDark = shadeHex(bodyCol, -28);
  const bodyDeep = shadeHex(bodyCol, -48);
  const bodyLight = shadeHex(bodyCol, 24);
  const accCol = app.accent || '#a3e635';
  const accDark = shadeHex(accCol, -26);
  const pat = app.pattern || 'belly';
  const eyeStyle = app.eyes || 'round';
  const sp = app.species || 'mochi';
  const acc = S.pet.equipped;
  const outline = '#161e2e';

  // Arms (round stubby paws with shading)
  const armY = happy ? -12 : (chilling ? Math.round(Math.sin(beat) * 7) : Math.round(Math.sin(now * 0.008) * 4));
  const armCol = acc === 'evisu' ? '#1e3a8a' : (acc === 'baothu' ? '#1e293b' : (acc === 'nonla' ? '#16a34a' : (acc === 'ao_mua' ? '#a855f7' : bodyCol)));
  px(x - 62, y - 10 + armY, 22, 16, outline);
  px(x - 58, y - 6 + armY, 16, 10, armCol);
  px(x - 56, y - 4 + armY, 6, 4, 'rgba(255,255,255,0.35)');
  px(x + 40, y - 10 - armY, 22, 16, outline);
  px(x + 42, y - 6 - armY, 16, 10, armCol);
  px(x + 44, y - 4 - armY, 6, 4, 'rgba(255,255,255,0.35)');

  // Feet (with Dep To Ong vàng huyền thoại if equipped!)
  if (acc === 'toong') {
    px(x - 36, y + 18, 28, 18, outline); px(x - 32, y + 20, 20, 12, '#facc15');
    px(x - 28, y + 22, 4, 4, '#ca8a04'); px(x - 20, y + 22, 4, 4, '#ca8a04'); px(x - 24, y + 27, 4, 4, '#ca8a04');
    px(x + 8, y + 18, 28, 18, outline); px(x + 12, y + 20, 20, 12, '#facc15');
    px(x + 16, y + 22, 4, 4, '#ca8a04'); px(x + 24, y + 22, 4, 4, '#ca8a04'); px(x + 20, y + 27, 4, 4, '#ca8a04');
  } else {
    px(x - 34, y + 18, 24, 18, outline); px(x - 30, y + 20, 16, 12, bodyDark); px(x - 28, y + 20, 12, 6, bodyCol);
    px(x + 10, y + 18, 24, 18, outline); px(x + 14, y + 20, 16, 12, bodyDark); px(x + 16, y + 20, 12, 6, bodyCol);
  }

  // Detailed top species silhouette features
  if (sp === 'mochi') {
    px(x - 34, y - 68, 18, 24, outline); px(x - 42, y - 76, 22, 14, outline);
    px(x - 30, y - 64, 12, 18, bodyCol); px(x - 38, y - 72, 14, 10, accCol);
    px(x + 16, y - 68, 18, 24, outline); px(x + 20, y - 76, 22, 14, outline);
    px(x + 18, y - 64, 12, 18, bodyCol); px(x + 24, y - 72, 14, 10, accCol);
    px(x - 6, y - 56, 12, 8, outline); px(x - 4, y - 54, 8, 6, bodyLight);
  } else if (sp === 'puddlop') {
    px(x - 22, y - 64, 44, 20, outline); px(x - 18, y - 60, 36, 18, bodyCol);
    px(x - 12, y - 78, 24, 16, outline); px(x - 8, y - 74, 16, 14, bodyCol);
    px(x - 4, y - 88, 18, 12, outline); px(x, y - 84, 10, 6, accCol);
    px(x - 6, y - 70, 4, 12, 'rgba(255,255,255,0.7)');
  } else if (sp === 'sprig') {
    px(x - 6, y - 68, 12, 24, outline); px(x - 2, y - 64, 4, 18, accDark);
    px(x - 30, y - 76, 24, 16, outline); px(x - 26, y - 72, 16, 8, accCol); px(x - 22, y - 68, 10, 3, accDark);
    px(x + 6, y - 76, 24, 16, outline); px(x + 10, y - 72, 16, 8, accCol); px(x + 12, y - 68, 10, 3, accDark);
  } else if (sp === 'fuzzle') {
    px(x - 28, y - 72, 14, 28, outline); px(x - 24, y - 68, 6, 20, bodyCol);
    px(x - 32, y - 78, 18, 14, outline); px(x - 28, y - 74, 10, 8, accCol);
    px(x + 14, y - 72, 14, 28, outline); px(x + 18, y - 68, 6, 20, bodyCol);
    px(x + 14, y - 78, 18, 14, outline); px(x + 18, y - 74, 10, 8, accCol);
  } else if (sp === 'shroomp') {
    px(x - 60, y - 58, 120, 30, outline); px(x - 48, y - 76, 96, 24, outline);
    px(x - 56, y - 54, 112, 22, accCol); px(x - 44, y - 72, 88, 22, accCol);
    px(x - 56, y - 36, 112, 6, accDark);
    px(x - 34, y - 66, 16, 12, '#fffdf6'); px(x + 14, y - 68, 18, 12, '#fffdf6'); px(x - 6, y - 52, 14, 10, '#fffdf6');
  } else if (sp === 'nimbo') {
    px(x - 40, y - 64, 32, 22, outline); px(x + 8, y - 64, 32, 22, outline); px(x - 20, y - 74, 40, 24, outline);
    px(x - 36, y - 60, 28, 18, bodyCol); px(x + 8, y - 60, 28, 18, bodyCol); px(x - 16, y - 70, 32, 20, bodyLight);
  } else if (sp === 'cragling') {
    px(x - 16, y - 76, 32, 32, outline); px(x - 12, y - 72, 24, 24, accCol); px(x - 10, y - 70, 8, 16, '#ffffff');
    px(x - 36, y - 60, 16, 18, outline); px(x - 32, y - 56, 10, 12, accDark);
    px(x + 20, y - 60, 16, 18, outline); px(x + 22, y - 56, 10, 12, accCol);
  } else if (sp === 'unibean') {
    px(x - 10, y - 80, 20, 36, outline); px(x - 6, y - 76, 12, 28, accCol);
    px(x - 2, y - 72, 4, 18, '#ffffff');
    px(x - 32, y - 58, 14, 16, outline); px(x - 28, y - 54, 8, 12, bodyCol);
    px(x + 18, y - 58, 14, 16, outline); px(x + 20, y - 54, 8, 12, bodyCol);
  }

  // Smooth 3-step rounded plump body + 3D shading + rim light
  px(x - 38, y - 52, 76, 82, outline);
  px(x - 46, y - 44, 92, 68, outline);
  px(x - 52, y - 34, 104, 48, outline);

  px(x - 34, y - 48, 68, 74, bodyCol);
  px(x - 42, y - 40, 84, 60, bodyCol);
  px(x - 48, y - 30, 96, 40, bodyCol);

  px(x - 30, y - 48, 60, 6, bodyLight);
  px(x - 40, y - 40, 80, 4, bodyLight);

  px(x - 42, y + 10, 84, 10, bodyDark);
  px(x - 34, y + 18, 68, 8, bodyDeep);

  // Body Patterns
  if (pat === 'belly') {
    px(x - 26, y - 4, 52, 24, accCol);
    px(x - 20, y - 8, 40, 6, accCol);
    px(x - 24, y + 16, 48, 5, accDark);
  } else if (pat === 'spots') {
    px(x - 34, y - 34, 12, 10, accCol); px(x + 20, y - 32, 14, 10, accCol);
    px(x - 22, y + 4, 12, 10, accCol); px(x + 14, y + 6, 12, 10, accCol);
    px(x - 4, y - 40, 10, 8, accCol);
  } else if (pat === 'stripes') {
    px(x - 42, y - 36, 84, 7, accCol);
    px(x - 46, y + 2, 92, 7, accCol);
  }

  // Outfit layer on torso: Áo Evisu / Bộ Báo Thủ
  if (acc === 'evisu') {
    px(x - 44, y - 4, 88, 30, '#1e3a8a');
    px(x - 40, y + 20, 80, 6, '#172554');
    px(x - 2, y - 4, 4, 28, '#94a3b8');
    px(x - 22, y - 6, 16, 8, '#2563eb');
    px(x + 6, y - 6, 16, 8, '#2563eb');
    px(x - 34, y + 4, 24, 6, '#ffffff'); px(x - 14, y + 8, 12, 6, '#ffffff');
    px(x - 34, y + 10, 12, 4, '#ef4444');
    px(x + 10, y + 4, 24, 6, '#ffffff'); px(x + 2, y + 8, 12, 6, '#ffffff');
    px(x + 22, y + 10, 12, 4, '#ef4444');
  } else if (acc === 'baothu') {
    px(x - 42, y - 4, 84, 28, '#1e293b');
    px(x - 36, y - 6, 72, 6, '#334155');
    px(x - 24, y - 2, 8, 6, '#facc15'); px(x - 16, y + 2, 8, 6, '#eab308');
    px(x - 8, y + 5, 16, 8, '#fde047');
    px(x + 8, y + 2, 8, 6, '#eab308'); px(x + 16, y - 2, 8, 6, '#facc15');
    px(x - 4, y + 7, 8, 4, '#ffffff');
  }

  // Gloss highlight & anime-style rosy cheeks
  px(x - 32, y - 38, 18, 7, 'rgba(255,255,255,0.72)');
  px(x - 36, y - 30, 8, 5, 'rgba(255,255,255,0.55)');
  px(x - 36, y - 9, 13, 8, '#fb7185'); px(x - 33, y - 7, 3, 3, '#ffe4e6');
  px(x + 23, y - 9, 13, 8, '#fb7185'); px(x + 26, y - 7, 3, 3, '#ffe4e6');

  // Expressive Eyes & Cute ':3' Mouth
  const blink = !sleeping && !happy && (Math.floor(now / 3100) !== Math.floor((now - 140) / 3100));
  if (sleeping) {
    px(x - 24, y - 16, 14, 4, outline); px(x + 10, y - 16, 14, 4, outline);
    px(x - 6, y - 8, 12, 4, outline);
    const br = 11 + Math.sin(now * 0.004) * 5.6;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.80)';
    ctx.beginPath(); ctx.arc(x + 22, y - 6, br, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = outline; ctx.lineWidth = 3; ctx.stroke();
    px(x + 18, y - 10, 4, 4, '#ffffff');
    ctx.fillStyle = '#e0f2fe'; ctx.font = 'bold 22px monospace';
    const zy = Math.sin(now * 0.004) * 10;
    ctx.fillText('Z', x + 48, y - 48 + zy); ctx.fillText('z', x + 66, y - 64 - zy);
  } else if (happy) {
    px(x - 24, y - 18, 6, 6, outline); px(x - 18, y - 24, 6, 6, outline); px(x - 12, y - 18, 6, 6, outline);
    px(x + 6, y - 18, 6, 6, outline);  px(x + 12, y - 24, 6, 6, outline); px(x + 18, y - 18, 6, 6, outline);
    px(x - 6, y - 10, 12, 8, '#e11d48'); px(x - 4, y - 6, 8, 4, '#fda4af');
  } else if (chilling) {
    px(x - 24, y - 18, 4, 4, outline); px(x - 20, y - 14, 8, 4, outline); px(x - 12, y - 18, 4, 4, outline);
    px(x + 8, y - 18, 4, 4, outline);  px(x + 12, y - 14, 8, 4, outline); px(x + 20, y - 18, 4, 4, outline);
    px(x - 6, y - 8, 4, 4, outline); px(x - 2, y - 6, 4, 4, outline); px(x + 2, y - 8, 4, 4, outline);
  } else if (moodOverride === 'thinking') {
    px(x - 24, y - 24, 14, 16, outline); px(x - 20, y - 22, 6, 6, '#ffffff');
    px(x + 10, y - 24, 14, 16, outline); px(x + 14, y - 22, 6, 6, '#ffffff');
    px(x - 4, y - 10, 8, 6, outline); px(x - 2, y - 8, 4, 2, '#fb7185');
  } else if (moodOverride === 'typing') {
    px(x - 24, y - 24, 14, 16, outline); px(x - 17, y - 19, 5, 5, '#ffffff');
    px(x + 10, y - 24, 14, 16, outline); px(x + 17, y - 19, 5, 5, '#ffffff');
    px(x - 6, y - 9, 4, 3, outline); px(x - 2, y - 7, 4, 3, outline); px(x + 2, y - 9, 4, 3, outline);
  } else if (moodOverride === 'mischief') {
    px(x - 26, y - 29, 14, 4, outline); px(x - 16, y - 25, 6, 4, outline);
    px(x + 12, y - 29, 14, 4, outline); px(x + 10, y - 25, 6, 4, outline);
    px(x - 22, y - 21, 13, 13, outline); px(x - 18, y - 19, 5, 5, '#ffffff');
    px(x + 9, y - 21, 13, 13, outline); px(x + 13, y - 19, 5, 5, '#ffffff');
    px(x - 8, y - 9, 6, 4, outline); px(x - 2, y - 6, 4, 4, outline); px(x + 2, y - 9, 6, 4, outline);
  } else if (moodOverride === 'dizzy') {
    // @_@ swirling dizzy eyes + wavy mouth
    const sw = Math.floor(now / 120) % 2;
    ctx.strokeStyle = outline; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x - 17, y - 16, 7, sw, sw + Math.PI * 1.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 17, y - 16, 7, -sw, -sw + Math.PI * 1.4); ctx.stroke();
    px(x - 8, y - 8, 5, 4, outline); px(x - 3, y - 6, 6, 4, outline); px(x + 3, y - 8, 5, 4, outline);
  } else if (moodOverride === 'caught') {
    px(x - 24, y - 22, 6, 4, outline); px(x - 18, y - 18, 6, 4, outline); px(x - 24, y - 14, 6, 4, outline);
    px(x + 18, y - 22, 6, 4, outline); px(x + 12, y - 18, 6, 4, outline); px(x + 18, y - 14, 6, 4, outline);
    px(x - 6, y - 8, 12, 6, '#e11d48');
    ctx.fillStyle = '#f43f5e'; ctx.font = '900 26px monospace';
    ctx.fillText('!', x + 44, y - 48);
  } else if (blink) {
    px(x - 24, y - 16, 14, 4, outline); px(x + 10, y - 16, 14, 4, outline);
    px(x - 6, y - 9, 4, 3, outline); px(x - 2, y - 7, 4, 3, outline); px(x + 2, y - 9, 4, 3, outline);
  } else if (eyeStyle === 'sparkle') {
    px(x - 25, y - 25, 15, 17, outline); px(x - 22, y - 23, 6, 6, '#ffffff'); px(x - 14, y - 14, 4, 4, '#ffffff');
    px(x + 10, y - 25, 15, 17, outline); px(x + 13, y - 23, 6, 6, '#ffffff'); px(x + 21, y - 14, 4, 4, '#ffffff');
    px(x - 6, y - 9, 4, 3, outline); px(x - 2, y - 7, 4, 3, outline); px(x + 2, y - 9, 4, 3, outline);
  } else if (eyeStyle === 'sleepy') {
    px(x - 24, y - 20, 14, 5, outline); px(x - 20, y - 15, 8, 5, outline);
    px(x + 10, y - 20, 14, 5, outline); px(x + 14, y - 15, 8, 5, outline);
    px(x - 6, y - 8, 12, 4, outline);
  } else if (eyeStyle === 'dot') {
    px(x - 20, y - 19, 9, 9, outline); px(x - 18, y - 17, 3, 3, '#ffffff');
    px(x + 11, y - 19, 9, 9, outline); px(x + 13, y - 17, 3, 3, '#ffffff');
    px(x - 5, y - 9, 10, 4, outline);
  } else {
    px(x - 24, y - 24, 14, 16, outline); px(x - 21, y - 22, 5, 5, '#ffffff'); px(x - 14, y - 13, 3, 3, '#ffffff');
    px(x + 10, y - 24, 14, 16, outline); px(x + 13, y - 22, 5, 5, '#ffffff'); px(x + 20, y - 13, 3, 3, '#ffffff');
    px(x - 6, y - 9, 4, 3, outline); px(x - 2, y - 7, 4, 3, outline); px(x + 2, y - 9, 4, 3, outline);
  }

  // Head & Handheld Accessories
  if (acc === 'crown') {
    px(x - 22, y - 66, 44, 18, '#eab308');
    px(x - 22, y - 74, 10, 10, '#fde047'); px(x - 6, y - 78, 12, 14, '#fde047'); px(x + 12, y - 74, 10, 10, '#fde047');
    px(x - 4, y - 60, 8, 8, '#ef4444');
  } else if (acc === 'bow') {
    px(x - 26, y - 58, 20, 14, '#f43f5e'); px(x + 6, y - 58, 20, 14, '#f43f5e'); px(x - 6, y - 56, 12, 10, '#fda4af');
  } else if (acc === 'shades') {
    px(x - 30, y - 26, 24, 16, '#0f172a'); px(x + 6, y - 26, 24, 16, '#0f172a'); px(x - 6, y - 22, 12, 6, '#0f172a');
    px(x - 26, y - 22, 8, 4, '#38bdf8'); px(x + 10, y - 22, 8, 4, '#38bdf8');
  } else if (acc === 'cap') {
    px(x - 32, y - 62, 64, 18, '#2563eb'); px(x - 32, y - 48, 76, 8, '#1d4ed8'); px(x - 20, y - 58, 16, 6, '#60a5fa');
  } else if (acc === 'halo') {
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(x, y - 74, 30, 9, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (acc === 'baothu') {
    px(x - 32, y - 64, 62, 18, '#ef4444'); px(x - 46, y - 50, 20, 8, '#b91c1c');
    px(x - 10, y - 58, 20, 8, '#fef08a');
    px(x - 30, y - 26, 24, 15, '#09090b'); px(x + 6, y - 26, 24, 15, '#09090b'); px(x - 6, y - 22, 12, 5, '#09090b');
    px(x - 26, y - 23, 10, 4, '#f8fafc'); px(x + 10, y - 23, 10, 4, '#f8fafc');
  } else if (acc === 'phonglon') {
    px(x - 40, y - 44, 80, 10, '#dc2626');
    px(x + 34, y - 44, 16, 6, '#ef4444'); px(x + 44, y - 38, 12, 6, '#dc2626');
    const tilt = Math.sin(now * 0.008) * 3;
    px(x + 50, y - 64 + tilt, 8, 98, '#1e293b');
    px(x + 52, y - 62 + tilt, 4, 94, '#cbd5e1');
    px(x + 48, y - 98 + tilt, 14, 36, '#1e293b');
    px(x + 50, y - 96 + tilt, 10, 32, '#e2e8f0');
    px(x + 54, y - 92 + tilt, 4, 24, '#ffffff');
    px(x + 56, y - 104 + tilt, 6, 10, '#f8fafc');
  } else if (acc === 'toong') {
    px(x + 6, y - 8, 16, 3, '#fde047');
    const cupX = x + 48, cupY = y - 14 - armY;
    px(cupX, cupY, 22, 28, '#161e2e');
    px(cupX + 3, cupY + 3, 16, 22, '#bae6fd');
    px(cupX + 3, cupY + 9, 16, 16, '#84cc16');
    px(cupX + 6, cupY + 5, 5, 5, '#ffffff'); px(cupX + 12, cupY + 10, 4, 4, '#ffffff');
    px(cupX + 10, cupY - 12, 4, 16, '#ef4444');
  } else if (acc === 'nonla') {
    px(x - 36, y + 6, 72, 22, '#16a34a'); px(x - 4, y + 6, 8, 22, '#f8fafc');
    px(x - 48, y - 48, 96, 8, '#161e2e'); px(x - 44, y - 46, 88, 6, '#facc15');
    px(x - 34, y - 56, 68, 10, '#fde047'); px(x - 20, y - 66, 40, 10, '#facc15');
    px(x - 8, y - 74, 16, 8, '#eab308');
    px(x - 22, y - 40, 4, 24, '#ef4444'); px(x + 18, y - 40, 4, 24, '#ef4444');
  } else if (acc === 'dieucay') {
    const dx = x + 42, dy = y - 10;
    px(dx - 2, dy - 38, 14, 62, '#161e2e');
    px(dx, dy - 36, 10, 58, '#a16207');
    px(dx + 2, dy - 34, 4, 54, '#ca8a04');
    px(dx - 6, dy + 4, 10, 8, '#78350f');
    for (let sm = 0; sm < 3; sm++) {
      const st = ((now * 0.0012 + sm * 0.33) % 1);
      const sx = Math.round(x + 28 + Math.sin(st * 5 + sm) * 10);
      const sy = Math.round(y - 26 - st * 56);
      ctx.globalAlpha = Math.max(0, 0.85 - st * 0.85);
      px(sx - 6, sy - 4, 12, 8, '#ffffff'); px(sx - 3, sy - 2, 6, 4, '#cbd5e1');
      ctx.globalAlpha = 1;
    }
  } else if (acc === 'mu_coi') {
    px(x - 42, y - 50, 84, 8, '#161e2e'); px(x - 38, y - 48, 76, 6, '#4d7c0f');
    px(x - 32, y - 66, 64, 18, '#3f6212'); px(x - 24, y - 72, 48, 8, '#4d7c0f');
    px(x - 6, y - 62, 12, 10, '#ef4444'); px(x - 3, y - 60, 6, 6, '#facc15');
  } else if (acc === 'dep_lao') {
    px(x - 10, y - 66, 20, 14, '#ef4444'); px(x - 6, y - 64, 8, 5, '#fca5a5');
    const swing = Math.round(Math.sin(now * 0.015) * 6);
    const lx2 = x + 46, ly2 = y - 44 + swing;
    px(lx2 - 2, ly2 - 2, 22, 36, '#161e2e');
    px(lx2, ly2, 18, 32, '#f8fafc');
    px(lx2 + 3, ly2 + 4, 12, 24, '#38bdf8');
    px(lx2 + 6, ly2 + 10, 6, 12, '#0284c7');
  } else if (acc === 'hoa_toc') {
    px(x - 26, y - 8, 16, 4, '#6b21a8'); px(x + 10, y - 8, 16, 4, '#6b21a8');
    px(x - 42, y - 48, 84, 14, '#161e2e'); px(x - 40, y - 46, 80, 10, '#dc2626');
    px(x - 16, y - 44, 32, 6, '#fef08a');
    const flap = Math.round(Math.sin(now * 0.012) * 4);
    px(x + 38, y - 44 + flap, 18, 6, '#dc2626'); px(x + 42, y - 36 - flap, 16, 6, '#b91c1c');
  } else if (acc === 'banhmi') {
    const bx2 = x + 36, by2 = y - 16 - armY;
    px(bx2 - 2, by2 - 2, 38, 22, '#161e2e');
    px(bx2, by2, 34, 18, '#d97706'); px(bx2 + 3, by2 + 2, 28, 6, '#fbbf24');
    px(bx2 + 4, by2 + 8, 26, 4, '#22c55e');
    px(bx2 + 8, by2 + 6, 6, 4, '#ef4444'); px(bx2 + 20, by2 + 6, 6, 4, '#ef4444');
  } else if (acc === 'xichvang') {
    px(x - 26, y + 2, 52, 8, '#161e2e'); px(x - 24, y + 4, 48, 4, '#facc15');
    for (let g = -20; g <= 16; g += 8) px(x + g, y + 3, 4, 6, '#eab308');
    px(x - 10, y + 8, 20, 20, '#161e2e'); px(x - 8, y + 10, 16, 16, '#fde047');
    px(x - 4, y + 13, 8, 10, '#ca8a04'); px(x - 2, y + 15, 4, 6, '#fffbeb');
  } else if (acc === 'ao_mua') {
    ctx.save();
    ctx.globalAlpha = 0.68;
    px(x - 46, y - 52, 92, 82, '#c084fc');
    px(x - 36, y - 62, 72, 12, '#a855f7');
    ctx.globalAlpha = 1;
    px(x - 46, y - 52, 92, 4, '#7e22ce'); px(x - 46, y + 26, 92, 4, '#7e22ce');
    px(x - 34, y + 8, 6, 6, '#ffffff'); px(x + 26, y + 12, 6, 6, '#ffffff'); px(x - 8, y + 18, 6, 6, '#ffffff');
    ctx.restore();
  }

  // Studio over-ear headphones
  if (chilling || acc === 'headphones') {
    const pulse = chilling ? (Math.sin(beat * 2) > 0 ? '#2dd4bf' : '#fde047') : '#fda4af';
    px(x - 40, y - 58, 80, 10, '#161e2e');
    px(x - 36, y - 56, 72, 6, '#334155');
    px(x - 20, y - 56, 40, 3, '#64748b');
    px(x - 50, y - 52, 12, 22, '#161e2e'); px(x - 47, y - 50, 6, 18, '#475569');
    px(x + 38, y - 52, 12, 22, '#161e2e'); px(x + 41, y - 50, 6, 18, '#475569');
    px(x - 58, y - 34, 18, 32, '#161e2e');
    px(x - 55, y - 31, 12, 26, '#f43f5e');
    px(x - 53, y - 25, 4, 14, pulse);
    px(x + 40, y - 34, 18, 32, '#161e2e');
    px(x + 43, y - 31, 12, 26, '#f43f5e');
    px(x + 49, y - 25, 4, 14, pulse);
  }

  // Beat-synced pixel music notes & strobe sparkles rising from Mochi
  if (chilling) {
    const speed = mBeat.bpm / 180000;
    const notes = [
      { sym: '♪', dx: -68, phase: 0.0, col: '#fde047' },
      { sym: '♫', dx:  56, phase: 0.35, col: '#38bdf8' },
      { sym: '♪', dx:  22, phase: 0.68, col: '#f472b6' },
    ];
    ctx.save();
    ctx.font = '800 22px "Inter", "Segoe UI", system-ui, sans-serif';
    notes.forEach((n) => {
      const prog = ((now * speed + n.phase) % 1);
      const nx = Math.round(x + n.dx + Math.sin(prog * Math.PI * 2 + n.phase * 6) * 10);
      const ny = Math.round(y - 48 - prog * 66);
      ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.95;
      ctx.fillStyle = '#161e2e';
      ctx.fillText(n.sym, nx + 2, ny + 2);
      ctx.fillStyle = n.col;
      ctx.fillText(n.sym, nx, ny);
    });
    // Extra pixel beat-pulse rings/sparkles on Rave or Headbang downbeats!
    if (mBeat.beatKick > 0.45 && (mBeat.style === 'rave' || mBeat.style === 'headbang')) {
      const c1 = mBeat.style === 'rave' ? '#f472b6' : '#facc15';
      px(x - 74, y - 22, 6, 6, c1);
      px(x + 68, y - 22, 6, 6, '#38bdf8');
      if (mBeat.style === 'rave') {
        px(x - 44, y - 76, 6, 6, '#fde047');
        px(x + 40, y - 76, 6, 6, '#4ade80');
      }
    }
    ctx.restore();
  }

  // Live Pixel Aura — FOREGROUND LAYER (wraps IN FRONT OF Mochi so it's 100% vivid & visible!)
  if (auraId !== 'none' && !sleeping) {
    ctx.save();
    if (auraId === 'sparkles') {
      for (let i = 0; i < 4; i++) {
        const ang = now * 0.004 + i * (Math.PI / 2);
        const fx = Math.round(x + Math.cos(ang) * 44);
        const fy = Math.round(y - 18 + Math.sin(ang * 2) * 26);
        if (Math.sin(ang) > -0.2) {
          px(fx - 2, fy - 6, 4, 12, '#fef08a'); px(fx - 6, fy - 2, 12, 4, '#fef08a');
          px(fx - 1, fy - 1, 2, 2, '#ffffff');
        }
      }
    } else if (auraId === 'sakura') {
      for (let i = 0; i < 7; i++) {
        const t = (now * 0.045 + i * 19) % 110;
        const fx = Math.round(x - 62 + ((i * 27 + Math.sin(now * 0.004 + i) * 20) % 124));
        const fy = Math.round(y - 72 + t * 1.05);
        px(fx, fy, 8, 5, i % 2 === 0 ? '#f472b6' : '#fbcfe8');
        px(fx + 2, fy + 1, 3, 2, '#ffffff');
      }
    } else if (auraId === 'flame') {
      for (let i = 0; i < 6; i++) {
        const ph = ((now * 0.0028 + i * 0.24) % 1);
        const fx = Math.round(x - 46 + i * 18 + Math.sin(now * 0.01 + i) * 6);
        const fy = Math.round(y + 32 - ph * 84);
        const sz = Math.max(4, Math.round((1 - ph) * 10));
        px(fx, fy, sz, sz + 3, i % 2 === 0 ? '#fef08a' : '#38bdf8');
      }
    } else if (auraId === 'cyber_ring') {
      ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y + 24, 68, 20, Math.sin(now * 0.003) * 0.08, 0, Math.PI); ctx.stroke();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y - 22, 64, 18, -0.15, 0, Math.PI); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const ang = now * 0.005 + i * (Math.PI / 2);
        if (Math.sin(ang) > 0) {
          px(Math.round(x + Math.cos(ang) * 68) - 4, Math.round(y + 24 + Math.sin(ang) * 20) - 4, 8, 8, '#5eead4');
        }
      }
    } else if (auraId === 'galaxy') {
      ctx.strokeStyle = '#e879f9'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y - 12, 74, 28, -0.28, 0, Math.PI); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const ang = now * 0.004 + i * (Math.PI / 3);
        if (Math.sin(ang) > -0.1) {
          const gx = Math.round(x + Math.cos(ang) * 74);
          const gy = Math.round(y - 12 + Math.sin(ang) * 28);
          px(gx - 4, gy - 4, 8, 8, i % 2 === 0 ? '#fde047' : '#e879f9');
        }
      }
    } else if (auraId === 'deadline') {
      const tD = Math.floor(now / 160) % 2;
      px(x - 42, y - 56 + tD * 4, 8, 12, '#38bdf8');
      px(x + 36, y - 62 - tD * 4, 8, 18, '#ef4444'); px(x + 36, y - 40 - tD * 4, 8, 6, '#ef4444');
      px(x - 54, y + 6 + tD * 3, 10, 4, '#facc15'); px(x + 44, y + 10 - tD * 3, 10, 4, '#ef4444');
    } else if (auraId === 'mua_tien') {
      for (let i = 0; i < 6; i++) {
        const t = ((now * 0.048 + i * 21) % 116);
        const mx = Math.round(x - 62 + ((i * 25 + Math.sin(now * 0.0045 + i) * 22) % 124));
        const my = Math.round(y - 74 + t);
        px(mx - 1, my - 1, 18, 10, '#14532d');
        px(mx, my, 16, 8, '#22c55e');
        px(mx + 5, my + 2, 6, 4, '#dcfce7');
      }
    } else if (auraId === 'nhang_khoi') {
      for (let i = 0; i < 5; i++) {
        const t = ((now * 0.0009 + i * 0.2) % 1);
        const sx = Math.round(x + Math.sin(t * 7 + i * 1.7) * 38);
        const sy = Math.round(y + 24 - t * 96);
        ctx.globalAlpha = Math.max(0, 0.72 * (1 - t));
        px(sx - 6, sy - 4, 12, 8, '#fef3c7');
        px(sx - 3, sy - 2, 6, 4, '#ffffff');
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }
}

const SANS = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

function saveAppUpdate(patch) {
  S.pet.appearance = { ...(S.pet.appearance || DEFAULT_APP), ...patch };
  saveLocalApp(S.pet.appearance);
  sfx('click');
  runBackend(`customize ${JSON.stringify(S.pet.appearance)}`);
  lastLcdDraw = 0;
}

// Live Split-over-Home Customizer: Mochi stands on the LEFT of Home, Customizer floats on the RIGHT!
function drawCustomizeScreen(now) {
  const targetX = 122;
  petX += (targetX - petX) * 0.18;
  petMoving = Math.abs(targetX - petX) > 3;
  drawMochi(petX, GROUND_Y - 24, now, false);

  const rx = 228, ry = 52, rw = W - rx - 14, fh = H - ry - 10;
  px(rx + 4, ry + 4, rw, fh, 'rgba(0,0,0,0.34)');
  px(rx - 3, ry, rw + 6, fh, '#161e2e');
  px(rx, ry - 3, rw, fh + 6, '#161e2e');
  px(rx, ry, rw, fh, '#f8f2e4');

  const hh = 34;
  px(rx, ry, rw, hh, '#7c3aed');
  px(rx, ry + hh - 3, rw, 3, '#4c1d95');
  ctx.fillStyle = '#ffffff'; ctx.font = `800 17px ${SANS}`;
  ctx.fillText(`ĐỒ HỌA (LV ${S.pet.level})`, rx + 12, ry + 23);

  const closeB = { id: 'cust_close', x: rx + rw - 34, y: ry + 4, w: 28, h: 26, action: () => goHome() };
  const downB  = { id: 'cust_down',  x: rx + rw - 66, y: ry + 4, w: 26, h: 26, action: () => { sfx('click'); customScroll = Math.min(customMaxScroll, customScroll + 95); lastLcdDraw = 0; } };
  const upB    = { id: 'cust_up',    x: rx + rw - 96, y: ry + 4, w: 26, h: 26, action: () => { sfx('click'); customScroll = Math.max(0, customScroll - 95); lastLcdDraw = 0; } };
  touchHotspots.push(closeB, upB, downB);

  const drawHdrBtn = (b, lbl) => {
    const hov = hoveredHotspotId === b.id;
    px(b.x, b.y, b.w, b.h, hov ? '#ffffff' : 'rgba(0,0,0,0.32)');
    ctx.fillStyle = hov ? '#0f172a' : '#ffffff';
    ctx.font = `800 14px ${SANS}`;
    ctx.fillText(lbl, b.x + Math.round((b.w - ctx.measureText(lbl).width) / 2), b.y + 18);
  };
  drawHdrBtn(upB, '▲'); drawHdrBtn(downB, '▼'); drawHdrBtn(closeB, '✕');

  const vpX = rx + 6, vpY = ry + hh + 6, vpW = rw - 12, vpH = fh - hh - 10;
  const app = S.pet.appearance || DEFAULT_APP;
  const totalContentH = 548;
  customMaxScroll = Math.max(0, totalContentH - vpH);
  customScroll = Math.max(0, Math.min(customMaxScroll, customScroll));

  ctx.save();
  ctx.beginPath();
  ctx.rect(vpX, vpY, vpW, vpH);
  ctx.clip();

  const sy = vpY - customScroll;
  const addScrolledHotspot = (id, x, y, w, h, action) => {
    const vy1 = Math.max(vpY, y), vy2 = Math.min(vpY + vpH, y + h);
    if (vy2 > vy1 + 4) touchHotspots.push({ id, x, y: vy1, w, h: vy2 - vy1, action });
  };

  // 1. Species 4x2 Compact Grid
  const cw = 90, ch = 66, gap = 6;
  SPECIES_LIST.forEach((sp, idx) => {
    const col = idx % 4, row = Math.floor(idx / 4);
    const bx = vpX + 4 + col * (cw + gap);
    const by = sy + 4 + row * (ch + 7);
    const locked = S.pet.level < sp.reqLv;
    const active = app.species === sp.id;
    const hid = `sp_${sp.id}`;
    addScrolledHotspot(hid, bx, by, cw, ch, () => {
      if (locked) { sfx('fail'); showSpeech(`Làm việc lên LV ${sp.reqLv} để mở ${sp.name}!`, 3000); return; }
      saveAppUpdate({ species: sp.id });
    });
    const hov = hoveredHotspotId === hid;
    px(bx, by, cw, ch, '#161e2e');
    px(bx + 2, by + 2, cw - 4, ch - 4, locked ? '#e2dac8' : (active ? '#ede9fe' : (hov ? '#ffffff' : '#fffdf6')));
    if (active) {
      px(bx + cw - 16, by, 16, 15, '#161e2e');
      ctx.fillStyle = '#ffffff'; ctx.font = `800 11px ${SANS}`;
      ctx.fillText('✓', bx + cw - 12, by + 11);
    }
    const mx = bx + cw / 2, my = by + 28;
    const mc = locked ? '#b8b0a0' : app.color;
    const ma = locked ? '#9ca3af' : app.accent;
    px(mx - 11, my - 11, 22, 18, '#161e2e');
    px(mx - 9, my - 9, 18, 14, mc);
    if (sp.id === 'shroomp') px(mx - 13, my - 15, 26, 8, ma);
    else if (sp.id === 'unibean') px(mx - 2, my - 18, 5, 9, ma);
    else if (sp.id === 'puddlop') px(mx - 4, my - 16, 8, 7, mc);
    else if (sp.id === 'sprig') px(mx - 7, my - 16, 14, 5, ma);
    else if (sp.id === 'cragling') px(mx - 5, my - 16, 10, 7, ma);
    else { px(mx - 8, my - 14, 5, 5, ma); px(mx + 3, my - 14, 5, 5, ma); }
    px(mx - 6, my - 3, 3, 4, '#161e2e'); px(mx + 3, my - 3, 3, 4, '#161e2e');

    ctx.fillStyle = locked ? '#64748b' : '#161e2e';
    ctx.font = `700 12px ${SANS}`;
    const lbl = locked ? `🔒 LV${sp.reqLv}` : sp.name;
    ctx.fillText(lbl, bx + Math.round((cw - ctx.measureText(lbl).width) / 2), by + 58);
  });

  // 2. Body Color Swatches (12)
  let curY = sy + 164;
  ctx.fillStyle = '#161e2e'; ctx.font = `800 14px ${SANS}`;
  ctx.fillText('Màu thân', vpX + 4, curY);
  px(vpX + 76, curY - 5, vpW - 82, 2, '#cbd5e1');
  BODY_COLORS.forEach((col, i) => {
    const r = Math.floor(i / 7), cIdx = i % 7;
    const sx = vpX + 6 + cIdx * 52, sby = curY + 10 + r * 38;
    const hid = `bc_${i}`;
    addScrolledHotspot(hid, sx, sby, 32, 32, () => saveAppUpdate({ color: col }));
    const active = app.color.toLowerCase() === col.toLowerCase();
    px(sx, sby, 32, 32, '#161e2e');
    px(sx + 3, sby + 3, 26, 26, col);
    if (active) {
      ctx.fillStyle = '#161e2e'; ctx.font = `800 16px ${SANS}`;
      ctx.fillText('✓', sx + 10, sby + 22);
    }
  });

  // 3. Accent Color Swatches (10)
  curY += 102;
  ctx.fillStyle = '#161e2e'; ctx.font = `800 14px ${SANS}`;
  ctx.fillText('Màu nhấn', vpX + 4, curY);
  px(vpX + 78, curY - 5, vpW - 84, 2, '#cbd5e1');
  ACCENT_COLORS.forEach((col, i) => {
    const r = Math.floor(i / 7), cIdx = i % 7;
    const sx = vpX + 6 + cIdx * 52, sby = curY + 10 + r * 38;
    const hid = `ac_${i}`;
    addScrolledHotspot(hid, sx, sby, 32, 32, () => saveAppUpdate({ accent: col }));
    const active = app.accent.toLowerCase() === col.toLowerCase();
    px(sx, sby, 32, 32, '#161e2e');
    px(sx + 3, sby + 3, 26, 26, col);
    if (active) {
      ctx.fillStyle = col === '#334155' ? '#ffffff' : '#161e2e';
      ctx.font = `800 16px ${SANS}`;
      ctx.fillText('✓', sx + 10, sby + 22);
    }
  });

  // 4. Pattern (4 cards)
  curY += 102;
  ctx.fillStyle = '#161e2e'; ctx.font = `800 14px ${SANS}`;
  ctx.fillText('Hoa văn', vpX + 4, curY);
  px(vpX + 68, curY - 5, vpW - 74, 2, '#cbd5e1');
  PATTERN_LIST.forEach((pt, i) => {
    const bx = vpX + 4 + i * 94, sby = curY + 10;
    const hid = `pt_${pt.id}`;
    addScrolledHotspot(hid, bx, sby, 88, 44, () => saveAppUpdate({ pattern: pt.id }));
    const active = app.pattern === pt.id;
    px(bx, sby, 88, 44, '#161e2e');
    px(bx + 2, sby + 2, 84, 40, active ? '#ede9fe' : '#fffdf6');
    ctx.fillStyle = '#161e2e'; ctx.font = `700 14px ${SANS}`;
    ctx.fillText(pt.name, bx + Math.round((88 - ctx.measureText(pt.name).width) / 2), sby + 27);
  });

  // 5. Eyes (4 cards)
  curY += 74;
  ctx.fillStyle = '#161e2e'; ctx.font = `800 14px ${SANS}`;
  ctx.fillText('Kiểu mắt', vpX + 4, curY);
  px(vpX + 74, curY - 5, vpW - 80, 2, '#cbd5e1');
  EYE_LIST.forEach((ey, i) => {
    const bx = vpX + 4 + i * 94, sby = curY + 10;
    const hid = `ey_${ey.id}`;
    addScrolledHotspot(hid, bx, sby, 88, 44, () => saveAppUpdate({ eyes: ey.id }));
    const active = app.eyes === ey.id;
    px(bx, sby, 88, 44, '#161e2e');
    px(bx + 2, sby + 2, 84, 40, active ? '#ede9fe' : '#fffdf6');
    ctx.fillStyle = '#161e2e'; ctx.font = `700 14px ${SANS}`;
    ctx.fillText(ey.name, bx + Math.round((88 - ctx.measureText(ey.name).width) / 2), sby + 27);
  });

  ctx.restore();
}

// Live Split-over-Home Accessories & Gacha Shop: Mochi previews accessories live on the LEFT!

window.MochiModules && window.MochiModules.markLoaded('04-lcd-engine.js');
