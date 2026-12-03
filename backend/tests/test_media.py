"""The dev media mount must serve MP4 with byte-range support (needed for seeking)."""
from __future__ import annotations

import pytest

from app.config import REPO_ROOT

VIDEO = "media/the-signal/signal-01.mp4"


@pytest.mark.skipif(not (REPO_ROOT / "content" / VIDEO).exists(), reason="media not generated")
def test_video_served_with_range_support(client):
    full = client.get(f"/{VIDEO}")
    assert full.status_code == 200
    assert full.headers["content-type"] == "video/mp4"
    assert full.headers.get("accept-ranges") == "bytes"
    partial = client.get(f"/{VIDEO}", headers={"Range": "bytes=100-199"})
    assert partial.status_code == 206
    assert partial.headers["content-range"].startswith("bytes 100-199/")
    assert partial.content == full.content[100:200]


@pytest.mark.skipif(not (REPO_ROOT / "content" / VIDEO).exists(), reason="media not generated")
def test_mp4_has_faststart_moov_before_mdat(client):
    head = client.get(f"/{VIDEO}", headers={"Range": "bytes=0-65535"}).content
    assert head.find(b"moov") != -1
    mdat = head.find(b"mdat")
    assert mdat == -1 or head.find(b"moov") < mdat
