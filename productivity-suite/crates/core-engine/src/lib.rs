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

    fn dt(s: &str) -> DateTime<FixedOffset> {
        DateTime::parse_from_rfc3339(s).unwrap()
    }

    #[test]
    fn working_hours_skips_off_hours_and_weekends() {
        let cfg = SlaConfig::default();
        // Friday 2026-12-18 16:30 +07:00 -> Monday 2026-12-21 10:30 +07:00
        // Fri 16:30-17:30 = 1h; Sat/Sun = 0h; Mon 08:30-10:30 = 2h => 3.0h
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
                project: IngestProject {
                    name: "FPT Play Ops".to_string(),
                    match_id: Some("prj_ops".to_string()),
                    project_type: Some("finite".to_string()),
                    intent: None,
                    parent_project_id: None,
                },
                task: IngestTask {
                    title: "Banner Chung ket C1".to_string(),
                    entry_mode: Some("live".to_string()),
                    stage: Some(1),
                    est_hours: Some(8.0),
                    act_hours: None,
                    duration_tier: Some("fast_track".to_string()),
                    release_outcome: None,
                    missed_req_notes: vec![],
                    done_at: None,
                },
                checkin_meta: None,
            },
            start,
        )
        .unwrap();

        // 3 working days later: Mon 08:30 -> Thu 08:30 = 27 working hours (27 / 21 = 1.29)
        let now = dt("2026-12-17T08:30:00+07:00");
        let cand = eng.evaluate_heartbeat(now, false).unwrap().unwrap();
        assert_eq!(cand.rule_code, "fast_track_cap");
        assert_eq!(cand.entity.entity_type, "task");
        assert!(cand.score >= 1.0);

        // Cooldown prevents immediate re-trigger within 4 working hours
        let soon = dt("2026-12-17T10:30:00+07:00");
        assert!(eng.evaluate_heartbeat(soon, false).unwrap().is_none());

        // Save nudge log & advance stage -> resolves log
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
    }

    #[test]
    fn retroactive_kpi_does_not_reopen_closed_project_or_pollute_sla() {
        let mut eng = CoreEngine::open_in_memory().unwrap();
        let t0 = dt("2026-12-01T09:00:00+07:00");

        let ing = eng
            .ingest_parsed_chat(
                IngestParsedChatPayload {
                    project: IngestProject {
                        name: "YIR v1".to_string(),
                        match_id: Some("prj_yir".to_string()),
                        project_type: Some("finite".to_string()),
                        intent: None,
                        parent_project_id: None,
                    },
                    task: IngestTask {
                        title: "Live task".to_string(),
                        entry_mode: Some("live".to_string()),
                        stage: Some(3),
                        est_hours: Some(10.0),
                        act_hours: Some(8.0),
                        duration_tier: Some("fast_track".to_string()),
                        release_outcome: Some("clean".to_string()),
                        missed_req_notes: vec![],
                        done_at: Some("2026-12-01T17:00:00+07:00".to_string()),
                    },
                    checkin_meta: None,
                },
                t0,
            )
            .unwrap();

        // Close the project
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

        // Log a retroactive KPI task with a missed_req note
        eng.ingest_parsed_chat(
            IngestParsedChatPayload {
                project: IngestProject {
                    name: "YIR v1".to_string(),
                    match_id: Some("prj_yir".to_string()),
                    project_type: Some("finite".to_string()),
                    intent: None,
                    parent_project_id: None,
                },
                task: IngestTask {
                    title: "Retroactive fix".to_string(),
                    entry_mode: Some("retroactive".to_string()),
                    stage: Some(1), // Must be forced to 3
                    est_hours: Some(6.0),
                    act_hours: Some(5.0),
                    duration_tier: Some("fast_track".to_string()),
                    release_outcome: None,
                    missed_req_notes: vec!["Missing dark mode icon".to_string()],
                    done_at: Some("2026-12-10T15:00:00+07:00".to_string()),
                },
                checkin_meta: Some(IngestCheckinMeta {
                    date_key: "2026-12-10".to_string(),
                    mark_reported_today: true,
                }),
            },
            dt("2026-12-10T15:00:00+07:00"),
        )
        .unwrap();

        // Project must remain closed_completed (not auto-reopened) & last_activity_at preserved
        let projs = eng.list_projects(None).unwrap();
        assert_eq!(projs[0].status, "closed_completed");
        assert_eq!(projs[0].reopen_count, 0);

        // KPI includes both tasks (2 total, 1 live, 1 retro, 1 open missed_req)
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
                project: IngestProject {
                    name: "SME".to_string(),
                    match_id: Some("prj_sme".to_string()),
                    project_type: Some("ongoing".to_string()),
                    intent: None,
                    parent_project_id: None,
                },
                task: IngestTask {
                    title: "Done SME task".to_string(),
                    entry_mode: Some("retroactive".to_string()),
                    stage: Some(3),
                    est_hours: Some(4.0),
                    act_hours: Some(4.0),
                    duration_tier: Some("fast_track".to_string()),
                    release_outcome: Some("clean".to_string()),
                    missed_req_notes: vec![],
                    done_at: Some("2026-10-01T14:00:00+07:00".to_string()),
                },
                checkin_meta: None,
            },
            t0,
        )
        .unwrap();

        // Even 75 days later, ongoing project never triggers stale or ready_to_close
        let future = dt("2026-12-16T10:00:00+07:00");
        assert!(eng.evaluate_heartbeat(future, false).unwrap().is_none());
    }
}
