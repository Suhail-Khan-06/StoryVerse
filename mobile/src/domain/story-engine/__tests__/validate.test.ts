import fixtures from '../../../../../content/fixtures/graph-cases.json';
import catalogue from '../../../services/fallback/catalogue.generated.json';
import { isValidGraph, validateGraph } from '../validate';
import type { StoryGraph } from '../types';

/**
 * The same fixture file is executed by the Python validator
 * (backend/tests/test_database.py), so both implementations must agree
 * on the exact set of error codes for every case.
 */
describe('validateGraph — shared fixtures', () => {
  it.each(fixtures.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const codes = [...new Set(validateGraph(c.graph as unknown as StoryGraph).map((e) => e.code))].sort();
    expect(codes).toEqual([...c.errors].sort());
  });
});

describe('validateGraph — shipped catalogue', () => {
  const graphs = Object.values((catalogue as unknown as { graphs: Record<string, StoryGraph> }).graphs);

  it('contains every bundled story', () => {
    expect(graphs.map((g) => g.storyId).sort()).toEqual(['beyond-the-door', 'the-last-ferry', 'the-signal']);
  });

  it.each(graphs.map((g) => [g.storyId, g] as const))('%s is a valid DAG', (_id, graph) => {
    expect(validateGraph(graph)).toEqual([]);
    expect(isValidGraph(graph)).toBe(true);
  });

  it('reports the offending scene and choice for a broken target', () => {
    const errors = validateGraph({
      storyId: 's',
      version: 1,
      startSceneId: 'a',
      scenes: {
        a: { id: 'a', title: 'A', videoUrl: 'media/s/a.mp4', durationSeconds: 5, isEnding: false, choices: [{ id: 'x', label: 'X', nextSceneId: 'ghost' }] },
      },
    });
    expect(errors).toContainEqual(expect.objectContaining({ code: 'BROKEN_CHOICE_TARGET', sceneId: 'a', choiceId: 'x' }));
  });
});
