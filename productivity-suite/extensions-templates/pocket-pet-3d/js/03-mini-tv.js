// ============================================================
// Pocket Pet 3D — Mochi | Module: 03-mini-tv.js
// Mochi Mini-TV 3D In-LCD Video Player & Proxy Client
// ============================================================
// ============================================================
// MOCHI MINI-TV — 100% TRUE 3D IN-LCD VIDEO PLAYER (ZERO OVERLAY!)
// ============================================================
const tvVideo = document.createElement('video');
tvVideo.playsInline = true;
tvVideo.crossOrigin = 'anonymous';
tvVideo.preload = 'auto';

const tvAudio = document.createElement('audio');
tvAudio.preload = 'auto';

let clipYtPrompt = null; // { url, videoId, quip, shownAt, isSwitch }
let lastPromptedYtId = null;
const TV_SPEEDS = [1, 1.25, 1.5, 2];

// Clean, minimal single-source-of-truth Mini TV state
// phase: 'idle' | 'resolving' | 'ready' | 'ended' | 'error'
const miniTv = {
  active: false,
  bossHidden: false,
  bgPlaying: false,
  phase: 'idle',
  error: '',
  url: '',
  videoId: '',
  title: 'Mochi Mini-TV',
  qualBadge: 'TV',
  mode: 'muxed', // 'muxed' (preferred) | 'dual' | 'hls'
  fitCover: true,
  muted: false,
  playing: false,
  speedIdx: 0,
  hudUntil: 0,
  nextLoading: false,
  playedIds: [],
  demoMode: false,
  demoSec: 0,
  demoLastTick: 0,
  _retriedFresh: false,
  _triedWebm: false,
  _triedAlt: false,
  _codec: 'h264',
  _fallbackQueue: [],
  _resolveGen: 0,
  _seekGen: 0,
  _seekingPause: false,
  _awaitVideoStartForAudio: false,
  _lastPlayTime: -1,
  _prevRawTime: -1,
  _forwardAccum: 0,
  _lastAdvanceAt: 0,
  _seekDebounceTimer: null,
  _seekWatchdogTimer: null,
  _pendingSeekSec: -1,
  _seekTargetSec: -1,
  _seekReloadCount: 0,
  _resumeAfterReloadSec: 0,
  _baseStreamUrl: '',
  _baseAudioUrl: '',
};

// Derived live spinner state: NEVER stays stuck when video frames are actually advancing!
function isTvSpinningNow(now = performance.now()) {
  if (miniTv.phase === 'resolving' || miniTv.nextLoading) return true;
  if (miniTv.phase === 'ready' && !miniTv.demoMode) {
    if (miniTv._seekingPause) return true;
    if (!tvVideo.paused) {
      if (miniTv._lastAdvanceAt > 0 && (now - miniTv._lastAdvanceAt) < 1200) return false;
      if (tvVideo.readyState >= 3 && !tvVideo.seeking) return false;
      return Boolean(tvVideo.seeking || tvVideo.readyState < 3);
    }
  }
  return false;
}

function getAdaptiveLcdUiScale() {
  const vw = Math.max(220, window.innerWidth || (stageEl ? stageEl.clientWidth : 640));
  const vh = Math.max(180, window.innerHeight || (stageEl ? stageEl.clientHeight : 432));
  const effW = Math.min(vw, vh * 1.48);
  return Math.max(1.0, Math.min(1.65, 620 / effW));
}

let lastTvWakeAt = 0;
function wakeTvHud(force = true) {
  const t = performance.now();
  miniTv.hudUntil = t + 2200;
  if (force || t - lastTvWakeAt > 200) {
    lastTvWakeAt = t;
    lcdDirty = true;
  }
}

window.addEventListener('pointerleave', () => {
  lcdPointer.inside = false;
  if (screen === 'mini_tv') {
    miniTv.hudUntil = 0;
    lcdDirty = true;
  }
});

// Inline paste modal (reliable on Ubuntu WebKitGTK)
const tvPasteModalEl = document.getElementById('tvPasteModal');
const tvPasteInputEl = document.getElementById('tvPasteInput');
const tvPasteGoEl = document.getElementById('tvPasteGo');
const tvPasteCancelEl = document.getElementById('tvPasteCancel');

function openTvPasteModal(prefill = '') {
  if (!tvPasteModalEl || !tvPasteInputEl) return;
  tvPasteInputEl.value = prefill || '';
  tvPasteModalEl.classList.add('open');
  setTimeout(() => { tvPasteInputEl.focus(); tvPasteInputEl.select(); }, 30);
}
function closeTvPasteModal() {
  if (tvPasteModalEl) tvPasteModalEl.classList.remove('open');
}
if (tvPasteGoEl) {
  tvPasteGoEl.addEventListener('click', () => {
    const val = (tvPasteInputEl?.value || '').trim();
    closeTvPasteModal();
    if (val) startMiniTv(val);
  });
}
if (tvPasteCancelEl) tvPasteCancelEl.addEventListener('click', () => closeTvPasteModal());
if (tvPasteInputEl) {
  tvPasteInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = tvPasteInputEl.value.trim();
      closeTvPasteModal();
      if (val) startMiniTv(val);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeTvPasteModal();
    }
  });
}
if (tvPasteModalEl) {
  tvPasteModalEl.addEventListener('click', (e) => { if (e.target === tvPasteModalEl) closeTvPasteModal(); });
}

