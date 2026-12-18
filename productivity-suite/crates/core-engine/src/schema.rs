//! SQLite schema initialization for the Core App Single Source of Truth.

use rusqlite::Connection;

pub const SCHEMA_SQL: &str = r#"
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;

-- 1. Projects
CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    parent_project_id TEXT REFERENCES projects(id),
    name TEXT NOT NULL,
    project_type TEXT NOT NULL DEFAULT 'finite'
        CHECK (project_type IN ('finite', 'ongoing')),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'parked', 'closed_completed', 'closed_dropped')),
    status_entered_at TEXT NOT NULL,
    last_activity_at TEXT NOT NULL,
    review_at TEXT,
    closed_at TEXT,
    reopen_count INTEGER NOT NULL DEFAULT 0,
    last_nudged_at TEXT,
    snooze_until TEXT,
    created_at TEXT NOT NULL
);

-- 2. Tasks
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_missed_req_id TEXT,
    title TEXT NOT NULL,
    duration_tier TEXT NOT NULL DEFAULT 'standard'
        CHECK (duration_tier IN ('fast_track', 'standard')),
    entry_mode TEXT NOT NULL DEFAULT 'live'
        CHECK (entry_mode IN ('live', 'retroactive')),
    stage INTEGER NOT NULL DEFAULT 1
        CHECK (stage IN (0, 1, 2, 3)),
    est_hours REAL,
    act_hours REAL,
    stage_entered_at TEXT NOT NULL,
    started_at TEXT NOT NULL,
    released_at TEXT,
    release_outcome TEXT
        CHECK (release_outcome IS NULL OR release_outcome IN ('clean', 'has_missed_reqs')),
    last_nudged_at TEXT,
    snooze_until TEXT,
    created_at TEXT NOT NULL
);

-- 3. Missed Requirements
CREATE TABLE IF NOT EXISTS missed_reqs (
    id TEXT PRIMARY KEY,
    source_task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    note TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'converted', 'wont_do')),
    followup_task_id TEXT REFERENCES tasks(id),
    last_nudged_at TEXT,
    snooze_until TEXT,
    created_at TEXT NOT NULL,
    resolved_at TEXT
);

-- 4. Stage History
CREATE TABLE IF NOT EXISTS stage_history (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('project', 'task')),
    entity_id TEXT NOT NULL,
    from_state TEXT,
    to_state TEXT NOT NULL,
    changed_at TEXT NOT NULL
);

-- 5. Nudge Logs
CREATE TABLE IF NOT EXISTS nudge_logs (
    id TEXT PRIMARY KEY,
    rule_code TEXT NOT NULL
        CHECK (rule_code IN (
            'task_stuck',
            'fast_track_cap',
            'missed_req_untracked',
            'project_stale',
            'project_ready_to_close',
            'daily_checkin'
        )),
    entity_type TEXT NOT NULL CHECK (entity_type IN ('project', 'task', 'missed_req', 'system')),
    entity_id TEXT NOT NULL,
    score REAL NOT NULL,
    generated_message TEXT NOT NULL,
    available_actions_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unread'
        CHECK (status IN ('unread', 'read', 'resolved', 'dismissed')),
    action_taken TEXT,
    created_at TEXT NOT NULL,
    read_at TEXT,
    resolved_at TEXT
);

-- 6. Daily Check-ins
CREATE TABLE IF NOT EXISTS daily_checkins (
    date_key TEXT PRIMARY KEY,
    morning_asked_at TEXT,
    evening_asked_at TEXT,
    user_reported_today INTEGER NOT NULL DEFAULT 0,
    consecutive_ignored INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status, last_activity_at);
CREATE INDEX IF NOT EXISTS idx_tasks_active ON tasks(project_id, stage, stage_entered_at);
CREATE INDEX IF NOT EXISTS idx_missed_reqs_open ON missed_reqs(project_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_nudge_logs_status ON nudge_logs(status, created_at DESC);
"#;

pub fn init_schema(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(SCHEMA_SQL)
        .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))?;
    run_migrations(conn)
}

fn has_column(conn: &Connection, table: &str, column: &str) -> Result<bool, String> {
    let mut stmt = conn
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(|e| format!("Failed to inspect table {table}: {e}"))?;
    let cols: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))
        .map_err(|e| format!("Failed to read table_info({table}): {e}"))?
        .filter_map(Result::ok)
        .collect();
    Ok(cols.iter().any(|c| c == column))
}

