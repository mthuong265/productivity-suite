#!/usr/bin/env python3
# @ps.title Personal KPI Task Board
# @ps.keyword task
# @ps.mode webview
# @ps.icon clipboard-check
# @ps.description Single-user monthly KPI task board (CUR/NCR/OTD + iPMS Score A1-6) sharing Core v2 SQLite DB (core.db) with Core App & Mochi
# @ps.ai_hint Manage single user's personal KPI task board (auto-computes CUR/NCR/OTD via Fibonacci & iPMS Score A1-6, shares SQLite core.db v2 with Core App & Mochi, syncs Google Sheet). Commands via `query`:
# @ps.ai_hint - add {"task":"...","code":"<BEST_CODE>","start_date":"DD/MM/YYYY","end_date":"DD/MM/YYYY","est":8,"act":8,"nc_cost":"-","project":"...","project_id":"...","stage":-1|0|1|2|3,"missed_req_notes":["..."]} — Optional Core v2 fields: `project`/`project_id` (default proj_general), `stage` (-1=backlog, 0=research, 1=in_progress, 2=finalize, 3=released; default 3 if act>0 else 1), `missed_req_notes` ([...]). ALWAYS pick the best matching code from: DSC-BA (business/task requirements, market/competitor analysis, content audit); DSC-US (user research, surveys, interviews, usability testing); DSC-IR (discovery internal review/brainstorm); DSC-SR (discovery stakeholder/SME/PO review & fixes); DEF-PR (BRD/PRD/URD, user stories, use cases, flows, lofi wireframes); DEF-IR (definition internal review/rework); DEF-CO (cross-team coordination with Dev/PM/PO/BA/Marketing, feasibility/scope); DEF-SR (definition stakeholder review/approval); DGN-RF (UI/UX design, mockup, hifi wireframe, prototype, spec, Figma library/assets, skin/layout); DGN-IR (design internal review, workshop, debate, brainstorm); DGN-CO (Dev/QC handoff, annotations, UAT support, SME design fixes); DPL-PC (release/launch coordination, app stores, release notes, user guide); DPL-CL (closing, archiving, handover). Default dates=today DD/MM/YYYY, nc_cost="-".
# @ps.ai_hint - TITLE ONTOLOGY (expand short user input into formal BA title `[<Feature>] <Action>`): Features: `YIR` (Year in Review), `Voice Assistant` (Trợ lý giọng nói FPT Play), `Voice Search`, `Live-comment`, `Loyalty`, `Notification`, `Internal`. Expansion templates: (1) `upd doc` for FE/BE/QC/UI -> `[<Feature>] Cập nhật document, bổ sung thông tin/chi tiết cho <team/FE/BE/QC>` (code DEF-PR or DGN-CO if dev notes/handoff) or `Cập nhật document bổ sung UI sau khi thống nhất final UI` (DEF-PR); (2) `handoff`/`dev notes` -> `[<Feature>] Handoff cho các bên liên quan như Dev / QC: dev notes và giải đáp thắc mắc trong quá trình implement` (DGN-CO); (3) `verify`/`test case`/`confirm QC` -> `[<Feature>] Verify, kiểm tra actual và expected theo test case QC cần confirm` (DGN-CO); (4) `designer`/sửa UI -> `[<Feature>] Làm việc với designer điều chỉnh, bổ sung giao diện, đảm bảo đúng requirement input` (DGN-CO); (5) `meeting`/`align`/thống nhất concept -> `[<Feature>] Meeting với các bên liên quan để thống nhất concept, ghi nhận thông tin, bổ sung flow và concept cho <Feature>` (DSC-IR/DEF-CO); (6) `trao đổi` với team/đối tác (e.g. HiFPT) -> `[<Feature>] Trao đổi với <team> xác định <mục tiêu/phương thức tích hợp/hướng hợp tác>` (DEF-CO); (7) `tracking`/`intent` -> `[<Feature>] Define tracking log cho tính năng` (DEF-PR); (8) `kick-off` -> `[<Feature>] Kick-off dự án` (DSC-IR); (9) `internal`/tiến độ -> `[Internal] Cập nhật tiến độ các task đang handle` (DEF-IR).
# @ps.ai_hint - IDLE/NO-TASK DAY AUTO-SUGGESTION (when user says "hôm nay tôi không làm gì", "chưa làm gì", "log hộ hôm nay"): ALWAYS call `list` for the current month FIRST to find active `[<Feature>]` tags, each feature's latest logged task & `code`, and tasks/hours already logged today. STRICT RULES: (1) DAILY CAP (MAX 2 TASKS & MAX 8H/DAY): Log AT MOST 2 tasks per day TOTAL (including tasks already logged on that date; if 1 task already exists today, add at most 1 more; if >= 2 exist, do not add more). Total `est` <= 8h and total `act` <= 8h across ALL tasks on the same date. Split remaining hours across 1-2 most relevant active features (e.g., 4h+4h=8h or 5h+3h=8h), and set `act` realistically (e.g., `act` = `est` or `est - 1`, NEVER leave `act: 0` unless explicitly 0h). (2) BA ROLE & LIFECYCLE STAGE: Act strictly as a BA (never log pure Designer tasks like "Thiết kế UI/UX, mockup, prototype" — instead use BA phrasing like "Làm việc với designer điều chỉnh, bổ sung giao diện..." or "Cập nhật document..."). Match each feature's CURRENT lifecycle stage (`DSC -> DEF -> DGN-RF/IR -> DGN-CO -> DPL`) — NEVER jump ahead to `DGN-CO` (handoff/implement/QC verify) or `DPL` if latest logs are still in `DSC`/`DEF`/`DGN-RF`. (3) NO RAW PLACEHOLDERS: Never write literal `"thông tin/chi tiết cho FE/BE/QC"` — pick concrete wording matching the feature context. Format all titles with TITLE ONTOLOGY above.
# @ps.ai_hint - state [YYYY-MM] | list [YYYY-MM] | kpi [YYYY-MM] | codes | update {"id":"...","row":1,"month":"YYYY-MM","task":"...","code":"...","est":8,"act":9,"nc_cost":1,"project":"...","stage":-1|0|1|2|3,"missed_req_notes":["..."]} | delete {"id":"...","row":1,"month":"YYYY-MM"}
# @ps.ai_hint - projects | upsert_project {"id":"...","name":"...","project_type":"finite|ongoing","status":"active|parked|closed_completed|closed_dropped","review_at":"...","month":"YYYY-MM"} | set_stage {"id":"...","stage":-1..3,"act":6,"missed_req_notes":["..."],"month":"YYYY-MM"} | convert_missed_req {"req_id":"...","est":4,"title":"...","code":"...","month":"YYYY-MM"} | wont_do_missed_req {"req_id":"...","month":"YYYY-MM"}
# @ps.ai_hint - set_capacity <hours> [YYYY-MM] | set_reviewed <score|auto> [YYYY-MM] | sync [YYYY-MM] | pull [YYYY-MM] | push [YYYY-MM] | dedup [YYYY-MM] | export_csv [YYYY-MM] | export_tsv [YYYY-MM]

import csv
import datetime as dt
import getpass
import json
import math
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "task-board"
CORE_DB_PATH = Path.home() / ".local" / "share" / "productivity-suite" / "core.db"
CONFIG_PATH = DATA_DIR / "config.json"
CODES_PATH = DATA_DIR / "standard_codes.json"
META_PATH = DATA_DIR / "monthly_meta.json"

STAGE_NAMES = {-1: "backlog", 0: "research", 1: "in_progress", 2: "finalize", 3: "released"}

DEFAULT_CONFIG = {
    "username": "thuongbm",
    "full_name": "Bùi Mạnh Thường",
    "emp_id": "00334508",
    "title": "Designer",
    "default_capacity": 160.0,
    "date_format": "%d/%m/%Y",
    "index_mode": "continuous",
    "export_dir": str(Path.home() / "Documents" / "TaskBoards"),
    "include_header_in_tsv": False,
    "gsheet_webapp_url": "",
    "gsheet_token": "",
    "auto_sync_gsheet": True,
    "gsheet_timeout_sec": 15,
    "sync_debounce_sec": 1.5,
    "weights": {"cur": 20.0, "ncr": 20.0, "otd": 60.0},
    "cur_map": [
        {"target": 0.60, "score": 8.0},
        {"target": 0.72, "score": 13.0},
        {"target": 0.80, "score": 16.0},
        {"target": 0.85, "score": 18.0},
        {"target": 0.88, "score": 19.0},
        {"target": 0.90, "score": 20.0},
    ],
    "ncr_map": [
        {"target": 0.86, "score": 8.0},
        {"target": 0.91, "score": 13.0},
        {"target": 0.94, "score": 16.0},
        {"target": 0.96, "score": 18.0},
        {"target": 0.97, "score": 19.0},
        {"target": 0.98, "score": 20.0},
    ],
    "otd_map": [
        {"target": 0.65, "score": 41.0},
        {"target": 0.77, "score": 49.0},
        {"target": 0.85, "score": 54.0},
        {"target": 0.90, "score": 57.0},
        {"target": 0.93, "score": 59.0},
        {"target": 0.95, "score": 60.0},
    ],
    "ipms_scale": [
        {"score": 0.0, "factor": "K = 0", "xmin": 0.0, "xmax": 0.0, "ymin": 0.0, "ymax": 0.0},
        {"score": 6.5, "factor": "K = 0.6 (E | A6)", "xmin": 6.5, "xmax": 7.8, "ymin": 7.0, "ymax": 7.5},
        {"score": 7.8, "factor": "K = 0.8 (D | A5)", "xmin": 7.8, "xmax": 8.6, "ymin": 7.5, "ymax": 8.0},
        {"score": 8.6, "factor": "K = 1 (C | A4)", "xmin": 8.6, "xmax": 9.1, "ymin": 8.0, "ymax": 9.0},
        {"score": 9.1, "factor": "K = 1.1 (B | A3)", "xmin": 9.1, "xmax": 9.4, "ymin": 9.0, "ymax": 9.4},
        {"score": 9.4, "factor": "K = 1.2 (B+ | A2)", "xmin": 9.4, "xmax": 9.6, "ymin": 9.4, "ymax": 9.7},
        {"score": 9.6, "factor": "K = 1.3 (A | A1)", "xmin": 9.6, "xmax": 9.7, "ymin": 9.7, "ymax": 10.0},
        {"score": 9.7, "factor": "K = 1.4 (A+ | A*)", "xmin": 9.7, "xmax": 10.0, "ymin": 10.0, "ymax": 10.0},
    ],
}

DEFAULT_CODES = [
    {"phase": "DSC", "code": "DSC-BA", "name": "Business Analysis & Content Audit", "keywords": ["business", "audit", "nghiệp vụ", "thị trường", "đối thủ"]},
    {"phase": "DSC", "code": "DSC-US", "name": "User Research & Interviews", "keywords": ["research", "survey", "interview", "usability", "khảo sát", "phỏng vấn"]},
    {"phase": "DSC", "code": "DSC-IR", "name": "Discovery Internal Review", "keywords": ["discovery review"]},
    {"phase": "DSC", "code": "DSC-SR", "name": "Discovery Stakeholder Review", "keywords": ["findings", "sme discovery"]},
    {"phase": "DEF", "code": "DEF-PR", "name": "Product Requirements & Flows", "keywords": ["prd", "brd", "urd", "requirement", "user story", "flow", "wireframe"]},
    {"phase": "DEF", "code": "DEF-IR", "name": "Definition Internal Review", "keywords": ["def review", "rework prd"]},
    {"phase": "DEF", "code": "DEF-CO", "name": "Cross-team Coordination", "keywords": ["support ba", "pm", "po", "cross-team", "align", "feasibility", "scope"]},
    {"phase": "DEF", "code": "DEF-SR", "name": "Definition Stakeholder Review", "keywords": ["approval", "stakeholder def"]},
    {"phase": "DGN", "code": "DGN-RF", "name": "Solution Refinement (UI/Prototype/Spec)", "keywords": ["ui", "ux", "mockup", "prototype", "figma", "design", "layout", "spec", "skin", "popup", "block"]},
    {"phase": "DGN", "code": "DGN-IR", "name": "Design Internal Review & Workshop", "keywords": ["workshop", "internal review", "debate", "brainstorm", "review design"]},
    {"phase": "DGN", "code": "DGN-CO", "name": "Dev/QC Handoff & UAT", "keywords": ["handoff", "dev", "qc", "qa", "uat", "annotation", "implement"]},
    {"phase": "DPL", "code": "DPL-PC", "name": "Production Coordination & Release", "keywords": ["release", "app store", "launch", "phát hành", "hướng dẫn", "checklist"]},
    {"phase": "DPL", "code": "DPL-CL", "name": "Closing & Archiving", "keywords": ["archive", "closing", "bàn giao", "lưu trữ"]},
]


# -------------------- Storage & Config --------------------

def ensure_store():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not CONFIG_PATH.exists():
        cfg = dict(DEFAULT_CONFIG)
        cfg["username"] = cfg["username"] or getpass.getuser() or "thuongbm"
        CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    if not CODES_PATH.exists():
        CODES_PATH.write_text(json.dumps(DEFAULT_CODES, ensure_ascii=False, indent=2), encoding="utf-8")
    if not META_PATH.exists():
        META_PATH.write_text(json.dumps({}, ensure_ascii=False, indent=2), encoding="utf-8")


def load_config():
    ensure_store()
    try:
        saved = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        cfg = dict(DEFAULT_CONFIG)
        cfg.update(saved)
        return cfg
    except Exception:
        return dict(DEFAULT_CONFIG)


def save_config(cfg):
    ensure_store()
    CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")


def load_codes():
    ensure_store()
    try:
        return json.loads(CODES_PATH.read_text(encoding="utf-8"))
    except Exception:
        return list(DEFAULT_CODES)