// Ultra-simple media bindings: ONLY 4 core events, NEVER pause audio on video waiting!
tvVideo.onplay = () => {
  miniTv._seekingPause = false;
  miniTv.playing = true;
  if (miniTv.mode === 'dual' && tvAudio.src) {
    tvAudio.playbackRate = tvVideo.playbackRate;
    tvAudio.muted = miniTv.muted;
    tvAudio.volume = 1.0;
    // During post-seek video-first handoff, wait for first video frame advance before unpausing audio!
    if (!miniTv._awaitVideoStartForAudio && tvAudio.paused) {
      tvAudio.play().catch(() => {});
    }
  } else {
    tvVideo.muted = miniTv.muted;
    tvVideo.volume = 1.0;
  }
  lcdDirty = true;
};
tvVideo.onpause = () => {
  if (miniTv._seekingPause) return;
  miniTv.playing = false;
  if (miniTv.mode === 'dual' && !tvAudio.paused) tvAudio.pause();
  lcdDirty = true;
};
tvVideo.onended = () => {
  if (!miniTv.active && !miniTv.bgPlaying) return;
  // Guard against WebKitGTK/GStreamer premature EOF while seeking long videos (e.g. 12m of 60m)
  const dur = Number(tvVideo.duration || 0);
  const cur = Number(tvVideo.currentTime || 0);
  if (isFinite(dur) && dur > 5 && cur < dur - 3) {
    const resumeSec = (miniTv._seekTargetSec > 1) ? miniTv._seekTargetSec : cur;
    if (miniTv.playing && resumeSec > 0 && resumeSec < dur - 2) {
      setTimeout(() => {
        if (miniTv.active && miniTv.phase === 'ready' && tvVideo.paused) {
          seekMiniTv(resumeSec);
        }
      }, 150);
    }
    lcdDirty = true;
    return;
  }
  miniTv._seekingPause = false; miniTv._awaitVideoStartForAudio = false;
  miniTv.bgPlaying = false;
  miniTv.playing = false;
  miniTv.phase = 'ended';
  try { tvVideo.pause(); } catch (_) {}
  try { if (miniTv.mode === 'dual') tvAudio.pause(); } catch (_) {}
  wakeTvHud();
  lcdDirty = true;
};
function detectPreferredTvCodec() {
  try {
    const canH264 = Boolean(tvVideo.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'));
    if (canH264) return 'h264';
    const saved = localStorage.getItem('mochi_tv_codec_pref');
    if (saved === 'webm' || saved === 'h264') return saved;
    const canWebm = Boolean(
      tvVideo.canPlayType('video/webm; codecs="vp9, opus"') ||
      tvVideo.canPlayType('video/webm; codecs="vp8, vorbis"')
    );
    if (!canH264 && canWebm) return 'webm';
  } catch (_) {}
  return 'auto';
}

function rememberWorkingTvCodec(codec) {
  if (codec !== 'webm' && codec !== 'h264') return;
  try { localStorage.setItem('mochi_tv_codec_pref', codec); } catch (_) {}
}

function _appendReloadBuster(url) {
  if (!url) return url;
  const clean = String(url).replace(/([?&])_r=\d+&?/g, '$1').replace(/[?&]$/, '');
  const sep = clean.includes('?') ? '&' : '?';
  return `${clean}${sep}_r=${Date.now()}`;
}

function _reloadCurrentStreamAt(targetSec, shouldPlay = true) {
  if (!miniTv._baseStreamUrl) return false;
  if (miniTv._seekWatchdogTimer) { clearTimeout(miniTv._seekWatchdogTimer); miniTv._seekWatchdogTimer = null; }
  miniTv._resumeAfterReloadSec = Math.max(0, targetSec);
  miniTv._seekTargetSec = Math.max(0, targetSec);
  miniTv._seekingPause = true;
  miniTv._prevRawTime = -1;
  miniTv._forwardAccum = 0;
  miniTv._lastAdvanceAt = 0;
  const isDual = (miniTv.mode === 'dual' && Boolean(miniTv._baseAudioUrl));
  miniTv._awaitVideoStartForAudio = Boolean(isDual && shouldPlay);
  try { tvVideo.pause(); } catch (_) {}
  try { tvAudio.pause(); } catch (_) {}
  tvVideo.src = _appendReloadBuster(miniTv._baseStreamUrl);
  tvVideo.playbackRate = TV_SPEEDS[miniTv.speedIdx];
  if (isDual) {
    tvVideo.muted = true;
    tvAudio.src = _appendReloadBuster(miniTv._baseAudioUrl);
    tvAudio.muted = miniTv.muted;
    tvAudio.volume = 1.0;
    tvAudio.playbackRate = TV_SPEEDS[miniTv.speedIdx];
    tvAudio.load();
  } else {
    tvVideo.muted = miniTv.muted;
    tvVideo.volume = 1.0;
  }
  tvVideo.load();
  lcdDirty = true;
  return true;
}

function applyMiniTvCandidate(cand) {
  if (!cand || !cand.stream_url) return false;
  if (miniTv._seekWatchdogTimer) { clearTimeout(miniTv._seekWatchdogTimer); miniTv._seekWatchdogTimer = null; }
  miniTv.mode = cand.mode || 'muxed';
  miniTv._codec = cand.codec || 'h264';
  miniTv._baseStreamUrl = cand.stream_url;
  miniTv._baseAudioUrl = (miniTv.mode === 'dual' && cand.audio_url) ? cand.audio_url : '';
  const codecTag = miniTv._codec === 'webm' ? '·W' : '';
  miniTv.qualBadge = (cand.height ? `${cand.height}p` : 'HD')
    + (miniTv.mode === 'dual' ? '·D' : (miniTv.mode === 'hls' ? '·H' : ''))
    + codecTag;
  miniTv.phase = 'ready';
  miniTv._seekingPause = false;
  miniTv._lastPlayTime = -1;
  miniTv._prevRawTime = -1;
  miniTv._forwardAccum = 0;
  miniTv._lastAdvanceAt = 0;

  if (miniTv.mode === 'dual' && cand.audio_url) {
    miniTv._awaitVideoStartForAudio = true;
    tvVideo.src = cand.stream_url;
    tvAudio.src = cand.audio_url;
    tvAudio.load();
    tvVideo.muted = true;
    tvAudio.muted = miniTv.muted;
    tvAudio.volume = 1.0;
    tvVideo.playbackRate = TV_SPEEDS[miniTv.speedIdx];
    tvAudio.playbackRate = TV_SPEEDS[miniTv.speedIdx];
  } else {
    miniTv._awaitVideoStartForAudio = false;
    try { tvAudio.pause(); tvAudio.removeAttribute('src'); tvAudio.load(); } catch (_) {}
    tvVideo.src = cand.stream_url;
    tvVideo.muted = miniTv.muted;
    tvVideo.volume = 1.0;
    tvVideo.playbackRate = TV_SPEEDS[miniTv.speedIdx];
  }
  // If resuming at a saved seek position, wait for loadedmetadata to seek before playing!
  if (!(miniTv._resumeAfterReloadSec > 1)) {
    tvVideo.play().then(() => { miniTv.playing = true; lcdDirty = true; }).catch(() => {});
  }
  wakeTvHud();
  lcdDirty = true;
  return true;
}

function recoverMiniTvFromMediaError(srcTag = 'video') {
  if (!miniTv.active && !miniTv.bgPlaying) return;
  if (miniTv.bgPlaying) miniTv.bgPlaying = false;
  if (miniTv._seekWatchdogTimer) { clearTimeout(miniTv._seekWatchdogTimer); miniTv._seekWatchdogTimer = null; }
  miniTv._seekingPause = false;
  miniTv._awaitVideoStartForAudio = false;
  // Preserve current or sought timestamp across ANY failover so playback never resets to 0:00!
  const keepSec = (miniTv._seekTargetSec > 1)
    ? miniTv._seekTargetSec
    : (Number(tvVideo.currentTime || 0) > 2 ? Number(tvVideo.currentTime || 0) : miniTv._resumeAfterReloadSec);
  if (keepSec > 1) miniTv._resumeAfterReloadSec = keepSec;

  // Step 1: Instant failover to pre-resolved alternate-codec/mode fallback (<50ms)
  if (Array.isArray(miniTv._fallbackQueue) && miniTv._fallbackQueue.length > 0) {
    const nextCand = miniTv._fallbackQueue.shift();
    if (nextCand && nextCand.stream_url) {
      applyMiniTvCandidate(nextCand);
      return;
    }
  }

  // Step 2: Re-resolve requesting WebM (VP9/VP8 + Opus — works natively on Ubuntu/Mint without gstreamer1.0-libav)
  if (!miniTv._triedWebm && miniTv.url) {
    miniTv._triedWebm = true;
    startMiniTv(miniTv.url, true, 'webm', false);
    return;
  }

  // Step 3: Deep retry bypassing Innertube -> yt-dlp fresh stream
  if (!miniTv._triedAlt && miniTv.url) {
    miniTv._triedAlt = true;
    const altCodec = miniTv._codec === 'h264' ? 'webm' : 'h264';
    startMiniTv(miniTv.url, true, altCodec, true);
    return;
  }

  const ec = (srcTag === 'audio' && tvAudio.error)
    ? tvAudio.error.code
    : (tvVideo.error ? tvVideo.error.code : 0);
  try { tvVideo.pause(); } catch (_) {}
  try { tvAudio.pause(); } catch (_) {}
  if (ec === 2 && !miniTv._retriedFresh && miniTv.url) {
    const curSec = Number(tvVideo.currentTime || 0);
    miniTv._resumeAfterReloadSec = curSec > 2 ? curSec : 0;
    startMiniTv(miniTv.url, true, detectPreferredTvCodec(), false);
    return;
  }
  miniTv.playing = false;
  miniTv.phase = 'error';
  if (ec === 4) {
    miniTv.error = 'Thiếu codec phát video [E4] — thử cài gstreamer1.0-libav hoặc bấm Thử lại';
  } else {
    miniTv.error = `Video không giải mã được [E${ec}] (bấm Thử lại hoặc đổi link)`;
  }
  lcdDirty = true;
}

function _applyPendingResumeSeek() {
  if (!(miniTv._resumeAfterReloadSec > 1)) return false;
  if (!isFinite(tvVideo.duration) || tvVideo.duration <= 2) return false;
  const resumeAt = Math.max(0, Math.min(tvVideo.duration - 0.5, miniTv._resumeAfterReloadSec));
  miniTv._resumeAfterReloadSec = 0;
  miniTv._seekingPause = true;
  miniTv._seekTargetSec = resumeAt;
  const isDual = (miniTv.mode === 'dual' && Boolean(tvAudio.src));
  miniTv._awaitVideoStartForAudio = isDual;
  const seekGen = ++miniTv._seekGen;
  let resumed = false;
  const finishResume = () => {
    if (resumed || seekGen !== miniTv._seekGen) return;
    resumed = true;
    tvVideo.removeEventListener('seeked', finishResume);
    miniTv._seekingPause = false;
    if (!miniTv.active) return;
    tvVideo.playbackRate = TV_SPEEDS[miniTv.speedIdx];
    if (!isDual) {
      tvVideo.muted = miniTv.muted;
      tvVideo.volume = 1.0;
    }
    tvVideo.play().then(() => { miniTv.playing = true; lcdDirty = true; }).catch(() => {});
  };
  tvVideo.addEventListener('seeked', finishResume, { once: true });
  try {
    tvVideo.currentTime = resumeAt;
    if (isDual) tvAudio.currentTime = resumeAt;
  } catch (_) {}
  setTimeout(finishResume, 1200);
  return true;
}

tvVideo.onloadedmetadata = () => {
  _applyPendingResumeSeek();
};

tvVideo.onloadeddata = () => {
  if (miniTv.active && miniTv._codec && tvVideo.videoWidth > 0) {
    rememberWorkingTvCodec(miniTv._codec);
  }
  _applyPendingResumeSeek();
};

tvVideo.onerror = () => {
  if (!miniTv.active && !miniTv.bgPlaying) return;
  if (!tvVideo.getAttribute('src')) return;
  recoverMiniTvFromMediaError('video');
};
tvAudio.onerror = () => {
  if (!miniTv.active && !miniTv.bgPlaying) return;
  if (miniTv.mode !== 'dual' || !tvAudio.getAttribute('src')) return;
  recoverMiniTvFromMediaError('audio');
};
tvAudio.onwaiting = null;
tvAudio.onseeked = null;
tvAudio.oncanplay = null;

// Lightweight safety sync ONLY if a video falls back to dual-stream (runs every 1s)
// Note: intentionally does NOT bail on tvVideo.seeking (WebKitGTK can leave seeking=true while playing)
setInterval(() => {
  if ((!miniTv.active && !miniTv.bgPlaying) || miniTv.mode !== 'dual' || miniTv.phase !== 'ready' || !tvAudio.src) return;
  if (tvVideo.paused || miniTv._seekingPause || miniTv._awaitVideoStartForAudio) return;
  // Only check canvas-frame advance while MiniTV is on-screen; in background, keep audio flowing smoothly!
  if (screen === 'mini_tv') {
    const videoIsAdvancing = (miniTv._lastAdvanceAt > 0 && (performance.now() - miniTv._lastAdvanceAt) < 1500);
    if (!videoIsAdvancing) {
      if (!tvAudio.paused) { try { tvAudio.pause(); } catch (_) {} }
      miniTv._awaitVideoStartForAudio = true;
      miniTv._forwardAccum = 0;
      return;
    }
  }
  if (tvAudio.paused) {
    try { tvAudio.currentTime = tvVideo.currentTime; } catch (_) {}
    tvAudio.muted = miniTv.muted;
    tvAudio.volume = 1.0;
    tvAudio.play().catch(() => {});
    return;
  }
  if (!tvAudio.seeking && tvAudio.readyState >= 2) {
    const drift = Math.abs((tvAudio.currentTime || 0) - (tvVideo.currentTime || 0));
    if (drift > 0.55) {
      try { tvAudio.currentTime = tvVideo.currentTime; } catch (_) {}
    }
  }
}, 600);

// Clean PAUSED-seek + post-seek stall/reset-to-0 watchdog for WebKitGTK/GStreamer!
function seekMiniTv(targetSec, isRetry = false) {
  const dur = miniTv.demoMode ? 180 : (isFinite(tvVideo.duration) && tvVideo.duration > 0 ? tvVideo.duration : 0);
  if (dur <= 0) return;
  const t = Math.max(0, Math.min(dur - 0.4, targetSec));
  wakeTvHud();
  if (miniTv.demoMode) {
    miniTv.phase = 'ready';
    miniTv.demoSec = t;
    lcdDirty = true;
    return;
  }
  if (miniTv._seekWatchdogTimer) {
    clearTimeout(miniTv._seekWatchdogTimer);
    miniTv._seekWatchdogTimer = null;
  }
  const wasEnded = (miniTv.phase === 'ended');
  const shouldPlay = wasEnded || !tvVideo.paused || miniTv.playing;
  const seekGen = ++miniTv._seekGen;
  if (!isRetry) miniTv._seekReloadCount = 0;
  miniTv.phase = 'ready';
  miniTv._seekTargetSec = t;
  miniTv._lastPlayTime = t;
  miniTv._prevRawTime = -1;
  miniTv._forwardAccum = 0;
  miniTv._lastAdvanceAt = 0;

  const isDual = (miniTv.mode === 'dual' && Boolean(tvAudio.src));
  miniTv._awaitVideoStartForAudio = Boolean(isDual && shouldPlay);

  let resumedOnce = false;
  const resumeAfterSeek = () => {
    if (resumedOnce || seekGen !== miniTv._seekGen) return;
    resumedOnce = true;
    tvVideo.removeEventListener('seeked', resumeAfterSeek);
    miniTv._seekingPause = false;
    if (!miniTv.active || screen !== 'mini_tv') {
      miniTv._awaitVideoStartForAudio = false;
      return;
    }
    const resumeAtTs = performance.now();
    if (shouldPlay) {
      const sp = TV_SPEEDS[miniTv.speedIdx];
      tvVideo.playbackRate = sp;
      if (!isDual) {
        tvVideo.muted = miniTv.muted;
        tvVideo.volume = 1.0;
      }
      tvVideo.play().then(() => { miniTv.playing = true; lcdDirty = true; }).catch(() => {});

      // Post-seek watchdog: catches WebKitGTK/GStreamer reset-to-0 or pipeline freeze after seek!
      miniTv._seekWatchdogTimer = setTimeout(() => {
        miniTv._seekWatchdogTimer = null;
        if (seekGen !== miniTv._seekGen || !miniTv.active || miniTv.phase !== 'ready') return;
        const nowCur = Number(tvVideo.currentTime || 0);
        const advanced = (miniTv._lastAdvanceAt > resumeAtTs);
        const snappedToZero = (t > 8 && nowCur < 2.0);
        const stuckFar = (Math.abs(nowCur - t) > 8 && !advanced);
        const frozen = (!advanced && (tvVideo.seeking || tvVideo.readyState < 3 || tvVideo.paused));
        if (snappedToZero || stuckFar || frozen) {
          if (miniTv._seekReloadCount === 0) {
            miniTv._seekReloadCount = 1;
            // Attempt 1: soft nudge (pause -> seek +0.15s -> play)
            seekMiniTv(Math.min(dur - 0.5, t + 0.15), true);
          } else if (miniTv._seekReloadCount === 1 && miniTv._baseStreamUrl) {
            miniTv._seekReloadCount = 2;
            // Attempt 2: clean local-proxy pipeline reload & seek on loadedmetadata (0ms yt-dlp!)
            _reloadCurrentStreamAt(t, true);
          }
        }
      }, 2200);
    }
    lcdDirty = true;
  };

  try {
    // Pause before seek for BOTH muxed and dual so WebKitGTK/GStreamer flushes cleanly without deadlocking!
    miniTv._seekingPause = true;
    try { tvVideo.pause(); } catch (_) {}
    if (isDual) { try { tvAudio.pause(); } catch (_) {} }
    tvVideo.addEventListener('seeked', resumeAfterSeek, { once: true });
    tvVideo.currentTime = t;
    if (isDual) {
      try { tvAudio.currentTime = t; } catch (_) {}
    }
    const seekFallbackMs = dur > 300 ? 1500 : 1000;
    setTimeout(resumeAfterSeek, seekFallbackMs);
  } catch (_) {
    miniTv._seekingPause = false;
    miniTv._awaitVideoStartForAudio = false;
  }
  lcdDirty = true;
}

// Global Boss Key Toggle ('B' or 'Escape' to hide; 'B' on Home to resume in 0ms!)
window.addEventListener('keydown', (e) => {
  if (chatOpen || tvPasteModalEl?.classList.contains('open') || screen === 'mochi_booth' || document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
  if (screen === 'mini_tv' && (e.key === 'b' || e.key === 'B' || e.key === 'Escape')) {
    e.preventDefault(); sfx('click'); stopMiniTv(true); return;
  }
  if (screen === 'main' && miniTv.bossHidden && (e.key === 'b' || e.key === 'B')) {
    e.preventDefault(); sfx('click'); resumeMiniTvFromBoss(); return;
  }
  if (screen === 'mini_tv' && e.key === ' ') {
    e.preventDefault(); toggleMiniTvPlay(); return;
  }
});

const SNEAK_YT_QUIPS = [
  'Ơ kìa, vừa copy link YouTube hả? Muốn xem lén trong giờ làm không?',
  'Bắt quả tang copy link YouTube nha! Mở TV mini xem lén chút không?',
  'Thấy mùi YouTube trong clipboard rồi đó… Xem lén với Mochi không?',
];
const SWITCH_YT_QUIPS = [
  'Vừa copy link YouTube mới kìa! Đổi sang video này luôn không?',
  'Phát hiện link YouTube khác trong clipboard! Chuyển kênh ngay nhé?',
];

function extractYtIdClient(text) {
  if (!text) return null;
  const m = String(text).match(/(https?:\/\/(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?[^\s]*v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})[^\s]*)/i);
  return m ? { url: m[1].trim(), videoId: m[2] } : null;
}

async function readClipboardYouTubeNow() {
  if (window.ps && typeof window.ps.run === 'function') {
    try {
      const res = await window.ps.run('clip_yt');
      const j = res && res.json ? res.json : null;
      if (j && j.url && j.video_id) return { url: j.url, videoId: j.video_id };
    } catch (_) {}
  }
  if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
    try {
      const txt = await navigator.clipboard.readText();
      const yt = extractYtIdClient(txt);
      if (yt) return yt;
    } catch (_) {}
  }
  return null;
}

function triggerSneakWatchPrompt(url, videoId, isSwitch = false) {
  if (!url || !videoId) return;
  if (!isSwitch && videoId === lastPromptedYtId) return;
  if (isSwitch && (videoId === miniTv.videoId || videoId === lastPromptedYtId)) return;
  lastPromptedYtId = videoId;
  const pool = isSwitch ? SWITCH_YT_QUIPS : SNEAK_YT_QUIPS;
  clipYtPrompt = {
    url,
    videoId,
    isSwitch: Boolean(isSwitch),
    quip: pool[Math.floor(Math.random() * pool.length)],
    shownAt: performance.now(),
  };
  activeFloatingNudge = null;
  if (screen === 'mini_tv') wakeTvHud();
  sfx('click');
  lcdDirty = true;
}

