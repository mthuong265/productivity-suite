/**
 * Fullscreen Clipboard Image Editor (Crop + Annotate + Select/Drag/Resize).
 * Tools: Move/Select, Crop, Arrow, Rect, Blur/Mosaic, Text — renders at full native resolution on export.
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
  const deleteObjBtn = document.getElementById("img-ed-delete-obj");
  const sizeDecBtn = document.getElementById("img-ed-size-dec");
  const sizeIncBtn = document.getElementById("img-ed-size-inc");
  const sizeValEl = document.getElementById("img-ed-size-val");
  const undoBtn = document.getElementById("img-ed-undo");
  const cancelBtn = document.getElementById("img-ed-cancel");
  const saveBtn = document.getElementById("img-ed-save");
  const copyBtn = document.getElementById("img-ed-copy");

  let isOpen = false;
  let sourceCanvas = null; // Current working full-res image bitmap (updated on Crop)
  let undoStack = [];      // Unified snapshots: { canvas, annotations }
  let annotations = [];    // Vector/blur ops in full-res sourceCanvas coordinates
  let tool = "crop";
  let color = COLORS[0];
  let textSize = 28;
  let displayScale = 1;    // CSS canvas px / sourceCanvas px

  let selectedIdx = -1;
  let dragMode = null;     // null | "draw" | "crop" | "move" | "handle"
  let activeHandle = null; // "p1" | "p2" | "nw" | "ne" | "sw" | "se"
  let startPt = null;
  let curPt = null;
  let dragOrigOp = null;
  let dragMoved = false;
  let pendingCrop = null;  // { x, y, w, h } in sourceCanvas coords
  let textInputEl = null;

  function cloneAnnotations(list) {
    return list.map((op) => ({ ...op }));
  }

  function pushUndoSnapshot() {
    undoStack.push({
      canvas: sourceCanvas,
      annotations: cloneAnnotations(annotations),
    });
  }

  function syncSelectionUi() {
    const hasSel = selectedIdx >= 0 && selectedIdx < annotations.length;
    if (deleteObjBtn) {
      deleteObjBtn.classList.toggle("hidden", !hasSel);
    }
    if (hasSel && annotations[selectedIdx]?.type === "text") {
      textSize = annotations[selectedIdx].fontSize || 28;
    }
    if (sizeValEl) {
      sizeValEl.textContent = String(textSize);
    }
    undoBtn.disabled = undoStack.length === 0 && !pendingCrop;
  }

  function applyTextSize(nextSize) {
    textSize = Math.max(12, Math.min(120, Math.round(nextSize)));
    if (sizeValEl) sizeValEl.textContent = String(textSize);
    if (textInputEl) {
      textInputEl.style.fontSize = `${Math.max(13, Math.round(textSize * 0.55))}px`;
    }
    if (selectedIdx >= 0 && annotations[selectedIdx]?.type === "text") {
      if (annotations[selectedIdx].fontSize !== textSize) {
        pushUndoSnapshot();
        annotations[selectedIdx].fontSize = textSize;
        redraw();
      }
    }
  }

  if (sizeDecBtn) sizeDecBtn.addEventListener("click", () => applyTextSize(textSize - 4));
  if (sizeIncBtn) sizeIncBtn.addEventListener("click", () => applyTextSize(textSize + 4));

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
      if (selectedIdx >= 0 && annotations[selectedIdx] && "color" in annotations[selectedIdx]) {
        if (annotations[selectedIdx].color !== c) {
          pushUndoSnapshot();
          annotations[selectedIdx].color = c;
          redraw();
        }
      }
    });
    colorWrap.appendChild(dot);
  });

  function setTool(nextTool) {
    tool = nextTool;
    pendingCrop = null;
    removeTextInput();
    applyCropBtn.classList.add("hidden");
    toolBtns.forEach((b) => b.classList.toggle("active", b.dataset.tool === tool));
    updateCursor(null);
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
    const maxW = Math.max(200, rect.width - 28);
    const maxH = Math.max(140, rect.height - 28);
    displayScale = Math.min(2, maxW / sourceCanvas.width, maxH / sourceCanvas.height);
    const dw = Math.max(1, Math.round(sourceCanvas.width * displayScale));
    const dh = Math.max(1, Math.round(sourceCanvas.height * displayScale));
    canvas.width = dw;
    canvas.height = dh;
    canvas.style.width = `${dw}px`;
    canvas.style.height = `${dh}px`;
  }

  const stageResizeObserver = new ResizeObserver(() => {
    if (isOpen && sourceCanvas) {
      fitCanvas();
      redraw();
    }
  });
  stageResizeObserver.observe(stage);

  function toSourcePoint(event) {
    const r = canvas.getBoundingClientRect();
    const cx = Math.max(0, Math.min(r.width, event.clientX - r.left));
    const cy = Math.max(0, Math.min(r.height, event.clientY - r.top));
    return {
      x: cx / displayScale,
      y: cy / displayScale,
    };
  }

  function getTextFontSize(baseImg, scale = 1, customSize = null) {
    const baseSize = customSize || textSize || 28;
    return Math.max(10, Math.round(baseSize * scale * Math.max(0.75, baseImg.width / 1000)));
  }

  function getTextBounds(op, baseImg) {
    const fontSize = getTextFontSize(baseImg, 1, op.fontSize);
    ctx.save();
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    const w = Math.max(24, ctx.measureText(op.text || "").width);
    ctx.restore();
    return { x: op.x, y: op.y, w, h: fontSize * 1.15 };
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function getHandles(op) {
    if (!op) return [];
    if (op.type === "text" && op.text && sourceCanvas) {
      const b = getTextBounds(op, sourceCanvas);
      return [{ id: "se", x: b.x + b.w + 4 / displayScale, y: b.y + b.h + 4 / displayScale }];
    }
    if (op.type === "arrow") {
      return [
        { id: "p1", x: op.x1, y: op.y1 },
        { id: "p2", x: op.x2, y: op.y2 },
      ];
    }
    if (op.type === "rect" || op.type === "blur") {
      const minX = Math.min(op.x1, op.x2);
      const maxX = Math.max(op.x1, op.x2);
      const minY = Math.min(op.y1, op.y2);
      const maxY = Math.max(op.y1, op.y2);
      return [
        { id: "nw", x: minX, y: minY },
        { id: "ne", x: maxX, y: minY },
        { id: "sw", x: minX, y: maxY },
        { id: "se", x: maxX, y: maxY },
      ];
    }
    return [];
  }

  function hitTestHandle(pt, op) {
    const tol = Math.max(9, 11 / displayScale);
    for (const h of getHandles(op)) {
      if (Math.hypot(pt.x - h.x, pt.y - h.y) <= tol) {
        return h.id;
      }
    }
    return null;
  }

  function hitTestAnnotations(pt, allowInterior) {
    const tol = Math.max(8, 10 / displayScale);
    for (let i = annotations.length - 1; i >= 0; i--) {
      const op = annotations[i];
      if (op.type === "text" && op.text) {
        const b = getTextBounds(op, sourceCanvas);
        const pad = 6 / displayScale;
        if (
          pt.x >= b.x - pad &&
          pt.x <= b.x + b.w + pad &&
          pt.y >= b.y - pad &&
          pt.y <= b.y + b.h + pad
        ) {
          return i;
        }
      } else if (op.type === "arrow") {
        if (distToSegment(pt.x, pt.y, op.x1, op.y1, op.x2, op.y2) <= tol) {
          return i;
        }
      } else if (op.type === "rect" || op.type === "blur") {
        const minX = Math.min(op.x1, op.x2);
        const maxX = Math.max(op.x1, op.x2);
        const minY = Math.min(op.y1, op.y2);
        const maxY = Math.max(op.y1, op.y2);
        const inside =
          pt.x >= minX - tol &&
          pt.x <= maxX + tol &&
          pt.y >= minY - tol &&
          pt.y <= maxY + tol;
        if (!inside) continue;
        if (allowInterior) return i;
        const nearEdge =
          Math.abs(pt.x - minX) <= tol ||
          Math.abs(pt.x - maxX) <= tol ||
          Math.abs(pt.y - minY) <= tol ||
          Math.abs(pt.y - maxY) <= tol;
        if (nearEdge) return i;
      }
    }
    return -1;
  }

  function updateCursor(pt) {
    if (dragMode === "move") {
      canvas.style.cursor = "grabbing";
      return;
    }
    if (dragMode === "handle") {
      canvas.style.cursor = "pointer";
      return;
    }
    if (pt && tool !== "crop" && sourceCanvas) {
      if (selectedIdx >= 0 && annotations[selectedIdx] && hitTestHandle(pt, annotations[selectedIdx])) {
        canvas.style.cursor = "pointer";
        return;
      }
      if (hitTestAnnotations(pt, tool === "select") >= 0) {
        canvas.style.cursor = "grab";
        return;
      }
    }
    if (tool === "text") canvas.style.cursor = "text";
    else if (tool === "select") canvas.style.cursor = "default";
    else canvas.style.cursor = "crosshair";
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
      const fontSize = getTextFontSize(baseImg, scale, op.fontSize);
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

  function drawSelectionOverlay(op) {
    if (!op) return;
    ctx.save();
    ctx.strokeStyle = "#6ee7b7";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);

    if (op.type === "text" && op.text) {
      const b = getTextBounds(op, sourceCanvas);
      ctx.strokeRect(
        b.x * displayScale - 4,
        b.y * displayScale - 4,
        b.w * displayScale + 8,
        b.h * displayScale + 8
      );
    } else if (op.type === "rect" || op.type === "blur") {
      const x = Math.min(op.x1, op.x2) * displayScale;
      const y = Math.min(op.y1, op.y2) * displayScale;
      const w = Math.abs(op.x2 - op.x1) * displayScale;
      const h = Math.abs(op.y2 - op.y1) * displayScale;
      ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
    } else if (op.type === "arrow") {
      ctx.beginPath();
      ctx.moveTo(op.x1 * displayScale, op.y1 * displayScale);
      ctx.lineTo(op.x2 * displayScale, op.y2 * displayScale);
      ctx.stroke();
    }

    ctx.setLineDash([]);
    for (const h of getHandles(op)) {
      ctx.beginPath();
      ctx.arc(h.x * displayScale, h.y * displayScale, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#10b981";
      ctx.stroke();
    }
    ctx.restore();
  }

  function redraw() {
    if (!sourceCanvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);

    for (const op of annotations) {
      drawAnnotation(ctx, op, displayScale, sourceCanvas);
    }

    if (dragMode === "crop" && startPt && curPt) {
      drawCropOverlay({
        x: Math.min(startPt.x, curPt.x),
        y: Math.min(startPt.y, curPt.y),
        w: Math.abs(curPt.x - startPt.x),
        h: Math.abs(curPt.y - startPt.y),
      });
    } else if (dragMode === "draw" && startPt && curPt) {
      drawAnnotation(
        ctx,
        { type: tool, x1: startPt.x, y1: startPt.y, x2: curPt.x, y2: curPt.y, color },
        displayScale,
        sourceCanvas
      );
    } else if (pendingCrop) {
      drawCropOverlay(pendingCrop);
    }

    if (selectedIdx >= 0 && annotations[selectedIdx] && dragMode !== "draw" && dragMode !== "crop") {
      drawSelectionOverlay(annotations[selectedIdx]);
    }

    syncSelectionUi();
  }

  function drawCropOverlay(rect) {
    const x = rect.x * displayScale;
    const y = rect.y * displayScale;
    const w = rect.w * displayScale;
    const h = rect.h * displayScale;
    if (w < 2 || h < 2) return;

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.rect(x, y, w, h);
    ctx.fill("evenodd");

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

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

    const baked = renderFullResCanvas();
    pushUndoSnapshot();

    const cropped = document.createElement("canvas");
    cropped.width = sw;
    cropped.height = sh;
    cropped.getContext("2d").drawImage(baked, sx, sy, sw, sh, 0, 0, sw, sh);

    sourceCanvas = cropped;
    annotations = [];
    selectedIdx = -1;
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

  function deleteSelected() {
    if (selectedIdx < 0 || selectedIdx >= annotations.length) return false;
    pushUndoSnapshot();
    annotations.splice(selectedIdx, 1);
    selectedIdx = -1;
    redraw();
    return true;
  }

  function undo() {
    removeTextInput();
    if (pendingCrop) {
      pendingCrop = null;
      applyCropBtn.classList.add("hidden");
      redraw();
      return;
    }
    if (undoStack.length > 0) {
      const prev = undoStack.pop();
      const sizeChanged = prev.canvas !== sourceCanvas;
      sourceCanvas = prev.canvas;
      annotations = prev.annotations;
      selectedIdx = -1;
      if (sizeChanged) fitCanvas();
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
        pushUndoSnapshot();
        annotations.push({ type: "text", x: srcPt.x, y: srcPt.y, text: val, color, fontSize: textSize });
        selectedIdx = annotations.length - 1;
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

    if (tool !== "crop") {
      if (selectedIdx >= 0 && annotations[selectedIdx]) {
        const handleId = hitTestHandle(pt, annotations[selectedIdx]);
        if (handleId) {
          removeTextInput();
          dragMode = "handle";
          activeHandle = handleId;
          startPt = pt;
          dragOrigOp = { ...annotations[selectedIdx] };
          dragMoved = false;
          canvas.setPointerCapture(e.pointerId);
          updateCursor(pt);
          redraw();
          return;
        }
      }

      const hitIdx = hitTestAnnotations(pt, tool === "select");
      if (hitIdx >= 0) {
        removeTextInput();
        selectedIdx = hitIdx;
        dragMode = "move";
        startPt = pt;
        dragOrigOp = { ...annotations[hitIdx] };
        dragMoved = false;
        canvas.setPointerCapture(e.pointerId);
        updateCursor(pt);
        redraw();
        return;
      }

      if (tool === "select") {
        selectedIdx = -1;
        removeTextInput();
        redraw();
        return;
      }
    }

    if (tool === "text") {
      e.preventDefault();
      selectedIdx = -1;
      spawnTextInput(pt, e.clientX, e.clientY);
      redraw();
      return;
    }

    removeTextInput();
    selectedIdx = -1;
    dragMode = tool === "crop" ? "crop" : "draw";
    startPt = pt;
    curPt = pt;
    pendingCrop = null;
    applyCropBtn.classList.add("hidden");
    canvas.setPointerCapture(e.pointerId);
    redraw();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!isOpen || !sourceCanvas) return;
    const pt = toSourcePoint(e);

    if (!dragMode) {
      updateCursor(pt);
      return;
    }

    if (dragMode === "move" && selectedIdx >= 0 && dragOrigOp) {
      const dx = pt.x - startPt.x;
      const dy = pt.y - startPt.y;
      if (!dragMoved && (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5)) {
        pushUndoSnapshot();
        dragMoved = true;
      }
      const op = annotations[selectedIdx];
      if (op.type === "text") {
        op.x = Math.max(0, Math.min(sourceCanvas.width - 10, dragOrigOp.x + dx));
        op.y = Math.max(0, Math.min(sourceCanvas.height - 10, dragOrigOp.y + dy));
      } else {
        op.x1 = dragOrigOp.x1 + dx;
        op.y1 = dragOrigOp.y1 + dy;
        op.x2 = dragOrigOp.x2 + dx;
        op.y2 = dragOrigOp.y2 + dy;
      }
      redraw();
      return;
    }

    if (dragMode === "handle" && selectedIdx >= 0 && dragOrigOp) {
      if (!dragMoved && (Math.abs(pt.x - startPt.x) > 1.5 || Math.abs(pt.y - startPt.y) > 1.5)) {
        pushUndoSnapshot();
        dragMoved = true;
      }
      const op = annotations[selectedIdx];
      if (op.type === "text") {
        const origSize = dragOrigOp.fontSize || 28;
        const dy = pt.y - startPt.y;
        op.fontSize = Math.max(12, Math.min(120, Math.round(origSize + dy * 0.45)));
      } else if (op.type === "arrow") {
        if (activeHandle === "p1") {
          op.x1 = pt.x;
          op.y1 = pt.y;
        } else {
          op.x2 = pt.x;
          op.y2 = pt.y;
        }
      } else if (op.type === "rect" || op.type === "blur") {
        const minX = Math.min(dragOrigOp.x1, dragOrigOp.x2);
        const maxX = Math.max(dragOrigOp.x1, dragOrigOp.x2);
        const minY = Math.min(dragOrigOp.y1, dragOrigOp.y2);
        const maxY = Math.max(dragOrigOp.y1, dragOrigOp.y2);
        if (activeHandle === "nw") {
          op.x1 = pt.x; op.y1 = pt.y; op.x2 = maxX; op.y2 = maxY;
        } else if (activeHandle === "ne") {
          op.x1 = minX; op.y1 = pt.y; op.x2 = pt.x; op.y2 = maxY;
        } else if (activeHandle === "sw") {
          op.x1 = pt.x; op.y1 = minY; op.x2 = maxX; op.y2 = pt.y;
        } else if (activeHandle === "se") {
          op.x1 = minX; op.y1 = minY; op.x2 = pt.x; op.y2 = pt.y;
        }
      }
      redraw();
      return;
    }

    curPt = pt;
    redraw();
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!dragMode) return;
    const mode = dragMode;
    dragMode = null;
    activeHandle = null;
    dragOrigOp = null;
    dragMoved = false;
    curPt = toSourcePoint(e);
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}

    if (mode === "crop" || mode === "draw") {
      const dx = Math.abs(curPt.x - startPt.x);
      const dy = Math.abs(curPt.y - startPt.y);
      if (dx > 4 || dy > 4) {
        if (mode === "crop") {
          pendingCrop = {
            x: Math.min(startPt.x, curPt.x),
            y: Math.min(startPt.y, curPt.y),
            w: dx,
            h: dy,
          };
          applyCropBtn.classList.remove("hidden");
        } else {
          pushUndoSnapshot();
          annotations.push({
            type: tool,
            x1: startPt.x,
            y1: startPt.y,
            x2: curPt.x,
            y2: curPt.y,
            color,
          });
          selectedIdx = annotations.length - 1;
        }
      }
    }

    startPt = null;
    curPt = null;
    updateCursor(null);
    redraw();
  });

  applyCropBtn.addEventListener("click", applyPendingCrop);
  if (deleteObjBtn) deleteObjBtn.addEventListener("click", deleteSelected);
  undoBtn.addEventListener("click", undo);
  cancelBtn.addEventListener("click", () => close());

  async function saveToFile() {
    if (!sourceCanvas || !saveBtn) return;
    if (pendingCrop) applyPendingCrop();
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";
    try {
      const finalCanvas = renderFullResCanvas();
      const dataUrl = finalCanvas.toDataURL("image/png");
      const msg = await invoke("save_edited_image_data_url", { dataUrl });
      setStatus("done", msg);
    } catch (err) {
      const msg = String(err);
      setStatus(msg.includes("cancelled") ? "default" : "error", msg);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save PNG";
    }
  }

  if (saveBtn) saveBtn.addEventListener("click", saveToFile);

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
    dragMode = null;
    activeHandle = null;
    dragOrigOp = null;
    selectedIdx = -1;
    pendingCrop = null;
    removeTextInput();
    overlay.classList.add("hidden");
    syncSelectionUi();
    invoke("set_image_editor_fullscreen", { enabled: false }).catch(() => {});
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
        undoStack = [];
        annotations = [];
        selectedIdx = -1;
        pendingCrop = null;
        isOpen = true;
        overlay.classList.remove("hidden");
        setKeepOpen(true);
        invoke("set_image_editor_fullscreen", { enabled: true }).catch(() => {});
        setTool("crop");
        const refit = () => {
          if (isOpen && sourceCanvas) {
            fitCanvas();
            redraw();
          }
        };
        requestAnimationFrame(refit);
        setTimeout(refit, 80);
        setTimeout(refit, 220);
      };
      img.src = imageDataUrl;
    },
    close,
    isOpen: () => isOpen,
    handleKeydown(event) {
      if (!isOpen) return false;
      if (textInputEl) return true;
      if (event.key === "[" && (tool === "text" || annotations[selectedIdx]?.type === "text")) {
        event.preventDefault();
        applyTextSize(textSize - 4);
        return true;
      }
      if (event.key === "]" && (tool === "text" || annotations[selectedIdx]?.type === "text")) {
        event.preventDefault();
        applyTextSize(textSize + 4);
        return true;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveToFile();
        return true;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undo();
        return true;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedIdx >= 0) {
        event.preventDefault();
        deleteSelected();
        return true;
      }
      if (event.key === "Enter" && pendingCrop) {
        event.preventDefault();
        applyPendingCrop();
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if (selectedIdx >= 0) {
          selectedIdx = -1;
          redraw();
        } else {
          close();
        }
        return true;
      }
      return false;
    },
  };
}
