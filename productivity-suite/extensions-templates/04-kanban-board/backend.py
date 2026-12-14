#!/usr/bin/env python3
import json
import os
import sys
import uuid
from pathlib import Path

DB = Path.home() / ".local" / "share" / "productivity-suite" / "kanban-board.json"
VALID_COLS = ("todo", "doing", "done")


def load_cards():
    if not DB.exists():
        return [
            {"id": "k1", "title": "Review Figma library tokens", "col": "todo", "tag": "DGN-RF"},
            {"id": "k2", "title": "Sync monthly task board to Excel", "col": "doing", "tag": "DEF-CO"},
            {"id": "k3", "title": "Ship Productivity Suite v2.9", "col": "done", "tag": "DPL-PC"},
        ]
    try:
        data = json.loads(DB.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_cards(cards):
    DB.parent.mkdir(parents=True, exist_ok=True)
    DB.write_text(json.dumps(cards, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    raw = (os.environ.get("PS_QUERY") or (sys.argv[1] if len(sys.argv) > 1 else "")).strip()
    cards = load_cards()

    if not raw or raw == "list":
        print(json.dumps({"cards": cards}, ensure_ascii=False))
        return

    parts = raw.split(None, 1)
    cmd = parts[0].lower()
    arg = parts[1].strip() if len(parts) > 1 else "{}"

    if cmd == "add":
        d = json.loads(arg)
        title = str(d.get("title", "")).strip()
        if not title:
            raise ValueError("Card title is required")
        col = str(d.get("col", "todo")).lower()
        if col not in VALID_COLS:
            col = "todo"
        card = {
            "id": uuid.uuid4().hex[:8],
            "title": title,
            "col": col,
            "tag": str(d.get("tag", "")).strip()[:16],
        }
        cards.append(card)
        save_cards(cards)
        print(json.dumps({"ok": True, "added": card, "cards": cards}, ensure_ascii=False))
    elif cmd == "move":
        d = json.loads(arg)
        cid = str(d.get("id", ""))
        col = str(d.get("col", "todo")).lower()
        if col not in VALID_COLS:
            raise ValueError(f"Invalid column: {col}")
        for c in cards:
            if c.get("id") == cid:
                c["col"] = col
                break
        save_cards(cards)
        print(json.dumps({"ok": True, "cards": cards}, ensure_ascii=False))
    elif cmd == "delete":
        d = json.loads(arg)
        cid = str(d.get("id", ""))
        cards = [c for c in cards if c.get("id") != cid]
        save_cards(cards)
        print(json.dumps({"ok": True, "cards": cards}, ensure_ascii=False))
    else:
        raise ValueError(f"Unknown command: {cmd}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
