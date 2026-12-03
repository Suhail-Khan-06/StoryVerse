from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import REPO_ROOT, Settings
from app.main import create_app

CONTENT = REPO_ROOT / "content" / "stories.json"


@pytest.fixture()
def settings(tmp_path: Path) -> Settings:
    return Settings(
        app_env="test",
        database_path=tmp_path / "test.db",
        content_path=CONTENT,
        media_dir=REPO_ROOT / "content" / "media",
        cors_origins=("http://localhost:8093",),
        serve_media=True,
    )


@pytest.fixture()
def client(settings: Settings) -> Iterator[TestClient]:
    with TestClient(create_app(settings)) as c:  # `with` runs the lifespan (migrate + seed)
        yield c


@pytest.fixture(scope="session")
def content() -> dict:
    return json.loads(CONTENT.read_text(encoding="utf-8"))
