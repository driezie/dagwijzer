// Options menu in the style of the Claude app: a white rounded panel that grows out of the button that
// opened it, rows with an icon and a word (optionally a small second line), groups split by a hairline.
// Choosing a row closes the panel first and then does the action.
import { type ComponentRef, type ReactNode, useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, ReduceMotion, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { C, Radius, Size, Space } from '@/constants/theme';

import { Icon, type IconName } from './icon';
import { kiesTik, knopTik } from './tik';

export type MenuOptie = {
  titel: string;
  /** Small second line, e.g. what happens. */
  sub?: string;
  icon: IconName;
  onPress: () => void;
  /** Red: removes or undoes something. */
  gevaar?: boolean;
};

const BREED = 272;
const RIJ = 52;
const RIJ_SUB = 68;
const rm = ReduceMotion.System;

/**
 * Wraps the button that opens the menu (`children(open)`), measures where it is and shows the panel there.
 * Empty groups are left out; with nothing to show, the button is not shown either.
 */
export function OptieMenu({ groepen, children, label = 'Opties' }: {
  groepen: (MenuOptie | false | null | undefined)[][];
  children: (open: () => void) => ReactNode;
  label?: string;
}) {
  const vol = groepen.map((g) => g.filter(Boolean) as MenuOptie[]).filter((g) => g.length);
  // The button's view, kept in state (not a ref) so it can be measured when the menu opens.
  const [knop, setKnop] = useState<ComponentRef<typeof View> | null>(null);
  const [plek, setPlek] = useState<{ x: number; y: number; b: number; h: number } | null>(null);
  const p = useSharedValue(0);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const open = useCallback(() => {
    knopTik();
    knop?.measureInWindow((x, y, b, h) => {
      setPlek({ x, y, b, h });
      p.set(0);
      p.set(withSpring(1, { damping: 18, stiffness: 260, mass: 0.7, reduceMotion: rm }));
    });
  }, [p, knop]);

  const sluit = useCallback((daarna?: () => void) => {
    p.set(withTiming(0, { duration: 140, easing: Easing.in(Easing.quad), reduceMotion: rm }));
    setTimeout(() => { setPlek(null); daarna?.(); }, 150);
  }, [p]);

  const achter = useAnimatedStyle(() => ({ opacity: p.value }));
  const paneel = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.6, 1], [0, 1, 1]),
    transform: [{ scale: interpolate(p.value, [0, 1], [0.82, 1]) }],
  }));

  if (!vol.length) return null;

  // Where the panel goes: over the button, growing from the side it sits on; above it when there is no room below.
  let positie: object = {};
  let oorsprong = 'top right';
  if (plek) {
    const breed = Math.min(BREED, width - Space.lg * 2);
    const hoog = vol.reduce((n, g) => n + g.reduce((m, o) => m + (o.sub ? RIJ_SUB : RIJ), 0), 0) + (vol.length - 1) * (Space.sm + 1) + Space.sm * 2;
    const rechts = plek.x + plek.b / 2 > width / 2;
    const ruimOnder = plek.y + hoog <= height - insets.bottom - Space.lg;
    const x = rechts ? { right: Math.max(Space.lg, width - (plek.x + plek.b)) } : { left: Math.max(Space.lg, plek.x) };
    const y = ruimOnder ? { top: Math.max(insets.top + Space.sm, plek.y) } : { bottom: Math.max(insets.bottom + Space.lg, height - (plek.y + plek.h)) };
    positie = { ...x, ...y, width: breed };
    oorsprong = `${ruimOnder ? 'top' : 'bottom'} ${rechts ? 'right' : 'left'}`;
  }

  return (
    <>
      <View ref={setKnop} collapsable={false}>{children(open)}</View>
      <Modal visible={!!plek} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => sluit()}>
        <Animated.View style={[StyleSheet.absoluteFill, st.achter, achter]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => sluit()} accessibilityRole="button" accessibilityLabel="Menu sluiten" />
        </Animated.View>
        <Animated.View style={[st.paneel, positie, { transformOrigin: oorsprong }, paneel]} accessibilityViewIsModal accessibilityLabel={label}>
          {vol.map((g, gi) => (
            <View key={gi}>
              {gi ? <View style={st.lijn} /> : null}
              {g.map((o) => (
                <Pressable key={o.titel} accessibilityRole="menuitem" accessibilityLabel={o.sub ? `${o.titel}. ${o.sub}` : o.titel}
                  onPress={() => { kiesTik(); sluit(o.onPress); }}
                  style={({ pressed }) => [st.rij, { minHeight: o.sub ? RIJ_SUB : RIJ }, pressed && { backgroundColor: C.soft }]}>
                  <Icon name={o.icon} size={22} kleur={o.gevaar ? 'badInk' : 'ink'} />
                  <View style={st.tekst}>
                    <T v="body" kleur={o.gevaar ? C.badInk : C.ink} numberOfLines={1}>{o.titel}</T>
                    {o.sub ? <T v="footnote" kleur={C.muted} numberOfLines={2}>{o.sub}</T> : null}
                  </View>
                </Pressable>
              ))}
            </View>
          ))}
        </Animated.View>
      </Modal>
    </>
  );
}

/** A small round "more" button for inside a row (44 pt to tap, smaller to see). */
export function RijMeer({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [st.rijMeer, pressed && { opacity: 0.6 }]}>
      <View style={st.rijMeerRond}><Icon name="more" size={18} kleur="ink" /></View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  achter: { backgroundColor: 'rgba(30,27,22,0.18)' },
  paneel: {
    position: 'absolute', backgroundColor: C.surface, borderRadius: 28, padding: Space.sm,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator,
    shadowColor: '#1E1B16', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  lijn: { height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginVertical: Space.xs, marginHorizontal: Space.lg },
  rij: { flexDirection: 'row', alignItems: 'center', gap: Space.lg, paddingHorizontal: Space.lg, paddingVertical: Space.sm, borderRadius: Radius.xl },
  tekst: { flex: 1, gap: 2 },
  rijMeer: { width: Size.tap, height: Size.tap, alignItems: 'center', justifyContent: 'center' },
  rijMeerRond: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
});
