export const colors = {
  primaryGreen: '#1EA363',
  darkForestGreen: '#123D30',
  navyBlue: '#0A1F44',
  background: '#F4F6F9',
  cardBackground: '#FFFFFF',
  secondaryGreen: '#E4F3E9',
  lightBlue: '#E7F0FA',
  softYellow: '#FFF4D8',
  primaryText: '#18251F',
  secondaryText: '#758179',
  border: '#E1E7E4',
  danger: '#D94343',
  dangerSoft: '#FCEAEA',
  success: '#238B57',
  warning: '#C98412',
  white: '#FFFFFF',
} as const;

export const darkColors = {
  ...colors,
  background: '#0D1713',
  cardBackground: '#16241E',
  primaryText: '#F0F5F2',
  secondaryText: '#9EB0A6',
  border: '#243830',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  heroTitle: { fontSize: 26, fontWeight: '700' as const, lineHeight: 32 },
  h1: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  h2: { fontSize: 18, fontWeight: '700' as const, lineHeight: 24 },
  h3: { fontSize: 15, fontWeight: '600' as const, lineHeight: 21 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
};
