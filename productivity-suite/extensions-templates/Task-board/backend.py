#!/usr/bin/env python3
# @ps.title Personal KPI Task Board
# @ps.keyword task
# @ps.mode webview
# @ps.icon clipboard-check
# @ps.description Single-user monthly KPI task board (CUR/NCR/OTD + iPMS Score A1-6) with clean Webview UI and Google Sheets DB sync
# @ps.ai_hint Manage single user's personal KPI task board (auto-computes CUR/NCR/OTD via Fibonacci & iPMS Score A1-6, syncs Google Sheet). Commands via `query`:
# @ps.ai_hint - add {"task":"...","code":"<BEST_CODE>","start_date":"DD/MM/YYYY","end_date":"DD/MM/YYYY","est":8,"act":8,"nc_cost":"-"} — ALWAYS compare the task name/content against the standard Code instructions below (or call `codes` if unsure) to pick the most accurate code: DSC-BA (business/task requirements, market/competitor analysis, content audit); DSC-US (user research, surveys, interviews, usability testing); DSC-IR (discovery internal review/brainstorm); DSC-SR (discovery stakeholder/SME/PO review & fixes); DEF-PR (BRD/PRD/URD, user stories, use cases, flows, lofi wireframes); DEF-IR (definition internal review/rework); DEF-CO (cross-team coordination with Dev/PM/PO/BA/Marketing, feasibility/scope); DEF-SR (definition stakeholder review/approval); DGN-RF (UI/UX design, mockup, hifi wireframe, prototype, spec, Figma library/assets, skin/layout); DGN-IR (design internal review, workshop, debate, brainstorm); DGN-CO (Dev/QC handoff, annotations, UAT support, SME design fixes); DPL-PC (release/launch coordination, app stores, release notes, user guide); DPL-CL (closing, archiving, handover). Default dates=today DD/MM/YYYY, nc_cost="-".
# @ps.ai_hint - state [YYYY-MM] | list [YYYY-MM] | kpi [YYYY-MM] | codes | update {"row":1,"month":"YYYY-MM","task":"...","code":"...","est":8,"act":9,"nc_cost":1} | delete {"row":1,"month":"YYYY-MM"}
# @ps.ai_hint - set_capacity <hours> [YYYY-MM] | set_reviewed <score|auto> [YYYY-MM] | sync [YYYY-MM] | pull [YYYY-MM] | push [YYYY-MM] | export_csv [YYYY-MM] | export_tsv [YYYY-MM]

import csv
import datetime as dt
import getpass
try:
    import fcntl
except Exception:
    fcntl = None
import json
import math
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

DATA_DIR = Path.home() / ".local" / "share" / "productivity-suite" / "task-board"
CONFIG_PATH = DATA_DIR / "config.json"
CODES_PATH = DATA_DIR / "standard_codes.json"
META_PATH = DATA_DIR / "monthly_meta.json"

