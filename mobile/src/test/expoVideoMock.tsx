import { View } from 'react-native';

type Listener = (payload: unknown) => void;

/** Minimal stand-in for expo-video's VideoPlayer: state plus an event emitter. */
export class FakePlayer {
  playing = false;
  muted = false;
  currentTime = 0;
  duration = 18;
  status: 'idle' | 'loading' | 'readyToPlay' | 'error' = 'loading';
  loop = false;
  timeUpdateEventInterval = 0;
  private listeners = new Map<string, Set<Listener>>();

  addListener(event: string, listener: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    return { remove: () => this.listeners.get(event)?.delete(listener) };
  }
  removeAllListeners(event: string) {
    this.listeners.delete(event);
  }
  emit(event: string, payload: unknown) {
    this.listeners.get(event)?.forEach((l) => l(payload));
  }
  play() {
    this.playing = true;
    this.emit('playingChange', { isPlaying: true });
  }
  pause() {
    this.playing = false;
    this.emit('playingChange', { isPlaying: false });
  }
  seekBy(s: number) {
    this.currentTime += s;
  }
  replaceAsync() {
    return Promise.resolve();
  }
  release() {}
}

export const players: FakePlayer[] = [];

export function useVideoPlayer(_source: unknown, setup?: (p: FakePlayer) => void) {
  const { useState } = require('react') as typeof import('react');
  const [player] = useState(() => {
    const p = new FakePlayer();
    players.push(p);
    setup?.(p);
    return p;
  });
  return player;
}

export function VideoView(props: { testID?: string }) {
  return <View testID={props.testID ?? 'video-view'} />;
}

export const isPictureInPictureSupported = () => false;
