// ============================================================
// Pocket Pet 3D — Mochi | Module: 13-interaction-stickers.js
// 3D Pointer Interaction, Raycaster, Sticker Engine & Shell Appearance
// ============================================================
// ============================================================
// 5. INTERACTION (ZERO HINTS — PURE DIRECT AFFORDANCE)
// ============================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let rotY = 0, rotX = 0, targetRotY = 0, targetRotX = 0;
let lastViewInteractAt = 0;
let isDragging = false, dragMoved = false, downX = 0, downY = 0;
let activeBtn = null, hoveredBtnGroup = null;

function updatePointer(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

renderer.domElement.addEventListener('contextmenu', (e) => {
  if (screen === 'mines') e.preventDefault();
});
renderer.domElement.addEventListener('dblclick', (e) => {
  if (screen !== 'mines' || minSetupMode) return;
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(lcdMesh, false);
  if (hits.length > 0 && hits[0].uv) {
    const cellHit = _hitMineCellFromUV(hits[0].uv.x, hits[0].uv.y);
    if (cellHit) chordMineCell(cellHit.r, cellHit.c);
  }
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  updatePointer(e);
  downX = e.clientX; downY = e.clientY; dragMoved = false;
  raycaster.setFromCamera(pointer, camera);
  if (screen === 'mochi_booth' && window._boothPointerDown && window._boothPointerDown(raycaster)) {
    return;
  }
  if (screen === 'calendar' && window._calPointerDown && window._calPointerDown(raycaster)) {
    return;
  }
  if (e.button === 2 && screen === 'mines' && !minSetupMode) {
    const hits = raycaster.intersectObject(lcdMesh, false);
    if (hits.length > 0 && hits[0].uv) {
      const cellHit = _hitMineCellFromUV(hits[0].uv.x, hits[0].uv.y);
      if (cellHit) { rightClickMineCell(cellHit.r, cellHit.c); return; }
    }
    return;
  }

  const _btnMode = (getActiveShellSpec() || {}).btnMode || 'classic'; const activeBtnMeshes = buttonMeshes.filter(m => m.userData.shellMode === _btnMode);
  const btnHits = raycaster.intersectObjects(activeBtnMeshes, false);
  if (btnHits.length > 0) {
    const bg = btnHits[0].object.userData.btnGroup;
    bg.userData.targetZ = bg.userData.baseZ - 0.042;
    bg.userData.targetScale = 0.94;
    clearTimeout(window._btnHintTimer); window._btnHintId = null; const bh2 = document.getElementById('btnHintTooltip'); if (bh2) bh2.classList.remove('show');
    activeBtn = bg;
    return;
  }
  isDragging = true;
  stageEl.classList.add('dragging');
});

window.addEventListener('pointermove', (e) => {
  updatePointer(e);
  if (screen === 'mochi_booth' && window._boothPointerMove) {
    raycaster.setFromCamera(pointer, camera);
    if (window._boothPointerMove(raycaster)) return;
  }
  if (screen === 'calendar' && window._isCalDraggingTear && window._isCalDraggingTear() && window._calPointerMove) {
    raycaster.setFromCamera(pointer, camera);
    if (window._calPointerMove(raycaster)) return;
  }
  if (isDragging) {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4) dragMoved = true;
    clearTimeout(window._btnHintTimer); window._btnHintId = null; const bh = document.getElementById('btnHintTooltip'); if (bh) bh.classList.remove('show');
    targetRotY = Math.max(-0.78, Math.min(0.78, targetRotY + e.movementX * 0.007));
    targetRotX = Math.max(-0.48, Math.min(0.48, targetRotX + e.movementY * 0.007));
    lastViewInteractAt = performance.now();
    charmVel = Math.max(-4.0, Math.min(4.0, charmVel - e.movementX * 0.018)); charmPitchVel = Math.max(-3.0, Math.min(3.0, charmPitchVel + e.movementY * 0.014));
    return;
  }
  raycaster.setFromCamera(pointer, camera);

  const lcdHits = raycaster.intersectObject(lcdMesh, false);
  hoveredHotspotId = null;
  const wasLcdInside = lcdPointer.inside;
  if (lcdHits.length > 0 && lcdHits[0].uv) {
    const lx = lcdHits[0].uv.x * W, ly = (1 - lcdHits[0].uv.y) * H;
    lcdPointer = { inside: true, x: lx, y: ly };
    if (screen === 'mini_tv' && !wasLcdInside) lcdDirty = true;
    if (screen === 'catch' && catchRun) catchX = Math.max(48, Math.min(W - 48, lx));
    for (let i = touchHotspots.length - 1; i >= 0; i--) {
      const h = touchHotspots[i];
      if (lx >= h.x && lx <= h.x + h.w && ly >= h.y && ly <= h.y + h.h) { hoveredHotspotId = h.id; break; }
    }
  } else {
    lcdPointer.inside = false;
    if (screen === 'mini_tv' && wasLcdInside) {
      miniTv.hudUntil = 0;
      lcdDirty = true;
    }
  }

  const _btnMode = (getActiveShellSpec() || {}).btnMode || 'classic'; const activeBtnMeshes = buttonMeshes.filter(m => m.userData.shellMode === _btnMode);
  const btnHits = raycaster.intersectObjects(activeBtnMeshes, false);
  if (hoveredBtnGroup && (!btnHits.length || btnHits[0].object.userData.btnGroup !== hoveredBtnGroup)) {
    hoveredBtnGroup.userData.mat.emissive.setHex(0x000000);
    hoveredBtnGroup.userData.mat.emissiveIntensity = 0;
    hoveredBtnGroup = null;
  }

  const btnHintEl = document.getElementById('btnHintTooltip');
  const isRetroHints = (getEffectiveModelKey() === 'retro_pro');
  const BTN_HINTS = isTvModelActive ? {
    1: '🍙 Chăm sóc (rời Mini TV)',
    6: '🍅 Focus Pomodoro & Task Board',
    11: '⊞ Menu (Game · Shop · Hồ sơ)',
    7: '💬 Chat AI với Mochi',
    4: '🏠 Home / Quay lại màn hình vừa rời',
    tv_play: '⏯ Phát / Tạm dừng Mini TV',
    tv_mute: '🔇 Tắt / Bật tiếng',
    tv_seek_fwd: '⏩ Tua tới +10s',
    tv_boss: '🕶️ Boss Key (Ẩn nhanh TV)'
  } : isRetroHints ? {
    1:  '🍙 Cho ăn & Uống nước',
    2:  '♥ Vuốt ve Mochi',
    3:  '🚿 Tắm & Lau kính',
    4:  '🏠 Home / Quay lại chỗ vừa rời (hoặc Ngủ)',
    5:  '🎮 Mini-game',
    6:  '🍅 Task Board & Pomodoro',
    7:  '💬 Chat AI với Mochi',
    8:  '⭐ Nhiệm vụ, Chỉ số & Dex',
    9:  '🎨 Tùy chỉnh ngoại hình',
    10: '🖼 Đổi phông nền (12 cảnh)',
    11: '🛍️ Shop, Hào quang & Vỏ 3D',
    12: '🎵 Máy hát đĩa / Menu'
  } : {
    1:  '🍙 Chăm sóc (Ăn · Uống · Tắm · Ngủ)',
    6:  '🍅 Focus Pomodoro & Task Board',
    7:  '💬 Chat AI với Mochi',
    11: '⊞ Menu (Game · Shop · Hồ sơ)',
    4:  '🏠 Home / Quay lại màn hình vừa rời'
  };
  if (btnHits.length > 0) {
    hoveredBtnGroup = btnHits[0].object.userData.btnGroup;
    if (hoveredBtnGroup.userData.mat && hoveredBtnGroup.userData.mat.emissive) {
      hoveredBtnGroup.userData.mat.emissive.setHex(0xffffff);
      hoveredBtnGroup.userData.mat.emissiveIntensity = 0.20;
    }
    stageEl.classList.add('hover-btn');
    if (btnHintEl) {
      const bid = hoveredBtnGroup.userData.def && hoveredBtnGroup.userData.def.id;
      const label = BTN_HINTS[bid] || '';
      window._btnHintPos = {
        x: Math.max(84, Math.min(window.innerWidth - 84, e.clientX)),
        y: Math.max(36, e.clientY)
      };
      btnHintEl.style.left = window._btnHintPos.x + 'px';
      btnHintEl.style.top = window._btnHintPos.y + 'px';
      if (bid !== window._btnHintId) {
        clearTimeout(window._btnHintTimer);
        btnHintEl.classList.remove('show');
        window._btnHintId = bid;
        if (label) {
          window._btnHintTimer = setTimeout(() => {
            if (window._btnHintId === bid && hoveredBtnGroup && hoveredBtnGroup.userData.def && hoveredBtnGroup.userData.def.id === bid) {
              btnHintEl.textContent = label;
              if (window._btnHintPos) {
                btnHintEl.style.left = window._btnHintPos.x + 'px';
                btnHintEl.style.top = window._btnHintPos.y + 'px';
              }
              btnHintEl.classList.add('show');
            }
          }, 1500);
        }
      }
    }
  } else {
    clearTimeout(window._btnHintTimer);
    window._btnHintId = null;
    if (btnHintEl) btnHintEl.classList.remove('show');
    if (lcdPointer.inside) stageEl.classList.add('hover-btn');
    else stageEl.classList.remove('hover-btn');
  }
});