DEFAULT_CONFIG = {
    "username": "thuongbm",
    "full_name": "Bùi Mạnh Thường",
    "emp_id": "00334508",
    "title": "Designer",
    "default_capacity": 160.0,
    "date_format": "%d/%m/%Y",
    "index_mode": "continuous",
    "export_dir": str(Path.home() / "Documents" / "TaskBoards"),
    "include_header_in_tsv": False,
    "gsheet_webapp_url": "",
    "gsheet_token": "",
    "auto_sync_gsheet": True,
    "gsheet_timeout_sec": 15,
    "sync_debounce_sec": 1.5,
    "weights": {"cur": 20.0, "ncr": 20.0, "otd": 60.0},
    "cur_map": [
        {"target": 0.60, "score": 8.0},
        {"target": 0.72, "score": 13.0},
        {"target": 0.80, "score": 16.0},
        {"target": 0.85, "score": 18.0},
        {"target": 0.88, "score": 19.0},
        {"target": 0.90, "score": 20.0},
    ],
    "ncr_map": [
        {"target": 0.86, "score": 8.0},
        {"target": 0.91, "score": 13.0},
        {"target": 0.94, "score": 16.0},
        {"target": 0.96, "score": 18.0},
        {"target": 0.97, "score": 19.0},
        {"target": 0.98, "score": 20.0},
    ],
    "otd_map": [
        {"target": 0.65, "score": 41.0},
        {"target": 0.77, "score": 49.0},
        {"target": 0.85, "score": 54.0},
        {"target": 0.90, "score": 57.0},
        {"target": 0.93, "score": 59.0},
        {"target": 0.95, "score": 60.0},
    ],
    "ipms_scale": [
        {"score": 0.0, "factor": "K = 0", "xmin": 0.0, "xmax": 0.0, "ymin": 0.0, "ymax": 0.0},
        {"score": 6.5, "factor": "K = 0.6 (E | A6)", "xmin": 6.5, "xmax": 7.8, "ymin": 7.0, "ymax": 7.5},
        {"score": 7.8, "factor": "K = 0.8 (D | A5)", "xmin": 7.8, "xmax": 8.6, "ymin": 7.5, "ymax": 8.0},
        {"score": 8.6, "factor": "K = 1 (C | A4)", "xmin": 8.6, "xmax": 9.1, "ymin": 8.0, "ymax": 9.0},
        {"score": 9.1, "factor": "K = 1.1 (B | A3)", "xmin": 9.1, "xmax": 9.4, "ymin": 9.0, "ymax": 9.4},
        {"score": 9.4, "factor": "K = 1.2 (B+ | A2)", "xmin": 9.4, "xmax": 9.6, "ymin": 9.4, "ymax": 9.7},
        {"score": 9.6, "factor": "K = 1.3 (A | A1)", "xmin": 9.6, "xmax": 9.7, "ymin": 9.7, "ymax": 10.0},
        {"score": 9.7, "factor": "K = 1.4 (A+ | A*)", "xmin": 9.7, "xmax": 10.0, "ymin": 10.0, "ymax": 10.0},
    ],
}

DEFAULT_CODES = [
    {"phase": "DSC", "code": "DSC-BA", "name": "Business Analysis & Content Audit", "keywords": ["business", "audit", "nghiệp vụ", "thị trường", "đối thủ"]},
    {"phase": "DSC", "code": "DSC-US", "name": "User Research & Interviews", "keywords": ["research", "survey", "interview", "usability", "khảo sát", "phỏng vấn"]},
    {"phase": "DSC", "code": "DSC-IR", "name": "Discovery Internal Review", "keywords": ["discovery review"]},
    {"phase": "DSC", "code": "DSC-SR", "name": "Discovery Stakeholder Review", "keywords": ["findings", "sme discovery"]},
    {"phase": "DEF", "code": "DEF-PR", "name": "Product Requirements & Flows", "keywords": ["prd", "brd", "urd", "requirement", "user story", "flow", "wireframe"]},
    {"phase": "DEF", "code": "DEF-IR", "name": "Definition Internal Review", "keywords": ["def review", "rework prd"]},
    {"phase": "DEF", "code": "DEF-CO", "name": "Cross-team Coordination", "keywords": ["support ba", "pm", "po", "cross-team", "align", "feasibility", "scope"]},
    {"phase": "DEF", "code": "DEF-SR", "name": "Definition Stakeholder Review", "keywords": ["approval", "stakeholder def"]},
    {"phase": "DGN", "code": "DGN-RF", "name": "Solution Refinement (UI/Prototype/Spec)", "keywords": ["ui", "ux", "mockup", "prototype", "figma", "design", "layout", "spec", "skin", "popup", "block"]},
    {"phase": "DGN", "code": "DGN-IR", "name": "Design Internal Review & Workshop", "keywords": ["workshop", "internal review", "debate", "brainstorm", "review design"]},
    {"phase": "DGN", "code": "DGN-CO", "name": "Dev/QC Handoff & UAT", "keywords": ["handoff", "dev", "qc", "qa", "uat", "annotation", "implement"]},
    {"phase": "DPL", "code": "DPL-PC", "name": "Production Coordination & Release", "keywords": ["release", "app store", "launch", "phát hành", "hướng dẫn", "checklist"]},
    {"phase": "DPL", "code": "DPL-CL", "name": "Closing & Archiving", "keywords": ["archive", "closing", "bàn giao", "lưu trữ"]},
]


# -------------------- Storage & Config --------------------