def load_all_meta():
    ensure_store()
    try:
        data = json.loads(META_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_all_meta(meta):
    ensure_store()
    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")


def get_month_meta(month_key, cfg):
    all_meta = load_all_meta()
    m = dict(all_meta.get(month_key, {}))
    m.setdefault("capacity", float(cfg.get("default_capacity", 160.0)))
    m.setdefault("reviewed_override", None)
    m.setdefault("dirty", False)
    return m


def set_month_meta(month_key, **updates):
    all_meta = load_all_meta()
    cur = dict(all_meta.get(month_key, {}))
    cur.update(updates)
    all_meta[month_key] = cur
    save_all_meta(all_meta)
    return cur


# -------------------- Shared SQLite Core DB (v2) --------------------

def get_db():
    CORE_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(CORE_DB_PATH), timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def ensure_core_schema(conn):
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            parent_project_id TEXT,
            name TEXT NOT NULL,
            project_type TEXT NOT NULL DEFAULT 'finite',
            status TEXT NOT NULL DEFAULT 'active',
            status_entered_at TEXT,
            last_activity_at TEXT,
            review_at TEXT,
            closed_at TEXT,
            reopen_count INTEGER NOT NULL DEFAULT 0,
            last_nudged_at TEXT,
            snooze_until TEXT,
            created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL DEFAULT 'proj_general',
            parent_missed_req_id TEXT,
            title TEXT NOT NULL,
            duration_tier TEXT NOT NULL DEFAULT 'fast_track',
            entry_mode TEXT NOT NULL DEFAULT 'live',
            stage INTEGER NOT NULL DEFAULT 1,
            est_hours REAL DEFAULT NULL,
            act_hours REAL DEFAULT NULL,
            stage_entered_at TEXT,
            started_at TEXT,
            released_at TEXT,
            release_outcome TEXT,
            last_nudged_at TEXT,
            snooze_until TEXT,
            created_at TEXT,
            kpi_code TEXT NOT NULL DEFAULT 'DGN-RF',
            nc_cost REAL NOT NULL DEFAULT 0.0,
            start_date TEXT,
            end_date TEXT,
            month_key TEXT,
            updated_at TEXT,
            FOREIGN KEY (project_id) REFERENCES projects(id)
        );
        CREATE TABLE IF NOT EXISTS missed_reqs (
            id TEXT PRIMARY KEY,
            source_task_id TEXT NOT NULL,
            project_id TEXT NOT NULL,
            note TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'open',
            followup_task_id TEXT,
            last_nudged_at TEXT,
            snooze_until TEXT,
            created_at TEXT,
            resolved_at TEXT,
            FOREIGN KEY (source_task_id) REFERENCES tasks(id) ON DELETE CASCADE,
            FOREIGN KEY (project_id) REFERENCES projects(id)
        );
        CREATE TABLE IF NOT EXISTS stage_history (
            id TEXT PRIMARY KEY,
            entity_type TEXT NOT NULL,
            entity_id TEXT NOT NULL,
            from_state TEXT,
            to_state TEXT NOT NULL,
            changed_at TEXT NOT NULL
        );
    """)
    uv = conn.execute("PRAGMA user_version;").fetchone()[0]
    if int(uv or 0) < 2:
        cols = {r[1] for r in conn.execute("PRAGMA table_info(tasks);").fetchall()}
        alters = [
            ("kpi_code", "TEXT NOT NULL DEFAULT 'DGN-RF'"),
            ("nc_cost", "REAL NOT NULL DEFAULT 0.0"),
            ("start_date", "TEXT"),
            ("end_date", "TEXT"),
            ("month_key", "TEXT"),
            ("updated_at", "TEXT"),
        ]
        for cname, cdef in alters:
            if cname not in cols:
                conn.execute(f"ALTER TABLE tasks ADD COLUMN {cname} {cdef};")
        conn.execute("UPDATE stage_history SET from_state = 'finalize' WHERE from_state = 'upd_doc';")
        conn.execute("UPDATE stage_history SET to_state = 'finalize' WHERE to_state = 'upd_doc';")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key);")
        conn.execute("PRAGMA user_version = 2;")
    else:
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key);")
    conn.execute("""
        INSERT OR IGNORE INTO projects (
            id, parent_project_id, name, project_type, status,
            status_entered_at, last_activity_at, created_at
        ) VALUES (
            'proj_general', NULL, 'Vận hành chung', 'ongoing', 'active',
            datetime('now', 'localtime'), datetime('now', 'localtime'), datetime('now', 'localtime')
        );
    """)
    conn.commit()


def migrate_legacy_json_if_needed(conn, cfg):
    ensure_store()
    legacy_files = sorted(
        p for p in DATA_DIR.iterdir()
        if p.is_file() and re.match(r"^\d{4}-\d{2}\.json$", p.name)
    )
    if not legacy_files:
        return
    migrated_files = []
    with conn:
        for file_path in legacy_files:
            try:
                raw = json.loads(file_path.read_text(encoding="utf-8"))
            except Exception:
                continue
            if not isinstance(raw, list):
                continue
            month_key = file_path.stem
            for t in raw:
                if not isinstance(t, dict):
                    continue
                start_d = parse_date(t.get("start_date"))
                end_d = parse_date(t.get("end_date"), fallback=start_d)
                if end_d < start_d:
                    end_d = start_d
                task_id = str(t.get("id") or uuid.uuid4().hex[:8]).strip()
                title = sanitize_cell(t.get("task") or t.get("title") or "")
                if not title:
                    continue
                est_hours = parse_float(t.get("est"))
                act_hours = parse_float(t.get("act"))
                duration_tier = "fast_track" if 0 < est_hours <= 21 else "standard"
                kpi_code = sanitize_cell(t.get("code") or "DGN-RF") or "DGN-RF"
                nc_cost = parse_float(t.get("nc_cost"), 0.0)
                started_at = f"{start_d.isoformat()}T08:30:00"
                released_at = f"{end_d.isoformat()}T17:30:00"
                updated_at = str(t.get("updated_at") or released_at)
                conn.execute(
                    """INSERT OR IGNORE INTO tasks (
                           id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                           stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                           release_outcome, last_nudged_at, snooze_until, created_at,
                           kpi_code, nc_cost, start_date, end_date, month_key, updated_at
                       ) VALUES (
                           ?, 'proj_general', NULL, ?, ?, 'retroactive',
                           3, ?, ?, ?, ?, ?,
                           'clean', NULL, NULL, ?,
                           ?, ?, ?, ?, ?, ?
                       );""",
                    (
                        task_id, title, duration_tier,
                        est_hours, act_hours, released_at, started_at, released_at,
                        started_at,
                        kpi_code, nc_cost, start_d.isoformat(), end_d.isoformat(), month_key, updated_at,
                    ),
                )
            migrated_files.append(file_path)
    if migrated_files:
        backup_dir = DATA_DIR / "backup_json"
        backup_dir.mkdir(parents=True, exist_ok=True)
        for fp in migrated_files:
            dest = backup_dir / fp.name
            if dest.exists():
                dest = backup_dir / f"{fp.stem}_{int(time.time())}.json"
            shutil.move(str(fp), str(dest))


def _record_stage_history(conn, entity_type, entity_id, from_state, to_state, now_iso):
    conn.execute(
        """INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at)
           VALUES (?, ?, ?, ?, ?, ?);""",
        (uuid.uuid4().hex[:10], entity_type, entity_id, from_state, to_state, now_iso),
    )


def _auto_reopen_project_if_needed(conn, project_id, now_iso):
    prow = conn.execute("SELECT * FROM projects WHERE id = ?;", (project_id,)).fetchone()
    if not prow:
        return
    old_status = prow["status"]
    if old_status in ("parked", "closed_completed", "closed_dropped") or str(old_status).startswith("closed"):
        is_closed = str(old_status).startswith("closed")
        conn.execute(
            """UPDATE projects
               SET status = 'active',
                   status_entered_at = ?,
                   last_activity_at = ?,
                   reopen_count = reopen_count + ?,
                   closed_at = CASE WHEN ? THEN NULL ELSE closed_at END
               WHERE id = ?;""",
            (now_iso, now_iso, 1 if is_closed else 0, 1 if is_closed else 0, project_id),
        )
        _record_stage_history(conn, "project", project_id, old_status, "active", now_iso)
    elif old_status == "active":
        conn.execute("UPDATE projects SET last_activity_at = ? WHERE id = ?;", (now_iso, project_id))


def _touch_project_for_retroactive(conn, project_id, end_date_iso):
    prow = conn.execute("SELECT status, last_activity_at FROM projects WHERE id = ?;", (project_id,)).fetchone()
    if not prow or prow["status"] != "active":
        return
    cur_la = prow["last_activity_at"] or ""
    target_la = f"{end_date_iso}T17:30:00" if len(end_date_iso) == 10 else end_date_iso
    if target_la > cur_la:
        conn.execute("UPDATE projects SET last_activity_at = ? WHERE id = ?;", (target_la, project_id))


def _resolve_project_id(conn, data, now_iso):
    pid = sanitize_cell(data.get("project_id") or "")
    if pid:
        row = conn.execute("SELECT id FROM projects WHERE id = ?;", (pid,)).fetchone()
        if row:
            return row["id"]
    pname = sanitize_cell(data.get("project") or data.get("project_name") or "")
    if pname:
        row = conn.execute("SELECT id FROM projects WHERE LOWER(name) = LOWER(?);", (pname,)).fetchone()
        if row:
            return row["id"]
        new_pid = f"proj_{uuid.uuid4().hex[:8]}"
        ptype = sanitize_cell(data.get("project_type") or "finite") or "finite"
        conn.execute(
            """INSERT INTO projects (
                   id, parent_project_id, name, project_type, status,
                   status_entered_at, last_activity_at, created_at
               ) VALUES (?, NULL, ?, ?, 'active', ?, ?, ?);""",
            (new_pid, pname, ptype, now_iso, now_iso, now_iso),
        )
        _record_stage_history(conn, "project", new_pid, None, "active", now_iso)
        return new_pid
    return "proj_general"


def _mark_daily_checkin_if_today(conn, start_d, end_d):
    today = dt.date.today()
    if start_d != today and end_d != today:
        return
    try:
        has_tbl = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='daily_checkins';"
        ).fetchone()
        if has_tbl:
            dkey = today.isoformat()
            cur = conn.execute(
                "UPDATE daily_checkins SET user_reported_today = 1 WHERE date_key = ?;",
                (dkey,),
            )
            if cur.rowcount == 0:
                conn.execute(
                    "INSERT OR IGNORE INTO daily_checkins (date_key, user_reported_today) VALUES (?, 1);",
                    (dkey,),
                )
    except Exception:
        pass


def row_to_task_dict(row, cfg):
    st = int(row["stage"] if row["stage"] is not None else 3)
    sd = parse_date(row["start_date"])
    ed = parse_date(row["end_date"] or row["start_date"], fallback=sd)
    est_h = parse_optional_float(row["est_hours"])
    act_h = parse_optional_float(row["act_hours"])
    return {
        # Legacy keys (exact backward compatibility)
        "id": row["id"],
        "username": sanitize_cell(cfg["username"]),
        "task": row["title"],
        "code": row["kpi_code"] or "DGN-RF",
        "start_date": fmt_date(sd, cfg),
        "end_date": fmt_date(ed, cfg),
        "est": est_h,
        "act": act_h,
        "est_missing": est_h is None,
        "act_missing": act_h is None,
        "nc_cost": format_num(row["nc_cost"]),
        "updated_at": row["updated_at"] or "",
        # Core v2 keys
        "project_id": row["project_id"] or "proj_general",
        "project_name": row["project_name"] or "Vận hành chung",
        "stage": st,
        "stage_name": STAGE_NAMES.get(st, "released"),
        "duration_tier": row["duration_tier"] or "fast_track",
        "entry_mode": row["entry_mode"] or ("retroactive" if st == 3 else "live"),
        "is_backlog": (st == -1),
        "release_outcome": row["release_outcome"],
        "missed_reqs_open_count": int(row["missed_reqs_open_count"] or 0),
        "is_kpi_counted": (st != -1 and (st == 3 or (act_h is not None and act_h > 0))),
    }


def _open_ready_db(cfg=None):
    if cfg is None:
        cfg = load_config()
    conn = get_db()
    ensure_core_schema(conn)
    migrate_legacy_json_if_needed(conn, cfg)
    return conn


def load_tasks(month_key, cfg=None):
    if cfg is None:
        cfg = load_config()
    conn = _open_ready_db(cfg)
    try:
        rows = conn.execute(
            """SELECT t.*,
                      COALESCE(p.name, 'Vận hành chung') AS project_name,
                      (SELECT COUNT(*) FROM missed_reqs m WHERE m.source_task_id = t.id AND m.status = 'open') AS missed_reqs_open_count
               FROM tasks t
               LEFT JOIN projects p ON p.id = t.project_id
               WHERE t.month_key = ? AND t.stage != -1
               ORDER BY t.start_date ASC, t.created_at ASC, t.id ASC;""",
            (month_key,),
        ).fetchall()
        return [row_to_task_dict(r, cfg) for r in rows]
    finally:
        conn.close()


def load_projects_payload(conn):
    rows = conn.execute(
        """SELECT p.*,
                  (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.stage >= 0 AND t.stage < 3) AS open_tasks_count,
                  (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.stage = -1) AS backlog_tasks_count,
                  (SELECT COUNT(*) FROM missed_reqs m WHERE m.project_id = p.id AND m.status = 'open') AS open_missed_reqs_count
           FROM projects p
           ORDER BY COALESCE(p.last_activity_at, p.created_at) DESC, p.id ASC;"""
    ).fetchall()
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "project_type": r["project_type"] or "finite",
            "status": r["status"] or "active",
            "reopen_count": int(r["reopen_count"] or 0),
            "last_activity_at": r["last_activity_at"] or "",
            "review_at": r["review_at"],
            "closed_at": r["closed_at"],
            "open_tasks_count": int(r["open_tasks_count"] or 0),
            "backlog_tasks_count": int(r["backlog_tasks_count"] or 0),
            "open_missed_reqs_count": int(r["open_missed_reqs_count"] or 0),
        }
        for r in rows
    ]


def load_open_live_tasks(conn, cfg):
    rows = conn.execute(
        """SELECT t.*,
                  COALESCE(p.name, 'Vận hành chung') AS project_name,
                  (SELECT COUNT(*) FROM missed_reqs m WHERE m.source_task_id = t.id AND m.status = 'open') AS missed_reqs_open_count
           FROM tasks t
           LEFT JOIN projects p ON p.id = t.project_id
           WHERE t.stage >= 0 AND t.stage < 3
           ORDER BY COALESCE(t.stage_entered_at, t.created_at) ASC, t.id ASC;"""
    ).fetchall()
    return [row_to_task_dict(r, cfg) for r in rows]


def load_backlog_tasks(conn, cfg, project_id=None):
    if project_id:
        rows = conn.execute(
            """SELECT t.*,
                      COALESCE(p.name, 'Vận hành chung') AS project_name,
                      (SELECT COUNT(*) FROM missed_reqs m WHERE m.source_task_id = t.id AND m.status = 'open') AS missed_reqs_open_count
               FROM tasks t
               LEFT JOIN projects p ON p.id = t.project_id
               WHERE t.stage = -1 AND t.project_id = ?
               ORDER BY COALESCE(t.stage_entered_at, t.created_at) DESC, t.id DESC;""",
            (project_id,),
        ).fetchall()
    else:
        rows = conn.execute(
            """SELECT t.*,
                      COALESCE(p.name, 'Vận hành chung') AS project_name,
                      (SELECT COUNT(*) FROM missed_reqs m WHERE m.source_task_id = t.id AND m.status = 'open') AS missed_reqs_open_count
               FROM tasks t
               LEFT JOIN projects p ON p.id = t.project_id
               WHERE t.stage = -1
               ORDER BY COALESCE(t.stage_entered_at, t.created_at) DESC, t.id DESC;"""
        ).fetchall()
    return [row_to_task_dict(r, cfg) for r in rows]


def load_open_missed_reqs(conn):
    rows = conn.execute(
        """SELECT m.*,
                  COALESCE(t.title, '') AS source_task_title,
                  COALESCE(p.name, 'Vận hành chung') AS project_name
           FROM missed_reqs m
           LEFT JOIN tasks t ON t.id = m.source_task_id
           LEFT JOIN projects p ON p.id = m.project_id
           WHERE m.status = 'open'
           ORDER BY m.created_at ASC, m.id ASC;"""
    ).fetchall()
    return [
        {
            "id": r["id"],
            "source_task_id": r["source_task_id"],
            "source_task_title": r["source_task_title"],
            "project_id": r["project_id"],
            "project_name": r["project_name"],
            "note": r["note"],
            "status": r["status"],
            "created_at": r["created_at"] or "",
        }
        for r in rows
    ]


def filter_kpi_tasks(tasks):
    return [t for t in tasks if int(t.get("stage", 3)) != -1 and (int(t.get("stage", 3)) == 3 or parse_float(t.get("act")) > 0)]


# -------------------- Helpers --------------------

def parse_date(raw, fallback=None):
    today = fallback or dt.date.today()
    if raw is None:
        return today
    s = str(raw).strip().lower()
    if not s or s in ("today", "hôm nay", "hom nay", "now"):
        return today
    if s in ("yesterday", "hôm qua", "hom qua"):
        return today - dt.timedelta(days=1)
    if s in ("tomorrow", "ngày mai", "ngay mai"):
        return today + dt.timedelta(days=1)
    for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d", "%Y/%m/%d", "%d/%m/%y"):
        try:
            return dt.datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    m = re.match(r"^(\d{1,2})[/-](\d{1,2})$", s)
    if m:
        try:
            return dt.date(today.year, int(m.group(2)), int(m.group(1)))
        except ValueError:
            return today
    return today


def fmt_date(d, cfg):
    return d.strftime(cfg.get("date_format") or "%d/%m/%Y")


def month_key_from_date(d):
    return d.strftime("%Y-%m")


def shift_month(month_key, delta):
    y, m = map(int, month_key.split("-"))
    total = y * 12 + (m - 1) + delta
    ny, nm = divmod(total, 12)
    return f"{ny:04d}-{nm + 1:02d}"


def parse_optional_float(val):
    if val is None:
        return None
    s = str(val).strip()
    if not s or s == "-":
        return None
    try:
        return float(s)
    except ValueError:
        return None


def parse_float(val, default=0.0):
    if val is None:
        return default
    s = str(val).strip()
    if not s or s == "-":
        return default
    try:
        return float(s)
    except ValueError:
        return default


def format_num(val):
    if val is None:
        return "-"
    s = str(val).strip()
    if not s or s in ("-", "0", "0.0"):
        return "-"
    try:
        f = float(s)
        if f == 0:
            return "-"
        return str(int(f)) if f.is_integer() else f"{f:.2f}".rstrip("0").rstrip(".")
    except ValueError:
        return s


def fmt_hours(f):
    if f is None or str(f).strip() in ("", "-"):
        return ""
    val = float(f)
    return str(int(val)) if val.is_integer() else f"{val:.2f}".rstrip("0").rstrip(".")


def sanitize_cell(s):
    return str(s if s is not None else "").replace("\t", " ").replace("\r", " ").replace("\n", " ").strip()


def infer_code(task_text, provided_code, codes):
    valid = {c["code"].upper(): c["code"] for c in codes}
    if provided_code:
        cand = str(provided_code).strip().upper()
        if cand in valid:
            return valid[cand]
    low = (task_text or "").lower()
    best_code, best_score = "DGN-RF", 0
    for c in codes:
        score = sum(1 for kw in c.get("keywords", []) if kw.lower() in low)
        if score > best_score:
            best_score = score
            best_code = c["code"]
    return best_code


# -------------------- KPI & iPMS Engine (Exact Excel Match) --------------------

def round_half_up(val, digits=0):
    factor = 10 ** digits
    return math.floor(val * factor + 0.5 + 1e-12) / factor


def round_down(val, digits=1):
    factor = 10 ** digits
    return math.floor(val * factor + 1e-9) / factor


def lookup_fib_score(rate, mapping):
    sorted_map = sorted(mapping, key=lambda r: float(r["target"]))
    score, matched, next_tier = 0.0, None, None
    for tier in sorted_map:
        if rate + 1e-12 >= float(tier["target"]):
            score = float(tier["score"])
            matched = tier
        else:
            next_tier = tier
            break
    return score, matched, next_tier


def lookup_grade_tier(reviewed_score, scale):
    sorted_scale = sorted(scale, key=lambda r: float(r["score"]))
    matched = sorted_scale[0]
    for tier in sorted_scale:
        if reviewed_score + 1e-12 >= float(tier["score"]):
            matched = tier
        else:
            break
    return matched


def compute_kpi(tasks, month_key, cfg):
    kpi_tasks = filter_kpi_tasks(tasks)
    meta = get_month_meta(month_key, cfg)
    capacity = float(meta["capacity"])
    total_est = sum(parse_float(t.get("est")) for t in kpi_tasks)
    total_act = sum(parse_float(t.get("act")) for t in kpi_tasks)
    total_nc = sum(parse_float(t.get("nc_cost")) for t in kpi_tasks)

    cur_result = (total_act / capacity) if capacity > 0 else 0.0
    ncr_result = (total_nc / total_est) if total_est > 0 else 0.0
    compliance_rate = 1.0 - ncr_result
    otd_result = (total_act / total_est) if total_est > 0 else 0.0

    cur_score, _, cur_next = lookup_fib_score(cur_result, cfg["cur_map"])
    ncr_score, _, ncr_next = lookup_fib_score(compliance_rate, cfg["ncr_map"])
    otd_score, _, otd_next = lookup_fib_score(otd_result, cfg["otd_map"])

    weights = cfg.get("weights", {"cur": 20.0, "ncr": 20.0, "otd": 60.0})
    cur_w = float(weights.get("cur", 20.0))
    ncr_w = float(weights.get("ncr", 20.0))
    otd_w = float(weights.get("otd", 60.0))
    max_score = cur_w + ncr_w + otd_w

    personal_score = cur_score + ncr_score + otd_score
    index_val = (personal_score / max_score) if max_score > 0 else 0.0
    final_score = round_half_up(index_val, 3) * 10.0

    reviewed_override = meta.get("reviewed_override")
    has_override = reviewed_override is not None and str(reviewed_override).strip() != ""
    reviewed_score = float(reviewed_override) if has_override else round_half_up(final_score, 1)

    grade_tier = lookup_grade_tier(reviewed_score, cfg["ipms_scale"])
    grade = grade_tier["factor"]
    basis_score = reviewed_score if has_override else final_score

    xmin, xmax = float(grade_tier["xmin"]), float(grade_tier["xmax"])
    ymin, ymax = float(grade_tier["ymin"]), float(grade_tier["ymax"])
    if xmax == xmin:
        score_a16 = 0.0
    else:
        raw_a16 = ymin + ((basis_score - xmin) / (xmax - xmin)) * (ymax - ymin)
        score_a16 = round_down(raw_a16, 1) if raw_a16 > 0 else 0.0

    if basis_score == 0 or score_a16 == 0:
        ipms_cur = ipms_ncr = ipms_otd = 0.0
    else:
        ratio = score_a16 / basis_score
        ipms_cur = ratio * (cur_score / (cur_w / 10.0)) if cur_w > 0 else 0.0
        ipms_ncr = ratio * (ncr_score / (ncr_w / 10.0)) if ncr_w > 0 else 0.0
        ipms_otd = ratio * (otd_score / (otd_w / 10.0)) if otd_w > 0 else 0.0

    return {
        "month": month_key,
        "capacity": capacity,
        "total_est": total_est,
        "total_act": total_act,
        "total_nc": total_nc,
        "cur": cur_result,
        "ncr": ncr_result,
        "compliance": compliance_rate,
        "otd": otd_result,
        "cur_score": cur_score,
        "ncr_score": ncr_score,
        "otd_score": otd_score,
        "cur_w": cur_w,
        "ncr_w": ncr_w,
        "otd_w": otd_w,
        "cur_next": cur_next,
        "ncr_next": ncr_next,
        "otd_next": otd_next,
        "personal_score": personal_score,
        "max_score": max_score,
        "index": index_val,
        "final_score": final_score,
        "reviewed_score": reviewed_score,
        "has_override": has_override,
        "grade": grade,
        "score_a16": score_a16,
        "ipms_cur": ipms_cur,
        "ipms_ncr": ipms_ncr,
        "ipms_otd": ipms_otd,
    }


def build_tsv(tasks, cfg, include_header=None):
    kpi_tasks = filter_kpi_tasks(tasks)
    username = sanitize_cell(cfg["username"])
    lines = []
    want_hdr = cfg.get("include_header_in_tsv") if include_header is None else bool(include_header)
    if want_hdr:
        lines.append("\t".join(["#", "Username", "Task", "Code", "Start date", "End date", "Est. total", "Act.", "NC-cost"]))
    for idx, t in enumerate(kpi_tasks):
        lines.append("\t".join([
            str(idx + 1),
            username,
            sanitize_cell(t.get("task")),
            sanitize_cell(t.get("code") or "DGN-RF"),
            sanitize_cell(t.get("start_date")),
            sanitize_cell(t.get("end_date")),
            fmt_hours(t.get("est")),
            fmt_hours(t.get("act")),
            format_num(t.get("nc_cost")),
        ]))
    return "\n".join(lines)



# -------------------- Google Sheets DB Sync (Non-blocking Debounced) --------------------

def gsheet_enabled(cfg):
    return bool((cfg.get("gsheet_webapp_url") or "").strip())


def gsheet_request(cfg, method="GET", params=None, body=None):
    url = (cfg.get("gsheet_webapp_url") or "").strip()
    if not url:
        raise ValueError("Chưa cấu hình gsheet_webapp_url.")
    token = (cfg.get("gsheet_token") or "").strip()
    timeout = max(15, int(cfg.get("gsheet_timeout_sec") or 15))

    if method.upper() == "GET":
        q = dict(params or {})
        if token:
            q["token"] = token
        req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(q)}", method="GET")
    else:
        payload = dict(body or {})
        if token:
            payload["token"] = token
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            url, data=data, headers={"Content-Type": "application/json; charset=utf-8"}, method="POST"
        )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            if not parsed.get("ok", False):
                raise ValueError(parsed.get("error") or "Google Sheet error")
            return parsed
    except urllib.error.URLError as e:
        raise ConnectionError(f"Không kết nối được Google Sheet: {e.reason}")


def push_month_to_gsheet(month_key, tasks, cfg):
    kpi_tasks = filter_kpi_tasks(tasks)
    kpi = compute_kpi(kpi_tasks, month_key, cfg)
    payload = {
        "action": "push_month",
        "month": month_key,
        "user": {
            "username": cfg["username"],
            "full_name": cfg.get("full_name", ""),
            "emp_id": cfg.get("emp_id", ""),
            "title": cfg.get("title", ""),
        },
        "tasks": kpi_tasks,
        "kpi": {
            "capacity": kpi["capacity"],
            "total_est": kpi["total_est"],
            "total_act": kpi["total_act"],
            "total_nc": kpi["total_nc"],
            "cur": round(kpi["cur"], 6),
            "cur_score": kpi["cur_score"],
            "ncr": round(kpi["ncr"], 6),
            "ncr_score": kpi["ncr_score"],
            "otd": round(kpi["otd"], 6),
            "otd_score": kpi["otd_score"],
            "personal_score": kpi["personal_score"],
            "final_score": round(kpi["final_score"], 2),
            "reviewed_score": round(kpi["reviewed_score"], 2),
            "grade": kpi["grade"],
            "score_a16": round(kpi["score_a16"], 1),
            "ipms_cur": round(kpi["ipms_cur"], 2),
            "ipms_ncr": round(kpi["ipms_ncr"], 2),
            "ipms_otd": round(kpi["ipms_otd"], 2),
        },
    }
    return gsheet_request(cfg, method="POST", body=payload)


def merge_remote_tasks_into_db(conn, month_key, remote_tasks, cfg):
    """Upsert/Merge tasks from Google Sheet into core.db without overwriting Core v2 metadata."""
    now_iso = dt.datetime.now().isoformat(timespec="seconds")
    with conn:
        for rt in (remote_tasks or []):
            if not isinstance(rt, dict):
                continue
            title = sanitize_cell(rt.get("task") or rt.get("title") or "")
            if not title:
                continue
            sd = parse_date(rt.get("start_date"))
            ed = parse_date(rt.get("end_date"), fallback=sd)
            if ed < sd:
                ed = sd
            start_iso = sd.isoformat()
            end_iso = ed.isoformat()
            code = sanitize_cell(rt.get("code") or "DGN-RF") or "DGN-RF"
            est = parse_float(rt.get("est"))
            act = parse_float(rt.get("act"))
            nc = parse_float(rt.get("nc_cost"), 0.0)
            upd = str(rt.get("updated_at") or now_iso)

            existing = None
            rid = sanitize_cell(rt.get("id") or "")
            if rid:
                existing = conn.execute("SELECT id FROM tasks WHERE id = ?;", (rid,)).fetchone()
            if not existing:
                existing = conn.execute(
                    "SELECT id FROM tasks WHERE title = ? AND start_date = ? AND month_key = ? LIMIT 1;",
                    (title, start_iso, month_key),
                ).fetchone()

            if existing:
                conn.execute(
                    """UPDATE tasks
                       SET title = ?, kpi_code = ?, start_date = ?, end_date = ?,
                           est_hours = ?, act_hours = ?, nc_cost = ?, updated_at = ?
                       WHERE id = ?;""",
                    (title, code, start_iso, end_iso, est, act, nc, upd, existing["id"]),
                )
            else:
                new_id = rid or uuid.uuid4().hex[:8]
                dur_tier = "fast_track" if 0 < est <= 21 else "standard"
                started_at = f"{start_iso}T08:30:00"
                released_at = f"{end_iso}T17:30:00"
                conn.execute(
                    """INSERT INTO tasks (
                           id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                           stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                           release_outcome, last_nudged_at, snooze_until, created_at,
                           kpi_code, nc_cost, start_date, end_date, month_key, updated_at
                       ) VALUES (
                           ?, 'proj_general', NULL, ?, ?, 'retroactive',
                           3, ?, ?, ?, ?, ?,
                           'clean', NULL, NULL, ?,
                           ?, ?, ?, ?, ?, ?
                       );""",
                    (
                        new_id, title, dur_tier,
                        est, act, released_at, started_at, released_at,
                        started_at,
                        code, nc, start_iso, end_iso, month_key, upd,
                    ),
                )
    return load_tasks(month_key, cfg)


def pull_month_from_gsheet(month_key, cfg):
    res = gsheet_request(cfg, method="GET", params={"action": "pull", "month": month_key})
    remote_tasks = res.get("tasks", [])
    remote_cap = res.get("capacity")
    if remote_cap is not None and str(remote_cap).strip() != "":
        set_month_meta(month_key, capacity=parse_float(remote_cap, cfg.get("default_capacity", 160.0)))
    conn = _open_ready_db(cfg)
    try:
        return merge_remote_tasks_into_db(conn, month_key, remote_tasks, cfg)
    finally:
        conn.close()


def maybe_auto_push(month_key, cfg):
    """Local-first: mark month as dirty instead of spawning conflicting background pushes."""
    if gsheet_enabled(cfg):
        set_month_meta(month_key, dirty=True)
    return False


def handle_bg_push(arg_str, cfg):
    # Legacy no-op kept only for backward compatibility
    return


# -------------------- JSON State Payload --------------------

def build_state_payload(month_key, cfg, codes=None, notice=None, syncing=False):
    if codes is None:
        codes = load_codes()
    conn = _open_ready_db(cfg)
    try:
        rows = conn.execute(
            """SELECT t.*,
                      COALESCE(p.name, 'Vận hành chung') AS project_name,
                      (SELECT COUNT(*) FROM missed_reqs m WHERE m.source_task_id = t.id AND m.status = 'open') AS missed_reqs_open_count
               FROM tasks t
               LEFT JOIN projects p ON p.id = t.project_id
               WHERE t.month_key = ? AND t.stage != -1
               ORDER BY t.start_date ASC, t.created_at ASC, t.id ASC;""",
            (month_key,),
        ).fetchall()
        tasks = [row_to_task_dict(r, cfg) for r in rows]
        projects = load_projects_payload(conn)
        open_live_tasks = load_open_live_tasks(conn, cfg)
        backlog_tasks = load_backlog_tasks(conn, cfg)
        open_missed_reqs = load_open_missed_reqs(conn)
    finally:
        conn.close()

    kpi = compute_kpi(tasks, month_key, cfg)
    return {
        "month": month_key,
        "prev_month": shift_month(month_key, -1),
        "next_month": shift_month(month_key, 1),
        "today_str": fmt_date(dt.date.today(), cfg),
        "user": {
            "username": cfg["username"],
            "full_name": cfg.get("full_name", ""),
            "title": cfg.get("title", ""),
        },
        "gsheet_enabled": gsheet_enabled(cfg),
        "auto_sync": bool(cfg.get("auto_sync_gsheet", True)),
        "gsheet_url": (cfg.get("gsheet_webapp_url") or "").strip(),
        "gsheet_token": (cfg.get("gsheet_token") or "").strip(),
        "dirty": get_month_meta(month_key, cfg).get("dirty", False),
        "syncing": syncing,
        "notice": notice or "",
        "codes": [{"code": c["code"], "name": c.get("name", ""), "phase": c.get("phase", "")} for c in codes],
        "tasks": tasks,
        "kpi": kpi,
        "tsv": build_tsv(tasks, cfg),
        "projects": projects,
        "open_live_tasks": open_live_tasks,
        "backlog_tasks": backlog_tasks,
        "open_missed_reqs": open_missed_reqs,
    }


# -------------------- Level 2 Webview UI (Clean Swiss Minimal, Zero AI Slop) --------------------

def render_webview_html(initial_state):
    state_json = json.dumps(initial_state, ensure_ascii=False).replace("</", "<\\/")
    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>KPI Task Board</title>
  <style>
    :root {{
      --bg: var(--ps-surface, #111214);
      --panel: var(--ps-surface-2, #181a1e);
      --hover: rgba(255, 255, 255, 0.04);
      --border: var(--ps-border, rgba(255, 255, 255, 0.09));
      --border-strong: rgba(255, 255, 255, 0.16);
      --text: var(--ps-text, #f3f4f6);
      --muted: var(--ps-muted, #9ca3af);
      --dim: var(--ps-dim, #6b7280);
      --ok: var(--ps-ok, #34d399);
      --warn: #f59e0b;
      --err: var(--ps-error, #f87171);
      --accent: #e5e7eb;
    }}

    * {{ box-sizing: border-box; margin: 0; padding: 0; }}

    html, body {{
      height: 100%;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      background: var(--bg);
      color: var(--text);
      -webkit-font-smoothing: antialiased;
    }}

    .shell {{
      display: flex;
      flex-direction: column;
      height: 100%;
      max-width: 960px;
      margin: 0 auto;
      padding: 12px 14px;
      gap: 10px;
    }}

    /* Top bar */
    .topbar {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }}

    .topbar-left {{
      display: flex;
      align-items: center;
      gap: 8px;
    }}

    .month-nav {{
      display: inline-flex;
      align-items: center;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 7px;
      overflow: hidden;
    }}

    .month-nav button {{
      border: none;
      border-radius: 0;
      background: transparent;
      padding: 4px 8px;
      color: var(--muted);
      font-size: 13px;
    }}

    .month-nav button:hover {{
      background: var(--hover);
      color: var(--text);
    }}

    .month-label {{
      padding: 0 8px;
      font-weight: 600;
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.01em;
    }}

    .cap-pill {{
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 7px;
      font-size: 12px;
      color: var(--muted);
    }}

    .cap-pill input {{
      width: 42px;
      background: transparent;
      border: none;
      color: var(--text);
      font: inherit;
      font-weight: 600;
      text-align: right;
      font-variant-numeric: tabular-nums;
      outline: none;
    }}

    .cap-pill:focus-within {{
      border-color: var(--border-strong);
    }}

    .topbar-right {{
      display: flex;
      align-items: center;
      gap: 6px;
    }}

    button {{
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      color: var(--text);
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 4px 9px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.12s, border-color 0.12s;
    }}

    button:hover {{
      background: rgba(255, 255, 255, 0.07);
      border-color: var(--border-strong);
    }}

    button.btn-primary {{
      background: var(--text);
      color: #111214;
      border-color: var(--text);
      font-weight: 600;
    }}

    button.btn-primary:hover {{
      opacity: 0.9;
      background: var(--text);
    }}

    /* Swiss Metric Strip */
    .metrics {{
      display: grid;
      grid-template-columns: repeat(3, 1fr) auto;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 9px;
      overflow: hidden;
    }}

    .metric-cell {{
      padding: 9px 12px;
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 5px;
      cursor: pointer;
      transition: background 0.12s;
    }}

    .metric-cell:hover {{
      background: var(--hover);
    }}

    .metric-cell:last-child {{
      border-right: none;
      cursor: default;
      min-width: 215px;
    }}

    .metric-cell:last-child:hover {{
      background: transparent;
    }}

    .m-head {{
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }}

    .m-name {{
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      color: var(--muted);
    }}

    .m-pts {{
      font-size: 11px;
      color: var(--dim);
      font-variant-numeric: tabular-nums;
    }}

    .m-val-row {{
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }}

    .m-val {{
      font-size: 16px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.02em;
    }}

    .m-ipms {{
      font-size: 11px;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }}

    .bar-track {{
      height: 2px;
      width: 100%;
      background: rgba(255, 255, 255, 0.08);
      border-radius: 2px;
      overflow: hidden;
    }}

    .bar-fill {{
      height: 100%;
      background: var(--text);
      transition: width 0.2s ease;
    }}

    .bar-fill.good {{ background: var(--ok); }}
    .bar-fill.mid {{ background: var(--warn); }}
    .bar-fill.low {{ background: var(--err); }}

    .score-summary {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      height: 100%;
    }}

    .score-block {{
      display: flex;
      flex-direction: column;
      gap: 2px;
    }}

    .score-big {{
      font-size: 20px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.03em;
      line-height: 1.1;
    }}

    .score-sub {{
      font-size: 11px;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }}

    .reviewed-input {{
      width: 44px;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 4px;
      color: var(--text);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      text-align: right;
      font-variant-numeric: tabular-nums;
      padding: 0 3px;
    }}

    .reviewed-input:hover {{ border-color: var(--border); }}
    .reviewed-input:focus {{ outline: none; border-color: var(--border-strong); background: rgba(255,255,255,0.05); }}

    /* Collapsible Next-Tier Hint Bar */
    .hints-drawer {{
      display: none;
      padding: 8px 12px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 11.5px;
      color: var(--muted);
      gap: 14px;
      flex-wrap: wrap;
    }}

    .hints-drawer.open {{
      display: flex;
    }}

    .cfg-drawer {{
      display: none;
      padding: 10px 12px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }}

    .cfg-drawer.open {{
      display: flex;
    }}

    .cfg-input {{
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid var(--border);
      border-radius: 6px;
      color: var(--text);
      font: inherit;
      font-size: 12px;
      padding: 5px 8px;
      outline: none;
    }}

    .cfg-input:focus {{
      border-color: var(--border-strong);
      background: rgba(255, 255, 255, 0.07);
    }}

    .cfg-input.url {{ flex: 1; min-width: 220px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }}
    .cfg-input.tok {{ width: 150px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }}

    .hints-drawer strong {{
      color: var(--text);
      font-weight: 600;
    }}

    /* Table Surface */
    .table-wrap {{
      flex: 1;
      min-height: 180px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 9px;
      overflow: auto;
      display: flex;
      flex-direction: column;
    }}

    table {{
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }}

    thead th {{
      position: sticky;
      top: 0;
      z-index: 10;
      background: #16181d;
      border-bottom: 1px solid var(--border-strong);
      padding: 8px 8px;
      text-align: left;
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      letter-spacing: 0.02em;
      white-space: nowrap;
    }}

    th.num, td.num {{ text-align: right; font-variant-numeric: tabular-nums; }}
    th.ctr, td.ctr {{ text-align: center; }}

    tbody tr {{
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      transition: background 0.1s;
    }}

    tbody tr:hover {{
      background: var(--hover);
    }}

    tbody td {{
      padding: 3px 4px;
      vertical-align: middle;
    }}

    .row-idx {{
      color: var(--dim);
      font-size: 11.5px;
      font-variant-numeric: tabular-nums;
    }}

    .cell-input, .cell-select {{
      width: 100%;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 5px;
      color: var(--text);
      font: inherit;
      font-size: 12.5px;
      padding: 4px 5px;
      outline: none;
    }}

    .cell-input.num {{
      text-align: right;
      font-variant-numeric: tabular-nums;
    }}

    .cell-input.mono {{
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      color: var(--muted);
    }}

    .cell-select {{
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      color: var(--muted);
      cursor: pointer;
    }}

    .cell-select option {{
      background: #181a1e;
      color: #f3f4f6;
    }}

    .cell-input:hover, .cell-select:hover {{
      border-color: var(--border);
    }}

    .cell-input:focus, .cell-select:focus {{
      border-color: var(--border-strong);
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
    }}

    .btn-del {{
      border: none;
      background: transparent;
      color: var(--dim);
      padding: 3px 6px;
      font-size: 14px;
      opacity: 0;
      transition: opacity 0.12s, color 0.12s;
    }}

    tbody tr:hover .btn-del, .btn-del:focus {{
      opacity: 1;
    }}

    .btn-del:hover {{
      color: var(--err);
      background: transparent;
    }}

    .add-row {{
      background: rgba(255, 255, 255, 0.02);
      border-top: 1px solid var(--border);
    }}

    .add-row .cell-input::placeholder {{
      color: var(--dim);
    }}

    /* Footer */
    .foot {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 11.5px;
      color: var(--dim);
      padding: 0 2px;
      font-variant-numeric: tabular-nums;
    }}

    .status-dot {{
      display: inline-block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--ok);
      margin-right: 5px;
      vertical-align: middle;
    }}

    .status-dot.syncing {{
      background: var(--warn);
    }}

    @media (max-width: 700px) {{
      .metrics {{
        grid-template-columns: 1fr 1fr;
      }}
      .metric-cell {{
        border-bottom: 1px solid var(--border);
      }}
    }}
  </style>
</head>
<body>
  <div class="shell">
    <!-- Top Bar -->
    <div class="topbar">
      <div class="topbar-left">
        <div class="month-nav">
          <button id="btnPrev" type="button" title="Tháng trước">‹</button>
          <span id="uiMonth" class="month-label">2026-12</span>
          <button id="btnNext" type="button" title="Tháng sau">›</button>
        </div>

        <label class="cap-pill" title="Capacity chuẩn trong tháng (nhấn Enter để lưu)">
          <span>Cap</span>
          <input id="inputCap" type="number" min="1" step="1" value="160" />
          <span>h</span>
        </label>
      </div>

      <div class="topbar-right">
        <button id="btnHints" type="button" title="Hiện/ẩn gợi ý tăng bậc Fibonacci">Chi tiết</button>
        <button id="btnSync" type="button" style="display:none">Sync</button>
        <button id="btnPull" type="button" style="display:none" title="Tải dữ liệu từ Google Sheet về máy">Pull</button>
        <button id="btnCopy" type="button">Copy Excel</button>
        <button id="btnCsv" type="button">CSV</button>
        <button id="btnCfg" type="button" title="Cấu hình Google Sheet URL &amp; Token">⚙</button>
      </div>
    </div>

    <!-- Metric Strip -->
    <div class="metrics">
      <div class="metric-cell" data-toggle-hints="1">
        <div class="m-head">
          <span class="m-name">CUR</span>
          <span id="mCurPts" class="m-pts">0/20</span>
        </div>
        <div class="m-val-row">
          <span id="mCurVal" class="m-val">0.0%</span>
          <span id="mCurIpms" class="m-ipms">iPMS 0.0</span>
        </div>
        <div class="bar-track"><div id="barCur" class="bar-fill" style="width:0%"></div></div>
      </div>

      <div class="metric-cell" data-toggle-hints="1">
        <div class="m-head">
          <span class="m-name">NCR</span>
          <span id="mNcrPts" class="m-pts">0/20</span>
        </div>
        <div class="m-val-row">
          <span id="mNcrVal" class="m-val">0.0%</span>
          <span id="mNcrIpms" class="m-ipms">iPMS 0.0</span>
        </div>
        <div class="bar-track"><div id="barNcr" class="bar-fill" style="width:0%"></div></div>
      </div>

      <div class="metric-cell" data-toggle-hints="1">
        <div class="m-head">
          <span class="m-name">OTD</span>
          <span id="mOtdPts" class="m-pts">0/60</span>
        </div>
        <div class="m-val-row">
          <span id="mOtdVal" class="m-val">0.0%</span>
          <span id="mOtdIpms" class="m-ipms">iPMS 0.0</span>
        </div>
        <div class="bar-track"><div id="barOtd" class="bar-fill" style="width:0%"></div></div>
      </div>

      <div class="metric-cell">
        <div class="score-summary">
          <div class="score-block">
            <span class="m-name">FINAL</span>
            <span id="mFinal" class="score-big">0.0</span>
            <span class="score-sub">Rev <input id="inputRev" class="reviewed-input" type="text" title="Ghi đè Reviewed score (nhập 'auto' để reset)" /></span>
          </div>
          <div class="score-block" style="text-align:right">
            <span id="mGrade" class="m-name">K = 0</span>
            <span id="mA16" class="score-big" style="color:var(--ok)">0.0</span>
            <span class="score-sub">Score A1-6</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Collapsible Google Sheet Config Drawer -->
    <div id="cfgDrawer" class="cfg-drawer">
      <input id="cfgUrl" class="cfg-input url" type="url" placeholder="https://script.google.com/macros/s/.../exec" />
      <input id="cfgToken" class="cfg-input tok" type="password" placeholder="Secret Token" />
      <button id="btnCfgSave" type="button" class="btn-primary">Lưu &amp; Test</button>
      <button id="btnCfgClear" type="button" title="Xóa cấu hình Google Sheet">Ngắt</button>
    </div>

    <!-- Collapsible Next-Tier Hints -->
    <div id="hintsDrawer" class="hints-drawer">
      <div id="hintCur"></div>
      <div id="hintNcr"></div>
      <div id="hintOtd"></div>
    </div>

    <!-- Task Table -->
    <div class="table-wrap">
      <table>
        <colgroup>
          <col style="width:32px" />
          <col style="width:auto" />
          <col style="width:86px" />
          <col style="width:90px" />
          <col style="width:90px" />
          <col style="width:62px" />
          <col style="width:62px" />
          <col style="width:62px" />
          <col style="width:30px" />
        </colgroup>
        <thead>
          <tr>
            <th class="ctr">#</th>
            <th>Task</th>
            <th>Code</th>
            <th>Start</th>
            <th>End</th>
            <th class="num">Est</th>
            <th class="num">Act</th>
            <th class="num">NC</th>
            <th></th>
          </tr>
        </thead>
        <tbody id="taskBody"></tbody>
      </table>
    </div>

    <!-- Footer -->
    <div class="foot">
      <div id="footTotals">0 tasks · Est 0h · Act 0h · NC 0h</div>
      <div id="footStatus"><span class="status-dot"></span>Ready</div>
    </div>
  </div>

  <script>
    (function () {{
      'use strict';

      let S = {state_json};
      let isComposing = false;
      let isBusy = false;

      document.addEventListener('compositionstart', () => {{ isComposing = true; }});
      document.addEventListener('compositionend', () => {{ isComposing = false; }});

      function esc(v) {{
        return String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }}

      function fmtH(n) {{
        if (n === null || n === undefined || String(n).trim() === '') return '';
        const f = Number(n);
        if (!isFinite(f)) return '';
        return Number.isInteger(f) ? String(f) : f.toFixed(1);
      }}

      function barTone(ratio) {{
        if (ratio >= 0.85) return 'good';
        if (ratio >= 0.5) return 'mid';
        return 'low';
      }}

      function setStatus(text, syncing = false) {{
        const el = document.getElementById('footStatus');
        el.innerHTML = `<span class="status-dot ${{syncing ? 'syncing' : ''}}"></span>${{esc(text)}}`;
      }}

      function toast(msg, kind = 'done') {{
        if (window.ps && typeof window.ps.toast === 'function') {{
          try {{ window.ps.toast(msg, kind); return; }} catch (e) {{}}
        }}
        setStatus(msg);
      }}

      function syncMeta() {{
        const k = S.kpi;
        const meta = `${{S.month}} · Final ${{k.final_score.toFixed(1)}} · A1-6 ${{k.score_a16.toFixed(1)}}`;
        if (window.ps && typeof window.ps.setMeta === 'function') {{
          try {{ window.ps.setMeta(meta); }} catch (e) {{}}
        }}
      }}

      async function callBackend(query) {{
        if (!window.ps || typeof window.ps.run !== 'function') {{
          toast('Chạy trong Productivity Suite để lưu thay đổi', 'error');
          return null;
        }}
        if (isBusy) return null;
        isBusy = true;
        setStatus('Đang xử lý...', true);
        try {{
          const res = await window.ps.run(query);
          const data = (res && res.json) ? res.json : (res && res.text ? JSON.parse(res.text) : null);
          if (data && data.kpi) {{
            S = data;
            render();
            if (S.notice) toast(S.notice, 'done');
          }}
          return data;
        }} catch (err) {{
          toast('Lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
          setStatus('Lỗi kết nối', false);
          return null;
        }} finally {{
          isBusy = false;
        }}
      }}

      function render() {{
        const k = S.kpi;
        document.getElementById('uiMonth').textContent = S.month;
        document.getElementById('inputCap').value = fmtH(k.capacity);
        const cfgUrlEl = document.getElementById('cfgUrl');
        const cfgTokEl = document.getElementById('cfgToken');
        if (document.activeElement !== cfgUrlEl) cfgUrlEl.value = S.gsheet_url || '';
        if (document.activeElement !== cfgTokEl) cfgTokEl.value = S.gsheet_token || '';

        const showSync = Boolean(S.gsheet_enabled);
        const btnSync = document.getElementById('btnSync');
        btnSync.style.display = showSync ? '' : 'none';
        btnSync.innerHTML = S.dirty ? '<span class="status-dot syncing"></span>Sync' : 'Sync';
        document.getElementById('btnPull').style.display = showSync ? '' : 'none';

        // Metrics
        document.getElementById('mCurPts').textContent = `${{k.cur_score}}/${{k.cur_w}}`;
        document.getElementById('mCurVal').textContent = `${{(k.cur * 100).toFixed(1)}}%`;
        document.getElementById('mCurIpms').textContent = `iPMS ${{k.ipms_cur.toFixed(1)}}`;
        const bCur = document.getElementById('barCur');
        const rCur = k.cur_w > 0 ? k.cur_score / k.cur_w : 0;
        bCur.style.width = `${{Math.min(100, rCur * 100)}}%`;
        bCur.className = 'bar-fill ' + barTone(rCur);

        document.getElementById('mNcrPts').textContent = `${{k.ncr_score}}/${{k.ncr_w}}`;
        document.getElementById('mNcrVal').textContent = `${{(k.ncr * 100).toFixed(1)}}%`;
        document.getElementById('mNcrIpms').textContent = `iPMS ${{k.ipms_ncr.toFixed(1)}}`;
        const bNcr = document.getElementById('barNcr');
        const rNcr = k.ncr_w > 0 ? k.ncr_score / k.ncr_w : 0;
        bNcr.style.width = `${{Math.min(100, rNcr * 100)}}%`;
        bNcr.className = 'bar-fill ' + barTone(rNcr);

        document.getElementById('mOtdPts').textContent = `${{k.otd_score}}/${{k.otd_w}}`;
        document.getElementById('mOtdVal').textContent = `${{(k.otd * 100).toFixed(1)}}%`;
        document.getElementById('mOtdIpms').textContent = `iPMS ${{k.ipms_otd.toFixed(1)}}`;
        const bOtd = document.getElementById('barOtd');
        const rOtd = k.otd_w > 0 ? k.otd_score / k.otd_w : 0;
        bOtd.style.width = `${{Math.min(100, rOtd * 100)}}%`;
        bOtd.className = 'bar-fill ' + barTone(rOtd);

        document.getElementById('mFinal').textContent = k.final_score.toFixed(1);
        document.getElementById('inputRev').value = k.reviewed_score.toFixed(1);
        document.getElementById('mGrade').textContent = k.grade;
        document.getElementById('mA16').textContent = k.score_a16.toFixed(1);

        // Next-tier hints
        document.getElementById('hintCur').innerHTML = k.cur_next
          ? `<strong>CUR:</strong> +${{((k.cur_next.target - k.cur) * 100).toFixed(1)}}% (≥ ${{(k.cur_next.target * 100).toFixed(0)}}%) → ${{k.cur_next.score}}đ`
          : `<strong>CUR:</strong> Đạt tối đa`;
        document.getElementById('hintNcr').innerHTML = k.ncr_next
          ? `<strong>NCR:</strong> ≤ ${{( (1 - k.ncr_next.target) * 100).toFixed(0)}}% → ${{k.ncr_next.score}}đ`
          : `<strong>NCR:</strong> Đạt tối đa`;
        document.getElementById('hintOtd').innerHTML = k.otd_next
          ? `<strong>OTD:</strong> +${{((k.otd_next.target - k.otd) * 100).toFixed(1)}}% (≥ ${{(k.otd_next.target * 100).toFixed(0)}}%) → ${{k.otd_next.score}}đ`
          : `<strong>OTD:</strong> Đạt tối đa`;

        // Table rows + quick add row
        const codeOpts = (selected) => S.codes.map((c) =>
          `<option value="${{esc(c.code)}}" ${{c.code === selected ? 'selected' : ''}}>${{esc(c.code)}}</option>`
        ).join('');

        const rowsHtml = S.tasks.map((t, idx) => {{
          const rowNum = idx + 1;
          const ncVal = (t.nc_cost === '-' || t.nc_cost === 0 || t.nc_cost === '0' || !t.nc_cost) ? '-' : t.nc_cost;
          return `
            <tr data-row="${{rowNum}}">
              <td class="ctr row-idx">${{rowNum}}</td>
              <td><input class="cell-input" data-field="task" value="${{esc(t.task)}}" /></td>
              <td><select class="cell-select" data-field="code">${{codeOpts(t.code || 'DGN-RF')}}</select></td>
              <td><input class="cell-input mono" data-field="start_date" value="${{esc(t.start_date)}}" /></td>
              <td><input class="cell-input mono" data-field="end_date" value="${{esc(t.end_date)}}" /></td>
              <td><input class="cell-input num" data-field="est" value="${{esc(fmtH(t.est))}}" /></td>
              <td><input class="cell-input num" data-field="act" value="${{esc(fmtH(t.act))}}" /></td>
              <td><input class="cell-input num" data-field="nc_cost" value="${{esc(ncVal)}}" /></td>
              <td class="ctr"><button class="btn-del" data-del="${{rowNum}}" type="button" title="Xóa dòng">×</button></td>
            </tr>
          `;
        }}).join('');

        const addRowHtml = `
          <tr class="add-row" id="quickAddRow">
            <td class="ctr row-idx">+</td>
            <td><input id="addTask" class="cell-input" placeholder="Thêm task mới (Enter để lưu)..." /></td>
            <td><select id="addCode" class="cell-select">${{codeOpts('DGN-RF')}}</select></td>
            <td><input id="addStart" class="cell-input mono" value="${{esc(S.today_str)}}" /></td>
            <td><input id="addEnd" class="cell-input mono" value="${{esc(S.today_str)}}" /></td>
            <td><input id="addEst" class="cell-input num" placeholder="8" /></td>
            <td><input id="addAct" class="cell-input num" placeholder="8" /></td>
            <td><input id="addNc" class="cell-input num" placeholder="-" /></td>
            <td class="ctr"><button id="btnAddRow" type="button" style="padding:2px 7px">+</button></td>
          </tr>
        `;

        document.getElementById('taskBody').innerHTML = rowsHtml + addRowHtml;
        document.getElementById('footTotals').textContent =
          `${{S.tasks.length}} tasks · Est ${{fmtH(k.total_est)}}h · Act ${{fmtH(k.total_act)}}h · NC ${{fmtH(k.total_nc)}}h · Personal ${{k.personal_score}}/${{k.max_score}}`;
        setStatus(S.dirty ? 'Có thay đổi chưa sync' : (S.user.username || 'Synced'), Boolean(S.dirty));
        syncMeta();
      }}

      // ---------- Actions & Inline Edits ----------
      document.getElementById('btnPrev').addEventListener('click', () => callBackend(`state ${{S.prev_month}}`));
      document.getElementById('btnNext').addEventListener('click', () => callBackend(`state ${{S.next_month}}`));
      document.getElementById('btnSync').addEventListener('click', () => callBackend(`push ${{S.month}}`));
      document.getElementById('btnPull').addEventListener('click', () => callBackend(`pull ${{S.month}}`));
      document.getElementById('btnCsv').addEventListener('click', () => callBackend(`export_csv ${{S.month}}`));

      document.getElementById('btnCfg').addEventListener('click', () => {{
        document.getElementById('cfgDrawer').classList.toggle('open');
      }});
      document.getElementById('btnCfgSave').addEventListener('click', async () => {{
        const url = (document.getElementById('cfgUrl').value || '').trim();
        const token = (document.getElementById('cfgToken').value || '').trim();
        const res = await callBackend('setup_gsheet ' + JSON.stringify({{ url, token, month: S.month }}));
        if (res && res.gsheet_enabled) {{
          document.getElementById('cfgDrawer').classList.remove('open');
        }}
      }});
      document.getElementById('btnCfgClear').addEventListener('click', async () => {{
        const res = await callBackend('setup_gsheet ' + JSON.stringify({{ url: '', token: '', month: S.month }}));
        if (res) document.getElementById('cfgDrawer').classList.remove('open');
      }});
      document.getElementById('btnHints').addEventListener('click', () => {{
        document.getElementById('hintsDrawer').classList.toggle('open');
      }});
      document.querySelectorAll('[data-toggle-hints]').forEach((el) => {{
        el.addEventListener('click', () => document.getElementById('hintsDrawer').classList.toggle('open'));
      }});

      document.getElementById('btnCopy').addEventListener('click', () => {{
        const tsv = S.tsv || '';
        if (window.ps && typeof window.ps.copy === 'function') {{
          try {{ window.ps.copy(tsv); toast('Đã copy chuẩn Excel TrackingTable!'); return; }} catch (e) {{}}
        }}
        if (navigator.clipboard && navigator.clipboard.writeText) {{
          navigator.clipboard.writeText(tsv).then(() => toast('Đã copy chuẩn Excel!')).catch(() => {{}});
        }}
      }});

      // Inline Capacity change
      const capEl = document.getElementById('inputCap');
      capEl.addEventListener('change', () => {{
        const v = Number(capEl.value);
        if (v > 0) callBackend(`set_capacity ${{v}} ${{S.month}}`);
      }});
      capEl.addEventListener('keydown', (e) => {{
        if (e.key === 'Enter') capEl.blur();
      }});

      // Inline Reviewed score override
      const revEl = document.getElementById('inputRev');
      revEl.addEventListener('change', () => {{
        const raw = revEl.value.trim();
        callBackend(`set_reviewed ${{raw || 'auto'}} ${{S.month}}`);
      }});
      revEl.addEventListener('keydown', (e) => {{
        if (e.key === 'Enter') revEl.blur();
      }});

      // Table delegation (inline update, delete, quick-add)
      const tbody = document.getElementById('taskBody');

      tbody.addEventListener('change', (e) => {{
        const el = e.target;
        const tr = el.closest('tr[data-row]');
        if (!tr) return;
        const field = el.dataset.field;
        if (!field) return;
        const payload = {{ row: Number(tr.dataset.row), month: S.month }};
        payload[field] = el.value;
        callBackend('update ' + JSON.stringify(payload));
      }});

      tbody.addEventListener('keydown', (e) => {{
        if (isComposing) return;
        const el = e.target;
        if (e.key === 'Enter' && el.closest('#quickAddRow')) {{
          e.preventDefault();
          submitQuickAdd();
        }} else if (e.key === 'Enter' && el.closest('tr[data-row]')) {{
          e.preventDefault();
          el.blur();
        }}
      }});

      tbody.addEventListener('click', (e) => {{
        const delBtn = e.target.closest('[data-del]');
        if (delBtn) {{
          const rowNum = Number(delBtn.dataset.del);
          callBackend('delete ' + JSON.stringify({{ row: rowNum, month: S.month }}));
          return;
        }}
        if (e.target.closest('#btnAddRow')) {{
          submitQuickAdd();
        }}
      }});

      function submitQuickAdd() {{
        if (isBusy) return;
        const addInput = document.getElementById('addTask');
        const taskVal = (addInput.value || '').trim();
        if (!taskVal) {{
          addInput.focus();
          return;
        }}
        const payload = {{
          month: S.month,
          task: taskVal,
          code: document.getElementById('addCode').value || 'DGN-RF',
          start_date: document.getElementById('addStart').value || S.today_str,
          end_date: document.getElementById('addEnd').value || S.today_str,
          est: document.getElementById('addEst').value.trim(),
          act: document.getElementById('addAct').value.trim(),
          nc_cost: document.getElementById('addNc').value || '-',
        }};
        addInput.value = '';
        callBackend('add ' + JSON.stringify(payload));
      }}

      render();
    }})();
  </script>
</body>
</html>"""


