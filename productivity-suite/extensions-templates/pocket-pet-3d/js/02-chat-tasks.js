// ============================================================
// Pocket Pet 3D — Mochi | Module: 02-chat-tasks.js
// Mochi Core Bridge, GenZ AI Chat, Telex/VNI Typing & Task Board Sync
// ============================================================
// ============================================================
// MOCHI CORE BRIDGE, CHAT PARSER, PERSONA NUDGE & NUDGE LOG UI
// ============================================================
const MOCHI_CORE_STATE = {
  existing_projects: [],
  open_tasks: [],
  all_tasks: [],
  nudge_logs: [],
  pending_nudge: null,
  unread_count: 0,
  pending_count: 0,
  checkin_due: null,
  quiet_hours: false,
};
let activeFloatingNudge = null;
let floatingNudgeShownAt = 0;
let nudgeLogTab = 'tasks'; // 'tasks' | 'pending' | 'resolved'
let taskViewMode = 'list'; // 'list' | 'pipeline'
let taskBoardPage = 0;
let nudgeLogPage = 0;
let quickReplyContextNudge = null;
let activeChatTask = null;
let lastDiscussedTask = null;

const NUDGE_RULE_META = {
  fast_track_cap:         { tag: '≤ 21H',      bg: '#dc2626', fg: '#ffffff' },
  task_stuck:             { tag: 'STUCK',      bg: '#ea580c', fg: '#ffffff' },
  missed_req_untracked:   { tag: 'MISSED REQ', bg: '#7c3aed', fg: '#ffffff' },
  project_stale:          { tag: 'STALE',      bg: '#d97706', fg: '#ffffff' },
  project_ready_to_close: { tag: 'CLOSE',      bg: '#059669', fg: '#ffffff' },
  backlog_review:         { tag: 'BACKLOG',    bg: '#475569', fg: '#ffffff' },
  checkin:                { tag: 'CHECK-IN',   bg: '#0284c7', fg: '#ffffff' },
};

function defaultActionsForRule(ruleCode, subStatus = '') {
  const nextStageLbl = (subStatus === 'in_progress' || subStatus === 'stage_1')
    ? 'Chuyển sang Chốt & Bàn giao'
    : 'Chuyển bước';
  if (ruleCode === 'fast_track_cap') return [
    { id: 'next_stage', label: nextStageLbl },
    { id: 'release_task', label: 'Release sạch' },
    { id: 'snooze_4h', label: 'Hoãn 4h' },
  ];
  if (ruleCode === 'task_stuck') return [
    { id: 'next_stage', label: nextStageLbl },
    { id: 'release_task', label: 'Release' },
    { id: 'snooze_7d', label: 'Hoãn 7 ngày' },
  ];
  if (ruleCode === 'missed_req_untracked') return [
    { id: 'create_missed_task', label: 'Tạo task bù' },
    { id: 'wont_do', label: "Won't Do" },
    { id: 'snooze_7d', label: 'Hoãn 7 ngày' },
  ];
  if (ruleCode === 'project_stale') {
    if (subStatus === 'parked') return [
      { id: 'reopen_project', label: 'Mở lại Active' },
      { id: 'drop_project', label: 'Hủy Dropped' },
      { id: 'snooze_30d', label: 'Ngâm 30 ngày' },
    ];
    return [
      { id: 'add_task', label: 'Thêm task' },
      { id: 'park_project', label: 'Cất kho Parked' },
      { id: 'close_project', label: 'Chốt Close' },
    ];
  }
  if (ruleCode === 'backlog_review') return [
    { id: 'start_from_backlog', label: 'Bắt đầu làm ngay' },
    { id: 'snooze', label: 'Để sau (7 ngày)', params: { hours: 168 } },
    { id: 'drop_backlog_task', label: 'Bỏ khỏi Backlog' },
  ];
  if (ruleCode === 'project_ready_to_close') return [
    { id: 'close_project', label: 'Close dự án' },
    { id: 'keep_open', label: 'Giữ mở làm tiếp' },
  ];
  return [{ id: 'ack', label: 'Đã hiểu' }];
}

function buildOfflineNudgeText(c) {
  const rc = c.rule_code || 'task_stuck';
  const title = c.title || c.project_name || 'Task';
  const proj = c.project_name || title;
  if (rc === 'fast_track_cap') return `Task ${title} đã chạy ${c.elapsed_working_hours ?? 19.5}/21h hành chính rồi, cập nhật tiến độ nhé!`;
  if (rc === 'task_stuck') return `Task ${title} đang kẹt ở ${c.stage_label || c.stage_name || 'chờ duyệt'} quá lâu rồi, cập nhật tiếp nhé?`;
  if (rc === 'missed_req_untracked') return `Task ${title} còn ${c.missed_reqs_open_count || 1} missed req chưa tạo task bù cho sprint sau.`;
  if (rc === 'project_stale') {
    if (c.project_status === 'parked') return `Dự án ${proj} đã tạm dừng quá lâu, bạn muốn mở lại hay hủy luôn?`;
    return `Dự án ${proj} đang mở nhưng 30 ngày chưa có hoạt động mới.`;
  }
  if (rc === 'backlog_review') {
    const nDays = c?.metrics?.next_review_days ?? c?.next_review_days;
    const cnt = c?.metrics?.backlog_nudge_count ?? c?.backlog_nudge_count;
    const cntTxt = cnt ? `lần ${cnt}, ` : '';
    const tail = nDays ? ` (${cntTxt}nhắc lại sau ${nDays} ngày)` : '';
    return `Backlog ${proj}: "${title}" vẫn đang chờ${tail}. Bắt đầu làm hay bỏ?`;
  }
  if (rc === 'project_ready_to_close') return `Dự án ${proj} đã hoàn tất toàn bộ task và không còn nợ, đóng dự án nhé?`;
  return c.generated_message || `Cập nhật tiến độ cho ${title} nhé!`;
}

const LS_MORNING_BRIEF_SEEN = 'mochi_morning_brief_seen_v1';
const LS_EVENING_BRIEF_SEEN = 'mochi_evening_brief_seen_v1';
const morningBriefPopup = {
  active: false,
  mode: 'morning',
  dateKey: '',
  data: null,
};

function triggerMorningBriefIfDue(brief) {
  if (!brief || !brief.should_show) return;
  const dateKey = String(brief.date_key || '');
  if (!dateKey) return;
  const mode = (brief.mode === 'evening') ? 'evening' : 'morning';
  const lsKey = mode === 'evening' ? LS_EVENING_BRIEF_SEEN : LS_MORNING_BRIEF_SEEN;
  let seen = '';
  try { seen = localStorage.getItem(lsKey) || ''; } catch (_) {}
  if (seen === dateKey && !brief.force_show) return;
  if (morningBriefPopup.active && morningBriefPopup.dateKey === dateKey && morningBriefPopup.mode === mode) {
    morningBriefPopup.data = brief;
    return;
  }
  const inMiniGame = ['snake', 'tetris', 'dino', 'flappy', 'catch', 'pop', 'g2048', 'sudoku', 'mines', 'guess'].includes(screen);
  if (inMiniGame) return;
  morningBriefPopup.active = true;
  morningBriefPopup.mode = mode;
  morningBriefPopup.dateKey = dateKey;
  morningBriefPopup.data = brief;
  if (mode === 'evening' && typeof sendDesktopNotify === 'function') {
    const openCnt = Number(brief.open_count || 0);
    sendDesktopNotify(
      '🌇 Mochi nhắc cuối ngày (17:00)',
      openCnt > 0
        ? `Còn ${openCnt} task đang mở — cập nhật hoặc chốt việc trước khi nghỉ nhé!`
        : 'Đã 17:00 rồi! Kiểm tra nhanh công việc hôm nay cùng Mochi nhé!'
    );
  }
  lcdDirty = true;
  lastLcdDraw = 0;
}

function dismissMorningBrief(ackMode) {
  const mode = (ackMode === 'evening' || (!ackMode && morningBriefPopup.mode === 'evening')) ? 'evening' : 'morning';
  const lsKey = mode === 'evening' ? LS_EVENING_BRIEF_SEEN : LS_MORNING_BRIEF_SEEN;
  const dk = morningBriefPopup.dateKey || (typeof getLocalDateKeyVN === 'function' ? getLocalDateKeyVN() : '');
  morningBriefPopup.active = false;
  if (dk) {
    try { localStorage.setItem(lsKey, dk); } catch (_) {}
  }
  MOCHI_CORE_STATE.checkin_due = null;
  if (MOCHI_CORE_STATE.morning_brief) MOCHI_CORE_STATE.morning_brief.should_show = false;
  if (typeof MochiCoreBridge !== 'undefined' && typeof MochiCoreBridge.ackCheckin === 'function') {
    MochiCoreBridge.ackCheckin(mode).catch(() => {});
  }
  lcdDirty = true;
  lastLcdDraw = 0;
}

function applyCorePayload(coreData) {
  if (!coreData || typeof coreData !== 'object') return;
  MOCHI_CORE_STATE.existing_projects = coreData.existing_projects || [];
  MOCHI_CORE_STATE.open_tasks = coreData.open_tasks || [];
  MOCHI_CORE_STATE.backlog_tasks = coreData.backlog_tasks || [];
  MOCHI_CORE_STATE.backlog_count = Number(coreData.backlog_count || (MOCHI_CORE_STATE.backlog_tasks || []).length || 0);
  MOCHI_CORE_STATE.all_tasks = coreData.all_tasks || coreData.open_tasks || [];
  MOCHI_CORE_STATE.nudge_logs = coreData.nudge_logs || [];
  MOCHI_CORE_STATE.pending_nudge = coreData.pending_nudge || null;
  MOCHI_CORE_STATE.unread_count = Number(coreData.unread_count || 0);
  MOCHI_CORE_STATE.pending_count = Number(coreData.pending_count || 0);
  MOCHI_CORE_STATE.checkin_due = coreData.checkin_due || null;
  MOCHI_CORE_STATE.morning_brief = coreData.morning_brief || null;
  MOCHI_CORE_STATE.quiet_hours = Boolean(coreData.quiet_hours);
  if (coreData.closed_groups && typeof coreData.closed_groups === 'object') {
    MOCHI_CORE_STATE.closed_groups = { ...coreData.closed_groups };
  }
  if (coreData.morning_brief && coreData.morning_brief.should_show) {
    triggerMorningBriefIfDue(coreData.morning_brief);
  }
  lcdDirty = true;
}

function recomputeLocalCoreCounts() {
  const logs = MOCHI_CORE_STATE.nudge_logs || [];
  const pending = logs.filter(n => (n.status === 'unread' || n.status === 'read') && !n.stale);
  const unread = pending.filter(n => n.status === 'unread');
  MOCHI_CORE_STATE.pending_count = pending.length;
  MOCHI_CORE_STATE.unread_count = unread.length;
  MOCHI_CORE_STATE.pending_nudge = unread[0] || null;
  lcdDirty = true;
}

