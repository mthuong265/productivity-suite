# Core Engine v3 Changelog: Backlog (`stage = -1`) & Spaced-Repetition Nudge

Tài liệu này tổng hợp các thay đổi ở **Core App (`core-engine`, Migration v3)** để các Extension (**KPI Task Board** và **Mochi / Pocket Pet 3D**) điều chỉnh tương thích.

---

## 1. Thay đổi Database (`~/.local/share/productivity-suite/core.db`) — Migration v3 (`PRAGMA user_version = 3`)

1. **Bảng `tasks`**:
   - Ràng buộc `stage` mở rộng từ `CHECK (stage IN (0, 1, 2, 3))` thành:
     ```sql
     stage INTEGER NOT NULL DEFAULT 1 CHECK (stage IN (-1, 0, 1, 2, 3))
     ```
     Trong đó `stage = -1` là **`backlog`** (việc thuộc dự án nhưng chưa lên lịch làm).
   - Thêm cột mới:
     ```sql
     backlog_nudge_count INTEGER NOT NULL DEFAULT 0
     ```
   - Thêm index: `idx_tasks_backlog ON tasks(stage, project_id)`.
2. **Bảng `nudge_logs`**:
   - Ràng buộc `rule_code` bổ sung giá trị **`'backlog_review'`**.

---

## 2. Quy tắc Nghiệp vụ & Toán học cho `stage = -1` (`backlog`)

1. **Không dính KPI & SLA**:
   - Task `stage = -1` được lưu với `start_date = NULL`, `end_date = NULL`, `month_key = ''`, `released_at = NULL`.
   - Không tính vào số task đang mở $A_P$, **không kích hoạt Auto-Reopen** trên dự án đã đóng, **không kích hoạt `project_ready_to_close`**, và bị loại trừ hoàn toàn khỏi `core_get_kpi_summary`.
2. **Nhắc nhở theo đường cong trí nhớ (Spaced Repetition — `backlog_review`)**:
   - Chu kỳ nhắc giãn dần theo số lần đã nhắc (`backlog_nudge_count`):
     **3 ngày (72h) → 7 ngày (168h) → 14 ngày (336h) → 30 ngày (720h) → 60 ngày (1440h)**.
   - Điểm ưu tiên mềm nằm trong khoảng **`[1.0, 1.15]`** nên các task đang chạy bị kẹt (`fast_track_cap`, `task_stuck`), nợ sau release (`missed_req_untracked`), hoặc dự án chờ chốt (`project_ready_to_close`) **luôn được ưu tiên nhắc trước** nếu có.

---

## 3. Thay đổi Nudge Contract & Bridge (`window.ps.core`)

1. **API truy vấn mới**:
   - Tauri IPC: `core_list_backlog({ projectId })`
   - Extension Bridge: `window.ps.core.listBacklog({ projectId })` → trả về danh sách `Task` có `stage === -1`.
2. **Tạo task Backlog qua `ingestParsedChat`**:
   - Truyền `task.stage = -1` → Core tự động để trống `start_date`, `end_date`, `month_key = ""` và không kích hoạt Auto-Reopen.
3. **Payload `NudgeCandidate` khi `rule_code === "backlog_review"`**:
   - `entity`: `{ type: "task", id, title, project_id, project_name, stage: -1, stage_name: "backlog", duration_tier }`
   - `metrics` bổ sung: `backlog_nudge_count` và `next_review_days` (`7 | 14 | 30 | 60`).
   - `available_actions`:
     - `start_from_backlog` (`"Bắt đầu làm ngay"`)
     - `snooze` (`"Để sau (N ngày)"`, `params: { hours: N * 24 }`)
     - `drop_backlog_task` (`"Bỏ khỏi Backlog"`)
4. **Action mới trong `executeNudgeAction`**:
   - `start_from_backlog`: chuyển `stage` sang `1` (`in_progress`, hoặc `params.stage = 0` nếu muốn `research`), gán `started_at = now`, `start_date = today`, `month_key = YYYY-MM`, reset `backlog_nudge_count = 0`, và chạy Auto-Reopen nếu dự án đang đóng.
   - `drop_backlog_task`: xóa task backlog khỏi `tasks` và ghi `stage_history` (`backlog` → `dropped`).

---

## 4. Hướng dẫn điều chỉnh cho từng Extension

1. **Extension KPI Task Board (`kpi-task-board`)**:
   - Khi đọc/hiển thị bảng `tasks` hoặc tính KPI tháng (CUR/NCR/OTD/iPMS), **bắt buộc lọc `stage !== -1`** (hoặc `stage >= 0`) để không tính task backlog vào KPI tháng.
   - Có thể thêm tab/ngăn **Backlog** riêng gọi `window.ps.core.listBacklog()` (hoặc `SELECT ... WHERE stage = -1`) kèm nút **Bắt đầu làm** (`executeNudgeAction({ action_id: "start_from_backlog", ... })`) và **Xóa** (`drop_backlog_task`).
2. **Extension Mochi (`pocket-pet-3d`)**:
   - Xử lý `rule_code === "backlog_review"` trong handler `onNudgeTriggered` (câu thoại gợi nhớ nhẹ nhàng kiểu *"Việc ... nằm trong backlog X ngày rồi, bạn muốn bắt đầu làm hay để sau N ngày?"*).
   - Khi bóc tách chat user nói *"lưu vào backlog / để sau làm"*, gửi `ingestParsedChat` với `task.stage = -1`.
