// ============================================================
// Pocket Pet 3D — Mochi | Module: 08-games-controller.js
// Actions, Pomodoro Controller, 12-Button Input, Game Guard & Auto-Save
// ============================================================
// ============================================================
// 3. ACTIONS, POMODORO & 12-BUTTON CONTROLLER
// ============================================================
let homeSuspendState = null;
const HOME_EPHEMERAL_SCREENS = new Set(['main', 'eating', 'happy', 'clean']);

function goHome(opts = {}) {
  const suspend = Boolean(opts && opts.suspend);
  if (!suspend) homeSuspendState = null;
  if (SAVEABLE_GAMES.includes(screen)) saveCurrentGameState(screen);
  sfx('click');
  if (screen === 'mini_tv') {
    if (!minimizeMiniTvToBackground(true)) {
      stopMiniTv(true, true);
    }
    updateHud();
    return;
  }
  dinoRun = false; catchRun = false; popRun = false;
  snakeRun = false; flappyRun = false; tetRun = false;
  if (screen === 'sudoku' && typeof sudPaused !== 'undefined') sudPaused = true;
  if (chatOpen) { chatOpen = false; if (chatInputBar) chatInputBar.classList.remove('open'); chatInput.blur(); }
  screen = 'main';
  updateHud();
}

function pressHomeButton() {
  const isClassicShell = (currentShellKey !== 'retro_pro');
  if (screen !== 'main' || chatOpen) {
    if (!HOME_EPHEMERAL_SCREENS.has(screen) || chatOpen) {
      homeSuspendState = {
        screen: chatOpen ? 'chat' : screen,
        wasChatOpen: Boolean(chatOpen),
        chatScroll: typeof chatScroll !== 'undefined' ? chatScroll : 0,
        wasSnakeRun: Boolean(snakeRun),
        wasTetRun: Boolean(tetRun),
        wasFlappyRun: Boolean(flappyRun),
        wasDinoRun: Boolean(dinoRun),
        wasCatchRun: Boolean(catchRun),
        wasPopRun: Boolean(popRun),
        wasSudPaused: Boolean(typeof sudPaused !== 'undefined' ? sudPaused : false),
      };
    }
    goHome({ suspend: true });
    return;
  }

  // Already on Home: resume the suspended screen just like Nintendo Switch Home button
  if (homeSuspendState && homeSuspendState.screen && homeSuspendState.screen !== 'main') {
    const snap = homeSuspendState;
    homeSuspendState = null;
    sfx('click');
    S.pet.sleeping = false;
    if (snap.screen === 'mini_tv') {
      if (!resumeMiniTvFromBackground()) {
        miniTv.active = true;
        miniTv.bossHidden = false;
        screen = 'mini_tv';
        if (typeof wakeTvHud === 'function') wakeTvHud();
      }
    } else if (snap.screen === 'chat' || snap.wasChatOpen) {
      setChatOpen(true);
      if (typeof chatScroll !== 'undefined') chatScroll = snap.chatScroll || 0;
    } else {
      screen = snap.screen;
      if (screen === 'snake' && snap.wasSnakeRun) snakeRun = true;
      if (screen === 'tetris' && snap.wasTetRun) tetRun = true;
      if (screen === 'flappy' && snap.wasFlappyRun) flappyRun = true;
      if (screen === 'dino' && snap.wasDinoRun) dinoRun = true;
      if (screen === 'catch' && snap.wasCatchRun) catchRun = true;
      if (screen === 'pop' && snap.wasPopRun) popRun = true;
      if (screen === 'sudoku' && typeof sudPaused !== 'undefined') {
        sudPaused = snap.wasSudPaused;
        if (typeof sudLastTickAt !== 'undefined') sudLastTickAt = performance.now();
      }
    }
    updateHud();
    lcdDirty = true;
    lastLcdDraw = 0;
    return;
  }

  // Fallback when on Home with no suspended screen
  if (isClassicShell) {
    sfx('click');
    if (hasActiveMusic()) {
      musicMinimized = !musicMinimized;
      lastLcdDraw = 0;
    } else if (S.pet.sleeping) {
      runBackend('sleep');
    }
    return;
  }
  sfx('sleep'); runBackend('sleep');
}

function doFeed(item) {
  eatItem = item; sfx('win');
  screen = 'eating'; animUntil = performance.now() + 1450;
  runBackend(`feed ${item}`);
  if (Math.random() < 0.35) hasPoop = true;
  spawnParticles(petX, 256, 'spark', 10);
  impulseCharms(0.20);
  updateHud();
}

function spawnSnakeFood() {
  for (let tries = 0; tries < 160; tries++) {
    const fx = Math.floor(Math.random() * SNAKE_COLS);
    const fy = Math.floor(Math.random() * SNAKE_ROWS);
    if (!snakeBody.some(s => s.x === fx && s.y === fy)) {
      snakeFood = { x: fx, y: fy }; return;
    }
  }
  snakeFood = { x: 0, y: 0 };
}

function setSnakeDir(dx, dy) {
  if (!snakeRun) return;
  if (dx === -snakeDir.x && dy === -snakeDir.y) return;
  snakeNextDir = { x: dx, y: dy }; lcdDirty = true;
}

function flapMochi() {
  if (!flappyRun) return;
  if (!flappyStarted) {
    flappyStarted = true;
    flappyY = 205;
  }
  flappyVy = -5.4;
  sfx('jump');
}

function add2048Tile() {
  const empty = [];
  for (let i = 0; i < 16; i++) if (!g2048Grid[i]) empty.push(i);
  if (!empty.length) return;
  const pick = empty[Math.floor(Math.random() * empty.length)];
  g2048Grid[pick] = Math.random() < 0.9 ? 2 : 4;
}

function init2048() {
  g2048Grid = new Array(16).fill(0);
  g2048Score = 0; g2048Over = false; g2048Won = false;
  add2048Tile(); add2048Tile();
  lcdDirty = true;
}

function can2048Move() {
  for (let i = 0; i < 16; i++) if (!g2048Grid[i]) return true;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = g2048Grid[r * 4 + c];
      if (c < 3 && v === g2048Grid[r * 4 + c + 1]) return true;
      if (r < 3 && v === g2048Grid[(r + 1) * 4 + c]) return true;
    }
  }
  return false;
}

function move2048(dir) {
  if (g2048Over) return;
  let moved = false, gained = 0;
  const slideLine = (arr) => {
    const nz = arr.filter(x => x > 0);
    const out = [];
    for (let i = 0; i < nz.length; i++) {
      if (i + 1 < nz.length && nz[i] === nz[i + 1]) {
        const nv = nz[i] * 2;
        out.push(nv); gained += nv; i++;
      } else out.push(nz[i]);
    }
    while (out.length < 4) out.push(0);
    return out;
  };
  for (let i = 0; i < 4; i++) {
    let line = [];
    for (let j = 0; j < 4; j++) {
      if (dir === 'left')  line.push(g2048Grid[i * 4 + j]);
      if (dir === 'right') line.push(g2048Grid[i * 4 + (3 - j)]);
      if (dir === 'up')    line.push(g2048Grid[j * 4 + i]);
      if (dir === 'down')  line.push(g2048Grid[(3 - j) * 4 + i]);
    }
    const res = slideLine(line);
    for (let j = 0; j < 4; j++) {
      const idx = dir === 'left' ? (i * 4 + j) : dir === 'right' ? (i * 4 + (3 - j)) : dir === 'up' ? (j * 4 + i) : ((3 - j) * 4 + i);
      if (g2048Grid[idx] !== res[j]) { g2048Grid[idx] = res[j]; moved = true; }
    }
  }
  if (!moved) return;
  g2048Score += gained;
  if (g2048Score > (S.pet.best_2048 || 0)) S.pet.best_2048 = g2048Score;
  add2048Tile();
  sfx(gained > 0 ? 'win' : 'click');
  if (!can2048Move()) {
    g2048Over = true; sfx('fail');
    const reward = Math.max(4, Math.min(50, Math.floor(g2048Score / 35)));
    runBackend(`play 2048 ${g2048Score}`);
  }
  lcdDirty = true;
}

function getSudDiffPreset(diffKey = null) {
  const k = diffKey || sudDiff;
  return SUD_DIFF_PRESETS.find(d => d.id === k) || SUD_DIFF_PRESETS[1];
}

function isSudokuDigitDone(n) {
  if (n < 1 || n > 9 || !sudGrid.length || !sudSol.length) return false;
  let cnt = 0;
  for (let i = 0; i < 81; i++) {
    if (sudGrid[i] === n && sudSol[i] === n) cnt++;
  }
  return cnt >= 9;
}

function calcSudokuCoins(score) {
  return score > 0 ? Math.min(150, Math.max(15, Math.floor((score + 50) / 100))) : 0;
}

function initSudoku(diffKey = null) {
  if (diffKey) sudDiff = diffKey;
  const preset = getSudDiffPreset(sudDiff);
  const clues = preset.clues;
  const shuf = (a) => {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  };
  const nums = shuf([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const rBands = shuf([0, 1, 2]), cBands = shuf([0, 1, 2]);
  const rows = [], cols = [];
  for (const rb of rBands) for (const r of shuf([0, 1, 2])) rows.push(rb * 3 + r);
  for (const cb of cBands) for (const c of shuf([0, 1, 2])) cols.push(cb * 3 + c);
  sudSol = new Array(81);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const rr = rows[r], cc = cols[c];
      sudSol[r * 9 + c] = nums[(rr * 3 + Math.floor(rr / 3) + cc) % 9];
    }
  }
  const idxs = shuf(Array.from({ length: 81 }, (_, i) => i));
  sudGrid = new Array(81).fill(0);
  sudFixed = new Array(81).fill(false);
  for (let i = 0; i < clues; i++) {
    const k = idxs[i];
    sudGrid[k] = sudSol[k];
    sudFixed[k] = true;
  }
  sudNotes = new Array(81).fill(0);
  sudNoteMode = false;
  const firstEmpty = sudGrid.findIndex(v => v === 0);
  sudSel = { r: Math.floor(Math.max(0, firstEmpty) / 9), c: Math.max(0, firstEmpty) % 9 };
  sudMistakes = 0; sudWon = false; sudOver = false;
  sudScore = 0; sudElapsedSec = 0; sudLastTickAt = performance.now();
  sudPaused = false; sudSetupMode = false; sudLastReward = 0; sudNewRecord = false;
  lcdDirty = true;
}