# -------------------- Command Handlers --------------------

def handle_add(payload_str, cfg, codes):
    data = json.loads(payload_str)
    task_text = sanitize_cell(data.get("task") or data.get("title") or "")
    if not task_text:
        raise ValueError("Task description ('task') is required.")
    start_d = parse_date(data.get("start_date") or data.get("date"))
    end_d = parse_date(data.get("end_date"), fallback=start_d)
    if end_d < start_d:
        end_d = start_d
    code = infer_code(task_text, data.get("code"), codes)
    est = parse_optional_float(data.get("est") if "est" in data else data.get("est_total"))
    act = parse_optional_float(data.get("act") if "act" in data else data.get("actual"))
    has_act = (act is not None and act > 0)
    nc_val = parse_float(data.get("nc_cost"), 0.0)
    month_key = data.get("month") or month_key_from_date(start_d)
    task_month_key = "" if data.get("stage") is not None and int(data["stage"]) == -1 else month_key
    now_dt = dt.datetime.now()
    now_iso = now_dt.isoformat(timespec="seconds")

    # Infer entry_mode, stage, duration_tier
    if data.get("stage") is not None:
        stage = max(-1, min(3, int(data["stage"])))
        entry_mode = sanitize_cell(data.get("entry_mode") or ("retroactive" if stage == 3 and has_act else "live"))
    elif data.get("entry_mode"):
        entry_mode = sanitize_cell(data["entry_mode"])
        stage = 3 if (entry_mode == "retroactive" or has_act) else 1
    else:
        if has_act:
            entry_mode = "retroactive"
            stage = 3
        else:
            entry_mode = "live"
            stage = 1

    duration_tier = sanitize_cell(data.get("duration_tier") or ("fast_track" if (est is not None and 0 < est <= 21) else "standard"))
    missed_raw = data.get("missed_req_notes") if "missed_req_notes" in data else data.get("missed_reqs")
    missed_notes = [sanitize_cell(x) for x in (missed_raw or []) if sanitize_cell(x)]
    if stage == 3:
        release_outcome = "has_missed_reqs" if missed_notes else (sanitize_cell(data.get("release_outcome") or "") or "clean")
        released_at = now_iso
    else:
        release_outcome = None
        released_at = None

    conn = _open_ready_db(cfg)
    try:
        # 10s double-submit guard on latest task in month_key
        last = conn.execute(
            "SELECT * FROM tasks WHERE month_key = ? ORDER BY created_at DESC, id DESC LIMIT 1;",
            (month_key,),
        ).fetchone()
        if last:
            same_fields = (
                last["title"] == task_text
                and (last["kpi_code"] or "DGN-RF") == code
                and last["start_date"] == start_d.isoformat()
                and last["end_date"] == end_d.isoformat()
                and parse_optional_float(last["est_hours"]) == est
                and parse_optional_float(last["act_hours"]) == act
            )
            if same_fields:
                try:
                    prev_ts = dt.datetime.fromisoformat(last["updated_at"] or "")
                    if (now_dt - prev_ts).total_seconds() < 10:
                        res = build_state_payload(month_key, cfg, codes=codes, notice="Bỏ qua task trùng vừa thêm")
                        res["added_id"] = None
                        return res
                except Exception:
                    pass

        with conn:
            project_id = _resolve_project_id(conn, data, now_iso)
            tid = uuid.uuid4().hex[:8]
            conn.execute(
                """INSERT INTO tasks (
                       id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                       stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                       release_outcome, last_nudged_at, snooze_until, created_at,
                       kpi_code, nc_cost, start_date, end_date, month_key, updated_at
                   ) VALUES (
                       ?, ?, ?, ?, ?, ?,
                       ?, ?, ?, ?, ?, ?,
                       ?, NULL, NULL, ?,
                       ?, ?, ?, ?, ?, ?
                   );""",
                (
                    tid, project_id, data.get("parent_missed_req_id"), task_text, duration_tier, entry_mode,
                    stage, est, act, now_iso, now_iso, released_at,
                    release_outcome, now_iso,
                    code, nc_val, ("" if stage == -1 else start_d.isoformat()), ("" if stage == -1 else end_d.isoformat()), task_month_key, now_iso,
                ),
            )
            _record_stage_history(conn, "task", tid, None, STAGE_NAMES[stage], now_iso)
            for note in missed_notes:
                conn.execute(
                    """INSERT INTO missed_reqs (
                           id, source_task_id, project_id, note, status,
                           followup_task_id, last_nudged_at, snooze_until, created_at, resolved_at
                       ) VALUES (?, ?, ?, ?, 'open', NULL, NULL, NULL, ?, NULL);""",
                    (uuid.uuid4().hex[:8], tid, project_id, note, now_iso),
                )
            if 0 <= stage < 3:
                _auto_reopen_project_if_needed(conn, project_id, now_iso)
            else:
                _touch_project_for_retroactive(conn, project_id, end_d.isoformat())
            if stage != -1:
                _mark_daily_checkin_if_today(conn, start_d, end_d)

        total_cnt = conn.execute("SELECT COUNT(*) FROM tasks WHERE month_key = ? AND stage != -1;", (month_key,)).fetchone()[0]
    finally:
        conn.close()

    syncing = maybe_auto_push(month_key, cfg) if (stage == 3 or (act is not None and act > 0)) else False
    res = build_state_payload(month_key, cfg, codes=codes, notice=f"Đã thêm task #{total_cnt}", syncing=syncing)
    res["added_id"] = tid
    return res


