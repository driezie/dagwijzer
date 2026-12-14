// Grouped list for settings, in the style of the Claude app: a white rounded group with rows split by
// hairlines, a plain line icon in front of each row and a chevron behind it. An optional small title
// above and a note under the group. The icon (or picture) plays a little move when tapped.
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { T } from '@/components/ui';
import { C, Radius, Space, stijlen } from '@/constants/theme';

import { Icon, type IconName } from './icon';
import { kiesTik, type Speel, useSpeel } from './tik';

const ICOON = 24;

export function Groep({ titel, voet, children, metIcoon = true }: { titel?: string; voet?: string; children: ReactNode; metIcoon?: boolean }) {
  const rijen = Children.toArray(children).filter(Boolean);
  return (
    <View style={st.groep}>
      {titel ? <T v="subhead" kleur={C.muted} style={st.titel} accessibilityRole="header">{titel}</T> : null}
      <View style={st.vak}>
        {rijen.map((r, i) => (
          <Fragment key={i}>
            {/* The line starts under the text, as in iOS Settings. */}
            {i ? <View style={[st.lijn, { marginLeft: metIcoon ? Space.lg + ICOON + Space.md : Space.lg }]} /> : null}
            {r}
          </Fragment>
        ))}
      </View>
      {voet ? <T v="footnote" kleur={C.muted} style={st.voet}>{voet}</T> : null}
    </View>
  );
}

type RijProps = {
  titel: string; sub?: string; icon?: IconName;
  /** A picture in place of the icon, such as oma's photo on the profile row. */
  beeld?: ReactNode;
  speel?: Speel; waarde?: string; gevaar?: boolean; onPress?: () => void; rechts?: ReactNode;
  /** Tappable without looking like it: no chevron, no highlight, no tick (for a hidden gesture). */
  verborgen?: boolean;
};

/** A row that opens something, or shows a value on the right. */
export function GroepRij(p: RijProps) {
  // Only rows with an icon or picture get the little move; plain rows (long lists) stay light.
  return p.icon || p.beeld ? <RijMetBeeld {...p} /> : <RijOpbouw {...p} />;
}

function RijMetBeeld(p: RijProps) {
  const { stijl, speel } = useSpeel(p.speel ?? 'veer');
  const voor = p.beeld ?? (p.icon ? <Icon name={p.icon} size={22} kleur={p.gevaar ? 'badInk' : 'ink'} /> : null);
  return <RijOpbouw {...p} voor={<Animated.View style={[p.beeld ? null : st.icoon, stijl]}>{voor}</Animated.View>} speel_={speel} />;
}

function RijOpbouw({ titel, sub, waarde, gevaar, onPress, rechts, voor, beeld, speel_, verborgen }: RijProps & { voor?: ReactNode; speel_?: () => void }) {
  const inhoud = (
    <>
      {voor}
      <View style={st.tekst}>
        <T v={beeld ? 'headline' : 'body'} kleur={gevaar ? C.badInk : C.ink}>{titel}</T>
        {sub ? <T v="footnote" kleur={C.muted}>{sub}</T> : null}
      </View>
      {rechts ?? (
        <View style={st.achter}>
          {waarde ? <T v="body" kleur={C.muted}>{waarde}</T> : null}
          {onPress && !gevaar && !verborgen ? <Icon name="chevron" size={14} kleur="muted" /> : null}
        </View>
      )}
    </>
  );
  const rijStijl = [st.rij, beeld ? st.rijGroot : null];
  if (!onPress) return <View style={rijStijl} accessible accessibilityLabel={[titel, sub, waarde].filter(Boolean).join(', ')}>{inhoud}</View>;
  if (verborgen) return <Pressable onPress={onPress} accessible accessibilityLabel={[titel, sub, waarde].filter(Boolean).join(', ')} style={rijStijl}>{inhoud}</Pressable>;
  return (
    <Pressable onPress={() => { kiesTik(); speel_?.(); onPress(); }} accessibilityRole="button" accessibilityLabel={[titel, sub, waarde].filter(Boolean).join(', ')}
      style={({ pressed }) => [rijStijl, pressed && { backgroundColor: C.soft }]}>
      {inhoud}
    </Pressable>
  );
}

/** A row with an on/off switch. */
export function SchakelRij({ titel, sub, waarde, kies, uit }: { titel: string; sub?: string; waarde: boolean; kies: (v: boolean) => void; uit?: boolean }) {
  return (
    <View style={st.rij}>
      <View style={st.tekst}>
        <T v="body" kleur={uit ? C.muted : C.ink}>{titel}</T>
        {sub ? <T v="footnote" kleur={C.muted}>{sub}</T> : null}
      </View>
      <Switch value={waarde} onValueChange={(v) => { kiesTik(); kies(v); }} disabled={uit} accessibilityLabel={titel}
        trackColor={{ false: C.border, true: C.primary }} thumbColor={C.surface} ios_backgroundColor={C.border} />
    </View>
  );
}

const st = stijlen(() => ({
  groep: { gap: Space.sm },
  titel: { fontWeight: '600', paddingHorizontal: Space.lg },
  vak: { backgroundColor: C.surface, borderRadius: Radius.xl, borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator, overflow: 'hidden' },
  lijn: { height: StyleSheet.hairlineWidth, backgroundColor: C.separator },
  voet: { paddingHorizontal: Space.lg },
  rij: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.sm },
  rijGroot: { paddingVertical: Space.md },
  icoon: { width: ICOON, alignItems: 'center' },
  tekst: { flex: 1, gap: 2 },
  achter: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
}));
