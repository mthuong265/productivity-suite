#!/usr/bin/env python3
# @ps.title Monthly Task Board
# @ps.keyword task
# @ps.mode table
# @ps.icon clipboard-check
# @ps.description Log monthly tasks with standard codes, view table, and copy/export to Excel (DD/MM/YYYY)
# @ps.ai_hint Manage user's monthly Excel task board. Commands via `query`:
# @ps.ai_hint - add {"task":"...","code":"DGN-RF","start_date":"DD/MM/YYYY","end_date":"DD/MM/YYYY","est":8,"act":10,"nc_cost":"-"} (Always choose the best matching code from: DSC-BA req/business analysis/content audit; DSC-US user research/surveys/interviews; DSC-IR discovery internal review; DSC-SR discovery stakeholder review; DEF-PR PRD/BRD/URD/user stories/flows/wireframes; DEF-IR def internal review; DEF-CO cross-team coordination with Dev/PM/BA/Marketing; DEF-SR def stakeholder review; DGN-RF UI design/mockup/prototype/spec/design assets/Figma; DGN-IR design internal review/workshop/debate/brainstorm; DGN-CO Dev/QC handoff/UAT/SME feedback; DPL-PC release/app store/user guide/launch; DPL-CL closing/archiving. Default dates=today DD/MM/YYYY, nc_cost="-").
# @ps.ai_hint - list [YYYY-MM] | update {"row":1,"month":"YYYY-MM","act":9,"est":8,"nc_cost":1,"code":"...","task":"..."} | delete <row> [YYYY-MM] | summary [YYYY-MM] | export_tsv [YYYY-MM] | export_csv [YYYY-MM] | codes

import csv
import datetime as dt
import getpass
import json
import os
import re
import subprocess
import sys
import uuid
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "task-board"
CONFIG_PATH = DATA_DIR / "config.json"
CODES_PATH = DATA_DIR / "standard_codes.json"

DEFAULT_CONFIG = {
    "username": getpass.getuser() or "thuongbm",
    "date_format": "%d/%m/%Y",
    "index_mode": "continuous",  # "continuous" or "weekly"
    "export_dir": str(Path.home() / "Documents" / "TaskBoards"),
    "include_header_in_tsv": False,
}

