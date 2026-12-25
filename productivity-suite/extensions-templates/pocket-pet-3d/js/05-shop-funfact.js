// ============================================================
// Pocket Pet 3D — Mochi | Module: 05-shop-funfact.js
// Unified Pixel Dressing Room Shop & Daily Fun Fact
// ============================================================
// ============================================================
// UNIFIED PIXEL DRESSING ROOM SHOP (Đồ đeo · Aura · Vỏ 3D · Cảnh)
// ============================================================
function drawShopSwatch(kind, id, col, cx, cy) {
  const K = '#2b221a';
  if (kind === 'acc') {
    if (id === 'none') {
      px(cx - 8, cy - 8, 16, 16, '#e2e8f0');
      px(cx - 6, cy - 2, 12, 4, '#64748b');
    } else if (id === 'bow') {
      px(cx - 10, cy - 6, 8, 12, '#ec4899'); px(cx + 2, cy - 6, 8, 12, '#ec4899');
      px(cx - 3, cy - 4, 6, 8, '#be185d');
    } else if (id === 'crown') {
      px(cx - 10, cy - 4, 20, 10, '#f59e0b');
      px(cx - 10, cy - 8, 4, 6, '#facc15'); px(cx - 2, cy - 10, 4, 8, '#facc15'); px(cx + 6, cy - 8, 4, 6, '#facc15');
      px(cx - 2, cy, 4, 4, '#ef4444');
    } else if (id === 'shades') {
      px(cx - 11, cy - 4, 22, 3, K);
      px(cx - 10, cy - 2, 8, 7, '#0f172a'); px(cx + 2, cy - 2, 8, 7, '#0f172a');
      px(cx - 8, cy, 3, 2, '#38bdf8'); px(cx + 4, cy, 3, 2, '#38bdf8');
    } else if (id === 'cap') {
      px(cx - 8, cy - 6, 14, 10, '#ef4444'); px(cx - 8, cy + 2, 20, 4, '#b91c1c');
      px(cx - 4, cy - 4, 6, 4, '#ffffff');
    } else if (id === 'headphones') {
      px(cx - 8, cy - 9, 16, 3, '#334155');
      px(cx - 10, cy - 6, 3, 12, '#334155'); px(cx + 7, cy - 6, 3, 12, '#334155');
      px(cx - 11, cy - 2, 5, 8, '#ef4444'); px(cx + 6, cy - 2, 5, 8, '#ef4444');
    } else if (id === 'halo') {
      px(cx - 10, cy - 4, 20, 8, '#facc15'); px(cx - 6, cy - 2, 12, 4, '#fffdf7');
    } else if (id === 'evisu') {
      px(cx - 9, cy - 7, 18, 14, '#1e3a8a'); px(cx - 6, cy - 1, 12, 3, '#facc15');
    } else if (id === 'baothu') {
      px(cx - 9, cy - 7, 18, 14, '#1e293b'); px(cx - 6, cy - 3, 12, 2, '#ef4444'); px(cx - 6, cy + 2, 12, 2, '#ffffff');
    } else if (id === 'phonglon') {
      px(cx - 10, cy + 2, 14, 3, '#94a3b8'); px(cx + 2, cy - 4, 9, 7, '#cbd5e1'); px(cx + 8, cy - 2, 4, 3, '#f8fafc');
    } else if (id === 'nonla') {
      px(cx - 11, cy + 2, 22, 4, '#eab308'); px(cx - 8, cy - 2, 16, 4, '#facc15'); px(cx - 4, cy - 6, 8, 4, '#fde047');
      px(cx - 6, cy + 6, 12, 4, '#16a34a');
    } else if (id === 'dieucay') {
      px(cx - 4, cy - 10, 6, 20, '#a16207'); px(cx - 2, cy - 8, 2, 16, '#ca8a04');
      px(cx + 2, cy - 8, 6, 4, '#e2e8f0');
    } else if (id === 'mu_coi') {
      px(cx - 10, cy + 1, 20, 4, '#4d7c0f'); px(cx - 8, cy - 6, 16, 7, '#3f6212');
      px(cx - 2, cy - 4, 4, 4, '#facc15');
    } else if (id === 'dep_lao') {
      px(cx - 6, cy - 9, 12, 18, '#f8fafc'); px(cx - 4, cy - 6, 8, 12, '#38bdf8');
      px(cx - 2, cy - 3, 4, 6, '#0284c7');
    } else if (id === 'hoa_toc') {
      px(cx - 11, cy - 4, 22, 8, '#dc2626'); px(cx - 5, cy - 2, 10, 4, '#fef08a');
    } else if (id === 'banhmi') {
      px(cx - 10, cy - 5, 20, 10, '#d97706'); px(cx - 8, cy - 3, 16, 3, '#fbbf24');
      px(cx - 7, cy + 1, 14, 3, '#22c55e'); px(cx - 2, cy, 4, 2, '#ef4444');
    } else if (id === 'xichvang') {
      px(cx - 9, cy - 6, 18, 4, '#eab308'); px(cx - 5, cy - 2, 10, 10, '#facc15');
      px(cx - 2, cy + 1, 4, 4, '#92400e');
    } else if (id === 'ao_mua') {
      px(cx - 9, cy - 7, 18, 14, '#c084fc'); px(cx - 5, cy - 3, 3, 3, '#ffffff'); px(cx + 2, cy + 2, 3, 3, '#ffffff');
    } else {
      px(cx - 8, cy - 6, 16, 12, '#facc15'); px(cx - 5, cy - 3, 4, 4, '#b45309'); px(cx + 1, cy + 1, 4, 4, '#b45309');
    }
  } else if (kind === 'aura') {
    px(cx - 9, cy - 9, 18, 18, K);
    px(cx - 7, cy - 7, 14, 14, id === 'none' ? '#e2e8f0' : col);
    px(cx - 4, cy - 4, 8, 8, '#ffffff');
    if (id !== 'none') {
      px(cx - 11, cy - 1, 2, 2, col); px(cx + 9, cy - 1, 2, 2, col);
    }
  } else if (kind === 'model') {
    if (id === 'y2k_bear') {
      px(cx - 7, cy - 10, 4, 3, col); px(cx + 3, cy - 10, 4, 3, col);
      px(cx - 3, cy - 11, 2, 2, '#94a3b8');
      px(cx - 7, cy - 8, 14, 18, K); px(cx - 6, cy - 7, 12, 16, col);
      px(cx - 5, cy - 6, 10, 8, '#0f172a');
      px(cx - 5, cy + 3, 2, 2, '#e87f6b'); px(cx + 3, cy + 3, 2, 2, '#ebd084');
      px(cx - 2, cy + 4, 4, 2, '#454850');
      px(cx - 4, cy + 6, 2, 2, '#8bcbb4'); px(cx + 2, cy + 6, 2, 2, '#a68ce8');
    } else if (id === 'crystal_heart') {
      px(cx - 8, cy - 8, 6, 4, col); px(cx + 2, cy - 8, 6, 4, col);
      px(cx - 10, cy - 5, 20, 7, col); px(cx - 8, cy + 2, 16, 4, col);
      px(cx - 5, cy + 6, 10, 3, col); px(cx - 2, cy + 9, 4, 2, col);
      px(cx - 7, cy - 5, 14, 6, '#0f172a');
      px(cx - 5, cy + 3, 2, 2, '#f27c72'); px(cx - 2, cy + 3, 2, 2, '#f5cf5b');
      px(cx + 1, cy + 3, 2, 2, '#6dd4b1'); px(cx + 4, cy + 3, 2, 2, '#b08ef5');
    } else if (id === 'desk_pc') {
      px(cx - 9, cy - 9, 18, 12, K); px(cx - 8, cy - 8, 16, 10, col);
      px(cx - 6, cy - 6, 12, 6, '#0f172a');
      px(cx - 10, cy + 3, 20, 6, K); px(cx - 9, cy + 4, 18, 4, '#f8f0dc');
      px(cx - 7, cy + 5, 2, 2, '#eb6f54'); px(cx - 4, cy + 5, 2, 2, '#f2be42');
      px(cx + 2, cy + 5, 5, 2, '#334155');
    } else if (id === 'crt_tv') {
      px(cx - 5, cy - 10, 2, 3, '#475569'); px(cx + 3, cy - 10, 2, 3, '#475569');
      px(cx - 10, cy - 7, 20, 15, K); px(cx - 9, cy - 6, 18, 13, col);
      px(cx - 7, cy - 4, 11, 9, '#0f172a'); px(cx + 6, cy - 3, 2, 2, '#334155'); px(cx + 6, cy + 1, 2, 2, '#334155');
    } else if (id === 'retro_pro') {
      px(cx - 7, cy - 10, 14, 20, K); px(cx - 6, cy - 9, 12, 18, col);
      px(cx - 4, cy - 7, 8, 6, '#0f172a'); px(cx - 4, cy + 2, 4, 4, '#334155'); px(cx + 2, cy + 3, 2, 2, '#ef4444');
    } else {
      px(cx - 10, cy - 7, 20, 14, K); px(cx - 9, cy - 6, 18, 12, col);
      px(cx - 7, cy - 4, 10, 8, '#0f172a'); px(cx + 5, cy - 3, 3, 3, '#eb6f54'); px(cx + 5, cy + 1, 3, 3, '#38c9b0');
    }
  } else if (kind === 'sticker') {
    if (id === 'none') {
      px(cx - 7, cy - 7, 14, 14, '#e2e8f0');
      px(cx - 5, cy - 1, 10, 2, '#64748b');
    } else {
      px(cx - 8, cy - 8, 16, 16, '#ffffff');
      px(cx - 6, cy - 6, 12, 12, col);
      px(cx - 2, cy - 2, 4, 4, '#fffbeb');
    }
  } else if (kind === 'shell') {
    // Mini handheld console silhouette with real gradient & sticker preview!
    const shMeta = ALL_VIP_SHELLS.find(s => s.id === id);
    px(cx - 12, cy - 8, 24, 16, K);
    if (shMeta && shMeta.grad && shMeta.grad.length >= 2) {
      const g = ctx.createLinearGradient(cx - 10, cy - 6, cx + 10, cy + 6);
      shMeta.grad.forEach((c, i) => g.addColorStop(i / (shMeta.grad.length - 1), c));
      ctx.fillStyle = g;
      ctx.fillRect(cx - 10, cy - 6, 20, 12);
    } else {
      px(cx - 10, cy - 6, 20, 12, col);
    }
    px(cx - 8, cy - 4, 10, 8, '#1e293b');
    px(cx + 4, cy - 3, 3, 3, '#ef7255'); px(cx + 4, cy + 1, 3, 3, '#f4be2d');
    if (shMeta && shMeta.stickers) {
      px(cx - 11, cy - 7, 5, 5, '#ffffff'); px(cx - 10, cy - 6, 3, 3, '#f43f5e');
      px(cx + 7, cy + 3, 5, 5, '#ffffff');  px(cx + 8, cy + 4, 3, 3, '#facc15');
    }
  } else if (kind === 'theme') {
    // Mini pixel landscape swatch
    px(cx - 11, cy - 8, 22, 16, K);
    px(cx - 9, cy - 6, 18, 7, col);
    px(cx - 9, cy + 1, 18, 5, '#1e293b');
    px(cx + 3, cy - 4, 4, 4, '#fffbeb');
  }
}