function setSudokuCell(n) {
  if (sudSetupMode || sudWon || sudOver || sudPaused) return;
  const idx = sudSel.r * 9 + sudSel.c;
  if (sudFixed[idx]) return;
  if (n === 0) {
    if (sudGrid[idx] === 0 && sudNotes[idx] === 0) return;
    sudGrid[idx] = 0; sudNotes[idx] = 0;
    sfx('click'); lcdDirty = true; return;
  }
  if (n >= 1 && n <= 9 && isSudokuDigitDone(n)) return;
  if (sudNoteMode) {
    if (sudGrid[idx] > 0) sudGrid[idx] = 0;
    sudNotes[idx] ^= (1 << n);
    sfx('click'); lcdDirty = true; return;
  }
  if (sudGrid[idx] === n) return;
  sudGrid[idx] = n;
  if (n !== sudSol[idx]) {
    sudMistakes += 1; sfx('fail');
    if (sudMistakes >= 3) {
      sudOver = true;
      clearSavedGame('sudoku');
    }
  } else {
    sudNotes[idx] = 0;
    const preset = getSudDiffPreset(sudDiff);
    sudScore += Math.round(50 * preset.mult);
    // Auto-clear placed number from pencil notes in same row, col, and 3x3 box
    const br = Math.floor(sudSel.r / 3) * 3, bc = Math.floor(sudSel.c / 3) * 3;
    const mask = ~(1 << n);
    for (let i = 0; i < 9; i++) {
      sudNotes[sudSel.r * 9 + i] &= mask;
      sudNotes[i * 9 + sudSel.c] &= mask;
    }
    for (let r = br; r < br + 3; r++) for (let c = bc; c < bc + 3; c++) sudNotes[r * 9 + c] &= mask;
    sfx('win');
    if (sudGrid.every((v, i) => v === sudSol[i])) {
      sudWon = true;
      const timeRatio = Math.max(0, 1 - (sudElapsedSec || 0) / preset.targetSec);
      const timeBonus = Math.round(timeRatio * 1500 * preset.mult);
      const clearBonus = Math.round(600 * preset.mult);
      const mistakeFactor = sudMistakes === 0 ? 1.0 : (sudMistakes === 1 ? 0.9 : 0.8);
      sudScore = Math.max(100, Math.round((sudScore + clearBonus + timeBonus) * mistakeFactor));
      sudLastReward = calcSudokuCoins(sudScore);
      const prevBest = S.pet.best_sudoku || 0;
      sudNewRecord = sudScore > prevBest;
      if (sudNewRecord) S.pet.best_sudoku = sudScore;
      clearSavedGame('sudoku');
      runBackend(`play sudoku ${sudScore}`);
    }
  }
  lcdDirty = true;
}

// --- TETRIS (10x18) ---
const TET_SHAPES = [
  [[1,1,1,1]],                     // I
  [[1,1],[1,1]],                   // O
  [[0,1,0],[1,1,1]],               // T
  [[0,1,1],[1,1,0]],               // S
  [[1,1,0],[0,1,1]],               // Z
  [[1,0,0],[1,1,1]],               // J
  [[0,0,1],[1,1,1]],               // L
];
const TET_COLORS = ['#06b6d4', '#eab308', '#a855f7', '#22c55e', '#ef4444', '#3b82f6', '#f97316'];

function tetCollides(nx, ny, mat) {
  for (let r = 0; r < mat.length; r++) {
    for (let c = 0; c < mat[r].length; c++) {
      if (!mat[r][c]) continue;
      const x = nx + c, y = ny + r;
      if (x < 0 || x >= TET_W || y >= TET_H) return true;
      if (y >= 0 && tetBoard[y * TET_W + x]) return true;
    }
  }
  return false;
}

function tetSpawn() {
  const id = tetNext;
  tetNext = Math.floor(Math.random() * 7);
  const mat = TET_SHAPES[id].map(row => row.slice());
  const x = Math.floor((TET_W - mat[0].length) / 2);
  tetCur = { id, mat, x, y: 0 };
  if (tetCollides(tetCur.x, tetCur.y, tetCur.mat)) {
    tetOver = true; tetRun = false; sfx('fail');
    if (tetScore > (S.pet.best_tetris || 0)) S.pet.best_tetris = tetScore;
    runBackend(`play tetris ${tetScore}`);
  }
  lcdDirty = true;
}

function initTetris() {
  tetBoard = new Array(TET_W * TET_H).fill(0);
  tetScore = 0; tetLines = 0; tetOver = false; tetRun = true; tetAcc = 0;
  tetNext = Math.floor(Math.random() * 7);
  tetSpawn();
}

function tetLock() {
  for (let r = 0; r < tetCur.mat.length; r++) {
    for (let c = 0; c < tetCur.mat[r].length; c++) {
      if (tetCur.mat[r][c] && tetCur.y + r >= 0) {
        tetBoard[(tetCur.y + r) * TET_W + (tetCur.x + c)] = tetCur.id + 1;
      }
    }
  }
  let cleared = 0;
  for (let r = TET_H - 1; r >= 0; r--) {
    let full = true;
    for (let c = 0; c < TET_W; c++) if (!tetBoard[r * TET_W + c]) { full = false; break; }
    if (full) {
      tetBoard.splice(r * TET_W, TET_W);
      tetBoard.unshift(...new Array(TET_W).fill(0));
      cleared++; r++;
    }
  }
  if (cleared > 0) {
    const pts = [0, 100, 300, 500, 800][cleared] || 800;
    tetScore += pts; tetLines += cleared;
    if (tetScore > (S.pet.best_tetris || 0)) S.pet.best_tetris = tetScore;
    sfx('win');
  } else {
    tetScore += 5; sfx('click');
  }
  tetSpawn();
}

function tetMove(dx, dy) {
  if (!tetRun || tetOver || !tetCur) return false;
  if (!tetCollides(tetCur.x + dx, tetCur.y + dy, tetCur.mat)) {
    tetCur.x += dx; tetCur.y += dy; lcdDirty = true; return true;
  }
  if (dy > 0) tetLock();
  return false;
}

function tetRotate() {
  if (!tetRun || tetOver || !tetCur) return;
  const m = tetCur.mat, R = m.length, C = m[0].length;
  const rot = Array.from({ length: C }, (_, c) => Array.from({ length: R }, (_, r) => m[R - 1 - r][c]));
  for (const kick of [0, -1, 1, -2, 2]) {
    if (!tetCollides(tetCur.x + kick, tetCur.y, rot)) {
      tetCur.x += kick; tetCur.mat = rot; sfx('click'); lcdDirty = true; return;
    }
  }
}

function tetHardDrop() {
  if (!tetRun || tetOver || !tetCur) return;
  while (!tetCollides(tetCur.x, tetCur.y + 1, tetCur.mat)) { tetCur.y++; tetScore += 2; }
  tetLock();
}

// --- MINESWEEPER / DÒ MÌN (Configurable Grid + Chording + Right-Click) ---
function initMines(w, h, total) {
  if (typeof w === 'number' && w >= 6) MIN_W = w;
  if (typeof h === 'number' && h >= 6) MIN_H = h;
  if (typeof total === 'number' && total >= 5) MIN_TOTAL = Math.min(total, MIN_W * MIN_H - 9);
  const n = MIN_W * MIN_H;
  minMines = new Array(n).fill(false);
  minRev   = new Array(n).fill(false);
  minFlags = new Array(n).fill(false);
  minNums  = new Array(n).fill(0);
  minInit = false; minFlagMode = false; minWon = false; minOver = false; minBoomIdx = -1;
  lcdDirty = true;
}

function placeMinesSafe(safeR, safeC) {
  let placed = 0;
  let guard = 0;
  while (placed < MIN_TOTAL && guard++ < 50000) {
    const r = Math.floor(Math.random() * MIN_H), c = Math.floor(Math.random() * MIN_W);
    const idx = r * MIN_W + c;
    if (minMines[idx]) continue;
    if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
    minMines[idx] = true; placed++;
  }
  for (let r = 0; r < MIN_H; r++) {
    for (let c = 0; c < MIN_W; c++) {
      if (minMines[r * MIN_W + c]) continue;
      let cnt = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < MIN_H && nc >= 0 && nc < MIN_W && minMines[nr * MIN_W + nc]) cnt++;
      }
      minNums[r * MIN_W + c] = cnt;
    }
  }
  minInit = true;
}

function _revealMineFlood(startR, startC) {
  const idx = startR * MIN_W + startC;
  if (minRev[idx] || minFlags[idx]) return false;
  if (!minInit) placeMinesSafe(startR, startC);
  if (minMines[idx]) {
    minOver = true; minBoomIdx = idx;
    for (let i = 0; i < minMines.length; i++) if (minMines[i]) minRev[i] = true;
    clearSavedGame('mines');
    sfx('fail'); lcdDirty = true;
    return true;
  }
  const q = [[startR, startC]];
  while (q.length) {
    const [cr, cc] = q.pop();
    const ci = cr * MIN_W + cc;
    if (minRev[ci] || minFlags[ci]) continue;
    minRev[ci] = true;
    if (minNums[ci] === 0) {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = cr + dr, nc = cc + dc;
        if (nr >= 0 && nr < MIN_H && nc >= 0 && nc < MIN_W && !minRev[nr * MIN_W + nc] && !minFlags[nr * MIN_W + nc]) {
          q.push([nr, nc]);
        }
      }
    }
  }
  return true;
}

function _checkMinesWin() {
  if (minOver || minWon) return;
  let unrevSafe = 0;
  for (let i = 0; i < minMines.length; i++) if (!minMines[i] && !minRev[i]) unrevSafe++;
  if (unrevSafe === 0) {
    minWon = true; sfx('win');
    clearSavedGame('mines');
    S.pet.best_mines = (S.pet.best_mines || 0) + 1;
    runBackend('play mines 1');
  }
}

function chordMineCell(r, c) {
  if (minWon || minOver || minSetupMode) return;
  const idx = r * MIN_W + c;
  if (!minRev[idx] || minNums[idx] <= 0) return;
  let adjFlags = 0;
  const unrevNeighbors = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= MIN_H || nc < 0 || nc >= MIN_W) continue;
      const ni = nr * MIN_W + nc;
      if (minFlags[ni]) adjFlags++;
      else if (!minRev[ni]) unrevNeighbors.push([nr, nc]);
    }
  }
  if (adjFlags !== minNums[idx] || unrevNeighbors.length === 0) return;
  let openedAny = false;
  for (const [nr, nc] of unrevNeighbors) {
    if (_revealMineFlood(nr, nc)) openedAny = true;
    if (minOver) break;
  }
  if (openedAny && !minOver) {
    sfx('click');
    _checkMinesWin();
    lcdDirty = true;
  }
}

function clickMineCell(r, c) {
  if (minWon || minOver || minSetupMode) return;
  const idx = r * MIN_W + c;
  // Left Click on opened numbered cell -> Chording!
  if (minRev[idx]) {
    if (minNums[idx] > 0) chordMineCell(r, c);
    return;
  }
  if (minFlags[idx]) return;
  if (_revealMineFlood(r, c) && !minOver) {
    sfx('click');
    _checkMinesWin();
    lcdDirty = true;
  }
}

function rightClickMineCell(r, c) {
  if (minWon || minOver || minSetupMode) return;
  const idx = r * MIN_W + c;
  if (!minRev[idx]) {
    // Unopened cell: toggle flag (Đặt cờ / Bỏ cờ)
    minFlags[idx] = !minFlags[idx];
    sfx('click');
    lcdDirty = true;
  } else {
    // Opened cell: remove adjacent flags if any (Bỏ cờ)
    let changed = false;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < MIN_H && nc >= 0 && nc < MIN_W) {
        const ni = nr * MIN_W + nc;
        if (!minRev[ni] && minFlags[ni]) { minFlags[ni] = false; changed = true; }
      }
    }
    if (changed) { sfx('click'); lcdDirty = true; }
  }
}

function _hitMineCellFromUV(u, v) {
  if (screen !== 'mines' || minSetupMode) return null;
  const lx = u * W, ly = (1 - v) * H;
  const { ox, oy, cell, bw, bh } = _minBoardRect;
  if (lx < ox || lx >= ox + bw || ly < oy || ly >= oy + bh) return null;
  const c = Math.floor((lx - ox) / cell);
  const r = Math.floor((ly - oy) / cell);
  if (r < 0 || r >= MIN_H || c < 0 || c >= MIN_W) return null;
  return { r, c };
}

