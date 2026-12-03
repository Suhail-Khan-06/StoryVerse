"""Runtime configuration from environment variables (no secrets are required)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent

DEV_ORIGINS = (
    "http://localhost:8093",
    "http://127.0.0.1:8093",
    "http://localhost:4175",
    "http://127.0.0.1:4175",
)


def _bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    app_env: str
    database_path: Path
    content_path: Path
    media_dir: Path
    cors_origins: tuple[str, ...]
    serve_media: bool

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


def load_settings() -> Settings:
    app_env = os.environ.get("APP_ENV", "development").strip().lower()
    db = Path(os.environ.get("DATABASE_PATH", "data/storyverse.db"))
    if not db.is_absolute():
        db = BACKEND_DIR / db
    content = Path(os.environ.get("CONTENT_PATH", str(REPO_ROOT / "content" / "stories.json")))
    raw_origins = os.environ.get("CORS_ORIGINS")
    if raw_origins:
        origins = tuple(o.strip().rstrip("/") for o in raw_origins.split(",") if o.strip())
    else:
        origins = () if app_env == "production" else DEV_ORIGINS
    if "*" in origins and app_env == "production":
        raise RuntimeError("Wildcard CORS is not allowed in production; set CORS_ORIGINS explicitly")
    return Settings(
        app_env=app_env,
        database_path=db,
        content_path=content,
        media_dir=content.parent / "media",
        cors_origins=origins,
        serve_media=_bool(os.environ.get("SERVE_MEDIA"), default=app_env != "production"),
    )
