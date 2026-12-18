// Our own tab bar: a floating capsule of glass at the bottom, with the page scrolling on under it. Only
// icons, and a lens behind the active one that glides to the tab you tap and stretches a little on the way
// (like the tabs of Liquid Glass UI). Each icon has its own little move when tapped (the house hops, the photo
// tilts, the speech bubble hops, the calendar hops, the gear turns). The names are there for screen readers.
// The bar tells the tabs how tall it is (BottomTabBarHeightCallbackContext), so a page can keep its last
// line and its floating action clear of it (see useTabRuimte).
// A small hourglass on Berichten shows that oma still has to answer the message on the frame.
import { BottomTabBarHeightCallbackContext, BottomTabBarHeightContext, type BottomTabBarProps } from 'expo-router/tabs';
import { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeOut, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';

import { C, Space, stijlen } from '@/constants/theme';
import { useHub } from '@/lib/api';
import { wachtOpAntwoord } from '@/lib/bericht';
import type { Status } from '@/lib/types';

import { Glas } from './glas';
import { Icon, type IconName } from './icon';
import { kiesTik, type Speel, useSpeel } from './tik';

const TABS: Record<string, { titel: string; icon: IconName; vol: IconName; speel: Speel }> = {
  index: { titel: 'Vandaag', icon: 'home', vol: 'homeVol', speel: 'sprong' },
  agenda: { titel: 'Agenda', icon: 'calendar', vol: 'calendarVol', speel: 'sprong' },
  fotos: { titel: "Foto's", icon: 'photo', vol: 'photoVol', speel: 'kantel' },
  berichten: { titel: 'Berichten', icon: 'chat', vol: 'chatVol', speel: 'sprong' },
  meer: { titel: 'Instellingen', icon: 'gear', vol: 'gearVol', speel: 'draai' },
};
const HOOGTE = 64;
const LENS_B = 64;
const LENS_H = 48;
const BINNEN = Space.xs;
/** The widest the capsule gets: on a tablet or the web it stays a compact bar in the middle. */
const MAX = 400;

/** Room a tab page keeps at the bottom for the floating bar (0 on pages without the tab bar). */
export function useTabRuimte() {
  return useContext(BottomTabBarHeightContext) ?? 0;
}

export function TabBalk({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const meldHoogte = useContext(BottomTabBarHeightCallbackContext);
  const [breedte, setBreedte] = useState(0);
  const vak = breedte / state.routes.length;
  const x = useSharedValue(0);
  const rek = useSharedValue(1);
  const geplaatst = useRef(false);
  useEffect(() => {
    if (!vak) return;
    const doel = state.index * vak + (vak - LENS_B) / 2;
    if (!geplaatst.current) { x.set(doel); geplaatst.current = true; return; }
    const rm = ReduceMotion.System;
    x.set(withSpring(doel, { damping: 18, stiffness: 220, mass: 0.8, reduceMotion: rm }));
    // The lens stretches as it leaves and settles round again when it lands.
    rek.set(withSequence(withTiming(1.28, { duration: 140, easing: Easing.out(Easing.quad), reduceMotion: rm }), withSpring(1, { damping: 12, stiffness: 200, reduceMotion: rm })));
  }, [state.index, vak, x, rek]);
  const lens = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scaleX: rek.value }] }));
  // A small hourglass on Berichten while oma still has to answer the message on the frame (feedback 17 December
  // 2026). The status comes in again when the live stream says it changed, and once a minute.
  const { data: status } = useHub<Status>('/api/beheer/status', 60000);
  const wacht = wachtOpAntwoord(status);

  return (
    <View style={[st.balk, { paddingBottom: Math.max(insets.bottom - Space.xs, Space.md) }]} pointerEvents="box-none"
      onLayout={(e) => meldHoogte?.(e.nativeEvent.layout.height)}>
      <Glas interactief style={st.capsule}>
        <View style={st.rij} accessibilityRole="tablist" onLayout={(e) => setBreedte(e.nativeEvent.layout.width)}>
          {vak ? <Animated.View style={[st.lens, lens]} pointerEvents="none" /> : null}
          {state.routes.map((route, i) => {
            const t = TABS[route.name] ?? { titel: route.name, icon: 'info', vol: 'info', speel: 'veer' };
            return (
              <TabKnop key={route.key} titel={t.titel} icon={t.icon} vol={t.vol} speel={t.speel} actief={i === state.index}
                wacht={route.name === 'berichten' && wacht}
                onPress={() => {
                  const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (i !== state.index && !e.defaultPrevented) navigateToTab(route.key);
                }}
                onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })} />
            );
          })}
        </View>
      </Glas>
    </View>
  );
}

function TabKnop({ titel, icon, vol, speel, actief, wacht, onPress, onLongPress }: {
  titel: string; icon: IconName; vol: IconName; speel: Speel; actief: boolean; wacht?: boolean; onPress: () => void; onLongPress: () => void;
}) {
  const { stijl, speel: doe } = useSpeel(speel);
  return (
    <Pressable onPress={() => { kiesTik(); doe(); onPress(); }} onLongPress={onLongPress}
      accessibilityRole="tab" accessibilityLabel={wacht ? `${titel}, wacht op antwoord van oma` : titel} accessibilityState={{ selected: actief }} style={st.knop}>
      <Animated.View style={stijl}>
        <Icon name={actief ? vol : icon} size={24} kleur={actief ? 'primary' : 'muted'} />
        {wacht ? <Wachtteken /> : null}
      </Animated.View>
    </Pressable>
  );
}

// The hourglass on Berichten: one small round that fades in and out (it never grows or shrinks: feedback
// 17 December 2026) and turns over now and then, like a real hourglass (still with "Reduce motion" on).
const IN = FadeIn.duration(220).reduceMotion(ReduceMotion.System);
const UIT = FadeOut.duration(160).reduceMotion(ReduceMotion.System);
function Wachtteken() {
  const draai = useSharedValue(0);
  useEffect(() => {
    draai.set(withRepeat(withSequence(
      withDelay(2400, withTiming(180, { duration: 600, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System })),
      withTiming(0, { duration: 0 }),
    ), -1));
  }, [draai]);
  const stijl = useAnimatedStyle(() => ({ transform: [{ rotate: `${draai.value}deg` }] }));
  return (
    <Animated.View entering={IN} exiting={UIT} style={st.wacht} pointerEvents="none">
      <Animated.View style={stijl}><Icon name="pending" size={10} kleur="onPrimary" /></Animated.View>
    </Animated.View>
  );
}

const st = stijlen(() => ({
  // Floats over the page: the page runs on under it, the bar itself takes no room.
  balk: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: Space.sm, paddingHorizontal: Space.xl, alignItems: 'center' },
  capsule: { width: '100%', maxWidth: MAX, height: HOOGTE, borderRadius: HOOGTE / 2, paddingHorizontal: BINNEN },
  rij: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  lens: {
    position: 'absolute', left: 0, top: (HOOGTE - LENS_H) / 2, width: LENS_B, height: LENS_H, borderRadius: LENS_H / 2,
    backgroundColor: C.lens,
  },
  knop: { flex: 1, height: HOOGTE, alignItems: 'center', justifyContent: 'center' },
  // The hourglass: one small navy round on the top right of the icon, no ring (feedback 17 December 2026).
  wacht: {
    position: 'absolute', top: -4, right: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: C.primary,
    alignItems: 'center', justifyContent: 'center',
  },
}));
