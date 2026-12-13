// Screen scaffolds in the Pootpad style.
//
// HeroScreen: a full-width photo on top that runs under the status bar and fades into the app
// background, with `overlay` (dark text) in that fade. The photo sits behind the page: scrolling down it
// moves up at half speed while the page slides over it (parallax), and pulling down stretches it. With
// Reduce Motion on, the photo simply scrolls along. A fixed bar holds the title on the left and round
// buttons on the right. Over the photo the bar is clear with a white title; once the photo has scrolled
// under it, the bar switches instantly to white with a hairline and a dark title. The bar never changes
// height.
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { type ReactNode, useCallback, useState } from 'react';
import {
  type NativeScrollEvent, type NativeSyntheticEvent, RefreshControl, StyleSheet, useWindowDimensions, View,
} from 'react-native';
import Animated, { useAnimatedRef, useAnimatedStyle, useReducedMotion, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { C, MaxWidth, Size, Space } from '@/constants/theme';

const BAR_RIJ = Size.button;
/** How fast the photo moves up compared with the page: 0 is fixed, 1 scrolls along. */
const PARALLAX = 0.5;

export function HeroScreen({ titel, foto, hoogte = 300, overlay, rechts, vernieuw, bezig = false, children }: {
  titel: string;
  /** The picture on top; without one a calm gradient in the app colours. */
  foto?: ImageSource | null;
  hoogte?: number;
  overlay?: ReactNode;
  rechts?: ReactNode;
  vernieuw?: () => void;
  bezig?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height: schermHoogte } = useWindowDimensions();
  const boven = insets.top;
  const bar = boven + Space.sm + BAR_RIJ + Space.sm;
  const beeld = hoogte + boven;
  // White only once the faded part of the photo (about two thirds down) reaches the bar, so the photo
  // stays in view a while; still before oma's name scrolls under it.
  const drempel = Math.max(Space.sm, Math.round(beeld * 0.65) - bar);
  const [vol, setVol] = useState(false);
  const rustig = useReducedMotion();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const y = useScrollOffset(ref);
  const fotoStijl = useAnimatedStyle(() => {
    const v = y.value;
    if (v < 0) {
      // Pulled down: grow from the top edge so the photo keeps filling the gap.
      return rustig
        ? { transform: [{ translateY: -v }, { scale: 1 }] }
        : { transform: [{ translateY: -v / 2 }, { scale: 1 + -v / beeld }] };
    }
    return { transform: [{ translateY: -v * (rustig ? 1 : PARALLAX) }, { scale: 1 }] };
  });
  const opScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nu = e.nativeEvent.contentOffset.y >= drempel;
    if (nu !== vol) setVol(nu);
  };
  // Light status bar over the photo, dark once the bar is white; dark again when leaving.
  useFocusEffect(useCallback(() => {
    setStatusBarStyle(vol ? 'dark' : 'light');
    return () => setStatusBarStyle('dark');
  }, [vol]));

  return (
    <View style={s.vul}>
      {/* The photo, behind the page */}
      <Animated.View style={[s.foto, { height: beeld }, fotoStijl]} pointerEvents="none">
        {foto ? (
          <Image source={foto} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="center" transition={200} cachePolicy="memory-disk" accessible={false} />
        ) : (
          <LinearGradient colors={[C.primary, '#3E77B3']} style={StyleSheet.absoluteFill} />
        )}
      </Animated.View>
      {/* Dark under the bar for the white title; stays put while the photo moves */}
      <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={[s.boven, { height: bar + Space.xl }]} pointerEvents="none" />

      <Animated.ScrollView
        ref={ref}
        style={s.vul}
        onScroll={opScroll}
        scrollEventThrottle={16}
        refreshControl={vernieuw ? <RefreshControl refreshing={bezig} onRefresh={vernieuw} tintColor={C.onPrimary} progressViewOffset={bar} /> : undefined}
        contentContainerStyle={{ flexGrow: 1, minHeight: schermHoogte + beeld - bar }}>
        {/* A clear window onto the photo, fading into the page at the bottom, with the overlay in the fade */}
        <View style={{ height: beeld }}>
          <LinearGradient colors={['rgba(244,241,234,0)', C.background]} locations={[0, 0.85]} style={s.onder} pointerEvents="none" />
          {overlay ? <View style={s.overlay} pointerEvents="box-none"><View style={s.binnen}>{overlay}</View></View> : null}
        </View>
        <View style={s.vlak}>
          <View style={[s.pagina, { paddingTop: Space.lg, paddingBottom: Space.xxl + Space.lg }]}>{children}</View>
        </View>
      </Animated.ScrollView>
      <LinearGradient colors={['rgba(244,241,234,0)', C.background]} style={s.fadeOnder} pointerEvents="none" />

      <View style={[s.bar, { height: bar }, vol && s.barVol]} pointerEvents="box-none">
        <View style={[s.barRij, { marginTop: boven + Space.sm }]} pointerEvents="box-none">
          <View style={s.vul} pointerEvents="none">
            <T v="title" kleur={vol ? C.ink : C.onPrimary} accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.4}>{titel}</T>
          </View>
          {rechts ? <View style={s.barKnoppen}>{rechts}</View> : null}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  vul: { flex: 1 },
  pagina: { paddingHorizontal: Space.lg, gap: Space.xl, width: '100%', maxWidth: MaxWidth, alignSelf: 'center' },
  foto: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: C.primary },
  vlak: { flexGrow: 1, backgroundColor: C.background },
  boven: { position: 'absolute', top: 0, left: 0, right: 0 },
  onder: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: Space.lg, paddingBottom: Space.lg },
  binnen: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.xs },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: Space.lg },
  barVol: { backgroundColor: C.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.separator },
  barRij: { flexDirection: 'row', alignItems: 'center', gap: Space.md, height: BAR_RIJ, width: '100%', maxWidth: MaxWidth, alignSelf: 'center' },
  barKnoppen: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  fadeOnder: { position: 'absolute', left: 0, right: 0, bottom: 0, height: Space.lg },
});
