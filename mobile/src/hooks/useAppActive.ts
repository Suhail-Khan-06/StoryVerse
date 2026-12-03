import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/** True while the app is in the foreground. */
export function useAppActive(onChange?: (active: boolean) => void): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      const next = state === 'active';
      setActive(next);
      onChange?.(next);
    });
    return () => sub.remove();
  }, [onChange]);
  return active;
}
