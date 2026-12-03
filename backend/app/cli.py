"""Command line helpers.

    python -m app.cli init-db     # migrate + seed (idempotent)
    python -m app.cli validate    # validate content/stories.json only
"""
from __future__ import annotations

import json
import sys

from .config import load_settings
from .db import initialize
from .graph import validate_catalogue


def main(argv: list[str]) -> int:
    settings = load_settings()
    command = argv[1] if len(argv) > 1 else "init-db"
    if command == "validate":
        data = json.loads(settings.content_path.read_text(encoding="utf-8"))
        problems = validate_catalogue(data)
        for p in problems:
            print(f"ERROR {p}")
        print("content OK" if not problems else f"{len(problems)} problem(s)")
        return 1 if problems else 0
    if command == "init-db":
        print(json.dumps(initialize(settings.database_path, settings.content_path), indent=2))
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
