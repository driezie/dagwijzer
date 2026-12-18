import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Appearance, Platform, StyleSheet } from 'react-native';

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
  /** The little dot for something new, such as unread log lines on the bell. */
  groen: '#1F9D55',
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
  // Glass look. The page is a calm, still sky: light blue at the top (brand light blue mixed with white),
  // into the page colour, with a faint warm glow of the sun yellow in the top right corner.
  luchtBoven: '#D8E8EC',
  luchtBovenNul: 'rgba(216,232,236,0)',
  gloed: 'rgba(245,196,81,0.22)',
  gloedNul: 'rgba(245,196,81,0)',
  /** Cards and grouped lists: solid white, so every card looks the same white wherever it sits (feedback 17 December 2026). */
  melkglas: '#FFFFFF',
  /** The edge of milk glass and glass controls: a soft line, with a light catch along the top (glasLicht). */
  glasRand: 'rgba(19,50,72,0.10)',
  glasLicht: 'rgba(255,255,255,0.95)',
  /** Glass controls (tab bar, round buttons) where there is no real glass: frosted white. */
  glasVlak: 'rgba(255,255,255,0.86)',
  /** Tint over real iOS glass, so it stays light under navy icons, also over a dark photo. */
  glasTint: 'rgba(255,255,255,0.5)',
  /** The lens behind the active tab: brand light blue, see-through. */
  lens: 'rgba(168,205,212,0.55)',
  /** Very soft shadow under floating glass, and an even softer one under milk glass. */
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
  groen: '#5FD08A',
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
  luchtBoven: '#16374F',
  luchtBovenNul: 'rgba(22,55,79,0)',
  gloed: 'rgba(168,205,212,0.12)',
  gloedNul: 'rgba(168,205,212,0)',
  melkglas: '#133248',
  glasRand: 'rgba(168,205,212,0.16)',
  glasLicht: 'rgba(168,205,212,0.22)',
  glasVlak: 'rgba(30,74,104,0.88)',
  glasTint: 'rgba(19,50,72,0.5)',
  lens: 'rgba(168,205,212,0.2)',
};

/** Light, dark, or follow the phone. Kept on the phone (lib/weergave.ts switches it while the app runs). */
export type Weergave = 'auto' | 'licht' | 'donker';
export const WEERGAVE_SLEUTEL = 'nuenzo.weergave';

function leesWeergave(): Weergave {
  try {
    const v = Platform.OS === 'web' ? globalThis.localStorage?.getItem(WEERGAVE_SLEUTEL) : SecureStore.getItem(WEERGAVE_SLEUTEL);
    return v === 'licht' || v === 'donker' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** The choice at the start of the app; lib/weergave.ts keeps it up to date after that. */
export const startWeergave = leesWeergave();
// Native parts (keyboard, alerts, pickers) follow the choice too.
if (startWeergave !== 'auto' && Platform.OS !== 'web') Appearance.setColorScheme(startWeergave === 'donker' ? 'dark' : 'light');

type Palet = typeof LICHT;
let huidig: Palet = startWeergave === 'donker' || (startWeergave === 'auto' && Appearance.getColorScheme() === 'dark') ? DONKER : LICHT;
const luisteraars = new Set<() => void>();

/** The colours of the look now. Read them while drawing (not once at the top of a file): they change live. */
export const C = {} as Palet;
for (const k of Object.keys(LICHT) as (keyof Palet)[]) Object.defineProperty(C, k, { get: () => huidig[k], enumerable: true });

export type Thema = 'licht' | 'donker';
export const huidigThema = (): Thema => (huidig === DONKER ? 'donker' : 'licht');

/** Switch the colours; every screen draws again in the new look (see screenLayout in app/_layout.tsx). */
export function zetThema(t: Thema) {
  const nieuw = t === 'donker' ? DONKER : LICHT;
  if (nieuw === huidig) return;
  huidig = nieuw;
  luisteraars.forEach((f) => f());
}

const abonneer = (f: () => void) => { luisteraars.add(f); return () => { luisteraars.delete(f); }; };
/** The look now, as React state: a component that uses it draws again when the look changes. */
export const useThema = () => useSyncExternalStore(abonneer, huidigThema, huidigThema);

/**
 * StyleSheet.create for styles with theme colours: the styles are made per look (once each) and `st.x` always
 * gives the one of the look now. Use it instead of StyleSheet.create wherever a style reads C.
 */
type StijlInvoer = Parameters<typeof StyleSheet.create>[0];
export function stijlen<S extends StijlInvoer>(maak: () => S): Readonly<S> {
  const per: Partial<Record<Thema, Readonly<S>>> = {};
  return new Proxy({} as Readonly<S>, { get: (_, k) => (per[huidigThema()] ??= StyleSheet.create(maak()))[k as keyof S] });
}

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
export const Radius = { sm: 8, md: 12, lg: 16, xl: 20, glas: 24, pill: 999 } as const;
export const Size = { tap: 44, button: 52, buttonSmall: 36, iconTile: 40, row: 60 } as const;
export const MaxWidth = 640;
