import { Text, type TextProps } from 'react-native';

import { colors, type, type TypeVariant } from '@/theme/tokens';

type Tone = 'default' | 'muted' | 'faint' | 'accent' | 'danger' | 'onAccent';

const toneColor: Record<Tone, string> = {
  default: colors.text,
  muted: colors.textMuted,
  faint: colors.textFaint,
  accent: colors.accent,
  danger: colors.danger,
  onAccent: colors.onAccent,
};

export interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  tone?: Tone;
}

/** Typography primitive: every piece of text goes through the type scale. */
export function AppText({ variant = 'body', tone = 'default', style, ...rest }: AppTextProps) {
  return <Text {...rest} style={[type[variant], { color: toneColor[tone] }, style]} />;
}
