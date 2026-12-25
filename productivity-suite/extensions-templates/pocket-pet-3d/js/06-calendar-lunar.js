// ============================================================
// Pocket Pet 3D — Mochi | Module: 06-calendar-lunar.js
// Risograph Calendar, Tear-Off Daily Block, Vietnamese Lunar & Turntable
// ============================================================
// ============================================================
// RISOGRAPH PIXEL CALENDAR + TEAR-OFF BLOCK + VIETNAMESE LUNAR (M1 & 15)
// ============================================================
const CAL_MONTH_META = [
  { en: 'january',   vi: 'Tháng 1',  accent: '#e11d74', paper: '#faf7f2', theme: 'snowman' },
  { en: 'february',  vi: 'Tháng 2',  accent: '#e11d48', paper: '#faf6f4', theme: 'sakura_snow' },
  { en: 'march',     vi: 'Tháng 3',  accent: '#2563eb', paper: '#f7f8fa', theme: 'blue_hills' },
  { en: 'april',     vi: 'Tháng 4',  accent: '#0d9488', paper: '#f7faf8', theme: 'tulips' },
  { en: 'may',       vi: 'Tháng 5',  accent: '#ea580c', paper: '#fbf8f2', theme: 'check_fruit' },
  { en: 'june',      vi: 'Tháng 6',  accent: '#0284c7', paper: '#fbf9f0', theme: 'amber_berry' },
  { en: 'july',      vi: 'Tháng 7',  accent: '#0d9488', paper: '#f7faf9', theme: 'sunflower' },
  { en: 'august',    vi: 'Tháng 8',  accent: '#0284c7', paper: '#f7f9fb', theme: 'coastal_sun' },
  { en: 'september', vi: 'Tháng 9',  accent: '#dc2626', paper: '#faf7f4', theme: 'check_pear' },
  { en: 'october',   vi: 'Tháng 10', accent: '#ea580c', paper: '#faf7f0', theme: 'mushrooms' },
  { en: 'november',  vi: 'Tháng 11', accent: '#d97706', paper: '#f8f6f2', theme: 'pine_dusk' },
  { en: 'december',  vi: 'Tháng 12', accent: '#e11d48', paper: '#f7f9f8', theme: 'snow_village' },
];
const CAL_WEEKDAYS_VI = ['CHỦ NHẬT', 'THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY'];
const CAL_CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CAL_CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const CAL_DAILY_QUOTES = [
  'Xé một tờ lịch mới, bỏ lại deadline cũ nhé!',
  'Hôm nay làm gọn từng việc nhỏ, tối nghỉ sớm.',
  'Uống một ngụm nước rồi bắt đầu ngày mới thật chill.',
  'Một chút tiến bộ mỗi ngày hơn là hoàn hảo trên giấy.',
  'Nhớ giữ lưng thẳng và nghỉ mắt mỗi 30 phút nhé!',
  'Ngày đẹp để chốt xong task còn treo tuần này.',
  'Bình tĩnh, hít thở sâu — mọi bug đều có cách fix.',
  'Dành 10 phút dọn gọn bàn làm việc cho nhẹ đầu.',
  'Hôm nay mà làm xong sớm thì tự thưởng ly trà sữa!',
  'Tờ lịch mới tinh — viết tiếp câu chuyện xịn hôm nay.',
];

// Hồ Ngọc Đức astronomical Vietnamese Lunar Calendar (UTC+7)
function _calJdFromDate(dd, mm, yy) {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (jd < 2299161) jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  return jd;
}
function _calNewMoonDay(k, tz) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = Math.PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr));
  C1 = C1 + 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat = (T < -11) ? (0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3)
                           : (-0.000278 + 0.000265 * T + 0.000262 * T2);
  return Math.floor(Jd1 + C1 - deltat + 0.5 + tz / 24);
}
function _calSunLong(jdn, tz) {
  const T = (jdn - 2451545.5 - tz / 24) / 36525, T2 = T * T, dr = Math.PI / 180;
  const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L = L - Math.PI * 2 * Math.floor(L / (Math.PI * 2));
  return Math.floor(L / Math.PI * 6);
}
function _calLunarMonth11(yy, tz) {
  const off = _calJdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = _calNewMoonDay(k, tz);
  if (_calSunLong(nm, tz) >= 9) nm = _calNewMoonDay(k - 1, tz);
  return nm;
}
function _calLeapMonthOffset(a11, tz) {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0, i = 1, arc = _calSunLong(_calNewMoonDay(k + i, tz), tz);
  do { last = arc; i++; arc = _calSunLong(_calNewMoonDay(k + i, tz), tz); } while (arc !== last && i < 14);
  return i - 1;
}
const _lunarCache = {};
function solarToLunarVN(dd, mm, yy) {
  const key = `${yy}-${mm}-${dd}`;
  if (_lunarCache[key]) return _lunarCache[key];
  const tz = 7;
  const dayNumber = _calJdFromDate(dd, mm, yy);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = _calNewMoonDay(k + 1, tz);
  if (monthStart > dayNumber) monthStart = _calNewMoonDay(k, tz);
  let a11 = _calLunarMonth11(yy, tz), b11 = a11, lunarYear;
  if (a11 >= monthStart) { lunarYear = yy; a11 = _calLunarMonth11(yy - 1, tz); }
  else { lunarYear = yy + 1; b11 = _calLunarMonth11(yy + 1, tz); }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let lunarLeap = false, lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = _calLeapMonthOffset(a11, tz);
    if (diff >= leapMonthDiff) { lunarMonth = diff + 10; if (diff === leapMonthDiff) lunarLeap = true; }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
  const canDay = CAL_CAN[(dayNumber + 9) % 10] + ' ' + CAL_CHI[(dayNumber + 1) % 12];
  const canYear = CAL_CAN[(lunarYear + 6) % 10] + ' ' + CAL_CHI[(lunarYear + 8) % 12];
  const res = { day: lunarDay, month: lunarMonth, year: lunarYear, leap: lunarLeap, jd: dayNumber, canDay, canYear };
  _lunarCache[key] = res;
  return res;
}

const _lunarMilestoneCache = {};
function getNextLunarMilestones(baseDate) {
  const d0 = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const cacheKey = `${d0.getFullYear()}-${d0.getMonth() + 1}-${d0.getDate()}`;
  if (_lunarMilestoneCache[cacheKey]) return _lunarMilestoneCache[cacheKey];
  const todayL = solarToLunarVN(d0.getDate(), d0.getMonth() + 1, d0.getFullYear());
  let nextM1 = null, nextRam = null;
  for (let off = 0; off <= 35; off++) {
    const dt = new Date(d0.getTime() + off * 86400000);
    const L = solarToLunarVN(dt.getDate(), dt.getMonth() + 1, dt.getFullYear());
    if (!nextM1 && L.day === 1) nextM1 = { days: off, solar: dt, lunar: L };
    if (!nextRam && L.day === 15) nextRam = { days: off, solar: dt, lunar: L };
    if (nextM1 && nextRam) break;
  }
  let alertType = null, alertText = '', badgeText = '';
  if (todayL.day === 15) {
    alertType = 'ram_today';
    badgeText = `🌕 Rằm ${todayL.day}/${todayL.month} ÂL`;
    alertText = `🌕 Hôm nay là Rằm (15/${todayL.month} Âm lịch)! Nhớ thắp hương, ăn chay hoặc gửi lời chúc bình an nhé!`;
  } else if (todayL.day === 1) {
    alertType = 'm1_today';
    badgeText = `🌑 Mùng 1/${todayL.month} ÂL`;
    alertText = `🌑 Hôm nay là Mùng 1 tháng ${todayL.month} Âm lịch! Chúc bạn tháng mới suôn sẻ, nhiều may mắn nhé!`;
  } else if (nextRam && nextRam.days === 1) {
    alertType = 'ram_tomorrow';
    const sd = `${String(nextRam.solar.getDate()).padStart(2,'0')}/${String(nextRam.solar.getMonth()+1).padStart(2,'0')}`;
    badgeText = `🌕 Mai Rằm 15/${nextRam.lunar.month}`;
    alertText = `🌕 Nhắc nhẹ: Ngày mai (${sd}) là Rằm 15/${nextRam.lunar.month} Âm lịch rồi đó, nhớ chuẩn bị nhé!`;
  } else if (nextM1 && nextM1.days === 1) {
    alertType = 'm1_tomorrow';
    const sd = `${String(nextM1.solar.getDate()).padStart(2,'0')}/${String(nextM1.solar.getMonth()+1).padStart(2,'0')}`;
    badgeText = `🌑 Mai Mùng 1/${nextM1.lunar.month}`;
    alertText = `🌑 Nhắc nhẹ: Ngày mai (${sd}) là Mùng 1/${nextM1.lunar.month} Âm lịch, chuẩn bị đón tháng mới nào!`;
  }
  const res = { todayL, nextM1, nextRam, alertType, alertText, badgeText };
  _lunarMilestoneCache[cacheKey] = res;
  return res;
}

const calState = {
  tab: 'block', // 'block' | 'month'
  viewDate: new Date(),
  monthYear: new Date().getFullYear(),
  monthIdx: new Date().getMonth(), // 0..11
  remindLunar: true,
  tearStreak: 0,
  lastTornKey: '',
  lastAlertKey: '',
  tearAnim: null, // { start, dur, fromDate, toDate, initOx, initOy, initRot, initProg, dir }
  sheetRect: null, // { x, y, w, h }
  dragTear: {
    active: false,
    startX: 0, startY: 0,
    curX: 0, curY: 0,
    dx: 0, dy: 0,
    progress: 0,
    dir: 1,
    lastCrinkleStep: 0,
    snapBack: null, // { start, dur, fromDx, fromDy, fromProgress, dir }
    nudgeUntil: 0,
  },
};
try {
  const savedCal = JSON.parse(localStorage.getItem('mochi_cal_v1') || 'null');
  if (savedCal && typeof savedCal === 'object') {
    if (typeof savedCal.remindLunar === 'boolean') calState.remindLunar = savedCal.remindLunar;
    if (Number.isFinite(savedCal.tearStreak)) calState.tearStreak = savedCal.tearStreak;
    if (typeof savedCal.lastTornKey === 'string') calState.lastTornKey = savedCal.lastTornKey;
    if (typeof savedCal.lastAlertKey === 'string') calState.lastAlertKey = savedCal.lastAlertKey;
  }
} catch (e) {}

function saveCalState() {
  try {
    localStorage.setItem('mochi_cal_v1', JSON.stringify({
      remindLunar: calState.remindLunar,
      tearStreak: calState.tearStreak,
      lastTornKey: calState.lastTornKey,
      lastAlertKey: calState.lastAlertKey,
    }));
  } catch (e) {}
}

function getDateKeyYMD(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
}

function playPaperTearSfx() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { sfx('click'); return; }
    if (!window._calAudioCtx) window._calAudioCtx = new AC();
    const ac = window._calAudioCtx;
    if (ac.state === 'suspended') ac.resume();
    const dur = 0.24, len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI) * (0.7 + 0.3 * Math.sin(i * 0.045));
      data[i] = (Math.random() * 2 - 1) * env * 0.42;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, ac.currentTime);
    bp.frequency.exponentialRampToValueAtTime(3400, ac.currentTime + dur);
    bp.Q.value = 1.6;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.45, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ac.currentTime + dur);
    src.connect(bp); bp.connect(gain); gain.connect(ac.destination);
    src.start();
  } catch (e) { sfx('click'); }
}

function openCalendarScreen(defaultTab = 'block') {
  const nowD = new Date();
  calState.tab = defaultTab || 'block';
  calState.monthYear = nowD.getFullYear();
  calState.monthIdx = nowD.getMonth();
  // If user hasn't torn today's block yet, show yesterday on top so they can tear straight into TODAY!
  const todayKey = getDateKeyYMD(nowD);
  if (calState.lastTornKey !== todayKey) {
    calState.viewDate = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() - 1);
  } else {
    calState.viewDate = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
  }
  calState.tearAnim = null;
  screen = 'calendar';
  lastLcdDraw = 0;
  lcdDirty = true;
}

function playPaperCrinkleSfx(intensity = 0.25) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window._calAudioCtx) window._calAudioCtx = new AC();
    const ac = window._calAudioCtx;
    if (ac.state === 'suspended') ac.resume();
    const dur = 0.055, len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * (0.22 + intensity * 0.25);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800 + intensity * 1800, ac.currentTime);
    bp.Q.value = 2.2;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.22 + intensity * 0.2, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.008, ac.currentTime + dur);
    src.connect(bp); bp.connect(gain); gain.connect(ac.destination);
    src.start();
  } catch (e) {}
}

function triggerCalendarTear(fromDrag = null) {
  if (calState.tearAnim) return;
  const fromD = new Date(calState.viewDate.getFullYear(), calState.viewDate.getMonth(), calState.viewDate.getDate());
  const toD = new Date(fromD.getTime() + 86400000);
  playPaperTearSfx();
  calState.tearAnim = {
    start: performance.now(),
    dur: fromDrag ? 390 : 520,
    fromDate: fromD,
    toDate: toD,
    initOx: fromDrag ? fromDrag.ox : 0,
    initOy: fromDrag ? fromDrag.oy : 0,
    initRot: fromDrag ? fromDrag.rot : 0,
    initProg: fromDrag ? fromDrag.progress : 0,
    dir: fromDrag ? fromDrag.dir : 1,
  };
  const todayKey = getDateKeyYMD(new Date());
  const toKey = getDateKeyYMD(toD);
  if (toKey === todayKey && calState.lastTornKey !== todayKey) {
    calState.lastTornKey = todayKey;
    calState.tearStreak = (calState.tearStreak || 0) + 1;
    saveCalState();
    const lm = solarToLunarVN(toD.getDate(), toD.getMonth() + 1, toD.getFullYear());
    if (lm.day === 15) showSpeech(`✂️ Xoẹt! Đã sang Rằm 15/${lm.month} ÂL rồi nè! 🔥 Chuỗi ${calState.tearStreak} ngày`, 2800);
    else if (lm.day === 1) showSpeech(`✂️ Xoẹt! Chào Mùng 1/${lm.month} ÂL thật may mắn! 🔥 Chuỗi ${calState.tearStreak} ngày`, 2800);
    else showSpeech(`✂️ Xoẹt! Tờ lịch mới tinh ngày ${toD.getDate()}/${toD.getMonth()+1}! 🔥 Chuỗi ${calState.tearStreak} ngày`, 2400);
  } else if (calState.lastTornKey !== todayKey && getDateKeyYMD(fromD) === todayKey) {
    calState.lastTornKey = todayKey;
    calState.tearStreak = (calState.tearStreak || 0) + 1;
    saveCalState();
  }
  lcdDirty = true;
}

function _getCalDragTransform(dtObj) {
  const prog = dtObj.progress || 0;
  const dir = dtObj.dir || 1;
  const ox = (dtObj.dx || 0) * 0.34;
  const oy = prog * 40 + Math.max(0, dtObj.dy || 0) * 0.28;
  const rot = Math.max(-0.42, Math.min(0.42, (dtObj.dx || 0) * 0.0022 + dir * prog * 0.14));
  return { ox, oy, rot, progress: prog, dir };
}

function _calLcdCoordsFromRay(rc) {
  if (typeof lcdMesh === 'undefined' || !lcdMesh) return null;
  const hits = rc.intersectObject(lcdMesh, false);
  if (hits.length > 0 && hits[0].uv) {
    return { x: hits[0].uv.x * W, y: (1 - hits[0].uv.y) * H, hit: true };
  }
  return null;
}