async function pollClipboardForYouTube() {
  const allowScreen = (screen === 'main' || screen === 'mini_tv' || screen === 'menu_hub');
  if (!allowScreen || showMusicDeck() || chatOpen || clipYtPrompt || tvPasteModalEl?.classList.contains('open') || screen === 'mochi_booth') return;
  const yt = await readClipboardYouTubeNow();
  if (!yt) return;
  if (screen === 'mini_tv' && miniTv.phase !== 'idle') {
    if (yt.videoId !== miniTv.videoId && yt.videoId !== lastPromptedYtId) {
      triggerSneakWatchPrompt(yt.url, yt.videoId, true);
    }
  } else if (yt.videoId !== lastPromptedYtId) {
    triggerSneakWatchPrompt(yt.url, yt.videoId, false);
  }
}
setInterval(pollClipboardForYouTube, 4500);
window.addEventListener('focus', () => pollClipboardForYouTube());

window.addEventListener('paste', (ev) => {
  if (chatOpen || tvPasteModalEl?.classList.contains('open') || screen === 'mochi_booth') return;
  const txt = (ev.clipboardData && ev.clipboardData.getData('text')) || '';
  const yt = extractYtIdClient(txt);
  if (yt) {
    const isSw = (screen === 'mini_tv' && miniTv.phase !== 'idle' && yt.videoId !== miniTv.videoId);
    triggerSneakWatchPrompt(yt.url, yt.videoId, isSw);
  }
});

function replayMiniTv() {
  sfx('click');
  miniTv.phase = 'ready';
  miniTv.nextLoading = false;
  wakeTvHud();
  if (miniTv.demoMode) {
    miniTv.demoSec = 0;
    miniTv.demoLastTick = performance.now();
    miniTv.playing = true;
    lcdDirty = true;
    return;
  }
  try {
    const isDual = (miniTv.mode === 'dual' && Boolean(tvAudio.src));
    miniTv._prevRawTime = -1;
    miniTv._forwardAccum = 0;
    miniTv._lastAdvanceAt = 0;
    miniTv._awaitVideoStartForAudio = isDual;
    if (isDual) { tvAudio.pause(); tvAudio.currentTime = 0; }
    tvVideo.currentTime = 0;
    tvVideo.play().catch(() => {});
    miniTv.playing = true;
  } catch (_) {}
  lcdDirty = true;
}

async function playNextMiniTv() {
  if (miniTv.nextLoading) return;
  sfx('click');
  wakeTvHud();
  if (miniTv.demoMode || !window.ps || typeof window.ps.run !== 'function') {
    miniTv.phase = 'ready';
    miniTv.demoSec = 0;
    miniTv.demoLastTick = performance.now();
    miniTv.playing = true;
    miniTv.title = 'Lofi Beats · Bài tiếp theo (Demo)';
    lcdDirty = true;
    return;
  }
  if (!miniTv.videoId) { smartPasteOrCheckMiniTv(); return; }
  miniTv.nextLoading = true;
  lcdDirty = true;
  try {
    const excl = (miniTv.playedIds || []).slice(-10).join(',');
    const res = await window.ps.run(`yt_next ${miniTv.videoId} ${excl}`);
    const j = res && res.json ? res.json : null;
    miniTv.nextLoading = false;
    if (j && j.ok && j.url) { startMiniTv(j.url); return; }
    showSpeech('Không tìm thấy bài tiếp theo — dán link mới nhé!', 2200);
    openTvPasteModal('');
  } catch (_) {
    miniTv.nextLoading = false;
    openTvPasteModal('');
  }
  lcdDirty = true;
}

function toggleMiniTvPlay() {
  sfx('click');
  wakeTvHud();
  if (miniTv.phase === 'idle' || miniTv.phase === 'resolving') return;
  if (miniTv.phase === 'ended') { replayMiniTv(); return; }
  if (miniTv.demoMode) {
    miniTv.playing = !miniTv.playing;
    miniTv.demoLastTick = performance.now();
  } else if (tvVideo.paused) {
    const isDual = (miniTv.mode === 'dual' && Boolean(tvAudio.src));
    miniTv._prevRawTime = -1;
    miniTv._forwardAccum = 0;
    miniTv._awaitVideoStartForAudio = isDual;
    if (isDual) {
      try { tvAudio.pause(); tvAudio.currentTime = tvVideo.currentTime; } catch (_) {}
    }
    tvVideo.play().catch(() => {});
    miniTv.playing = true;
  } else {
    tvVideo.pause();
    if (miniTv.mode === 'dual') tvAudio.pause();
    miniTv.playing = false;
  }
  lcdDirty = true;
}

function minimizeMiniTvToBackground(quiet = false) {
  const hasMedia = Boolean(tvVideo.currentSrc || tvVideo.src || miniTv.demoMode);
  if (miniTv.phase !== 'ready' || !hasMedia || (!miniTv.demoMode && tvVideo.paused)) {
    suspendMiniTvState();
    return false;
  }
  clipYtPrompt = null;
  miniTv.active = false;
  miniTv.bossHidden = false;
  miniTv.bgPlaying = true;
  miniTv.playing = true;
  // Keep tvVideo (and tvAudio if dual) running continuously in background with zero canvas overhead!
  if (miniTv.mode === 'dual' && tvAudio.src && tvAudio.paused && !tvVideo.paused) {
    try { tvAudio.currentTime = tvVideo.currentTime; tvAudio.play().catch(() => {}); } catch (_) {}
  }
  if (screen === 'mini_tv') screen = 'main';
  if (!quiet) showSpeech('🎧 Mini TV đang phát trong nền — mở Mini TV để xem lại nhé!', 2200);
  lcdDirty = true;
  lastLcdDraw = 0;
  return true;
}

function resumeMiniTvFromBackground() {
  if (!miniTv.bgPlaying) return false;
  miniTv.bgPlaying = false;
  miniTv.bossHidden = false;
  miniTv.active = true;
  screen = 'mini_tv';
  miniTv._lastAdvanceAt = performance.now();
  wakeTvHud();
  lcdDirty = true;
  lastLcdDraw = 0;
  return true;
}

function suspendMiniTvState() {
  miniTv._seekGen++;
  if (miniTv._seekWatchdogTimer) { clearTimeout(miniTv._seekWatchdogTimer); miniTv._seekWatchdogTimer = null; }
  miniTv._seekTargetSec = -1; miniTv._pendingSeekSec = -1;
  miniTv._seekingPause = false; miniTv._awaitVideoStartForAudio = false;
  miniTv.bgPlaying = false;
  if (miniTv.phase === 'idle') {
    miniTv.active = false;
    return;
  }
  try { tvVideo.pause(); } catch (_) {}
  try { tvAudio.pause(); } catch (_) {}
  miniTv.active = false;
  miniTv.playing = false;
  miniTv.bossHidden = Boolean(tvVideo.currentSrc || tvVideo.src || miniTv.demoMode);
}

function stopMiniTv(bossKey = false, quiet = false) {
  clipYtPrompt = null;
  if (bossKey && miniTv.phase !== 'idle') {
    suspendMiniTvState();
    screen = 'main';
    if (!quiet) {
      showSpeech('Suỵt! Đã giấu TV rồi — bấm B hoặc mở Mini TV là xem tiếp đúng giây đó!', 2400);
    }
    lcdDirty = true;
    return;
  }
  miniTv._resolveGen++;
  miniTv._seekGen++;
  if (miniTv._seekWatchdogTimer) { clearTimeout(miniTv._seekWatchdogTimer); miniTv._seekWatchdogTimer = null; }
  miniTv._seekTargetSec = -1; miniTv._pendingSeekSec = -1; miniTv._resumeAfterReloadSec = 0;
  miniTv._baseStreamUrl = ''; miniTv._baseAudioUrl = '';
  miniTv._seekingPause = false; miniTv._awaitVideoStartForAudio = false;
  miniTv._lastPlayTime = -1; miniTv._prevRawTime = -1; miniTv._forwardAccum = 0;
  miniTv._lastAdvanceAt = 0;
  try { tvVideo.pause(); tvVideo.removeAttribute('src'); tvVideo.load(); } catch (_) {}
  try { tvAudio.pause(); tvAudio.removeAttribute('src'); tvAudio.load(); } catch (_) {}
  miniTv.active = false;
  miniTv.bossHidden = false;
  miniTv.phase = 'idle';
  miniTv.playing = false;
  miniTv.nextLoading = false;
  miniTv.demoMode = false;
  miniTv.error = '';
  screen = 'main';
  lcdDirty = true;
}

function resumeMiniTvFromBoss() {
  if (!miniTv.bossHidden) return false;
  miniTv.bossHidden = false;
  miniTv.active = true;
  screen = 'mini_tv';
  wakeTvHud();
  if (miniTv.demoMode) {
    miniTv.playing = true;
    miniTv.demoLastTick = performance.now();
    lcdDirty = true;
    return true;
  }
  const isDual = (miniTv.mode === 'dual' && Boolean(tvAudio.src));
  miniTv._prevRawTime = -1;
  miniTv._forwardAccum = 0;
  miniTv._lastAdvanceAt = 0;
  miniTv._awaitVideoStartForAudio = isDual;
  if (isDual) {
    try { tvAudio.pause(); tvAudio.currentTime = tvVideo.currentTime; } catch (_) {}
  }
  tvVideo.play().catch(() => {});
  miniTv.playing = true;
  lcdDirty = true;
  return true;
}

async function openMiniTvFromHub() {
  sfx('click');
  if (miniTv.bgPlaying) {
    resumeMiniTvFromBackground();
    readClipboardYouTubeNow().then((clipYt) => {
      if (clipYt && clipYt.videoId && clipYt.videoId !== miniTv.videoId) {
        lastPromptedYtId = null;
        triggerSneakWatchPrompt(clipYt.url, clipYt.videoId, true);
      }
    }).catch(() => {});
    return;
  }
  const clipYt = await readClipboardYouTubeNow();
  if (miniTv.bossHidden) {
    resumeMiniTvFromBoss();
    if (clipYt && clipYt.videoId && clipYt.videoId !== miniTv.videoId) {
      lastPromptedYtId = null;
      triggerSneakWatchPrompt(clipYt.url, clipYt.videoId, true);
    }
    return;
  }
  if (clipYt && clipYt.url) {
    lastPromptedYtId = clipYt.videoId;
    startMiniTv(clipYt.url);
    return;
  }
  screen = 'mini_tv';
  miniTv.active = true;
  miniTv.phase = 'idle';
  miniTv.error = '';
  miniTv.playing = false;
  wakeTvHud();
  lcdDirty = true;
}

async function smartPasteOrCheckMiniTv() {
  sfx('click');
  const clipYt = await readClipboardYouTubeNow();
  if (clipYt && clipYt.url && clipYt.videoId !== miniTv.videoId) {
    lastPromptedYtId = clipYt.videoId;
    startMiniTv(clipYt.url);
    return;
  }
  openTvPasteModal(clipYt ? clipYt.url : (miniTv.url || ''));
}