def ensure_store():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not CONFIG_PATH.exists():
        cfg = dict(DEFAULT_CONFIG)
        cfg["username"] = cfg["username"] or getpass.getuser() or "thuongbm"
        CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    if not CODES_PATH.exists():
        CODES_PATH.write_text(json.dumps(DEFAULT_CODES, ensure_ascii=False, indent=2), encoding="utf-8")
    if not META_PATH.exists():
        META_PATH.write_text(json.dumps({}, ensure_ascii=False, indent=2), encoding="utf-8")


def load_config():
    ensure_store()
    try:
        raw = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        merged = dict(DEFAULT_CONFIG)
        merged.update(raw)
        return merged
    except Exception:
        return dict(DEFAULT_CONFIG)


def save_config(cfg):
    ensure_store()
    CONFIG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")


def load_codes():
    ensure_store()
    try:
        return json.loads(CODES_PATH.read_text(encoding="utf-8"))
    except Exception:
        return list(DEFAULT_CODES)


def load_all_meta():
    ensure_store()
    try:
        data = json.loads(META_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_all_meta(meta):
    ensure_store()
    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")


def get_month_meta(month_key, cfg):
    m = load_all_meta().get(month_key, {})
    return {
        "capacity": parse_float(m.get("capacity"), default=parse_float(cfg.get("default_capacity"), 160.0)),
        "reviewed_override": m.get("reviewed_override", None),
        "dirty": bool(m.get("dirty", False)),
    }


def set_month_meta(month_key, **updates):
    all_meta = load_all_meta()
    cur = all_meta.get(month_key, {})
    cur.update(updates)
    all_meta[month_key] = cur
    save_all_meta(all_meta)
    return cur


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
    month_path(month_key).write_text(json.dumps(tasks, ensure_ascii=False, indent=2), encoding="utf-8")


# -------------------- Helpers --------------------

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
        return dt.date(today.year, int(m.group(2)), int(m.group(1)))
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


def parse_float(val, default=0.0):
    if val is None:
        return default
    s = str(val).strip()
    if not s or s == "-":
        return default
    try:
        return float(s)
    except ValueError:
        return default


def format_num(val):
    if val is None:
        return "-"
    s = str(val).strip()
    if not s or s in ("-", "0", "0.0"):
        return "-"
    try:
        f = float(s)
        if f == 0:
            return "-"
        return str(int(f)) if f.is_integer() else f"{f:.2f}".rstrip("0").rstrip(".")
    except ValueError:
        return s


def fmt_hours(f):
    return str(int(f)) if float(f).is_integer() else f"{f:.2f}".rstrip("0").rstrip(".")


def sanitize_cell(s):
    return str(s if s is not None else "").replace("\t", " ").replace("\r", " ").replace("\n", " ").strip()


def infer_code(task_text, provided_code, codes):
    valid = {c["code"].upper(): c["code"] for c in codes}
    if provided_code:
        cand = str(provided_code).strip().upper()
        if cand in valid:
            return valid[cand]
    low = (task_text or "").lower()
    best_code, best_score = "DGN-RF", 0
    for c in codes:
        score = sum(1 for kw in c.get("keywords", []) if kw.lower() in low)
        if score > best_score:
            best_score = score
            best_code = c["code"]
    return best_code


# -------------------- KPI & iPMS Engine (Exact Excel Match) --------------------

def round_half_up(val, digits=0):
    factor = 10 ** digits
    return math.floor(val * factor + 0.5 + 1e-12) / factor


def round_down(val, digits=1):
    factor = 10 ** digits
    return math.floor(val * factor + 1e-9) / factor


def lookup_fib_score(rate, mapping):
    sorted_map = sorted(mapping, key=lambda r: float(r["target"]))
    score, matched, next_tier = 0.0, None, None
    for tier in sorted_map:
        if rate + 1e-12 >= float(tier["target"]):
            score = float(tier["score"])
            matched = tier
        else:
            next_tier = tier
            break
    return score, matched, next_tier


def lookup_grade_tier(reviewed_score, scale):
    sorted_scale = sorted(scale, key=lambda r: float(r["score"]))
    matched = sorted_scale[0]
    for tier in sorted_scale:
        if reviewed_score + 1e-12 >= float(tier["score"]):
            matched = tier
        else:
            break
    return matched


def compute_kpi(tasks, month_key, cfg):
    meta = get_month_meta(month_key, cfg)
    capacity = float(meta["capacity"])
    total_est = sum(parse_float(t.get("est")) for t in tasks)
    total_act = sum(parse_float(t.get("act")) for t in tasks)
    total_nc = sum(parse_float(t.get("nc_cost")) for t in tasks)

    cur_result = (total_act / capacity) if capacity > 0 else 0.0
    ncr_result = (total_nc / total_est) if total_est > 0 else 0.0
    compliance_rate = 1.0 - ncr_result
    otd_result = (total_act / total_est) if total_est > 0 else 0.0

    cur_score, _, cur_next = lookup_fib_score(cur_result, cfg["cur_map"])
    ncr_score, _, ncr_next = lookup_fib_score(compliance_rate, cfg["ncr_map"])
    otd_score, _, otd_next = lookup_fib_score(otd_result, cfg["otd_map"])

    weights = cfg.get("weights", {"cur": 20.0, "ncr": 20.0, "otd": 60.0})
    cur_w = float(weights.get("cur", 20.0))
    ncr_w = float(weights.get("ncr", 20.0))
    otd_w = float(weights.get("otd", 60.0))
    max_score = cur_w + ncr_w + otd_w

    personal_score = cur_score + ncr_score + otd_score
    index_val = (personal_score / max_score) if max_score > 0 else 0.0
    final_score = round_half_up(index_val, 3) * 10.0

    reviewed_override = meta.get("reviewed_override")
    has_override = reviewed_override is not None and str(reviewed_override).strip() != ""
    reviewed_score = float(reviewed_override) if has_override else round_half_up(final_score, 1)

    grade_tier = lookup_grade_tier(reviewed_score, cfg["ipms_scale"])
    grade = grade_tier["factor"]
    basis_score = reviewed_score if has_override else final_score

    xmin, xmax = float(grade_tier["xmin"]), float(grade_tier["xmax"])
    ymin, ymax = float(grade_tier["ymin"]), float(grade_tier["ymax"])
    if xmax == xmin:
        score_a16 = 0.0
    else:
        raw_a16 = ymin + ((basis_score - xmin) / (xmax - xmin)) * (ymax - ymin)
        score_a16 = round_down(raw_a16, 1) if raw_a16 > 0 else 0.0

    if basis_score == 0 or score_a16 == 0:
        ipms_cur = ipms_ncr = ipms_otd = 0.0
    else:
        ratio = score_a16 / basis_score
        ipms_cur = ratio * (cur_score / (cur_w / 10.0)) if cur_w > 0 else 0.0
        ipms_ncr = ratio * (ncr_score / (ncr_w / 10.0)) if ncr_w > 0 else 0.0
        ipms_otd = ratio * (otd_score / (otd_w / 10.0)) if otd_w > 0 else 0.0

    return {
        "month": month_key,
        "capacity": capacity,
        "total_est": total_est,
        "total_act": total_act,
        "total_nc": total_nc,
        "cur": cur_result,
        "ncr": ncr_result,
        "compliance": compliance_rate,
        "otd": otd_result,
        "cur_score": cur_score,
        "ncr_score": ncr_score,
        "otd_score": otd_score,
        "cur_w": cur_w,
        "ncr_w": ncr_w,
        "otd_w": otd_w,
        "cur_next": cur_next,
        "ncr_next": ncr_next,
        "otd_next": otd_next,
        "personal_score": personal_score,
        "max_score": max_score,
        "index": index_val,
        "final_score": final_score,
        "reviewed_score": reviewed_score,
        "has_override": has_override,
        "grade": grade,
        "score_a16": score_a16,
        "ipms_cur": ipms_cur,
        "ipms_ncr": ipms_ncr,
        "ipms_otd": ipms_otd,
    }


def build_tsv(tasks, cfg):
    username = sanitize_cell(cfg["username"])
    lines = []
    if cfg.get("include_header_in_tsv"):
        lines.append("\t".join(["#", "Username", "Task", "Code", "Start date", "End date", "Est. total", "Act.", "NC-cost"]))
    for idx, t in enumerate(tasks):
        lines.append("\t".join([
            str(idx + 1),
            username,
            sanitize_cell(t.get("task")),
            sanitize_cell(t.get("code") or "DGN-RF"),
            sanitize_cell(t.get("start_date")),
            sanitize_cell(t.get("end_date")),
            fmt_hours(parse_float(t.get("est"))),
            fmt_hours(parse_float(t.get("act"))),
            format_num(t.get("nc_cost")),
        ]))
    return "\n".join(lines)


# -------------------- Google Sheets DB Sync (Non-blocking Debounced) --------------------

def gsheet_enabled(cfg):
    return bool((cfg.get("gsheet_webapp_url") or "").strip())


def gsheet_request(cfg, method="GET", params=None, body=None):
    url = (cfg.get("gsheet_webapp_url") or "").strip()
    if not url:
        raise ValueError("Chưa cấu hình gsheet_webapp_url.")
    token = (cfg.get("gsheet_token") or "").strip()
    timeout = max(15, int(cfg.get("gsheet_timeout_sec") or 15))

    if method.upper() == "GET":
        q = dict(params or {})
        if token:
            q["token"] = token
        req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(q)}", method="GET")
    else:
        payload = dict(body or {})
        if token:
            payload["token"] = token
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            url, data=data, headers={"Content-Type": "application/json; charset=utf-8"}, method="POST"
        )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            if not parsed.get("ok", False):
                raise ValueError(parsed.get("error") or "Google Sheet error")
            return parsed
    except urllib.error.URLError as e:
        raise ConnectionError(f"Không kết nối được Google Sheet: {e.reason}")


