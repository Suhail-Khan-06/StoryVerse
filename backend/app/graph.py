"""Story graph validation and analysis (Python mirror of mobile/src/domain/story-engine).

A story graph is a dict:
    {"storyId", "version", "startSceneId", "scenes": {sceneId: scene}}
where scene = {"id", "storyId"?, "title", "videoUrl", "durationSeconds",
"isEnding", "choices": [{"id", "label", "nextSceneId"}]}.

Error codes are shared with the TypeScript validator and exercised by the same
fixtures in content/fixtures/graph-cases.json.

Complexity: V scenes, E choices.
  * validation is O(V + E): one pass over scenes/choices, one iterative DFS for
    cycles (white/grey/black colouring over every node so cycles in unreachable
    components are also found) and one DFS for reachability.
  * duration range is O(V + E): DP over a topological order (graph is a DAG).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

VALID_VIDEO_SUFFIXES = (".mp4", ".m4v", ".mov", ".webm", ".m3u8")


@dataclass(frozen=True)
class GraphError:
    code: str
    message: str
    scene_id: str | None = None
    choice_id: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "sceneId": self.scene_id, "choiceId": self.choice_id}


def _valid_media(scene: dict) -> bool:
    url = scene.get("videoUrl")
    duration = scene.get("durationSeconds")
    if not isinstance(url, str) or not url.strip():
        return False
    path = url.split("?", 1)[0].lower()
    if not path.endswith(VALID_VIDEO_SUFFIXES):
        return False
    if isinstance(duration, bool) or not isinstance(duration, (int, float)):
        return False
    return 0 < float(duration) < 60 * 60 and duration == duration  # rejects NaN


def validate_graph(graph: dict, scene_owner: dict[str, str] | None = None) -> list[GraphError]:
    """Return every structural problem found (empty list means valid).

    scene_owner optionally maps scene ids of the *whole catalogue* to their
    story so that transitions into another story are reported as
    CROSS_STORY_TRANSITION rather than a generic broken target.
    """
    errors: list[GraphError] = []
    story_id = graph.get("storyId")
    scenes: dict[str, dict] = graph.get("scenes") or {}
    start = graph.get("startSceneId")

    if not scenes:
        return [GraphError("EMPTY_GRAPH", "Story has no scenes")]
    if start not in scenes:
        errors.append(GraphError("MISSING_START_SCENE", f"Start scene '{start}' does not exist", start))

    seen_choice_ids: set[str] = set()
    adjacency: dict[str, list[str]] = {}
    for key, scene in scenes.items():
        sid = scene.get("id")
        if sid != key:
            errors.append(GraphError("SCENE_ID_MISMATCH", f"Scene key '{key}' does not match id '{sid}'", key))
        owner = scene.get("storyId")
        if owner is not None and owner != story_id:
            errors.append(GraphError("CROSS_STORY_TRANSITION", f"Scene '{key}' belongs to story '{owner}'", key))
        if not _valid_media(scene):
            errors.append(GraphError("INVALID_MEDIA", f"Scene '{key}' has invalid video metadata", key))
        choices = scene.get("choices") or []
        if scene.get("isEnding"):
            if choices:
                errors.append(GraphError("ENDING_HAS_CHOICES", f"Ending '{key}' must not offer choices", key))
        elif not choices:
            errors.append(GraphError("DEAD_END_SCENE", f"Non-ending scene '{key}' has no choices", key))
        targets: list[str] = []
        for choice in choices:
            cid = choice.get("id")
            if cid in seen_choice_ids:
                errors.append(GraphError("DUPLICATE_CHOICE_ID", f"Choice id '{cid}' is used more than once", key, cid))
            seen_choice_ids.add(cid)
            target = choice.get("nextSceneId")
            if target in scenes:
                target_owner = scenes[target].get("storyId")
                if target_owner is not None and target_owner != story_id:
                    errors.append(GraphError("CROSS_STORY_TRANSITION", f"Choice '{cid}' leaves the story", key, cid))
                else:
                    targets.append(target)
            elif scene_owner and target in scene_owner and scene_owner[target] != story_id:
                errors.append(GraphError("CROSS_STORY_TRANSITION", f"Choice '{cid}' targets scene '{target}' in story '{scene_owner[target]}'", key, cid))
            else:
                errors.append(GraphError("BROKEN_CHOICE_TARGET", f"Choice '{cid}' targets missing scene '{target}'", key, cid))
        adjacency[key] = targets

    # Cycle detection: iterative DFS with colours over all nodes.
    WHITE, GREY, BLACK = 0, 1, 2
    colour = {k: WHITE for k in scenes}
    reported_cycle = False
    for root in scenes:
        if colour[root] != WHITE or reported_cycle:
            continue
        stack: list[tuple[str, int]] = [(root, 0)]
        colour[root] = GREY
        while stack and not reported_cycle:
            node, idx = stack[-1]
            nbrs = adjacency.get(node, [])
            if idx < len(nbrs):
                stack[-1] = (node, idx + 1)
                nxt = nbrs[idx]
                if colour[nxt] == GREY:
                    errors.append(GraphError("CYCLE_DETECTED", f"Cycle detected through '{node}' -> '{nxt}'", node))
                    reported_cycle = True
                elif colour[nxt] == WHITE:
                    colour[nxt] = GREY
                    stack.append((nxt, 0))
            else:
                colour[node] = BLACK
                stack.pop()

    # Reachability from the start scene.
    if start in scenes:
        reachable = {start}
        frontier = [start]
        while frontier:
            node = frontier.pop()
            for nxt in adjacency.get(node, []):
                if nxt not in reachable:
                    reachable.add(nxt)
                    frontier.append(nxt)
        for key in scenes:
            if key not in reachable:
                errors.append(GraphError("UNREACHABLE_SCENE", f"Scene '{key}' cannot be reached from the start", key))
        if not any(scenes[k].get("isEnding") for k in reachable):
            errors.append(GraphError("NO_REACHABLE_ENDING", "No ending is reachable from the start scene"))
    return errors


def topological_order(graph: dict) -> list[str]:
    """Kahn's algorithm. Assumes the graph is valid (acyclic)."""
    scenes = graph["scenes"]
    indegree = {k: 0 for k in scenes}
    for scene in scenes.values():
        for choice in scene.get("choices", []):
            indegree[choice["nextSceneId"]] += 1
    queue = [k for k, d in indegree.items() if d == 0]
    order: list[str] = []
    while queue:
        node = queue.pop(0)
        order.append(node)
        for choice in scenes[node].get("choices", []):
            nxt = choice["nextSceneId"]
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return order


