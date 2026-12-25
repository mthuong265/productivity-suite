// ============================================================
// Pocket Pet 3D — Mochi | Module: 15-mochi-booth.js
// Mochi Booth 3D Photobooth Engine (WebSocket, LUT, Print) & Boot
// ============================================================
// === MOCHI BOOTH 3D ENGINE (Always Vertical + Bulletproof Sync + 1:1 Studio/Print) ===
(function initMochiBooth3D() {
  const printStage = document.getElementById('boothPrintStage');
  const bpPaper = document.getElementById('bpPaper');
  const printCanvas = document.getElementById('bhPrintPreview');
  const capModal = document.getElementById('bhCaptionModal');
  const capInput = document.getElementById('bhCaptionInput');
  if (!printStage) return;

  const LAYOUTS = {
    strip4: { id: 'strip4', name: '1×4', cols: 1, rows: 4, outW: 1080, outH: 3310, count: 4 },
    grid4:  { id: 'grid4',  name: '2×2', cols: 2, rows: 2, outW: 1590, outH: 2270, count: 4 },
    sheet8: { id: 'sheet8', name: '2×4', cols: 2, rows: 4, outW: 1656, outH: 2514, count: 8 },
    one:    { id: 'one',    name: '1×1', cols: 1, rows: 1, outW: 1212, outH: 1446, count: 1 },
  };
  const FILTERS = [
    { id: 'natural', name: 'Tự nhiên', css: 'none' },
    { id: 'bw',      name: 'Đen trắng', css: 'grayscale(1) contrast(1.12) brightness(1.02)' },
    { id: 'sg400',   name: 'Sài Gòn', css: 'contrast(1.06) saturate(1.12) sepia(0.14) brightness(1.03)' },
    { id: 'vintage', name: 'Cổ điển', css: 'sepia(0.32) contrast(0.96) brightness(1.02)' },
    { id: 'block',   name: 'Bom tấn', css: 'contrast(1.14) saturate(1.08)' },
    { id: 'night',   name: 'Phố đêm', css: 'contrast(1.12) saturate(1.18) hue-rotate(-10deg)' },
    { id: 'sunset',  name: 'Nắng chiều', css: 'saturate(1.20) sepia(0.20) brightness(1.04)' },
    { id: 'film9x',  name: 'Phim 9x', css: 'contrast(0.92) saturate(0.90) sepia(0.12) hue-rotate(6deg) brightness(1.05)' },
    { id: 'dreamy',  name: 'Mộng mơ', css: 'brightness(1.08) saturate(1.06) contrast(0.90)' },
    { id: 'mint',    name: 'Bạc hà', css: 'hue-rotate(12deg) saturate(1.05) brightness(1.05)' },
    { id: 'pixel',   name: 'Pixel', css: 'contrast(1.10) saturate(1.12)' },
    { id: 'gameboy', name: 'Game Boy', css: 'grayscale(1) contrast(1.25)' },
  ];
  const FRAMES = [
    { id: 'white',   name: 'Trắng',      bg: '#fffdf9', ink: '#18181b', border: '#e4e4e7', icon: '🐱' },
    { id: 'black',   name: 'Đen',        bg: '#141417', ink: '#fafafa', border: '#52525b', icon: '✦' },
    { id: 'film',    name: 'Phim nhựa',  bg: '#111318', ink: '#f8fafc', border: '#3f3f46', icon: '🎞' },
    { id: 'berry',   name: 'Kẹo dâu',    bg: '#ffe4ec', ink: '#9f1239', border: '#ffffff', icon: '🍓' },
    { id: 'daisy',   name: 'Hoa cúc',    bg: '#fef9c3', ink: '#854d0e', border: '#ffffff', icon: '🌼' },
    { id: 'sky',     name: 'Mây trời',   bg: '#e0f2fe', ink: '#075985', border: '#ffffff', icon: '☁' },
    { id: 'tile',    name: 'Gạch bông',  bg: '#ecfdf5', ink: '#166534', border: '#ffffff', icon: '☕' },
    { id: 'kraft',   name: 'Kraft',      bg: '#e5cfb0', ink: '#451a03', border: '#fffbeb', icon: '🐾' },
    { id: 'starry',  name: 'Đêm sao',    bg: '#231955', ink: '#fef3c7', border: '#facc15', icon: '☾' },
    { id: 'xmas',    name: 'Giáng sinh', bg: '#9e1b1b', ink: '#ffffff', border: '#fffbeb', icon: '❄' },
  ];
  const STICKERS = ['🐱','💖','⭐','✨','🎀','🕶️','👑','☕','🌸','⚡','🎞️','✌️'];

  const B = {
    phase: 'connect', // connect | booth | studio | print
    netMode: 'cloud',
    layoutId: 'strip4',
    pace: 3,
    sfxOn: true,
    localBase: '',
    token: '',
    lanUrl: '',
    cloudUrl: '',
    lanQrImg: null,
    cloudQrImg: null,
    connected: false,
    fetchedShotIds: new Set(),
    inFlightShotIds: new Set(),
    roundId: 1,
    lastGoStudioSeq: 0,
    lastResetSeq: 0,
    poseText: '✨ Nghiêng đầu cười tươi!',
    countdownVal: 0,
    shots: [],
    liveImg: null,
    studioTab: 'filter',
    filterId: 'natural',
    filterAmt: 100,
    adj: { bright: 0, contrast: 0, warmth: 0, sat: 0, vignette: 0, grain: 0 },
    frameId: 'white',
    stickers: [],
    selSticker: -1,
    caption: 'Mochi Booth',
    showDate: true,
    compareOrig: false,
    history: [],
    histIdx: -1,
    // Always-vertical 3D camera state
    camRotY: Math.PI, targetCamRotY: Math.PI,
    camRotZ: Math.PI * 0.5, targetCamRotZ: Math.PI * 0.5,
    camPosX: 0, targetCamPosX: 0,
    flipX: 0, targetFlipX: 0,
    shutterPulse: 0, flashPower: 0,
    studioDirty: true,
    studioLayoutRect: { x: 0, y: 0, w: 0, h: 0 },
    copyToastUntil: 0,
  };

  const CLOUD_RELAY_ORIGIN = 'https://chup-choet-relay.mochi-booth.workers.dev';
  const CLOUD_RELAY_WS = 'wss://chup-choet-relay.mochi-booth.workers.dev';
  let statusTimer = null;
  let previewTimer = null;
  let statusBusy = false;
  let boothWs = null;
  let boothWsTimer = null;
  let boothWsOpen = false;
  let lastHttpStatusAt = 0;
  let audioCtx = null;
  let draggingSticker = false;
  let boothHotspots = [];
  const el = (id) => document.getElementById(id);

  function playTone(freq, durMs, type = 'sine', vol = 0.12) {
    if (!B.sfxOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + durMs / 1000);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + durMs / 1000);
    } catch (_) {}
  }
  function playShutterSfx() {
    playTone(1200, 45, 'triangle', 0.16);
    setTimeout(() => playTone(680, 70, 'square', 0.08), 35);
    B.shutterPulse = 1.0;
    B.flashPower = 1.0;
  }
  function playPrinterSfx() {
    if (!B.sfxOn) return;
    [240, 280, 250, 300, 260].forEach((f, i) => setTimeout(() => playTone(f, 55, 'sawtooth', 0.05), i * 75));
  }

  function svgToImage(svgText) {
    return new Promise((res) => {
      if (!svgText) { res(null); return; }
      const im = new Image();
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      im.onload = () => { URL.revokeObjectURL(url); res(im); };
      im.onerror = () => { URL.revokeObjectURL(url); res(null); };
      im.src = url;
    });
  }

  function syncDesktopCmd(extra) {
    if (!B.localBase || !B.token) return;
    const payload = Object.assign({
      phase: B.phase,
      round_id: B.roundId,
      received_count: B.shots.length,
      total_shots: LAYOUTS[B.layoutId].count,
    }, extra || {});
    if (boothWs && boothWs.readyState === 1) {
      try {
        boothWs.send(JSON.stringify({ type: 'desktop_cmd', data: payload }));
      } catch (_) {}
    }
    if (!boothWsOpen || B.netMode !== 'cloud') {
      fetch(`${B.localBase}/cmd?t=${encodeURIComponent(B.token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {});
    }
  }

  function resetBoothRound() {
    B.roundId += 1;
    B.shots = [];
    B.stickers = [];
    B.selSticker = -1;
    B.fetchedShotIds.clear();
    B.inFlightShotIds.clear();
    setPhase(B.connected ? 'booth' : 'connect', { clear_shots: true });
  }

  function setPhase(p, cmdExtra) {
    B.phase = p;
    const isPrint = p === 'print';
    if (renderer && renderer.domElement) {
      renderer.domElement.style.visibility = isPrint ? 'hidden' : 'visible';
    }
    mochiBoothGroup.visible = !isPrint;
    printStage.classList.toggle('open', isPrint);
    printStage.setAttribute('aria-hidden', isPrint ? 'false' : 'true');
    if (!isPrint && bpPaper) bpPaper.classList.remove('printed');

    if (p === 'connect') {
      B.targetCamRotY = Math.PI; B.targetFlipX = 0; B.targetCamRotZ = Math.PI * 0.5; B.targetCamPosX = 0;
    } else if (p === 'booth') {
      B.targetCamRotY = 0; B.targetFlipX = Math.PI; B.targetCamRotZ = Math.PI * 0.5; B.targetCamPosX = 1.18;
      startPreviewLoop();
    } else if (p === 'studio') {
      B.targetCamRotY = Math.PI; B.targetFlipX = 0; B.targetCamRotZ = Math.PI * 0.5; B.targetCamPosX = 0;
      B.studioDirty = true;
      stopPreviewLoop();
    } else if (p === 'print') {
      stopPreviewLoop();
      // Render with exact same 0.5 scale & deterministic pipeline as Studio preview!
      composeStrip(printCanvas, 0.5, false);
      playPrinterSfx();
      if (bpPaper) {
        bpPaper.classList.remove('printed');
        requestAnimationFrame(() => requestAnimationFrame(() => bpPaper.classList.add('printed')));
      }
      uploadFinalPrintToPhone();
    }
    syncDesktopCmd(cmdExtra);
    if (typeof onResize === 'function') onResize();
  }

  function uploadFinalPrintToPhone() {
    if (!B.token || !B.shots.length) return;
    try {
      const off = document.createElement('canvas');
      composeStrip(off, 1, false);
      off.toBlob(async (blob) => {
        if (!blob) return;
        if (B.netMode === 'cloud') {
          try {
            const r = await fetch(`${CLOUD_RELAY_ORIGIN}/api/desktop/final?t=${encodeURIComponent(B.token)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'image/jpeg' },
              body: blob,
            });
            if (r.ok) return;
          } catch (_) {}
        }
        if (B.localBase) {
          fetch(`${B.localBase}/final?t=${encodeURIComponent(B.token)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'image/jpeg' },
            body: blob,
          }).catch(() => {});
        }
      }, 'image/jpeg', 0.92);
    } catch (_) {}
  }

  function startPreviewLoop() {
    stopPreviewLoop();
    let busy = false;
    previewTimer = setInterval(async () => {
      if (boothWsOpen || busy || B.phase !== 'booth' || !B.connected || !B.localBase) return;
      busy = true;
      try {
        const r = await fetch(`${B.localBase}/preview.jpg?t=${encodeURIComponent(B.token)}&_=${Date.now()}`, { cache: 'no-store' });
        if (r.status === 200) {
          const blob = await r.blob();
          const url = URL.createObjectURL(blob);
          const im = new Image();
          im.onload = () => { URL.revokeObjectURL(url); B.liveImg = im; };
          im.onerror = () => URL.revokeObjectURL(url);
          im.src = url;
        }
      } catch (_) {}
      busy = false;
    }, 110);
  }
  function stopPreviewLoop() {
    if (previewTimer) { clearInterval(previewTimer); previewTimer = null; }
  }

  async function loadShotFromServer(shotId) {
    if (!B.localBase || !B.token || !shotId) return false;
    try {
      let r = null;
      if (B.netMode === 'cloud') {
        try {
          r = await fetch(`${CLOUD_RELAY_ORIGIN}/api/desktop/shot/${encodeURIComponent(shotId)}.jpg?t=${encodeURIComponent(B.token)}`, { cache: 'no-store' });
          if (!r.ok) r = null;
        } catch (_) { r = null; }
      }
      if (!r) {
        r = await fetch(`${B.localBase}/shot/${encodeURIComponent(shotId)}.jpg?t=${encodeURIComponent(B.token)}`, { cache: 'no-store' });
      }
      if (!r.ok) return false;
      const blob = await r.blob();
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = () => rej(new Error('read_err'));
        fr.readAsDataURL(blob);
      });
      const img = new Image();
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = () => rej(new Error('img_err'));
        img.src = dataUrl;
      });
      playShutterSfx();
      const cnt = LAYOUTS[B.layoutId].count;
      if (B.shots.length < cnt) B.shots.push(img);
      else B.shots[cnt - 1] = img;
      syncDesktopCmd();
      if (B.phase === 'booth' && B.shots.length >= cnt) {
        setTimeout(() => { if (B.phase === 'booth') setPhase('studio'); }, 350);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function applyPhoneState(ps) {
    if (!ps || B.phase !== 'booth') return;
    if (ps.layout && LAYOUTS[ps.layout]) B.layoutId = ps.layout;
    if (ps.pace) B.pace = Number(ps.pace);
    if (ps.filter) B.filterId = ps.filter;
    if (ps.pose) B.poseText = ps.pose;
    const rSeq = Number(ps.reset_seq || 0);
    if (rSeq > B.lastResetSeq) {
      B.lastResetSeq = rSeq;
      B.shots = [];
      B.fetchedShotIds.clear();
      B.inFlightShotIds.clear();
      syncDesktopCmd();
    }
    const cd = Number(ps.countdown || 0);
    if (cd !== B.countdownVal && cd > 0) playTone(cd === 1 ? 1046 : 784, 80, 'sine', 0.12);
    B.countdownVal = cd;
    const gs = Number(ps.go_studio_seq || 0);
    if (gs > B.lastGoStudioSeq) {
      B.lastGoStudioSeq = gs;
      if (B.shots.length > 0 && B.phase === 'booth') setPhase('studio');
    }
  }

  async function handleShotIds(ids) {
    if (B.phase !== 'booth' || !Array.isArray(ids)) return;
    for (const sid of ids) {
      if (!sid || B.fetchedShotIds.has(sid) || B.inFlightShotIds.has(sid)) continue;
      B.inFlightShotIds.add(sid);
      try {
        const ok = await loadShotFromServer(sid);
        if (ok) B.fetchedShotIds.add(sid);
      } finally {
        B.inFlightShotIds.delete(sid);
      }
    }
  }

  function disconnectBoothWs() {
    if (boothWsTimer) { clearTimeout(boothWsTimer); boothWsTimer = null; }
    boothWsOpen = false;
    if (boothWs) {
      try { boothWs.close(); } catch (_) {}
      boothWs = null;
    }
  }

  function connectBoothWs() {
    disconnectBoothWs();
    if (!window._ccRunning || B.netMode !== 'cloud' || !B.token) return;
    try {
      const ws = new WebSocket(`${CLOUD_RELAY_WS}/ws?t=${encodeURIComponent(B.token)}&role=desktop`);
      ws.binaryType = 'blob';
      boothWs = ws;
      ws.onopen = () => {
        if (boothWs !== ws) return;
        boothWsOpen = true;
        syncDesktopCmd();
      };
      ws.onmessage = async (ev) => {
        if (boothWs !== ws) return;
        if (ev.data instanceof Blob) {
          if (B.phase !== 'booth') return;
          if (typeof createImageBitmap === 'function') {
            try {
              const bmp = await createImageBitmap(ev.data);
              B.liveImg = bmp;
              return;
            } catch (_) {}
          }
          const url = URL.createObjectURL(ev.data);
          const im = new Image();
          im.onload = () => { URL.revokeObjectURL(url); B.liveImg = im; };
          im.onerror = () => URL.revokeObjectURL(url);
          im.src = url;
          return;
        }
        if (typeof ev.data !== 'string') return;
        try {
          const msg = JSON.parse(ev.data);
          if (!msg) return;
          if (msg.type === 'phone_connected' || msg.type === 'status') {
            const wasConn = B.connected;
            B.connected = Boolean(msg.connected);
            if (!wasConn && B.connected && B.phase === 'connect') {
              playTone(880, 70, 'sine', 0.12);
              setTimeout(() => playTone(1174, 90, 'sine', 0.12), 70);
              setPhase('booth');
            }
            if (msg.phone_state) applyPhoneState(msg.phone_state);
            if (msg.shot_ids) await handleShotIds(msg.shot_ids);
          } else if (msg.type === 'phone_state' && msg.phone_state) {
            applyPhoneState(msg.phone_state);
          } else if (msg.type === 'shot_ready' && msg.shot_id) {
            await handleShotIds([msg.shot_id]);
          }
        } catch (_) {}
      };
      ws.onclose = () => {
        if (boothWs === ws) {
          boothWsOpen = false;
          boothWs = null;
          if (window._ccRunning && B.netMode === 'cloud') {
            boothWsTimer = setTimeout(connectBoothWs, 1500);
          }
        }
      };
      ws.onerror = () => {
        try { ws.close(); } catch (_) {}
      };
    } catch (_) {
      boothWsOpen = false;
    }
  }

  async function pollServerStatus() {
    if (statusBusy || !B.localBase || !B.token) return;
    const nowMs = Date.now();
    if (boothWsOpen && (nowMs - lastHttpStatusAt) < 1600) return;
    lastHttpStatusAt = nowMs;
    statusBusy = true;
    try {
      const r = await fetch(`${B.localBase}/status?t=${encodeURIComponent(B.token)}`, { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      const wasConn = B.connected;
      B.connected = Boolean(d.connected);
      if (!wasConn && B.connected && B.phase === 'connect') {
        playTone(880, 70, 'sine', 0.12);
        setTimeout(() => playTone(1174, 90, 'sine', 0.12), 70);
        setPhase('booth');
      }
      applyPhoneState(d.phone_state);
      if (B.phase === 'booth') {
        const ids = Array.isArray(d.shot_ids) && d.shot_ids.length
          ? d.shot_ids
          : (d.latest_shot_id ? [d.latest_shot_id] : []);
        await handleShotIds(ids);
      }
    } catch (_) {
    } finally {
      statusBusy = false;
    }
  }

  // === STUDIO COMPOSITOR (100% Deterministic Parity across Studio / Print / Export) ===
  function pushHistory() {
    const snap = JSON.stringify({
      filterId: B.filterId, filterAmt: B.filterAmt, adj: B.adj,
      frameId: B.frameId, stickers: B.stickers, caption: B.caption, showDate: B.showDate,
    });
    B.history = B.history.slice(0, B.histIdx + 1);
    B.history.push(snap);
    if (B.history.length > 25) B.history.shift();
    B.histIdx = B.history.length - 1;
  }
  function applyHistory(idx) {
    if (idx < 0 || idx >= B.history.length) return;
    B.histIdx = idx;
    Object.assign(B, JSON.parse(B.history[idx]));
    B.studioDirty = true;
  }

  const FILM_PROFILES = {
    natural: { toe: [2,2,2],   roll: [2,2,2],   gamma: [1.00,1.00,1.00], sc: 0.04, vib: 0.06, mtx: [1.00,0.00,0.00, 0.00,1.00,0.00, 0.00,0.00,1.00], sh: [0,0,0],       hi: [0,0,0],      bloom: 0.00, vig: 0.00, gr: 5,  cgr: 0.15 },
    sg400:   { toe: [14,12,8], roll: [4,8,14],  gamma: [1.04,1.00,0.92], sc: 0.18, vib: 0.18, mtx: [1.05,0.02,-0.02, -0.02,1.01,0.03, -0.04,0.04,0.94], sh: [-4,6,8],      hi: [20,12,-14],  bloom: 0.14, vig: 0.14, gr: 16, cgr: 0.30 },
    film9x:  { toe: [16,22,18],roll: [10,6,14], gamma: [0.96,1.05,0.95], sc: 0.10, vib: -0.08,mtx: [0.94,0.06,0.02, 0.02,1.04,-0.02, 0.00,0.08,0.90], sh: [-10,16,6],    hi: [14,10,-10],  bloom: 0.12, vig: 0.16, gr: 20, cgr: 0.35 },
    sunset:  { toe: [14,8,6],  roll: [2,10,20], gamma: [1.08,0.98,0.88], sc: 0.16, vib: 0.22, mtx: [1.08,0.04,-0.04, 0.00,0.98,0.02, -0.06,0.02,0.88], sh: [16,4,-10],    hi: [28,14,-18],  bloom: 0.18, vig: 0.14, gr: 14, cgr: 0.28 },
    dreamy:  { toe: [22,18,24],roll: [10,12,8], gamma: [1.04,1.02,1.06], sc: -0.05,vib: -0.04,mtx: [1.02,0.04,0.02, 0.02,0.98,0.04, 0.04,0.02,1.04], sh: [10,4,18],     hi: [22,12,14],   bloom: 0.24, vig: 0.08, gr: 12, cgr: 0.22 },
    mint:    { toe: [10,18,16],roll: [14,6,8],  gamma: [0.95,1.05,1.04], sc: 0.10, vib: 0.08, mtx: [0.92,0.06,0.02, 0.02,1.04,0.02, -0.02,0.08,1.02], sh: [-14,16,14],   hi: [10,16,10],   bloom: 0.12, vig: 0.10, gr: 14, cgr: 0.26 },
    vintage: { toe: [20,16,10],roll: [8,12,22], gamma: [1.04,0.98,0.86], sc: 0.12, vib: -0.18,mtx: [1.04,0.06,-0.02, 0.02,0.96,0.02, -0.04,0.06,0.84], sh: [14,8,-12],    hi: [24,14,-20],  bloom: 0.14, vig: 0.20, gr: 22, cgr: 0.34 },
    bw:      { toe: [14,14,14],roll: [6,6,6],   gamma: [1.02,1.02,1.02], sc: 0.28, vib: 0.00, mtx: [1,0,0, 0,1,0, 0,0,1], sh: [4,3,1], hi: [6,5,2], bloom: 0.08, vig: 0.18, gr: 20, cgr: 0.00, bw: true },
    night:   { toe: [8,12,20], roll: [6,12,8],  gamma: [0.98,1.00,1.08], sc: 0.22, vib: 0.14, mtx: [0.94,0.04,0.06, -0.02,1.00,0.06, -0.04,0.06,1.10], sh: [-22,8,30],    hi: [22,-4,14],   bloom: 0.20, vig: 0.22, gr: 18, cgr: 0.36 },
    block:   { toe: [8,10,16], roll: [4,10,18], gamma: [1.02,1.00,0.94], sc: 0.28, vib: 0.12, mtx: [1.04,0.02,-0.04, -0.02,1.00,0.04, -0.06,0.04,1.02], sh: [-20,6,24],    hi: [24,10,-16],  bloom: 0.10, vig: 0.18, gr: 14, cgr: 0.26 },
    pixel:   { toe: [4,4,4],   roll: [4,4,4],   gamma: [1.00,1.00,1.00], sc: 0.14, vib: 0.16, mtx: [1,0,0, 0,1,0, 0,0,1], sh: [0,0,0], hi: [0,0,0], bloom: 0.00, vig: 0.00, gr: 0, cgr: 0 },
    gameboy: { toe: [0,0,0],   roll: [0,0,0],   gamma: [1.00,1.00,1.00], sc: 0.10, vib: 0.00, mtx: [1,0,0, 0,1,0, 0,0,1], sh: [0,0,0], hi: [0,0,0], bloom: 0.00, vig: 0.00, gr: 0, cgr: 0 },
  };

  function buildFilmChannelLut(toe, roll, gamma, sc) {
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      let x = Math.pow(i / 255, 1 / gamma);
      if (sc !== 0) {
        const s = x * x * (3 - 2 * x);
        x = x + (s - x) * sc * 2.1;
      }
      const y = toe + x * (255 - toe - roll);
      lut[i] = Math.max(0, Math.min(255, Math.round(y)));
    }
    return lut;
  }

  function filmHash(x, y, seed) {
    let h = Math.imul(x ^ seed, 374761393) + Math.imul(y ^ (seed >>> 1), 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  let _bloomTmpCanvas = null;
  function applyPixelEffects(ctx, x, y, w, h) {
    const t = B.filterAmt / 100;
    const prof = FILM_PROFILES[B.filterId] || FILM_PROFILES.natural;

    // Subtle highlight halation / film bloom
    if (prof.bloom > 0 && t > 0.1 && w > 12 && h > 12) {
      if (!_bloomTmpCanvas) _bloomTmpCanvas = document.createElement('canvas');
      const bw = Math.max(8, Math.round(w / 6));
      const bh = Math.max(8, Math.round(h / 6));
      _bloomTmpCanvas.width = bw;
      _bloomTmpCanvas.height = bh;
      const bctx = _bloomTmpCanvas.getContext('2d');
      bctx.drawImage(ctx.canvas, x, y, w, h, 0, 0, bw, bh);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = prof.bloom * t;
      ctx.drawImage(_bloomTmpCanvas, 0, 0, bw, bh, x, y, w, h);
      ctx.restore();
    }

    const idata = ctx.getImageData(x, y, w, h);
    const d = idata.data;
    const lutR = buildFilmChannelLut(prof.toe[0], prof.roll[0], prof.gamma[0], prof.sc);
    const lutG = buildFilmChannelLut(prof.toe[1], prof.roll[1], prof.gamma[1], prof.sc);
    const lutB = buildFilmChannelLut(prof.toe[2], prof.roll[2], prof.gamma[2], prof.sc);
    const m = prof.mtx;

    const br = (B.adj.bright || 0) * 2.1, ct = 1 + (B.adj.contrast || 0) / 50;
    const wm = (B.adj.warmth || 0) * 1.4, st = 1 + (B.adj.sat || 0) / 60;
    const grain = (B.adj.grain || 0) * 0.9 + (prof.gr || 0) * t;
    const cgr = prof.cgr || 0;
    const gbPal = [[15,56,15],[48,98,48],[139,172,15],[155,188,15]];

    for (let i = 0; i < d.length; i += 4) {
      const or = d[i], og = d[i+1], ob = d[i+2];
      let r, g, b;

      if (B.filterId === 'gameboy') {
        const l = 0.299 * or + 0.587 * og + 0.114 * ob;
        const idx = l < 64 ? 0 : (l < 128 ? 1 : (l < 192 ? 2 : 3));
        r = gbPal[idx][0]; g = gbPal[idx][1]; b = gbPal[idx][2];
      } else {
        const lr = lutR[or], lg = lutG[og], lb = lutB[ob];
        if (prof.bw) {
          const l = 0.36 * lr + 0.54 * lg + 0.10 * lb;
          r = g = b = l;
        } else {
          r = lr * m[0] + lg * m[1] + lb * m[2];
          g = lr * m[3] + lg * m[4] + lb * m[5];
          b = lr * m[6] + lg * m[7] + lb * m[8];
          if (prof.vib !== 0) {
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            const satCur = mx > 0 ? (mx - mn) / mx : 0;
            const amt = 1 + prof.vib * (1 - satCur);
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            r = l + (r - l) * amt;
            g = l + (g - l) * amt;
            b = l + (b - l) * amt;
          }
        }
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const sw = (1 - lum) * (1 - lum);
        const hw = lum * lum;
        r += prof.sh[0] * sw + prof.hi[0] * hw;
        g += prof.sh[1] * sw + prof.hi[1] * hw;
        b += prof.sh[2] * sw + prof.hi[2] * hw;
      }

      r = or + (r - or) * t;
      g = og + (g - og) * t;
      b = ob + (b - ob) * t;

      r = (r + br + wm - 128) * ct + 128;
      g = (g + br - 128) * ct + 128;
      b = (b + br - wm - 128) * ct + 128;
      if (st !== 1) {
        const gr = 0.299 * r + 0.587 * g + 0.114 * b;
        r = gr + (r - gr) * st; g = gr + (g - gr) * st; b = gr + (b - gr) * st;
      }
      if (grain > 0) {
        const pix = i >> 2;
        const px = pix % w;
        const py = (pix / w) | 0;
        const gx = (px * 0.65) | 0;
        const gy = (py * 0.65) | 0;
        const n1 = filmHash(gx, gy, 11) + filmHash(px, py, 23) + filmHash(gx + 3, gy + 7, 41) - 1.5;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const midW = 0.48 + 0.52 * (1 - Math.abs(lum - 0.46) * 1.8);
        const amp = grain * midW;
        if (cgr > 0) {
          const cr = (filmHash(gx, gy, 53) - 0.5) * cgr * amp;
          const cb = (filmHash(gx, gy, 79) - 0.5) * cgr * amp;
          r += n1 * amp + cr;
          g += n1 * amp;
          b += n1 * amp + cb;
        } else {
          const gn = n1 * amp;
          r += gn; g += gn; b += gn;
        }
      }
      d[i] = Math.max(0, Math.min(255, r));
      d[i+1] = Math.max(0, Math.min(255, g));
      d[i+2] = Math.max(0, Math.min(255, b));
    }
    ctx.putImageData(idata, x, y);

    // Natural lens vignette
    if (prof.vig > 0 && t > 0.1) {
      const cx = x + w * 0.5, cy = y + h * 0.5;
      const rad = Math.hypot(w, h) * 0.55;
      const vg = ctx.createRadialGradient(cx, cy, rad * 0.45, cx, cy, rad);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${(prof.vig * t).toFixed(3)})`);
      ctx.save();
      ctx.fillStyle = vg;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }
  }

  function drawFrameArtwork(ctx, W, H, fid, footerY, footerH) {
    const u = W / 1080;
    const drawStar4 = (cx, cy, r, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.32;
        const a = (i * Math.PI) / 4;
        ctx[i === 0 ? 'moveTo' : 'lineTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      ctx.closePath(); ctx.fill();
    };
    const drawSnowflake = (cx, cy, r, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, 2.5 * u);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.stroke();
      }
    };

    if (fid === 'sky') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#bae6fd'); g.addColorStop(1, '#f0f9ff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (fid === 'berry') {
      ctx.fillStyle = 'rgba(244,114,182,0.16)';
      for (let y = 36 * u; y < H; y += 90 * u) {
        for (let x = 36 * u; x < W; x += 90 * u) {
          ctx.beginPath(); ctx.arc(x + (((y / (90 * u)) | 0) % 2 ? 45 * u : 0), y, 7 * u, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (fid === 'film') {
      ctx.fillStyle = '#f8fafc';
      const hw = Math.round(W * 0.032), hh = Math.round(W * 0.044), stp = Math.round(W * 0.082);
      for (let y = stp * 0.4; y < H - stp * 0.4; y += stp) {
        ctx.beginPath(); ctx.roundRect(Math.round(W * 0.013), y, hw, hh, 4 * u); ctx.fill();
        ctx.beginPath(); ctx.roundRect(W - Math.round(W * 0.013) - hw, y, hw, hh, 4 * u); ctx.fill();
      }
    } else if (fid === 'tile') {
      ctx.strokeStyle = 'rgba(22,101,52,0.12)'; ctx.lineWidth = Math.max(1.5, 3 * u);
      const st = 72 * u;
      for (let y = 0; y < H; y += st) {
        for (let x = 0; x < W; x += st) {
          ctx.beginPath();
          ctx.moveTo(x + st / 2, y + 6 * u); ctx.lineTo(x + st - 6 * u, y + st / 2);
          ctx.lineTo(x + st / 2, y + st - 6 * u); ctx.lineTo(x + 6 * u, y + st / 2);
          ctx.closePath(); ctx.stroke();
        }
      }
    } else if (fid === 'kraft') {
      ctx.strokeStyle = 'rgba(120,53,15,0.28)'; ctx.lineWidth = Math.max(2, 4 * u);
      ctx.setLineDash([12 * u, 8 * u]);
      ctx.strokeRect(16 * u, 16 * u, W - 32 * u, H - 32 * u);
      ctx.setLineDash([]);
    } else if (fid === 'starry') {
      for (let i = 0; i < 65; i++) {
        const sx = ((i * 197 + 31) % 97) / 97 * W, sy = ((i * 313 + 17) % 97) / 97 * H;
        if (i % 7 === 0) drawStar4(sx, sy, 11 * u, '#fef08a');
        else { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(sx, sy, 2.5 * u, 0, Math.PI * 2); ctx.fill(); }
      }
    } else if (fid === 'xmas') {
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 211 + 19) % 97) / 97 * W, sy = ((i * 277 + 43) % 97) / 97 * H;
        if (i % 3 === 0) drawSnowflake(sx, sy, 11 * u, 'rgba(255,255,255,0.72)');
        else { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(sx, sy, 2.5 * u, 0, Math.PI * 2); ctx.fill(); }
      }
    }

    // Footer Left & Right Mochi-Mood Illustrations
    const lx = W * 0.14, rx = W * 0.86, cy = footerY;
    if (fid === 'xmas') {
      // Left: Green Gift Box with Gold Ribbon & Bow
      const bw = 64 * u, bh = 58 * u;
      ctx.fillStyle = '#15803d'; ctx.fillRect(lx - bw / 2, cy - bh / 2 + 6 * u, bw, bh);
      ctx.fillStyle = '#166534'; ctx.fillRect(lx - bw / 2 - 4 * u, cy - bh / 2 + 6 * u, bw + 8 * u, 14 * u);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(lx - 6 * u, cy - bh / 2 + 6 * u, 12 * u, bh);
      ctx.fillRect(lx - bw / 2, cy + 4 * u, bw, 11 * u);
      ctx.beginPath(); ctx.ellipse(lx - 10 * u, cy - bh / 2 + 2 * u, 12 * u, 7 * u, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(lx + 10 * u, cy - bh / 2 + 2 * u, 12 * u, 7 * u, 0.4, 0, Math.PI * 2); ctx.fill();
      // Right: Christmas Tree with Star & Baubles
      ctx.fillStyle = '#78350f'; ctx.fillRect(rx - 7 * u, cy + 20 * u, 14 * u, 18 * u);
      ctx.fillStyle = '#16a34a';
      [[0, -34, 24], [0, -14, 34], [0, 8, 44]].forEach(([ox, oy, hw]) => {
        ctx.beginPath(); ctx.moveTo(rx + ox, cy + oy * u); ctx.lineTo(rx - hw * u, cy + (oy + 28) * u); ctx.lineTo(rx + hw * u, cy + (oy + 28) * u); ctx.closePath(); ctx.fill();
      });
      drawStar4(rx, cy - 38 * u, 14 * u, '#facc15');
      ctx.fillStyle = '#ef4444';
      [[-10, -8], [12, 4], [-14, 16], [8, 22]].forEach(([ox, oy]) => { ctx.beginPath(); ctx.arc(rx + ox * u, cy + oy * u, 4.5 * u, 0, Math.PI * 2); ctx.fill(); });
    } else if (fid === 'starry') {
      // Left: Golden Crescent Moon + Sparkles
      ctx.fillStyle = '#fcd34d';
      ctx.beginPath(); ctx.arc(lx, cy, 36 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#231955';
      ctx.beginPath(); ctx.arc(lx + 14 * u, cy - 6 * u, 30 * u, 0, Math.PI * 2); ctx.fill();
      drawStar4(lx + 34 * u, cy - 24 * u, 11 * u, '#fef08a');
      drawStar4(lx - 26 * u, cy + 28 * u, 8 * u, '#fef08a');
      // Right: Lavender Saturn Planet with Gold Ring
      ctx.fillStyle = '#c4b5fd';
      ctx.beginPath(); ctx.arc(rx, cy, 26 * u, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = Math.max(2, 5 * u);
      ctx.beginPath(); ctx.ellipse(rx, cy, 46 * u, 14 * u, -0.35, 0, Math.PI * 2); ctx.stroke();
      drawStar4(rx - 36 * u, cy - 26 * u, 10 * u, '#fef08a');
      drawStar4(rx + 34 * u, cy + 26 * u, 9 * u, '#fef08a');
    } else if (fid === 'white' || fid === 'black') {
      // Cute Mochi Cat Face (Left) & Onigiri (Right)
      const catCol = fid === 'black' ? '#fafafa' : '#18181b';
      ctx.fillStyle = fid === 'black' ? '#27272a' : '#fff'; ctx.strokeStyle = catCol; ctx.lineWidth = Math.max(1.5, 3.5 * u);
      ctx.beginPath(); ctx.arc(lx, cy + 4 * u, 26 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      [[-16, -16], [16, -16]].forEach(([ex, ey]) => {
        ctx.beginPath(); ctx.moveTo(lx + ex * u - 8 * u, cy + ey * u); ctx.lineTo(lx + ex * u, cy + ey * u - 14 * u); ctx.lineTo(lx + ex * u + 8 * u, cy + ey * u); ctx.fill(); ctx.stroke();
      });
      ctx.fillStyle = catCol;
      ctx.beginPath(); ctx.arc(lx - 9 * u, cy + 2 * u, 3 * u, 0, Math.PI * 2); ctx.arc(lx + 9 * u, cy + 2 * u, 3 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath(); ctx.arc(lx - 15 * u, cy + 8 * u, 4 * u, 0, Math.PI * 2); ctx.arc(lx + 15 * u, cy + 8 * u, 4 * u, 0, Math.PI * 2); ctx.fill();
      // Right Onigiri
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = catCol;
      ctx.beginPath(); ctx.moveTo(rx, cy - 22 * u); ctx.lineTo(rx - 24 * u, cy + 20 * u); ctx.lineTo(rx + 24 * u, cy + 20 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#18181b'; ctx.fillRect(rx - 10 * u, cy + 8 * u, 20 * u, 12 * u);
    } else if (fid === 'berry') {
      // Strawberry (Left) & Bow (Right)
      ctx.fillStyle = '#e11d48'; ctx.beginPath(); ctx.arc(lx, cy + 4 * u, 24 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#16a34a'; ctx.fillRect(lx - 14 * u, cy - 22 * u, 28 * u, 8 * u);
      ctx.fillStyle = '#fef08a';
      [[-8, 0], [8, 0], [0, 10], [-6, 16], [6, 16]].forEach(([sx, sy]) => { ctx.beginPath(); ctx.arc(lx + sx * u, cy + sy * u, 2.2 * u, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#ec4899';
      ctx.beginPath(); ctx.ellipse(rx - 16 * u, cy, 18 * u, 11 * u, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(rx + 16 * u, cy, 18 * u, 11 * u, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#be185d'; ctx.beginPath(); ctx.arc(rx, cy, 8 * u, 0, Math.PI * 2); ctx.fill();
    } else if (fid === 'daisy') {
      [lx, rx].forEach(dx => {
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; ctx.beginPath(); ctx.arc(dx + Math.cos(a) * 16 * u, cy + Math.sin(a) * 16 * u, 10 * u, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(dx, cy, 11 * u, 0, Math.PI * 2); ctx.fill();
      });
    } else if (fid === 'sky') {
      // Rainbow Left + Sun/Cloud Right
      ['#ef4444','#f97316','#facc15','#22c55e','#38bdf8'].forEach((col, i) => {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, 4.5 * u);
        ctx.beginPath(); ctx.arc(lx, cy + 14 * u, (32 - i * 4.5) * u, Math.PI, 0); ctx.stroke();
      });
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(rx + 10 * u, cy - 10 * u, 18 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(rx - 10 * u, cy + 8 * u, 14 * u, 0, Math.PI * 2); ctx.arc(rx + 8 * u, cy + 8 * u, 16 * u, 0, Math.PI * 2); ctx.fill();
    }
  }

  function composeStrip(targetCanvas, scale, showSelection) {
    const lay = LAYOUTS[B.layoutId];
    const W = Math.round(lay.outW * scale), H = Math.round(lay.outH * scale);
    targetCanvas.width = W; targetCanvas.height = H;
    const ctx = targetCanvas.getContext('2d');
    const fr = B.compareOrig ? FRAMES[0] : (FRAMES.find(f => f.id === B.frameId) || FRAMES[0]);
    ctx.fillStyle = fr.bg; ctx.fillRect(0, 0, W, H);

    const padX = Math.round(W * (lay.cols === 1 ? 0.055 : 0.04)), padTop = Math.round(W * 0.055);
    const footerH = Math.round(H * (lay.id === 'one' ? 0.16 : 0.095)), gap = Math.round(W * 0.025);
    const footerY = H - Math.round(footerH * 0.50);
    if (!B.compareOrig) drawFrameArtwork(ctx, W, H, fr.id, footerY, footerH);

    const cellW = Math.floor((W - padX*2 - gap*(lay.cols-1)) / lay.cols);
    const cellH = Math.floor((H - padTop - footerH - gap*(lay.rows-1)) / lay.rows);
    for (let i = 0; i < lay.count; i++) {
      const c = i % lay.cols, r = Math.floor(i / lay.cols);
      const x = padX + c*(cellW+gap), y = padTop + r*(cellH+gap);
      ctx.fillStyle = '#27272a'; ctx.fillRect(x, y, cellW, cellH);
      const img = B.shots[i];
      if (img) {
        const sc = Math.max(cellW / img.width, cellH / img.height);
        const dw = img.width * sc, dh = img.height * sc;
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, cellW, cellH); ctx.clip();
        if (!B.compareOrig && (B.filterId === 'pixel' || B.filterId === 'gameboy')) {
          const pw = Math.max(24, Math.round(cellW/8)), ph = Math.max(24, Math.round(cellH/8));
          const tmp = document.createElement('canvas'); tmp.width = pw; tmp.height = ph;
          tmp.getContext('2d').drawImage(img, (pw-dw*(pw/cellW))/2, (ph-dh*(ph/cellH))/2, dw*(pw/cellW), dh*(ph/cellH));
          ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, x, y, cellW, cellH); ctx.imageSmoothingEnabled = true;
        } else {
          ctx.drawImage(img, x + (cellW - dw)/2, y + (cellH - dh)/2, dw, dh);
        }
        ctx.restore();
        if (!B.compareOrig) {
          applyPixelEffects(ctx, x, y, cellW, cellH);
          if (B.adj.vignette > 0) {
            const vg = ctx.createRadialGradient(x+cellW/2, y+cellH/2, cellW*0.25, x+cellW/2, y+cellH/2, cellW*0.78);
            vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${(B.adj.vignette/100).toFixed(2)})`);
            ctx.fillStyle = vg; ctx.fillRect(x, y, cellW, cellH);
          }
        }
      }
      if (!B.compareOrig && fr.border) {
        ctx.strokeStyle = fr.border;
        ctx.lineWidth = Math.max(2, Math.round(W * 0.008));
        ctx.strokeRect(x, y, cellW, cellH);
      }
    }

    // Crisp 2-line Photobooth Footer (Caption + Themed Icon & DD.MM.YYYY)
    ctx.fillStyle = fr.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cap = (B.caption || '').trim();
    const dt = new Date();
    const dtStr = `${String(dt.getDate()).padStart(2,'0')}.${String(dt.getMonth()+1).padStart(2,'0')}.${dt.getFullYear()}`;
    if (cap && B.showDate) {
      ctx.font = `900 ${Math.max(12, Math.round(W * 0.048))}px system-ui, sans-serif`;
      ctx.fillText(cap, W / 2, footerY - Math.round(footerH * 0.14));
      ctx.font = `800 ${Math.max(9, Math.round(W * 0.028))}px system-ui, sans-serif`;
      ctx.fillText(`${fr.icon || '✦'} ${dtStr}`, W / 2, footerY + Math.round(footerH * 0.20));
    } else if (cap || B.showDate) {
      ctx.font = `900 ${Math.max(11, Math.round(W * 0.042))}px system-ui, sans-serif`;
      ctx.fillText(cap || `${fr.icon || '✦'} ${dtStr}`, W / 2, footerY);
    }

    if (!B.compareOrig) {
      B.stickers.forEach((st, idx) => {
        const sx = st.x * W, sy = st.y * H, fz = Math.round(st.size * W * 0.11);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate((st.rot||0)*Math.PI/180);
        ctx.font = `${fz}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(st.emoji, 0, 0);
        if (showSelection && idx === B.selSticker) { ctx.strokeStyle = '#e11d48'; ctx.lineWidth = Math.max(2, W*0.004); ctx.strokeRect(-fz*0.6, -fz*0.6, fz*1.2, fz*1.2); }
        ctx.restore();
      });
    }
  }

  const studioPreviewCanvas = document.createElement('canvas');

  function drawPill(c, x, y, w, h, bg, fg, label, action, active = false) {
    c.fillStyle = active ? '#18181b' : bg;
    c.strokeStyle = '#18181b';
    c.lineWidth = 2;
    c.beginPath(); c.roundRect(x, y, w, h, 7); c.fill(); c.stroke();
    c.fillStyle = active ? '#ffffff' : fg;
    c.font = '800 11px system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, x + w / 2, y + h / 2 + 0.5);
    boothHotspots.push({ x, y, w, h, action });
  }

  // === ALWAYS-VERTICAL 3D LCD RENDERER (PW=370, PH=640 across ALL stages!) ===
  function drawBoothScreen() {
    const c = boothScreenCtx, SW = boothScreenCanvas.width, SH = boothScreenCanvas.height; // 640 x 370
    const PW = SH, PH = SW; // 370 x 640 upright
    boothHotspots = [];
    c.fillStyle = '#18181b'; c.fillRect(0, 0, SW, SH);

    c.save();
    c.translate(0, SH);
    c.rotate(-Math.PI / 2);

    if (B.phase === 'connect') {
      c.fillStyle = '#fffdf7'; c.fillRect(8, 8, PW - 16, PH - 16);
      c.fillStyle = '#18181b'; c.font = '900 17px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText('📸 MOCHI BOOTH', 20, 34);
      drawPill(c, PW - 94, 18, 34, 28, '#fff', '#18181b', B.sfxOn ? '🔊' : '🔇', () => { B.sfxOn = !B.sfxOn; });
      drawPill(c, PW - 54, 18, 34, 28, '#fee2e2', '#991b1b', '✕', () => closeBooth());

      drawPill(c, 22, 66, 178, 32, '#fff', '#18181b', '🌐 Cloud 4G/Wi-Fi', () => {
        B.netMode = 'cloud'; syncNetMode('cloud');
      }, B.netMode === 'cloud');
      drawPill(c, 208, 66, 140, 32, '#fff', '#18181b', '📶 Mạng LAN', () => {
        B.netMode = 'lan'; syncNetMode('lan');
      }, B.netMode === 'lan');

      const qr = B.netMode === 'cloud' ? B.cloudQrImg : B.lanQrImg;
      c.fillStyle = '#ffffff'; c.fillRect(67, 118, 236, 236);
      c.strokeStyle = '#18181b'; c.lineWidth = 3.5; c.strokeRect(67, 118, 236, 236);
      if (qr) {
        c.drawImage(qr, 77, 128, 216, 216);
      } else {
        c.fillStyle = '#71717a'; c.font = '700 13px system-ui, sans-serif'; c.textAlign = 'center';
        c.fillText('Đang tạo QR...', PW / 2, 236);
      }

      c.fillStyle = '#18181b'; c.font = '800 14px system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText('Quét QR bằng điện thoại để chụp', PW / 2, 384);
      c.fillStyle = '#52525b'; c.font = '700 12px system-ui, sans-serif';
      c.fillText('Không cần cài app hay đăng nhập!', PW / 2, 408);
      c.fillStyle = '#0f766e'; c.font = '800 12px system-ui, sans-serif';
      c.fillText('🔒 Ảnh chỉ qua RAM tạm, tự xóa khi đóng.', PW / 2, 440);

      const copyLbl = (performance.now() < B.copyToastUntil) ? '✓ Đã copy!' : '📋 Copy link';
      drawPill(c, 22, 476, 154, 38, '#fff', '#18181b', copyLbl, () => {
        const u = B.netMode === 'cloud' ? B.cloudUrl : B.lanUrl;
        if (u && navigator.clipboard) navigator.clipboard.writeText(u).catch(() => {});
        B.copyToastUntil = performance.now() + 1400;
      });
      drawPill(c, 184, 476, 164, 38, '#0d9488', '#fff', '🖼️ Chọn ảnh có sẵn', () => el('bhLocalInput').click());

      const activeU = B.netMode === 'cloud' ? B.cloudUrl : B.lanUrl;
      c.fillStyle = '#71717a'; c.font = '600 10px monospace'; c.textAlign = 'center';
      c.fillText((activeU || 'Đang khởi tạo...').slice(0, 44), PW / 2, 560);
    } else if (B.phase === 'booth') {
      if (B.liveImg) {
        const f = FILTERS.find(x => x.id === B.filterId) || FILTERS[0];
        c.save(); c.filter = f.css || 'none';
        const sc = Math.max(PW / B.liveImg.width, PH / B.liveImg.height);
        const dw = B.liveImg.width * sc, dh = B.liveImg.height * sc;
        c.drawImage(B.liveImg, (PW - dw) / 2, (PH - dh) / 2, dw, dh);
        c.restore();
      } else {
        c.fillStyle = '#a1a1aa'; c.font = '800 15px system-ui, sans-serif'; c.textAlign = 'center';
        c.fillText('📱 Điều khiển chụp trên điện thoại nhé!', PW / 2, PH / 2);
      }
      drawPill(c, 12, 14, 34, 30, '#fee2e2', '#991b1b', '✕', () => closeBooth());
      c.fillStyle = 'rgba(255,253,247,0.92)'; c.beginPath(); c.roundRect(52, 14, 232, 30, 8); c.fill();
      c.fillStyle = '#18181b'; c.font = '800 12px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(B.poseText.slice(0, 26), 60, 29);
      const cnt = LAYOUTS[B.layoutId].count;
      c.fillStyle = '#e11d48'; c.beginPath(); c.roundRect(PW - 78, 14, 66, 30, 8); c.fill();
      c.fillStyle = '#fff'; c.font = '900 13px system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(`${B.shots.length}/${cnt}`, PW - 45, 29);
      if (B.countdownVal > 0) {
        c.fillStyle = '#fff'; c.font = '900 120px system-ui, sans-serif';
        c.strokeStyle = '#e11d48'; c.lineWidth = 10;
        c.strokeText(String(B.countdownVal), PW / 2, PH / 2 + 40);
        c.fillText(String(B.countdownVal), PW / 2, PH / 2 + 40);
      }
    } else if (B.phase === 'studio') {
      c.fillStyle = '#fffdf7'; c.fillRect(0, 0, PW, PH);

      // LEFT COLUMN (x=6..162, y=8..632 — 100% height preview, exact 1:1 with print!)
      c.fillStyle = '#f4f4f5'; c.strokeStyle = '#18181b'; c.lineWidth = 2;
      c.beginPath(); c.roundRect(6, 8, 156, PH - 16, 9); c.fill(); c.stroke();
      if (B.studioDirty) {
        B.studioDirty = false;
        composeStrip(studioPreviewCanvas, 0.5, true);
      }
      const fitSc = Math.min(144 / studioPreviewCanvas.width, (PH - 28) / studioPreviewCanvas.height);
      const pvw = Math.round(studioPreviewCanvas.width * fitSc);
      const pvh = Math.round(studioPreviewCanvas.height * fitSc);
      const pvx = Math.round(6 + (156 - pvw) / 2), pvy = Math.round(8 + (PH - 16 - pvh) / 2);
      B.studioLayoutRect = { x: pvx / PW, y: pvy / PH, w: pvw / PW, h: pvh / PH };
      c.drawImage(studioPreviewCanvas, pvx, pvy, pvw, pvh);
      c.fillStyle = 'rgba(24,24,27,0.72)'; c.beginPath(); c.roundRect(132, 14, 24, 22, 6); c.fill();
      c.fillStyle = '#fff'; c.font = '800 11px sans-serif'; c.textAlign = 'center'; c.fillText('🔍', 144, 25);

      // RIGHT COLUMN (x=168..364 — Edit controls on right!)
      const rx = 168, rw = PW - rx - 6; // 196px
      c.fillStyle = '#fef3c7'; c.beginPath(); c.roundRect(rx, 8, rw, 34, 8); c.fill();
      c.fillStyle = '#18181b'; c.font = '900 12px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText('✨ STUDIO', rx + 8, 25);
      drawPill(c, PW - 102, 11, 28, 28, '#fff', '#18181b', '↩', () => applyHistory(B.histIdx - 1));
      drawPill(c, PW - 70,  11, 28, 28, '#fff', '#18181b', '↪', () => applyHistory(B.histIdx + 1));
      drawPill(c, PW - 38,  11, 28, 28, '#fee2e2', '#991b1b', '✕', () => closeBooth());

      // 2x2 Tabs (y=48..108)
      const tabs = [['filter','🎨 Lọc'],['adjust','🎚️ Chỉnh'],['frame','🖼️ Khung'],['decor','✨ Decor']];
      tabs.forEach(([tid, tlbl], idx) => {
        const col = idx % 2, row = Math.floor(idx / 2);
        drawPill(c, rx + col * 100, 48 + row * 32, 94, 28, '#fff', '#18181b', tlbl, () => { B.studioTab = tid; }, B.studioTab === tid);
      });

      // Tab Body (y=116..536)
      c.fillStyle = '#ffffff'; c.strokeStyle = '#18181b'; c.lineWidth = 2;
      c.beginPath(); c.roundRect(rx, 116, rw, 420, 9); c.fill(); c.stroke();

      if (B.studioTab === 'filter') {
        FILTERS.forEach((f, i) => {
          const col = i % 2, row = Math.floor(i / 2);
          drawPill(c, rx + 8 + col * 92, 126 + row * 48, 86, 40, '#fffdf7', '#18181b', f.name, () => {
            B.filterId = f.id; pushHistory(); B.studioDirty = true;
          }, B.filterId === f.id);
        });
        drawPill(c, rx + 8, 486, rw - 16, 36, B.compareOrig ? '#18181b' : '#f4f4f5', B.compareOrig ? '#fff' : '#18181b', '👁️ So sánh ảnh gốc', () => {
          B.compareOrig = !B.compareOrig; B.studioDirty = true;
        }, B.compareOrig);
      } else if (B.studioTab === 'adjust') {
        const adjs = [['bright','Sáng',10],['contrast','T.phản',10],['warmth','Ấm',10],['sat','B.hòa',15],['vignette','Viền',15],['grain','Hạt',15]];
        adjs.forEach(([k, lbl, step], i) => {
          const by = 126 + i * 56;
          c.fillStyle = '#18181b'; c.font = '800 12px system-ui, sans-serif'; c.textAlign = 'left';
          c.fillText(`${lbl}: ${B.adj[k] || 0}`, rx + 10, by + 20);
          drawPill(c, rx + 104, by + 4, 38, 34, '#fff', '#18181b', '-', () => { B.adj[k] = Math.max(-40, (B.adj[k]||0) - step); pushHistory(); B.studioDirty = true; });
          drawPill(c, rx + 148, by + 4, 38, 34, '#fff', '#18181b', '+', () => { B.adj[k] = Math.min(60, (B.adj[k]||0) + step); pushHistory(); B.studioDirty = true; });
        });
        drawPill(c, rx + 8, 486, rw - 16, 36, '#f4f4f5', '#18181b', '↺ Đặt lại', () => {
          B.adj = { bright:0, contrast:0, warmth:0, sat:0, vignette:0, grain:0 }; pushHistory(); B.studioDirty = true;
        });
      } else if (B.studioTab === 'frame') {
        FRAMES.forEach((fr, i) => {
          const col = i % 2, row = Math.floor(i / 2);
          drawPill(c, rx + 8 + col * 92, 126 + row * 56, 86, 44, '#fffdf7', '#18181b', fr.name, () => {
            B.frameId = fr.id; pushHistory(); B.studioDirty = true;
          }, B.frameId === fr.id);
        });
      } else if (B.studioTab === 'decor') {
        STICKERS.forEach((em, i) => {
          const col = i % 4, row = Math.floor(i / 4);
          drawPill(c, rx + 8 + col * 46, 126 + row * 44, 42, 36, '#fffdf7', '#18181b', em, () => {
            B.stickers.push({ emoji: em, x: 0.5, y: 0.45, size: 1.0, rot: 0 });
            B.selSticker = B.stickers.length - 1;
            pushHistory(); B.studioDirty = true;
          });
        });
        if (B.selSticker >= 0) {
          drawPill(c, rx + 8,   270, 42, 34, '#fff', '#18181b', 'A-', () => { B.stickers[B.selSticker].size = Math.max(0.5, B.stickers[B.selSticker].size - 0.15); pushHistory(); B.studioDirty = true; });
          drawPill(c, rx + 54,  270, 42, 34, '#fff', '#18181b', 'A+', () => { B.stickers[B.selSticker].size = Math.min(2.4, B.stickers[B.selSticker].size + 0.15); pushHistory(); B.studioDirty = true; });
          drawPill(c, rx + 100, 270, 42, 34, '#fff', '#18181b', '↻', () => { B.stickers[B.selSticker].rot = ((B.stickers[B.selSticker].rot||0)+15)%360; pushHistory(); B.studioDirty = true; });
          drawPill(c, rx + 146, 270, 42, 34, '#fee2e2', '#991b1b', '🗑', () => { B.stickers.splice(B.selSticker,1); B.selSticker=-1; pushHistory(); B.studioDirty = true; });
        }
        drawPill(c, rx + 8, 330, rw - 16, 40, '#fff', '#18181b', `✏️ Chữ: ${(B.caption||'').slice(0,14)}`, () => {
          capInput.value = B.caption;
          capModal.classList.add('open');
          capInput.focus();
        });
        drawPill(c, rx + 8, 382, rw - 16, 40, '#fff', '#18181b', B.showDate ? '📅 Ngày in: BẬT' : '📅 Ngày in: TẮT', () => {
          B.showDate = !B.showDate; pushHistory(); B.studioDirty = true;
        }, B.showDate);
      }

      // Bottom Action Buttons (y=544..630)
      drawPill(c, rx, 544, rw, 38, '#fff', '#18181b', '🔄 Chụp lại', resetBoothRound);
      drawPill(c, rx, 588, rw, 44, '#e11d48', '#fff', '🖨️ IN ẢNH NGAY', () => setPhase('print'));
    }
    c.restore();
    boothScreenTex.needsUpdate = true;
  }

  function syncNetMode(mode) {
    B.netMode = mode === 'lan' ? 'lan' : 'cloud';
    if (B.netMode === 'cloud') connectBoothWs();
    else disconnectBoothWs();
    if (!B.localBase || !B.token) return;
    fetch(`${B.localBase}/mode?t=${encodeURIComponent(B.token)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode })
    }).catch(() => {});
  }

  function uvToPoint(uv) {
    return { x: uv.y * 370, y: uv.x * 640 };
  }

  // === 3D ANIMATION & RAYCASTER HOOKS ===
  window._boothAnimTick = function(now, dt) {
    const ease = 1 - Math.exp(-8.5 * dt);
    B.camRotY += (B.targetCamRotY - B.camRotY) * ease;
    B.camRotZ += (B.targetCamRotZ - B.camRotZ) * ease;
    B.camPosX += (B.targetCamPosX - B.camPosX) * ease;
    B.flipX += (B.targetFlipX - B.flipX) * ease;
    if (boothCamPivot) {
      boothCamPivot.rotation.y = B.camRotY;
      boothCamPivot.rotation.z = B.camRotZ;
      boothCamPivot.position.x = B.camPosX;
    }
    if (boothFlipPivot) {
      boothFlipPivot.rotation.x = B.flipX;
      boothScreenTex.repeat.set(1, 1);
      boothScreenTex.offset.set(0, 0);
    }
    if (B.shutterPulse > 0) {
      B.shutterPulse = Math.max(0, B.shutterPulse - dt * 5.0);
      const s = Math.sin(B.shutterPulse * Math.PI);
      if (boothShutterMesh) boothShutterMesh.position.y = boothShutterMesh.userData.baseY - s * 0.08;
      if (boothLensGroup) boothLensGroup.position.z = 0.46 + s * 0.14;
      if (boothCamPivot) boothCamPivot.position.z = -s * 0.08;
    }
    if (B.flashPower > 0) {
      B.flashPower = Math.max(0, B.flashPower - dt * 6.0);
      if (boothFlashMat) boothFlashMat.emissiveIntensity = 0.14 + B.flashPower * 4.8;
    }
    if (B.phase !== 'print') drawBoothScreen();
  };

  window._boothPointerDown = function(rc) {
    if (!boothScreenMesh || B.phase === 'print') return false;
    const hits = rc.intersectObject(boothScreenMesh, false);
    if (!hits.length || !hits[0].uv) return false;
    const pt = uvToPoint(hits[0].uv);
    for (let i = boothHotspots.length - 1; i >= 0; i--) {
      const h = boothHotspots[i];
      if (pt.x >= h.x && pt.x <= h.x + h.w && pt.y >= h.y && pt.y <= h.y + h.h) {
        sfx('click');
        h.action();
        return true;
      }
    }
    if (B.phase === 'studio') {
      const nx = (pt.x / 370 - B.studioLayoutRect.x) / B.studioLayoutRect.w;
      const ny = (pt.y / 640 - B.studioLayoutRect.y) / B.studioLayoutRect.h;
      if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) {
        let found = -1;
        for (let i = B.stickers.length - 1; i >= 0; i--) {
          if (Math.hypot(nx - B.stickers[i].x, ny - B.stickers[i].y) < 0.11 * B.stickers[i].size) { found = i; break; }
        }
        if (found >= 0) {
          B.selSticker = found;
          draggingSticker = true;
          B.studioDirty = true;
          return true;
        }
        openZoomEditor();
        return true;
      }
    }
    return false;
  };
  window._boothPointerMove = function(rc) {
    if (!draggingSticker || B.selSticker < 0 || !boothScreenMesh) return false;
    const hits = rc.intersectObject(boothScreenMesh, false);
    if (hits.length && hits[0].uv) {
      const pt = uvToPoint(hits[0].uv);
      const nx = (pt.x / 370 - B.studioLayoutRect.x) / B.studioLayoutRect.w;
      const ny = (pt.y / 640 - B.studioLayoutRect.y) / B.studioLayoutRect.h;
      B.stickers[B.selSticker].x = Math.max(0.05, Math.min(0.95, nx));
      B.stickers[B.selSticker].y = Math.max(0.05, Math.min(0.95, ny));
      B.studioDirty = true;
    }
    return true;
  };
  window._boothPointerUp = function() {
    if (draggingSticker) { draggingSticker = false; pushHistory(); }
  };

  // === FULL-WINDOW ZOOM STICKER & FRAME EDITOR ===
  const zoomModal = el('boothZoomModal');
  const bzViewport = el('bzViewport');
  const zoomCanvas = el('bhZoomCanvas');
  const bzZoomBadge = el('bzZoomBadge');
  const bzZoomReset = el('bzZoomReset');
  const bzFrameGrid = el('bzFrameGrid');
  const bzGrid = el('bzStkGrid');
  const bzSelBar = el('bzSelBar');
  let zoomDragging = false;
  let panDragging = false;
  let panStartX = 0;
  let panStartY = 0;
  let viewZoom = 1.0;
  let viewPanX = 0;
  let viewPanY = 0;

  function applyZoomTransform() {
    zoomCanvas.style.transform = `translate(${viewPanX.toFixed(1)}px, ${viewPanY.toFixed(1)}px) scale(${viewZoom.toFixed(3)})`;
    bzZoomBadge.textContent = Math.round(viewZoom * 100) + '%';
    bzZoomReset.classList.toggle('show', viewZoom > 1.01);
    zoomCanvas.style.cursor = viewZoom > 1.01 ? (panDragging ? 'grabbing' : 'grab') : 'default';
  }
  function resetViewZoom() {
    viewZoom = 1.0; viewPanX = 0; viewPanY = 0;
    applyZoomTransform();
  }
  function clampPan() {
    const rect = bzViewport.getBoundingClientRect();
    const maxX = Math.max(0, (rect.width * (viewZoom - 1)) * 0.55);
    const maxY = Math.max(0, (rect.height * (viewZoom - 1)) * 0.55);
    viewPanX = Math.max(-maxX, Math.min(maxX, viewPanX));
    viewPanY = Math.max(-maxY, Math.min(maxY, viewPanY));
  }

  function renderZoomCanvas() {
    if (!zoomModal.classList.contains('open')) return;
    composeStrip(zoomCanvas, 0.75, true);
    bzSelBar.style.display = B.selSticker >= 0 ? 'flex' : 'none';
    bzFrameGrid.querySelectorAll('.bz-frm').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fid === B.frameId);
    });
  }
  function openZoomEditor() {
    resetViewZoom();
    zoomModal.classList.add('open');
    zoomModal.setAttribute('aria-hidden', 'false');
    renderZoomCanvas();
  }
  FRAMES.forEach((f) => {
    const b = document.createElement('button');
    b.className = 'bz-frm';
    b.dataset.fid = f.id;
    b.type = 'button';
    const sw = document.createElement('span');
    sw.className = 'bz-fsw';
    sw.style.background = f.bg;
    b.appendChild(sw);
    b.appendChild(document.createTextNode(f.name));
    b.addEventListener('click', () => {
      B.frameId = f.id;
      pushHistory();
      B.studioDirty = true;
      renderZoomCanvas();
    });
    bzFrameGrid.appendChild(b);
  });
  STICKERS.forEach(em => {
    const b = document.createElement('button');
    b.className = 'bz-stk'; b.textContent = em; b.type = 'button';
    b.addEventListener('click', () => {
      B.stickers.push({ emoji: em, x: 0.5, y: 0.45, size: 1.0, rot: 0 });
      B.selSticker = B.stickers.length - 1;
      pushHistory(); B.studioDirty = true; renderZoomCanvas();
    });
    bzGrid.appendChild(b);
  });
  bzViewport.addEventListener('wheel', (e) => {
    if (!zoomModal.classList.contains('open')) return;
    e.preventDefault();
    const prev = viewZoom;
    const factor = e.deltaY < 0 ? 1.16 : (1 / 1.16);
    let next = Math.max(1.0, Math.min(4.0, prev * factor));
    if (next <= 1.01) {
      resetViewZoom();
      return;
    }
    const vRect = bzViewport.getBoundingClientRect();
    const cx = e.clientX - (vRect.left + vRect.width * 0.5);
    const cy = e.clientY - (vRect.top + vRect.height * 0.5);
    const ratio = next / prev;
    viewPanX = cx - (cx - viewPanX) * ratio;
    viewPanY = cy - (cy - viewPanY) * ratio;
    viewZoom = next;
    clampPan();
    applyZoomTransform();
  }, { passive: false });
  bzZoomReset.addEventListener('click', resetViewZoom);
  zoomCanvas.addEventListener('pointerdown', (e) => {
    const rect = zoomCanvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    let found = -1;
    for (let i = B.stickers.length - 1; i >= 0; i--) {
      if (Math.hypot(nx - B.stickers[i].x, ny - B.stickers[i].y) < 0.08 * B.stickers[i].size) { found = i; break; }
    }
    B.selSticker = found;
    if (found >= 0) {
      zoomDragging = true;
      B.studioDirty = true;
      renderZoomCanvas();
    } else if (viewZoom > 1.01) {
      panDragging = true;
      panStartX = e.clientX - viewPanX;
      panStartY = e.clientY - viewPanY;
      applyZoomTransform();
    } else {
      B.studioDirty = true;
      renderZoomCanvas();
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (panDragging) {
      viewPanX = e.clientX - panStartX;
      viewPanY = e.clientY - panStartY;
      clampPan();
      applyZoomTransform();
      return;
    }
    if (!zoomDragging || B.selSticker < 0) return;
    const rect = zoomCanvas.getBoundingClientRect();
    B.stickers[B.selSticker].x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    B.stickers[B.selSticker].y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    B.studioDirty = true; renderZoomCanvas();
  });
  window.addEventListener('pointerup', () => {
    if (panDragging) { panDragging = false; applyZoomTransform(); }
    if (zoomDragging) { zoomDragging = false; pushHistory(); }
  });
  el('bzMinus').addEventListener('click', () => { if (B.selSticker>=0) { B.stickers[B.selSticker].size=Math.max(0.5,B.stickers[B.selSticker].size-0.15); pushHistory(); B.studioDirty=true; renderZoomCanvas(); } });
  el('bzPlus').addEventListener('click', () => { if (B.selSticker>=0) { B.stickers[B.selSticker].size=Math.min(2.4,B.stickers[B.selSticker].size+0.15); pushHistory(); B.studioDirty=true; renderZoomCanvas(); } });
  el('bzRotL').addEventListener('click', () => { if (B.selSticker>=0) { B.stickers[B.selSticker].rot=((B.stickers[B.selSticker].rot||0)+345)%360; pushHistory(); B.studioDirty=true; renderZoomCanvas(); } });
  el('bzRotR').addEventListener('click', () => { if (B.selSticker>=0) { B.stickers[B.selSticker].rot=((B.stickers[B.selSticker].rot||0)+15)%360; pushHistory(); B.studioDirty=true; renderZoomCanvas(); } });
  el('bzDel').addEventListener('click', () => { if (B.selSticker>=0) { B.stickers.splice(B.selSticker,1); B.selSticker=-1; pushHistory(); B.studioDirty=true; renderZoomCanvas(); } });
  el('bzUndo').addEventListener('click', () => { applyHistory(B.histIdx - 1); renderZoomCanvas(); });
  el('bzRedo').addEventListener('click', () => { applyHistory(B.histIdx + 1); renderZoomCanvas(); });
  el('bzDone').addEventListener('click', () => { zoomModal.classList.remove('open'); zoomModal.setAttribute('aria-hidden', 'true'); });

  el('bhCapCancel').addEventListener('click', () => capModal.classList.remove('open'));
  el('bhCapOk').addEventListener('click', () => {
    B.caption = capInput.value;
    capModal.classList.remove('open');
    zoomModal.classList.remove('open');
    pushHistory(); B.studioDirty = true;
  });
  el('bhLocalInput').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const cnt = LAYOUTS[B.layoutId].count;
    B.shots = [];
    for (let i = 0; i < Math.min(cnt, files.length); i++) {
      const url = URL.createObjectURL(files[i]);
      const im = new Image();
      await new Promise(res => { im.onload = res; im.src = url; });
      B.shots.push(im);
    }
    el('bhLocalInput').value = '';
    setPhase('studio');
  });

  async function exportStrip(copyClipboard) {
    const off = document.createElement('canvas');
    composeStrip(off, 1, false);
    const dataUrl = off.toDataURL('image/png');
    if (B.localBase && B.token) {
      try {
        const r = await fetch(`${B.localBase}/save?t=${encodeURIComponent(B.token)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data_url: dataUrl, copy_clipboard: copyClipboard }),
        });
        const j = await r.json();
        if (j && j.ok) {
          const msg = copyClipboard
            ? (j.copied ? '📋 Đã copy PNG & lưu: ' + j.path : '💾 Đã lưu: ' + j.path)
            : ('💾 Đã lưu ảnh: ' + j.path);
          if (window.ps && typeof window.ps.toast === 'function') window.ps.toast(msg, 'success');
          else showSpeech(msg, 4500);
          return;
        }
      } catch (_) {}
    }
    const a = document.createElement('a'); a.href = dataUrl; a.download = 'mochi-booth.png'; a.click();
  }

  el('bhSavePngBtn').addEventListener('click', () => exportStrip(false));
  el('bhCopyPngBtn').addEventListener('click', () => exportStrip(true));
  el('bhBackStudioBtn').addEventListener('click', () => setPhase('studio'));
  el('bhNewShotBtn').addEventListener('click', resetBoothRound);
  el('bhPrintCloseBtn').addEventListener('click', closeBooth);

  function closeBooth() {
    printStage.classList.remove('open');
    capModal.classList.remove('open');
    if (renderer && renderer.domElement) renderer.domElement.style.visibility = 'visible';
    mochiBoothGroup.visible = true;
    stopPreviewLoop();
    disconnectBoothWs();
    if (statusTimer) { clearInterval(statusTimer); statusTimer = null; }
    window._ccRunning = false;
    if (window.ps && typeof window.ps.run === 'function') window.ps.run('booth_stop').catch(() => {});
    screen = 'menu_hub';
    syncDeviceModelForScreen();
    if (typeof onResize === 'function') onResize();
  }

  window.openChupChoet = async function() {
    screen = 'mochi_booth';
    syncDeviceModelForScreen();
    B.roundId += 1;
    B.shots = []; B.stickers = []; B.selSticker = -1;
    B.fetchedShotIds.clear();
    B.inFlightShotIds.clear();
    B.fetchedShotIds = new Set();
    B.lastGoStudioSeq = 0;
    B.lastResetSeq = 0;
    B.camRotZ = Math.PI * 0.5; B.targetCamRotZ = Math.PI * 0.5;
    if (B.history.length === 0) pushHistory();
    setPhase('connect');

    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run('booth_start');
        const j = res && res.json ? res.json : res;
        if (j && j.ok) {
          B.localBase = j.local_base;
          B.token = j.token;
          B.lanUrl = j.lan_url || '';
          B.cloudUrl = j.cloud_url || '';
          B.cloudQrImg = await svgToImage(j.cloud_qr_svg || j.qr_svg);
          B.lanQrImg = await svgToImage(j.lan_qr_svg || '');
          window._ccRunning = true;
          connectBoothWs();
          if (statusTimer) clearInterval(statusTimer);
          statusTimer = setInterval(pollServerStatus, 320);
          pollServerStatus();
        }
      } catch (_) {}
    }
  };
})();

loadingEl.classList.add('hide');
requestAnimationFrame(animate);

window.MochiModules && window.MochiModules.markLoaded('15-mochi-booth.js');