def push_month_to_gsheet(month_key, tasks, cfg):
    kpi = compute_kpi(tasks, month_key, cfg)
    payload = {
        "action": "push_month",
        "month": month_key,
        "user": {
            "username": cfg["username"],
            "full_name": cfg.get("full_name", ""),
            "emp_id": cfg.get("emp_id", ""),
            "title": cfg.get("title", ""),
        },
        "tasks": tasks,
        "kpi": {
            "capacity": kpi["capacity"],
            "total_est": kpi["total_est"],
            "total_act": kpi["total_act"],
            "total_nc": kpi["total_nc"],
            "cur": round(kpi["cur"], 6),
            "cur_score": kpi["cur_score"],
            "ncr": round(kpi["ncr"], 6),
            "ncr_score": kpi["ncr_score"],
            "otd": round(kpi["otd"], 6),
            "otd_score": kpi["otd_score"],
            "personal_score": kpi["personal_score"],
            "final_score": round(kpi["final_score"], 2),
            "reviewed_score": round(kpi["reviewed_score"], 2),
            "grade": kpi["grade"],
            "score_a16": round(kpi["score_a16"], 1),
            "ipms_cur": round(kpi["ipms_cur"], 2),
            "ipms_ncr": round(kpi["ipms_ncr"], 2),
            "ipms_otd": round(kpi["ipms_otd"], 2),
        },
    }
    return gsheet_request(cfg, method="POST", body=payload)


