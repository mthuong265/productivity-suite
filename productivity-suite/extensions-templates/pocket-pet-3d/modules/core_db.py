"""Mochi Core Bridge — Shared SQLite core.db v2 + Local Nudge / Check-in / Morning Brief engine."""

import datetime as dt
from datetime import datetime
import json
import sqlite3
import uuid
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "pocket-pet"
SHARED_CORE_DB = Path.home() / ".local" / "share" / "productivity-suite" / "core.db"


def _today_str():
    return dt.date.today().strftime("%Y-%m-%d")


# ============================================================
# MOCHI CORE BRIDGE (Shared SQLite core.db v2 + Local Nudge/Check-in)
# ============================================================
CORE_DB_PATH = DATA_DIR / "mochi_core.json"
CORE_STAGE_NAMES = {-1: "backlog", 0: "research", 1: "in_progress", 2: "finalize", 3: "released"}

def get_shared_core_db(init_schema: bool = True):
    SHARED_CORE_DB.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(SHARED_CORE_DB), timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA foreign_keys = ON;")
    if init_schema:
        ensure_shared_core_schema(conn)
    return conn

def ensure_shared_core_schema(conn):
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
            month_key TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL DEFAULT '',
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
    uv = int(conn.execute("PRAGMA user_version;").fetchone()[0] or 0)
    if uv < 2:
        cols = {r[1] for r in conn.execute("PRAGMA table_info(tasks);").fetchall()}
        alters = [
            ("kpi_code", "TEXT NOT NULL DEFAULT 'DGN-RF'"),
            ("nc_cost", "REAL NOT NULL DEFAULT 0.0"),
            ("start_date", "TEXT"),
            ("end_date", "TEXT"),
            ("month_key", "TEXT NOT NULL DEFAULT ''"),
            ("updated_at", "TEXT NOT NULL DEFAULT ''"),
        ]
        for cname, cdef in alters:
            if cname not in cols:
                conn.execute(f"ALTER TABLE tasks ADD COLUMN {cname} {cdef};")
        conn.execute("""
            UPDATE tasks
            SET
                start_date = COALESCE(start_date, substr(started_at, 1, 10)),
                end_date   = COALESCE(end_date, substr(released_at, 1, 10), substr(started_at, 1, 10)),
                month_key  = CASE WHEN COALESCE(month_key, '') = '' THEN COALESCE(substr(started_at, 1, 7), '') ELSE month_key END,
                updated_at = CASE WHEN COALESCE(updated_at, '') = '' THEN COALESCE(released_at, stage_entered_at, created_at, '') ELSE updated_at END;
        """)
        conn.execute("UPDATE stage_history SET from_state = 'finalize' WHERE from_state = 'upd_doc';")
        conn.execute("UPDATE stage_history SET to_state = 'finalize' WHERE to_state = 'upd_doc';")
        conn.execute("""
            INSERT OR IGNORE INTO projects (
                id, parent_project_id, name, project_type, status,
                status_entered_at, last_activity_at, created_at
            ) VALUES (
                'proj_general', NULL, 'Vận hành chung', 'ongoing', 'active',
                datetime('now', 'localtime'), datetime('now', 'localtime'), datetime('now', 'localtime')
            );
        """)
        conn.execute("DROP INDEX IF EXISTS idx_tasks_month_key;")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key, stage);")
        conn.execute("PRAGMA user_version = 2;")
    else:
        # Ensure composite index (month_key, stage) and proj_general always exist
        idx_cols = [r[2] for r in conn.execute("PRAGMA index_info(idx_tasks_month_key);").fetchall()]
        if idx_cols != ["month_key", "stage"]:
            conn.execute("DROP INDEX IF EXISTS idx_tasks_month_key;")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key, stage);")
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

def _mark_daily_checkin_reported(conn):
    try:
        has_tbl = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='daily_checkins';"
        ).fetchone()
        if has_tbl:
            dkey = dt.date.today().isoformat()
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

def default_core_db():
    return {
        "projects": [],
        "tasks": [],
        "nudge_logs": [],
        "stage_labels": {},
        "closed_groups": {},
        "checkin": {
            "date": _today_str(),
            "morning_asked": False,
            "evening_asked": False,
            "user_reported_today": 0,
            "consecutive_ignored": 0,
        },
    }

