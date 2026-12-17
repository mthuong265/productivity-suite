"""Daily deterministic Fun Fact loader (Vietnam UTC+7, offline funfacts.json)."""
import json
from datetime import datetime, timezone, timedelta
from pathlib import Path


def get_daily_funfact(base_dir: Path | None = None) -> dict:
    root = base_dir if base_dir is not None else Path(__file__).resolve().parent.parent
    facts_path = root / "funfacts.json"
    facts = []
    if facts_path.exists():
        try:
            loaded = json.loads(facts_path.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                facts = [f for f in loaded if isinstance(f, dict) and f.get("text")]
        except Exception:
            facts = []
    if not facts:
        return {"ok": False, "error": "Chưa có dữ liệu funfacts.json"}

    vn_now = datetime.now(timezone(timedelta(hours=7)))
    day_num = vn_now.toordinal()
    total = len(facts)
    idx = day_num % total
    fact = facts[idx]
    return {
        "ok": True,
        "date": vn_now.strftime("%Y-%m-%d"),
        "date_label": vn_now.strftime("%d/%m"),
        "index": idx + 1,
        "total": total,
        "cat": fact.get("cat", "khoa_hoc"),
        "text": fact.get("text", ""),
    }