pub fn run_migrations(conn: &Connection) -> Result<(), String> {
    let user_version: i64 = conn
        .query_row("PRAGMA user_version;", [], |r| r.get(0))
        .map_err(|e| format!("Failed to read PRAGMA user_version: {e}"))?;

    if user_version < 2 {
        let mut alter_stmts = String::new();
        let columns = [
            ("kpi_code", "TEXT NOT NULL DEFAULT 'DGN-RF'"),
            ("nc_cost", "REAL NOT NULL DEFAULT 0.0"),
            ("start_date", "TEXT"),
            ("end_date", "TEXT"),
            ("month_key", "TEXT NOT NULL DEFAULT ''"),
            ("updated_at", "TEXT NOT NULL DEFAULT ''"),
        ];
        for (col, def) in columns {
            if !has_column(conn, "tasks", col)? {
                alter_stmts.push_str(&format!("ALTER TABLE tasks ADD COLUMN {col} {def};\n"));
            }
        }

        let migration_sql = format!(
            r#"
BEGIN TRANSACTION;
{alter_stmts}
UPDATE tasks
SET
    start_date = COALESCE(start_date, substr(started_at, 1, 10)),
    end_date   = COALESCE(end_date, substr(released_at, 1, 10), substr(started_at, 1, 10)),
    month_key  = CASE WHEN month_key = '' THEN substr(started_at, 1, 7) ELSE month_key END,
    updated_at = CASE WHEN updated_at = '' THEN COALESCE(released_at, stage_entered_at, created_at) ELSE updated_at END;

UPDATE stage_history SET from_state = 'finalize' WHERE from_state = 'upd_doc';
UPDATE stage_history SET to_state   = 'finalize' WHERE to_state   = 'upd_doc';

INSERT OR IGNORE INTO projects (
    id, parent_project_id, name, project_type, status,
    status_entered_at, last_activity_at, created_at
) VALUES (
    'proj_general', NULL, 'Vận hành chung', 'ongoing', 'active',
    datetime('now', 'localtime'), datetime('now', 'localtime'), datetime('now', 'localtime')
);

CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key, stage);

PRAGMA user_version = 2;
COMMIT;
"#
        );

        if let Err(e) = conn.execute_batch(&migration_sql) {
            let _ = conn.execute_batch("ROLLBACK;");
            return Err(format!("Failed to run Migration v2: {e}"));
        }
    }

    let user_version: i64 = conn
        .query_row("PRAGMA user_version;", [], |r| r.get(0))
        .map_err(|e| format!("Failed to read PRAGMA user_version: {e}"))?;

    if user_version < 3 {
        let has_backlog_col = has_column(conn, "tasks", "backlog_nudge_count")?;
        let backlog_sel = if has_backlog_col {
            "backlog_nudge_count"
        } else {
            "0"
        };

        let migration_v3_sql = format!(
            r#"
PRAGMA foreign_keys = OFF;
BEGIN TRANSACTION;

CREATE TABLE tasks_v3 (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_missed_req_id TEXT,
    title TEXT NOT NULL,
    duration_tier TEXT NOT NULL DEFAULT 'standard'
        CHECK (duration_tier IN ('fast_track', 'standard')),
    entry_mode TEXT NOT NULL DEFAULT 'live'
        CHECK (entry_mode IN ('live', 'retroactive')),
    stage INTEGER NOT NULL DEFAULT 1
        CHECK (stage IN (-1, 0, 1, 2, 3)),
    est_hours REAL,
    act_hours REAL,
    stage_entered_at TEXT NOT NULL,
    started_at TEXT NOT NULL,
    released_at TEXT,
    release_outcome TEXT
        CHECK (release_outcome IS NULL OR release_outcome IN ('clean', 'has_missed_reqs')),
    last_nudged_at TEXT,
    snooze_until TEXT,
    created_at TEXT NOT NULL,
    kpi_code TEXT NOT NULL DEFAULT 'DGN-RF',
    nc_cost REAL NOT NULL DEFAULT 0.0,
    start_date TEXT,
    end_date TEXT,
    month_key TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT '',
    backlog_nudge_count INTEGER NOT NULL DEFAULT 0
);

INSERT INTO tasks_v3 (
    id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
    stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
    release_outcome, last_nudged_at, snooze_until, created_at,
    kpi_code, nc_cost, start_date, end_date, month_key, updated_at, backlog_nudge_count
)
SELECT
    id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
    stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
    release_outcome, last_nudged_at, snooze_until, created_at,
    kpi_code, nc_cost, start_date, end_date, month_key, updated_at, {backlog_sel}
FROM tasks;

DROP TABLE tasks;
ALTER TABLE tasks_v3 RENAME TO tasks;

CREATE INDEX IF NOT EXISTS idx_tasks_active ON tasks(project_id, stage, stage_entered_at);
CREATE INDEX IF NOT EXISTS idx_tasks_month_key ON tasks(month_key, stage);
CREATE INDEX IF NOT EXISTS idx_tasks_backlog ON tasks(stage, project_id);

CREATE TABLE nudge_logs_v3 (
    id TEXT PRIMARY KEY,
    rule_code TEXT NOT NULL
        CHECK (rule_code IN (
            'task_stuck',
            'fast_track_cap',
            'missed_req_untracked',
            'project_stale',
            'project_ready_to_close',
            'daily_checkin',
            'backlog_review'
        )),
    entity_type TEXT NOT NULL CHECK (entity_type IN ('project', 'task', 'missed_req', 'system')),
    entity_id TEXT NOT NULL,
    score REAL NOT NULL,
    generated_message TEXT NOT NULL,
    available_actions_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unread'
        CHECK (status IN ('unread', 'read', 'resolved', 'dismissed')),
    action_taken TEXT,
    created_at TEXT NOT NULL,
    read_at TEXT,
    resolved_at TEXT
);

INSERT INTO nudge_logs_v3 (
    id, rule_code, entity_type, entity_id, score, generated_message,
    available_actions_json, status, action_taken, created_at, read_at, resolved_at
)
SELECT
    id, rule_code, entity_type, entity_id, score, generated_message,
    available_actions_json, status, action_taken, created_at, read_at, resolved_at
FROM nudge_logs;

DROP TABLE nudge_logs;
ALTER TABLE nudge_logs_v3 RENAME TO nudge_logs;

CREATE INDEX IF NOT EXISTS idx_nudge_logs_status ON nudge_logs(status, created_at DESC);

PRAGMA user_version = 3;
COMMIT;
PRAGMA foreign_keys = ON;
"#
        );

        if let Err(e) = conn.execute_batch(&migration_v3_sql) {
            let _ = conn.execute_batch("ROLLBACK; PRAGMA foreign_keys = ON;");
            return Err(format!("Failed to run Migration v3: {e}"));
        }
    }

    Ok(())
}