def load_core_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    base = default_core_db()
    if CORE_DB_PATH.exists():
        try:
            d = json.loads(CORE_DB_PATH.read_text(encoding="utf-8"))
            if isinstance(d, dict):
                base["nudge_logs"] = d.get("nudge_logs") or []
                base["stage_labels"] = d.get("stage_labels") or {}
                base["closed_groups"] = d.get("closed_groups") or {}
                ck = d.get("checkin") or base["checkin"]
                if ck.get("date") != _today_str():
                    ck["date"] = _today_str()
                    ck["morning_asked"] = False
                    ck["evening_asked"] = False
                    ck["user_reported_today"] = 0
                base["checkin"] = ck
        except Exception:
            pass

    # Load live projects, tasks & open missed_reqs directly from shared core.db (Core v2)
    try:
        conn = get_shared_core_db(init_schema=True)
        try:
            prows = conn.execute(
                "SELECT * FROM projects ORDER BY COALESCE(last_activity_at, created_at) DESC, id ASC;"
            ).fetchall()
            base["projects"] = [
                {
                    "id": r["id"],
                    "name": r["name"],
                    "project_type": r["project_type"] or "finite",
                    "status": r["status"] or "active",
                    "reopen_count": int(r["reopen_count"] or 0),
                    "updated_at": r["last_activity_at"] or r["created_at"] or "",
                }
                for r in prows
            ]
            # Map open missed_reqs by source_task_id
            mr_map = {}
            for mr in conn.execute("SELECT source_task_id, note FROM missed_reqs WHERE status = 'open';").fetchall():
                mr_map.setdefault(mr["source_task_id"], []).append(mr["note"])

            trows = conn.execute(
                """SELECT t.*, COALESCE(p.name, 'Vận hành chung') AS project_name
                   FROM tasks t
                   LEFT JOIN projects p ON p.id = t.project_id
                   ORDER BY
                     CASE WHEN t.stage < 3 THEN 0 ELSE 1 END ASC,
                     COALESCE(t.updated_at, t.released_at, t.created_at, t.start_date) DESC,
                     t.id DESC
                   LIMIT 120;"""
            ).fetchall()
            stage_labels = base.get("stage_labels") or {}
            tasks_out = []
            for r in trows:
                st = int(r["stage"] if r["stage"] is not None else 3)
                tid = r["id"]
                tasks_out.append({
                    "id": tid,
                    "project_id": r["project_id"] or "proj_general",
                    "project_name": r["project_name"] or "Vận hành chung",
                    "title": r["title"] or "",
                    "entry_mode": r["entry_mode"] or ("retroactive" if st >= 3 else "live"),
                    "stage": st,
                    "stage_name": CORE_STAGE_NAMES.get(st, "in_progress"),
                    "stage_label": stage_labels.get(tid) if st == 2 else None,
                    "duration_tier": r["duration_tier"] or "fast_track",
                    "est_hours": float(r["est_hours"]) if r["est_hours"] is not None else None,
                    "act_hours": float(r["act_hours"]) if r["act_hours"] is not None else None,
                    "kpi_code": r["kpi_code"] or "DGN-RF",
                    "nc_cost": float(r["nc_cost"]) if r["nc_cost"] is not None else 0.0,
                    "start_date": r["start_date"] or "",
                    "end_date": r["end_date"] or "",
                    "month_key": r["month_key"] or "",
                    "missed_req_notes": mr_map.get(tid, []),
                    "release_outcome": r["release_outcome"],
                    "created_at": r["created_at"] or "",
                    "updated_at": r["updated_at"] or r["released_at"] or r["created_at"] or "",
                })
            base["tasks"] = tasks_out
        finally:
            conn.close()
    except Exception:
        pass
    return base