def _find_target_task_row(conn, data, month_key):
    tid = sanitize_cell(data.get("id") or "")
    if tid:
        row = conn.execute("SELECT * FROM tasks WHERE id = ?;", (tid,)).fetchone()
        if row:
            return row, None
    if "row" in data:
        idx = int(data["row"]) - 1
        rows = conn.execute(
            "SELECT * FROM tasks WHERE month_key = ? AND stage != -1 ORDER BY start_date ASC, created_at ASC, id ASC;",
            (month_key,),
        ).fetchall()
        if 0 <= idx < len(rows):
            return rows[idx], idx + 1
    return None, None


def handle_update(payload_str, cfg, codes):
    data = json.loads(payload_str)
    month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    now_iso = dt.datetime.now().isoformat(timespec="seconds")

    conn = _open_ready_db(cfg)
    try:
        row, row_num = _find_target_task_row(conn, data, month_key)
        if not row:
            raise ValueError(f"Không tìm thấy dòng task trong tháng {month_key}.")

        tid = row["id"]
        old_month_key = (row["month_key"] or "").strip()
        title = sanitize_cell(data["task"]) if "task" in data else (sanitize_cell(data["title"]) if "title" in data else row["title"])
        code = infer_code(title, data["code"], codes) if "code" in data else (row["kpi_code"] or "DGN-RF")
        start_d = parse_date(data["start_date"]) if "start_date" in data else parse_date(row["start_date"])
        end_d = parse_date(data["end_date"], fallback=start_d) if "end_date" in data else parse_date(row["end_date"] or row["start_date"], fallback=start_d)
        if end_d < start_d:
            end_d = start_d
        new_month_key = month_key_from_date(start_d) if "start_date" in data else (row["month_key"] or month_key)

        est_present = ("est" in data or "est_total" in data)
        act_present = ("act" in data or "actual" in data)
        est = parse_optional_float(data.get("est", data.get("est_total"))) if est_present else parse_optional_float(row["est_hours"])
        old_act = parse_optional_float(row["act_hours"])
        act = parse_optional_float(data.get("act", data.get("actual"))) if act_present else old_act
        nc = parse_float(data["nc_cost"], 0.0) if "nc_cost" in data else parse_float(row["nc_cost"], 0.0)
        duration_tier = sanitize_cell(data["duration_tier"]) if "duration_tier" in data else (row["duration_tier"] or ("fast_track" if (est is not None and 0 < est <= 21) else "standard"))

        old_stage = int(row["stage"] if row["stage"] is not None else 3)
        if data.get("stage") is not None:
            new_stage = max(-1, min(3, int(data["stage"])))
        elif act_present and act is None and old_act is not None and old_stage == 3:
            new_stage = 1
        elif act_present and act is not None and act > 0 and old_stage < 3:
            new_stage = 3
        else:
            new_stage = old_stage
        stage_entered_at = now_iso if new_stage != old_stage else row["stage_entered_at"]
        snooze_until = None if new_stage != old_stage else row["snooze_until"]

        missed_raw = data.get("missed_req_notes") if "missed_req_notes" in data else data.get("missed_reqs")
        missed_notes = [sanitize_cell(x) for x in (missed_raw or []) if sanitize_cell(x)]

        released_at = row["released_at"]
        release_outcome = row["release_outcome"]
        if new_stage == 3:
            if old_stage != 3 or not released_at:
                released_at = now_iso
            if not row["end_date"] and "end_date" not in data:
                end_d = dt.date.today()
            if missed_notes:
                release_outcome = "has_missed_reqs"
            elif "release_outcome" in data:
                release_outcome = sanitize_cell(data["release_outcome"]) or "clean"
            elif not release_outcome:
                release_outcome = "clean"
        elif new_stage == -1:
            new_month_key = ""
            released_at = None
            release_outcome = None
        elif old_stage == 3 and new_stage < 3:
            released_at = None
            release_outcome = None
        elif "release_outcome" in data:
            release_outcome = sanitize_cell(data["release_outcome"]) or None

        with conn:
            project_id = _resolve_project_id(conn, data, now_iso) if ("project_id" in data or "project" in data or "project_name" in data) else row["project_id"]
            conn.execute(
                """UPDATE tasks
                   SET project_id = ?, title = ?, kpi_code = ?, start_date = ?, end_date = ?,
                       month_key = ?, est_hours = ?, act_hours = ?, nc_cost = ?,
                       duration_tier = ?, stage = ?, stage_entered_at = ?, snooze_until = ?,
                       released_at = ?, release_outcome = ?, updated_at = ?
                   WHERE id = ?;""",
                (
                    project_id, title, code, start_d.isoformat(), end_d.isoformat(),
                    new_month_key, est, act, nc,
                    duration_tier, new_stage, stage_entered_at, snooze_until,
                    released_at, release_outcome, now_iso, tid,
                ),
            )
            if new_stage != old_stage:
                _record_stage_history(conn, "task", tid, STAGE_NAMES.get(old_stage), STAGE_NAMES.get(new_stage), now_iso)
                if old_stage == 3 and 0 <= new_stage < 3:
                    _auto_reopen_project_if_needed(conn, project_id, now_iso)
            for note in missed_notes:
                conn.execute(
                    """INSERT INTO missed_reqs (
                           id, source_task_id, project_id, note, status,
                           followup_task_id, last_nudged_at, snooze_until, created_at, resolved_at
                       ) VALUES (?, ?, ?, ?, 'open', NULL, NULL, NULL, ?, NULL);""",
                    (uuid.uuid4().hex[:8], tid, project_id, note, now_iso),
                )
    finally:
        conn.close()

    if old_month_key and old_month_key != new_month_key:
        maybe_auto_push(old_month_key, cfg)
    syncing = maybe_auto_push(new_month_key, cfg) if (new_stage == 3 or (act is not None and act > 0)) else False
    label = f"dòng #{row_num}" if row_num else f"task {tid}"
    resp_month = new_month_key or month_key
    return build_state_payload(resp_month, cfg, codes=codes, notice=f"Đã lưu {label}", syncing=syncing)