async function startMiniTv(urlInput, forceFresh = false, preferCodec = null, skipInnertube = false) {
  const rawUrl = String(urlInput || '').trim();
  const effCodec = preferCodec || detectPreferredTvCodec();
  clipYtPrompt = null;
  closeTvPasteModal();
  if (chatOpen) setChatOpen(false);
  try { tvVideo.pause(); tvAudio.pause(); } catch (_) {}

  screen = 'mini_tv';
  miniTv.active = true;
  miniTv.bossHidden = false;
  miniTv.bgPlaying = false;
  miniTv.phase = 'resolving';
  miniTv._retriedFresh = Boolean(forceFresh);
  if (!forceFresh) {
    miniTv._triedWebm = (effCodec === 'webm');
    miniTv._triedAlt = false;
  } else {
    if (effCodec === 'webm') miniTv._triedWebm = true;
    if (skipInnertube) miniTv._triedAlt = true;
  }
  miniTv._fallbackQueue = [];
  miniTv.error = '';
  miniTv.demoMode = false;
  miniTv.nextLoading = false;
  miniTv.playing = false;
  const resolveGen = ++miniTv._resolveGen;
  miniTv._seekGen++;
  if (miniTv._seekWatchdogTimer) { clearTimeout(miniTv._seekWatchdogTimer); miniTv._seekWatchdogTimer = null; }
  if (!forceFresh) { miniTv._resumeAfterReloadSec = 0; miniTv._seekTargetSec = -1; }
  miniTv._pendingSeekSec = -1;
  miniTv._seekingPause = false; miniTv._awaitVideoStartForAudio = false;
  miniTv._lastPlayTime = -1; miniTv._prevRawTime = -1; miniTv._forwardAccum = 0;
  miniTv._lastAdvanceAt = 0;
  miniTv.url = rawUrl;
  const yt = extractYtIdClient(rawUrl);
  miniTv.videoId = yt ? yt.videoId : '';
  if (yt) {
    lastPromptedYtId = yt.videoId;
    if (!miniTv.playedIds.includes(yt.videoId)) {
      miniTv.playedIds.push(yt.videoId);
      if (miniTv.playedIds.length > 16) miniTv.playedIds.shift();
    }
  }
  miniTv.title = yt ? 'YouTube Mini-TV' : (rawUrl ? rawUrl.split('/').pop().slice(0, 36) : 'Mochi Mini-TV');
  wakeTvHud();

  if (/\.(mp4|webm|ogg)(\?|$)/i.test(rawUrl)) {
    miniTv.mode = 'muxed';
    miniTv.qualBadge = 'MP4';
    miniTv.phase = 'ready';
    tvAudio.removeAttribute('src');
    tvVideo.src = rawUrl;
    tvVideo.muted = miniTv.muted;
    tvVideo.playbackRate = TV_SPEEDS[miniTv.speedIdx];
    try { await tvVideo.play(); miniTv.playing = true; } catch (_) {}
    lcdDirty = true;
    return;
  }

  if (window.ps && typeof window.ps.run === 'function' && rawUrl) {
    try {
      const flags = [];
      if (forceFresh) flags.push('--fresh');
      if (effCodec === 'webm') flags.push('--webm');
      else if (effCodec === 'h264') flags.push('--h264');
      if (skipInnertube) flags.push('--alt');
      const flagStr = flags.length ? `${flags.join(' ')} ` : '';
      const res = await window.ps.run(`yt_stream ${flagStr}${rawUrl}`);
      if (resolveGen !== miniTv._resolveGen || !miniTv.active) return;
      const j = res && res.json ? res.json : null;
      if (j && j.ok && j.stream_url) {
        miniTv.title = j.title || 'YouTube Mini-TV';
        miniTv._fallbackQueue = Array.isArray(j.fallbacks) ? j.fallbacks.slice() : [];
        applyMiniTvCandidate({
          mode: j.mode || 'muxed',
          codec: j.codec || 'h264',
          stream_url: j.stream_url,
          audio_url: j.audio_url || null,
          height: j.height || 360,
        });
        return;
      }
      miniTv.phase = 'error';
      miniTv.error = (j && j.error === 'missing_ytdlp')
        ? 'Chưa có yt-dlp trên máy'
        : (`Không lấy được luồng: ${(j && j.error) ? j.error : 'thử link khác nhé'}`);
      lcdDirty = true;
      return;
    } catch (_) {
      if (resolveGen !== miniTv._resolveGen || !miniTv.active) return;
      miniTv.phase = 'error';
      miniTv.error = 'Lỗi kết nối yt-dlp';
      lcdDirty = true;
      return;
    }
  }

  // Offline Canvas Preview fallback
  miniTv.phase = 'ready';
  miniTv.demoMode = true;
  miniTv.playing = true;
  miniTv.demoSec = 0;
  miniTv.demoLastTick = performance.now();
  miniTv.title = yt ? `Lofi Chill · Xem lén (${yt.videoId})` : 'Lofi Beats · Xem lén Demo';
  wakeTvHud();
}

function drawClipboardYtPrompt(now) {
  if (!clipYtPrompt || showMusicDeck() || chatOpen) return;
  const okScreen = (screen === 'main' || screen === 'mini_tv' || screen === 'menu_hub');
  if (!okScreen) return;
  if (now - clipYtPrompt.shownAt >= 16000) {
    clipYtPrompt = null;
    lcdDirty = true;
    return;
  }
  const sc = getAdaptiveLcdUiScale();
  const isSw = Boolean(clipYtPrompt.isSwitch);

  const pad = Math.round(12 * sc);
  const hdrH = Math.round(32 * sc);
  const btnH = Math.round(36 * sc);
  const fTag = Math.round(12 * sc);
  const fHdr = Math.round(13 * sc);
  const fBody = Math.round(15 * sc);
  const fBtn = Math.round(14 * sc);
  const lineH = Math.round(21 * sc);

  const bw = Math.min(W - 20, Math.round(560 + (sc - 1) * 90));
  ctx.font = `700 ${fBody}px ${SANS}`;
  const lines = wrapPixelLines(clipYtPrompt.quip, bw - pad * 2, 3);
  const bh = Math.min(H - 28, hdrH + pad + lines.length * lineH + pad + btnH + pad);
  const bx = Math.round((W - bw) / 2);
  const by = Math.round((H - bh) / 2);

  if (screen === 'mini_tv') {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.56)';
    ctx.fillRect(0, 0, W, H);
  }

  drawPixelCardBox(bx, by, bw, bh, '#fffdf7', '#2b221a', '#ffffff', 'rgba(15,23,42,0.42)', 4);
  px(bx + 2, by + 2, bw - 4, hdrH, isSw ? '#dbeafe' : '#fee2e2');
  px(bx + 2, by + hdrH + 2, bw - 4, 2, '#e2e8f0');

  ctx.font = `900 ${fTag}px ${SANS}`;
  const tag = isSw ? '📺 ĐỔI VIDEO?' : '📺 XEM LÉN?';
  const tagW = Math.ceil(ctx.measureText(tag).width) + Math.round(14 * sc);
  const tagH = Math.round(hdrH * 0.68);
  const tagY = by + Math.round((hdrH - tagH) / 2) + 2;
  px(bx + pad, tagY, tagW, tagH, isSw ? '#2563eb' : '#dc2626');
  ctx.fillStyle = '#ffffff';
  ctx.fillText(tag, bx + pad + Math.round(7 * sc), tagY + Math.round(tagH * 0.72));

  ctx.fillStyle = isSw ? '#1e3a8a' : '#7f1d1d';
  ctx.font = `800 ${fHdr}px ${SANS}`;
  ctx.fillText(isSw ? 'Link YouTube mới' : 'Phát hiện link YouTube', bx + pad + tagW + Math.round(8 * sc), tagY + Math.round(tagH * 0.72));

  const clsSz = Math.round(hdrH * 0.76);
  const dBtn = {
    id: 'yt_p_x',
    x: bx + bw - clsSz - Math.round(6 * sc),
    y: by + Math.round((hdrH - clsSz) / 2) + 2,
    w: clsSz,
    h: clsSz,
    action: () => { sfx('click'); clipYtPrompt = null; lcdDirty = true; }
  };
  touchHotspots.push(dBtn);
  px(dBtn.x, dBtn.y, dBtn.w, dBtn.h, hoveredHotspotId === dBtn.id ? '#ef4444' : (isSw ? '#bfdbfe' : '#fecaca'));
  ctx.fillStyle = hoveredHotspotId === dBtn.id ? '#ffffff' : (isSw ? '#1e3a8a' : '#7f1d1d');
  ctx.font = `900 ${Math.round(14 * sc)}px ${SANS}`;
  ctx.fillText('✕', dBtn.x + Math.round((dBtn.w - ctx.measureText('✕').width) / 2), dBtn.y + Math.round(dBtn.h * 0.72));

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 ${fBody}px ${SANS}`;
  const bodyY = by + hdrH + pad + Math.round(fBody * 0.9);
  lines.forEach((ln, i) => ctx.fillText(ln, bx + pad, bodyY + i * lineH));

  const ay = by + bh - btnH - pad;
  const gap = Math.round(10 * sc);
  const b1W = Math.round((bw - pad * 2 - gap) * 0.54);
  const b2W = bw - pad * 2 - gap - b1W;
  const b1 = { id: 'yt_p_yes', x: bx + pad, y: ay, w: b1W, h: btnH, action: () => { sfx('win'); startMiniTv(clipYtPrompt.url); } };
  const b2 = {
    id: 'yt_p_no', x: bx + pad + b1W + gap, y: ay, w: b2W, h: btnH,
    action: () => {
      sfx('click');
      const wasSw = Boolean(clipYtPrompt && clipYtPrompt.isSwitch);
      clipYtPrompt = null;
      if (!wasSw) showSpeech('Giỏi lắm, làm tiếp đi!', 2000);
      lcdDirty = true;
    }
  };
  touchHotspots.push(b1, b2);
  const h1 = hoveredHotspotId === b1.id, h2 = hoveredHotspotId === b2.id;
  drawPixelCardBox(b1.x, b1.y, b1.w, b1.h, h1 ? '#0f766e' : '#0d9488', '#2b221a', null, 'rgba(0,0,0,0.16)', 2);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 ${fBtn}px ${SANS}`;
  const t1 = isSw ? '📺 Đổi video ngay' : '📺 Xem lén ngay';
  ctx.fillText(t1, b1.x + Math.round((b1.w - ctx.measureText(t1).width) / 2), b1.y + Math.round(btnH * 0.66));

  drawPixelCardBox(b2.x, b2.y, b2.w, b2.h, h2 ? '#334155' : '#e2e8f0', '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
  ctx.fillStyle = h2 ? '#ffffff' : '#1e293b'; ctx.font = `800 ${fBtn}px ${SANS}`;
  const t2 = isSw ? 'Giữ video cũ' : 'Thôi làm việc';
  ctx.fillText(t2, b2.x + Math.round((b2.w - ctx.measureText(t2).width) / 2), b2.y + Math.round(btnH * 0.66));
}

function formatTvTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function drawMiniTvScreen(now) {
  const sc = getAdaptiveLcdUiScale();
  px(0, 0, W, H, '#020617');

  const drawTvSpinner = (cxS, cyS, rad) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cxS, cyS, rad + Math.round(12 * sc), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(9, 14, 26, 0.72)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cxS, cyS, rad, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = Math.max(3, Math.round(4 * sc));
    ctx.stroke();
    const a0 = (now * 0.0055) % (Math.PI * 2);
    ctx.beginPath();
    ctx.arc(cxS, cyS, rad, a0, a0 + Math.PI * 1.15);
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = Math.max(3, Math.round(4 * sc));
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  };

  // 1. Launcher state (opened from Tiện ích with empty clipboard)
  if (miniTv.phase === 'idle') {
    const fTitle = Math.round(20 * sc), fSub = Math.round(13 * sc), fBtn = Math.round(14 * sc);
    const btnH = Math.round(44 * sc);
    const btnW = Math.min(W - 44, Math.round(330 * Math.min(sc, 1.35)));
    const cx = Math.round(W / 2);

    const clsSz = Math.round(34 * sc);
    const clsB = { id: 'tv_l_cls', x: W - clsSz - 10, y: 10, w: clsSz, h: clsSz, action: () => { sfx('click'); stopMiniTv(false); } };
    touchHotspots.push(clsB);
    px(clsB.x, clsB.y, clsB.w, clsB.h, hoveredHotspotId === clsB.id ? '#ef4444' : '#1e293b');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(15 * sc)}px ${SANS}`;
    ctx.fillText('✕', clsB.x + Math.round((clsB.w - ctx.measureText('✕').width) / 2), clsB.y + Math.round(clsB.h * 0.68));

    ctx.fillStyle = '#2dd4bf'; ctx.font = `900 ${fTitle}px ${SANS}`;
    const tHead = '📺 MOCHI MINI-TV';
    ctx.fillText(tHead, cx - Math.round(ctx.measureText(tHead).width / 2), 108);

    ctx.fillStyle = '#94a3b8'; ctx.font = `700 ${fSub}px ${SANS}`;
    const tSub = 'Chưa thấy link YouTube trong clipboard';
    ctx.fillText(tSub, cx - Math.round(ctx.measureText(tSub).width / 2), Math.round(108 + 26 * sc));

    const b1Y = Math.round(H * 0.46);
    const b1 = { id: 'tv_l_clip', x: cx - Math.round(btnW / 2), y: b1Y, w: btnW, h: btnH, action: () => smartPasteOrCheckMiniTv() };
    const b2 = { id: 'tv_l_paste', x: cx - Math.round(btnW / 2), y: b1Y + btnH + Math.round(14 * sc), w: btnW, h: btnH, action: () => { sfx('click'); openTvPasteModal(miniTv.url || ''); } };
    touchHotspots.push(b1, b2);

    px(b1.x, b1.y, b1.w, b1.h, hoveredHotspotId === b1.id ? '#14b8a6' : '#0d9488');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 ${fBtn}px ${SANS}`;
    const lb1 = '📋 Kiểm tra & Dán từ Clipboard';
    ctx.fillText(lb1, b1.x + Math.round((b1.w - ctx.measureText(lb1).width) / 2), b1.y + Math.round(btnH * 0.64));

    px(b2.x, b2.y, b2.w, b2.h, hoveredHotspotId === b2.id ? '#334155' : '#1e293b');
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.strokeRect(b2.x + 1, b2.y + 1, b2.w - 2, b2.h - 2);
    ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${fBtn}px ${SANS}`;
    const lb2 = '🔗 Nhập / Dán link YouTube';
    ctx.fillText(lb2, b2.x + Math.round((b2.w - ctx.measureText(lb2).width) / 2), b2.y + Math.round(btnH * 0.64));

    if (clipYtPrompt) drawClipboardYtPrompt(now);
    return;
  }

  // 2. Main content layer (video / demo / ended / error)
  if (miniTv.phase === 'error') {
    ctx.fillStyle = '#f87171'; ctx.font = `800 ${Math.round(15 * sc)}px ${SANS}`;
    const lines = wrapPixelLines(miniTv.error, W - 48, 3);
    lines.forEach((ln, i) => ctx.fillText(ln, Math.round((W - ctx.measureText(ln).width) / 2), 148 + i * Math.round(24 * sc)));
    const rW = Math.round(132 * sc), rH = Math.round(38 * sc), rGap = Math.round(12 * sc);
    const totalRW = rW * 2 + rGap;
    const rStartX = Math.round((W - totalRW) / 2);
    const rBtn = { id: 'tv_retry', x: rStartX, y: 242, w: rW, h: rH, action: () => { miniTv._triedWebm = false; miniTv._triedAlt = false; startMiniTv(miniTv.url, true, 'webm', false); } };
    const pBtn = { id: 'tv_err_paste', x: rStartX + rW + rGap, y: 242, w: rW, h: rH, action: () => openTvPasteModal(miniTv.url || '') };
    touchHotspots.push(rBtn, pBtn);
    px(rBtn.x, rBtn.y, rBtn.w, rBtn.h, hoveredHotspotId === rBtn.id ? '#14b8a6' : '#0d9488');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(14 * sc)}px ${SANS}`;
    const rTxt = '↻ Thử lại';
    ctx.fillText(rTxt, rBtn.x + Math.round((rBtn.w - ctx.measureText(rTxt).width) / 2), rBtn.y + Math.round(rH * 0.65));
    px(pBtn.x, pBtn.y, pBtn.w, pBtn.h, hoveredHotspotId === pBtn.id ? '#334155' : '#1e293b');
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.strokeRect(pBtn.x + 1, pBtn.y + 1, pBtn.w - 2, pBtn.h - 2);
    ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${Math.round(14 * sc)}px ${SANS}`;
    const pTxt = '🔗 Đổi link';
    ctx.fillText(pTxt, pBtn.x + Math.round((pBtn.w - ctx.measureText(pTxt).width) / 2), pBtn.y + Math.round(rH * 0.65));
  } else if (miniTv.phase === 'ended') {
    // Clean minimalist end screen (no redundant "Đã phát xong" label)
    const bgGrad = ctx.createRadialGradient(W / 2, H * 0.42, 18, W / 2, H / 2, W * 0.72);
    bgGrad.addColorStop(0, '#131b2e');
    bgGrad.addColorStop(1, '#070b14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const cx = Math.round(W / 2);
    const fTtl = Math.round(14 * sc);
    const totalW = Math.min(W - 64, Math.round(330 * Math.min(sc, 1.25)));
    const startX = cx - Math.round(totalW / 2);

    // Muted video title centered softly above the actions
    ctx.fillStyle = '#cbd5e1'; ctx.font = `700 ${fTtl}px ${SANS}`;
    let eTtl = String(miniTv.title || 'Mochi Mini-TV').trim();
    while (eTtl.length > 4 && ctx.measureText(eTtl + '…').width > W - 80) eTtl = eTtl.slice(0, -1);
    if (eTtl !== String(miniTv.title || 'Mochi Mini-TV').trim()) eTtl += '…';
    ctx.fillText(eTtl, cx - Math.round(ctx.measureText(eTtl).width / 2), Math.round(H * 0.34));

    // Primary CTA: "Bài tiếp" rounded pill
    const pH = Math.round(44 * sc), pY = Math.round(H * 0.44);
    const nxtB = { id: 'tv_end_nxt', x: startX, y: pY, w: totalW, h: pH, action: () => playNextMiniTv() };
    const gapE = Math.round(10 * sc), sH = Math.round(36 * sc), sY = pY + pH + gapE;
    const sW = Math.round((totalW - gapE) / 2);
    const repB = { id: 'tv_end_rep', x: startX, y: sY, w: sW, h: sH, action: () => replayMiniTv() };
    const pstB = { id: 'tv_end_pst', x: startX + sW + gapE, y: sY, w: totalW - sW - gapE, h: sH, action: () => smartPasteOrCheckMiniTv() };
    touchHotspots.push(nxtB, repB, pstB);

    ctx.save();
    ctx.beginPath(); ctx.roundRect(nxtB.x, nxtB.y, nxtB.w, nxtB.h, 10);
    ctx.fillStyle = hoveredHotspotId === nxtB.id ? '#3b82f6' : '#2563eb';
    ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = `800 ${Math.round(15 * sc)}px ${SANS}`;
    const tNxt = miniTv.nextLoading ? 'Đang tìm bài tiếp…' : '⏭  Bài tiếp';
    ctx.fillText(tNxt, nxtB.x + Math.round((nxtB.w - ctx.measureText(tNxt).width) / 2), nxtB.y + Math.round(pH * 0.64));

    // Quiet secondary rounded pills: "Xem lại" & "Đổi link"
    [[repB, '↻  Xem lại'], [pstB, 'Đổi link']].forEach(([b, lbl]) => {
      const hov = hoveredHotspotId === b.id;
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 9);
      ctx.fillStyle = hov ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.72)';
      ctx.fill();
      ctx.strokeStyle = hov ? '#64748b' : 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = hov ? '#f8fafc' : '#cbd5e1';
      ctx.font = `700 ${Math.round(13 * sc)}px ${SANS}`;
      ctx.fillText(lbl, b.x + Math.round((b.w - ctx.measureText(lbl).width) / 2), b.y + Math.round(b.h * 0.65));
    });
    ctx.restore();
  } else if (miniTv.demoMode) {
    if (miniTv.playing) {
      miniTv.demoSec += Math.min(0.2, (now - miniTv.demoLastTick) / 1000);
      if (miniTv.demoSec >= 180) { miniTv.demoSec = 180; miniTv.playing = false; miniTv.phase = 'ended'; }
    }
    miniTv.demoLastTick = now;
    px(0, 0, W, H, '#0f172a');
    px(0, H - 90, W, 90, '#1e1b4b');
    for (let eq = 0; eq < 18; eq++) {
      const amp = miniTv.playing ? (8 + Math.round(Math.abs(Math.sin(now * 0.006 + eq * 0.7)) * 30)) : 6;
      px(24 + eq * 12, H - 18 - amp, 8, amp, '#2dd4bf');
    }
  } else if (miniTv.phase === 'ready' && tvVideo.readyState >= 2 && tvVideo.videoWidth > 0) {
    const ar = tvVideo.videoWidth / tvVideo.videoHeight;
    const lcdAr = W / H;
    let dw = W, dh = H, dx = 0, dy = 0;
    if (miniTv.fitCover) {
      if (ar > lcdAr) { dh = H; dw = H * ar; dx = (W - dw) / 2; }
      else { dw = W; dh = W / ar; dy = (H - dh) / 2; }
    } else {
      if (ar > lcdAr) { dw = W; dh = W / ar; dy = (H - dh) / 2; }
      else { dh = H; dw = H * ar; dx = (W - dw) / 2; }
    }
    try { ctx.drawImage(tvVideo, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh)); } catch (_) {}
  }

  // Track STRICT forward frame advancement (ignores seek jumps; unlocks audio ONLY when video genuinely plays!)
  if (miniTv.phase === 'ready' && !miniTv.demoMode && !tvVideo.paused && !miniTv._seekingPause) {
    const curNow = Number(tvVideo.currentTime || 0);
    if (miniTv._prevRawTime >= 0) {
      const delta = curNow - miniTv._prevRawTime;
      if (delta > 0.004 && delta < 1.2) {
        miniTv._forwardAccum += delta;
        if (miniTv._forwardAccum >= 0.05) {
          miniTv._lastPlayTime = curNow;
          miniTv._lastAdvanceAt = now;
          if (miniTv._seekTargetSec >= 0 && (Math.abs(curNow - miniTv._seekTargetSec) < 8 || miniTv._seekTargetSec <= 8)) {
            miniTv._seekTargetSec = -1;
            miniTv._seekReloadCount = 0;
          }
          if (miniTv._awaitVideoStartForAudio && miniTv.mode === 'dual' && tvAudio.src) {
            miniTv._awaitVideoStartForAudio = false;
            const sp = TV_SPEEDS[miniTv.speedIdx];
            tvAudio.playbackRate = sp;
            tvAudio.muted = miniTv.muted;
            tvAudio.volume = 1.0;
            if (Math.abs((tvAudio.currentTime || 0) - curNow) > 0.10) {
              try { tvAudio.currentTime = curNow; } catch (_) {}
            }
            if (tvAudio.paused) tvAudio.play().catch(() => {});
          }
        }
      } else if (Math.abs(delta) >= 1.2) {
        // Seek jump detected -> reset forward accumulator until real playback starts
        miniTv._forwardAccum = 0;
      }
    }
    miniTv._prevRawTime = curNow;
  }

  // 3. Derived live loading spinner (automatically vanishes the instant video advances!)
  if (isTvSpinningNow(now) && miniTv.phase !== 'error' && miniTv.phase !== 'ended') {
    drawTvSpinner(Math.round(W / 2), Math.round(H / 2), Math.round(19 * sc));
  }

  const topBarH = Math.round(52 * sc);
  const botBarH = Math.round(52 * sc);
  const btnH = Math.round(28 * sc);
  const btnY = Math.round(10 * sc);
  const gap = Math.round(6 * sc);
  const fBtn = Math.round(12 * sc);
  const clsW = Math.round(32 * sc);
  const bossLbl = sc > 1.28 ? 'Boss' : '🕶️ Boss';
  const bossW = Math.round((sc > 1.28 ? 52 : 74) * sc);

  // Center tap for Play/Pause (strictly between topBarH & botBarH so it NEVER steals X or Seek clicks!)
  if (!clipYtPrompt && miniTv.phase === 'ready') {
    touchHotspots.push({ id: 'tv_center', x: 0, y: topBarH, w: W, h: H - topBarH - botBarH, action: () => toggleMiniTvPlay() });
  }

  // Show full HUD (including ✕) ONLY on hover over LCD, when paused/non-ready, or briefly after interaction
  const showHud = (miniTv.phase !== 'ready') || !miniTv.playing || lcdPointer.inside || (now < miniTv.hudUntil);

  const clsX = W - Math.round(10 * sc) - clsW;
  const clsB = { id: 'tv_cls', x: clsX - 4, y: Math.max(0, btnY - 4), w: clsW + 8, h: btnH + 8, action: () => { sfx('click'); stopMiniTv(false); } };

  if (!showHud) {
    // Completely clean video view when not hovering (✕ also hidden until hover!)
    if (clipYtPrompt) drawClipboardYtPrompt(now);
    return;
  }

  // Full auto-hide top bar
  const topGrad = ctx.createLinearGradient(0, 0, 0, topBarH + 10);
  topGrad.addColorStop(0, 'rgba(9,14,26,0.94)');
  topGrad.addColorStop(1, 'rgba(9,14,26,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, topBarH + 10);

  const drawLcdBtn = (b, lbl, bg, hovBg, fg = '#ffffff') => {
    const h = hoveredHotspotId === b.id;
    px(b.x, b.y, b.w, b.h, h ? hovBg : bg);
    ctx.fillStyle = fg; ctx.font = `900 ${fBtn}px ${SANS}`;
    ctx.fillText(lbl, b.x + Math.round((b.w - ctx.measureText(lbl).width) / 2), b.y + Math.round(b.h * 0.68));
  };

  const iconW = Math.round(32 * sc), spdW = Math.round(40 * sc);
  let rx = clsX - gap;
  const bossB  = { id: 'tv_boss',  x: (rx -= bossW), y: btnY, w: bossW, h: btnH, action: () => { sfx('click'); stopMiniTv(true); } };
  rx -= gap;
  const bgB    = { id: 'tv_bg',    x: (rx -= iconW), y: btnY, w: iconW, h: btnH, action: () => { sfx('click'); minimizeMiniTvToBackground(false); } };
  rx -= gap;
  const pasteB = { id: 'tv_paste', x: (rx -= iconW), y: btnY, w: iconW, h: btnH, action: () => smartPasteOrCheckMiniTv() };
  rx -= gap;
  const muteB  = { id: 'tv_mute',  x: (rx -= iconW), y: btnY, w: iconW, h: btnH, action: () => { sfx('click'); miniTv.muted = !miniTv.muted; if (miniTv.mode === 'dual') tvAudio.muted = miniTv.muted; else tvVideo.muted = miniTv.muted; wakeTvHud(); } };
  rx -= gap;
  const spdB   = { id: 'tv_spd',   x: (rx -= spdW),  y: btnY, w: spdW,  h: btnH, action: () => { sfx('click'); miniTv.speedIdx = (miniTv.speedIdx + 1) % TV_SPEEDS.length; const sp = TV_SPEEDS[miniTv.speedIdx]; tvVideo.playbackRate = sp; tvAudio.playbackRate = sp; wakeTvHud(); } };
  rx -= gap;
  const fitB   = { id: 'tv_fit',   x: (rx -= iconW), y: btnY, w: iconW, h: btnH, action: () => { sfx('click'); miniTv.fitCover = !miniTv.fitCover; wakeTvHud(); } };
  touchHotspots.push(fitB, spdB, muteB, pasteB, bgB, bossB, clsB);

  drawLcdBtn(fitB,   '⤢', miniTv.fitCover ? '#0d9488' : 'rgba(30,41,59,0.88)', '#14b8a6');
  drawLcdBtn(spdB,   `${TV_SPEEDS[miniTv.speedIdx]}x`, 'rgba(30,41,59,0.88)', '#334155');
  drawLcdBtn(muteB,  miniTv.muted ? '🔇' : '🔊', 'rgba(30,41,59,0.88)', '#334155');
  drawLcdBtn(pasteB, '📋', 'rgba(30,41,59,0.88)', '#334155');
  drawLcdBtn(bgB,    '🎧', '#0284c7', '#0ea5e9');
  drawLcdBtn(bossB,  bossLbl, '#dc2626', '#ef4444');
  // Draw visual ✕ inside its padded hotspot
  px(clsX, btnY, clsW, btnH, hoveredHotspotId === clsB.id ? '#ef4444' : 'rgba(51,65,85,0.92)');
  ctx.fillStyle = '#ffffff'; ctx.font = `900 ${fBtn}px ${SANS}`;
  ctx.fillText('✕', clsX + Math.round((clsW - ctx.measureText('✕').width) / 2), btnY + Math.round(btnH * 0.68));

  const leftPad = Math.round(10 * sc);
  ctx.font = `900 ${Math.round(11 * sc)}px ${SANS}`;
  const qTxt = miniTv.qualBadge || 'TV';
  const qW = Math.ceil(ctx.measureText(qTxt).width) + Math.round(10 * sc);
  const qH = Math.round(22 * sc);
  const qY = btnY + Math.round((btnH - qH) / 2);
  px(leftPad, qY, qW, qH, '#0d9488');
  ctx.fillStyle = '#ffffff';
  ctx.fillText(qTxt, leftPad + Math.round(5 * sc), qY + Math.round(qH * 0.72));

  const ttlX = leftPad + qW + Math.round(8 * sc);
  const ttlMaxW = Math.max(0, rx - ttlX - Math.round(10 * sc));
  if (ttlMaxW > 36) {
    ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${Math.round(13 * sc)}px ${SANS}`;
    let ttl = String(miniTv.title || 'Mochi Mini-TV');
    while (ttl.length > 3 && ctx.measureText(ttl + '…').width > ttlMaxW) ttl = ttl.slice(0, -1);
    if (ttl !== String(miniTv.title || 'Mochi Mini-TV')) ttl += '…';
    ctx.fillText(ttl, ttlX, btnY + Math.round(btnH * 0.68));
  }

  // Bottom transport & exact-scrub seek bar
  const botGrad = ctx.createLinearGradient(0, H - botBarH - 10, 0, H);
  botGrad.addColorStop(0, 'rgba(9,14,26,0)');
  botGrad.addColorStop(1, 'rgba(9,14,26,0.94)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H - botBarH - 10, W, botBarH + 10);

  const playW = Math.round(38 * sc), playH = Math.round(28 * sc), playY = H - playH - Math.round(10 * sc);
  const playB = { id: 'tv_play', x: leftPad, y: playY, w: playW, h: playH, action: () => toggleMiniTvPlay() };
  touchHotspots.push(playB);
  drawLcdBtn(playB, miniTv.playing ? '⏸' : '▶', '#0d9488', '#14b8a6');

  const rawCurT = miniTv.demoMode ? miniTv.demoSec : (tvVideo.currentTime || 0);
  const curT = (!miniTv.demoMode && miniTv._pendingSeekSec >= 0)
    ? miniTv._pendingSeekSec
    : ((!miniTv.demoMode && miniTv._seekingPause && miniTv._seekTargetSec >= 0) ? miniTv._seekTargetSec : rawCurT);
  const durT = miniTv.demoMode ? 180 : (isFinite(tvVideo.duration) && tvVideo.duration > 0 ? tvVideo.duration : 1);
  const pct = Math.max(0, Math.min(1, curT / durT));

  const timeFont = Math.round(12 * sc);
  ctx.font = `800 ${timeFont}px monospace`;
  const timeStr = `${formatTvTime(curT)}/${formatTvTime(durT)}`;
  const timeW = Math.ceil(ctx.measureText(timeStr).width);
  const timeX = W - leftPad - timeW;

  const sx = leftPad + playW + Math.round(10 * sc);
  const sw = Math.max(60, timeX - sx - Math.round(10 * sc));
  const trackH = Math.round(10 * sc);
  const sy = playY + Math.round((playH - trackH) / 2);

  px(sx, sy, sw, trackH, 'rgba(255,255,255,0.24)');
  const fillW = Math.round(sw * pct);
  px(sx, sy, fillW, trackH, '#14b8a6');
  const knob = Math.round(14 * sc);
  px(sx + Math.max(0, Math.min(sw - knob, fillW - Math.round(knob / 2))), sy - Math.round((knob - trackH) / 2), knob, knob, '#f8fafc');

  touchHotspots.push({
    id: 'tv_seek',
    x: sx - 6,
    y: playY - 6,
    w: sw + 12,
    h: playH + 12,
    action: (clickLx) => {
      const frac = Math.max(0, Math.min(1, ((typeof clickLx === 'number' ? clickLx : sx) - sx) / sw));
      const targetS = frac * durT;
      miniTv._pendingSeekSec = targetS;
      wakeTvHud();
      if (miniTv._seekDebounceTimer) clearTimeout(miniTv._seekDebounceTimer);
      miniTv._seekDebounceTimer = setTimeout(() => {
        miniTv._seekDebounceTimer = null;
        const s = miniTv._pendingSeekSec;
        miniTv._pendingSeekSec = -1;
        if (s >= 0) seekMiniTv(s);
      }, 80);
    }
  });

  ctx.fillStyle = '#e2e8f0'; ctx.font = `800 ${timeFont}px monospace`;
  ctx.fillText(timeStr, timeX, playY + Math.round(playH * 0.68));

  if (clipYtPrompt) drawClipboardYtPrompt(now);
}

