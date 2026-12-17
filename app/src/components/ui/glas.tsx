// The glass look, in one place.
// - Lucht: the still sky behind every page (light blue at the top into the page colour, a faint warm glow).
// - Glas: the surface of controls that float over the page (tab bar, round buttons). Real Liquid Glass on
//   iPhones with iOS 26 or later (expo-glass-effect, already in the app since build 8 and in Expo Go);
//   elsewhere frosted white with a light edge, with a real blur on the web.
// - melkglas: cards and grouped lists. Solid (white in light mode), so they look the same everywhere: the
//   page or a photo behind them never shows through (feedback 17 December 2026).
// With "Reduce transparency" on, everything is solid.
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { C, stijlen, useThema } from '@/constants/theme';

/** Real glass can be drawn: iOS 26 or later, built with Xcode 26 (some iOS 26 betas lack the API, which would crash). */
const ECHT_GLAS = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

// "Reduce transparency" on the phone, kept up to date while the app runs.
let minder = false;
const luisteraars = new Set<() => void>();
if (Platform.OS !== 'web') {
  void AccessibilityInfo.isReduceTransparencyEnabled().then((v) => { minder = v; luisteraars.forEach((f) => f()); }).catch(() => {});
  AccessibilityInfo.addEventListener('reduceTransparencyChanged', (v) => { minder = v; luisteraars.forEach((f) => f()); });
}
const abonneer = (f: () => void) => { luisteraars.add(f); return () => { luisteraars.delete(f); }; };
/** True when the phone asks for less transparency: then every glass surface is solid. */
export const useMinderDoorzichtig = () => useSyncExternalStore(abonneer, () => minder, () => minder);

/** The surface of a floating control. Give it its shape (borderRadius, size) through `style`. */
export function Glas({ children, style, interactief, pointerEvents }: {
  children?: ReactNode; style?: StyleProp<ViewStyle>;
  /** Reacts to touch (iOS glass glows under the finger). */
  interactief?: boolean;
  pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
}) {
  const thema = useThema();
  const effen = useMinderDoorzichtig();
  if (ECHT_GLAS && !effen) {
    return (
      <GlassView glassEffectStyle="regular" isInteractive={interactief} colorScheme={thema === 'donker' ? 'dark' : 'light'}
        tintColor={C.glasTint} style={[st.echt, style]} pointerEvents={pointerEvents}>
        {children}
      </GlassView>
    );
  }
  return <View style={[effen ? st.effen : st.nep, style]} pointerEvents={pointerEvents}>{children}</View>;
}

/** Cards and grouped lists: a solid background with a soft edge. */
export function useMelkglas(): ViewStyle {
  const effen = useMinderDoorzichtig();
  return effen ? st.effen : st.melk;
}

/**
 * The still sky behind a page. `vlak` is how far from the top the colour stays the same, so a bar on top of
 * it (and the fade under that bar) can use luchtBoven and match exactly.
 */
export function Lucht({ vlak = 0 }: { vlak?: number }) {
  const { height } = useWindowDimensions();
  const effen = useMinderDoorzichtig();
  if (effen) return <View style={[StyleSheet.absoluteFill, { backgroundColor: C.background }]} pointerEvents="none" />;
  const tot = Math.min(0.95, vlak / height + 0.4);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.background }]} pointerEvents="none">
      <LinearGradient colors={[C.luchtBoven, C.luchtBoven, C.background]} locations={[0, Math.min(vlak / height, tot - 0.05), tot]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[C.gloed, C.gloedNul]} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.42 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const rand = (): ViewStyle => ({ borderWidth: StyleSheet.hairlineWidth, borderColor: C.glasRand });

const st = stijlen(() => ({
  echt: { overflow: 'hidden' },
  nep: {
    ...rand(),
    backgroundColor: C.glasVlak,
    overflow: 'hidden',
    boxShadow: `inset 0 1px 0 ${C.glasLicht}`,  // a light catch along the top edge, no shadow (flat design)
    // A real blur where the browser can do it, so the web preview looks like the phone.
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(20px) saturate(160%)' } as ViewStyle) : null),
  },
  melk: {
    ...rand(),
    backgroundColor: C.melkglas,
  },
  effen: { backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator },
}));