def handle_delete(arg_str, cfg, codes):
    s = arg_str.strip()
    if s.startswith("{"):
        data = json.loads(s)
        month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    else:
        parts = s.split()
        data = {"row": int(parts[0])} if (parts and parts[0].isdigit()) else {"id": parts[0] if parts else ""}
        month_key = parts[1] if len(parts) > 1 else dt.date.today().strftime("%Y-%m")

    conn = _open_ready_db(cfg)
    try:
        row, row_num = _find_target_task_row(conn, data, month_key)
        if not row:
            raise ValueError(f"Không tìm thấy task để xóa trong tháng {month_key}.")
        tid = row["id"]
        target_month = row["month_key"] or month_key
        with conn:
            conn.execute("DELETE FROM tasks WHERE id = ?;", (tid,))
    finally:
        conn.close()

    syncing = maybe_auto_push(target_month, cfg)
    label = f"dòng #{row_num}" if row_num else f"task {tid}"
    return build_state_payload(target_month, cfg, codes=codes, notice=f"Đã xóa {label}", syncing=syncing)


def handle_set_capacity(arg_str, cfg, codes):
    parts = arg_str.split()
    cap = parse_float(parts[0], -1) if parts else -1
    if cap <= 0:
        raise ValueError("Capacity phải > 0.")
    month_key = parts[1] if len(parts) > 1 and re.match(r"^\d{4}-\d{2}$", parts[1]) else dt.date.today().strftime("%Y-%m")
    set_month_meta(month_key, capacity=cap)
    syncing = maybe_auto_push(month_key, cfg)
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Capacity {month_key} = {fmt_hours(cap)}h", syncing=syncing)


