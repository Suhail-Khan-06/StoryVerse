/**
 * Story engine entities. These types are deliberately framework-free: the
 * engine never imports React, expo-video, navigation or a state library.
 */

export interface Choice {
  id: string;
  label: string;
  nextSceneId: string;
}

export interface Scene {
  id: string;
  /** Owning story. Optional for hand-built graphs; checked when present. */
  storyId?: string;
  title: string;
  videoUrl: string;
  durationSeconds: number;
  isEnding: boolean;
  decisionPrompt?: string | null;
  choices: Choice[];
}

export interface StoryGraph {
  storyId: string;
  version: number;
  startSceneId: string;
  scenes: Record<string, Scene>;
}

/**
 * watching  – the current scene's video is playing (or paused mid-scene)
 * choosing  – the current scene finished and its choices are on screen
 * completed – an ending scene finished
 */
export type StoryPhase = 'watching' | 'choosing' | 'completed';

export interface StoryProgress {
  storyId: string;
  graphVersion: number;
  currentSceneId: string;
  /** Seconds into the current scene. */
  playbackPosition: number;
  phase: StoryPhase;
  /** Scenes in the order they were entered (start scene first). */
  visitedSceneIds: string[];
  /** Choices in the order they were made. */
  selectedChoiceIds: string[];
  /** Epoch milliseconds. */
  startedAt: number;
  updatedAt: number;
}

export type GraphErrorCode =
  | 'EMPTY_GRAPH'
  | 'MISSING_START_SCENE'
  | 'SCENE_ID_MISMATCH'
  | 'DUPLICATE_CHOICE_ID'
  | 'BROKEN_CHOICE_TARGET'
  | 'CROSS_STORY_TRANSITION'
  | 'CYCLE_DETECTED'
  | 'UNREACHABLE_SCENE'
  | 'DEAD_END_SCENE'
  | 'ENDING_HAS_CHOICES'
  | 'INVALID_MEDIA'
  | 'NO_REACHABLE_ENDING';

export interface GraphError {
  code: GraphErrorCode;
  message: string;
  sceneId?: string;
  choiceId?: string;
}

export type EngineErrorCode = 'NOT_AWAITING_CHOICE' | 'UNKNOWN_CHOICE' | 'MISSING_TARGET' | 'WRONG_STORY';

export interface EngineError {
  code: EngineErrorCode;
  message: string;
}

export type EngineResult =
  | { ok: true; progress: StoryProgress }
  | { ok: false; error: EngineError; progress: StoryProgress };

export type ResumeStatus = 'fresh' | 'resumed' | 'reset-version' | 'reset-invalid';

export interface ResumeResult {
  progress: StoryProgress;
  status: ResumeStatus;
}
