/**
 * Centralised design tokens. Every colour, spacing step and type style used by
 * the UI comes from here so the cinematic identity stays consistent.
 *
 * Contrast (WCAG 2.x, measured against `bg` #0B0D12):
 *   text      #F5F3FF  ≈ 18.0:1
 *   textMuted #9297A5  ≈  6.6:1  (AA for body text)
 *   accent    #A78BFA  ≈  6.9:1
 *   onAccent  #0B0D12 on accent ≈ 6.9:1
 */
export const colors = {
  bg: '#0B0D12',
  surface: '#161B24',
  surfaceRaised: '#1E2430',
  surfacePressed: '#252C3A',
  border: '#262D3A',
  accent: '#A78BFA',
  accentPressed: '#9273F5',
  accentSoft: 'rgba(167, 139, 250, 0.14)',
  onAccent: '#0B0D12',
  text: '#F5F3FF',
  textMuted: '#9297A5',
  textFaint: '#6B7180',
  danger: '#F87171',
  success: '#6EE7B7',
  warning: '#FBBF24',
  scrim: 'rgba(5, 6, 10, 0.72)',
  scrimStrong: 'rgba(5, 6, 10, 0.88)',
  /** Ending panel: the scene's last frame is its own title card, so it must not show through. */
  scrimSolid: 'rgba(5, 6, 10, 0.985)',
  black: '#000000',
  focus: '#C4B5FD',
} as const;

/** 4-pt spacing scale. */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  x3: 32,
  x4: 40,
  x5: 56,
  x6: 72,
} as const;

/** Deliberately restrained rounding. */
export const radii = {
  xs: 4,
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

export const fonts = {
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, letterSpacing: -0.5 },
  display: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, letterSpacing: -0.3 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 1.4, textTransform: 'uppercase' as const },
  mono: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 16, fontVariant: ['tabular-nums' as const] },
} as const;

export type TypeVariant = keyof typeof type;

export const layout = {
  /** Readable max width for desktop web content. */
  maxContentWidth: 1240,
  /** Minimum touch target (Android guidance: 48dp). */
  touch: 48,
  wideBreakpoint: 900,
  desktopBreakpoint: 1200,
} as const;

export const motion = {
  fast: 160,
  base: 240,
  slow: 380,
} as const;
