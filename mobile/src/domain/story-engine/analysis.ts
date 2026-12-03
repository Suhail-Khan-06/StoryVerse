import type { Scene, StoryGraph } from './types';

/** Ending scenes in graph insertion order. O(V). */
export function getEndings(graph: StoryGraph): Scene[] {
  return Object.values(graph.scenes).filter((s) => s.isEnding);
}

/**
 * Kahn's algorithm topological order. O(V + E).
 * Assumes a validated (acyclic) graph; nodes in a cycle would be omitted.
 */
export function topologicalOrder(graph: StoryGraph): string[] {
  const indegree = new Map<string, number>(Object.keys(graph.scenes).map((id) => [id, 0]));
  for (const scene of Object.values(graph.scenes)) {
    for (const c of scene.choices) indegree.set(c.nextSceneId, (indegree.get(c.nextSceneId) ?? 0) + 1);
  }
  const queue = [...indegree].filter(([, d]) => d === 0).map(([id]) => id);
  const order: string[] = [];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    order.push(id);
    for (const c of graph.scenes[id]?.choices ?? []) {
      const d = (indegree.get(c.nextSceneId) ?? 0) - 1;
      indegree.set(c.nextSceneId, d);
      if (d === 0) queue.push(c.nextSceneId);
    }
  }
  return order;
}

/**
 * Shortest and longest total watch time over every start->ending path, using
 * dynamic programming over reverse topological order. O(V + E).
 */
export function durationRange(graph: StoryGraph): { minSeconds: number; maxSeconds: number } {
  const lo = new Map<string, number>();
  const hi = new Map<string, number>();
  for (const id of topologicalOrder(graph).reverse()) {
    const scene = graph.scenes[id]!;
    const next = scene.choices.map((c) => c.nextSceneId);
    if (next.length === 0) {
      lo.set(id, scene.durationSeconds);
      hi.set(id, scene.durationSeconds);
    } else {
      lo.set(id, scene.durationSeconds + Math.min(...next.map((n) => lo.get(n) ?? 0)));
      hi.set(id, scene.durationSeconds + Math.max(...next.map((n) => hi.get(n) ?? 0)));
    }
  }
  return { minSeconds: lo.get(graph.startSceneId) ?? 0, maxSeconds: hi.get(graph.startSceneId) ?? 0 };
}

/** Number of distinct start->ending paths (useful for "N paths" copy and tests). O(V + E). */
export function countPaths(graph: StoryGraph): number {
  const paths = new Map<string, number>();
  for (const id of topologicalOrder(graph).reverse()) {
    const scene = graph.scenes[id]!;
    paths.set(id, scene.isEnding ? 1 : scene.choices.reduce((sum, c) => sum + (paths.get(c.nextSceneId) ?? 0), 0));
  }
  return paths.get(graph.startSceneId) ?? 0;
}
