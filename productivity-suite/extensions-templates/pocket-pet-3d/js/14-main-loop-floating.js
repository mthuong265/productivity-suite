// ============================================================
// Pocket Pet 3D — Mochi | Module: 14-main-loop-floating.js
// Main Animation Loop (Game Front-Lock) & Floating Window Features
// ============================================================
// ============================================================
// 6. MAIN LOOP
// ============================================================
let lastTick = performance.now(), lastLcdDraw = 0;
function animate(now) {
  maybeTriggerDailyLunarSpeech();
requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;

  // Universal auto-save on ANY screen switch away from a game + periodic 2.5s checkpoint
  if (!_prevScreenForSave) _prevScreenForSave = screen;
  if (screen !== _prevScreenForSave) {
    if (SAVEABLE_GAMES.includes(_prevScreenForSave)) {
      saveCurrentGameState(_prevScreenForSave);
    }
    _prevScreenForSave = screen;
    _lastAutoSaveAt = now;
  } else if (SAVEABLE_GAMES.includes(screen) && (now - _lastAutoSaveAt >= 2500)) {
    _lastAutoSaveAt = now;
    saveCurrentGameState(screen);
  }
  tickGameGuard(now);
  if (screen === 'dino' && dinoRun) {
    dinoY = Math.max(0, dinoY + dinoVy * dt * 60);
    if (dinoY > 0) dinoVy -= 0.84 * dt * 60; else dinoVy = 0;
    for (let i = cacti.length - 1; i >= 0; i--) {
      cacti[i] -= 270 * dt;
      if (cacti[i] >= 92 && cacti[i] <= 172 && dinoY < 64) {
        dinoRun = false; sfx('fail');
        screen = 'happy'; animUntil = now + 1200;
        runBackend(`play dino ${dinoScore}`); break;
      }
      if (cacti[i] < -36) { cacti.splice(i, 1); dinoScore++; sfx('click'); }
    }
    if (dinoRun && (cacti.length === 0 || (cacti[cacti.length - 1] < 350 && Math.random() < dt * 2.1))) {
      cacti.push(W + 24);
    }
  } else if (screen === 'catch' && catchRun) {
    if (Math.random() < dt * 3.3) catchDrops.push({ x: 48 + Math.random() * (W - 96), y: 60, bad: Math.random() < 0.25 });
    for (let i = catchDrops.length - 1; i >= 0; i--) {
      const d = catchDrops[i];
      d.y += 192 * dt;
      if (d.y >= GROUND_Y - 76 && d.y <= GROUND_Y + 16 && Math.abs(d.x - catchX) < 60) {
        if (d.bad) { catchScore = Math.max(0, catchScore - 5); sfx('fail'); }
        else { catchScore += 5; sfx('win'); spawnParticles(d.x, d.y, 'spark', 5); }
        catchDrops.splice(i, 1); continue;
      }
      if (d.y > H) catchDrops.splice(i, 1);
    }
    if (now >= catchEndAt) {
      catchRun = false; screen = 'happy'; animUntil = now + 1200;
      runBackend(`play catch ${catchScore}`);
    }
  } else if (screen === 'pop' && popRun) {
    if (popStars.length < 3 && Math.random() < dt * 3.5) {
      popStars.push({ x: 68 + Math.random() * (W - 136), y: 116 + Math.random() * 210 });
    }
    if (now >= popEndAt) {
      popRun = false; screen = 'happy'; animUntil = now + 1200;
      runBackend(`play pop ${popScore}`);
    }
  } else if (screen === 'snake' && snakeRun) {
    const stepSec = Math.max(0.075, 0.145 - snakeScore * 0.0022);
    snakeTickAcc += dt;
    if (snakeTickAcc >= stepSec) {
      snakeTickAcc -= stepSec;
      snakeDir = { x: snakeNextDir.x, y: snakeNextDir.y };
      const head = snakeBody[0];
      const nx = head.x + snakeDir.x, ny = head.y + snakeDir.y;
      const hitWall = (nx < 0 || nx >= SNAKE_COLS || ny < 0 || ny >= SNAKE_ROWS);
      const hitSelf = snakeBody.some((s, idx) => idx < snakeBody.length - 1 && s.x === nx && s.y === ny);
      if (hitWall || hitSelf) {
        snakeRun = false; sfx('fail');
        clearSavedGame('snake');
        if (snakeScore > (S.pet.best_snake || 0)) S.pet.best_snake = snakeScore;
        screen = 'happy'; animUntil = now + 1200;
        runBackend(`play snake ${snakeScore}`);
      } else {
        snakeBody.unshift({ x: nx, y: ny }); lcdDirty = true;
        if (nx === snakeFood.x && ny === snakeFood.y) {
          snakeScore += 1; sfx('win');
          spawnParticles(SNAKE_OX + nx * SNAKE_CELL + 11, SNAKE_OY + ny * SNAKE_CELL + 11, 'spark', 6);
          spawnSnakeFood();
        } else {
          snakeBody.pop();
        }
      }
    }
  } else if (screen === 'flappy' && flappyRun) {
    flappyScroll += 135 * dt;
    if (flappyStarted) {
      flappyVy += 15.5 * dt;
      flappyY += flappyVy * dt * 52;
      const birdX = 164, birdR = 13, pipeW = 54, groundTop = 348;
      let crashed = (flappyY - birdR < 44 || flappyY + birdR > groundTop);
      for (const p of flappyPipes) {
        p.x -= 135 * dt;
        if (!p.passed && p.x + pipeW < birdX) {
          p.passed = true; flappyScore += 1; sfx('win');
        }
        if (birdX + birdR > p.x && birdX - birdR < p.x + pipeW) {
          const topH = p.gapY - p.gapH / 2, botY = p.gapY + p.gapH / 2;
          if (flappyY - birdR < topH || flappyY + birdR > botY) crashed = true;
        }
      }
      if (flappyPipes.length && flappyPipes[0].x < -pipeW - 16) {
        const lastX = flappyPipes[flappyPipes.length - 1].x;
        const nextGapY = 132 + Math.random() * 124;
        const nextGapH = Math.max(114, 144 - flappyScore * 0.8);
        flappyPipes.shift();
        flappyPipes.push({ x: lastX + 225, gapY: nextGapY, gapH: nextGapH, passed: false });
      }
      if (crashed) {
        flappyRun = false; flappyStarted = false; sfx('fail');
        if (flappyScore > (S.pet.best_flappy || 0)) S.pet.best_flappy = flappyScore;
        screen = 'happy'; animUntil = now + 1200;
        runBackend(`play flappy ${flappyScore}`);
      }
    }
  }

  if (screen === 'tetris' && tetRun && !tetOver) {
    const dropSec = Math.max(0.18, 0.56 - tetLines * 0.022);
    tetAcc += dt;
    if (tetAcc >= dropSec) {
      tetAcc -= dropSec;
      tetMove(0, 1);
    }
  }

  // Ultra-lightweight LCD redraw: 1Hz for Focus clock, event-driven for puzzles/setup, ~30fps cap for action games
  if (screen === 'sudoku' && !sudSetupMode && !sudPaused && !sudWon && !sudOver && sudGrid.length) {
    if (!sudLastTickAt) sudLastTickAt = now;
    if (now - sudLastTickAt >= 1000) {
      const secAdd = Math.floor((now - sudLastTickAt) / 1000);
      sudElapsedSec += secAdd;
      sudLastTickAt += secAdd * 1000;
      lcdDirty = true;
    }
  }
  const isPuzzleScreen = (screen === 'g2048' || screen === 'sudoku' || screen === 'mines' || screen === 'tetris' || screen === 'task' || screen === 'nudge_log');
  const shouldDrawLcd = (screen === 'mini_tv')
    ? (lcdDirty || (miniTv.playing && now - lastLcdDraw >= 50) || (isTvSpinningNow() && now - lastLcdDraw >= 80) || now - lastLcdDraw >= 400)
    : (screen === 'focus')
    ? (lcdDirty || now - lastLcdDraw >= 1000)
    : (isPuzzleScreen
        ? (lcdDirty || now - lastLcdDraw >= 600)
        : (screen === 'snake' ? (lcdDirty || now - lastLcdDraw >= 90) : (now - lastLcdDraw >= 33)));
  if (shouldDrawLcd) {
    lcdDirty = false;
    try {
      renderLcd(now);
      drawMorningBriefOverlay();
      drawGameGuardOverlay();
    } catch (lcdErr) {
      console.error('[Mochi LCD Render Error]', screen, lcdErr);
    }
    lcdTexture.needsUpdate = true;
    lastLcdDraw = now;
  }

  if (!isDragging && lastViewInteractAt > 0 && (now - lastViewInteractAt >= 5000)) {
    const ease = 1 - Math.exp(-3.0 * dt);
    if (Math.abs(targetRotX) > 0.001 || Math.abs(targetRotY) > 0.001) {
      targetRotX *= (1 - ease);
      targetRotY *= (1 - ease);
      if (Math.abs(targetRotX) <= 0.001) targetRotX = 0;
      if (Math.abs(targetRotY) <= 0.001) targetRotY = 0;
    }
    if (Math.abs(zoomFactor - 1.0) > 0.001) {
      zoomFactor += (1.0 - zoomFactor) * ease;
      if (Math.abs(zoomFactor - 1.0) <= 0.001) zoomFactor = 1.0;
      onResize();
    }
  }

  const _isPlayingGame = ['guess','dino','catch','pop','snake','flappy','g2048','sudoku','tetris','mines'].includes(screen);
  const _isCalTearing = !!(window._isCalDraggingTear && window._isCalDraggingTear());
  if ((_isPlayingGame || _isCalTearing) && !isDragging) {
    targetRotX = 0;
    targetRotY = 0;
  }
  const hoverX = (isDragging || _isPlayingGame || _isCalTearing) ? 0 : pointer.y * -0.065;
  const hoverY = (isDragging || _isPlayingGame || _isCalTearing) ? 0 : pointer.x * 0.105;
  const rotLerp = _isPlayingGame ? 0.24 : 0.12;
  rotX += (targetRotX + hoverX - rotX) * rotLerp;
  rotY += (targetRotY + hoverY - rotY) * rotLerp;
  deviceGroup.rotation.x = rotX;
  deviceGroup.rotation.y = rotY;
  deviceGroup.position.y = _isPlayingGame ? 0 : Math.sin(now * 0.0018) * 0.05;

  // Angular velocity & acceleration of the handheld drive real inertial pendulum swing!
  const safeDt = Math.max(0.004, dt);
  const angVelY = (rotY - prevRotY) / safeDt;
  const angVelX = (rotX - prevRotX) / safeDt;
  const angAccY = Math.max(-35, Math.min(35, (angVelY - prevAngVelY) / safeDt));
  const angAccX = Math.max(-35, Math.min(35, (angVelX - prevAngVelX) / safeDt));
  prevRotY = rotY; prevRotX = rotX;
  prevAngVelY = angVelY; prevAngVelX = angVelX;

  syncDeviceModelForScreen();
  if (screen === 'mochi_booth' && window._boothAnimTick) window._boothAnimTick(now, dt);
  if (retroSmileyKnob) {
    retroSmileyKnob.rotation.z += (retroKnobTargetRot - retroSmileyKnob.rotation.z) * 0.16;
  }
  tvKnobMeshes.forEach((kg) => {
    const tgt = kg.userData.targetKnobRot || 0;
    kg.userData.knobRot += (tgt - kg.userData.knobRot) * 0.18;
    kg.rotation.z = kg.userData.knobRot;
  });
  if (typeof statusLedMat !== 'undefined') {
    if (focusEndEpoch > Date.now() / 1000) {
      const p = 0.65 + 0.35 * Math.sin(now * 0.005);
      statusLedMat.color.setHex(0x10b981);
      statusLedMat.emissive.setHex(0x10b981);
      statusLedMat.emissiveIntensity = p * 1.1;
    } else if (isChillingMusic()) {
      const mbLed = getMusicBeatInfo(now);
      statusLedMat.color.setHex(0xf59e0b);
      statusLedMat.emissive.setHex(0xf59e0b);
      statusLedMat.emissiveIntensity = 0.45 + mbLed.beatKick * 1.15;
    } else if (screen === 'chat') {
      statusLedMat.color.setHex(0x38bdf8);
      statusLedMat.emissive.setHex(0x38bdf8);
      statusLedMat.emissiveIntensity = 0.85;
    } else {
      statusLedMat.color.setHex(0x94a3b8);
      statusLedMat.emissive.setHex(0x64748b);
      statusLedMat.emissiveIntensity = 0.22;
    }
  }
  btnGroups.forEach((bg) => {
    bg.position.z += (bg.userData.targetZ - bg.position.z) * 0.36;
    const sc = bg.scale.x + (bg.userData.targetScale - bg.scale.x) * 0.36;
    bg.scale.set(sc, sc, 1);
  });

  // Stage 1: Main ball-chain root swings freely from anchor with real gravity + light metal inertia
  const breezeZ = Math.sin(now * 0.0019) * 0.038 + Math.sin(now * 0.0033) * 0.016;
  const breezeX = Math.cos(now * 0.0015) * 0.024;
  const gravZ = -Math.sin(rotY) * 0.24 + breezeZ;
  const gravX = -rotX * 0.92 + breezeX;
  charmVel += (20.0 * (gravZ - charmAngle) - 1.75 * charmVel - angAccY * 0.055 - angVelY * 0.14) * dt;
  const minInward = (currentShellKey === 'retro_pro') ? -0.015 : -0.10;
  charmAngle = Math.max(minInward, Math.min(0.56, charmAngle + charmVel * dt));
  if (charmAngle <= minInward && charmVel < 0) charmVel = Math.abs(charmVel) * 0.42;

  charmPitchVel += (19.0 * (gravX - charmPitch) - 1.95 * charmPitchVel - angAccX * 0.055 - angVelX * 0.14) * dt;
  charmPitch = Math.max(-0.46, Math.min(0.52, charmPitch + charmPitchVel * dt));

  const rootAccZ = (charmVel - prevCharmVel) / Math.max(0.008, dt);
  const rootAccX = (charmPitchVel - prevCharmPitchVel) / Math.max(0.008, dt);
  prevCharmVel = charmVel;
  prevCharmPitchVel = charmPitchVel;

  // Rotate the upper ball-chain itself so the whole chain dangles naturally (never frozen stiff!)
  keychainPivot.rotation.z = charmAngle * 0.58;
  keychainPivot.rotation.x = charmPitch * 0.55;

  // Stage 2 & Stage 3: Coupled double/triple pendulum for each charm strand + loose pendant bail joint
  activeCharmPivots.forEach((pv, i) => {
    const ud = pv.userData;
    const len = ud.len || 0.7;
    const ph = ud.phase || (i * 1.7);
    const localBreeze = Math.sin(now * (0.0021 + i * 0.00035) + ph) * (0.048 + len * 0.032);

    // Stage 2: Chain strand below split ring (light damping, lags behind upper ball-chain)
    const k2 = 15.5 / (0.38 + len * 0.65);
    const damp2 = 1.35 + (1.0 - Math.min(1, len)) * 0.45;
    const prevVelZ = ud.velZ;
    const prevVelX = ud.velX;
    const targetZ = charmAngle * 0.48 + localBreeze;
    const whipZ = -rootAccZ * (0.055 + len * 0.04) - angAccY * (0.048 + len * 0.036) - angVelY * (0.09 + len * 0.05);
    ud.velZ += (k2 * (targetZ - ud.angZ) - damp2 * ud.velZ + whipZ) * dt;
    ud.angZ += ud.velZ * dt;

    const pvMinZ = (currentShellKey === 'retro_pro') ? -0.02 : -0.10;
    if (ud.angZ < pvMinZ) { ud.angZ = pvMinZ; ud.velZ = Math.abs(ud.velZ) * 0.45; }
    if (ud.angZ > 0.92)   { ud.angZ = 0.92;   ud.velZ = -Math.abs(ud.velZ) * 0.42; }

    const targetX = charmPitch * 0.52 + Math.cos(now * 0.0018 + ph) * 0.032;
    const whipX = -rootAccX * (0.045 + len * 0.03) - angAccX * (0.04 + len * 0.028);
    ud.velX += (k2 * (targetX - ud.angX) - damp2 * ud.velX + whipX) * dt;
    ud.angX = Math.max(-0.72, Math.min(0.72, ud.angX + ud.velX * dt));

    pv.rotation.z = ud.angZ;
    pv.rotation.x = ud.angX;

    // Stage 3: Articulated pendant joint at bottom of links (free micro-dangle & natural twist!)
    if (ud.pendantJoint) {
      const acc2Z = (ud.velZ - prevVelZ) / Math.max(0.008, dt);
      const acc2X = (ud.velX - prevVelX) / Math.max(0.008, dt);
      const k3 = 22.0;
      const damp3 = 1.45;
      ud.pVelZ += (k3 * (0 - ud.pAngZ) - damp3 * ud.pVelZ - acc2Z * 0.075 + Math.sin(now * 0.0029 + ph) * 0.35) * dt;
      ud.pAngZ = Math.max(-0.55, Math.min(0.55, ud.pAngZ + ud.pVelZ * dt));

      ud.pVelX += (k3 * (0 - ud.pAngX) - damp3 * ud.pVelX - acc2X * 0.065) * dt;
      ud.pAngX = Math.max(-0.48, Math.min(0.48, ud.pAngX + ud.pVelX * dt));

      const yawTarget = Math.sin(now * 0.0016 + ph) * (ud.spinY ? 0.48 : 0.24) + ud.angZ * 0.9;
      ud.pYawVel += (10.0 * (yawTarget - ud.pYaw) - 1.3 * ud.pYawVel + ud.velZ * 0.9 + angVelY * 0.35) * dt;
      ud.pYaw = Math.max(-1.35, Math.min(1.35, ud.pYaw + ud.pYawVel * dt));

      ud.pendantJoint.rotation.z = ud.pAngZ;
      ud.pendantJoint.rotation.x = ud.pAngX;
      ud.pendantJoint.rotation.y = ud.pYaw;
    }
  });

  deviceGroup.visible = !petOnlyMode && !miniPillMode;
  if (!_webglContextLost && renderer) renderer.render(scene, camera);
  if (petOnlyMode && !miniPillMode && petOnlyCanvas) {
    const origCtx = ctx;
    ctx = petOnlyCanvas.getContext('2d');
    ctx.clearRect(0, 0, 340, 260);
    drawMochi(170, 178, now, screen === 'happy', now < caughtUntil ? 'caught' : (mischief ? 'mischief' : null));
    if (speechText && now < speechUntil) {
      ctx.save();
      ctx.font = '700 13px "Inter", "Segoe UI", system-ui, sans-serif';
      const txt = speechText.length > 42 ? speechText.slice(0, 40) + '…' : speechText;
      const bw = Math.min(316, Math.ceil(ctx.measureText(txt).width) + 22);
      const bx = Math.round(170 - bw / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = '#161e2e';
      ctx.lineWidth = 3;
      ctx.fillRect(bx, 12, bw, 32);
      ctx.strokeRect(bx, 12, bw, 32);
      ctx.fillStyle = '#161e2e';
      ctx.textAlign = 'center';
      ctx.fillText(txt, 170, 32);
      ctx.restore();
    }
    ctx = origCtx;
  }
}

async function pollSystemMusic(fastOnly = false) {
  if (musicPollBusy || !(window.ps && typeof window.ps.run === 'function')) return;
  musicPollBusy = true;
  const seqAtStart = musicCtrlSeq;
  try {
    const res = await window.ps.run(fastOnly ? 'music fast' : 'music');
    if (seqAtStart === musicCtrlSeq && res && res.json && res.json.music && typeof res.json.music.playing === 'boolean') {
      const prev = musicState || {};
      const next = res.json.music;
      const changed = (
        prev.playing !== next.playing ||
        prev.paused !== next.paused ||
        prev.title !== next.title ||
        prev.artist !== next.artist ||
        prev.mpris_id !== next.mpris_id
      );
      const wasPlaying = Boolean(prev.playing);
      if (!manualMusicChill || next.playing) {
        musicState = next;
        syncAlbumArt(musicState.art_url || "");
        musicSyncAt = performance.now();
        if (musicState.playing && !wasPlaying) {
          manualMusicChill = false;
          beatOriginAt = performance.now();
        }
        if (changed) lastLcdDraw = 0;
        syncMusicShellUI();
      }
    }
    if (res && res.json && res.json.task_board) {
      S.task_board = res.json.task_board;
      syncTaskBoardRoasts(S.task_board);
    }
    if (res && res.json && res.json.active_app) {
      reactToActiveApp(res.json.active_app);
    }
  } catch (e) {}
  musicPollBusy = false;
}

updateHud();
updateSoundBtnUI();
runBackend('status');
let lastWaterRemindedHour = -1;
function checkHydrationReminder() {
  const nowSec = Date.now() / 1000;
  const curHour = new Date().getHours();
  const elapsed = nowSec - Number(S.pet.last_water_ts || nowSec);
  if (elapsed >= 3600 && lastWaterRemindedHour !== curHour) {
    lastWaterRemindedHour = curHour;
    if (showMusicDeck()) {
      showMusicQuip('💧 Quẩy 1 tiếng rồi ní, làm ngụm nước lấy +10 Xu đi!', 4500);
    } else {
      triggerMischief('bonk');
      showSpeech('💧 Đã 1 tiếng rồi! Uống ngụm nước với mình nha!', 7000);
    }
    sendDesktopNotify('💧 Nhắc uống nước cùng Mochi', 'Đã 1 tiếng rồi! Làm 1 ngụm nước mát để nhận +10 Xu nhé!');
  }
}
// === Floating Window Features: Expandable Settings, Pet-Only, Mini Pill, Drag-Drop Feed, Active App ===
const settingsToggleBtn = document.getElementById('settingsToggleBtn');
const settingsPanel = document.getElementById('settingsPanel');
const topBarEl = document.getElementById('topBar');
const petOnlyBtn = document.getElementById('petOnlyBtn');
const miniPillBtn = document.getElementById('miniPillBtn');
const petOnlyCanvas = document.getElementById('petOnlyCanvas');
const miniPillBar = document.getElementById('miniPillBar');
const miniPillText = document.getElementById('miniPillText');
const miniPillEmoji = document.getElementById('miniPillEmoji');
const dropOverlay = document.getElementById('dropOverlay');

if (settingsToggleBtn && settingsPanel) {
  settingsToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sfx('click');
    const open = settingsPanel.classList.toggle('open');
    settingsToggleBtn.classList.toggle('active', open);
    if (!open && typeof charmTray !== 'undefined' && charmTray) {
      charmTray.classList.remove('open');
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (topBarEl && !topBarEl.contains(e.target)) {
      settingsPanel.classList.remove('open');
      settingsToggleBtn.classList.remove('active');
    }
  });
}

