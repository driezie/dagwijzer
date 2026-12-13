// Small, playful feedback when an icon is tapped: every icon has its own little move (the bell rings, the
// gear turns, the house hops). Short, springy and never in the way; with "Reduce motion" on it stays still.
import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { Platform } from 'react-native';
import {
  Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';

export type Speel = 'veer' | 'sprong' | 'wiebel' | 'draai' | 'rond' | 'kantel' | 'terug' | 'plus';

const rm = ReduceMotion.System;
const veer = { damping: 9, stiffness: 320, mass: 0.6, reduceMotion: rm };
const kort = (duration: number) => ({ duration, easing: Easing.out(Easing.quad), reduceMotion: rm });

/** Light tick for choosing (tabs, menu items). */
export const kiesTik = () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {}); };
/** A bit firmer, for buttons and opening a menu. */
export const knopTik = () => { if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };

/** Animated style for an icon plus `speel()` to play its move. */
export function useSpeel(soort: Speel = 'veer') {
  const schaal = useSharedValue(1);
  const draai = useSharedValue(0);
  const y = useSharedValue(0);
  const x = useSharedValue(0);
  const stijl = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${draai.value}deg` }, { scale: schaal.value }],
  }));

  const speel = useCallback(() => {
    switch (soort) {
      case 'sprong': // hop up and land
        y.set(withSequence(withTiming(-7, kort(110)), withSpring(0, veer)));
        schaal.set(withSequence(withTiming(1.08, kort(110)), withSpring(1, veer)));
        break;
      case 'wiebel': // a bell that rings
        draai.set(withSequence(withTiming(16, kort(70)), withTiming(-14, kort(90)), withTiming(9, kort(80)), withTiming(-5, kort(70)), withSpring(0, veer)));
        break;
      case 'draai': // a gear turning one tooth further
        draai.set(withSpring(Math.round(draai.get() / 90) * 90 + 90, { damping: 12, stiffness: 170, reduceMotion: rm }));
        break;
      case 'rond': // a clock going round once
        draai.set(withSequence(withTiming(0, { duration: 0 }), withTiming(360, { duration: 560, easing: Easing.out(Easing.cubic), reduceMotion: rm })));
        break;
      case 'kantel': // a photo tilting and settling
        draai.set(withSequence(withTiming(-12, kort(100)), withSpring(0, { damping: 6, stiffness: 260, reduceMotion: rm })));
        schaal.set(withSequence(withTiming(1.1, kort(100)), withSpring(1, veer)));
        break;
      case 'terug': // a nudge in the direction it goes
        x.set(withSequence(withTiming(-5, kort(90)), withSpring(0, veer)));
        break;
      case 'plus': // the plus turns a quarter
        draai.set(withSequence(withTiming(0, { duration: 0 }), withSpring(90, { damping: 11, stiffness: 200, reduceMotion: rm }), withTiming(0, { duration: 0 })));
        schaal.set(withSequence(withTiming(0.8, kort(80)), withSpring(1, veer)));
        break;
      default: // press in and spring back
        schaal.set(withSequence(withTiming(0.78, kort(80)), withSpring(1, veer)));
    }
  }, [soort, schaal, draai, y, x]);

  return { stijl, speel };
}

/** Whole control pressing in a little while the finger is on it. */
export function useIndruk(diep = 0.92) {
  const schaal = useSharedValue(1);
  const stijl = useAnimatedStyle(() => ({ transform: [{ scale: schaal.value }] }));
  const in_ = useCallback(() => { schaal.set(withTiming(diep, kort(90))); }, [schaal, diep]);
  const uit = useCallback(() => { schaal.set(withSpring(1, veer)); }, [schaal]);
  return { stijl, in: in_, uit };
}
