"""StoryVerse catalogue API (read-only).

Run locally from backend/:
    ../.venv/Scripts/python -m uvicorn app.main:app --port 8013 --reload
"""
# NOTE: no `from __future__ import annotations` here: FastAPI must resolve the
# locally defined `Conn` dependency alias at decoration time.
import logging
import sqlite3
from collections.abc import Iterator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import repository, schemas
from .config import Settings, load_settings
from .db import connect, initialize

log = logging.getLogger("storyverse")
API_VERSION = "1.0.0"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        result = initialize(settings.database_path, settings.content_path)
        log.info("database ready: %s", result)
        yield

    app = FastAPI(
        title="StoryVerse API",
        version=API_VERSION,
        description=(
            "Read-only catalogue for StoryVerse interactive video stories. "
            "The server owns stories, metadata and story graphs; viewer progress is stored on the client."
        ),
        lifespan=lifespan,
    )
    app.state.settings = settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "HEAD", "OPTIONS"],
        allow_headers=["Accept", "Content-Type"],
        max_age=600,
    )

    def get_conn(request: Request) -> Iterator[sqlite3.Connection]:
        conn = connect(request.app.state.settings.database_path, read_only=True)
        try:
            yield conn
        finally:
            conn.close()

    Conn = Annotated[sqlite3.Connection, Depends(get_conn)]
    router = APIRouter(prefix="/api/v1")
    not_found = {404: {"model": schemas.ErrorBody, "description": "Story not found"}}

    def cache(response: Response, seconds: int = 60) -> None:
        response.headers["Cache-Control"] = f"public, max-age={seconds}"

    @router.get("/health", response_model=schemas.Health, tags=["system"])
    def health(conn: Conn) -> schemas.Health:
        return schemas.Health(
            status="ok",
            environment=settings.app_env,
            stories=repository.story_count(conn),
            content_hash=repository.stored_content_hash(conn),
        )

    @router.get("/stories", response_model=schemas.StoryList, tags=["stories"])
    def list_stories(
        conn: Conn,
        response: Response,
        q: Annotated[str | None, Query(max_length=100, description="Case-insensitive search in title, tagline and synopsis")] = None,
        genre: Annotated[str | None, Query(max_length=40, description="Category id, e.g. sci-fi")] = None,
        featured: Annotated[bool | None, Query()] = None,
        limit: Annotated[int, Query(ge=1, le=50)] = 20,
        offset: Annotated[int, Query(ge=0, le=10_000)] = 0,
    ) -> schemas.StoryList:
        if genre and not repository.category_exists(conn, genre):
            raise HTTPException(status_code=422, detail=f"Unknown category '{genre}'")
        items, total = repository.list_stories(conn, q=q or None, genre=genre, featured=featured, limit=limit, offset=offset)
        cache(response)
        return schemas.StoryList(items=items, total=total, limit=limit, offset=offset)

    @router.get("/stories/featured", response_model=schemas.StoryDetail, responses=not_found, tags=["stories"])
    def featured(conn: Conn, response: Response) -> schemas.StoryDetail:
        story = repository.get_featured(conn)
        if story is None:
            raise HTTPException(status_code=404, detail="No featured story")
        cache(response)
        return story

    @router.get("/stories/{story_id}", response_model=schemas.StoryDetail, responses=not_found, tags=["stories"])
    def story(story_id: str, conn: Conn, response: Response) -> schemas.StoryDetail:
        found = repository.get_story(conn, story_id)
        if found is None:
            raise HTTPException(status_code=404, detail=f"Story '{story_id}' not found")
        cache(response)
        return found

    @router.get("/stories/{story_id}/graph", response_model=schemas.StoryGraph, responses=not_found, tags=["stories"])
    def graph(story_id: str, conn: Conn, response: Response) -> schemas.StoryGraph:
        found = repository.load_graph(conn, story_id)
        if found is None:
            raise HTTPException(status_code=404, detail=f"Story '{story_id}' not found")
        cache(response)
        return found

    @router.get("/categories", response_model=list[schemas.Category], tags=["stories"])
    def categories(conn: Conn, response: Response) -> list[schemas.Category]:
        cache(response, 300)
        return repository.list_categories(conn)

    app.include_router(router)

    @app.get("/", include_in_schema=False)
    def root() -> dict[str, str]:
        return {"name": "StoryVerse API", "docs": "/docs", "health": "/api/v1/health"}

    if settings.serve_media and settings.media_dir.exists():
        # Starlette's StaticFiles answers HTTP Range requests, so video seeking works in dev.
        app.mount("/media", StaticFiles(directory=settings.media_dir), name="media")

    return app


app = create_app()