// ============================================================
// GAME GUARD (30-min work-hours scold) & AUTO-SAVE / RESUME
// ============================================================
const LS_SAVED_GAMES = 'mochi_saved_games_v1';
const ALL_GAME_SCREENS = ['guess', 'dino', 'catch', 'pop', 'snake', 'flappy', 'g2048', 'sudoku', 'tetris', 'mines'];
const SAVEABLE_GAMES = ['g2048', 'sudoku', 'tetris', 'mines', 'snake'];
const GAME_ROASTS = [
  'Đ*t mẹ mày chơi liên tục {M} phút trong giờ làm rồi đấy! Deadline sắp dí tới mông rồi, tắt game làm việc đi!',
  'Vãi cả nồi, {M} phút cày game rồi chưa ngẩng đầu lên à? Sếp đi ngang bây giờ lại khóc!',
  'Mẹ nó chứ, task còn đống kia mà ngồi bấm {M} phút không biết chán hả mày? Dẹp ngay!',
  'Chơi cái đ*o gì mà tận {M} phút liên tục vậy trời? Lưu game lại rồi cày KPI đi bạn ơi!',
  'Cảnh báo lần {N}: đã {M} phút trôi qua rồi đấy! Bộ tính ăn lương bằng điểm game hả mày?',
];
const gameGuard = {
  playSec: 0,
  awaySec: 0,
  nextWarnAt: 1800, // 30 minutes
  ignoreCount: 0,
  active: false,
  pausedGame: '',
  roastText: '',
  lastTickAt: 0,
};

let _savedGamesMem = null;
let _savedGamesPushTimer = null;
let _prevScreenForSave = '';
let _lastAutoSaveAt = 0;

function loadSavedGamesMap() {
  if (_savedGamesMem && typeof _savedGamesMem === 'object') return _savedGamesMem;
  try {
    const raw = localStorage.getItem(LS_SAVED_GAMES);
    const obj = raw ? JSON.parse(raw) : {};
    _savedGamesMem = (obj && typeof obj === 'object') ? obj : {};
  } catch (_) {
    _savedGamesMem = {};
  }
  return _savedGamesMem;
}
function flushSavedGamesToBackend(immediate = false) {
  const doPush = () => {
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const jsonStr = JSON.stringify(loadSavedGamesMap());
        window.ps.run('save_games ' + jsonStr);
      } catch (_) {}
    }
  };
  if (immediate) { clearTimeout(_savedGamesPushTimer); doPush(); return; }
  clearTimeout(_savedGamesPushTimer);
  _savedGamesPushTimer = setTimeout(doPush, 350);
}
async function hydrateSavedGamesFromBackend() {
  if (!(window.ps && typeof window.ps.run === 'function')) return;
  try {
    const res = await window.ps.run('load_games');
    const d = res && res.json ? res.json : null;
    if (d && d.ok && d.games && typeof d.games === 'object') {
      const cur = loadSavedGamesMap();
      let changed = false;
      for (const [k, v] of Object.entries(d.games)) {
        if (!v || !v.data) continue;
        const localTs = (cur[k] && cur[k].savedAt) || 0;
        if ((v.savedAt || 0) >= localTs) {
          cur[k] = v;
          changed = true;
        }
      }
      if (changed) {
        _savedGamesMem = cur;
        try { localStorage.setItem(LS_SAVED_GAMES, JSON.stringify(cur)); } catch (_) {}
        lcdDirty = true;
      }
    }
  } catch (_) {}
}
function writeSavedGamesMap(map, immediate = false) {
  _savedGamesMem = (map && typeof map === 'object') ? map : {};
  try { localStorage.setItem(LS_SAVED_GAMES, JSON.stringify(_savedGamesMem)); } catch (_) {}
  flushSavedGamesToBackend(immediate);
}
function hasSavedGame(id) {
  const m = loadSavedGamesMap();
  return Boolean(m && m[id] && m[id].data);
}
window.addEventListener('beforeunload', () => {
  if (SAVEABLE_GAMES.includes(screen)) saveCurrentGameState(screen);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && SAVEABLE_GAMES.includes(screen)) saveCurrentGameState(screen);
});

function clearSavedGame(id) {
  const m = loadSavedGamesMap();
  if (m[id]) { delete m[id]; writeSavedGamesMap(m, true); }
}
function saveCurrentGameState(id) {
  if (!SAVEABLE_GAMES.includes(id)) return false;
  let data = null;
  if (id === 'g2048' && !g2048Over && g2048Grid.length) {
    data = { g2048Grid, g2048Score, g2048Over, g2048Won };
  } else if (id === 'sudoku' && !sudOver && !sudWon && sudGrid.length) {
    data = { sudGrid, sudSol, sudFixed, sudNotes, sudNoteMode, sudSel, sudMistakes, sudWon, sudOver, sudDiff, sudScore, sudElapsedSec };
  } else if (id === 'tetris' && !tetOver && tetBoard.length) {
    data = { tetBoard, tetCur, tetNext, tetScore, tetLines, tetOver, tetAcc };
  } else if (id === 'mines' && !minOver && !minWon && minInit) {
    data = { MIN_W, MIN_H, MIN_TOTAL, minGridPreset, minDiffPreset, minMines, minRev, minFlags, minNums, minInit, minWon, minOver, minBoomIdx };
  } else if (id === 'snake' && snakeRun && snakeBody.length) {
    data = { snakeBody, snakeDir, snakeNextDir, snakeFood, snakeScore, snakeTickAcc };
  }
  if (!data) { clearSavedGame(id); return false; }
  const m = loadSavedGamesMap();
  m[id] = { id, savedAt: Date.now(), data: JSON.parse(JSON.stringify(data)) };
  writeSavedGamesMap(m, true);
  return true;
}
function restoreSavedGameState(id) {
  const m = loadSavedGamesMap();
  const entry = m[id];
  if (!entry || !entry.data) return false;
  const d = entry.data;
  if (id === 'g2048' && Array.isArray(d.g2048Grid)) {
    g2048Grid = d.g2048Grid; g2048Score = d.g2048Score || 0; g2048Over = false; g2048Won = Boolean(d.g2048Won);
    return true;
  }
  if (id === 'sudoku' && Array.isArray(d.sudGrid)) {
    sudGrid = d.sudGrid; sudSol = d.sudSol; sudFixed = d.sudFixed;
    sudNotes = d.sudNotes || []; sudNoteMode = Boolean(d.sudNoteMode);
    sudSel = d.sudSel || { r: 0, c: 0 }; sudMistakes = d.sudMistakes || 0; sudWon = false; sudOver = false;
    sudDiff = d.sudDiff || 'medium'; sudScore = d.sudScore || 0;
    sudElapsedSec = d.sudElapsedSec || 0; sudLastTickAt = performance.now();
    sudPaused = false; sudSetupMode = false; sudLastReward = 0; sudNewRecord = false;
    return true;
  }
  if (id === 'tetris' && Array.isArray(d.tetBoard)) {
    tetBoard = d.tetBoard; tetCur = d.tetCur; tetNext = d.tetNext || 0;
    tetScore = d.tetScore || 0; tetLines = d.tetLines || 0; tetOver = false; tetAcc = d.tetAcc || 0; tetRun = true;
    return true;
  }
  if (id === 'mines' && Array.isArray(d.minMines)) {
    if (d.MIN_W && d.MIN_H && d.minMines.length === d.MIN_W * d.MIN_H) {
      MIN_W = d.MIN_W; MIN_H = d.MIN_H; MIN_TOTAL = d.MIN_TOTAL || 24;
      minGridPreset = d.minGridPreset || 'md'; minDiffPreset = d.minDiffPreset || 'med';
    }
    minMines = d.minMines; minRev = d.minRev; minFlags = d.minFlags; minNums = d.minNums;
    minInit = Boolean(d.minInit); minWon = false; minOver = false; minBoomIdx = -1; minSetupMode = false;
    return true;
  }
  if (id === 'snake' && Array.isArray(d.snakeBody) && d.snakeBody.length) {
    snakeBody = d.snakeBody; snakeDir = d.snakeDir || { x: 1, y: 0 }; snakeNextDir = d.snakeNextDir || { x: 1, y: 0 };
    snakeFood = d.snakeFood || { x: 10, y: 6 }; snakeScore = d.snakeScore || 0; snakeTickAcc = 0; snakeRun = true;
    return true;
  }
  return false;
}

function isWorkHoursForGameGuard() {
  if (focusEndEpoch > Date.now() / 1000) return true;
  const d = new Date();
  const day = d.getDay(); // 1..5 = Mon..Fri
  if (day === 0 || day === 6) return false;
  const mins = d.getHours() * 60 + d.getMinutes();
  return mins >= 8 * 60 + 30 && mins <= 18 * 60;
}

function tickGameGuard(now) {
  if (!gameGuard.lastTickAt) { gameGuard.lastTickAt = now; return; }
  const dtSec = Math.min(2.0, Math.max(0, (now - gameGuard.lastTickAt) / 1000));
  gameGuard.lastTickAt = now;
  if (gameGuard.active) return;

  const inGame = ALL_GAME_SCREENS.includes(screen);
  if (inGame && isWorkHoursForGameGuard()) {
    gameGuard.playSec += dtSec;
    gameGuard.awaySec = 0;
    if (gameGuard.playSec >= gameGuard.nextWarnAt) {
      gameGuard.active = true;
      gameGuard.pausedGame = screen;
      const mins = Math.max(30, Math.round(gameGuard.playSec / 60));
      const tpl = GAME_ROASTS[(gameGuard.ignoreCount + Math.floor(Math.random() * GAME_ROASTS.length)) % GAME_ROASTS.length];
      gameGuard.roastText = tpl.replace('{M}', String(mins)).replace('{N}', String(gameGuard.ignoreCount + 1));
      // Pause live loops cleanly so user never dies while reading roast
      dinoRun = false; catchRun = false; popRun = false; snakeRun = false; flappyRun = false; tetRun = false;
      sfx('fail');
      lcdDirty = true; lastLcdDraw = 0;
    }
  } else if (!inGame) {
    gameGuard.awaySec += dtSec;
    if (gameGuard.awaySec >= 300) {
      gameGuard.playSec = 0;
      gameGuard.nextWarnAt = 1800;
      gameGuard.ignoreCount = 0;
    }
  }
}

