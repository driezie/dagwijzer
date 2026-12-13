/**
 * nu en zo design tokens. The colours of the brand (brand/nuenzo/kleuren.md: navy #133248, light blue #A8CDD4,
 * sun yellow #F5C451, white) on an ice-blue page, like the screen at home (wit.html). Every text colour reaches
 * at least 4.5:1 on the surface it sits on; status is never told by colour alone (there is always a word next to it).
 */
export const C = {
  background: '#EEF5F7',
  /** The page colour fully transparent, for fades into the page. */
  backgroundNul: 'rgba(238,245,247,0)',
  surface: '#FFFFFF',
  soft: '#E1EDF0',
  border: '#D3E2E7',
  ink: '#102A3C',
  muted: '#4A6170',
  primary: '#133248',
  onPrimary: '#FFFFFF',
  /** Brand light blue and sun yellow: tile backgrounds with navy icons on them (7.8:1 and 8.2:1). */
  lichtblauw: '#A8CDD4',
  zongeel: '#F5C451',
  okBg: '#DDF2E3',
  okInk: '#135A2B',
  badBg: '#FBE3DC',
  badInk: '#7E240A',
  warnBg: '#FFF1C9',
  warnInk: '#5E4500',
  black: '#102A3C',
  separator: '#CFDEE3',
  primarySoft: '#DCEBEF',
  surfaceMuted: '#F6FAFB',
  // Icon tiles in lists, like the iOS Settings app. White icons on these stay above 3:1.
  tegelBlauw: '#133248',
  tegelGroen: '#2F7D4A',
  tegelOranje: '#B85C00',
  tegelRood: '#B83A2E',
  tegelPaars: '#6B4FA0',
  tegelGrijs: '#6E675C',
} as const;
export type Kleur = keyof typeof C;

/** Type scale based on the iOS text styles; everything follows Dynamic Type. */
export const Type = {
  largeTitle: { fontSize: 32, lineHeight: 40, fontWeight: '800' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  title3: { fontSize: 20, lineHeight: 24, fontWeight: '700' },
  headline: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  footnote: { fontSize: 13, lineHeight: 20, fontWeight: '400' },
} as const;
export type TypeVariant = keyof typeof Type;

/** 4 pt grid: every padding, margin, gap and size is a multiple of 4. */
export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;
export const Size = { tap: 44, button: 52, buttonSmall: 36, iconTile: 40, row: 60 } as const;
export const MaxWidth = 640;