def handle_set_reviewed(arg_str, cfg, codes):
    parts = arg_str.split()
    if not parts:
        raise ValueError("Cú pháp: set_reviewed <score|auto> [YYYY-MM]")
    month_key = parts[1] if len(parts) > 1 and re.match(r"^\d{4}-\d{2}$", parts[1]) else dt.date.today().strftime("%Y-%m")
    if parts[0].lower() in ("auto", "reset", "none", "-"):
        set_month_meta(month_key, reviewed_override=None)
        msg = "Reviewed score: tự động"
    else:
        val = parse_float(parts[0], -1)
        if not (0 <= val <= 10):
            raise ValueError("Reviewed score phải từ 0 đến 10.")
        set_month_meta(month_key, reviewed_override=val)
        msg = f"Reviewed score = {val:.1f}"
    syncing = maybe_auto_push(month_key, cfg)
    return build_state_payload(month_key, cfg, codes=codes, notice=msg, syncing=syncing)


def handle_setup_gsheet(arg_str, cfg, codes):
    data = json.loads(arg_str)
    url = (data.get("url") or "").strip()
    token = (data.get("token") or "").strip()
    m = data.get("month") or dt.date.today().strftime("%Y-%m")
    if "auto_sync" in data:
        cfg["auto_sync_gsheet"] = bool(data.get("auto_sync"))
    if not url:
        cfg["gsheet_webapp_url"] = ""
        cfg["gsheet_token"] = ""
        save_config(cfg)
        return build_state_payload(m, cfg, codes=codes, notice="Đã ngắt kết nối Google Sheet")
    if not url.startswith("https://"):
        raise ValueError("URL Apps Script phải bắt đầu bằng https://")
    cfg["gsheet_webapp_url"] = url
    cfg["gsheet_token"] = token
    save_config(cfg)
    ping = gsheet_request(cfg, method="GET", params={"action": "ping"})
    return build_state_payload(m, cfg, codes=codes, notice=f"Đã lưu & nối Sheet: {ping.get('spreadsheet_name', 'OK')}")


