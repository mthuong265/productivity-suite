import { DurableObject } from "cloudflare:workers";

const PHONE_HTML = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"/>
<title>Mochi Booth • Camera</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
    background: #09090b; color: #fafafa;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
  }
  .wrap { position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; }
  video {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
    background: #000; transition: filter 0.18s ease;
  }
  video.mirrored { transform: scaleX(-1); }

  /* Subtle Rule-of-Thirds Grid */
  .vf-grid {
    position: absolute; inset: 0; z-index: 2; pointer-events: none;
    background-image:
      linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px);
    background-size: 33.333% 33.333%;
  }

  /* Minimal Top Glass Bar */
  .top-hud {
    position: relative; z-index: 6;
    padding: max(12px, env(safe-area-inset-top)) 14px 8px;
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    background: linear-gradient(180deg, rgba(0,0,0,0.68) 0%, transparent 100%);
  }
  .glass-pill {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 11px; border-radius: 999px; font-size: 12px; font-weight: 700;
    background: rgba(20, 20, 24, 0.56); border: 1px solid rgba(255,255,255,0.16);
    color: #fafafa; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    cursor: pointer; user-select: none;
  }
  .glass-pill:active { transform: scale(0.96); }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 8px #22c55e; }
  .dot.err { background: #ef4444; box-shadow: 0 0 8px #ef4444; }
  .cfg-pill { border-color: rgba(251, 191, 36, 0.45); color: #fef3c7; }
  .dots-row { display: inline-flex; align-items: center; gap: 4px; }
  .s-dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,0.28); transition: all 0.2s; }
  .s-dot.done { background: #fb7185; box-shadow: 0 0 6px #fb7185; transform: scale(1.15); }

  /* Bottom Slide Sheet for Layout & Countdown */
  .cfg-backdrop {
    position: fixed; inset: 0; z-index: 25;
    background: rgba(0, 0, 0, 0.52); backdrop-filter: blur(3px);
    display: none;
  }
  .cfg-backdrop.open { display: block; }
  .cfg-drawer {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 30;
    padding: 14px 14px max(20px, env(safe-area-inset-bottom));
    border-radius: 22px 22px 0 0;
    background: rgba(18, 18, 22, 0.96); border-top: 1px solid rgba(255,255,255,0.16);
    backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px);
    box-shadow: 0 -16px 40px rgba(0,0,0,0.58);
    display: flex; flex-direction: column; gap: 12px;
    transform: translateY(105%);
    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    pointer-events: none;
  }
  .cfg-drawer.open { transform: translateY(0); pointer-events: auto; }
  .sheet-head { display: flex; align-items: center; justify-content: space-between; }
  .sheet-title { font-size: 15px; font-weight: 800; color: #fafafa; }
  .sheet-close {
    width: 30px; height: 30px; border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.08);
    color: #e4e4e7; font-size: 14px; font-weight: 700; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
  }
  .layout-carousel {
    display: flex; gap: 10px; overflow-x: auto; scroll-snap-type: x mandatory;
    padding: 4px 2px 6px; scrollbar-width: none; -ms-overflow-style: none;
  }
  .layout-carousel::-webkit-scrollbar { display: none; }
  .layout-card {
    flex: 0 0 132px; scroll-snap-align: start;
    border-radius: 16px; background: #ffffff; color: #18181b;
    border: 2px solid #27272a; padding: 6px; position: relative;
    display: flex; flex-direction: column; gap: 6px; cursor: pointer;
    text-align: left; transition: transform 0.14s, border-color 0.14s, box-shadow 0.14s;
  }
  .layout-card:active { transform: scale(0.97); }
  .layout-card.active {
    border-color: #2563eb;
    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.38);
  }
  .lc-check {
    position: absolute; top: -6px; right: -6px; width: 22px; height: 22px;
    border-radius: 50%; background: #2563eb; color: #fff; font-size: 12px; font-weight: 900;
    display: none; align-items: center; justify-content: center;
    border: 2px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.3); z-index: 2;
  }
  .layout-card.active .lc-check { display: flex; }
  .lc-preview {
    height: 112px; border-radius: 11px; border: 1.5px solid #18181b;
    display: flex; align-items: center; justify-content: center;
    position: relative; overflow: hidden;
  }
  .lc-spark {
    position: absolute; left: 6px; bottom: 5px; font-size: 12px; line-height: 1;
    filter: drop-shadow(0 1px 0 #18181b);
  }
  .mini-frame {
    background: #fff; border: 1.5px solid #18181b; border-radius: 3px;
    padding: 3px; box-shadow: 2px 3px 0 rgba(24,24,27,0.22);
    display: flex; flex-direction: column; align-items: center; gap: 2px;
  }
  .mini-frame.dark { background: #18181b; border-color: #09090b; }
  .mini-grid { display: grid; gap: 2px; }
  .mini-cell { background: #cbd5e1; border-radius: 1px; }
  .mini-frame.dark .mini-cell { background: #52525b; }
  .mini-foot { font-size: 5px; font-weight: 800; letter-spacing: 0.3px; color: #52525b; line-height: 1; }
  .mini-frame.dark .mini-foot { color: #d4d4d8; }
  .lc-title { font-size: 13px; font-weight: 800; color: #18181b; line-height: 1.15; padding: 0 2px; }
  .lc-sub { font-size: 10px; font-weight: 600; color: #71717a; line-height: 1.2; padding: 0 2px 2px; }

  .cfg-label { font-size: 11px; font-weight: 800; letter-spacing: 0.3px; color: #d4d4d8; }
  .cfg-hint { font-size: 11px; color: #a1a1aa; margin-top: -6px; }
  .seg-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .seg-btn {
    padding: 9px 4px; border-radius: 11px; border: 1px solid rgba(255,255,255,0.14);
    background: rgba(255,255,255,0.07); color: #e4e4e7; font-size: 12px; font-weight: 700;
    cursor: pointer; text-align: center;
  }
  .seg-btn.active { background: #e11d48; border-color: #fb7185; color: #fff; }

  /* Subtle Pose Prompt & Toast */
  .pose-pill {
    position: relative; z-index: 5; margin: 6px auto 0; max-width: 86%;
    padding: 6px 14px; border-radius: 999px; text-align: center;
    background: rgba(18, 18, 22, 0.52); color: #f4f4f5;
    border: 1px solid rgba(255,255,255,0.16); backdrop-filter: blur(10px);
    font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .toast-pill {
    position: absolute; top: 108px; left: 50%; transform: translateX(-50%) translateY(-6px);
    z-index: 15; padding: 7px 14px; border-radius: 999px;
    background: rgba(24, 24, 27, 0.88); color: #fff; border: 1px solid rgba(255,255,255,0.2);
    font-size: 12px; font-weight: 700; opacity: 0; pointer-events: none;
    transition: opacity 0.18s, transform 0.18s; white-space: nowrap;
  }
  .toast-pill.show { opacity: 1; transform: translateX(-50%) translateY(0); }

  .countdown-overlay {
    position: absolute; inset: 0; z-index: 8; pointer-events: none;
    display: none; align-items: center; justify-content: center;
    font-size: 118px; font-weight: 900; color: #fff;
    text-shadow: 0 4px 24px rgba(225,29,72,0.75), 0 2px 8px rgba(0,0,0,0.65);
  }
  .countdown-overlay.show { display: flex; }
  .flash {
    position: absolute; inset: 0; z-index: 12; background: #fff;
    opacity: 0; pointer-events: none; transition: opacity 0.14s ease-out;
  }
  .flash.on { opacity: 0.96; transition: none; }

  /* Bottom Pro Control Deck */
  .bottom-dock {
    position: relative; z-index: 6; margin-top: auto;
    padding: 14px 12px max(22px, env(safe-area-inset-bottom));
    display: flex; flex-direction: column; gap: 12px;
    background: linear-gradient(0deg, rgba(0,0,0,0.88) 55%, transparent 100%);
  }
  .film-strip {
    display: flex; gap: 7px; overflow-x: auto; padding: 2px 4px;
    scrollbar-width: none; -ms-overflow-style: none; scroll-snap-type: x proximity;
  }
  .film-strip::-webkit-scrollbar { display: none; }
  .film-chip {
    flex-shrink: 0; scroll-snap-align: center;
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 11px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.18); background: rgba(24,24,27,0.72);
    color: #e4e4e7; font-size: 11px; font-weight: 700; cursor: pointer;
    backdrop-filter: blur(8px);
  }
  .film-chip.active { background: #fafafa; color: #18181b; border-color: #ffffff; }
  .swatch { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; border: 1px solid rgba(255,255,255,0.4); }

  .shutter-row {
    display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; padding: 0 6px;
  }
  .cluster { display: flex; align-items: center; gap: 8px; }
  .cluster.left { justify-self: start; }
  .cluster.right { justify-self: end; }
  .round-btn {
    width: 44px; height: 44px; border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.2); background: rgba(28,28,32,0.78);
    color: #fff; font-size: 17px; display: flex; align-items: center; justify-content: center;
    cursor: pointer; backdrop-filter: blur(8px);
  }
  .round-btn.active { border-color: #fbbf24; background: rgba(251,191,36,0.2); color: #fde68a; }
  .round-btn.pulsing { border-color: #fb7185; background: rgba(225,29,72,0.35); animation: pulse 1s infinite; }
  @keyframes pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.07); } }

  /* Double-ring Pro Shutter */
  .shutter-outer {
    width: 74px; height: 74px; border-radius: 50%; padding: 4px;
    border: 3.5px solid #ffffff; background: transparent;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; flex-shrink: 0;
  }
  .shutter-inner {
    width: 100%; height: 100%; border-radius: 50%;
    background: linear-gradient(145deg, #fb7185, #e11d48);
    transition: transform 0.08s ease;
  }
  .shutter-outer:active .shutter-inner { transform: scale(0.88); }

  .err-box {
    position: absolute; inset: 0; z-index: 20; display: none;
    flex-direction: column; align-items: center; justify-content: center;
    padding: 24px; text-align: center; background: #18181b; gap: 12px;
  }
  .err-box.show { display: flex; }
  .err-btn { padding: 11px 22px; border-radius: 999px; border: 0; background: #e11d48; color: #fff; font-weight: 800; font-size: 15px; }

  .phase-overlay {
    position: absolute; inset: 0; z-index: 18; display: none;
    flex-direction: column; align-items: center; justify-content: center;
    padding: 28px; text-align: center; gap: 12px;
    background: rgba(9, 9, 11, 0.82);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  }
  .phase-overlay.show { display: flex; }
  .phase-badge {
    width: 68px; height: 68px; border-radius: 50%;
    background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18);
    display: flex; align-items: center; justify-content: center; font-size: 32px;
  }
  .phase-title { font-size: 18px; font-weight: 800; color: #fafafa; }
  .phase-desc { font-size: 13px; color: #a1a1aa; max-width: 290px; line-height: 1.45; }
  .phase-final-wrap {
    display: none; flex-direction: column; align-items: center; gap: 10px;
    margin-top: 4px;
  }
  .phase-final-wrap.show { display: flex; }
  .phase-final-img {
    max-height: 54vh; max-width: 82vw; border-radius: 10px;
    box-shadow: 0 12px 32px rgba(0,0,0,0.55);
    border: 2px solid rgba(255,255,255,0.22); object-fit: contain;
    background: #fff;
  }
  .final-save-btn {
    padding: 11px 22px; border-radius: 999px; border: 0;
    background: linear-gradient(135deg, #fb7185, #e11d48);
    color: #fff; font-weight: 800; font-size: 14px; cursor: pointer;
    box-shadow: 0 6px 20px rgba(225,29,72,0.42);
  }
  .final-save-btn:active { transform: scale(0.96); }
  .final-hint { font-size: 11px; color: #a1a1aa; }
</style>
</head>
<body>
<div class="wrap">
  <video id="vid" class="mirrored" autoplay playsinline muted></video>
  <div class="vf-grid"></div>

  <div class="top-hud">
    <div class="glass-pill" id="privBtn" title="Thông tin bảo mật">
      <span class="dot" id="dot"></span>
      <span id="statusTxt">Mochi</span>
      <span style="opacity:0.75">🔒</span>
    </div>
    <button class="glass-pill cfg-pill" id="cfgToggleBtn" type="button">
      <span id="cfgGridIcon" style="display:inline-flex;align-items:center"></span>
      <span id="cfgLabel">1 dải</span>
      <span style="opacity:0.55">·</span>
      <span>⏱ <span id="cfgPaceTxt">3s</span></span>
      <span style="opacity:0.7">▾</span>
    </button>
    <div class="glass-pill" id="shotPill">
      <span class="dots-row" id="dotsRow"></span>
      <span id="shotTxt">0/4</span>
    </div>
  </div>

  <div class="cfg-backdrop" id="cfgBackdrop"></div>
  <div class="cfg-drawer" id="cfgDrawer">
    <div class="sheet-head">
      <div class="sheet-title">Kiểu in</div>
      <button class="sheet-close" id="cfgCloseBtn" type="button" aria-label="Đóng">✕</button>
    </div>
    <div class="layout-carousel" id="layoutSeg">
      <button class="layout-card active" data-layout="strip4" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#fce7f3">
          <div class="mini-frame" style="transform:rotate(-4deg)">
            <div class="mini-grid" style="grid-template-columns:1fr">
              <div class="mini-cell" style="width:22px;height:14px"></div>
              <div class="mini-cell" style="width:22px;height:14px"></div>
              <div class="mini-cell" style="width:22px;height:14px"></div>
              <div class="mini-cell" style="width:22px;height:14px"></div>
            </div>
            <div class="mini-foot">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">1 dải</div>
        <div class="lc-sub">4 kiểu · 1 dải dọc</div>
      </button>

      <button class="layout-card" data-layout="grid4" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#e0e7ff">
          <div class="mini-frame" style="transform:rotate(-3deg)">
            <div class="mini-grid" style="grid-template-columns:1fr 1fr">
              <div class="mini-cell" style="width:24px;height:28px"></div>
              <div class="mini-cell" style="width:24px;height:28px"></div>
              <div class="mini-cell" style="width:24px;height:28px"></div>
              <div class="mini-cell" style="width:24px;height:28px"></div>
            </div>
            <div class="mini-foot">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">Lưới 2×2</div>
        <div class="lc-sub">4 kiểu · in 1 tờ</div>
      </button>

      <button class="layout-card" data-layout="sheet8" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#fef3c7">
          <div class="mini-frame dark" style="transform:rotate(3deg)">
            <div class="mini-grid" style="grid-template-columns:1fr 1fr;gap:3px">
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
              <div class="mini-cell" style="width:20px;height:14px"></div>
            </div>
            <div class="mini-foot">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">2 dải</div>
        <div class="lc-sub">8 kiểu · 2 dải</div>
      </button>

      <button class="layout-card" data-layout="one" type="button">
        <span class="lc-check">✓</span>
        <div class="lc-preview" style="background:#d1fae5">
          <div class="mini-frame" style="transform:rotate(-2deg);padding:5px">
            <div class="mini-grid" style="grid-template-columns:1fr">
              <div class="mini-cell" style="width:52px;height:54px"></div>
            </div>
            <div class="mini-foot" style="margin-top:3px">Mochi</div>
          </div>
          <span class="lc-spark">✨</span>
        </div>
        <div class="lc-title">1 tấm</div>
        <div class="lc-sub">1 kiểu · ảnh vuông</div>
      </button>
    </div>

    <div class="cfg-label">⏱ Đếm ngược khi chụp tự động (⏳)</div>
    <div class="cfg-hint">Tự đếm ngược giữa mỗi tấm cho tới khi đủ khung</div>
    <div class="seg-row" id="paceSeg">
      <button class="seg-btn active" data-pace="3" type="button">3 giây</button>
      <button class="seg-btn" data-pace="5" type="button">5 giây</button>
      <button class="seg-btn" data-pace="10" type="button">10 giây</button>
    </div>
  </div>

  <div class="pose-pill" id="poseBanner">✨ Nghiêng đầu cười tươi! · chạm đổi</div>
  <div class="toast-pill" id="toastPill"></div>
  <div class="countdown-overlay" id="cdOverlay"></div>
  <div class="flash" id="flash"></div>

  <div class="bottom-dock">
    <div class="film-strip" id="filterRow">
      <button class="film-chip active" data-filter="natural" data-css="none" type="button"><span class="swatch" style="background:#e4e4e7"></span>Tự nhiên</button>
      <button class="film-chip" data-filter="sg400" data-css="contrast(1.06) saturate(1.12) sepia(0.14) brightness(1.03)" type="button"><span class="swatch" style="background:#f59e0b"></span>Sài Gòn 400</button>
      <button class="film-chip" data-filter="film9x" data-css="contrast(0.92) saturate(0.9) sepia(0.12) hue-rotate(6deg) brightness(1.05)" type="button"><span class="swatch" style="background:#10b981"></span>Phim 9x</button>
      <button class="film-chip" data-filter="sunset" data-css="saturate(1.2) sepia(0.2) brightness(1.04)" type="button"><span class="swatch" style="background:#fb7185"></span>Nắng chiều</button>
      <button class="film-chip" data-filter="dreamy" data-css="brightness(1.08) saturate(1.06) contrast(0.9)" type="button"><span class="swatch" style="background:#f472b6"></span>Mộng mơ</button>
      <button class="film-chip" data-filter="mint" data-css="hue-rotate(12deg) saturate(1.05) brightness(1.05)" type="button"><span class="swatch" style="background:#2dd4bf"></span>Bạc hà</button>
      <button class="film-chip" data-filter="vintage" data-css="sepia(0.32) contrast(0.96) brightness(1.02)" type="button"><span class="swatch" style="background:#d97706"></span>Cổ điển</button>
      <button class="film-chip" data-filter="bw" data-css="grayscale(1) contrast(1.12) brightness(1.02)" type="button"><span class="swatch" style="background:#52525b"></span>Đen trắng</button>
      <button class="film-chip" data-filter="night" data-css="contrast(1.12) saturate(1.18) hue-rotate(-10deg)" type="button"><span class="swatch" style="background:#38bdf8"></span>Phố đêm</button>
    </div>

    <div class="shutter-row">
      <div class="cluster left">
        <button class="round-btn" id="flipBtn" type="button" title="Lật camera">🔄</button>
        <button class="round-btn active" id="mirrorBtn" type="button" title="Gương">🪞</button>
      </div>
      <button class="shutter-outer" id="shutterBtn" type="button" aria-label="Chụp">
        <span class="shutter-inner"></span>
      </button>
      <div class="cluster right">
        <button class="round-btn" id="autoBtn" type="button" title="Chụp chuỗi tự động">⏳</button>
        <button class="round-btn" id="layoutQuickBtn" type="button" title="Chọn kiểu khung ảnh"></button>
      </div>
    </div>
  </div>

  <div class="phase-overlay" id="phaseOverlay">
    <div class="phase-badge" id="phaseIcon">✨</div>
    <div class="phase-title" id="phaseTitle">Đang chỉnh ảnh trên máy tính</div>
    <div class="phase-desc" id="phaseDesc">Chọn bộ lọc, khung ảnh & sticker trên máy tính. Điện thoại sẽ tự mở lại khi bạn bấm Chụp lại.</div>
    <div class="phase-final-wrap" id="phaseFinalWrap">
      <img class="phase-final-img" id="phaseFinalImg" alt="Mochi Booth"/>
      <button class="final-save-btn" id="saveFinalBtn" type="button">💾 Lưu ảnh về điện thoại</button>
      <div class="final-hint">Nhấn giữ vào ảnh nếu muốn lưu nhanh vào Thư viện</div>
    </div>
  </div>

  <div class="err-box" id="errBox">
    <div style="font-size:40px">📷</div>
    <div style="font-size:17px;font-weight:800">Cần quyền mở Camera</div>
    <div style="font-size:13px;color:#a1a1aa;max-width:290px" id="errDesc">Hãy cho phép trình duyệt truy cập camera để kết nối trực tiếp với Mochi Booth.</div>
    <button class="err-btn" id="retryBtn" type="button">Thử lại</button>
  </div>
</div>
<script>
(function() {
  const qs = new URLSearchParams(location.search);
  const TOKEN = qs.get('t') || qs.get('token') || '';
  const vid = document.getElementById('vid');
  const dot = document.getElementById('dot');
  const statusTxt = document.getElementById('statusTxt');
  const cfgToggleBtn = document.getElementById('cfgToggleBtn');
  const cfgBackdrop = document.getElementById('cfgBackdrop');
  const cfgDrawer = document.getElementById('cfgDrawer');
  const cfgCloseBtn = document.getElementById('cfgCloseBtn');
  const cfgGridIcon = document.getElementById('cfgGridIcon');
  const cfgLabel = document.getElementById('cfgLabel');
  const cfgPaceTxt = document.getElementById('cfgPaceTxt');
  const layoutQuickBtn = document.getElementById('layoutQuickBtn');
  const dotsRow = document.getElementById('dotsRow');
  const shotTxt = document.getElementById('shotTxt');
  const poseBanner = document.getElementById('poseBanner');
  const toastPill = document.getElementById('toastPill');
  const cdOverlay = document.getElementById('cdOverlay');
  const flashEl = document.getElementById('flash');
  const flipBtn = document.getElementById('flipBtn');
  const mirrorBtn = document.getElementById('mirrorBtn');
  const shutterBtn = document.getElementById('shutterBtn');
  const autoBtn = document.getElementById('autoBtn');
  const errBox = document.getElementById('errBox');
  const errDesc = document.getElementById('errDesc');
  const retryBtn = document.getElementById('retryBtn');
  const phaseOverlay = document.getElementById('phaseOverlay');
  const phaseIcon = document.getElementById('phaseIcon');
  const phaseTitle = document.getElementById('phaseTitle');
  const phaseDesc = document.getElementById('phaseDesc');
  const phaseFinalWrap = document.getElementById('phaseFinalWrap');
  const phaseFinalImg = document.getElementById('phaseFinalImg');
  const saveFinalBtn = document.getElementById('saveFinalBtn');

  const POSES = [
    '✨ Nghiêng đầu cười tươi!', '✌️ Giơ tay chữ V!', '😎 Mặt ngầu không chớp mắt!',
    '🫶 Tạo hình trái tim!', '🤪 Làm mặt lầy lội!', '🌸 Chống cằm dễ thương!',
    '🐱 Giả vờ làm mèo Mochi!', '☕ Cầm ly cà phê ảo!', '👑 Tạo dáng sang chảnh!'
  ];
  const LAYOUT_COUNTS = { strip4: 4, grid4: 4, sheet8: 8, one: 1 };
  const LAYOUT_NAMES = { strip4: '1 dải', grid4: 'Lưới 2×2', sheet8: '2 dải', one: '1 tấm' };

  let facingMode = 'user';
  let mirrored = true;
  let stream = null;
  let lastTriggerId = -1;
  let shotCount = 0;
  let previewBusy = false;
  let autoBusy = false;
  let curLayout = 'strip4';
  let curPace = 3;
  let curFilter = 'natural';
  let curPoseIdx = 0;
  let resetSeq = 0;
  let toastTimer = null;
  let desktopPhase = 'booth';
  let lastRoundId = 0;
  let shotBusy = false;
  let ws = null;
  let wsOpen = false;
  let lastHttpPollAt = 0;
  let lastFinalSeq = 0;
  let finalBlob = null;
  let finalBlobUrl = '';

  const pCanvas = document.createElement('canvas');
  const pCtx = pCanvas.getContext('2d');
  const sCanvas = document.createElement('canvas');
  const sCtx = sCanvas.getContext('2d');

  function showToast(msg) {
    toastPill.textContent = msg;
    toastPill.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastPill.classList.remove('show'), 2200);
  }

  function renderGridIconSvg(id, size) {
    const s = size || 14;
    if (id === 'strip4') {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
        '<rect x="5" y="1" width="6" height="3" rx="0.7" fill="currentColor"/>' +
        '<rect x="5" y="4.8" width="6" height="3" rx="0.7" fill="currentColor"/>' +
        '<rect x="5" y="8.6" width="6" height="3" rx="0.7" fill="currentColor"/>' +
        '<rect x="5" y="12.4" width="6" height="2.6" rx="0.7" fill="currentColor"/>' +
        '</svg>';
    }
    if (id === 'grid4') {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
        '<rect x="1.5" y="1.5" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '<rect x="8.7" y="1.5" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '<rect x="1.5" y="8.7" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '<rect x="8.7" y="8.7" width="5.8" height="5.8" rx="1" fill="currentColor"/>' +
        '</svg>';
    }
    if (id === 'sheet8') {
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
        '<rect x="2.2" y="1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="2.2" y="4.7" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="4.7" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="2.2" y="8.4" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="8.4" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="2.2" y="12.1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '<rect x="8.8" y="12.1" width="5" height="2.8" rx="0.6" fill="currentColor"/>' +
        '</svg>';
    }
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none">' +
      '<rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor"/>' +
      '</svg>';
  }

  function updateShotUI() {
    const total = LAYOUT_COUNTS[curLayout] || 4;
    shotTxt.textContent = shotCount + '/' + total;
    dotsRow.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const sp = document.createElement('span');
      sp.className = 's-dot' + (i < shotCount ? ' done' : '');
      dotsRow.appendChild(sp);
    }
    cfgGridIcon.innerHTML = renderGridIconSvg(curLayout, 14);
    cfgLabel.textContent = LAYOUT_NAMES[curLayout] || '1 dải';
    cfgPaceTxt.textContent = curPace + 's';
    layoutQuickBtn.innerHTML = renderGridIconSvg(curLayout, 18);
  }

  async function pushPhoneState(patch) {
    if (ws && ws.readyState === 1) {
      try {
        ws.send(JSON.stringify({ type: 'phone_state', data: patch }));
        return;
      } catch (_) {}
    }
    try {
      await fetch('/api/phone_state?t=' + encodeURIComponent(TOKEN), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
    } catch (_) {}
  }

  async function loadFinalPrint(seq) {
    try {
      const r = await fetch('/api/final.jpg?t=' + encodeURIComponent(TOKEN) + '&seq=' + encodeURIComponent(seq || 0), { cache: 'no-store' });
      if (r.status !== 200) return;
      const blob = await r.blob();
      if (!blob || !blob.size) return;
      if (finalBlobUrl) { try { URL.revokeObjectURL(finalBlobUrl); } catch (_) {} }
      finalBlob = blob;
      finalBlobUrl = URL.createObjectURL(blob);
      lastFinalSeq = Number(seq || lastFinalSeq || 1);
      phaseFinalImg.src = finalBlobUrl;
      phaseFinalWrap.classList.add('show');
      phaseIcon.style.display = 'none';
      phaseTitle.textContent = '🎉 Đã nhận ảnh từ Mochi Booth!';
      phaseDesc.textContent = 'Bạn có thể lưu ảnh trực tiếp về máy hoặc bấm Chụp mới trên máy tính.';
    } catch (_) {}
  }

  function handleDesktopCmd(d) {
    if (!d) return;
    applyDesktopPhase(d.phase || 'booth');
    const fseq = Number(d.final_seq || 0);
    if (d.phase === 'print' && fseq > 0 && (fseq > lastFinalSeq || !finalBlobUrl)) {
      loadFinalPrint(fseq);
    }
    const rid = Number(d.round_id || 0);
    if (rid > lastRoundId) {
      const hadRound = lastRoundId > 0;
      lastRoundId = rid;
      if (hadRound) {
        shotCount = 0;
        updateShotUI();
        showToast('📸 Sẵn sàng chụp lượt mới!');
      }
    }
    if (desktopPhase === 'booth' && !shotBusy) {
      const rc = Number(d.received_count || 0);
      if (rc > shotCount) {
        shotCount = rc;
        updateShotUI();
      }
    }
    if (d.pose && !autoBusy) { poseBanner.textContent = d.pose + ' · chạm đổi'; }
    const tid = Number(d.trigger_id || 0);
    if (lastTriggerId === -1) lastTriggerId = tid;
    else if (tid > lastTriggerId) { lastTriggerId = tid; captureShot(); }
  }

  function connectWs() {
    if (!TOKEN || typeof WebSocket === 'undefined') return;
    try {
      const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
      ws = new WebSocket(proto + location.host + '/ws?t=' + encodeURIComponent(TOKEN) + '&role=phone');
      ws.onopen = () => {
        wsOpen = true;
        pushPhoneState({ layout: curLayout, pace: curPace, filter: curFilter, pose: POSES[curPoseIdx] });
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.type === 'desktop_cmd' && msg.cmd) handleDesktopCmd(msg.cmd);
          else if (msg && msg.type === 'final_ready') loadFinalPrint(msg.final_seq);
        } catch (_) {}
      };
      ws.onclose = () => {
        wsOpen = false;
        ws = null;
        setTimeout(connectWs, 1500);
      };
      ws.onerror = () => {
        try { ws.close(); } catch (_) {}
      };
    } catch (_) {
      wsOpen = false;
    }
  }

  async function startCamera() {
    errBox.classList.remove('show');
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false
      });
      vid.srcObject = stream;
      await vid.play();
      dot.classList.remove('err');
      statusTxt.textContent = 'Mochi';
      pushPhoneState({ layout: curLayout, pace: curPace, filter: curFilter, pose: POSES[curPoseIdx] });
    } catch (e) {
      dot.classList.add('err');
      statusTxt.textContent = 'Lỗi cam';
      errDesc.textContent = (e && e.message) ? e.message : 'Không truy cập được camera.';
      errBox.classList.add('show');
    }
  }

  function applyMirror() {
    vid.classList.toggle('mirrored', mirrored);
    mirrorBtn.classList.toggle('active', mirrored);
  }

  document.getElementById('privBtn').addEventListener('click', () => {
    showToast('🔒 Ảnh chỉ qua RAM tạm, tự xóa khi đóng');
  });

  function openCfg(open) {
    cfgDrawer.classList.toggle('open', !!open);
    cfgBackdrop.classList.toggle('open', !!open);
  }

  cfgToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openCfg(!cfgDrawer.classList.contains('open'));
  });
  layoutQuickBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openCfg(!cfgDrawer.classList.contains('open'));
  });
  cfgBackdrop.addEventListener('click', () => openCfg(false));
  cfgCloseBtn.addEventListener('click', () => openCfg(false));

  document.getElementById('layoutSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.layout-card[data-layout]'); if (!b) return;
    curLayout = b.dataset.layout;
    document.querySelectorAll('#layoutSeg .layout-card').forEach(x => x.classList.toggle('active', x === b));
    shotCount = 0;
    resetSeq = Date.now();
    updateShotUI();
    pushPhoneState({ layout: curLayout, reset_seq: resetSeq });
    showToast('Khung ' + LAYOUT_NAMES[curLayout] + ' (' + LAYOUT_COUNTS[curLayout] + ' ảnh)');
    setTimeout(() => openCfg(false), 180);
  });

  document.getElementById('paceSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn[data-pace]'); if (!b) return;
    curPace = Number(b.dataset.pace);
    document.querySelectorAll('#paceSeg .seg-btn').forEach(x => x.classList.toggle('active', x === b));
    updateShotUI();
    pushPhoneState({ pace: curPace });
  });

  flipBtn.addEventListener('click', () => {
    facingMode = facingMode === 'user' ? 'environment' : 'user';
    mirrored = (facingMode === 'user');
    applyMirror();
    startCamera();
  });
  mirrorBtn.addEventListener('click', () => { mirrored = !mirrored; applyMirror(); });

  poseBanner.addEventListener('click', () => {
    curPoseIdx = (curPoseIdx + 1) % POSES.length;
    poseBanner.textContent = POSES[curPoseIdx] + ' · chạm đổi';
    pushPhoneState({ pose: POSES[curPoseIdx] });
  });

  document.getElementById('filterRow').addEventListener('click', (e) => {
    const b = e.target.closest('.film-chip[data-filter]'); if (!b) return;
    curFilter = b.dataset.filter;
    document.querySelectorAll('#filterRow .film-chip').forEach(x => x.classList.toggle('active', x === b));
    vid.style.filter = b.dataset.css || 'none';
    pushPhoneState({ filter: curFilter });
  });

  function applyDesktopPhase(p) {
    const next = p || 'booth';
    desktopPhase = next;
    const locked = (next === 'studio' || next === 'print');
    if (locked) {
      if (autoBusy) {
        autoBusy = false;
        cdOverlay.classList.remove('show');
        autoBtn.classList.remove('pulsing');
      }
      openCfg(false);
      if (next === 'print') {
        if (finalBlobUrl) {
          phaseIcon.style.display = 'none';
          phaseFinalWrap.classList.add('show');
          phaseTitle.textContent = '🎉 Đã nhận ảnh từ Mochi Booth!';
          phaseDesc.textContent = 'Bạn có thể lưu ảnh trực tiếp về máy hoặc bấm Chụp mới trên máy tính.';
        } else {
          phaseIcon.style.display = 'flex';
          phaseIcon.textContent = '🖨️';
          phaseTitle.textContent = 'Đang in & gửi ảnh sang điện thoại...';
          phaseDesc.textContent = 'Chờ xíu nhé, ảnh sẽ tự động hiện ngay tại đây!';
          phaseFinalWrap.classList.remove('show');
        }
      } else {
        phaseIcon.style.display = 'flex';
        phaseIcon.textContent = '✨';
        phaseTitle.textContent = 'Đang chỉnh ảnh trên máy tính';
        phaseDesc.textContent = 'Chọn bộ lọc, khung ảnh & sticker trên máy tính. Điện thoại sẽ tự mở lại khi bạn bấm Chụp lại.';
        phaseFinalWrap.classList.remove('show');
      }
      phaseOverlay.classList.add('show');
    } else {
      phaseFinalWrap.classList.remove('show');
      phaseIcon.style.display = 'flex';
      if (finalBlobUrl) {
        try { URL.revokeObjectURL(finalBlobUrl); } catch (_) {}
        finalBlobUrl = '';
        finalBlob = null;
      }
      phaseOverlay.classList.remove('show');
    }
  }

  saveFinalBtn.addEventListener('click', async () => {
    if (!finalBlob) return;
    const fname = 'mochi-booth-' + Date.now() + '.jpg';
    try {
      const file = new File([finalBlob], fname, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Mochi Booth' });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = finalBlobUrl;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('💾 Đang tải ảnh xuống (hoặc nhấn giữ ảnh để Lưu)');
  });

  async function captureShot() {
    if (shotBusy || desktopPhase === 'studio' || desktopPhase === 'print') return false;
    if (!vid.videoWidth || !vid.videoHeight) return false;
    shotBusy = true;
    shutterBtn.style.opacity = '0.6';
    try {
      flashEl.classList.add('on');
      setTimeout(() => flashEl.classList.remove('on'), 120);
      const maxSide = 1280;
      const scale = Math.min(1, maxSide / Math.max(vid.videoWidth, vid.videoHeight));
      const w = Math.round(vid.videoWidth * scale);
      const h = Math.round(vid.videoHeight * scale);
      sCanvas.width = w; sCanvas.height = h;
      sCtx.save();
      if (mirrored) { sCtx.translate(w, 0); sCtx.scale(-1, 1); }
      sCtx.drawImage(vid, 0, 0, w, h);
      sCtx.restore();
      const blob = await new Promise(res => sCanvas.toBlob(res, 'image/jpeg', 0.92));
      if (!blob) return false;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fetch('/api/shot?t=' + encodeURIComponent(TOKEN), {
            method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob
          });
          if (r.status === 409) {
            let errD = {};
            try { errD = await r.json(); } catch (_) {}
            applyDesktopPhase(errD.phase || 'studio');
            return false;
          }
          if (r.ok) {
            let okD = {};
            try { okD = await r.json(); } catch (_) {}
            shotCount = Math.max(shotCount + 1, Number(okD.shot_count || 0));
            updateShotUI();
            showToast('📸 Đã chụp ' + shotCount + '/' + (LAYOUT_COUNTS[curLayout] || 4));
            return true;
          }
        } catch (_) {}
        if (attempt < 2) await new Promise(res => setTimeout(res, 450));
      }
      showToast('⚠️ Gửi ảnh thất bại, hãy thử bấm lại!');
      return false;
    } finally {
      shotBusy = false;
      shutterBtn.style.opacity = '1';
    }
  }

  shutterBtn.addEventListener('click', captureShot);

  autoBtn.addEventListener('click', async () => {
    if (autoBusy) {
      autoBusy = false;
      cdOverlay.classList.remove('show');
      autoBtn.classList.remove('pulsing');
      pushPhoneState({ countdown: 0 });
      showToast('Đã dừng chụp tự động');
      return;
    }
    autoBusy = true; autoBtn.classList.add('pulsing');
    const total = LAYOUT_COUNTS[curLayout] || 4;
    try {
      while (shotCount < total && autoBusy) {
        curPoseIdx = (curPoseIdx + 1) % POSES.length;
        poseBanner.textContent = POSES[curPoseIdx] + ' · chạm đổi';
        for (let c = curPace; c >= 1 && autoBusy; c--) {
          cdOverlay.textContent = String(c);
          cdOverlay.classList.add('show');
          pushPhoneState({ countdown: c, pose: POSES[curPoseIdx] });
          await new Promise(r => setTimeout(r, 950));
        }
        cdOverlay.classList.remove('show');
        pushPhoneState({ countdown: 0 });
        if (!autoBusy) break;
        await captureShot();
        await new Promise(r => setTimeout(r, 450));
      }
    } finally {
      autoBusy = false; autoBtn.classList.remove('pulsing');
    }
  });

  retryBtn.addEventListener('click', startCamera);

  setInterval(async () => {
    if (previewBusy || shotBusy || desktopPhase === 'studio' || desktopPhase === 'print' || !vid.videoWidth || !vid.videoHeight) return;
    previewBusy = true;
    try {
      const targetW = 300;
      const targetH = Math.max(160, Math.round(300 * (vid.videoHeight / vid.videoWidth)));
      pCanvas.width = targetW; pCanvas.height = targetH;
      pCtx.save();
      if (mirrored) { pCtx.translate(targetW, 0); pCtx.scale(-1, 1); }
      pCtx.drawImage(vid, 0, 0, targetW, targetH);
      pCtx.restore();
      const blob = await new Promise(res => pCanvas.toBlob(res, 'image/jpeg', 0.42));
      if (blob) {
        if (ws && ws.readyState === 1) {
          if (ws.bufferedAmount <= 48000) ws.send(blob);
        } else {
          await fetch('/api/preview?t=' + encodeURIComponent(TOKEN), {
            method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob
          });
        }
      }
    } catch (_) {}
    previewBusy = false;
  }, 140);

  setInterval(async () => {
    const nowMs = Date.now();
    if (wsOpen && (nowMs - lastHttpPollAt) < 1500) return;
    lastHttpPollAt = nowMs;
    try {
      const r = await fetch('/api/phone_poll?t=' + encodeURIComponent(TOKEN), { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      handleDesktopCmd(d);
    } catch (_) {}
  }, 240);

  updateShotUI();
  applyMirror();
  connectWs();
  startCamera();
})();
</script>
</body>
</html>`;

function withCors(resp) {
  const h = new Headers(resp.headers);
  h.set("Access-Control-Allow-Origin", "*");
  h.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  h.set("Access-Control-Allow-Headers", "Content-Type");
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

export class BoothRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.latestPreview = null;
    this.previewSeq = 0;
    this.shots = new Map();
    this.shotOrder = [];
    this.shotSeq = 0;
    this.latestShotId = "";
    this.phoneConnectedAt = 0;
    this.phoneUa = "";
    this.phoneSockets = new Set();
    this.desktopSockets = new Set();
    this.finalPrint = null;
    this.finalPrintSeq = 0;
    this.phoneState = {
      layout: "strip4",
      pace: 3,
      filter: "natural",
      pose: "",
      countdown: 0,
      go_studio_seq: 0,
      reset_seq: 0,
    };
    this.desktopCmd = {
      phase: "lobby",
      countdown: 0,
      pose: "",
      shot_index: 0,
      total_shots: 4,
      trigger_id: 0,
      round_id: 1,
      received_count: 0,
      final_seq: 0,
    };
  }

  broadcastJson(sockets, obj) {
    const txt = JSON.stringify(obj);
    for (const ws of sockets) {
      if (ws.readyState === 1) {
        try { ws.send(txt); } catch (_) {}
      }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const now = Date.now();

    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    if (request.method === "GET" && path === "/ws" && request.headers.get("Upgrade") === "websocket") {
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      server.accept();
      const role = url.searchParams.get("role") === "desktop" ? "desktop" : "phone";
      const set = role === "desktop" ? this.desktopSockets : this.phoneSockets;
      set.add(server);
      const cleanup = () => { set.delete(server); };
      server.addEventListener("close", cleanup);
      server.addEventListener("error", cleanup);

      if (role === "phone") {
        this.phoneConnectedAt = now;
        try { server.send(JSON.stringify({ type: "desktop_cmd", cmd: this.desktopCmd })); } catch (_) {}
        this.broadcastJson(this.desktopSockets, { type: "phone_connected", connected: true, phone_state: this.phoneState });
        server.addEventListener("message", (ev) => {
          const ts = Date.now();
          this.phoneConnectedAt = ts;
          if (typeof ev.data !== "string") {
            this.latestPreview = ev.data;
            this.previewSeq += 1;
            for (const dws of this.desktopSockets) {
              if (dws.readyState === 1) {
                try { dws.send(ev.data); } catch (_) {}
              }
            }
            return;
          }
          try {
            const msg = JSON.parse(ev.data);
            if (msg && msg.type === "phone_state" && msg.data) {
              const data = msg.data;
              const prevReset = Number(this.phoneState.reset_seq || 0);
              const nextReset = Number(data.reset_seq || 0);
              if ("reset_seq" in data && nextReset > 0 && nextReset !== prevReset) {
                this.shots.clear();
                this.shotOrder = [];
                this.latestShotId = "";
                this.desktopCmd.received_count = 0;
              }
              for (const k of ["layout", "pace", "filter", "pose", "countdown", "go_studio_seq", "reset_seq"]) {
                if (k in data) this.phoneState[k] = data[k];
              }
              this.broadcastJson(this.desktopSockets, { type: "phone_state", phone_state: this.phoneState });
            }
          } catch (_) {}
        });
      } else {
        const isConn = this.phoneSockets.size > 0 || (now - this.phoneConnectedAt) < 4500;
        try {
          server.send(JSON.stringify({
            type: "status",
            connected: isConn,
            phone_state: this.phoneState,
            shot_ids: this.shotOrder,
          }));
        } catch (_) {}
        server.addEventListener("message", (ev) => {
          if (typeof ev.data !== "string") return;
          try {
            const msg = JSON.parse(ev.data);
            if (msg && msg.type === "desktop_cmd" && msg.data) {
              const data = msg.data;
              if (data.clear_shots) {
                this.shots.clear();
                this.shotOrder = [];
                this.latestShotId = "";
                this.finalPrint = null;
              }
              for (const k of ["phase", "countdown", "pose", "shot_index", "total_shots", "trigger_id", "round_id", "received_count"]) {
                if (k in data) this.desktopCmd[k] = data[k];
              }
              this.broadcastJson(this.phoneSockets, { type: "desktop_cmd", cmd: this.desktopCmd });
            }
          } catch (_) {}
        });
      }
      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === "GET" && (path === "/" || path === "/index.html")) {
      this.phoneUa = (request.headers.get("User-Agent") || "").slice(0, 120);
      return withCors(new Response(PHONE_HTML, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      }));
    }

    if (request.method === "GET" && path === "/api/phone_poll") {
      this.phoneConnectedAt = now;
      return withCors(Response.json(this.desktopCmd, { headers: { "Cache-Control": "no-store" } }));
    }

    if (request.method === "POST" && path === "/api/phone_state") {
      this.phoneConnectedAt = now;
      let data = {};
      try { data = await request.json(); } catch (_) {}
      const prevReset = Number(this.phoneState.reset_seq || 0);
      const nextReset = Number(data.reset_seq || 0);
      if ("reset_seq" in data && nextReset > 0 && nextReset !== prevReset) {
        this.shots.clear();
        this.shotOrder = [];
        this.latestShotId = "";
        this.desktopCmd.received_count = 0;
      }
      for (const k of ["layout", "pace", "filter", "pose", "countdown", "go_studio_seq", "reset_seq"]) {
        if (k in data) this.phoneState[k] = data[k];
      }
      this.broadcastJson(this.desktopSockets, { type: "phone_state", phone_state: this.phoneState });
      return withCors(Response.json({ ok: true }));
    }

    if (request.method === "POST" && path === "/api/preview") {
      const buf = await request.arrayBuffer();
      if (buf.byteLength > 0 && buf.byteLength <= 512 * 1024) {
        this.latestPreview = buf;
        this.previewSeq += 1;
        this.phoneConnectedAt = now;
      }
      return withCors(Response.json({ ok: true }));
    }

    if (request.method === "POST" && path === "/api/shot") {
      if (this.desktopCmd.phase === "studio" || this.desktopCmd.phase === "print") {
        return withCors(Response.json({ ok: false, error: "phase_locked", phase: this.desktopCmd.phase }, { status: 409 }));
      }
      const buf = await request.arrayBuffer();
      if (buf.byteLength <= 0 || buf.byteLength > 8 * 1024 * 1024) {
        return withCors(Response.json({ ok: false, error: "bad_length" }, { status: 400 }));
      }
      this.phoneConnectedAt = now;
      this.shotSeq += 1;
      const sid = "s" + this.shotSeq + "_" + now;
      this.shots.set(sid, buf);
      this.shotOrder.push(sid);
      while (this.shotOrder.length > 12) {
        const old = this.shotOrder.shift();
        this.shots.delete(old);
      }
      this.latestShotId = sid;
      this.broadcastJson(this.desktopSockets, { type: "shot_ready", shot_id: sid, shot_count: this.shotOrder.length });
      return withCors(Response.json({ ok: true, shot_id: sid, shot_count: this.shotOrder.length }));
    }

    if (request.method === "GET" && path === "/api/desktop/status") {
      const connected = this.phoneSockets.size > 0 || (now - this.phoneConnectedAt) < 4500;
      return withCors(Response.json({
        ok: true,
        connected,
        phone_ua: this.phoneUa,
        preview_seq: this.previewSeq,
        shot_seq: this.shotSeq,
        latest_shot_id: this.latestShotId,
        shot_ids: this.shotOrder,
        phone_state: this.phoneState,
      }, { headers: { "Cache-Control": "no-store" } }));
    }

    if (request.method === "GET" && path === "/api/desktop/preview.jpg") {
      if (!this.latestPreview) return withCors(new Response(null, { status: 204 }));
      return withCors(new Response(this.latestPreview, {
        status: 200,
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
      }));
    }

    if (request.method === "GET" && path.startsWith("/api/desktop/shot/") && path.endsWith(".jpg")) {
      const sid = path.slice("/api/desktop/shot/".length, -".jpg".length);
      const buf = this.shots.get(sid);
      if (!buf) return withCors(Response.json({ ok: false }, { status: 404 }));
      return withCors(new Response(buf, {
        status: 200,
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
      }));
    }

    if (request.method === "POST" && path === "/api/desktop/cmd") {
      let data = {};
      try { data = await request.json(); } catch (_) {}
      if (data.clear_shots) {
        this.shots.clear();
        this.shotOrder = [];
        this.latestShotId = "";
        this.finalPrint = null;
      }
      for (const k of ["phase", "countdown", "pose", "shot_index", "total_shots", "trigger_id", "round_id", "received_count"]) {
        if (k in data) this.desktopCmd[k] = data[k];
      }
      this.broadcastJson(this.phoneSockets, { type: "desktop_cmd", cmd: this.desktopCmd });
      return withCors(Response.json({ ok: true }));
    }

    if (request.method === "POST" && path === "/api/desktop/final") {
      const buf = await request.arrayBuffer();
      if (buf.byteLength <= 0 || buf.byteLength > 12 * 1024 * 1024) {
        return withCors(Response.json({ ok: false, error: "bad_length" }, { status: 400 }));
      }
      this.finalPrint = buf;
      this.finalPrintSeq += 1;
      this.desktopCmd.final_seq = this.finalPrintSeq;
      this.broadcastJson(this.phoneSockets, { type: "final_ready", final_seq: this.finalPrintSeq });
      this.broadcastJson(this.phoneSockets, { type: "desktop_cmd", cmd: this.desktopCmd });
      return withCors(Response.json({ ok: true, final_seq: this.finalPrintSeq }));
    }

    if (request.method === "GET" && path === "/api/final.jpg") {
      if (!this.finalPrint) return withCors(new Response(null, { status: 204 }));
      return withCors(new Response(this.finalPrint, {
        status: 200,
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
      }));
    }

    if (request.method === "POST" && path === "/api/desktop/clear") {
      this.latestPreview = null;
      this.finalPrint = null;
      this.shots.clear();
      this.shotOrder = [];
      return withCors(Response.json({ ok: true }));
    }

    return withCors(Response.json({ ok: false, error: "not_found" }, { status: 404 }));
  }
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return withCors(Response.json({ ok: true, service: "chup-choet-relay" }));
    }
    const token = url.searchParams.get("t") || url.searchParams.get("token") || "";
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(token)) {
      return withCors(new Response("Forbidden: invalid token", { status: 403 }));
    }
    const stub = env.BOOTH_ROOM.getByName(token);
    return stub.fetch(request);
  },
};
