import { Feather } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors, layout, radii, space } from '@/theme/tokens';

import { AppText } from './AppText';

export type IconName = ComponentProps<typeof Feather>['name'];

/** react-native-web adds hovered/focused to the Pressable state. */
export type InteractionState = { pressed: boolean; hovered?: boolean; focused?: boolean };

type Variant = 'primary' | 'secondary' | 'ghost';

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  icon?: IconName;
  variant?: Variant;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  trailing?: ReactNode;
}

export function focusRing(state: InteractionState): ViewStyle | null {
  return state.focused ? { outlineColor: colors.focus, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 } as ViewStyle : null;
}

export function Button({ label, icon, variant = 'primary', size = 'md', style, disabled, trailing, ...rest }: ButtonProps) {
  const fg = variant === 'primary' ? colors.onAccent : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rest.accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...rest}
      style={(s) => {
        const state = s as InteractionState;
        return [
          styles.base,
          size === 'lg' && styles.lg,
          variant === 'primary' && { backgroundColor: state.pressed ? colors.accentPressed : colors.accent },
          variant === 'secondary' && { backgroundColor: state.pressed ? colors.surfacePressed : state.hovered ? colors.surfaceRaised : colors.surface },
          variant === 'ghost' && { backgroundColor: state.pressed || state.hovered ? colors.surface : 'transparent' },
          disabled && styles.disabled,
          focusRing(state),
          style,
        ];
      }}
    >
      {icon ? <Feather name={icon} size={size === 'lg' ? 20 : 18} color={fg} /> : null}
      <AppText variant="bodyStrong" style={{ color: fg }} numberOfLines={1}>
        {label}
      </AppText>
      {trailing ? <View>{trailing}</View> : null}
    </Pressable>
  );
}

export interface IconButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  icon: IconName;
  /** Required: icon-only controls must have an accessible name. */
  accessibilityLabel: string;
  size?: number;
  tone?: 'default' | 'onMedia' | 'accent';
  style?: StyleProp<ViewStyle>;
}

export function IconButton({ icon, size = 22, tone = 'default', style, ...rest }: IconButtonProps) {
  const color = tone === 'accent' ? colors.accent : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      {...rest}
      style={(s) => {
        const state = s as InteractionState;
        return [
          styles.icon,
          tone === 'onMedia' && styles.iconOnMedia,
          (state.pressed || state.hovered) && { backgroundColor: tone === 'onMedia' ? 'rgba(255,255,255,0.16)' : colors.surfaceRaised },
          rest.disabled && styles.disabled,
          focusRing(state),
          style,
        ];
      }}
    >
      <Feather name={icon} size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.touch,
    paddingHorizontal: space.xl,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  lg: { minHeight: 52, paddingHorizontal: space.xxl },
  disabled: { opacity: 0.45 },
  icon: {
    width: layout.touch,
    height: layout.touch,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOnMedia: { backgroundColor: 'rgba(11,13,18,0.55)' },
});
