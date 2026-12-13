// Grouped list for settings: a small title, a white rounded group with rows split by hairlines and an
// optional note under it. Rows have a coloured icon tile (like iOS Settings) that plays a little move
// when tapped. Same look on iOS, Android and the web.
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { T } from '@/components/ui';
import { C, type Kleur, Radius, Space } from '@/constants/theme';

import { Icon, type IconName } from './icon';
import { kiesTik, type Speel, useSpeel } from './tik';

const TEGEL = 30;

export function Groep({ titel, voet, children, metIcoon = true }: { titel?: string; voet?: string; children: ReactNode; metIcoon?: boolean }) {
  const rijen = Children.toArray(children).filter(Boolean);
  return (
    <View style={st.groep}>
      {titel ? <T v="subhead" kleur={C.muted} style={st.titel} accessibilityRole="header">{titel}</T> : null}
      <View style={st.vak}>
        {rijen.map((r, i) => (
          <Fragment key={i}>
            {i ? <View style={[st.lijn, { marginLeft: metIcoon ? Space.lg + TEGEL + Space.md : Space.lg }]} /> : null}
            {r}
          </Fragment>
        ))}
      </View>
      {voet ? <T v="footnote" kleur={C.muted} style={st.voet}>{voet}</T> : null}
    </View>
  );
}

function Tegel({ icon, tegel, stijl }: { icon: IconName; tegel: Kleur; stijl: object }) {
  return (
    <Animated.View style={[st.tegel, { backgroundColor: C[tegel] }, stijl]}>
      <Icon name={icon} size={17} kleur="onPrimary" />
    </Animated.View>
  );
}

/** A row that opens something, or shows a value on the right. */
export function GroepRij({ titel, sub, icon, tegel = 'tegelBlauw', speel = 'veer', waarde, gevaar, onPress, rechts }: {
  titel: string; sub?: string; icon?: IconName; tegel?: Kleur; speel?: Speel; waarde?: string; gevaar?: boolean;
  onPress?: () => void; rechts?: ReactNode;
}) {
  const { stijl, speel: doe } = useSpeel(speel);
  const inhoud = (
    <>
      {icon ? <Tegel icon={icon} tegel={tegel} stijl={stijl} /> : null}
      <View style={st.tekst}>
        <T v="body" kleur={gevaar ? C.badInk : C.ink}>{titel}</T>
        {sub ? <T v="footnote" kleur={C.muted}>{sub}</T> : null}
      </View>
      {rechts ?? (waarde ? <T v="body" kleur={C.muted}>{waarde}</T> : onPress && !gevaar ? <Icon name="chevron" size={14} kleur="muted" /> : null)}
    </>
  );
  if (!onPress) return <View style={st.rij} accessible accessibilityLabel={[titel, sub, waarde].filter(Boolean).join(', ')}>{inhoud}</View>;
  return (
    <Pressable onPress={() => { kiesTik(); doe(); onPress(); }} accessibilityRole="button" accessibilityLabel={sub ? `${titel}, ${sub}` : titel}
      style={({ pressed }) => [st.rij, pressed && { backgroundColor: C.soft }]}>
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

const st = StyleSheet.create({
  groep: { gap: Space.sm },
  titel: { fontWeight: '600', paddingHorizontal: Space.lg },
  vak: { backgroundColor: C.surface, borderRadius: Radius.xl, borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator, overflow: 'hidden' },
  lijn: { height: StyleSheet.hairlineWidth, backgroundColor: C.separator },
  voet: { paddingHorizontal: Space.lg },
  rij: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.sm },
  tegel: { width: TEGEL, height: TEGEL, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  tekst: { flex: 1, gap: 2 },
});
