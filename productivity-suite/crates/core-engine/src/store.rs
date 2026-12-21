//! SQLite persistence and Nudge Contract implementation for Core Engine.

use crate::math::{
    add_working_hours, delta_calendar_hours, evaluate_candidates, is_quiet_hours, parse_iso,
    stage_name,
};
use crate::models::{
    EntityCurrentState, ExecuteActionResult, ExecuteNudgeActionPayload, IngestParsedChatPayload,
    IngestResult, KpiSummary, MissedReq, NudgeAction, NudgeCandidate, NudgeLog,
    NudgeLogWithEntity, Project, SlaConfig, Task,
};
use crate::schema::init_schema;
use chrono::{DateTime, Duration, FixedOffset, Local};
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub fn default_db_path() -> PathBuf {
    if let Ok(home) = env::var("HOME") {
        return PathBuf::from(home).join(".local/share/productivity-suite/core.db");
    }
    PathBuf::from("/tmp/productivity_suite_core.db")
}

pub struct CoreEngine {
    db_path: PathBuf,
    conn: Connection,
    config: SlaConfig,
    pending_candidates: HashMap<String, NudgeCandidate>,
}

impl CoreEngine {
    pub fn open(db_path: PathBuf) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create DB directory: {e}"))?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(parent, fs::Permissions::from_mode(0o700));
            }
            // Migrate legacy v1 core_work.db -> core.db if core.db does not exist yet
            if !db_path.exists() {
                let legacy = parent.join("core_work.db");
                if legacy.exists() {
                    let _ = fs::copy(&legacy, &db_path);
                }
            }
        }
        let conn = Connection::open(&db_path)
            .map_err(|e| format!("Failed to open SQLite DB {}: {e}", db_path.display()))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&db_path, fs::Permissions::from_mode(0o600));
        }
        init_schema(&conn)?;
        Ok(Self {
            db_path,
            conn,
            config: SlaConfig::default(),
            pending_candidates: HashMap::new(),
        })
    }

    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory()
            .map_err(|e| format!("Failed to open in-memory SQLite DB: {e}"))?;
        init_schema(&conn)?;
        Ok(Self {
            db_path: PathBuf::from(":memory:"),
            conn,
            config: SlaConfig::default(),
            pending_candidates: HashMap::new(),
        })
    }

    pub fn db_path(&self) -> &Path {
        &self.db_path
    }

    pub fn config(&self) -> &SlaConfig {
        &self.config
    }

    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    fn record_stage_history(
        &self,
        entity_type: &str,
        entity_id: &str,
        from_state: Option<&str>,
        to_state: &str,
        changed_at: &str,
    ) -> Result<(), String> {
        let id = format!("sh_{}", Uuid::new_v4().simple());
        self.conn
            .execute(
                "INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, entity_type, entity_id, from_state, to_state, changed_at],
            )
            .map_err(|e| format!("Failed to insert stage_history: {e}"))?;
        Ok(())
    }

    /// Auto-reopen any closed project that currently has active open tasks (`stage IN (0, 1, 2)`).
    pub fn run_auto_reopen(&self, now_iso: &str) -> Result<usize, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT p.id, p.status FROM projects p
                 WHERE p.status IN ('closed_completed', 'closed_dropped')
                   AND EXISTS (
                     SELECT 1 FROM tasks t WHERE t.project_id = p.id AND t.stage IN (0, 1, 2)
                   )",
            )
            .map_err(|e| format!("Auto-reopen query failed: {e}"))?;

        let rows: Vec<(String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .map_err(|e| format!("Auto-reopen row error: {e}"))?
            .filter_map(Result::ok)
            .collect();

        for (pid, prev_status) in &rows {
            self.conn
                .execute(
                    "UPDATE projects
                     SET status = 'active',
                         status_entered_at = ?1,
                         closed_at = NULL,
                         reopen_count = reopen_count + 1
                     WHERE id = ?2",
                    params![now_iso, pid],
                )
                .map_err(|e| format!("Auto-reopen update failed: {e}"))?;
            self.record_stage_history("project", pid, Some(prev_status), "active", now_iso)?;
        }

        Ok(rows.len())
    }

    pub fn list_projects(&self, status_filter: Option<&str>) -> Result<Vec<Project>, String> {
        let sql = if status_filter.is_some() {
            "SELECT id, parent_project_id, name, project_type, status, status_entered_at,
                    last_activity_at, review_at, closed_at, reopen_count, last_nudged_at,
                    snooze_until, created_at
             FROM projects WHERE status = ?1 ORDER BY last_activity_at DESC"
        } else {
            "SELECT id, parent_project_id, name, project_type, status, status_entered_at,
                    last_activity_at, review_at, closed_at, reopen_count, last_nudged_at,
                    snooze_until, created_at
             FROM projects ORDER BY last_activity_at DESC"
        };
        let mut stmt = self
            .conn
            .prepare(sql)
            .map_err(|e| format!("Failed to prepare list_projects: {e}"))?;

        let map_row = |r: &rusqlite::Row| {
            Ok(Project {
                id: r.get(0)?,
                parent_project_id: r.get(1)?,
                name: r.get(2)?,
                project_type: r.get(3)?,
                status: r.get(4)?,
                status_entered_at: r.get(5)?,
                last_activity_at: r.get(6)?,
                review_at: r.get(7)?,
                closed_at: r.get(8)?,
                reopen_count: r.get(9)?,
                last_nudged_at: r.get(10)?,
                snooze_until: r.get(11)?,
                created_at: r.get(12)?,
            })
        };

        let iter = if let Some(st) = status_filter {
            stmt.query_map(params![st], map_row)
        } else {
            stmt.query_map([], map_row)
        }
        .map_err(|e| format!("Failed to query projects: {e}"))?;

        Ok(iter.filter_map(Result::ok).collect())
    }

    pub fn list_tasks(
        &self,
        project_id: Option<&str>,
        entry_mode: Option<&str>,
    ) -> Result<Vec<Task>, String> {
        let mut sql = String::from(
            "SELECT id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                    stage, est_hours, act_hours, stage_entered_at, started_at, released_at,
                    release_outcome, last_nudged_at, snooze_until, created_at,
                    kpi_code, nc_cost, start_date, end_date, month_key, updated_at,
                    backlog_nudge_count
             FROM tasks WHERE 1=1",
        );
        let mut bind_vals: Vec<String> = Vec::new();
        if let Some(pid) = project_id {
            bind_vals.push(pid.to_string());
            sql.push_str(&format!(" AND project_id = ?{}", bind_vals.len()));
        }
        if let Some(mode) = entry_mode {
            bind_vals.push(mode.to_string());
            sql.push_str(&format!(" AND entry_mode = ?{}", bind_vals.len()));
        }
        sql.push_str(" ORDER BY created_at DESC");

        let mut stmt = self
            .conn
            .prepare(&sql)
            .map_err(|e| format!("Failed to prepare list_tasks: {e}"))?;

        let params_refs: Vec<&dyn rusqlite::ToSql> =
            bind_vals.iter().map(|s| s as &dyn rusqlite::ToSql).collect();

        let rows = stmt
            .query_map(params_refs.as_slice(), |r| {
                Ok(Task {
                    id: r.get(0)?,
                    project_id: r.get(1)?,
                    parent_missed_req_id: r.get(2)?,
                    title: r.get(3)?,
                    duration_tier: r.get(4)?,
                    entry_mode: r.get(5)?,
                    stage: r.get(6)?,
                    est_hours: r.get(7)?,
                    act_hours: r.get(8)?,
                    stage_entered_at: r.get(9)?,
                    started_at: r.get(10)?,
                    released_at: r.get(11)?,
                    release_outcome: r.get(12)?,
                    last_nudged_at: r.get(13)?,
                    snooze_until: r.get(14)?,
                    created_at: r.get(15)?,
                    kpi_code: r.get(16)?,
                    nc_cost: r.get(17)?,
                    start_date: r.get(18)?,
                    end_date: r.get(19)?,
                    month_key: r.get(20)?,
                    updated_at: r.get(21)?,
                    backlog_nudge_count: r.get(22)?,
                })
            })
            .map_err(|e| format!("Failed to query tasks: {e}"))?;

        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn list_backlog(&self, project_id: Option<&str>) -> Result<Vec<Task>, String> {
        let all = self.list_tasks(project_id, None)?;
        Ok(all.into_iter().filter(|t| t.stage == -1).collect())
    }

    pub fn list_missed_reqs(
        &self,
        project_id: Option<&str>,
        status: Option<&str>,
    ) -> Result<Vec<MissedReq>, String> {
        let mut sql = String::from(
            "SELECT id, source_task_id, project_id, note, status, followup_task_id,
                    last_nudged_at, snooze_until, created_at, resolved_at
             FROM missed_reqs WHERE 1=1",
        );
        let mut bind_vals: Vec<String> = Vec::new();
        if let Some(pid) = project_id {
            bind_vals.push(pid.to_string());
            sql.push_str(&format!(" AND project_id = ?{}", bind_vals.len()));
        }
        if let Some(st) = status {
            bind_vals.push(st.to_string());
            sql.push_str(&format!(" AND status = ?{}", bind_vals.len()));
        }
        sql.push_str(" ORDER BY created_at DESC");

        let mut stmt = self
            .conn
            .prepare(&sql)
            .map_err(|e| format!("Failed to prepare list_missed_reqs: {e}"))?;
        let params_refs: Vec<&dyn rusqlite::ToSql> =
            bind_vals.iter().map(|s| s as &dyn rusqlite::ToSql).collect();

        let rows = stmt
            .query_map(params_refs.as_slice(), |r| {
                Ok(MissedReq {
                    id: r.get(0)?,
                    source_task_id: r.get(1)?,
                    project_id: r.get(2)?,
                    note: r.get(3)?,
                    status: r.get(4)?,
                    followup_task_id: r.get(5)?,
                    last_nudged_at: r.get(6)?,
                    snooze_until: r.get(7)?,
                    created_at: r.get(8)?,
                    resolved_at: r.get(9)?,
                })
            })
            .map_err(|e| format!("Failed to query missed_reqs: {e}"))?;

        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn evaluate_heartbeat(
        &mut self,
        now: DateTime<FixedOffset>,
        ignore_quiet_hours: bool,
    ) -> Result<Option<NudgeCandidate>, String> {
        if !ignore_quiet_hours && is_quiet_hours(now, &self.config) {
            return Ok(None);
        }

        let now_iso = now.to_rfc3339();
        self.run_auto_reopen(&now_iso)?;

        let projects = self.list_projects(None)?;
        let tasks = self.list_tasks(None, None)?;
        let missed_reqs = self.list_missed_reqs(None, None)?;

        let Some(cand) = evaluate_candidates(&projects, &tasks, &missed_reqs, now, &self.config)
        else {
            return Ok(None);
        };

        // Mark last_nudged_at (and increment backlog_nudge_count for spaced repetition)
        if cand.rule_code == "backlog_review" {
            let _ = self.conn.execute(
                "UPDATE tasks SET last_nudged_at = ?1, backlog_nudge_count = backlog_nudge_count + 1 WHERE id = ?2",
                params![now_iso, cand.entity.id],
            );
        } else {
            let table = match cand.entity.entity_type.as_str() {
                "task" => "tasks",
                "missed_req" => "missed_reqs",
                "project" => "projects",
                _ => "",
            };
            if !table.is_empty() {
                let sql = format!("UPDATE {table} SET last_nudged_at = ?1 WHERE id = ?2");
                let _ = self.conn.execute(&sql, params![now_iso, cand.entity.id]);
            }
        }

        self.pending_candidates
            .insert(cand.nudge_id.clone(), cand.clone());
        Ok(Some(cand))
    }

    pub fn save_nudge_log(
        &mut self,
        nudge_id: &str,
        generated_message: &str,
        available_actions: &[NudgeAction],
        rule_code: Option<&str>,
        entity_type: Option<&str>,
        entity_id: Option<&str>,
        score: Option<f64>,
        now: DateTime<FixedOffset>,
    ) -> Result<(), String> {
        let cached = self.pending_candidates.remove(nudge_id);
        let final_rule = rule_code
            .map(str::to_string)
            .or_else(|| cached.as_ref().map(|c| c.rule_code.clone()))
            .unwrap_or_else(|| "daily_checkin".to_string());
        let final_etype = entity_type
            .map(str::to_string)
            .or_else(|| cached.as_ref().map(|c| c.entity.entity_type.clone()))
            .unwrap_or_else(|| "system".to_string());
        let final_eid = entity_id
            .map(str::to_string)
            .or_else(|| cached.as_ref().map(|c| c.entity.id.clone()))
            .unwrap_or_else(|| "system".to_string());
        let final_score = score
            .or_else(|| cached.as_ref().map(|c| c.score))
            .unwrap_or(1.0);
        let actions_json = serde_json::to_string(available_actions)
            .map_err(|e| format!("Failed to serialize available_actions: {e}"))?;
        let now_iso = now.to_rfc3339();

        self.conn
            .execute(
                "INSERT OR REPLACE INTO nudge_logs
                 (id, rule_code, entity_type, entity_id, score, generated_message,
                  available_actions_json, status, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'unread', ?8)",
                params![
                    nudge_id,
                    final_rule,
                    final_etype,
                    final_eid,
                    final_score,
                    generated_message,
                    actions_json,
                    now_iso
                ],
            )
            .map_err(|e| format!("Failed to save nudge log: {e}"))?;
        Ok(())
    }

    fn inspect_entity_state(&self, entity_type: &str, entity_id: &str) -> EntityCurrentState {
        match entity_type {
            "task" => {
                let row: Option<(i64,)> = self
                    .conn
                    .query_row(
                        "SELECT stage FROM tasks WHERE id = ?1",
                        params![entity_id],
                        |r| Ok((r.get(0)?,)),
                    )
                    .optional()
                    .unwrap_or(None);
                match row {
                    Some((st,)) => EntityCurrentState {
                        exists: true,
                        status: stage_name(st).to_string(),
                        stage: Some(st),
                        is_stale: st == 3,
                    },
                    None => EntityCurrentState {
                        exists: false,
                        status: "deleted".to_string(),
                        stage: None,
                        is_stale: true,
                    },
                }
            }
            "missed_req" => {
                let row: Option<(String,)> = self
                    .conn
                    .query_row(
                        "SELECT status FROM missed_reqs WHERE id = ?1",
                        params![entity_id],
                        |r| Ok((r.get(0)?,)),
                    )
                    .optional()
                    .unwrap_or(None);
                match row {
                    Some((st,)) => EntityCurrentState {
                        exists: true,
                        is_stale: st != "open",
                        status: st,
                        stage: None,
                    },
                    None => EntityCurrentState {
                        exists: false,
                        status: "deleted".to_string(),
                        stage: None,
                        is_stale: true,
                    },
                }
            }
            "project" => {
                let row: Option<(String,)> = self
                    .conn
                    .query_row(
                        "SELECT status FROM projects WHERE id = ?1",
                        params![entity_id],
                        |r| Ok((r.get(0)?,)),
                    )
                    .optional()
                    .unwrap_or(None);
                match row {
                    Some((st,)) => EntityCurrentState {
                        exists: true,
                        is_stale: st.starts_with("closed_"),
                        status: st,
                        stage: None,
                    },
                    None => EntityCurrentState {
                        exists: false,
                        status: "deleted".to_string(),
                        stage: None,
                        is_stale: true,
                    },
                }
            }
            _ => EntityCurrentState {
                exists: true,
                status: "system".to_string(),
                stage: None,
                is_stale: false,
            },
        }
    }

    pub fn get_nudge_logs(
        &self,
        status_filter: Option<&str>,
        limit: usize,
        offset: usize,
    ) -> Result<Vec<NudgeLogWithEntity>, String> {
        let mut sql = String::from(
            "SELECT id, rule_code, entity_type, entity_id, score, generated_message,
                    available_actions_json, status, action_taken, created_at, read_at, resolved_at
             FROM nudge_logs",
        );
        if status_filter.is_some() {
            sql.push_str(" WHERE status = ?1");
        }
        sql.push_str(" ORDER BY created_at DESC LIMIT ");
        sql.push_str(&limit.max(1).to_string());
        sql.push_str(" OFFSET ");
        sql.push_str(&offset.to_string());

        let mut stmt = self
            .conn
            .prepare(&sql)
            .map_err(|e| format!("Failed to prepare get_nudge_logs: {e}"))?;

        let map_row = |r: &rusqlite::Row| {
            Ok(NudgeLog {
                id: r.get(0)?,
                rule_code: r.get(1)?,
                entity_type: r.get(2)?,
                entity_id: r.get(3)?,
                score: r.get(4)?,
                generated_message: r.get(5)?,
                available_actions_json: r.get(6)?,
                status: r.get(7)?,
                action_taken: r.get(8)?,
                created_at: r.get(9)?,
                read_at: r.get(10)?,
                resolved_at: r.get(11)?,
            })
        };

        let logs: Vec<NudgeLog> = if let Some(st) = status_filter {
            stmt.query_map(params![st], map_row)
        } else {
            stmt.query_map([], map_row)
        }
        .map_err(|e| format!("Failed to query nudge_logs: {e}"))?
        .filter_map(Result::ok)
        .collect();

        Ok(logs
            .into_iter()
            .map(|log| {
                let actions: Vec<NudgeAction> =
                    serde_json::from_str(&log.available_actions_json).unwrap_or_default();
                let entity_state = self.inspect_entity_state(&log.entity_type, &log.entity_id);
                NudgeLogWithEntity {
                    log,
                    available_actions: actions,
                    entity_state,
                }
            })
            .collect())
    }

    pub fn mark_nudge_read(&self, nudge_id: &str, now: DateTime<FixedOffset>) -> Result<bool, String> {
        let now_iso = now.to_rfc3339();
        let changed = self
            .conn
            .execute(
                "UPDATE nudge_logs
                 SET status = CASE WHEN status = 'unread' THEN 'read' ELSE status END,
                     read_at = COALESCE(read_at, ?1)
                 WHERE id = ?2",
                params![now_iso, nudge_id],
            )
            .map_err(|e| format!("Failed to mark nudge read: {e}"))?;
        Ok(changed > 0)
    }

    /// Ingest parsed chat data (supports both `live` and `retroactive` KPI logging).
    pub fn ingest_parsed_chat(
        &self,
        payload: IngestParsedChatPayload,
        now: DateTime<FixedOffset>,
    ) -> Result<IngestResult, String> {
        let now_iso = now.to_rfc3339();
        let today = now.format("%Y-%m-%d").to_string();
        let entry_mode = payload
            .task
            .entry_mode
            .as_deref()
            .unwrap_or("live");
        let is_retro = entry_mode == "retroactive";
        let t_done_iso = payload
            .task
            .done_at
            .as_deref()
            .unwrap_or(&now_iso)
            .to_string();

        // 1. Resolve or create project (default to 'proj_general' when omitted)
        let project_id = match payload.project.as_ref() {
            None => {
                if !is_retro {
                    let _ = self.conn.execute(
                        "UPDATE projects SET last_activity_at = ?1 WHERE id = 'proj_general'",
                        params![now_iso],
                    );
                }
                "proj_general".to_string()
            }
            Some(proj)
                if proj
                    .match_id
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .is_none()
                    && proj.name.trim().is_empty() =>
            {
                if !is_retro {
                    let _ = self.conn.execute(
                        "UPDATE projects SET last_activity_at = ?1 WHERE id = 'proj_general'",
                        params![now_iso],
                    );
                }
                "proj_general".to_string()
            }
            Some(proj) => {
                let existing_project: Option<(String, String, String)> = if let Some(mid) =
                    proj.match_id
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                {
                    self.conn
                        .query_row(
                            "SELECT id, status, last_activity_at FROM projects WHERE id = ?1",
                            params![mid],
                            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                        )
                        .optional()
                        .map_err(|e| format!("Project lookup failed: {e}"))?
                } else {
                    self.conn
                        .query_row(
                            "SELECT id, status, last_activity_at FROM projects WHERE lower(name) = lower(?1) LIMIT 1",
                            params![proj.name.trim()],
                            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                        )
                        .optional()
                        .map_err(|e| format!("Project name lookup failed: {e}"))?
                };

                if let Some((pid, p_status, p_last)) = existing_project {
                    if is_retro {
                        if p_status == "active" {
                            let cur_dt = parse_iso(&p_last);
                            let done_dt = parse_iso(&t_done_iso);
                            if let (Some(c), Some(d)) = (cur_dt, done_dt) {
                                if d > c {
                                    self.conn
                                        .execute(
                                            "UPDATE projects SET last_activity_at = ?1 WHERE id = ?2",
                                            params![t_done_iso, pid],
                                        )
                                        .map_err(|e| format!("Project activity update failed: {e}"))?;
                                }
                            }
                        }
                    } else {
                        self.conn
                            .execute(
                                "UPDATE projects SET last_activity_at = ?1 WHERE id = ?2",
                                params![now_iso, pid],
                            )
                            .map_err(|e| format!("Project activity update failed: {e}"))?;
                    }
                    pid
                } else {
                    let pid = proj
                        .match_id
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string)
                        .unwrap_or_else(|| format!("prj_{}", Uuid::new_v4().simple()));
                    let ptype = proj.project_type.as_deref().unwrap_or("finite");
                    let init_act = if is_retro { &t_done_iso } else { &now_iso };
                    self.conn
                        .execute(
                            "INSERT INTO projects
                             (id, parent_project_id, name, project_type, status, status_entered_at,
                              last_activity_at, created_at)
                             VALUES (?1, ?2, ?3, ?4, 'active', ?5, ?6, ?7)",
                            params![
                                pid,
                                proj.parent_project_id,
                                proj.name.trim(),
                                ptype,
                                now_iso,
                                init_act,
                                now_iso
                            ],
                        )
                        .map_err(|e| format!("Failed to create project: {e}"))?;
                    self.record_stage_history("project", &pid, None, "active", &now_iso)?;
                    pid
                }
            }
        };

        // 2. Update existing task in-place if task_id matches an existing row (prevents cloning),
        //    otherwise insert a new task with v2 fields.
        let requested_tid = payload
            .task
            .task_id
            .as_deref()
            .or(payload.task.id.as_deref())
            .or(payload.task_id.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty());

        let existing_task_row: Option<(
            String,
            String,
            String,
            String,
            i64,
            Option<f64>,
            Option<f64>,
            Option<String>,
            Option<String>,
            String,
            f64,
            Option<String>,
            Option<String>,
            String,
        )> = if let Some(rtid) = requested_tid {
            self.conn
                .query_row(
                    "SELECT id, project_id, title, duration_tier, stage, est_hours, act_hours,
                            released_at, release_outcome, kpi_code, nc_cost, start_date, end_date, month_key
                     FROM tasks WHERE id = ?1",
                    params![rtid],
                    |r| {
                        Ok((
                            r.get(0)?,
                            r.get(1)?,
                            r.get(2)?,
                            r.get(3)?,
                            r.get(4)?,
                            r.get(5)?,
                            r.get(6)?,
                            r.get(7)?,
                            r.get(8)?,
                            r.get(9)?,
                            r.get(10)?,
                            r.get(11)?,
                            r.get(12)?,
                            r.get(13)?,
                        ))
                    },
                )
                .optional()
                .map_err(|e| format!("Task lookup failed: {e}"))?
        } else {
            None
        };

        let (task_id, final_project_id, stage, is_retro_effective) = if let Some((
            ex_id,
            ex_proj_id,
            ex_title,
            ex_dur_tier,
            ex_stage,
            ex_est,
            ex_act,
            ex_rel_at,
            ex_rel_out,
            ex_kpi_code,
            ex_nc_cost,
            ex_start_date,
            ex_end_date,
            ex_month_key,
        )) = existing_task_row
        {
            let target_stage = payload.task.stage.unwrap_or(ex_stage).clamp(-1, 3);
            let is_backlog = target_stage == -1;
            let explicit_proj = payload
                .project
                .as_ref()
                .map(|p| {
                    p.match_id
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .is_some()
                        || !p.name.trim().is_empty()
                })
                .unwrap_or(false);
            let target_proj_id = if explicit_proj {
                project_id.clone()
            } else {
                ex_proj_id
            };
            let target_title = {
                let t = payload.task.title.trim();
                if t.is_empty() { ex_title } else { t.to_string() }
            };
            let target_dur_tier = payload
                .task
                .duration_tier
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .unwrap_or(ex_dur_tier);
            let target_est = payload.task.est_hours.or(ex_est);
            let target_act = payload.task.act_hours.or(ex_act);
            let target_kpi_code = payload
                .task
                .kpi_code
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .unwrap_or(ex_kpi_code);
            let target_nc_cost = payload.task.nc_cost.unwrap_or(ex_nc_cost);

            let (target_rel_at, target_rel_out): (Option<String>, Option<String>) = if is_backlog {
                (None, None)
            } else if target_stage == 3 {
                let rat = ex_rel_at.or_else(|| Some(t_done_iso.clone()));
                let rout = payload
                    .task
                    .release_outcome
                    .clone()
                    .or(ex_rel_out)
                    .or_else(|| {
                        Some(if payload.task.missed_req_notes.is_empty() {
                            "clean".to_string()
                        } else {
                            "has_missed_reqs".to_string()
                        })
                    });
                (rat, rout)
            } else if ex_stage >= 3 && target_stage < 3 {
                (None, payload.task.release_outcome.clone())
            } else {
                (ex_rel_at, payload.task.release_outcome.clone().or(ex_rel_out))
            };

            let (target_sd, target_ed, target_mk): (Option<String>, Option<String>, String) =
                if is_backlog {
                    (None, None, String::new())
                } else {
                    let sd = payload
                        .task
                        .start_date
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string)
                        .or(ex_start_date)
                        .unwrap_or_else(|| today.clone());
                    let ed = payload
                        .task
                        .end_date
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string)
                        .or(ex_end_date)
                        .or_else(|| if target_stage == 3 { Some(today.clone()) } else { None });
                    let mk = if !ex_month_key.trim().is_empty() && payload.task.start_date.is_none() {
                        ex_month_key
                    } else {
                        sd.chars().take(7).collect()
                    };
                    (Some(sd), ed, mk)
                };

            let stage_changed = target_stage != ex_stage;
            self.conn
                .execute(
                    "UPDATE tasks
                     SET project_id = ?1,
                         title = ?2,
                         duration_tier = ?3,
                         stage = ?4,
                         est_hours = ?5,
                         act_hours = ?6,
                         stage_entered_at = CASE WHEN ?7 = 1 THEN ?8 ELSE stage_entered_at END,
                         released_at = ?9,
                         release_outcome = ?10,
                         kpi_code = ?11,
                         nc_cost = ?12,
                         start_date = ?13,
                         end_date = ?14,
                         month_key = ?15,
                         updated_at = ?8
                     WHERE id = ?16",
                    params![
                        target_proj_id,
                        target_title,
                        target_dur_tier,
                        target_stage,
                        target_est,
                        target_act,
                        if stage_changed { 1 } else { 0 },
                        now_iso,
                        target_rel_at,
                        target_rel_out,
                        target_kpi_code,
                        target_nc_cost,
                        target_sd,
                        target_ed,
                        target_mk,
                        ex_id,
                    ],
                )
                .map_err(|e| format!("Failed to update task: {e}"))?;

            if stage_changed {
                self.record_stage_history(
                    "task",
                    &ex_id,
                    Some(stage_name(ex_stage)),
                    stage_name(target_stage),
                    &now_iso,
                )?;
            }

            (ex_id, target_proj_id, target_stage, false)
        } else {
            let task_id = format!("tsk_{}", Uuid::new_v4().simple());
            let duration_tier = payload
                .task
                .duration_tier
                .as_deref()
                .unwrap_or("standard");
            let stage = if is_retro {
                3 // Rule 4.1: retroactive goes straight to stage 3 (released)
            } else {
                payload.task.stage.unwrap_or(1).clamp(-1, 3)
            };
            let is_backlog = stage == -1;
            let released_at: Option<String> = if stage == 3 {
                Some(t_done_iso.clone())
            } else {
                None
            };
            let release_outcome = if stage == 3 {
                Some(
                    payload
                        .task
                        .release_outcome
                        .clone()
                        .unwrap_or_else(|| {
                            if payload.task.missed_req_notes.is_empty() {
                                "clean".to_string()
                            } else {
                                "has_missed_reqs".to_string()
                            }
                        }),
                )
            } else if is_backlog {
                None
            } else {
                payload.task.release_outcome.clone()
            };

            let kpi_code = payload
                .task
                .kpi_code
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("DGN-RF");
            let nc_cost = payload.task.nc_cost.unwrap_or(0.0);
            let (start_date, end_date, month_key): (Option<String>, Option<String>, String) =
                if is_backlog {
                    (None, None, String::new())
                } else {
                    let sd = payload
                        .task
                        .start_date
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string)
                        .unwrap_or_else(|| today.clone());
                    let ed = payload
                        .task
                        .end_date
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                        .map(str::to_string)
                        .or_else(|| if stage == 3 { Some(sd.clone()) } else { None });
                    let mk: String = sd.chars().take(7).collect();
                    (Some(sd), ed, mk)
                };

            self.conn
                .execute(
                    "INSERT INTO tasks
                     (id, project_id, parent_missed_req_id, title, duration_tier, entry_mode, stage,
                      est_hours, act_hours, stage_entered_at, started_at, released_at, release_outcome,
                      created_at, kpi_code, nc_cost, start_date, end_date, month_key, updated_at, backlog_nudge_count)
                     VALUES (?1, ?2, NULL, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, 0)",
                    params![
                        task_id,
                        project_id,
                        payload.task.title,
                        duration_tier,
                        entry_mode,
                        stage,
                        payload.task.est_hours,
                        payload.task.act_hours,
                        now_iso,
                        now_iso,
                        released_at,
                        release_outcome,
                        now_iso,
                        kpi_code,
                        nc_cost,
                        start_date,
                        end_date,
                        month_key,
                        now_iso
                    ],
                )
                .map_err(|e| format!("Failed to insert task: {e}"))?;

            self.record_stage_history("task", &task_id, None, stage_name(stage), &now_iso)?;
            (task_id, project_id, stage, is_retro)
        };
        let project_id = final_project_id;
        let is_retro = is_retro_effective;

        if !is_retro && (0..=2).contains(&stage) {
            self.run_auto_reopen(&now_iso)?;
        }

        // 3. Insert any missed_reqs (Rule 4.4: kept open even for retroactive logging)
        let mut created_missed_req_ids = Vec::new();
        for note in &payload.task.missed_req_notes {
            let trimmed = note.trim();
            if trimmed.is_empty() {
                continue;
            }
            let mrid = format!("mr_{}", Uuid::new_v4().simple());
            self.conn
                .execute(
                    "INSERT INTO missed_reqs (id, source_task_id, project_id, note, status, created_at)
                     VALUES (?1, ?2, ?3, ?4, 'open', ?5)",
                    params![mrid, task_id, project_id, trimmed, now_iso],
                )
                .map_err(|e| format!("Failed to insert missed_req: {e}"))?;
            created_missed_req_ids.push(mrid);
        }

        // 4. Update daily_checkins if requested
        if let Some(meta) = payload.checkin_meta {
            let reported = if meta.mark_reported_today { 1 } else { 0 };
            self.conn
                .execute(
                    "INSERT INTO daily_checkins (date_key, user_reported_today, consecutive_ignored)
                     VALUES (?1, ?2, 0)
                     ON CONFLICT(date_key) DO UPDATE SET
                       user_reported_today = MAX(daily_checkins.user_reported_today, excluded.user_reported_today),
                       consecutive_ignored = CASE WHEN excluded.user_reported_today = 1 THEN 0 ELSE daily_checkins.consecutive_ignored END",
                    params![meta.date_key, reported],
                )
                .map_err(|e| format!("Failed to update daily_checkins: {e}"))?;
        }

        Ok(IngestResult {
            project_id,
            task_id,
            created_missed_req_ids,
        })
    }

    pub fn execute_nudge_action(
        &self,
        payload: ExecuteNudgeActionPayload,
        now: DateTime<FixedOffset>,
    ) -> Result<ExecuteActionResult, String> {
        let now_iso = now.to_rfc3339();
        let today = now.format("%Y-%m-%d").to_string();
        let mut created_task_id: Option<String> = None;
        let msg: String;

        match payload.action_id.as_str() {
            "advance_stage" => {
                let (cur_stage, project_id): (i64, String) = self
                    .conn
                    .query_row(
                        "SELECT stage, project_id FROM tasks WHERE id = ?1",
                        params![payload.entity_id],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .map_err(|e| format!("Task not found: {e}"))?;
                let next_stage = (cur_stage + 1).min(3);
                if next_stage == 3 {
                    self.conn
                        .execute(
                            "UPDATE tasks
                             SET stage = 3, stage_entered_at = ?1, released_at = ?1,
                                 release_outcome = COALESCE(release_outcome, 'clean'),
                                 end_date = COALESCE(end_date, ?2),
                                 month_key = CASE WHEN month_key = '' THEN substr(COALESCE(start_date, ?2), 1, 7) ELSE month_key END,
                                 updated_at = ?1,
                                 snooze_until = NULL
                             WHERE id = ?3",
                            params![now_iso, today, payload.entity_id],
                        )
                        .map_err(|e| format!("Failed to release task: {e}"))?;
                } else {
                    self.conn
                        .execute(
                            "UPDATE tasks
                             SET stage = ?1, stage_entered_at = ?2, updated_at = ?2, snooze_until = NULL
                             WHERE id = ?3",
                            params![next_stage, now_iso, payload.entity_id],
                        )
                        .map_err(|e| format!("Failed to advance stage: {e}"))?;
                }
                self.conn
                    .execute(
                        "UPDATE projects SET last_activity_at = ?1 WHERE id = ?2",
                        params![now_iso, project_id],
                    )
                    .map_err(|e| format!("Failed to update project activity: {e}"))?;
                self.record_stage_history(
                    "task",
                    &payload.entity_id,
                    Some(stage_name(cur_stage)),
                    stage_name(next_stage),
                    &now_iso,
                )?;
                msg = format!("Moved task to {}", stage_name(next_stage));
            }
            "release_task" | "release_clean" => {
                let (cur_stage, project_id): (i64, String) = self
                    .conn
                    .query_row(
                        "SELECT stage, project_id FROM tasks WHERE id = ?1",
                        params![payload.entity_id],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .map_err(|e| format!("Task not found: {e}"))?;

                let act_hours: Option<f64> = payload
                    .params
                    .as_ref()
                    .and_then(|p| p.get("act_hours"))
                    .and_then(|v| v.as_f64());
                let missed_notes: Vec<String> = payload
                    .params
                    .as_ref()
                    .and_then(|p| p.get("missed_req_notes"))
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|x| x.as_str().map(str::trim))
                            .filter(|s| !s.is_empty())
                            .map(str::to_string)
                            .collect()
                    })
                    .unwrap_or_default();

                let outcome = payload
                    .params
                    .as_ref()
                    .and_then(|p| p.get("release_outcome"))
                    .and_then(|v| v.as_str())
                    .map(str::to_string)
                    .unwrap_or_else(|| {
                        if missed_notes.is_empty() {
                            "clean".to_string()
                        } else {
                            "has_missed_reqs".to_string()
                        }
                    });

                self.conn
                    .execute(
                        "UPDATE tasks
                         SET stage = 3,
                             stage_entered_at = ?1,
                             released_at = ?1,
                             release_outcome = ?2,
                             act_hours = COALESCE(?3, act_hours),
                             end_date = COALESCE(end_date, ?4),
                             month_key = CASE WHEN month_key = '' THEN substr(COALESCE(start_date, ?4), 1, 7) ELSE month_key END,
                             updated_at = ?1,
                             snooze_until = NULL
                         WHERE id = ?5",
                        params![now_iso, outcome, act_hours, today, payload.entity_id],
                    )
                    .map_err(|e| format!("Failed to release task: {e}"))?;

                for note in &missed_notes {
                    let mrid = format!("mr_{}", Uuid::new_v4().simple());
                    self.conn
                        .execute(
                            "INSERT INTO missed_reqs (id, source_task_id, project_id, note, status, created_at)
                             VALUES (?1, ?2, ?3, ?4, 'open', ?5)",
                            params![mrid, payload.entity_id, project_id, note, now_iso],
                        )
                        .map_err(|e| format!("Failed to insert missed_req: {e}"))?;
                }

                self.conn
                    .execute(
                        "UPDATE projects SET last_activity_at = ?1 WHERE id = ?2",
                        params![now_iso, project_id],
                    )
                    .map_err(|e| format!("Failed to update project activity: {e}"))?;
                self.record_stage_history(
                    "task",
                    &payload.entity_id,
                    Some(stage_name(cur_stage)),
                    "released",
                    &now_iso,
                )?;
                msg = format!("Released task ({outcome})");
            }
            "convert_missed_req" => {
                let (project_id, note, tier): (String, String, String) = self
                    .conn
                    .query_row(
                        "SELECT m.project_id, m.note, t.duration_tier
                         FROM missed_reqs m
                         JOIN tasks t ON t.id = m.source_task_id
                         WHERE m.id = ?1",
                        params![payload.entity_id],
                        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                    )
                    .map_err(|e| format!("MissedReq not found: {e}"))?;

                let new_tid = format!("tsk_{}", Uuid::new_v4().simple());
                let month_key: String = today.chars().take(7).collect();
                self.conn
                    .execute(
                        "INSERT INTO tasks
                         (id, project_id, parent_missed_req_id, title, duration_tier, entry_mode,
                          stage, stage_entered_at, started_at, created_at,
                          kpi_code, nc_cost, start_date, end_date, month_key, updated_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, 'live', 1, ?6, ?6, ?6, 'DGN-RF', 0.0, ?7, NULL, ?8, ?6)",
                        params![new_tid, project_id, payload.entity_id, note, tier, now_iso, today, month_key],
                    )
                    .map_err(|e| format!("Failed to create follow-up task: {e}"))?;

                self.conn
                    .execute(
                        "UPDATE missed_reqs
                         SET status = 'converted', followup_task_id = ?1, resolved_at = ?2
                         WHERE id = ?3",
                        params![new_tid, now_iso, payload.entity_id],
                    )
                    .map_err(|e| format!("Failed to update missed_req: {e}"))?;
                self.record_stage_history("task", &new_tid, None, "in_progress", &now_iso)?;
                self.run_auto_reopen(&now_iso)?;
                created_task_id = Some(new_tid);
                msg = "Converted missed requirement into follow-up task".to_string();
            }
            "wont_do_missed_req" => {
                let changed = self
                    .conn
                    .execute(
                        "UPDATE missed_reqs SET status = 'wont_do', resolved_at = ?1 WHERE id = ?2",
                        params![now_iso, payload.entity_id],
                    )
                    .map_err(|e| format!("Failed to update missed_req: {e}"))?;
                if changed == 0 {
                    return Err("MissedReq not found.".to_string());
                }
                msg = "Marked missed requirement as Won't Do".to_string();
            }
            "close_project" | "drop_project" => {
                let next_status = if payload.action_id == "close_project" {
                    "closed_completed"
                } else {
                    "closed_dropped"
                };
                let prev_status: String = self
                    .conn
                    .query_row(
                        "SELECT status FROM projects WHERE id = ?1",
                        params![payload.entity_id],
                        |r| r.get(0),
                    )
                    .map_err(|e| format!("Project not found: {e}"))?;
                self.conn
                    .execute(
                        "UPDATE projects
                         SET status = ?1, status_entered_at = ?2, closed_at = ?2, snooze_until = NULL
                         WHERE id = ?3",
                        params![next_status, now_iso, payload.entity_id],
                    )
                    .map_err(|e| format!("Failed to close project: {e}"))?;
                self.record_stage_history(
                    "project",
                    &payload.entity_id,
                    Some(&prev_status),
                    next_status,
                    &now_iso,
                )?;
                msg = format!("Project marked {next_status}");
            }
            "park_project" => {
                let prev_status: String = self
                    .conn
                    .query_row(
                        "SELECT status FROM projects WHERE id = ?1",
                        params![payload.entity_id],
                        |r| r.get(0),
                    )
                    .map_err(|e| format!("Project not found: {e}"))?;
                self.conn
                    .execute(
                        "UPDATE projects
                         SET status = 'parked', status_entered_at = ?1, snooze_until = NULL
                         WHERE id = ?2",
                        params![now_iso, payload.entity_id],
                    )
                    .map_err(|e| format!("Failed to park project: {e}"))?;
                self.record_stage_history(
                    "project",
                    &payload.entity_id,
                    Some(&prev_status),
                    "parked",
                    &now_iso,
                )?;
                msg = "Project parked".to_string();
            }
            "reopen_project" => {
                let prev_status: String = self
                    .conn
                    .query_row(
                        "SELECT status FROM projects WHERE id = ?1",
                        params![payload.entity_id],
                        |r| r.get(0),
                    )
                    .map_err(|e| format!("Project not found: {e}"))?;
                self.conn
                    .execute(
                        "UPDATE projects
                         SET status = 'active', status_entered_at = ?1, last_activity_at = ?1,
                             closed_at = NULL, reopen_count = reopen_count + 1, snooze_until = NULL
                         WHERE id = ?2",
                        params![now_iso, payload.entity_id],
                    )
                    .map_err(|e| format!("Failed to reopen project: {e}"))?;
                self.record_stage_history(
                    "project",
                    &payload.entity_id,
                    Some(&prev_status),
                    "active",
                    &now_iso,
                )?;
                msg = "Project reopened".to_string();
            }
            "snooze" => {
                let hours = payload
                    .params
                    .as_ref()
                    .and_then(|p| p.get("hours"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(4.0);
                let use_working = payload.entity_type == "task" && hours <= 12.0;
                let until_dt = if use_working {
                    add_working_hours(now, hours, &self.config)
                } else {
                    now + Duration::seconds((hours * 3600.0).round() as i64)
                };
                let until_iso = until_dt.to_rfc3339();
                let table = match payload.entity_type.as_str() {
                    "task" => "tasks",
                    "missed_req" => "missed_reqs",
                    "project" => "projects",
                    other => return Err(format!("Cannot snooze entity_type '{other}'")),
                };
                let sql = if payload.entity_type == "task" {
                    "UPDATE tasks SET snooze_until = ?1, updated_at = ?2 WHERE id = ?3".to_string()
                } else {
                    format!("UPDATE {table} SET snooze_until = ?1 WHERE id = ?2")
                };
                let changed = if payload.entity_type == "task" {
                    self.conn
                        .execute(&sql, params![until_iso, now_iso, payload.entity_id])
                } else {
                    self.conn
                        .execute(&sql, params![until_iso, payload.entity_id])
                }
                .map_err(|e| format!("Snooze failed: {e}"))?;
                if changed == 0 {
                    return Err("Target entity not found for snooze.".to_string());
                }
                msg = format!("Snoozed until {until_iso}");
            }
            "start_from_backlog" => {
                let (cur_stage, project_id): (i64, String) = self
                    .conn
                    .query_row(
                        "SELECT stage, project_id FROM tasks WHERE id = ?1",
                        params![payload.entity_id],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .map_err(|e| format!("Task not found: {e}"))?;
                let target_stage = payload
                    .params
                    .as_ref()
                    .and_then(|p| p.get("stage"))
                    .and_then(|v| v.as_i64())
                    .filter(|s| *s == 0 || *s == 1)
                    .unwrap_or(1);
                let month_key: String = today.chars().take(7).collect();
                self.conn
                    .execute(
                        "UPDATE tasks
                         SET stage = ?1,
                             started_at = ?2,
                             stage_entered_at = ?2,
                             start_date = ?3,
                             month_key = ?4,
                             updated_at = ?2,
                             snooze_until = NULL,
                             backlog_nudge_count = 0
                         WHERE id = ?5",
                        params![target_stage, now_iso, today, month_key, payload.entity_id],
                    )
                    .map_err(|e| format!("Failed to start backlog task: {e}"))?;
                self.conn
                    .execute(
                        "UPDATE projects SET last_activity_at = ?1 WHERE id = ?2",
                        params![now_iso, project_id],
                    )
                    .map_err(|e| format!("Failed to update project activity: {e}"))?;
                self.record_stage_history(
                    "task",
                    &payload.entity_id,
                    Some(stage_name(cur_stage)),
                    stage_name(target_stage),
                    &now_iso,
                )?;
                self.run_auto_reopen(&now_iso)?;
                msg = format!("Started backlog task in {}", stage_name(target_stage));
            }
            "drop_backlog_task" => {
                let cur_stage: i64 = self
                    .conn
                    .query_row(
                        "SELECT stage FROM tasks WHERE id = ?1",
                        params![payload.entity_id],
                        |r| r.get(0),
                    )
                    .map_err(|e| format!("Task not found: {e}"))?;
                self.conn
                    .execute("DELETE FROM tasks WHERE id = ?1", params![payload.entity_id])
                    .map_err(|e| format!("Failed to drop backlog task: {e}"))?;
                self.record_stage_history(
                    "task",
                    &payload.entity_id,
                    Some(stage_name(cur_stage)),
                    "dropped",
                    &now_iso,
                )?;
                msg = "Dropped task from Backlog".to_string();
            }
            other => return Err(format!("Unsupported nudge action: {other}")),
        }

        if let Some(nid) = payload.nudge_id.as_deref() {
            let _ = self.conn.execute(
                "UPDATE nudge_logs
                 SET status = 'resolved', action_taken = ?1, resolved_at = ?2,
                     read_at = COALESCE(read_at, ?2)
                 WHERE id = ?3",
                params![payload.action_id, now_iso, nid],
            );
        }

        Ok(ExecuteActionResult {
            ok: true,
            action_id: payload.action_id,
            entity_type: payload.entity_type,
            entity_id: payload.entity_id,
            created_task_id,
            message: msg,
        })
    }

    /// KPI Summary separating total KPI throughput (live + retroactive) from live-only SLA lead time.
    pub fn get_kpi_summary(
        &self,
        from_iso: Option<&str>,
        to_iso: Option<&str>,
    ) -> Result<KpiSummary, String> {
        let tasks = self.list_tasks(None, None)?;
        let from_dt = from_iso.and_then(parse_iso);
        let to_dt = to_iso.and_then(parse_iso);

        let filtered: Vec<&Task> = tasks
            .iter()
            .filter(|t| {
                // Backlog tasks (stage == -1) are strictly excluded from KPI & SLA stats
                if t.stage == -1 {
                    return false;
                }
                let ref_iso = t.released_at.as_deref().unwrap_or(&t.created_at);
                let Some(ref_dt) = parse_iso(ref_iso) else {
                    return true;
                };
                if let Some(f) = from_dt {
                    if ref_dt < f {
                        return false;
                    }
                }
                if let Some(to) = to_dt {
                    if ref_dt > to {
                        return false;
                    }
                }
                true
            })
            .collect();

        let total_tasks = filtered.len();
        let live_tasks = filtered.iter().filter(|t| t.entry_mode == "live").count();
        let retroactive_tasks = filtered
            .iter()
            .filter(|t| t.entry_mode == "retroactive")
            .count();
        let released: Vec<&&Task> = filtered.iter().filter(|t| t.stage == 3).collect();
        let released_tasks = released.len();

        let total_est_hours: f64 = filtered.iter().filter_map(|t| t.est_hours).sum();
        let total_act_hours: f64 = filtered.iter().filter_map(|t| t.act_hours).sum();

        let within_21h_count = released
            .iter()
            .filter(|t| {
                t.act_hours
                    .or(t.est_hours)
                    .map(|h| h <= 21.0)
                    .unwrap_or(false)
            })
            .count();
        let within_21h_rate = if released_tasks > 0 {
            ((within_21h_count as f64) / (released_tasks as f64) * 1000.0).round() / 10.0
        } else {
            0.0
        };

        let mut live_lead_sum = 0.0;
        let mut live_lead_count = 0usize;
        for t in &released {
            if t.entry_mode != "live" {
                continue;
            }
            if let (Some(s), Some(r)) = (
                parse_iso(&t.started_at),
                t.released_at.as_deref().and_then(parse_iso),
            ) {
                live_lead_sum += delta_calendar_hours(s, r);
                live_lead_count += 1;
            }
        }
        let live_avg_lead_hours = if live_lead_count > 0 {
            (live_lead_sum / (live_lead_count as f64) * 100.0).round() / 100.0
        } else {
            0.0
        };

        let open_missed_reqs = self.list_missed_reqs(None, Some("open"))?.len();

        Ok(KpiSummary {
            total_tasks,
            live_tasks,
            retroactive_tasks,
            released_tasks,
            total_est_hours,
            total_act_hours,
            within_21h_count,
            within_21h_rate,
            live_avg_lead_hours,
            open_missed_reqs,
        })
    }
}

pub fn now_fixed() -> DateTime<FixedOffset> {
    Local::now().fixed_offset()
}