function ensureTransparentSurface() {
  if (window.ps && typeof window.ps.setSurface === 'function') {
    try { window.ps.setSurface({ transparent: true, border: false, background: 'transparent' }); } catch (e) {}
  }
}
ensureTransparentSurface();

function syncFloatingModes() {
  document.body.classList.toggle('pet-only', petOnlyMode && !miniPillMode);
  document.body.classList.toggle('mini-pill', miniPillMode);
  if (petOnlyBtn) petOnlyBtn.classList.toggle('active', petOnlyMode);
  if (miniPillBtn) miniPillBtn.classList.toggle('active', miniPillMode);
  deviceGroup.visible = !petOnlyMode && !miniPillMode;
  ensureTransparentSurface();
  lastLcdDraw = 0;
}

if (petOnlyBtn) {
  petOnlyBtn.addEventListener('click', () => {
    sfx('click');
    petOnlyMode = !petOnlyMode;
    if (petOnlyMode) miniPillMode = false;
    syncFloatingModes();
  });
}
if (miniPillBtn) {
  miniPillBtn.addEventListener('click', () => {
    sfx('click');
    miniPillMode = true;
    syncFloatingModes();
    updateMiniPill();
  });
}
if (miniPillBar) {
  miniPillBar.addEventListener('click', () => {
    sfx('click');
    miniPillMode = false;
    syncFloatingModes();
  });
}
if (petOnlyCanvas) {
  petOnlyCanvas.addEventListener('click', () => {
    if (S.pet.sleeping) triggerButton(4);
    else if (Math.random() < 0.3) triggerMischief();
    else triggerButton(2);
  });
}