window._isCalDraggingTear = function() {
  return !!(screen === 'calendar' && calState.tab === 'block' && calState.dragTear && calState.dragTear.active);
};

window._calPointerDown = function(rc) {
  if (screen !== 'calendar' || calState.tab !== 'block' || calState.tearAnim || !calState.sheetRect) return false;
  const pt = _calLcdCoordsFromRay(rc);
  if (!pt) return false;
  const r = calState.sheetRect;
  if (pt.x >= r.x - 6 && pt.x <= r.x + r.w + 10 && pt.y >= r.y - 4 && pt.y <= r.y + r.h + 12) {
    const d = calState.dragTear;
    d.active = true;
    d.startX = pt.x; d.startY = pt.y;
    d.curX = pt.x;   d.curY = pt.y;
    d.dx = 0;        d.dy = 0;
    d.progress = 0;
    d.dir = (pt.x < r.x + r.w * 0.38) ? -1 : 1;
    d.lastCrinkleStep = 0;
    d.snapBack = null;
    playPaperCrinkleSfx(0.15);
    if (typeof stageEl !== 'undefined' && stageEl) stageEl.classList.add('dragging');
    lcdDirty = true;
    return true;
  }
  return false;
};

window._calPointerMove = function(rc) {
  const d = calState.dragTear;
  if (!d || !d.active) return false;
  const pt = _calLcdCoordsFromRay(rc);
  if (pt) {
    d.curX = pt.x;
    d.curY = pt.y;
  } else if (typeof pointer !== 'undefined') {
    // Smooth fallback when pulling past the bottom/side bezel of LCD
    d.curX = (pointer.x * 0.5 + 0.5) * W;
    d.curY = (0.5 - pointer.y * 0.5) * H;
  }
  d.dx = d.curX - d.startX;
  d.dy = d.curY - d.startY;
  const downPull = Math.max(0, d.dy);
  const upPeel = Math.max(0, -d.dy) * 0.35;
  const pullDist = Math.hypot(d.dx * 0.78, downPull + upPeel);
  d.progress = Math.min(1, pullDist / 132);
  if (Math.abs(d.dx) > 10) d.dir = d.dx < 0 ? -1 : 1;

  // Tactile perforation rip micro-SFX as tension climbs
  const step = d.progress >= 0.72 ? 4 : (d.progress >= 0.50 ? 3 : (d.progress >= 0.30 ? 2 : (d.progress >= 0.14 ? 1 : 0)));
  if (step > d.lastCrinkleStep) {
    d.lastCrinkleStep = step;
    playPaperCrinkleSfx(0.2 + step * 0.18);
  }
  lcdDirty = true;

  // Full pull automatically rips the sheet cleanly off the clamp!
  if (d.progress >= 0.88) {
    const tf = _getCalDragTransform(d);
    d.active = false;
    d.progress = 0; d.dx = 0; d.dy = 0;
    if (typeof stageEl !== 'undefined' && stageEl) stageEl.classList.remove('dragging');
    triggerCalendarTear(tf);
  }
  return true;
};

window._calPointerUp = function() {
  const d = calState.dragTear;
  if (!d || !d.active) return false;
  d.active = false;
  if (typeof stageEl !== 'undefined' && stageEl) stageEl.classList.remove('dragging');
  if (d.progress >= 0.34) {
    const tf = _getCalDragTransform(d);
    d.progress = 0; d.dx = 0; d.dy = 0;
    triggerCalendarTear(tf);
  } else {
    const wasTinyTap = Math.hypot(d.dx, d.dy) < 9;
    d.snapBack = {
      start: performance.now(),
      dur: wasTinyTap ? 260 : 220,
      fromDx: wasTinyTap ? -10 : d.dx,
      fromDy: wasTinyTap ? 16 : d.dy,
      fromProgress: wasTinyTap ? 0.14 : d.progress,
      dir: d.dir || 1,
    };
    if (wasTinyTap) {
      d.nudgeUntil = performance.now() + 2000;
      playPaperCrinkleSfx(0.18);
    }
    d.progress = 0; d.dx = 0; d.dy = 0;
    lcdDirty = true;
  }
  return true;
};

function getLunarAlertDot() {
  if (!calState.remindLunar) return null;
  const m = getNextLunarMilestones(new Date());
  if (m.alertType === 'ram_today' || m.alertType === 'ram_tomorrow') return '#f59e0b';
  if (m.alertType === 'm1_today' || m.alertType === 'm1_tomorrow') return '#6366f1';
  return null;
}

let _lunarSpeechTimer = null;
function maybeTriggerDailyLunarSpeech() {
  if (!calState.remindLunar) return;
  const todayKey = getDateKeyYMD(new Date());
  if (calState.lastAlertKey === todayKey) return;
  const m = getNextLunarMilestones(new Date());
  if (!m.alertType || !m.alertText) return;
  if (_lunarSpeechTimer) return;
  let tries = 0;
  const attempt = () => {
    _lunarSpeechTimer = null;
    if (!calState.remindLunar || calState.lastAlertKey === todayKey) return;
    if (screen === 'main' && !clipYtPrompt && !activeFloatingNudge) {
      calState.lastAlertKey = todayKey;
      saveCalState();
      showSpeech(m.alertText, 5500);
      return;
    }
    if (++tries < 60) {
      _lunarSpeechTimer = setTimeout(attempt, 1500);
    }
  };
  _lunarSpeechTimer = setTimeout(attempt, 2600);
}

// Chunky Risograph Pixel-Art Seasonal Artwork (12 unique months inspired by Korean riso stationery!)
const _risoArtCache = {};
function getRisoMonthArtCanvas(monthIdx) {
  if (_risoArtCache[monthIdx]) return _risoArtCache[monthIdx];
  const cw = 36, ch = 36; // chunky 36x36 risograph pixel grid!
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  const fill = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const dot = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const theme = CAL_MONTH_META[monthIdx].theme;

  if (theme === 'snowman') {
    fill(0, 0, 36, 36, '#ec4899');
    for (let x = 2; x < 34; x += 6) { fill(x, 12, 4, 14, '#be185d'); fill(x + 1, 10, 2, 2, '#be185d'); }
    fill(0, 25, 36, 11, '#fbcfe8'); fill(0, 29, 36, 7, '#f9a8d4');
    fill(14, 19, 8, 8, '#fff7ed'); fill(15, 13, 6, 6, '#fff7ed'); // snowman
    fill(14, 12, 8, 2, '#1e293b'); fill(16, 9, 4, 3, '#1e293b'); // hat
    dot(16, 15, '#1e293b'); dot(19, 15, '#1e293b'); fill(17, 16, 3, 1, '#f97316');
    for (let i = 0; i < 18; i++) dot((i * 11 + 3) % 36, (i * 7 + 2) % 24, '#ffffff');
  } else if (theme === 'sakura_snow') {
    fill(0, 0, 36, 15, '#a78bfa'); fill(0, 15, 36, 21, '#f5d0fe');
    for (let x = 3; x < 34; x += 7) {
      fill(x, 10, 2, 16, '#881337'); fill(x - 2, 12, 6, 2, '#be123c');
      fill(x - 1, 7, 4, 4, '#fb7185'); fill(x + 2, 15, 3, 2, '#9f1239');
    }
    for (let i = 0; i < 20; i++) dot((i * 9 + 4) % 36, (i * 5 + 1) % 34, '#fff1f2');
  } else if (theme === 'blue_hills') {
    fill(0, 0, 36, 16, '#bae6fd'); fill(0, 16, 36, 20, '#3b82f6');
    fill(0, 21, 36, 15, '#1d4ed8');
    for (let y = 19; y < 34; y += 4) fill(2, y, 16 - (y - 19) * 0.4, 2, '#facc15');
    fill(24, 15, 7, 7, '#a855f7'); fill(26, 22, 2, 5, '#4c1d95');
    fill(20, 18, 5, 5, '#c084fc');
  } else if (theme === 'tulips') {
    fill(0, 0, 36, 14, '#fbcfe8'); fill(0, 14, 36, 22, '#4ade80');
    fill(0, 22, 36, 14, '#16a34a');
    const tCols = ['#a855f7', '#ec4899', '#f43f5e', '#c084fc', '#fde047'];
    for (let r = 0; r < 3; r++) {
      for (let c0 = 2; c0 < 34; c0 += 4) {
        const yy = 14 + r * 6 + ((c0 + r) % 2);
        fill(c0, yy, 3, 4, tCols[(c0 + r) % tCols.length]);
        fill(c0 + 1, yy + 4, 1, 3, '#15803d');
      }
    }
  } else if (theme === 'check_fruit') {
    for (let y = 0; y < 36; y += 6) for (let x = 0; x < 36; x += 6) fill(x, y, 6, 6, ((x + y) / 6) % 2 === 0 ? '#facc15' : '#fb7185');
    fill(9, 8, 18, 18, '#f43f5e'); fill(11, 6, 14, 4, '#fb7185'); fill(16, 3, 3, 4, '#16a34a');
    fill(13, 12, 4, 4, '#fda4af');
  } else if (theme === 'amber_berry') {
    fill(0, 0, 36, 36, '#eab308');
    const pts = [[6,6,'#0284c7'],[22,5,'#f97316'],[14,17,'#fb7185'],[26,18,'#0284c7'],[7,25,'#f97316'],[20,28,'#0ea5e9']];
    pts.forEach(([bx, by, col]) => {
      fill(bx, by, 7, 7, col); fill(bx + 1, by - 1, 5, 1, col); fill(bx + 2, by - 3, 2, 2, '#15803d');
      dot(bx + 2, by + 2, '#fef9c3');
    });
  } else if (theme === 'sunflower') {
    fill(0, 0, 36, 12, '#fda4af'); fill(0, 12, 36, 24, '#0f766e');
    for (let x = 3; x < 34; x += 7) {
      const yy = 10 + (x % 3) * 3;
      fill(x + 2, yy + 5, 2, 16, '#14532d');
      fill(x, yy, 6, 6, '#facc15'); fill(x + 1, yy + 1, 4, 4, '#78350f');
    }
  } else if (theme === 'coastal_sun') {
    fill(0, 0, 36, 20, '#0284c7');
    fill(14, 8, 8, 8, '#facc15'); // sun
    for (let i = 0; i < 6; i++) { fill(i * 6, 0, 3, 14, i % 2 === 0 ? '#facc15' : '#38bdf8'); }
    fill(0, 18, 36, 18, '#f97316'); fill(4, 24, 28, 12, '#ea580c');
    fill(0, 29, 36, 7, '#0ea5e9');
  } else if (theme === 'check_pear') {
    for (let y = 0; y < 36; y += 6) for (let x = 0; x < 36; x += 6) fill(x, y, 6, 6, ((x + y) / 6) % 2 === 0 ? '#2dd4bf' : '#fb7185');
    fill(6, 10, 11, 16, '#ea580c'); fill(8, 6, 7, 5, '#f97316'); fill(11, 4, 2, 3, '#78350f');
    fill(19, 13, 12, 14, '#9333ea'); fill(21, 11, 8, 3, '#a855f7'); fill(24, 9, 2, 3, '#4c1d95');
  } else if (theme === 'mushrooms') {
    fill(0, 0, 36, 14, '#a16207'); fill(0, 14, 36, 22, '#b45309');
    const ms = [[5,22],[14,18],[24,23],[10,27],[20,27]];
    ms.forEach(([mx, my]) => {
      fill(mx + 2, my + 3, 3, 4, '#fef3c7');
      fill(mx, my, 7, 4, '#ea580c'); dot(mx + 2, my + 1, '#fff7ed'); dot(mx + 5, my + 2, '#fff7ed');
    });
    for (let x = 2; x < 34; x += 5) fill(x, 6, 2, 10, '#422006');
  } else if (theme === 'pine_dusk') {
    fill(0, 0, 36, 12, '#6b21a8'); fill(0, 12, 36, 24, '#4d7c0f');
    for (let x = 4; x < 33; x += 9) {
      fill(x, 10, 6, 12, '#365314'); fill(x + 1, 7, 4, 4, '#3f6212'); fill(x + 2, 22, 2, 6, '#713f12');
    }
    for (let i = 0; i < 16; i++) dot((i * 7 + 2) % 36, (i * 3 + 1) % 10, '#e9d5ff');
  } else {
    // December: cozy snow village (exact signature tile from reference!)
    fill(0, 0, 36, 16, '#bae6fd'); fill(0, 16, 36, 20, '#e2e8f0');
    fill(0, 24, 36, 12, '#f1f5f9');
    // Cozy snow-capped houses
    fill(6, 15, 8, 7, '#f8fafc'); fill(5, 13, 10, 3, '#e11d48'); fill(8, 18, 2, 3, '#f59e0b');
    fill(19, 17, 10, 8, '#f8fafc'); fill(18, 15, 12, 3, '#0d9488'); fill(22, 20, 3, 3, '#facc15');
    // Pine trees
    fill(15, 11, 3, 7, '#0f766e'); fill(29, 12, 4, 9, '#15803d');
    for (let i = 0; i < 20; i++) dot((i * 13 + 2) % 36, (i * 5 + 1) % 22, '#ffffff');
  }
  // Authentic risograph halftone grain speckle
  for (let y = 0; y < ch; y += 2) {
    for (let x = (y % 4 === 0 ? 0 : 1); x < cw; x += 4) {
      g.fillStyle = ((x * 7 + y * 13) % 3 === 0) ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.06)';
      g.fillRect(x, y, 1, 1);
    }
  }
  _risoArtCache[monthIdx] = c;
  return c;
}

