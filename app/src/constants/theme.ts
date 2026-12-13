import * as SecureStore from 'expo-secure-store';
import { Appearance, Platform } from 'react-native';

/**
 * nu en zo design tokens. The colours of the brand (brand/nuenzo/kleuren.md: navy #133248, light blue #A8CDD4,
 * sun yellow #F5C451, white) on an ice-blue page, like the screen at home (wit.html), and a dark version on a
 * deep navy page. Every text colour reaches at least 4.5:1 on the surface it sits on, in both (dark: 5.8:1 or
 * more); status is never told by colour alone (there is always a word next to it).
 */
const LICHT = {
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
  /** Navy for icons on light blue and sun yellow, the same in light and dark. */
  opTegel: '#133248',
  /** The four big buttons on Vandaag: navy with white text, like the dark side of the screen at home. */
  actie: '#133248',
  onActie: '#FFFFFF',
  /** Text on photos and on the hero at the top of Vandaag. */
  opFoto: '#FFFFFF',
  /** Hero at the top of Vandaag when there is no photo yet. */
  heldVan: '#133248',
  heldNaar: '#1E4C68',
  /** Dimmed page behind a menu. */
  achter: 'rgba(16,42,60,0.18)',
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
};

const DONKER: typeof LICHT = {
  background: '#0B1A26',
  backgroundNul: 'rgba(11,26,38,0)',
  surface: '#133248',
  soft: '#1C3D55',
  border: '#2A4B63',
  ink: '#EEF4F7',
  muted: '#A6BDCA',
  primary: '#A8CDD4',
  onPrimary: '#0B1A26',
  lichtblauw: '#A8CDD4',
  zongeel: '#F5C451',
  opTegel: '#133248',
  actie: '#1E4A68',
  onActie: '#FFFFFF',
  opFoto: '#FFFFFF',
  heldVan: '#0F2A3E',
  heldNaar: '#1E4A68',
  achter: 'rgba(0,0,0,0.5)',
  okBg: '#16402A',
  okInk: '#9BE3B4',
  badBg: '#4D1C12',
  badInk: '#FFB8A6',
  warnBg: '#433400',
  warnInk: '#FFDA75',
  black: '#06121B',
  separator: '#2A4B63',
  primarySoft: '#1C3D55',
  surfaceMuted: '#0F2535',
  tegelBlauw: '#2F6A8F',
  tegelGroen: '#2F7D4A',
  tegelOranje: '#B85C00',
  tegelRood: '#B83A2E',
  tegelPaars: '#6B4FA0',
  tegelGrijs: '#6E675C',
};

/** Light, dark, or follow the phone. Kept on the phone; read once at start (see lib/weergave.ts). */
export type Weergave = 'auto' | 'licht' | 'donker';
export const WEERGAVE_SLEUTEL = 'nuenzo.weergave';
/** Set right before the app restarts to follow the phone: "dark@<time>" or "light@<time>". */
export const VOLG_SLEUTEL = 'nuenzo.weergave.gevolgd';
/** How long after such a restart the app trusts that note over what the phone reports at start. */
export const VOLG_RUST = 30e3;

const leesOpslag = (k: string) => {
  try { return Platform.OS === 'web' ? globalThis.localStorage?.getItem(k) ?? null : SecureStore.getItem(k); }
  catch { return null; }
};

function leesWeergave(): Weergave {
  const v = leesOpslag(WEERGAVE_SLEUTEL);
  return v === 'licht' || v === 'donker' ? v : 'auto';
}

/** When the app just restarted to follow the phone, the look it restarted for (Expo Go reports the old look for a moment at start). */
export function laatstGevolgd(): { donker: boolean; tijd: number } | null {
  const [s, t] = (leesOpslag(VOLG_SLEUTEL) ?? '').split('@');
  const tijd = Number(t);
  return tijd && Date.now() - tijd < VOLG_RUST ? { donker: s === 'dark', tijd } : null;
}

/** The choice at the start of the app. The colours below are fixed for this run; a change restarts the app. */
export const weergave = leesWeergave();
// Native parts (keyboard, alerts, pickers) follow the choice too.
if (weergave !== 'auto' && Platform.OS !== 'web') Appearance.setColorScheme(weergave === 'donker' ? 'dark' : 'light');
export const donker = weergave === 'donker' || (weergave === 'auto' && (laatstGevolgd()?.donker ?? Appearance.getColorScheme() === 'dark'));

export const C = donker ? DONKER : LICHT;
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