window.addEventListener('pointerup', (e) => {
  if (screen === 'mochi_booth' && window._boothPointerUp) window._boothPointerUp();
  if (window._calPointerUp && window._calPointerUp()) return;
  if (activeBtn) {
    activeBtn.userData.targetZ = activeBtn.userData.baseZ;
    activeBtn.userData.targetScale = 1.0;
    if (activeBtn.userData.isKnob) retroKnobTargetRot -= Math.PI * 0.35;
    if (activeBtn.userData.isTvKnob) activeBtn.userData.targetKnobRot -= Math.PI * 0.35;
    triggerButton(activeBtn.userData.def.id);
    activeBtn = null;
    return;
  }
  const wasDrag = isDragging;
  isDragging = false;
  stageEl.classList.remove('dragging');
  if (wasDrag && !dragMoved) {
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const lcdHits = raycaster.intersectObject(lcdMesh, false);
    if (lcdHits.length > 0 && lcdHits[0].uv) {
      handleLcdTap(lcdHits[0].uv.x, lcdHits[0].uv.y);
    }
  }
});
renderer.domElement.style.touchAction = 'none';
function _releaseActiveBtn() {
  if (window._calPointerUp) window._calPointerUp();
  if (activeBtn) {
    activeBtn.userData.targetZ = activeBtn.userData.baseZ;
    activeBtn.userData.targetScale = 1.0;
    activeBtn = null;
  }
  isDragging = false;
  stageEl.classList.remove('dragging');
}
window.addEventListener('pointercancel', _releaseActiveBtn);
window.addEventListener('blur', _releaseActiveBtn);