// Wide 72x24 (3:1) Risograph Pixel-Art Panorama for Block Calendar banner (1:1 square pixels, zero stretching!)
const _risoWideArtCache = {};
function getRisoWideMonthArtCanvas(monthIdx) {
  if (_risoWideArtCache[monthIdx]) return _risoWideArtCache[monthIdx];
  const cw = 72, ch = 24;
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  const fill = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const dot = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const theme = CAL_MONTH_META[monthIdx].theme;

  if (theme === 'snowman') {
    fill(0, 0, cw, ch, '#ec4899');
    for (let x = 3; x < cw - 4; x += 8) { fill(x, 7, 4, 10, '#be185d'); fill(x + 1, 5, 2, 2, '#be185d'); }
    fill(0, 17, cw, 7, '#fbcfe8'); fill(0, 20, cw, 4, '#f9a8d4');
    // Snowman centered nicely
    fill(32, 12, 8, 7, '#fff7ed'); fill(33, 7, 6, 5, '#fff7ed');
    fill(32, 6, 8, 2, '#1e293b'); fill(34, 3, 4, 3, '#1e293b');
    dot(34, 9, '#1e293b'); dot(37, 9, '#1e293b'); fill(35, 10, 3, 1, '#f97316');
    for (let i = 0; i < 28; i++) dot((i * 13 + 3) % cw, (i * 5 + 1) % 16, '#ffffff');
  } else if (theme === 'sakura_snow') {
    fill(0, 0, cw, 10, '#a78bfa'); fill(0, 10, cw, 14, '#f5d0fe');
    for (let x = 5; x < cw - 4; x += 10) {
      fill(x, 6, 2, 12, '#881337'); fill(x - 2, 8, 6, 2, '#be123c');
      fill(x - 2, 4, 5, 4, '#fb7185'); fill(x + 2, 10, 3, 2, '#9f1239');
    }
    for (let i = 0; i < 30; i++) dot((i * 11 + 4) % cw, (i * 7 + 1) % ch, '#fff1f2');
  } else if (theme === 'blue_hills') {
    fill(0, 0, cw, 10, '#bae6fd'); fill(0, 10, cw, 14, '#3b82f6');
    fill(0, 15, cw, 9, '#1d4ed8');
    for (let y = 13; y < 23; y += 3) fill(4, y, 26 - (y - 13) * 1.1, 2, '#facc15');
    [44, 56].forEach((tx, idx) => {
      fill(tx, 9 + idx, 6, 6, idx === 0 ? '#a855f7' : '#c084fc');
      fill(tx + 2, 15 + idx, 2, 4, '#4c1d95');
    });
  } else if (theme === 'tulips') {
    fill(0, 0, cw, 9, '#fbcfe8'); fill(0, 9, cw, 15, '#4ade80');
    fill(0, 16, cw, 8, '#16a34a');
    const tCols = ['#a855f7', '#ec4899', '#f43f5e', '#c084fc', '#fde047'];
    for (let r = 0; r < 2; r++) {
      for (let c0 = 3; c0 < cw - 3; c0 += 5) {
        const yy = 8 + r * 7 + ((c0 + r) % 2);
        fill(c0, yy, 3, 4, tCols[(c0 + r) % tCols.length]);
        fill(c0 + 1, yy + 4, 1, 3, '#15803d');
      }
    }
  } else if (theme === 'check_fruit') {
    for (let y = 0; y < ch; y += 6) for (let x = 0; x < cw; x += 6) fill(x, y, 6, 6, ((x + y) / 6) % 2 === 0 ? '#facc15' : '#fb7185');
    [14, 34, 54].forEach((fx) => {
      fill(fx - 5, 6, 12, 12, '#f43f5e'); fill(fx - 3, 5, 8, 3, '#fb7185');
      fill(fx, 2, 2, 3, '#16a34a'); fill(fx - 2, 9, 3, 3, '#fda4af');
    });
  } else if (theme === 'amber_berry') {
    fill(0, 0, cw, ch, '#eab308');
    const pts = [[6,6,'#0284c7'],[20,11,'#f97316'],[34,5,'#fb7185'],[48,11,'#0284c7'],[60,6,'#f97316'],[12,15,'#0ea5e9'],[42,15,'#0ea5e9']];
    pts.forEach(([bx, by, col]) => {
      fill(bx, by, 6, 6, col); fill(bx + 1, by - 1, 4, 1, col); fill(bx + 2, by - 3, 2, 2, '#15803d');
      dot(bx + 2, by + 2, '#fef9c3');
    });
  } else if (theme === 'sunflower') {
    fill(0, 0, cw, 8, '#fda4af'); fill(0, 8, cw, 16, '#0f766e');
    for (let x = 4; x < cw - 5; x += 9) {
      const yy = 6 + (x % 3) * 2;
      fill(x + 2, yy + 5, 2, 12, '#14532d');
      fill(x, yy, 6, 6, '#facc15'); fill(x + 1, yy + 1, 4, 4, '#78350f');
    }
  } else if (theme === 'coastal_sun') {
    fill(0, 0, cw, 13, '#0284c7');
    for (let i = 0; i < 12; i++) fill(i * 6, 0, 3, 9, i % 2 === 0 ? '#facc15' : '#38bdf8');
    fill(32, 5, 8, 8, '#facc15');
    fill(0, 12, cw, 12, '#f97316'); fill(8, 16, cw - 16, 8, '#ea580c');
    fill(0, 19, cw, 5, '#0ea5e9');
  } else if (theme === 'check_pear') {
    for (let y = 0; y < ch; y += 6) for (let x = 0; x < cw; x += 6) fill(x, y, 6, 6, ((x + y) / 6) % 2 === 0 ? '#2dd4bf' : '#fb7185');
    [14, 46].forEach((px0) => {
      fill(px0, 8, 9, 11, '#ea580c'); fill(px0 + 2, 5, 5, 4, '#f97316'); fill(px0 + 4, 3, 2, 2, '#78350f');
      fill(px0 + 13, 10, 9, 10, '#9333ea'); fill(px0 + 15, 8, 5, 3, '#a855f7'); fill(px0 + 17, 6, 2, 2, '#4c1d95');
    });
  } else if (theme === 'mushrooms') {
    fill(0, 0, cw, 9, '#a16207'); fill(0, 9, cw, 15, '#b45309');
    for (let x = 3; x < cw - 2; x += 7) fill(x, 3, 2, 8, '#422006');
    const ms = [[6,14],[18,12],[30,15],[43,12],[56,14]];
    ms.forEach(([mx, my]) => {
      fill(mx + 2, my + 3, 3, 4, '#fef3c7');
      fill(mx, my, 7, 4, '#ea580c'); dot(mx + 2, my + 1, '#fff7ed'); dot(mx + 5, my + 2, '#fff7ed');
    });
  } else if (theme === 'pine_dusk') {
    fill(0, 0, cw, 8, '#6b21a8'); fill(0, 8, cw, 16, '#4d7c0f');
    for (let x = 5; x < cw - 6; x += 11) {
      fill(x, 7, 6, 9, '#365314'); fill(x + 1, 4, 4, 4, '#3f6212'); fill(x + 2, 16, 2, 5, '#713f12');
    }
    for (let i = 0; i < 24; i++) dot((i * 11 + 2) % cw, (i * 3 + 1) % 7, '#e9d5ff');
  } else {
    // December: cozy panoramic snow village
    fill(0, 0, cw, 10, '#bae6fd'); fill(0, 10, cw, 14, '#e2e8f0');
    fill(0, 17, cw, 7, '#f1f5f9');
    // 3 cozy snow-capped houses + pines
    fill(8, 10, 9, 7, '#f8fafc');  fill(7, 8, 11, 3, '#e11d48');  fill(11, 13, 2, 3, '#f59e0b');
    fill(28, 11, 11, 7, '#f8fafc'); fill(27, 9, 13, 3, '#0d9488'); fill(32, 14, 3, 3, '#facc15');
    fill(50, 10, 9, 7, '#f8fafc'); fill(49, 8, 11, 3, '#e11d48'); fill(53, 13, 2, 3, '#f59e0b');
    [21, 43, 63].forEach((px0, i) => fill(px0, 7 + (i % 2), 3, 8, i === 1 ? '#15803d' : '#0f766e'));
    for (let i = 0; i < 30; i++) dot((i * 13 + 2) % cw, (i * 5 + 1) % 15, '#ffffff');
  }
  // Halftone grain speckle
  for (let y = 0; y < ch; y += 2) {
    for (let x = (y % 4 === 0 ? 0 : 1); x < cw; x += 4) {
      g.fillStyle = ((x * 7 + y * 13) % 3 === 0) ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.06)';
      g.fillRect(x, y, 1, 1);
    }
  }
  _risoWideArtCache[monthIdx] = c;
  return c;
}