const MochiCoreBridge = {
  async listBacklog({ projectId = '' } = {}) {
    if (window.ps && window.ps.core && typeof window.ps.core.listBacklog === 'function') {
      try {
        const res = await window.ps.core.listBacklog({ projectId: projectId || undefined });
        const list = Array.isArray(res) ? res : (res && (res.backlog || res.tasks) || []);
        if (!projectId) {
          MOCHI_CORE_STATE.backlog_tasks = list;
          MOCHI_CORE_STATE.backlog_count = list.length;
        }
        return list;
      } catch (_) {}
    }
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run(`core_list_backlog ${JSON.stringify({ projectId: projectId || '' })}`);
        const list = (res && res.json && Array.isArray(res.json.backlog)) ? res.json.backlog : [];
        if (!projectId) {
          MOCHI_CORE_STATE.backlog_tasks = list;
          MOCHI_CORE_STATE.backlog_count = list.length;
        }
        return list;
      } catch (_) {}
    }
    const localAll = MOCHI_CORE_STATE.all_tasks || [];
    return localAll.filter(t => Number(t.stage) === -1 && (!projectId || t.project_id === projectId));
  },
  async getContext() {
    if (window.ps && window.ps.core && typeof window.ps.core.getContext === 'function') {
      const d = await window.ps.core.getContext();
      applyCorePayload(d); return MOCHI_CORE_STATE;
    }
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run('core_context');
        if (res && res.json && res.json.core) applyCorePayload(res.json.core);
      } catch (_) {}
    }
    return MOCHI_CORE_STATE;
  },
  async ingestParsedChat(parsedJson) {
    let bridgeErr = null;
    // Prefer Rust Core directly (<2ms SQLite WAL transaction, supports in-place UPDATE WHERE id = ?).
    if (window.ps && window.ps.core && typeof window.ps.core.ingestParsedChat === 'function') {
      try {
        const res = await window.ps.core.ingestParsedChat(parsedJson);
        if (res && res.ok !== false) {
          if (res.core) applyCorePayload(res.core);
          return { ...res, _viaRustCore: true };
        }
        bridgeErr = (res && res.error) ? String(res.error) : 'Core app returned error';
      } catch (e) {
        bridgeErr = (e && e.message) ? String(e.message) : String(e || 'Core app error');
      }
    }
    // Fallback to Python backend core_ingest (older Core App builds or bridge failure).
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run(`core_ingest ${JSON.stringify(parsedJson)}`);
        if (res && res.json && res.json.ok !== false) {
          if (res.json.core) applyCorePayload(res.json.core);
          if (typeof res.json.coins === 'number') { S.pet.coins = res.json.coins; updateHud(); }
          return res.json;
        }
        if (res && res.json && res.json.ok === false) {
          bridgeErr = bridgeErr || String(res.json.error || 'core_ingest failed');
        }
      } catch (e) {
        bridgeErr = bridgeErr || ((e && e.message) ? String(e.message) : String(e || 'core_ingest error'));
      }
      if (bridgeErr) return { ok: false, error: bridgeErr };
    }
    // In-memory fallback (for Canvas preview / offline)
    const pid = parsedJson.project_match_id || parsedJson.match_id || `p_${Date.now() % 100000}`;
    const pname = parsedJson.project_name || 'Chung';
    if (!MOCHI_CORE_STATE.existing_projects.some(p => p.name.toLowerCase() === pname.toLowerCase())) {
      MOCHI_CORE_STATE.existing_projects.unshift({ id: pid, name: pname, project_type: parsedJson.project_type || 'finite', status: 'active' });
    }
    const stage = (parsedJson.stage !== undefined && parsedJson.stage !== null) ? Number(parsedJson.stage) : (parsedJson.act_hours != null ? 3 : 1);
    const task = {
      id: parsedJson.task_id || `t_${Date.now() % 100000}`,
      project_id: pid, project_name: pname,
      title: parsedJson.title || 'Task mới',
      entry_mode: parsedJson.entry_mode || (stage >= 3 ? 'retroactive' : 'live'),
      stage, stage_label: parsedJson.stage_label || null, duration_tier: parsedJson.duration_tier || ((parsedJson.est_hours != null && parsedJson.est_hours <= 21) ? 'fast_track' : 'standard'),
      est_hours: parsedJson.est_hours ?? null, act_hours: parsedJson.act_hours ?? null,
      missed_req_notes: parsedJson.missed_req_notes || [],
      release_outcome: parsedJson.release_outcome || 'clean',
    };
    MOCHI_CORE_STATE.all_tasks = [task, ...(MOCHI_CORE_STATE.all_tasks || []).filter(x => x.id !== task.id)];
    MOCHI_CORE_STATE.open_tasks = MOCHI_CORE_STATE.all_tasks.filter(x => { const s = Number(x.stage ?? 1); return s >= 0 && s < 3; });
    MOCHI_CORE_STATE.backlog_tasks = MOCHI_CORE_STATE.all_tasks.filter(x => Number(x.stage ?? 1) === -1);
    MOCHI_CORE_STATE.backlog_count = MOCHI_CORE_STATE.backlog_tasks.length;
    S.pet.coins += 12; S.pet.xp += 8; updateHud();
    return { ok: true, task, project: { id: pid, name: pname }, ask_next_step: stage >= 3 };
  },
  async saveNudgeLog(entry) {
    if (window.ps && window.ps.core && typeof window.ps.core.saveNudgeLog === 'function') {
      const res = await window.ps.core.saveNudgeLog(entry);
      if (res && res.core) applyCorePayload(res.core);
      return entry;
    }
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run(`core_save_nudge ${JSON.stringify(entry)}`);
        if (res && res.json && res.json.core) applyCorePayload(res.json.core);
        return entry;
      } catch (_) {}
    }
    const idx = MOCHI_CORE_STATE.nudge_logs.findIndex(x => x.id === entry.id);
    if (idx >= 0) MOCHI_CORE_STATE.nudge_logs[idx] = { ...MOCHI_CORE_STATE.nudge_logs[idx], ...entry };
    else MOCHI_CORE_STATE.nudge_logs.unshift(entry);
    recomputeLocalCoreCounts();
    return entry;
  },
  async executeNudgeAction(nudgeId, actionObj) {
    const aid = actionObj.id || actionObj;
    const alabel = actionObj.label || aid;
    const aparams = (actionObj && typeof actionObj === 'object' && actionObj.params) ? actionObj.params : undefined;
    if (window.ps && window.ps.core && typeof window.ps.core.executeNudgeAction === 'function') {
      const res = aparams
        ? await window.ps.core.executeNudgeAction(nudgeId, aid, aparams)
        : await window.ps.core.executeNudgeAction(nudgeId, aid);
      if (res && res.core) applyCorePayload(res.core);
      return res;
    }
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run(`core_exec_action ${JSON.stringify({ nudge_id: nudgeId, action_id: aid, action_label: alabel, params: aparams || {} })}`);
        if (res && res.json) {
          if (res.json.core) applyCorePayload(res.json.core);
          if (typeof res.json.coins === 'number') { S.pet.coins = res.json.coins; updateHud(); }
          return res.json;
        }
      } catch (_) {}
    }
    const nowHM = new Date().toTimeString().slice(0, 5);
    const item = MOCHI_CORE_STATE.nudge_logs.find(x => x.id === nudgeId);
    if (item) {
      item.status = 'resolved';
      item.resolved_at = new Date().toISOString();
      item.resolved_label = `${alabel} · ${nowHM}`;
    }
    S.pet.coins += 8; updateHud();
    recomputeLocalCoreCounts();
    return { ok: true };
  },
  async markNudgeRead(nudgeId) {
    if (window.ps && window.ps.core && typeof window.ps.core.markNudgeRead === 'function') {
      await window.ps.core.markNudgeRead(nudgeId);
    } else if (window.ps && typeof window.ps.run === 'function') {
      window.ps.run(`core_mark_read ${nudgeId || ''}`).catch(() => {});
    }
    MOCHI_CORE_STATE.nudge_logs.forEach(x => {
      if ((!nudgeId || x.id === nudgeId) && x.status === 'unread') x.status = 'read';
    });
    recomputeLocalCoreCounts();
  },
  async ackCheckin(mode = 'morning') {
    if (window.ps && window.ps.core && typeof window.ps.core.ackCheckin === 'function') {
      const res = await window.ps.core.ackCheckin(mode);
      if (res && res.core) applyCorePayload(res.core);
      return res;
    }
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run(`core_checkin_ack ${mode}`);
        if (res && res.json && res.json.core) applyCorePayload(res.json.core);
        return res && res.json ? res.json : { ok: true };
      } catch (_) {}
    }
    MOCHI_CORE_STATE.checkin_due = null;
    return { ok: true };
  },
  async updateTaskStage(taskId, actionId = 'next_stage') {
    if (window.ps && window.ps.core && typeof window.ps.core.updateTaskStage === 'function') {
      const res = await window.ps.core.updateTaskStage(taskId, actionId);
      if (res && res.core) applyCorePayload(res.core);
      return res;
    }
    if (window.ps && typeof window.ps.run === 'function') {
      try {
        const res = await window.ps.run(`core_task_action ${JSON.stringify({ task_id: taskId, action_id: actionId })}`);
        if (res && res.json) {
          if (res.json.core) applyCorePayload(res.json.core);
          if (typeof res.json.coins === 'number') { S.pet.coins = res.json.coins; updateHud(); }
          return res.json;
        }
      } catch (_) {}
    }
    const list = MOCHI_CORE_STATE.all_tasks || [];
    const t = list.find(x => x.id === taskId) || (MOCHI_CORE_STATE.open_tasks || []).find(x => x.id === taskId);
    if (t) {
      const cur = Number(t.stage || 1);
      if (actionId === 'next_stage') t.stage = Math.min(3, cur + 1);
      else if (actionId === 'prev_stage') t.stage = Math.max(1, cur - 1);
      else if (actionId === 'release' || actionId === 'release_clean' || actionId === 'release_task') t.stage = 3;
      else if (actionId === 'clear_missed') { t.missed_req_notes = []; t.release_outcome = 'clean'; }
      const stageNames = { 0: 'research', 1: 'in_progress', 2: 'finalize', 3: 'released' };
      t.stage_name = stageNames[t.stage] || 'in_progress';
      const todayIso = new Date().toISOString().slice(0, 10);
      if (t.stage >= 3 && !t.end_date) t.end_date = todayIso;
      if (!t.month_key) t.month_key = (t.start_date || todayIso).slice(0, 7);
      t.updated_at = new Date().toISOString();
      if (t.stage >= 3) {
        (MOCHI_CORE_STATE.nudge_logs || []).forEach(n => {
          if (n.task_id === t.id && n.status !== 'resolved' && (n.rule_code === 'fast_track_cap' || n.rule_code === 'task_stuck')) {
            n.stale = true;
          }
        });
      }
    }
    MOCHI_CORE_STATE.open_tasks = list.filter(x => Number(x.stage || 1) < 3);
    S.pet.coins += 6; S.pet.xp += 4; updateHud();
    recomputeLocalCoreCounts();
    return { ok: true };
  },
};

async function generatePersonaNudgeMessage(candidate) {
  const actions = (candidate.available_actions && candidate.available_actions.length)
    ? candidate.available_actions.slice(0, 3)
    : defaultActionsForRule(candidate.rule_code, candidate.project_status);
  const fallback = buildOfflineNudgeText(candidate);
  let msg = fallback;
  if (window.ps && typeof window.ps.askAi === 'function') {
    const labels = actions.map(a => `[${a.label}]`).join(', ');
    const sysPrompt = [
      'Bạn là Mochi — trợ lý ảo đồng hành quản lý công việc trên desktop.',
      'Tính cách: Thân thiện, lanh lợi, cà khịa nhẹ nhàng như đồng nghiệp thân thiết ở Việt Nam.',
      'Nhiệm vụ: Viết 1 câu nhắc nhở ngắn gọn (tối đa 25 từ) dựa trên dữ liệu cảnh báo từ hệ thống.',
      `Dữ liệu cảnh báo: ${JSON.stringify(candidate)}`,
      'Quy tắc bắt buộc:',
      '- Phải nhắc chính xác tên task hoặc project và con số thời gian (số giờ hoặc số ngày) có trong dữ liệu.',
      '- Không thêm lời chào mở đầu ("Chào bạn", "Xin chào") và không giải thích dài dòng.',
      `- Phù hợp với ngữ cảnh nút bấm hành động đi kèm: ${labels}.`,
    ].filter(Boolean).join('\n');
    try {
      const raceRes = await Promise.race([
        window.ps.askAi(sysPrompt, 'Trả về đúng 1 câu thoại <= 25 từ'),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2000)),
      ]);
      const txt = (raceRes && raceRes.text ? raceRes.text : '').trim().replace(/^["']|["']$/g, '');
      if (txt && txt.length >= 8 && txt.length <= 180) msg = txt;
    } catch (_) {
      msg = fallback;
    }
  }
  return { msg, actions };
}

async function handleCoreNudgeTriggered(candidate) {
  if (!candidate || typeof candidate !== 'object') return;
  const { msg, actions } = await generatePersonaNudgeMessage(candidate);
  const entry = {
    id: candidate.id || `n_${Date.now() % 1000000}`,
    rule_code: candidate.rule_code || 'task_stuck',
    task_id: candidate.task_id || null,
    project_id: candidate.project_id || null,
    title: candidate.title || candidate.project_name || 'Task',
    project_name: candidate.project_name || candidate.title || '',
    generated_message: msg,
    available_actions: actions,
    status: 'unread',
    resolved_label: '',
    created_at: candidate.created_at || new Date().toISOString(),
    resolved_at: null,
    stale: false,
  };
  await MochiCoreBridge.saveNudgeLog(entry);
  // Respect Quiet Hours & never interrupt Focus / Games / Modals / Music Deck
  const canPopup = !MOCHI_CORE_STATE.quiet_hours && screen === 'main' && !showMusicDeck() && !chatOpen;
  if (canPopup) {
    activeFloatingNudge = entry;
    floatingNudgeShownAt = performance.now();
    sfx('click');
  }
  lcdDirty = true;
}
window.addEventListener('core:nudge_triggered', (e) => handleCoreNudgeTriggered(e.detail));
window.triggerMochiNudge = handleCoreNudgeTriggered;

// Bảng từ đồng nghĩa cho stage = 2 (giữ nguyên cụm từ gốc của người dùng)
const STAGE2_SYNONYMS = [
  'upd doc', 'update doc', 'viết doc', 'viết spec', 'làm spec', 'handoff',
  'chờ review pr', 'review pr', 'chờ review design', 'chờ review',
  'chờ merge', 'chờ qc', 'chờ test', 'chờ staging',
  'chờ sếp duyệt', 'chờ duyệt', 'đợi duyệt', 'chờ confirm', 'chờ phản hồi', 'chờ khách hàng'
];

function extractStage2Phrase(text) {
  const low = String(text || '').toLowerCase();
  for (const phrase of STAGE2_SYNONYMS) {
    const idx = low.indexOf(phrase);
    if (idx >= 0) {
      return text.slice(idx, idx + phrase.length).trim();
    }
  }
  return null;
}

function getVietnameseStageMeta(stage, stageLabel = '') {
  const st = Number(stage ?? 1);
  if (st === -1) return { label: 'Backlog', bg: '#e2e8f0', fg: '#334155', bar: '#64748b' };
  if (st === 0) return { label: 'Nghiên cứu', bg: '#f1f5f9', fg: '#475569', bar: '#94a3b8' };
  if (st === 1) return { label: 'Đang làm', bg: '#ccfbf1', fg: '#0f766e', bar: '#0d9488' };
  if (st === 2) {
    const raw = String(stageLabel || '').trim();
    const lbl = raw ? (raw.length > 16 ? raw.slice(0, 15) + '…' : raw) : 'Chờ duyệt';
    return { label: lbl, bg: '#fef3c7', fg: '#b45309', bar: '#d97706' };
  }
  return { label: 'Đã xong', bg: '#dcfce7', fg: '#15803d', bar: '#16a34a' };
}

