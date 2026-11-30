/**
 * Design tokens extracted from frontend/src/App.css and frontend/src/index.css.
 * Names mirror the CSS custom properties (--ink, --paper, ...) where they exist.
 */
import { Platform } from 'react-native';

export const colors = {
  // :root custom properties
  ink: '#17253f',
  muted: '#5e6673',
  paper: '#f4efe4',
  paperLight: '#fcf9f1',
  line: '#d4cbbb',
  saffron: '#c65c24',
  saffronDark: '#943c16',
  indigo: '#3d4b8c',
  indigoDark: '#2b366a',
  indigoPressed: '#252f5c',
  success: '#275b48',
  successDark: '#1a3f32',
  danger: '#a43f2e',
  dangerDark: '#7b291c',
  dangerPressed: '#872c1e',
  white: '#ffffff',

  // surfaces & borders
  inputBg: '#fffdf8',
  inputBorder: '#9e927f',
  inputBorderAlt: '#a99d8b',
  panelBorder: '#cbbda8',
  cardWarm: '#f9f5eb',
  rulerBg: '#faf5ea',
  lunchBg: '#fdfbf7',
  gridLine: 'rgba(201,186,163,0.2)',
  footerBg: '#e9e1d2',
  footerText: '#566070',
  navLink: '#3e4c61',
  scrim: 'rgba(23,37,63,0.72)',
  headerBg: 'rgba(252,249,241,0.97)',
  stickyHeaderBg: '#f4efe4', // web: rgba(244,239,228,.96) + backdrop blur; opaque on mobile (no blur)
  lede: '#465264',
  facultyText: '#4f5a68',
  dtLabel: '#746d60',
  headingMuted: '#777161',

  // buttons
  secondaryBg: '#eae3d4',
  secondaryBorder: '#baa992',
  secondaryPressed: '#dbd2be',
  disabled: '#a99d8b',
  primaryPressed: '#943c16',

  // shadows (solid offset)
  shadowPaper: '#dfd5c3',
  shadowPaperAlt: '#ded4c1',
  shadowPanel: '#e6dccb',
  shadowCard: '#e0d7c7',
  shadowBrand: '#e9c5a4',

  // badges
  overrideBorder: '#b94a1b',
  overrideText: '#8d3615',
  overrideBg: '#fae6d1',
  overrideCellTint: '#f8e1cb',
  electiveBg: '#eff6ff',
  electiveText: '#1d4ed8',
  electiveBorder: '#bfdbfe',
  roleTagBg: '#e2e8f8',
  roleTagBorder: '#c2cdf0',
  badgeCountBg: '#ede4d2',
  badgeCountBorder: '#c9baa3',
  shortformBg: '#f1f5f9',
  shortformText: '#334155',
  shortformBorder: '#cbd5e1',
  avatarBg: '#e6ddca',
  avatarBorder: '#b0a38f',
  avatarCellBg: '#ded5c2',
  skeletonA: '#e7decb',
  skeletonB: '#f4eee2',
  defaultStarBorder: '#d97706',
  defaultStarBg: '#fef3c7',
  defaultStarText: '#92400e',
  defaultStarIdle: '#8c8070',

  // alerts
  errorAlertBg: '#fdf2f0',
  errorAlertBorder: '#d99a91',
  successAlertBg: '#f1f8f4',
  successAlertBorder: '#94bba8',
  warningAlertBg: '#fffbeb',
  warningAlertBorder: '#fde68a',
  warningText: '#92400e',

  // status pills
  activePillBg: '#e2f4ea',
  activePillText: '#276749',
  activePillBorder: '#b7e3ca',
  inactivePillBg: '#fed7d7',
  inactivePillText: '#9b2c2c',
  inactivePillBorder: '#feb2b2',

  // api status dot
  statusReady: '#3a8a69',
  statusChecking: '#a7885d',

  // live monitor accents
  kpiGreen: '#10b981',
  kpiBlue: '#3b82f6',
  kpiPurple: '#8b5cf6',
  kpiAmber: '#f59e0b',
  liveDot: '#10b981',

  // log badges
  logUpload: '#1a4f9c',
  logUploadBg: '#eaf1fb',
  logCreate: '#275b48',
  logCreateBg: '#e2f4ea',
  logDelete: '#c93b2b',
  logDeleteBg: '#fdf2f0',
  logUpdate: '#475569',
  logUpdateBg: '#f1f5f9',
  logOverride: '#b04416',
  logOverrideBg: '#fdf0e6',

  // designer
  clash: '#d32f2f',
  labBadge: '#546e7a',
};

export const fonts = {
  // --display: Georgia, 'Times New Roman', serif  → Android "serif" (Noto Serif); Georgia cannot be bundled.
  display: Platform.select({ android: 'serif', ios: 'Georgia', default: 'Georgia' }),
  // "Segoe UI", Candara, system-ui, sans-serif → platform system font
  body: Platform.select({ android: 'sans-serif', default: undefined }),
  mono: Platform.select({ android: 'monospace', ios: 'Menlo', default: 'monospace' }),
};

// CSS weights 650/750/850 have no exact Android equivalent; mapped to nearest.
export const weights = {
  regular: '400',
  medium: '500',
  semibold: '600', // css 650
  bold: '700',
  heavy: '800', // css 800 / 850
};

// rem → dp at 16px root
export const rem = (r) => Math.round(r * 16 * 100) / 100;

export const fontSizes = {
  badge: rem(0.62),
  tiny: rem(0.68),
  xs: rem(0.72),
  sm: rem(0.78),
  label: rem(0.83),
  base: rem(0.88),
  md: rem(0.92),
  body: rem(1),
  lede: rem(1.08),
  lg: rem(1.2),
  xl: rem(1.35),
  h3: rem(1.65),
  h2: rem(2),
  h1Admin: rem(2.4),
  h1Timetable: rem(2.75),
  h1Home: rem(3.35),
};

export const letterSpacing = {
  // em → dp approximations against the element's font size
  kicker: (size) => size * 0.15,
  label: (size) => size * 0.05,
  caps: (size) => size * 0.1,
  display: (size) => size * -0.05,
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 20,
  xxxl: 24,
  huge: 32,
  giant: 40,
};

export const radii = {
  none: 0,
  badge: 3,
  sm: 2,
  md: 4,
  card: 6,
  pill: 999,
};

/** Offset solid shadows (box-shadow: Xpx Ypx 0 color) using the New Architecture boxShadow style. */
export const shadow = (x, y, color) => ({ boxShadow: `${x}px ${y}px 0px 0px ${color}` });

export const shadows = {
  card: shadow(6, 6, colors.shadowPaper), // mobile .timetable-grid
  panel: shadow(10, 10, colors.shadowPanel), // .selector-panel
  state: shadow(9, 9, colors.shadowPaper), // .schedule-state
  placeholder: shadow(12, 12, colors.shadowCard),
  dialog: shadow(10, 10, colors.ink), // .confirm-dialog
  sheet: { boxShadow: `0px -7px 0px 0px ${colors.ink}` }, // mobile .faculty-dialog
  brand: shadow(4, 4, colors.shadowBrand),
  toast: shadow(6, 6, 'rgba(23,37,63,0.15)'),
  small: shadow(3, 3, colors.shadowPaperAlt),
  medium: shadow(4, 4, colors.shadowPaperAlt),
};

export const breakpoints = { mobile: 600, nav: 768, tablet: 900 };

const theme = { colors, fonts, weights, fontSizes, spacing, radii, shadows, breakpoints, rem };
export default theme;
