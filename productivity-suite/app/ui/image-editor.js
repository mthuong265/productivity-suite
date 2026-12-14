/**
 * Lightweight zero-dependency Clipboard Image Editor (Crop + Annotate).
 * Tools: Crop, Arrow, Rect, Blur/Mosaic, Text — renders at full native resolution on export.
 */

import { attachInlineTelex } from "./telex.js";

const COLORS = ["#ef4444", "#f59e0b", "#22c55e", "#ffffff"];

export function createImageEditor({ invoke, setStatus, setKeepOpen, getImeMode, onSaved }) {
  const overlay = document.getElementById("img-editor-overlay");
  const stage = document.getElementById("img-editor-stage");
  const canvas = document.getElementById("img-editor-canvas");
  const ctx = canvas.getContext("2d");
  const toolBtns = overlay.querySelectorAll("[data-tool]");
  const colorWrap = document.getElementById("img-editor-colors");
  const applyCropBtn = document.getElementById("img-ed-apply-crop");
  const undoBtn = document.getElementById("img-ed-undo");
  const cancelBtn = document.getElementById("img-ed-cancel");
  const copyBtn = document.getElementById("img-ed-copy");

  let isOpen = false;
  let sourceCanvas = null; // Current working full-res image bitmap (updated on Crop)
  let cropHistory = [];    // Stack of previous sourceCanvases + annotations for Undo across crops
  let annotations = [];    // Vector/blur ops in full-res sourceCanvas coordinates
  let tool = "crop";
  let color = COLORS[0];
  let displayScale = 1;    // CSS canvas px / sourceCanvas px

  let dragging = false;
  let startPt = null;
  let curPt = null;
  let pendingCrop = null;  // { x, y, w, h } in sourceCanvas coords
  let textInputEl = null;

  // Build 4 minimal color dots
  colorWrap.innerHTML = "";
  COLORS.forEach((c) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "img-ed-color-dot" + (c === color ? " active" : "");
    dot.style.background = c;
    dot.title = c;
    dot.addEventListener("click", () => {
      color = c;
      colorWrap.querySelectorAll(".img-ed-color-dot").forEach((d) =>
        d.classList.toggle("active", d === dot)
      );
    });
    colorWrap.appendChild(dot);
  });

  function setTool(nextTool) {
    tool = nextTool;
    pendingCrop = null;
    removeTextInput();
    applyCropBtn.classList.add("hidden");
    toolBtns.forEach((b) => b.classList.toggle("active", b.dataset.tool === tool));
    canvas.style.cursor = tool === "text" ? "text" : "crosshair";
    redraw();
  }

  toolBtns.forEach((btn) => {
    btn.addEventListener("click", () => setTool(btn.dataset.tool));
  });

  function removeTextInput() {
    if (textInputEl) {
      textInputEl.remove();
      textInputEl = null;
    }
  }

  function fitCanvas() {
    if (!sourceCanvas) return;
    const rect = stage.getBoundingClientRect();
    const maxW = Math.max(200, rect.width - 20);
    const maxH = Math.max(140, rect.height - 20);
    displayScale = Math.min(1, maxW / sourceCanvas.width, maxH / sourceCanvas.height);
    const dw = Math.max(1, Math.round(sourceCanvas.width * displayScale));
    const dh = Math.max(1, Math.round(sourceCanvas.height * displayScale));
    canvas.width = dw;
    canvas.height = dh;
    canvas.style.width = `${dw}px`;
    canvas.style.height = `${dh}px`;
  }

  function toSourcePoint(event) {
    const r = canvas.getBoundingClientRect();
    const cx = Math.max(0, Math.min(r.width, event.clientX - r.left));
    const cy = Math.max(0, Math.min(r.height, event.clientY - r.top));
    return {
      x: cx / displayScale,
      y: cy / displayScale,
    };
  }

  function drawAnnotation(targetCtx, op, scale, baseImg) {
    const lw = Math.max(2, Math.round(3 * scale * (baseImg.width / 800 + 0.6)));
    targetCtx.save();

    if (op.type === "blur") {
      const rx = Math.round(Math.min(op.x1, op.x2));
      const ry = Math.round(Math.min(op.y1, op.y2));
      const rw = Math.max(1, Math.round(Math.abs(op.x2 - op.x1)));
      const rh = Math.max(1, Math.round(Math.abs(op.y2 - op.y1)));
      if (rw > 2 && rh > 2) {
        // Crisp 10px block pixelation (irreversible & instant)
        const block = Math.max(6, Math.round(Math.min(baseImg.width, baseImg.height) / 48));
        const sw = Math.max(1, Math.ceil(rw / block));
        const sh = Math.max(1, Math.ceil(rh / block));
        const tmp = document.createElement("canvas");
        tmp.width = sw;
        tmp.height = sh;
        const tctx = tmp.getContext("2d");
        tctx.imageSmoothingEnabled = true;
        tctx.drawImage(baseImg, rx, ry, rw, rh, 0, 0, sw, sh);
        targetCtx.imageSmoothingEnabled = false;
        targetCtx.drawImage(
          tmp,
          0,
          0,
          sw,
          sh,
          rx * scale,
          ry * scale,
          rw * scale,
          rh * scale
        );
      }
    } else if (op.type === "rect") {
      const rx = Math.min(op.x1, op.x2) * scale;
      const ry = Math.min(op.y1, op.y2) * scale;
      const rw = Math.abs(op.x2 - op.x1) * scale;
      const rh = Math.abs(op.y2 - op.y1) * scale;
      targetCtx.strokeStyle = op.color;
      targetCtx.lineWidth = lw;
      targetCtx.lineJoin = "round";
      targetCtx.strokeRect(rx, ry, rw, rh);
    } else if (op.type === "arrow") {
      const x1 = op.x1 * scale;
      const y1 = op.y1 * scale;
      const x2 = op.x2 * scale;
      const y2 = op.y2 * scale;
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(10, lw * 4.2);

      targetCtx.strokeStyle = op.color;
      targetCtx.fillStyle = op.color;
      targetCtx.lineWidth = lw;
      targetCtx.lineCap = "round";
      targetCtx.beginPath();
      targetCtx.moveTo(x1, y1);
      targetCtx.lineTo(x2 - headLen * 0.65 * Math.cos(angle), y2 - headLen * 0.65 * Math.sin(angle));
      targetCtx.stroke();

      targetCtx.beginPath();
      targetCtx.moveTo(x2, y2);
      targetCtx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      targetCtx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      targetCtx.closePath();
      targetCtx.fill();
    } else if (op.type === "text" && op.text) {
      const fontSize = Math.max(14, Math.round(22 * scale * (baseImg.width / 900 + 0.55)));
      targetCtx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      targetCtx.textBaseline = "top";
      targetCtx.lineWidth = Math.max(3, Math.round(fontSize * 0.16));
      targetCtx.strokeStyle = "rgba(0, 0, 0, 0.72)";
      targetCtx.strokeText(op.text, op.x * scale, op.y * scale);
      targetCtx.fillStyle = op.color;
      targetCtx.fillText(op.text, op.x * scale, op.y * scale);
    }

    targetCtx.restore();
  }

  function redraw() {
    if (!sourceCanvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);

    for (const op of annotations) {
      drawAnnotation(ctx, op, displayScale, sourceCanvas);
    }

    // Live drag preview
    if (dragging && startPt && curPt) {
      if (tool === "crop") {
        drawCropOverlay({
          x: Math.min(startPt.x, curPt.x),
          y: Math.min(startPt.y, curPt.y),
          w: Math.abs(curPt.x - startPt.x),
          h: Math.abs(curPt.y - startPt.y),
        });
      } else if (tool === "arrow" || tool === "rect" || tool === "blur") {
        drawAnnotation(
          ctx,
          { type: tool, x1: startPt.x, y1: startPt.y, x2: curPt.x, y2: curPt.y, color },
          displayScale,
          sourceCanvas
        );
      }
    } else if (pendingCrop) {
      drawCropOverlay(pendingCrop);
    }

    undoBtn.disabled = annotations.length === 0 && cropHistory.length === 0;
  }

  function drawCropOverlay(rect) {
    const x = rect.x * displayScale;
    const y = rect.y * displayScale;
    const w = rect.w * displayScale;
    const h = rect.h * displayScale;
    if (w < 2 || h < 2) return;

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
    // Darken outside crop box using even-odd fill rule
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.rect(x, y, w, h);
    ctx.fill("evenodd");

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    // Subtle rule-of-thirds guides
    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + w / 3, y);
    ctx.lineTo(x + w / 3, y + h);
    ctx.moveTo(x + (2 * w) / 3, y);
    ctx.lineTo(x + (2 * w) / 3, y + h);
    ctx.moveTo(x, y + h / 3);
    ctx.lineTo(x + w, y + h / 3);
    ctx.moveTo(x, y + (2 * h) / 3);
    ctx.lineTo(x + w, y + (2 * h) / 3);
    ctx.stroke();
    ctx.restore();
  }

  function applyPendingCrop() {
    if (!pendingCrop || !sourceCanvas) return;
    const sx = Math.max(0, Math.round(pendingCrop.x));
    const sy = Math.max(0, Math.round(pendingCrop.y));
    const sw = Math.min(sourceCanvas.width - sx, Math.round(pendingCrop.w));
    const sh = Math.min(sourceCanvas.height - sy, Math.round(pendingCrop.h));
    if (sw < 8 || sh < 8) {
      pendingCrop = null;
      applyCropBtn.classList.add("hidden");
      redraw();
      return;
    }

    // Bake current annotations before cropping so undo restores both bitmap & annotations
    const baked = renderFullResCanvas();
    cropHistory.push({ canvas: sourceCanvas, annotations: [...annotations] });

    const cropped = document.createElement("canvas");
    cropped.width = sw;
    cropped.height = sh;
    cropped.getContext("2d").drawImage(baked, sx, sy, sw, sh, 0, 0, sw, sh);

    sourceCanvas = cropped;
    annotations = [];
    pendingCrop = null;
    applyCropBtn.classList.add("hidden");
    fitCanvas();
    redraw();
  }

  function renderFullResCanvas() {
    const out = document.createElement("canvas");
    out.width = sourceCanvas.width;
    out.height = sourceCanvas.height;
    const octx = out.getContext("2d");
    octx.drawImage(sourceCanvas, 0, 0);
    for (const op of annotations) {
      drawAnnotation(octx, op, 1, sourceCanvas);
    }
    return out;
  }

  function undo() {
    removeTextInput();
    if (pendingCrop) {
      pendingCrop = null;
      applyCropBtn.classList.add("hidden");
      redraw();
      return;
    }
    if (annotations.length > 0) {
      annotations.pop();
      redraw();
      return;
    }
    if (cropHistory.length > 0) {
      const prev = cropHistory.pop();
      sourceCanvas = prev.canvas;
      annotations = prev.annotations;
      fitCanvas();
      redraw();
    }
  }

  function spawnTextInput(srcPt, clientX, clientY) {
    removeTextInput();
    const stageRect = stage.getBoundingClientRect();
    const inp = document.createElement("input");
    inp.type = "text";
    inp.className = "img-ed-text-input";
    inp.placeholder = "Type label + Enter";
    inp.style.left = `${Math.max(8, Math.min(stageRect.width - 170, clientX - stageRect.left))}px`;
    inp.style.top = `${Math.max(8, Math.min(stageRect.height - 34, clientY - stageRect.top - 12))}px`;
    inp.style.color = color;

    let committed = false;
    const commit = () => {
      if (committed) return;
      committed = true;
      const val = inp.value.trim();
      removeTextInput();
      if (val) {
        annotations.push({ type: "text", x: srcPt.x, y: srcPt.y, text: val, color });
        redraw();
      }
    };

    inp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        committed = true;
        removeTextInput();
      }
    });
    inp.addEventListener("blur", commit);

    if (getImeMode) attachInlineTelex(inp, getImeMode);
    stage.appendChild(inp);
    textInputEl = inp;
    requestAnimationFrame(() => inp.focus());
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!isOpen || !sourceCanvas) return;
    const pt = toSourcePoint(e);
    if (tool === "text") {
      e.preventDefault();
      spawnTextInput(pt, e.clientX, e.clientY);
      return;
    }
    removeTextInput();
    dragging = true;
    startPt = pt;
    curPt = pt;
    pendingCrop = null;
    applyCropBtn.classList.add("hidden");
    canvas.setPointerCapture(e.pointerId);
    redraw();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    curPt = toSourcePoint(e);
    redraw();
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!dragging) return;
    dragging = false;
    curPt = toSourcePoint(e);
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}

    const dx = Math.abs(curPt.x - startPt.x);
    const dy = Math.abs(curPt.y - startPt.y);
    if (dx > 4 || dy > 4) {
      if (tool === "crop") {
        pendingCrop = {
          x: Math.min(startPt.x, curPt.x),
          y: Math.min(startPt.y, curPt.y),
          w: dx,
          h: dy,
        };
        applyCropBtn.classList.remove("hidden");
      } else if (tool === "arrow" || tool === "rect" || tool === "blur") {
        annotations.push({
          type: tool,
          x1: startPt.x,
          y1: startPt.y,
          x2: curPt.x,
          y2: curPt.y,
          color,
        });
      }
    }
    startPt = null;
    curPt = null;
    redraw();
  });

  applyCropBtn.addEventListener("click", applyPendingCrop);
  undoBtn.addEventListener("click", undo);
  cancelBtn.addEventListener("click", () => close());

  copyBtn.addEventListener("click", async () => {
    if (!sourceCanvas) return;
    if (pendingCrop) applyPendingCrop();
    copyBtn.disabled = true;
    copyBtn.textContent = "Copying...";
    try {
      const finalCanvas = renderFullResCanvas();
      const dataUrl = finalCanvas.toDataURL("image/png");
      const msg = await invoke("copy_edited_image_data_url", {
        dataUrl,
        width: finalCanvas.width,
        height: finalCanvas.height,
      });
      setStatus("done", msg);
      close();
      if (onSaved) await onSaved();
    } catch (err) {
      setStatus("error", String(err));
    } finally {
      copyBtn.disabled = false;
      copyBtn.textContent = "Copy PNG";
    }
  });

  function close() {
    if (!isOpen) return false;
    isOpen = false;
    dragging = false;
    pendingCrop = null;
    removeTextInput();
    overlay.classList.add("hidden");
    setKeepOpen(false);
    return true;
  }

  return {
    open(imageDataUrl) {
      if (!imageDataUrl) return;
      const img = new Image();
      img.onload = () => {
        const base = document.createElement("canvas");
        base.width = img.naturalWidth;
        base.height = img.naturalHeight;
        base.getContext("2d").drawImage(img, 0, 0);

        sourceCanvas = base;
        cropHistory = [];
        annotations = [];
        pendingCrop = null;
        isOpen = true;
        overlay.classList.remove("hidden");
        setKeepOpen(true);
        setTool("crop");
        requestAnimationFrame(() => {
          fitCanvas();
          redraw();
        });
      };
      img.src = imageDataUrl;
    },
    close,
    isOpen: () => isOpen,
    handleKeydown(event) {
      if (!isOpen) return false;
      if (textInputEl) return true;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undo();
        return true;
      }
      if (event.key === "Enter" && pendingCrop) {
        event.preventDefault();
        applyPendingCrop();
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return true;
      }
      return false;
    },
  };
}
