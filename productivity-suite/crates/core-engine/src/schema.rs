//! SQLite schema initialization for the Core App Single Source of Truth.

use rusqlite::Connection;

pub const SCHEMA_SQL: &str = r#"
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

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
        .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))
}
