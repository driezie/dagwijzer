// The photos on top of Vandaag, one after the other, like the photo frame itself: every few seconds the next
// photo slowly fades in over the one before, which drifts in a little meanwhile (a very gentle zoom).
// - The new photo only starts to fade in once it has loaded, so there is never an empty moment in between.
// - It only changes while Vandaag is in front and the app is open (no work in the background).
// - With "Reduce motion" on it does not change by itself and does not zoom: the newest photo stays
//   (moving content that starts by itself must be able to stop, WCAG 2.2.2).
import { Image, type ImageSource } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

/** How long each photo stays, in ms. */
const STAAN = 7000;
/** How long the fade to the next photo takes, in ms. */
const OVERVLOEI = 1400;
/** How far a photo drifts in while it is shown. */
const ZOOM = 1.06;

type Bron = ImageSource & { uri: string };

export function WisselFoto({ bronnen }: { bronnen: Bron[] }) {
  const rustig = useReducedMotion();
  const inBeeld = useIsFocused();
  const [open, setOpen] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setOpen(s === 'active'));
    return () => sub.remove();
  }, []);

  // Which photo is on top, and the one under it that it fades in over.
  const [stand, setStand] = useState<{ nu: number; vorige: number | null }>({ nu: 0, vorige: null });
  const aantal = bronnen.length;
  const wissel = aantal > 1 && inBeeld && open && !rustig;
  useEffect(() => {
    if (!wissel) return;
    const t = setInterval(() => setStand((s) => ({ nu: (s.nu + 1) % aantal, vorige: s.nu % aantal })), STAAN);
    return () => clearInterval(t);
  }, [wissel, aantal]);

  if (!aantal) return null;
  const nu = stand.nu % aantal;
  const vorige = stand.vorige !== null && stand.vorige % aantal !== nu ? stand.vorige % aantal : null;
  // Keyed by address: the photo that was on top stays the same element when it becomes the one under, so it
  // never loads again or jumps.
  const lagen = [...(vorige !== null ? [vorige] : []), nu];
  return (
    <>
      {lagen.map((n) => (
        <Laag key={bronnen[n].uri} bron={bronnen[n]} eerste={stand.vorige === null} rustig={rustig} />
      ))}
      {/* The next photo, loaded ahead out of sight so it is ready when its turn comes */}
      {wissel ? <Image source={bronnen[(nu + 1) % aantal]} style={st.vooruit} cachePolicy="memory-disk" accessible={false} /> : null}
    </>
  );
}

function Laag({ bron, eerste, rustig }: { bron: Bron; eerste: boolean; rustig: boolean }) {
  const zicht = useSharedValue(0);
  const schaal = useSharedValue(1);
  const stijl = useAnimatedStyle(() => ({ opacity: zicht.value, transform: [{ scale: schaal.value }] }));
  function geladen() {
    zicht.set(withTiming(1, { duration: eerste || rustig ? 200 : OVERVLOEI, easing: Easing.inOut(Easing.quad) }));
    if (!rustig) schaal.set(withTiming(ZOOM, { duration: STAAN + OVERVLOEI * 2, easing: Easing.linear }));
  }
  return (
    <Animated.View style={[StyleSheet.absoluteFill, stijl]} pointerEvents="none">
      <Image source={bron} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="center" cachePolicy="memory-disk"
        accessible={false} onLoad={geladen} />
    </Animated.View>
  );
}

const st = StyleSheet.create({
  vooruit: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
