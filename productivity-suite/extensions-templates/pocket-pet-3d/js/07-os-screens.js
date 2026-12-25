// ============================================================
// Pocket Pet 3D — Mochi | Module: 07-os-screens.js
// Unified Handheld OS Screens & Mini-Games Renderers
// ============================================================
// ============================================================
// UNIFIED PURE PIXEL-ART HANDHELD OS (SHOW, DON'T TELL)
// ============================================================
function drawPixelCardBox(x, y, w, h, fill, border = '#2b221a', hi = 'rgba(255,255,255,0.68)', shadow = 'rgba(43,34,26,0.22)', lipH = 3) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (lipH > 0) px(x + 2, y + h, w - 4, lipH, shadow);
  px(x + 2, y, w - 4, h, fill);
  px(x, y + 2, w, h - 4, fill);
  if (hi) px(x + 4, y + 2, w - 8, 3, hi);
  px(x + 2, y, w - 4, 2, border);
  px(x + 2, y + h - 2, w - 4, 2, border);
  px(x, y + 2, 2, h - 4, border);
  px(x + w - 2, y + 2, 2, h - 4, border);
}

function drawPixelAppIcon(kind, cx, cy, s = 3) {
  const p = (dx, dy, w, h, col) => px(Math.round(cx + dx * s), Math.round(cy + dy * s), Math.round(w * s), Math.round(h * s), col);
  const K = '#2b221a';
  if (kind === 'tetris') {
    // Crisp pixel T-block + L-block
    p(-7, -3, 10, 4, K); p(-4, -6, 4, 4, K);
    p(-6, -2, 8, 2, '#a855f7'); p(-3, -5, 2, 3, '#c084fc');
    p(-2, 1, 9, 4, K); p(3, -3, 4, 5, K);
    p(-1, 2, 7, 2, '#38bdf8'); p(4, -2, 2, 4, '#7dd3fc');
    return;
  } else if (kind === 'mines') {
    // Classic pixel mine with red flag accent
    p(-5, -5, 10, 10, K); p(-4, -4, 8, 8, '#cbd5e1');
    p(-3, -3, 6, 6, '#1e293b'); p(-4, -1, 8, 2, '#1e293b'); p(-1, -4, 2, 8, '#1e293b');
    p(-2, -2, 2, 2, '#ffffff');
    // Mini red flag corner
    p(2, -6, 4, 3, '#ef4444'); p(2, -6, 1, 6, '#1e293b');
    return;
  }
  if (kind === 'g2048') {
    // Crisp 2x2 warm pixel 2048 tiles
    p(-6, -6, 12, 12, K);
    p(-5, -5, 5, 5, '#fde68a'); p(1, -5, 4, 5, '#fb923c');
    p(-5, 1, 5, 4, '#f97316');  p(1, 1, 4, 4, '#eab308');
    p(-4, -4, 2, 1, '#ffffff'); p(2, 2, 2, 1, '#fef9c3');
    return;
  } else if (kind === 'sudoku') {
    // Crisp 3x3 indigo pixel Sudoku grid
    p(-6, -6, 12, 12, K);
    p(-5, -5, 10, 10, '#f8fafc');
    p(-2, -5, 1, 10, '#312e81'); p(2, -5, 1, 10, '#312e81');
    p(-5, -2, 10, 1, '#312e81'); p(-5, 2, 10, 1, '#312e81');
    p(-4, -4, 2, 2, '#4f46e5'); p(0, 0, 2, 2, '#0ea5e9'); p(3, 3, 2, 2, '#4f46e5');
    return;
  }
  if (kind === 'snake') {
    // Retro pixel coiled emerald snake + red apple
    p(-7, -3, 10, 4, K); p(-7, -3, 4, 8, K); p(-7, 2, 12, 4, K); p(1, -5, 4, 9, K);
    p(-6, -2, 8, 2, '#16a34a'); p(-6, -2, 2, 6, '#22c55e'); p(-6, 3, 10, 2, '#16a34a');
    p(2, -4, 2, 7, '#22c55e'); p(2, -4, 3, 2, '#4ade80');
    // Snake eye & tongue
    p(3, -3, 1, 1, '#0f172a'); p(5, -3, 2, 1, '#ef4444');
    // Red pixel apple
    p(-2, -6, 4, 4, K); p(-1, -5, 2, 2, '#ef4444'); p(0, -6, 1, 1, '#22c55e');
    return;
  } else if (kind === 'flappy') {
    // Retro Flappy bird / Mochi wings + green pipe
    p(2, -6, 5, 12, K); p(3, -5, 3, 10, '#22c55e'); p(3, -5, 1, 10, '#86efac');
    p(1, -2, 7, 3, K); p(2, -1, 5, 1, '#16a34a');
    // Mini flying Mochi
    p(-7, -4, 8, 7, K); p(-6, -3, 6, 5, '#fef08a'); p(-5, -2, 4, 3, '#fde047');
    p(-3, -2, 1, 1, '#0f172a'); p(-1, -1, 2, 2, '#f97316');
    p(-8, -1, 3, 2, '#ffffff');
    return;
  }
  if (kind === 'gamepad') {
    p(-7, -3, 14, 7, K); p(-6, -4, 12, 9, K);
    p(-6, -3, 12, 7, '#475569'); p(-5, -3, 10, 2, '#64748b');
    // D-pad
    p(-5, -1, 4, 2, '#f8fafc'); p(-4, -2, 2, 4, '#f8fafc');
    // A/B buttons
    p(2, -1, 2, 2, '#ef4444'); p(4, 1, 2, 2, '#fbbf24');
    // Center select dots
    p(-1, 2, 2, 1, '#94a3b8');
  } else if (kind === 'bulb') {
    // Pixel Glowing Lightbulb (Fun Fact)
    p(-4, -8, 8, 2, '#f59e0b');
    p(-6, -6, 12, 6, '#fde047');
    p(-5, 0, 10, 3, '#facc15');
    p(-3, 3, 6, 3, '#94a3b8');
    p(-2, 6, 4, 2, '#475569');
    p(-3, -5, 2, 3, '#fef9c3');
    p(0, -10, 1, 2, '#f59e0b');
    p(-8, -4, 2, 1, '#f59e0b'); p(6, -4, 2, 1, '#f59e0b');
  } else if (kind === 'calendar') {
    // Risograph Tear-Off Calendar Block Icon
    p(-8, -8, 16, 17, '#2b221a');
    p(-7, -7, 14, 4, '#dc2626');
    p(-5, -9, 2, 3, '#fbbf24'); p(3, -9, 2, 3, '#fbbf24');
    p(-7, -3, 14, 11, '#faf7f0');
    p(-5, -1, 4, 4, '#e11d48'); p(1, -1, 4, 2, '#0d9488');
    p(1, 2, 4, 2, '#64748b'); p(-5, 5, 6, 2, '#334155');
    p(3, 5, 4, 3, '#e2e8f0');
  } else if (kind === 'tv') {
    // Retro Pixel Mini-TV with antenna & play triangle
    p(-5, -9, 2, 3, '#475569'); p(3, -9, 2, 3, '#475569');
    p(-3, -7, 6, 1, '#64748b');
    p(-9, -6, 18, 13, '#1e293b');
    p(-8, -5, 16, 11, '#334155');
    p(-7, -4, 11, 9, '#0f172a');
    // Red play triangle inside CRT
    p(-4, -2, 2, 5, '#ef4444'); p(-2, -1, 2, 3, '#ef4444'); p(0, 0, 1, 1, '#ef4444');
    // Side knobs
    p(5, -3, 2, 2, '#facc15'); p(5, 1, 2, 2, '#38bdf8');
    p(-6, 7, 3, 2, '#1e293b'); p(3, 7, 3, 2, '#1e293b');
  } else if (kind === 'camera') {
    // Retro Pixel Photobooth Camera
    p(-3, -9, 6, 2, '#334155');
    p(-9, -7, 18, 14, '#18181b');
    p(-8, -6, 16, 12, '#f43f5e');
    p(-8, 0, 16, 6, '#e11d48');
    p(-4, -4, 8, 8, '#18181b');
    p(-3, -3, 6, 6, '#38bdf8');
    p(-2, -2, 2, 2, '#e0f2fe');
    p(5, -5, 2, 2, '#fde047');
    p(-7, -9, 3, 2, '#fbbf24');
  } else if (kind === 'scroll') {
    // Clean Pixel Checklist / Tracker Board
    p(-7, -8, 14, 16, '#2b221a');
    p(-6, -7, 12, 14, '#fffdf7');
    p(-3, -9, 6, 3, '#0f766e');
    p(-4, -3, 2, 2, '#0d9488'); p(-1, -3, 5, 2, '#64748b');
    p(-4, 1, 2, 2, '#d97706');  p(-1, 1, 5, 2, '#64748b');
    p(-4, 5, 2, 2, '#16a34a');  p(-1, 5, 5, 2, '#94a3b8');
  } else if (kind === 'vinyl') {
    p(-5, -6, 10, 12, K); p(-6, -5, 12, 10, K);
    p(-5, -5, 10, 10, '#1e293b');
    p(-4, -4, 2, 2, '#475569'); p(2, 2, 2, 2, '#475569');
    p(-2, -2, 4, 4, '#fb7185'); p(-1, -1, 2, 2, '#fff1f2');
    // Floating pixel note
    p(5, -7, 2, 5, '#e11d48'); p(7, -7, 2, 2, '#e11d48'); p(4, -3, 3, 2, '#e11d48');
  } else if (kind === 'cult') {
    // Glowing Jade Bagua / Qi Orb
    p(-5, -6, 10, 12, K); p(-6, -5, 12, 10, K);
    p(-5, -5, 10, 10, '#0f766e');
    p(-4, -4, 8, 8, '#2dd4bf');
    p(-4, 0, 8, 4, '#134e4a');
    p(-2, -2, 4, 4, '#fde047');
    p(-1, -1, 2, 2, '#fffbeb');
    p(-7, -1, 1, 2, '#fbbf24'); p(6, -1, 1, 2, '#fbbf24');
  } else if (kind === 'shop') {
    // Cute pixel shopping bag + gold tag
    p(-3, -7, 6, 3, K); p(-2, -6, 4, 2, '#fdf8ec');
    p(-6, -4, 12, 10, K); p(-5, -3, 10, 8, '#a855f7');
    p(-5, -3, 10, 2, '#c084fc');
    p(-2, 0, 4, 4, '#fbbf24'); p(-1, 1, 2, 2, '#fef08a');
  } else if (kind === 'palette') {
    // Cute pixel artist palette
    p(-6, -5, 12, 10, K); p(-5, -6, 10, 12, K);
    p(-5, -5, 10, 10, '#f5d0a9'); p(-4, -4, 8, 2, '#fde6c4');
    p(-4, -2, 2, 2, '#ef4444'); p(-1, -4, 2, 2, '#f59e0b');
    p(2, -2, 2, 2, '#38bdf8'); p(1, 2, 2, 2, '#a855f7');
    p(-3, 2, 2, 2, '#fdf8ec'); // thumb hole
  } else if (kind === 'trophy') {
    // Golden pixel trophy star
    p(-5, -6, 10, 6, K); p(-4, -5, 8, 5, '#f59e0b');
    p(-3, -5, 2, 4, '#fef08a');
    p(-7, -5, 2, 4, K); p(-6, -4, 1, 2, '#fbbf24');
    p(5, -5, 2, 4, K); p(5, -4, 1, 2, '#fbbf24');
    p(-2, 0, 4, 3, K); p(-1, 0, 2, 3, '#d97706');
    p(-4, 3, 8, 3, K); p(-3, 4, 6, 1, '#fbbf24');
  } else if (kind === 'onigiri') {
    p(-2, -6, 4, 2, K); p(-4, -4, 8, 3, K); p(-6, -1, 12, 6, K); p(-5, 5, 10, 2, K);
    p(-2, -5, 4, 2, '#ffffff'); p(-3, -3, 6, 3, '#ffffff'); p(-5, 0, 10, 5, '#f8fafc');
    p(-3, 2, 6, 4, '#1e293b'); p(-2, 2, 4, 1, '#334155');
  } else if (kind === 'water') {
    p(-1, -7, 2, 2, K); p(-3, -5, 6, 3, K); p(-5, -2, 10, 6, K); p(-4, 4, 8, 2, K);
    p(-1, -5, 2, 2, '#38bdf8'); p(-3, -3, 6, 4, '#38bdf8'); p(-4, 0, 8, 4, '#0284c7');
    p(-2, -1, 2, 3, '#bae6fd');
  } else if (kind === 'bath') {
    // Sparkly soap bubbles
    p(-6, -4, 7, 7, K); p(-5, -3, 5, 5, '#38bdf8'); p(-4, -2, 2, 2, '#ffffff');
    p(0, -6, 6, 6, K); p(1, -5, 4, 4, '#7dd3fc'); p(2, -4, 1, 1, '#ffffff');
    p(0, 1, 5, 5, K); p(1, 2, 3, 3, '#bae6fd'); p(2, 2, 1, 1, '#ffffff');
  } else if (kind === 'moon') {
    p(-4, -6, 7, 12, K); p(-6, -4, 10, 8, K);
    p(-3, -5, 5, 10, '#facc15'); p(-5, -3, 6, 6, '#facc15');
    p(0, -4, 5, 8, '#fdf8ec'); p(1, -3, 4, 6, '#fdf8ec');
    p(3, -5, 2, 2, '#fde047');
  } else if (kind === 'sun') {
    p(-3, -4, 6, 8, K); p(-4, -3, 8, 6, K);
    p(-3, -3, 6, 6, '#fbbf24'); p(-2, -2, 3, 3, '#fef08a');
    p(-1, -7, 2, 2, '#f59e0b'); p(-1, 5, 2, 2, '#f59e0b');
    p(-7, -1, 2, 2, '#f59e0b'); p(5, -1, 2, 2, '#f59e0b');
  } else if (kind === 'sushi') {
    p(-6, -3, 12, 8, K); p(-5, -2, 10, 6, '#ffffff');
    p(-6, -4, 12, 4, K); p(-5, -3, 10, 3, '#fb923c'); p(-4, -3, 3, 1, '#fed7aa');
    p(-2, -4, 4, 9, '#1e293b');
  } else if (kind === 'coffee') {
    p(-5, -3, 9, 9, K); p(-4, -2, 7, 7, '#fef3c7'); p(-4, -2, 7, 2, '#92400e');
    p(4, -1, 3, 5, K); p(4, 0, 2, 3, '#fdf8ec');
    p(-3, -6, 1, 2, '#94a3b8'); p(0, -7, 1, 3, '#94a3b8'); p(2, -6, 1, 2, '#94a3b8');
  } else if (kind === 'arrows') {
    p(-6, -1, 5, 2, '#0284c7'); p(-5, -3, 2, 6, '#0284c7'); p(-7, 0, 1, 1, '#0284c7');
    p(1, -1, 5, 2, '#ea580c'); p(3, -3, 2, 6, '#ea580c'); p(6, 0, 1, 1, '#ea580c');
  } else if (kind === 'cactus') {
    p(-2, -6, 4, 12, K); p(-1, -5, 2, 10, '#22c55e');
    p(-6, -3, 4, 4, K); p(-5, -2, 3, 2, '#16a34a'); p(-6, -5, 2, 3, K); p(-5, -4, 1, 2, '#22c55e');
    p(2, -1, 4, 4, K); p(2, 0, 3, 2, '#16a34a'); p(4, -4, 2, 4, K); p(4, -3, 1, 3, '#22c55e');
  } else if (kind === 'star') {
    p(-1, -6, 2, 12, K); p(-6, -1, 12, 2, K); p(-4, -4, 8, 8, K);
    p(-1, -5, 2, 10, '#facc15'); p(-5, -1, 10, 2, '#facc15'); p(-3, -3, 6, 6, '#fde047');
    p(-1, -2, 2, 2, '#ffffff');
  } else if (kind === 'spark') {
    p(-4, -5, 2, 8, '#f59e0b'); p(-7, -2, 8, 2, '#f59e0b'); p(-4, -2, 2, 2, '#fef08a');
    p(3, -1, 2, 6, '#06b6d4'); p(1, 1, 6, 2, '#06b6d4'); p(3, 1, 2, 2, '#ecfeff');
  }
}