def pull_month_from_gsheet(month_key, cfg):
    res = gsheet_request(cfg, method="GET", params={"action": "pull", "month": month_key})
    remote_tasks = res.get("tasks", [])
    remote_cap = res.get("capacity")
    if remote_cap is not None and str(remote_cap).strip() != "":
        set_month_meta(month_key, capacity=parse_float(remote_cap, cfg.get("default_capacity", 160.0)))
    save_tasks(month_key, remote_tasks)
    return remote_tasks


def _sync_stamp_path(month_key):
    return DATA_DIR / f".sync_stamp_{month_key}"


def _sync_lock_path(month_key):
    return DATA_DIR / f".sync_lock_{month_key}"


def locked_push_month(month_key, cfg, only_if_dirty=False):
    ensure_store()
    lock_file = _sync_lock_path(month_key).open("w", encoding="utf-8")
    try:
        if fcntl is not None:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX)
        if only_if_dirty and not get_month_meta(month_key, cfg).get("dirty", False):
            return False, len(load_tasks(month_key))
        tasks = load_tasks(month_key)
        push_month_to_gsheet(month_key, tasks, cfg)
        set_month_meta(month_key, dirty=False)
        return True, len(tasks)
    finally:
        try:
            if fcntl is not None:
                fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)
        except Exception:
            pass
        lock_file.close()


