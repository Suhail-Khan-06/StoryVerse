import type { ComponentProps } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import type { InteractionState } from './Button';

type LinkPressableProps = Omit<ComponentProps<typeof Pressable>, 'style'> & {
  /** Style forwarded by `<Link asChild>`; merged after `interactionStyle`. */
  style?: StyleProp<ViewStyle>;
  /** Style computed from hover/press/focus state. */
  interactionStyle: (state: InteractionState) => StyleProp<ViewStyle>;
};

/**
 * A Pressable to use as the child of `<Link asChild>`.
 *
 * `Link asChild` renders through a Radix `Slot`, which merges props by
 * spreading `style` objects. A Pressable's function-form `style` spreads to
 * `{}`, so on web every layout style was silently dropped. This component
 * takes the state-dependent style under its own prop name, which the Slot
 * passes through untouched, and resolves it itself. `ref` (React 19: a
 * plain prop) reaches the Pressable through `rest`.
 */
export function LinkPressable({ style, interactionStyle, ...rest }: LinkPressableProps) {
  return <Pressable {...rest} style={(s) => [interactionStyle(s as InteractionState), style]} />;
}
