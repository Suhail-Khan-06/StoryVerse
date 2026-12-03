import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResponsive } from '@/hooks/useResponsive';
import { colors, fonts, space } from '@/theme/tokens';

/**
 * Primary navigation. Phones get a bottom tab bar; tablets and desktop web get
 * a left rail, so wide layouts are not a stretched phone screen.
 */
export default function TabsLayout() {
  const { isWide } = useResponsive();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: isWide ? 'left' : 'bottom',
        tabBarVariant: isWide ? 'material' : 'uikit',
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
        tabBarLabelPosition: isWide ? 'beside-icon' : 'below-icon',
        tabBarStyle: isWide
          ? { backgroundColor: colors.bg, borderRightColor: colors.border, minWidth: 200, paddingTop: space.x4 }
          : { backgroundColor: colors.bg, borderTopColor: colors.border, height: 72 + insets.bottom, paddingTop: 8, paddingBottom: 12 + insets.bottom },
        tabBarItemStyle: isWide ? { justifyContent: 'flex-start', paddingHorizontal: space.lg } : undefined,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Discover',
          tabBarButtonTestID: 'tab-discover',
          tabBarIcon: ({ color, size }) => <Feather name="compass" size={size - 2} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarButtonTestID: 'tab-explore',
          tabBarIcon: ({ color, size }) => <Feather name="search" size={size - 2} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Library',
          tabBarButtonTestID: 'tab-library',
          tabBarIcon: ({ color, size }) => <Feather name="bookmark" size={size - 2} color={color as string} />,
        }}
      />
    </Tabs>
  );
}