def handle_dedup(month_key, cfg, codes):
    conn = _open_ready_db(cfg)
    try:
        rows = conn.execute(
            """SELECT t.*,
                      (SELECT COUNT(*) FROM missed_reqs m WHERE m.source_task_id = t.id) AS mr_count
               FROM tasks t
               WHERE t.month_key = ?
               ORDER BY t.created_at ASC, t.id ASC;""",
            (month_key,),
        ).fetchall()
        groups = {}
        for r in rows:
            key = (
                sanitize_cell(r["title"]),
                sanitize_cell(r["kpi_code"] or "DGN-RF"),
                sanitize_cell(r["start_date"]),
                sanitize_cell(r["end_date"]),
                parse_float(r["est_hours"]),
                parse_float(r["act_hours"]),
                parse_float(r["nc_cost"], 0.0),
            )
            groups.setdefault(key, []).append(r)

        delete_ids = []
        for grp in groups.values():
            if len(grp) <= 1:
                continue
            grp_sorted = sorted(
                grp,
                key=lambda r: (
                    0 if r["entry_mode"] == "live" else 1,
                    0 if int(r["mr_count"] or 0) > 0 else 1,
                    r["created_at"] or "",
                    r["id"],
                ),
            )
            delete_ids.extend(r["id"] for r in grp_sorted[1:])

        if delete_ids:
            with conn:
                placeholders = ",".join("?" for _ in delete_ids)
                conn.execute(f"DELETE FROM tasks WHERE id IN ({placeholders});", delete_ids)
        remaining = len(rows) - len(delete_ids)
    finally:
        conn.close()

    if gsheet_enabled(cfg):
        try:
            push_month_to_gsheet(month_key, load_tasks(month_key, cfg), cfg)
            set_month_meta(month_key, dirty=False)
        except Exception:
            pass
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã dọn {len(delete_ids)} dòng trùng (còn {remaining} tasks)")


def handle_export_csv(month_key, cfg, codes):
    tasks = filter_kpi_tasks(load_tasks(month_key, cfg))
    export_dir = Path(os.path.expanduser(cfg.get("export_dir") or "~/Documents/TaskBoards"))
    export_dir.mkdir(parents=True, exist_ok=True)
    out_file = export_dir / f"kpi-task-board-{cfg['username']}-{month_key}.csv"
    tsv = build_tsv(tasks, cfg, include_header=False)
    with out_file.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["#", "Username", "Task", "Code", "Start date", "End date", "Est. total", "Act.", "NC-cost"])
        for line in tsv.splitlines():
            if line.strip():
                w.writerow(line.split("\t"))
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã xuất {out_file.name}")


# -------------------- Core v2 New Commands --------------------

def handle_upsert_project(payload_str, cfg, codes):
    data = json.loads(payload_str)
    month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    now_iso = dt.datetime.now().isoformat(timespec="seconds")
    pid = sanitize_cell(data.get("id") or "")
    name = sanitize_cell(data.get("name") or "")
    ptype = sanitize_cell(data.get("project_type") or "")
    status = sanitize_cell(data.get("status") or "")
    review_at = data.get("review_at")

    conn = _open_ready_db(cfg)
    try:
        existing = None
        if pid:
            existing = conn.execute("SELECT * FROM projects WHERE id = ?;", (pid,)).fetchone()
        if not existing and name:
            existing = conn.execute("SELECT * FROM projects WHERE LOWER(name) = LOWER(?);", (name,)).fetchone()

        with conn:
            if existing:
                old_status = existing["status"]
                new_name = name or existing["name"]
                new_type = ptype or existing["project_type"]
                new_status = status or old_status
                new_review = review_at if "review_at" in data else existing["review_at"]
                closed_at = existing["closed_at"]
                reopen_inc = 0
                status_entered_at = existing["status_entered_at"]
                if new_status != old_status:
                    status_entered_at = now_iso
                    if new_status.startswith("closed"):
                        closed_at = now_iso
                    elif new_status == "active" and str(old_status).startswith("closed"):
                        closed_at = None
                        reopen_inc = 1
                conn.execute(
                    """UPDATE projects
                       SET name = ?, project_type = ?, status = ?, status_entered_at = ?,
                           last_activity_at = ?, review_at = ?, closed_at = ?,
                           reopen_count = reopen_count + ?
                       WHERE id = ?;""",
                    (new_name, new_type, new_status, status_entered_at, now_iso, new_review, closed_at, reopen_inc, existing["id"]),
                )
                if new_status != old_status:
                    _record_stage_history(conn, "project", existing["id"], old_status, new_status, now_iso)
                notice = f"Đã cập nhật dự án {new_name}"
            else:
                if not name:
                    raise ValueError("Tên dự án ('name') là bắt buộc.")
                new_pid = pid or f"proj_{uuid.uuid4().hex[:8]}"
                new_type = ptype or "finite"
                new_status = status or "active"
                closed_at = now_iso if new_status.startswith("closed") else None
                conn.execute(
                    """INSERT INTO projects (
                           id, parent_project_id, name, project_type, status,
                           status_entered_at, last_activity_at, review_at, closed_at, reopen_count, created_at
                       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?);""",
                    (new_pid, data.get("parent_project_id"), name, new_type, new_status, now_iso, now_iso, review_at, closed_at, now_iso),
                )
                _record_stage_history(conn, "project", new_pid, None, new_status, now_iso)
                notice = f"Đã tạo dự án {name}"
    finally:
        conn.close()

    return build_state_payload(month_key, cfg, codes=codes, notice=notice)


