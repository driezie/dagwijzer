// Page scaffold in the style of the Claude app, for every page except Vandaag (which has its photo).
// - Tab page: round buttons in a bar at the top, a large title under it that scrolls with the page; once
//   it has scrolled away, a small title fades into the middle of the bar.
// - Page further in (`terug`): a round back button with the title right next to it.
// Content scrolls out from under a soft fade at the top, and from under the floating main action.
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { type ReactNode, useRef } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { C, MaxWidth, Size, Space, Type } from '@/constants/theme';

import { type Actie, RondeKnop, ZWEEF_RUIMTE, ZwevendeActie } from './balk';

const FADE = Space.lg;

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
  // Pages further in run to the bottom of the screen; tab pages end at the tab bar, which keeps its own safe area.
  const onder = terug ? insets.bottom : 0;
  // Two switches driven by the plain scroll event (works the same on iOS, Android and the web): the small
  // title once the large one is under the bar, and the fade once anything is under it.
  const titelZicht = useSharedValue(0);
  const fadeZicht = useSharedValue(0);
  const stand = useRef({ titel: false, fade: false });
  const zacht = { duration: 180, reduceMotion: ReduceMotion.System };
  function opScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    const titel = y > Type.largeTitle.lineHeight;
    const fade = y > Space.xs;
    if (titel !== stand.current.titel) { stand.current.titel = titel; titelZicht.set(withTiming(titel ? 1 : 0, zacht)); }
    if (fade !== stand.current.fade) { stand.current.fade = fade; fadeZicht.set(withTiming(fade ? 1 : 0, zacht)); }
  }
  const klein = useAnimatedStyle(() => ({ opacity: titelZicht.value }));
  const vervaag = useAnimatedStyle(() => ({ opacity: fadeZicht.value }));

  function gaTerug() {
    if (router.canGoBack()) router.back(); else router.replace('/');
  }

  return (
    <View style={st.vul}>
      <View style={[st.balk, { paddingTop: insets.top + Space.sm }]}>
        <View style={st.balkRij}>
          {!terug ? (
            <Animated.View style={[st.midden, klein]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <T v="headline" numberOfLines={1}>{titel}</T>
            </Animated.View>
          ) : null}
          {terug ? <RondeKnop icon="back" label="Terug" speel="terug" onPress={gaTerug} /> : links}
          {terug ? (
            <T v="title3" numberOfLines={1} accessibilityRole="header" style={st.titelNaast} maxFontSizeMultiplier={1.4}>{titel}</T>
          ) : <View style={st.vul} />}
          {rechts ? <View style={st.rechts}>{rechts}</View> : null}
        </View>
      </View>

      <View style={st.vul}>
        <ScrollView
          style={st.vul}
          onScroll={opScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[st.inhoud, { paddingTop: terug ? Space.lg : Space.sm, paddingBottom: (actie ? ZWEEF_RUIMTE : Space.xxl) + onder + Space.lg }]}
          refreshControl={vernieuw ? <RefreshControl refreshing={bezig} onRefresh={vernieuw} tintColor={C.primary} /> : undefined}>
          <View style={st.binnen}>
            {!terug ? (
              <View style={st.kop}>
                <T v="largeTitle" accessibilityRole="header">{titel}</T>
                {intro ? <T v="subhead" kleur={C.muted}>{intro}</T> : null}
              </View>
            ) : intro ? <T v="subhead" kleur={C.muted}>{intro}</T> : null}
            {children}
          </View>
        </ScrollView>
        <Animated.View style={[st.fadeBoven, vervaag]} pointerEvents="none">
          <LinearGradient colors={[C.background, 'rgba(244,241,234,0)']} style={StyleSheet.absoluteFill} />
        </Animated.View>
        {actie ? <ZwevendeActie {...actie} onder={onder} /> : (
          <LinearGradient colors={['rgba(244,241,234,0)', C.background]} style={[st.fadeOnder, { height: FADE + onder, bottom: 0 }]} pointerEvents="none" />
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  vul: { flex: 1, backgroundColor: C.background },
  balk: { paddingHorizontal: Space.lg, paddingBottom: Space.sm, backgroundColor: C.background },
  balkRij: { flexDirection: 'row', alignItems: 'center', gap: Space.md, height: Size.tap, width: '100%', maxWidth: MaxWidth, alignSelf: 'center' },
  midden: { position: 'absolute', left: Size.tap * 2 + Space.md, right: Size.tap * 2 + Space.md, alignItems: 'center' },
  titelNaast: { flex: 1 },
  rechts: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  inhoud: { paddingHorizontal: Space.lg },
  binnen: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.xl },
  kop: { gap: Space.xs },
  fadeBoven: { position: 'absolute', top: 0, left: 0, right: 0, height: FADE },
  fadeOnder: { position: 'absolute', left: 0, right: 0 },
});
