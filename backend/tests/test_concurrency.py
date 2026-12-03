"""Regression: FastAPI may run a sync dependency and the sync endpoint on
different threadpool workers. sqlite3's default same-thread check then raised
ProgrammingError (seen in a real browser session as a 500 without CORS
headers). Fire many concurrent requests to exercise thread hopping."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor


def test_concurrent_requests_do_not_hit_thread_check(client):
    paths = ["/api/v1/stories", "/api/v1/stories/featured", "/api/v1/categories", "/api/v1/stories/the-signal/graph"] * 15
    with ThreadPoolExecutor(max_workers=12) as pool:
        statuses = list(pool.map(lambda p: client.get(p).status_code, paths))
    assert statuses == [200] * len(paths)
