import { useWindowDimensions } from 'react-native';

import { layout, space } from '@/theme/tokens';

export interface Responsive {
  width: number;
  height: number;
  /** Tablet / desktop: side navigation, multi-column layouts. */
  isWide: boolean;
  isDesktop: boolean;
  /** Horizontal page padding. */
  gutter: number;
  /** Poster grid columns for the current width. */
  gridColumns: number;
}

export function computeResponsive(width: number, height: number): Responsive {
  const isWide = width >= layout.wideBreakpoint;
  const isDesktop = width >= layout.desktopBreakpoint;
  const gutter = isDesktop ? space.x4 : isWide ? space.x3 : space.lg;
  const gridColumns = width >= 1400 ? 6 : width >= 1100 ? 5 : width >= 800 ? 4 : width >= 560 ? 3 : 2;
  return { width, height, isWide, isDesktop, gutter, gridColumns };
}

export function useResponsive(): Responsive {
  const { width, height } = useWindowDimensions();
  return computeResponsive(width, height);
}