function isTaskQueryQuestion(text) {
  const low = String(text || '').toLowerCase().trim();
  // If user explicitly specifies hours/action verbs to edit or create, it's NOT a read-only question
  const hasWriteIntent = /(thêm task|tạo task|thêm việc|tạo việc|sửa|chỉnh|đổi|cập nhật|update|\blog\b|\best\b|ước tính|thực tế|\d+(?:[.,]\d+)?\s*(?:h|giờ|tiếng)|xong rồi|hoàn thành|chuyển|đưa vào|cho về|bỏ vào)/.test(low);
  if (hasWriteIntent) return false;
  return (
    /(có|còn|xem|liệt kê|list|show|check|kiểm tra|đang làm|hôm nay làm|bao nhiêu|mấy|nào).*(task|việc|dự án|project|backlog)/.test(low) ||
    /(task|việc|dự án|project).*(gì|nào|hông|không|chưa|đâu|hết chưa)\s*[?？!.]*$/.test(low) ||
    /^(giờ|hôm nay|nay|bây giờ).*(làm gì|có gì làm)/.test(low)
  );
}

function buildOfflineTaskListReply() {
  const open = (MOCHI_CORE_STATE.open_tasks || []).filter(t => Number(t.stage ?? 1) >= 0 && Number(t.stage ?? 1) < 3);
  const bl = (MOCHI_CORE_STATE.backlog_tasks || []);
  if (open.length > 0) {
    lastDiscussedTask = open[0];
    const top = open.slice(0, 3).map(t => {
      const st = getVietnameseStageMeta(t.stage, t.stage_label).label;
      const est = t.est_hours != null ? ` · est ${t.est_hours}h` : '';
      return `"${t.title}" [${st}${est}]`;
    }).join('; ');
    const more = open.length > 3 ? ` và ${open.length - 3} việc khác` : '';
    return `Hiện cậu đang có ${open.length} task mở: ${top}${more}. Cần mình log giờ hay cập nhật task nào không?`;
  }
  if (bl.length > 0) {
    lastDiscussedTask = bl[0];
    return `Đang trống task đang làm, nhưng cậu còn ${bl.length} việc trong Backlog (gần nhất: "${bl[0].title}"). Lôi ra làm luôn hông?`;
  }
  return 'Hiện chưa có task nào mở trên bảng cả, cậu muốn thêm việc mới hay nghỉ xả hơi chút đây?';
}

function detectWorkChatHeuristic(text) {
  const low = text.toLowerCase();
  if (extractStage2Phrase(text)) return true;
  return /(task|dự án|project|sprint|release|hotfix|banner|ước tính|\best\b|thực tế|missed req|sót req|chuyển bước|chờ làm|backlog|(?:sửa|chỉnh|đổi|cập nhật|update).*(?:giờ|thời gian|est|task|\d+(?:[.,]\d+)?\s*(?:h|giờ|tiếng))|\blog\b.*(?:task|est|giờ|\d+(?:[.,]\d+)?\s*h\b)|làm\s+\d+(?:[.,]\d+)?\s*(?:h|tiếng|giờ)|mất\s+\d+(?:[.,]\d+)?\s*(?:h|tiếng|giờ)|cỡ\s+\d+(?:[.,]\d+)?\s*(?:h|tiếng|giờ)|tầm\s+\d+(?:[.,]\d+)?\s*(?:h|tiếng|giờ)|xong\s+(?:ui|task|banner|feature))/.test(low);
}

function offlineParseWorkChat(text) {
  const low = text.toLowerCase();
  if (isTaskQueryQuestion(text)) {
    return { intent: 'chitchat', reply: buildOfflineTaskListReply() };
  }
  const actM = low.match(/(?:thực tế|act|mất|hết|làm mất|tốn)\s*(?:cỡ|tầm|khoảng|chừng|khoản|là|thành|lên|xuống|~|:|=)?\s*(\d+(?:[.,]\d+)?)\s*(?:h|giờ|tiếng)/);
  const estM = low.match(/(?:ước tính|est|nhắm|dự kiến)\s*(?:cỡ|tầm|khoảng|chừng|khoản|là|thành|lên|xuống|~|:|=)?\s*(\d+(?:[.,]\d+)?)\s*(?:h|giờ|tiếng)/);
  const anyH = low.match(/(?:cỡ|tầm|khoảng|chừng|thành|lên|xuống)?\s*(\d+(?:[.,]\d+)?)\s*(?:h|giờ|tiếng)/);
  const actH = actM ? parseFloat(actM[1].replace(',', '.')) : null;
  const estH = estM ? parseFloat(estM[1].replace(',', '.')) : (actH == null && anyH ? parseFloat(anyH[1].replace(',', '.')) : null);
  const isDone = /(xong rồi|đã xong|hoàn thành|release|thực tế)/.test(low) || actH !== null;
  const st2Phrase = extractStage2Phrase(text);
  const isBacklog = /(chờ làm|backlog|chưa làm|cất tạm|để đó|lên kế hoạch|sắp tới|để sau)/.test(low);
  const hasExplicitStage = isDone || isBacklog || Boolean(st2Phrase);
  const stage = (isBacklog && actH === null) ? -1 : (isDone ? 3 : (st2Phrase ? 2 : 1));
  const entryMode = isDone ? 'retroactive' : 'live';
  const hasMissed = /(sót|thiếu|missed|chưa kịp|sprint sau|nợ req)/.test(low);
  const projM = text.match(/(?:cho|dự án|project)\s+([A-Za-zÀ-ỹ0-9][A-Za-zÀ-ỹ0-9\s]{1,22}?)(?=\s+(?:ước|thực|mất|khoảng|nhắm|đã|xong|,|\.|$))/i);
  const projName = projM ? projM[1].trim() : 'Chung';
  const isOngoing = /(sme|fpt play core|vận hành|hotfix|banner)/i.test(projName + ' ' + text);
  const durTier = ((estH !== null && estH <= 21) || /(banner|hotfix|ui nhỏ)/i.test(text)) ? 'fast_track' : 'standard';
  const cleanTitle = text
    .replace(/^(nay|hôm nay|sáng nay|chiều nay|mình|tôi|em)\s+/i, '')
    .replace(/^(?:log|ghi|nhập|thêm|lưu|tạo|add|bỏ|cho|đưa)\s+(?:task|việc|đầu việc)?\s*(?:mới)?\s*(?:hôm\s*nay|ngày\s*hôm\s*nay|tuần\s*này)?\s*(?:vào|về)?\s*(?:backlog)?\s*[:\-–]?\s*/i, '')
    .replace(/\s*(?:ước tính|est|nhắm|dự kiến|thực tế|act|mất)\s*(?:cỡ|tầm|khoảng|chừng|~|:|=)?\s*\d+(?:[.,]\d+)?\s*(?:h|giờ|tiếng)\s*(?:nha|nhé|đi|luôn|ạ)?/gi, '')
    .slice(0, 80).trim();
  return {
    intent: 'work_log',
    _has_explicit_stage: hasExplicitStage,
    project_match_id: null,
    project_name: projName,
    project_type: isOngoing ? 'ongoing' : 'finite',
    task_id: null,
    title: cleanTitle || 'Task mới',
    entry_mode: entryMode,
    stage,
    stage_label: stage === 2 ? st2Phrase : null,
    duration_tier: durTier,
    est_hours: estH,
    act_hours: actH,
    missed_req_notes: hasMissed ? [text.slice(0, 60)] : [],
    release_outcome: hasMissed ? 'has_missed_reqs' : 'clean',
  };
}

