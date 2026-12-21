//! Data models & Nudge Contract payloads for Core Engine.

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SlaConfig {
    pub work_start_minute: u32, // 08:30 -> 510
    pub work_end_minute: u32,   // 17:30 -> 1050
    pub heartbeat_start_minute: u32, // 08:30 -> 510
    pub heartbeat_end_minute: u32,   // 21:00 -> 1260
    pub l0_research_standard: f64,
    pub l1_in_progress_standard: f64,
    pub l2_upd_doc_standard: f64,
    pub l0_research_fast_track: f64,
    pub l1_in_progress_fast_track: f64,
    pub l2_upd_doc_fast_track: f64,
    pub l_cap_fast_track: f64,
    pub l_debt: f64,
    pub l_stale_active: f64,
    pub l_stale_parked: f64,
    pub l_buffer_close: f64,
    pub cooldown_fast_track_working: f64,
    pub cooldown_standard_cal: f64,
    pub cooldown_project_cal: f64,
    pub backlog_intervals_hours: Vec<f64>,
}

impl Default for SlaConfig {
    fn default() -> Self {
        Self {
            work_start_minute: 8 * 60 + 30,
            work_end_minute: 17 * 60 + 30,
            heartbeat_start_minute: 8 * 60 + 30,
            heartbeat_end_minute: 21 * 60,
            l0_research_standard: 336.0,
            l1_in_progress_standard: 120.0,
            l2_upd_doc_standard: 72.0,
            l0_research_fast_track: 8.0,
            l1_in_progress_fast_track: 8.0,
            l2_upd_doc_fast_track: 4.0,
            l_cap_fast_track: 21.0,
            l_debt: 48.0,
            l_stale_active: 720.0,
            l_stale_parked: 1440.0,
            l_buffer_close: 18.0,
            cooldown_fast_track_working: 4.0,
            cooldown_standard_cal: 72.0,
            cooldown_project_cal: 336.0,
            // Spaced-repetition memory curve: 3d -> 7d -> 14d -> 30d -> 60d
            backlog_intervals_hours: vec![72.0, 168.0, 336.0, 720.0, 1440.0],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub parent_project_id: Option<String>,
    pub name: String,
    pub project_type: String,
    pub status: String,
    pub status_entered_at: String,
    pub last_activity_at: String,
    pub review_at: Option<String>,
    pub closed_at: Option<String>,
    pub reopen_count: i64,
    pub last_nudged_at: Option<String>,
    pub snooze_until: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: String,
    pub project_id: String,
    pub parent_missed_req_id: Option<String>,
    pub title: String,
    pub duration_tier: String,
    pub entry_mode: String,
    pub stage: i64,
    pub est_hours: Option<f64>,
    pub act_hours: Option<f64>,
    pub stage_entered_at: String,
    pub started_at: String,
    pub released_at: Option<String>,
    pub release_outcome: Option<String>,
    pub last_nudged_at: Option<String>,
    pub snooze_until: Option<String>,
    pub created_at: String,
    #[serde(default = "default_kpi_code")]
    pub kpi_code: String,
    #[serde(default)]
    pub nc_cost: f64,
    #[serde(default)]
    pub start_date: Option<String>,
    #[serde(default)]
    pub end_date: Option<String>,
    #[serde(default)]
    pub month_key: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub backlog_nudge_count: i64,
}

fn default_kpi_code() -> String {
    "DGN-RF".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MissedReq {
    pub id: String,
    pub source_task_id: String,
    pub project_id: String,
    pub note: String,
    pub status: String,
    pub followup_task_id: Option<String>,
    pub last_nudged_at: Option<String>,
    pub snooze_until: Option<String>,
    pub created_at: String,
    pub resolved_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StageHistory {
    pub id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub from_state: Option<String>,
    pub to_state: String,
    pub changed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NudgeLog {
    pub id: String,
    pub rule_code: String,
    pub entity_type: String,
    pub entity_id: String,
    pub score: f64,
    pub generated_message: String,
    pub available_actions_json: String,
    pub status: String,
    pub action_taken: Option<String>,
    pub created_at: String,
    pub read_at: Option<String>,
    pub resolved_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EntityCurrentState {
    pub exists: bool,
    pub status: String,
    pub stage: Option<i64>,
    pub is_stale: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NudgeLogWithEntity {
    #[serde(flatten)]
    pub log: NudgeLog,
    pub available_actions: Vec<NudgeAction>,
    pub entity_state: EntityCurrentState,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyCheckin {
    pub date_key: String,
    pub morning_asked_at: Option<String>,
    pub evening_asked_at: Option<String>,
    pub user_reported_today: i64,
    pub consecutive_ignored: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NudgeAction {
    pub action_id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub params: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NudgeEntity {
    #[serde(rename = "type")]
    pub entity_type: String,
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub project_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub project_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stage: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stage_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration_tier: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NudgeMetrics {
    pub elapsed_working_hours: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cap_hours: Option<f64>,
    pub elapsed_in_stage_hours: f64,
    pub missed_reqs_open_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backlog_nudge_count: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_review_days: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NudgeCandidate {
    pub nudge_id: String,
    pub rule_code: String,
    pub score: f64,
    pub entity: NudgeEntity,
    pub metrics: NudgeMetrics,
    pub available_actions: Vec<NudgeAction>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestProject {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub match_id: Option<String>,
    #[serde(default)]
    pub project_type: Option<String>,
    #[serde(default)]
    pub intent: Option<String>,
    #[serde(default)]
    pub parent_project_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestTask {
    #[serde(default)]
    pub id: Option<String>,
    #[serde(default)]
    pub task_id: Option<String>,
    pub title: String,
    #[serde(default)]
    pub entry_mode: Option<String>,
    #[serde(default)]
    pub stage: Option<i64>,
    #[serde(default)]
    pub est_hours: Option<f64>,
    #[serde(default)]
    pub act_hours: Option<f64>,
    #[serde(default)]
    pub duration_tier: Option<String>,
    #[serde(default)]
    pub release_outcome: Option<String>,
    #[serde(default)]
    pub missed_req_notes: Vec<String>,
    #[serde(default)]
    pub done_at: Option<String>,
    #[serde(default)]
    pub kpi_code: Option<String>,
    #[serde(default)]
    pub nc_cost: Option<f64>,
    #[serde(default)]
    pub start_date: Option<String>,
    #[serde(default)]
    pub end_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestCheckinMeta {
    pub date_key: String,
    #[serde(default)]
    pub mark_reported_today: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestParsedChatPayload {
    #[serde(default)]
    pub task_id: Option<String>,
    #[serde(default)]
    pub project: Option<IngestProject>,
    pub task: IngestTask,
    #[serde(default)]
    pub checkin_meta: Option<IngestCheckinMeta>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngestResult {
    pub project_id: String,
    pub task_id: String,
    pub created_missed_req_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecuteNudgeActionPayload {
    pub action_id: String,
    pub entity_type: String,
    pub entity_id: String,
    #[serde(default)]
    pub nudge_id: Option<String>,
    #[serde(default)]
    pub params: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecuteActionResult {
    pub ok: bool,
    pub action_id: String,
    pub entity_type: String,
    pub entity_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub created_task_id: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KpiSummary {
    pub total_tasks: usize,
    pub live_tasks: usize,
    pub retroactive_tasks: usize,
    pub released_tasks: usize,
    pub total_est_hours: f64,
    pub total_act_hours: f64,
    pub within_21h_count: usize,
    pub within_21h_rate: f64,
    pub live_avg_lead_hours: f64,
    pub open_missed_reqs: usize,
}