function updateMiniPill() {
  if (!miniPillMode || !miniPillText) return;
  const nowEpoch = Math.floor(Date.now() / 1000);
  if (focusEndEpoch > nowEpoch) {
    const rem = focusEndEpoch - nowEpoch;
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    miniPillEmoji.textContent = '🍅';
    miniPillText.textContent = `${S.pet.name} • ${mm}:${ss}`;
  } else if (musicState && musicState.playing) {
    miniPillEmoji.textContent = '🎧';
    const t = musicState.title || musicState.player || 'Đang chill';
    miniPillText.textContent = t.length > 20 ? t.slice(0, 18) + '…' : t;
  } else {
    miniPillEmoji.textContent = S.pet.sleeping ? '💤' : '🐾';
    miniPillText.textContent = `${S.pet.name} • ${S.pet.coins} Xu`;
  }
}



// Drag & Drop document/link/error log for Mochi to eat & analyze
let dragCounter = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragCounter++;
  if (dropOverlay) dropOverlay.classList.add('show');
});
window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragCounter = Math.max(0, dragCounter - 1);
  if (dragCounter === 0 && dropOverlay) dropOverlay.classList.remove('show');
});
window.addEventListener('dragover', (e) => { e.preventDefault(); });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragCounter = 0;
  if (dropOverlay) dropOverlay.classList.remove('show');
  let dropped = '';
  if (e.dataTransfer) {
    dropped = e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list') || '';
    if (!dropped && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      dropped = Array.from(e.dataTransfer.files).map(f => f.name).join(', ');
    }
  }
  dropped = String(dropped || '').trim();
  if (!dropped) return;
  if (miniPillMode) { miniPillMode = false; syncFloatingModes(); }
  sfx('eat');
  eatItem = 'onigiri';
  screen = 'eating';
  animUntil = performance.now() + 900;
  spawnParticles(petX, GROUND_Y - 40, 'spark', 10);
  showSpeech('Ngon quá! Đợi mình tiêu hóa rồi trả lời bạn nha 🍙', 2200);
  setTimeout(() => {
    openChat(true);
    const snippet = dropped.length > 180 ? dropped.slice(0, 180) + '…' : dropped;
    sendChatToMochi(`Mình vừa thả cái này cho bạn ăn, tóm tắt hoặc giải thích ngắn giúp mình nhé: ${snippet}`);
  }, 850);
});