// 2048 (ultra-lightweight turn-based)
let g2048Grid = [], g2048Score = 0, g2048Over = false, g2048Won = false;
// Sudoku 9x9 (ultra-lightweight turn-based, <0.1ms generator)
const SUD_DIFF_PRESETS = [
  { id: 'easy',   label: 'Dễ',         clues: 46, mult: 1.0, targetSec: 300, color: '#16a34a', coinHint: '20–40 Xu' },
  { id: 'medium', label: 'Vừa',        clues: 38, mult: 1.5, targetSec: 420, color: '#2563eb', coinHint: '35–65 Xu' },
  { id: 'hard',   label: 'Khó',        clues: 32, mult: 2.0, targetSec: 540, color: '#d97706', coinHint: '50–90 Xu' },
  { id: 'expert', label: 'Chuyên gia', clues: 27, mult: 2.6, targetSec: 660, color: '#ea580c', coinHint: '70–125 Xu' },
  { id: 'master', label: 'Bậc thầy',   clues: 23, mult: 3.2, targetSec: 780, color: '#dc2626', coinHint: '90–150 Xu' },
];
let sudGrid = [], sudSol = [], sudFixed = [], sudNotes = [], sudNoteMode = false, sudSel = { r: 0, c: 0 }, sudMistakes = 0, sudWon = false, sudOver = false, sudDiff = 'medium', sudScore = 0, sudElapsedSec = 0, sudLastTickAt = 0, sudPaused = false, sudSetupMode = true, sudLastReward = 0, sudNewRecord = false;
// Tetris (10x18 ultra-lightweight step-driven)
const TET_W = 10, TET_H = 18;
let tetBoard = [], tetCur = null, tetNext = 0, tetScore = 0, tetLines = 0, tetOver = false, tetRun = false, tetAcc = 0;
// Minesweeper / Dò mìn (configurable grid size & difficulty, Chording + Right-Click flags)
const MIN_GRID_PRESETS = [
  { id: 'sm', label: '9×9',   w: 9,  h: 9  },
  { id: 'md', label: '14×10', w: 14, h: 10 },
  { id: 'lg', label: '18×12', w: 18, h: 12 },
];
const MIN_DIFF_PRESETS = [
  { id: 'easy', label: 'Dễ',  ratio: 0.12 },
  { id: 'med',  label: 'Vừa', ratio: 0.17 },
  { id: 'hard', label: 'Khó', ratio: 0.22 },
];
let minGridPreset = 'md', minDiffPreset = 'med';
let MIN_W = 14, MIN_H = 10, MIN_TOTAL = 24;
let minSetupMode = true;
let minMines = [], minRev = [], minFlags = [], minNums = [], minInit = false, minFlagMode = false, minWon = false, minOver = false, minBoomIdx = -1;
let _minBoardRect = { ox: 0, oy: 0, cell: 28, bw: 0, bh: 0 };
let catchX = 320, catchScore = 0, catchDrops = [], catchEndAt = 0, catchRun = false;
let popStars = [], popScore = 0, popEndAt = 0, popRun = false;

// Persistent Pomodoro runtime state (synced to Unix epoch seconds!)
let focusMinutes = S.pet.focus_minutes || 5;
let focusEndEpoch = S.pet.focus_end_ts || 0;
let focusTotalSec = S.pet.focus_total_sec || 0;
let focusCompleting = false, focusPausedRem = 0;

// Pet position preserved across all interactions!
let petX = 320, petTargetX = 320, petDir = 1, petMoving = false;
let fxParticles = [];

function spawnParticles(x, y, kind, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const spd = 1.2 + Math.random() * 2.2;
    fxParticles.push({
      x: x + (Math.random() - 0.5) * 38,
      y: y + (Math.random() - 0.5) * 24,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 0.8,
      kind, life: 1.0,
      col: kind === 'heart' ? '#fb7185' : (kind === 'bubble' ? '#bae6fd' : '#fde047')
    });
  }
}

// WebAudio piezo synth + Ubuntu piezo backend
let audioCtx = null;
function playWebTone(freqs) {
  if (!soundOn) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    let t = audioCtx.currentTime;
    for (const [f, d] of freqs) {
      if (f > 0) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + d / 1000);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(t); osc.stop(t + d / 1000);
      }
      t += d / 1000;
    }
  } catch (e) {}
}

function sfx(kind) {
  if (!soundOn) return;
  const map = {
    click: [[1560, 26]],
    jump:  [[980, 24], [1480, 36]],
    win:   [[1175, 42], [1568, 42], [2093, 86]],
    fail:  [[520, 68], [360, 110]],
    sleep: [[988, 48], [740, 82]],
    gift:  [[1318, 38], [1760, 38], [2349, 88]],
    snap:  [[2200, 18], [0, 16], [1600, 24]],
  };
  playWebTone(map[kind] || map.click);
  if (window.ps && typeof window.ps.run === 'function') {
    window.ps.run(`sfx ${kind}`).catch(() => {});
  }
}

function sendDesktopNotify(title, body) {
  if (window.ps && typeof window.ps.run === 'function') {
    const clean = (s) => String(s || '').replace(/\|/g, ' ').trim();
    window.ps.run(`notify ${clean(title)}|${clean(body)}`).catch(() => {});
  } else if ('Notification' in window) {
    if (Notification.permission === 'granted') {
      new Notification(title, { body });
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') new Notification(title, { body });
      }).catch(() => {});
    }
  }
}

function syncFocusFromState(pet) {
  if (pet.focus_minutes) focusMinutes = Math.max(5, Math.min(25, Math.round(pet.focus_minutes / 5) * 5));
  focusEndEpoch = Number(pet.focus_end_ts || 0);
  focusTotalSec = Number(pet.focus_total_sec || 0);
  const pausedSec = Number(pet.focus_paused_sec || 0);
  if (pausedSec > 0 && focusEndEpoch <= 0) {
    focusPausedRem = pausedSec;
  } else if (focusEndEpoch > 0) {
    focusPausedRem = 0;
  }
  saveLocalFocus(focusMinutes, focusEndEpoch, focusTotalSec);
  if ((focusEndEpoch > Date.now() / 1000 || focusPausedRem > 0) && screen === 'main') {
    screen = 'focus';
  }
}

