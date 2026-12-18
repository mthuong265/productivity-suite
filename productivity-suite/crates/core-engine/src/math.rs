//! Pure Math Rule Engine (zero DB / I/O side effects, <5ms evaluation).

use crate::models::{
    MissedReq, NudgeAction, NudgeCandidate, NudgeEntity, NudgeMetrics, Project, SlaConfig, Task,
};
use chrono::{DateTime, Datelike, Duration, FixedOffset, NaiveDate, NaiveTime, TimeZone, Weekday};
use serde_json::json;
use std::collections::HashMap;
use uuid::Uuid;

pub fn parse_iso(s: &str) -> Option<DateTime<FixedOffset>> {
    DateTime::parse_from_rfc3339(s).ok()
}

pub fn stage_name(stage: i64) -> &'static str {
    match stage {
        -1 => "backlog",
        0 => "research",
        1 => "in_progress",
        2 => "finalize",
        3 => "released",
        _ => "unknown",
    }
}

pub fn is_quiet_hours(now: DateTime<FixedOffset>, cfg: &SlaConfig) -> bool {
    let minute = now.time().hour_minute_total();
    minute < cfg.heartbeat_start_minute || minute >= cfg.heartbeat_end_minute
}

trait MinuteTotal {
    fn hour_minute_total(&self) -> u32;
}

impl MinuteTotal for NaiveTime {
    fn hour_minute_total(&self) -> u32 {
        chrono::Timelike::hour(self) * 60 + chrono::Timelike::minute(self)
    }
}

fn is_workday(d: NaiveDate) -> bool {
    !matches!(d.weekday(), Weekday::Sat | Weekday::Sun)
}

fn day_window(
    offset: FixedOffset,
    date: NaiveDate,
    start_min: u32,
    end_min: u32,
) -> Option<(DateTime<FixedOffset>, DateTime<FixedOffset>)> {
    let s_t = NaiveTime::from_num_seconds_from_midnight_opt(start_min * 60, 0)?;
    let e_t = NaiveTime::from_num_seconds_from_midnight_opt(end_min * 60, 0)?;
    let s_dt = offset.from_local_datetime(&date.and_time(s_t)).single()?;
    let e_dt = offset.from_local_datetime(&date.and_time(e_t)).single()?;
    Some((s_dt, e_dt))
}

/// Calendar hours `(tb - ta) / 3600.0`, clamped at 0.0.
pub fn delta_calendar_hours(ta: DateTime<FixedOffset>, tb: DateTime<FixedOffset>) -> f64 {
    let secs = (tb - ta).num_seconds();
    if secs <= 0 {
        0.0
    } else {
        (secs as f64) / 3600.0
    }
}

/// Working hours intersecting `[work_start_minute, work_end_minute]` on Mon-Fri.
pub fn delta_working_hours(
    ta: DateTime<FixedOffset>,
    tb: DateTime<FixedOffset>,
    cfg: &SlaConfig,
) -> f64 {
    if tb <= ta {
        return 0.0;
    }
    let offset = *tb.offset();
    let ta_local = ta.with_timezone(&offset);
    let mut cur_date = ta_local.date_naive();
    let end_date = tb.date_naive();
    let mut total_secs: i64 = 0;

    while cur_date <= end_date {
        if is_workday(cur_date) {
            if let Some((ws, we)) =
                day_window(offset, cur_date, cfg.work_start_minute, cfg.work_end_minute)
            {
                let start = if ta_local > ws { ta_local } else { ws };
                let end = if tb < we { tb } else { we };
                if end > start {
                    total_secs += (end - start).num_seconds();
                }
            }
        }
        cur_date = cur_date + Duration::days(1);
    }

    (total_secs as f64) / 3600.0
}

