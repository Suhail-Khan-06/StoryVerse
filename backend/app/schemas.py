"""Typed response schemas. Fields are serialised in camelCase for the client."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)


class DurationRange(ApiModel):
    min_seconds: float = Field(description="Shortest start-to-ending path")
    max_seconds: float = Field(description="Longest start-to-ending path")


class EndingRef(ApiModel):
    id: str
    title: str


class StorySummary(ApiModel):
    id: str
    title: str
    tagline: str
    synopsis: str
    genre: str
    genre_name: str
    poster_url: str
    backdrop_url: str
    featured: bool
    version: int
    scene_count: int
    ending_count: int
    endings: list[EndingRef]
    duration: DurationRange


class StoryDetail(StorySummary):
    start_scene_id: str


class StoryList(ApiModel):
    items: list[StorySummary]
    total: int
    limit: int
    offset: int


class Choice(ApiModel):
    id: str
    label: str
    next_scene_id: str


class Scene(ApiModel):
    id: str
    story_id: str
    title: str
    video_url: str
    duration_seconds: float
    is_ending: bool
    decision_prompt: str | None = None
    choices: list[Choice]


class StoryGraph(ApiModel):
    story_id: str
    version: int
    start_scene_id: str
    scenes: dict[str, Scene]


class Category(ApiModel):
    id: str
    name: str
    description: str
    story_count: int


class Health(ApiModel):
    status: str
    environment: str
    stories: int
    content_hash: str


class ErrorBody(ApiModel):
    detail: str
