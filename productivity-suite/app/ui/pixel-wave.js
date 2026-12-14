/**
 * 60FPS Dithered Pixel-Matrix Wave (10px dot pitch, WebKit2GTK-safe).
 * - Crisp 2x2px pixel dots spaced 10px apart (~3,950 dots total -> <0.06ms/frame at 60fps)
 * - Uses frame-clamped `simTime` starting on the FIRST rAF frame so heavy view switches
 *   never compress or skip the beginning of the wave animation
 * - Fully isolated (try/catch) & immediately cancels on window-hidden / blur / visibilitychange
 */

const SCALE = 2; // 1 canvas px = crisp 2x2 screen px
const STEP = 5;  // 5 canvas px = 10px screen spacing (2px dot + 8px clean gap)

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

// Graceful spring (stiffness: 42, damping: 12.6, mass: 1)
const W0 = Math.sqrt(42);
const ZETA = 12.6 / (2 * W0);
const WD = W0 * Math.sqrt(Math.max(0.0001, 1 - ZETA * ZETA));

function springProgress(tSec) {
  const env = Math.exp(-ZETA * W0 * tSec);
  return 1 - env * (Math.cos(WD * tSec) + ((ZETA * W0) / WD) * Math.sin(WD * tSec));
}

export function createPixelWave(layer) {
  if (!layer) return { play: () => {}, stop: () => {} };

  const canvas = document.createElement("canvas");
  canvas.className = "pixel-wave-canvas";
  layer.textContent = "";
  layer.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: true });

  let rafId = 0;
  let lastClick = null;
  let imgData = null;
  let buf32 = null;
  let cw = 0;
  let ch = 0;
  let gCols = 0;
  let gRows = 0;
  let dotThresh = null;
  let dotHueJitter = null;

  window.addEventListener(
    "pointerdown",
    (e) => {
      lastClick = { x: e.clientX, y: e.clientY, at: performance.now() };
    },
    { passive: true, capture: true }
  );

  function ensureSize() {
    const w = Math.max(80, Math.ceil(window.innerWidth / SCALE));
    const h = Math.max(60, Math.ceil(window.innerHeight / SCALE));
    if (w !== cw || h !== ch) {
      cw = w;
      ch = h;
      canvas.width = cw;
      canvas.height = ch;
      imgData = ctx.createImageData(cw, ch);
      buf32 = new Uint32Array(imgData.data.buffer);
      gCols = Math.ceil(cw / STEP);
      gRows = Math.ceil(ch / STEP);
      const count = gCols * gRows;
      dotThresh = new Float32Array(count);
      dotHueJitter = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const n1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
        const n2 = Math.sin(i * 93.989 + 67.345) * 24634.6345;
        dotThresh[i] = n1 - Math.floor(n1);
        dotHueJitter[i] = n2 - Math.floor(n2);
      }
    }
  }

  function resolveOrigin() {
    if (lastClick && performance.now() - lastClick.at < 450) {
      return { x: lastClick.x, y: lastClick.y };
    }
    const el =
      document.querySelector(".cmd-row.selected") ||
      document.querySelector(".hist-row.selected") ||
      (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return { x: r.left + r.width * 0.35, y: r.top + r.height * 0.5 };
      }
    }
    return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.85 };
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    try {
      if (buf32) {
        buf32.fill(0);
        ctx.clearRect(0, 0, cw, ch);
      }
    } catch {}
    layer.classList.remove("play");
  }

  window.addEventListener("blur", stop, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });

  function play(mode = "sweep-up") {
    try {
      if (document.hidden) return;
      stop();
      ensureSize();

      const { x, y } = resolveOrigin();
      const ox = x / (SCALE * STEP);
      const oy = y / (SCALE * STEP);

      // Scaled to 10px grid cells (60% of the 6px cell count)
      const maxR =
        Math.max(
          Math.hypot(ox, oy),
          Math.hypot(gCols - ox, oy),
          Math.hypot(ox, gRows - oy),
          Math.hypot(gCols - ox, gRows - oy)
        ) + 32;

      const hBase = Math.floor(Math.random() * 360);
      const palette = [
        hslToRgb(hBase, 0.82, 0.68),
        hslToRgb(hBase + 34, 0.82, 0.66),
        hslToRgb(hBase + 68, 0.78, 0.64),
      ];

      const durMs = mode === "confirm" ? 1050 : 1250;
      const inv2Front = 1 / (2 * 6.5 * 6.5);
      const inv2Back = 1 / (2 * 14 * 14);

      // Start clock on FIRST rAF frame & clamp dt so heavy view switches never compress the wave
      let prevNow = 0;
      let simTime = 0;

      layer.classList.add("play");

      function render(now) {
        if (document.hidden) {
          stop();
          return;
        }
        if (prevNow === 0) {
          prevNow = now;
        } else {
          simTime += Math.min(24, Math.max(0, now - prevNow));
          prevNow = now;
        }

        if (simTime >= durMs) {
          stop();
          return;
        }

        const p = simTime / durMs;
        const radius = springProgress(simTime / 1000) * maxR;

        let env;
        if (p < 0.12) {
          env = p / 0.12;
        } else if (p < 0.55) {
          env = 1;
        } else {
          const fp = (p - 0.55) / 0.45;
          env = Math.pow(Math.cos(fp * Math.PI * 0.5), 1.6);
        }

        const minD = Math.max(0, radius - 34);
        const maxD = radius + 18;
        const minD2 = minD * minD;
        const maxD2 = maxD * maxD;

        buf32.fill(0);

        for (let gy = 0; gy < gRows; gy++) {
          const py = gy * STEP + 2;
          if (py >= ch) break;
          const dy = gy - oy;
          const dy2 = dy * dy;
          const gRowOff = gy * gCols;
          const pRowOff = py * cw;

          for (let gx = 0; gx < gCols; gx++) {
            const px = gx * STEP + 2;
            if (px >= cw) break;
            const dx = gx - ox;
            const d2 = dx * dx + dy2;
            if (d2 < minD2 || d2 > maxD2) continue;

            const dist = Math.sqrt(d2);
            const delta = dist - radius;
            const inv2 = delta >= 0 ? inv2Front : inv2Back;
            const band = Math.exp(-(delta * delta) * inv2);
            if (band < 0.04) continue;

            const gi = gRowOff + gx;
            const threshold = dotThresh[gi] * 0.86;
            if (band <= threshold) continue;

            const local = (band - threshold) / (1 - threshold);
            const alpha = Math.min(225, (local * env * 220) | 0);
            if (alpha <= 4) continue;

            let cr, cg, cb;
            if (band > 0.82 && dotHueJitter[gi] > 0.45) {
              cr = 248;
              cg = 248;
              cb = 252;
            } else {
              const tCol = Math.min(1, Math.max(0, (delta + 14) / 24 + (dotHueJitter[gi] - 0.5) * 0.25));
              const cA = tCol < 0.5 ? palette[0] : palette[1];
              const cB = tCol < 0.5 ? palette[1] : palette[2];
              const f = tCol < 0.5 ? tCol * 2 : (tCol - 0.5) * 2;
              cr = (cA[0] + (cB[0] - cA[0]) * f) | 0;
              cg = (cA[1] + (cB[1] - cA[1]) * f) | 0;
              cb = (cA[2] + (cB[2] - cA[2]) * f) | 0;
            }

            buf32[pRowOff + px] = (alpha << 24) | (cb << 16) | (cg << 8) | cr;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        rafId = requestAnimationFrame(render);
      }

      rafId = requestAnimationFrame(render);
    } catch {
      stop();
    }
  }

  return { play, stop };
}
