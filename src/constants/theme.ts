import { Platform } from 'react-native';

export const COLORS = {
  primary: '#0052D4',
  primaryDark: '#003994',
  secondary: '#FFCC33',
  background: '#F4F7FB',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  success: '#15803D',
  error: '#B91C1C',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  title: 24,
  heading: 20,
  subheading: 16,
  body: 14,
  caption: 12,
  heroTime: 36,
} as const;

// Backward-compatible aliases for existing components.
export const Colors = {
  light: {
    text: COLORS.textPrimary,
    background: COLORS.background,
    backgroundElement: COLORS.surface,
    backgroundSelected: COLORS.border,
    textSecondary: COLORS.textSecondary,
  },
  dark: {
    text: '#FFFFFF',
    background: '#0F172A',
    backgroundElement: '#1E293B',
    backgroundSelected: '#334155',
    textSecondary: '#CBD5E1',
  },
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Spacing = {
  half: 2,
  one: SPACING.xs,
  two: SPACING.sm,
  three: SPACING.md,
  four: SPACING.lg,
  five: SPACING.xl,
  six: SPACING.xxl,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 1024;