DEFAULT_CODES = [
    {
        "phase": "DSC",
        "code": "DSC-BA",
        "name": "Phân tích nghiệp vụ & yêu cầu, kiểm toán nội dung",
        "details": "Thu thập yêu cầu stakeholders, phân tích thị trường/đối thủ, content audit",
        "keywords": ["business", "audit", "nghiệp vụ", "thị trường", "đối thủ", "content audit"],
    },
    {
        "phase": "DSC",
        "code": "DSC-US",
        "name": "User research, surveys, user interviews",
        "details": "Phỏng vấn user, khảo sát, usability testing, tổng hợp insights",
        "keywords": ["research", "survey", "interview", "usability", "khảo sát", "phỏng vấn", "insight"],
    },
    {
        "phase": "DSC",
        "code": "DSC-IR",
        "name": "Discovery — Internal review & alignment",
        "details": "Họp align, brainstorm, rework dựa trên feedback nội bộ giai đoạn discovery",
        "keywords": ["discovery review", "brainstorm discovery"],
    },
    {
        "phase": "DSC",
        "code": "DSC-SR",
        "name": "Discovery — Stakeholder / SME / PO review & fixes",
        "details": "Trình bày findings với SME/PO/client, chỉnh sửa theo góp ý",
        "keywords": ["findings", "sme discovery"],
    },
    {
        "phase": "DEF",
        "code": "DEF-PR",
        "name": "Product requirements (BRD, PRD, URD, flows)",
        "details": "Xây dựng BRD/PRD/URD, định nghĩa user stories, use cases, flows, wireframe sơ bộ",
        "keywords": ["prd", "brd", "urd", "requirement", "user story", "flow", "wireframe", "define logic"],
    },
    {
        "phase": "DEF",
        "code": "DEF-IR",
        "name": "Definition — Internal review & alignment",
        "details": "Align nội bộ team, brainstorm, rework tài liệu yêu cầu",
        "keywords": ["def review", "rework prd"],
    },
    {
        "phase": "DEF",
        "code": "DEF-CO",
        "name": "Cross-team coordination",
        "details": "Confirm feasibility với Dev, scope với PM/PO, support BA, align Marketing/Ops",
        "keywords": ["support ba", "ba", "pm", "po", "cross-team", "align", "feasibility", "scope", "phối hợp"],
    },
    {
        "phase": "DEF",
        "code": "DEF-SR",
        "name": "Definition — Stakeholder review & feedback",
        "details": "Trình bày tài liệu yêu cầu với SME/PO/client, chờ approval sang DGN",
        "keywords": ["approval", "stakeholder def"],
    },
    {
        "phase": "DGN",
        "code": "DGN-RF",
        "name": "Solution refinement (UI/UX, mockup, prototype, spec)",
        "details": "Thiết kế UI, mockup, prototype, update Figma library, hoàn thiện spec & design assets",
        "keywords": ["ui", "ux", "mockup", "prototype", "figma", "design", "layout", "spec", "skin", "popup", "zone", "block", "icon", "assets"],
    },
    {
        "phase": "DGN",
        "code": "DGN-IR",
        "name": "Design — Internal review, workshop & alignment",
        "details": "Align nội bộ team, review solution, workshop, debate, brainstorm trong giai đoạn thiết kế",
        "keywords": ["workshop", "internal review", "debate", "brainstorm", "review design"],
    },
    {
        "phase": "DGN",
        "code": "DGN-CO",
        "name": "Cross-team & stakeholder coordination (Handoff / UAT)",
        "details": "Handoff cho Dev/QC, annotations, dev notes, hỗ trợ UAT, chỉnh sửa theo feedback SME",
        "keywords": ["handoff", "dev", "qc", "qa", "uat", "annotation", "implement"],
    },
    {
        "phase": "DPL",
        "code": "DPL-PC",
        "name": "Production coordination (Release & Launch)",
        "details": "Điều phối phát hành, app stores, release checklist/notes, tài liệu hướng dẫn end-user/CS",
        "keywords": ["release", "app store", "launch", "phát hành", "hướng dẫn", "end-user", "checklist"],
    },
    {
        "phase": "DPL",
        "code": "DPL-CL",
        "name": "Closing & archiving",
        "details": "Lưu trữ tài liệu dự án, tổng kết kết quả, bàn giao nguồn lực",
        "keywords": ["archive", "closing", "bàn giao", "lưu trữ", "tổng kết"],
    },
]


def ensure_store():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not CONFIG_PATH.exists():
        CONFIG_PATH.write_text(json.dumps(DEFAULT_CONFIG, ensure_ascii=False, indent=2), encoding="utf-8")
    if not CODES_PATH.exists():
        CODES_PATH.write_text(json.dumps(DEFAULT_CODES, ensure_ascii=False, indent=2), encoding="utf-8")


def load_config():
    ensure_store()
    try:
        cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        merged = dict(DEFAULT_CONFIG)
        merged.update(cfg)
        return merged
    except Exception:
        return dict(DEFAULT_CONFIG)


def load_codes():
    ensure_store()
    try:
        return json.loads(CODES_PATH.read_text(encoding="utf-8"))
    except Exception:
        return list(DEFAULT_CODES)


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
        day, mon = int(m.group(1)), int(m.group(2))
        return dt.date(today.year, mon, day)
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


def month_path(month_key):
    return DATA_DIR / f"{month_key}.json"


