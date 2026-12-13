// Calm motion for things that appear, disappear or change (Reanimated layout animations).
// Short and ease-out, never bouncy; follows the phone's "Reduce motion" setting.
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LayoutAnimationConfig, LinearTransition, ReduceMotion } from 'react-native-reanimated';

const zacht = Easing.out(Easing.cubic);
export const binnen = FadeIn.duration(260).easing(zacht).reduceMotion(ReduceMotion.System);
export const binnenOmhoog = FadeInDown.duration(280).easing(zacht).reduceMotion(ReduceMotion.System);
export const weg = FadeOut.duration(180).reduceMotion(ReduceMotion.System);
export const schuif = LinearTransition.duration(260).easing(zacht).reduceMotion(ReduceMotion.System);

/** Fades in when it appears, out when it goes, and slides when its place changes. Give it a `key` that changes with its content. */
export function Beweeg({ children, style, omhoog }: { children: ReactNode; style?: StyleProp<ViewStyle>; omhoog?: boolean }) {
  return <Animated.View entering={omhoog ? binnenOmhoog : binnen} exiting={weg} layout={schuif} style={style}>{children}</Animated.View>;
}

/** Around a list: no fade-in for what is already there when the screen opens, only for what comes or goes afterwards. */
export function Lijst({ children }: { children: ReactNode }) {
  return <LayoutAnimationConfig skipEntering>{children}</LayoutAnimationConfig>;
}