function simBackend(query) {
  const parts = query.trim().split(/\s+/);
  const cmd = (parts[0] || 'status').toLowerCase();
  const arg = parts.slice(1).join(' ');
  const p = S.pet;
  let notice = '';
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const progQ = (k) => {
    const q = p.quests[k];
    if (!q || q.done) return '';
    q.cur = Math.min(q.goal, q.cur + 1);
    if (q.cur >= q.goal) { q.done = true; p.coins += q.reward; return ` · Xong NV (+${q.reward} Xu)`; }
    return '';
  };

  // Auto-complete expired Pomodoro on status/any command
  if (cmd !== 'focus_cancel' && cmd !== 'focus_done' && cmd !== 'focus_pause' && cmd !== 'focus_resume' && p.focus_end_ts > 0 && Date.now() / 1000 >= p.focus_end_ts) {
    const mins = Math.max(5, Math.min(25, Math.round((p.focus_total_sec || 300) / 60)));
    const rw = focusReward(mins);
    p.focus_done++; p.coins += rw.coins; p.xp += rw.xp; p.mood = clamp(p.mood + 12);
    p.focus_end_ts = 0; p.focus_total_sec = 0;
    notice = `Xong Pomodoro ${mins}p! (+${rw.coins} Xu, +${rw.xp} XP)`;
  }

  if (cmd === 'feed') {
    p.sleeping = false; p.traveling = false;
    if (arg === 'sushi') {
      if (p.coins < 10) notice = 'Cần 10 Xu cho Sushi cá hồi!';
      else { p.coins -= 10; p.hunger = clamp(p.hunger + 40); p.mood = clamp(p.mood + 18); p.xp += 12; notice = 'Ăn Sushi (+40 No, +12 XP)' + progQ('feed'); }
    } else if (arg === 'coffee') {
      if (p.coins < 12) notice = 'Cần 12 Xu cho Cà phê sữa đá!';
      else { p.coins -= 12; p.energy = clamp(p.energy + 38); p.mood = clamp(p.mood + 10); p.xp += 10; notice = 'Uống Cà phê (+38 Pin, +10 XP)' + progQ('feed'); }
    } else {
      p.hunger = clamp(p.hunger + 22); p.mood = clamp(p.mood + 6); p.xp += 5;
      notice = 'Ăn Cơm nắm (+22 No, +5 XP)' + progQ('feed');
    }
  } else if (cmd === 'pet') {
    p.mood = clamp(p.mood + 5); p.xp += 1;
    if (p.hourly_quests && p.hourly_quests.stretch && !p.hourly_quests.stretch.done) {
      p.hourly_quests.stretch.cur++;
      if (p.hourly_quests.stretch.cur >= p.hourly_quests.stretch.goal) {
        p.hourly_quests.stretch.done = true; p.coins += p.hourly_quests.stretch.reward;
      }
    }
    notice = `${p.name} thích lắm! ♥` + progQ('pet');
  } else if (cmd === 'water') {
    p.sleeping = false; p.last_water_ts = Date.now() / 1000;
    p.mood = clamp(p.mood + 8); p.energy = clamp(p.energy + 10); p.xp += 5;
    let hMsg = '';
    if (p.hourly_quests && p.hourly_quests.water && !p.hourly_quests.water.done) {
      p.hourly_quests.water.cur = 1; p.hourly_quests.water.done = true;
      p.coins += p.hourly_quests.water.reward;
      hMsg = ` · Xong NV giờ (+${p.hourly_quests.water.reward} Xu!)`;
    }
    notice = '💧 Đã uống nước mát! (+5 XP)' + hMsg;
  } else if (cmd === 'focus_set') {
    p.focus_minutes = Math.max(5, Math.min(25, Math.round((parseInt(arg, 10) || 5) / 5) * 5));
  } else if (cmd === 'focus_start') {
    const m = Math.max(5, Math.min(25, Math.round((parseInt(arg, 10) || p.focus_minutes || 5) / 5) * 5));
    p.focus_minutes = m;
    p.focus_total_sec = m * 60;
    p.focus_end_ts = Date.now() / 1000 + m * 60;
    p.sleeping = false;
    notice = `Tập trung ${m} phút cùng ${p.name}!`;
  } else if (cmd === 'focus_cancel') {
    p.focus_end_ts = 0; p.focus_total_sec = 0;
    notice = 'Đã hủy Pomodoro.';
  } else if (cmd === 'focus_done') {
    if (p.focus_end_ts > 0 || (p.focus_paused_sec || 0) > 0) {
      const m = Math.max(5, Math.min(25, Math.round((parseInt(arg, 10) || Math.round((p.focus_total_sec || 300) / 60) || p.focus_minutes || 5) / 5) * 5));
      const rw = focusReward(m);
      p.focus_done++; p.coins += rw.coins; p.xp += rw.xp; p.mood = clamp(p.mood + 12);
      p.focus_end_ts = 0; p.focus_total_sec = 0; p.focus_paused_sec = 0;
      notice = `Xong Pomodoro ${m}p! (+${rw.coins} Xu, +${rw.xp} XP)`;
    }
  } else if (cmd === 'play') {
    const toks = arg.split(/\s+/);
    const gname = (toks.length >= 2 ? toks[0] : 'guess').toLowerCase();
    const rawScore = Math.max(0, parseInt(toks[toks.length - 1] || '10', 10) || 0);
    const pts = (() => {
      if (gname === 'guess') return Math.min(50, rawScore);
      if (gname === 'dino') return Math.min(60, rawScore * 2);
      if (gname === 'catch' || gname === 'pop') return Math.min(60, rawScore);
      if (gname === 'snake') return Math.min(80, rawScore * 2);
      if (gname === 'flappy') return Math.min(80, rawScore * 3);
      if (gname === '2048') return rawScore > 0 ? Math.min(60, Math.max(4, Math.floor(rawScore / 40))) : 0;
      if (gname === 'tetris') return rawScore > 0 ? Math.min(80, Math.max(4, Math.floor(rawScore / 25))) : 0;
      if (gname === 'sudoku') return rawScore > 0 ? Math.min(150, Math.max(15, Math.floor((rawScore + 50) / 100))) : 0;
      if (gname === 'mines') return rawScore > 0 ? 30 : 0;
      return Math.min(60, rawScore);
    })();
    p.sleeping = false; p.mood = clamp(p.mood + Math.min(30, 8 + Math.floor(pts / 2)));
    p.energy = clamp(p.energy - 8);
    const gxp = pts > 0 ? Math.max(4, Math.floor(pts / 3)) : 2;
    p.xp += gxp; p.coins = Math.max(0, (p.coins || 0) + pts);
    if (gname === 'mines') {
      if (rawScore > 0) p['best_' + gname] = (p['best_' + gname] || 0) + 1;
    } else if (p['best_' + gname] !== undefined && rawScore > p['best_' + gname]) {
      p['best_' + gname] = rawScore;
    }
    notice = `+${pts} Xu · +${gxp} XP` + progQ('play');
    const cPlay = ensureClientCultivation(p);
    if (cPlay.unlocked && pts > 0) {
      const dCnt = pts >= 25 ? 2 : 1;
      const drops = {};
      for (let di = 0; di < dCnt; di++) {
        const pk = pickCultDropItem(cPlay);
        drops[pk] = (drops[pk] || 0) + 1;
      }
      Object.entries(drops).forEach(([k, v]) => { cPlay.bag[k] = (cPlay.bag[k] || 0) + v; });
      const qBonus = Math.max(8, Math.round(cPlay.qi_max * 0.05));
      cPlay.qi = Math.min(cPlay.qi_max, (cPlay.qi || 0) + qBonus);
      const dStr = Object.entries(drops).map(([k, v]) => `${v}×${CULT_ITEM_BY_ID[k].icon}${CULT_ITEM_BY_ID[k].name}`).join(', ');
      notice += ` · +${qBonus} Linh Khí · Nhặt ${dStr}!`;
    }
  } else if (cmd === 'gift') {
    const bonus = [10, 15, 20, 25][Math.floor(Math.random() * 4)];
    p.coins += bonus; p.mood = clamp(p.mood + 10);
    notice = `Mở hộp quà: +${bonus} Xu!`;
  } else if (cmd === 'gacha') {
    const pool = [
      ...ALL_ACCESSORIES.filter(a => !p.accessories.includes(a.id)).map(a => ({ ...a, kind: 'acc' })),
      ...ALL_THEMES.filter(t => !p.themes.includes(t.id)).map(t => ({ ...t, kind: 'bg' })),
    ];
    if (!pool.length) {
      if (p.coins < 30) notice = 'Cần 30 Xu để quay Gacha Hên Xui!';
      else {
        p.coins -= 30;
        const r = Math.random();
        if (r < 0.45) { const w = [40, 50, 65, 90][Math.floor(Math.random() * 4)]; p.coins += w; notice = `Nổ hũ Gacha! +${w} Xu!`; }
        else if (r < 0.80) { const gx = [25, 35, 50][Math.floor(Math.random() * 3)]; p.xp += gx; notice = `Trúng Bình Kinh Nghiệm! +${gx} XP!`; }
        else { p.hunger = 100; p.mood = 100; p.energy = 100; notice = 'Trúng Buff Thần Thánh! Đầy 100% Pin/No/Vui!'; }
      }
    } else if (p.coins < 25) notice = `Cần 25 Xu để quay Gacha (có ${p.coins} Xu)`;
    else {
      p.coins -= 25;
      const won = pool[Math.floor(Math.random() * pool.length)];
      if (won.kind === 'acc') { p.accessories.push(won.id); p.equipped = won.id; notice = `Trúng phụ kiện: ${won.name}!`; }
      else { p.themes.push(won.id); p.theme = won.id; notice = `Trúng phòng mới: ${won.name}!`; }
    }
  } else if (cmd === 'buy_acc') {
    const found = ALL_ACCESSORIES.find(a => a.id === arg);
    if (found) {
      if (p.accessories.includes(arg)) { p.equipped = arg; notice = `Đã đeo ${found.name}!`; }
      else if (p.coins < 70) notice = `Cần 70 Xu để mua ${found.name}!`;
      else { p.coins -= 70; p.accessories.push(arg); p.equipped = arg; notice = `Mua & đeo ${found.name} (-70 Xu)!`; }
    }
  } else if (cmd === 'buy_aura' || cmd === 'equip_aura') {
    p.auras = p.auras || [];
    if (arg === 'none') { p.equipped_aura = 'none'; notice = 'Đã tắt hào quang'; }
    else {
      const found = ALL_AURAS.find(a => a.id === arg);
      if (found) {
        if (p.auras.includes(arg)) { p.equipped_aura = arg; notice = `Bật hào quang: ${found.name}!`; }
        else if ((p.level || 1) < found.min_lv) notice = `Cần LV ${found.min_lv} để mở ${found.name}!`;
        else if (p.coins < found.price) notice = `Cần ${found.price} Xu để mua ${found.name}!`;
        else { p.coins -= found.price; p.auras.push(arg); p.equipped_aura = arg; notice = `Mở khóa ${found.name} (-${found.price} Xu)!`; }
      }
    }
  } else if (cmd === 'buy_model' || cmd === 'equip_model' || cmd === 'buy_color' || cmd === 'equip_color' || cmd === 'buy_sticker' || cmd === 'equip_sticker') {
    const isM = cmd.endsWith('_model'), isC = cmd.endsWith('_color');
    const cat = isM ? ALL_SHELL_MODELS : (isC ? ALL_SHELL_COLORS : ALL_SHELL_STICKERS);
    const ownK = isM ? 'shell_models' : (isC ? 'shell_colors' : 'shell_stickers');
    const eqK  = isM ? 'equipped_model' : (isC ? 'equipped_color' : 'equipped_sticker');
    const defId = isM ? 'classic' : (isC ? 'mint' : 'none');
    p[ownK] = Array.isArray(p[ownK]) ? p[ownK] : [defId];
    const found = cat.find(x => x.id === arg);
    if (found) {
      if (found.price === 0 || p[ownK].includes(arg)) {
        if (!p[ownK].includes(arg)) p[ownK].push(arg);
        p[eqK] = arg;
        if (typeof applyShellAppearance === 'function') applyShellAppearance(p.equipped_model, p.equipped_color, p.equipped_sticker);
        notice = `Đã đổi: ${found.name}!`;
      } else if ((p.level || 1) < found.min_lv) {
        notice = `Cần LV ${found.min_lv} để mở ${found.name}!`;
      } else if ((p.coins || 0) < found.price) {
        notice = `Cần ${found.price} Xu để mua ${found.name}!`;
      } else {
        p.coins -= found.price;
        p[ownK].push(arg);
        p[eqK] = arg;
        if (typeof applyShellAppearance === 'function') applyShellAppearance(p.equipped_model, p.equipped_color, p.equipped_sticker);
        notice = `Mở khóa ${found.name} (-${found.price} Xu)!`;
      }
    }
  } else if (cmd === 'buy_shell' || cmd === 'equip_shell') {
    p.vip_shells = p.vip_shells || [];
    if (arg === 'mint' || !arg) { p.equipped_shell = ''; applyShellColor('mint'); notice = 'Đã đổi vỏ Bạc Hà!'; }
    else {
      const found = ALL_VIP_SHELLS.find(s => s.id === arg);
      if (found) {
        if (p.vip_shells.includes(arg)) { p.equipped_shell = arg; applyShellColor(arg); notice = `Trang bị vỏ ${found.name}!`; }
        else if ((p.level || 1) < found.min_lv) notice = `Cần LV ${found.min_lv} để mở vỏ ${found.name}!`;
        else if (p.coins < found.price) notice = `Cần ${found.price} Xu để mua vỏ ${found.name}!`;
        else { p.coins -= found.price; p.vip_shells.push(arg); p.equipped_shell = arg; applyShellColor(arg); notice = `Mở khóa vỏ ${found.name} (-${found.price} Xu)!`; }
      }
    }
  } else if (cmd === 'party') {
    if (p.coins < 50) notice = 'Cần 50 Xu để mở Tiệc VIP!';
    else { p.coins -= 50; p.hunger = 100; p.mood = 100; p.energy = 100; p.xp += 25; notice = 'Tiệc VIP! +25 XP & Đầy 100% chỉ số (-50 Xu)!'; }
  } else if (cmd === 'equip') {
    p.equipped = arg || 'none';
    notice = p.equipped === 'none' ? 'Đã tháo phụ kiện' : 'Đã đổi phụ kiện!';
  } else if (cmd === 'equip_bg') {
    p.themes = Array.isArray(p.themes) ? p.themes : ALL_THEMES.map(x => x.id);
    const t = ALL_THEMES.find(x => x.id === arg);
    if (t) {
      if (!p.themes.includes(arg)) p.themes.push(arg);
      p.theme = arg;
      notice = `Phòng: ${t.name}`;
    }
  } else if (cmd === 'customize') {
    try {
      const cfg = JSON.parse(arg || '{}');
      p.appearance = { ...(p.appearance || DEFAULT_APP), ...cfg };
      saveLocalApp(p.appearance);
      notice = 'Đã lưu ngoại hình mới!';
    } catch (e) {}
  } else if (cmd === 'sleep') {
    p.sleeping = !p.sleeping;
    if (!p.sleeping) p.energy = clamp(p.energy + 15);
    notice = p.sleeping ? `${p.name} đi ngủ rồi... Zzz` : `${p.name} đã tỉnh dậy!`;
  } else if (cmd === 'recall') {
    const d = p.travel_dest || 'Đà Lạt';
    const gifts = {
      'Đà Lạt': 'mang dâu tây & bánh tráng nướng về tặng cậu nè',
      'Phú Quốc': 'mang nước mắm & ngọc trai lấp lánh về nè',
      'Sapa': 'mang mây trắng & đồ nướng Sapa về cho cậu nè',
      'Tokyo': 'mang mochi trà xanh & bùa may mắn Tokyo về nè',
      'Đà Nẵng': 'mang quà biển Mỹ Khê về tặng cậu nè',
    };
    p.traveling = false; p.travel_dest = ''; p.mood = 95; p.energy = 90; p.coins += 10;
    notice = `${p.name} từ ${d} về nhà, ${gifts[d] || 'mang quà kỷ niệm về nè'} (+10 Xu)!`;
  }

  if (cmd === 'cultivate_passive') {
    const c = ensureClientCultivation(p);
    if (c.unlocked && !p.sleeping && !p.traveling && c.qi < c.qi_max) {
      const gain = Math.max(6, Math.round(c.qi_max * (0.055 + Math.random() * 0.03)));
      const prevQi = c.qi;
      c.qi = Math.min(c.qi_max, prevQi + gain);
      if (prevQi < c.qi_max && c.qi >= c.qi_max) {
        notice = `✨ Tu Vi viên mãn (${c.qi_max}/${c.qi_max})! Bấm ⚡ Đột Phá trên màn hình ngay nè!`;
      }
    }
  } else if (cmd === 'cultivate_pickup') {
    const c = ensureClientCultivation(p);
    if (c.unlocked) {
      const it = CULT_ITEM_BY_ID[arg] || CULT_ITEMS_UI[0];
      c.bag[it.id] = (c.bag[it.id] || 0) + 1;
      const qb = Math.max(5, Math.round(c.qi_max * 0.03));
      c.qi = Math.min(c.qi_max, (c.qi || 0) + qb);
      notice = `✨ Nhặt được ${it.icon} ${it.name} (+${qb} Linh Khí)!`;
    }
  } else if (cmd === 'cultivate_unlock_demo') {
    if (p.xp < 1225) p.xp = 1225;
    p.level = Math.max(p.level, CULT_UNLOCK_LV);
    const c = ensureClientCultivation(p);
    c.unlocked = true;
    notice = '☯️ Linh Căn thức tỉnh! Mochi chính thức bước vào Luyện Khí Tầng 1!';
  } else if (cmd === 'cultivate_meditate') {
    const c = ensureClientCultivation(p);
    if (!c.unlocked) notice = `Cần đạt LV ${CULT_UNLOCK_LV} mới khai mở Tu Tiên nha!`;
    else if (p.energy < 6) notice = 'Hết Pin linh lực rồi! Cho Mochi ăn hoặc ngủ chút nha~';
    else {
      p.sleeping = false; p.energy = Math.max(0, p.energy - 6); p.mood = Math.min(100, p.mood + 4);
      const crit = Math.random() < 0.2;
      const gain = Math.max(24, Math.round(c.qi_max * (0.20 + Math.random() * 0.10) * (crit ? 1.65 : 1)));
      c.qi = Math.min(c.qi_max, (c.qi || 0) + gain);
      let dropTxt = '';
      if (Math.random() < 0.34) {
        const did = Math.random() < 0.65 ? 'linh_thach' : 'linh_thao';
        c.bag[did] = (c.bag[did] || 0) + 1;
        dropTxt = ` + 1 ${CULT_ITEM_BY_ID[did].icon}${CULT_ITEM_BY_ID[did].name}`;
      }
      c.last_event = { kind: 'meditate', crit, qi_gain: gain, ts: Date.now() / 1000 };
      triggerCultEventFx(c.last_event);
      notice = crit ? `✨ Đốn Ngộ! +${gain} Linh Khí${dropTxt}` : `🧘 Đả tọa tụ linh: +${gain} Linh Khí${dropTxt}`;
    }
  } else if (cmd === 'cultivate_forage') {
    const c = ensureClientCultivation(p);
    if (!c.unlocked) notice = `Cần đạt LV ${CULT_UNLOCK_LV} để vào Bí Cảnh tầm bảo!`;
    else if (p.energy < 10) notice = 'Thiếu Pin rồi! Nghỉ xíu rồi vào Bí Cảnh nha!';
    else if (p.coins < 15) notice = 'Cần 15 Xu lộ phí vào Bí Cảnh!';
    else {
      p.sleeping = false; p.energy = Math.max(0, p.energy - 10); p.coins -= 15;
      const reqKeys = Object.keys(c.info.req_items);
      const eligible = CULT_ITEMS_UI.filter(i => i.kind === 'mat' && i.tier <= c.info.realm_idx + 1).map(i => i.id);
      const pool = [...reqKeys, ...reqKeys, ...reqKeys, ...eligible];
      const drops = {};
      const nRolls = Math.random() < 0.35 ? 3 : 2;
      for (let i = 0; i < nRolls; i++) {
        const pk = pool[Math.floor(Math.random() * pool.length)];
        drops[pk] = (drops[pk] || 0) + 1;
      }
      if (Math.random() < 0.25) {
        const bp = Math.random() < 0.62 ? 'ho_tam_phu' : 'van_khi_dan';
        drops[bp] = (drops[bp] || 0) + 1;
      }
      Object.entries(drops).forEach(([k, v]) => { c.bag[k] = (c.bag[k] || 0) + v; });
      c.last_event = { kind: 'forage', drops, ts: Date.now() / 1000 };
      triggerCultEventFx(c.last_event);
      notice = '🗺️ Bí Cảnh thu hoạch: ' + Object.entries(drops).map(([k, v]) => `${v}×${CULT_ITEM_BY_ID[k].icon}${CULT_ITEM_BY_ID[k].name}`).join(', ');
    }
  } else if (cmd === 'cultivate_toggle') {
    const c = ensureClientCultivation(p);
    if (arg === 'talisman') { c.use_talisman = !c.use_talisman; notice = c.use_talisman ? '🧿 Bật Hộ Tâm Phù (+15% & giảm tụt Tu Vi)' : 'Tắt Hộ Tâm Phù'; }
    else if (arg === 'luck_pill') { c.use_luck_pill = !c.use_luck_pill; notice = c.use_luck_pill ? '🍀 Bật Vận Khí Đan (+20% tỷ lệ)' : 'Tắt Vận Khí Đan'; }
  } else if (cmd === 'cultivate_buy') {
    const c = ensureClientCultivation(p);
    const it = CULT_ITEM_BY_ID[arg];
    if (!it) notice = 'Không thấy linh vật này!';
    else if (p.coins < it.price) notice = `Cần ${it.price} Xu để mua ${it.icon} ${it.name}!`;
    else { p.coins -= it.price; c.bag[it.id] = (c.bag[it.id] || 0) + 1; notice = `🏺 Mua 1 ${it.icon} ${it.name} (-${it.price} Xu)!`; }
  } else if (cmd === 'cultivate_break') {
    const c = ensureClientCultivation(p);
    if (!c.unlocked) notice = `Cần đạt LV ${CULT_UNLOCK_LV} mới Độ Kiếp được!`;
    else if (c.qi < c.qi_max) notice = `Tu Vi chưa đầy (${c.qi}/${c.qi_max})! Hãy Đả Tọa thêm!`;
    else if (!c.has_mats) notice = 'Thiếu linh vật đột phá! Vào Bí Cảnh hoặc Tiên Bảo Các gom thêm nha!';
    else {
      const useTal = c.use_talisman && (c.bag.ho_tam_phu || 0) > 0;
      const useLuck = c.use_luck_pill && (c.bag.van_khi_dan || 0) > 0;
      Object.entries(c.info.req_items).forEach(([k, v]) => { c.bag[k] = Math.max(0, (c.bag[k] || 0) - v); });
      if (useTal) c.bag.ho_tam_phu = Math.max(0, c.bag.ho_tam_phu - 1);
      if (useLuck) c.bag.van_khi_dan = Math.max(0, c.bag.van_khi_dan - 1);
      const chance = c.effective_rate;
      const roll = Math.floor(Math.random() * 100) + 1;
      const wasMajor = c.info.is_major;
      if (roll <= chance) {
        c.stage = (c.stage || 0) + 1; c.qi = 0; c.pity = 0; c.successes = (c.successes || 0) + 1;
        const ni = getCultStageInfoUI(c.stage);
        const rw = wasMajor ? 80 : 30;
        p.coins += rw; p.mood = Math.min(100, p.mood + 25);
        c.last_event = { kind: 'break_ok', is_major: wasMajor, chance, roll, new_title: ni.full_title, ts: Date.now() / 1000 };
        triggerCultEventFx(c.last_event);
        notice = wasMajor ? `⚡ PHI THĂNG! Bước vào ${ni.icon} ${ni.full_title} (+${rw} Xu)!` : `✨ Đột phá lên ${ni.icon} ${ni.full_title} (+${rw} Xu)!`;
      } else {
        const lossRatio = useTal ? 0.14 : (wasMajor ? 0.34 : 0.25);
        const lostQi = Math.max(15, Math.round(c.qi_max * lossRatio));
        c.qi = Math.max(0, c.qi - lostQi);
        c.pity = Math.min(40, (c.pity || 0) + 8);
        c.fails = (c.fails || 0) + 1;
        p.mood = Math.max(0, p.mood - 8);
        c.last_event = { kind: 'break_fail', is_major: wasMajor, chance, roll, lost_qi: lostQi, pity_now: c.pity, ts: Date.now() / 1000 };
        triggerCultEventFx(c.last_event);
        notice = `⚡ BÙM! Sét đánh cháy lông Mochi! (-${lostQi} Tu Vi, +8% Đạo Tâm)`;
      }
    }
  }
  p.level = 1 + Math.floor(p.xp / 25);
  ensureClientCultivation(p);
  p.level_title = p.level >= 30 ? 'Thần Thú Bất Bại' : (p.level >= 25 ? 'Huyền Thoại Sống' : (p.level >= 20 ? 'Trùm Cuối Deadline' : (p.level >= 15 ? 'Bậc Thầy KPI' : (p.level >= 10 ? 'Chiến Thần Task' : (p.level >= 5 ? 'Chạy Deadline' : 'Tân Binh')))));
  if (p.xp >= 60 && (p.form === 'egg' || p.form === 'kitten')) {
    p.form = 'royal'; p.form_name = 'Mochi Hoàng Gia';
    if (!p.unlocked_forms.includes('royal')) p.unlocked_forms.push('royal');
    notice = `${p.name} tiến hóa thành Mochi Hoàng Gia!`;
  }
  S.notice = notice;
  syncFocusFromState(p);
  if (notice) showSpeech(notice);
  updateHud();
}

