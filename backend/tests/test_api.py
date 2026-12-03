"""HTTP integration tests against a freshly migrated and seeded SQLite file."""
from __future__ import annotations

from app.graph import validate_graph


def test_health(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["stories"] == 3
    assert len(body["contentHash"]) == 64


def test_catalogue_lists_all_stories_in_order(client, content):
    r = client.get("/api/v1/stories")
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == len(content["stories"])
    assert [s["id"] for s in body["items"]] == [s["id"] for s in content["stories"]]
    first = body["items"][0]
    assert set(first) >= {"id", "title", "synopsis", "genre", "genreName", "posterUrl", "endingCount", "endings", "duration"}
    assert "startSceneId" not in first  # summaries do not leak graph internals
    assert r.headers["cache-control"] == "public, max-age=60"


def test_signal_summary_metadata(client):
    signal = client.get("/api/v1/stories/the-signal").json()
    assert signal["endingCount"] == 2
    assert {e["title"] for e in signal["endings"]} == {"First Contact", "The Lost Transmission"}
    assert signal["sceneCount"] == 5
    # shortest path: 01 -> 03 -> lost (18 + 18 + 16); longest: 01 -> 03 -> 02 -> ending (18*3 + 16)
    assert signal["duration"] == {"minSeconds": 52.0, "maxSeconds": 70.0}
    assert signal["startSceneId"] == "signal-01"


def test_search_matches_title_and_synopsis_case_insensitively(client):
    assert [s["id"] for s in client.get("/api/v1/stories", params={"q": "signal"}).json()["items"]] == ["the-signal"]
    assert [s["id"] for s in client.get("/api/v1/stories", params={"q": "FERRY"}).json()["items"]] == ["the-last-ferry"]
    # synopsis-only match
    assert [s["id"] for s in client.get("/api/v1/stories", params={"q": "hallway wall"}).json()["items"]] == ["beyond-the-door"]


def test_search_treats_like_wildcards_literally(client):
    for q in ("%", "_", "%%", "\\"):
        body = client.get("/api/v1/stories", params={"q": q}).json()
        assert body["total"] == 0, q


def test_search_resists_sql_injection(client):
    r = client.get("/api/v1/stories", params={"q": "' OR 1=1 --"})
    assert r.status_code == 200
    assert r.json()["total"] == 0
    # the catalogue is still intact afterwards
    assert client.get("/api/v1/health").json()["stories"] == 3


def test_category_filter_and_combination(client):
    body = client.get("/api/v1/stories", params={"genre": "mystery"}).json()
    assert [s["id"] for s in body["items"]] == ["beyond-the-door"]
    assert client.get("/api/v1/stories", params={"genre": "mystery", "q": "signal"}).json()["total"] == 0


def test_unknown_category_is_rejected(client):
    r = client.get("/api/v1/stories", params={"genre": "romance"})
    assert r.status_code == 422


def test_pagination_and_bounds(client):
    body = client.get("/api/v1/stories", params={"limit": 1, "offset": 1}).json()
    assert body["total"] == 3 and len(body["items"]) == 1 and body["items"][0]["id"] == "beyond-the-door"
    assert client.get("/api/v1/stories", params={"limit": 0}).status_code == 422
    assert client.get("/api/v1/stories", params={"limit": 51}).status_code == 422
    assert client.get("/api/v1/stories", params={"q": "x" * 101}).status_code == 422


def test_featured(client):
    r = client.get("/api/v1/stories/featured")
    assert r.status_code == 200
    assert r.json()["id"] == "the-signal"
    assert r.json()["featured"] is True


def test_featured_filter(client):
    assert [s["id"] for s in client.get("/api/v1/stories", params={"featured": "true"}).json()["items"]] == ["the-signal"]


def test_story_detail_and_unknown_story(client):
    assert client.get("/api/v1/stories/beyond-the-door").json()["genreName"] == "Mystery"
    r = client.get("/api/v1/stories/does-not-exist")
    assert r.status_code == 404
    assert r.json() == {"detail": "Story 'does-not-exist' not found"}


def test_graph_endpoint_returns_valid_dag(client):
    r = client.get("/api/v1/stories/the-signal/graph")
    assert r.status_code == 200
    graph = r.json()
    assert graph["startSceneId"] == "signal-01"
    assert set(graph["scenes"]) == {"signal-01", "signal-02", "signal-03", "signal-ending-contact", "signal-ending-lost"}
    first = graph["scenes"]["signal-01"]
    assert [c["nextSceneId"] for c in first["choices"]] == ["signal-02", "signal-03"]
    assert graph["scenes"]["signal-ending-contact"]["choices"] == []
    assert validate_graph(graph) == []


def test_graph_unknown_story(client):
    assert client.get("/api/v1/stories/nope/graph").status_code == 404


def test_categories(client):
    cats = client.get("/api/v1/categories").json()
    assert [c["id"] for c in cats] == ["sci-fi", "mystery", "thriller"]
    assert all(c["storyCount"] == 1 for c in cats)


def test_api_is_read_only(client):
    assert client.post("/api/v1/stories", json={}).status_code == 405
    assert client.delete("/api/v1/stories/the-signal").status_code == 405


def test_cors_allows_configured_origin_only(client):
    ok = client.get("/api/v1/health", headers={"Origin": "http://localhost:8093"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:8093"
    blocked = client.get("/api/v1/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in blocked.headers


def test_openapi_documents_endpoints(client):
    paths = client.get("/openapi.json").json()["paths"]
    for p in ("/api/v1/health", "/api/v1/stories", "/api/v1/stories/featured", "/api/v1/stories/{story_id}", "/api/v1/stories/{story_id}/graph", "/api/v1/categories"):
        assert p in paths