def maybe_auto_push(month_key, cfg):
    """Mark month dirty and schedule a single debounced background push (safe via stamp + flock)."""
    if not gsheet_enabled(cfg):
        return False
    set_month_meta(month_key, dirty=True)
    if not cfg.get("auto_sync_gsheet", True):
        return False
    try:
        ensure_store()
        token = uuid.uuid4().hex
        _sync_stamp_path(month_key).write_text(token, encoding="utf-8")
        subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), "_bg_push", f"{month_key}:{token}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        return True
    except Exception:
        return False


def handle_bg_push(arg_str, cfg):
    if not gsheet_enabled(cfg) or not cfg.get("auto_sync_gsheet", True):
        return
    if ":" in arg_str:
        month_key, token = arg_str.split(":", 1)
    else:
        month_key, token = arg_str.strip(), ""
    if not re.match(r"^\d{4}-\d{2}$", month_key):
        return
    delay = max(0.5, float(cfg.get("sync_debounce_sec") or 1.5))
    time.sleep(delay)
    stamp_file = _sync_stamp_path(month_key)
    if token and stamp_file.exists():
        try:
            if stamp_file.read_text(encoding="utf-8").strip() != token:
                return
        except Exception:
            pass
    try:
        locked_push_month(month_key, cfg, only_if_dirty=True)
    except Exception:
        # Leave dirty=True so user can retry or next edit retries
        pass


# -------------------- JSON State Payload --------------------

def build_state_payload(month_key, cfg, codes=None, notice=None, syncing=False):
    if codes is None:
        codes = load_codes()
    tasks = load_tasks(month_key)
    kpi = compute_kpi(tasks, month_key, cfg)
    return {
        "month": month_key,
        "prev_month": shift_month(month_key, -1),
        "next_month": shift_month(month_key, 1),
        "today_str": fmt_date(dt.date.today(), cfg),
        "user": {
            "username": cfg["username"],
            "full_name": cfg.get("full_name", ""),
            "title": cfg.get("title", ""),
        },
        "gsheet_enabled": gsheet_enabled(cfg),
        "gsheet_url": (cfg.get("gsheet_webapp_url") or "").strip(),
        "gsheet_token": (cfg.get("gsheet_token") or "").strip(),
        "auto_sync": bool(cfg.get("auto_sync_gsheet", True)),
        "sync_debounce_ms": int(max(500, float(cfg.get("sync_debounce_sec") or 1.5) * 1000)),
        "dirty": get_month_meta(month_key, cfg).get("dirty", False),
        "syncing": syncing,
        "notice": notice or "",
        "codes": [{"code": c["code"], "name": c.get("name", ""), "phase": c.get("phase", "")} for c in codes],
        "tasks": tasks,
        "kpi": kpi,
        "tsv": build_tsv(tasks, cfg),
    }


# -------------------- Command Handlers --------------------

def handle_add(payload_str, cfg, codes):
    data = json.loads(payload_str)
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
    nc_val = format_num(data.get("nc_cost", "-"))
    month_key = data.get("month") or month_key_from_date(start_d)
    tasks = load_tasks(month_key)
    new_entry = {
        "id": uuid.uuid4().hex[:8],
        "username": sanitize_cell(cfg["username"]),
        "task": task_text,
        "code": code,
        "start_date": fmt_date(start_d, cfg),
        "end_date": fmt_date(end_d, cfg),
        "est": est,
        "act": act,
        "nc_cost": nc_val,
        "updated_at": dt.datetime.now().isoformat(timespec="seconds"),
    }
    # Guard against accidental double-submit of identical task within 10s
    if tasks:
        last = tasks[-1]
        same_fields = (
            last.get("task") == new_entry["task"]
            and last.get("code") == new_entry["code"]
            and last.get("start_date") == new_entry["start_date"]
            and last.get("end_date") == new_entry["end_date"]
            and parse_float(last.get("est")) == est
            and parse_float(last.get("act")) == act
        )
        if same_fields:
            try:
                prev_ts = dt.datetime.fromisoformat(last.get("updated_at", ""))
                if (dt.datetime.now() - prev_ts).total_seconds() < 10:
                    return build_state_payload(month_key, cfg, codes=codes, notice="Bỏ qua task trùng vừa thêm")
            except Exception:
                pass
    tasks.append(new_entry)
    save_tasks(month_key, tasks)
    syncing = maybe_auto_push(month_key, cfg)
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã thêm task #{len(tasks)}", syncing=syncing)


