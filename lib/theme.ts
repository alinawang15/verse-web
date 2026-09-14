// PagePace design tokens — light-mode "paper" system with a lime accent.
// Mirrors the Claude Design handoff (see README + PagePace.html).
//
// Typography: Archivo (display/body), JetBrains Mono (tabular numerics).
// Emphasis rules:
//   - Big display numerals (pages, ranks) use fontFamily.display + -0.03em tracking.
//   - Tabular numerics use fontFamily.num + fontVariant:['tabular-nums'].
//   - Micro-labels are UPPERCASE with 1.3–1.6px letterSpacing, fontWeight 800.

export const colors = {
  // Surfaces
  background: '#F6F6F4',      // paper
  surface: '#FFFFFF',
  surfaceElevated: '#EEEEEA', // surface-2
  surfaceHover: '#E6E6E0',

  // Accent (lime)
  accent: '#C6F73A',          // oklch(0.88 0.22 128) approx
  accentInk: '#6B8F15',       // oklch(0.55 0.19 135) approx — use for bold numerals on white
  accentFg: '#0D0D0D',        // text color on accent fills
  accentSoft: '#EAFAC4',      // oklch(0.95 0.09 128) approx
  accentGlow: 'rgba(198, 247, 58, 0.4)',
  accentSoftRGBA: 'rgba(198, 247, 58, 0.14)',
  accentGradient: ['#C6F73A', '#B7E52F'] as const,

  // Text
  textPrimary: '#0D0D0D',
  textSecondary: '#6B6B68',
  textTertiary: '#A8A8A4',

  // Utility
  divider: 'rgba(13, 13, 13, 0.08)',
  border: 'rgba(13, 13, 13, 0.08)',
  borderSoft: 'rgba(13, 13, 13, 0.04)',
  success: '#22A06B',         // up
  up: '#22A06B',
  danger: '#E05430',          // down
  down: '#E05430',
  warning: '#E8A81C',

  // Leaderboard medals
  gold: '#E0B84A',
  silver: '#A8A8A4',
  bronze: '#B88A5A',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 4,
  md: 8,
  lg: 14,    // card default per design
  xl: 20,
  pill: 9999,
  full: 9999,
} as const;

// Font families — loaded in _layout.tsx.
export const fontFamily = {
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
  extrabold: 'Archivo_800ExtraBold',
  black: 'Archivo_900Black',
  display: 'Archivo_900Black',
  num: 'JetBrainsMono_700Bold',
  numMedium: 'JetBrainsMono_500Medium',
} as const;

// Typographic scale drawn from the design prototype.
export const typography = {
  // Huge display numbers (weekly total, rank hero).
  heroDisplay: {
    fontSize: 72,
    lineHeight: 68,
    fontFamily: fontFamily.black,
    fontWeight: '900',
    letterSpacing: -3.6,
  },
  // Page headers ("Feed", "Stats", "Rankings").
  pageTitle: {
    fontSize: 34,
    lineHeight: 36,
    fontFamily: fontFamily.black,
    fontWeight: '900',
    letterSpacing: -1.2,
  },
  // Smaller header (profile name).
  screenTitle: {
    fontSize: 28,
    lineHeight: 30,
    fontFamily: fontFamily.black,
    fontWeight: '900',
    letterSpacing: -1.0,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: fontFamily.extrabold,
    fontWeight: '800',
    letterSpacing: -0.16,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    letterSpacing: 0,
  },
  bodyBold: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fontFamily.extrabold,
    fontWeight: '800',
    letterSpacing: -0.14,
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    letterSpacing: 0,
  },
  // Meta text ("12m ago", "249 / 401 pages").
  meta: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: fontFamily.semibold,
    fontWeight: '600',
    letterSpacing: 0,
  },
  // Uppercase micro-labels ("PAGES", "SESSIONS", "THIS WEEK").
  microLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontFamily: fontFamily.extrabold,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase' as const,
  },
  microLabelLg: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: fontFamily.extrabold,
    fontWeight: '800',
    letterSpacing: 1.5,
    textTransform: 'uppercase' as const,
  },
  // Numeric display values (mono).
  numLg: {
    fontSize: 28,
    lineHeight: 30,
    fontFamily: fontFamily.num,
    fontWeight: '800',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'] as Array<'tabular-nums'>,
  },
  numMd: {
    fontSize: 20,
    lineHeight: 22,
    fontFamily: fontFamily.num,
    fontWeight: '800',
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'] as Array<'tabular-nums'>,
  },
  numSm: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: fontFamily.num,
    fontWeight: '700',
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'] as Array<'tabular-nums'>,
  },

  // Back-compat aliases — older screens may still import these.
  hero: {
    fontSize: 48,
    lineHeight: 50,
    fontFamily: fontFamily.black,
    fontWeight: '900',
    letterSpacing: -1.9,
  },
  largeNumber: {
    fontSize: 36,
    lineHeight: 38,
    fontFamily: fontFamily.num,
    fontWeight: '800',
    letterSpacing: -1.1,
    fontVariant: ['tabular-nums'] as Array<'tabular-nums'>,
  },
  title1: {
    fontSize: 24,
    lineHeight: 28,
    fontFamily: fontFamily.black,
    fontWeight: '900',
    letterSpacing: -0.7,
  },
  title2: {
    fontSize: 20,
    lineHeight: 24,
    fontFamily: fontFamily.extrabold,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  title3: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: fontFamily.extrabold,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  caption1: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fontFamily.semibold,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  caption2: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: fontFamily.semibold,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  statValue: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: fontFamily.num,
    fontWeight: '800',
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'] as Array<'tabular-nums'>,
  },
  display: {
    fontSize: 48,
    lineHeight: 50,
    fontFamily: fontFamily.black,
    fontWeight: '900',
    letterSpacing: -1.9,
  },
  h1: {
    fontSize: 28,
    lineHeight: 32,
    fontFamily: fontFamily.black,
    fontWeight: '900',
    letterSpacing: -1.0,
  },
  h2: {
    fontSize: 20,
    lineHeight: 24,
    fontFamily: fontFamily.extrabold,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
} as const;

// Palette of avatar background colors keyed by stable hash (see Avatar.tsx).
export const avatarColors = [
  '#C2410C',
  '#7C2D12',
  '#0F766E',
  '#4338CA',
  '#BE185D',
  '#1E40AF',
  '#B45309',
  '#15803D',
  '#6B21A8',
  '#B91C1C',
] as const;

export const theme = { colors, spacing, radii, typography, fontFamily, avatarColors } as const;
export type Theme = typeof theme;
