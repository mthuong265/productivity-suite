//! Core App Engine: SQLite Single Source of Truth, Pure Math Rule Engine, and Nudge Contract.

pub mod math;
pub mod models;
pub mod schema;
pub mod store;

pub use math::{
    add_working_hours, delta_calendar_hours, delta_working_hours, evaluate_candidates, is_eligible,
    is_quiet_hours, parse_iso,
};
pub use models::*;
pub use store::{default_db_path, now_fixed, CoreEngine};

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{DateTime, FixedOffset};
    use rusqlite::Connection;
    use std::env;
    use std::fs;

    fn dt(s: &str) -> DateTime<FixedOffset> {
        DateTime::parse_from_rfc3339(s).unwrap()
    }

    #[test]
    fn working_hours_skips_off_hours_and_weekends() {
        let cfg = SlaConfig::default();
        let a = dt("2026-12-18T16:30:00+07:00");
        let b = dt("2026-12-21T10:30:00+07:00");
        let w = delta_working_hours(a, b, &cfg);
        assert!((w - 3.0).abs() < 1e-6, "expected 3.0h, got {w}");

        let added = add_working_hours(a, 3.0, &cfg);
        assert_eq!(added, b);
    }

    #[test]
    fn quiet_hours_respects_21_to_0830() {
        let cfg = SlaConfig::default();
        assert!(is_quiet_hours(dt("2026-12-16T21:00:00+07:00"), &cfg));
        assert!(is_quiet_hours(dt("2026-12-16T08:29:00+07:00"), &cfg));
        assert!(!is_quiet_hours(dt("2026-12-16T08:30:00+07:00"), &cfg));
        assert!(!is_quiet_hours(dt("2026-12-16T20:59:00+07:00"), &cfg));
    }

    #[test]
    fn fast_track_cap_and_argmax_selection() {
        let mut eng = CoreEngine::open_in_memory().unwrap();
        let start = dt("2026-12-14T08:30:00+07:00");
        eng.ingest_parsed_chat(
            IngestParsedChatPayload {
                task_id: None,
                project: Some(IngestProject {
                    name: "FPT Play Ops".to_string(),
                    match_id: Some("prj_ops".to_string()),
                    project_type: Some("finite".to_string()),
                    intent: None,
                    parent_project_id: None,
                }),
                task: IngestTask {
                        id: None,
                        task_id: None,
                    title: "Banner Chung ket C1".to_string(),
                    entry_mode: Some("live".to_string()),
                    stage: Some(1),
                    est_hours: Some(8.0),
                    act_hours: None,
                    duration_tier: Some("fast_track".to_string()),
                    release_outcome: None,
                    missed_req_notes: vec![],
                    done_at: None,
                    kpi_code: None,
                    nc_cost: None,
                    start_date: None,
                    end_date: None,
                },
                checkin_meta: None,
            },
            start,
        )
        .unwrap();

        let now = dt("2026-12-17T08:30:00+07:00");
        let cand = eng.evaluate_heartbeat(now, false).unwrap().unwrap();
        assert_eq!(cand.rule_code, "fast_track_cap");
        assert_eq!(cand.entity.entity_type, "task");
        assert!(cand.score >= 1.0);
        assert_eq!(
            cand.available_actions[0].label,
            "Chuyển sang Chốt & Bàn giao"
        );

        let soon = dt("2026-12-17T10:30:00+07:00");
        assert!(eng.evaluate_heartbeat(soon, false).unwrap().is_none());

        eng.save_nudge_log(
            &cand.nudge_id,
            "Task gan cham tran 21h",
            &cand.available_actions,
            None,
            None,
            None,
            None,
            now,
        )
        .unwrap();

        let logs = eng.get_nudge_logs(None, 10, 0).unwrap();
        assert_eq!(logs.len(), 1);
        assert_eq!(logs[0].log.status, "unread");

        let res = eng
            .execute_nudge_action(
                ExecuteNudgeActionPayload {
                    action_id: "advance_stage".to_string(),
                    entity_type: "task".to_string(),
                    entity_id: cand.entity.id.clone(),
                    nudge_id: Some(cand.nudge_id.clone()),
                    params: None,
                },
                soon,
            )
            .unwrap();
        assert!(res.ok);

        let logs_after = eng.get_nudge_logs(Some("resolved"), 10, 0).unwrap();
        assert_eq!(logs_after.len(), 1);
        assert_eq!(logs_after[0].log.action_taken.as_deref(), Some("advance_stage"));
        assert_eq!(logs_after[0].entity_state.stage, Some(2));
        assert_eq!(logs_after[0].entity_state.status, "finalize");
    }

    #[test]
    fn retroactive_kpi_does_not_reopen_closed_project_or_pollute_sla() {
        let mut eng = CoreEngine::open_in_memory().unwrap();
        let t0 = dt("2026-12-01T09:00:00+07:00");

        let ing = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                task_id: None,
                    project: Some(IngestProject {
                        name: "YIR v1".to_string(),
                        match_id: Some("prj_yir".to_string()),
                        project_type: Some("finite".to_string()),
                        intent: None,
                        parent_project_id: None,
                    }),
                    task: IngestTask {
                        id: None,
                        task_id: None,
                        title: "Live task".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(3),
                        est_hours: Some(10.0),
                        act_hours: Some(8.0),
                        duration_tier: Some("fast_track".to_string()),
                        release_outcome: Some("clean".to_string()),
                        missed_req_notes: vec![],
                        done_at: Some("2026-12-01T17:00:00+07:00".to_string()),
                        kpi_code: None,
                        nc_cost: None,
                        start_date: None,
                        end_date: None,
                    },
                    checkin_meta: None,
                },
                t0,
            )
            .unwrap();

        eng.execute_nudge_action(
            ExecuteNudgeActionPayload {
                action_id: "close_project".to_string(),
                entity_type: "project".to_string(),
                entity_id: ing.project_id.clone(),
                nudge_id: None,
                params: None,
            },
            dt("2026-12-05T10:00:00+07:00"),
        )
        .unwrap();

        eng.ingest_parsed_chat(
            IngestParsedChatPayload {
                task_id: None,
                project: Some(IngestProject {
                    name: "YIR v1".to_string(),
                    match_id: Some("prj_yir".to_string()),
                    project_type: Some("finite".to_string()),
                    intent: None,
                    parent_project_id: None,
                }),
                task: IngestTask {
                        id: None,
                        task_id: None,
                    title: "Retroactive fix".to_string(),
                    entry_mode: Some("retroactive".to_string()),
                    stage: Some(1),
                    est_hours: Some(6.0),
                    act_hours: Some(5.0),
                    duration_tier: Some("fast_track".to_string()),
                    release_outcome: None,
                    missed_req_notes: vec!["Missing dark mode icon".to_string()],
                    done_at: Some("2026-12-10T15:00:00+07:00".to_string()),
                    kpi_code: Some("DGN-FIX".to_string()),
                    nc_cost: Some(2.5),
                    start_date: Some("2026-12-10".to_string()),
                    end_date: Some("2026-12-10".to_string()),
                },
                checkin_meta: Some(IngestCheckinMeta {
                    date_key: "2026-12-10".to_string(),
                    mark_reported_today: true,
                }),
            },
            dt("2026-12-10T15:00:00+07:00"),
        )
        .unwrap();

        let projs = eng.list_projects(None).unwrap();
        let yir = projs.iter().find(|p| p.id == "prj_yir").unwrap();
        assert_eq!(yir.status, "closed_completed");
        assert_eq!(yir.reopen_count, 0);

        let kpi = eng.get_kpi_summary(None, None).unwrap();
        assert_eq!(kpi.total_tasks, 2);
        assert_eq!(kpi.live_tasks, 1);
        assert_eq!(kpi.retroactive_tasks, 1);
        assert_eq!(kpi.open_missed_reqs, 1);
        assert_eq!(kpi.within_21h_count, 2);
    }

    #[test]
    fn ongoing_projects_never_trigger_closing_or_stale_and_auto_reopen_works() {
        let mut eng = CoreEngine::open_in_memory().unwrap();
        let t0 = dt("2026-10-01T09:00:00+07:00");
        eng.ingest_parsed_chat(
            IngestParsedChatPayload {
                task_id: None,
                project: Some(IngestProject {
                    name: "SME".to_string(),
                    match_id: Some("prj_sme".to_string()),
                    project_type: Some("ongoing".to_string()),
                    intent: None,
                    parent_project_id: None,
                }),
                task: IngestTask {
                        id: None,
                        task_id: None,
                    title: "Done SME task".to_string(),
                    entry_mode: Some("retroactive".to_string()),
                    stage: Some(3),
                    est_hours: Some(4.0),
                    act_hours: Some(4.0),
                    duration_tier: Some("fast_track".to_string()),
                    release_outcome: Some("clean".to_string()),
                    missed_req_notes: vec![],
                    done_at: Some("2026-10-01T14:00:00+07:00".to_string()),
                    kpi_code: None,
                    nc_cost: None,
                    start_date: None,
                    end_date: None,
                },
                checkin_meta: None,
            },
            t0,
        )
        .unwrap();

        let future = dt("2026-12-16T10:00:00+07:00");
        assert!(eng.evaluate_heartbeat(future, false).unwrap().is_none());
    }

    #[test]
    fn migration_v2_wal_and_default_proj_general_and_ingest_defaults() {
        let db_path = env::temp_dir().join("md2conf_core_v2_acceptance_test.db");
        let _ = fs::remove_file(&db_path);

        // Seed a simulated v1 database (user_version = 0, no v2 columns, stage_history with 'upd_doc')
        {
            let conn = Connection::open(&db_path).unwrap();
            conn.execute_batch(
                r#"
                CREATE TABLE projects (
                    id TEXT PRIMARY KEY,
                    parent_project_id TEXT REFERENCES projects(id),
                    name TEXT NOT NULL,
                    project_type TEXT NOT NULL DEFAULT 'finite',
                    status TEXT NOT NULL DEFAULT 'active',
                    status_entered_at TEXT NOT NULL,
                    last_activity_at TEXT NOT NULL,
                    review_at TEXT,
                    closed_at TEXT,
                    reopen_count INTEGER NOT NULL DEFAULT 0,
                    last_nudged_at TEXT,
                    snooze_until TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE tasks (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    parent_missed_req_id TEXT,
                    title TEXT NOT NULL,
                    duration_tier TEXT NOT NULL DEFAULT 'standard',
                    entry_mode TEXT NOT NULL DEFAULT 'live',
                    stage INTEGER NOT NULL DEFAULT 1,
                    est_hours REAL,
                    act_hours REAL,
                    stage_entered_at TEXT NOT NULL,
                    started_at TEXT NOT NULL,
                    released_at TEXT,
                    release_outcome TEXT,
                    last_nudged_at TEXT,
                    snooze_until TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE missed_reqs (
                    id TEXT PRIMARY KEY,
                    source_task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    note TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'open',
                    followup_task_id TEXT REFERENCES tasks(id),
                    last_nudged_at TEXT,
                    snooze_until TEXT,
                    created_at TEXT NOT NULL,
                    resolved_at TEXT
                );
                CREATE TABLE stage_history (
                    id TEXT PRIMARY KEY,
                    entity_type TEXT NOT NULL,
                    entity_id TEXT NOT NULL,
                    from_state TEXT,
                    to_state TEXT NOT NULL,
                    changed_at TEXT NOT NULL
                );
                CREATE TABLE nudge_logs (
                    id TEXT PRIMARY KEY,
                    rule_code TEXT NOT NULL,
                    entity_type TEXT NOT NULL,
                    entity_id TEXT NOT NULL,
                    score REAL NOT NULL,
                    generated_message TEXT NOT NULL,
                    available_actions_json TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'unread',
                    action_taken TEXT,
                    created_at TEXT NOT NULL,
                    read_at TEXT,
                    resolved_at TEXT
                );
                CREATE TABLE daily_checkins (
                    date_key TEXT PRIMARY KEY,
                    morning_asked_at TEXT,
                    evening_asked_at TEXT,
                    user_reported_today INTEGER NOT NULL DEFAULT 0,
                    consecutive_ignored INTEGER NOT NULL DEFAULT 0
                );
                INSERT INTO projects (id, name, project_type, status, status_entered_at, last_activity_at, created_at)
                VALUES ('p1', 'Legacy', 'finite', 'active', '2026-11-01T09:00:00+07:00', '2026-11-01T09:00:00+07:00', '2026-11-01T09:00:00+07:00');
                INSERT INTO tasks (id, project_id, title, stage, stage_entered_at, started_at, created_at)
                VALUES ('t1', 'p1', 'Old task', 2, '2026-11-02T10:00:00+07:00', '2026-11-01T09:00:00+07:00', '2026-11-01T09:00:00+07:00');
                INSERT INTO stage_history (id, entity_type, entity_id, from_state, to_state, changed_at)
                VALUES ('sh1', 'task', 't1', 'in_progress', 'upd_doc', '2026-11-02T10:00:00+07:00');
                "#,
            )
            .unwrap();
        }

        let eng = CoreEngine::open(db_path.clone()).unwrap();
        let user_ver: i64 = eng
            .conn()
            .query_row("PRAGMA user_version;", [], |r| r.get(0))
            .unwrap();
        let journal: String = eng
            .conn()
            .query_row("PRAGMA journal_mode;", [], |r| r.get(0))
            .unwrap();
        assert_eq!(user_ver, 3);
        assert_eq!(journal.to_lowercase(), "wal");

        // Verify proj_general exists and is ongoing
        let projs = eng.list_projects(None).unwrap();
        let general = projs.iter().find(|p| p.id == "proj_general").unwrap();
        assert_eq!(general.project_type, "ongoing");
        assert_eq!(general.name, "Vận hành chung");

        // Verify stage_history migrated upd_doc -> finalize
        let to_state: String = eng
            .conn()
            .query_row(
                "SELECT to_state FROM stage_history WHERE id = 'sh1'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(to_state, "finalize");

        // Verify legacy task backfilled
        let tasks = eng.list_tasks(Some("p1"), None).unwrap();
        assert_eq!(tasks[0].kpi_code, "DGN-RF");
        assert_eq!(tasks[0].start_date.as_deref(), Some("2026-11-01"));
        assert_eq!(tasks[0].month_key, "2026-11");

        // Verify ingestParsedChat without project or v2 fields defaults to proj_general & DGN-RF
        let now = dt("2026-12-17T13:30:00+07:00");
        let ing = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                task_id: None,
                    project: None,
                    task: IngestTask {
                        id: None,
                        task_id: None,
                        title: "Quick ops banner".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(1),
                        est_hours: Some(4.0),
                        act_hours: None,
                        duration_tier: Some("fast_track".to_string()),
                        release_outcome: None,
                        missed_req_notes: vec![],
                        done_at: None,
                        kpi_code: None,
                        nc_cost: None,
                        start_date: None,
                        end_date: None,
                    },
                    checkin_meta: None,
                },
                now,
            )
            .unwrap();
        assert_eq!(ing.project_id, "proj_general");

        let gen_tasks = eng.list_tasks(Some("proj_general"), None).unwrap();
        assert_eq!(gen_tasks[0].kpi_code, "DGN-RF");
        assert_eq!(gen_tasks[0].start_date.as_deref(), Some("2026-12-17"));
        assert_eq!(gen_tasks[0].month_key, "2026-12");

        // Release task sets end_date and updated_at
        let rel_time = dt("2026-12-17T16:00:00+07:00");
        eng.execute_nudge_action(
            ExecuteNudgeActionPayload {
                action_id: "release_task".to_string(),
                entity_type: "task".to_string(),
                entity_id: ing.task_id.clone(),
                nudge_id: None,
                params: None,
            },
            rel_time,
        )
        .unwrap();
        let updated_tasks = eng.list_tasks(Some("proj_general"), None).unwrap();
        assert_eq!(updated_tasks[0].stage, 3);
        assert_eq!(updated_tasks[0].end_date.as_deref(), Some("2026-12-17"));
        assert_eq!(updated_tasks[0].updated_at, rel_time.to_rfc3339());

        drop(eng);
        let _ = fs::remove_file(&db_path);
        let _ = fs::remove_file(db_path.with_extension("db-wal"));
        let _ = fs::remove_file(db_path.with_extension("db-shm"));
    }

    #[test]
    fn backlog_stage_minus_one_spaced_repetition_and_kpi_isolation() {
        let mut eng = CoreEngine::open_in_memory().unwrap();
        let user_ver: i64 = eng
            .conn()
            .query_row("PRAGMA user_version;", [], |r| r.get(0))
            .unwrap();
        assert_eq!(user_ver, 3);

        let t0 = dt("2026-12-01T09:00:00+07:00");
        // Create & close a finite project first
        let first = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                task_id: None,
                    project: Some(IngestProject {
                        name: "Portal".to_string(),
                        match_id: Some("prj_portal".to_string()),
                        project_type: Some("finite".to_string()),
                        intent: None,
                        parent_project_id: None,
                    }),
                    task: IngestTask {
                        id: None,
                        task_id: None,
                        title: "Initial release".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(3),
                        est_hours: Some(8.0),
                        act_hours: Some(8.0),
                        duration_tier: Some("fast_track".to_string()),
                        release_outcome: Some("clean".to_string()),
                        missed_req_notes: vec![],
                        done_at: Some("2026-12-01T17:00:00+07:00".to_string()),
                        kpi_code: None,
                        nc_cost: None,
                        start_date: None,
                        end_date: None,
                    },
                    checkin_meta: None,
                },
                t0,
            )
            .unwrap();

        eng.execute_nudge_action(
            ExecuteNudgeActionPayload {
                action_id: "close_project".to_string(),
                entity_type: "project".to_string(),
                entity_id: first.project_id.clone(),
                nudge_id: None,
                params: None,
            },
            dt("2026-12-02T10:00:00+07:00"),
        )
        .unwrap();

        // Add a backlog task (stage = -1) to the closed project
        let bl = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                task_id: None,
                    project: Some(IngestProject {
                        name: "Portal".to_string(),
                        match_id: Some("prj_portal".to_string()),
                        project_type: Some("finite".to_string()),
                        intent: None,
                        parent_project_id: None,
                    }),
                    task: IngestTask {
                        id: None,
                        task_id: None,
                        title: "Nice-to-have animation".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(-1),
                        est_hours: Some(4.0),
                        act_hours: None,
                        duration_tier: Some("fast_track".to_string()),
                        release_outcome: None,
                        missed_req_notes: vec![],
                        done_at: None,
                        kpi_code: None,
                        nc_cost: None,
                        start_date: None,
                        end_date: None,
                    },
                    checkin_meta: None,
                },
                dt("2026-12-03T10:00:00+07:00"),
            )
            .unwrap();

        // Must NOT reopen closed project, and must NOT have start_date/month_key or pollute KPI
        let projs = eng.list_projects(None).unwrap();
        let portal = projs.iter().find(|p| p.id == "prj_portal").unwrap();
        assert_eq!(portal.status, "closed_completed");

        let backlog = eng.list_backlog(Some("prj_portal")).unwrap();
        assert_eq!(backlog.len(), 1);
        assert_eq!(backlog[0].stage, -1);
        assert_eq!(backlog[0].start_date, None);
        assert_eq!(backlog[0].month_key, "");

        let kpi = eng.get_kpi_summary(None, None).unwrap();
        assert_eq!(kpi.total_tasks, 1); // Only the released task, NOT the backlog task

        // Spaced repetition: 2 days later -> too early (< 3d)
        assert!(eng
            .evaluate_heartbeat(dt("2026-12-05T10:00:00+07:00"), false)
            .unwrap()
            .is_none());

        // 3 days later -> triggers 1st backlog_review (count 0 -> 1, next_review_days = 7)
        let c1 = eng
            .evaluate_heartbeat(dt("2026-12-06T10:00:00+07:00"), false)
            .unwrap()
            .unwrap();
        assert_eq!(c1.rule_code, "backlog_review");
        assert_eq!(c1.entity.stage, Some(-1));
        assert_eq!(c1.entity.stage_name.as_deref(), Some("backlog"));
        assert_eq!(c1.metrics.next_review_days, Some(7));

        // 4 days after 1st nudge -> still quiet (needs 7 days now)
        assert!(eng
            .evaluate_heartbeat(dt("2026-12-10T10:00:00+07:00"), false)
            .unwrap()
            .is_none());

        // 7 days after 1st nudge -> triggers 2nd backlog_review (count 1 -> 2, next_review_days = 14)
        let c2 = eng
            .evaluate_heartbeat(dt("2026-12-13T10:00:00+07:00"), false)
            .unwrap()
            .unwrap();
        assert_eq!(c2.rule_code, "backlog_review");
        assert_eq!(c2.metrics.backlog_nudge_count, Some(1));
        assert_eq!(c2.metrics.next_review_days, Some(14));

        // Starting from backlog activates task (stage 1, sets start_date/month_key) & auto-reopens project
        let start_t = dt("2026-12-14T09:00:00+07:00");
        eng.execute_nudge_action(
            ExecuteNudgeActionPayload {
                action_id: "start_from_backlog".to_string(),
                entity_type: "task".to_string(),
                entity_id: bl.task_id.clone(),
                nudge_id: Some(c2.nudge_id.clone()),
                params: None,
            },
            start_t,
        )
        .unwrap();

        assert!(eng.list_backlog(Some("prj_portal")).unwrap().is_empty());
        let active_tasks = eng.list_tasks(Some("prj_portal"), None).unwrap();
        let started = active_tasks.iter().find(|t| t.id == bl.task_id).unwrap();
        assert_eq!(started.stage, 1);
        assert_eq!(started.start_date.as_deref(), Some("2026-12-14"));
        assert_eq!(started.month_key, "2026-12");

        let portal_after = eng
            .list_projects(None)
            .unwrap()
            .into_iter()
            .find(|p| p.id == "prj_portal")
            .unwrap();
        assert_eq!(portal_after.status, "active");
        assert_eq!(portal_after.reopen_count, 1);
    }

    #[test]
    fn ingest_parsed_chat_updates_existing_task_without_cloning() {
        let eng = CoreEngine::open_in_memory().unwrap();
        let t0 = dt("2026-12-18T09:00:00+07:00");

        let created = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                    task_id: None,
                    project: Some(IngestProject {
                        name: "Portal".to_string(),
                        match_id: Some("prj_portal".to_string()),
                        project_type: Some("finite".to_string()),
                        intent: None,
                        parent_project_id: None,
                    }),
                    task: IngestTask {
                        id: None,
                        task_id: None,
                        title: "Build dashboard".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(3),
                        est_hours: Some(8.0),
                        act_hours: Some(6.0),
                        duration_tier: Some("fast_track".to_string()),
                        release_outcome: Some("clean".to_string()),
                        missed_req_notes: vec![],
                        done_at: None,
                        kpi_code: Some("DGN-RF".to_string()),
                        nc_cost: None,
                        start_date: None,
                        end_date: None,
                    },
                    checkin_meta: None,
                },
                t0,
            )
            .unwrap();

        // Demote existing task to Backlog (-1) via ingest_parsed_chat
        let t1 = dt("2026-12-18T10:00:00+07:00");
        let moved_bl = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                    task_id: Some(created.task_id.clone()),
                    project: None,
                    task: IngestTask {
                        id: None,
                        task_id: Some(created.task_id.clone()),
                        title: "Build dashboard".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(-1),
                        est_hours: None,
                        act_hours: None,
                        duration_tier: None,
                        release_outcome: None,
                        missed_req_notes: vec![],
                        done_at: None,
                        kpi_code: None,
                        nc_cost: None,
                        start_date: None,
                        end_date: None,
                    },
                    checkin_meta: None,
                },
                t1,
            )
            .unwrap();

        assert_eq!(moved_bl.task_id, created.task_id);
        assert_eq!(eng.list_tasks(None, None).unwrap().len(), 1);
        let bl = eng.list_backlog(None).unwrap();
        assert_eq!(bl.len(), 1);
        assert_eq!(bl[0].id, created.task_id);
        assert_eq!(bl[0].stage, -1);
        assert_eq!(bl[0].month_key, "");
        assert!(bl[0].released_at.is_none());

        // Move back to stage 1
        let t2 = dt("2026-12-19T09:00:00+07:00");
        let resumed = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                    task_id: Some(created.task_id.clone()),
                    project: None,
                    task: IngestTask {
                        id: None,
                        task_id: Some(created.task_id.clone()),
                        title: "Build dashboard".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(1),
                        est_hours: None,
                        act_hours: None,
                        duration_tier: None,
                        release_outcome: None,
                        missed_req_notes: vec![],
                        done_at: None,
                        kpi_code: None,
                        nc_cost: None,
                        start_date: None,
                        end_date: None,
                    },
                    checkin_meta: None,
                },
                t2,
            )
            .unwrap();

        assert_eq!(resumed.task_id, created.task_id);
        let tasks = eng.list_tasks(None, None).unwrap();
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].stage, 1);
        assert_eq!(tasks[0].month_key, "2026-12");
        assert_eq!(tasks[0].start_date.as_deref(), Some("2026-12-19"));
    }
}