def handle_update(payload_str, cfg, codes):
    data = json.loads(payload_str)
    month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    tasks = load_tasks(month_key)
    idx = int(data["row"]) - 1 if "row" in data else -1
    if not (0 <= idx < len(tasks)):
        raise ValueError(f"Không tìm thấy dòng task trong tháng {month_key}.")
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
    t["updated_at"] = dt.datetime.now().isoformat(timespec="seconds")
    save_tasks(month_key, tasks)
    syncing = maybe_auto_push(month_key, cfg)
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã lưu dòng #{idx + 1}", syncing=syncing)


def handle_delete(arg_str, cfg, codes):
    s = arg_str.strip()
    if s.startswith("{"):
        data = json.loads(s)
        row_num = int(data["row"])
        month_key = data.get("month") or dt.date.today().strftime("%Y-%m")
    else:
        parts = s.split()
        row_num = int(parts[0])
        month_key = parts[1] if len(parts) > 1 else dt.date.today().strftime("%Y-%m")
    tasks = load_tasks(month_key)
    idx = row_num - 1
    if not (0 <= idx < len(tasks)):
        raise ValueError(f"Không tìm thấy dòng #{row_num}.")
    tasks.pop(idx)
    save_tasks(month_key, tasks)
    syncing = maybe_auto_push(month_key, cfg)
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã xóa dòng #{row_num}", syncing=syncing)


def handle_set_capacity(arg_str, cfg, codes):
    parts = arg_str.split()
    cap = parse_float(parts[0], -1) if parts else -1
    if cap <= 0:
        raise ValueError("Capacity phải > 0.")
    month_key = parts[1] if len(parts) > 1 and re.match(r"^\d{4}-\d{2}$", parts[1]) else dt.date.today().strftime("%Y-%m")
    set_month_meta(month_key, capacity=cap)
    syncing = maybe_auto_push(month_key, cfg)
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Capacity {month_key} = {fmt_hours(cap)}h", syncing=syncing)


def handle_set_reviewed(arg_str, cfg, codes):
    parts = arg_str.split()
    if not parts:
        raise ValueError("Cú pháp: set_reviewed <score|auto> [YYYY-MM]")
    month_key = parts[1] if len(parts) > 1 and re.match(r"^\d{4}-\d{2}$", parts[1]) else dt.date.today().strftime("%Y-%m")
    if parts[0].lower() in ("auto", "reset", "none", "-"):
        set_month_meta(month_key, reviewed_override=None)
        msg = "Reviewed score: tự động"
    else:
        val = parse_float(parts[0], -1)
        if not (0 <= val <= 10):
            raise ValueError("Reviewed score phải từ 0 đến 10.")
        set_month_meta(month_key, reviewed_override=val)
        msg = f"Reviewed score = {val:.1f}"
    syncing = maybe_auto_push(month_key, cfg)
    return build_state_payload(month_key, cfg, codes=codes, notice=msg, syncing=syncing)


def handle_setup_gsheet(arg_str, cfg, codes):
    data = json.loads(arg_str)
    url = (data.get("url") or "").strip()
    token = (data.get("token") or "").strip()
    m = data.get("month") or dt.date.today().strftime("%Y-%m")
    if not url:
        cfg["gsheet_webapp_url"] = ""
        cfg["gsheet_token"] = ""
        save_config(cfg)
        return build_state_payload(m, cfg, codes=codes, notice="Đã ngắt kết nối Google Sheet")
    if not url.startswith("https://"):
        raise ValueError("URL Apps Script phải bắt đầu bằng https://")
    cfg["gsheet_webapp_url"] = url
    cfg["gsheet_token"] = token
    if "auto_sync" in data:
        cfg["auto_sync_gsheet"] = bool(data["auto_sync"])
    save_config(cfg)
    ping = gsheet_request(cfg, method="GET", params={"action": "ping"})
    return build_state_payload(m, cfg, codes=codes, notice=f"Đã lưu & nối Sheet: {ping.get('spreadsheet_name', 'OK')}")