def save_core_db(db):
    """Save Mochi-local nudge logs, stage labels, and check-in flags (tasks/projects live in core.db)."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    local_only = {
        "nudge_logs": db.get("nudge_logs") or [],
        "stage_labels": db.get("stage_labels") or {},
        "closed_groups": db.get("closed_groups") or {},
        "checkin": db.get("checkin") or default_core_db()["checkin"],
    }
    CORE_DB_PATH.write_text(json.dumps(local_only, ensure_ascii=False, indent=2), encoding="utf-8")

def _core_upsert_project_and_task(parsed, db):
    """Write Mochi chat-ingested task & project directly into shared SQLite core.db (Core v2)."""
    now_dt = datetime.now()
    now_iso = now_dt.isoformat(timespec="seconds")
    today_iso = now_dt.date().isoformat()

    task_obj = parsed.get("task") if isinstance(parsed.get("task"), dict) else {}
    proj_obj = parsed.get("project") if isinstance(parsed.get("project"), dict) else {}

    def _pick(key, *alts):
        for k in (key, *alts):
            if k in task_obj and task_obj[k] is not None:
                return task_obj[k]
            if k in parsed and parsed[k] is not None:
                return parsed[k]
        return None

    proj_name = str(proj_obj.get("name") or parsed.get("project_name") or "").strip()
    match_pid = proj_obj.get("match_id") or parsed.get("project_match_id") or parsed.get("match_id")
    proj_type = proj_obj.get("project_type") or parsed.get("project_type") or "finite"

    def _opt_hours(val):
        if val is None:
            return None
        if isinstance(val, str) and not val.strip():
            return None
        try:
            return float(val)
        except Exception:
            return None

    raw_stage = _pick("stage")
    raw_act = _pick("act_hours")
    raw_est = _pick("est_hours")
    est_h = _opt_hours(raw_est)
    act_h = _opt_hours(raw_act)
    stage = int(raw_stage) if raw_stage is not None else (3 if (act_h is not None and act_h > 0) else 1)
    stage_label = str(_pick("stage_label") or "").strip() or None
    entry_mode = _pick("entry_mode") or ("retroactive" if stage >= 3 else "live")
    dur_tier = _pick("duration_tier") or ("fast_track" if (est_h is not None and 0 < est_h <= 21) else "standard")
    missed = [str(x).strip() for x in (_pick("missed_req_notes") or []) if str(x).strip()]
    outcome = ("has_missed_reqs" if missed else (_pick("release_outcome") or "clean")) if stage >= 3 else None

    kpi_code = str(_pick("kpi_code", "code") or "DGN-RF").strip() or "DGN-RF"
    raw_nc = _pick("nc_cost")
    nc_cost = float(raw_nc) if raw_nc is not None else 0.0
    raw_start = str(_pick("start_date") or "").strip()[:10]
    start_date = raw_start if len(raw_start) == 10 else ("" if stage == -1 else today_iso)
    raw_end = str(_pick("end_date") or "").strip()[:10]
    end_date = raw_end if len(raw_end) == 10 else (start_date if stage == 3 else None)
    month_key = "" if stage == -1 else (start_date[:7] if len(start_date) >= 7 else now_dt.strftime("%Y-%m"))

    conn = get_shared_core_db(init_schema=True)
    try:
        proj_row = None
        if match_pid:
            proj_row = conn.execute("SELECT * FROM projects WHERE id = ?;", (match_pid,)).fetchone()
        if not proj_row and proj_name and proj_name.lower() not in ("chung", "vận hành chung", "general"):
            proj_row = conn.execute("SELECT * FROM projects WHERE LOWER(name) = LOWER(?);", (proj_name,)).fetchone()
            if not proj_row:
                pid = f"p_{uuid.uuid4().hex[:8]}"
                conn.execute(
                    """INSERT INTO projects (id, parent_project_id, name, project_type, status, status_entered_at, last_activity_at, created_at)
                       VALUES (?, NULL, ?, ?, 'active', ?, ?, ?);""",
                    (pid, proj_name, proj_type, now_iso, now_iso, now_iso),
                )
                proj_row = conn.execute("SELECT * FROM projects WHERE id = ?;", (pid,)).fetchone()
        if not proj_row:
            proj_row = conn.execute("SELECT * FROM projects WHERE id = 'proj_general';").fetchone()

        pid = proj_row["id"]
        pname = proj_row["name"]
        pstatus = proj_row["status"]

        # Project auto-reopen / activity rules (Core v2 spec)
        if 0 <= stage < 3 and pstatus != "active":
            is_closed = str(pstatus).startswith("closed")
            conn.execute(
                """UPDATE projects
                   SET status = 'active', status_entered_at = ?, last_activity_at = ?,
                       reopen_count = reopen_count + ?, closed_at = CASE WHEN ? THEN NULL ELSE closed_at END
                   WHERE id = ?;""",
                (now_iso, now_iso, 1 if is_closed else 0, 1 if is_closed else 0, pid),
            )
            conn.execute(
                "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'project', ?, ?, 'active', ?);",
                (uuid.uuid4().hex[:10], pid, pstatus, now_iso),
            )
        elif pstatus == "active":
            conn.execute("UPDATE projects SET last_activity_at = ? WHERE id = ?;", (now_iso, pid))

        task_id = _pick("task_id", "id")
        existing = conn.execute("SELECT * FROM tasks WHERE id = ?;", (task_id,)).fetchone() if task_id else None
        if not existing:
            raw_title = str(_pick("title") or "").strip()
            if raw_title and stage == -1:
                existing = conn.execute(
                    "SELECT * FROM tasks WHERE project_id = ? AND LOWER(TRIM(title)) = LOWER(?) ORDER BY updated_at DESC LIMIT 1;",
                    (pid, raw_title),
                ).fetchone()
        if existing:
            old_stage = int(existing["stage"] if existing["stage"] is not None else 1)
            existing_est = _opt_hours(existing["est_hours"])
            existing_act = _opt_hours(existing["act_hours"])
            new_est = est_h if est_h is not None else (existing_est if (existing_est is not None and existing_est > 0) else None)
            new_act = act_h if act_h is not None else (existing_act if (existing_act is not None and existing_act > 0) else None)
            new_kpi = kpi_code if _pick("kpi_code", "code") is not None else (existing["kpi_code"] or "DGN-RF")
            new_nc = nc_cost if raw_nc is not None else float(existing["nc_cost"] or 0.0)
            new_start = "" if stage == -1 else (raw_start if len(raw_start) == 10 else (existing["start_date"] or start_date))
            rel_at = None if stage == -1 else (now_iso if stage >= 3 else existing["released_at"])
            if len(raw_end) == 10:
                end_d = raw_end
            elif stage >= 3 and not existing["end_date"]:
                end_d = today_iso
            else:
                end_d = existing["end_date"]
            new_mk = "" if stage == -1 else ((existing["month_key"] or "").strip() or (new_start[:7] if len(new_start) >= 7 else month_key))
            conn.execute(
                """UPDATE tasks
                   SET stage = ?, est_hours = ?, act_hours = ?, stage_entered_at = ?,
                       released_at = ?, release_outcome = COALESCE(?, release_outcome),
                       kpi_code = ?, nc_cost = ?, start_date = ?, end_date = ?, month_key = ?, updated_at = ?
                   WHERE id = ?;""",
                (stage, new_est, new_act, now_iso if stage != old_stage else existing["stage_entered_at"],
                 rel_at, outcome, new_kpi, new_nc, new_start, end_d, new_mk, now_iso, existing["id"]),
            )
            if stage != old_stage:
                if stage == -1:
                    cols = {r[1] for r in conn.execute("PRAGMA table_info(tasks);").fetchall()}
                    if "backlog_nudge_count" in cols:
                        conn.execute("UPDATE tasks SET backlog_nudge_count = 0 WHERE id = ?;", (existing["id"],))
                conn.execute(
                    "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                    (uuid.uuid4().hex[:10], existing["id"], CORE_STAGE_NAMES.get(old_stage, "in_progress"), CORE_STAGE_NAMES.get(stage, "in_progress"), now_iso),
                )
            tid = existing["id"]
        else:
            tid = uuid.uuid4().hex[:8]
            title = str(_pick("title") or "Task mới").strip()
            rel_at = now_iso if stage >= 3 else None
            conn.execute(
                """INSERT INTO tasks (
                       id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                       stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                       release_outcome, created_at, kpi_code, nc_cost, start_date, end_date, month_key, updated_at
                   ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);""",
                (tid, pid, title, dur_tier, entry_mode, stage, est_h, act_h, now_iso, now_iso, rel_at,
                 outcome, now_iso, kpi_code, nc_cost, start_date, end_date, month_key, now_iso),
            )
            conn.execute(
                "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, NULL, ?, ?);",
                (uuid.uuid4().hex[:10], tid, CORE_STAGE_NAMES.get(stage, "in_progress"), now_iso),
            )

        for note in missed:
            conn.execute(
                """INSERT INTO missed_reqs (id, source_task_id, project_id, note, status, created_at)
                   VALUES (?, ?, ?, ?, 'open', ?);""",
                (uuid.uuid4().hex[:8], tid, pid, note, now_iso),
            )

        _mark_daily_checkin_reported(conn)
        conn.commit()

        # Store optional user stage_label locally for stage 2 display
        sl = db.setdefault("stage_labels", {})
        if stage == 2 and stage_label:
            sl[tid] = stage_label
        elif stage != 2 and tid in sl:
            sl.pop(tid, None)

        return tid, {"id": pid, "name": pname}
    finally:
        conn.close()

def _core_mutate_task_or_project(tid=None, pid=None, aid=""):
    """Apply Mochi task/project action directly to shared core.db."""
    now_iso = datetime.now().isoformat(timespec="seconds")
    today_iso = dt.date.today().isoformat()
    conn = get_shared_core_db(init_schema=True)
    try:
        if tid:
            row = conn.execute("SELECT * FROM tasks WHERE id = ?;", (tid,)).fetchone()
            if row:
                cur_st = int(row["stage"] if row["stage"] is not None else 1)
                new_st = cur_st
                if aid == "drop_backlog_task":
                    conn.execute("DELETE FROM tasks WHERE id = ?;", (tid,))
                    conn.execute(
                        "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, 'backlog', 'dropped', ?);",
                        (uuid.uuid4().hex[:10], tid, now_iso),
                    )
                    conn.commit()
                    return
                if aid == "start_from_backlog":
                    new_st = 1
                    mk_now = today_iso[:7]
                    conn.execute(
                        "UPDATE tasks SET stage = ?, stage_entered_at = ?, started_at = COALESCE(started_at, ?), start_date = ?, month_key = ?, updated_at = ? WHERE id = ?;",
                        (new_st, now_iso, now_iso, today_iso, mk_now, now_iso, tid),
                    )
                    conn.execute(
                        "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                        (uuid.uuid4().hex[:10], tid, CORE_STAGE_NAMES.get(cur_st, "backlog"), CORE_STAGE_NAMES.get(new_st, "in_progress"), now_iso),
                    )
                    # Auto-reopen project if closed
                    proj_id_row = row["project_id"]
                    if proj_id_row and proj_id_row != "proj_general":
                        prow_b = conn.execute("SELECT status FROM projects WHERE id = ?;", (proj_id_row,)).fetchone()
                        if prow_b and str(prow_b["status"] or "") != "active":
                            old_ps = str(prow_b["status"])
                            is_cl = old_ps.startswith("closed")
                            conn.execute(
                                "UPDATE projects SET status = 'active', status_entered_at = ?, last_activity_at = ?, reopen_count = reopen_count + ?, closed_at = CASE WHEN ? THEN NULL ELSE closed_at END WHERE id = ?;",
                                (now_iso, now_iso, 1 if is_cl else 0, 1 if is_cl else 0, proj_id_row),
                            )
                    _mark_daily_checkin_reported(conn)
                    conn.commit()
                    return
                if aid == "next_stage":
                    new_st = min(3, cur_st + 1)
                elif aid == "prev_stage":
                    new_st = max(-1, cur_st - 1)
                elif aid in ("release", "release_clean", "release_task"):
                    new_st = 3
                elif aid in ("clear_missed", "create_missed_task", "wont_do"):
                    conn.execute(
                        "UPDATE missed_reqs SET status = 'wont_do', resolved_at = ? WHERE source_task_id = ? AND status = 'open';",
                        (now_iso, tid),
                    )
                    conn.execute("UPDATE tasks SET release_outcome = 'clean', updated_at = ? WHERE id = ?;", (now_iso, tid))
                if new_st != cur_st or aid in ("release", "release_clean", "release_task"):
                    if new_st == -1:
                        rel_at = None
                        end_d = row["end_date"]
                        mk = ""
                    elif cur_st >= 3 and new_st < 3:
                        rel_at = None
                        end_d = row["end_date"]
                        mk = (row["month_key"] or "").strip()
                        if not mk:
                            sd = (row["start_date"] or "").strip()
                            mk = sd[:7] if len(sd) >= 7 else today_iso[:7]
                    else:
                        rel_at = (row["released_at"] or now_iso) if new_st >= 3 else row["released_at"]
                        end_d = today_iso if (new_st >= 3 and not row["end_date"]) else row["end_date"]
                        mk = (row["month_key"] or "").strip()
                        if not mk:
                            sd = (row["start_date"] or "").strip()
                            mk = sd[:7] if len(sd) >= 7 else today_iso[:7]
                    stage_entered = now_iso if new_st != cur_st else row["stage_entered_at"]
                    rel_out = None if (new_st == -1 or (cur_st >= 3 and new_st < 3)) else row["release_outcome"]
                    conn.execute(
                        "UPDATE tasks SET stage = ?, stage_entered_at = ?, released_at = ?, release_outcome = ?, end_date = ?, month_key = ?, updated_at = ? WHERE id = ?;",
                        (new_st, stage_entered, rel_at, rel_out, end_d, mk, now_iso, tid),
                    )
                    if new_st != cur_st:
                        conn.execute(
                            "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'task', ?, ?, ?, ?);",
                            (uuid.uuid4().hex[:10], tid, CORE_STAGE_NAMES.get(cur_st, "in_progress"), CORE_STAGE_NAMES.get(new_st, "in_progress"), now_iso),
                        )
                    if new_st >= 3:
                        _mark_daily_checkin_reported(conn)
                else:
                    conn.execute("UPDATE tasks SET updated_at = ? WHERE id = ?;", (now_iso, tid))
        if pid:
            prow = conn.execute("SELECT * FROM projects WHERE id = ?;", (pid,)).fetchone()
            if prow:
                old_p = prow["status"]
                new_p = None
                if aid == "park_project": new_p = "parked"
                elif aid == "close_project": new_p = "closed_completed"
                elif aid == "reopen_project": new_p = "active"
                elif aid == "drop_project": new_p = "closed_dropped"
                if new_p and new_p != old_p:
                    closed_at = now_iso if new_p.startswith("closed") else None
                    reopen_inc = 1 if (new_p == "active" and str(old_p).startswith("closed")) else 0
                    conn.execute(
                        "UPDATE projects SET status = ?, status_entered_at = ?, last_activity_at = ?, closed_at = ?, reopen_count = reopen_count + ? WHERE id = ?;",
                        (new_p, now_iso, now_iso, closed_at, reopen_inc, pid),
                    )
                    conn.execute(
                        "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at) VALUES (?, 'project', ?, ?, ?, ?);",
                        (uuid.uuid4().hex[:10], pid, old_p, new_p, now_iso),
                    )
        conn.commit()
    finally:
        conn.close()

def is_quiet_hours(now_dt=None):
    dt = now_dt or datetime.now()
    if dt.weekday() >= 5:
        return True
    mins = dt.hour * 60 + dt.minute
    return mins >= 21 * 60 or mins < 8 * 60 + 30

def compute_checkin_due(db, now_dt=None):
    dt = now_dt or datetime.now()
    if dt.weekday() >= 5:
        return None
    ck = db.get("checkin") or {}
    if int(ck.get("consecutive_ignored", 0)) >= 2:
        return None
    mins = dt.hour * 60 + dt.minute
    # Nhắc đầu ngày: lần đầu tiên mở Mochi trong ngày (trước 17:00)
    if mins < 17 * 60 and not ck.get("morning_asked"):
        return "morning"
    # Nhắc cuối ngày: đúng mốc 17:00 (trước Quiet Hours 21:00)
    if 17 * 60 <= mins < 21 * 60 and not ck.get("evening_asked"):
        return "evening"
    return None

def build_morning_brief(db, logs=None, now_dt=None):
    dt = now_dt or datetime.now()
    today_iso = dt.strftime("%Y-%m-%d")
    all_tasks = db.get("tasks", [])
    open_tasks = [t for t in all_tasks if 0 <= int(t.get("stage", 1)) < 3]
    backlog_tasks = [t for t in all_tasks if int(t.get("stage", 1)) == -1]
    nudge_list = logs if logs is not None else apply_stale_check(db)
    pending_nudges = [n for n in nudge_list if n.get("status") in ("unread", "read") and not n.get("stale")]
    sla_task_ids = {
        n.get("task_id")
        for n in pending_nudges
        if n.get("rule_code") in ("fast_track_cap", "task_stuck") and n.get("task_id")
    }

    overdue_tasks = []
    due_today_tasks = []
    missing_est_count = 0
    for t in open_tasks:
        end_d = str(t.get("end_date") or "").strip()[:10]
        tid = t.get("id")
        is_overdue = (bool(end_d) and end_d < today_iso) or (tid in sla_task_ids)
        if is_overdue:
            overdue_tasks.append(t)
        elif end_d and end_d == today_iso:
            due_today_tasks.append(t)
        if float(t.get("est_hours") or 0.0) <= 0.0:
            missing_est_count += 1

    logged_today_count = sum(
        1 for t in all_tasks
        if str(t.get("start_date") or "").strip()[:10] == today_iso
    )
    top_nudge = pending_nudges[0] if pending_nudges else None
    top_nudge_msg = ""
    if top_nudge:
        top_nudge_msg = (
            top_nudge.get("generated_message")
            or top_nudge.get("task_title")
            or top_nudge.get("project_name")
            or ""
        )

    due_mode = compute_checkin_due(db, now_dt=dt)
    brief_mode = due_mode if due_mode in ("morning", "evening") else ("evening" if dt.hour >= 17 else "morning")
    should_show = due_mode in ("morning", "evening")
    return {
        "should_show": should_show,
        "mode": brief_mode,
        "date_key": today_iso,
        "date_label": dt.strftime("%d/%m"),
        "open_count": len(open_tasks),
        "backlog_count": len(backlog_tasks),
        "logged_today_count": logged_today_count,
        "overdue_count": len(overdue_tasks),
        "overdue_titles": [t.get("title") or "Task không tên" for t in overdue_tasks[:2]],
        "due_today_count": len(due_today_tasks),
        "due_today_titles": [t.get("title") or "Task không tên" for t in due_today_tasks[:2]],
        "missing_est_count": missing_est_count,
        "pending_nudge_count": len(pending_nudges),
        "top_nudge_msg": top_nudge_msg,
    }

def apply_stale_check(db):
    tasks_by_id = {t.get("id"): t for t in db.get("tasks", [])}
    projs_by_id = {p.get("id"): p for p in db.get("projects", [])}
    out = []
    for n in db.get("nudge_logs", []):
        item = dict(n)
        if item.get("status") != "resolved":
            tid = item.get("task_id")
            pid = item.get("project_id")
            rc = item.get("rule_code", "")
            stale = False
            if tid and tid in tasks_by_id:
                t = tasks_by_id[tid]
                if rc in ("fast_track_cap", "task_stuck") and int(t.get("stage", 1)) >= 3:
                    stale = True
                if rc == "missed_req_untracked" and not t.get("missed_req_notes"):
                    stale = True
                if rc == "backlog_review" and int(t.get("stage", 1)) != -1:
                    stale = True
            if pid and pid in projs_by_id:
                p = projs_by_id[pid]
                p_st = str(p.get("status") or "")
                if rc in ("project_stale", "project_ready_to_close") and (p_st.startswith("closed") or p_st in ("closed", "dropped")):
                    stale = True
            item["stale"] = stale
            if stale:
                item["resolved_label"] = "Đã được cập nhật"
        out.append(item)
    return out



def build_core_payload(db):
    logs = apply_stale_check(db)
    pending = [n for n in logs if n.get("status") in ("unread", "read") and not n.get("stale")]
    unread = [n for n in pending if n.get("status") == "unread"]
    all_tasks = db.get("tasks", [])[:60]
    open_tasks = [t for t in all_tasks if 0 <= int(t.get("stage", 1)) < 3]
    backlog_tasks = [t for t in all_tasks if int(t.get("stage", 1)) == -1]
    return {
        "existing_projects": db.get("projects", []),
        "open_tasks": open_tasks,
        "backlog_tasks": backlog_tasks,
        "backlog_count": len(backlog_tasks),
        "all_tasks": all_tasks,
        "nudge_logs": logs[:40],
        "pending_nudge": unread[0] if unread else None,
        "unread_count": len(unread),
        "pending_count": len(pending),
        "checkin_due": compute_checkin_due(db),
        "morning_brief": build_morning_brief(db, logs=logs),
        "quiet_hours": is_quiet_hours(),
        "checkin": db.get("checkin", {}),
        "closed_groups": db.get("closed_groups") or {},
    }

