"""Build the app's bundled read-only fallback catalogue from content/stories.json.

The fallback is produced by the *backend's own* migration, seeding and
repository code, so its JSON shapes are exactly what the live API returns.

    python scripts/build_fallback.py          # write the file
    python scripts/build_fallback.py --check  # exit 1 if the committed file is stale (CI)
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app import repository  # noqa: E402
from app.db import connect, initialize  # noqa: E402

OUT = ROOT / "mobile" / "src" / "services" / "fallback" / "catalogue.generated.json"
CONTENT = ROOT / "content" / "stories.json"


def build() -> str:
    with tempfile.TemporaryDirectory() as tmp:
        db = Path(tmp) / "fallback.db"
        meta = initialize(db, CONTENT)
        conn = connect(db, read_only=True)
        try:
            stories, _ = repository.list_stories(conn, limit=50)
            details = [repository.get_story(conn, s.id) for s in stories]
            graphs = {s.id: repository.load_graph(conn, s.id) for s in stories}
            payload = {
                "generatedFrom": "content/stories.json",
                "contentHash": meta["contentHash"],
                "categories": [c.model_dump(by_alias=True) for c in repository.list_categories(conn)],
                "stories": [d.model_dump(by_alias=True) for d in details if d is not None],
                "graphs": {k: g.model_dump(by_alias=True) for k, g in graphs.items() if g is not None},
            }
        finally:
            conn.close()
    return json.dumps(payload, indent=2, ensure_ascii=False) + "\n"


def main() -> int:
    text = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != text:
            print(f"{OUT.relative_to(ROOT)} is out of date; run python scripts/build_fallback.py")
            return 1
        print("fallback catalogue is up to date")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