function drawRisoMonthArt(x, y, w, h, monthIdx) {
  const targetAspect = w / Math.max(1, h);
  const art = (targetAspect >= 1.75) ? getRisoWideMonthArtCanvas(monthIdx) : getRisoMonthArtCanvas(monthIdx);
  const srcW0 = art.width, srcH0 = art.height;
  const srcAspect = srcW0 / Math.max(1, srcH0);
  let sx = 0, sy = 0, sw = srcW0, sh = srcH0;
  if (targetAspect > srcAspect) {
    sh = srcW0 / targetAspect;
    sy = (srcH0 - sh) * 0.5;
  } else if (targetAspect < srcAspect) {
    sw = srcH0 * targetAspect;
    sx = (srcW0 - sw) * 0.5;
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function drawBlockSheetContent(sx, sy, sw, sh, dt, isTopSheet, peelProgress = 0) {
  const mm = dt.getMonth();
  const meta = CAL_MONTH_META[mm];
  const lun = solarToLunarVN(dt.getDate(), mm + 1, dt.getFullYear());
  const isSun = dt.getDay() === 0;
  const isRam = lun.day === 15;
  const isM1  = lun.day === 1;

  // Warm riso stationery paper card
  ctx.fillStyle = meta.paper;
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = '#d6cfc2';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);

  // Top seasonal risograph pixel banner
  const artH = 82;
  drawRisoMonthArt(sx + 10, sy + 10, sw - 20, artH, mm);
  ctx.strokeStyle = 'rgba(43,34,26,0.16)';
  ctx.strokeRect(sx + 10.5, sy + 10.5, sw - 21, artH - 1);

  // Month & Year header row
  ctx.fillStyle = '#334155';
  ctx.font = `900 13px ${SANS}`;
  ctx.fillText(`${meta.vi.toUpperCase()} · ${dt.getFullYear()}`, sx + 12, sy + artH + 28);
  ctx.fillStyle = isSun ? '#dc2626' : meta.accent;
  ctx.textAlign = 'right';
  ctx.fillText(CAL_WEEKDAYS_VI[dt.getDay()], sx + sw - 12, sy + artH + 28);
  ctx.textAlign = 'left';

  // Thin hairline rule
  ctx.fillStyle = 'rgba(43,34,26,0.14)';
  ctx.fillRect(sx + 12, sy + artH + 35, sw - 24, 1.5);

  // HUGE Risograph Day Number
  ctx.fillStyle = isSun ? '#dc2626' : meta.accent;
  ctx.font = `900 84px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText(String(dt.getDate()), sx + sw / 2, sy + artH + 112);
  ctx.textAlign = 'left';

  // Special Mùng 1 / Rằm 15 Stamp!
  if (isRam || isM1) {
    const stTxt = isRam ? '🌕 NGÀY RẰM' : '🌑 MÙNG 1';
    const stBg  = isRam ? '#fef3c7' : '#e0e7ff';
    const stCol = isRam ? '#b45309' : '#4338ca';
    const stW = 104, stX = sx + sw - stW - 12, stY = sy + artH + 42;
    ctx.fillStyle = stBg; ctx.fillRect(stX, stY, stW, 22);
    ctx.strokeStyle = stCol; ctx.lineWidth = 1.5; ctx.strokeRect(stX, stY, stW, 22);
    ctx.fillStyle = stCol; ctx.font = `900 11px ${SANS}`; ctx.textAlign = 'center';
    ctx.fillText(stTxt, stX + stW / 2, stY + 15);
    ctx.textAlign = 'left';
  }

  // Lunar Footer Divider + Info
  const fy = sy + sh - 60;
  ctx.fillStyle = 'rgba(43,34,26,0.14)';
  ctx.fillRect(sx + 12, fy, sw - 24, 1.5);
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 13px ${SANS}`;
  const leapTag = lun.leap ? ' (nhuận)' : '';
  ctx.fillText(`Âm lịch: ${lun.day}/${lun.month}${leapTag} · ${lun.canYear}`, sx + 12, fy + 20);
  ctx.fillStyle = '#64748b';
  ctx.font = `700 12px ${SANS}`;
  ctx.fillText(`Ngày ${lun.canDay}`, sx + 12, fy + 39);

  // Curled interactive bottom-right page corner (grows dynamically as user hovers or grabs & pulls!)
  if (isTopSheet) {
    const curlHov = hoveredHotspotId === 'cal_sheet_grab' || hoveredHotspotId === 'cal_tear_btn';
    const cs = Math.round((curlHov ? 36 : 26) + Math.min(1, peelProgress) * 44);
    // Cut-away corner reveal shadow
    ctx.fillStyle = `rgba(15,23,42,${(0.16 + Math.min(1, peelProgress) * 0.22).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(sx + sw - cs - 5, sy + sh);
    ctx.lineTo(sx + sw, sy + sh - cs - 5);
    ctx.lineTo(sx + sw, sy + sh);
    ctx.closePath();
    ctx.fill();
    // Folded warm paper underside triangle
    ctx.fillStyle = peelProgress > 0.05 ? '#f5efe2' : '#e9e2d3';
    ctx.beginPath();
    ctx.moveTo(sx + sw - cs, sy + sh);
    ctx.lineTo(sx + sw - cs, sy + sh - cs);
    ctx.lineTo(sx + sw, sy + sh - cs);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b9af9b'; ctx.lineWidth = 1.2; ctx.stroke();
  }
}

function wrapTextByWidth(text, maxW, maxLines = 4) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? (cur + ' ' + w) : w;
    if (ctx.measureText(test).width <= maxW || !cur) {
      cur = test;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function drawCalendarScreen(now) {
  // Warm stationery spread backdrop
  const bx = 12, by = 48, bw = W - 24, bh = H - by - 8;
  drawPixelCardBox(bx, by, bw, bh, '#f4f1ea', '#2b221a', '#faf8f3', 'rgba(28,22,17,0.34)', 4);

  // Compact Top Stationery Bar (y = 50..82)
  const hh = 34;
  px(bx + 2, by + 2, bw - 4, hh, '#2b221a');

  // Back button
  const bkB = { id: 'cal_back', x: bx + 8, y: by + 6, w: 28, h: 26, action: () => { sfx('click'); screen = 'menu_hub'; lastLcdDraw = 0; } };
  touchHotspots.push(bkB);
  drawPixelCardBox(bkB.x, bkB.y, bkB.w, bkB.h, hoveredHotspotId === 'cal_back' ? '#ffffff' : '#475569', '#0f172a', null, null, 2);
  ctx.fillStyle = hoveredHotspotId === 'cal_back' ? '#0f172a' : '#ffffff'; ctx.font = `900 13px ${SANS}`;
  ctx.fillText('◀', bkB.x + 8, bkB.y + 18);

  // Mode Tabs: Lịch Block | Lịch Tháng
  const tabDefs = [
    { id: 'cal_tab_block', key: 'block', label: '✂️ Lịch Block', x: bx + 44, w: 122 },
    { id: 'cal_tab_month', key: 'month', label: '🗓 Lịch Tháng', x: bx + 172, w: 122 },
  ];
  tabDefs.forEach(tb => {
    const active = calState.tab === tb.key;
    const hs = { id: tb.id, x: tb.x, y: by + 6, w: tb.w, h: 26, action: () => { sfx('click'); calState.tab = tb.key; lastLcdDraw = 0; lcdDirty = true; } };
    touchHotspots.push(hs);
    drawPixelCardBox(hs.x, hs.y, hs.w, hs.h, active ? '#faf7f0' : (hoveredHotspotId === tb.id ? '#475569' : '#334155'), '#0f172a', null, null, 2);
    ctx.fillStyle = active ? '#c83e3b' : '#e2e8f0';
    ctx.font = `900 12px ${SANS}`; ctx.textAlign = 'center';
    ctx.fillText(tb.label, hs.x + hs.w / 2, hs.y + 17);
    ctx.textAlign = 'left';
  });

  // Lunar Reminder Toggle Pill (Nhắc M1/15)
  const remB = { id: 'cal_rem', x: bx + bw - 160, y: by + 6, w: 118, h: 26, action: () => {
    sfx('click'); calState.remindLunar = !calState.remindLunar; saveCalState();
    showSpeech(calState.remindLunar ? '🔔 Đã bật nhắc Âm lịch Mùng 1 & Rằm 15!' : '🔕 Đã tắt nhắc Âm lịch Mùng 1 & Rằm 15.', 2000);
    lastLcdDraw = 0; lcdDirty = true;
  }};
  touchHotspots.push(remB);
  drawPixelCardBox(remB.x, remB.y, remB.w, remB.h, calState.remindLunar ? '#fef3c7' : '#334155', '#0f172a', null, null, 2);
  ctx.fillStyle = calState.remindLunar ? '#92400e' : '#94a3b8';
  ctx.font = `900 11px ${SANS}`; ctx.textAlign = 'center';
  ctx.fillText(calState.remindLunar ? '🔔 Nhắc M1/15' : '🔕 Tắt nhắc', remB.x + remB.w / 2, remB.y + 17);
  ctx.textAlign = 'left';

  // Close button
  const clB = { id: 'cal_close', x: bx + bw - 36, y: by + 6, w: 28, h: 26, action: () => { sfx('click'); goHome(); } };
  touchHotspots.push(clB);
  drawPixelCardBox(clB.x, clB.y, clB.w, clB.h, hoveredHotspotId === 'cal_close' ? '#ffffff' : '#475569', '#0f172a', null, null, 2);
  ctx.fillStyle = hoveredHotspotId === 'cal_close' ? '#0f172a' : '#ffffff'; ctx.font = `900 13px ${SANS}`;
  ctx.fillText('✕', clB.x + 8, clB.y + 18);

  const contentY = by + hh + 8;
  const contentH = bh - hh - 16;

  if (calState.tab === 'block') {
    // ======================================================
    // MODE A: INTERACTIVE TEAR-OFF DAILY BLOCK CALENDAR
    // ======================================================
    const blkX = bx + 14, blkY = contentY + 2, blkW = 282, blkH = contentH - 6;

    // Physical crimson metal clamp bar at top of block
    const clampH = 22;
    px(blkX, blkY, blkW, clampH, '#c83e3b');
    px(blkX, blkY, blkW, 4, 'rgba(255,255,255,0.22)');
    px(blkX, blkY + clampH - 2, blkW, 2, '#7f1d1d');
    // Two brass rivets
    [blkX + 26, blkX + blkW - 26].forEach(rx0 => {
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(rx0, blkY + 11, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1; ctx.stroke();
    });
    ctx.fillStyle = '#fffbeb'; ctx.font = `900 10px ${SANS}`; ctx.textAlign = 'center';
    ctx.fillText('LỊCH BLOCK MOCHI', blkX + blkW / 2, blkY + 14);
    ctx.textAlign = 'left';

    const shX = blkX + 4, shY = blkY + clampH, shW = blkW - 8, shH = blkH - clampH - 6;
    calState.sheetRect = { x: shX, y: shY, w: shW, h: shH };

    // Stacked paper depth beneath top sheet
    ctx.fillStyle = '#dcd5c7'; ctx.fillRect(shX + 5, shY + 5, shW, shH);
    ctx.fillStyle = '#eae4d7'; ctx.fillRect(shX + 2.5, shY + 2.5, shW, shH);

    // Handle active tear-off animation
    let topDate = calState.viewDate;
    let underDate = new Date(topDate.getTime() + 86400000);
    let tearingT = 0;
    if (calState.tearAnim) {
      const elapsed = now - calState.tearAnim.start;
      tearingT = Math.min(1, Math.max(0, elapsed / calState.tearAnim.dur));
      topDate = calState.tearAnim.fromDate;
      underDate = calState.tearAnim.toDate;
      lcdDirty = true;
      if (tearingT >= 1) {
        calState.viewDate = calState.tearAnim.toDate;
        calState.monthYear = calState.viewDate.getFullYear();
        calState.monthIdx = calState.viewDate.getMonth();
        calState.tearAnim = null;
        tearingT = 0;
        topDate = calState.viewDate;
      }
    }

    // Compute live grab-and-drag peel or elastic snap-back transform
    let liveOx = 0, liveOy = 0, liveRot = 0, liveProg = 0, liveDir = 1;
    const dTear = calState.dragTear;
    if (!calState.tearAnim && dTear) {
      if (dTear.active) {
        const tf = _getCalDragTransform(dTear);
        liveOx = tf.ox; liveOy = tf.oy; liveRot = tf.rot; liveProg = tf.progress; liveDir = tf.dir;
        lcdDirty = true;
      } else if (dTear.snapBack) {
        const sb = dTear.snapBack;
        const st = Math.min(1, Math.max(0, (now - sb.start) / sb.dur));
        // Smooth damped elastic spring-back
        const k = 1 - st;
        const spring = k * k * Math.cos(st * Math.PI * 1.4);
        const tf0 = _getCalDragTransform({ dx: sb.fromDx, dy: sb.fromDy, progress: sb.fromProgress, dir: sb.dir });
        liveOx = tf0.ox * spring;
        liveOy = Math.max(0, tf0.oy * spring);
        liveRot = tf0.rot * spring;
        liveProg = Math.max(0, tf0.progress * k * k);
        liveDir = sb.dir;
        lcdDirty = true;
        if (st >= 1) dTear.snapBack = null;
      }
    }

    // Draw next day's sheet underneath (revealed smoothly as you peel & tear!)
    drawBlockSheetContent(shX, shY, shW, shH, underDate, false, 0);

    // Cast dynamic drop shadow onto under-sheet while peeling
    if (liveProg > 0.01 && tearingT === 0) {
      ctx.save();
      ctx.fillStyle = `rgba(15,23,42,${(0.10 + liveProg * 0.24).toFixed(2)})`;
      ctx.fillRect(shX + 4 + liveOx * 0.35, shY + 6 + liveOy * 0.55, shW - 6, shH - 6);
      ctx.restore();
    }

    // Draw current top sheet (live grab-peel OR tear-off flutter!)
    ctx.save();
    if (tearingT > 0) {
      const ta = calState.tearAnim;
      const ease = tearingT * tearingT * (3 - 2 * tearingT);
      const dir = ta.dir || 1;
      const curOx = (ta.initOx || 0) + ease * (dir * 95);
      const curOy = (ta.initOy || 0) + ease * 168;
      const curRot = (ta.initRot || 0) + ease * (dir * 0.44);
      const pvX = dir >= 0 ? shW * 0.14 : shW * 0.86;
      ctx.translate(shX + pvX + curOx, shY + curOy);
      ctx.rotate(curRot);
      ctx.globalAlpha = Math.max(0, 1 - Math.pow(tearingT, 1.7));
      drawBlockSheetContent(-pvX, 0, shW, shH, topDate, true, Math.min(1, (ta.initProg || 0.2) + ease * 0.8));
    } else if (liveProg > 0.002) {
      const pvX = liveDir >= 0 ? shW * 0.12 : shW * 0.88;
      ctx.translate(shX + pvX + liveOx, shY + liveOy);
      ctx.rotate(liveRot);
      drawBlockSheetContent(-pvX, 0, shW, shH, topDate, true, liveProg);
    } else {
      drawBlockSheetContent(shX, shY, shW, shH, topDate, true, 0);
    }
    ctx.restore();

    // Progressive perforated tear-line right below clamp (rips visibly as you drag!)
    const ripFrac = tearingT > 0 ? 1 : Math.min(1, liveProg * 1.15);
    const intactW = Math.max(0, (shW - 8) * (1 - ripFrac));
    if (intactW > 2) {
      ctx.strokeStyle = 'rgba(43,34,26,0.36)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (liveDir >= 0) {
        ctx.moveTo(shX + 4, shY + 2);
        ctx.lineTo(shX + 4 + intactW, shY + 2);
      } else {
        ctx.moveTo(shX + shW - 4 - intactW, shY + 2);
        ctx.lineTo(shX + shW - 4, shY + 2);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (ripFrac > 0.04 && tearingT === 0) {
      // Tiny torn paper teeth along ripped top edge
      const ripStart = liveDir >= 0 ? (shX + 4 + intactW) : (shX + 4);
      const ripEnd = liveDir >= 0 ? (shX + shW - 4) : (shX + shW - 4 - intactW);
      ctx.fillStyle = '#faf7f0';
      ctx.beginPath();
      ctx.moveTo(ripStart, shY);
      for (let tx = ripStart; tx < ripEnd; tx += 6) {
        ctx.lineTo(tx + 3, shY + 4);
        ctx.lineTo(Math.min(ripEnd, tx + 6), shY + 1);
      }
      ctx.lineTo(ripEnd, shY);
      ctx.closePath();
      ctx.fill();
    }

    // Floating tactile pull indicator pill while dragging or after a quick tap nudge
    if (dTear && (dTear.active || now < (dTear.nudgeUntil || 0)) && !calState.tearAnim) {
      const readyToTear = dTear.active && dTear.progress >= 0.34;
      const hintTxt = readyToTear ? '✂️ Thả tay để xé!' : (dTear.active ? '👇 Kéo xuống nữa để xé...' : '👆 Giữ & kéo tờ lịch xuống để xé!');
      const pillW = Math.min(shW - 24, readyToTear ? 148 : 210);
      const pillX = shX + (shW - pillW) / 2, pillY = shY + shH - 30;
      ctx.fillStyle = readyToTear ? '#c83e3b' : 'rgba(43,34,26,0.84)';
      ctx.fillRect(pillX, pillY, pillW, 22);
      ctx.strokeStyle = readyToTear ? '#fef08a' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, 21);
      ctx.fillStyle = '#ffffff'; ctx.font = `900 11px ${SANS}`; ctx.textAlign = 'center';
      ctx.fillText(hintTxt, pillX + pillW / 2, pillY + 15);
      ctx.textAlign = 'left';
    }

    // Hover-only hotspot so bottom-right corner lifts invitingly on mouseover (actual tear is grab-and-drag!)
    touchHotspots.push({ id: 'cal_sheet_grab', x: shX, y: shY, w: shW, h: shH, action: () => {} });

    // ======================================================
    // RIGHT PANEL: LUNAR M1/15 REMINDERS + STREAK + CONTROLS
    // ======================================================
    const rx = blkX + blkW + 14, ry = contentY + 2, rw = bx + bw - rx - 12;
    const nowD = new Date();
    const mile = getNextLunarMilestones(nowD);

    // 1. Lunar Milestone Reminder Card (Mùng 1 & Rằm 15)
    const alertCardH = 136;
    drawPixelCardBox(rx, ry, rw, alertCardH, '#fffdf7', '#2b221a', '#ffffff', 'rgba(43,34,26,0.16)', 2);
    px(rx + 2, ry + 2, rw - 4, 24, mile.alertType ? '#b45309' : '#0f766e');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 11px ${SANS}`;
    ctx.fillText(mile.alertType ? '✨ SẮP TỚI NGÀY ÂM LỊCH QUAN TRỌNG' : '🌙 NHẮC ÂM LỊCH (MÙNG 1 & RẰM 15)', rx + 10, ry + 18);

    // Rằm 15 row
    const rY1 = ry + 34;
    const isRamSoon = mile.nextRam && mile.nextRam.days <= 1;
    ctx.fillStyle = isRamSoon ? '#fef3c7' : '#f8fafc';
    ctx.fillRect(rx + 8, rY1, rw - 16, 40);
    ctx.strokeStyle = isRamSoon ? '#f59e0b' : '#cbd5e1'; ctx.lineWidth = 1.2;
    ctx.strokeRect(rx + 8, rY1, rw - 16, 40);
    ctx.fillStyle = '#b45309'; ctx.font = `900 13px ${SANS}`;
    if (mile.nextRam) {
      ctx.fillText(`🌕 Rằm (15/${mile.nextRam.lunar.month} ÂL)`, rx + 16, rY1 + 17);
      const ramSd = `${String(mile.nextRam.solar.getDate()).padStart(2,'0')}/${String(mile.nextRam.solar.getMonth()+1).padStart(2,'0')}`;
      const ramWhen = mile.nextRam.days === 0 ? 'HÔM NAY!' : (mile.nextRam.days === 1 ? `NGÀY MAI (${ramSd})` : `Còn ${mile.nextRam.days} ngày · ${ramSd}`);
      ctx.fillStyle = isRamSoon ? '#dc2626' : '#475569'; ctx.font = `800 11px ${SANS}`;
      ctx.fillText(ramWhen, rx + 16, rY1 + 33);
    } else {
      ctx.fillText('🌕 Rằm (15 ÂL)', rx + 16, rY1 + 24);
    }

    // Mùng 1 row
    const rY2 = ry + 82;
    const isM1Soon = mile.nextM1 && mile.nextM1.days <= 1;
    ctx.fillStyle = isM1Soon ? '#e0e7ff' : '#f8fafc';
    ctx.fillRect(rx + 8, rY2, rw - 16, 40);
    ctx.strokeStyle = isM1Soon ? '#6366f1' : '#cbd5e1'; ctx.lineWidth = 1.2;
    ctx.strokeRect(rx + 8, rY2, rw - 16, 40);
    ctx.fillStyle = '#4338ca'; ctx.font = `900 13px ${SANS}`;
    if (mile.nextM1) {
      ctx.fillText(`🌑 Mùng 1 (1/${mile.nextM1.lunar.month} ÂL)`, rx + 16, rY2 + 17);
      const m1Sd = `${String(mile.nextM1.solar.getDate()).padStart(2,'0')}/${String(mile.nextM1.solar.getMonth()+1).padStart(2,'0')}`;
      const m1When = mile.nextM1.days === 0 ? 'HÔM NAY!' : (mile.nextM1.days === 1 ? `NGÀY MAI (${m1Sd})` : `Còn ${mile.nextM1.days} ngày · ${m1Sd}`);
      ctx.fillStyle = isM1Soon ? '#4338ca' : '#475569'; ctx.font = `800 11px ${SANS}`;
      ctx.fillText(m1When, rx + 16, rY2 + 33);
    } else {
      ctx.fillText('🌑 Mùng 1 ÂL', rx + 16, rY2 + 24);
    }

    // 2. Daily Quote & Tear Streak Card
    const qy = ry + alertCardH + 10, qh = 114;
    drawPixelCardBox(rx, qy, rw, qh, '#fffdf7', '#2b221a', '#ffffff', 'rgba(43,34,26,0.14)', 2);
    ctx.fillStyle = '#ea580c'; ctx.font = `900 12px ${SANS}`;
    ctx.fillText(`🔥 Chuỗi xé lịch: ${calState.tearStreak || 0} ngày`, rx + 12, qy + 22);
    const todayKey = getDateKeyYMD(nowD);
    const viewKey = getDateKeyYMD(calState.viewDate);
    const statusMsg = (calState.lastTornKey !== todayKey && viewKey < todayKey)
      ? '👇 Giữ & kéo tờ lịch xuống để sang hôm nay!'
      : (viewKey === todayKey ? '✅ Đang xem đúng tờ lịch hôm nay' : `📅 Đang xem ngày ${calState.viewDate.getDate()}/${calState.viewDate.getMonth()+1}/${calState.viewDate.getFullYear()}`);
    ctx.fillStyle = '#0f766e'; ctx.font = `800 11px ${SANS}`;
    ctx.fillText(statusMsg, rx + 12, qy + 42);

    // Wrapped daily stationery quote
    const qIdx = (calState.viewDate.getDate() + calState.viewDate.getMonth() * 31) % CAL_DAILY_QUOTES.length;
    ctx.fillStyle = '#334155'; ctx.font = `700 12px ${SANS}`;
    const qLines = wrapTextByWidth(`"${CAL_DAILY_QUOTES[qIdx]}"`, rw - 24);
    qLines.slice(0, 3).forEach((ln, idx) => ctx.fillText(ln, rx + 12, qy + 66 + idx * 17));

    // 3. Action Buttons Row (Xé tờ lịch | Hôm nay)
    const actY = qy + qh + 12, actH = 44;
    const tearW = Math.floor(rw * 0.60);
    const tearB = { id: 'cal_tear_btn', x: rx, y: actY, w: tearW, h: actH, action: () => triggerCalendarTear() };
    touchHotspots.push(tearB);
    drawPixelCardBox(tearB.x, tearB.y, tearB.w, tearB.h, hoveredHotspotId === 'cal_tear_btn' ? '#dc2626' : '#c83e3b', '#2b221a', 'rgba(255,255,255,0.22)', 'rgba(28,22,17,0.28)', 3);
    ctx.fillStyle = '#ffffff'; ctx.font = `900 14px ${SANS}`; ctx.textAlign = 'center';
    ctx.fillText('✂️ XÉ TỜ LỊCH', tearB.x + tearB.w / 2, tearB.y + 27);
    ctx.textAlign = 'left';

    const todayW = rw - tearW - 8;
    const todayB = { id: 'cal_today_btn', x: rx + tearW + 8, y: actY, w: todayW, h: actH, action: () => {
      sfx('click');
      const n2 = new Date();
      calState.viewDate = new Date(n2.getFullYear(), n2.getMonth(), n2.getDate());
      calState.monthYear = n2.getFullYear();
      calState.monthIdx = n2.getMonth();
      lastLcdDraw = 0; lcdDirty = true;
    }};
    touchHotspots.push(todayB);
    drawPixelCardBox(todayB.x, todayB.y, todayB.w, todayB.h, hoveredHotspotId === 'cal_today_btn' ? '#e2e8f0' : '#fffdf7', '#2b221a', null, 'rgba(28,22,17,0.2)', 2);
    ctx.fillStyle = '#1e293b'; ctx.font = `900 12px ${SANS}`; ctx.textAlign = 'center';
    ctx.fillText('↺ Hôm nay', todayB.x + todayB.w / 2, todayB.y + 27);
    ctx.textAlign = 'left';

  } else {
    // ======================================================
    // MODE B: RISOGRAPH PIXEL-ART MONTHLY WALL CALENDAR (ảnh.webp!)
    // ======================================================
    const mYear = calState.monthYear, mIdx = calState.monthIdx;
    const meta = CAL_MONTH_META[mIdx];

    // Left stationery art column (x = bx+14 .. bx+238)
    const lx = bx + 14, ly = contentY + 4, lw = 216;
    drawPixelCardBox(lx, ly, lw, contentH - 10, meta.paper, '#d6cfc2', '#ffffff', 'rgba(43,34,26,0.14)', 2);
    drawRisoMonthArt(lx + 10, ly + 10, lw - 20, lw - 20, mIdx);
    ctx.strokeStyle = 'rgba(43,34,26,0.15)';
    ctx.strokeRect(lx + 10.5, ly + 10.5, lw - 21, lw - 21);

    // Month title + Lunar legend below art (100% tiếng Việt)
    ctx.fillStyle = '#0f172a'; ctx.font = `900 18px ${SANS}`;
    ctx.fillText(`${meta.vi.toUpperCase()} · ${mYear}`, lx + 12, ly + lw + 18);
    ctx.fillStyle = meta.accent; ctx.font = `800 12px ${SANS}`;
    const firstL = solarToLunarVN(1, mIdx + 1, mYear);
    const lastDay = new Date(mYear, mIdx + 1, 0).getDate();
    const lastL = solarToLunarVN(lastDay, mIdx + 1, mYear);
    const lunSpan = firstL.month === lastL.month ? `Tháng ${firstL.month} Âm lịch` : `Tháng ${firstL.month} – ${lastL.month} ÂL`;
    ctx.fillText(`${lunSpan} · ${firstL.canYear}`, lx + 12, ly + lw + 38);

    // Legend badges
    ctx.fillStyle = '#fef3c7'; ctx.fillRect(lx + 12, ly + lw + 50, 92, 22);
    ctx.fillStyle = '#b45309'; ctx.font = `800 11px ${SANS}`;
    ctx.fillText('🌕 Rằm (15)', lx + 18, ly + lw + 65);
    ctx.fillStyle = '#e0e7ff'; ctx.fillRect(lx + 110, ly + lw + 50, 94, 22);
    ctx.fillStyle = '#4338ca';
    ctx.fillText('🌑 Mùng 1', lx + 118, ly + lw + 65);

    // Right risograph calendar grid (with signature rotated vertical month spine!)
    const gx = lx + lw + 12, gy = contentY + 4, gw = bx + bw - gx - 12, gh = contentH - 10;
    drawPixelCardBox(gx, gy, gw, gh, meta.paper, '#d6cfc2', '#ffffff', 'rgba(43,34,26,0.14)', 2);

    // Rotated vertical Vietnamese month spine along left edge
    ctx.save();
    ctx.translate(gx + 22, gy + gh - 48);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#1e293b';
    ctx.font = `900 18px ${SANS}`;
    ctx.fillText(`${meta.vi.toUpperCase()} · ${mYear}`, 0, 0);
    ctx.restore();

    // 7-column hairline grid (Mon..Sun, Sunday in risograph accent!)
    const gridX = gx + 36, gridY = gy + 14, gridW = gw - 46, gridH = gh - 58;
    const colW = gridW / 7;
    const wkHdrs = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

    // Hairline vertical dividers (exact riso calendar aesthetic)
    ctx.strokeStyle = 'rgba(43,34,26,0.12)';
    ctx.lineWidth = 1;
    for (let c = 1; c < 7; c++) {
      const vx = Math.round(gridX + c * colW) + 0.5;
      ctx.beginPath(); ctx.moveTo(vx, gridY + 2); ctx.lineTo(vx, gridY + gridH - 4); ctx.stroke();
    }

    wkHdrs.forEach((lbl, idx) => {
      ctx.fillStyle = idx === 6 ? meta.accent : '#64748b';
      ctx.font = `900 11px ${SANS}`; ctx.textAlign = 'center';
      ctx.fillText(lbl, gridX + idx * colW + colW / 2, gridY + 14);
    });
    ctx.textAlign = 'left';

    // Days grid
    const firstDow = (new Date(mYear, mIdx, 1).getDay() + 6) % 7; // 0=Mon..6=Sun
    const totalRows = Math.ceil((firstDow + lastDay) / 7);
    const rowH = (gridH - 24) / Math.max(5, totalRows);
    const nowD = new Date();
    const todayY = nowD.getFullYear(), todayM = nowD.getMonth(), todayD = nowD.getDate();

    for (let day = 1; day <= lastDay; day++) {
      const idx = firstDow + (day - 1);
      const col = idx % 7, row = Math.floor(idx / 7);
      const cx = gridX + col * colW, cy = gridY + 22 + row * rowH;
      const isSun = col === 6;
      const isToday = (mYear === todayY && mIdx === todayM && day === todayD);
      const L = solarToLunarVN(day, mIdx + 1, mYear);
      const isRam = L.day === 15, isM1 = L.day === 1;

      const cellId = `cal_day_${day}`;
      touchHotspots.push({ id: cellId, x: cx + 1, y: cy + 1, w: colW - 2, h: rowH - 2, action: () => {
        sfx('click');
        calState.viewDate = new Date(mYear, mIdx, day);
        calState.tab = 'block';
        lastLcdDraw = 0; lcdDirty = true;
      }});

      const hov = hoveredHotspotId === cellId;
      if (isToday) {
        ctx.fillStyle = meta.accent;
        ctx.fillRect(cx + 3, cy + 2, colW - 6, rowH - 4);
      } else if (isRam) {
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(cx + 3, cy + 2, colW - 6, rowH - 4);
      } else if (isM1) {
        ctx.fillStyle = '#e0e7ff';
        ctx.fillRect(cx + 3, cy + 2, colW - 6, rowH - 4);
      } else if (hov) {
        ctx.fillStyle = 'rgba(43,34,26,0.08)';
        ctx.fillRect(cx + 3, cy + 2, colW - 6, rowH - 4);
      }

      // Gregorian numeral
      ctx.fillStyle = isToday ? '#ffffff' : (isSun ? meta.accent : '#1e293b');
      ctx.font = `900 15px ${SANS}`; ctx.textAlign = 'center';
      ctx.fillText(String(day), cx + colW / 2, cy + Math.min(20, rowH * 0.48));

      // Tiny Lunar numeral below
      const lTxt = isM1 ? `1/${L.month}` : (isRam ? '15★' : String(L.day));
      ctx.fillStyle = isToday ? 'rgba(255,255,255,0.92)' : (isRam ? '#b45309' : (isM1 ? '#4338ca' : '#94a3b8'));
      ctx.font = `800 9px ${SANS}`;
      ctx.fillText(lTxt, cx + colW / 2, cy + Math.min(34, rowH * 0.84));
    }
    ctx.textAlign = 'left';

    // Month navigation footer
    const navY = gy + gh - 34, navH = 26;
    const prevB = { id: 'cal_prev_m', x: gridX, y: navY, w: 96, h: navH, action: () => {
      sfx('click');
      if (calState.monthIdx === 0) { calState.monthIdx = 11; calState.monthYear--; }
      else calState.monthIdx--;
      lastLcdDraw = 0; lcdDirty = true;
    }};
    const nowB = { id: 'cal_now_m', x: gridX + 104, y: navY, w: 96, h: navH, action: () => {
      sfx('click');
      const n2 = new Date(); calState.monthYear = n2.getFullYear(); calState.monthIdx = n2.getMonth();
      lastLcdDraw = 0; lcdDirty = true;
    }};
    const nextB = { id: 'cal_next_m', x: gridX + 208, y: navY, w: 96, h: navH, action: () => {
      sfx('click');
      if (calState.monthIdx === 11) { calState.monthIdx = 0; calState.monthYear++; }
      else calState.monthIdx++;
      lastLcdDraw = 0; lcdDirty = true;
    }};
    [
      [prevB, '◀ Tháng trước'],
      [nowB,  'Hôm nay'],
      [nextB, 'Tháng sau ▶'],
    ].forEach(([b, txt]) => {
      touchHotspots.push(b);
      const h = hoveredHotspotId === b.id;
      drawPixelCardBox(b.x, b.y, b.w, b.h, h ? meta.accent : '#ffffff', '#2b221a', null, null, 2);
      ctx.fillStyle = h ? '#ffffff' : '#1e293b'; ctx.font = `800 11px ${SANS}`; ctx.textAlign = 'center';
      ctx.fillText(txt, b.x + b.w / 2, b.y + 17);
    });
    ctx.textAlign = 'left';
  }
}

function drawFunFactScreen(now) {
  // LEFT: Live Mochi on background stage (same split framing as Shop!)
  const targetX = 112;
  petX += (targetX - petX) * 0.18;
  petMoving = Math.abs(targetX - petX) > 3;
  drawMochi(petX, GROUND_Y - 24, now, false);

  // Date + Fact # pill above Mochi
  const dLbl = funFactState.date_label || getLocalDateKeyVN().slice(5).split('-').reverse().join('/');
  const pillTxt = funFactState.total > 0 ? `${dLbl} • #${funFactState.index}` : dLbl;
  ctx.font = `900 13px ${SANS}`;
  const pillW = Math.max(88, Math.ceil(ctx.measureText(pillTxt).width) + 22);
  drawPixelCardBox(18, 56, pillW, 28, '#e0f2fe', '#2b221a', '#f0f9ff', 'rgba(43,34,26,0.22)', 2);
  ctx.fillStyle = '#0369a1';
  ctx.fillText(pillTxt, 29, 75);

  // RIGHT: Warm Pixel Cartridge Fun Fact Card (216..626)
  const rx = 216, ry = 52, rw = W - rx - 14, fh = H - ry - 10;
  drawPixelCardBox(rx, ry, rw, fh, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(28,22,17,0.34)', 4);

  // Teal Header Bar
  const hh = 38;
  px(rx + 2, ry + 2, rw - 4, hh, '#0f766e');
  px(rx + 2, ry + 2, rw - 4, 4, 'rgba(255,255,255,0.25)');
  px(rx + 2, ry + hh + 2, rw - 4, 2, '#2b221a');

  if (funFactState.openedFromMenu) {
    const bkB = { id: 'ff_back', x: rx + 8, y: ry + 7, w: 30, h: 28, action: () => { sfx('click'); markFunFactSeenToday(); screen = 'menu_hub'; lastLcdDraw = 0; } };
    touchHotspots.push(bkB);
    const bkH = hoveredHotspotId === 'ff_back';
    drawPixelCardBox(bkB.x, bkB.y, bkB.w, bkB.h, bkH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
    ctx.fillStyle = bkH ? '#2b221a' : '#ffffff'; ctx.font = `900 14px ${SANS}`;
    ctx.fillText('◀', bkB.x + 9, bkB.y + 19);
  }

  ctx.fillStyle = '#ffffff'; ctx.font = `900 17px ${SANS}`;
  ctx.fillText('FUN FACT HÔM NAY', rx + (funFactState.openedFromMenu ? 46 : 16), ry + 26);

  const closeB = { id: 'ff_close', x: rx + rw - 38, y: ry + 7, w: 30, h: 28, action: () => { sfx('click'); markFunFactSeenToday(); goHome(); } };
  touchHotspots.push(closeB);
  const cH = hoveredHotspotId === 'ff_close';
  drawPixelCardBox(closeB.x, closeB.y, closeB.w, closeB.h, cH ? '#ffffff' : 'rgba(0,0,0,0.24)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
  ctx.fillStyle = cH ? '#2b221a' : '#ffffff'; ctx.font = `900 14px ${SANS}`;
  ctx.fillText('✕', closeB.x + 9, closeB.y + 19);

  // Inner Category Badge
  const catMeta = FUNFACT_CAT_META[funFactState.cat] || FUNFACT_CAT_META.khoa_hoc;
  const badgeY = ry + hh + 16;
  ctx.font = `900 11px ${SANS}`;
  const badgeW = Math.ceil(ctx.measureText(catMeta.label).width) + 20;
  drawPixelCardBox(rx + 18, badgeY, badgeW, 24, catMeta.bg, catMeta.bd, '#ffffff', 'rgba(43,34,26,0.10)', 1);
  ctx.fillStyle = catMeta.fg;
  ctx.fillText(catMeta.label, rx + 28, badgeY + 16);

  if (funFactState.total > 0) {
    ctx.fillStyle = '#9a8c77'; ctx.font = `700 11px ${SANS}`;
    const cntTxt = `${funFactState.index} / ${funFactState.total}`;
    ctx.fillText(cntTxt, rx + rw - 18 - Math.ceil(ctx.measureText(cntTxt).width), badgeY + 16);
  }

  // Body Text Box — auto-scale font size (26px -> 14px) so text fills card cleanly without clipping
  const bodyX = rx + 20, bodyY = badgeY + 34, bodyW = rw - 40, bodyH = fh - (bodyY - ry) - 60;
  if (funFactState.loading && !funFactState.text) {
    ctx.fillStyle = '#78716c'; ctx.font = `700 16px ${SANS}`;
    const lt = 'Đang lấy Fun Fact…';
    ctx.fillText(lt, bodyX + Math.round((bodyW - ctx.measureText(lt).width) / 2), bodyY + Math.round(bodyH / 2));
  } else {
    const rawTxt = String(funFactState.text || 'Chưa tải được Fun Fact hôm nay.').trim();
    const sizes = [26, 24, 22, 20, 18, 16, 14];
    let chosenSize = 14, chosenLines = [], chosenLH = 20;
    for (const sz of sizes) {
      ctx.font = `800 ${sz}px ${SANS}`;
      const lh = Math.round(sz * 1.38);
      const maxL = Math.max(1, Math.floor(bodyH / lh));
      const words = rawTxt.split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      let overflow = false;
      for (const w of words) {
        if (ctx.measureText(w).width > bodyW) { overflow = true; break; }
        const test = cur ? (cur + ' ' + w) : w;
        if (ctx.measureText(test).width <= bodyW) {
          cur = test;
        } else {
          lines.push(cur);
          cur = w;
          if (lines.length >= maxL) { overflow = true; break; }
        }
      }
      if (!overflow && cur) lines.push(cur);
      if (!overflow && lines.length * lh <= bodyH) {
        chosenSize = sz; chosenLines = lines; chosenLH = lh;
        break;
      }
    }
    if (!chosenLines.length) {
      ctx.font = `800 14px ${SANS}`;
      chosenLines = wrapFunFactLines(rawTxt, bodyW, Math.max(1, Math.floor(bodyH / 20)));
      chosenLH = 20;
    }
    ctx.fillStyle = '#2b221a'; ctx.font = `800 ${chosenSize}px ${SANS}`;
    const totalH = chosenLines.length * chosenLH;
    let ty = bodyY + Math.round((bodyH - totalH) / 2) + Math.round(chosenSize * 0.88);
    chosenLines.forEach((ln) => {
      ctx.fillText(ln, bodyX, ty);
      ty += chosenLH;
    });
  }

  // Single Full-Width Primary Button ("Biết rồi") — 1 Fun Fact per day
  const btnY = ry + fh - 48, btnH = 34;
  const okB = { id: 'ff_ok', x: rx + 18, y: btnY, w: rw - 36, h: btnH, action: () => {
    sfx('win');
    markFunFactSeenToday();
    goHome();
  } };
  touchHotspots.push(okB);
  const oH = hoveredHotspotId === 'ff_ok';
  drawPixelCardBox(okB.x, okB.y, okB.w, okB.h, oH ? '#14b8a6' : '#0f766e', '#2b221a', 'rgba(255,255,255,0.22)', 'rgba(43,34,26,0.22)', oH ? 3 : 2);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 14px ${SANS}`;
  const oTxt = '✓ Biết rồi';
  ctx.fillText(oTxt, okB.x + Math.round((okB.w - ctx.measureText(oTxt).width) / 2), okB.y + 22);
}

function drawShopScreen(now)      { drawUnifiedShop('shop', now); }
function drawAurasScreen(now)     { drawUnifiedShop('auras', now); }
function drawVipShellsScreen(now) { drawUnifiedShop('shells', now); }
function drawThemesScreen(now)    { drawUnifiedShop('themes', now || performance.now()); }

// Game-Style RPG Dialogue Overlay: Mochi stands live on the LEFT of Home, Chat floats on the RIGHT!
function drawPixelChatScreen(now) {
  // Smoothly move Mochi to the left side of the Home scene
  const targetChatX = 122;
  petX += (targetChatX - petX) * 0.18;
  petMoving = Math.abs(targetChatX - petX) > 3;

  const isReplying = now < chatReplyUntil;
  const isTyping = !chatBusy && !isReplying && document.activeElement === chatInput && (chatInput.value || '').length > 0;
  const chatState = chatBusy ? 'thinking' : (isReplying ? 'replying' : (isTyping ? 'typing' : 'idle'));

  // Draw live Mochi directly on the Home ground with pure animation (zero text status labels!)
  drawMochi(petX, GROUND_Y - 24, now, chatState === 'replying', chatState);

  // Animated pixel thought bubble above Mochi while AI is thinking
  if (chatState === 'thinking') {
    const tx = Math.round(petX - 42), ty = GROUND_Y - 146;
    px(tx + 3, ty + 3, 84, 32, 'rgba(0,0,0,0.35)');
    px(tx - 2, ty, 88, 32, '#090e18');
    px(tx, ty - 2, 84, 36, '#090e18');
    px(tx, ty, 84, 32, '#fffdf6');
    px(tx + 34, ty + 34, 10, 8, '#fffdf6');
    px(tx + 36, ty + 44, 6, 6, '#fffdf6');
    for (let di = 0; di < 3; di++) {
      const hop = Math.round(Math.sin(now * 0.013 - di * 1.1) * 4);
      px(tx + 18 + di * 18, ty + 13 + hop, 7, 7, '#6d28d9');
    }
  }

  // Translucent RPG Dialogue Panel floating over the RIGHT side of Home
  const rx = 230, ry = 54, rw = W - rx - 14, fh = H - ry - 12;
  px(rx + 4, ry + 4, rw, fh, 'rgba(0, 0, 0, 0.36)');
  px(rx - 3, ry, rw + 6, fh, '#0b111d');
  px(rx, ry - 3, rw, fh + 6, '#0b111d');
  px(rx, ry, rw, fh, 'rgba(15, 23, 42, 0.84)');
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rx + 2, ry + 2, rw - 4, fh - 4);

  // Minimal top controls ([TLX]/[VNI]/[EN] Vietnamese IME + scroll ▲/▼ + close ✕)
  const closeB = { id: 'chat_close', x: rx + rw - 36,  y: ry + 8, w: 28, h: 26, action: () => { sfx('click'); setChatOpen(false); } };
  const downB  = { id: 'chat_down',  x: rx + rw - 68,  y: ry + 8, w: 26, h: 26, action: () => { sfx('click'); chatScroll = Math.max(0, chatScroll - 80); lastLcdDraw = 0; chatInput.focus({ preventScroll: true }); } };
  const upB    = { id: 'chat_up',    x: rx + rw - 98,  y: ry + 8, w: 26, h: 26, action: () => { sfx('click'); chatScroll = Math.min(chatMaxScroll, chatScroll + 80); lastLcdDraw = 0; chatInput.focus({ preventScroll: true }); } };
  const telexB = { id: 'chat_telex', x: rx + rw - 140, y: ry + 8, w: 38, h: 26, action: () => { sfx('click'); cycleVnImeMode(); chatInput.focus({ preventScroll: true }); } };
  const nlogB  = { id: 'chat_nlog',  x: rx + 10,       y: ry + 8, w: 86, h: 26, action: () => openNudgeLog() };
  touchHotspots.push(nlogB);
  touchHotspots.push(telexB, closeB);
  if (chatMaxScroll > 0) touchHotspots.push(upB, downB);

  const drawHdrBtn = (b, label, active, accent) => {
    const hov = hoveredHotspotId === b.id;
    const bgCol = accent === 'vni'
      ? 'rgba(245, 158, 11, 0.34)'
      : (accent ? 'rgba(20, 184, 156, 0.34)' : (active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)'));
    const fgCol = accent === 'vni'
      ? '#fde68a'
      : (accent ? '#5eead4' : (active ? '#ffffff' : '#64748b'));
    px(b.x, b.y, b.w, b.h, hov ? '#ffffff' : bgCol);
    ctx.fillStyle = hov ? '#0f172a' : fgCol;
    ctx.font = `800 13px ${SANS}`;
    ctx.fillText(label, b.x + Math.round((b.w - ctx.measureText(label).width) / 2), b.y + 18);
  };
  drawHdrBtn(nlogB, MOCHI_CORE_STATE.pending_count > 0 ? `🔔 (${MOCHI_CORE_STATE.pending_count})` : '🔔 Nhật ký', true, MOCHI_CORE_STATE.unread_count > 0);
  const imeLabel = vnImeMode === 'telex' ? 'TLX' : (vnImeMode === 'vni' ? 'VNI' : 'EN');
  const imeAccent = vnImeMode === 'vni' ? 'vni' : (vnImeMode === 'telex');
  drawHdrBtn(telexB, imeLabel, vnImeMode !== 'off', imeAccent);
  if (chatMaxScroll > 0) {
    drawHdrBtn(upB, '▲', chatScroll < chatMaxScroll);
    drawHdrBtn(downB, '▼', chatScroll > 0);
  }
  drawHdrBtn(closeB, '✕', true);

  // Message list viewport
  const vpX = rx + 8, vpY = ry + 38, vpW = rw - 16, vpH = fh - 98;
  const msgs = chatHistory.length
    ? chatHistory.slice(-12)
    : [{ role: 'pet', text: `Chào bạn! Nhắn gì đó cho ${S.pet.name} nhé ♥` }];
  const displayMsgs = chatBusy ? [...msgs, { role: 'pet', typing: true, text: '...' }] : msgs;

  ctx.font = `700 17px ${SANS}`;
  const maxBubW = vpW - 34;
  const laidOut = [];
  let totalH = 4;

  for (const m of displayMsgs) {
    const lines = [];
    if (m.typing) {
      lines.push('•  •  •');
    } else {
      const words = String(m.text || '').split(/\s+/);
      let cur = '';
      for (const w of words) {
        const test = cur ? cur + ' ' + w : w;
        if (ctx.measureText(test).width > maxBubW - 24 && cur) {
          lines.push(cur);
          cur = w;
        } else cur = test;
      }
      if (cur) lines.push(cur);
    }
    const tw = Math.max(40, ...lines.map(l => ctx.measureText(l).width));
    const bw = Math.min(maxBubW, Math.ceil(tw) + 24);
    const bh = lines.length * 22 + 16;
    laidOut.push({ role: m.role, typing: Boolean(m.typing), lines, bw, bh, y: totalH });
    totalH += bh + 10;
  }

  chatMaxScroll = Math.max(0, totalH - vpH);
  chatScroll = Math.max(0, Math.min(chatMaxScroll, chatScroll));

  ctx.save();
  ctx.beginPath();
  ctx.rect(vpX, vpY, vpW, vpH);
  ctx.clip();

  const baseOffset = totalH > vpH ? (vpY + vpH - totalH + chatScroll) : (vpY + 4);
  for (const b of laidOut) {
    const by = Math.round(baseOffset + b.y);
    if (by + b.bh < vpY - 10 || by > vpY + vpH + 10) continue;
    const isUser = b.role === 'user';
    const bx = isUser ? (vpX + vpW - b.bw - 6) : (vpX + 6);

    px(bx + 3, by + 3, b.bw, b.bh, 'rgba(0,0,0,0.38)');
    px(bx - 2, by, b.bw + 4, b.bh, '#0b111d');
    px(bx, by - 2, b.bw, b.bh + 4, '#0b111d');
    px(bx, by, b.bw, b.bh, isUser ? '#14b89c' : '#fffdf6');
    px(bx, by + b.bh - 4, b.bw, 4, isUser ? '#0d9488' : '#e6dfd0');

    if (b.typing) {
      for (let di = 0; di < 3; di++) {
        const hop = Math.round(Math.sin(now * 0.012 - di * 1.1) * 4);
        px(bx + 16 + di * 15, by + 16 + hop, 6, 6, '#6d28d9');
      }
    } else {
      ctx.fillStyle = isUser ? '#06131a' : '#161e2e';
      ctx.font = `700 17px ${SANS}`;
      b.lines.forEach((ln, li) => {
        ctx.fillText(ln, bx + 12, by + 23 + li * 22);
      });
    }
  }
  ctx.restore();

  // Pixel Input Bar at bottom inside RPG Chat Panel
  const inY = ry + fh - 52, inH = 42;
  const sendW = 68;
  const inX = rx + 8, inW = rw - 24 - sendW;
  const sendX = inX + inW + 8;

  const inputFocused = document.activeElement === chatInput;
  touchHotspots.push({
    id: 'chat_input', x: inX, y: inY, w: inW, h: inH,
    action: () => { chatInput.focus({ preventScroll: true }); lastLcdDraw = 0; }
  });
  touchHotspots.push({
    id: 'chat_send', x: sendX, y: inY, w: sendW, h: inH,
    action: () => { sendChatToMochi(chatInput.value); }
  });

  px(inX - 2, inY, inW + 4, inH, inputFocused ? '#2dd4bf' : '#475569');
  px(inX, inY - 2, inW, inH + 4, inputFocused ? '#2dd4bf' : '#475569');
  px(inX, inY, inW, inH, '#090e18');
  px(inX + 2, inY + 2, inW - 4, 4, '#04070d');

  ctx.fillStyle = '#2dd4bf';
  ctx.font = `800 18px ${SANS}`;
  ctx.fillText('>', inX + 10, inY + 27);

  const rawVal = chatInput.value || (isImeComposing ? imeCompText : '') || '';
  ctx.save();
  ctx.beginPath();
  ctx.rect(inX + 26, inY + 4, inW - 34, inH - 8);
  ctx.clip();
  ctx.font = `700 17px ${SANS}`;
  const cursorOn = inputFocused && (Math.floor(now / 460) % 2 === 0);
  if (!rawVal) {
    ctx.fillStyle = '#64748b';
    ctx.fillText(`Nhắn ${S.pet.name}...`, inX + 28, inY + 27);
    if (cursorOn) px(inX + 28, inY + 9, 9, 22, '#2dd4bf');
  } else {
    const textW = ctx.measureText(rawVal).width;
    const availW = inW - 48;
    const tx = textW > availW ? (inX + 28 - (textW - availW)) : (inX + 28);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(rawVal, tx, inY + 27);
    if (cursorOn) px(tx + textW + 4, inY + 9, 9, 22, '#2dd4bf');
  }
  ctx.restore();

  const sendHov = hoveredHotspotId === 'chat_send' && !chatBusy;
  px(sendX - 2, inY, sendW + 4, inH, '#090e18');
  px(sendX, inY - 2, sendW, inH + 4, '#090e18');
  px(sendX, inY, sendW, inH, chatBusy ? '#334155' : (sendHov ? '#2dd4bf' : '#14b89c'));
  px(sendX, inY + inH - 5, sendW, 5, chatBusy ? '#1e293b' : '#0f766e');
  ctx.fillStyle = chatBusy ? '#94a3b8' : '#06131a';
  ctx.font = `800 16px ${SANS}`;
  const sendLbl = 'GỬI ▶';
  ctx.fillText(sendLbl, sendX + Math.round((sendW - ctx.measureText(sendLbl).width) / 2), inY + 27);
}

// 4 Bespoke Pure Pixel-Art Dance Stage Backgrounds Harmonized with Thumbnail Palette!
function drawMusicStageBg(style, now, mb, yt) {
  const sx = 326, sw = W - sx;
  const beat = mb.beatFloat;
  const kick = mb.beatKick;

  if (style === 'chill') {
    // 1. CHILL: Dreamy Twilight Sky + Drifting Clouds + Harmonized Meadow Flowers
    px(sx, 0, sw, 96, yt.stPastel1);
    px(sx, 96, sw, 86, yt.stPastel2);
    px(sx, 182, sw, 78, yt.stPastel3);
    px(sx, 260, sw, 68, yt.stPastel4);
    // Pixel dither seam between sky bands
    for (let dx = sx; dx < W; dx += 8) {
      px(dx, 94, 4, 2, yt.stPastel2);
      px(dx + 4, 180, 4, 2, yt.stPastel3);
    }
    // Soft twinkling pixel stars
    [[360, 38], [412, 64], [520, 32], [588, 58], [472, 82], [608, 108]].forEach(([x, y], i) => {
      const on = Math.floor(now / 420 + i) % 2 === 0;
      px(x, y, 4, 4, on ? '#fffdf7' : yt.stPastel4);
    });
    // Slow drifting pixel clouds
    const cShift = Math.floor((now * 0.008) % 90);
    const drawCloud = (cx, cy) => {
      px(cx, cy + 8, 52, 12, 'rgba(255,255,255,0.72)');
      px(cx + 8, cy, 34, 12, 'rgba(255,255,255,0.84)');
      px(cx + 16, cy - 6, 18, 8, 'rgba(255,255,255,0.90)');
    };
    drawCloud(sx + 20 + (cShift % 60), 124);
    drawCloud(sx + 186 - (cShift % 50), 156);
    // Harmonized twilight meadow floor
    px(sx, 324, sw, 10, yt.stFloorHi);
    px(sx, 334, sw, H - 334, yt.stFloorMd);
    px(sx, 368, sw, H - 368, yt.stFloorDk);
    // Tiny swaying pixel flowers tinted with album accent
    const sway = Math.round(Math.sin(beat * Math.PI * 0.5)) * 2;
    [[358, 354, yt.accent], [392, 384, yt.stSun], [440, 366, yt.stNeon1], [534, 352, '#fffdf7']].forEach(([fx, fy, col]) => {
      px(fx + 2, fy + 6, 4, 10, yt.stFloorDk);
      px(fx + sway, fy, 8, 8, col);
      px(fx + 2 + sway, fy + 2, 4, 4, '#ffffff');
    });
  } else if (style === 'bounce') {
    // 2. BOUNCE: Sunlit Retro Beach + Striped Horizon Sun + Shimmering Waves
    px(sx, 0, sw, 108, yt.stPastel1);
    px(sx, 108, sw, 92, yt.stPastel2);
    px(sx, 200, sw, 68, yt.stPastel3);
    // Retro Pixel Striped Sun tinted by thumbnail palette
    const sunX = 484, sunY = 186;
    px(sunX - 44, sunY - 26, 88, 52, yt.stSun);
    px(sunX - 28, sunY - 42, 56, 84, yt.stSun);
    px(sunX - 38, sunY - 34, 76, 68, yt.stSun);
    px(sunX - 44, sunY + 4, 88, 4, yt.stSunBand);
    px(sunX - 42, sunY + 14, 84, 5, yt.accent);
    px(sunX - 36, sunY + 24, 72, 6, yt.stPastel3);
    // Shimmering ocean band derived from thumbnail's deep & mid tones
    px(sx, 266, sw, 56, yt.panelTop);
    px(sx, 272, sw, 4, yt.accent);
    const waveShift = Math.floor(beat * 16) % 24;
    for (let wx = sx + 12; wx < W - 16; wx += 44) {
      px(wx + (waveShift % 12), 286, 20, 4, yt.stPastel2);
      px(wx + 16 - (waveShift % 12), 302, 16, 4, yt.stPastel3);
    }
    // Harmonized boardwalk / sunlit beach floor
    px(sx, 322, sw, 12, yt.stPastel4);
    px(sx, 334, sw, H - 334, yt.stFloorMd);
    px(sx, 366, sw, H - 366, yt.stFloorDk);
    if (kick > 0.35) {
      px(358, 52, 6, 6, '#fffdf7');
      px(604, 74, 6, 6, yt.stSun);
    }
  } else if (style === 'headbang') {
    // 3. HEADBANG: Moody Night Skyline + Bass-Reactive Horizon Glow in Thumbnail Hue
    px(sx, 0, sw, 150, yt.stDeep1);
    px(sx, 150, sw, 110, yt.stDeep2);
    px(sx, 260, sw, 64, yt.stDeep3);
    // Pixel city skyline silhouettes
    const bldgs = [
      [334, 156, 48, 168], [386, 124, 54, 200], [446, 174, 42, 150],
      [494, 112, 58, 212], [558, 146, 44, 178], [604, 168, 36, 156]
    ];
    bldgs.forEach(([bx, by, bw, bh], bi) => {
      px(bx, by, bw, bh, yt.header);
      for (let wy = by + 12; wy < 306; wy += 18) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 14) {
          if ((wx + wy + bi * 7) % 3 !== 0) {
            px(wx, wy, 6, 8, (wx + bi) % 2 === 0 ? yt.accent : yt.stPastel2);
          }
        }
      }
    });
    // Bass-reactive rooftop glow bars matching album color
    const bassH = 6 + Math.round(kick * 18);
    for (let i = 0; i < 12; i++) {
      const h = Math.max(4, Math.round(bassH * (0.5 + 0.5 * Math.abs(Math.sin(beat * 2 + i)))));
      px(sx + 8 + i * 26, 324 - h, 20, h, i % 2 === 0 ? yt.accent : yt.stNeon2);
    }
    // Tinted concrete rooftop floor
    px(sx, 324, sw, 8, yt.plinthHi);
    px(sx, 332, sw, H - 332, yt.stDarkFl1);
    px(sx, 366, sw, H - 366, yt.stDarkFl2);
  } else {
    // 4. RAVE: Cyber Club + Album-Tinted Spotlights + Beat-Lit Checkered Dance Floor!
    px(sx, 0, sw, 145, yt.stDeep1);
    px(sx, 145, sw, 179, yt.stDeep2);
    // Sweeping pixel spotlight beams
    const sweep = Math.round(Math.sin(beat * Math.PI) * 56);
    ctx.save();
    ctx.globalAlpha = 0.18;
    for (let step = 0; step < 12; step++) {
      const y = step * 26;
      const w = 16 + step * 8;
      px(344 + step * 10 + Math.round(sweep * (step / 12)), y, w, 24, yt.stNeon1);
      px(612 - step * 10 - w - Math.round(sweep * (step / 12)), y, w, 24, yt.stNeon2);
    }
    ctx.restore();
    // Background pixel speaker towers
    px(sx + 10, 210, 44, 114, yt.header);
    px(W - 54, 210, 44, 114, yt.header);
    [sx + 18, W - 46].forEach((tx) => {
      px(tx, 224, 28, 28, kick > 0.35 ? yt.stNeon1 : yt.plinth);
      px(tx + 6, 230, 16, 16, yt.stDeep1);
      px(tx, 266, 28, 36, kick > 0.35 ? yt.stNeon2 : yt.panelBot);
      px(tx + 6, 274, 16, 20, yt.stDeep1);
    });
    // Lit Checkered Pixel Dance Floor Tiles harmonized with thumbnail palette!
    const tileCols = [yt.stNeon1, yt.stNeon2, yt.stSun, yt.stNeon3];
    const beatShift = mb.beatIdx % 4;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        const tx = sx + c * 40;
        const ty = 324 + r * 28;
        const lit = (r + c + beatShift) % 2 === 0;
        const col = tileCols[(c + r + beatShift) % tileCols.length];
        px(tx, ty, 38, 26, lit ? col : yt.stDeep2);
        if (lit) px(tx + 4, ty + 4, 30, 6, 'rgba(255,255,255,0.32)');
      }
    }
  }
}

// Pure Pixel-Art Split-Screen Turntable Music Player (Clean Minimal Left Deck + Right Mochi Stage)
function drawPixelAlbumCover(x, y, size, style) {
  px(x + 4, y + 6, size + 2, size + 2, 'rgba(0,0,0,0.42)');
  px(x - 3, y - 3, size + 6, size + 6, '#0b111d');
  if (albumArtReady && albumArtImg && albumArtImg.naturalWidth > 0) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const iw = albumArtImg.naturalWidth, ih = albumArtImg.naturalHeight;
    const side = Math.min(iw, ih);
    const sx = Math.floor((iw - side) / 2);
    const sy = Math.floor((ih - side) / 2);
    ctx.drawImage(albumArtImg, sx, sy, side, side, x, y, size, size);
    ctx.restore();
    return;
  }
  // Default cute pixel-art cover when track has no thumbnail
  const palettes = {
    chill:    { sky: '#fbcfe8', mid: '#f9a8d4', ground: '#bef264', acc: '#f472b6', tree: '#ec4899' },
    bounce:   { sky: '#bae6fd', mid: '#7dd3fc', ground: '#fde68a', acc: '#fb923c', tree: '#f59e0b' },
    headbang: { sky: '#312e81', mid: '#4338ca', ground: '#1e1b4b', acc: '#facc15', tree: '#a855f7' },
    rave:     { sky: '#1e1b4b', mid: '#701a75', ground: '#0f172a', acc: '#2dd4bf', tree: '#f43f5e' },
  };
  const pal = palettes[style] || palettes.chill;
  px(x, y, size, Math.round(size * 0.46), pal.sky);
  px(x, y + Math.round(size * 0.46), size, Math.round(size * 0.28), pal.mid);
  px(x, y + Math.round(size * 0.74), size, size - Math.round(size * 0.74), pal.ground);
  // Pixel tree on left (scaled to cover size)
  const sc = size / 134;
  px(x + Math.round(16 * sc), y + Math.round(58 * sc), Math.round(10 * sc), Math.round(44 * sc), '#78350f');
  px(x + Math.round(6 * sc),  y + Math.round(36 * sc), Math.round(30 * sc), Math.round(24 * sc), pal.tree);
  px(x + Math.round(10 * sc), y + Math.round(28 * sc), Math.round(22 * sc), Math.round(10 * sc), pal.acc);
  // Mini pixel Mochi on right
  const mx = x + Math.round(size * 0.58), my = y + Math.round(size * 0.54);
  px(mx - 2, my - 2, 34, 30, '#161e2e');
  px(mx, my, 30, 26, '#ffffff');
  px(mx + 5, my + 8, 4, 4, '#161e2e');
  px(mx + 21, my + 8, 4, 4, '#161e2e');
  px(mx + 12, my + 14, 6, 4, '#f43f5e');
  // Minimal pixel clouds/sparkles
  px(x + 12, y + 12, 26, 8, 'rgba(255,255,255,0.72)');
  px(x + size - 22, y + 24, 6, 6, '#fef08a');
  px(x + 48, y + 32, 4, 4, '#ffffff');
}

function drawPixelBoombox(x, y, beatKick) {
  px(x + 12, y - 8, 36, 4, '#161e2e');
  px(x + 12, y - 4, 4, 6, '#161e2e');
  px(x + 44, y - 4, 4, 6, '#161e2e');
  px(x, y, 60, 34, '#161e2e');
  px(x + 2, y + 2, 56, 30, '#cbd5e1');
  px(x + 2, y + 2, 56, 4, '#f8fafc');
  px(x + 2, y + 28, 56, 4, '#94a3b8');
  px(x + 22, y + 8, 16, 12, '#1e293b');
  px(x + 25, y + 12, 4, 4, '#fde047');
  px(x + 31, y + 12, 4, 4, '#fde047');
  const pulse = beatKick > 0.35 ? 2 : 0;
  [x + 6, x + 40].forEach((sx) => {
    px(sx, y + 10, 14, 16, '#1e293b');
    px(sx + 2 - Math.floor(pulse / 2), y + 12 - Math.floor(pulse / 2), 10 + pulse, 12 + pulse, '#475569');
    px(sx + 5, y + 15, 4, 6, beatKick > 0.4 ? '#38bdf8' : '#0f172a');
  });
}

function drawMusicChillBar(now, ytOverride = null) {
  // Floating Now-Playing Pixel Mini-Player Pill on Home (clear, tactile entrypoint!)
  // Mochi Notification Bell on Home — ONLY visible when there is an unread notification!
  if (MOCHI_CORE_STATE.unread_count > 0) {
    const hasFocusPill = (focusEndEpoch > Date.now() / 1000 || focusPausedRem > 0);
    const bellX = hasFocusPill ? 148 : 14;
    const bellBtn = { id: 'home_nudge_bell', x: bellX, y: 54, w: 42, h: 36, action: () => openNudgeLog('pending') };
    touchHotspots.push(bellBtn);
    const bh = hoveredHotspotId === bellBtn.id;
    drawPixelCardBox(bellBtn.x, bellBtn.y, bellBtn.w, bellBtn.h, bh ? '#ffffff' : '#fffdf7', '#2b221a', '#ffffff', 'rgba(0,0,0,0.28)', 3);
    ctx.fillStyle = '#1e293b'; ctx.font = `900 18px ${SANS}`;
    ctx.fillText('🔔', bellBtn.x + 10, bellBtn.y + 24);
    const cnt = MOCHI_CORE_STATE.unread_count;
    px(bellBtn.x + 26, bellBtn.y - 4, 20, 18, '#2b221a');
    px(bellBtn.x + 28, bellBtn.y - 2, 16, 14, '#ef4444');
    ctx.fillStyle = '#ffffff'; ctx.font = `900 11px monospace`;
    ctx.fillText(String(Math.min(9, cnt)), bellBtn.x + 33, bellBtn.y + 9);
  }
    if (focusEndEpoch > Date.now() / 1000 || focusPausedRem > 0) {
      const fRem = focusPausedRem > 0 ? Math.ceil(focusPausedRem) : Math.max(0, Math.ceil(focusEndEpoch - Date.now() / 1000));
      const fmm = String(Math.floor(fRem / 60)).padStart(2, '0'), fss = String(fRem % 60).padStart(2, '0');
      const fp = { id: 'home_focus_pill', x: 14, y: 54, w: 126, h: 36, action: () => { sfx('click'); screen = 'focus'; lcdDirty = true; } };
      touchHotspots.push(fp);
      const fh = hoveredHotspotId === fp.id;
      drawPixelCardBox(fp.x, fp.y, fp.w, fp.h, fh ? '#14b8a6' : '#0f766e', '#2b221a', 'rgba(255,255,255,0.28)', 'rgba(0,0,0,0.32)', 3);
      ctx.fillStyle = '#ffffff'; ctx.font = `900 16px monospace`;
      ctx.fillText(`🍅 ${fmm}:${fss}`, fp.x + 12, fp.y + 24);
    }
    if (musicMinimized && hasActiveMusic()) {
    const mb = getMusicBeatInfo(now);
    syncAlbumArt(musicState && musicState.art_url ? musicState.art_url : '');
    const ytMin = stepYtThemeLerp(mb.style);
    const bw = 248, bh = 54;
    const bx = W - bw - 14, by = 52;
    const hov = hoveredHotspotId === 'mp_reopen';
    const dy = hov ? -2 : 0;

    // Stepped pixel pill container tinted with track's YouTube Music palette
    drawPixelCardBox(
      bx, by + dy, bw, bh,
      hov ? ytMin.panelTop : ytMin.header,
      '#0b0d10',
      hov ? ytMin.accent : 'rgba(255,255,255,0.22)',
      'rgba(11,13,16,0.42)',
      hov ? 5 : 3
    );

    // Left: Larger Album Cover or Spinning Pixel Vinyl (40x40)
    const ax = bx + 8, ay = by + dy + 7, asz = 40;
    px(ax - 2, ay - 2, asz + 4, asz + 4, '#0b0d10');
    if (albumArtReady && albumArtImg && albumArtImg.naturalWidth > 0) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const iw = albumArtImg.naturalWidth, ih = albumArtImg.naturalHeight;
      const side = Math.min(iw, ih);
      ctx.drawImage(albumArtImg, Math.floor((iw - side) / 2), Math.floor((ih - side) / 2), side, side, ax, ay, asz, asz);
      ctx.restore();
    } else {
      px(ax, ay, asz, asz, '#1f2937');
      const vcx = ax + 20, vcy = ay + 20;
      px(vcx - 10, vcy - 8, 20, 16, '#0b0d10');
      px(vcx - 8, vcy - 10, 16, 20, '#0b0d10');
      px(vcx - 8, vcy - 8, 16, 16, '#27272a');
      const sp = mb.playing ? (Math.floor(mb.beatFloat * 4) % 4) : 0;
      const dot = [[-5, -5], [3, -5], [3, 3], [-5, 3]][sp];
      px(vcx + dot[0], vcy + dot[1], 2, 2, '#9ca3af');
      px(vcx - 4, vcy - 4, 8, 8, ytMin.accent);
      px(vcx - 1, vcy - 1, 2, 2, '#0b0d10');
    }

    // Center: Track Title + Live Animated 4-Bar Pixel Equalizer
    const rawTitle = (musicState && musicState.title) ? musicState.title : 'Đang phát nhạc';
    ctx.font = `800 13px ${SANS}`;
    let shortTitle = rawTitle;
    while (shortTitle.length > 4 && ctx.measureText(shortTitle).width > 128) {
      shortTitle = shortTitle.slice(0, -2) + '…';
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(shortTitle, bx + 58, by + dy + 23);

    // 4-bar animated beat equalizer
    const eqX = bx + 58, eqBaseY = by + dy + 42;
    for (let b = 0; b < 4; b++) {
      const hBar = mb.playing
        ? Math.max(3, Math.round(4 + Math.abs(Math.sin(mb.beatFloat * Math.PI * 1.4 + b * 1.3)) * 9))
        : 3;
      px(eqX + b * 5, eqBaseY - hBar, 3, hBar, ytMin.accent);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `700 11px ${SANS}`;
    ctx.fillText(mb.playing ? 'Đang phát' : 'Tạm dừng', eqX + 24, by + dy + 41);

    // Right: Clear Accent Expand Button Badge (↗ / ▶)
    const ex = bx + bw - 34, ey = by + dy + 15;
    px(ex, ey, 24, 24, '#0b0d10');
    px(ex + 2, ey + 2, 20, 20, ytMin.accent);
    ctx.fillStyle = '#0b0d10'; ctx.font = `900 13px ${SANS}`;
    ctx.fillText('▶', ex + 7, ey + 17);

    touchHotspots.push({
      id: 'mp_reopen', x: bx, y: by, w: bw, h: bh,
      action: () => { sfx('click'); musicMinimized = false; lastLcdDraw = 0; }
    });
    return;
  }
  if (!showMusicDeck()) return;
  const mb = getMusicBeatInfo(now);
  syncAlbumArt(musicState && musicState.art_url ? musicState.art_url : '');
  const splitX = 326;
  const styleCols = { chill: '#38bdf8', bounce: '#2dd4bf', headbang: '#f59e0b', rave: '#f472b6' };
  const lblCol = styleCols[mb.style] || '#2dd4bf';

  // ============================================================
  // LEFT PANEL (0..326): YOUTUBE MUSIC ADAPTIVE PIXEL TURNTABLE
  // ============================================================
  const yt = ytOverride || stepYtThemeLerp(mb.style);
  // Stepped 3-band YouTube Music atmospheric pixel gradient background
  px(0, 76, splitX, 130, yt.panelTop);
  px(0, 206, splitX, 118, yt.panelMid);
  px(0, 324, splitX, H - 324, yt.panelBot);
  // Subtle pixel dithering seam between bands for cozy retro blend
  for (let dx = 0; dx < splitX; dx += 8) {
    px(dx, 204, 4, 2, yt.panelMid);
    px(dx + 4, 206, 4, 2, yt.panelTop);
    px(dx, 322, 4, 2, yt.panelBot);
    px(dx + 4, 324, 4, 2, yt.panelMid);
  }
  // Rich adaptive matte header (0..76)
  px(0, 0, splitX, 76, yt.header);
  px(0, 74, splitX, 2, '#0b0d10');
  px(0, 76, splitX, 2, yt.plinthHi);

  // Track Title + Artist (pauses cleanly at start before scrolling!)
  const titleTxt = musicState.title || (musicState.player ? `Đang phát (${musicState.player})` : 'Đang phát nhạc');
  const artistTxt = musicState.artist || (musicState.player || '');
  ctx.save();
  ctx.beginPath(); ctx.rect(14, 8, splitX - 54, 34); ctx.clip();
  ctx.font = `800 20px ${SANS}`;
  const tw = ctx.measureText(titleTxt).width;
  const maxVisW = splitX - 60;
  let tScrollX = 16;
  if (tw > maxVisW && mb.playing) {
    const span = tw + 48;
    const cycleMs = 1800 + (span / 0.032);
    const tInCycle = (now - musicSyncAt) % cycleMs;
    const move = tInCycle > 1800 ? Math.floor((tInCycle - 1800) * 0.032) : 0;
    tScrollX = 16 - move;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(titleTxt, tScrollX, 34);
    if (move > 0) ctx.fillText(titleTxt, tScrollX + span, 34);
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(titleTxt, tScrollX, 34);
  }
  ctx.restore();

  if (artistTxt) {
    ctx.fillStyle = yt.subText;
    ctx.font = `600 13px ${SANS}`;
    const artClip = artistTxt.length > 34 ? artistTxt.slice(0, 33) + '…' : artistTxt;
    ctx.fillText(artClip, 16, 57);
  }

  // Minimize button (top-right of header)
  const minHov = hoveredHotspotId === 'mp_min';
  px(splitX - 36, 14, 24, 24, '#0b0d10');
  px(splitX - 34, 16, 20, 20, minHov ? '#ef4444' : yt.btnIdle);
  ctx.fillStyle = '#f8fafc'; ctx.font = `900 13px ${SANS}`;
  ctx.fillText('✕', splitX - 29, 31);
  touchHotspots.push({ id: 'mp_min', x: splitX - 36, y: 14, w: 24, h: 24, action: () => { sfx('click'); musicMinimized = true; lastLcdDraw = 0; } });

  // CENTER HERO: SPACIOUS PIXEL TURNTABLE + LARGE HERO COVER ART (y=86..278)
  const tx = 148, ty = 98, tw2 = 172, th2 = 168;
  px(tx, ty, tw2, th2, '#0b0d10');
  px(tx + 2, ty + 2, tw2 - 4, th2 - 4, yt.plinth);
  px(tx + 2, ty + 2, tw2 - 4, 2, yt.plinthHi);

  // Spinning Pixel Vinyl Disc peeking from behind the large album cover
  const vcx = 224, vcy = 182;
  px(vcx - 64, vcy - 40, 128, 80, '#0b0d10');
  px(vcx - 40, vcy - 64, 80, 128, '#0b0d10');
  px(vcx - 56, vcy - 52, 112, 104, '#0b0d10');
  px(vcx - 52, vcy - 56, 104, 112, '#0b0d10');
  // Silver strobe dots along rim
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (mb.playing ? mb.beatFloat * 0.6 : 0);
    const rx = Math.round((vcx + Math.cos(a) * 58) / 2) * 2;
    const ry = Math.round((vcy + Math.sin(a) * 58) / 2) * 2;
    px(rx, ry, 2, 2, '#9ca3af');
  }
  // Vinyl grooves
  px(vcx - 50, vcy - 34, 100, 68, '#18181b');
  px(vcx - 34, vcy - 50, 68, 100, '#18181b');
  px(vcx - 42, vcy - 42, 84, 84, '#1f1f23');
  // Rotating pixel sheen (4 crisp angles synced to BPM)
  const spinStep = mb.playing ? (Math.floor(mb.beatFloat * 4) % 4) : 0;
  const sheenOffsets = [
    [[-34, -28], [-26, -34], [26, 28], [32, 24]],
    [[-4, -40], [2, -40], [-4, 36], [2, 36]],
    [[24, -32], [32, -26], [-32, 24], [-26, 32]],
    [[-40, -4], [-40, 2], [36, -4], [36, 2]],
  ][spinStep];
  sheenOffsets.forEach(([ox, oy]) => px(vcx + ox, vcy + oy, 6, 6, '#52525b'));

  // Center Vinyl Label (mini thumbnail if available, else themed pixel label)
  px(vcx - 18, vcy - 18, 36, 36, '#0b0d10');
  if (albumArtReady && albumArtImg && albumArtImg.naturalWidth > 0) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const iw = albumArtImg.naturalWidth, ih = albumArtImg.naturalHeight;
    const side = Math.min(iw, ih);
    ctx.drawImage(albumArtImg, Math.floor((iw - side) / 2), Math.floor((ih - side) / 2), side, side, vcx - 16, vcy - 16, 32, 32);
    ctx.restore();
  } else {
    px(vcx - 16, vcy - 16, 32, 32, lblCol);
    px(vcx - 12, vcy - 12, 24, 6, 'rgba(255,255,255,0.45)');
  }
  px(vcx - 3, vcy - 3, 6, 6, '#e5e7eb');
  px(vcx - 1, vcy - 1, 2, 2, '#0b0d10');

  // Pixel Tonearm (swings onto vinyl when playing, rests when paused)
  const pivX = 272, pivY = 128;
  px(pivX - 9, pivY - 9, 18, 18, '#0b0d10');
  px(pivX - 7, pivY - 7, 14, 14, '#9ca3af');
  px(pivX - 3, pivY - 3, 6, 6, '#374151');
  const armSteps = mb.playing
    ? [[270, 138], [266, 150], [260, 162], [254, 174], [246, 186], [238, 196]]
    : [[274, 138], [276, 152], [276, 166], [276, 180], [276, 194], [274, 208]];
  armSteps.forEach(([ax, ay]) => {
    px(ax - 2, ay, 6, 12, '#0b0d10');
    px(ax, ay + 1, 3, 10, '#e5e7eb');
  });
  const head = armSteps[armSteps.length - 1];
  px(head[0] - 4, head[1] + 6, 10, 10, '#18181b');
  px(head[0] - 2, head[1] + 8, 6, 4, lblCol);

  // Subtle Pitch Fader on right of turntable
  const fx = 296, fy = 158, fh = 92;
  px(fx, fy, 8, fh, '#0b0d10');
  px(fx + 2, fy + 2, 4, fh - 4, '#181a1f');
  const bpmPct = Math.max(0, Math.min(1, (mb.bpm - 65) / 90));
  const knobY = Math.round(fy + fh - 14 - bpmPct * (fh - 18));
  px(fx - 4, knobY, 16, 10, '#0b0d10');
  px(fx - 2, knobY + 2, 12, 6, '#e5e7eb');

  // Large Hero Square Album Thumbnail on left (182x182 — crisp & readable from afar!)
  drawPixelAlbumCover(14, 91, 182, mb.style);

  // Time Readout + Clean Pixel Scrubber Bar (y=302..338)
  const livePos = musicState.length > 0
    ? Math.min(musicState.length, (musicState.position || 0) + (mb.playing ? Math.floor((now - musicSyncAt) / 1000) : 0))
    : 0;
  const fmtT = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  const timeStr = musicState.length > 0 ? `${fmtT(livePos)} / ${fmtT(musicState.length)}` : (mb.playing ? '' : 'PAUSED');
  if (timeStr) {
    ctx.fillStyle = yt.subText; ctx.font = `700 12px ${SANS}`;
    ctx.fillText(timeStr, splitX - 16 - ctx.measureText(timeStr).width, 314);
  }

  const pbx = 16, pby = 326, pbw = splitX - 32, pbh = 8;
  px(pbx, pby, pbw, pbh, '#0b0d10');
  px(pbx + 2, pby + 2, pbw - 4, pbh - 4, yt.trackBg);
  const progPct = musicState.length > 0
    ? Math.min(1, livePos / musicState.length)
    : (mb.playing ? ((now * 0.00008) % 1) : 0.35);
  const fillW = Math.max(6, Math.round((pbw - 4) * progPct));
  px(pbx + 2, pby + 2, fillW, pbh - 4, yt.accent);
  const thumbX = Math.min(pbx + pbw - 10, pbx + fillW - 4);
  px(thumbX, pby - 4, 12, 16, '#0b0d10');
  px(thumbX + 2, pby - 2, 8, 12, '#ffffff');

  // 3 Clean Tactile Pixel Playback Buttons (|◀, ▶/❚❚, ▶|) tinted with YouTube Music palette
  const cBtns = [
    { id: 'mp_prev', x: 44,  y: 358, w: 66, h: 48, fill: yt.btnIdle, fg: '#f8fafc', lbl: '|◀', fn: () => controlMusic('previous') },
    { id: 'mp_play', x: 118, y: 358, w: 92, h: 48, fill: yt.accent,  fg: '#0b0d10', lbl: mb.playing ? '❚❚' : '▶', fn: () => controlMusic('play-pause') },
    { id: 'mp_next', x: 218, y: 358, w: 66, h: 48, fill: yt.btnIdle, fg: '#f8fafc', lbl: '▶|', fn: () => controlMusic('next') },
  ];
  cBtns.forEach((b) => {
    const hov = hoveredHotspotId === b.id;
    const by = b.y + (hov ? -2 : 0);
    px(b.x + 2, by + b.h, b.w - 4, 3, '#0b0d10');
    px(b.x + 2, by, b.w - 4, b.h, b.fill);
    px(b.x, by + 2, b.w, b.h - 4, b.fill);
    px(b.x + 4, by + 2, b.w - 8, 3, 'rgba(255,255,255,0.34)');
    px(b.x + 2, by + b.h - 5, b.w - 4, 3, 'rgba(0,0,0,0.25)');
    px(b.x + 2, by, b.w - 4, 2, '#0b0d10');
    px(b.x + 2, by + b.h - 2, b.w - 4, 2, '#0b0d10');
    px(b.x, by + 2, 2, b.h - 4, '#0b0d10');
    px(b.x + b.w - 2, by + 2, 2, b.h - 4, '#0b0d10');
    ctx.fillStyle = b.fg; ctx.font = `900 17px ${SANS}`;
    ctx.fillText(b.lbl, b.x + Math.round((b.w - ctx.measureText(b.lbl).width) / 2), by + 30);
    touchHotspots.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, action: b.fn });
  });

  // Crisp 4px Pixel Split Divider
  px(splitX, 0, 4, H, '#0b0d10');
  px(splitX + 4, 0, 2, H, 'rgba(255,255,255,0.28)');

  // ============================================================
  // RIGHT STAGE (330..640): PURE IMMERSIVE DANCE FLOOR (NO HUD!)
  // ============================================================

  // Tap Mochi on the dance floor to get a short cheeky AI quip about the song!
  touchHotspots.push({
    id: 'music_mochi_tap',
    x: 414, y: 214, w: 140, h: 148,
    action: () => triggerMusicTapQuip()
  });

  // Show compact right-stage pixel speech bubble ONLY briefly after tapping Mochi (never hangs!)
  if (musicQuipText && now < musicQuipUntil) {
    const fade = Math.min(1, (musicQuipUntil - now) / 350);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.font = `800 15px ${SANS}`;
    const maxW = 248;
    const words = musicQuipText.split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = test;
    }
    if (cur) lines.push(cur);
    const visLines = lines.slice(0, 3);
    const lineH = 20;
    const bh = 22 + visLines.length * lineH;
    const bw = 276;
    const bx = 346;
    const by = Math.max(24, 178 - bh);
    px(bx + 2, by + bh, bw - 4, 3, 'rgba(22,30,46,0.22)');
    px(bx + 2, by, bw - 4, bh, '#ffffff');
    px(bx, by + 2, bw, bh - 4, '#ffffff');
    px(bx + 2, by, bw - 4, 2, '#161e2e');
    px(bx + 2, by + bh - 2, bw - 4, 2, '#161e2e');
    px(bx, by + 2, 2, bh - 4, '#161e2e');
    px(bx + bw - 2, by + 2, 2, bh - 4, '#161e2e');
    // Pixel speech tail pointing to Mochi
    px(476, by + bh - 2, 16, 4, '#ffffff');
    px(478, by + bh + 2, 12, 6, '#161e2e');
    px(480, by + bh + 2, 8, 4, '#ffffff');
    px(482, by + bh + 8, 6, 4, '#161e2e');
    ctx.fillStyle = '#161e2e';
    visLines.forEach((ln, idx) => {
      ctx.fillText(ln, bx + Math.round((bw - ctx.measureText(ln).width) / 2), by + 24 + idx * lineH);
    });
    ctx.restore();
  }

  // Pixel Retro Boombox on Mochi's dance stage (click to cycle dance style)
  drawPixelBoombox(564, 366, mb.beatKick);
  touchHotspots.push({ id: 'boombox_style', x: 560, y: 356, w: 68, h: 48, action: () => cycleDanceStyle() });
}


window.MochiModules && window.MochiModules.markLoaded('06-calendar-lunar.js');