let lastActiveApp = '';
let lastAppReactAt = 0;
function reactToActiveApp(appName) {
  if (!appName || appName === lastActiveApp) return;
  lastActiveApp = appName;
  const now = performance.now();
  if (now - lastAppReactAt < 45000) return;
  if (screen !== 'main' || S.pet.sleeping || isChillingMusic() || mischief) return;
  lastAppReactAt = now;
  if (appName === 'figma') showSpeech('Đang kéo Figma hả? Đừng chỉnh padding 1px nữa má ơi! 🎨', 4800);
  else if (appName === 'code' || appName === 'terminal') showSpeech('Code đỏ lòm bug chưa sen? Cần Mochi debug chung không? 💻', 4800);
  else if (appName === 'browser') showSpeech('Mở chục tab Chrome rồi hả, coi chừng RAM nổ banh máy! 🌐', 4800);
}

let _musicPollTick = 0;
function scheduleMusicPoll() {
  const activeMusic = Boolean((musicState && (musicState.playing || musicState.paused)) || (typeof showMusicDeck === 'function' && showMusicDeck()));
  const delayMs = activeMusic ? 1400 : 2500;
  setTimeout(async () => {
    if (screen !== 'mini_tv') {
      _musicPollTick += 1;
      const wantFull = activeMusic ? (_musicPollTick % 4 === 0) : (_musicPollTick % 2 === 0);
      await pollSystemMusic(!wantFull);
    }
    updateMiniPill();
    scheduleMusicPoll();
  }, delayMs);
}
scheduleMusicPoll();
window.addEventListener('focus', () => {
  if (screen !== 'mini_tv') pollSystemMusic(true);
});
let lastMorningPollKey = '';
let lastEveningPollKey = '';
function checkDailyCheckinClock() {
  const now = new Date();
  const day = now.getDay(); // 0=Sun, 6=Sat
  if (day === 0 || day === 6) return;
  const inMiniGame = ['snake', 'tetris', 'dino', 'flappy', 'catch', 'pop', 'g2048', 'sudoku', 'mines', 'guess'].includes(screen);
  if (inMiniGame || morningBriefPopup.active) return;
  const h = now.getHours();
  const dk = typeof getLocalDateKeyVN === 'function' ? getLocalDateKeyVN() : now.toISOString().slice(0, 10);
  if (h < 17) {
    let seenMorn = '';
    try { seenMorn = localStorage.getItem(LS_MORNING_BRIEF_SEEN) || ''; } catch (_) {}
    if (seenMorn !== dk && lastMorningPollKey !== dk) {
      lastMorningPollKey = dk;
      if (typeof MochiCoreBridge !== 'undefined' && typeof MochiCoreBridge.getContext === 'function') {
        MochiCoreBridge.getContext().catch(() => { lastMorningPollKey = ''; });
      }
    }
  } else if (h >= 17 && h < 21) {
    let seenEve = '';
    try { seenEve = localStorage.getItem(LS_EVENING_BRIEF_SEEN) || ''; } catch (_) {}
    if (seenEve !== dk && lastEveningPollKey !== dk) {
      lastEveningPollKey = dk;
      if (typeof MochiCoreBridge !== 'undefined' && typeof MochiCoreBridge.getContext === 'function') {
        MochiCoreBridge.getContext().catch(() => { lastEveningPollKey = ''; });
      }
    }
  }
}
setInterval(checkDailyCheckinClock, 30000);
setInterval(checkHydrationReminder, 15000);
setInterval(updateMiniPill, 1000);
setInterval(() => {
  const inMiniGame = ['snake', 'tetris', 'dino', 'flappy', 'catch', 'pop', 'g2048', 'sudoku', 'mines', 'guess'].includes(screen);
  if (!inMiniGame && _backendInFlight === 0) runBackend('status');
}, 60000);
(function setupResizeBoundsHint() {
  const overlay = document.getElementById('resizeBoundsOverlay');
  const pill = document.getElementById('resizeSizePill');
  if (!overlay) return;
  const ZONE_PX = 36;
  let hoverCorner = false;
  let resizeActive = false;
  let resizeHideTimer = null;
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;

  const syncOverlay = () => {
    if (pill) pill.textContent = `${window.innerWidth} × ${window.innerHeight}`;
    const visible = !document.body.classList.contains('mini-pill') && (hoverCorner || resizeActive);
    overlay.classList.toggle('show', visible);
  };

  const checkCorner = (e) => {
    if (!e || typeof e.clientX !== 'number') return;
    const inCorner = (e.clientX >= window.innerWidth - ZONE_PX) && (e.clientY >= window.innerHeight - ZONE_PX);
    if (inCorner !== hoverCorner) {
      hoverCorner = inCorner;
      syncOverlay();
    }
  };

  window.addEventListener('pointermove', checkCorner, { passive: true });
  window.addEventListener('mousemove', checkCorner, { passive: true });
  window.addEventListener('pointerleave', () => { hoverCorner = false; syncOverlay(); });
  window.addEventListener('blur', () => { hoverCorner = false; resizeActive = false; syncOverlay(); });
  window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    if (performance.now() < 1200) return;
    resizeActive = true;
    syncOverlay();
    clearTimeout(resizeHideTimer);
    resizeHideTimer = setTimeout(() => {
      resizeActive = false;
      syncOverlay();
    }, 480);
  });
})();

window.MochiModules && window.MochiModules.markLoaded('14-main-loop-floating.js');
