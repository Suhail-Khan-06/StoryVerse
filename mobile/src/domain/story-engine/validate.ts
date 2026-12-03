import type { GraphError, StoryGraph } from './types';

const VIDEO_EXTENSIONS = ['.mp4', '.m4v', '.mov', '.webm', '.m3u8'];

function isValidMedia(videoUrl: unknown, duration: unknown): boolean {
  if (typeof videoUrl !== 'string' || videoUrl.trim() === '') return false;
  const path = (videoUrl.split('?')[0] ?? '').toLowerCase();
  if (!VIDEO_EXTENSIONS.some((ext) => path.endsWith(ext))) return false;
  return typeof duration === 'number' && Number.isFinite(duration) && duration > 0 && duration < 3600;
}

/**
 * Validate a story graph and return every problem found (empty = valid).
 *
 * Complexity, with V scenes and E choices:
 *   - one pass over scenes and choices: O(V + E)
 *   - cycle detection: iterative DFS with white/grey/black colouring started
 *     from every unvisited node (so cycles in unreachable parts are found): O(V + E)
 *   - reachability from the start scene: DFS, O(V + E)
 * Total O(V + E) time and O(V) extra space.
 *
 * Error codes mirror backend/app/graph.py and are exercised by the shared
 * fixtures in content/fixtures/graph-cases.json.
 */
export function validateGraph(graph: StoryGraph): GraphError[] {
  const errors: GraphError[] = [];
  const scenes = graph.scenes ?? {};
  const ids = Object.keys(scenes);
  if (ids.length === 0) return [{ code: 'EMPTY_GRAPH', message: 'Story has no scenes' }];

  const start = graph.startSceneId;
  if (!(start in scenes)) {
    errors.push({ code: 'MISSING_START_SCENE', message: `Start scene '${start}' does not exist`, sceneId: start });
  }

  const seenChoices = new Set<string>();
  const adjacency = new Map<string, string[]>();

  for (const key of ids) {
    const scene = scenes[key]!;
    if (scene.id !== key) {
      errors.push({ code: 'SCENE_ID_MISMATCH', message: `Scene key '${key}' does not match id '${scene.id}'`, sceneId: key });
    }
    if (scene.storyId !== undefined && scene.storyId !== graph.storyId) {
      errors.push({ code: 'CROSS_STORY_TRANSITION', message: `Scene '${key}' belongs to story '${scene.storyId}'`, sceneId: key });
    }
    if (!isValidMedia(scene.videoUrl, scene.durationSeconds)) {
      errors.push({ code: 'INVALID_MEDIA', message: `Scene '${key}' has invalid video metadata`, sceneId: key });
    }
    const choices = scene.choices ?? [];
    if (scene.isEnding) {
      if (choices.length > 0) {
        errors.push({ code: 'ENDING_HAS_CHOICES', message: `Ending '${key}' must not offer choices`, sceneId: key });
      }
    } else if (choices.length === 0) {
      errors.push({ code: 'DEAD_END_SCENE', message: `Non-ending scene '${key}' has no choices`, sceneId: key });
    }

    const targets: string[] = [];
    for (const choice of choices) {
      if (seenChoices.has(choice.id)) {
        errors.push({ code: 'DUPLICATE_CHOICE_ID', message: `Choice id '${choice.id}' is used more than once`, sceneId: key, choiceId: choice.id });
      }
      seenChoices.add(choice.id);
      const target = scenes[choice.nextSceneId];
      if (!target) {
        errors.push({ code: 'BROKEN_CHOICE_TARGET', message: `Choice '${choice.id}' targets missing scene '${choice.nextSceneId}'`, sceneId: key, choiceId: choice.id });
      } else if (target.storyId !== undefined && target.storyId !== graph.storyId) {
        errors.push({ code: 'CROSS_STORY_TRANSITION', message: `Choice '${choice.id}' leaves the story`, sceneId: key, choiceId: choice.id });
      } else {
        targets.push(choice.nextSceneId);
      }
    }
    adjacency.set(key, targets);
  }

  // Cycle detection — iterative to avoid recursion limits on deep graphs.
  const WHITE = 0;
  const GREY = 1;
  const BLACK = 2;
  const colour = new Map<string, number>(ids.map((id) => [id, WHITE]));
  outer: for (const root of ids) {
    if (colour.get(root) !== WHITE) continue;
    const stack: [string, number][] = [[root, 0]];
    colour.set(root, GREY);
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const [node, index] = top;
      const next = adjacency.get(node) ?? [];
      if (index < next.length) {
        top[1] = index + 1;
        const target = next[index]!;
        const c = colour.get(target);
        if (c === GREY) {
          errors.push({ code: 'CYCLE_DETECTED', message: `Cycle detected through '${node}' -> '${target}'`, sceneId: node });
          break outer;
        }
        if (c === WHITE) {
          colour.set(target, GREY);
          stack.push([target, 0]);
        }
      } else {
        colour.set(node, BLACK);
        stack.pop();
      }
    }
  }

  if (start in scenes) {
    const reachable = new Set<string>([start]);
    const frontier = [start];
    while (frontier.length > 0) {
      const node = frontier.pop()!;
      for (const target of adjacency.get(node) ?? []) {
        if (!reachable.has(target)) {
          reachable.add(target);
          frontier.push(target);
        }
      }
    }
    for (const id of ids) {
      if (!reachable.has(id)) {
        errors.push({ code: 'UNREACHABLE_SCENE', message: `Scene '${id}' cannot be reached from the start`, sceneId: id });
      }
    }
    if (![...reachable].some((id) => scenes[id]?.isEnding)) {
      errors.push({ code: 'NO_REACHABLE_ENDING', message: 'No ending is reachable from the start scene' });
    }
  }
  return errors;
}

export function isValidGraph(graph: StoryGraph): boolean {
  return validateGraph(graph).length === 0;
}