function findMatchingTaskIdForMove(userMsg, parsedTitle) {
  const pool = (MOCHI_CORE_STATE.all_tasks && MOCHI_CORE_STATE.all_tasks.length)
    ? MOCHI_CORE_STATE.all_tasks
    : (MOCHI_CORE_STATE.open_tasks || []);
  if (!pool.length) return null;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const uNorm = norm(userMsg);
  const tNorm = norm(parsedTitle);
  // 1. Exact/substring match on parsedTitle
  if (tNorm.length >= 4) {
    const exact = pool.find(t => norm(t.title) === tNorm);
    if (exact) return exact;
    const sub = pool.find(t => {
      const nt = norm(t.title);
      return nt.length >= 4 && (nt.includes(tNorm) || tNorm.includes(nt));
    });
    if (sub) return sub;
  }
  // 2. Existing task title contained inside userMsg
  let best = null, bestLen = 0;
  for (const t of pool) {
    const nt = norm(t.title);
    if (nt.length >= 4 && uNorm.includes(nt) && nt.length > bestLen) {
      best = t; bestLen = nt.length;
    }
  }
  if (best) return best;
  // 3. Strict token overlap scoring (requires high overlap ratio & protects completed tasks from accidental 2-syllable collisions!)
  const stop = new Set(['task','viec','do','nay','cai','log','sua','chinh','doi','cap','nhat','update','est','co','tam','khoang','nha','nhe','di','cho','thoi','gian','gio','tieng','lam','xong','roi','them','tao','thanh','lai','moi','hom','trong','cua','va','uoc','tinh']);
  const uToks = [...new Set(uNorm.split(' ').filter(w => w.length >= 2 && !stop.has(w) && !/^\d+h?$/.test(w)))];
  if (uToks.length >= 1) {
    let bestScore = 0;
    for (const t of pool) {
      const nt = norm(t.title);
      const tToks = new Set(nt.split(' ').filter(w => w.length >= 2 && !stop.has(w)));
      if (!tToks.size) continue;
      let hits = 0;
      for (const w of uToks) { if (tToks.has(w)) hits++; }
      const minLen = Math.min(uToks.length, tToks.size);
      const ratio = hits / Math.max(1, minLen);
      const isDone = Number(t.stage ?? 1) >= 3;
      const minRatio = isDone ? 0.65 : 0.50;
      const minHits  = (uToks.length === 1) ? 1 : (isDone ? 3 : 2);
      const score = hits * 10 + ratio * 10 + (isDone ? 0 : 2);
      if (hits >= minHits && ratio >= minRatio && score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
  }
  return best;
}

function pickRelevantItems(items, userMsg, getName, pinnedId, limit) {
  const list = Array.isArray(items) ? items : [];
  if (list.length <= limit) return list;
  const low = String(userMsg || '').toLowerCase();
  const words = low.split(/[\s,.;:!?()\[\]"]+/).filter(w => w.length >= 2);
  const scored = list.map((item, idx) => {
    const name = String(getName(item) || '').toLowerCase();
    let score = 0;
    if (pinnedId && item.id === pinnedId) score += 1000;
    if (name && low.includes(name)) score += 200;
    for (const w of words) {
      if (name.includes(w)) score += 10;
    }
    score += Math.max(0, 20 - idx * 0.5);
    return { item, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(x => x.item);
}

async function tryParseAndIngestWorkChat(userMsg, petContext) {
  const lowMsg = userMsg.toLowerCase();
  const isPronounRef = /(task đó|task này|việc đó|việc này|cái đó|cái này|task vừa|việc vừa|\bnó\b)/.test(lowMsg);
  const isExplicitEdit = /(sửa|chỉnh|đổi|cập nhật|update|\bset\b|gán|chuyển|đưa|move|quay lại|về lại|cho về|bỏ về|xong|hoàn thành|release|đổi tên|sửa tên|rename)/.test(lowMsg);
  // Bare hours-only log like "log est 6h", "log 4h", "log thêm 2h" without a task title -> edit existing task
  const _strippedForHoursOnly = lowMsg
    .replace(/^(?:hôm\s*nay|nay|mình|tôi|em)?\s*(?:log|ghi|nhập)\s*(?:giờ|thêm|lại|cho)?\s*/i, '')
    .replace(/(?:\btask\b|\bviệc\b|\bđó\b|\bnày\b|\bvừa\b|\bnó\b)/gi, ' ')
    .replace(/(?:est|estimate|ước\s*tính|dự\s*kiến|act|actual|thực\s*tế|làm\s*hết|mất|cỡ|tầm|khoảng|chừng|thành|lên|xuống|là|~|:|=|\bnha\b|\bnhé\b|\bđi\b|\bluôn\b|\bạ\b)/gi, '')
    .replace(/\d+(?:[.,]\d+)?\s*(?:h|giờ|tiếng|g)?/gi, '')
    .replace(/[\s,.;:!?\-–]+/g, '')
    .trim();
  const isHoursOnlyLog = /^(?:hôm\s*nay|nay|mình|tôi|em)?\s*(?:log|ghi|nhập)\b/i.test(lowMsg) && _strippedForHoursOnly.length < 2;
  const isEditOrLog = isExplicitEdit || isPronounRef || isHoursOnlyLog;
  // Natural Vietnamese: "log task <tên việc>" / "thêm task <tên>" / "tạo task <tên>" creates a NEW task by default (no need to say "mới"!),
  // unless the user explicitly references an existing task (pronoun), uses an edit verb ("sửa/chỉnh/cập nhật/xong"), or only logs hours.
  const isLogTaskWithTitle = /(?:^|\s)(?:log|ghi|nhập|thêm|tạo|add)\s+(?:1\s+|một\s+|thêm\s+)?(?:task|việc|đầu\s*việc)(?:\s+mới)?\b/i.test(lowMsg) && !isPronounRef && !isExplicitEdit && !isHoursOnlyLog;
  const isExplicitCreateNew = isLogTaskWithTitle || /(log\s*mới|thêm\s*mới|tạo\s*mới|add\s*new\s*task|new\s*task|có\s*task\s*mới)/.test(lowMsg);
  const isQueryQ = isTaskQueryQuestion(userMsg);
  const contextTask = activeChatTask || lastDiscussedTask || null;

  if (!detectWorkChatHeuristic(userMsg) && !quickReplyContextNudge && !activeChatTask && !((isPronounRef || isEditOrLog) && contextTask)) return null;

  // Read-only task questions MUST NEVER create a new task!
  if (isQueryQ) {
    if (window.ps && typeof window.ps.askAi === 'function') {
      const rawTasks = (MOCHI_CORE_STATE.all_tasks && MOCHI_CORE_STATE.all_tasks.length)
        ? MOCHI_CORE_STATE.all_tasks
        : (MOCHI_CORE_STATE.open_tasks || []);
      const openCompact = rawTasks.filter(t => Number(t.stage ?? 1) < 3).slice(0, 12).map(t => ({
        id: t.id, title: t.title, project: t.project_name || 'Chung',
        stage: getVietnameseStageMeta(t.stage, t.stage_label).label,
        est_hours: t.est_hours ?? null,
      }));
      if (openCompact.length > 0) {
        const foundTop = rawTasks.find(t => t.id === openCompact[0].id);
        if (foundTop) lastDiscussedTask = foundTop;
      }
      const qPrompt = [
        `Bạn là ${S.pet.name} (thú ảo 3D GenZ thân thiết). User đang HỎI về danh sách task (KHÔNG tạo task mới).`,
        `OpenTasks: ${JSON.stringify(openCompact)}`,
        `User: "${userMsg}"`,
        `Trả lời ngắn gọn 1–2 câu tự nhiên, nêu rõ tên các task đang mở (nếu có) để user biết cần làm gì.`
      ].join('\n');
      try {
        const res = await window.ps.askAi(qPrompt, petContext || '');
        const ans = String((res && (res.answer || res.text)) || '').trim();
        if (ans) {
          const mentioned = rawTasks.find(t => t.title && ans.toLowerCase().includes(t.title.toLowerCase()));
          if (mentioned) lastDiscussedTask = mentioned;
          return { kind: 'chitchat', text: ans };
        }
      } catch (_) {}
    }
    return { kind: 'chitchat', text: buildOfflineTaskListReply() };
  }

  let parsed = null;
  const explicitBacklog = /(backlog|chờ làm|chưa làm|để sau|cất tạm|để đó|lên kế hoạch)/.test(lowMsg);
  const allTasksPool = (MOCHI_CORE_STATE.all_tasks && MOCHI_CORE_STATE.all_tasks.length)
    ? MOCHI_CORE_STATE.all_tasks
    : (MOCHI_CORE_STATE.open_tasks || []);

  if (window.ps && typeof window.ps.askAi === 'function') {
    const allProjects = MOCHI_CORE_STATE.existing_projects || [];
    const compactProjects = pickRelevantItems(
      allProjects,
      userMsg,
      p => p.name,
      contextTask ? contextTask.project_id : null,
      18
    ).map(p => ({ id: p.id, name: p.name }));
    const allTasksCompact = pickRelevantItems(
      allTasksPool,
      userMsg,
      t => t.title,
      contextTask ? contextTask.id : null,
      24
    ).map(t => ({ id: t.id, title: t.title, stage: t.stage, project_id: t.project_id, est_hours: t.est_hours ?? null, act_hours: t.act_hours ?? null }));
    const recentChatCtx = chatHistory.slice(-6, -1).map(m => `${m.role === 'user' ? 'User' : 'Mochi'}: ${m.text}`).join(' | ');
    const parserPrompt = [
      `Bạn là ${S.pet.name} (thú ảo 3D GenZ) kiêm Task Parser. CHỈ trả JSON thuần, không giải thích.`,
      `Projects: ${JSON.stringify(compactProjects)}`,
      `Tasks: ${JSON.stringify(allTasksCompact)}`,
      contextTask ? `ContextTask (task đang bàn gần nhất — BẮT BUỘC giữ task_id và title của task này nếu user nói "task đó/nó/sửa/chỉnh/log est" mà không tạo task mới): ${JSON.stringify({ id: contextTask.id, title: contextTask.title, stage: contextTask.stage, project_id: contextTask.project_id, project_name: contextTask.project_name, est_hours: contextTask.est_hours ?? null, act_hours: contextTask.act_hours ?? null })}` : '',
      recentChatCtx ? `RecentChat: ${recentChatCtx}` : '',
      `Msg: "${userMsg}"`,
      'QUY TẮC QUAN TRỌNG:',
      '1) Nếu user chỉ tán gẫu HOẶC đang HỎI xem có task gì làm ("có task gì", "còn việc nào"): trả {"intent":"chitchat","reply":"1-2 câu ngắn thân thiết đáp thẳng ý user dựa trên Tasks"}. TUYỆT ĐỐI KHÔNG tạo task mới từ câu hỏi.',
      '2) MẶC ĐỊNH TẠO TASK MỚI: Khi user nói tự nhiên kiểu "log task <tên>", "ghi task <tên>", "thêm task <tên>", "tạo task <tên>", "làm <tên việc>..." (kể cả KHÔNG có chữ "mới"): BẮT BUỘC đặt "task_id": null để TẠO TASK MỚI và rút gọn "title" sạch (bỏ chữ "log task/thêm task/tạo task" ở đầu). TUYỆT ĐỐI KHÔNG tự ghép vào task cũ chỉ vì trùng vài từ khóa!',
      '3) CHỈ SỬA/CẬP NHẬT TASK CŨ khi user rõ ràng dùng từ sửa/chỉnh/cập nhật/đổi/xong/chuyển ("sửa task ...", "chỉnh est thành 4h", "task đó xong rồi"), HOẶC nhắc đại từ ("task đó/này/nó"), HOẶC chỉ log giờ trần không có tên việc ("log est 6h", "log 3h"). Khi sửa: điền đúng "task_id" và GIỮ NGUYÊN "title" gốc (trừ khi user yêu cầu đổi tên).',
      '4) Nếu user muốn sửa ("sửa / chỉnh / task đó / log est 4h") nhưng không xác định được task nào trong Tasks hay ContextTask: trả {"intent":"chitchat","reply":"hỏi lại ngắn gọn user muốn chỉnh cho task nào"}.',
      '5) QUY TẮC GIỜ EST/ACT: Nếu user CHỈ log est_hours mà KHÔNG nêu act_hours (giờ thực tế), BẮT BUỘC để "act_hours": null (TUYỆT ĐỐI KHÔNG tự điền 0). Tương tự, nếu user không nêu est_hours thì để "est_hours": null.',
      'Ngược lại dùng "intent":"work_log".',
      'Stage: MẶC ĐỊNH 1=Đang làm (kể cả khi user nói "thêm task hôm nay", "tạo task", "log task est 6h"). CHỈ dùng -1=Backlog khi user nói rõ "backlog/để sau/chưa làm/cất tạm/chờ làm". 0=Nghiên cứu, 2=Chờ duyệt(lưu cụm từ gốc vào stage_label), 3=Đã xong(hoặc có act_hours).',
      'duration_tier: "fast_track" nếu est<=21 hoặc banner/hotfix/UI nhỏ, else "standard".',
      'project_type: "ongoing"(SME/Core/vận hành) hoặc "finite".',
      'entry_mode: CHỈ "live" hoặc "retroactive" (backlog dùng "live").',
      'release_outcome: "clean" hoặc "has_missed_reqs".',
      'Schema: {"intent","reply","project_match_id","project_name","project_type","task_id","title","entry_mode","stage","stage_label","duration_tier","est_hours","act_hours","missed_req_notes","release_outcome"}',
    ].filter(Boolean).join('\n');
    try {
      const res = await window.ps.askAi(parserPrompt, petContext || 'Strict JSON only');
      const raw = String((res && (res.answer || res.text)) || '').trim();
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) parsed = JSON.parse(m[0]);
    } catch (_) {}
  }
  if (!parsed || (explicitBacklog && parsed.intent === 'chitchat')) {
    const offline = offlineParseWorkChat(userMsg);
    if (offline && offline.intent !== 'chitchat') {
      parsed = offline;
    } else if (parsed && parsed.intent === 'chitchat') {
      return { kind: 'chitchat', text: String(parsed.reply || '').trim() };
    } else if (offline && offline.intent === 'chitchat') {
      return { kind: 'chitchat', text: String(offline.reply || '').trim() };
    } else {
      return null;
    }
  }
  if (parsed.intent === 'chitchat') {
    return { kind: 'chitchat', text: String(parsed.reply || '').trim() };
  }

  // Resolve target existing task BEFORE creating a new one (prevents cloning or creating garbage command-titled tasks!)
  if (isExplicitCreateNew) {
    parsed.task_id = null;
    if (parsed.title) {
      parsed.title = String(parsed.title)
        .replace(/^(?:hôm\s*nay|nay|mình|tôi|em)?\s*(?:log|ghi|nhập|thêm|tạo|add)\s*(?:1\s+|một\s+|thêm\s+)?(?:task|việc|đầu\s*việc)?\s*(?:mới)?\s*(?:hôm\s*nay|ngày\s*hôm\s*nay|tuần\s*này)?\s*[:\-–]?\s*/i, '')
        .trim();
    }
  }
  let matchedExisting = (!isExplicitCreateNew && parsed.task_id) ? allTasksPool.find(t => t.id === parsed.task_id) : null;
  if (!matchedExisting && !isExplicitCreateNew) {
    if (activeChatTask && activeChatTask.id) {
      matchedExisting = activeChatTask;
    } else if (isPronounRef && lastDiscussedTask && lastDiscussedTask.id) {
      matchedExisting = lastDiscussedTask;
    } else {
      const byName = findMatchingTaskIdForMove(userMsg, parsed.title);
      if (byName && byName.id) {
        matchedExisting = byName;
      } else if ((isPronounRef || isEditOrLog || explicitBacklog) && lastDiscussedTask && lastDiscussedTask.id) {
        matchedExisting = lastDiscussedTask;
      } else if (isPronounRef) {
        const openOnly = allTasksPool.filter(t => Number(t.stage ?? 1) >= 0 && Number(t.stage ?? 1) < 3);
        if (openOnly.length === 1) matchedExisting = openOnly[0];
      }
    }
  }

  // HARD SAFETY GUARD: Never create a brand-new task whose title is an edit/pronoun/hours-only command like "Sửa est 6h" or "Log task đó 4h"!
  const looksLikeCommandSentence = isPronounRef || isHoursOnlyLog || /^(sửa|chỉnh|đổi|cập nhật|update|set|gán)\s+/i.test(lowMsg);
  if (!matchedExisting && !isExplicitCreateNew && looksLikeCommandSentence) {
    const openHints = allTasksPool
      .filter(t => Number(t.stage ?? 1) < 3)
      .slice(0, 3)
      .map(t => `"${t.title}"`);
    const hintStr = openHints.length
      ? ` Mình thấy đang có: ${openHints.join(', ')}. Cậu nhắc tên task muốn sửa giúp mình nha!`
      : ' Hiện chưa có task nào mở để sửa — cậu nói rõ tên task mới giúp mình nha!';
    return { kind: 'chitchat', text: `Mình chưa rõ cậu muốn cập nhật cho task nào.${hintStr}` };
  }

  // Normalize est_hours / act_hours: never let omitted fields turn into 0h
  const _normHours = (val, explicitZeroRe) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return null;
    if (n === 0 && !explicitZeroRe.test(lowMsg)) return null;
    return n;
  };
  parsed.est_hours = _normHours(parsed.est_hours, /(?:est|estimate|ước\s*tính|dự\s*kiến)\s*(?:time|giờ|h)?\s*[:=]?\s*0(?:\.0+)?(?:\s*(?:h|giờ|g)\b|\b)/i);
  parsed.act_hours = _normHours(parsed.act_hours, /(?:act|actual|thực\s*tế|làm\s*hết|mất)\s*(?:time|giờ|h)?\s*[:=]?\s*0(?:\.0+)?(?:\s*(?:h|giờ|g)\b|\b)/i);

  const isRenameReq = /(đổi tên|sửa tên|rename)/.test(lowMsg);
  if (matchedExisting && matchedExisting.id) {
    parsed.task_id = matchedExisting.id;
    parsed.project_match_id = matchedExisting.project_id || parsed.project_match_id || null;
    parsed.project_name = matchedExisting.project_name || parsed.project_name || 'Chung';
    if (!isRenameReq) {
      parsed.title = matchedExisting.title;
    }
    // Preserve existing est_hours / act_hours if the user only edited one of them (never copy legacy 0h)
    if (parsed.est_hours == null && matchedExisting.est_hours != null && Number(matchedExisting.est_hours) > 0) {
      parsed.est_hours = Number(matchedExisting.est_hours);
    }
    if (parsed.act_hours == null && matchedExisting.act_hours != null && Number(matchedExisting.act_hours) > 0) {
      parsed.act_hours = Number(matchedExisting.act_hours);
    }
    // Preserve existing stage if the user only edited hours (didn't ask to move stage or complete)
    const existingHadAct = matchedExisting.act_hours != null && Number(matchedExisting.act_hours) > 0;
    const explicitStageChange = explicitBacklog || /(xong rồi|đã xong|hoàn thành|release|chuyển|đưa|move|quay lại|về lại|cho về|bỏ về)/.test(lowMsg) || Boolean(extractStage2Phrase(userMsg)) || (parsed.act_hours != null && Number(parsed.act_hours) > 0 && !existingHadAct);
    if (!explicitStageChange && matchedExisting.stage !== undefined && matchedExisting.stage !== null) {
      parsed.stage = Number(matchedExisting.stage);
      parsed.stage_label = matchedExisting.stage_label || parsed.stage_label || null;
    }
  }

  // Guarantee bidirectional backlog accuracy:
  // 1) Explicit backlog keywords -> force stage = -1 (unless act_hours was logged)
  // 2) No explicit backlog keywords (e.g. "Thêm task hôm nay...") -> NEVER let LLM hallucinate stage = -1!
  const hasActHours = parsed.act_hours !== null && parsed.act_hours !== undefined && Number(parsed.act_hours) > 0;
  const wasAlreadyBacklog = Boolean(matchedExisting && Number(matchedExisting.stage) === -1);
  if (explicitBacklog && !hasActHours && Number(parsed.stage) !== -1) {
    parsed.stage = -1;
    parsed.entry_mode = 'live';
  }
  if (parsed.stage === undefined || parsed.stage === null || Number.isNaN(Number(parsed.stage))) {
    parsed.stage = hasActHours ? 3 : (explicitBacklog ? -1 : 1);
  } else {
    parsed.stage = Number(parsed.stage);
  }
  if (parsed.stage === -1 && !explicitBacklog && !wasAlreadyBacklog) {
    parsed.stage = hasActHours ? 3 : 1;
  }
  if (parsed.stage === 2 && !parsed.stage_label) {
    parsed.stage_label = extractStage2Phrase(userMsg);
  }

  // Strictly sanitize enum fields against Core App SQLite CHECK constraints
  const safeEntryMode = (parsed.entry_mode === 'live' || parsed.entry_mode === 'retroactive')
    ? parsed.entry_mode
    : (parsed.stage >= 3 ? 'retroactive' : 'live');
  const safeProjectType = (parsed.project_type === 'ongoing' || parsed.project_type === 'finite')
    ? parsed.project_type
    : 'finite';
  const safeDurationTier = (parsed.duration_tier === 'fast_track' || parsed.duration_tier === 'standard')
    ? parsed.duration_tier
    : ((parsed.est_hours != null && Number(parsed.est_hours) <= 21) ? 'fast_track' : 'standard');
  const safeMissedNotes = Array.isArray(parsed.missed_req_notes) ? parsed.missed_req_notes : [];
  const safeReleaseOutcome = (parsed.release_outcome === 'has_missed_reqs' || parsed.release_outcome === 'clean')
    ? parsed.release_outcome
    : (safeMissedNotes.length > 0 ? 'has_missed_reqs' : 'clean');
  parsed.entry_mode = safeEntryMode;
  parsed.project_type = safeProjectType;
  parsed.duration_tier = safeDurationTier;
  parsed.missed_req_notes = safeMissedNotes;
  parsed.release_outcome = safeReleaseOutcome;

  // Send BOTH flat fields & nested task/project objects so Core App reads task.stage === -1 reliably
  const ingestPayload = {
    ...parsed,
    entry_mode: safeEntryMode,
    project_type: safeProjectType,
    duration_tier: safeDurationTier,
    release_outcome: safeReleaseOutcome,
    project: {
      match_id: parsed.project_match_id || null,
      name: parsed.project_name || 'Chung',
      project_type: safeProjectType,
    },
    task: {
      id: parsed.task_id || null,
      task_id: parsed.task_id || null,
      title: parsed.title || 'Task mới',
      entry_mode: safeEntryMode,
      stage: parsed.stage,
      stage_label: parsed.stage === 2 ? (parsed.stage_label || null) : null,
      duration_tier: safeDurationTier,
      est_hours: parsed.est_hours ?? null,
      act_hours: parsed.act_hours ?? null,
      missed_req_notes: safeMissedNotes,
      release_outcome: safeReleaseOutcome,
    },
  };

  const saved = await MochiCoreBridge.ingestParsedChat(ingestPayload);
  if (saved && saved.ok === false) {
    return { kind: 'work_log', text: `Mình chưa lưu được "${parsed.title}" vào hệ thống do lỗi kết nối Core App (${saved.error || 'không rõ nguyên nhân'}). Cậu thử mở lại Theo dõi hoặc báo lỗi này giúp mình nhé!` };
  }
  // Remember the saved/updated task as lastDiscussedTask so immediate follow-up edits ("task đó est 6h") hit the exact same task!
  const savedTaskObj = (saved && saved.task) ? saved.task : {
    id: (saved && saved.task_id) || parsed.task_id || null,
    project_id: (saved && saved.project && saved.project.id) || parsed.project_match_id || null,
    project_name: (saved && saved.project && saved.project.name) || parsed.project_name || 'Chung',
    title: parsed.title,
    stage: parsed.stage,
    stage_label: parsed.stage_label || null,
    est_hours: parsed.est_hours ?? null,
    act_hours: parsed.act_hours ?? null,
  };
  if (savedTaskObj && savedTaskObj.id) {
    lastDiscussedTask = savedTaskObj;
  }
  // Refresh full context in background without blocking the chat reply bubble.
  if (parsed.task_id || parsed.stage === -1) {
    const refreshPromise = MochiCoreBridge.getContext().catch(() => {});
    if (parsed.stage === -1 && typeof MochiCoreBridge.listBacklog === 'function') {
      refreshPromise.finally(() => { MochiCoreBridge.listBacklog({}).catch(() => {}); });
    }
  }
  if (activeChatTask && parsed.task_id === activeChatTask.id) {
    activeChatTask = null;
  }
  if (quickReplyContextNudge) {
    await MochiCoreBridge.executeNudgeAction(quickReplyContextNudge.id, { id: 'quick_reply', label: 'Đã trả lời nhanh' });
    quickReplyContextNudge = null;
  }
  const stMeta = getVietnameseStageMeta(parsed.stage, parsed.stage_label);
  const hrs = [];
  if (parsed.est_hours != null) hrs.push(`est ${parsed.est_hours}h`);
  if (parsed.act_hours != null) hrs.push(`thực tế ${parsed.act_hours}h`);
  const missedTxt = (parsed.missed_req_notes && parsed.missed_req_notes.length) ? ' (đã ghi nhận missed req)' : '';
  const verb = parsed.task_id ? 'Đã cập nhật' : 'Đã lưu';
  let reply = `${verb} "${parsed.title}" [${parsed.project_name || 'Chung'} · ${stMeta.label}${hrs.length ? ' · ' + hrs.join(', ') : ''}]${missedTxt} (+12 Xu)!`;
  if (saved && saved.ask_next_step) {
    reply += ` Dự án ${parsed.project_name || 'này'} còn đầu việc tiếp theo không hay tạm dừng?`;
  }
  return { kind: 'work_log', text: reply };
}

async function onNudgeActionClick(nudge, action) {
  sfx('win');
  await MochiCoreBridge.executeNudgeAction(nudge.id, action);
  if (activeFloatingNudge && activeFloatingNudge.id === nudge.id) activeFloatingNudge = null;
  spawnParticles(petX, 240, 'spark', 8);
  lcdDirty = true;
}

function openQuickReplyForNudge(nudge) {
  sfx('click');
  quickReplyContextNudge = nudge;
  activeFloatingNudge = null;
  screen = 'chat';
  setChatOpen(true);
  chatHistory.push({ role: 'mochi', text: `[${nudge.title || nudge.project_name}] ${nudge.generated_message}` });
  lcdDirty = true;
}

function openNudgeLog(preferredTab = null) {
  sfx('click');
  activeFloatingNudge = null;
  if (chatOpen) setChatOpen(false);
  if (preferredTab) nudgeLogTab = preferredTab;
  else nudgeLogTab = (MOCHI_CORE_STATE.unread_count > 0) ? 'pending' : 'tasks';
  screen = 'nudge_log';
  nudgeLogPage = 0;
  taskBoardPage = 0;
  MochiCoreBridge.getContext();
  lcdDirty = true;
}

function formatNudgeTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const now = new Date();
    const hm = d.toTimeString().slice(0, 5);
    if (d.toDateString() === now.toDateString()) return `${hm} hôm nay`;
    const yest = new Date(now.getTime() - 86400000);
    if (d.toDateString() === yest.toDateString()) return `${hm} hôm qua`;
    return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')} ${hm}`;
  } catch (_) { return ''; }
}

function wrapPixelLines(text, maxW, maxLines = 2) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) lines.length = maxLines;
  return lines;
}

function drawFloatingNudge(now) {
  if (!activeFloatingNudge || screen !== 'main' || showMusicDeck() || chatOpen) return;
  // Auto-Archive after 15 seconds if untouched
  if (now - floatingNudgeShownAt >= 15000) {
    activeFloatingNudge = null;
    lcdDirty = true;
    return;
  }
  const n = activeFloatingNudge;
  const meta = NUDGE_RULE_META[n.rule_code] || NUDGE_RULE_META.task_stuck;
  const bx = 22, by = 96, bw = W - 44, bh = 136;
  drawPixelCardBox(bx, by, bw, bh, '#fffdf7', '#2b221a', '#ffffff', 'rgba(15,23,42,0.34)', 4);
  // Header strip
  px(bx + 2, by + 2, bw - 4, 28, '#fef3c7');
  px(bx + 2, by + 30, bw - 4, 2, '#e2e8f0');
  // Rule badge
  ctx.font = `900 11px ${SANS}`;
  const tagW = Math.ceil(ctx.measureText(meta.tag).width) + 12;
  px(bx + 8, by + 7, tagW, 18, meta.bg);
  ctx.fillStyle = meta.fg; ctx.fillText(meta.tag, bx + 14, by + 20);
  // Task/Project title
  ctx.fillStyle = '#1e293b'; ctx.font = `900 13px ${SANS}`;
  const headTitle = (n.title || n.project_name || 'Nhắc việc').slice(0, 34);
  ctx.fillText(headTitle, bx + 16 + tagW, by + 21);
  // Dismiss X (auto-archives to Nhật ký as unresolved)
  const dBtn = { id: 'fn_dismiss', x: bx + bw - 32, y: by + 5, w: 24, h: 22, action: () => { sfx('click'); activeFloatingNudge = null; lcdDirty = true; } };
  touchHotspots.push(dBtn);
  px(dBtn.x, dBtn.y, dBtn.w, dBtn.h, hoveredHotspotId === dBtn.id ? '#ef4444' : '#e2e8f0');
  ctx.fillStyle = hoveredHotspotId === dBtn.id ? '#ffffff' : '#334155';
  ctx.font = `900 13px ${SANS}`; ctx.fillText('✕', dBtn.x + 7, dBtn.y + 15);

  // Message body (2 lines max)
  ctx.fillStyle = '#0f172a'; ctx.font = `700 14px ${SANS}`;
  const lines = wrapPixelLines(n.generated_message, bw - 24, 2);
  lines.forEach((ln, i) => ctx.fillText(ln, bx + 12, by + 52 + i * 20));

  // Bottom 1-tap action bar (max 3 actions + Quick Reply button)
  const acts = (n.available_actions || []).slice(0, 3);
  const qrW = 38, gap = 6, actAreaW = bw - 24 - qrW - gap;
  const btnW = acts.length ? Math.floor((actAreaW - gap * (acts.length - 1)) / acts.length) : 0;
  const ay = by + bh - 40;
  acts.forEach((a, idx) => {
    const ax = bx + 12 + idx * (btnW + gap);
    const hid = `fn_act_${idx}`;
    touchHotspots.push({ id: hid, x: ax, y: ay, w: btnW, h: 30, action: () => onNudgeActionClick(n, a) });
    const hov = hoveredHotspotId === hid;
    const bg = idx === 0 ? (hov ? '#0f766e' : '#0d9488') : (hov ? '#334155' : '#e2e8f0');
    drawPixelCardBox(ax, ay, btnW, 30, bg, '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
    ctx.fillStyle = (idx === 0 || hov) ? '#ffffff' : '#1e293b';
    ctx.font = `800 12px ${SANS}`;
    const lbl = a.label.length > 16 ? a.label.slice(0, 15) + '…' : a.label;
    ctx.fillText(lbl, ax + Math.round((btnW - ctx.measureText(lbl).width) / 2), ay + 19);
  });
  const qrBtn = { id: 'fn_qr', x: bx + bw - 12 - qrW, y: ay, w: qrW, h: 30, action: () => openQuickReplyForNudge(n) };
  touchHotspots.push(qrBtn);
  const qh = hoveredHotspotId === qrBtn.id;
  drawPixelCardBox(qrBtn.x, qrBtn.y, qrBtn.w, qrBtn.h, qh ? '#4f46e5' : '#e0e7ff', '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
  ctx.fillStyle = qh ? '#ffffff' : '#312e81'; ctx.font = `900 14px ${SANS}`;
  ctx.fillText('💬', qrBtn.x + 10, qrBtn.y + 20);
}

function taskDaysSince(iso) {
  if (!iso) return 0;
  try {
    const ms = Date.now() - new Date(iso).getTime();
    return Math.max(0, Math.floor(ms / 86400000));
  } catch (_) { return 0; }
}

function projectBadgeColor(name) {
  const s = String(name || 'X');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 6;
  const pal = [
    { bg: '#dbeafe', fg: '#1d4ed8' },
    { bg: '#fce7f3', fg: '#be185d' },
    { bg: '#ede9fe', fg: '#6d28d9' },
    { bg: '#ccfbf1', fg: '#0f766e' },
    { bg: '#ffedd5', fg: '#c2410c' },
    { bg: '#dcfce7', fg: '#15803d' },
  ];
  return pal[h];
}

function openChatForTask(task) {
  sfx('click');
  quickReplyContextNudge = null;
  activeChatTask = task || null;
  screen = 'chat';
  setChatOpen(true);
  const st = getVietnameseStageMeta(task.stage, task.stage_label);
  chatHistory.push({
    role: 'mochi',
    text: `[${task.project_name || 'Chung'} · ${st.label}] "${task.title}" — nhắn mình tiến độ mới để mình tự cập nhật nhé!`
  });
  lcdDirty = true;
}

let selectedTaskGroupKey = null;

function extractTaskGroupInfo(t) {
  const rawProj = String(t.project_name || '').trim();
  const rawTitle = String(t.title || 'Task').trim();
  const m = rawTitle.match(/^\[([^\]]+)\]\s*(.*)$/);
  const isGenericProj = (!rawProj || rawProj.toLowerCase() === 'vận hành chung' || rawProj.toLowerCase() === 'chung' || rawProj.toLowerCase() === 'general');
  if (!isGenericProj) {
    return {
      key: rawProj.toLowerCase(),
      name: rawProj,
      cleanTitle: (m && m[1].trim().toLowerCase() === rawProj.toLowerCase()) ? (m[2].trim() || rawTitle) : rawTitle,
    };
  }
  if (m && m[1].trim()) {
    const gName = m[1].trim();
    return { key: gName.toLowerCase(), name: gName, cleanTitle: m[2].trim() || rawTitle };
  }
  return { key: 'chung', name: 'Vận hành chung', cleanTitle: rawTitle };
}

const LS_CLOSED_GROUPS = 'mochi_closed_tag_groups_v1';
const CLOSED_TAG_GROUPS_MEM = {};
function getClosedTagGroups() {
  const merged = {};
  try {
    const obj = JSON.parse(localStorage.getItem(LS_CLOSED_GROUPS) || '{}');
    if (obj && typeof obj === 'object') Object.assign(merged, obj);
  } catch (_) {}
  if (MOCHI_CORE_STATE.closed_groups && typeof MOCHI_CORE_STATE.closed_groups === 'object') {
    Object.assign(merged, MOCHI_CORE_STATE.closed_groups);
  }
  for (const [k, v] of Object.entries(CLOSED_TAG_GROUPS_MEM)) {
    if (v) merged[k] = true;
    else delete merged[k];
  }
  return merged;
}
function setTagGroupClosed(key, closed, projectId = '') {
  const k = String(key || '').trim().toLowerCase();
  if (!k) return;
  CLOSED_TAG_GROUPS_MEM[k] = Boolean(closed);
  if (!MOCHI_CORE_STATE.closed_groups) MOCHI_CORE_STATE.closed_groups = {};
  if (closed) MOCHI_CORE_STATE.closed_groups[k] = true;
  else delete MOCHI_CORE_STATE.closed_groups[k];
  try {
    const map = getClosedTagGroups();
    if (closed) map[k] = true; else delete map[k];
    localStorage.setItem(LS_CLOSED_GROUPS, JSON.stringify(map));
  } catch (_) {}
  // Optimistically update in-memory project status so UI switches tabs immediately
  const projs = MOCHI_CORE_STATE.existing_projects || [];
  const targetProj = projs.find(p =>
    (projectId && p.id === projectId) ||
    (p.id !== 'proj_general' && String(p.name || '').trim().toLowerCase() === k)
  );
  const effPid = projectId || (targetProj ? targetProj.id : '');
  if (targetProj) {
    targetProj.status = closed ? 'closed_completed' : 'active';
  }
  if (window.ps && typeof window.ps.run === 'function') {
    Promise.resolve(window.ps.run('core_task_action ' + JSON.stringify({
      group_key: k,
      project_id: (effPid && effPid !== 'proj_general') ? effPid : '',
      action_id: closed ? 'close_project' : 'reopen_project',
    }))).then((res) => {
      if (res && res.json) {
        if (res.json.core) applyCorePayload(res.json.core);
        if (typeof res.json.coins === 'number') { S.pet.coins = res.json.coins; updateHud(); }
      }
      lcdDirty = true;
      lastLcdDraw = 0;
    }).catch(() => {});
  }
}

function groupTasksByProject(tasks) {
  const projList = MOCHI_CORE_STATE.existing_projects || [];
  const closedTags = getClosedTagGroups();
  const map = new Map();
  for (const t of tasks) {
    const info = extractTaskGroupInfo(t);
    if (!map.has(info.key)) {
      const matchedProj = projList.find(p =>
        (t.project_id && t.project_id !== 'proj_general' && p.id === t.project_id) ||
        (String(p.name || '').trim().toLowerCase() === info.key && p.id !== 'proj_general')
      );
      const pStatus = matchedProj ? String(matchedProj.status || 'active') : 'active';
      const isClosed = (pStatus === 'closed_completed' || pStatus === 'closed_dropped' || Boolean(closedTags[info.key]));
      map.set(info.key, {
        key: info.key, name: info.name,
        projectId: matchedProj ? matchedProj.id : '',
        projectStatus: pStatus,
        isClosed,
        items: [], openCount: 0, backlogCount: 0, doneCount: 0, totalHours: 0, hasHot: false
      });
    }
    const g = map.get(info.key);
    const st = Number(t.stage ?? 1);
    const hrs = Number(t.act_hours || t.est_hours || 0);
    g.items.push({ ...t, _cleanTitle: info.cleanTitle });
    if (st === -1) g.backlogCount++; else if (st < 3) g.openCount++; else g.doneCount++;
    g.totalHours += hrs;
    if (st < 3 && (t.missed_req_notes || []).length > 0) g.hasHot = true;
  }
  const groups = Array.from(map.values());
  for (const g of groups) {
    g.items.sort((a, b) => {
      const aDone = Number(a.stage ?? 1) >= 3 ? 1 : 0;
      const bDone = Number(b.stage ?? 1) >= 3 ? 1 : 0;
      return aDone - bDone;
    });
  }
  return groups.sort((a, b) => (b.openCount - a.openCount) || (b.items.length - a.items.length) || a.name.localeCompare(b.name, 'vi'));
}

function drawNudgeLogScreen(now) {
  const fx = 18, fy = 52, fw = W - 36, fh = H - 64;
  drawPixelCardBox(fx, fy, fw, fh, '#fdf8ec', '#2b221a', '#fffdf7', 'rgba(28,22,17,0.32)', 4);
  px(fx + 2, fy + 2, fw - 4, 38, '#1e293b');
  px(fx + 2, fy + 2, fw - 4, 4, 'rgba(255,255,255,0.16)');
  px(fx + 2, fy + 40, fw - 4, 2, '#2b221a');
  ctx.fillStyle = '#ffffff'; ctx.font = `900 17px ${SANS}`;
  ctx.fillText('📋 THEO DÕI', fx + 14, fy + 27);

  const cB = { id: 'nl_close', x: fx + fw - 42, y: fy + 7, w: 32, h: 26, action: () => goHome() };
  touchHotspots.push(cB);
  const cH = hoveredHotspotId === cB.id;
  drawPixelCardBox(cB.x, cB.y, cB.w, cB.h, cH ? '#ffffff' : 'rgba(255,255,255,0.16)', '#2b221a', null, 'rgba(0,0,0,0.2)', 2);
  ctx.fillStyle = cH ? '#0f172a' : '#ffffff'; ctx.font = `900 14px ${SANS}`;
  ctx.fillText('✕', cB.x + 9, cB.y + 18);

  if (nudgeLogTab === 'pending' && MOCHI_CORE_STATE.unread_count > 0) {
    const mrB = { id: 'nl_markall', x: fx + fw - 122, y: fy + 7, w: 72, h: 26, action: () => { sfx('click'); MochiCoreBridge.markNudgeRead(''); } };
    touchHotspots.push(mrB);
    const mh = hoveredHotspotId === mrB.id;
    drawPixelCardBox(mrB.x, mrB.y, mrB.w, mrB.h, mh ? '#ffffff' : 'rgba(255,255,255,0.16)', '#0f172a', null, 'rgba(0,0,0,0.18)', 2);
    ctx.fillStyle = mh ? '#0f172a' : '#e2e8f0'; ctx.font = `800 11px ${SANS}`;
    ctx.fillText('✓ Đọc', mrB.x + 18, mrB.y + 17);
  }

  const allTasks = (MOCHI_CORE_STATE.all_tasks && MOCHI_CORE_STATE.all_tasks.length)
    ? MOCHI_CORE_STATE.all_tasks
    : (MOCHI_CORE_STATE.open_tasks || []);
  const nonBacklogTasks = allTasks.filter(t => Number(t.stage ?? 1) !== -1);
  const allGroups = groupTasksByProject(nonBacklogTasks);
  const activeGroups = allGroups.filter(g => !g.isClosed);
  const doneGroups = allGroups.filter(g => g.isClosed);
  const backlogItems = (MOCHI_CORE_STATE.backlog_tasks && MOCHI_CORE_STATE.backlog_tasks.length)
    ? MOCHI_CORE_STATE.backlog_tasks
    : allTasks.filter(t => Number(t.stage) === -1);
  const allLogs = MOCHI_CORE_STATE.nudge_logs || [];
  const pendingLogs = allLogs.filter(n => (n.status === 'unread' || n.status === 'read') && !n.stale);
  const resolvedLogs = allLogs.filter(n => n.status === 'resolved' || n.stale);

  const tabs = [
    { id: 'tasks',    lbl: `Việc (${activeGroups.length})` },
    { id: 'backlog',  lbl: `Backlog (${backlogItems.length})` },
    { id: 'pending',  lbl: `Nhắc (${pendingLogs.length})`, dot: MOCHI_CORE_STATE.unread_count > 0 },
    { id: 'resolved', lbl: `Xong (${doneGroups.length + resolvedLogs.length})` },
  ];
  const tabY = fy + 48, tabGap = 6, tw = Math.floor((fw - 24 - tabGap * (tabs.length - 1)) / tabs.length);
  tabs.forEach((t, i) => {
    const tx = fx + 12 + i * (tw + tabGap);
    const tid = `nl_tab_${t.id}`;
    touchHotspots.push({ id: tid, x: tx, y: tabY, w: tw, h: 28, action: () => {
      sfx('click'); nudgeLogTab = t.id; selectedTaskGroupKey = null; nudgeLogPage = 0; taskBoardPage = 0;
      if (t.id === 'backlog' && typeof MochiCoreBridge.listBacklog === 'function') {
        MochiCoreBridge.listBacklog({}).then(() => { lcdDirty = true; lastLcdDraw = 0; }).catch(() => {});
      }
      lcdDirty = true;
    } });
    const act = (nudgeLogTab === t.id), hov = hoveredHotspotId === tid;
    drawPixelCardBox(tx, tabY, tw, 28, act ? (t.id === 'backlog' ? '#475569' : '#0d9488') : (hov ? '#ffffff' : '#efe6d1'), '#2b221a', null, 'rgba(0,0,0,0.14)', act ? 3 : 2);
    ctx.fillStyle = act ? '#ffffff' : '#334155'; ctx.font = `900 ${t.lbl.length > 10 ? 11 : 12}px ${SANS}`;
    ctx.fillText(t.lbl, tx + Math.round((tw - ctx.measureText(t.lbl).width) / 2), tabY + 18);
    if (t.dot && !act) px(tx + tw - 10, tabY + 5, 7, 7, '#ef4444');
  });

  const drawGroupedTaskList = (groups, emptyLabel) => {
    if (!groups.length) {
      ctx.fillStyle = '#94a3b8'; ctx.font = `800 15px ${SANS}`;
      ctx.fillText(emptyLabel, fx + Math.round((fw - ctx.measureText(emptyLabel).width) / 2), fy + 210);
      return;
    }

    // Drill-down view: tasks inside selected project group (large 2-line wrapped text, ZERO 30-char truncation!)
    const activeGroup = selectedTaskGroupKey ? groups.find(g => g.key === selectedTaskGroupKey) : null;
    if (activeGroup) {
      const hdrY = fy + 84;
      const backB = { id: 'grp_back', x: fx + 12, y: hdrY, w: 92, h: 26, action: () => { sfx('click'); selectedTaskGroupKey = null; taskBoardPage = 0; lcdDirty = true; } };
      touchHotspots.push(backB);
      const bHov = hoveredHotspotId === backB.id;
      drawPixelCardBox(backB.x, backB.y, backB.w, backB.h, bHov ? '#ffffff' : '#efe6d1', '#2b221a', null, 'rgba(0,0,0,0.12)', 2);
      ctx.fillStyle = '#1e293b'; ctx.font = `900 12px ${SANS}`;
      ctx.fillText('‹ Dự án', backB.x + 16, backB.y + 17);

      const showCloseBtn = activeGroup.isClosed || (activeGroup.openCount === 0 && activeGroup.doneCount > 0);
      const closeBtnW = showCloseBtn ? 104 : 0;
      if (showCloseBtn) {
        const toggleB = {
          id: 'grp_toggle_close', x: fx + fw - 12 - closeBtnW, y: hdrY, w: closeBtnW, h: 26,
          action: () => {
            const nextClosed = !activeGroup.isClosed;
            sfx(nextClosed ? 'win' : 'click');
            setTagGroupClosed(activeGroup.key, nextClosed, activeGroup.projectId);
            selectedTaskGroupKey = null;
            taskBoardPage = 0;
            nudgeLogTab = nextClosed ? 'resolved' : 'tasks';
            lcdDirty = true;
            lastLcdDraw = 0;
            showSpeech(nextClosed ? `Đã chốt dự án ${activeGroup.name}!` : `Đã mở lại ${activeGroup.name}!`, 2600);
          }
        };
        touchHotspots.push(toggleB);
        const tHov = hoveredHotspotId === toggleB.id;
        drawPixelCardBox(
          toggleB.x, toggleB.y, toggleB.w, toggleB.h,
          activeGroup.isClosed ? (tHov ? '#ffffff' : '#e2e8f0') : (tHov ? '#14b8a6' : '#0f766e'),
          '#2b221a', null, 'rgba(0,0,0,0.14)', 2
        );
        ctx.fillStyle = activeGroup.isClosed ? '#0f172a' : '#ffffff';
        ctx.font = `900 11px ${SANS}`;
        const tLbl = activeGroup.isClosed ? '↺ Mở lại' : '✓ Chốt dự án';
        ctx.fillText(tLbl, toggleB.x + Math.round((toggleB.w - ctx.measureText(tLbl).width) / 2), toggleB.y + 17);
      }

      ctx.fillStyle = '#0f172a'; ctx.font = `900 15px ${SANS}`;
      let gTitle = `${activeGroup.name} (${activeGroup.items.length})`;
      const maxGW = fw - 128 - (showCloseBtn ? (closeBtnW + 10) : 0);
      while (gTitle.length > 6 && ctx.measureText(gTitle).width > maxGW) gTitle = gTitle.slice(0, -2) + '…';
      ctx.fillText(gTitle, fx + 114, hdrY + 18);

      const perPage = 3;
      const totalPages = Math.max(1, Math.ceil(activeGroup.items.length / perPage));
      taskBoardPage = Math.max(0, Math.min(totalPages - 1, taskBoardPage));
      const slice = activeGroup.items.slice(taskBoardPage * perPage, (taskBoardPage + 1) * perPage);

      slice.forEach((t, idx) => {
        const cy = fy + 118 + idx * 72, ch = 66, cw = fw - 24, cx = fx + 12;
        const st = Number(t.stage ?? 1);
        const stMeta = getVietnameseStageMeta(st, t.stage_label);
        const hrs = Number(t.act_hours || t.est_hours || 0);
        const missedCnt = (t.missed_req_notes || []).length;
        const isHot = st < 3 && missedCnt > 0;
        const tid = `tr_row_${idx}`;
        touchHotspots.push({ id: tid, x: cx, y: cy, w: cw, h: ch, action: () => openChatForTask(t) });
        const hov = hoveredHotspotId === tid;

        drawPixelCardBox(cx, cy, cw, ch, hov ? '#fffbeb' : '#ffffff', hov ? '#0d9488' : '#2b221a', '#ffffff', 'rgba(0,0,0,0.10)', 2);
        px(cx + 2, cy + 2, 5, ch - 4, isHot ? '#ef4444' : stMeta.bar);

        // Right-aligned stage badge + hours
        ctx.font = `900 11px ${SANS}`;
        const stW = Math.max(76, Math.ceil(ctx.measureText(stMeta.label).width) + 16);
        const rightBadgeX = cx + cw - 12 - stW;
        px(rightBadgeX, cy + 12, stW, 24, stMeta.bg);
        ctx.fillStyle = stMeta.fg;
        ctx.fillText(stMeta.label, rightBadgeX + Math.round((stW - ctx.measureText(stMeta.label).width) / 2), cy + 28);

        ctx.fillStyle = '#64748b'; ctx.font = `800 12px monospace`;
        const hStr = hrs > 0 ? `${Math.round(hrs * 10) / 10}h` : '—';
        ctx.fillText(hStr, cx + cw - 12 - ctx.measureText(hStr).width, cy + 52);

        // Large 2-line wrapped task title using full available width!
        const textW = rightBadgeX - (cx + 16) - 12;
        ctx.fillStyle = st >= 3 ? '#1e293b' : '#0f172a';
        ctx.font = `800 15px ${SANS}`;
        const lines = wrapPixelLines(String(t._cleanTitle || t.title || 'Task'), Math.max(120, textW), 2);
        lines.forEach((ln, li) => ctx.fillText(ln, cx + 16, cy + (lines.length === 1 ? 38 : 26 + li * 21)));
      });

      if (totalPages > 1) {
        const py = fy + fh - 32, px0 = fx + fw - 134;
        const prevB = { id: 'tb_prev', x: px0, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage - 1 + totalPages) % totalPages; lcdDirty = true; } };
        const nextB = { id: 'tb_next', x: px0 + 88, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage + 1) % totalPages; lcdDirty = true; } };
        touchHotspots.push(prevB, nextB);
        [prevB, nextB].forEach((b, i) => {
          const hov = hoveredHotspotId === b.id;
          drawPixelCardBox(b.x, b.y, b.w, b.h, hov ? '#ffffff' : '#efe6d1', '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
          ctx.fillStyle = '#2b221a'; ctx.font = `900 12px ${SANS}`; ctx.fillText(i === 0 ? '◀' : '▶', b.x + 11, b.y + 16);
        });
        ctx.fillStyle = '#475569'; ctx.font = `900 12px monospace`;
        ctx.fillText(`${taskBoardPage + 1}/${totalPages}`, px0 + 44, py + 16);
      }
      return;
    }

    // Top-level view: Project group cards (big, bold, scannable!)
    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(groups.length / perPage));
    taskBoardPage = Math.max(0, Math.min(totalPages - 1, taskBoardPage));
    const slice = groups.slice(taskBoardPage * perPage, (taskBoardPage + 1) * perPage);

    slice.forEach((g, idx) => {
      const cy = fy + 86 + idx * 62, ch = 56, cw = fw - 24, cx = fx + 12;
      const gid = `tr_grp_${idx}`;
      touchHotspots.push({ id: gid, x: cx, y: cy, w: cw, h: ch, action: () => { sfx('click'); selectedTaskGroupKey = g.key; taskBoardPage = 0; lcdDirty = true; } });
      const hov = hoveredHotspotId === gid;

      const isWaitingRelease = (!g.isClosed && g.openCount === 0 && g.doneCount > 0);
      drawPixelCardBox(cx, cy, cw, ch, hov ? '#fffbeb' : '#ffffff', hov ? '#0d9488' : '#2b221a', '#ffffff', 'rgba(0,0,0,0.10)', 2);
      px(cx + 2, cy + 2, 6, ch - 4, g.hasHot ? '#ef4444' : (g.isClosed ? '#22c55e' : (isWaitingRelease ? '#f59e0b' : '#0d9488')));

      const badgeTxt = isWaitingRelease ? 'Chờ release' : (g.isClosed ? 'Đã chốt' : `${g.items.length} việc`);
      ctx.font = `900 12px ${SANS}`;
      const bW = Math.max(66, Math.ceil(ctx.measureText(badgeTxt).width) + 18);
      const bX = cx + cw - 30 - bW;
      px(bX, cy + 16, bW, 24, g.isClosed ? '#dcfce7' : (isWaitingRelease ? '#fef3c7' : '#ccfbf1'));
      ctx.fillStyle = g.isClosed ? '#15803d' : (isWaitingRelease ? '#b45309' : '#0f766e');
      ctx.fillText(badgeTxt, bX + Math.round((bW - ctx.measureText(badgeTxt).width) / 2), cy + 32);

      ctx.fillStyle = '#94a3b8'; ctx.font = `900 16px ${SANS}`;
      ctx.fillText('›', cx + cw - 20, cy + 33);

      // Bold 16px project name (full width, clear before clicking!)
      ctx.fillStyle = '#0f172a'; ctx.font = `900 16px ${SANS}`;
      const maxNW = bX - (cx + 18) - 10;
      let pName = g.name;
      while (pName.length > 4 && ctx.measureText(pName + '…').width > maxNW) pName = pName.slice(0, -1);
      if (pName !== g.name) pName += '…';
      ctx.fillText(pName, cx + 18, cy + 25);

      // Clean subtitle: total hours & latest task preview
      const hLabel = g.totalHours > 0 ? `${Math.round(g.totalHours * 10) / 10}h` : '0h';
      const stLabel = g.isClosed
        ? `Đã chốt · ${g.doneCount} task`
        : (g.openCount > 0
          ? (`${g.openCount} đang làm` + (g.doneCount > 0 ? ` · ${g.doneCount} xong` : '') + (g.backlogCount > 0 ? ` · ${g.backlogCount} Backlog` : ''))
          : (g.doneCount > 0 ? `Xong ${g.doneCount} task` + (g.backlogCount > 0 ? ` · ${g.backlogCount} Backlog` : ' · chờ chốt') : `${g.backlogCount} backlog`));
      ctx.fillStyle = '#64748b'; ctx.font = `700 12px ${SANS}`;
      ctx.fillText(`${hLabel} · ${stLabel}`, cx + 18, cy + 44);
    });

    if (totalPages > 1) {
      const py = fy + fh - 32, px0 = fx + fw - 134;
      const prevB = { id: 'tb_prev', x: px0, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage - 1 + totalPages) % totalPages; lcdDirty = true; } };
      const nextB = { id: 'tb_next', x: px0 + 88, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage + 1) % totalPages; lcdDirty = true; } };
      touchHotspots.push(prevB, nextB);
      [prevB, nextB].forEach((b, i) => {
        const hov = hoveredHotspotId === b.id;
        drawPixelCardBox(b.x, b.y, b.w, b.h, hov ? '#ffffff' : '#efe6d1', '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
        ctx.fillStyle = '#2b221a'; ctx.font = `900 12px ${SANS}`; ctx.fillText(i === 0 ? '◀' : '▶', b.x + 11, b.y + 16);
      });
      ctx.fillStyle = '#475569'; ctx.font = `900 12px monospace`;
      ctx.fillText(`${taskBoardPage + 1}/${totalPages}`, px0 + 44, py + 16);
    }
  };

  // ================= TAB 1: ACTIVE PROJECTS (ALL TASKS GROUPED TOGETHER) =================
  if (nudgeLogTab === 'tasks') {
    drawGroupedTaskList(activeGroups, 'Không có dự án đang chạy');
    return;
  }

  // ================= TAB 2: BACKLOG GROUPED BY PROJECT (stage === -1, non-KPI) =================
  if (nudgeLogTab === 'backlog') {
    if (!backlogItems.length) {
      ctx.fillStyle = '#94a3b8'; ctx.font = `800 15px ${SANS}`;
      const eTxt = 'Chưa có task Backlog nào';
      ctx.fillText(eTxt, fx + Math.round((fw - ctx.measureText(eTxt).width) / 2), fy + 210);
      return;
    }
    const blGroups = groupTasksByProject(backlogItems);
    const activeBlGroup = selectedTaskGroupKey ? blGroups.find(g => g.key === selectedTaskGroupKey) : null;

    if (activeBlGroup) {
      const hdrY = fy + 84;
      const backB = { id: 'bl_grp_back', x: fx + 12, y: hdrY, w: 92, h: 26, action: () => { sfx('click'); selectedTaskGroupKey = null; taskBoardPage = 0; lcdDirty = true; } };
      touchHotspots.push(backB);
      const bHov = hoveredHotspotId === backB.id;
      drawPixelCardBox(backB.x, backB.y, backB.w, backB.h, bHov ? '#ffffff' : '#efe6d1', '#2b221a', null, 'rgba(0,0,0,0.12)', 2);
      ctx.fillStyle = '#1e293b'; ctx.font = `900 12px ${SANS}`;
      ctx.fillText('‹ Dự án', backB.x + 16, backB.y + 17);

      ctx.fillStyle = '#0f172a'; ctx.font = `900 15px ${SANS}`;
      let gTitle = `${activeBlGroup.name} (${activeBlGroup.items.length} Backlog)`;
      while (gTitle.length > 6 && ctx.measureText(gTitle).width > fw - 130) gTitle = gTitle.slice(0, -2) + '…';
      ctx.fillText(gTitle, fx + 114, hdrY + 18);

      const perPage = 3;
      const totalPages = Math.max(1, Math.ceil(activeBlGroup.items.length / perPage));
      taskBoardPage = Math.max(0, Math.min(totalPages - 1, taskBoardPage));
      const slice = activeBlGroup.items.slice(taskBoardPage * perPage, (taskBoardPage + 1) * perPage);
      slice.forEach((t, idx) => {
        const cy = fy + 118 + idx * 72, ch = 66, cw = fw - 24, cx = fx + 12;
        drawPixelCardBox(cx, cy, cw, ch, '#ffffff', '#2b221a', '#ffffff', 'rgba(0,0,0,0.10)', 2);
        px(cx + 2, cy + 2, 6, ch - 4, '#64748b');

        const dropW = 54, startW = 66, bH = 26, bY = cy + 20;
        const dropB = {
          id: `bl_drop_${idx}`, x: cx + cw - 8 - dropW, y: bY, w: dropW, h: bH,
          action: async () => {
            sfx('click');
            if (window.ps && typeof window.ps.run === 'function') {
              const res = await window.ps.run('core_task_action ' + JSON.stringify({ task_id: t.id, action_id: 'drop_backlog_task' })).catch(() => null);
              if (res && res.json && res.json.core) applyCorePayload(res.json.core);
            }
            MOCHI_CORE_STATE.backlog_tasks = (MOCHI_CORE_STATE.backlog_tasks || []).filter(x => x.id !== t.id);
            MOCHI_CORE_STATE.all_tasks = (MOCHI_CORE_STATE.all_tasks || []).filter(x => x.id !== t.id);
            if (activeBlGroup.items.length <= 1) selectedTaskGroupKey = null;
            showSpeech(`Đã bỏ "${t._cleanTitle || t.title}" khỏi Backlog`, 2000);
            lcdDirty = true; lastLcdDraw = 0;
          }
        };
        const startB = {
          id: `bl_start_${idx}`, x: dropB.x - 6 - startW, y: bY, w: startW, h: bH,
          action: async () => {
            sfx('win');
            if (window.ps && typeof window.ps.run === 'function') {
              const res = await window.ps.run('core_task_action ' + JSON.stringify({ task_id: t.id, action_id: 'start_from_backlog' })).catch(() => null);
              if (res && res.json && res.json.core) applyCorePayload(res.json.core);
            }
            if (activeBlGroup.items.length <= 1) selectedTaskGroupKey = null;
            showSpeech(`Bắt đầu làm "${t._cleanTitle || t.title}"!`, 2200);
            lcdDirty = true; lastLcdDraw = 0;
          }
        };
        touchHotspots.push(startB, dropB);
        const sHov = hoveredHotspotId === startB.id, dHov = hoveredHotspotId === dropB.id;
        drawPixelCardBox(startB.x, startB.y, startB.w, startB.h, sHov ? '#14b8a6' : '#0f766e', '#2b221a', null, 'rgba(0,0,0,0.12)', 2);
        ctx.fillStyle = '#ffffff'; ctx.font = `900 11px ${SANS}`;
        ctx.fillText('▶ Làm', startB.x + 15, startB.y + 17);
        drawPixelCardBox(dropB.x, dropB.y, dropB.w, dropB.h, dHov ? '#ef4444' : '#f1f5f9', '#2b221a', null, 'rgba(0,0,0,0.12)', 2);
        ctx.fillStyle = dHov ? '#ffffff' : '#475569'; ctx.font = `900 11px ${SANS}`;
        ctx.fillText('✕ Bỏ', dropB.x + 14, dropB.y + 17);

        const maxTW = startB.x - (cx + 18) - 8;
        ctx.fillStyle = '#0f172a'; ctx.font = `900 14px ${SANS}`;
        const lines = wrapPixelLines(String(t._cleanTitle || t.title || 'Task backlog'), maxTW, 2);
        lines.forEach((ln, li) => ctx.fillText(ln, cx + 18, cy + (lines.length === 1 ? 29 : 22 + li * 17)));
        const estTxt = Number(t.est_hours || 0) > 0 ? `Est ${t.est_hours}h · ` : '';
        ctx.fillStyle = '#64748b'; ctx.font = `700 11px ${SANS}`;
        ctx.fillText(`${estTxt}Backlog (không tính KPI)`, cx + 18, cy + 54);
      });
      if (totalPages > 1) {
        const py = fy + fh - 32, px0 = fx + fw - 134;
        const prevB = { id: 'bl_prev', x: px0, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage - 1 + totalPages) % totalPages; lcdDirty = true; } };
        const nextB = { id: 'bl_next', x: px0 + 88, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage + 1) % totalPages; lcdDirty = true; } };
        touchHotspots.push(prevB, nextB);
        [prevB, nextB].forEach((b, i) => {
          const hov = hoveredHotspotId === b.id;
          drawPixelCardBox(b.x, b.y, b.w, b.h, hov ? '#ffffff' : '#efe6d1', '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
          ctx.fillStyle = '#2b221a'; ctx.font = `900 12px ${SANS}`; ctx.fillText(i === 0 ? '◀' : '▶', b.x + 11, b.y + 16);
        });
        ctx.fillStyle = '#475569'; ctx.font = `900 12px monospace`;
        ctx.fillText(`${taskBoardPage + 1}/${totalPages}`, px0 + 44, py + 16);
      }
      return;
    }

    // Top-level project cards for Backlog
    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(blGroups.length / perPage));
    taskBoardPage = Math.max(0, Math.min(totalPages - 1, taskBoardPage));
    const slice = blGroups.slice(taskBoardPage * perPage, (taskBoardPage + 1) * perPage);
    slice.forEach((g, idx) => {
      const cy = fy + 86 + idx * 62, ch = 56, cw = fw - 24, cx = fx + 12;
      const gid = `bl_grp_${idx}`;
      touchHotspots.push({ id: gid, x: cx, y: cy, w: cw, h: ch, action: () => { sfx('click'); selectedTaskGroupKey = g.key; taskBoardPage = 0; lcdDirty = true; } });
      const hov = hoveredHotspotId === gid;
      drawPixelCardBox(cx, cy, cw, ch, hov ? '#f8fafc' : '#ffffff', hov ? '#475569' : '#2b221a', '#ffffff', 'rgba(0,0,0,0.10)', 2);
      px(cx + 2, cy + 2, 6, ch - 4, '#64748b');

      const badgeTxt = `${g.items.length} Backlog`;
      ctx.font = `900 12px ${SANS}`;
      const bW = Math.max(60, Math.ceil(ctx.measureText(badgeTxt).width) + 18);
      const bX = cx + cw - 30 - bW;
      px(bX, cy + 16, bW, 24, '#e2e8f0');
      ctx.fillStyle = '#334155';
      ctx.fillText(badgeTxt, bX + Math.round((bW - ctx.measureText(badgeTxt).width) / 2), cy + 32);
      ctx.fillStyle = '#94a3b8'; ctx.font = `900 16px ${SANS}`;
      ctx.fillText('›', cx + cw - 20, cy + 33);

      ctx.fillStyle = '#0f172a'; ctx.font = `900 16px ${SANS}`;
      const maxNW = bX - (cx + 18) - 10;
      let pName = g.name;
      while (pName.length > 4 && ctx.measureText(pName + '…').width > maxNW) pName = pName.slice(0, -1);
      if (pName !== g.name) pName += '…';
      ctx.fillText(pName, cx + 18, cy + 25);
      const firstTitle = g.items[0] ? String(g.items[0]._cleanTitle || g.items[0].title || '').slice(0, 34) : '';
      ctx.fillStyle = '#64748b'; ctx.font = `700 12px ${SANS}`;
      ctx.fillText(firstTitle ? `${firstTitle}${g.items.length > 1 ? '…' : ''}` : `${g.items.length} việc chờ`, cx + 18, cy + 44);
    });
    if (totalPages > 1) {
      const py = fy + fh - 32, px0 = fx + fw - 134;
      const prevB = { id: 'blg_prev', x: px0, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage - 1 + totalPages) % totalPages; lcdDirty = true; } };
      const nextB = { id: 'blg_next', x: px0 + 88, y: py, w: 34, h: 24, action: () => { sfx('click'); taskBoardPage = (taskBoardPage + 1) % totalPages; lcdDirty = true; } };
      touchHotspots.push(prevB, nextB);
      [prevB, nextB].forEach((b, i) => {
        const hov = hoveredHotspotId === b.id;
        drawPixelCardBox(b.x, b.y, b.w, b.h, hov ? '#ffffff' : '#efe6d1', '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
        ctx.fillStyle = '#2b221a'; ctx.font = `900 12px ${SANS}`; ctx.fillText(i === 0 ? '◀' : '▶', b.x + 11, b.y + 16);
      });
      ctx.fillStyle = '#475569'; ctx.font = `900 12px monospace`;
      ctx.fillText(`${taskBoardPage + 1}/${totalPages}`, px0 + 44, py + 16);
    }
    return;
  }

  // ================= TAB 3: COMPLETED PROJECTS (100% DONE) =================
  if (nudgeLogTab === 'resolved' && doneGroups.length > 0) {
    drawGroupedTaskList(doneGroups, 'Chưa có dự án hoàn thành');
    return;
  }

  // ================= TAB 2 & 3: PENDING / RESOLVED NUDGES =================
  const list = (nudgeLogTab === 'pending') ? pendingLogs : resolvedLogs;
  const perPage = 2;
  const totalPages = Math.max(1, Math.ceil(list.length / perPage));
  nudgeLogPage = Math.max(0, Math.min(totalPages - 1, nudgeLogPage));
  const slice = list.slice(nudgeLogPage * perPage, (nudgeLogPage + 1) * perPage);

  if (!slice.length) {
    ctx.fillStyle = '#94a3b8'; ctx.font = `800 15px ${SANS}`;
    const emptyTxt = nudgeLogTab === 'pending' ? 'Không có lời nhắc mới' : 'Chưa có lịch sử';
    ctx.fillText(emptyTxt, fx + Math.round((fw - ctx.measureText(emptyTxt).width) / 2), fy + 210);
    return;
  }

  slice.forEach((n, idx) => {
    const cy = fy + 88 + idx * 118, ch = 110, cw = fw - 24, cx = fx + 12;
    const meta = NUDGE_RULE_META[n.rule_code] || NUDGE_RULE_META.task_stuck;
    drawPixelCardBox(cx, cy, cw, ch, n.status === 'unread' ? '#fffbeb' : '#ffffff', n.status === 'unread' ? '#d97706' : '#2b221a', '#ffffff', 'rgba(0,0,0,0.14)', 3);

    ctx.font = `900 10px ${SANS}`;
    const twB = Math.ceil(ctx.measureText(meta.tag).width) + 10;
    px(cx + 8, cy + 8, twB, 17, meta.bg);
    ctx.fillStyle = meta.fg; ctx.fillText(meta.tag, cx + 13, cy + 20);
    ctx.fillStyle = '#0f172a'; ctx.font = `900 13px ${SANS}`;
    ctx.fillText((n.title || n.project_name || '').slice(0, 32), cx + 16 + twB, cy + 21);

    const tm = formatNudgeTime(n.created_at);
    ctx.fillStyle = '#64748b'; ctx.font = `700 11px ${SANS}`;
    ctx.fillText(tm, cx + cw - ctx.measureText(tm).width - 10, cy + 20);

    ctx.fillStyle = '#1e293b'; ctx.font = `700 13px ${SANS}`;
    const lines = wrapPixelLines(n.generated_message, cw - 20, 2);
    lines.forEach((ln, li) => ctx.fillText(ln, cx + 10, cy + 44 + li * 17));

    const footY = cy + ch - 34;
    if (n.status === 'resolved' || n.stale) {
      const lbl = n.stale ? '✓ Đã được cập nhật' : `✓ ${n.resolved_label || 'Đã xử lý'}`;
      ctx.font = `800 12px ${SANS}`;
      const pw = Math.ceil(ctx.measureText(lbl).width) + 16;
      px(cx + 10, footY + 2, pw, 22, n.stale ? '#e0f2fe' : '#dcfce7');
      ctx.strokeStyle = n.stale ? '#0284c7' : '#16a34a'; ctx.lineWidth = 1.5;
      ctx.strokeRect(cx + 10.5, footY + 2.5, pw - 1, 21);
      ctx.fillStyle = n.stale ? '#0369a1' : '#15803d';
      ctx.fillText(lbl, cx + 18, footY + 17);
    } else {
      const acts = (n.available_actions || []).slice(0, 3);
      const qrW = 36, dmW = 32, gap = 6;
      const actAreaW = cw - 20 - qrW - dmW - gap * 2;
      const bW = acts.length ? Math.floor((actAreaW - gap * (acts.length - 1)) / acts.length) : 0;
      acts.forEach((a, ai) => {
        const ax = cx + 10 + ai * (bW + gap);
        const hid = `nl_act_${idx}_${ai}`;
        touchHotspots.push({ id: hid, x: ax, y: footY, w: bW, h: 26, action: () => onNudgeActionClick(n, a) });
        const hov = hoveredHotspotId === hid;
        const bg = ai === 0 ? (hov ? '#0f766e' : '#0d9488') : (hov ? '#334155' : '#e2e8f0');
        drawPixelCardBox(ax, footY, bW, 26, bg, '#2b221a', null, 'rgba(0,0,0,0.12)', 2);
        ctx.fillStyle = (ai === 0 || hov) ? '#ffffff' : '#1e293b'; ctx.font = `800 11px ${SANS}`;
        const lbl = a.label.length > 15 ? a.label.slice(0, 14) + '…' : a.label;
        ctx.fillText(lbl, ax + Math.round((bW - ctx.measureText(lbl).width) / 2), footY + 17);
      });
      const qrB = { id: `nl_qr_${idx}`, x: cx + cw - 10 - qrW - dmW - gap, y: footY, w: qrW, h: 26, action: () => openQuickReplyForNudge(n) };
      const dmB = { id: `nl_dm_${idx}`, x: cx + cw - 10 - dmW, y: footY, w: dmW, h: 26, action: () => { sfx('click'); MochiCoreBridge.markNudgeRead(n.id); } };
      touchHotspots.push(qrB, dmB);
      const qh = hoveredHotspotId === qrB.id, dh = hoveredHotspotId === dmB.id;
      drawPixelCardBox(qrB.x, qrB.y, qrB.w, qrB.h, qh ? '#4f46e5' : '#e0e7ff', '#2b221a', null, 'rgba(0,0,0,0.12)', 2);
      ctx.fillStyle = qh ? '#ffffff' : '#312e81'; ctx.font = `900 13px ${SANS}`; ctx.fillText('💬', qrB.x + 9, qrB.y + 18);
      drawPixelCardBox(dmB.x, dmB.y, dmB.w, dmB.h, dh ? '#0f172a' : '#f1f5f9', '#2b221a', null, 'rgba(0,0,0,0.12)', 2);
      ctx.fillStyle = dh ? '#ffffff' : '#475569'; ctx.font = `900 12px ${SANS}`; ctx.fillText('✓', dmB.x + 10, dmB.y + 17);
    }
  });

  if (totalPages > 1) {
    const py = fy + fh - 34, px0 = fx + fw - 134;
    const prevB = { id: 'nl_prev', x: px0, y: py, w: 34, h: 26, action: () => { sfx('click'); nudgeLogPage = (nudgeLogPage - 1 + totalPages) % totalPages; lcdDirty = true; } };
    const nextB = { id: 'nl_next', x: px0 + 88, y: py, w: 34, h: 26, action: () => { sfx('click'); nudgeLogPage = (nudgeLogPage + 1) % totalPages; lcdDirty = true; } };
    touchHotspots.push(prevB, nextB);
    [prevB, nextB].forEach((b, i) => {
      const hov = hoveredHotspotId === b.id;
      drawPixelCardBox(b.x, b.y, b.w, b.h, hov ? '#ffffff' : '#efe6d1', '#2b221a', null, 'rgba(0,0,0,0.14)', 2);
      ctx.fillStyle = '#2b221a'; ctx.font = `900 12px ${SANS}`; ctx.fillText(i === 0 ? '◀' : '▶', b.x + 11, b.y + 18);
    });
    ctx.fillStyle = '#475569'; ctx.font = `900 12px monospace`;
    const pgStr = `${nudgeLogPage + 1}/${totalPages}`;
    ctx.fillText(pgStr, px0 + 44, py + 17);
  }
}

window.MochiModules && window.MochiModules.markLoaded('02-chat-tasks.js');
