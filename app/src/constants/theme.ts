/**
 * Dagwijzer design tokens. Colours come from the admin page (hub/publiek/beheer.html), so the app and the
 * web page feel like one product. Every text colour reaches at least 4.5:1 on the surface it sits on;
 * status is never told by colour alone (there is always a word next to it).
 */
export const C = {
  background: '#F4F1EA',
  surface: '#FFFFFF',
  soft: '#EFEAE0',
  border: '#E2DBCF',
  ink: '#1E1B16',
  muted: '#5B5448',
  primary: '#124F8C',
  onPrimary: '#FFFFFF',
  okBg: '#DDF2E3',
  okInk: '#135A2B',
  badBg: '#FBE3DC',
  badInk: '#7E240A',
  warnBg: '#FFF1C9',
  warnInk: '#5E4500',
  black: '#1E1B16',
  separator: '#D9D1C3',
  primarySoft: '#E3ECF6',
  surfaceMuted: '#F7F4EE',
  // Icon tiles in lists, like the iOS Settings app. White icons on these stay above 3:1.
  tegelBlauw: '#124F8C',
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
