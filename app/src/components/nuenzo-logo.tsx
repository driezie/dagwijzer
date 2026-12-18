// The NuenZo mark for dark backgrounds and photos: yellow rays around a white clock (site/img/nuenzo-symbool.svg).
// Built from plain views (this build has no SVG renderer), so it stays sharp at any size. On first show the rays turn
// into place once, like the hover on the website. Then the clock turns once the way it does when the screen starts
// (kiosk/src/.../Laadklok.java): the minute hand sweeps round in 2.4 s, easing in and out, and the hour hand moves
// along one hour, from one hour back, so the clock always ends as the logo. Nothing moves with Reduce Motion.
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming,
} from 'react-native-reanimated';

import { T } from '@/components/ui';

const GEEL = '#F5C451', WIT = '#FFFFFF';
// The SVG's drawing box: viewBox -30 -30 560 560, centre at 250,250
const VAK = 560, MIDDEN = 280;
const STRALEN = [-90, -45, 0, 45, 135, 180, -135];  // degrees from 3 o'clock; none straight down
const ERIN_MS = 900, RONDE_MS = 2400;  // the rays come in; then one sweep of the minute hand

/** A round-capped line from a to b (in SVG units), as one rotated view. */
function Lijn({ ax, ay, bx, by, dik, kleur, s }: { ax: number; ay: number; bx: number; by: number; dik: number; kleur: string; s: number }) {
  const lengte = Math.hypot(bx - ax, by - ay), hoek = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  const w = (lengte + dik) * s, h = dik * s;
  return (
    <View style={{
      position: 'absolute', width: w, height: h, borderRadius: h / 2, backgroundColor: kleur,
      left: ((ax + bx) / 2 + 30) * s - w / 2, top: ((ay + by) / 2 + 30) * s - h / 2, transform: [{ rotate: `${hoek}deg` }],
    }} />
  );
}

export function NuenZoLogo({ maat, naam = true }: { maat: number; naam?: boolean }) {
  const stil = useReducedMotion();
  const in_ = useSharedValue(stil ? 1 : 0);
  const minuut = useSharedValue(0), uur = useSharedValue(stil ? 0 : -1 / 12);
  useEffect(() => {
    if (stil) return;
    in_.set(withTiming(1, { duration: ERIN_MS, easing: Easing.out(Easing.cubic) }));
    const draai = { duration: RONDE_MS, easing: Easing.inOut(Easing.sin) };
    minuut.set(withDelay(ERIN_MS, withTiming(1, draai)));
    uur.set(withDelay(ERIN_MS, withTiming(0, draai)));  // the last hour, ending as in the logo
    return () => { cancelAnimation(minuut); cancelAnimation(uur); };
  }, [stil, in_, minuut, uur]);
  const stralen = useAnimatedStyle(() => ({ opacity: in_.get(), transform: [{ rotate: `${(1 - in_.get()) * -40}deg` }, { scale: 0.9 + 0.1 * in_.get() }] }));
  const klok = useAnimatedStyle(() => ({ opacity: Math.min(1, in_.get() * 2) }));
  const minuutStand = useAnimatedStyle(() => ({ transform: [{ rotate: `${minuut.get() * 360}deg` }] }));
  const uurStand = useAnimatedStyle(() => ({ transform: [{ rotate: `${uur.get() * 360}deg` }] }));
  const vol = { position: 'absolute', width: maat, height: maat } as const;

  const s = maat / VAK, r = 111 * s, rand = 18 * s;
  return (
    <View style={{ alignItems: 'center' }} accessible accessibilityRole="image" accessibilityLabel="NuenZo">
      <View style={{ width: maat, height: maat }}>
        <Animated.View style={[{ position: 'absolute', width: maat, height: maat }, stralen]}>
          {STRALEN.map((g) => {
            const a = (g * Math.PI) / 180;
            return <Lijn key={g} ax={250 + Math.cos(a) * 164} ay={250 + Math.sin(a) * 164} bx={250 + Math.cos(a) * 226} by={250 + Math.sin(a) * 226} dik={28} kleur={GEEL} s={s} />;
          })}
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', width: maat, height: maat }, klok]}>
          <View style={{ position: 'absolute', left: MIDDEN * s - r - rand / 2, top: MIDDEN * s - r - rand / 2, width: 2 * r + rand, height: 2 * r + rand, borderRadius: r + rand / 2, borderWidth: rand, borderColor: WIT }} />
          {/* Each hand in a layer the size of the logo, so it turns round the centre of the clock */}
          <Animated.View style={[vol, uurStand]}><Lijn ax={250} ay={250} bx={291.6} by={274} dik={15} kleur={WIT} s={s} /></Animated.View>
          <Animated.View style={[vol, minuutStand]}><Lijn ax={250} ay={250} bx={250} by={188} dik={15} kleur={WIT} s={s} /></Animated.View>
        </Animated.View>
      </View>
      {naam ? <T v="largeTitle" kleur={WIT} style={{ fontSize: maat * 0.2, lineHeight: maat * 0.24, letterSpacing: -0.5, marginTop: -maat * 0.04 }}>NuenZo</T> : null}
    </View>
  );
}