/// Add `hours` of working time (Mon-Fri, work_start..work_end) to `t`.
pub fn add_working_hours(
    t: DateTime<FixedOffset>,
    hours: f64,
    cfg: &SlaConfig,
) -> DateTime<FixedOffset> {
    if hours <= 0.0 {
        return t;
    }
    let offset = *t.offset();
    let mut remaining_secs = (hours * 3600.0).round() as i64;
    let mut cur_date = t.date_naive();
    let mut cur_dt = t;

    for _ in 0..366 {
        if is_workday(cur_date) {
            if let Some((ws, we)) =
                day_window(offset, cur_date, cfg.work_start_minute, cfg.work_end_minute)
            {
                let start = if cur_dt > ws { cur_dt } else { ws };
                if start < we {
                    let avail = (we - start).num_seconds();
                    if remaining_secs <= avail {
                        return start + Duration::seconds(remaining_secs);
                    }
                    remaining_secs -= avail;
                }
            }
        }
        cur_date = cur_date + Duration::days(1);
        if let Some((next_ws, _)) =
            day_window(offset, cur_date, cfg.work_start_minute, cfg.work_end_minute)
        {
            cur_dt = next_ws;
        }
    }
    t + Duration::seconds((hours * 3600.0).round() as i64)
}

pub fn is_eligible(
    score: f64,
    now: DateTime<FixedOffset>,
    last_nudged_at: Option<DateTime<FixedOffset>>,
    snooze_until: Option<DateTime<FixedOffset>>,
    cooldown_hours: f64,
    working_cooldown: bool,
    cfg: &SlaConfig,
) -> bool {
    if score < 1.0 {
        return false;
    }
    if let Some(snooze) = snooze_until {
        if now < snooze {
            return false;
        }
    }
    if let Some(last) = last_nudged_at {
        let elapsed = if working_cooldown {
            delta_working_hours(last, now, cfg)
        } else {
            delta_calendar_hours(last, now)
        };
        if elapsed < cooldown_hours {
            return false;
        }
    }
    true
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

/// Evaluate all active entities and return the single highest-pressure eligible candidate (`argmax`).
pub fn evaluate_candidates(
    projects: &[Project],
    tasks: &[Task],
    missed_reqs: &[MissedReq],
    now: DateTime<FixedOffset>,
    cfg: &SlaConfig,
) -> Option<NudgeCandidate> {
    let project_map: HashMap<&str, &Project> =
        projects.iter().map(|p| (p.id.as_str(), p)).collect();

    let mut open_reqs_by_task: HashMap<&str, Vec<&MissedReq>> = HashMap::new();
    for mr in missed_reqs {
        if mr.status == "open" {
            open_reqs_by_task
                .entry(mr.source_task_id.as_str())
                .or_default()
                .push(mr);
        }
    }

    let mut tasks_by_project: HashMap<&str, Vec<&Task>> = HashMap::new();
    for t in tasks {
        tasks_by_project
            .entry(t.project_id.as_str())
            .or_default()
            .push(t);
    }

    let mut best: Option<NudgeCandidate> = None;
    let mut consider = |cand: NudgeCandidate| {
        let replace = match &best {
            None => true,
            Some(cur) => cand.score > cur.score,
        };
        if replace {
            best = Some(cand);
        }
    };

    // 1. Live open tasks (stage in 0..=2, entry_mode == "live")
    for t in tasks {
        if t.entry_mode != "live" || !(0..=2).contains(&t.stage) {
            continue;
        }
        let Some(t0) = parse_iso(&t.stage_entered_at) else {
            continue;
        };
        let Some(t_start) = parse_iso(&t.started_at) else {
            continue;
        };

        let is_ft = t.duration_tier == "fast_track";
        let (elapsed_stage, sla_stage) = if is_ft {
            let l = match t.stage {
                0 => cfg.l0_research_fast_track,
                1 => cfg.l1_in_progress_fast_track,
                _ => cfg.l2_upd_doc_fast_track,
            };
            (delta_working_hours(t0, now, cfg), l)
        } else {
            let l = match t.stage {
                0 => cfg.l0_research_standard,
                1 => cfg.l1_in_progress_standard,
                _ => cfg.l2_upd_doc_standard,
            };
            (delta_calendar_hours(t0, now), l)
        };

        let r_stage = if sla_stage > 0.0 {
            elapsed_stage / sla_stage
        } else {
            0.0
        };
        let elapsed_work = delta_working_hours(t_start, now, cfg);
        let r_cap = if is_ft && cfg.l_cap_fast_track > 0.0 {
            elapsed_work / cfg.l_cap_fast_track
        } else {
            0.0
        };
        let score = r_stage.max(r_cap);

        let cooldown = if is_ft {
            cfg.cooldown_fast_track_working
        } else {
            cfg.cooldown_standard_cal
        };
        let last_nudged = t.last_nudged_at.as_deref().and_then(parse_iso);
        let snooze_until = t.snooze_until.as_deref().and_then(parse_iso);

        if !is_eligible(score, now, last_nudged, snooze_until, cooldown, is_ft, cfg) {
            continue;
        }

        let rule_code = if r_cap >= 1.0 {
            "fast_track_cap"
        } else {
            "task_stuck"
        };
        let proj_name = project_map
            .get(t.project_id.as_str())
            .map(|p| p.name.clone());

        let mut actions = Vec::new();
        if t.stage < 2 {
            let next_label = if t.stage == 0 {
                "Chuyển sang In Progress"
            } else {
                "Chuyển sang Chốt & Bàn giao"
            };
            actions.push(NudgeAction {
                action_id: "advance_stage".to_string(),
                label: next_label.to_string(),
                params: None,
            });
        }
        actions.push(NudgeAction {
            action_id: "release_clean".to_string(),
            label: "Release sạch".to_string(),
            params: None,
        });
        let snooze_h = if is_ft { 4 } else { 24 };
        actions.push(NudgeAction {
            action_id: "snooze".to_string(),
            label: if is_ft {
                "Hoãn 4 tiếng".to_string()
            } else {
                "Hoãn 1 ngày".to_string()
            },
            params: Some(json!({ "hours": snooze_h })),
        });

        consider(NudgeCandidate {
            nudge_id: format!("ndg_{}", Uuid::new_v4().simple()),
            rule_code: rule_code.to_string(),
            score: round2(score),
            entity: NudgeEntity {
                entity_type: "task".to_string(),
                id: t.id.clone(),
                title: t.title.clone(),
                project_id: Some(t.project_id.clone()),
                project_name: proj_name,
                stage: Some(t.stage),
                stage_name: Some(stage_name(t.stage).to_string()),
                duration_tier: Some(t.duration_tier.clone()),
            },
            metrics: NudgeMetrics {
                elapsed_working_hours: round2(elapsed_work),
                cap_hours: if is_ft {
                    Some(cfg.l_cap_fast_track)
                } else {
                    None
                },
                elapsed_in_stage_hours: round2(elapsed_stage),
                missed_reqs_open_count: open_reqs_by_task
                    .get(t.id.as_str())
                    .map(|v| v.len())
                    .unwrap_or(0),
                backlog_nudge_count: None,
                next_review_days: None,
            },
            available_actions: actions,
        });
    }

    // 2. Released tasks with open missed requirements (stage == 3, M_i > 0)
    for t in tasks {
        if t.stage != 3 {
            continue;
        }
        let Some(open_reqs) = open_reqs_by_task.get(t.id.as_str()) else {
            continue;
        };
        if open_reqs.is_empty() {
            continue;
        }
        let Some(rel_dt) = t.released_at.as_deref().and_then(parse_iso) else {
            continue;
        };
        let elapsed_cal = delta_calendar_hours(rel_dt, now);
        let score = if cfg.l_debt > 0.0 {
            elapsed_cal / cfg.l_debt
        } else {
            0.0
        };

        // Pick oldest open missed_req for action targeting
        let target_mr = open_reqs.iter().min_by_key(|m| m.created_at.as_str()).unwrap();
        let last_nudged = target_mr.last_nudged_at.as_deref().and_then(parse_iso);
        let snooze_until = target_mr.snooze_until.as_deref().and_then(parse_iso);

        if !is_eligible(
            score,
            now,
            last_nudged,
            snooze_until,
            cfg.cooldown_standard_cal,
            false,
            cfg,
        ) {
            continue;
        }

        let proj_name = project_map
            .get(t.project_id.as_str())
            .map(|p| p.name.clone());

        consider(NudgeCandidate {
            nudge_id: format!("ndg_{}", Uuid::new_v4().simple()),
            rule_code: "missed_req_untracked".to_string(),
            score: round2(score),
            entity: NudgeEntity {
                entity_type: "missed_req".to_string(),
                id: target_mr.id.clone(),
                title: target_mr.note.clone(),
                project_id: Some(t.project_id.clone()),
                project_name: proj_name,
                stage: Some(t.stage),
                stage_name: Some("released".to_string()),
                duration_tier: Some(t.duration_tier.clone()),
            },
            metrics: NudgeMetrics {
                elapsed_working_hours: round2(delta_working_hours(rel_dt, now, cfg)),
                cap_hours: None,
                elapsed_in_stage_hours: round2(elapsed_cal),
                missed_reqs_open_count: open_reqs.len(),
                backlog_nudge_count: None,
                next_review_days: None,
            },
            available_actions: vec![
                NudgeAction {
                    action_id: "convert_missed_req".to_string(),
                    label: "Tạo task xử lý nợ".to_string(),
                    params: None,
                },
                NudgeAction {
                    action_id: "wont_do_missed_req".to_string(),
                    label: "Bỏ qua (Won't Do)".to_string(),
                    params: None,
                },
                NudgeAction {
                    action_id: "snooze".to_string(),
                    label: "Hoãn 1 ngày".to_string(),
                    params: Some(json!({ "hours": 24 })),
                },
            ],
        });
    }

    // 3. Project Closing Gate & Stale Projects (finite projects only)
    for p in projects {
        if p.project_type != "finite" {
            continue;
        }
        let p_tasks = tasks_by_project
            .get(p.id.as_str())
            .map(|v| v.as_slice())
            .unwrap_or(&[]);
        // Backlog tasks (stage == -1) do NOT count as active open tasks A_P
        let open_tasks_count = p_tasks.iter().filter(|t| (0..=2).contains(&t.stage)).count();
        if open_tasks_count > 0 {
            continue;
        }
        let has_non_backlog_tasks = p_tasks.iter().any(|t| t.stage >= 0);
        let open_debt_count: usize = p_tasks
            .iter()
            .filter_map(|t| open_reqs_by_task.get(t.id.as_str()).map(|v| v.len()))
            .sum();

        let Some(t_last) = parse_iso(&p.last_activity_at) else {
            continue;
        };
        let last_nudged = p.last_nudged_at.as_deref().and_then(parse_iso);
        let snooze_until = p.snooze_until.as_deref().and_then(parse_iso);

        // 3a. Closing gate (project_ready_to_close)
        if p.status == "active" && has_non_backlog_tasks && open_debt_count == 0 {
            let elapsed_work = delta_working_hours(t_last, now, cfg);
            if elapsed_work >= cfg.l_buffer_close
                && is_eligible(
                    1.5,
                    now,
                    last_nudged,
                    snooze_until,
                    cfg.cooldown_project_cal,
                    false,
                    cfg,
                )
            {
                consider(NudgeCandidate {
                    nudge_id: format!("ndg_{}", Uuid::new_v4().simple()),
                    rule_code: "project_ready_to_close".to_string(),
                    score: 1.5,
                    entity: NudgeEntity {
                        entity_type: "project".to_string(),
                        id: p.id.clone(),
                        title: p.name.clone(),
                        project_id: Some(p.id.clone()),
                        project_name: Some(p.name.clone()),
                        stage: None,
                        stage_name: Some(p.status.clone()),
                        duration_tier: None,
                    },
                    metrics: NudgeMetrics {
                        elapsed_working_hours: round2(elapsed_work),
                        cap_hours: None,
                        elapsed_in_stage_hours: round2(delta_calendar_hours(t_last, now)),
                        missed_reqs_open_count: 0,
                        backlog_nudge_count: None,
                        next_review_days: None,
                    },
                    available_actions: vec![
                        NudgeAction {
                            action_id: "close_project".to_string(),
                            label: "Chốt hoàn thành".to_string(),
                            params: None,
                        },
                        NudgeAction {
                            action_id: "park_project".to_string(),
                            label: "Cất kho (Park)".to_string(),
                            params: None,
                        },
                        NudgeAction {
                            action_id: "snooze".to_string(),
                            label: "Hoãn 3 ngày".to_string(),
                            params: Some(json!({ "hours": 72 })),
                        },
                    ],
                });
            }
        }

        // 3b. Stale project (project_stale)
        if p.status == "active" || p.status == "parked" {
            let l_stale = if p.status == "active" {
                cfg.l_stale_active
            } else {
                cfg.l_stale_parked
            };
            let elapsed_cal = delta_calendar_hours(t_last, now);
            let score = if l_stale > 0.0 {
                elapsed_cal / l_stale
            } else {
                0.0
            };
            if is_eligible(
                score,
                now,
                last_nudged,
                snooze_until,
                cfg.cooldown_project_cal,
                false,
                cfg,
            ) {
                let mut actions = Vec::new();
                if p.status == "active" {
                    actions.push(NudgeAction {
                        action_id: "park_project".to_string(),
                        label: "Cất kho (Park)".to_string(),
                        params: None,
                    });
                } else {
                    actions.push(NudgeAction {
                        action_id: "reopen_project".to_string(),
                        label: "Mở lại (Active)".to_string(),
                        params: None,
                    });
                }
                actions.push(NudgeAction {
                    action_id: "drop_project".to_string(),
                    label: "Đóng (Drop)".to_string(),
                    params: None,
                });
                actions.push(NudgeAction {
                    action_id: "snooze".to_string(),
                    label: "Hoãn 7 ngày".to_string(),
                    params: Some(json!({ "hours": 168 })),
                });

                consider(NudgeCandidate {
                    nudge_id: format!("ndg_{}", Uuid::new_v4().simple()),
                    rule_code: "project_stale".to_string(),
                    score: round2(score),
                    entity: NudgeEntity {
                        entity_type: "project".to_string(),
                        id: p.id.clone(),
                        title: p.name.clone(),
                        project_id: Some(p.id.clone()),
                        project_name: Some(p.name.clone()),
                        stage: None,
                        stage_name: Some(p.status.clone()),
                        duration_tier: None,
                    },
                    metrics: NudgeMetrics {
                        elapsed_working_hours: round2(delta_working_hours(t_last, now, cfg)),
                        cap_hours: None,
                        elapsed_in_stage_hours: round2(elapsed_cal),
                        missed_reqs_open_count: open_debt_count,
                        backlog_nudge_count: None,
                        next_review_days: None,
                    },
                    available_actions: actions,
                });
            }
        }
    }

    // 4. Spaced-Repetition Backlog Review (stage == -1)
    for t in tasks {
        if t.stage != -1 {
            continue;
        }
        if let Some(snooze) = t.snooze_until.as_deref().and_then(parse_iso) {
            if now < snooze {
                continue;
            }
        }
        let ref_dt = t
            .last_nudged_at
            .as_deref()
            .and_then(parse_iso)
            .or_else(|| parse_iso(&t.stage_entered_at));
        let Some(t_ref) = ref_dt else {
            continue;
        };
        let k = t.backlog_nudge_count.max(0) as usize;
        let interval_h = cfg
            .backlog_intervals_hours
            .get(k)
            .copied()
            .unwrap_or(1440.0);
        let elapsed_cal = delta_calendar_hours(t_ref, now);
        if elapsed_cal < interval_h {
            continue;
        }

        // Gentle soft score in [1.0, 1.15] so active stuck tasks / closing gates always win argmax
        let ratio = (elapsed_cal / interval_h) - 1.0;
        let score = 1.0 + 0.05 * ratio.min(3.0);
        let next_days: u32 = match k {
            0 => 7,
            1 => 14,
            2 => 30,
            _ => 60,
        };
        let proj_name = project_map
            .get(t.project_id.as_str())
            .map(|p| p.name.clone());

        consider(NudgeCandidate {
            nudge_id: format!("ndg_{}", Uuid::new_v4().simple()),
            rule_code: "backlog_review".to_string(),
            score: round2(score),
            entity: NudgeEntity {
                entity_type: "task".to_string(),
                id: t.id.clone(),
                title: t.title.clone(),
                project_id: Some(t.project_id.clone()),
                project_name: proj_name,
                stage: Some(-1),
                stage_name: Some("backlog".to_string()),
                duration_tier: Some(t.duration_tier.clone()),
            },
            metrics: NudgeMetrics {
                elapsed_working_hours: 0.0,
                cap_hours: None,
                elapsed_in_stage_hours: round2(elapsed_cal),
                missed_reqs_open_count: 0,
                backlog_nudge_count: Some(t.backlog_nudge_count),
                next_review_days: Some(next_days),
            },
            available_actions: vec![
                NudgeAction {
                    action_id: "start_from_backlog".to_string(),
                    label: "Bắt đầu làm ngay".to_string(),
                    params: None,
                },
                NudgeAction {
                    action_id: "snooze".to_string(),
                    label: format!("Để sau ({next_days} ngày)"),
                    params: Some(json!({ "hours": next_days * 24 })),
                },
                NudgeAction {
                    action_id: "drop_backlog_task".to_string(),
                    label: "Bỏ khỏi Backlog".to_string(),
                    params: None,
                },
            ],
        });
    }

    best
}