function drawUnifiedShop(tabId, now) {
  // Live Mochi Fitting Stage on LEFT (Mochi reacts live to equipped items & themes!)
  const targetX = 112;
  petX += (targetX - petX) * 0.18;
  petMoving = Math.abs(targetX - petX) > 3;
  drawMochi(petX, GROUND_Y - 24, now, false);

  // Live Coin Pill above Mochi on fitting stage
  const coinTxt = `${S.pet.coins} XU`;
  ctx.font = `900 14px ${SANS}`;
  const coinW = Math.max(84, Math.ceil(ctx.measureText(coinTxt).width) + 28);
  drawPixelCardBox(18, 56, coinW, 28, '#fef3c7', '#2b221a', '#fffbeb', 'rgba(43,34,26,0.22)', 2);
  px(26, 63, 12, 14, '#f59e0b'); px(28, 65, 8, 10, '#fde047');
  ctx.fillStyle = '#78350f';
  ctx.fillText(coinTxt, 44, 75);

  // RIGHT: Warm Pixel Cartridge Shop Panel (216..626)
  const rx = 216, ry = 52, rw = W - rx - 14, fh = H - ry - 10;
  drawPixelCardBox(rx, ry, rw, fh, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(28,22,17,0.34)', 4);

  // Header Bar
  const hh = 38;
  px(rx + 2, ry + 2, rw - 4, hh, '#7c3aed');
  px(rx + 2, ry + 2, rw - 4, 4, 'rgba(255,255,255,0.25)');
  px(rx + 2, ry + hh + 2, rw - 4, 2, '#2b221a');

  const bkB = { id: 'sh_back', x: rx + 8, y: ry + 7, w: 30, h: 28, action: () => { sfx('click'); screen = 'menu_hub'; } };
  touchHotspots.push(bkB);
  const bkH = hoveredHotspotId === 'sh_back';
  drawPixelCardBox(bkB.x, bkB.y, bkB.w, bkB.h, bkH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
  ctx.fillStyle = bkH ? '#2b221a' : '#ffffff'; ctx.font = `900 14px ${SANS}`;
  ctx.fillText('◀', bkB.x + 9, bkB.y + 19);

  ctx.fillStyle = '#ffffff'; ctx.font = `900 18px ${SANS}`;
  ctx.fillText('CỬA HÀNG', rx + 46, ry + 27);

  const closeB = { id: 'shop_close', x: rx + rw - 38, y: ry + 7, w: 30, h: 28, action: () => goHome() };
  touchHotspots.push(closeB);
  const cH = hoveredHotspotId === 'shop_close';
  drawPixelCardBox(closeB.x, closeB.y, closeB.w, closeB.h, cH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
  ctx.fillStyle = cH ? '#2b221a' : '#ffffff'; ctx.font = `900 14px ${SANS}`;
  ctx.fillText('✕', closeB.x + 9, closeB.y + 19);

  // 4 Clear Category Tabs (NEVER spend coins on tab switch!)
  const tabs = [
    { id: 'shop',   lbl: 'Đồ đeo' },
    { id: 'auras',  lbl: 'Aura' },
    { id: 'shells', lbl: 'Vỏ 3D' },
    { id: 'themes', lbl: 'Cảnh' },
  ];
  const tabGap = 6, tabY = ry + hh + 10, tabH = 30;
  const tabW = Math.floor((rw - 20 - tabGap * 3) / 4);
  tabs.forEach((tb, idx) => {
    const tx = rx + 10 + idx * (tabW + tabGap);
    const active = tabId === tb.id;
    const hov = hoveredHotspotId === 'shtab_' + tb.id;
    drawPixelCardBox(tx, tabY, tabW, tabH, active ? '#7c3aed' : (hov ? '#ffffff' : '#efe6d1'), '#2b221a', active ? 'rgba(255,255,255,0.28)' : '#fffdf7', 'rgba(43,34,26,0.16)', active ? 1 : 2);
    ctx.fillStyle = active ? '#ffffff' : '#2b221a'; ctx.font = `800 13px ${SANS}`;
    ctx.fillText(tb.lbl, tx + Math.round((tabW - ctx.measureText(tb.lbl).width) / 2), tabY + 19);
    touchHotspots.push({ id: 'shtab_' + tb.id, x: tx, y: tabY, w: tabW, h: tabH, action: () => { sfx('click'); screen = tb.id; lastLcdDraw = 0; } });
  });

  // Build unified item list for current tab
  let rawList = [];
  let perPage = 6;
  let curPage = 0;
  let setPage = () => {};
  if (tabId === 'shop') {
    rawList = [{ id: 'none', name: 'Tháo đồ' }, ...ALL_ACCESSORIES].map(a => ({
      kind: 'acc', id: a.id, name: a.name, col: '#a855f7',
      owned: a.id === 'none' || (S.pet.accessories || []).includes(a.id),
      equipped: (S.pet.equipped || 'none') === a.id,
      price: 70, minLv: 1,
      onClick: (owned) => { sfx(owned ? 'click' : 'gift'); runBackend(owned ? `equip ${a.id}` : `buy_acc ${a.id}`); }
    }));
    const tp = Math.ceil(rawList.length / perPage);
    accPage = ((accPage % tp) + tp) % tp;
    curPage = accPage;
    setPage = (d) => { accPage = (accPage + d + tp) % tp; lastLcdDraw = 0; };
  } else if (tabId === 'auras') {
    rawList = ALL_AURAS.map(a => ({
      kind: 'aura', id: a.id, name: a.name, col: a.col,
      owned: a.id === 'none' || (S.pet.auras || []).includes(a.id),
      equipped: (S.pet.equipped_aura || 'none') === a.id,
      price: a.price, minLv: a.min_lv,
      onClick: (owned, lvOk) => {
        if (!owned && !lvOk) { sfx('fail'); showSpeech(`Cần LV ${a.min_lv} để mở ${a.name}!`, 2600); return; }
        sfx(owned ? 'click' : 'gift'); runBackend(owned ? `equip_aura ${a.id}` : `buy_aura ${a.id}`);
      }
    }));
    const tp = Math.ceil(rawList.length / perPage);
    auraPage = ((auraPage % tp) + tp) % tp;
    curPage = auraPage;
    setPage = (d) => { auraPage = (auraPage + d + tp) % tp; lastLcdDraw = 0; };
  } else if (tabId === 'shells') {
    const subTabs = [
      { id: 'models',   lbl: 'Kiểu vỏ' },
      { id: 'colors',   lbl: 'Màu sắc' },
      { id: 'stickers', lbl: 'Sticker' },
    ];
    const subY = tabY + tabH + 6, subH = 24, subGap = 6;
    const subW = Math.floor((rw - 20 - subGap * 2) / 3);
    subTabs.forEach((st, idx) => {
      const sx = rx + 10 + idx * (subW + subGap);
      const act = (shellSubTab === st.id);
      const hov = (hoveredHotspotId === 'shsub_' + st.id);
      drawPixelCardBox(sx, subY, subW, subH, act ? '#0f766e' : (hov ? '#ffffff' : '#f3ead5'), '#2b221a', null, 'rgba(43,34,26,0.12)', 1);
      ctx.fillStyle = act ? '#ffffff' : '#334155'; ctx.font = `800 12px ${SANS}`;
      ctx.fillText(st.lbl, sx + Math.round((subW - ctx.measureText(st.lbl).width) / 2), subY + 16);
      touchHotspots.push({ id: 'shsub_' + st.id, x: sx, y: subY, w: subW, h: subH, action: () => { sfx('click'); shellSubTab = st.id; shellPage = 0; lastLcdDraw = 0; lcdDirty = true; } });
    });

    if (shellSubTab === 'models') {
      rawList = ALL_SHELL_MODELS.map(m => ({
        kind: 'model', id: m.id, name: m.name, col: m.col,
        owned: m.price === 0 || (S.pet.shell_models || ['classic']).includes(m.id),
        equipped: (S.pet.equipped_model || 'classic') === m.id,
        price: m.price, minLv: m.min_lv,
        onClick: (owned, lvOk) => {
          if (!owned && !lvOk) { sfx('fail'); showSpeech(`Cần LV ${m.min_lv} để mở ${m.name}!`, 2600); return; }
          sfx(owned ? 'click' : 'gift');
          runBackend(owned ? `equip_model ${m.id}` : `buy_model ${m.id}`);
        }
      }));
    } else if (shellSubTab === 'colors') {
      rawList = ALL_SHELL_COLORS.map(c => ({
        kind: 'shell', id: c.id, name: c.name, col: c.col,
        owned: c.price === 0 || (S.pet.shell_colors || ['mint']).includes(c.id),
        equipped: (S.pet.equipped_color || 'mint') === c.id,
        price: c.price, minLv: c.min_lv,
        onClick: (owned, lvOk) => {
          if (!owned && !lvOk) { sfx('fail'); showSpeech(`Cần LV ${c.min_lv} để mở màu ${c.name}!`, 2600); return; }
          sfx(owned ? 'click' : 'gift');
          runBackend(owned ? `equip_color ${c.id}` : `buy_color ${c.id}`);
        }
      }));
    } else {
      rawList = ALL_SHELL_STICKERS.map(st => ({
        kind: 'sticker', id: st.id, name: st.name, col: st.col,
        owned: st.price === 0 || (S.pet.shell_stickers || ['none']).includes(st.id),
        equipped: (S.pet.equipped_sticker || 'none') === st.id,
        price: st.price, minLv: st.min_lv,
        onClick: (owned, lvOk) => {
          if (!owned && !lvOk) { sfx('fail'); showSpeech(`Cần LV ${st.min_lv} để mở ${st.name}!`, 2600); return; }
          sfx(owned ? 'click' : 'gift');
          runBackend(owned ? `equip_sticker ${st.id}` : `buy_sticker ${st.id}`);
        }
      }));
    }
    const sp = Math.max(1, Math.ceil(rawList.length / perPage));
    shellPage = ((shellPage % sp) + sp) % sp;
    curPage = shellPage;
    setPage = (d) => { shellPage = (shellPage + d + sp) % sp; lastLcdDraw = 0; lcdDirty = true; };
  } else {
    rawList = ALL_THEMES.map(t => ({
      kind: 'theme', id: t.id, name: t.name, col: t.col,
      owned: true, equipped: S.pet.theme === t.id,
      price: 0, minLv: 1,
      onClick: () => { sfx('click'); runBackend(`equip_bg ${t.id}`); }
    }));
    const tp = Math.ceil(rawList.length / perPage);
    themePage = ((themePage % tp) + tp) % tp;
    curPage = themePage;
    setPage = (d) => { themePage = (themePage + d + tp) % tp; lastLcdDraw = 0; };
  }

  const totalPages = Math.max(1, Math.ceil(rawList.length / perPage));
  const pageSlice = rawList.slice(curPage * perPage, (curPage + 1) * perPage);

  // 2x3 Visual Pixel Product Cards
  const startY = tabY + tabH + (tabId === 'shells' ? 36 : 10);
  const hasFooter = (tabId === 'shop' || totalPages > 1);
  const gridH = fh - (startY - ry) - (hasFooter ? 52 : 14);
  const gapX = 10, gapY = 10;
  const cw = Math.floor((rw - 20 - gapX) / 2);
  const ch = Math.floor((gridH - gapY * 2) / 3);

  pageSlice.forEach((it, idx) => {
    const col = idx % 2, row = Math.floor(idx / 2);
    const bx = rx + 10 + col * (cw + gapX);
    const by = startY + row * (ch + gapY);
    const lvOk = (S.pet.level || 1) >= (it.minLv || 1);
    const hid = `sh_${tabId}_${it.id}`;
    touchHotspots.push({ id: hid, x: bx, y: by, w: cw, h: ch, action: () => it.onClick(it.owned, lvOk) });
    const hov = hoveredHotspotId === hid;
    const dy = hov ? -2 : 0;

    const cardBg = it.equipped ? '#fef3c7' : (it.owned ? (hov ? '#ffffff' : '#fffdf7') : (hov ? '#faf3e3' : '#f1eadb'));
    const cardBorder = it.equipped ? '#d97706' : (hov ? '#7c3aed' : '#2b221a');
    drawPixelCardBox(bx, by + dy, cw, ch, cardBg, cardBorder, 'rgba(255,255,255,0.75)', 'rgba(43,34,26,0.16)', hov ? 4 : 2);

    // Left Pixel Swatch Box
    px(bx + 8, by + dy + Math.round((ch - 32) / 2), 32, 32, '#f5eedc');
    px(bx + 8, by + dy + Math.round((ch - 32) / 2), 32, 2, '#d8ccb4');
    drawShopSwatch(it.kind, it.id, it.col, bx + 24, by + dy + Math.round(ch / 2));

    // Item Name
    ctx.fillStyle = (it.owned || lvOk) ? '#2b221a' : '#78716c';
    ctx.font = `800 13px ${SANS}`;
    const maxName = it.name.length > 15 ? it.name.slice(0, 14) + '…' : it.name;
    ctx.fillText(maxName, bx + 46, by + dy + 23);

    // Compact Status / Price Pill (Show, Don't Tell!)
    let pTxt = '', pBg = '#16a34a', pFg = '#ffffff';
    if (it.equipped) { pTxt = '✓ ĐANG DÙNG'; pBg = '#d97706'; }
    else if (it.owned) { pTxt = 'SỞ HỮU'; pBg = '#0d9488'; }
    else if (!lvOk) { pTxt = `LV ${it.minLv}`; pBg = '#ef4444'; }
    else { pTxt = `${it.price} XU`; pBg = '#f59e0b'; pFg = '#2b221a'; }
    ctx.font = `900 11px ${SANS}`;
    const pw = Math.ceil(ctx.measureText(pTxt).width) + 12;
    px(bx + 46, by + dy + ch - 24, pw, 16, '#2b221a');
    px(bx + 48, by + dy + ch - 22, pw - 4, 12, pBg);
    ctx.fillStyle = pFg;
    ctx.fillText(pTxt, bx + 52, by + dy + ch - 12);
  });

  // Clean Footer: Gacha Box (only on Đồ đeo tab) + Pagination (when > 1 page)
  if (hasFooter) {
    const fy = ry + fh - 44;
    if (tabId === 'shop') {
      const ownedCnt = (S.pet.accessories || []).length;
      const gW = totalPages > 1 ? 236 : (rw - 20);
      const gachaB = { id: 'sh_gacha', x: rx + 10, y: fy, w: gW, h: 34, action: () => { sfx('gift'); runBackend('gacha'); impulseCharms(0.24); } };
      touchHotspots.push(gachaB);
      const gH = hoveredHotspotId === 'sh_gacha';
      drawPixelCardBox(gachaB.x, gachaB.y + (gH ? -2 : 0), gachaB.w, gachaB.h, gH ? '#9333ea' : '#7c3aed', '#2b221a', 'rgba(255,255,255,0.34)', 'rgba(43,34,26,0.22)', 3);
      ctx.fillStyle = '#ffffff'; ctx.font = `900 13px ${SANS}`;
      const gLbl = `QUAY HỘP QUÀ · 25 XU (${ownedCnt}/${ALL_ACCESSORIES.length})`;
      ctx.fillText(gLbl, gachaB.x + Math.round((gachaB.w - ctx.measureText(gLbl).width) / 2), gachaB.y + (gH ? 20 : 22));
    }
    if (totalPages > 1) {
      const pxStart = rx + rw - 134;
      const prevP = { id: 'sh_prev', x: pxStart, y: fy, w: 36, h: 34, action: () => { sfx('click'); setPage(-1); } };
      const nextP = { id: 'sh_next', x: pxStart + 88, y: fy, w: 36, h: 34, action: () => { sfx('click'); setPage(1); } };
      touchHotspots.push(prevP, nextP);
      [prevP, nextP].forEach((b, i) => {
        const hov = hoveredHotspotId === b.id;
        drawPixelCardBox(b.x, b.y, b.w, b.h, hov ? '#ffffff' : '#efe6d1', '#2b221a', '#fffdf7', 'rgba(43,34,26,0.18)', 2);
        ctx.fillStyle = '#2b221a'; ctx.font = `900 14px ${SANS}`;
        ctx.fillText(i === 0 ? '◀' : '▶', b.x + 11, b.y + 22);
      });
      ctx.fillStyle = '#5c4b3b'; ctx.font = `900 13px ${SANS}`;
      const pStr = `${curPage + 1}/${totalPages}`;
      ctx.fillText(pStr, pxStart + 42 + Math.round((40 - ctx.measureText(pStr).width) / 2), fy + 22);
    }
  }
}

// ============================================================
// DAILY FUN FACT (2-column split UI matching Shop)
// ============================================================
const LS_FUNFACT_SEEN = 'mochi_funfact_seen_date_v1';
const FUNFACT_CAT_META = {
  khoa_hoc:    { label: 'KHOA HỌC',    bg: '#dbeafe', fg: '#1d4ed8', bd: '#3b82f6' },
  dong_vat:    { label: 'ĐỘNG VẬT',    bg: '#fef3c7', fg: '#b45309', bd: '#f59e0b' },
  vu_tru:      { label: 'VŨ TRỤ',      bg: '#e0e7ff', fg: '#4338ca', bd: '#6366f1' },
  co_the:      { label: 'CƠ THỂ',      bg: '#fce7f3', fg: '#be185d', bd: '#ec4899' },
  tam_ly:      { label: 'TÂM LÝ',      bg: '#f3e8ff', fg: '#7e22ce', bd: '#a855f7' },
  lich_su:     { label: 'LỊCH SỬ',     bg: '#ffedd5', fg: '#c2410c', bd: '#f97316' },
  cong_nghe:   { label: 'CÔNG NGHỆ',   bg: '#cffafe', fg: '#0e7490', bd: '#06b6d4' },
  thien_nhien: { label: 'THIÊN NHIÊN', bg: '#dcfce7', fg: '#15803d', bd: '#22c55e' },
};
const funFactState = {
  loading: false,
  openedFromMenu: false,
  date: '',
  date_label: '',
  index: 0,
  total: 0,
  cat: 'khoa_hoc',
  text: '',
};

function getLocalDateKeyVN() {
  const now = new Date();
  const vn = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
  const y = vn.getFullYear();
  const m = String(vn.getMonth() + 1).padStart(2, '0');
  const d = String(vn.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function markFunFactSeenToday() {
  const k = funFactState.date || getLocalDateKeyVN();
  try { localStorage.setItem(LS_FUNFACT_SEEN, k); } catch (_) {}
}

async function fetchFunFact(mode = '') {
  if (funFactState.loading) return;
  funFactState.loading = true;
  lcdDirty = true;
  try {
    if (window.ps && typeof window.ps.run === 'function') {
      const cmd = mode === 'next' ? 'funfact next' : 'funfact';
      const res = await window.ps.run(cmd);
      const d = res && res.json ? res.json : null;
      if (d && d.ok) {
        funFactState.date = d.date || getLocalDateKeyVN();
        funFactState.date_label = d.date_label || '';
        funFactState.index = d.index || 1;
        funFactState.total = d.total || 0;
        funFactState.cat = d.cat || 'khoa_hoc';
        funFactState.text = d.text || '';
      }
    }
  } catch (_) {}
  funFactState.loading = false;
  lcdDirty = true;
  lastLcdDraw = 0;
}

async function openFunFactScreen(fromMenu = false) {
  funFactState.openedFromMenu = fromMenu;
  screen = 'funfact';
  lcdDirty = true;
  lastLcdDraw = 0;
  if (!funFactState.text || fromMenu) {
    await fetchFunFact('');
  }
}

function checkDailyFunFactOnBoot() {
  if (morningBriefPopup.active) return;
  const todayKey = getLocalDateKeyVN();
  let seen = '';
  try { seen = localStorage.getItem(LS_FUNFACT_SEEN) || ''; } catch (_) {}
  if (seen === todayKey) return;
  if (screen === 'main') {
    openFunFactScreen(false);
  }
}

function wrapFunFactLines(text, maxW, maxLines = 9) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? (cur + ' ' + w) : w;
    if (ctx.measureText(test).width <= maxW) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}



window.MochiModules && window.MochiModules.markLoaded('05-shop-funfact.js');