function drawMorningBriefOverlay() {
  if (!morningBriefPopup.active || gameGuard.active) return;
  const brief = morningBriefPopup.data || MOCHI_CORE_STATE.morning_brief || {};
  const mode = (morningBriefPopup.mode === 'evening' || brief.mode === 'evening') ? 'evening' : 'morning';
  const isEve = mode === 'evening';
  ctx.save();
  ctx.fillStyle = 'rgba(7, 10, 18, 0.74)';
  ctx.fillRect(0, 0, W, H);

  // Generous modal footprint on 600x380 LCD so typography & cards breathe cleanly
  const cw = 548, ch = 324, cx = Math.round((W - cw) / 2), cy = Math.round((H - ch) / 2);
  drawPixelCardBox(cx, cy, cw, ch, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(0,0,0,0.45)', 5);

  // Header bar: sunrise amber (morning) vs sunset indigo (17:00)
  const hdrH = 44;
  px(cx + 2, cy + 2, cw - 4, hdrH, isEve ? '#4f46e5' : '#d97706');
  px(cx + 2, cy + 2 + hdrH, cw - 4, 2, '#2b221a');

  ctx.fillStyle = '#ffffff'; ctx.font = `900 17px ${SANS}`;
  ctx.fillText(isEve ? '🌇 NHẮC VIỆC CUỐI NGÀY (17:00)' : '☀️ NHẮC VIỆC ĐẦU NGÀY', cx + 16, cy + 30);

  const dateLbl = brief.date_label || (brief.date_key ? brief.date_key.slice(5).split('-').reverse().join('/') : 'Hôm nay');
  ctx.font = `800 13px ${SANS}`;
  const dw = Math.ceil(ctx.measureText(dateLbl).width) + 18;
  drawPixelCardBox(
    cx + cw - dw - 48, cy + 10, dw, 26,
    isEve ? '#312e81' : '#92400e',
    isEve ? '#1e1b4b' : '#451a03',
    null, 'rgba(0,0,0,0.2)', 1
  );
  ctx.fillStyle = isEve ? '#e0e7ff' : '#fef3c7';
  ctx.fillText(dateLbl, cx + cw - dw - 39, cy + 28);

  // Close X button
  const closeBtn = {
    id: 'mb_close',
    x: cx + cw - 38, y: cy + 10, w: 26, h: 26,
    action: () => { sfx('click'); dismissMorningBrief(mode); }
  };
  const hClose = hoveredHotspotId === closeBtn.id;
  drawPixelCardBox(
    closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h,
    isEve ? (hClose ? '#4338ca' : '#312e81') : (hClose ? '#b45309' : '#78350f'),
    isEve ? '#1e1b4b' : '#451a03',
    null, null, 1
  );
  ctx.fillStyle = isEve ? '#e0e7ff' : '#fffbeb'; ctx.font = `900 15px ${SANS}`;
  ctx.fillText('×', closeBtn.x + 8, closeBtn.y + 18);

  // 3 clear, scannable Key Number Cards (Big numeral + plain Vietnamese label, zero cryptic jargon!)
  const overdueCnt = Number(brief.overdue_count || 0);
  const dueTodayCnt = Number(brief.due_today_count || 0);
  const loggedTodayCnt = Number(brief.logged_today_count || 0);
  const openCnt = Number(brief.open_count || 0);
  const missingEstCnt = Number(brief.missing_est_count || 0);

  const statY = cy + hdrH + 12, statH = 56, statGap = 10;
  const statW = Math.floor((cw - 28 - statGap * 2) / 3);
  const stats = [
    {
      num: String(overdueCnt),
      label: 'Trễ hạn',
      sub: overdueCnt > 0 ? 'cần xử lý' : 'ổn định',
      bg: overdueCnt > 0 ? '#fef2f2' : '#f8fafc',
      bd: overdueCnt > 0 ? '#dc2626' : '#cbd5e1',
      nc: overdueCnt > 0 ? '#b91c1c' : '#64748b',
      tc: overdueCnt > 0 ? '#991b1b' : '#475569',
      subBg: overdueCnt > 0 ? '#fee2e2' : '#e2e8f0',
    },
    {
      num: String(dueTodayCnt),
      label: 'Hạn hôm nay',
      sub: dueTodayCnt > 0 ? 'ưu tiên' : 'trống',
      bg: dueTodayCnt > 0 ? '#fffbeb' : '#f8fafc',
      bd: dueTodayCnt > 0 ? '#d97706' : '#cbd5e1',
      nc: dueTodayCnt > 0 ? '#b45309' : '#64748b',
      tc: dueTodayCnt > 0 ? '#92400e' : '#475569',
      subBg: dueTodayCnt > 0 ? '#fef3c7' : '#e2e8f0',
    },
    {
      num: String(openCnt),
      label: 'Việc đang mở',
      sub: loggedTodayCnt > 0 ? `+${loggedTodayCnt} mới` : (isEve ? 'còn tồn' : 'chưa log mới'),
      bg: loggedTodayCnt > 0 ? '#f0fdf4' : '#f0f9ff',
      bd: loggedTodayCnt > 0 ? '#16a34a' : '#0284c7',
      nc: loggedTodayCnt > 0 ? '#15803d' : '#0369a1',
      tc: loggedTodayCnt > 0 ? '#166534' : '#075985',
      subBg: loggedTodayCnt > 0 ? '#dcfce7' : '#e0f2fe',
    },
  ];
  stats.forEach((st, idx) => {
    const sx = cx + 14 + idx * (statW + statGap);
    drawPixelCardBox(sx, statY, statW, statH, st.bg, st.bd, null, null, 2);
    // Big bold KPI numeral
    ctx.fillStyle = st.nc; ctx.font = `900 24px ${SANS}`;
    ctx.fillText(st.num, sx + 12, statY + 30);
    // Compact status pill next to numeral
    ctx.font = `800 10px ${SANS}`;
    const sw = Math.ceil(ctx.measureText(st.sub).width) + 10;
    px(sx + statW - sw - 8, statY + 11, sw, 17, st.subBg);
    ctx.fillStyle = st.tc;
    ctx.fillText(st.sub, sx + statW - sw - 3, statY + 23);
    // Plain clear label below
    ctx.fillStyle = st.tc; ctx.font = `800 12px ${SANS}`;
    ctx.fillText(st.label, sx + 12, statY + 48);
  });

  // Build readable, concise action items
  const items = [];
  if (overdueCnt > 0) {
    const titles = (brief.overdue_titles || []).slice(0, 2).join(', ');
    items.push({
      icon: '⚠️',
      bar: '#dc2626',
      bg: '#fef2f2',
      col: '#991b1b',
      text: titles ? `Trễ hạn (${overdueCnt}): ${titles}` : `Có ${overdueCnt} việc đã quá hạn cần xử lý sớm.`,
    });
  }
  if (dueTodayCnt > 0) {
    const titles = (brief.due_today_titles || []).slice(0, 2).join(', ');
    items.push({
      icon: '⏰',
      bar: '#d97706',
      bg: '#fffbeb',
      col: '#92400e',
      text: titles ? `Hạn hôm nay (${dueTodayCnt}): ${titles}` : `Có ${dueTodayCnt} việc đến hạn trong hôm nay.`,
    });
  }
  if (isEve) {
    if (openCnt > 0) {
      items.push({
        icon: '🌇',
        bar: '#4f46e5',
        bg: '#eef2ff',
        col: '#3730a3',
        text: `Đã 17:00! Còn ${openCnt} việc đang mở — cập nhật tiến độ trước khi nghỉ nhé.`,
      });
    } else {
      items.push({
        icon: '🎉',
        bar: '#16a34a',
        bg: '#f0fdf4',
        col: '#166534',
        text: 'Hôm nay đã hoàn thành hết việc mở — yên tâm nghỉ ngơi thôi!',
      });
    }
  } else if (loggedTodayCnt === 0) {
    items.push({
      icon: '📝',
      bar: '#0284c7',
      bg: '#f0f9ff',
      col: '#075985',
      text: 'Hôm nay chưa log việc mới — nhớ log sớm để Mochi theo dõi tiến độ nhé.',
    });
  } else {
    items.push({
      icon: '✅',
      bar: '#16a34a',
      bg: '#f0fdf4',
      col: '#166534',
      text: `Đã log ${loggedTodayCnt} việc hôm nay. Cập nhật thêm nếu phát sinh việc mới nhé.`,
    });
  }
  if (missingEstCnt > 0) {
    items.push({
      icon: '📏',
      bar: '#6366f1',
      bg: '#eef2ff',
      col: '#3730a3',
      text: `Có ${missingEstCnt} việc đang mở chưa nhập Est — bổ sung để tính KPI chuẩn.`,
    });
  } else if (brief.top_nudge_msg) {
    items.push({
      icon: '🔔',
      bar: '#64748b',
      bg: '#f8fafc',
      col: '#334155',
      text: `Nhắc việc: ${brief.top_nudge_msg}`,
    });
  }

  // Render larger, card-styled checklist items filling the body comfortably
  const listBoxY = statY + statH + 10;
  const listBoxH = ch - (listBoxY - cy) - 62;
  drawPixelCardBox(cx + 14, listBoxY, cw - 28, listBoxH, '#fffdf7', '#d6cfc2', null, null, 1);

  let curY = listBoxY + 8;
  const maxY = listBoxY + listBoxH - 6;
  const rowPadX = 12;
  const textMaxW = cw - 66;
  items.slice(0, 3).forEach((it) => {
    ctx.font = `700 14.5px ${SANS}`;
    const wrapped = wrapPixelLines(`${it.icon} ${it.text}`, textMaxW, 2);
    const rowH = Math.max(38, wrapped.length * 20 + 14);
    if (curY + rowH > maxY + 4) return;
    px(cx + 22, curY, cw - 44, rowH, it.bg);
    px(cx + 22, curY, 4, rowH, it.bar);
    ctx.fillStyle = it.col;
    const startTextY = curY + (wrapped.length === 1 ? Math.round(rowH / 2 + 5) : 21);
    wrapped.forEach((ln, li) => {
      ctx.fillText(ln, cx + 22 + rowPadX, startTextY + li * 20);
    });
    curY += rowH + 8;
  });

  // 3 Action Buttons: "💬 Log việc ngay" | "📋 Xem Task" (opens THEO DÕI -> Việc!) | "Để sau"
  const btnY = cy + ch - 52, btnH = 40, gap = 10;
  const innerW = cw - 28;
  const w1 = Math.floor(innerW * 0.41);
  const w2 = Math.floor(innerW * 0.35);
  const w3 = innerW - w1 - w2 - gap * 2;

  const bLog = {
    id: 'mb_log',
    x: cx + 14, y: btnY, w: w1, h: btnH,
    action: () => {
      sfx('win');
      dismissMorningBrief(mode);
      doAiTalk();
    }
  };
  const bTask = {
    id: 'mb_task',
    x: cx + 14 + w1 + gap, y: btnY, w: w2, h: btnH,
    action: () => {
      sfx('click');
      dismissMorningBrief(mode);
      nudgeLogTab = 'tasks';
      selectedTaskGroupKey = null;
      taskBoardPage = 0;
      nudgeLogPage = 0;
      screen = 'nudge_log';
      if (typeof MochiCoreBridge !== 'undefined' && typeof MochiCoreBridge.getContext === 'function') {
        MochiCoreBridge.getContext().catch(() => {});
      }
      lcdDirty = true;
      lastLcdDraw = 0;
    }
  };
  const bLater = {
    id: 'mb_later',
    x: cx + 14 + w1 + gap + w2 + gap, y: btnY, w: w3, h: btnH,
    action: () => {
      sfx('click');
      dismissMorningBrief(mode);
    }
  };

  touchHotspots.length = 0; // block clicks behind overlay
  touchHotspots.push(closeBtn, bLog, bTask, bLater);

  const drawBtn = (b, bg, bgH, bd, label) => {
    const hov = hoveredHotspotId === b.id;
    drawPixelCardBox(b.x, b.y, b.w, b.h, hov ? bgH : bg, bd, null, 'rgba(0,0,0,0.2)', 2);
    ctx.fillStyle = '#ffffff'; ctx.font = `800 14px ${SANS}`;
    ctx.fillText(label, b.x + Math.round((b.w - ctx.measureText(label).width) / 2), b.y + 25);
  };
  drawBtn(bLog, '#0d9488', '#14b8a6', '#115e59', isEve ? '💬 Chốt việc ngay' : '💬 Log việc ngay');
  drawBtn(bTask, '#4f46e5', '#6366f1', '#312e81', '📋 Xem Task');
  drawBtn(bLater, '#475569', '#64748b', '#1e293b', 'Để sau');

  ctx.restore();
}

function drawGameGuardOverlay() {
  if (!gameGuard.active) return;
  ctx.save();
  ctx.fillStyle = 'rgba(7, 10, 18, 0.78)';
  ctx.fillRect(0, 0, W, H);

  const cw = 480, ch = 224, cx = Math.round((W - cw) / 2), cy = Math.round((H - ch) / 2);
  drawPixelCardBox(cx, cy, cw, ch, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(0,0,0,0.45)', 5);
  px(cx + 2, cy + 2, cw - 4, 40, '#dc2626');
  px(cx + 2, cy + 42, cw - 4, 2, '#2b221a');

  ctx.fillStyle = '#ffffff'; ctx.font = `900 16px ${SANS}`;
  ctx.fillText('💢 DỪNG LẠI ĐI MÁ!', cx + 16, cy + 28);
  const mins = Math.max(30, Math.round(gameGuard.playSec / 60));
  const bTxt = `${mins} phút liên tục`;
  ctx.font = `800 11px ${SANS}`;
  const bw = Math.ceil(ctx.measureText(bTxt).width) + 16;
  drawPixelCardBox(cx + cw - bw - 14, cy + 10, bw, 22, '#991b1b', '#450a0a', null, 'rgba(0,0,0,0.2)', 1);
  ctx.fillStyle = '#fecaca';
  ctx.fillText(bTxt, cx + cw - bw - 6, cy + 25);

  // Roast message wrapped nicely
  ctx.fillStyle = '#1e293b'; ctx.font = `800 16px ${SANS}`;
  const lines = wrapPixelLines(gameGuard.roastText, cw - 44, 4);
  let ty = cy + 82 + (lines.length <= 2 ? 12 : 0);
  lines.forEach((ln) => {
    ctx.fillText(ln, cx + 22, ty);
    ty += 24;
  });

  // Two buttons: "Kệ tao mày" | "Ok mình sẽ làm việc"
  const btnY = cy + ch - 56, btnH = 40, gap = 12;
  const w1 = Math.floor((cw - 44 - gap) * 0.42);
  const w2 = cw - 44 - gap - w1;
  const b1 = { id: 'gg_ignore', x: cx + 22, y: btnY, w: w1, h: btnH, action: () => {
    sfx('click');
    gameGuard.active = false;
    gameGuard.ignoreCount += 1;
    gameGuard.nextWarnAt = gameGuard.playSec + 900; // snooze 15 min
    const g = gameGuard.pausedGame;
    if (g === 'snake') snakeRun = true;
    else if (g === 'tetris') tetRun = true;
    else if (g === 'dino') dinoRun = true;
    else if (g === 'flappy') flappyRun = true;
    else if (g === 'catch') catchRun = true;
    else if (g === 'pop') popRun = true;
    lcdDirty = true; lastLcdDraw = 0;
  } };
  const b2 = { id: 'gg_work', x: cx + 22 + w1 + gap, y: btnY, w: w2, h: btnH, action: () => {
    sfx('win');
    const saved = saveCurrentGameState(gameGuard.pausedGame);
    gameGuard.active = false;
    gameGuard.playSec = 0;
    gameGuard.nextWarnAt = 1800;
    gameGuard.ignoreCount = 0;
    goHome();
    showSpeech(saved ? 'Đã lưu game rồi! Giỏi lắm, quay lại làm việc đi 💪' : 'Tốt lắm! Quay lại cày task đi nhé 💪', 4200);
  } };
  touchHotspots.length = 0; // block clicks behind overlay
  touchHotspots.push(b1, b2);

  const h1 = hoveredHotspotId === b1.id, h2 = hoveredHotspotId === b2.id;
  drawPixelCardBox(b1.x, b1.y, b1.w, b1.h, h1 ? '#475569' : '#334155', '#0f172a', null, 'rgba(0,0,0,0.2)', 2);
  ctx.fillStyle = '#f8fafc'; ctx.font = `800 13px ${SANS}`;
  const t1 = 'Kệ tao mày';
  ctx.fillText(t1, b1.x + Math.round((b1.w - ctx.measureText(t1).width) / 2), b1.y + 25);

  drawPixelCardBox(b2.x, b2.y, b2.w, b2.h, h2 ? '#14b8a6' : '#0f766e', '#2b221a', 'rgba(255,255,255,0.2)', 'rgba(0,0,0,0.2)', 2);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 13px ${SANS}`;
  const t2 = 'Ok mình sẽ làm việc';
  ctx.fillText(t2, b2.x + Math.round((b2.w - ctx.measureText(t2).width) / 2), b2.y + 25);
  ctx.restore();
}

function startGame(id) {
  sfx('click');
  S.pet.sleeping = false;
  dinoRun = false; catchRun = false; popRun = false; snakeRun = false; flappyRun = false; tetRun = false;
  if (id === 'guess') { screen = 'guess'; gRound = 0; gWins = 0; gActual = null; }
  else if (id === 'dino') { screen = 'dino'; dinoY = 0; dinoVy = 0; dinoScore = 0; cacti = [W + 28]; dinoRun = true; }
  else if (id === 'catch') { screen = 'catch'; catchX = petX; catchScore = 0; catchDrops = []; catchEndAt = performance.now() + 15000; catchRun = true; }
  else if (id === 'snake') {
    screen = 'snake';
    if (!restoreSavedGameState('snake')) {
      snakeBody = [{ x: 8, y: 6 }, { x: 7, y: 6 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
      snakeDir = { x: 1, y: 0 }; snakeNextDir = { x: 1, y: 0 };
      snakeScore = 0; snakeTickAcc = 0; snakeRun = true;
      spawnSnakeFood();
    }
  }
  else if (id === 'g2048') {
    screen = 'g2048'; if (!restoreSavedGameState('g2048')) init2048();
  }
  else if (id === 'sudoku') {
    screen = 'sudoku'; sudSetupMode = true; lcdDirty = true;
  }
  else if (id === 'tetris') {
    screen = 'tetris'; if (!restoreSavedGameState('tetris')) initTetris();
  }
  else if (id === 'mines') {
    screen = 'mines'; minSetupMode = true; lcdDirty = true;
  }
  else if (id === 'flappy') {
    screen = 'flappy';
    flappyY = 205; flappyVy = 0; flappyScore = 0; flappyScroll = 0;
    flappyStarted = false; flappyRun = true;
    flappyPipes = [
      { x: W + 80,  gapY: 196, gapH: 144, passed: false },
      { x: W + 305, gapY: 164, gapH: 144, passed: false },
      { x: W + 530, gapY: 222, gapH: 144, passed: false },
    ];
  }
  else { screen = 'pop'; popStars = []; popScore = 0; popEndAt = performance.now() + 12000; popRun = true; }
  updateHud();
}

function makeGuess(side) {
  if (gActual) return;
  gActual = Math.random() < 0.5 ? 'L' : 'R';
  gRevealUntil = performance.now() + 760;
  if (side === gActual) { gWins++; sfx('win'); } else sfx('fail');
}

function jumpDino() { if (dinoY <= 1) { dinoVy = 14.8; sfx('jump'); } }

function setPomodoroMinutes(m) {
  const next = Math.max(5, Math.min(25, m));
  if (next === focusMinutes) return;
  sfx('click');
  focusMinutes = next;
  saveLocalFocus(focusMinutes, focusEndEpoch, focusTotalSec);
  runBackend(`focus_set ${focusMinutes}`);
  lcdDirty = true;
}

function togglePauseFocus() {
  sfx('click');
  if (focusPausedRem > 0) {
    focusEndEpoch = Date.now() / 1000 + focusPausedRem;
    focusPausedRem = 0;
    saveLocalFocus(focusMinutes, focusEndEpoch, focusTotalSec);
    runBackend('focus_resume');
  } else if (focusEndEpoch > 0) {
    focusPausedRem = Math.max(1, focusEndEpoch - Date.now() / 1000);
    focusEndEpoch = 0;
    runBackend('focus_pause');
  }
  lcdDirty = true;
}

function adjustPomodoro(delta) { setPomodoroMinutes(focusMinutes + delta); }

function startFocus() {
  sfx('win');
  focusCompleting = false; focusPausedRem = 0;
  focusTotalSec = focusMinutes * 60;
  focusEndEpoch = Date.now() / 1000 + focusTotalSec;
  saveLocalFocus(focusMinutes, focusEndEpoch, focusTotalSec);
  screen = 'focus';
  lcdDirty = true;
  runBackend(`focus_start ${focusMinutes}`);
}

function cancelFocus() {
  sfx('click');
  focusEndEpoch = 0; focusTotalSec = 0; focusPausedRem = 0;
  saveLocalFocus(focusMinutes, 0, 0);
  screen = 'main';
  lcdDirty = true;
  runBackend('focus_cancel');
}

function finishFocus() {
  const mins = Math.max(5, Math.min(25, Math.round((focusTotalSec || focusMinutes * 60) / 60)));
  focusEndEpoch = 0; focusTotalSec = 0; focusCompleting = false; focusPausedRem = 0;
  saveLocalFocus(focusMinutes, 0, 0);
  screen = 'happy'; animUntil = performance.now() + 1400;
  sfx('win'); spawnParticles(petX, 240, 'spark', 14);
  runBackend(`focus_done ${mins}`);
}

function cycleAccessory() {
  const list = ['none', ...S.pet.accessories];
  shopAccIdx = (shopAccIdx + 1) % list.length;
  sfx('click'); runBackend(`equip ${list[shopAccIdx]}`);
}

function cycleTheme() {
  const bgs = S.pet.themes && S.pet.themes.length ? S.pet.themes : ['pastel'];
  shopBgIdx = (shopBgIdx + 1) % bgs.length;
  sfx('click'); runBackend(`equip_bg ${bgs[shopBgIdx]}`);
}

const chatInput = document.getElementById('chatInput');
const soundToggleBtn = document.getElementById('soundToggleBtn');

// Built-in Vietnamese Telex 2 engine (Unikey/EVKey Telex mở rộng — works inside WebKitGTK without external IME)
const TELEX_ROWS = [
  ['a','á','à','ả','ã','ạ'], // 0
  ['ă','ắ','ằ','ẳ','ẵ','ặ'], // 1
  ['â','ấ','ầ','ẩ','ẫ','ậ'], // 2
  ['e','é','è','ẻ','ẽ','ẹ'], // 3
  ['ê','ế','ề','ể','ễ','ệ'], // 4
  ['i','í','ì','ỉ','ĩ','ị'], // 5
  ['o','ó','ò','ỏ','õ','ọ'], // 6
  ['ô','ố','ồ','ổ','ỗ','ộ'], // 7
  ['ơ','ớ','ờ','ở','ỡ','ợ'], // 8
  ['u','ú','ù','ủ','ũ','ụ'], // 9
  ['ư','ứ','ừ','ử','ữ','ự'], // 10
  ['y','ý','ỳ','ỷ','ỹ','ỵ']  // 11
];
const TELEX_CHAR_MAP = {};
TELEX_ROWS.forEach((row, rIdx) => {
  row.forEach((ch, tIdx) => {
    TELEX_CHAR_MAP[ch] = { base: row[0], row: rIdx, tone: tIdx, upper: false };
    const up = ch.toUpperCase();
    TELEX_CHAR_MAP[up] = { base: row[0], row: rIdx, tone: tIdx, upper: true };
  });
});
const TELEX_TONE_KEY = { s: 1, f: 2, r: 3, x: 4, j: 5 };
const TELEX_WORD_RE = /[a-zA-ZàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ]+$/;

function telexCharFrom(rowIdx, toneIdx, upper) {
  const ch = TELEX_ROWS[rowIdx][toneIdx];
  return upper ? ch.toUpperCase() : ch;
}

// Compute the exact target vowel index for tone placement (chuẩn chính tả kiểu mới)
function telexFindToneTarget(chars) {
  const vIdx = [];
  for (let i = 0; i < chars.length; i++) {
    if (TELEX_CHAR_MAP[chars[i]]) vIdx.push(i);
  }
  if (vIdx.length === 0) return -1;

  let active = vIdx.slice();
  if (active.length >= 2) {
    const c0 = chars[0].toLowerCase();
    const c1 = chars[1].toLowerCase();
    if (c0 === 'q' && c1 === 'u' && active[0] === 1) active.shift();
    else if (c0 === 'g' && c1 === 'i' && active[0] === 1) active.shift();
  }
  if (active.length === 1) return active[0];

  // Special rule: ươ always puts tone on ơ
  for (let i = 0; i < active.length - 1; i++) {
    const a = TELEX_CHAR_MAP[chars[active[i]]];
    const b = TELEX_CHAR_MAP[chars[active[i + 1]]];
    if (a.row === 10 && b.row === 8) return active[i + 1];
  }

  // Any modified vowel (ă, â, ê, ô, ơ, ư) attracts the tone
  const mods = active.filter(idx => [1, 2, 4, 7, 8, 10].includes(TELEX_CHAR_MAP[chars[idx]].row));
  if (mods.length > 0) return mods[mods.length - 1];

  if (active.length === 2) {
    const hasCoda = active[1] < chars.length - 1;
    const pair = TELEX_CHAR_MAP[chars[active[0]]].base + TELEX_CHAR_MAP[chars[active[1]]].base;
    if (hasCoda || pair === 'oa' || pair === 'oe' || pair === 'uy') return active[1];
    return active[0];
  }
  // 3+ plain vowels (oai, oay, uya, uyu): middle vowel
  return active[1];
}

// Automatically reposition any existing tone mark after vowel/modifier/coda edits
function telexRebalanceTone(chars) {
  let existingTone = 0;
  for (let i = 0; i < chars.length; i++) {
    const inf = TELEX_CHAR_MAP[chars[i]];
    if (inf && inf.tone !== 0) {
      existingTone = inf.tone;
      chars[i] = telexCharFrom(inf.row, 0, inf.upper);
    }
  }
  if (existingTone > 0) {
    const tgt = telexFindToneTarget(chars);
    if (tgt >= 0) {
      const inf = TELEX_CHAR_MAP[chars[tgt]];
      chars[tgt] = telexCharFrom(inf.row, existingTone, inf.upper);
    }
  }
  return chars;
}

function processTelexChar(prefix, ch) {
  if (!ch || ch.length !== 1) return prefix + ch;

  // Telex 2 bracket shortcuts: [ -> ơ, { -> Ơ, ] -> ư, } -> Ư (with double-key undo)
  if (ch === '[' || ch === '{' || ch === ']' || ch === '}') {
    const isUpper = (ch === '{' || ch === '}');
    const targetRow = (ch === '[' || ch === '{') ? 8 : 10; // ơ or ư
    if (prefix.length > 0) {
      const prev = prefix[prefix.length - 1];
      const prevInfo = TELEX_CHAR_MAP[prev];
      if (prevInfo && prevInfo.row === targetRow && prevInfo.tone === 0) {
        return prefix.slice(0, -1) + ch;
      }
    }
    const mBr = prefix.match(TELEX_WORD_RE);
    const wChars = mBr ? Array.from(mBr[0]) : [];
    const bHead = mBr ? prefix.slice(0, prefix.length - mBr[0].length) : prefix;
    wChars.push(telexCharFrom(targetRow, 0, isUpper));
    telexRebalanceTone(wChars);
    return bHead + wChars.join('');
  }

  const m = prefix.match(TELEX_WORD_RE);
  const word = m ? m[0] : '';
  const head = m ? prefix.slice(0, prefix.length - word.length) : prefix;
  const low = ch.toLowerCase();
  const isUpperCh = (ch !== low && ch === ch.toUpperCase());
  const chars = Array.from(word);

  // Standalone 'w' / 'W' at start of word -> ư / Ư (Telex 2)
  if (low === 'w' && chars.length === 0) {
    return head + telexCharFrom(10, 0, isUpperCh);
  }
  if (chars.length === 0) return prefix + ch;

  // 1. Telex 2 free-order dd -> đ / Đ (leading 'd' anywhere in word, plus immediate đ + d -> dd undo)
  if (low === 'd') {
    const c0 = chars[0];
    if (c0 === 'd' || c0 === 'D') {
      chars[0] = (c0 === 'D') ? 'Đ' : 'đ';
      return head + chars.join('');
    }
    if ((c0 === 'đ' || c0 === 'Đ') && chars.length === 1) {
      chars[0] = (c0 === 'Đ') ? 'D' : 'd';
      return head + chars.join('') + ch;
    }
  }

  // 2. Telex 2: ư + o -> ươ automatically (e.g. nwoc -> nươc -> nước, twongf -> tường)
  if (low === 'o') {
    const last = chars[chars.length - 1];
    const lastInf = TELEX_CHAR_MAP[last];
    if (lastInf && lastInf.row === 10) {
      chars.push(telexCharFrom(8, 0, isUpperCh));
      telexRebalanceTone(chars);
      return head + chars.join('');
    }
  }

  // 3. Circumflex vowel modifiers: aa->â, ee->ê, oo->ô (with double-key undo + tone rebalance)
  if (low === 'a' || low === 'e' || low === 'o') {
    const targetRow = low === 'a' ? 2 : (low === 'e' ? 4 : 7); // â, ê, ô
    const plainRow = low === 'a' ? 0 : (low === 'e' ? 3 : 6);
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = TELEX_CHAR_MAP[chars[i]];
      if (!info) continue;
      if (info.row === plainRow) {
        chars[i] = telexCharFrom(targetRow, info.tone, info.upper);
        telexRebalanceTone(chars);
        return head + chars.join('');
      }
      if (info.row === targetRow) {
        chars[i] = telexCharFrom(plainRow, info.tone, info.upper);
        telexRebalanceTone(chars);
        return head + chars.join('') + ch;
      }
    }
  }

  // 4. Telex 2 'w': uo/ưo/uơ -> ươ, a->ă, o->ơ, u->ư, or standalone w after consonant -> ư (plus undo!)
  if (low === 'w') {
    // 4a. Handle uo / uơ / ưo -> ươ (and ươ + w -> uow undo)
    for (let i = chars.length - 2; i >= 0; i--) {
      const c1 = TELEX_CHAR_MAP[chars[i]];
      const c2 = TELEX_CHAR_MAP[chars[i + 1]];
      if (!c1 || !c2) continue;
      if ((c1.row === 9 || c1.row === 10) && (c2.row === 6 || c2.row === 8)) {
        if (c1.row === 10 && c2.row === 8) {
          chars[i] = telexCharFrom(9, c1.tone, c1.upper);
          chars[i + 1] = telexCharFrom(6, c2.tone, c2.upper);
          telexRebalanceTone(chars);
          return head + chars.join('') + ch;
        }
        chars[i] = telexCharFrom(10, c1.tone, c1.upper);
        chars[i + 1] = telexCharFrom(8, c2.tone, c2.upper);
        telexRebalanceTone(chars);
        return head + chars.join('');
      }
    }
    // 4b. Single vowel a/o/u -> ă/ơ/ư (and undo if already modified)
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = TELEX_CHAR_MAP[chars[i]];
      if (!info) continue;
      if (info.row === 0) { chars[i] = telexCharFrom(1, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 1) { chars[i] = telexCharFrom(0, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
      if (info.row === 6) { chars[i] = telexCharFrom(8, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 8) { chars[i] = telexCharFrom(6, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
      if (info.row === 9) { chars[i] = telexCharFrom(10, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 10) {
        // If 'ư' was created by standalone 'w' (e.g. w->ư, tw->tư) and user presses w again -> replace ư with w!
        if (i === chars.length - 1 && info.tone === 0 && (chars.length === 1 || !TELEX_CHAR_MAP[chars[i - 1]])) {
          chars[i] = ch;
          return head + chars.join('');
        }
        chars[i] = telexCharFrom(9, info.tone, info.upper);
        telexRebalanceTone(chars);
        return head + chars.join('') + ch;
      }
    }
    // 4c. Telex 2 standalone 'w' after consonant cluster with no vowels yet (e.g. tw -> tư, nw -> nư, trw -> trư)
    const hasAnyVowel = chars.some(c => Boolean(TELEX_CHAR_MAP[c]));
    if (!hasAnyVowel) {
      chars.push(telexCharFrom(10, 0, isUpperCh));
      return head + chars.join('');
    }
  }

  // 5. Tone marks: s, f, r, x, j and z (remove tone) — with clean single-key undo
  if (low === 'z' || TELEX_TONE_KEY[low]) {
    const vIdx = [];
    for (let i = 0; i < chars.length; i++) {
      if (TELEX_CHAR_MAP[chars[i]]) vIdx.push(i);
    }
    if (vIdx.length === 0) return prefix + ch;

    if (low === 'z') {
      let changed = false;
      for (const idx of vIdx) {
        const info = TELEX_CHAR_MAP[chars[idx]];
        if (info.tone !== 0) {
          chars[idx] = telexCharFrom(info.row, 0, info.upper);
          changed = true;
        }
      }
      return changed ? head + chars.join('') : prefix + ch;
    }

    const target = telexFindToneTarget(chars);
    if (target < 0) return prefix + ch;
    const toneNum = TELEX_TONE_KEY[low];
    const tInfo = TELEX_CHAR_MAP[chars[target]];
    if (tInfo.tone === toneNum) {
      // Clean Telex 2 undo: á + s -> as (never ass!)
      chars[target] = telexCharFrom(tInfo.row, 0, tInfo.upper);
      return head + chars.join('') + ch;
    }
    for (const idx of vIdx) {
      const inf = TELEX_CHAR_MAP[chars[idx]];
      if (inf.tone !== 0) chars[idx] = telexCharFrom(inf.row, 0, inf.upper);
    }
    const refreshed = TELEX_CHAR_MAP[chars[target]];
    chars[target] = telexCharFrom(refreshed.row, toneNum, refreshed.upper);
    return head + chars.join('');
  }

  // 6. Regular letter appended to a word with an existing tone: rebalance tone if needed (e.g. tíe + n -> tiến, hoà + n -> hoàn)
  if (/[a-zA-Z]/.test(ch)) {
    const hasTone = chars.some(c => TELEX_CHAR_MAP[c] && TELEX_CHAR_MAP[c].tone !== 0);
    if (hasTone) {
      chars.push(ch);
      telexRebalanceTone(chars);
      return head + chars.join('');
    }
  }

  return prefix + ch;
}

// Built-in Vietnamese VNI engine (1=sắc, 2=huyền, 3=hỏi, 4=ngã, 5=nặng, 0=xóa dấu, 6=^, 7=ơ/ư/ươ, 8=ă, 9=đ)
const VNI_TONE_KEY = { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 };
function processVniChar(prefix, ch) {
  if (!ch || ch.length !== 1) return prefix + ch;
  const m = prefix.match(TELEX_WORD_RE);
  const word = m ? m[0] : '';
  if (!word) return prefix + ch;
  const head = prefix.slice(0, prefix.length - word.length);
  const chars = Array.from(word);
  const low = ch.toLowerCase();
  const isUpperCh = (ch !== low && ch === ch.toUpperCase());

  // 1. VNI '9': d/D -> đ/Đ (free-order leading d, plus double-key undo đ + 9 -> d9)
  if (ch === '9') {
    const c0 = chars[0];
    if (c0 === 'd' || c0 === 'D') {
      chars[0] = (c0 === 'D') ? 'Đ' : 'đ';
      return head + chars.join('');
    }
    if (c0 === 'đ' || c0 === 'Đ') {
      chars[0] = (c0 === 'Đ') ? 'D' : 'd';
      return head + chars.join('') + ch;
    }
    return prefix + ch;
  }

  // 3. VNI '6': circumflex a->â, e->ê, o->ô (with undo)
  if (ch === '6') {
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = TELEX_CHAR_MAP[chars[i]];
      if (!info) continue;
      if (info.row === 0) { chars[i] = telexCharFrom(2, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 2) { chars[i] = telexCharFrom(0, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
      if (info.row === 3) { chars[i] = telexCharFrom(4, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 4) { chars[i] = telexCharFrom(3, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
      if (info.row === 6) { chars[i] = telexCharFrom(7, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 7) { chars[i] = telexCharFrom(6, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
    }
    return prefix + ch;
  }

  // 4. VNI '7': horn uo/ưo/uơ -> ươ, o->ơ, u->ư (with undo)
  if (ch === '7') {
    for (let i = chars.length - 2; i >= 0; i--) {
      const c1 = TELEX_CHAR_MAP[chars[i]];
      const c2 = TELEX_CHAR_MAP[chars[i + 1]];
      if (!c1 || !c2) continue;
      if ((c1.row === 9 || c1.row === 10) && (c2.row === 6 || c2.row === 8)) {
        if (c1.row === 10 && c2.row === 8) {
          chars[i] = telexCharFrom(9, c1.tone, c1.upper);
          chars[i + 1] = telexCharFrom(6, c2.tone, c2.upper);
          telexRebalanceTone(chars);
          return head + chars.join('') + ch;
        }
        chars[i] = telexCharFrom(10, c1.tone, c1.upper);
        chars[i + 1] = telexCharFrom(8, c2.tone, c2.upper);
        telexRebalanceTone(chars);
        return head + chars.join('');
      }
    }
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = TELEX_CHAR_MAP[chars[i]];
      if (!info) continue;
      if (info.row === 6) { chars[i] = telexCharFrom(8, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 8) { chars[i] = telexCharFrom(6, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
      if (info.row === 9) { chars[i] = telexCharFrom(10, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 10) { chars[i] = telexCharFrom(9, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
    }
    return prefix + ch;
  }

  // 5. VNI '8': breve a->ă (with undo)
  if (ch === '8') {
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = TELEX_CHAR_MAP[chars[i]];
      if (!info) continue;
      if (info.row === 0) { chars[i] = telexCharFrom(1, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join(''); }
      if (info.row === 1) { chars[i] = telexCharFrom(0, info.tone, info.upper); telexRebalanceTone(chars); return head + chars.join('') + ch; }
    }
    return prefix + ch;
  }

  // 6. VNI tone marks: 1..5 and 0 (remove tone) — with single-key undo
  if (ch === '0' || VNI_TONE_KEY[ch]) {
    const vIdx = [];
    for (let i = 0; i < chars.length; i++) {
      if (TELEX_CHAR_MAP[chars[i]]) vIdx.push(i);
    }
    if (vIdx.length === 0) return prefix + ch;

    if (ch === '0') {
      let changed = false;
      for (const idx of vIdx) {
        const info = TELEX_CHAR_MAP[chars[idx]];
        if (info.tone !== 0) {
          chars[idx] = telexCharFrom(info.row, 0, info.upper);
          changed = true;
        }
      }
      return changed ? head + chars.join('') : prefix + ch;
    }

    const target = telexFindToneTarget(chars);
    if (target < 0) return prefix + ch;
    const toneNum = VNI_TONE_KEY[ch];
    const tInfo = TELEX_CHAR_MAP[chars[target]];
    if (tInfo.tone === toneNum) {
      chars[target] = telexCharFrom(tInfo.row, 0, tInfo.upper);
      return head + chars.join('') + ch;
    }
    for (const idx of vIdx) {
      const inf = TELEX_CHAR_MAP[chars[idx]];
      if (inf.tone !== 0) chars[idx] = telexCharFrom(inf.row, 0, inf.upper);
    }
    const refreshed = TELEX_CHAR_MAP[chars[target]];
    chars[target] = telexCharFrom(refreshed.row, toneNum, refreshed.upper);
    return head + chars.join('');
  }

  // 7. Regular letter appended to a word with an existing tone: rebalance tone
  if (/[a-zA-Z]/.test(ch)) {
    const hasTone = chars.some(c => TELEX_CHAR_MAP[c] && TELEX_CHAR_MAP[c].tone !== 0);
    if (hasTone) {
      chars.push(ch);
      telexRebalanceTone(chars);
      return head + chars.join('');
    }
  }

  return prefix + ch;
}

function updateSoundBtnUI() {
  if (!soundToggleBtn) return;
  soundToggleBtn.textContent = soundOn ? '🔊' : '🔇';
  soundToggleBtn.classList.toggle('active', soundOn);
  soundToggleBtn.classList.toggle('muted', !soundOn);
}
if (soundToggleBtn) {
  soundToggleBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    updateSoundBtnUI();
    if (soundOn) { sfx('win'); spawnParticles(petX, 256, 'spark', 8); }
    if (screen !== 'chat') showSpeech(soundOn ? 'Bật âm thanh ♪' : 'Tắt âm thanh');
  });
}

function setChatOpen(open) {
  chatOpen = Boolean(open);
  if (chatOpen) {
    dinoRun = false; catchRun = false; popRun = false;
    S.pet.sleeping = false;
    screen = 'chat';
    chatScroll = 0;
    lastLcdDraw = 0;
    setTimeout(() => chatInput.focus({ preventScroll: true }), 30);
  } else {
    chatInput.blur();
    if (screen === 'chat') screen = 'main';
    lastLcdDraw = 0;
  }
}

async function sendChatToMochi(userMsg) {
  const text = String(userMsg || '').trim();
  if (!text || chatBusy) return;
  chatBusy = true;
  chatInput.value = '';
  chatHistory.push({ role: 'user', text });
  if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
  chatScroll = 0;
  lastLcdDraw = 0;

  const musicCtx = musicState && musicState.playing
    ? `Máy đang phát nhạc: ${musicState.title || musicState.player}${musicState.artist ? ' - ' + musicState.artist : ''}.`
    : (manualMusicChill ? 'Mochi đang đeo tai nghe chill.' : '');

  const petContext = [
    `Ngữ cảnh nền (CHỈ nhắc tới nếu người dùng hỏi hoặc thật sự liên quan, KHÔNG tự ý lôi ra nói):`,
    `Thú ảo ${S.pet.name} (LV ${S.pet.level}, No ${S.pet.hunger}%, Vui ${S.pet.mood}%, ${S.pet.coins} Xu).`,
    S.task_board.latest_task ? `Task gần nhất trên Task Board: "${S.task_board.latest_task}" (tháng này ${S.task_board.count} task, ${S.task_board.total_act}h).` : '',
    musicCtx
  ].filter(Boolean).join(' ');

  // Natural Language Work Task Parser (single-pass: returns chitchat reply directly if not a work_log!)
  let inlineChitchatReply = '';
  try {
    const parsedRes = await tryParseAndIngestWorkChat(text, petContext);
    if (parsedRes && parsedRes.kind === 'work_log' && parsedRes.text) {
      chatHistory.push({ role: 'mochi', text: parsedRes.text });
      if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
      chatBusy = false;
      sfx('win');
      spawnParticles(petX, 240, 'spark', 8);
      lastLcdDraw = 0; lcdDirty = true;
      if (chatOpen && screen === 'chat') chatInput.focus({ preventScroll: true });
      return;
    } else if (parsedRes && parsedRes.kind === 'chitchat' && parsedRes.text) {
      inlineChitchatReply = parsedRes.text;
    }
  } catch (err) {
    if (detectWorkChatHeuristic(text)) {
      const errMsg = (err && err.message) ? String(err.message) : 'không rõ nguyên nhân';
      chatHistory.push({ role: 'mochi', text: `Chưa lưu được task vào hệ thống (${errMsg}). Mình không dám báo ảo đâu, cậu thử lại giúp mình nhé!` });
      if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
      chatBusy = false;
      lastLcdDraw = 0; lcdDirty = true;
      if (chatOpen && screen === 'chat') chatInput.focus({ preventScroll: true });
      return;
    }
  }

  const CHAT_PREF_KEY = 'pocket_pet_chat_pref_v1';
  let chatPref = { summary: '', turnsSinceLearn: 0, lastLearnAt: 0 };
  try {
    const rawPref = JSON.parse(localStorage.getItem(CHAT_PREF_KEY) || 'null');
    if (rawPref && typeof rawPref === 'object') {
      chatPref = {
        summary: String(rawPref.summary || '').slice(0, 280),
        turnsSinceLearn: Number(rawPref.turnsSinceLearn || 0),
        lastLearnAt: Number(rawPref.lastLearnAt || 0),
      };
    }
  } catch (_) {}

  const recentTurns = chatHistory.slice(-5, -1).map(m => `${m.role === 'user' ? 'U' : 'M'}: ${m.text}`).join('\n');
  const prompt = [
    `Bạn là ${S.pet.name}, bạn thân kiêm thú ảo 3D lầy lội GenZ.`,
    `Trả lời tự nhiên 1–2 câu ngắn (xưng hô thân thiết, đáp thẳng ý user, không lặp câu cũ hay tự khuyên uống nước/Pomodoro).`,
    chatPref.summary ? `Gu user: ${chatPref.summary}` : '',
    recentTurns ? `Gần đây:\n${recentTurns}` : '',
    `User: "${text}"`
  ].filter(Boolean).join('\n');

  let reply = inlineChitchatReply;
  if (!reply && window.ps && typeof window.ps.askAi === 'function') {
    try {
      const res = await window.ps.askAi(prompt, petContext);
      if (res && res.answer) reply = String(res.answer).trim();
    } catch (e) {
      reply = 'Ối, mình chưa nối được AI của app. Kiểm tra lại AI Settings nha!';
    }
  } else if (!reply) {
    const low = text.toLowerCase();
    if (low.includes('chào') || low.includes('hi') || low.includes('hello')) {
      reply = `Chào bạn! ${S.pet.name} đang có ${S.pet.coins} Xu và sẵn sàng đồng hành cùng bạn nè ♥`;
    } else if (low.includes('nhạc') || low.includes('chill') || low.includes('nghe')) {
      reply = `Bấm nút 🎵 trên máy (hoặc mở nhạc trên Ubuntu) là mình tự đeo tai nghe chill theo nhạc ngay! 🎧`;
    } else if (low.includes('task') || low.includes('việc') || low.includes('làm')) {
      reply = `Tháng này bạn đã log ${S.task_board.count} task (${S.task_board.total_act}h). Làm 1 phiên Pomodoro ${focusMinutes}p nhé!`;
    } else if (low.includes('ăn') || low.includes('đói')) {
      reply = `Độ no của mình đang ${S.pet.hunger}%. Cho mình ăn sushi hay cơm nắm đi! 🍙`;
    } else {
      reply = `${S.pet.name} nghe rồi nha! Mở mình trong CachCach để dùng AI trả lời mọi câu hỏi ♥`;
    }
  }

  if (reply) {
    chatHistory.push({ role: 'pet', text: reply });
    // Compact preference learning: update 1 short <=260-char summary every 6 user turns (min 3 min apart)
    if (window.ps && typeof window.ps.askAi === 'function') {
      chatPref.turnsSinceLearn = (chatPref.turnsSinceLearn || 0) + 1;
      const nowTs = Date.now();
      const dueFirst = !chatPref.summary && chatPref.turnsSinceLearn >= 4;
      const duePeriodic = chatPref.turnsSinceLearn >= 6 && (nowTs - (chatPref.lastLearnAt || 0) > 180000);
      if (dueFirst || duePeriodic) {
        chatPref.turnsSinceLearn = 0;
        chatPref.lastLearnAt = nowTs;
        try { localStorage.setItem(CHAT_PREF_KEY, JSON.stringify(chatPref)); } catch (_) {}
        const sampleTurns = chatHistory.slice(-10).map(m => `${m.role === 'user' ? 'U' : 'M'}: ${m.text}`).join('\n');
        setTimeout(async () => {
          try {
            const learnPrompt = [
              `Tóm tắt cực ngắn (TỐI ĐA 240 ký tự, 1 dòng tiếng Việt, không giải thích) gu trò chuyện user thích dựa trên lịch sử mới nhất để tiết kiệm bộ nhớ:`,
              `- Xưng hô ưa thích (mày/bồ/ní/tình iu/cốt...), mức độ cợt nhã, kiểu phản hồi hợp gu hay điều user tỏ ra khó chịu.`,
              chatPref.summary ? `Ghi nhớ cũ: ${chatPref.summary}` : '',
              `Đoạn chat gần đây:\n${sampleTurns}`
            ].filter(Boolean).join('\n');
            const lr = await window.ps.askAi(learnPrompt, 'Memory compression <= 240 chars');
            const mem = lr && lr.answer ? String(lr.answer).replace(/\s+/g, ' ').trim().slice(0, 260) : '';
            if (mem) {
              chatPref.summary = mem;
              try { localStorage.setItem(CHAT_PREF_KEY, JSON.stringify(chatPref)); } catch (_) {}
            }
          } catch (_) {}
        }, 800);
      } else {
        try { localStorage.setItem(CHAT_PREF_KEY, JSON.stringify(chatPref)); } catch (_) {}
      }
    }
    if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
    chatScroll = 0;
    chatReplyUntil = performance.now() + 2400;
    if (screen !== 'chat') {
      showSpeech(reply, 12000);
    }
    impulseCharms(0.18);
    updateHud();
  }
  chatBusy = false;
  lastLcdDraw = 0;
  if (chatOpen && screen === 'chat') chatInput.focus({ preventScroll: true });
}

chatInput.addEventListener('compositionstart', () => { isImeComposing = true; imeCompText = ''; lastLcdDraw = 0; });
chatInput.addEventListener('compositionupdate', (e) => { imeCompText = (e && e.data) ? e.data : ''; lastLcdDraw = 0; });
chatInput.addEventListener('compositionend', () => { isImeComposing = false; imeCompText = ''; lastLcdDraw = 0; });
chatInput.addEventListener('input', (e) => {
  if (!isImeComposing) {
    imeCompText = '';
    const typed = e && typeof e.data === 'string' ? e.data : '';
    if (vnImeMode !== 'off' && e && e.inputType === 'insertText' && typed.length === 1) {
      const pos = chatInput.selectionStart != null ? chatInput.selectionStart : chatInput.value.length;
      if (pos > 0 && chatInput.value[pos - 1] === typed) {
        const prefix = chatInput.value.slice(0, pos - 1);
        const suffix = chatInput.value.slice(pos);
        const out = vnImeMode === 'vni' ? processVniChar(prefix, typed) : processTelexChar(prefix, typed);
        if (out !== prefix + typed) {
          chatInput.value = out + suffix;
          try { chatInput.setSelectionRange(out.length, out.length); } catch (_) {}
        }
      }
    }
  }
  lastLcdDraw = 0;
});
chatInput.addEventListener('focus', () => { lastLcdDraw = 0; });
chatInput.addEventListener('blur', () => { lastLcdDraw = 0; });
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setChatOpen(false); return; }
  if (e.key === 'Enter' && !isImeComposing && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    sendChatToMochi(chatInput.value);
  }
});

function doAiTalk() {
  sfx('click');
  setChatOpen(!chatOpen);
}

function triggerButton(id) {
  impulseCharms(0.14);
  if (id === 4) { pressHomeButton(); return; }

  if (screen === 'guess') {
    if ([1, 3, 5, 7].includes(id)) { makeGuess('L'); return; }
    if ([2, 6, 8].includes(id)) { makeGuess('R'); return; }
    if (id === 4 || id === 12) { goHome(); return; }
  }
  if (screen === 'dino') {
    if (id === 4 || id === 12) { goHome(); return; }
    jumpDino(); return;
  }
  if (screen === 'catch') {
    if ([1, 3, 5, 7].includes(id)) { catchX = Math.max(56, catchX - 60); return; }
    if ([2, 6, 8].includes(id)) { catchX = Math.min(W - 56, catchX + 60); return; }
    if (id === 4 || id === 12) { goHome(); return; }
  }
  if (screen === 'pop' && (id === 4 || id === 12)) { goHome(); return; }
  if (screen === 'snake') {
    if (id === 4 || id === 12) { snakeRun = false; goHome(); return; }
    if (id === 1) { setSnakeDir(0, -1); return; }
    if (id === 6) { setSnakeDir(1, 0); return; }
    if (id === 7) { setSnakeDir(-1, 0); return; }
    if (id === 11) { setSnakeDir(0, 1); return; }
    return;
  }
  if (screen === 'flappy') {
    if (id === 4 || id === 12) { flappyRun = false; goHome(); return; }
    flapMochi(); return;
  }
  if (screen === 'g2048') {
    if (id === 4 || id === 12) { goHome(); return; }
    if (id === 1) { move2048('up'); return; }
    if (id === 6) { move2048('right'); return; }
    if (id === 7) { move2048('left'); return; }
    if (id === 11) { move2048('down'); return; }
    return;
  }
  if (screen === 'sudoku') {
    if (id === 4 || id === 12) { goHome(); return; }
    if (id === 1) { sudSel.r = (sudSel.r + 8) % 9; lcdDirty = true; return; }
    if (id === 11) { sudSel.r = (sudSel.r + 1) % 9; lcdDirty = true; return; }
    if (id === 7) { sudSel.c = (sudSel.c + 8) % 9; lcdDirty = true; return; }
    if (id === 6) { sudSel.c = (sudSel.c + 1) % 9; lcdDirty = true; return; }
    return;
  }
  if (screen === 'tetris') {
    if (id === 4 || id === 12) { tetRun = false; goHome(); return; }
    if (id === 1) { tetRotate(); return; }
    if (id === 6) { tetMove(1, 0); return; }
    if (id === 7) { tetMove(-1, 0); return; }
    if (id === 11) { tetHardDrop(); return; }
    return;
  }
  if (screen === 'mines') {
    if (id === 4 || id === 12) { goHome(); return; }
    minFlagMode = !minFlagMode; lcdDirty = true; sfx('click'); return;
  }

  if (screen === 'mini_tv') {
    if (id === 'tv_play') { toggleMiniTvPlay(); sfx('click'); return; }
    if (id === 'tv_mute') {
      miniTv.muted = !miniTv.muted;
      tvVideo.muted = (miniTv.mode === 'dual') ? true : miniTv.muted;
      if (miniTv.mode === 'dual') tvAudio.muted = miniTv.muted;
      wakeTvHud(); lcdDirty = true; sfx('click'); return;
    }
    if (id === 'tv_seek_fwd') {
      const cur = miniTv.demoMode ? (miniTv.demoElapsed || 0) : (tvVideo.currentTime || 0);
      seekMiniTv(cur + 10); sfx('click'); return;
    }
    if (id === 'tv_boss') { toggleMiniTvBoss(); return; }
    if (id === 4) { goHome(); return; }
    if (!minimizeMiniTvToBackground(true)) {
      suspendMiniTvState();
    }
  }
  if (typeof id === 'string' && id.startsWith('tv_')) return;
  dinoRun = false; catchRun = false; popRun = false; snakeRun = false; flappyRun = false; tetRun = false;
  const isClassicShell = (currentShellKey !== 'retro_pro');
  if (id === 1) {
    sfx('click');
    if (isClassicShell) {
      screen = (screen === 'care_hub' || screen === 'feed_menu') ? 'main' : 'care_hub';
    } else {
      screen = screen === 'feed_menu' ? 'main' : 'feed_menu';
    }
  }
  else if (id === 2) {
    sfx('win');
    if (showMusicDeck()) {
      spawnParticles(484, 256, 'heart', 9);
      runBackend('pet');
      triggerMusicTapQuip();
      return;
    }
    screen = 'happy'; animUntil = performance.now() + 1050;
    spawnParticles(petX, 256, 'heart', 9); runBackend('pet');
  }
  else if (id === 3) { sfx('click'); screen = 'clean'; cleanX = W; }
  else if (id === 4) {
    // Dedicated HOME / BACK button on Classic shell (never accidentally sleeps Mochi!)
    if (screen !== 'main') { goHome(); return; }
    if (isClassicShell) {
      sfx('click');
      if (hasActiveMusic()) {
        musicMinimized = !musicMinimized;
        lastLcdDraw = 0;
      } else if (S.pet.sleeping) {
        runBackend('sleep');
      }
      return;
    }
    sfx('sleep'); runBackend('sleep');
  }
  else if (id === 5) { sfx('click'); S.pet.sleeping = false; screen = screen === 'game_menu' ? 'main' : 'game_menu'; }
  else if (id === 6) {
    sfx('click');
    if (focusEndEpoch > Date.now() / 1000 || focusPausedRem > 0) {
      screen = screen === 'focus' ? 'main' : 'focus';
    } else {
      screen = screen === 'task' ? 'main' : 'task';
    }
    lcdDirty = true;
  }
  else if (id === 7) {
    doAiTalk(); return;
  }
  else if (id === 8) {
    sfx('click');
    if (screen === 'hourly') screen = 'quests';
    else if (screen === 'quests') screen = 'stats';
    else if (screen === 'stats') screen = 'dex';
    else if (screen === 'dex' || screen === 'cultivate' || screen === 'cult_bag' || screen === 'cult_realms') screen = 'main';
    else screen = 'hourly';
  }
  else if (id === 9) {
    sfx('click');
    S.pet.sleeping = false;
    screen = screen === 'customize' ? 'main' : 'customize';
  }
  else if (id === 10) {
    sfx('click');
    screen = screen === 'themes' ? 'main' : 'themes';
  }
  else if (id === 11) {
    sfx('click');
    if (isClassicShell) {
      screen = screen === 'menu_hub' ? 'main' : 'menu_hub';
    } else {
      screen = screen === 'shop' ? 'main' : 'shop';
    }
  }
  else if (id === 12) { sfx('click'); if (hasActiveMusic()) { musicMinimized = !musicMinimized; screen = 'main'; lastLcdDraw = 0; } else { screen = screen === 'menu_hub' ? 'main' : 'menu_hub'; } return; }
  updateHud();
}

function handleLcdTap(u, v) {
  const lx = u * W;
  const ly = (1 - v) * H;

  for (let i = touchHotspots.length - 1; i >= 0; i--) {
    const h = touchHotspots[i];
    if (lx >= h.x && lx <= h.x + h.w && ly >= h.y && ly <= h.y + h.h) {
      h.action(lx, ly);
      return;
    }
  }

  if (screen === 'dino') { jumpDino(); return; }
  if (screen === 'flappy') { flapMochi(); return; }
  if (screen === 'snake' && snakeRun && snakeBody.length > 0) {
    const hx = SNAKE_OX + (snakeBody[0].x + 0.5) * SNAKE_CELL;
    const hy = SNAKE_OY + (snakeBody[0].y + 0.5) * SNAKE_CELL;
    const dx = lx - hx, dy = ly - hy;
    if (Math.abs(dx) > Math.abs(dy)) setSnakeDir(dx >= 0 ? 1 : -1, 0);
    else setSnakeDir(0, dy >= 0 ? 1 : -1);
    return;
  }
  if (screen === 'pop' && popRun) {
    for (let i = popStars.length - 1; i >= 0; i--) {
      if (Math.hypot(popStars[i].x - lx, popStars[i].y - ly) < 56) {
        spawnParticles(popStars[i].x, popStars[i].y, 'spark', 6);
        popStars.splice(i, 1); popScore += 3; sfx('win'); return;
      }
    }
    return;
  }
  if (S.pet.traveling && screen === 'main') { return; }
  if (screen !== 'main') return;
  if (showMusicDeck()) return;
  if (giftAvailable && lx < 180 && ly > 240) { giftAvailable = false; sfx('gift'); spawnParticles(128, 300, 'spark', 12); runBackend('gift'); return; }
  if (hasPoop && lx > 440 && ly > 240) { triggerButton(3); return; }
  if (S.pet.sleeping) { triggerButton(4); return; }
  if (!isChillingMusic() && Math.random() < 0.24) { triggerMischief(); return; }
  triggerButton(2);
}


window.MochiModules && window.MochiModules.markLoaded('08-games-controller.js');