let _backendChain = Promise.resolve();
let _backendInFlight = 0;

function runBackend(query) {
  const task = _backendChain.then(() => _execBackend(query)).catch(() => {});
  _backendChain = task;
  return task;
}

async function _execBackend(query) {
  if (window.ps && typeof window.ps.run === 'function') {
    _backendInFlight += 1;
    try {
      const res = await window.ps.run(query);
      if (res && res.json && res.json.pet) {
        S = res.json;
        if (res.json.music && typeof res.json.music.playing === 'boolean' && (performance.now() - lastMusicCtrlAt > 1500)) {
          musicState = res.json.music;
          musicSyncAt = performance.now();
        }
        if (S.pet && typeof applyShellAppearance === 'function') {
          applyShellAppearance(S.pet.equipped_model || 'classic', S.pet.equipped_color || 'mint', S.pet.equipped_sticker || 'none');
        }
        if (S.pet && Array.isArray(S.pet.charms) && typeof window._syncCharmsFromPet === 'function') {
          window._syncCharmsFromPet(S.pet.charms);
        }
        if (S.pet && S.pet.appearance) {
          saveLocalApp(S.pet.appearance);
        }
        syncFocusFromState(S.pet);
        if (S.task_board) syncTaskBoardRoasts(S.task_board);
        if (S.pet && S.pet.cultivation && S.pet.cultivation.last_event) triggerCultEventFx(S.pet.cultivation.last_event);
        if (S.notice) showSpeech(S.notice);
        if (typeof lcdDirty !== 'undefined') lcdDirty = true;
        updateHud();
        if (typeof updateMiniPill === 'function') updateMiniPill();
        return;
      }
    } catch (e) {
      console.warn('[Mochi Backend]', query, e);
      showSpeech('⚠️ Chưa đồng bộ được máy chủ, thử lại sau nha!', 3200);
      return;
    } finally {
      _backendInFlight = Math.max(0, _backendInFlight - 1);
    }
    return;
  }
  simBackend(query);
  if (typeof lcdDirty !== 'undefined') lcdDirty = true;
}

function updateHud() {
  const nEl = document.getElementById('petNameLabel');
  const fEl = document.getElementById('petFormLabel');
  const cEl = document.getElementById('petCoinLabel');
  if (nEl) nEl.textContent = S.pet.name;
  if (fEl) fEl.textContent = `${S.pet.form_name} · LV ${S.pet.level}`;
  if (cEl) cEl.textContent = `${S.pet.coins} Xu`;
  if (window.ps && typeof window.ps.setMeta === 'function') {
    window.ps.setMeta(`${S.pet.name} · LV ${S.pet.level} · ${S.pet.coins} Xu`);
  }
}


window.MochiModules && window.MochiModules.markLoaded('03-mini-tv.js');
