import { create } from 'zustand';

/**
 * Not persisted: reflects the outcome of the most recent catalogue request.
 *  unknown      – nothing requested yet
 *  live         – last request reached the API
 *  offline      – API unreachable / failing; bundled catalogue in use
 *  unconfigured – no API URL in this build; bundled catalogue in use
 */
export type ConnectivityStatus = 'unknown' | 'live' | 'offline' | 'unconfigured';

interface ConnectivityState {
  status: ConnectivityStatus;
  lastError?: string;
  changedAt: number;
  reportLive: () => void;
  reportFallback: (status: 'offline' | 'unconfigured', error: string) => void;
}

export const useConnectivityStore = create<ConnectivityState>()((set, get) => ({
  status: 'unknown',
  changedAt: 0,
  reportLive: () => {
    if (get().status !== 'live') set({ status: 'live', lastError: undefined, changedAt: Date.now() });
  },
  reportFallback: (status, error) => {
    if (get().status !== status || get().lastError !== error) set({ status, lastError: error, changedAt: Date.now() });
  },
}));
