// The one set of components for every screen: milk glass cards (components/ui/glas.tsx) that press in a
// little under the finger, sections with a title and a link, Apple button styles, and chips that always pair an
// icon with a word. Screens, text and
// form fields live in components/ui.tsx. Every size comes from the 4 pt tokens in constants/theme.ts.
// Spacing between blocks comes from the screen (gap); components never add outer margins.
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { T } from '@/components/ui';
import { C, type Kleur, Radius, Size, Space, stijlen } from '@/constants/theme';

import { useMelkglas } from './glas';
import { Icon, type IconName } from './icon';
import { useIndruk } from './tik';

const tik = () => void Haptics.selectionAsync().catch(() => {});
const DrukVlak = Animated.createAnimatedComponent(Pressable);

/* ---------- Card ---------- */
export function Card({ children, toon = 'surface', style, onPress, label, hint, titel, rechts }: {
  children: ReactNode; toon?: Kleur; style?: ViewStyle; onPress?: () => void;
  /** One label for the whole card (VoiceOver reads it as one element). */
  label?: string; hint?: string;
  /** Small header inside the card, with something on the right (a word or a link). */
  titel?: string; rechts?: ReactNode;
}) {
  const melk = useMelkglas();
  const druk = useIndruk(0.98);
  const binnen = [s.card, toon === 'surface' ? melk : { backgroundColor: C[toon] }, style];
  if (!onPress) {
    return (
      <View style={binnen}>
        {titel ? (
          <View style={s.cardKop}>
            <T v="headline" accessibilityRole="header" style={{ flexShrink: 1 }}>{titel}</T>
            {rechts}
          </View>
        ) : null}
        {children}
      </View>
    );
  }
  return (
    <DrukVlak onPress={() => { tik(); onPress(); }} onPressIn={druk.in} onPressOut={druk.uit}
      accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} style={[...binnen, druk.stijl]}>
      {children}
    </DrukVlak>
  );
}

/* ---------- Section ---------- */
/** Titled group. With `onPress` the title itself is a button too (same target as `actie`). */
export function Section({ titel, actie, onPress, children }: { titel: string; actie?: ReactNode; onPress?: () => void; children: ReactNode }) {
  const kop = <T v="title3" accessibilityRole="header">{titel}</T>;
  return (
    <View style={s.section}>
      <View style={s.sectionKop}>
        {onPress ? (
          <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={titel} hitSlop={Space.sm}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>{kop}</Pressable>
        ) : kop}
        {actie}
      </View>
      {children}
    </View>
  );
}

/* ---------- Buttons, in Apple's button styles ---------- */
export type ButtonStijl = 'filled' | 'tinted' | 'bordered' | 'danger' | 'plain';
// A function: the colours are read when the button is drawn, so they follow light and dark.
const STIJL = (): Record<ButtonStijl, { bg: string; fg: Kleur; rand: string }> => ({
  filled: { bg: C.primary, fg: 'onPrimary', rand: C.primary },
  tinted: { bg: C.primarySoft, fg: 'primary', rand: C.primarySoft },
  bordered: { bg: C.melkglas, fg: 'primary', rand: C.separator },
  danger: { bg: C.melkglas, fg: 'badInk', rand: C.separator },
  plain: { bg: 'transparent', fg: 'primary', rand: 'transparent' },
});
export function Button({ label, onPress, stijl = 'filled', icon, uit, bezig, klein, hint }: {
  label: string; onPress: () => void; stijl?: ButtonStijl; icon?: IconName; uit?: boolean; bezig?: boolean;
  /** Small capsule (in a card). Keeps a 44 pt hit area via hitSlop. */
  klein?: boolean; hint?: string;
}) {
  const k = STIJL()[stijl];
  return (
    <Pressable
      onPress={() => { tik(); onPress(); }}
      disabled={uit || bezig}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: uit || bezig, busy: bezig }}
      hitSlop={klein ? Space.xs : 0}
      style={({ pressed }) => [klein ? s.knopKlein : s.knop, { backgroundColor: k.bg, borderColor: k.rand, opacity: uit ? 0.4 : pressed ? 0.76 : 1 }]}>
      {bezig ? <ActivityIndicator color={C[k.fg]} /> : (
        <>
          {icon ? <Icon name={icon} size={klein ? 16 : 20} kleur={k.fg} /> : null}
          <T v={klein ? 'subhead' : 'headline'} kleur={C[k.fg]} style={s.knopTekst}>{label}</T>
        </>
      )}
    </Pressable>
  );
}

