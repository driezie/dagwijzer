// Screen scaffolds in the Pootpad style.
//
// HeroScreen: a full-width photo on top that runs under the status bar and fades into the app
// background, with `overlay` (dark text) in that fade. A fixed bar holds the title on the left and
// round buttons on the right. Over the photo the bar is clear with a white title; once the photo has
// scrolled under it, the bar switches instantly to white with a hairline and a dark title. Nothing
// fades while scrolling and the bar never changes height.
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { type ReactNode, useCallback, useState } from 'react';
import {
  type NativeScrollEvent, type NativeSyntheticEvent, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { C, MaxWidth, Size, Space } from '@/constants/theme';

const BAR_RIJ = Size.button;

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
  // White as soon as the light (faded) part of the photo reaches the bar.
  const drempel = Math.max(Space.sm, Math.round(beeld * 0.35) - bar);
  const [vol, setVol] = useState(false);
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
      <ScrollView
        style={s.vul}
        onScroll={opScroll}
        scrollEventThrottle={16}
        refreshControl={vernieuw ? <RefreshControl refreshing={bezig} onRefresh={vernieuw} tintColor={C.onPrimary} progressViewOffset={bar} /> : undefined}
        contentContainerStyle={{ paddingBottom: Space.xxl + Space.lg, minHeight: schermHoogte + beeld - bar }}>
        <View style={{ height: beeld, backgroundColor: C.primary }}>
          {foto ? (
            <Image source={foto} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="center" transition={200} cachePolicy="memory-disk" accessible={false} />
          ) : (
            <LinearGradient colors={[C.primary, '#3E77B3']} style={StyleSheet.absoluteFill} />
          )}
          {/* Dark at the top for the white title, then into the page background at the bottom */}
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={[s.boven, { height: bar + Space.xl }]} pointerEvents="none" />
          <LinearGradient colors={['rgba(244,241,234,0)', C.background]} locations={[0, 0.85]} style={s.onder} pointerEvents="none" />
          {overlay ? <View style={s.overlay} pointerEvents="box-none"><View style={s.binnen}>{overlay}</View></View> : null}
        </View>
        <View style={[s.pagina, { paddingTop: Space.lg }]}>{children}</View>
      </ScrollView>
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