function drawPixelLauncher(title, headerBg, items, cols, now, backAction = null) {
  // Warm GBA/Tamagotchi Pixel Cartridge Frame
  drawPixelCardBox(20, 52, W - 40, H - 64, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(28,22,17,0.34)', 4);
  // Header Bar
  px(22, 54, W - 44, 42, headerBg);
  px(22, 54, W - 44, 4, 'rgba(255,255,255,0.28)');
  px(22, 96, W - 44, 2, '#2b221a');

  let titleX = 38;
  if (backAction) {
    const bk = { id: 'px_back', x: 30, y: 60, w: 34, h: 30, action: backAction };
    touchHotspots.push(bk);
    const bkH = hoveredHotspotId === 'px_back';
    drawPixelCardBox(bk.x, bk.y, bk.w, bk.h, bkH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
    ctx.fillStyle = bkH ? '#2b221a' : '#ffffff'; ctx.font = `900 16px ${SANS}`;
    ctx.fillText('◀', bk.x + 10, bk.y + 21);
    titleX = 74;
  }

  ctx.fillStyle = '#ffffff'; ctx.font = `900 20px ${SANS}`;
  ctx.fillText(title, titleX, 82);

  const closeB = { id: 'close', x: W - 66, y: 60, w: 36, h: 30, action: () => goHome() };
  touchHotspots.push(closeB);
  const cH = hoveredHotspotId === 'close';
  drawPixelCardBox(closeB.x, closeB.y, closeB.w, closeB.h, cH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
  ctx.fillStyle = cH ? '#2b221a' : '#ffffff'; ctx.font = `900 16px ${SANS}`;
  ctx.fillText('✕', closeB.x + 11, closeB.y + 21);

  // Icon Tile Grid (Show, Don't Tell!)
  const rows = Math.ceil(items.length / cols);
  const padX = 36, padTop = 112, padBot = 24;
  const gapX = cols >= 4 ? 10 : (cols === 3 ? 14 : 18);
  const gapY = 14;
  const tileW = Math.floor((W - padX * 2 - gapX * (cols - 1)) / cols);
  const tileH = Math.floor((H - padTop - padBot - gapY * (rows - 1)) / rows);

  items.forEach((it, idx) => {
    const c = idx % cols, r = Math.floor(idx / cols);
    const bx = padX + c * (tileW + gapX);
    const by = padTop + r * (tileH + gapY);
    const hid = `px_item_${idx}`;
    touchHotspots.push({ id: hid, x: bx, y: by, w: tileW, h: tileH, action: it.action });
    const hov = hoveredHotspotId === hid;
    const dy = hov ? -2 : 0;

    drawPixelCardBox(
      bx, by + dy, tileW, tileH,
      hov ? '#ffffff' : (it.tint || '#fffdf7'),
      hov ? (it.accent || '#2b221a') : '#2b221a',
      'rgba(255,255,255,0.72)',
      'rgba(43,34,26,0.20)',
      hov ? 5 : 3
    );

    // Crisp Pixel App Icon (centered in upper area)
    const iconScale = cols >= 4 ? 2.5 : (cols === 3 ? 3 : 3.5);
    const icx = bx + Math.round(tileW / 2);
    const icy = by + dy + Math.round(tileH * 0.42);
    drawPixelAppIcon(it.icon, icx, icy, iconScale);

    // Short 1-2 word label (zero wordy hint text!)
    ctx.fillStyle = '#2b221a';
    ctx.font = cols >= 4 ? `800 13px ${SANS}` : (cols === 3 ? `800 16px ${SANS}` : `800 19px ${SANS}`);
    ctx.fillText(it.label, bx + Math.round((tileW - ctx.measureText(it.label).width) / 2), by + dy + tileH - 16);

    // Optional compact live visual badge (pill or dot)
    if (it.badge) {
      ctx.font = `900 11px ${SANS}`;
      const bw = Math.ceil(ctx.measureText(it.badge).width) + 12;
      const pxX = bx + tileW - bw - 8;
      const pxY = by + dy + 8;
      px(pxX, pxY, bw, 18, '#2b221a');
      px(pxX + 2, pxY + 2, bw - 4, 14, it.badgeBg || '#f59e0b');
      ctx.fillStyle = it.badgeFg || '#ffffff';
      ctx.fillText(it.badge, pxX + 6, pxY + 13);
    } else if (it.dot) {
      const pulse = Math.floor(now / 360) % 2 === 0;
      const dx = bx + tileW - 18, dy2 = by + dy + 10;
      px(dx - 2, dy2 - 2, 12, 12, '#2b221a');
      px(dx, dy2, 8, 8, pulse ? it.dot : '#ffffff');
    }
  });
}

// Clean, Self-Explanatory Touch Menu (High-legibility typography for compact windows)
function drawTouchMenu(title, accent, items, infoLines = []) {
  px(20, 52, W - 40, H - 64, 'rgba(11, 18, 28, 0.94)');
  px(20, 52, W - 40, 48, accent);
  px(20, 100, W - 40, 3, 'rgba(255,255,255,0.24)');
  ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = 3;
  ctx.strokeRect(21.5, 53.5, W - 43, H - 67);

  ctx.fillStyle = '#ffffff'; ctx.font = `800 25px ${SANS}`;
  ctx.fillText(title, 38, 84);

  const closeBox = { id: 'close', x: W - 74, y: 60, w: 42, h: 32, action: () => goHome() };
  touchHotspots.push(closeBox);
  const closeHover = hoveredHotspotId === 'close';
  px(closeBox.x, closeBox.y, closeBox.w, closeBox.h, closeHover ? '#ffffff' : 'rgba(0,0,0,0.36)');
  ctx.fillStyle = closeHover ? '#0f172a' : '#ffffff';
  ctx.font = `800 22px ${SANS}`;
  ctx.fillText('✕', closeBox.x + 12, closeBox.y + 24);

  let curY = 114;
  infoLines.forEach((ln) => {
    ctx.fillStyle = ln.hi ? '#fde047' : '#e2e8f0';
    ctx.font = `700 20px ${SANS}`;
    ctx.fillText(ln.text, 38, curY + 20);
    curY += 32;
  });
  if (infoLines.length) curY += 6;

  const useGrid4 = items.length === 4 && infoLines.length === 0;
  const useGrid6 = items.length === 6 && infoLines.length === 0;
  const useGrid = useGrid4 || useGrid6;
  items.forEach((it, idx) => {
    let bx, by, bw, bh;
    if (useGrid4) {
      const col = idx % 2, row = Math.floor(idx / 2);
      bw = 276; bh = 128;
      bx = 36 + col * (bw + 16);
      by = curY + row * (bh + 14);
    } else if (useGrid6) {
      const col = idx % 2, row = Math.floor(idx / 2);
      bw = 276; bh = 86;
      bx = 36 + col * (bw + 16);
      by = curY + row * (bh + 10);
    } else {
      bw = W - 72; bh = Math.min(64, Math.floor((H - 24 - curY - (items.length - 1) * 10) / Math.max(1, items.length)));
      bx = 36;
      by = curY + idx * (bh + 10);
    }

    const hid = `item_${idx}`;
    touchHotspots.push({ id: hid, x: bx, y: by, w: bw, h: bh, action: it.action });
    const isHover = hoveredHotspotId === hid;

    px(bx, by + 4, bw, bh, 'rgba(0,0,0,0.48)');
    px(bx, by, bw, bh, isHover ? '#26384e' : '#182433');
    ctx.strokeStyle = isHover ? '#fde047' : 'rgba(255,255,255,0.24)';
    ctx.lineWidth = isHover ? 4 : 2;
    ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    px(bx + 4, by + 4, 9, bh - 8, it.badgeCol || accent);

    if (useGrid) {
      ctx.fillStyle = isHover ? '#fef08a' : '#ffffff';
      ctx.font = useGrid6 ? `800 21px ${SANS}` : `800 25px ${SANS}`;
      ctx.fillText(it.title, bx + 22, by + (useGrid6 ? 37 : 54));
      if (it.sub) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = useGrid6 ? `600 15px ${SANS}` : `600 19px ${SANS}`;
        ctx.fillText(it.sub, bx + 22, by + (useGrid6 ? 64 : 90));
      }
    } else {
      ctx.fillStyle = isHover ? '#fef08a' : '#ffffff';
      ctx.font = `700 22px ${SANS}`;
      ctx.fillText(it.title, bx + 24, by + Math.round(bh * 0.62));
      if (it.right) {
        ctx.fillStyle = isHover ? '#fde047' : '#cbd5e1';
        ctx.font = `700 20px ${SANS}`;
        const rw = ctx.measureText(it.right).width;
        ctx.fillText(it.right, bx + bw - rw - 18, by + Math.round(bh * 0.62));
      }
    }
  });
}

function drawPixelStudyDesk(cx, deskY, now, active = false) {
  // Cozy pixel wooden study desk + steaming coffee + open notebook
  px(cx - 72, deskY, 144, 10, '#2b221a');
  px(cx - 70, deskY + 2, 140, 6, '#b45309');
  px(cx - 70, deskY + 2, 140, 2, '#f59e0b');
  px(cx - 64, deskY + 10, 10, 32, '#78350f');
  px(cx + 54, deskY + 10, 10, 32, '#78350f');
  // Open pixel book in center
  px(cx - 24, deskY - 8, 48, 10, '#2b221a');
  px(cx - 22, deskY - 6, 21, 6, '#fffdf7');
  px(cx + 1,  deskY - 6, 21, 6, '#fef3c7');
  px(cx - 18, deskY - 4, 14, 2, '#94a3b8');
  px(cx + 5,  deskY - 4, 14, 2, '#94a3b8');
  // Tiny steaming coffee mug on right
  px(cx + 38, deskY - 14, 16, 14, '#2b221a');
  px(cx + 40, deskY - 12, 12, 10, '#ffffff');
  px(cx + 42, deskY - 10, 8, 4, '#92400e');
  px(cx + 54, deskY - 10, 4, 6, '#2b221a');
  const steam = Math.floor(now / 420) % 2;
  px(cx + 43 + steam * 2, deskY - 22, 2, 6, 'rgba(148,163,184,0.75)');
  px(cx + 48 - steam * 2, deskY - 25, 2, 7, 'rgba(148,163,184,0.55)');
  // Tiny pixel tomato timer on left
  px(cx - 56, deskY - 14, 16, 14, '#2b221a');
  px(cx - 54, deskY - 12, 12, 10, active ? '#ef4444' : '#f97316');
  px(cx - 50, deskY - 16, 4, 4, '#16a34a');
}

function drawTaskPomodoroScreen(now) {
  // LEFT: Cozy Mochi Study Desk (minimal icons only)
  const lx = 18, ly = 52, lw = 192, lh = H - 64;
  drawPixelCardBox(lx, ly, lw, lh, '#fffdf7', '#2b221a', '#ffffff', 'rgba(28,22,17,0.30)', 4);
  px(lx + 10, ly + 12, lw - 20, 276, '#ecfdf5');
  ctx.strokeStyle = '#a7f3d0'; ctx.lineWidth = 2;
  ctx.strokeRect(lx + 11, ly + 13, lw - 22, 274);
  // Sunlit pixel window
  px(lx + 22, ly + 26, 54, 42, '#bae6fd');
  px(lx + 48, ly + 26, 2, 42, '#ffffff');
  px(lx + 22, ly + 46, 54, 2, '#ffffff');
  ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2;
  ctx.strokeRect(lx + 22, ly + 26, 54, 42);

  ctx.save();
  ctx.translate(lx + lw / 2, ly + 188);
  ctx.scale(0.68, 0.68);
  drawMochi(0, 0, now, false);
  ctx.restore();
  drawPixelStudyDesk(lx + lw / 2, ly + 220, now, false);

  // Two ultra-compact icon counters (zero sentences)
  const pyStat = ly + 302;
  drawPixelCardBox(lx + 10, pyStat, 82, 46, '#fef3c7', '#2b221a', '#ffffff', 'rgba(43,34,26,0.14)', 2);
  ctx.fillStyle = '#92400e'; ctx.font = `900 18px monospace`;
  ctx.fillText(`🍅${S.pet.focus_done}`, lx + 20, pyStat + 30);

  drawPixelCardBox(lx + 100, pyStat, 82, 46, '#e0f2fe', '#2b221a', '#ffffff', 'rgba(43,34,26,0.14)', 2);
  ctx.fillStyle = '#0369a1'; ctx.font = `900 16px monospace`;
  ctx.fillText(`📋${S.task_board.count}`, lx + 108, pyStat + 29);
  const syncBtn = { id: 'p_sync', x: lx + 154, y: pyStat + 10, w: 22, h: 24, action: () => { sfx('click'); runBackend('status'); lcdDirty = true; } };
  touchHotspots.push(syncBtn);
  px(syncBtn.x, syncBtn.y, syncBtn.w, syncBtn.h, hoveredHotspotId === syncBtn.id ? '#0284c7' : '#bae6fd');
  ctx.fillStyle = hoveredHotspotId === syncBtn.id ? '#ffffff' : '#0369a1';
  ctx.font = `900 14px ${SANS}`; ctx.fillText('↻', syncBtn.x + 5, syncBtn.y + 17);

  // RIGHT: Minimalist Pixel Timer Selector
  const rx = 220, ry = 52, rwBox = W - rx - 18, rh = H - 64;
  drawPixelCardBox(rx, ry, rwBox, rh, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(28,22,17,0.30)', 4);

  const closeBox = { id: 'close', x: rx + rwBox - 44, y: ry + 12, w: 32, h: 28, action: () => goHome() };
  touchHotspots.push(closeBox);
  const cH = hoveredHotspotId === 'close';
  drawPixelCardBox(closeBox.x, closeBox.y, closeBox.w, closeBox.h, cH ? '#2b221a' : '#e2e8f0', '#2b221a', null, 'rgba(0,0,0,0.15)', 2);
  ctx.fillStyle = cH ? '#ffffff' : '#2b221a'; ctx.font = `900 15px ${SANS}`;
  ctx.fillText('✕', closeBox.x + 9, closeBox.y + 19);

  // 5 1-Tap Duration Pills
  const presets = [5, 10, 15, 20, 25];
  const py = ry + 54, pw = 68, pgap = 8, px0 = rx + 14;
  presets.forEach((m, idx) => {
    const bx = px0 + idx * (pw + pgap);
    const pid = `p_pre_${m}`;
    touchHotspots.push({ id: pid, x: bx, y: py, w: pw, h: 42, action: () => setPomodoroMinutes(m) });
    const active = (focusMinutes === m);
    const hov = hoveredHotspotId === pid;
    drawPixelCardBox(
      bx, py + (active ? -2 : 0), pw, 42,
      active ? '#0d9488' : (hov ? '#ffffff' : '#f1f5f9'),
      active ? '#2b221a' : (hov ? '#0d9488' : '#94a3b8'),
      active ? 'rgba(255,255,255,0.28)' : '#ffffff',
      'rgba(43,34,26,0.16)',
      active ? 4 : 2
    );
    ctx.fillStyle = active ? '#ffffff' : '#1e293b';
    ctx.font = `900 18px monospace`;
    const lbl = `${m}`;
    ctx.fillText(lbl, bx + Math.round((pw - ctx.measureText(lbl).width) / 2), py + (active ? 26 : 28));
  });

  // Clean Digital Clock Preview (zero XP/Xu clutter)
  const cy = ry + 114;
  drawPixelCardBox(rx + 14, cy, rwBox - 28, 148, '#0b1120', '#2b221a', '#1e293b', 'rgba(43,34,26,0.24)', 4);
  const clockStr = `${String(focusMinutes).padStart(2, '0')}:00`;
  ctx.fillStyle = '#2dd4bf'; ctx.font = `900 76px monospace`;
  ctx.fillText(clockStr, rx + Math.round((rwBox - ctx.measureText(clockStr).width) / 2), cy + 98);

  // Big Tactile Start Button
  const startBtn = { id: 'p_start', x: rx + 14, y: ry + 286, w: rwBox - 28, h: 62, action: () => startFocus() };
  touchHotspots.push(startBtn);
  const sHov = hoveredHotspotId === startBtn.id;
  drawPixelCardBox(
    startBtn.x, startBtn.y + (sHov ? -2 : 0), startBtn.w, startBtn.h,
    sHov ? '#14b8a6' : '#0f766e', '#2b221a',
    'rgba(255,255,255,0.32)', 'rgba(43,34,26,0.34)', sHov ? 5 : 4
  );
  ctx.fillStyle = '#ffffff'; ctx.font = `900 22px ${SANS}`;
  const stTxt = '▶  BẮT ĐẦU';
  ctx.fillText(stTxt, startBtn.x + Math.round((startBtn.w - ctx.measureText(stTxt).width) / 2), startBtn.y + (sHov ? 37 : 39));
}

function renderLcd(now) {
  touchHotspots = [];
  if (showMusicDeck()) {
    // Dedicated isolated Split-Screen Music Mode: zero Home screen bleed or Mochi overlap!
    mischief = null;
    idleAntic = null;
    petMoving = false;
    const mbBg = getMusicBeatInfo(now);
    syncAlbumArt(musicState && musicState.art_url ? musicState.art_url : '');
    const activeYtTheme = stepYtThemeLerp(mbBg.style);
    drawMusicStageBg(mbBg.style, now, mbBg, activeYtTheme);

    // Render Mochi & particles strictly clipped to the right dance stage (326..W)
    ctx.save();
    ctx.beginPath();
    ctx.rect(326, 0, W - 326, H);
    ctx.clip();
    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const pt = fxParticles[i];
      pt.x += pt.vx; pt.y += pt.vy; pt.life -= 0.022;
      if (pt.life <= 0) { fxParticles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, pt.life);
      if (pt.kind === 'heart') {
        ctx.fillStyle = pt.col; ctx.font = 'bold 26px sans-serif'; ctx.fillText('♥', pt.x, pt.y);
      } else {
        px(pt.x, pt.y, 8, 8, pt.col);
      }
      ctx.globalAlpha = 1;
    }
    drawMochi(484, GROUND_Y - 26, now, false, null);
    ctx.restore();

    drawMusicChillBar(now, activeYtTheme);
    return;
  }
  const _opaqueScreen = (screen === 'focus' || screen === 'mini_tv' || screen === 'g2048' || screen === 'sudoku' || screen === 'tetris' || screen === 'mines' || screen === 'snake');
  if (!_opaqueScreen) drawBackground(now);
  if (screen !== 'mini_tv') drawTopHud();

  for (let i = fxParticles.length - 1; i >= 0; i--) {
    const pt = fxParticles[i];
    pt.x += pt.vx; pt.y += pt.vy; pt.life -= 0.022;
    if (pt.life <= 0) { fxParticles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, pt.life);
    if (pt.kind === 'heart') {
      ctx.fillStyle = pt.col; ctx.font = 'bold 26px sans-serif'; ctx.fillText('♥', pt.x, pt.y);
    } else {
      px(pt.x, pt.y, 8, 8, pt.col);
    }
    ctx.globalAlpha = 1;
  }

  if (screen === 'care_hub') {
    const hqC = S.pet.hourly_quests || {};
    const wDone = Boolean(hqC.water && hqC.water.done);
    drawPixelLauncher('CHĂM SÓC', '#ea580c', [
      { icon: 'onigiri', label: 'Cho ăn', tint: '#ffedd5', accent: '#ea580c', badge: `${S.pet.hunger}%`, badgeBg: S.pet.hunger < 45 ? '#ef4444' : '#f97316', action: () => { sfx('click'); screen = 'feed_menu'; } },
      { icon: 'water',   label: 'Uống nước', tint: '#e0f2fe', accent: '#0284c7', badge: wDone ? '✓' : '+10X', badgeBg: wDone ? '#16a34a' : '#0ea5e9', action: () => { sfx('win'); spawnParticles(petX, 256, 'bubble', 10); runBackend('water'); screen = 'happy'; animUntil = performance.now() + 1100; } },
      { icon: 'bath',    label: 'Tắm rửa', tint: '#ccfbf1', accent: '#0d9488', dot: (hasPoop || screenDoodles.length > 0) ? '#ef4444' : null, action: () => { sfx('click'); screen = 'clean'; cleanX = W; } },
      { icon: S.pet.sleeping ? 'sun' : 'moon', label: S.pet.sleeping ? 'Thức dậy' : 'Đi ngủ', tint: '#e0e7ff', accent: '#4f46e5', badge: `${S.pet.energy}%`, badgeBg: S.pet.energy < 35 ? '#ef4444' : '#6366f1', action: () => { sfx('sleep'); runBackend('sleep'); screen = 'main'; } },
    ], 2, now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'menu_hub') {
    const mcMenu = ensureClientCultivation(S.pet);
    const cultUnlocked = Boolean(mcMenu && mcMenu.unlocked);
    const cultReady = cultUnlocked && Boolean(mcMenu.can_break);
    const hqM = S.pet.hourly_quests || {};
    const qM = S.pet.quests || {};
    const hasUnclaimedQ = (hqM.water && !hqM.water.done) || (qM.feed && !qM.feed.done);
    const hubItems = [
      { icon: 'gamepad', label: 'Trò chơi', tint: '#fef3c7', accent: '#d97706', action: () => { sfx('click'); S.pet.sleeping = false; screen = 'game_menu'; } },
      { icon: 'vinyl',   label: 'Máy hát',  tint: '#ffe4e6', accent: '#e11d48', dot: isChillingMusic() ? '#22c55e' : null, action: () => {
        sfx('click');
        if (hasActiveMusic()) { musicMinimized = false; screen = 'main'; lastLcdDraw = 0; }
        else { loadDemoTrack(0, true); screen = 'main'; lastLcdDraw = 0; }
      } },
      { icon: 'shop',    label: 'Cửa hàng', tint: '#f3e8ff', accent: '#7c3aed', action: () => { sfx('click'); screen = 'shop'; } },
      { icon: 'palette', label: 'Ngoại hình', tint: '#fce7f3', accent: '#db2777', action: () => { sfx('click'); S.pet.sleeping = false; screen = 'customize'; } },
      { icon: 'trophy',  label: 'Hồ sơ',    tint: '#e0f2fe', accent: '#0284c7', dot: hasUnclaimedQ ? '#f97316' : null, action: () => { sfx('click'); screen = 'hourly'; } },
      { icon: 'scroll',  label: 'Theo dõi', tint: '#dcfce7', accent: '#0f766e', dot: MOCHI_CORE_STATE.unread_count > 0 ? '#ef4444' : null, action: () => openNudgeLog('tasks') },
      { icon: 'tv',      label: 'Mini TV',  tint: '#fee2e2', accent: '#dc2626', dot: miniTv.bgPlaying ? '#22c55e' : (miniTv.bossHidden ? '#ef4444' : null), action: () => openMiniTvFromHub() },
      { icon: 'bulb',    label: 'Fun Fact', tint: '#e0f2fe', accent: '#0284c7', action: () => { sfx('click'); openFunFactScreen(true); } },
      { icon: 'camera',  label: 'Chụp Choẹt', tint: '#ffe4e6', accent: '#e11d48', dot: window._ccRunning ? '#22c55e' : null, action: () => { sfx('click'); if (window.openChupChoet) window.openChupChoet(); } },
      { icon: 'calendar', label: 'Lịch', tint: '#fef3c7', accent: '#c83e3b', dot: getLunarAlertDot(), action: () => { sfx('click'); openCalendarScreen('block'); } },
    ];
    if (cultUnlocked) {
      hubItems.splice(2, 0, {
        icon: 'cult', label: 'Tu Tiên', tint: '#ccfbf1', accent: '#0d9488',
        badge: cultReady ? 'ĐỘT PHÁ' : null, badgeBg: '#f59e0b',
        action: () => { sfx('click'); screen = 'cult_bag'; }
      });
    }
    drawPixelLauncher('TIỆN ÍCH', '#6d28d9', hubItems, hubItems.length > 9 ? 4 : 3, now);
    drawInScreenSpeech(now);
    drawClipboardYtPrompt(now);
    return;
  }
  if (screen === 'feed_menu') {
    drawPixelLauncher('THỰC ĐƠN', '#ea580c', [
      { icon: 'onigiri', label: 'Cơm nắm', tint: '#ffedd5', accent: '#ea580c', badge: 'FREE', badgeBg: '#16a34a', action: () => doFeed('onigiri') },
      { icon: 'sushi',   label: 'Sushi',   tint: '#fee2e2', accent: '#dc2626', badge: '10X',  badgeBg: '#f59e0b', action: () => doFeed('sushi') },
      { icon: 'coffee',  label: 'Cà phê',  tint: '#fef3c7', accent: '#b45309', badge: '12X',  badgeBg: '#b45309', action: () => doFeed('coffee') },
      { icon: 'water',   label: 'Nước mát', tint: '#e0f2fe', accent: '#0284c7', badge: '+10X', badgeBg: '#0ea5e9', action: () => { sfx('win'); spawnParticles(petX, 256, 'bubble', 10); runBackend('water'); screen = 'happy'; animUntil = performance.now() + 1100; } },
    ], 2, now, () => { sfx('click'); screen = 'care_hub'; });
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'game_menu') {
    drawPixelLauncher('TRÒ CHƠI', '#d97706', [
      { icon: 'g2048',  label: '2048',         tint: '#ffedd5', accent: '#ea580c', badge: hasSavedGame('g2048') ? 'TIẾP TỤC' : `★${S.pet.best_2048 || 0}`, badgeBg: hasSavedGame('g2048') ? '#16a34a' : '#ea580c', action: () => startGame('g2048') },
      { icon: 'sudoku', label: 'Sudoku',       tint: '#e0e7ff', accent: '#4338ca', badge: hasSavedGame('sudoku') ? 'TIẾP TỤC' : `★${S.pet.best_sudoku || 0}`, badgeBg: hasSavedGame('sudoku') ? '#16a34a' : '#4338ca', action: () => startGame('sudoku') },
      { icon: 'tetris', label: 'Tetris',       tint: '#f3e8ff', accent: '#7c3aed', badge: hasSavedGame('tetris') ? 'TIẾP TỤC' : `★${S.pet.best_tetris || 0}`, badgeBg: hasSavedGame('tetris') ? '#16a34a' : '#7c3aed', action: () => startGame('tetris') },
      { icon: 'mines',  label: 'Dò mìn',       tint: '#fee2e2', accent: '#dc2626', badge: hasSavedGame('mines') ? 'TIẾP TỤC' : `★${S.pet.best_mines || 0}`, badgeBg: hasSavedGame('mines') ? '#16a34a' : '#dc2626', action: () => startGame('mines') },
      { icon: 'snake',  label: 'Rắn săn mồi',  tint: '#dcfce7', accent: '#15803d', badge: hasSavedGame('snake') ? 'TIẾP TỤC' : `★${S.pet.best_snake || 0}`, badgeBg: hasSavedGame('snake') ? '#16a34a' : '#15803d', action: () => startGame('snake') },
      { icon: 'flappy', label: 'Flappy Mochi', tint: '#fef9c3', accent: '#ca8a04', badge: `★${S.pet.best_flappy || 0}`, badgeBg: '#ca8a04', action: () => startGame('flappy') },
      { icon: 'cactus', label: 'Xương rồng',   tint: '#ecfccb', accent: '#16a34a', badge: `★${S.pet.best_dino}`,        badgeBg: '#16a34a', action: () => startGame('dino') },
      { icon: 'arrows', label: 'Đoán hướng',   tint: '#fef3c7', accent: '#d97706', badge: `★${S.pet.best_guess}`,       badgeBg: '#d97706', action: () => startGame('guess') },
    ], 4, now, () => { sfx('click'); screen = 'menu_hub'; });
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'funfact') {
    drawFunFactScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'calendar') {
    drawCalendarScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'shop') {
    drawShopScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'auras') {
    drawAurasScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'shells') {
    drawVipShellsScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'nudge_log') {
    drawNudgeLogScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'mini_tv') {
    drawMiniTvScreen(now);
    return;
  }
  if (screen === 'task') {
    drawTaskPomodoroScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'focus') {
    const isPaused = (focusPausedRem > 0);
    const nowSec = Date.now() / 1000;
    const rem = isPaused ? Math.ceil(focusPausedRem) : Math.max(0, Math.ceil(focusEndEpoch - nowSec));
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    const total = Math.max(60, focusTotalSec || focusMinutes * 60);
    const pct = Math.max(0, Math.min(1, 1 - rem / total));

    // Immersive Full-Bleed Retro Desk Clock
    px(0, 44, W, H - 44, '#090e1a');
    // Warm ambient glow behind clock
    px(44, 72, W - 88, 174, '#0f172a');
    ctx.strokeStyle = isPaused ? 'rgba(251,191,36,0.35)' : 'rgba(45,212,191,0.30)';
    ctx.lineWidth = 3;
    ctx.strokeRect(45.5, 73.5, W - 91, 171);

    // Tiny subtle minimize button (top-right, icon only)
    const minBtn = { id: 'f_min', x: W - 48, y: 54, w: 32, h: 26, action: () => { sfx('click'); screen = 'main'; lcdDirty = true; } };
    touchHotspots.push(minBtn);
    const mH = hoveredHotspotId === minBtn.id;
    px(minBtn.x, minBtn.y, minBtn.w, minBtn.h, mH ? '#334155' : 'rgba(255,255,255,0.08)');
    ctx.fillStyle = mH ? '#ffffff' : '#94a3b8'; ctx.font = `900 15px ${SANS}`;
    ctx.fillText('—', minBtn.x + 9, minBtn.y + 18);

    // Pulsing status LED dot (top-left of clock bezel — zero words!)
    const pulseDot = Math.floor(now / 550) % 2 === 0;
    px(62, 88, 10, 10, isPaused ? '#f59e0b' : (pulseDot ? '#2dd4bf' : '#0f766e'));

    // Giant Hero Digital Countdown
    const timeStr = `${mm}:${ss}`;
    ctx.fillStyle = isPaused ? '#fbbf24' : '#5eead4';
    ctx.font = `900 108px monospace`;
    ctx.fillText(timeStr, Math.round((W - ctx.measureText(timeStr).width) / 2), 192);

    // Clean 20-Segment Pixel Progress Bar (zero labels)
    const segs = 20, segGap = 4, barX = 68, barY = 218, barW = W - 136;
    const segW = Math.floor((barW - segGap * (segs - 1)) / segs);
    const filledSegs = Math.round(pct * segs);
    for (let i = 0; i < segs; i++) {
      px(barX + i * (segW + segGap), barY, segW, 12, i < filledSegs ? (isPaused ? '#f59e0b' : '#14b8a6') : '#1e293b');
    }

    // Quiet Mochi companion at desk (bottom-left)
    ctx.save();
    ctx.translate(132, 344);
    ctx.scale(0.58, 0.58);
    drawMochi(0, 0, now, false);
    ctx.restore();
    drawPixelStudyDesk(132, 372, now, !isPaused);

    // ONLY 2 clean controls: Pause/Resume & Cancel (NO finish button!)
    const pauseBtn  = { id: 'f_pause',  x: 266, y: 318, w: 184, h: 58, action: () => togglePauseFocus() };
    const cancelBtn = { id: 'f_cancel', x: 468, y: 318, w: 124, h: 58, action: () => cancelFocus() };
    touchHotspots.push(pauseBtn, cancelBtn);

    const pHov = hoveredHotspotId === pauseBtn.id;
    drawPixelCardBox(
      pauseBtn.x, pauseBtn.y + (pHov ? -2 : 0), pauseBtn.w, pauseBtn.h,
      isPaused ? (pHov ? '#14b8a6' : '#0d9488') : (pHov ? '#f59e0b' : '#d97706'),
      '#020617', 'rgba(255,255,255,0.24)', 'rgba(0,0,0,0.45)', pHov ? 4 : 3
    );
    ctx.fillStyle = '#ffffff'; ctx.font = `900 20px ${SANS}`;
    const pTxt = isPaused ? '▶  TIẾP' : '⏸  DỪNG';
    ctx.fillText(pTxt, pauseBtn.x + Math.round((pauseBtn.w - ctx.measureText(pTxt).width) / 2), pauseBtn.y + (pHov ? 35 : 37));

    const xHov = hoveredHotspotId === cancelBtn.id;
    drawPixelCardBox(
      cancelBtn.x, cancelBtn.y + (xHov ? -2 : 0), cancelBtn.w, cancelBtn.h,
      xHov ? '#ef4444' : '#1e293b', '#020617',
      'rgba(255,255,255,0.12)', 'rgba(0,0,0,0.45)', xHov ? 4 : 3
    );
    ctx.fillStyle = xHov ? '#ffffff' : '#94a3b8'; ctx.font = `900 20px ${SANS}`;
    const xTxt = 'HỦY';
    ctx.fillText(xTxt, cancelBtn.x + Math.round((cancelBtn.w - ctx.measureText(xTxt).width) / 2), cancelBtn.y + (xHov ? 35 : 37));

    if (!isPaused && focusEndEpoch > 0 && rem <= 0 && !focusCompleting) {
      focusCompleting = true;
      finishFocus();
    }
    return;
  }
  if (screen === 'stats' || screen === 'quests' || screen === 'hourly' || screen === 'dex') {
    const q = S.pet.quests || { feed: { cur: 0, goal: 1, done: false }, play: { cur: 0, goal: 1, done: false }, pet: { cur: 0, goal: 1, done: false } };
    const hq = S.pet.hourly_quests || {
      water: { cur: 0, goal: 1, reward: 10, done: false },
      stretch: { cur: 0, goal: 2, reward: 10, done: false },
      focus: { cur: 0, goal: 1, reward: 15, done: false },
    };
    const activeTab = (screen === 'hourly' || screen === 'quests') ? 'quests' : screen;
    const mcP = ensureClientCultivation(S.pet);

    // LEFT: Live Pixel Trainer ID Card (x=18..206, y=52..410)
    const lx = 18, ly = 52, lw = 188, lh = H - 62;
    drawPixelCardBox(lx, ly, lw, lh, '#fffdf7', '#2b221a', '#ffffff', 'rgba(28,22,17,0.30)', 4);
    px(lx + 2, ly + 2, lw - 4, 34, '#0284c7');
    px(lx + 2, ly + 2, lw - 4, 4, 'rgba(255,255,255,0.28)');
    px(lx + 2, ly + 36, lw - 4, 2, '#2b221a');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 15px ${SANS}`;
    ctx.fillText(S.pet.name.toUpperCase(), lx + 12, ly + 24);
    // LV Pill on Card Header
    const lvStr = `LV${S.pet.level}`;
    ctx.font = `900 12px ${SANS}`;
    const lvW = Math.ceil(ctx.measureText(lvStr).width) + 12;
    px(lx + lw - lvW - 8, ly + 9, lvW, 20, '#2b221a');
    px(lx + lw - lvW - 6, ly + 11, lvW - 4, 16, '#facc15');
    ctx.fillStyle = '#2b221a';
    ctx.fillText(lvStr, lx + lw - lvW - 2, ly + 23);

    // Live Mochi Portrait Window
    const pxX = lx + 12, pxY = ly + 46, pxW = lw - 24, pxH = 148;
    px(pxX, pxY, pxW, pxH, '#2b221a');
    px(pxX + 2, pxY + 2, pxW - 4, 96, '#e0f2fe');
    px(pxX + 2, pxY + 98, pxW - 4, pxH - 100, '#bbf7d0');
    ctx.save();
    ctx.beginPath(); ctx.rect(pxX + 2, pxY + 2, pxW - 4, pxH - 4); ctx.clip();
    ctx.translate(pxX + pxW / 2, pxY + 106);
    ctx.scale(0.84, 0.84);
    drawMochi(0, 0, now, false, null);
    ctx.restore();

    // Form / Realm Title
    const subBadge = (mcP && mcP.unlocked && mcP.info) ? `${mcP.info.realm_name} T${mcP.info.sub_layer}` : (S.pet.form_name || 'Mochi');
    ctx.fillStyle = '#0369a1'; ctx.font = `900 14px ${SANS}`;
    ctx.fillText(subBadge, lx + Math.round((lw - ctx.measureText(subBadge).width) / 2), ly + 216);

    // XP Gauge
    const xpNext = Math.max(100, (S.pet.level || 1) * 50);
    const xpPct = Math.min(1, ((S.pet.xp || 0) % xpNext) / xpNext);
    ctx.fillStyle = '#5c4b3b'; ctx.font = `800 11px ${SANS}`;
    ctx.fillText(`XP ${S.pet.xp}`, lx + 14, ly + 238);
    px(lx + 14, ly + 244, lw - 28, 14, '#2b221a');
    px(lx + 16, ly + 246, lw - 32, 10, '#ede4d0');
    px(lx + 16, ly + 246, Math.round((lw - 32) * xpPct), 10, '#8b5cf6');

    // 2 Achievement Stat Boxes at Bottom of Card
    const stBoxW = 76;
    drawPixelCardBox(lx + 12, ly + 272, stBoxW, 66, '#fef3c7', '#2b221a', '#fffbeb', 'rgba(43,34,26,0.14)', 2);
    ctx.fillStyle = '#92400e'; ctx.font = `900 20px ${SANS}`;
    const fNum = String(S.pet.focus_done || 0);
    ctx.fillText(fNum, lx + 12 + Math.round((stBoxW - ctx.measureText(fNum).width) / 2), ly + 304);
    ctx.fillStyle = '#78350f'; ctx.font = `800 11px ${SANS}`;
    ctx.fillText('FOCUS', lx + 12 + Math.round((stBoxW - ctx.measureText('FOCUS').width) / 2), ly + 324);

    drawPixelCardBox(lx + 100, ly + 272, stBoxW, 66, '#dcfce7', '#2b221a', '#f0fdf4', 'rgba(43,34,26,0.14)', 2);
    ctx.fillStyle = '#166534'; ctx.font = `900 18px ${SANS}`;
    const dNum = `${(S.pet.unlocked_forms || []).length}/${S.pet.total_forms || 6}`;
    ctx.fillText(dNum, lx + 100 + Math.round((stBoxW - ctx.measureText(dNum).width) / 2), ly + 304);
    ctx.fillStyle = '#15803d'; ctx.font = `800 11px ${SANS}`;
    ctx.fillText('ALBUM', lx + 100 + Math.round((stBoxW - ctx.measureText('ALBUM').width) / 2), ly + 324);

    // RIGHT: 3-Tab Profile Cartridge Panel (x=216..626, y=52..410)
    const rx = 216, ry = 52, rw = W - rx - 14, rh = H - 62;
    drawPixelCardBox(rx, ry, rw, rh, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(28,22,17,0.34)', 4);
    const hh = 38;
    px(rx + 2, ry + 2, rw - 4, hh, '#0284c7');
    px(rx + 2, ry + 2, rw - 4, 4, 'rgba(255,255,255,0.28)');
    px(rx + 2, ry + hh + 2, rw - 4, 2, '#2b221a');

    const pBack = { id: 'p_back', x: rx + 8, y: ry + 7, w: 30, h: 28, action: () => { sfx('click'); screen = 'menu_hub'; } };
    touchHotspots.push(pBack);
    const pBackH = hoveredHotspotId === 'p_back';
    drawPixelCardBox(pBack.x, pBack.y, pBack.w, pBack.h, pBackH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
    ctx.fillStyle = pBackH ? '#2b221a' : '#ffffff'; ctx.font = `900 14px ${SANS}`;
    ctx.fillText('◀', pBack.x + 9, pBack.y + 19);

    ctx.fillStyle = '#ffffff'; ctx.font = `900 18px ${SANS}`;
    ctx.fillText('HỒ SƠ', rx + 46, ry + 27);

    const pClose = { id: 'close', x: rx + rw - 38, y: ry + 7, w: 30, h: 28, action: () => goHome() };
    touchHotspots.push(pClose);
    const pCloseH = hoveredHotspotId === 'close';
    drawPixelCardBox(pClose.x, pClose.y, pClose.w, pClose.h, pCloseH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
    ctx.fillStyle = pCloseH ? '#2b221a' : '#ffffff'; ctx.font = `900 14px ${SANS}`;
    ctx.fillText('✕', pClose.x + 9, pClose.y + 19);

    // 3 Clean Focused Tabs: Nhiệm vụ · Chỉ số · Tiến hóa
    const pTabs = [
      { id: 'quests', lbl: 'Nhiệm vụ' },
      { id: 'stats',  lbl: 'Chỉ số' },
      { id: 'dex',    lbl: 'Tiến hóa' },
    ];
    const tGap = 8, tY = ry + hh + 10, tH = 30;
    const tW = Math.floor((rw - 20 - tGap * 2) / 3);
    pTabs.forEach((tb, idx) => {
      const tx = rx + 10 + idx * (tW + tGap);
      const active = activeTab === tb.id;
      const hov = hoveredHotspotId === 'ptab_' + tb.id;
      drawPixelCardBox(tx, tY, tW, tH, active ? '#0284c7' : (hov ? '#ffffff' : '#efe6d1'), '#2b221a', active ? 'rgba(255,255,255,0.28)' : '#fffdf7', 'rgba(43,34,26,0.16)', active ? 1 : 2);
      ctx.fillStyle = active ? '#ffffff' : '#2b221a'; ctx.font = `800 14px ${SANS}`;
      ctx.fillText(tb.lbl, tx + Math.round((tW - ctx.measureText(tb.lbl).width) / 2), tY + 20);
      touchHotspots.push({ id: 'ptab_' + tb.id, x: tx, y: tY, w: tW, h: tH, action: () => { sfx('click'); screen = tb.id; } });
    });

    const cY = tY + tH + 10;
    if (activeTab === 'quests') {
      // Combined Hourly + Daily Quest Checklist (Tap Water row directly to claim!)
      const rows = [
        { id: 'q_water',   lbl: 'Uống nước', cur: hq.water.cur,   goal: hq.water.goal,   rew: '+10X', col: '#0ea5e9', done: hq.water.done,   tap: () => { sfx('win'); spawnParticles(petX, 256, 'bubble', 10); runBackend('water'); } },
        { id: 'q_stretch', lbl: 'Thư giãn',  cur: hq.stretch.cur, goal: hq.stretch.goal, rew: '+10X', col: '#14b8a6', done: hq.stretch.done },
        { id: 'q_focus',   lbl: 'Focus',     cur: hq.focus.cur,   goal: hq.focus.goal,   rew: '+15X', col: '#f59e0b', done: hq.focus.done,   tap: () => { sfx('click'); screen = 'task'; } },
        { id: 'q_feed',    lbl: 'Cho ăn',    cur: q.feed.cur,     goal: q.feed.goal,     rew: '+15X', col: '#ef7255', done: q.feed.done,     tap: () => { sfx('click'); screen = 'feed_menu'; } },
        { id: 'q_play',    lbl: 'Trò chơi',  cur: q.play.cur,     goal: q.play.goal,     rew: '+15X', col: '#8b5cf6', done: q.play.done,     tap: () => { sfx('click'); screen = 'game_menu'; } },
        { id: 'q_pet',     lbl: 'Vuốt ve',   cur: q.pet.cur,      goal: q.pet.goal,      rew: '+10X', col: '#ec4899', done: q.pet.done },
      ];
      rows.forEach((r, idx) => {
        const ry2 = cY + idx * 42;
        const clickable = Boolean(r.tap && !r.done);
        if (clickable) touchHotspots.push({ id: r.id, x: rx + 10, y: ry2, w: rw - 20, h: 36, action: r.tap });
        const hov = clickable && hoveredHotspotId === r.id;
        drawPixelCardBox(rx + 10, ry2, rw - 20, 36, r.done ? '#dcfce7' : (hov ? '#ffffff' : '#fffdf7'), hov ? '#0284c7' : '#2b221a', null, 'rgba(43,34,26,0.12)', 2);

        ctx.fillStyle = r.done ? '#166534' : '#2b221a'; ctx.font = `800 13px ${SANS}`;
        ctx.fillText(r.lbl, rx + 20, ry2 + 22);

        // Pixel Progress Bar
        const bx = rx + 114, bw = 184, bh = 14;
        px(bx, ry2 + 11, bw, bh, '#2b221a');
        px(bx + 2, ry2 + 13, bw - 4, bh - 4, '#ede4d0');
        const pct = Math.max(0, Math.min(1, r.cur / Math.max(1, r.goal)));
        px(bx + 2, ry2 + 13, Math.round((bw - 4) * pct), bh - 4, r.done ? '#16a34a' : r.col);

        // Right Reward / Claim Pill
        const pLbl = r.done ? '✓' : (r.id === 'q_water' ? 'NHẬN +10X' : r.rew);
        ctx.font = `900 11px ${SANS}`;
        const pw = Math.max(44, Math.ceil(ctx.measureText(pLbl).width) + 12);
        const pxR = rx + rw - 18 - pw;
        px(pxR, ry2 + 8, pw, 20, '#2b221a');
        px(pxR + 2, ry2 + 10, pw - 4, 16, r.done ? '#16a34a' : (r.id === 'q_water' ? '#0ea5e9' : '#f59e0b'));
        ctx.fillStyle = '#ffffff';
        ctx.fillText(pLbl, pxR + Math.round((pw - ctx.measureText(pLbl).width) / 2), ry2 + 22);
      });
    } else if (activeTab === 'stats') {
      // Visual 4-Bar Vitals + 2-Bar System Monitor
      const vitals = [
        { lbl: 'No bụng',    val: S.pet.hunger || 0, col: '#f97316' },
        { lbl: 'Vui vẻ',     val: S.pet.mood || 0,   col: '#22c55e' },
        { lbl: 'Năng lượng', val: S.pet.energy || 0, col: '#38bdf8' },
        { lbl: 'Cấp kế tiếp', val: Math.round(xpPct * 100), col: '#8b5cf6' },
      ];
      drawPixelCardBox(rx + 10, cY, rw - 20, 176, '#fffdf7', '#2b221a', '#ffffff', 'rgba(43,34,26,0.14)', 2);
      vitals.forEach((v, idx) => {
        const vy = cY + 14 + idx * 40;
        ctx.fillStyle = '#2b221a'; ctx.font = `800 13px ${SANS}`;
        ctx.fillText(v.lbl, rx + 22, vy + 15);
        const bx = rx + 124, bw = 204, bh = 16;
        px(bx, vy + 3, bw, bh, '#2b221a');
        px(bx + 2, vy + 5, bw - 4, bh - 4, '#ede4d0');
        px(bx + 2, vy + 5, Math.round((bw - 4) * Math.max(0, Math.min(1, v.val / 100))), bh - 4, v.col);
        ctx.fillStyle = '#5c4b3b'; ctx.font = `900 13px ${SANS}`;
        ctx.fillText(`${v.val}%`, bx + bw + 10, vy + 15);
      });

      // System Mini Monitor (CPU & RAM)
      const sy = cY + 188;
      drawPixelCardBox(rx + 10, sy, rw - 20, 62, '#efe6d1', '#2b221a', '#fffdf7', 'rgba(43,34,26,0.14)', 2);
      const sysItems = [
        { lbl: 'CPU', val: S.system.cpu || 0, col: '#0284c7', x: rx + 22 },
        { lbl: 'RAM', val: S.system.ram || 0, col: '#7c3aed', x: rx + 212 },
      ];
      sysItems.forEach((si) => {
        ctx.fillStyle = '#2b221a'; ctx.font = `900 12px ${SANS}`;
        ctx.fillText(`${si.lbl} ${si.val}%`, si.x, sy + 22);
        px(si.x, sy + 30, 166, 14, '#2b221a');
        px(si.x + 2, sy + 32, 162, 10, '#fffdf7');
        px(si.x + 2, sy + 32, Math.round(162 * Math.max(0, Math.min(1, si.val / 100))), 10, si.col);
      });
    } else {
      // Visual Evolution Collection Grid (Dex Slots — Show, Don't Tell!)
      const unlocked = S.pet.unlocked_forms || [];
      const allDexSlots = [
        { id: 'egg',    name: 'Trứng Mochi', col: '#fde68a' },
        { id: 'kitten', name: 'Mochi Con',   col: '#bae6fd' },
        { id: 'royal',  name: 'Hoàng Gia',   col: '#fef08a' },
        { id: 'owl',    name: 'Cú Đêm',      col: '#c7d2fe' },
        { id: 'hacker', name: 'Hacker',      col: '#a7f3d0' },
        { id: 'grumpy', name: 'Mochi Quạu',  col: '#fecaca' },
      ];
      const cw = 186, ch = 76, gapX = 10, gapY = 10;
      allDexSlots.forEach((sl, idx) => {
        const col = idx % 2, row = Math.floor(idx / 2);
        const bx = rx + 10 + col * (cw + gapX);
        const by = cY + row * (ch + gapY);
        const isOpen = unlocked.includes(sl.id) || unlocked.includes(sl.name) || (S.pet.form === sl.id);
        drawPixelCardBox(bx, by, cw, ch, isOpen ? sl.col : '#e7dfd0', '#2b221a', isOpen ? 'rgba(255,255,255,0.65)' : null, 'rgba(43,34,26,0.14)', 2);
        // Mini pixel star or mystery lock icon
        if (isOpen) {
          drawPixelAppIcon('star', bx + 28, by + 38, 2);
          ctx.fillStyle = '#2b221a'; ctx.font = `900 14px ${SANS}`;
          ctx.fillText(sl.name, bx + 54, by + 34);
          ctx.fillStyle = '#15803d'; ctx.font = `800 11px ${SANS}`;
          ctx.fillText(S.pet.form === sl.id ? '★ HIỆN TẠI' : '✓ ĐÃ MỞ', bx + 54, by + 54);
        } else {
          px(bx + 18, by + 24, 20, 28, '#cbd5e1');
          ctx.fillStyle = '#64748b'; ctx.font = `900 18px ${SANS}`;
          ctx.fillText('?', bx + 23, by + 45);
          ctx.fillStyle = '#78716c'; ctx.font = `800 14px ${SANS}`;
          ctx.fillText('? ? ?', bx + 54, by + 36);
          ctx.fillStyle = '#94a3b8'; ctx.font = `700 11px ${SANS}`;
          ctx.fillText('CHƯA KHÁM PHÁ', bx + 54, by + 54);
        }
      });
    }
    drawInScreenSpeech(now);
    return;
  }
  // --- NINTENDO GBA/TAMAGOTCHI PURE PIXEL-ART TU TIÊN UI, SPRITES & FX ---
  function drawNinBox(x, y, w, h, fill = '#fdf8ec', border = '#2b221a', hi = '#fffdf7', shadow = 'rgba(28,22,17,0.28)') {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    // Stepped pixel drop-shadow
    px(x + 2, y + h, w - 4, 3, shadow);
    px(x + w, y + 4, 2, h - 6, shadow);
    // Stepped pixel chamfered fill (2px corner cut)
    px(x + 2, y, w - 4, h, fill);
    px(x, y + 2, w, h - 4, fill);
    // Top & left crisp pixel inner highlight
    if (hi) {
      px(x + 4, y + 2, w - 8, 2, hi);
      px(x + 2, y + 4, 2, h - 8, hi);
    }
    // Stepped 2px pixel ink border
    px(x + 2, y, w - 4, 2, border);
    px(x + 2, y + h - 2, w - 4, 2, border);
    px(x, y + 2, 2, h - 4, border);
    px(x + w - 2, y + 2, 2, h - 4, border);
    px(x + 2, y + 2, 2, 2, border);
    px(x + w - 4, y + 2, 2, 2, border);
    px(x + 2, y + h - 4, 2, 2, border);
    px(x + w - 4, y + h - 4, 2, 2, border);
  }

  function drawNinBtn(x, y, w, h, fill, border = '#2b221a', hi = 'rgba(255,255,255,0.45)', lip = 'rgba(0,0,0,0.22)', hovered = false) {
    x = Math.round(x); y = Math.round(y) + (hovered ? -2 : 0); w = Math.round(w); h = Math.round(h);
    px(x + 2, y + h, w - 4, hovered ? 4 : 2, 'rgba(22,18,14,0.32)');
    px(x + 2, y, w - 4, h, fill);
    px(x, y + 2, w, h - 4, fill);
    // Pixel bottom bevel & top specular bar
    px(x + 2, y + h - 6, w - 4, 4, lip);
    px(x + 4, y + 2, w - 8, 3, hi);
    // Stepped 2px ink border
    px(x + 2, y, w - 4, 2, border);
    px(x + 2, y + h - 2, w - 4, 2, border);
    px(x, y + 2, 2, h - 4, border);
    px(x + w - 2, y + 2, 2, h - 4, border);
    px(x + 2, y + 2, 2, 2, border);
    px(x + w - 4, y + 2, 2, 2, border);
    px(x + 2, y + h - 4, 2, 2, border);
    px(x + w - 4, y + h - 4, 2, 2, border);
  }

  function drawNinSwitch(x, y, on) {
    x = Math.round(x); y = Math.round(y);
    const w = 36, h = 18;
    px(x + 2, y, w - 4, h, on ? '#16a34a' : '#bfb5a2');
    px(x, y + 2, w, h - 4, on ? '#16a34a' : '#bfb5a2');
    px(x + 2, y, w - 4, 2, '#2b221a');
    px(x + 2, y + h - 2, w - 4, 2, '#2b221a');
    px(x, y + 2, 2, h - 4, '#2b221a');
    px(x + w - 2, y + 2, 2, h - 4, '#2b221a');
    const kx = on ? (x + w - 16) : (x + 2);
    px(kx, y + 2, 14, 14, '#2b221a');
    px(kx + 2, y + 4, 10, 10, '#fffdf7');
    px(kx + 2, y + 4, 10, 3, '#ffffff');
    px(kx + 2, y + 11, 10, 3, '#e7dcc6');
  }

  function drawNinGauge(x, y, w, h, pct, fillCol, hiCol = 'rgba(255,255,255,0.48)') {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    px(x, y, w, h, '#2b221a');
    px(x + 2, y + 2, w - 4, h - 4, '#473c32');
    const innerW = w - 4;
    const segW = 8, gap = 2, step = segW + gap;
    const totalSegs = Math.max(4, Math.floor((innerW + gap) / step));
    const filled = Math.round(Math.max(0, Math.min(1, pct)) * totalSegs);
    const actualSegW = Math.max(4, Math.floor((innerW - gap * (totalSegs - 1)) / totalSegs));
    for (let i = 0; i < totalSegs; i++) {
      const sx = x + 2 + i * (actualSegW + gap);
      if (i < filled) {
        px(sx, y + 2, actualSegW, h - 4, fillCol);
        px(sx, y + 2, actualSegW, Math.max(2, Math.floor((h - 4) * 0.35)), hiCol);
      } else {
        px(sx, y + 2, actualSegW, h - 4, 'rgba(255,255,255,0.08)');
      }
    }
  }

  function drawNinStar(cx, cy, r, col = '#fde047') {
    const s = Math.max(2, Math.round(r * 0.45));
    cx = Math.round(cx); cy = Math.round(cy);
    px(cx - s, cy - s * 2, s * 2, s * 4, col);
    px(cx - s * 2, cy - s, s * 4, s * 2, col);
    px(cx - Math.floor(s / 2), cy - Math.floor(s / 2), s, s, '#ffffff');
  }

  // Authentic 9x9 Pixel-Art Sprite Matrix Renderer (Zero smooth vectors!)
  const CULT_SPRITES = {
    linh_thach: {
      pal: { K: '#2b221a', C: '#22d3ee', H: '#cffafe', D: '#0891b2' },
      map: [
        '....K....',
        '...KHK...',
        '..KHHCK..',
        '.KHCCCDK.',
        '.KCCCDDK.',
        '..KCDDK..',
        '..KCDDK..',
        '...KDK...',
        '....K....',
      ]
    },
    linh_thao: {
      pal: { K: '#2b221a', G: '#22c55e', H: '#86efac', D: '#15803d', Y: '#fde047' },
      map: [
        '...KYK...',
        '...KYK...',
        '.KK.K.KK.',
        'KHGK.KGHK',
        'KGGKKKGGK',
        '.KKKDK.K.',
        '...KDK...',
        '...KDK...',
        '...KKK...',
      ]
    },
    truc_co_dan: {
      pal: { K: '#2b221a', B: '#f59e0b', H: '#fef08a', D: '#b45309' },
      map: [
        '..KKKKK..',
        '.KHHBBBK.',
        'KHHBBBBBK',
        'KHBBBBBDK',
        'KBBBBBDDK',
        'KBBBBDDDK',
        '.KDDDDDK.',
        '..KKKKK..',
        '.........',
      ]
    },
    yeu_dan: {
      pal: { K: '#2b221a', R: '#ef4444', H: '#fecaca', D: '#991b1b', Y: '#fde047' },
      map: [
        '..KKKKK..',
        '.KHRRRRK.',
        'KHRRYRRRK',
        'KRRYYYRDK',
        'KRRRYRDDK',
        'KRRRRDDDK',
        '.KDDDDDK.',
        '..KKKKK..',
        '.........',
      ]
    },
    thien_loi_thach: {
      pal: { K: '#2b221a', Y: '#facc15', H: '#ffffff', D: '#ca8a04' },
      map: [
        '....KKK..',
        '...KHYK..',
        '..KHYK...',
        '.KHYYKKK.',
        '.KYYYYYK.',
        '...KKDYK.',
        '..KDYK...',
        '.KDYK....',
        '.KKK.....',
      ]
    },
    phuong_hoang_vu: {
      pal: { K: '#2b221a', O: '#f97316', Y: '#fde047', R: '#dc2626' },
      map: [
        '.....KKK.',
        '....KOYK.',
        '...KOYOK.',
        '..KROOK..',
        '..KROK...',
        '.KROK....',
        '.KDK.....',
        'KDK......',
        'KK.......',
      ]
    },
    tien_ngoc: {
      pal: { K: '#2b221a', G: '#10b981', H: '#a7f3d0', D: '#047857' },
      map: [
        '..KKKKK..',
        '.KHGGGGK.',
        'KHGKKKGGK',
        'KGGK.KGDK',
        'KGGK.KGDK',
        'KGGKKKDDK',
        '.KGDDDDK.',
        '..KKKKK..',
        '.........',
      ]
    },
    hon_don_chau: {
      pal: { K: '#2b221a', P: '#8b5cf6', H: '#ddd6fe', Y: '#fde047', D: '#5b21b6' },
      map: [
        '..KKKKK..',
        '.KHPPPPK.',
        'KHPPPYYYK',
        'KPPYYPPDK',
        'KYYPPPDDK',
        'KPPPDDDDK',
        '.KDDDDDK.',
        '..KKKKK..',
        '.........',
      ]
    },
    ho_tam_phu: {
      pal: { K: '#2b221a', Y: '#fde047', H: '#fef9c3', R: '#dc2626' },
      map: [
        '.KKKKKKK.',
        '.KHHHHHK.',
        '.KYRRRYK.',
        '.KYYRYYK.',
        '.KYRRRYK.',
        '.KYYRYYK.',
        '.KYYYYYK.',
        '.KYYYYYK.',
        '.KKKKKKK.',
      ]
    },
    van_khi_dan: {
      pal: { K: '#2b221a', G: '#22c55e', H: '#bbf7d0', Y: '#fde047' },
      map: [
        '.KK...KK.',
        'KHGK.KHGK',
        'KGGKKKGGK',
        '.KKYYYKK.',
        'KGGYYYGGK',
        'KGGKKKGGK',
        '.KK.K.KK.',
        '....K....',
        '.........',
      ]
    },
    bag: {
      pal: { K: '#2b221a', B: '#d97706', H: '#fbbf24', Y: '#fde047', D: '#92400e' },
      map: [
        '..KKKKK..',
        '...KHK...',
        '..KYYYK..',
        '.KHHBBBK.',
        'KHBBBBBDK',
        'KBBBBBDDK',
        'KBBBBDDDK',
        '.KDDDDDK.',
        '..KKKKK..',
      ]
    },
    bolt: {
      pal: { K: '#2b221a', Y: '#facc15', H: '#ffffff', D: '#ca8a04' },
      map: [
        '....KKK..',
        '...KHYK..',
        '..KHYK...',
        '.KHYYKKK.',
        '.KYYYYYK.',
        '...KKDYK.',
        '..KDYK...',
        '.KDYK....',
        '.KKK.....',
      ]
    },
    scroll: {
      pal: { K: '#2b221a', P: '#fde68a', W: '#fffdf7', B: '#b45309' },
      map: [
        'KKKKKKKKK',
        'KBPWWWPBK',
        'KBPPPPPBT',
        'KBPWWWPBK',
        'KBPPPPPBK',
        'KBPWWWPBK',
        'KBPPPPPBK',
        'KKKKKKKKK',
        '.........',
      ]
    },
    bagua: {
      pal: { K: '#2b221a', W: '#fef3c7', D: '#1f2937' },
      map: [
        '..KKKKK..',
        '.KWWDDDK.',
        'KWWDDDDDK',
        'KWWDWDDDK',
        'KWWWWDDDK',
        'KWWKWDDDK',
        '.KWWWWWK.',
        '..KKKKK..',
        '.........',
      ]
    },
    lotus: {
      pal: { K: '#2b221a', P: '#f472b6', H: '#fbcfe8', Y: '#fde047' },
      map: [
        '....K....',
        '...KHK...',
        '.KKKHPKK.',
        'KHPKHPKPK',
        'KPPKHPPPK',
        '.KPPYPPK.',
        '..KKKKK..',
        '.........',
        '.........',
      ]
    },
  };

  function drawCultIcon(id, cx, cy, s = 1) {
    const sp = CULT_SPRITES[id];
    if (!sp) { drawNinStar(cx, cy, 8 * s, '#facc15'); return; }
    const p = Math.max(2, Math.round(2 * s));
    const ox = Math.round(cx - (9 * p) / 2);
    const oy = Math.round(cy - (9 * p) / 2);
    for (let r = 0; r < sp.map.length; r++) {
      const row = sp.map[r];
      for (let c = 0; c < row.length; c++) {
        const col = sp.pal[row[c]];
        if (col) px(ox + c * p, oy + r * p, p, p, col);
      }
    }
  }

  // Pure Pixel-Art Bagua Halo (4px stepped pixel ring + pixel beads!)
  function drawBaguaFormation(cx, cy, r, col, now, speedMul = 1) {
    cx = Math.round(cx); cy = Math.round(cy);
    const rot = now * 0.00075 * speedMul;
    const pts = 24;
    for (let i = 0; i < pts; i++) {
      const a = rot + (i / pts) * Math.PI * 2;
      const bx = Math.round((cx + Math.cos(a) * r) / 4) * 4;
      const by = Math.round((cy + Math.sin(a) * r) / 4) * 4;
      px(bx - 2, by - 2, 4, 4, i % 3 === 0 ? '#fffbeb' : col);
    }
    // 8 Trigram pixel bars around inner ring
    for (let i = 0; i < 8; i++) {
      const a = rot + (i / 8) * Math.PI * 2;
      const bx = Math.round((cx + Math.cos(a) * (r * 0.78)) / 4) * 4;
      const by = Math.round((cy + Math.sin(a) * (r * 0.78)) / 4) * 4;
      px(bx - 4, by - 2, 8, 4, '#2b221a');
      px(bx - 2, by - 2, 4, 4, col);
    }
    // 4 Orbiting pixel spirit beads
    for (let i = 0; i < 4; i++) {
      const a = -rot * 2.0 + (i * Math.PI) / 2;
      const bx = Math.round((cx + Math.cos(a) * (r + 8)) / 2) * 2;
      const by = Math.round((cy + Math.sin(a) * (r + 8)) / 2) * 2;
      px(bx - 5, by - 5, 10, 10, '#2b221a');
      px(bx - 3, by - 3, 6, 6, i % 2 === 0 ? '#fde047' : col);
      px(bx - 3, by - 3, 2, 2, '#ffffff');
    }
  }

  // Pure Pixel-Art Lotus Pedestal (matching Mochi's 4px retro grid!)
  function drawLotusThrone(cx, cy, col, now) {
    const bob = Math.round(Math.sin(now * 0.004) * 2) * 2;
    cx = Math.round(cx); cy = Math.round(cy) + bob;
    // Stepped pixel ground shadow
    px(cx - 44, cy + 12, 88, 6, 'rgba(43,34,26,0.20)');
    px(cx - 32, cy + 18, 64, 4, 'rgba(43,34,26,0.14)');
    // Outer lotus petals (pixel stepped)
    px(cx - 52, cy - 2, 104, 12, '#2b221a');
    px(cx - 48, cy, 96, 8, col);
    px(cx - 44, cy - 6, 88, 6, '#2b221a');
    px(cx - 40, cy - 4, 80, 8, '#fef3c7');
    // Center golden lotus crown petals
    px(cx - 24, cy - 10, 48, 12, '#2b221a');
    px(cx - 20, cy - 8, 40, 10, '#fde047');
    px(cx - 16, cy - 8, 32, 4, '#fffbeb');
    // Petal divider ticks
    px(cx - 22, cy - 4, 4, 12, '#2b221a');
    px(cx + 18, cy - 4, 4, 12, '#2b221a');
  }

  // Pure Pixel-Art Lightning Bolt (stepped 4px blocks)
  function drawLightningBolt(x1, y1, x2, y2, seed) {
    const segs = 9;
    let lx = x1, ly = y1;
    for (let i = 1; i <= segs; i++) {
      const u = i / segs;
      const nx = Math.round((x1 + (x2 - x1) * u + (i < segs ? Math.sin(seed * 19.7 + i * 7.3) * 26 : 0)) / 4) * 4;
      const ny = Math.round((y1 + (y2 - y1) * u) / 4) * 4;
      const steps = 5;
      for (let s = 0; s <= steps; s++) {
        const bx = Math.round((lx + (nx - lx) * (s / steps)) / 4) * 4;
        const by = Math.round((ly + (ny - ly) * (s / steps)) / 4) * 4;
        px(bx - 6, by - 4, 12, 8, '#2b221a');
        px(bx - 4, by - 2, 8, 6, '#facc15');
        px(bx - 2, by - 2, 4, 4, '#ffffff');
      }
      lx = nx; ly = ny;
    }
  }

  // Pure Pixel-Art Charred Smoke
  function drawCharredOverlay(cx, cy, now) {
    cx = Math.round(cx); cy = Math.round(cy);
    px(cx - 32, cy - 52, 64, 44, 'rgba(30,24,20,0.48)');
    for (let i = 0; i < 4; i++) {
      const t = ((now * 0.0018 + i * 0.25) % 1);
      const sx = Math.round((cx - 24 + i * 16 + Math.sin(now * 0.006 + i) * 6) / 4) * 4;
      const sy = Math.round((cy - 60 - t * 44) / 4) * 4;
      const sz = t > 0.5 ? 12 : 8;
      px(sx, sy, sz, sz, `rgba(120,113,108,${(1 - t) * 0.78})`);
    }
  }

  // Pure Pixel-Art Ascension Pillar
  function drawAscensionBeam(cx, cy, col, now) {
    cx = Math.round(cx); cy = Math.round(cy);
    const blink = Math.floor(now / 120) % 2 === 0;
    px(cx - 52, 0, 104, cy + 28, 'rgba(254,240,138,0.22)');
    px(cx - 32, 0, 64, cy + 28, blink ? 'rgba(254,240,138,0.42)' : 'rgba(255,255,255,0.34)');
    px(cx - 12, 0, 24, cy + 28, 'rgba(255,255,255,0.55)');
    for (let i = 0; i < 6; i++) {
      const t = ((now * 0.002 + i * 0.16) % 1);
      const sx = cx + Math.round(Math.sin(i * 2.1) * 44);
      const sy = Math.round(cy + 16 - t * 220);
      drawNinStar(sx, sy, 6, i % 2 === 0 ? '#fde047' : col);
    }
  }

  // --- NINTENDO GBA PIXEL-ART OVERLAY SCREENS (cult_bag / cultivate / cult_realms) ---
  if (screen === 'cultivate' || screen === 'cult_bag' || screen === 'cult_realms') {
    if (!ensureClientCultivation(S.pet).unlocked) { screen = 'main'; return; }
    const c = ensureClientCultivation(S.pet);
    const info = c.info;

    // Deep Celadon-Jade Pixel Bezel + Stepped Cream Parchment Panel
    px(0, 0, W, H, '#1d4d42');
    // Subtle pixel checkerboard edge accent
    for (let bx = 0; bx < W; bx += 16) px(bx, 0, 8, 6, '#153a31');
    drawNinBox(10, 48, W - 20, H - 58, '#f7efdc', '#2b221a', '#fffdf7', 'rgba(0,0,0,0.30)');

    // Crisp 2px pixel dot-grid texture inside parchment
    for (let gx = 28; gx < W - 20; gx += 20) {
      for (let gy = 68; gy < H - 20; gy += 20) {
        px(gx, gy, 2, 2, 'rgba(139,115,85,0.14)');
      }
    }

    // Top Physical Pixel Folder Tabs
    const navTabs = [
      { id: 'cult_bag', lbl: 'TÚI & HIỆU ỨNG', icon: 'bag', x: 18, w: 184 },
      { id: 'cultivate', lbl: 'ĐỘT PHÁ', icon: 'bolt', x: 208, w: 138 },
      { id: 'cult_realms', lbl: '18 CẢNH GIỚI', icon: 'scroll', x: 352, w: 174 },
    ];
    navTabs.forEach((tb) => {
      const on = screen === tb.id;
      const ty = on ? 10 : 16;
      const th = on ? 42 : 34;
      drawNinBox(tb.x, ty, tb.w, th, on ? '#f7efdc' : '#2d6a5c', '#2b221a', on ? '#fffdf7' : 'rgba(255,255,255,0.2)', 'rgba(0,0,0,0.18)');
      if (on) px(tb.x + 2, 46, tb.w - 4, 8, '#f7efdc');
      drawCultIcon(tb.icon, tb.x + 22, ty + 20, 1);
      ctx.fillStyle = on ? '#2b221a' : '#e6f4f1';
      ctx.font = `800 13px ${SANS}`;
      ctx.fillText(tb.lbl, tb.x + 38, ty + 24);
      touchHotspots.push({ id: 'tab_' + tb.id, x: tb.x, y: ty, w: tb.w, h: th, action: () => { sfx('click'); screen = tb.id; lastLcdDraw = 0; } });
    });

    // Chunky Pixel Vermilion Close Button
    drawNinBtn(W - 56, 10, 44, 34, '#e1493e', '#2b221a', 'rgba(255,255,255,0.42)', 'rgba(0,0,0,0.22)', hoveredHotspotId === 'cult_close');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 18px ${SANS}`;
    ctx.fillText('✕', W - 41, 33);
    touchHotspots.push({ id: 'cult_close', x: W - 56, y: 10, w: 44, h: 34, action: () => { sfx('click'); screen = 'main'; lastLcdDraw = 0; } });

    // === TAB 3: 18 CẢNH GIỚI (Pixel Medal Grid) ===
    if (screen === 'cult_realms') {
      const perPage = 6;
      const totalPages = Math.ceil(CULT_REALMS_UI.length / perPage);
      const slice = CULT_REALMS_UI.slice(cultRealmPage * perPage, (cultRealmPage + 1) * perPage);
      ctx.fillStyle = '#5c4b3b'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText('18 ĐẠI CẢNH GIỚI · 180 TẦNG TU LUYỆN', 28, 74);
      ctx.fillStyle = '#1f7a63'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText(`TRANG ${cultRealmPage + 1} / ${totalPages}`, W - 118, 74);

      slice.forEach((r, idx) => {
        const gIdx = cultRealmPage * perPage + idx;
        const colIdx = idx % 2;
        const rowIdx = Math.floor(idx / 2);
        const cx = 24 + colIdx * 298;
        const cy = 88 + rowIdx * 90;
        const isCur = c.unlocked && info.realm_idx === gIdx;
        const isDone = c.unlocked && info.realm_idx > gIdx;
        drawNinBox(cx, cy, 288, 78, isCur ? '#fff7d6' : '#fffdf7', isCur ? '#d97706' : '#2b221a');
        // Pixel color ribbon
        px(cx + 8, cy + 10, 12, 58, '#2b221a');
        px(cx + 10, cy + 12, 8, 54, r.col);
        ctx.fillStyle = '#8b7355'; ctx.font = `800 11px ${SANS}`;
        ctx.fillText(`CẢNH ${String(gIdx + 1).padStart(2, '0')} · LV ${50 + gIdx * 10}–${59 + gIdx * 10}`, cx + 28, cy + 28);
        ctx.fillStyle = '#2b221a'; ctx.font = `800 17px ${SANS}`;
        ctx.fillText(r.name, cx + 28, cy + 52);
        // Pixel status stamp
        const stCol = isCur ? '#f59e0b' : (isDone ? '#16a34a' : '#d6cbb8');
        const stTxt = isCur ? `TẦNG ${info.sub_layer}` : (isDone ? 'ĐÃ QUA' : 'CHƯA MỞ');
        px(cx + 194, cy + 26, 82, 24, '#2b221a');
        px(cx + 196, cy + 28, 78, 20, stCol);
        ctx.fillStyle = (isCur || isDone) ? '#ffffff' : '#5c4b3b';
        ctx.font = `800 11px ${SANS}`;
        ctx.fillText(stTxt, cx + 235 - ctx.measureText(stTxt).width / 2, cy + 42);
      });

      drawNinBtn(24, H - 56, 138, 36, '#e7dcc6', '#2b221a', '#fffdf7', 'rgba(0,0,0,0.14)', hoveredHotspotId === 'rlm_prev');
      ctx.fillStyle = '#2b221a'; ctx.font = `800 13px ${SANS}`; ctx.fillText('◀ TRANG TRƯỚC', 38, H - 33);
      touchHotspots.push({ id: 'rlm_prev', x: 24, y: H - 56, w: 138, h: 36, action: () => { sfx('click'); cultRealmPage = (cultRealmPage - 1 + totalPages) % totalPages; } });

      drawNinBtn(W - 162, H - 56, 138, 36, '#e7dcc6', '#2b221a', '#fffdf7', 'rgba(0,0,0,0.14)', hoveredHotspotId === 'rlm_next');
      ctx.fillStyle = '#2b221a'; ctx.font = `800 13px ${SANS}`; ctx.fillText('TRANG SAU ▶', W - 140, H - 33);
      touchHotspots.push({ id: 'rlm_next', x: W - 162, y: H - 56, w: 138, h: 36, action: () => { sfx('click'); cultRealmPage = (cultRealmPage + 1) % totalPages; } });
      drawInScreenSpeech(now);
      return;
    }

    // === TAB 1: TÚI LINH VẬT, PHÙ & BẬT/TẮT HIỆU ỨNG ===
    if (screen === 'cult_bag') {
      const fxItems = [
        { k: 'bagua', lbl: 'Bát Quái', icon: 'bagua' },
        { k: 'lotus', lbl: 'Đài Sen', icon: 'lotus' },
        { k: 'particles', lbl: 'Linh Khí', icon: 'spark' },
      ];
      const fw = 192;
      fxItems.forEach((fx, idx) => {
        const bx = 24 + idx * (fw + 8);
        const on = !!cultFx[fx.k];
        drawNinBox(bx, 60, fw, 42, on ? '#e9f9f0' : '#efe7d6', '#2b221a');
        drawCultIcon(fx.icon, bx + 22, 81, 1);
        ctx.fillStyle = '#2b221a'; ctx.font = `800 14px ${SANS}`;
        ctx.fillText(fx.lbl, bx + 40, 86);
        drawNinSwitch(bx + fw - 46, 72, on);
        touchHotspots.push({ id: 'fx_' + fx.k, x: bx, y: 60, w: fw, h: 42, action: () => toggleCultFx(fx.k) });
      });

      const talCnt = c.bag.ho_tam_phu || 0;
      const luckCnt = c.bag.van_khi_dan || 0;
      drawNinBox(24, 110, 292, 46, c.use_talisman ? '#fef9c3' : '#fffdf7', '#2b221a');
      drawCultIcon('ho_tam_phu', 46, 133, 1);
      ctx.fillStyle = '#2b221a'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText(`Hộ Tâm Phù (x${talCnt})`, 66, 129);
      ctx.fillStyle = '#6b5b49'; ctx.font = `700 11px ${SANS}`;
      ctx.fillText('+15% tỷ lệ & giảm tụt Tu Vi', 66, 145);
      drawNinSwitch(270, 124, !!c.use_talisman);
      touchHotspots.push({ id: 'tog_tal', x: 24, y: 110, w: 292, h: 46, action: () => { sfx('click'); runBackend('cultivate_toggle talisman'); } });

      drawNinBox(324, 110, 292, 46, c.use_luck_pill ? '#dcfce7' : '#fffdf7', '#2b221a');
      drawCultIcon('van_khi_dan', 346, 133, 1);
      ctx.fillStyle = '#2b221a'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText(`Vận Khí Đan (x${luckCnt})`, 366, 129);
      ctx.fillStyle = '#6b5b49'; ctx.font = `700 11px ${SANS}`;
      ctx.fillText('+20% tỷ lệ đột phá kế tiếp', 366, 145);
      drawNinSwitch(570, 124, !!c.use_luck_pill);
      touchHotspots.push({ id: 'tog_luck', x: 324, y: 110, w: 292, h: 46, action: () => { sfx('click'); runBackend('cultivate_toggle luck_pill'); } });

      const per = 4;
      const tPages = Math.ceil(CULT_ITEMS_UI.length / per);
      if (cultBagPage >= tPages) cultBagPage = 0;
      const slice = CULT_ITEMS_UI.slice(cultBagPage * per, (cultBagPage + 1) * per);
      ctx.fillStyle = '#5c4b3b'; ctx.font = `800 12px ${SANS}`;
      ctx.fillText('TIÊN BẢO CÁC · TÚI LINH VẬT', 26, 174);
      ctx.fillStyle = '#b45309'; ctx.font = `800 13px ${SANS}`;
      const coinLbl = `XU HIỆN CÓ: ${S.pet.coins}`;
      ctx.fillText(coinLbl, W - 26 - ctx.measureText(coinLbl).width, 174);

      slice.forEach((it, idx) => {
        const colI = idx % 2;
        const rowI = Math.floor(idx / 2);
        const ix = 24 + colI * 300;
        const iy = 184 + rowI * 90;
        const owned = c.bag[it.id] || 0;
        const canBuy = S.pet.coins >= it.price;
        drawNinBox(ix, iy, 292, 80, '#fffdf7', '#2b221a');
        // Pixel item slot box
        px(ix + 10, iy + 14, 50, 50, '#2b221a');
        px(ix + 12, iy + 16, 46, 46, '#f3ead7');
        px(ix + 12, iy + 16, 46, 4, '#e5d8bd');
        drawCultIcon(it.id, ix + 35, iy + 39, 1.5);
        ctx.fillStyle = '#2b221a'; ctx.font = `800 15px ${SANS}`;
        ctx.fillText(it.name, ix + 70, iy + 33);
        ctx.fillStyle = owned > 0 ? '#15803d' : '#8b7355';
        ctx.font = `800 12px ${SANS}`;
        ctx.fillText(`Đang có: x${owned}`, ix + 70, iy + 55);
        const bid = 'buy_' + it.id;
        drawNinBtn(ix + 188, iy + 22, 92, 36, canBuy ? '#f5b82e' : '#d6cbb8', '#2b221a', 'rgba(255,255,255,0.5)', 'rgba(0,0,0,0.16)', hoveredHotspotId === bid);
        ctx.fillStyle = canBuy ? '#2b221a' : '#786b5c';
        ctx.font = `800 13px ${SANS}`;
        const pTxt = `${it.price} Xu`;
        ctx.fillText(pTxt, ix + 234 - ctx.measureText(pTxt).width / 2, iy + 45);
        touchHotspots.push({ id: bid, x: ix + 188, y: iy + 22, w: 92, h: 36, action: () => { sfx(canBuy ? 'win' : 'fail'); runBackend(`cultivate_buy ${it.id}`); } });
      });

      drawNinBtn(24, H - 56, 152, 36, '#e7dcc6', '#2b221a', '#fffdf7', 'rgba(0,0,0,0.14)', hoveredHotspotId === 'bag_pg');
      ctx.fillStyle = '#2b221a'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText(`TRANG ${cultBagPage + 1} / ${tPages} ▶`, 44, H - 33);
      touchHotspots.push({ id: 'bag_pg', x: 24, y: H - 56, w: 152, h: 36, action: () => { sfx('click'); cultBagPage = (cultBagPage + 1) % tPages; } });

      drawNinBtn(W - 184, H - 56, 160, 36, '#1f9d76', '#2b221a', 'rgba(255,255,255,0.35)', 'rgba(0,0,0,0.2)', hoveredHotspotId === 'bag_home');
      ctx.fillStyle = '#ffffff'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText('VỀ MÀN HÌNH CHÍNH', W - 168, H - 33);
      touchHotspots.push({ id: 'bag_home', x: W - 184, y: H - 56, w: 160, h: 36, action: () => { sfx('click'); screen = 'main'; } });
      drawInScreenSpeech(now);
      return;
    }

    // === TAB 2: ĐỘT PHÁ / ĐỘ KIẾP ===
    if (!c.unlocked) {
      drawNinBox(34, 72, W - 68, 266, '#fffdf7', '#2b221a');
      drawBaguaFormation(W / 2, 166, 62, '#1f9d76', now, 0.7);
      drawMochi(W / 2, 184, now, false, null);
      ctx.fillStyle = '#2b221a'; ctx.font = `900 18px ${SANS}`;
      const lTitle = `KHAI MỞ TU TIÊN TẠI LV ${CULT_UNLOCK_LV}`;
      ctx.fillText(lTitle, W / 2 - ctx.measureText(lTitle).width / 2, 266);
      drawNinGauge(100, 282, W - 200, 18, Math.min(1, S.pet.level / CULT_UNLOCK_LV), '#1f9d76');
      ctx.fillStyle = '#6b5b49'; ctx.font = `700 13px ${SANS}`;
      const lSub = `Hiện tại: LV ${S.pet.level} / ${CULT_UNLOCK_LV}`;
      ctx.fillText(lSub, W / 2 - ctx.measureText(lSub).width / 2, 322);

      drawNinBtn(56, 354, 244, 46, '#e7dcc6', '#2b221a', '#fffdf7', 'rgba(0,0,0,0.14)', hoveredHotspotId === 'lk_rlm');
      ctx.fillStyle = '#2b221a'; ctx.font = `800 14px ${SANS}`; ctx.fillText('XEM 18 CẢNH GIỚI', 108, 382);
      touchHotspots.push({ id: 'lk_rlm', x: 56, y: 354, w: 244, h: 46, action: () => { sfx('click'); screen = 'cult_realms'; } });

      drawNinBtn(332, 354, 252, 46, '#f5b82e', '#2b221a', 'rgba(255,255,255,0.5)', 'rgba(0,0,0,0.18)', hoveredHotspotId === 'lk_go');
      ctx.fillStyle = '#2b221a'; ctx.font = `900 14px ${SANS}`; ctx.fillText('KHAI MỞ NGAY (LV 50)', 378, 382);
      touchHotspots.push({ id: 'lk_go', x: 332, y: 354, w: 252, h: 46, action: () => { sfx('win'); runBackend('cultivate_unlock_demo'); } });
      drawInScreenSpeech(now);
      return;
    }

    const tribAge = tribulationFx ? (now - tribulationFx.startAt) : 99999;
    const inTribCharge = tribulationFx && tribAge < 1200;
    const inTribResult = tribulationFx && tribAge >= 1200 && tribAge < 3000;
    if (tribulationFx && tribAge >= 3000) tribulationFx = null;

    ctx.save();
    if (inTribResult && tribulationFx.outcome === 'fail') {
      ctx.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 10);
    }

    // Left Pixel Shrine Stage Card
    drawNinBox(24, 62, 244, 276, '#e8f4ee', '#2b221a', '#ffffff');
    const mx = 146, my = 204;
    if (cultFx.bagua) drawBaguaFormation(mx, my - 22, 60, inTribCharge ? '#f59e0b' : info.col, now, inTribCharge ? 6.0 : 1.0);
    if (cultFx.lotus) drawLotusThrone(mx, my + 12, info.col, now);
    if (cultFx.particles && inTribResult && tribulationFx.outcome === 'ok') drawAscensionBeam(mx, my, info.col, now);
    const floatY = Math.round(Math.sin(now * 0.0045) * 3) * 2;
    drawMochi(mx, my - 8 + floatY, now, inTribResult && tribulationFx.outcome === 'ok', null);
    if ((inTribResult && tribulationFx.outcome === 'fail') || now < charredUntil) drawCharredOverlay(mx, my - 8 + floatY, now);
    if (inTribCharge || (inTribResult && tribulationFx.outcome === 'fail')) {
      px(mx - 68, 76, 136, 20, '#334155');
      px(mx - 52, 70, 104, 12, '#1e293b');
      if (inTribResult && tribulationFx.outcome === 'fail') {
        drawLightningBolt(mx - 8, 92, mx, my - 24, Math.floor(now / 60));
      }
    }
    // Stepped pixel realm banner
    px(38, 300, 216, 26, '#2b221a');
    px(40, 302, 212, 22, '#3b3128');
    ctx.fillStyle = '#fde047'; ctx.font = `800 12px ${SANS}`;
    ctx.fillText(info.full_title.toUpperCase(), 146 - ctx.measureText(info.full_title.toUpperCase()).width / 2, 317);

    // Right Parchment Status Card
    const rx = 280, rw = W - rx - 24;
    drawNinBox(rx, 62, rw, 276, '#fffdf7', '#2b221a');
    ctx.fillStyle = '#1f7a63'; ctx.font = `800 12px ${SANS}`;
    ctx.fillText(`CẤP ${S.pet.level} · THÀNH CÔNG ${c.successes} · THẤT BẠI ${c.fails}`, rx + 16, 86);

    const qiPct = Math.min(1, (c.qi || 0) / Math.max(1, c.qi_max));
    ctx.fillStyle = '#2b221a'; ctx.font = `800 14px ${SANS}`;
    ctx.fillText('Tu Vi (Linh Khí)', rx + 16, 114);
    ctx.fillStyle = '#5c4b3b'; ctx.font = `800 13px ${SANS}`;
    const qStr = `${c.qi} / ${c.qi_max}`;
    ctx.fillText(qStr, rx + rw - 16 - ctx.measureText(qStr).width, 114);
    drawNinGauge(rx + 16, 122, rw - 32, 18, qiPct, qiPct >= 1 ? '#f5b82e' : info.col);

    ctx.fillStyle = '#5c4b3b'; ctx.font = `800 12px ${SANS}`;
    ctx.fillText(info.is_major ? 'LINH VẬT ĐỘ KIẾP ĐẠI CẢNH GIỚI' : 'LINH VẬT ĐỘT PHÁ TẦNG', rx + 16, 162);
    Object.entries(info.req_items).forEach(([k, v], idx) => {
      const it = CULT_ITEM_BY_ID[k];
      const own = c.bag[k] || 0;
      const ok = own >= v;
      const myY = 172 + idx * 32;
      px(rx + 16, myY, rw - 32, 26, ok ? '#16a34a' : '#ef4444');
      px(rx + 18, myY + 2, rw - 36, 22, ok ? '#ecfdf5' : '#fef2f2');
      drawCultIcon(k, rx + 32, myY + 13, 1);
      ctx.fillStyle = '#2b221a'; ctx.font = `700 13px ${SANS}`;
      ctx.fillText(it ? it.name : k, rx + 48, myY + 17);
      ctx.fillStyle = ok ? '#15803d' : '#dc2626'; ctx.font = `800 13px ${SANS}`;
      const cntStr = `${own}/${v} ${ok ? '✓' : '✗'}`;
      ctx.fillText(cntStr, rx + rw - 24 - ctx.measureText(cntStr).width, myY + 17);
    });

    const rateFill = c.effective_rate >= 70 ? '#dcfce7' : (c.effective_rate >= 45 ? '#fef9c3' : '#fee2e2');
    px(rx + 16, 276, rw - 32, 46, '#2b221a');
    px(rx + 18, 278, rw - 36, 42, rateFill);
    ctx.fillStyle = '#5c4b3b'; ctx.font = `800 11px ${SANS}`;
    ctx.fillText('TỶ LỆ ĐỘT PHÁ', rx + 28, 294);
    ctx.fillStyle = '#2b221a'; ctx.font = `900 18px ${SANS}`;
    ctx.fillText(`${c.effective_rate}%`, rx + 28, 315);
    ctx.fillStyle = '#1f7a63'; ctx.font = `800 12px ${SANS}`;
    const rightInfo = c.pity > 0 ? `Đạo Tâm +${c.pity}%` : `Xu: ${S.pet.coins} · Pin: ${S.pet.energy}%`;
    ctx.fillText(rightInfo, rx + rw - 26 - ctx.measureText(rightInfo).width, 306);

    const btnY = H - 68, btnH = 48;
    const b1 = { id: 'c_forage', x: 24, w: 184, fill: '#6366f1', fg: '#ffffff', lbl: 'TẦM BẢO (15 XU)', fn: () => runBackend('cultivate_forage') };
    const b2 = { id: 'c_break', x: 218, w: 224, fill: c.can_break ? '#f5b82e' : '#d6cbb8', fg: c.can_break ? '#2b221a' : '#786b5c', lbl: info.is_major ? `ĐỘ KIẾP (${c.effective_rate}%)` : `ĐỘT PHÁ (${c.effective_rate}%)`, fn: () => runBackend('cultivate_break') };
    const b3 = { id: 'c_med', x: 452, w: 164, fill: '#1f9d76', fg: '#ffffff', lbl: 'THIỀN NHANH', fn: () => runBackend('cultivate_meditate') };
    [b1, b2, b3].forEach((b) => {
      drawNinBtn(b.x, btnY, b.w, btnH, b.fill, '#2b221a', 'rgba(255,255,255,0.42)', 'rgba(0,0,0,0.2)', hoveredHotspotId === b.id);
      ctx.fillStyle = b.fg; ctx.font = `900 14px ${SANS}`;
      ctx.fillText(b.lbl, b.x + (b.w - ctx.measureText(b.lbl).width) / 2, btnY + 29);
      touchHotspots.push({ id: b.id, x: b.x, y: btnY, w: b.w, h: btnH, action: b.fn });
    });

    ctx.restore();
    drawInScreenSpeech(now);
    return;
  }

  if (screen === 'guess') {
    px(28, 60, 276, 42, 'rgba(11,18,28,0.86)');
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 20px monospace';
    ctx.fillText(`VÒNG ${gRound + 1}/5 · THẮNG: ${gWins}`, 44, 88);
    drawMochi(320, GROUND_Y - 24, now, Boolean(gActual));
    if (gActual) {
      ctx.fillStyle = '#f43f5e'; ctx.font = 'bold 52px monospace';
      ctx.fillText(gActual === 'L' ? '<<<' : '>>>', gActual === 'L' ? 72 : 464, 268);
      if (now > gRevealUntil) {
        gActual = null; gRound++;
        if (gRound >= 5) {
          screen = 'happy'; animUntil = now + 1400;
          runBackend(`play guess ${gWins * 10}`);
        }
      }
    } else {
      const btnL = { id: 'gL', x: 76, y: 368, w: 210, h: 46, action: () => makeGuess('L') };
      const btnR = { id: 'gR', x: 354, y: 368, w: 210, h: 46, action: () => makeGuess('R') };
      touchHotspots.push(btnL, btnR);
      px(btnL.x, btnL.y, btnL.w, btnL.h, hoveredHotspotId === 'gL' ? '#f59e0b' : 'rgba(15,23,42,0.88)');
      px(btnR.x, btnR.y, btnR.w, btnR.h, hoveredHotspotId === 'gR' ? '#f59e0b' : 'rgba(15,23,42,0.88)');
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px monospace';
      ctx.fillText('◀ TRÁI', btnL.x + 64, btnL.y + 30);
      ctx.fillText('PHẢI ▶', btnR.x + 64, btnR.y + 30);
    }
    return;
  }
  if (screen === 'dino') {
    px(0, GROUND_Y + 28, W, H - GROUND_Y, '#eab308');
    px(0, GROUND_Y + 28, W, 6, '#fef08a');
    px(28, 60, 192, 42, 'rgba(11,18,28,0.86)');
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px monospace';
    ctx.fillText(`SCORE: ${dinoScore}`, 44, 88);
    drawMochi(136, GROUND_Y - 24 - dinoY, now, false);
    for (const cx of cacti) {
      px(cx, GROUND_Y - 44, 24, 72, '#15803d');
      px(cx - 12, GROUND_Y - 24, 12, 16, '#16a34a');
      px(cx + 24, GROUND_Y - 28, 12, 16, '#16a34a');
    }
    return;
  }
  if (screen === 'catch') {
    const rem = Math.max(0, Math.ceil((catchEndAt - now) / 1000));
    px(28, 60, W - 56, 42, 'rgba(11,18,28,0.86)');
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 20px monospace';
    ctx.fillText(`HỨNG SAO: ${catchScore}`, 44, 88);
    ctx.fillText(`${rem}s`, W - 92, 88);
    drawMochi(catchX, GROUND_Y - 20, now, true);
    for (const d of catchDrops) {
      px(d.x - 12, d.y - 12, 24, 24, d.bad ? '#ef4444' : '#facc15');
      px(d.x - 6, d.y - 6, 12, 12, d.bad ? '#fca5a5' : '#fef9c3');
    }
    return;
  }
  if (screen === 'pop') {
    const rem = Math.max(0, Math.ceil((popEndAt - now) / 1000));
    px(28, 60, W - 56, 42, 'rgba(11,18,28,0.86)');
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 20px monospace';
    ctx.fillText(`BẤM SAO: ${popScore}`, 44, 88);
    ctx.fillText(`${rem}s`, W - 92, 88);
    for (const st of popStars) {
      px(st.x - 22, st.y - 22, 44, 44, '#facc15');
      px(st.x - 12, st.y - 12, 24, 24, '#fef08a');
      px(st.x - 4, st.y - 4, 8, 8, '#ffffff');
    }
    return;
  }
  if (screen === 'snake') {
    // Retro Nokia / GameBoy LCD Snake Arena
    px(0, 44, W, H - 44, '#0f172a');
    // Top HUD bar
    px(24, 52, W - 48, 42, '#14532d');
    px(24, 92, W - 48, 3, '#22c55e');
    ctx.fillStyle = '#dcfce7'; ctx.font = `900 18px ${SANS}`;
    ctx.fillText(`RẮN SĂN MỒI`, 38, 79);
    ctx.fillStyle = '#fde047'; ctx.font = `900 20px monospace`;
    ctx.fillText(`ĐIỂM: ${snakeScore}`, 226, 79);
    ctx.fillStyle = '#86efac'; ctx.font = `800 16px monospace`;
    ctx.fillText(`★${S.pet.best_snake || 0}`, W - 156, 78);
    const exitBtn = { id: 'snake_exit', x: W - 70, y: 58, w: 36, h: 28, action: () => { saveCurrentGameState('snake'); snakeRun = false; screen = 'game_menu'; sfx('click'); updateHud(); } };
    touchHotspots.push(exitBtn);
    px(exitBtn.x, exitBtn.y, exitBtn.w, exitBtn.h, hoveredHotspotId === exitBtn.id ? '#ef4444' : '#052e16');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 18px ${SANS}`; ctx.fillText('✕', exitBtn.x + 10, exitBtn.y + 20);

    // Playfield border + subtle retro LCD grid
    const bw = SNAKE_COLS * SNAKE_CELL, bh = SNAKE_ROWS * SNAKE_CELL;
    px(SNAKE_OX - 4, SNAKE_OY - 4, bw + 8, bh + 8, '#22c55e');
    px(SNAKE_OX, SNAKE_OY, bw, bh, '#052e16');
    for (let r = 0; r < SNAKE_ROWS; r++) {
      for (let c = 0; c < SNAKE_COLS; c++) {
        if ((r + c) % 2 === 0) px(SNAKE_OX + c * SNAKE_CELL, SNAKE_OY + r * SNAKE_CELL, SNAKE_CELL, SNAKE_CELL, '#06381c');
      }
    }

    // Pulsing pixel apple
    const pulse = Math.sin(now * 0.012) > 0 ? 1 : 0;
    const fx = SNAKE_OX + snakeFood.x * SNAKE_CELL, fy = SNAKE_OY + snakeFood.y * SNAKE_CELL;
    px(fx + 2 - pulse, fy + 4 - pulse, SNAKE_CELL - 4 + pulse * 2, SNAKE_CELL - 6 + pulse * 2, '#ef4444');
    px(fx + 5, fy + 6, 5, 5, '#fca5a5');
    px(fx + 10, fy + 1, 5, 4, '#4ade80');

    // Pixel snake body & head
    for (let i = snakeBody.length - 1; i >= 0; i--) {
      const seg = snakeBody[i];
      const sx = SNAKE_OX + seg.x * SNAKE_CELL, sy = SNAKE_OY + seg.y * SNAKE_CELL;
      const isHead = (i === 0);
      px(sx + 1, sy + 1, SNAKE_CELL - 2, SNAKE_CELL - 2, isHead ? '#4ade80' : (i % 2 === 0 ? '#22c55e' : '#16a34a'));
      px(sx + 3, sy + 3, SNAKE_CELL - 10, 4, isHead ? '#bbf7d0' : '#86efac');
      if (isHead) {
        // Directional cute eyes
        if (snakeDir.x === 1) { px(sx + 14, sy + 5, 4, 4, '#052e16'); px(sx + 14, sy + 13, 4, 4, '#052e16'); }
        else if (snakeDir.x === -1) { px(sx + 4, sy + 5, 4, 4, '#052e16'); px(sx + 4, sy + 13, 4, 4, '#052e16'); }
        else if (snakeDir.y === -1) { px(sx + 5, sy + 4, 4, 4, '#052e16'); px(sx + 13, sy + 4, 4, 4, '#052e16'); }
        else { px(sx + 5, sy + 14, 4, 4, '#052e16'); px(sx + 13, sy + 14, 4, 4, '#052e16'); }
      }
    }

    // Translucent touch D-pad in bottom-right corner for effortless mouse/touch play
    const dcx = W - 92, dcy = H - 72, dsz = 30;
    const dpad = [
      { id: 'sn_u', x: dcx - 15, y: dcy - 44, w: dsz, h: dsz, ch: '▲', fn: () => setSnakeDir(0, -1) },
      { id: 'sn_d', x: dcx - 15, y: dcy + 14, w: dsz, h: dsz, ch: '▼', fn: () => setSnakeDir(0, 1) },
      { id: 'sn_l', x: dcx - 44, y: dcy - 15, w: dsz, h: dsz, ch: '◄', fn: () => setSnakeDir(-1, 0) },
      { id: 'sn_r', x: dcx + 14, y: dcy - 15, w: dsz, h: dsz, ch: '►', fn: () => setSnakeDir(1, 0) },
    ];
    for (const b of dpad) {
      touchHotspots.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, action: b.fn });
      const hov = hoveredHotspotId === b.id;
      px(b.x, b.y, b.w, b.h, hov ? 'rgba(74,222,128,0.82)' : 'rgba(15,23,42,0.52)');
      ctx.strokeStyle = hov ? '#fef08a' : 'rgba(134,239,172,0.55)'; ctx.lineWidth = 2;
      ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      ctx.fillStyle = hov ? '#052e16' : '#dcfce7'; ctx.font = `900 14px ${SANS}`;
      ctx.fillText(b.ch, b.x + 8, b.y + 20);
    }
    return;
  }
  if (screen === 'flappy') {
    // Classic Flappy Bird Pixel Sky & Parallax
    px(0, 44, W, 130, '#38bdf8');
    px(0, 174, W, 110, '#7dd3fc');
    px(0, 284, W, 64, '#bae6fd');
    // Drifting pixel clouds
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 190 - flappyScroll * 0.25) % (W + 120) + (W + 120)) % (W + 120) - 60;
      const cy = 98 + (i % 2) * 34;
      px(cx, cy, 68, 20, '#f0f9ff');
      px(cx + 14, cy - 12, 38, 14, '#ffffff');
    }
    // Subtle pixel skyline
    for (let i = 0; i < 9; i++) {
      const bx = ((i * 84 - flappyScroll * 0.4) % (W + 84) + (W + 84)) % (W + 84) - 42;
      const bh = 36 + ((i * 23) % 44);
      px(bx, 348 - bh, 52, bh, '#93c5fd');
      px(bx + 8, 348 - bh + 8, 8, 8, '#e0f2fe');
      px(bx + 28, 348 - bh + 8, 8, 8, '#e0f2fe');
    }

    // Classic Green Flappy Pipes
    const pipeW = 54, groundTop = 348;
    for (const p of flappyPipes) {
      const topH = p.gapY - p.gapH / 2;
      const botY = p.gapY + p.gapH / 2;
      const botH = groundTop - botY;
      // Top pipe
      if (topH > 44) {
        px(p.x - 2, 44, pipeW + 4, topH - 44, '#14532d');
        px(p.x + 2, 44, pipeW - 4, topH - 46, '#22c55e');
        px(p.x + 6, 44, 10, topH - 46, '#86efac');
        px(p.x + pipeW - 12, 44, 8, topH - 46, '#15803d');
        // Flared cap
        px(p.x - 6, topH - 22, pipeW + 12, 22, '#14532d');
        px(p.x - 2, topH - 19, pipeW + 4, 16, '#22c55e');
        px(p.x + 4, topH - 19, 10, 16, '#86efac');
      }
      // Bottom pipe
      if (botH > 0) {
        px(p.x - 2, botY, pipeW + 4, botH, '#14532d');
        px(p.x + 2, botY + 2, pipeW - 4, botH - 2, '#22c55e');
        px(p.x + 6, botY + 2, 10, botH - 2, '#86efac');
        px(p.x + pipeW - 12, botY + 2, 8, botH - 2, '#15803d');
        // Flared cap
        px(p.x - 6, botY, pipeW + 12, 22, '#14532d');
        px(p.x - 2, botY + 3, pipeW + 4, 16, '#22c55e');
        px(p.x + 4, botY + 3, 10, 16, '#86efac');
      }
    }

    // Scrolling Flappy Ground
    px(0, groundTop, W, 4, '#14532d');
    px(0, groundTop + 4, W, 14, '#84cc16');
    for (let gx = -((flappyScroll * 1.0) % 28); gx < W; gx += 28) {
      px(gx, groundTop + 4, 14, 14, '#65a30d');
    }
    px(0, groundTop + 18, W, H - (groundTop + 18), '#d9c28c');
    px(0, groundTop + 18, W, 4, '#b49a63');

    // Mini Flying Mochi (tilts with velocity + flapping wing)
    const birdX = 164;
    const birdY = flappyStarted ? flappyY : (205 + Math.sin(now * 0.008) * 10);
    const tilt = flappyStarted ? Math.max(-0.45, Math.min(0.85, flappyVy * 0.065)) : 0;
    ctx.save();
    ctx.translate(birdX, birdY);
    ctx.rotate(tilt);
    ctx.scale(0.46, 0.46);
    drawMochi(0, 14, now, true);
    // Cute flapping pixel wing
    const wingDy = Math.sin(now * (flappyStarted ? 0.032 : 0.015)) * 10;
    px(-64, -14 + wingDy, 34, 18, '#1e293b');
    px(-60, -10 + wingDy, 26, 10, '#ffffff');
    ctx.restore();

    // Top Score HUD + Exit
    px(24, 52, W - 48, 40, 'rgba(15, 23, 42, 0.72)');
    ctx.fillStyle = '#fef08a'; ctx.font = `900 22px monospace`;
    ctx.fillText(`FLAPPY MOCHI`, 38, 79);
    ctx.fillStyle = '#ffffff'; ctx.font = `900 26px monospace`;
    ctx.fillText(`${flappyScore}`, W / 2 - 8, 81);
    ctx.fillStyle = '#fde047'; ctx.font = `800 16px monospace`;
    ctx.fillText(`★${S.pet.best_flappy || 0}`, W - 156, 78);
    const fExit = { id: 'flappy_exit', x: W - 70, y: 58, w: 36, h: 28, action: () => { flappyRun = false; screen = 'game_menu'; sfx('click'); updateHud(); } };
    touchHotspots.push(fExit);
    px(fExit.x, fExit.y, fExit.w, fExit.h, hoveredHotspotId === fExit.id ? '#ef4444' : 'rgba(15,23,42,0.85)');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 18px ${SANS}`; ctx.fillText('✕', fExit.x + 10, fExit.y + 20);

    // Fair start prompt before first flap
    if (!flappyStarted) {
      px(138, 258, W - 276, 44, 'rgba(15, 23, 42, 0.86)');
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3;
      ctx.strokeRect(139.5, 259.5, W - 279, 41);
      ctx.fillStyle = '#fef08a'; ctx.font = `900 16px ${SANS}`;
      ctx.fillText('CHẠM MÀN HÌNH / SPACE ĐỂ BAY!', 172, 286);
    }
    return;
  }
  if (screen === 'g2048') {
    // Ultra-lightweight Pixel 2048
    px(0, 44, W, H - 44, '#faf5eb');
    const ox = 36, oy = 68, cell = 68, gap = 6;
    const boardSize = cell * 4 + gap * 5;
    px(ox, oy, boardSize, boardSize, '#bbada0');
    const tileStyles = {
      0:    ['#cdc1b4', '#776e65'],
      2:    ['#eee4da', '#776e65'],
      4:    ['#ede0c8', '#776e65'],
      8:    ['#f2b179', '#ffffff'],
      16:   ['#f59563', '#ffffff'],
      32:   ['#f67c5f', '#ffffff'],
      64:   ['#f65e3b', '#ffffff'],
      128:  ['#edcf72', '#ffffff'],
      256:  ['#edcc61', '#ffffff'],
      512:  ['#edc850', '#ffffff'],
      1024: ['#edc53f', '#ffffff'],
      2048: ['#edc22e', '#ffffff'],
    };
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const v = g2048Grid[r * 4 + c] || 0;
        const tx = ox + gap + c * (cell + gap);
        const ty = oy + gap + r * (cell + gap);
        const [bg, fg] = tileStyles[v] || ['#3c3a32', '#ffffff'];
        px(tx, ty, cell, cell, bg);
        if (v > 0) {
          px(tx, ty, cell, 3, 'rgba(255,255,255,0.28)');
          ctx.fillStyle = fg;
          const fsz = v >= 1024 ? 22 : (v >= 128 ? 26 : 30);
          ctx.font = `900 ${fsz}px ${SANS}`;
          const s = String(v);
          ctx.fillText(s, tx + Math.round((cell - ctx.measureText(s).width) / 2), ty + Math.round(cell * 0.64));
        }
      }
    }

    // Right-side HUD + D-pad (zero board overlap)
    const rx = 356, rw = W - rx - 24;
    ctx.fillStyle = '#776e65'; ctx.font = `900 28px ${SANS}`;
    ctx.fillText('2048', rx, 94);

    const restartBtn = { id: 'g2048_rst', x: W - 114, y: 68, w: 40, h: 32, action: () => { init2048(); sfx('click'); } };
    const exitBtn    = { id: 'g2048_ext', x: W - 66,  y: 68, w: 40, h: 32, action: () => { saveCurrentGameState('g2048'); screen = 'game_menu'; lcdDirty = true; sfx('click'); updateHud(); } };
    touchHotspots.push(restartBtn, exitBtn);
    for (const [b, ch, bg] of [[restartBtn, '↻', '#f59e0b'], [exitBtn, '✕', '#64748b']]) {
      const hov = hoveredHotspotId === b.id;
      px(b.x, b.y, b.w, b.h, hov ? '#1e293b' : bg);
      ctx.fillStyle = '#ffffff'; ctx.font = `900 18px ${SANS}`;
      ctx.fillText(ch, b.x + 12, b.y + 22);
    }

    // Score & Best boxes
    px(rx, 110, 122, 52, '#bbada0');
    ctx.fillStyle = '#eee4da'; ctx.font = `800 12px ${SANS}`; ctx.fillText('ĐIỂM', rx + 10, 126);
    ctx.fillStyle = '#ffffff'; ctx.font = `900 22px monospace`; ctx.fillText(String(g2048Score), rx + 10, 152);

    px(rx + 132, 110, 126, 52, '#bbada0');
    ctx.fillStyle = '#fde68a'; ctx.font = `800 12px ${SANS}`; ctx.fillText('KỶ LỤC ★', rx + 142, 126);
    ctx.fillStyle = '#ffffff'; ctx.font = `900 22px monospace`; ctx.fillText(String(S.pet.best_2048 || 0), rx + 142, 152);

    // Comfortable Pixel D-pad
    const dcx = rx + 128, dcy = 258, bsz = 52;
    const dpad = [
      { id: 'g2_u', x: dcx - 26, y: dcy - 78, w: bsz, h: bsz, ch: '▲', fn: () => move2048('up') },
      { id: 'g2_d', x: dcx - 26, y: dcy + 26, w: bsz, h: bsz, ch: '▼', fn: () => move2048('down') },
      { id: 'g2_l', x: dcx - 82, y: dcy - 26, w: bsz, h: bsz, ch: '◄', fn: () => move2048('left') },
      { id: 'g2_r', x: dcx + 30, y: dcy - 26, w: bsz, h: bsz, ch: '►', fn: () => move2048('right') },
    ];
    for (const b of dpad) {
      touchHotspots.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, action: b.fn });
      const hov = hoveredHotspotId === b.id;
      px(b.x, b.y + 3, b.w, b.h, '#9a8c7e');
      px(b.x, b.y, b.w, b.h, hov ? '#ea580c' : '#8f7a66');
      ctx.fillStyle = '#ffffff'; ctx.font = `900 22px ${SANS}`;
      ctx.fillText(b.ch, b.x + 15, b.y + 34);
    }

    if (g2048Over) {
      px(ox + 16, oy + 104, boardSize - 32, 92, 'rgba(30, 41, 59, 0.92)');
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3;
      ctx.strokeRect(ox + 17.5, oy + 105.5, boardSize - 35, 89);
      ctx.fillStyle = '#fef08a'; ctx.font = `900 22px ${SANS}`;
      ctx.fillText('HẾT NƯỚC ĐI!', ox + 72, oy + 140);
      const again = { id: 'g2048_again', x: ox + 74, y: oy + 152, w: 150, h: 34, action: () => { init2048(); sfx('click'); } };
      touchHotspots.push(again);
      px(again.x, again.y, again.w, again.h, hoveredHotspotId === again.id ? '#f59e0b' : '#ea580c');
      ctx.fillStyle = '#ffffff'; ctx.font = `900 16px ${SANS}`;
      ctx.fillText('CHƠI LẠI', again.x + 36, again.y + 23);
    }
    return;
  }
  if (screen === 'sudoku') {
    // Clean Sudoku UI/UX (640x388 playable area below 44px HUD)
    const rRect = (x, y, w, h, r, fill, stroke = null, lw = 1) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };

    const curDiff = SUD_DIFF_PRESETS.find(d => d.id === sudDiff) || SUD_DIFF_PRESETS[1];

    // === PRE-GAME SETUP SCREEN: Choose Difficulty (like Minesweeper) ===
    if (sudSetupMode) {
      px(0, 44, W, H - 44, '#f1f5f9');
      // Header bar
      px(0, 44, W, 38, '#ffffff');
      px(0, 81, W, 1, '#e2e8f0');
      ctx.fillStyle = '#1e293b'; ctx.font = `900 17px ${SANS}`;
      ctx.fillText('🧩 SUDOKU', 18, 69);

      // Best record badge in header
      const bestRec = S.pet.best_sudoku || 0;
      const recTxt = `🏆 Kỉ lục: ${bestRec}`;
      ctx.font = `800 12px ${SANS}`;
      const recW = Math.ceil(ctx.measureText(recTxt).width) + 20;
      rRect(W - 48 - recW, 51, recW, 24, 12, '#fef3c7', '#f59e0b', 1);
      ctx.fillStyle = '#b45309';
      ctx.fillText(recTxt, W - 48 - recW + 10, 67);

      const closeBtn = { id: 'sud_setup_close', x: W - 38, y: 50, w: 26, h: 26, action: () => { screen = 'game_menu'; lcdDirty = true; sfx('click'); updateHud(); } };
      touchHotspots.push(closeBtn);
      rRect(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, 13, hoveredHotspotId === closeBtn.id ? '#fee2e2' : '#f1f5f9');
      ctx.fillStyle = hoveredHotspotId === closeBtn.id ? '#dc2626' : '#475569'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText('✕', closeBtn.x + 8, closeBtn.y + 18);

      // Centered Setup Card
      const cx0 = 36, cy0 = 94, cw = W - 72, ch = 318;
      rRect(cx0, cy0, cw, ch, 14, '#ffffff', '#cbd5e1', 1.5);

      ctx.fillStyle = '#64748b'; ctx.font = `800 12px ${SANS}`;
      ctx.fillText('⚡ CHỌN ĐỘ KHÓ', cx0 + 22, cy0 + 28);

      // 5 difficulty cards: Row 1 (3 cards), Row 2 (2 cards centered)
      const cardH = 62, gapX = 12, gapY = 12;
      const row1W = Math.floor((cw - 44 - gapX * 2) / 3);
      const row2W = 240;
      const row2StartX = cx0 + Math.floor((cw - (row2W * 2 + gapX)) / 2);

      SUD_DIFF_PRESETS.forEach((df, idx) => {
        const isRow1 = idx < 3;
        const bx = isRow1 ? (cx0 + 22 + idx * (row1W + gapX)) : (row2StartX + (idx - 3) * (row2W + gapX));
        const by = isRow1 ? (cy0 + 40) : (cy0 + 40 + cardH + gapY);
        const bw = isRow1 ? row1W : row2W;
        const active = (sudDiff === df.id);
        const bid = `sud_dp_${df.id}`;
        touchHotspots.push({ id: bid, x: bx, y: by, w: bw, h: cardH, action: () => { sudDiff = df.id; lcdDirty = true; sfx('click'); } });
        const hov = hoveredHotspotId === bid;
        rRect(bx, by, bw, cardH, 10, active ? df.color : (hov ? '#f1f5f9' : '#f8fafc'), active ? df.color : (hov ? '#94a3b8' : '#e2e8f0'), active ? 2 : 1.5);
        ctx.fillStyle = active ? '#ffffff' : '#1e293b'; ctx.font = `900 15px ${SANS}`;
        ctx.fillText(df.label, bx + 14, by + 23);
        ctx.fillStyle = active ? 'rgba(255,255,255,0.92)' : '#64748b'; ctx.font = `700 11px ${SANS}`;
        ctx.fillText(`${df.clues} ô sẵn · ×${df.mult.toFixed(1)}`, bx + 14, by + 40);
        // Coin reward hint pill
        ctx.font = `800 10px ${SANS}`;
        const cTxt = `🪙 ${df.coinHint}`;
        ctx.fillStyle = active ? '#fef9c3' : '#d97706';
        ctx.fillText(cTxt, bx + 14, by + 55);
      });

      // Summary strip
      const sumY = cy0 + 188;
      rRect(cx0 + 22, sumY, cw - 44, 42, 10, '#eff6ff', '#bfdbfe', 1);
      ctx.fillStyle = '#1e40af'; ctx.font = `800 12px ${SANS}`;
      ctx.fillText(`Đã chọn: ${curDiff.label} (${curDiff.clues} ô sẵn)  ·  Thưởng: ${curDiff.coinHint}`, cx0 + 36, sumY + 18);
      ctx.fillStyle = '#3b82f6'; ctx.font = `600 11px ${SANS}`;
      ctx.fillText('Hoàn thành càng nhanh & ít lỗi → điểm kỉ lục & xu càng cao!', cx0 + 36, sumY + 34);

      // Start button (+ Resume button if an in-progress Sudoku game exists)
      const hasSaved = Boolean(loadSavedGamesMap().sudoku);
      const btnY = cy0 + 248;
      const startBtn = {
        id: 'sud_start',
        x: hasSaved ? (cx0 + 22) : (cx0 + Math.floor((cw - 260) / 2)),
        y: btnY,
        w: hasSaved ? 250 : 260,
        h: 46,
        action: () => {
          sudSetupMode = false;
          initSudoku(sudDiff);
          clearSavedGame('sudoku');
          sfx('click');
        }
      };
      touchHotspots.push(startBtn);
      rRect(startBtn.x, startBtn.y, startBtn.w, startBtn.h, 10, hoveredHotspotId === startBtn.id ? '#1d4ed8' : '#2563eb');
      ctx.fillStyle = '#ffffff'; ctx.font = `900 15px ${SANS}`;
      const stLbl = '▶  BẮT ĐẦU CHƠI';
      ctx.fillText(stLbl, startBtn.x + (startBtn.w - ctx.measureText(stLbl).width) / 2, startBtn.y + 29);

      if (hasSaved) {
        const resBtn = {
          id: 'sud_resume_saved', x: cx0 + cw - 22 - 250, y: btnY, w: 250, h: 46,
          action: () => {
            if (restoreSavedGameState('sudoku')) { sudSetupMode = false; lcdDirty = true; sfx('click'); }
          }
        };
        touchHotspots.push(resBtn);
        rRect(resBtn.x, resBtn.y, resBtn.w, resBtn.h, 10, hoveredHotspotId === resBtn.id ? '#15803d' : '#16a34a');
        ctx.fillStyle = '#ffffff'; ctx.font = `900 15px ${SANS}`;
        const rsLbl = '↻  TIẾP TỤC VÁN CŨ';
        ctx.fillText(rsLbl, resBtn.x + (resBtn.w - ctx.measureText(rsLbl).width) / 2, resBtn.y + 29);
      }
      return;
    }

    // === IN-GAME SUDOKU SCREEN ===
    // Pure crisp white background
    px(0, 44, W, H - 44, '#ffffff');

    // --- TOP HEADER BAR (y = 44..78) ---
    // Difficulty badge pill (click to open difficulty picker)
    const diffLbl = `Độ khó: ${curDiff.label} ▾`;
    ctx.font = `700 12px ${SANS}`;
    const diffW = Math.ceil(ctx.measureText(diffLbl).width) + 20;
    const diffBtn = {
      id: 'sud_open_setup', x: 16, y: 49, w: diffW, h: 26,
      action: () => { saveCurrentGameState('sudoku'); sudSetupMode = true; lcdDirty = true; sfx('click'); }
    };
    touchHotspots.push(diffBtn);
    rRect(diffBtn.x, diffBtn.y, diffBtn.w, diffBtn.h, 13, hoveredHotspotId === diffBtn.id ? '#dbeafe' : '#eff6ff', '#bfdbfe', 1);
    ctx.fillStyle = curDiff.color; ctx.font = `800 12px ${SANS}`;
    ctx.fillText(diffLbl, diffBtn.x + 10, diffBtn.y + 17);

    // Current score + Best Record + Exit button
    ctx.fillStyle = '#64748b'; ctx.font = `600 11px ${SANS}`;
    ctx.fillText('Điểm:', 368, 66);
    ctx.fillStyle = '#1e293b'; ctx.font = `800 15px ${SANS}`;
    ctx.fillText(String(sudScore || 0), 404, 67);

    ctx.fillStyle = '#b45309'; ctx.font = `800 13px ${SANS}`;
    ctx.fillText(`🏆 ${S.pet.best_sudoku || 0}`, 498, 66);

    // Subtle round Exit button
    const sExt = { id: 'sud_ext', x: W - 38, y: 50, w: 24, h: 24, action: () => { saveCurrentGameState('sudoku'); screen = 'game_menu'; lcdDirty = true; sfx('click'); updateHud(); } };
    touchHotspots.push(sExt);
    rRect(sExt.x, sExt.y, sExt.w, sExt.h, 12, hoveredHotspotId === sExt.id ? '#e2e8f0' : '#f1f5f9');
    ctx.fillStyle = '#475569'; ctx.font = `700 13px ${SANS}`;
    ctx.fillText('✕', sExt.x + 7, sExt.y + 17);

    // --- LEFT: 9x9 SUDOKU BOARD (ox = 16, oy = 82, cell = 37, bSize = 333) ---
    const ox = 16, oy = 82, cell = 37, bSize = cell * 9;
    const selVal = sudGrid[sudSel.r * 9 + sudSel.c] || 0;

    // Pre-count correctly placed digits (1-9) to disable completed numbers (9/9)
    const digitCounts = new Array(10).fill(0);
    for (let i = 0; i < 81; i++) {
      const v = sudGrid[i];
      if (v > 0 && v === sudSol[i]) digitCounts[v]++;
    }

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        const v = sudGrid[idx];
        const cx = ox + c * cell, cy = oy + r * cell;
        const isSel = (r === sudSel.r && c === sudSel.c);
        const sameBox = (Math.floor(r / 3) === Math.floor(sudSel.r / 3) && Math.floor(c / 3) === Math.floor(sudSel.c / 3));
        const isPeer = (r === sudSel.r || c === sudSel.c || sameBox);
        const isSameNum = (selVal > 0 && v === selVal && !isSel);
        const isErr = (v > 0 && v !== sudSol[idx]);

        let bg = '#ffffff';
        if (isErr) bg = '#fee2e2';
        else if (isSel) bg = '#bbdefb';
        else if (isSameNum) bg = '#c5d9ed';
        else if (isPeer) bg = '#e8eef5';
        px(cx, cy, cell, cell, bg);

        if (!sudPaused) {
          const cid = `sud_${r}_${c}`;
          touchHotspots.push({ id: cid, x: cx, y: cy, w: cell, h: cell, action: () => { sudSel = { r, c }; lcdDirty = true; sfx('click'); } });
        }

        if (!sudPaused) {
          if (v > 0) {
            ctx.fillStyle = isErr ? '#dc2626' : (sudFixed[idx] ? '#263238' : '#2563eb');
            ctx.font = sudFixed[idx] ? `500 22px ${SANS}` : `600 22px ${SANS}`;
            const s = String(v);
            ctx.fillText(s, cx + (cell - ctx.measureText(s).width) / 2, cy + 26);
          } else if (sudNotes[idx]) {
            ctx.fillStyle = '#64748b';
            ctx.font = `600 10px ${SANS}`;
            for (let n = 1; n <= 9; n++) {
              if (sudNotes[idx] & (1 << n)) {
                const nr = Math.floor((n - 1) / 3), nc = (n - 1) % 3;
                ctx.fillText(String(n), cx + 4 + nc * 11, cy + 11 + nr * 11);
              }
            }
          }
        }
      }
    }

    // Thin cell dividers + crisp 2px 3x3 box dividers + outer border
    for (let i = 1; i < 9; i++) {
      const thick = (i % 3 === 0);
      px(ox + i * cell - (thick ? 1 : 0), oy, thick ? 2 : 1, bSize, thick ? '#1e293b' : '#cbd5e1');
      px(ox, oy + i * cell - (thick ? 1 : 0), bSize, thick ? 2 : 1, thick ? '#1e293b' : '#cbd5e1');
    }
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2;
    ctx.strokeRect(ox, oy, bSize, bSize);

    // Pause veil over board
    if (sudPaused && !sudWon && !sudOver) {
      px(ox + 1, oy + 1, bSize - 2, bSize - 2, 'rgba(255, 255, 255, 0.94)');
      const pBtn = { id: 'sud_resume', x: ox + 94, y: oy + 140, w: 145, h: 46, action: () => { sudPaused = false; sudLastTickAt = performance.now(); lcdDirty = true; sfx('click'); } };
      touchHotspots.push(pBtn);
      rRect(pBtn.x, pBtn.y, pBtn.w, pBtn.h, 10, hoveredHotspotId === pBtn.id ? '#3b5fb8' : '#5575c4');
      ctx.fillStyle = '#ffffff'; ctx.font = `700 15px ${SANS}`;
      ctx.fillText('▶  Tiếp tục', pBtn.x + 32, pBtn.y + 28);
    }

    // --- RIGHT PANEL (rx = 368..622, width = 254px) ---
    const rx = 368, panelW = 254;

    // Row 1: Mistakes (left) + Time & Pause (right)
    ctx.fillStyle = '#94a3b8'; ctx.font = `600 11px ${SANS}`;
    ctx.fillText('Lỗi', rx, 94);
    ctx.fillStyle = sudMistakes > 0 ? '#dc2626' : '#334155'; ctx.font = `700 13px ${SANS}`;
    ctx.fillText(`${sudMistakes}/3`, rx, 111);

    const mins = String(Math.floor((sudElapsedSec || 0) / 60)).padStart(2, '0');
    const secs = String((sudElapsedSec || 0) % 60).padStart(2, '0');
    const timeStr = `${mins}:${secs}`;
    ctx.fillStyle = '#94a3b8'; ctx.font = `600 11px ${SANS}`;
    ctx.fillText('Thời gian', rx + panelW - 84, 94);
    ctx.fillStyle = '#334155'; ctx.font = `700 13px monospace`;
    ctx.fillText(timeStr, rx + panelW - 76, 111);

    const pauseBtn = { id: 'sud_pause', x: rx + panelW - 28, y: 86, w: 28, h: 28, action: () => { if (sudWon || sudOver) return; sudPaused = !sudPaused; sudLastTickAt = performance.now(); lcdDirty = true; sfx('click'); } };
    touchHotspots.push(pauseBtn);
    rRect(pauseBtn.x, pauseBtn.y, 28, 28, 14, hoveredHotspotId === pauseBtn.id ? '#dbeafe' : '#edf1f7');
    ctx.fillStyle = '#475569';
    if (sudPaused) {
      ctx.beginPath();
      ctx.moveTo(pauseBtn.x + 11, pauseBtn.y + 8);
      ctx.lineTo(pauseBtn.x + 20, pauseBtn.y + 14);
      ctx.lineTo(pauseBtn.x + 11, pauseBtn.y + 20);
      ctx.closePath(); ctx.fill();
    } else {
      px(pauseBtn.x + 10, pauseBtn.y + 9, 3, 10, '#475569');
      px(pauseBtn.x + 15, pauseBtn.y + 9, 3, 10, '#475569');
    }

    // Row 2: 2 Clean Pill Action Buttons (Erase · Notes [OFF/ON]) — no Undo/Hint
    const actY = 128, actH = 42, actGap = 10, actW = Math.floor((panelW - actGap) / 2);
    // Erase button
    const eraseBtn = { id: 'sud_erase', x: rx, y: actY, w: actW, h: actH, action: () => setSudokuCell(0) };
    touchHotspots.push(eraseBtn);
    rRect(eraseBtn.x, eraseBtn.y, actW, actH, 10, hoveredHotspotId === eraseBtn.id ? '#e2e8f0' : '#edf1f7');
    {
      const cx0 = eraseBtn.x + 28, cy0 = eraseBtn.y + actH / 2;
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx0 - 7, cy0 + 2); ctx.lineTo(cx0 + 1, cy0 - 6);
      ctx.lineTo(cx0 + 8, cy0 + 1); ctx.lineTo(cx0 + 2, cy0 + 7);
      ctx.lineTo(cx0 - 4, cy0 + 7); ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx0 - 2, cy0 - 2); ctx.lineTo(cx0 + 3, cy0 + 3);
      ctx.moveTo(cx0 + 3, cy0 + 7); ctx.lineTo(cx0 + 9, cy0 + 7);
      ctx.stroke();
      ctx.fillStyle = '#1e293b'; ctx.font = `700 13px ${SANS}`;
      ctx.fillText('Xóa', eraseBtn.x + 48, eraseBtn.y + 26);
    }

    // Notes button
    const notesBtn = { id: 'sud_notes', x: rx + actW + actGap, y: actY, w: actW, h: actH, action: () => { if (sudPaused) return; sudNoteMode = !sudNoteMode; lcdDirty = true; sfx('click'); } };
    touchHotspots.push(notesBtn);
    rRect(notesBtn.x, notesBtn.y, actW, actH, 10, sudNoteMode ? '#dbeafe' : (hoveredHotspotId === notesBtn.id ? '#e2e8f0' : '#edf1f7'), sudNoteMode ? '#2563eb' : null, 1.5);
    {
      const cx0 = notesBtn.x + 22, cy0 = notesBtn.y + actH / 2;
      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx0 - 7, cy0 + 7); ctx.lineTo(cx0 - 5, cy0 + 2);
      ctx.lineTo(cx0 + 3, cy0 - 6); ctx.lineTo(cx0 + 7, cy0 - 2);
      ctx.lineTo(cx0 - 1, cy0 + 6); ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#1e293b'; ctx.font = `700 12px ${SANS}`;
      ctx.fillText('Ghi chú', notesBtn.x + 36, notesBtn.y + 25);
      const bTxt = sudNoteMode ? 'ON' : 'OFF';
      const bW = sudNoteMode ? 24 : 28;
      rRect(notesBtn.x + actW - bW - 6, notesBtn.y + 13, bW, 16, 8, sudNoteMode ? '#2563eb' : '#94a3b8');
      ctx.fillStyle = '#ffffff'; ctx.font = `800 9px ${SANS}`;
      ctx.fillText(bTxt, notesBtn.x + actW - bW - 6 + (sudNoteMode ? 5 : 4), notesBtn.y + 24);
    }

    // Row 3: 3x3 Clean Rounded Number Pad (1-9) — disabled once digit reaches 9/9
    const bw = 80, bh = 54, bgap = 7, padY = 184;
    for (let n = 1; n <= 9; n++) {
      const c = (n - 1) % 3, r = Math.floor((n - 1) / 3);
      const bx = rx + c * (bw + bgap), by = padY + r * (bh + bgap);
      const nid = `sud_num_${n}`;
      const doneDigit = digitCounts[n] >= 9;
      if (!doneDigit) {
        touchHotspots.push({ id: nid, x: bx, y: by, w: bw, h: bh, action: () => setSudokuCell(n) });
      }
      const hov = !doneDigit && (hoveredHotspotId === nid);
      const tileBg = doneDigit ? '#f1f5f9' : (hov ? '#dbeafe' : '#edf1f7');
      rRect(bx, by, bw, bh, 8, tileBg, doneDigit ? '#e2e8f0' : (sudNoteMode ? '#93c5fd' : null), doneDigit ? 1 : 1.5);
      ctx.fillStyle = doneDigit ? '#cbd5e1' : (sudNoteMode ? '#475569' : '#2563eb');
      ctx.font = sudNoteMode ? `600 22px ${SANS}` : `500 28px ${SANS}`;
      const s = String(n);
      ctx.fillText(s, bx + (bw - ctx.measureText(s).width) / 2, by + (sudNoteMode ? 35 : 37));
      if (doneDigit) {
        ctx.fillStyle = '#22c55e'; ctx.font = `800 10px ${SANS}`;
        ctx.fillText('✓', bx + bw - 13, by + bh - 6);
      } else {
        ctx.fillStyle = '#94a3b8'; ctx.font = `600 9px ${SANS}`;
        ctx.fillText(String(9 - digitCounts[n]), bx + bw - 11, by + bh - 6);
      }
    }

    // Row 4: Full-Width Primary Blue "Ván mới" Button
    const newBtn = { id: 'sud_new', x: rx, y: 372, w: panelW, h: 43, action: () => { sudSetupMode = true; saveCurrentGameState('sudoku'); lcdDirty = true; sfx('click'); } };
    touchHotspots.push(newBtn);
    rRect(newBtn.x, newBtn.y, newBtn.w, newBtn.h, 8, hoveredHotspotId === newBtn.id ? '#3b5fb8' : '#5575c4');
    ctx.fillStyle = '#ffffff'; ctx.font = `700 15px ${SANS}`;
    const nbLabel = 'Ván mới / Đổi độ khó';
    ctx.fillText(nbLabel, newBtn.x + (newBtn.w - ctx.measureText(nbLabel).width) / 2, newBtn.y + 27);

    // Win / Game Over Modal Overlay (centered over board)
    if (sudWon || sudOver) {
      px(ox + 1, oy + 1, bSize - 2, bSize - 2, 'rgba(15, 23, 42, 0.74)');
      rRect(ox + 20, oy + 78, bSize - 40, 174, 14, '#ffffff');
      ctx.fillStyle = sudWon ? '#16a34a' : '#dc2626'; ctx.font = `900 19px ${SANS}`;
      const title = sudWon ? `HOÀN THÀNH! +${sudLastReward} XU` : 'ĐÃ SAI 3 LẦN!';
      ctx.fillText(title, ox + (bSize - ctx.measureText(title).width) / 2, oy + 114);
      ctx.fillStyle = '#334155'; ctx.font = `700 13px ${SANS}`;
      const sub = `Điểm: ${sudScore}  •  Thời gian: ${timeStr}`;
      ctx.fillText(sub, ox + (bSize - ctx.measureText(sub).width) / 2, oy + 140);
      ctx.fillStyle = (sudWon && sudNewRecord) ? '#d97706' : '#64748b';
      ctx.font = (sudWon && sudNewRecord) ? `800 13px ${SANS}` : `600 12px ${SANS}`;
      const sub2 = (sudWon && sudNewRecord)
        ? `🏆 KỈ LỤC MỚI! (${curDiff.label})`
        : `Độ khó: ${curDiff.label}  •  Kỉ lục: ${S.pet.best_sudoku || 0}`;
      ctx.fillText(sub2, ox + (bSize - ctx.measureText(sub2).width) / 2, oy + 163);

      const ag = { id: 'sud_again', x: ox + 36, y: oy + 186, w: 124, h: 40, action: () => { initSudoku(sudDiff); clearSavedGame('sudoku'); sfx('click'); } };
      touchHotspots.push(ag);
      rRect(ag.x, ag.y, ag.w, ag.h, 8, hoveredHotspotId === ag.id ? '#1d4ed8' : '#2563eb');
      ctx.fillStyle = '#ffffff'; ctx.font = `700 13px ${SANS}`;
      const agLbl = 'Chơi lại';
      ctx.fillText(agLbl, ag.x + (ag.w - ctx.measureText(agLbl).width) / 2, ag.y + 25);

      const chg = { id: 'sud_chg_diff', x: ox + 172, y: oy + 186, w: 124, h: 40, action: () => { sudSetupMode = true; lcdDirty = true; sfx('click'); } };
      touchHotspots.push(chg);
      rRect(chg.x, chg.y, chg.w, chg.h, 8, hoveredHotspotId === chg.id ? '#e2e8f0' : '#f1f5f9', '#cbd5e1', 1);
      ctx.fillStyle = '#334155'; ctx.font = `700 13px ${SANS}`;
      const chgLbl = 'Đổi độ khó';
      ctx.fillText(chgLbl, chg.x + (chg.w - ctx.measureText(chgLbl).width) / 2, chg.y + 25);
    }
    return;
  }
  if (screen === 'tetris') {
    // Ultra-lightweight Pixel Tetris (10x18)
    px(0, 44, W, H - 44, '#0f172a');
    const cell = 17, ox = 118, oy = 60, bw = TET_W * cell, bh = TET_H * cell;
    // Left NEXT preview box
    px(24, 60, 80, 92, '#1e293b');
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.strokeRect(25, 61, 78, 90);
    ctx.fillStyle = '#94a3b8'; ctx.font = `800 12px ${SANS}`; ctx.fillText('TIẾP', 49, 78);
    const nextSh = TET_SHAPES[tetNext];
    if (nextSh) {
      const ns = 14, nx0 = 64 - (nextSh[0].length * ns) / 2, ny0 = 114 - (nextSh.length * ns) / 2;
      for (let r = 0; r < nextSh.length; r++) for (let c = 0; c < nextSh[r].length; c++) {
        if (nextSh[r][c]) {
          px(nx0 + c * ns, ny0 + r * ns, ns - 1, ns - 1, TET_COLORS[tetNext]);
          px(nx0 + c * ns + 2, ny0 + r * ns + 2, ns - 5, 3, 'rgba(255,255,255,0.35)');
        }
      }
    }

    // Main 10x18 Playfield
    px(ox - 3, oy - 3, bw + 6, bh + 6, '#38bdf8');
    px(ox, oy, bw, bh, '#020617');
    for (let r = 0; r < TET_H; r++) {
      for (let c = 0; c < TET_W; c++) {
        const v = tetBoard[r * TET_W + c];
        if (v) {
          px(ox + c * cell + 1, oy + r * cell + 1, cell - 2, cell - 2, TET_COLORS[v - 1]);
          px(ox + c * cell + 2, oy + r * cell + 2, cell - 4, 3, 'rgba(255,255,255,0.34)');
        } else if ((r + c) % 2 === 0) {
          px(ox + c * cell, oy + r * cell, cell, cell, 'rgba(255,255,255,0.03)');
        }
      }
    }
    // Ghost piece + active piece
    if (tetCur && !tetOver) {
      let gy = tetCur.y;
      while (!tetCollides(tetCur.x, gy + 1, tetCur.mat)) gy++;
      for (let r = 0; r < tetCur.mat.length; r++) {
        for (let c = 0; c < tetCur.mat[r].length; c++) {
          if (!tetCur.mat[r][c]) continue;
          const gx = ox + (tetCur.x + c) * cell, gyy = oy + (gy + r) * cell;
          if (gy + r >= 0) {
            ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.5;
            ctx.strokeRect(gx + 2, gyy + 2, cell - 4, cell - 4);
          }
          const ax = ox + (tetCur.x + c) * cell, ay = oy + (tetCur.y + r) * cell;
          if (tetCur.y + r >= 0) {
            px(ax + 1, ay + 1, cell - 2, cell - 2, TET_COLORS[tetCur.id]);
            px(ax + 2, ay + 2, cell - 4, 3, 'rgba(255,255,255,0.42)');
          }
        }
      }
    }

    // Right HUD + Controls
    const rx = 310;
    ctx.fillStyle = '#e2e8f0'; ctx.font = `900 24px ${SANS}`;
    ctx.fillText('TETRIS', rx, 86);
    const tRst = { id: 'tet_rst', x: W - 110, y: 62, w: 38, h: 30, action: () => { initTetris(); sfx('click'); } };
    const tExt = { id: 'tet_ext', x: W - 64,  y: 62, w: 38, h: 30, action: () => { saveCurrentGameState('tetris'); tetRun = false; screen = 'game_menu'; lcdDirty = true; sfx('click'); updateHud(); } };
    touchHotspots.push(tRst, tExt);
    for (const [b, ch, bg] of [[tRst, '↻', '#7c3aed'], [tExt, '✕', '#475569']]) {
      const hov = hoveredHotspotId === b.id;
      px(b.x, b.y, b.w, b.h, hov ? '#f8fafc' : bg);
      ctx.fillStyle = hov ? '#0f172a' : '#ffffff'; ctx.font = `900 17px ${SANS}`;
      ctx.fillText(ch, b.x + 11, b.y + 21);
    }

    // Score / Best / Lines
    px(rx, 102, 96, 50, '#1e293b');
    ctx.fillStyle = '#94a3b8'; ctx.font = `800 11px ${SANS}`; ctx.fillText('ĐIỂM', rx + 8, 118);
    ctx.fillStyle = '#fde047'; ctx.font = `900 20px monospace`; ctx.fillText(String(tetScore), rx + 8, 142);

    px(rx + 104, 102, 96, 50, '#1e293b');
    ctx.fillStyle = '#94a3b8'; ctx.font = `800 11px ${SANS}`; ctx.fillText('HÀNG', rx + 112, 118);
    ctx.fillStyle = '#38bdf8'; ctx.font = `900 20px monospace`; ctx.fillText(String(tetLines), rx + 112, 142);

    px(rx + 208, 102, 98, 50, '#1e293b');
    ctx.fillStyle = '#fde68a'; ctx.font = `800 11px ${SANS}`; ctx.fillText('★ KỶ LỤC', rx + 216, 118);
    ctx.fillStyle = '#ffffff'; ctx.font = `900 20px monospace`; ctx.fillText(String(S.pet.best_tetris || 0), rx + 216, 142);

    // Comfortable Touch Controls
    const tBtns = [
      { id: 't_rot',  x: rx,       y: 170, w: 148, h: 48, txt: '↻ XOAY',   bg: '#7c3aed', fn: () => tetRotate() },
      { id: 't_hard', x: rx + 158, y: 170, w: 148, h: 48, txt: '⤓ THẢ',    bg: '#ea580c', fn: () => tetHardDrop() },
      { id: 't_l',    x: rx,       y: 230, w: 96,  h: 58, txt: '◄',        bg: '#334155', fn: () => tetMove(-1, 0) },
      { id: 't_d',    x: rx + 105, y: 230, w: 96,  h: 58, txt: '▼',        bg: '#334155', fn: () => tetMove(0, 1) },
      { id: 't_r',    x: rx + 210, y: 230, w: 96,  h: 58, txt: '►',        bg: '#334155', fn: () => tetMove(1, 0) },
    ];
    for (const b of tBtns) {
      touchHotspots.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, action: b.fn });
      const hov = hoveredHotspotId === b.id;
      px(b.x, b.y + 3, b.w, b.h, '#020617');
      px(b.x, b.y, b.w, b.h, hov ? '#38bdf8' : b.bg);
      ctx.fillStyle = hov ? '#020617' : '#ffffff'; ctx.font = `900 18px ${SANS}`;
      ctx.fillText(b.txt, b.x + Math.round((b.w - ctx.measureText(b.txt).width) / 2), b.y + Math.round(b.h * 0.62));
    }

    if (tetOver) {
      px(ox - 12, oy + 102, bw + 24, 96, 'rgba(15, 23, 42, 0.95)');
      ctx.strokeStyle = '#f87171'; ctx.lineWidth = 3;
      ctx.strokeRect(ox - 10.5, oy + 103.5, bw + 21, 93);
      ctx.fillStyle = '#fca5a5'; ctx.font = `900 20px ${SANS}`;
      ctx.fillText('GAME OVER!', ox + 22, oy + 138);
      const ag = { id: 'tet_again', x: ox + 16, y: oy + 152, w: bw - 32, h: 34, action: () => { initTetris(); sfx('click'); } };
      touchHotspots.push(ag);
      px(ag.x, ag.y, ag.w, ag.h, hoveredHotspotId === ag.id ? '#a855f7' : '#7c3aed');
      ctx.fillStyle = '#ffffff'; ctx.font = `900 15px ${SANS}`;
      ctx.fillText('CHƠI LẠI', ag.x + 32, ag.y + 22);
    }
    return;
  }
  if (screen === 'mines') {
    px(0, 44, W, H - 44, '#0f172a');
    const _gp = MIN_GRID_PRESETS.find(g => g.id === minGridPreset) || MIN_GRID_PRESETS[1];
    const _dp = MIN_DIFF_PRESETS.find(d => d.id === minDiffPreset) || MIN_DIFF_PRESETS[1];
    const _calcMines = Math.max(8, Math.round(_gp.w * _gp.h * _dp.ratio));

    // === PRE-GAME SETUP SCREEN: Choose Grid Size & Difficulty ===
    if (minSetupMode) {
      // Header bar
      px(0, 44, W, 38, '#1e293b');
      px(0, 81, W, 1, '#334155');
      ctx.fillStyle = '#f8fafc'; ctx.font = `900 17px ${SANS}`;
      ctx.fillText('💣 DÒ MÌN', 16, 69);
      const closeBtn = { id: 'min_setup_close', x: W - 40, y: 50, w: 28, h: 26, action: () => { screen = 'game_menu'; lcdDirty = true; sfx('click'); updateHud(); } };
      touchHotspots.push(closeBtn);
      px(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, hoveredHotspotId === closeBtn.id ? '#dc2626' : '#334155');
      ctx.fillStyle = '#ffffff'; ctx.font = `900 14px ${SANS}`;
      ctx.fillText('✕', closeBtn.x + 8, closeBtn.y + 18);

      // Centered Setup Card
      const cx0 = 72, cy0 = 96, cw = W - 144, ch = 286;
      px(cx0, cy0, cw, ch, '#1e293b');
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.strokeRect(cx0 + 1, cy0 + 1, cw - 2, ch - 2);

      // Section 1: Grid Size
      ctx.fillStyle = '#94a3b8'; ctx.font = `800 12px ${SANS}`;
      ctx.fillText('▦ KÍCH THƯỚC LƯỚI', cx0 + 20, cy0 + 28);
      MIN_GRID_PRESETS.forEach((gp, idx) => {
        const bx = cx0 + 20 + idx * 156, by = cy0 + 38, bw = 144, bh = 44;
        const active = (minGridPreset === gp.id);
        const bid = `min_gp_${gp.id}`;
        touchHotspots.push({ id: bid, x: bx, y: by, w: bw, h: bh, action: () => { minGridPreset = gp.id; lcdDirty = true; sfx('click'); } });
        px(bx, by, bw, bh, active ? '#2563eb' : (hoveredHotspotId === bid ? '#334155' : '#0f172a'));
        ctx.strokeStyle = active ? '#60a5fa' : '#334155'; ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
        ctx.fillStyle = active ? '#ffffff' : '#e2e8f0'; ctx.font = `900 15px ${SANS}`;
        ctx.fillText(gp.label, bx + 16, by + 20);
        ctx.fillStyle = active ? '#dbeafe' : '#94a3b8'; ctx.font = `700 11px ${SANS}`;
        ctx.fillText(`${gp.w * gp.h} ô`, bx + 16, by + 36);
      });

      // Section 2: Difficulty
      ctx.fillStyle = '#94a3b8'; ctx.font = `800 12px ${SANS}`;
      ctx.fillText('⚡ ĐỘ KHÓ', cx0 + 20, cy0 + 106);
      MIN_DIFF_PRESETS.forEach((dp, idx) => {
        const bx = cx0 + 20 + idx * 156, by = cy0 + 116, bw = 144, bh = 44;
        const active = (minDiffPreset === dp.id);
        const bid = `min_dp_${dp.id}`;
        const mCnt = Math.max(8, Math.round(_gp.w * _gp.h * dp.ratio));
        touchHotspots.push({ id: bid, x: bx, y: by, w: bw, h: bh, action: () => { minDiffPreset = dp.id; lcdDirty = true; sfx('click'); } });
        const actCol = dp.id === 'easy' ? '#16a34a' : (dp.id === 'med' ? '#d97706' : '#dc2626');
        px(bx, by, bw, bh, active ? actCol : (hoveredHotspotId === bid ? '#334155' : '#0f172a'));
        ctx.strokeStyle = active ? '#ffffff' : '#334155'; ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
        ctx.fillStyle = active ? '#ffffff' : '#e2e8f0'; ctx.font = `900 15px ${SANS}`;
        ctx.fillText(dp.label, bx + 16, by + 20);
        ctx.fillStyle = active ? '#f8fafc' : '#94a3b8'; ctx.font = `700 11px ${SANS}`;
        ctx.fillText(`💣 ${mCnt} mìn`, bx + 16, by + 36);
      });

      // Summary strip
      px(cx0 + 20, cy0 + 174, cw - 40, 32, '#0f172a');
      ctx.fillStyle = '#cbd5e1'; ctx.font = `800 13px ${SANS}`;
      ctx.fillText(`Đã chọn:  ▦ ${_gp.label}   ·   ⚡ ${_dp.label}   ·   💣 ${_calcMines} mìn`, cx0 + 36, cy0 + 195);

      // Start button (+ Resume button if an in-progress game exists)
      const hasSaved = Boolean(loadSavedGamesMap().mines);
      const startBtn = {
        id: 'min_start',
        x: hasSaved ? (cx0 + 20) : (cx0 + 118),
        y: cy0 + 220,
        w: hasSaved ? 220 : 260,
        h: 44,
        action: () => {
          minSetupMode = false;
          initMines(_gp.w, _gp.h, _calcMines);
          clearSavedGame('mines');
          sfx('click');
        }
      };
      touchHotspots.push(startBtn);
      px(startBtn.x, startBtn.y, startBtn.w, startBtn.h, hoveredHotspotId === startBtn.id ? '#16a34a' : '#22c55e');
      ctx.fillStyle = '#052e16'; ctx.font = `900 16px ${SANS}`;
      ctx.fillText('▶  BẮT ĐẦU CHƠI', startBtn.x + (hasSaved ? 34 : 54), startBtn.y + 28);

      if (hasSaved) {
        const resBtn = {
          id: 'min_resume', x: cx0 + 256, y: cy0 + 220, w: 220, h: 44,
          action: () => {
            if (restoreSavedGameState('mines')) { minSetupMode = false; lcdDirty = true; sfx('click'); }
          }
        };
        touchHotspots.push(resBtn);
        px(resBtn.x, resBtn.y, resBtn.w, resBtn.h, hoveredHotspotId === resBtn.id ? '#3b82f6' : '#2563eb');
        ctx.fillStyle = '#ffffff'; ctx.font = `900 15px ${SANS}`;
        ctx.fillText('↻  TIẾP TỤC VÁN CŨ', resBtn.x + 26, resBtn.y + 28);
      }

      // Bottom subtle instruction bar
      px(0, H - 24, W, 24, '#090f1a');
      ctx.fillStyle = '#94a3b8'; ctx.font = `700 11px ${SANS}`;
      ctx.fillText('Chuột trái: Mở ô / Chording (ô số)   ·   Chuột phải: Đặt / Bỏ cờ   ·   Double click trái: Chording', 42, H - 8);
      return;
    }

    // === IN-GAME HEADER: Game Name | Grid Size | Mines Left | Restart & Close Icons ===
    px(0, 44, W, 38, '#1e293b');
    px(0, 81, W, 1, '#334155');
    ctx.fillStyle = '#f8fafc'; ctx.font = `900 16px ${SANS}`;
    ctx.fillText('💣 DÒ MÌN', 14, 69);

    // Clickable Grid Size badge (tap to switch grid/difficulty)
    const gridBadge = { id: 'min_cfg', x: 126, y: 50, w: 84, h: 26, action: () => { saveCurrentGameState('mines'); minSetupMode = true; lcdDirty = true; sfx('click'); } };
    touchHotspots.push(gridBadge);
    px(gridBadge.x, gridBadge.y, gridBadge.w, gridBadge.h, hoveredHotspotId === gridBadge.id ? '#475569' : '#334155');
    ctx.fillStyle = '#e2e8f0'; ctx.font = `800 12px monospace`;
    ctx.fillText(`▦ ${MIN_W}×${MIN_H}`, gridBadge.x + 11, gridBadge.y + 17);

    // Remaining mines counter badge
    const flagsUsed = minFlags.filter(Boolean).length;
    const minesLeft = MIN_TOTAL - flagsUsed;
    px(222, 50, 86, 26, '#0f172a');
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
    ctx.strokeRect(222.5, 50.5, 85, 25);
    ctx.fillStyle = minesLeft < 0 ? '#fbbf24' : '#f87171';
    ctx.font = `900 14px monospace`;
    ctx.fillText(`🚩 ${String(minesLeft).padStart(2, '0')}`, 235, 68);

    // Right icon buttons: Restart (↻) and Close (✕)
    const mRst = { id: 'min_rst', x: W - 76, y: 50, w: 30, h: 26, action: () => { initMines(MIN_W, MIN_H, MIN_TOTAL); clearSavedGame('mines'); sfx('click'); } };
    const mExt = { id: 'min_ext', x: W - 40, y: 50, w: 30, h: 26, action: () => { saveCurrentGameState('mines'); screen = 'game_menu'; lcdDirty = true; sfx('click'); updateHud(); } };
    touchHotspots.push(mRst, mExt);
    for (const [b, ch, bg] of [[mRst, '↻', '#2563eb'], [mExt, '✕', '#475569']]) {
      const hov = hoveredHotspotId === b.id;
      px(b.x, b.y, b.w, b.h, hov ? '#dc2626' : bg);
      ctx.fillStyle = '#ffffff'; ctx.font = `900 15px ${SANS}`;
      ctx.fillText(ch, b.x + 9, b.y + 18);
    }

    // === CENTERED MINESWEEPER BOARD ===
    const availW = W - 28, availH = H - 82 - 26 - 10;
    const cell = Math.max(18, Math.min(34, Math.floor(Math.min(availW / MIN_W, availH / MIN_H))));
    const bw = MIN_W * cell, bh = MIN_H * cell;
    const ox = Math.floor((W - bw) / 2);
    const oy = 86 + Math.floor((availH - bh) / 2);
    _minBoardRect = { ox, oy, cell, bw, bh };

    px(ox - 4, oy - 4, bw + 8, bh + 8, '#334155');
    const numColors = ['', '#2563eb', '#16a34a', '#dc2626', '#1e3a8a', '#991b1b', '#0d9488', '#0f172a', '#475569'];
    const fontSize = Math.max(12, Math.floor(cell * 0.62));

    for (let r = 0; r < MIN_H; r++) {
      for (let c = 0; c < MIN_W; c++) {
        const idx = r * MIN_W + c;
        const cx = ox + c * cell, cy = oy + r * cell;
        const cid = `min_${r}_${c}`;
        touchHotspots.push({ id: cid, x: cx, y: cy, w: cell, h: cell, action: () => clickMineCell(r, c) });
        const hov = hoveredHotspotId === cid;

        if (minRev[idx]) {
          px(cx, cy, cell, cell, idx === minBoomIdx ? '#ef4444' : '#e2e8f0');
          px(cx, cy, cell, 1, '#94a3b8'); px(cx, cy, 1, cell, '#94a3b8');
          if (minMines[idx]) {
            // Scaled crisp bomb icon
            const br = Math.max(4, Math.floor(cell * 0.24));
            const mx = cx + Math.floor(cell / 2), my = cy + Math.floor(cell / 2);
            ctx.fillStyle = '#0f172a';
            ctx.beginPath(); ctx.arc(mx, my, br, 0, Math.PI * 2); ctx.fill();
            px(mx - br - 2, my - 1, (br + 2) * 2, 2, '#0f172a');
            px(mx - 1, my - br - 2, 2, (br + 2) * 2, '#0f172a');
            px(mx - Math.floor(br * 0.45), my - Math.floor(br * 0.45), 3, 3, '#ffffff');
          } else if (minNums[idx] > 0) {
            ctx.fillStyle = numColors[minNums[idx]];
            ctx.font = `900 ${fontSize}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(String(minNums[idx]), cx + cell / 2, cy + cell * 0.72);
            ctx.textAlign = 'left';
          }
        } else {
          // Raised 3D classic tile
          const bev = cell >= 26 ? 3 : 2;
          px(cx, cy, cell, cell, hov ? '#f8fafc' : '#cbd5e1');
          px(cx, cy, cell, bev, '#ffffff'); px(cx, cy, bev, cell, '#ffffff');
          px(cx, cy + cell - bev, cell, bev, '#64748b'); px(cx + cell - bev, cy, bev, cell, '#64748b');
          if (minFlags[idx]) {
            const fx = cx + Math.floor(cell * 0.42), fy = cy + Math.floor(cell * 0.20);
            const fh = Math.floor(cell * 0.58);
            px(fx, fy, 2, fh, '#0f172a');
            px(fx - 4, fy + fh - 2, 10, 3, '#0f172a');
            px(fx + 2, fy, Math.max(6, Math.floor(cell * 0.30)), Math.max(5, Math.floor(cell * 0.26)), '#ef4444');
          }
        }
      }
    }

    // Win / Game Over compact overlay
    if (minWon || minOver) {
      const ow = 310, oh = 104;
      const ovx = Math.floor((W - ow) / 2), ovy = Math.floor((H - oh) / 2);
      px(ovx, ovy, ow, oh, 'rgba(15, 23, 42, 0.94)');
      ctx.strokeStyle = minWon ? '#4ade80' : '#f87171'; ctx.lineWidth = 3;
      ctx.strokeRect(ovx + 1.5, ovy + 1.5, ow - 3, oh - 3);
      ctx.fillStyle = minWon ? '#86efac' : '#fca5a5'; ctx.font = `900 18px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(minWon ? '🏆 GỠ SẠCH MÌN! +35 XU' : '💥 BÙM! TRÚNG MÌN RỒI!', W / 2, ovy + 38);
      ctx.textAlign = 'left';

      const ag = { id: 'min_again', x: ovx + 24, y: ovy + 56, w: 124, h: 32, action: () => { initMines(MIN_W, MIN_H, MIN_TOTAL); clearSavedGame('mines'); sfx('click'); } };
      const chg = { id: 'min_chg', x: ovx + 162, y: ovy + 56, w: 124, h: 32, action: () => { minSetupMode = true; lcdDirty = true; sfx('click'); } };
      touchHotspots.push(ag, chg);
      px(ag.x, ag.y, ag.w, ag.h, hoveredHotspotId === ag.id ? '#16a34a' : '#22c55e');
      ctx.fillStyle = '#052e16'; ctx.font = `900 13px ${SANS}`;
      ctx.fillText('↻  VÁN MỚI', ag.x + 24, ag.y + 21);
      px(chg.x, chg.y, chg.w, chg.h, hoveredHotspotId === chg.id ? '#475569' : '#334155');
      ctx.fillStyle = '#ffffff'; ctx.font = `900 13px ${SANS}`;
      ctx.fillText('▦  ĐỔI LƯỚI', chg.x + 20, chg.y + 21);
    }

    // === COMPACT BOTTOM HINT BAR ===
    px(0, H - 24, W, 24, '#090f1a');
    ctx.fillStyle = '#94a3b8'; ctx.font = `700 11px ${SANS}`;
    ctx.fillText('Chuột trái: Mở ô / Chording (ô số)   ·   Chuột phải: Đặt / Bỏ cờ   ·   Double click trái: Chording', 42, H - 8);
    return;
  }
  if (screen === 'eating') {
    // Keep Mochi right at petX and place food right beside Mochi!
    drawMochi(petX, GROUND_Y - 24, now, true);
    const foodX = petX > 240 ? petX - 96 : petX + 44;
    const col = eatItem === 'sushi' ? '#fb7185' : (eatItem === 'coffee' ? '#92400e' : '#ffffff');
    px(foodX, GROUND_Y - 44, 56, 42, '#1e293b');
    px(foodX + 4, GROUND_Y - 40, 48, 34, col);
    px(foodX + 14, GROUND_Y - 20, 28, 14, '#1e293b');
    if (now > animUntil) { screen = 'main'; updateHud(); }
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'clean') {
    drawScreenDoodles(now);
    drawMochi(petX, GROUND_Y - 24, now, false);
    px(cleanX, 46, 48, H - 46, 'rgba(56, 189, 248, 0.85)');
    px(cleanX + 12, 46, 16, H - 46, '#e0f2fe');
    cleanX -= 16;
    if (cleanX < -48) {
      hasPoop = false; screenDoodles = []; mischief = null; screen = 'happy'; animUntil = now + 1000; sfx('win');
      spawnParticles(petX, 256, 'bubble', 12); updateHud();
    }
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'chat') {
    drawPixelChatScreen(now);
    return;
  }
  if (screen === 'customize') {
    drawCustomizeScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'themes') {
    drawThemesScreen(now);
    drawInScreenSpeech(now);
    return;
  }
  if (screen === 'happy') {
    // Keep Mochi at petX — never teleport to center!
    drawMochi(petX, GROUND_Y - 28, now, true);
    if (now > animUntil) { screen = 'main'; updateHud(); }
    drawInScreenSpeech(now);
    return;
  }

  let travelQuoteIdx = 0;
  let travelFlashUntil = 0;
  let travelHopUntil = 0;
  const TRAVEL_SCENES = {
    'Phú Quốc': {
      tag: 'BIỂN ĐẢO NGỌC',
      skyTop: '#0284c7', skyMid: '#38bdf8', skyBot: '#bae6fd',
      accent: '#0ea5e9', badge: '#f59e0b', kind: 'beach',
      quotes: [
        'Phú Quốc nắng vàng rực rỡ, Mochi đang tắm nắng & uống dừa nè! 🥥',
        'Vừa chụp 100 tấm check-in cầu Hôn, để mang ngọc trai về cho cậu! 📸',
        'Nước biển trong veo luôn á, cậu nhớ làm việc chăm chỉ rồi đi chơi nha~ 🌊'
      ]
    },
    'Đà Nẵng': {
      tag: 'BIỂN MỸ KHÊ',
      skyTop: '#0369a1', skyMid: '#0ea5e9', skyBot: '#e0f2fe',
      accent: '#0284c7', badge: '#fb7185', kind: 'beach',
      quotes: [
        'Đang dạo biển Mỹ Khê hóng gió mát rượi nè cậu ơi! 🏖️',
        'Tối nay Mochi đi ngắm Cầu Rồng phun lửa rồi chụp ảnh gửi cậu! 🐉',
        'Ăn hải sản no căng bụng, vui quá quên cả deadline luôn~ 😆'
      ]
    },
    'Đà Lạt': {
      tag: 'THÀNH PHỐ SƯƠNG MÙ',
      skyTop: '#4c1d95', skyMid: '#db2777', skyBot: '#fbcfe8',
      accent: '#ec4899', badge: '#f472b6', kind: 'dalat',
      quotes: [
        'Đà Lạt se lạnh chill xỉu, Mochi đang uống sữa đậu nành nóng nè! 🥛',
        'Đồi thông mờ sương đẹp như tranh, mai anh đào nở rộ luôn á! 🌸',
        'Đang gom dâu tây & bánh tráng nướng chuẩn bị mang về cho cậu! 🍓'
      ]
    },
    'Sapa': {
      tag: 'SĂN MÂY TÂY BẮC',
      skyTop: '#1e3a8a', skyMid: '#3b82f6', skyBot: '#dbeafe',
      accent: '#2563eb', badge: '#34d399', kind: 'sapa',
      quotes: [
        'Mochi đang đứng trên đỉnh Fansipan săn biển mây trắng xóa nè! ☁️',
        'Trời lạnh teo mà đồ nướng Sapa thơm nức mũi luôn cậu ơi~ 🍢',
        'Hít thở không khí núi rừng xong pin Mochi đầy 100% rồi! ⛰️'
      ]
    },
    'Tokyo': {
      tag: 'PHỐ HOA ANH ĐÀO',
      skyTop: '#1e1b4b', skyMid: '#4338ca', skyBot: '#f9a8d4',
      accent: '#6366f1', badge: '#f43f5e', kind: 'tokyo',
      quotes: [
        'Konbanwa! Mochi đang dạo cổng Torii dưới mưa hoa anh đào nè! ⛩️',
        'Núi Phú Sĩ hôm nay siêu nét, Mochi chụp chục tấm làm bưu thiếp luôn! 🗻',
        'Đang mua mochi trà xanh & bùa may mắn ở Tokyo về cho cậu đó! 🍵'
      ]
    }
  };

  function drawTravelPostcardScreen(now) {
    const dest = S.pet.travel_dest || 'Đà Lạt';
    const sc = TRAVEL_SCENES[dest] || TRAVEL_SCENES['Đà Lạt'];
    const cardX = 16, cardY = 48, cardW = W - 32, cardH = H - 60;

    // Sky gradient background inside postcard frame
    const grad = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
    grad.addColorStop(0, sc.skyTop);
    grad.addColorStop(0.52, sc.skyMid);
    grad.addColorStop(1, sc.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // Postcard border
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(cardX + 1.5, cardY + 1.5, cardW - 3, cardH - 3);

    // Top Postcard Banner + animated airplane + stamp
    px(cardX, cardY, cardW, 40, 'rgba(15, 23, 42, 0.56)');
    px(cardX, cardY + 40, cardW, 2, 'rgba(255, 255, 255, 0.25)');
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 20px ${SANS}`;
    ctx.fillText(`✈ POSTCARD · ${dest.toUpperCase()}`, cardX + 14, cardY + 27);

    // Cute postage stamp badge on top-right
    const stampX = cardX + cardW - 108, stampY = cardY + 6;
    px(stampX, stampY, 94, 28, sc.badge);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(stampX + 2, stampY + 2, 90, 24);
    ctx.setLineDash([]);
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 12px ${SANS}`;
    ctx.fillText(sc.tag.slice(0, 14), stampX + 8, stampY + 18);

    // Animated drifting clouds
    const cloudShift = (now * 0.018) % (cardW + 120);
    for (let c = 0; c < 3; c++) {
      const cx = cardX + ((cloudShift + c * 210) % (cardW + 100)) - 60;
      const cy = cardY + 66 + (c % 2) * 26;
      px(cx, cy, 56, 14, 'rgba(255,255,255,0.68)');
      px(cx + 12, cy - 8, 30, 10, 'rgba(255,255,255,0.78)');
    }

    // Destination-specific pixel scenery
    const groundY = cardY + 242;
    if (sc.kind === 'beach') {
      // Warm glowing sun
      const sunPulse = 22 + Math.sin(now * 0.004) * 2;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.beginPath(); ctx.arc(cardX + cardW - 86, cardY + 96, sunPulse + 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(cardX + cardW - 86, cardY + 96, sunPulse, 0, Math.PI * 2); ctx.fill();

      // Sparkling ocean
      px(cardX, groundY - 46, cardW, 48, '#0284c7');
      for (let w = 0; w < 9; w++) {
        const wx = cardX + 20 + ((w * 72 + Math.sin(now * 0.003 + w) * 14) % (cardW - 50));
        const wy = groundY - 38 + (w % 3) * 11;
        px(wx, wy, 28, 4, 'rgba(224, 242, 254, 0.72)');
      }
      // Golden sand beach
      px(cardX, groundY, cardW, cardH - (groundY - cardY), '#fde68a');
      px(cardX, groundY, cardW, 6, '#fcd34d');

      // Swaying pixel palm tree on right
      const sway = Math.sin(now * 0.0028) * 5;
      const pxBase = cardX + cardW - 92;
      px(pxBase, groundY - 98, 12, 98, '#92400e');
      px(pxBase - 32 + sway, groundY - 108, 36, 10, '#16a34a');
      px(pxBase + 8 + sway, groundY - 110, 38, 10, '#22c55e');
      px(pxBase - 22 + sway, groundY - 120, 56, 12, '#15803d');

      // Cute striped beach umbrella on left
      px(cardX + 68, groundY - 76, 5, 76, '#f8fafc');
      px(cardX + 38, groundY - 88, 66, 16, '#fb7185');
      px(cardX + 52, groundY - 88, 16, 16, '#ffffff');
      px(cardX + 82, groundY - 88, 16, 16, '#ffffff');
    } else if (sc.kind === 'dalat') {
      // Misty pine hills
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.moveTo(cardX, groundY);
      ctx.lineTo(cardX + 140, groundY - 90);
      ctx.lineTo(cardX + 320, groundY - 36);
      ctx.lineTo(cardX + 490, groundY - 102);
      ctx.lineTo(cardX + cardW, groundY - 24);
      ctx.lineTo(cardX + cardW, groundY);
      ctx.closePath();
      ctx.fill();

      // Meadow
      px(cardX, groundY, cardW, cardH - (groundY - cardY), '#166534');
      px(cardX, groundY, cardW, 7, '#22c55e');

      // Pine trees & cozy wooden cabin
      for (let t = 0; t < 4; t++) {
        const tx = cardX + 42 + t * 56;
        px(tx + 8, groundY - 22, 6, 22, '#78350f');
        px(tx, groundY - 46, 22, 26, '#14532d');
        px(tx + 4, groundY - 62, 14, 18, '#15803d');
      }
      const cabX = cardX + cardW - 140;
      px(cabX, groundY - 58, 86, 58, '#92400e');
      px(cabX - 8, groundY - 74, 102, 18, '#be123c');
      px(cabX + 16, groundY - 40, 22, 20, '#fef08a');
      px(cabX + 52, groundY - 36, 20, 36, '#451a03');

      // Drifting pink sakura petals
      for (let p = 0; p < 10; p++) {
        const pxp = cardX + ((p * 67 + now * 0.03) % (cardW - 16));
        const pyp = cardY + 50 + ((p * 39 + now * 0.025) % 190);
        px(pxp, pyp, 6, 4, '#f9a8d4');
      }
    } else if (sc.kind === 'sapa') {
      // Layered terraced mountains + sea of clouds
      ctx.fillStyle = '#1e40af';
      ctx.beginPath();
      ctx.moveTo(cardX, groundY);
      ctx.lineTo(cardX + 170, groundY - 118);
      ctx.lineTo(cardX + 350, groundY - 48);
      ctx.lineTo(cardX + 510, groundY - 126);
      ctx.lineTo(cardX + cardW, groundY - 42);
      ctx.lineTo(cardX + cardW, groundY);
      ctx.closePath();
      ctx.fill();
      // Snow/mist caps
      px(cardX, groundY - 26, cardW, 28, 'rgba(255,255,255,0.48)');
      px(cardX, groundY, cardW, cardH - (groundY - cardY), '#15803d');
      px(cardX, groundY, cardW, 8, '#4ade80');
      // Campfire / grill glow on right
      const gx = cardX + cardW - 110;
      px(gx, groundY - 10, 28, 10, '#78350f');
      px(gx + 6, groundY - 24 - Math.round(Math.abs(Math.sin(now * 0.01)) * 6), 16, 16, '#fb923c');
      px(gx + 10, groundY - 20, 8, 10, '#fde047');
    } else {
      // Tokyo: Mt Fuji silhouette + glowing Torii gate + sakura
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.moveTo(cardX + 180, groundY);
      ctx.lineTo(cardX + 330, groundY - 128);
      ctx.lineTo(cardX + 380, groundY - 128);
      ctx.lineTo(cardX + 530, groundY);
      ctx.closePath();
      ctx.fill();
      // Snow cap on Mt Fuji
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cardX + 292, groundY - 96);
      ctx.lineTo(cardX + 330, groundY - 128);
      ctx.lineTo(cardX + 380, groundY - 128);
      ctx.lineTo(cardX + 418, groundY - 96);
      ctx.lineTo(cardX + 382, groundY - 88);
      ctx.lineTo(cardX + 355, groundY - 98);
      ctx.lineTo(cardX + 328, groundY - 88);
      ctx.closePath();
      ctx.fill();

      px(cardX, groundY, cardW, cardH - (groundY - cardY), '#334155');
      px(cardX, groundY, cardW, 6, '#f472b6');

      // Red Torii gate on right
      const tx = cardX + cardW - 135;
      px(tx, groundY - 82, 12, 82, '#e11d48');
      px(tx + 68, groundY - 82, 12, 82, '#e11d48');
      px(tx - 12, groundY - 94, 104, 14, '#be123c');
      px(tx - 4, groundY - 68, 88, 10, '#e11d48');

      for (let p = 0; p < 12; p++) {
        const pxp = cardX + ((p * 59 + now * 0.032) % (cardW - 14));
        const pyp = cardY + 46 + ((p * 41 + now * 0.028) % 192);
        px(pxp, pyp, 6, 4, '#fbcfe8');
      }
    }

    // Animated Vacationing Mochi in the scene!
    const hopY = now < travelHopUntil ? -Math.abs(Math.sin((travelHopUntil - now) * 0.015)) * 22 : Math.sin(now * 0.004) * 4;
    const mochiX = cardX + 200;
    const mochiY = groundY - 34 + hopY;
    drawMochi(mochiX, mochiY, now, now < travelHopUntil, 'idle');

    // Cute pixel sunglasses + mini travel camera badge on Mochi
    px(mochiX - 24, mochiY - 36, 18, 10, '#0f172a');
    px(mochiX + 6, mochiY - 36, 18, 10, '#0f172a');
    px(mochiX - 6, mochiY - 34, 12, 4, '#0f172a');
    px(mochiX - 20, mochiY - 34, 6, 3, '#38bdf8');
    px(mochiX + 10, mochiY - 34, 6, 3, '#38bdf8');

    // Tapping Mochi triggers Check-in!
    touchHotspots.push({
      id: 'travel_mochi',
      x: mochiX - 50,
      y: mochiY - 64,
      w: 100,
      h: 96,
      action: () => {
        travelQuoteIdx = (travelQuoteIdx + 1) % sc.quotes.length;
        travelFlashUntil = performance.now() + 260;
        travelHopUntil = performance.now() + 700;
        sfx('click');
        spawnParticles(mochiX, mochiY - 24, 'spark', 10);
        showSpeech(sc.quotes[travelQuoteIdx], 5200);
      }
    });

    // Camera flash burst when checking in
    if (now < travelFlashUntil) {
      const alpha = Math.min(0.65, (travelFlashUntil - now) / 260);
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(cardX, cardY + 40, cardW, cardH - 40);
    }

    // Story quote banner above action dock
    const dockY = cardY + cardH - 118;
    px(cardX + 14, dockY - 8, cardW - 28, 114, 'rgba(15, 23, 42, 0.86)');
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cardX + 15, dockY - 7, cardW - 30, 112);

    const activeQuote = sc.quotes[travelQuoteIdx % sc.quotes.length];
    ctx.fillStyle = '#fef08a';
    ctx.font = `700 15px ${SANS}`;
    ctx.fillText(activeQuote.slice(0, 56), cardX + 28, dockY + 20);
    if (activeQuote.length > 56) {
      ctx.fillText(activeQuote.slice(56, 112), cardX + 28, dockY + 40);
    }

    // 3 joyful interactive action buttons inside the postcard dock
    const btnY = dockY + 52;
    const btnH = 44;
    const gap = 10;
    const bw1 = 152, bw2 = 148, bw3 = cardW - 56 - bw1 - bw2 - gap * 2;
    const btns = [
      {
        id: 'travel_checkin',
        x: cardX + 28,
        y: btnY,
        w: bw1,
        h: btnH,
        bg: '#0284c7',
        label: '📸 Check-in',
        action: () => {
          travelQuoteIdx = (travelQuoteIdx + 1) % sc.quotes.length;
          travelFlashUntil = performance.now() + 260;
          travelHopUntil = performance.now() + 700;
          sfx('click');
          spawnParticles(mochiX, mochiY - 24, 'spark', 10);
          showSpeech(sc.quotes[travelQuoteIdx], 5200);
        }
      },
      {
        id: 'travel_heart',
        x: cardX + 28 + bw1 + gap,
        y: btnY,
        w: bw2,
        h: btnH,
        bg: '#db2777',
        label: '💌 Thả tim',
        action: () => {
          travelHopUntil = performance.now() + 750;
          sfx('gift');
          spawnParticles(mochiX, mochiY - 30, 'heart', 12);
          showSpeech(`${S.pet.name}: Nhận được tim của cậu rồi, yêu xỉu luôn á! ♥`, 4200);
        }
      },
      {
        id: 'travel_recall',
        x: cardX + 28 + bw1 + bw2 + gap * 2,
        y: btnY,
        w: bw3,
        h: btnH,
        bg: '#059669',
        label: '🏠 Gọi về nhà (+10 Xu)',
        action: () => {
          sfx('win');
          spawnParticles(mochiX, mochiY - 20, 'spark', 14);
          runBackend('recall');
        }
      }
    ];

    for (const b of btns) {
      touchHotspots.push(b);
      const hov = hoveredHotspotId === b.id;
      px(b.x, b.y, b.w, b.h, hov ? '#ffffff' : b.bg);
      px(b.x, b.y + b.h - 4, b.w, 4, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = hov ? '#0f172a' : '#ffffff';
      ctx.font = `800 15px ${SANS}`;
      const tw = ctx.measureText(b.label).width;
      ctx.fillText(b.label, b.x + Math.max(8, (b.w - tw) / 2), b.y + 27);
    }
  }

  if (S.pet.traveling) {
    drawTravelPostcardScreen(now);
    drawInScreenSpeech(now);
    return;
  }

  // Auto-trigger work-contextualized mischief when idle on Home
  if (!S.pet.sleeping && !isChillingMusic()) {
    if (mischief && now > mischief.until) mischief = null;
    if (!mischief && now > nextMischiefAt && now > caughtUntil) {
      triggerMischief();
    }
  } else {
    mischief = null;
  }

  // Main Idle wandering (sprint faster when stealing a coin!)
  if (!S.pet.sleeping && !isChillingMusic() && !(mischief && mischief.type === 'bonk')) {
    const isStealing = mischief && mischief.type === 'steal_coin';
    if (Math.abs(petTargetX - petX) < 4) {
      petMoving = false;
      if (isStealing) petTargetX = petX < 320 ? 490 : 140;
      else if (Math.random() < 0.014) petTargetX = 164 + Math.random() * 312;
    } else {
      petMoving = true;
      const spd = isStealing ? 4.4 : 1.8;
      const step = Math.sign(petTargetX - petX) * spd;
      petDir = step >= 0 ? 1 : -1;
      petX += step;
    }
  } else {
    petMoving = false;
  }

  if (!S.pet.sleeping && !isChillingMusic() && !mischief) {
    if (idleAntic && now > idleAntic.until) idleAntic = null;
    if (!idleAntic && now > nextAnticAt && now > caughtUntil) {
      triggerIdleAntic();
    }
  } else {
    idleAntic = null;
  }

  const activeMood = now < caughtUntil ? 'caught' : (mischief ? 'mischief' : (idleAntic && idleAntic.type === 'dizzy' ? 'dizzy' : null));
  if (mischief && mischief.type === 'bonk' && now >= caughtUntil) {
    ctx.save();
    ctx.translate(petX, GROUND_Y - 24);
    ctx.scale(1.36, 1.36);
    drawMochi(0, 0, now, false, 'mischief');
    ctx.restore();
  } else if (idleAntic && now >= caughtUntil) {
    ctx.save();
    ctx.translate(petX, GROUND_Y - 24);
    if (idleAntic.type === 'headstand') {
      ctx.translate(0, -18);
      ctx.rotate(Math.PI + Math.sin(now * 0.01) * 0.14);
      drawMochi(0, 0, now, false, 'mischief');
    } else if (idleAntic.type === 'dizzy') {
      const spin = Math.sin(now * 0.014) * 0.35;
      ctx.rotate(spin);
      drawMochi(0, 0, now, false, 'dizzy');
    } else if (idleAntic.type === 'tantrum') {
      const squish = 0.72 + Math.sin(now * 0.025) * 0.06;
      ctx.translate(0, 14);
      ctx.scale(1.24, squish);
      drawMochi(0, 0, now, false, 'caught');
    } else {
      drawMochi(0, 0, now, true, null);
      // Juggle 3 props in an arc above Mochi!
      const props = ['#fbbf24', '#ffffff', '#92400e'];
      for (let j = 0; j < 3; j++) {
        const ang = now * 0.006 + j * ((Math.PI * 2) / 3);
        const jx = Math.round(Math.cos(ang) * 44);
        const jy = Math.round(-74 + Math.sin(ang) * 20);
        px(jx - 8, jy - 8, 16, 16, '#161e2e');
        px(jx - 5, jy - 5, 10, 10, props[j]);
      }
    }
    ctx.restore();
  } else {
    const mainCult = ensureClientCultivation(S.pet);
    const isIdleMeditating = mainCult && mainCult.unlocked && !S.pet.sleeping && !S.pet.traveling && !mischief && !idleAntic && screen === 'main';
    const tribAgeM = tribulationFx ? (now - tribulationFx.startAt) : 99999;
    const inTribChargeM = tribulationFx && tribAgeM < 1200;
    const inTribResultM = tribulationFx && tribAgeM >= 1200 && tribAgeM < 3000;
    if (tribulationFx && tribAgeM >= 3000) tribulationFx = null;

    // Passive idle Qi gain every 10s simply by keeping the window open!
    if (isIdleMeditating) {
      if (!lastPassiveQiAt) lastPassiveQiAt = now - 6000;
      if (now - lastPassiveQiAt >= 10000) {
        lastPassiveQiAt = now;
        if (mainCult.qi < mainCult.qi_max) {
          const estGain = Math.max(6, Math.round(mainCult.qi_max * 0.068));
          spawnFloatingQi(`+${estGain} Linh Khí`, petX, GROUND_Y - 96, mainCult.info.col);
          runBackend('cultivate_passive');
        }
      }
      // Periodically spawn clickable glowing Linh Thạch / Linh Vật right on the main screen!
      if (!nextCultDropAt) nextCultDropAt = now + 9000;
      if (now >= nextCultDropAt) {
        nextCultDropAt = now + 16000 + Math.random() * 12000;
        spawnScreenCultDrop(now);
      }
    }

    ctx.save();
    if (inTribResultM && tribulationFx.outcome === 'fail') {
      ctx.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 10);
    }
    if (mainCult && mainCult.unlocked && mainCult.info && !showMusicDeck()) {
      const cCol = inTribChargeM ? '#facc15' : mainCult.info.col;
      if (cultFx.bagua) {
        drawBaguaFormation(petX, GROUND_Y - 46, 56, cCol, now, inTribChargeM ? 6.0 : (isIdleMeditating ? 1.05 : 0.55));
      }
      if (cultFx.lotus && (isIdleMeditating || now < meditateFxUntil)) {
        drawLotusThrone(petX, GROUND_Y - 8, cCol, now);
      }
      if (cultFx.particles && (now < ascendUntil || (inTribResultM && tribulationFx.outcome === 'ok'))) {
        drawAscensionBeam(petX, GROUND_Y - 24, cCol, now);
      }
      if (cultFx.particles && (isIdleMeditating || inTribChargeM)) {
        const cnt = inTribChargeM ? 10 : 5;
        for (let k = 0; k < cnt; k++) {
          const p = ((now * 0.0014 + k * (1 / cnt)) % 1);
          const ang = k * 1.25 + p * 3.8;
          const rad = (1 - p) * 76;
          ctx.fillStyle = k % 2 === 0 ? '#fde047' : cCol;
          ctx.globalAlpha = 0.78 * (1 - Math.abs(p - 0.5) * 1.6);
          ctx.fillRect(petX + Math.cos(ang) * rad - 2.5, GROUND_Y - 42 + Math.sin(ang) * rad * 0.65 - 2.5, 5, 5);
        }
        ctx.globalAlpha = 1;
      }
    }
    const medFloat = isIdleMeditating ? (7 + Math.sin(now * 0.0042) * 4) : (now < meditateFxUntil ? 8 + Math.sin(now * 0.005) * 4 : 0);
    const inSplitM = showMusicDeck();
    const drawMX = inSplitM ? 484 : petX;
    const drawMY = inSplitM ? (GROUND_Y - 26) : (GROUND_Y - 24 - medFloat);
    drawMochi(drawMX, drawMY, now, now < ascendUntil || (inTribResultM && tribulationFx.outcome === 'ok'), activeMood);
    if ((inTribResultM && tribulationFx.outcome === 'fail') || now < charredUntil) {
      drawCharredOverlay(petX, GROUND_Y - 24 - medFloat, now);
    }
    if (inTribChargeM || (inTribResultM && tribulationFx.outcome === 'fail')) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath(); ctx.ellipse(petX, 74, 96, 22, 0, 0, Math.PI * 2); ctx.fill();
      if (inTribResultM && tribulationFx.outcome === 'fail') {
        drawLightningBolt(petX - 14, 72, petX, GROUND_Y - 48, Math.floor(now / 55));
        drawLightningBolt(petX + 20, 72, petX + 6, GROUND_Y - 40, Math.floor(now / 42) + 2);
      }
    }
    ctx.restore();
  }

  // Mischief visual props (stolen coin or work prank prop)
  if (mischief && mischief.type === 'steal_coin' && now >= caughtUntil) {
    const cy = GROUND_Y - 102 + Math.sin(now * 0.014) * 6;
    px(petX - 12, cy, 24, 24, '#161e2e');
    px(petX - 9, cy + 3, 18, 18, '#fbbf24');
    px(petX - 3, cy + 6, 6, 12, '#fef08a');
  } else if (mischief && mischief.type === 'work_prank' && now >= caughtUntil) {
    const pxX = petX + 54;
    const pxY = GROUND_Y - 34;
    if (mischief.prop === 'pan') {
      px(pxX - 6, pxY, 34, 8, '#334155');
      px(pxX + 12, pxY - 10, 26, 20, '#1e293b');
      px(pxX + 18, pxY - 6, 14, 12, '#ffffff');
      px(pxX + 22, pxY - 3, 6, 6, '#f59e0b');
    } else if (mischief.prop === 'late') {
      px(pxX, pxY - 16, 26, 24, '#312e81');
      px(pxX + 6, pxY - 10, 10, 10, '#fde047');
    } else {
      px(pxX, pxY - 14, 22, 18, '#facc15');
      px(pxX + 16, pxY - 8, 10, 6, '#f97316');
      px(pxX + 12, pxY - 11, 4, 4, '#161e2e');
    }
  }

  drawScreenDoodles(now);

  if (mischief) {
    touchHotspots.push({
      id: 'mischief_pet',
      x: petX - 68,
      y: GROUND_Y - 110,
      w: 136,
      h: 130,
      action: () => {
        const wasSteal = mischief && mischief.type === 'steal_coin';
        mischief = null;
        caughtUntil = performance.now() + 1300;
        spawnParticles(petX, GROUND_Y - 40, 'spark', 10);
        if (wasSteal) {
          S.pet.coins = (S.pet.coins || 0) + 5;
          sfx('win');
          showSpeech(`Á đù bị tóm rồi! Trả lại +5 Xu nè, làm gì căng 😣`, 3200);
          runBackend('pet');
        } else {
          sfx('pet');
          showSpeech(`Bị bắt quả tang rồi, hí hí! 😝`, 2600);
        }
        updateHud();
      }
    });
  }
  drawMusicChillBar(now);

  if (!showMusicDeck() && giftAvailable) {
    px(104, GROUND_Y - 28, 48, 40, '#e11d48');
    px(124, GROUND_Y - 28, 8, 40, '#fde047');
    px(104, GROUND_Y - 12, 48, 8, '#fde047');
  }
  if (!showMusicDeck() && hasPoop) {
    px(480, GROUND_Y - 8, 40, 20, '#78350f');
    px(488, GROUND_Y - 22, 24, 14, '#92400e');
    px(496, GROUND_Y - 32, 8, 10, '#b45309');
  }

  // Render Pure Pixel-Art Collectible Drops on Main Screen
  if (screen === 'main' && !showMusicDeck() && screenCultDrops.length) {
    for (let i = screenCultDrops.length - 1; i >= 0; i--) {
      const dr = screenCultDrops[i];
      if (now > dr.expiresAt) { screenCultDrops.splice(i, 1); continue; }
      const bob = Math.round(Math.sin(now * 0.0055 + i * 2) * 2) * 2;
      const dy = dr.y + bob;
      // Stepped pixel ground shadow
      px(dr.x - 14, dr.y + 18, 28, 4, 'rgba(43,34,26,0.24)');
      px(dr.x - 10, dr.y + 22, 20, 2, 'rgba(43,34,26,0.14)');
      // Stepped pixel sticker frame
      drawNinBox(dr.x - 18, dy - 18, 36, 36, '#fffdf7', '#2b221a', '#ffffff', 'rgba(43,34,26,0.18)');
      drawCultIcon(dr.itemId, dr.x, dy, 1.4);
      // 2-frame pixel sparkle twinkle
      if (Math.floor(now / 260 + i) % 2 === 0) {
        drawNinStar(dr.x + 15, dy - 15, 5, '#fde047');
      }
      touchHotspots.push({
        id: dr.id,
        x: dr.x - 24,
        y: dy - 24,
        w: 48,
        h: 48,
        action: () => {
          const idx = screenCultDrops.findIndex(x => x.id === dr.id);
          if (idx >= 0) screenCultDrops.splice(idx, 1);
          sfx('gift');
          spawnParticles(dr.x, dy, 'spark', 12);
          spawnFloatingQi(`+1 ${dr.name}`, dr.x, dy - 16, '#15803d');
          runBackend(`cultivate_pickup ${dr.itemId}`);
        }
      });
    }
  }

  // Render Stepped Pixel Floating Tags ("+7 Linh Khí", "+1 Linh Thạch")
  if (!showMusicDeck() && floatingQiTexts.length) {
    for (let i = floatingQiTexts.length - 1; i >= 0; i--) {
      const ft = floatingQiTexts[i];
      const age = now - ft.bornAt;
      if (age > ft.dur) { floatingQiTexts.splice(i, 1); continue; }
      const t = age / ft.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t * t);
      ctx.font = `800 13px ${SANS}`;
      const tw = Math.ceil(ctx.measureText(ft.text).width);
      const fy = Math.round((ft.y - t * 34) / 2) * 2;
      const bx = Math.round(ft.x - tw / 2 - 8);
      px(bx, fy - 16, tw + 16, 22, '#2b221a');
      px(bx + 2, fy - 14, tw + 12, 18, '#fffdf7');
      ctx.fillStyle = '#2b221a';
      ctx.fillText(ft.text, Math.round(ft.x - tw / 2), fy - 1);
      ctx.restore();
    }
  }

  // Cultivation HUD hidden on Home — triggered solely via Tiện ích button at LV 50+

  // Rằm / Mùng 1 reminder runs once at morning launch via maybeTriggerDailyLunarSpeech() so it never overlaps Pomodoro on Home.
  drawClipboardYtPrompt(now);
  if (!clipYtPrompt) drawFloatingNudge(now);
  if (!clipYtPrompt && !activeFloatingNudge) drawInScreenSpeech(now);

  if (now < flashUntil) {
    const a = (flashUntil - now) / 260;
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, a).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
  }
}


window.MochiModules && window.MochiModules.markLoaded('07-os-screens.js');
