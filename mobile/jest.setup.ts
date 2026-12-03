/* Global Jest setup: mocks for native modules that have no JS implementation under Jest. */
import 'react-native-gesture-handler/jestSetup';
import { setUpTests } from 'react-native-reanimated';

// Worklets' official Jest mock: runs worklets synchronously on the JS thread and
// provides the UI-runtime handle Gesture Handler 3 asks for on import.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));

setUpTests();

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// expo-video's native module does not exist in Jest. Components get a small
// in-memory player that emits the same events the real one does.
jest.mock('expo-video', () => require('./src/test/expoVideoMock'));

// Icon fonts are irrelevant to behaviour; render nothing.
jest.mock('@expo/vector-icons', () => ({ Feather: () => null }));

jest.mock('react-native-safe-area-context', () => {
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: require('react-native').View,
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { insets, frame },
  };
});