/** Two buttons side by side when there is room, stacked otherwise. */
export function ButtonRij({ children }: { children: ReactNode }) {
  return <View style={s.knopRij}>{children}</View>;
}

/** Full-width buttons under each other: the main action first. */
export function Knoppen({ children }: { children: ReactNode }) {
  return <View style={s.knoppen}>{children}</View>;
}

/** Text-only link in a section header ("Alle"). */
export function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={Space.sm}
      style={({ pressed }) => [s.link, pressed && { opacity: 0.5 }]}>
      <T v="subhead" kleur={C.primary} style={s.knopTekst}>{label}</T>
    </Pressable>
  );
}

/* ---------- Chip: always icon + word, never colour alone (Jelte is colour blind) ---------- */
export type ChipSoort = 'ok' | 'mis' | 'let' | 'info' | 'neutraal';
const CHIP: Record<ChipSoort, { fg: Kleur; bg: Kleur; icon: IconName }> = {
  ok: { fg: 'okInk', bg: 'okBg', icon: 'check' },
  mis: { fg: 'badInk', bg: 'badBg', icon: 'cross' },
  let: { fg: 'warnInk', bg: 'warnBg', icon: 'pending' },
  info: { fg: 'primary', bg: 'primarySoft', icon: 'info' },
  neutraal: { fg: 'muted', bg: 'soft', icon: 'pending' },
};
export function Chip({ label, soort = 'neutraal', icon }: { label: string; soort?: ChipSoort; icon?: IconName }) {
  const c = CHIP[soort];
  return (
    <View style={[s.chip, { backgroundColor: C[c.bg] }]}>
      <Icon name={icon ?? c.icon} size={12} kleur={c.fg} />
      <T v="footnote" kleur={C[c.fg]} style={{ fontWeight: '600' }}>{label}</T>
    </View>
  );
}

/* ---------- Icon tile ---------- */
export function IconTile({ icon, kleur = 'primary', bg = 'primarySoft', size = Size.iconTile }: { icon: IconName; kleur?: Kleur; bg?: Kleur; size?: number }) {
  return (
    <View style={[s.tile, { width: size, height: size, borderRadius: size >= 56 ? Radius.lg : Radius.md, backgroundColor: C[bg] }]}>
      <Icon name={icon} size={size / 2} kleur={kleur} />
    </View>
  );
}

const s = stijlen(() => ({
  card: { borderRadius: Radius.glas, padding: Space.lg, gap: Space.md, overflow: 'hidden' },
  cardKop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Space.sm },
  knoppen: { gap: Space.sm, alignSelf: 'stretch' },
  section: { gap: Space.md },
  sectionKop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.md, minHeight: Size.tap },
  knop: {
    minHeight: Size.button, paddingVertical: Space.sm, paddingHorizontal: Space.lg, borderRadius: Radius.lg, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.sm, flexGrow: 1,
  },
  knopKlein: {
    minHeight: Size.buttonSmall, paddingVertical: Space.xs, paddingHorizontal: Space.lg, borderRadius: Radius.pill, borderWidth: 1,
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.sm,
  },
  knopTekst: { fontWeight: '600', textAlign: 'center' },
  knopRij: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, alignSelf: 'stretch' },
  link: { minHeight: Size.tap, justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: Space.xs, paddingHorizontal: Space.sm, minHeight: 24, borderRadius: Radius.pill, alignSelf: 'flex-start' },
  tile: { alignItems: 'center', justifyContent: 'center' },
}));
