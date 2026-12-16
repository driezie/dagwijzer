// Our own tab bar, like the Claude app: only icons, and a pill behind the active one that slides to the
// tab you tap. Each icon has its own little move when tapped (the house hops, the photo tilts, the speech
// bubble hops, the calendar hops, the gear turns). The names are there for screen readers.
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { C, MaxWidth, Space, stijlen } from '@/constants/theme';

import { Icon, type IconName } from './icon';
import { kiesTik, type Speel, useSpeel } from './tik';

const TABS: Record<string, { titel: string; icon: IconName; vol: IconName; speel: Speel }> = {
  index: { titel: 'Vandaag', icon: 'home', vol: 'homeVol', speel: 'sprong' },
  agenda: { titel: 'Agenda', icon: 'calendar', vol: 'calendarVol', speel: 'sprong' },
  fotos: { titel: "Foto's", icon: 'photo', vol: 'photoVol', speel: 'kantel' },
  berichten: { titel: 'Berichten', icon: 'chat', vol: 'chatVol', speel: 'sprong' },
  meer: { titel: 'Instellingen', icon: 'gear', vol: 'gearVol', speel: 'draai' },
};
const PIL_B = 72;
const PIL_H = 48;

export function TabBalk({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [breedte, setBreedte] = useState(0);
  const vak = breedte / state.routes.length;
  const x = useSharedValue(0);
  const geplaatst = useRef(false);
  useEffect(() => {
    if (!vak) return;
    const doel = state.index * vak + (vak - PIL_B) / 2;
    if (!geplaatst.current) { x.set(doel); geplaatst.current = true; return; }
    x.set(withSpring(doel, { damping: 18, stiffness: 240, mass: 0.8, reduceMotion: ReduceMotion.System }));
  }, [state.index, vak, x]);
  const pil = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={[st.balk, { paddingBottom: Math.max(insets.bottom, Space.md) }]}>
      <View style={st.rij} accessibilityRole="tablist" onLayout={(e) => setBreedte(e.nativeEvent.layout.width)}>
        {vak ? <Animated.View style={[st.pil, pil]} pointerEvents="none" /> : null}
        {state.routes.map((route, i) => {
          const t = TABS[route.name] ?? { titel: route.name, icon: 'info', vol: 'info', speel: 'veer' };
          return (
            <TabKnop key={route.key} titel={t.titel} icon={t.icon} vol={t.vol} speel={t.speel} actief={i === state.index}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (i !== state.index && !e.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })} />
          );
        })}
      </View>
    </View>
  );
}

function TabKnop({ titel, icon, vol, speel, actief, onPress, onLongPress }: {
  titel: string; icon: IconName; vol: IconName; speel: Speel; actief: boolean; onPress: () => void; onLongPress: () => void;
}) {
  const { stijl, speel: doe } = useSpeel(speel);
  return (
    <Pressable onPress={() => { kiesTik(); doe(); onPress(); }} onLongPress={onLongPress}
      accessibilityRole="tab" accessibilityLabel={titel} accessibilityState={{ selected: actief }} style={st.knop}>
      <Animated.View style={stijl}>
        <Icon name={actief ? vol : icon} size={24} kleur={actief ? 'primary' : 'muted'} />
      </Animated.View>
    </Pressable>
  );
}

const st = stijlen(() => ({
  balk: { backgroundColor: C.background, paddingTop: Space.xs, paddingHorizontal: Space.lg },
  rij: { flexDirection: 'row', height: PIL_H + Space.sm, alignItems: 'center', width: '100%', maxWidth: MaxWidth, alignSelf: 'center' },
  pil: {
    position: 'absolute', left: 0, top: Space.xs, width: PIL_B, height: PIL_H, borderRadius: PIL_H / 2,
    backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator,
  },
  knop: { flex: 1, height: PIL_H + Space.sm, alignItems: 'center', justifyContent: 'center' },
}));