let zoomFactor = 1.0;
renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (screen === 'chat' && lcdPointer.inside) {
    chatScroll = Math.max(0, Math.min(chatMaxScroll, chatScroll - e.deltaY * 0.45));
    lastLcdDraw = 0;
    return;
  }
  if (screen === 'customize' && lcdPointer.inside) {
    customScroll = Math.max(0, Math.min(customMaxScroll, customScroll + e.deltaY * 0.45));
    lastLcdDraw = 0;
    return;
  }
  zoomFactor = Math.max(0.85, Math.min(1.55, zoomFactor - e.deltaY * 0.0012));
  lastViewInteractAt = performance.now();
  onResize();
}, { passive: false });

renderer.domElement.addEventListener('dblclick', () => {
  targetRotX = 0; targetRotY = 0; zoomFactor = 1.0; onResize(); impulseCharms(0.18);
});

const SHELL_COLORS = {
  mint: 0x14b89c, sky_blue: 0x8ec5ff, coral: 0xf2776b, lavender: 0x9d83f2, cream: 0xe6d7bc,
  matcha_shell: 0x84cc16, taro_shell: 0xc084fc, coral_shell: 0xfb7185, midnight_shell: 0x1e3a8a,
  sakura_shell: 0xf472b6, cyber_shell: 0x1e293b, gold_shell: 0xeab308, holo_shell: 0xcbd5e1,
  sunset_grad: 0xf97316, cotton_grad: 0xf9a8d4, aurora_grad: 0x06b6d4, vapor_grad: 0xec4899,
  sticker_kawaii: 0xfbcfe8, sticker_boba: 0xd6b287, sticker_saigon: 0x14b8a6, sticker_y2k: 0x38bdf8,
  retro_pro: 0x94a3b8
};
const SEAM_COLORS = {
  mint: 0x0b6b5a, sky_blue: 0x3b82f6, coral: 0x99352c, lavender: 0x563fb0, cream: 0xa6977c,
  matcha_shell: 0x4d7c0f, taro_shell: 0x7e22ce, coral_shell: 0xbe123c, midnight_shell: 0x0f172a,
  sakura_shell: 0x9d174d, cyber_shell: 0x14b8a6, gold_shell: 0x854d0e, holo_shell: 0x64748b,
  sunset_grad: 0x9a3412, cotton_grad: 0xbe185d, aurora_grad: 0x0f766e, vapor_grad: 0x6d28d9,
  sticker_kawaii: 0xdb2777, sticker_boba: 0x78350f, sticker_saigon: 0x0f766e, sticker_y2k: 0x4f46e5,
  retro_pro: 0x334155
};

const _shellGradTexCache = {};
function getShellGradientTexture(colors) {
  const key = colors.join(',');
  if (_shellGradTexCache[key]) return _shellGradTexCache[key];
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 256, 256);
  colors.forEach((col, i) => grd.addColorStop(i / Math.max(1, colors.length - 1), col));
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  _shellGradTexCache[key] = tex;
  return tex;
}

