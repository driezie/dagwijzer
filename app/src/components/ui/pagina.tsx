// Page scaffold in the style of the Claude app, for every page except Vandaag (which has its photo).
// - Tab page: the title on the left of a fixed bar and round buttons on the right, the same bar as
//   Vandaag has (same height, same title style), so every tab starts the same way.
// - Page further in (`terug`): a round back button on the left, the title in the middle and room for a
//   round button on the right, like the settings pages of the Claude app.
// Content scrolls out from under a soft fade at the top, and on tab pages on under the floating glass tab bar.
// Behind it all the still sky (components/ui/glas.tsx).
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { type ReactNode, useRef } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { C, MaxWidth, Size, Space, stijlen } from '@/constants/theme';

import { type Actie, RondeKnop, ZWEEF_RUIMTE, ZwevendeActie } from './balk';
import { Lucht } from './glas';
import { useTabRuimte } from './tabbalk';

const FADE = Space.lg;
/** Same row height as the bar on Vandaag (HeroScreen), so the titles line up between tabs. */
const BAR_RIJ = Size.button;

export function Pagina({ titel, intro, terug, links, rechts, actie, vernieuw, bezig = false, children }: {
  titel: string;
  intro?: string;
  /** A page further in: back button with the title next to it (no tab bar under it). */
  terug?: boolean;
  links?: ReactNode;
  rechts?: ReactNode;
  /** The one main action, floating at the bottom. */
  actie?: Actie;
  vernieuw?: () => void;
  bezig?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  // Pages further in run to the bottom of the screen; tab pages run on under the floating tab bar, which keeps
  // its own safe area: the last line and the main action stay clear of it.
  const tabRuimte = useTabRuimte();
  const onder = terug ? insets.bottom : tabRuimte;
  const balkHoogte = insets.top + Space.sm + BAR_RIJ + Space.sm;
  // The soft fade under the bar shows once anything has scrolled under it (plain scroll event, so it
  // works the same on iOS, Android and the web).
  const fadeZicht = useSharedValue(0);
  const fadeAan = useRef(false);
  function opScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const nu = e.nativeEvent.contentOffset.y > Space.xs;
    if (nu === fadeAan.current) return;
    fadeAan.current = nu;
    fadeZicht.set(withTiming(nu ? 1 : 0, { duration: 180, reduceMotion: ReduceMotion.System }));
  }
  const vervaag = useAnimatedStyle(() => ({ opacity: fadeZicht.value }));

  function gaTerug() {
    if (router.canGoBack()) router.back(); else router.replace('/');
  }

  return (
    <View style={st.vul}>
      {/* The sky stays one colour behind the bar and its fade, so the fade matches it exactly. */}
      <Lucht vlak={balkHoogte + FADE} />
      <View style={[st.balk, { paddingTop: insets.top + Space.sm }]}>
        <View style={st.balkRij}>
          {terug ? (
            <>
              {/* Equal sides keep the title in the exact middle. */}
              <View style={st.kant}><RondeKnop icon="back" label="Terug" speel="terug" onPress={gaTerug} /></View>
              <T v="headline" numberOfLines={1} accessibilityRole="header" style={st.titelMidden} maxFontSizeMultiplier={1.4}>{titel}</T>
              <View style={[st.kant, st.kantRechts]}>{rechts}</View>
            </>
          ) : (
            <>
              {links}
              <T v="title" numberOfLines={1} accessibilityRole="header" style={st.titel} maxFontSizeMultiplier={1.4}>{titel}</T>
              {rechts ? <View style={st.rechts}>{rechts}</View> : null}
            </>
          )}
        </View>
      </View>

      <View style={st.vul}>
        <ScrollView
          style={st.vul}
          onScroll={opScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[st.inhoud, { paddingTop: Space.lg, paddingBottom: (actie ? ZWEEF_RUIMTE : Space.xxl) + onder + Space.lg }]}
          refreshControl={vernieuw ? <RefreshControl refreshing={bezig} onRefresh={vernieuw} tintColor={C.primary} /> : undefined}>
          <View style={st.binnen}>
            {intro ? <T v="subhead" kleur={C.muted}>{intro}</T> : null}
            {children}
          </View>
        </ScrollView>
        <Animated.View style={[st.fadeBoven, vervaag]} pointerEvents="none">
          <LinearGradient colors={[C.luchtBoven, C.luchtBovenNul]} style={StyleSheet.absoluteFill} />
        </Animated.View>
        {actie ? <ZwevendeActie {...actie} onder={onder} /> : (
          <LinearGradient colors={[C.backgroundNul, C.background]} style={[st.fadeOnder, { height: FADE + (terug ? onder : Space.xxl), bottom: 0 }]} pointerEvents="none" />
        )}
      </View>
    </View>
  );
}

const st = stijlen(() => ({
  vul: { flex: 1 },
  balk: { paddingHorizontal: Space.lg, paddingBottom: Space.sm },
  balkRij: { flexDirection: 'row', alignItems: 'center', gap: Space.md, height: BAR_RIJ, width: '100%', maxWidth: MaxWidth, alignSelf: 'center' },
  titel: { flex: 1 },
  titelMidden: { flexShrink: 1, textAlign: 'center' },
  kant: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: Size.tap },
  kantRechts: { justifyContent: 'flex-end', gap: Space.sm },
  rechts: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  inhoud: { paddingHorizontal: Space.lg },
  binnen: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.xl },
  fadeBoven: { position: 'absolute', top: 0, left: 0, right: 0, height: FADE },
  fadeOnder: { position: 'absolute', left: 0, right: 0 },
}));