def duration_range(graph: dict) -> tuple[float, float]:
    """Shortest and longest total watch time over all start->ending paths."""
    scenes = graph["scenes"]
    best_min: dict[str, float] = {}
    best_max: dict[str, float] = {}
    for node in reversed(topological_order(graph)):
        scene = scenes[node]
        own = float(scene["durationSeconds"])
        nxt = [c["nextSceneId"] for c in scene.get("choices", [])]
        if not nxt:
            best_min[node] = best_max[node] = own
        else:
            best_min[node] = own + min(best_min[n] for n in nxt)
            best_max[node] = own + max(best_max[n] for n in nxt)
    start = graph["startSceneId"]
    return best_min[start], best_max[start]


def story_to_graph(story: dict) -> dict:
    """Convert a content/stories.json story (scenes as list) into graph form."""
    return {
        "storyId": story["id"],
        "version": story["version"],
        "startSceneId": story["startSceneId"],
        "scenes": {
            s["id"]: {
                "id": s["id"],
                "storyId": story["id"],
                "title": s["title"],
                "videoUrl": s["videoUrl"],
                "durationSeconds": s["durationSeconds"],
                "isEnding": s["isEnding"],
                "decisionPrompt": s.get("decisionPrompt"),
                "choices": [{"id": c["id"], "label": c["label"], "nextSceneId": c["nextSceneId"]} for c in s.get("choices", [])],
            }
            for s in story["scenes"]
        },
    }


def validate_catalogue(data: dict) -> list[str]:
    """Validate the whole content file; returns human-readable problems."""
    problems: list[str] = []
    category_ids = [c["id"] for c in data.get("categories", [])]
    if len(set(category_ids)) != len(category_ids):
        problems.append("Duplicate category ids")
    story_ids: set[str] = set()
    scene_owner: dict[str, str] = {}
    choice_ids: set[str] = set()
    for story in data.get("stories", []):
        sid = story.get("id")
        if not sid or sid in story_ids:
            problems.append(f"Duplicate or missing story id '{sid}'")
        story_ids.add(sid)
        if story.get("genre") not in category_ids:
            problems.append(f"Story '{sid}' has unknown genre '{story.get('genre')}'")
        if not isinstance(story.get("version"), int) or story["version"] < 1:
            problems.append(f"Story '{sid}' has invalid version")
        for scene in story.get("scenes", []):
            if scene["id"] in scene_owner:
                problems.append(f"Duplicate scene id '{scene['id']}' (stories '{scene_owner[scene['id']]}' and '{sid}')")
            scene_owner[scene["id"]] = sid
            for choice in scene.get("choices", []):
                if choice["id"] in choice_ids:
                    problems.append(f"Duplicate choice id '{choice['id']}'")
                choice_ids.add(choice["id"])
    for story in data.get("stories", []):
        for err in validate_graph(story_to_graph(story), scene_owner):
            problems.append(f"{story['id']}: {err.code}: {err.message}")
    if sum(1 for s in data.get("stories", []) if s.get("featured")) < 1:
        problems.append("At least one story must be featured")
    return problems