// Cute 3D Die-Cut Glossy Vinyl Stickers placed cleanly on Classic faceplate corners & rims
const shellStickerGroup = new THREE.Group();
deviceGroup.add(shellStickerGroup);
const _stickerTexCache = {};
function drawStickerArt(g, kind) {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const INK = '#241c18';

  if (kind === 'star_kawaii') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 === 0 ? 78 : 40;
      const x = 128 + Math.cos(a) * r, y = 132 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = '#fde047'; g.fill();
    g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    // Kawaii face
    g.fillStyle = INK;
    g.beginPath(); g.arc(108, 126, 7, 0, Math.PI * 2); g.arc(148, 126, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fb7185';
    g.beginPath(); g.ellipse(94, 138, 10, 6, 0, 0, Math.PI * 2); g.ellipse(162, 138, 10, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(128, 134, 9, 0.15 * Math.PI, 0.85 * Math.PI); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  } else if (kind === 'strawberry') {
    // Plump berry body
    g.beginPath();
    g.moveTo(128, 206);
    g.bezierCurveTo(64, 182, 54, 102, 86, 80);
    g.quadraticCurveTo(128, 64, 170, 80);
    g.bezierCurveTo(202, 102, 192, 182, 128, 206);
    g.closePath();
    g.fillStyle = '#f43f5e'; g.fill();
    g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    // Seeds
    g.fillStyle = '#fef08a';
    [[102, 118], [128, 112], [154, 118], [94, 148], [128, 144], [160, 148], [112, 176], [144, 176]].forEach(([x, y]) => {
      g.beginPath(); g.ellipse(x, y, 4, 6, 0, 0, Math.PI * 2); g.fill();
    });
    // Green leafy crown
    g.beginPath();
    g.moveTo(78, 86); g.lineTo(106, 72); g.lineTo(128, 46); g.lineTo(150, 72); g.lineTo(178, 86);
    g.lineTo(150, 96); g.lineTo(128, 84); g.lineTo(106, 96); g.closePath();
    g.fillStyle = '#22c55e'; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
  } else if (kind === 'cat_paw') {
    const pads = [[80, 102, 22, 26, -0.3], [112, 78, 21, 26, -0.1], [148, 78, 21, 26, 0.1], [178, 104, 22, 26, 0.3]];
    // Outer paw contour
    g.fillStyle = '#fff1f2'; g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.ellipse(128, 152, 66, 52, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    pads.forEach(([x, y, rx, ry, rot]) => {
      g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); g.stroke();
    });
    // Pink toe beans
    g.fillStyle = '#fb7185';
    g.beginPath(); g.ellipse(128, 158, 38, 28, 0, 0, Math.PI * 2); g.fill();
    pads.forEach(([x, y, rx, ry, rot]) => {
      g.beginPath(); g.ellipse(x, y, rx * 0.56, ry * 0.56, rot, 0, Math.PI * 2); g.fill();
    });
  } else if (kind === 'cloud_smile') {
    g.beginPath();
    g.arc(92, 138, 38, Math.PI * 0.5, Math.PI * 1.45);
    g.arc(128, 106, 44, Math.PI * 1.05, Math.PI * 1.95);
    g.arc(166, 138, 36, Math.PI * 1.55, Math.PI * 0.5);
    g.closePath();
    g.fillStyle = '#e0f2fe'; g.fill();
    g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    g.fillStyle = INK;
    g.beginPath(); g.arc(110, 136, 6, 0, Math.PI * 2); g.arc(146, 136, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f9a8d4';
    g.beginPath(); g.ellipse(96, 146, 9, 5, 0, 0, Math.PI * 2); g.ellipse(160, 146, 9, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(128, 142, 8, 0.15 * Math.PI, 0.85 * Math.PI); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  } else if (kind === 'boba_cup') {
    // Green straw
    g.fillStyle = '#10b981'; g.strokeStyle = INK; g.lineWidth = 8;
    g.beginPath(); g.roundRect(126, 36, 18, 66, 6); g.fill(); g.stroke();
    // Dome lid
    g.fillStyle = '#f8fafc';
    g.beginPath(); g.arc(128, 102, 54, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
    // Cup body
    g.beginPath();
    g.moveTo(76, 102); g.lineTo(180, 102); g.lineTo(164, 210); g.lineTo(92, 210); g.closePath();
    g.fillStyle = '#d6a46e'; g.fill(); g.stroke();
    // Milk cream wave
    g.fillStyle = '#fef3c7';
    g.beginPath(); g.moveTo(78, 104); g.lineTo(178, 104); g.lineTo(174, 132); g.quadraticCurveTo(128, 146, 82, 132); g.closePath(); g.fill();
    // Tapioca pearls
    g.fillStyle = '#291c14';
    [[106, 194], [128, 196], [150, 194], [116, 178], [140, 178]].forEach(([x, y]) => {
      g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
    });
    // Lid rim
    g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(68, 94, 120, 16, 8); g.fill(); g.stroke();
  } else if (kind === 'flan') {
    // Plate
    g.fillStyle = '#e0f2fe'; g.strokeStyle = INK; g.lineWidth = 8;
    g.beginPath(); g.ellipse(128, 192, 74, 20, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    // Pudding trapezoid
    g.beginPath();
    g.moveTo(86, 102); g.lineTo(170, 102); g.lineTo(186, 186); g.lineTo(70, 186); g.closePath();
    g.fillStyle = '#fde047'; g.fill(); g.stroke();
    // Caramel syrup cap
    g.beginPath();
    g.moveTo(84, 102); g.quadraticCurveTo(128, 84, 172, 102);
    g.lineTo(174, 126); g.quadraticCurveTo(156, 144, 144, 124);
    g.quadraticCurveTo(128, 148, 112, 124); g.quadraticCurveTo(96, 142, 82, 124); g.closePath();
    g.fillStyle = '#92400e'; g.fill(); g.stroke();
  } else if (kind === 'ca_phe') {
    // Vietnamese iced milk coffee glass (Cà phê sữa đá)
    g.beginPath();
    g.moveTo(78, 64); g.lineTo(178, 64); g.lineTo(164, 210); g.lineTo(92, 210); g.closePath();
    g.fillStyle = '#78350f'; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    // Condensed milk bottom layer
    g.beginPath();
    g.moveTo(88, 164); g.lineTo(168, 164); g.lineTo(162, 206); g.lineTo(94, 206); g.closePath();
    g.fillStyle = '#fef3c7'; g.fill();
    // Ice cubes floating on top
    g.fillStyle = 'rgba(224,242,254,0.88)'; g.lineWidth = 5;
    [[92, 78, 30, 26], [130, 74, 32, 28], [108, 106, 30, 24]].forEach(([x, y, w, h]) => {
      g.beginPath(); g.roundRect(x, y, w, h, 5); g.fill(); g.stroke();
    });
    // Green straw
    g.fillStyle = '#22c55e'; g.lineWidth = 7;
    g.beginPath(); g.roundRect(142, 34, 14, 52, 4); g.fill(); g.stroke();
  } else if (kind === 'banh_mi') {
    g.save();
    g.translate(128, 128); g.rotate(-0.32);
    g.fillStyle = '#f59e0b'; g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.ellipse(0, 0, 84, 42, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    // Crust slashes
    g.strokeStyle = '#fde68a'; g.lineWidth = 7;
    [-38, -6, 26].forEach(x => { g.beginPath(); g.moveTo(x - 10, -24); g.lineTo(x + 14, 6); g.stroke(); });
    // Cilantro & chili peek
    g.fillStyle = '#22c55e';
    g.beginPath(); g.arc(-32, -26, 12, 0, Math.PI * 2); g.arc(10, -28, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ef4444';
    g.beginPath(); g.ellipse(36, -24, 12, 6, 0.3, 0, Math.PI * 2); g.fill();
    g.restore();
  } else if (kind === 'vn_star') {
    g.fillStyle = '#dc2626'; g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.roundRect(48, 74, 160, 108, 18); g.fill(); g.stroke();
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 === 0 ? 40 : 16;
      const x = 128 + Math.cos(a) * r, y = 130 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = '#facc15'; g.fill();
  } else if (kind === 'frog_cute') {
    g.fillStyle = '#4ade80'; g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.arc(88, 90, 26, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(168, 90, 26, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(128, 142, 72, 54, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(88, 90, 14, 0, Math.PI * 2); g.arc(168, 90, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = INK;
    g.beginPath(); g.arc(90, 90, 7, 0, Math.PI * 2); g.arc(166, 90, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fb7185';
    g.beginPath(); g.ellipse(84, 148, 12, 7, 0, 0, Math.PI * 2); g.ellipse(172, 148, 12, 7, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(128, 146, 18, 0.1 * Math.PI, 0.9 * Math.PI); g.lineWidth = 6; g.stroke();
  } else if (kind === 'smile_flower') {
    g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 8;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      g.beginPath(); g.arc(128 + Math.cos(a) * 48, 128 + Math.sin(a) * 48, 28, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.fillStyle = '#facc15';
    g.beginPath(); g.arc(128, 128, 36, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = INK;
    g.beginPath(); g.arc(116, 122, 5, 0, Math.PI * 2); g.arc(140, 122, 5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(128, 128, 12, 0.15 * Math.PI, 0.85 * Math.PI); g.lineWidth = 5; g.stroke();
  } else if (kind === 'bolt_y2k') {
    g.beginPath();
    g.moveTo(148, 42); g.lineTo(74, 138); g.lineTo(124, 138);
    g.lineTo(106, 214); g.lineTo(184, 114); g.lineTo(134, 114); g.closePath();
    const gr = g.createLinearGradient(74, 42, 184, 214);
    gr.addColorStop(0, '#fde047'); gr.addColorStop(1, '#38bdf8');
    g.fillStyle = gr; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  } else if (kind === 'sparkle_y2k') {
    const drawStar4 = (cx, cy, r, col) => {
      g.beginPath();
      g.moveTo(cx, cy - r); g.quadraticCurveTo(cx, cy, cx + r, cy);
      g.quadraticCurveTo(cx, cy, cx, cy + r); g.quadraticCurveTo(cx, cy, cx - r, cy);
      g.quadraticCurveTo(cx, cy, cx, cy - r); g.closePath();
      g.fillStyle = col; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
    };
    drawStar4(118, 132, 72, '#c084fc');
    drawStar4(178, 80, 32, '#38bdf8');
  } else if (kind === 'disc_cd') {
    const gr = g.createLinearGradient(58, 58, 198, 198);
    gr.addColorStop(0, '#bae6fd'); gr.addColorStop(0.4, '#f5d0fe'); gr.addColorStop(0.7, '#fef08a'); gr.addColorStop(1, '#a5f3fc');
    g.beginPath(); g.arc(128, 128, 74, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.arc(128, 128, 22, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.stroke();
  } else {
    // heart_pixel
    g.beginPath();
    g.moveTo(128, 198);
    g.bezierCurveTo(54, 146, 52, 76, 94, 68);
    g.bezierCurveTo(114, 64, 124, 82, 128, 94);
    g.bezierCurveTo(132, 82, 142, 64, 162, 68);
    g.bezierCurveTo(204, 76, 202, 146, 128, 198);
    g.closePath();
    g.fillStyle = '#ec4899'; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.ellipse(96, 102, 14, 8, -0.5, 0, Math.PI * 2); g.fill();
  }
}

function getStickerTexture(kind) {
  if (_stickerTexCache[kind]) return _stickerTexCache[kind];
  // 1. Render crisp vector artwork onto offscreen canvas
  const art = document.createElement('canvas');
  art.width = 256; art.height = 256;
  drawStickerArt(art.getContext('2d'), kind);

  // 2. Build solid white silhouette for authentic contour-hugging die-cut vinyl border!
  const sil = document.createElement('canvas');
  sil.width = 256; sil.height = 256;
  const sg = sil.getContext('2d');
  sg.drawImage(art, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = '#ffffff';
  sg.fillRect(0, 0, 256, 256);

  // 3. Composite: soft contact shadow + 16-angle white die-cut outline + crisp artwork + subtle vinyl gloss
  const out = document.createElement('canvas');
  out.width = 256; out.height = 256;
  const og = out.getContext('2d');
  og.save();
  og.shadowColor = 'rgba(15,23,42,0.28)';
  og.shadowBlur = 10;
  og.shadowOffsetY = 5;
  const pad = 13;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    og.drawImage(sil, Math.cos(a) * pad, Math.sin(a) * pad);
  }
  og.restore();
  // Second crisp white pass without shadow blur
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    og.drawImage(sil, Math.cos(a) * pad, Math.sin(a) * pad);
  }
  og.drawImage(art, 0, 0);

  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  _stickerTexCache[kind] = tex;
  return tex;
}

function rebuildShellStickers(meta, effModel = null) {
  while (shellStickerGroup.children.length) {
    const ch = shellStickerGroup.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) ch.material.dispose();
  }
  if (!meta || !meta.stickers || !meta.stickers.length) return;
  const mKey = effModel || getEffectiveModelKey();
  // Bold, flush stickers strictly inside open flat zones (zero overlap with LCD, buttons, or chrome bezels!)
  const SPOTS_BY_MODEL = {
    classic: [
      { x:  2.46, y: -1.04, z:  0.721, rot: -0.18, sz: 0.56 },
      { x:  2.52, y:  1.15, z:  0.721, rot:  0.20, sz: 0.46 },
      { x:  1.42, y: -1.24, z:  0.721, rot:  0.16, sz: 0.42 },
      { x: -1.08, y:  0.34, z: -0.506, rot:  0.14, sz: 1.15, back: true },
      { x:  1.06, y: -0.30, z: -0.506, rot: -0.16, sz: 1.08, back: true },
    ],
    desk_pc: [
      { x: -1.35,  y: -1.70, z:  2.166, rot:  0.08, sz: 0.24 },
      { x:  2.169, y:  0.74, z:  0.08,  rot: -0.10, sz: 0.98, rotY:  Math.PI / 2 },
      { x: -2.169, y:  0.86, z:  0.06,  rot:  0.12, sz: 0.96, rotY: -Math.PI / 2 },
      { x:  1.32,  y:  2.400, z: 0.20,  rot: -0.14, sz: 0.72, rotX: -Math.PI / 2 },
      { x: -0.82,  y:  0.96, z: -1.846, rot:  0.14, sz: 1.05, back: true },
    ],
    crystal_heart: [
      { x: -1.04, y: -1.64, z:  0.528, rot:  0.18, sz: 0.42 },
      { x:  1.04, y: -1.64, z:  0.528, rot: -0.18, sz: 0.42 },
      { x: -0.86, y:  0.56, z: -0.626, rot:  0.14, sz: 1.02, back: true },
      { x:  0.86, y:  0.40, z: -0.626, rot: -0.14, sz: 0.98, back: true },
      { x:  0.00, y: -0.96, z: -0.626, rot:  0.06, sz: 0.82, back: true },
    ],
    y2k_bear: [
      { x: -1.16, y: -0.56, z:  0.684, rot:  0.14, sz: 0.36 },
      { x:  1.16, y: -0.56, z:  0.684, rot: -0.14, sz: 0.36 },
      { x: -0.62, y:  0.80, z: -0.626, rot:  0.12, sz: 0.96, back: true },
      { x:  0.62, y:  0.62, z: -0.626, rot: -0.14, sz: 0.92, back: true },
      { x:  0.00, y: -1.12, z: -0.626, rot:  0.05, sz: 1.02, back: true },
    ],
    retro_pro: [
      { x: -1.44, y: -1.94, z:  0.371, rot: -0.16, sz: 0.52 },
      { x:  1.44, y: -1.94, z:  0.371, rot:  0.16, sz: 0.52 },
      { x:  0.00, y: -1.96, z:  0.371, rot:  0.06, sz: 0.46 },
      { x: -0.82, y:  0.44, z: -0.381, rot:  0.12, sz: 1.08, back: true },
      { x:  0.82, y: -0.56, z: -0.381, rot: -0.14, sz: 1.02, back: true },
    ],
    crt_tv: [
      { x:  1.96,  y: -1.50, z:  0.854, rot: -0.14, sz: 0.44 },
      { x: -1.68,  y: -1.56, z:  0.854, rot:  0.14, sz: 0.34 },
      { x:  2.874, y:  0.10, z:  0.04,  rot: -0.10, sz: 0.96, rotY:  Math.PI / 2 },
      { x: -1.55,  y:  1.914, z: 0.06,  rot:  0.12, sz: 0.84, rotX: -Math.PI / 2 },
      { x: -0.98,  y:  0.24, z: -1.654, rot:  0.12, sz: 1.06, back: true },
    ],
  };
  const spots = SPOTS_BY_MODEL[mKey] || SPOTS_BY_MODEL.classic;
  meta.stickers.forEach((kind, idx) => {
    if (idx >= spots.length) return;
    const sp = spots[idx];
    const geo = new THREE.PlaneGeometry(sp.sz, sp.sz);
    // Opaque alpha-cutout decal: writes cleanly to Z-buffer, sits 0.003 flush, NEVER flickers or disappears on rotation!
    const mat = new THREE.MeshBasicMaterial({
      map: getStickerTexture(kind),
      transparent: false,
      alphaTest: 0.18,
      depthTest: true,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -10,
      polygonOffsetUnits: -10,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(sp.x, sp.y, sp.z);
    m.rotation.set(0, 0, 0);
    if (sp.rotX) m.rotateX(sp.rotX);
    if (sp.rotY) m.rotateY(sp.rotY);
    else if (sp.back) m.rotateY(Math.PI);
    if (sp.rot) m.rotateZ(sp.rot);
    shellStickerGroup.add(m);
  });
}

function _applyColorToMat(mat, colorMeta, hexVal, isMetal, baseMetal, baseRough) {
  if (!mat) return;
  if (colorMeta && colorMeta.grad && colorMeta.grad.length >= 2) {
    mat.map = getShellGradientTexture(colorMeta.grad);
    mat.color.setHex(0xffffff);
  } else {
    mat.map = null;
    mat.color.setHex(hexVal);
  }
  mat.metalness = isMetal ? Math.max(0.58, baseMetal) : baseMetal;
  mat.roughness = isMetal ? Math.min(0.22, baseRough) : baseRough;
  mat.needsUpdate = true;
}

function applyShellAppearance(modelId, colorId, stickerId) {
  if (!_sceneReady) {
    _pendingShellAppearance = [modelId, colorId, stickerId];
    return;
  }
  const mKey = ALL_SHELL_MODELS.some(x => x.id === modelId) ? modelId : (currentModelKey || 'classic');
  const cKey = (colorId && SHELL_COLORS[colorId]) ? colorId : (currentColorKey || 'mint');
  const sKey = ALL_SHELL_STICKERS.some(x => x.id === stickerId) ? stickerId : (currentStickerKey || 'none');

  currentModelKey = mKey;
  currentColorKey = cKey;
  currentStickerKey = sKey;
  currentShellKey = (mKey === 'retro_pro') ? 'retro_pro' : cKey;

  const cMeta = ALL_SHELL_COLORS.find(x => x.id === cKey);
  const sMeta = ALL_SHELL_STICKERS.find(x => x.id === sKey);
  const isMetal = (cKey === 'gold_shell' || cKey === 'holo_shell');
  const hexVal = SHELL_COLORS[cKey] || 0x14b89c;

  // Tint every registered & healthy shell via its own isolated handler
  for (const k in SHELL_REGISTRY) {
    const r = SHELL_REGISTRY[k];
    if (r && r.builtOk && typeof r.applyTint === 'function') {
      try { r.applyTint(cMeta, hexVal, isMetal, cKey); }
      catch (err) { console.error('[Mochi Tint:' + k + ']', err); }
    }
  }

  syncDeviceModelForScreen();
  if (screen === 'mochi_booth' && window._boothAnimTick) window._boothAnimTick(now, dt);
  rebuildShellStickers(sMeta, getEffectiveModelKey());

  document.querySelectorAll('.swatch').forEach(s => s.classList.toggle('active', s.dataset.shell === cKey));
  try {
    localStorage.setItem('pocket_pet_3d_shell_v2', JSON.stringify({ m: mKey, c: cKey, s: sKey }));
  } catch (e) {}
  if (typeof onResize === 'function') onResize();
}

function applyShellColor(key) {
  if (ALL_SHELL_MODELS.some(x => x.id === key)) applyShellAppearance(key, currentColorKey, currentStickerKey);
  else if (ALL_SHELL_STICKERS.some(x => x.id === key)) applyShellAppearance(currentModelKey, currentColorKey, key);
  else applyShellAppearance(currentModelKey, key, currentStickerKey);
}

// Mark 3D scene & all registries ready, then hydrate initial shell state (zero TDZ risk)
_sceneReady = true;
{
  let initM = (S && S.pet && S.pet.equipped_model) || 'classic';
  let initC = (S && S.pet && S.pet.equipped_color) || 'mint';
  let initS = (S && S.pet && S.pet.equipped_sticker) || 'none';
  try {
    const saved = JSON.parse(localStorage.getItem('pocket_pet_3d_shell_v2') || 'null');
    if (saved && typeof saved === 'object') {
      if (!S?.pet?.equipped_model && saved.m) initM = saved.m;
      if (!S?.pet?.equipped_color && saved.c) initC = saved.c;
      if (!S?.pet?.equipped_sticker && saved.s) initS = saved.s;
    }
  } catch (_) {}
  if (_pendingShellAppearance) {
    const [pm, pc, ps] = _pendingShellAppearance;
    _pendingShellAppearance = null;
    applyShellAppearance(pm || initM, pc || initC, ps || initS);
  } else {
    applyShellAppearance(initM, initC, initS);
  }
}
document.querySelectorAll('.swatch').forEach((el) => {
  el.addEventListener('click', () => {
    sfx('click');
    const sh = el.dataset.shell;
    applyShellColor(sh);
    if (S && S.pet) S.pet.equipped_shell = sh;
    runBackend('equip_shell ' + sh);
    impulseCharms(0.16);
  });
});



window.addEventListener('keydown', (e) => {
  if (document.activeElement === chatInput) return;
  const k = e.key.toLowerCase();
  if (screen === 'dino' && (k === ' ' || k === 'arrowup' || k === 'w')) { e.preventDefault(); jumpDino(); }
  else if (screen === 'flappy' && (k === ' ' || k === 'arrowup' || k === 'w')) { e.preventDefault(); flapMochi(); }
  else if (screen === 'snake') {
    if (k === 'arrowup' || k === 'w') { e.preventDefault(); setSnakeDir(0, -1); }
    else if (k === 'arrowdown' || k === 's') { e.preventDefault(); setSnakeDir(0, 1); }
    else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); setSnakeDir(-1, 0); }
    else if (k === 'arrowright' || k === 'd') { e.preventDefault(); setSnakeDir(1, 0); }
    else if (k === 'escape') { snakeRun = false; goHome(); }
  }
  else if (screen === 'g2048') {
    if (k === 'arrowup' || k === 'w') { e.preventDefault(); move2048('up'); }
    else if (k === 'arrowdown' || k === 's') { e.preventDefault(); move2048('down'); }
    else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); move2048('left'); }
    else if (k === 'arrowright' || k === 'd') { e.preventDefault(); move2048('right'); }
    else if (k === 'escape') { goHome(); }
  }
  else if (screen === 'sudoku') {
    if (sudSetupMode) {
      if (k === 'escape') { goHome(); }
    } else {
      if (k === 'arrowup' || k === 'w') { e.preventDefault(); sudSel.r = (sudSel.r + 8) % 9; lcdDirty = true; }
      else if (k === 'arrowdown' || k === 's') { e.preventDefault(); sudSel.r = (sudSel.r + 1) % 9; lcdDirty = true; }
      else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); sudSel.c = (sudSel.c + 8) % 9; lcdDirty = true; }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); sudSel.c = (sudSel.c + 1) % 9; lcdDirty = true; }
      else if (k === 'n' || k === ' ') { e.preventDefault(); sudNoteMode = !sudNoteMode; lcdDirty = true; sfx('click'); }
      else if (k >= '1' && k <= '9') { e.preventDefault(); setSudokuCell(parseInt(k, 10)); }
      else if (k === 'backspace' || k === 'delete' || k === '0') { e.preventDefault(); setSudokuCell(0); }
      else if (k === 'p') { e.preventDefault(); if (!sudWon && !sudOver) { sudPaused = !sudPaused; sudLastTickAt = performance.now(); lcdDirty = true; sfx('click'); } }
      else if (k === 'escape') { goHome(); }
    }
  }
  else if (screen === 'tetris') {
    if (k === 'arrowleft' || k === 'a') { e.preventDefault(); tetMove(-1, 0); }
    else if (k === 'arrowright' || k === 'd') { e.preventDefault(); tetMove(1, 0); }
    else if (k === 'arrowdown' || k === 's') { e.preventDefault(); tetMove(0, 1); }
    else if (k === 'arrowup' || k === 'w') { e.preventDefault(); tetRotate(); }
    else if (k === ' ') { e.preventDefault(); tetHardDrop(); }
    else if (k === 'escape') { tetRun = false; goHome(); }
  }
  else if (screen === 'mines') {
    if (k === 'f' || k === ' ') { e.preventDefault(); minFlagMode = !minFlagMode; lcdDirty = true; sfx('click'); }
    else if (k === 'escape') { goHome(); }
  }
  else if (screen === 'guess') {
    if (k === 'arrowleft' || k === 'a') makeGuess('L');
    else if (k === 'arrowright' || k === 'd') makeGuess('R');
  } else if (screen === 'catch') {
    if (k === 'arrowleft' || k === 'a') catchX = Math.max(48, catchX - 52);
    else if (k === 'arrowright' || k === 'd') catchX = Math.min(W - 48, catchX + 52);
  } else if (k === 'escape' && screen !== 'main') {
    goHome();
  }
});

function onResize() {
  const rawW = window.innerWidth || (stageEl ? stageEl.clientWidth : 0) || 0;
  const rawH = window.innerHeight || (stageEl ? stageEl.clientHeight : 0) || 0;
  const w = Math.max(320, rawW);
  const h = Math.max(240, rawH);
  const aspect = w / h;
  camera.aspect = aspect;
  const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const hasCharms = activeCharms.length > 0;
  const camCfg = (getActiveShellSpec() && getActiveShellSpec().camera) ||
    { fitH: 3.84, fitW: 6.75, fitWCharms: 7.95, camX: -0.14, camXCharms: 0.28, camY: 0.02 };
  const zFitH = (camCfg.fitH * 0.5) / halfV;
  const zFitW = ((hasCharms ? camCfg.fitWCharms : camCfg.fitW) * 0.5) / (halfV * aspect);
  camera.position.set(
    hasCharms ? camCfg.camXCharms : camCfg.camX,
    camCfg.camY,
    Math.max(zFitH, zFitW) / zoomFactor
  );
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  lcdDirty = true;
}
window.addEventListener('resize', onResize);
if (typeof ResizeObserver !== 'undefined' && stageEl) {
  new ResizeObserver(() => onResize()).observe(stageEl);
}
setTimeout(onResize, 120); setTimeout(onResize, 450); setTimeout(onResize, 1000); window.addEventListener('load', onResize); setTimeout(() => MochiCoreBridge.getContext(), 900); setTimeout(hydrateSavedGamesFromBackend, 600); setTimeout(checkDailyFunFactOnBoot, 1500);
rebuildCharms();


window.MochiModules && window.MochiModules.markLoaded('13-interaction-stickers.js');