def handle_dedup(month_key, cfg, codes):
    tasks = load_tasks(month_key)
    seen = set()
    unique = []
    for t in tasks:
        key = (
            sanitize_cell(t.get("task")),
            sanitize_cell(t.get("code")),
            sanitize_cell(t.get("start_date")),
            sanitize_cell(t.get("end_date")),
            parse_float(t.get("est")),
            parse_float(t.get("act")),
            format_num(t.get("nc_cost")),
        )
        if key not in seen:
            seen.add(key)
            unique.append(t)
    removed = len(tasks) - len(unique)
    save_tasks(month_key, unique)
    if gsheet_enabled(cfg):
        try:
            push_month_to_gsheet(month_key, unique, cfg)
            set_month_meta(month_key, dirty=False)
        except Exception:
            pass
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã dọn {removed} dòng trùng (còn {len(unique)} tasks)")


def handle_export_csv(month_key, cfg, codes):
    tasks = load_tasks(month_key)
    export_dir = Path(os.path.expanduser(cfg.get("export_dir") or "~/Documents/TaskBoards"))
    export_dir.mkdir(parents=True, exist_ok=True)
    out_file = export_dir / f"kpi-task-board-{cfg['username']}-{month_key}.csv"
    tsv = build_tsv(tasks, cfg)
    with out_file.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["#", "Username", "Task", "Code", "Start date", "End date", "Est. total", "Act.", "NC-cost"])
        for line in tsv.splitlines():
            if line.strip():
                w.writerow(line.split("\t"))
    return build_state_payload(month_key, cfg, codes=codes, notice=f"Đã xuất {out_file.name}")


def main():
    cfg = load_config()
    codes = load_codes()
    raw_query = (os.environ.get("PS_QUERY") or (sys.argv[1] if len(sys.argv) > 1 else "")).strip()
    today_month = dt.date.today().strftime("%Y-%m")

    # Backend mode: khi PS_QUERY rỗng → trả JSON state tháng hiện tại
    if not raw_query:
        print(json.dumps(build_state_payload(today_month, cfg, codes=codes), ensure_ascii=False))
        return

    parts = raw_query.split(None, 1)
    cmd = parts[0].lower()
    arg = parts[1].strip() if len(parts) > 1 else ""

    if cmd == "_bg_push":
        handle_bg_push(arg, cfg)
        return

    if cmd in ("state", "list", "kpi"):
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(build_state_payload(m, cfg, codes=codes), ensure_ascii=False))
    elif cmd == "add":
        print(json.dumps(handle_add(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "update":
        print(json.dumps(handle_update(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "delete":
        print(json.dumps(handle_delete(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "set_capacity":
        print(json.dumps(handle_set_capacity(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "set_reviewed":
        print(json.dumps(handle_set_reviewed(arg, cfg, codes), ensure_ascii=False))
    elif cmd == "setup_gsheet":
        print(json.dumps(handle_setup_gsheet(arg, cfg, codes), ensure_ascii=False))
    elif cmd in ("push", "sync"):
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        _, count = locked_push_month(m, cfg, only_if_dirty=False)
        print(json.dumps(build_state_payload(m, cfg, codes=codes, notice=f"Đã sync {count} tasks lên Sheet"), ensure_ascii=False))
    elif cmd == "auto_push":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        locked_push_month(m, cfg, only_if_dirty=True)
        print(json.dumps(build_state_payload(m, cfg, codes=codes), ensure_ascii=False))
    elif cmd == "dedup":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(handle_dedup(m, cfg, codes), ensure_ascii=False))
    elif cmd == "pull":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        tasks = pull_month_from_gsheet(m, cfg)
        set_month_meta(m, dirty=False)
        print(json.dumps(build_state_payload(m, cfg, codes=codes, notice=f"Đã tải {len(tasks)} tasks từ Sheet"), ensure_ascii=False))
    elif cmd == "export_csv":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(handle_export_csv(m, cfg, codes), ensure_ascii=False))
    elif cmd == "export_tsv":
        m = arg if re.match(r"^\d{4}-\d{2}$", arg) else today_month
        print(json.dumps(build_state_payload(m, cfg, codes=codes, notice="TSV ready"), ensure_ascii=False))
    elif cmd == "codes":
        print(json.dumps({"codes": codes}, ensure_ascii=False))
    elif re.match(r"^\d{4}-\d{2}$", raw_query):
        print(json.dumps(build_state_payload(raw_query, cfg, codes=codes), ensure_ascii=False))
    else:
        raise ValueError(f"Lệnh không hợp lệ: {cmd}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)