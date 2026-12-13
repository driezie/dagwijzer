// Buttons for the top bar and the floating main action, in the style of the Claude app: round 44 pt
// buttons, several buttons together in one pill, and one wide button that floats above the tab bar.
// On iOS 26 the round shapes are real Liquid Glass; elsewhere a flat white shape with a hairline.
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { T } from '@/components/ui';
import { C, MaxWidth, Radius, Size, Space } from '@/constants/theme';

import { Icon, type IconName } from './icon';
import { knopTik, type Speel, useIndruk, useSpeel } from './tik';

const glas = () => Platform.OS === 'ios' && isLiquidGlassAvailable();

/** The round or pill-shaped surface behind header buttons. */
function Vorm({ children, style }: { children: ReactNode; style: object }) {
  if (glas()) return <GlassView isInteractive glassEffectStyle="regular" style={style}>{children}</GlassView>;
  return <View style={[style, st.plat]}>{children}</View>;
}

/** An icon that plays its little move when pressed. Shared by every button here. */
function IcoonDruk({ icon, label, onPress, speel = 'veer', kleur = 'ink', grootte = 20, stip, style, uit }: {
  icon: IconName; label: string; onPress: () => void; speel?: Speel; kleur?: 'ink' | 'primary' | 'muted'; grootte?: number;
  stip?: boolean; style?: object; uit?: boolean;
}) {
  const { stijl, speel: doe } = useSpeel(speel);
  return (
    <Pressable onPress={() => { knopTik(); doe(); onPress(); }} disabled={uit} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!uit }} hitSlop={Space.xs} style={({ pressed }) => [style, { opacity: uit ? 0.4 : pressed ? 0.7 : 1 }]}>
      <Animated.View style={stijl}><Icon name={icon} size={grootte} kleur={kleur} /></Animated.View>
      {stip ? <View style={st.stip} /> : null}
    </Pressable>
  );
}

/** Round toolbar button, 44 pt, with an optional dot for something new. */
export function RondeKnop({ icon, label, onPress, speel, stip, uit }: {
  icon: IconName; label: string; onPress: () => void; speel?: Speel; stip?: boolean; uit?: boolean;
}) {
  return (
    <Vorm style={st.rond}>
      <IcoonDruk icon={icon} label={label} onPress={onPress} speel={speel} stip={stip} uit={uit} style={st.vak} />
    </Vorm>
  );
}

/** Several header buttons in one pill, like search and filter in the Claude app. */
export function KnopGroep({ children }: { children: ReactNode }) {
  return <Vorm style={st.groep}>{children}</Vorm>;
}

/** One button inside a KnopGroep. */
export function GroepKnop(p: { icon: IconName; label: string; onPress: () => void; speel?: Speel; stip?: boolean; uit?: boolean }) {
  return <IcoonDruk {...p} style={st.vak} />;
}

export type Actie = { label: string; icon?: IconName; onPress: () => void; bezig?: boolean; uit?: boolean };

/** The one main action of a page, wide and floating at the bottom (like "New project" in the Claude app). */
export function ZwevendeActie({ label, icon = 'plus', onPress, bezig, uit, onder = 0 }: Actie & { onder?: number }) {
  const { stijl: icoon, speel } = useSpeel(icon === 'plus' ? 'plus' : 'veer');
  const druk = useIndruk(0.97);
  return (
    <View style={[st.zweef, { paddingBottom: Space.md + onder }]} pointerEvents="box-none">
      <LinearGradient colors={['rgba(244,241,234,0)', C.background]} locations={[0, 0.45]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Animated.View style={[st.zweefBinnen, druk.stijl]}>
        <Pressable onPress={() => { knopTik(); speel(); onPress(); }} onPressIn={druk.in} onPressOut={druk.uit} disabled={uit || bezig}
          accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!(uit || bezig), busy: !!bezig }}
          style={[st.actie, uit && { opacity: 0.4 }]}>
          {bezig ? <ActivityIndicator color={C.onPrimary} /> : (
            <>
              <Animated.View style={icoon}><Icon name={icon} size={20} kleur="onPrimary" /></Animated.View>
              <T v="headline" kleur={C.onPrimary}>{label}</T>
            </>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** Height the floating action takes, so the content can scroll out from under it. */
export const ZWEEF_RUIMTE = Space.xl + Size.button + Space.md;

const st = StyleSheet.create({
  plat: { backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator },
  rond: { width: Size.tap, height: Size.tap, borderRadius: Size.tap / 2, overflow: 'hidden' },
  groep: { height: Size.tap, borderRadius: Size.tap / 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.xs, overflow: 'hidden' },
  vak: { width: Size.tap, height: Size.tap, alignItems: 'center', justifyContent: 'center' },
  stip: { position: 'absolute', top: Space.sm, right: Space.sm, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: C.surface, backgroundColor: C.badInk },
  zweef: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: Space.xl, paddingHorizontal: Space.lg },
  zweefBinnen: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center' },
  actie: {
    minHeight: Size.button, borderRadius: Radius.pill, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: Space.sm, paddingHorizontal: Space.xl,
  },
});