def load_tasks(month_key):
    ensure_store()
    p = month_path(month_key)
    if not p.exists():
        return []
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_tasks(month_key, tasks):
    ensure_store()
    month_path(month_key).write_text(
        json.dumps(tasks, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def format_num(val):
    if val is None:
        return "-"
    s = str(val).strip()
    if not s or s == "-" or s == "0" or s == "0.0":
        return "-"
    try:
        f = float(s)
        if f == 0:
            return "-"
        return str(int(f)) if f.is_integer() else f"{f:.2f}".rstrip("0").rstrip(".")
    except ValueError:
        return s


def parse_float(val):
    if val is None:
        return 0.0
    s = str(val).strip()
    if not s or s == "-":
        return 0.0
    try:
        return float(s)
    except ValueError:
        return 0.0


def infer_code(task_text, provided_code, codes):
    valid = {c["code"].upper(): c["code"] for c in codes}
    if provided_code:
        cand = str(provided_code).strip().upper()
        if cand in valid:
            return valid[cand]
    low = (task_text or "").lower()
    best_code = "DGN-RF"
    best_score = 0
    for c in codes:
        score = sum(1 for kw in c.get("keywords", []) if kw.lower() in low)
        if score > best_score:
            best_score = score
            best_code = c["code"]
    return best_code


def compute_row_numbers(tasks, cfg):
    mode = cfg.get("index_mode", "continuous")
    if mode != "weekly":
        return [str(i + 1) for i in range(len(tasks))]
    nums = []
    last_week = None
    counter = 0
    for t in tasks:
        d = parse_date(t.get("start_date"))
        wk = d.isocalendar()[:2]
        if wk != last_week:
            last_week = wk
            counter = 1
        else:
            counter += 1
        nums.append(str(counter))
    return nums


def sanitize_cell(s):
    return str(s if s is not None else "").replace("\t", " ").replace("\r", " ").replace("\n", " ").strip()


def build_table_response(month_key, tasks, cfg, codes=None, notice=None):
    if codes is None:
        codes = load_codes()
    columns = ["#", "Username", "Task", "Code", "Start date", "End date", "Est. total", "Act.", "NC-cost"]
    nums = compute_row_numbers(tasks, cfg)
    rows = []
    total_est = 0.0
    total_act = 0.0
    total_nc = 0.0

    for idx, t in enumerate(tasks):
        est_f = parse_float(t.get("est"))
        act_f = parse_float(t.get("act"))
        nc_f = parse_float(t.get("nc_cost"))
        total_est += est_f
        total_act += act_f
        total_nc += nc_f

        est_str = str(int(est_f)) if est_f.is_integer() else f"{est_f:.2f}".rstrip("0").rstrip(".")
        act_str = str(int(act_f)) if act_f.is_integer() else f"{act_f:.2f}".rstrip("0").rstrip(".")
        nc_str = format_num(t.get("nc_cost"))

        rows.append([
            nums[idx],
            sanitize_cell(t.get("username") or cfg["username"]),
            sanitize_cell(t.get("task")),
            sanitize_cell(t.get("code") or "DGN-RF"),
            sanitize_cell(t.get("start_date")),
            sanitize_cell(t.get("end_date")),
            est_str,
            act_str,
            nc_str,
        ])

    tsv_lines = []
    if cfg.get("include_header_in_tsv"):
        tsv_lines.append("\t".join(columns))
    for r in rows:
        tsv_lines.append("\t".join(r))
    tsv = "\n".join(tsv_lines)

    est_tot = str(int(total_est)) if total_est.is_integer() else f"{total_est:.1f}"
    act_tot = str(int(total_act)) if total_act.is_integer() else f"{total_act:.1f}"
    nc_tot = str(int(total_nc)) if total_nc.is_integer() else f"{total_nc:.1f}"
    summary = f"{month_key} · {len(rows)} tasks · Est {est_tot}h · Act {act_tot}h · NC {nc_tot}h"

    prev_m = shift_month(month_key, -1)
    next_m = shift_month(month_key, 1)
    actions = [
        {"label": "Prev", "query": f"list {prev_m}"},
        {"label": "Next", "query": f"list {next_m}"},
        {"label": "Export CSV", "query": f"export_csv {month_key}"},
        {"label": "Codes", "query": "codes"},
    ]

    return {
        "title": f"Task Board — {month_key}",
        "text": notice or summary,
        "columns": columns,
        "rows": rows,
        "summary": summary,
        "tsv": tsv,
        "actions": actions,
        "editable": {
            "fields": ["", "username", "task", "code", "start_date", "end_date", "est", "act", "nc_cost"],
            "context": {"month": month_key},
            "update_prefix": "update ",
            "add_prefix": "add ",
            "delete_prefix": "delete ",
            "options": {"code": [c["code"] for c in codes]},
        },
    }


def copy_to_clipboard(text):
    for cmd in (["xclip", "-selection", "clipboard"], ["xsel", "--clipboard", "--input"]):
        try:
            p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            p.communicate(text.encode("utf-8"), timeout=3)
            if p.returncode == 0:
                return True
        except Exception:
            continue
    return False


def handle_add(payload_str, cfg, codes):
    try:
        data = json.loads(payload_str)
    except Exception as e:
        raise ValueError(f"Invalid JSON for add: {e}")

    task_text = sanitize_cell(data.get("task") or data.get("title") or "")
    if not task_text:
        raise ValueError("Task description ('task') is required.")

    start_d = parse_date(data.get("start_date") or data.get("date"))
    end_d = parse_date(data.get("end_date"), fallback=start_d)
    if end_d < start_d:
        end_d = start_d

    code = infer_code(task_text, data.get("code"), codes)
    est = parse_float(data.get("est") if "est" in data else data.get("est_total"))
    act = parse_float(data.get("act") if "act" in data else data.get("actual"))
    nc_raw = data.get("nc_cost", "-")
    nc_val = format_num(nc_raw)

    month_key = data.get("month") or month_key_from_date(start_d)
    tasks = load_tasks(month_key)
    entry = {
        "id": uuid.uuid4().hex[:8],
        "username": sanitize_cell(data.get("username") or cfg["username"]),
        "task": task_text,
        "code": code,
        "start_date": fmt_date(start_d, cfg),
        "end_date": fmt_date(end_d, cfg),
        "est": est,
        "act": act,
        "nc_cost": nc_val,
        "created_at": dt.datetime.now().isoformat(timespec="seconds"),
    }
    tasks.append(entry)
    save_tasks(month_key, tasks)
    notice = (
        f"Logged #{len(tasks)} [{code}] {task_text} "
        f"({entry['start_date']} → {entry['end_date']}, Est: {est:g}h, Act: {act:g}h, NC-cost: {nc_val})"
    )
    return build_table_response(month_key, tasks, cfg, notice=notice)


def handle_update(payload_str, cfg, codes):
    try:
        data = json.loads(payload_str)
    except Exception as e:
        raise ValueError(f"Invalid JSON for update: {e}")

    month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    tasks = load_tasks(month_key)
    idx = None
    if "row" in data:
        r = int(data["row"]) - 1
        if 0 <= r < len(tasks):
            idx = r
    elif "id" in data:
        for i, t in enumerate(tasks):
            if t.get("id") == data["id"]:
                idx = i
                break
    if idx is None:
        raise ValueError(f"Task row not found in {month_key}.")

    t = tasks[idx]
    if "task" in data:
        t["task"] = sanitize_cell(data["task"])
    if "code" in data:
        t["code"] = infer_code(t["task"], data["code"], codes)
    if "start_date" in data:
        t["start_date"] = fmt_date(parse_date(data["start_date"]), cfg)
    if "end_date" in data:
        t["end_date"] = fmt_date(parse_date(data["end_date"]), cfg)
    if "est" in data or "est_total" in data:
        t["est"] = parse_float(data.get("est", data.get("est_total")))
    if "act" in data or "actual" in data:
        t["act"] = parse_float(data.get("act", data.get("actual")))
    if "nc_cost" in data:
        t["nc_cost"] = format_num(data["nc_cost"])
    if "username" in data:
        t["username"] = sanitize_cell(data["username"])

    save_tasks(month_key, tasks)
    return build_table_response(month_key, tasks, cfg, notice=f"Updated row #{idx + 1} in {month_key}.")


def handle_delete(arg_str, cfg):
    s = arg_str.strip()
    if s.startswith("{"):
        data = json.loads(s)
        row_num = int(data["row"])
        month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    else:
        parts = s.split()
        if not parts:
            raise ValueError("Usage: delete <row_number> [YYYY-MM]")
        row_num = int(parts[0])
        month_key = parts[1] if len(parts) > 1 else dt.date.today().strftime("%Y-%m")
    tasks = load_tasks(month_key)
    idx = row_num - 1
    if not (0 <= idx < len(tasks)):
        raise ValueError(f"Row #{row_num} not found in {month_key}.")
    removed = tasks.pop(idx)
    save_tasks(month_key, tasks)
    return build_table_response(
        month_key, tasks, cfg, notice=f"Deleted row #{row_num}: {removed.get('task', '')}"
    )


def handle_export_csv(month_key, cfg):
    tasks = load_tasks(month_key)
    table = build_table_response(month_key, tasks, cfg)
    export_dir = Path(os.path.expanduser(cfg.get("export_dir") or "~/Documents/TaskBoards"))
    export_dir.mkdir(parents=True, exist_ok=True)
    out_file = export_dir / f"task-board-{month_key}.csv"
    with out_file.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(table["columns"])
        w.writerows(table["rows"])
    table["text"] = f"Exported {len(tasks)} tasks to {out_file}"
    table["summary"] = f"Saved CSV → {out_file.name}"
    return table


def handle_codes(codes):
    rows = [[c.get("phase", ""), c["code"], c["name"], c.get("details", "")] for c in codes]
    return {
        "title": "Design Standard Task Codes",
        "text": f"{len(rows)} standard codes loaded from {CODES_PATH}",
        "columns": ["Phase", "Code", "Name", "Details"],
        "rows": rows,
        "summary": f"{len(rows)} codes · Editable in standard_codes.json",
        "tsv": "\n".join("\t".join(r) for r in rows),
        "actions": [{"label": "Back to Board", "query": "list"}],
    }


def main():
    cfg = load_config()
    codes = load_codes()
    raw_query = (os.environ.get("PS_QUERY") or (sys.argv[1] if len(sys.argv) > 1 else "")).strip()
    today_month = dt.date.today().strftime("%Y-%m")

    if not raw_query:
        tasks = load_tasks(today_month)
        print(json.dumps(build_table_response(today_month, tasks, cfg), ensure_ascii=False))
        return

    parts = raw_query.split(None, 1)
    cmd = parts[0].lower()
    arg = parts[1].strip() if len(parts) > 1 else ""

    if cmd == "list":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        tasks = load_tasks(m)
        print(json.dumps(build_table_response(m, tasks, cfg), ensure_ascii=False))
    elif cmd == "add":
        print(json.dumps(handle_add(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "update":
        print(json.dumps(handle_update(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "delete":
        print(json.dumps(handle_delete(arg, cfg), ensure_ascii=False))
    elif cmd == "codes":
        print(json.dumps(handle_codes(codes), ensure_ascii=False))
    elif cmd == "export_csv":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(handle_export_csv(m, cfg), ensure_ascii=False))
    elif cmd == "export_tsv":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        tasks = load_tasks(m)
        tbl = build_table_response(m, tasks, cfg)
        ok = copy_to_clipboard(tbl["tsv"])
        tbl["text"] = (
            f"Copied {len(tasks)} rows ({m}) as Excel TSV to clipboard — paste with Ctrl+V in Excel."
            if ok
            else f"Generated Excel TSV for {len(tasks)} rows ({m})."
        )
        print(json.dumps(tbl, ensure_ascii=False))
    elif cmd == "summary":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        tasks = load_tasks(m)
        by_code = {}
        for t in tasks:
            c = t.get("code") or "DGN-RF"
            b = by_code.setdefault(c, {"count": 0, "est": 0.0, "act": 0.0, "nc": 0.0})
            b["count"] += 1
            b["est"] += parse_float(t.get("est"))
            b["act"] += parse_float(t.get("act"))
            b["nc"] += parse_float(t.get("nc_cost"))
        rows = [
            [c, str(v["count"]), f"{v['est']:g}", f"{v['act']:g}", f"{v['nc']:g}"]
            for c, v in sorted(by_code.items())
        ]
        print(
            json.dumps(
                {
                    "title": f"Task Summary — {m}",
                    "text": f"Summary for {m}: {len(tasks)} tasks across {len(by_code)} codes.",
                    "columns": ["Code", "Tasks", "Est. total", "Act.", "NC-cost"],
                    "rows": rows,
                    "summary": f"{m} · {len(tasks)} tasks",
                    "tsv": "\n".join("\t".join(r) for r in rows),
                    "actions": [{"label": "Full Board", "query": f"list {m}"}],
                },
                ensure_ascii=False,
            )
        )
    else:
        # Allow direct month filter like `/ext task 2026-11`
        if re.match(r"^\d{4}-\d{2}$", raw_query):
            tasks = load_tasks(raw_query)
            print(json.dumps(build_table_response(raw_query, tasks, cfg), ensure_ascii=False))
        else:
            raise ValueError(f"Unknown command: {cmd}. Use: list, add, update, delete, summary, export_tsv, export_csv, codes.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