def handle_set_stage(payload_str, cfg, codes):
    data = json.loads(payload_str)
    tid = sanitize_cell(data.get("id") or "")
    if not tid:
        raise ValueError("Thiếu 'id' của task.")
    if data.get("stage") is None:
        raise ValueError("Thiếu 'stage' (0..3).")
    new_stage = max(-1, min(3, int(data["stage"])))
    month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    now_iso = dt.datetime.now().isoformat(timespec="seconds")
    today_iso = dt.date.today().isoformat()

    conn = _open_ready_db(cfg)
    try:
        row = conn.execute("SELECT * FROM tasks WHERE id = ?;", (tid,)).fetchone()
        if not row:
            raise ValueError(f"Không tìm thấy task id={tid}.")
        old_stage = int(row["stage"] if row["stage"] is not None else 1)
        act = parse_float(data["act"]) if "act" in data else parse_float(row["act_hours"])
        missed_raw = data.get("missed_req_notes") if "missed_req_notes" in data else data.get("missed_reqs")
        missed_notes = [sanitize_cell(x) for x in (missed_raw or []) if sanitize_cell(x)]

        released_at = row["released_at"]
        release_outcome = row["release_outcome"]
        end_date = row["end_date"]
        if new_stage == 3:
            released_at = now_iso
            if not end_date:
                end_date = today_iso
            release_outcome = "has_missed_reqs" if missed_notes else (sanitize_cell(data.get("release_outcome") or "") or "clean")
        elif new_stage == -1:
            released_at = None
            release_outcome = None
        elif old_stage == 3 and new_stage < 3:
            release_outcome = None

        target_month = row["month_key"] or month_key
        new_db_month = "" if new_stage == -1 else target_month
        with conn:
            conn.execute(
                """UPDATE tasks
                   SET stage = ?, act_hours = ?, stage_entered_at = ?, snooze_until = NULL,
                       released_at = ?, release_outcome = ?, end_date = ?, month_key = ?, updated_at = ?
                   WHERE id = ?;""",
                (new_stage, act, now_iso, released_at, release_outcome, end_date, new_db_month, now_iso, tid),
            )
            if new_stage != old_stage:
                _record_stage_history(conn, "task", tid, STAGE_NAMES.get(old_stage), STAGE_NAMES.get(new_stage), now_iso)
            for note in missed_notes:
                conn.execute(
                    """INSERT INTO missed_reqs (
                           id, source_task_id, project_id, note, status,
                           followup_task_id, last_nudged_at, snooze_until, created_at, resolved_at
                       ) VALUES (?, ?, ?, ?, 'open', NULL, NULL, NULL, ?, NULL);""",
                    (uuid.uuid4().hex[:8], tid, row["project_id"], note, now_iso),
                )
            if old_stage == 3 and 0 <= new_stage < 3:
                _auto_reopen_project_if_needed(conn, row["project_id"], now_iso)
            elif new_stage == 3:
                _touch_project_for_retroactive(conn, row["project_id"], end_date or today_iso)
                _mark_daily_checkin_if_today(conn, parse_date(row["start_date"]), parse_date(end_date or today_iso))
    finally:
        conn.close()

    syncing = maybe_auto_push(target_month, cfg) if new_stage == 3 else False
    return build_state_payload(target_month, cfg, codes=codes, notice=f"Đã chuyển stage -> {STAGE_NAMES[new_stage]}", syncing=syncing)


def handle_convert_missed_req(payload_str, cfg, codes):
    data = json.loads(payload_str)
    req_id = sanitize_cell(data.get("req_id") or "")
    if not req_id:
        raise ValueError("Thiếu 'req_id'.")
    month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    now_iso = dt.datetime.now().isoformat(timespec="seconds")
    today_d = dt.date.today()
    today_iso = today_d.isoformat()

    conn = _open_ready_db(cfg)
    try:
        mr = conn.execute("SELECT * FROM missed_reqs WHERE id = ? AND status = 'open';", (req_id,)).fetchone()
        if not mr:
            raise ValueError(f"Không tìm thấy missed_req đang mở id={req_id}.")
        title = sanitize_cell(data.get("title") or mr["note"])
        est = parse_float(data.get("est"), 0.0)
        code = infer_code(title, data.get("code"), codes)
        dur_tier = "fast_track" if 0 < est <= 21 else "standard"
        new_tid = uuid.uuid4().hex[:8]
        task_month = data.get("month") or month_key_from_date(today_d)

        with conn:
            conn.execute(
                """INSERT INTO tasks (
                       id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                       stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                       release_outcome, last_nudged_at, snooze_until, created_at,
                       kpi_code, nc_cost, start_date, end_date, month_key, updated_at
                   ) VALUES (
                       ?, ?, ?, ?, ?, 'live',
                       1, ?, 0.0, ?, ?, NULL,
                       NULL, NULL, NULL, ?,
                       ?, 0.0, ?, ?, ?, ?
                   );""",
                (
                    new_tid, mr["project_id"], req_id, title, dur_tier,
                    est, now_iso, now_iso, now_iso,
                    code, today_iso, today_iso, task_month, now_iso,
                ),
            )
            _record_stage_history(conn, "task", new_tid, None, STAGE_NAMES[1], now_iso)
            conn.execute(
                "UPDATE missed_reqs SET status = 'converted', followup_task_id = ?, resolved_at = ? WHERE id = ?;",
                (new_tid, now_iso, req_id),
            )
            _auto_reopen_project_if_needed(conn, mr["project_id"], now_iso)
    finally:
        conn.close()

    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã chuyển missed req thành task {new_tid}")


def handle_wont_do_missed_req(payload_str, cfg, codes):
    data = json.loads(payload_str)
    req_id = sanitize_cell(data.get("req_id") or "")
    if not req_id:
        raise ValueError("Thiếu 'req_id'.")
    month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    now_iso = dt.datetime.now().isoformat(timespec="seconds")

    conn = _open_ready_db(cfg)
    try:
        with conn:
            cur = conn.execute(
                "UPDATE missed_reqs SET status = 'wont_do', resolved_at = ? WHERE id = ?;",
                (now_iso, req_id),
            )
            if cur.rowcount == 0:
                raise ValueError(f"Không tìm thấy missed_req id={req_id}.")
    finally:
        conn.close()

    return build_state_payload(month_key, cfg, codes=codes, notice="Đã đánh dấu bỏ qua missed req")


def main():
    cfg = load_config()
    codes = load_codes()
    # Initialize shared SQLite core.db & migrate legacy YYYY-MM.json once on startup
    conn = _open_ready_db(cfg)
    conn.close()

    raw_query = (os.environ.get("PS_QUERY") or (sys.argv[1] if len(sys.argv) > 1 else "")).strip()
    today_month = dt.date.today().strftime("%Y-%m")

    # Cấp 2 Webview: khi PS_QUERY rỗng -> in HTML ra stdout để render Mini-App
    if not raw_query:
        print(render_webview_html(build_state_payload(today_month, cfg, codes=codes)))
        return

    parts = raw_query.split(None, 1)
    cmd = parts[0].lower()
    arg = parts[1].strip() if len(parts) > 1 else ""

    if cmd == "_bg_push":
        handle_bg_push(arg, cfg)
        return

    if cmd in ("state", "list", "kpi"):
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(build_state_payload(m, cfg, codes=codes), ensure_ascii=False))
    elif cmd == "add":
        print(json.dumps(handle_add(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "update":
        print(json.dumps(handle_update(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "delete":
        print(json.dumps(handle_delete(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "set_capacity":
        print(json.dumps(handle_set_capacity(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "set_reviewed":
        print(json.dumps(handle_set_reviewed(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "setup_gsheet":
        print(json.dumps(handle_setup_gsheet(arg, cfg, codes), ensure_ascii=False))
    elif cmd in ("push", "sync"):
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        tasks = load_tasks(m, cfg)
        kpi_tasks = filter_kpi_tasks(tasks)
        push_month_to_gsheet(m, kpi_tasks, cfg)
        set_month_meta(m, dirty=False)
        print(json.dumps(build_state_payload(m, cfg, codes=codes, notice=f"Đã sync {len(kpi_tasks)} tasks lên Sheet"), ensure_ascii=False))
    elif cmd == "auto_push":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        if gsheet_enabled(cfg) and cfg.get("auto_sync_gsheet", True):
            tasks = load_tasks(m, cfg)
            kpi_tasks = filter_kpi_tasks(tasks)
            push_month_to_gsheet(m, kpi_tasks, cfg)
            set_month_meta(m, dirty=False)
            print(json.dumps(build_state_payload(m, cfg, codes=codes, notice=f"Auto-synced {len(kpi_tasks)} tasks"), ensure_ascii=False))
        else:
            print(json.dumps(build_state_payload(m, cfg, codes=codes, syncing=False), ensure_ascii=False))
    elif cmd == "dedup":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(handle_dedup(m, cfg, codes), ensure_ascii=False))
    elif cmd == "pull":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        tasks = pull_month_from_gsheet(m, cfg)
        set_month_meta(m, dirty=False)
        print(json.dumps(build_state_payload(m, cfg, codes=codes, notice=f"Đã tải {len(tasks)} tasks từ Sheet"), ensure_ascii=False))
    elif cmd == "export_csv":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(handle_export_csv(m, cfg, codes), ensure_ascii=False))
    elif cmd == "export_tsv":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(build_state_payload(m, cfg, codes=codes, notice="TSV ready"), ensure_ascii=False))
    elif cmd == "codes":
        print(json.dumps({"codes": codes}, ensure_ascii=False))
    elif cmd == "projects":
        c2 = _open_ready_db(cfg)
        try:
            print(json.dumps({"projects": load_projects_payload(c2)}, ensure_ascii=False))
        finally:
            c2.close()
    elif cmd == "upsert_project":
        print(json.dumps(handle_upsert_project(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "set_stage":
        print(json.dumps(handle_set_stage(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "list_backlog":
        req = json.loads(arg) if arg.startswith("{") else {}
        pid = sanitize_cell(req.get("project_id") or req.get("projectId") or "") or None
        c3 = _open_ready_db(cfg)
        try:
            print(json.dumps({"backlog": load_backlog_tasks(c3, cfg, project_id=pid)}, ensure_ascii=False))
        finally:
            c3.close()
    elif cmd == "start_from_backlog":
        req = json.loads(arg) if arg.startswith("{") else {"id": arg}
        tid = sanitize_cell(req.get("id") or req.get("task_id") or "")
        to_st = max(0, min(1, int(req.get("stage", 1))))
        now_iso = dt.datetime.now().isoformat(timespec="seconds")
        today_iso = dt.date.today().isoformat()
        mk_now = req.get("month") or dt.date.today().strftime("%Y-%m")
        c3 = _open_ready_db(cfg)
        try:
            row = c3.execute("SELECT * FROM tasks WHERE id = ?;", (tid,)).fetchone()
            if not row:
                raise ValueError(f"Không tìm thấy backlog task id={tid}.")
            cols = {r[1] for r in c3.execute("PRAGMA table_info(tasks);").fetchall()}
            with c3:
                if "backlog_nudge_count" in cols:
                    c3.execute(
                        "UPDATE tasks SET stage = ?, start_date = ?, month_key = ?, stage_entered_at = ?, started_at = COALESCE(started_at, ?), backlog_nudge_count = 0, updated_at = ? WHERE id = ?;",
                        (to_st, today_iso, mk_now, now_iso, now_iso, now_iso, tid),
                    )
                else:
                    c3.execute(
                        "UPDATE tasks SET stage = ?, start_date = ?, month_key = ?, stage_entered_at = ?, started_at = COALESCE(started_at, ?), updated_at = ? WHERE id = ?;",
                        (to_st, today_iso, mk_now, now_iso, now_iso, now_iso, tid),
                    )
                _record_stage_history(c3, "task", tid, "backlog", STAGE_NAMES[to_st], now_iso)
                _auto_reopen_project_if_needed(c3, row["project_id"], now_iso)
        finally:
            c3.close()
        print(json.dumps(build_state_payload(mk_now, cfg, codes=codes, notice=f"Đã bắt đầu task từ Backlog"), ensure_ascii=False))
    elif cmd == "drop_backlog_task":
        req = json.loads(arg) if arg.startswith("{") else {"id": arg}
        tid = sanitize_cell(req.get("id") or req.get("task_id") or "")
        mk_now = req.get("month") or today_month
        now_iso = dt.datetime.now().isoformat(timespec="seconds")
        c3 = _open_ready_db(cfg)
        try:
            with c3:
                c3.execute("DELETE FROM tasks WHERE id = ?;", (tid,))
                _record_stage_history(c3, "task", tid, "backlog", "dropped", now_iso)
        finally:
            c3.close()
        print(json.dumps(build_state_payload(mk_now, cfg, codes=codes, notice="Đã bỏ task Backlog"), ensure_ascii=False))
    elif cmd == "convert_missed_req":
        print(json.dumps(handle_convert_missed_req(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "wont_do_missed_req":
        print(json.dumps(handle_wont_do_missed_req(arg, cfg, codes), ensure_ascii=False))
    elif re.match(r"^\d{4}-\d{2}$", raw_query):
        print(render_webview_html(build_state_payload(raw_query, cfg, codes=codes)))
    else:
        raise ValueError(f"Lệnh không hợp lệ: {cmd}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)