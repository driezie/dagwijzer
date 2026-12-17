// The preview of one photo the way a screen shows it: the photo frame (16:10, the whole photo on black, with the
// clock and the name over it like the slideshow in wit.html) or oma's round photo. Pinch to zoom, drag to move,
// tap a spot to put it in the middle; the buttons under it (app/uitsnede.tsx) do the same for one finger or none.
import { Image } from 'expo-image';
import { type Ref, useEffect, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { T } from '@/components/ui';
import { Radius, Space, stijlen } from '@/constants/theme';
import { type Bron, type Deel, deelIn, grenzen, klem, SCHERM, type Vorm } from '@/lib/uitsnede';

const BEWEEG = { duration: 220, reduceMotion: ReduceMotion.System };
/** One step of the zoom buttons. */
export const ZOOMSTAP = 1.25;

/** What the buttons under the preview can do with it. */
export type KaderGreep = {
  heleFoto: () => void;
  vullen: () => void;
  zoom: (factor: number) => void;
  /** The part to keep now, in the photo's pixels; null for the whole photo. */
  deel: () => Deel | null;
};

/** The size of the window in the preview: the photo frame is 16:10, oma's photo square (shown round). */
export const kaderHoogte = (vorm: Vorm, breed: number) => (vorm === 'rond' ? breed : Math.round((breed * SCHERM.hoog) / SCHERM.breed));

export function UitsnedeKader({ bron, vorm, breed, klok, opZoom, label, ref }: {
  bron: Bron; vorm: Vorm; breed: number;
  /** The slideshow's clock and "Van ..." over the photo (only for photos in the slideshow). */
  klok?: { tijd: string; dag: string; van: string };
  /** Called after every change with the zoom now, for the buttons and the warning. */
  opZoom: (schaal: number) => void;
  label: string;
  ref?: Ref<KaderGreep>;
}) {
  const kw = breed;
  const kh = kaderHoogte(vorm, breed);
  const bw = bron.width, bh = bron.height;
  const g = grenzen(vorm, kw, kh, bw, bh);

  const schaal = useSharedValue(g.min);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  // The sizes for the gestures on the UI thread, always the ones of this photo and this window.
  const maat = useSharedValue({ kw, kh, bw, bh, min: g.min, max: g.max });
  // A new photo or another size: start again with the whole photo in view.
  useEffect(() => {
    maat.set({ kw, kh, bw, bh, min: g.min, max: g.max });
    schaal.set(g.min); tx.set(0); ty.set(0);
    opZoom(g.min);
  }, [bron.uri, kw, kh, bw, bh, g.min, g.max, maat, schaal, tx, ty, opZoom]);

  function naar(s: number, x: number, y: number) {
    const nieuw = Math.min(g.max, Math.max(g.min, s));
    schaal.set(withTiming(nieuw, BEWEEG));
    tx.set(withTiming(klem(x, nieuw, kw, bw), BEWEEG));
    ty.set(withTiming(klem(y, nieuw, kh, bh), BEWEEG));
    opZoom(nieuw);
  }
  function zoom(factor: number) {
    const nu = schaal.get();
    const nieuw = Math.min(g.max, Math.max(g.min, nu * factor));
    naar(nieuw, tx.get() * (nieuw / nu), ty.get() * (nieuw / nu));
  }

  useImperativeHandle(ref, () => ({
    heleFoto: () => naar(g.past, 0, 0),
    vullen: () => { const k = g.vult / schaal.get(); naar(g.vult, tx.get() * k, ty.get() * k); },
    zoom,
    deel: () => deelIn(kw, kh, bw, bh, schaal.get(), tx.get(), ty.get()),
  }));

  const sleep = usePanGesture({
    averageTouches: true,
    onUpdate: (e) => {
      'worklet';
      const m = maat.get(), s = schaal.get();
      tx.set(klem(tx.get() + e.changeX, s, m.kw, m.bw));
      ty.set(klem(ty.get() + e.changeY, s, m.kh, m.bh));
    },
    onFinalize: () => { 'worklet'; scheduleOnRN(opZoom, schaal.get()); },
  });
  const knijp = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      const m = maat.get(), oud = schaal.get();
      const nieuw = Math.min(m.max, Math.max(m.min, oud * e.scaleChange));
      const k = nieuw / oud;
      // Zoom around the point between the fingers: that spot of the photo stays under them.
      const fx = e.focalX - m.kw / 2, fy = e.focalY - m.kh / 2;
      schaal.set(nieuw);
      tx.set(klem(fx - (fx - tx.get()) * k, nieuw, m.kw, m.bw));
      ty.set(klem(fy - (fy - ty.get()) * k, nieuw, m.kh, m.bh));
    },
    onFinalize: () => { 'worklet'; scheduleOnRN(opZoom, schaal.get()); },
  });
  // Tap a spot: it moves to the middle, as far as the edges allow. Moving without dragging (WCAG 2.5.7).
  const tik = useTapGesture({
    onActivate: (e) => {
      'worklet';
      const m = maat.get(), s = schaal.get();
      tx.set(withTiming(klem(tx.get() + m.kw / 2 - e.x, s, m.kw, m.bw), BEWEEG));
      ty.set(withTiming(klem(ty.get() + m.kh / 2 - e.y, s, m.kh, m.bh), BEWEEG));
    },
  });
  const gebaren = useSimultaneousGestures(sleep, knijp, tik);

  // The photo is laid out at its smallest size and grows with a transform, around its middle.
  const basisB = bw * g.min, basisH = bh * g.min;
  const beeldStijl = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: schaal.get() / maat.get().min }],
  }));

  // The slideshow's boxes at the size they have on the 1280 px screen, where 1 vmin is 8 px.
  const vmin = (kw / SCHERM.breed) * 8;
  const vak = { bottom: 4 * vmin, borderRadius: 3 * vmin, paddingVertical: 2 * vmin, paddingHorizontal: 3 * vmin };
  const scherm = (
    <GestureDetector gesture={gebaren}>
      <View style={[st.scherm, { width: kw, height: kh }, vorm === 'rond' && st.schermRond]}
        accessible accessibilityRole="adjustable" accessibilityLabel={label}
        accessibilityHint="Knijp, of gebruik de knoppen eronder, om in of uit te zoomen"
        accessibilityActions={[{ name: 'increment', label: 'Inzoomen' }, { name: 'decrement', label: 'Uitzoomen' }]}
        onAccessibilityAction={(e) => zoom(e.nativeEvent.actionName === 'increment' ? ZOOMSTAP : 1 / ZOOMSTAP)}>
        {/* The window takes the gestures, not the photo (in a browser, dragging a photo would start a file drag). */}
        <Animated.View pointerEvents="none" style={[st.beeld, { width: basisB, height: basisH, left: (kw - basisB) / 2, top: (kh - basisH) / 2 }, beeldStijl]}>
          {/* Full resolution while zoomed in: no downscaling to the laid-out size. */}
          <Image source={{ uri: bron.uri }} style={st.vul} contentFit="fill" allowDownscaling={false} />
        </Animated.View>
        {vorm === 'rond' ? (
          <>
            {/* Darken what falls outside the circle: a ring as thick as the corners need, over the square. */}
            <View pointerEvents="none" style={[st.ring, { width: kw * 2, height: kw * 2, borderRadius: kw, borderWidth: kw / 2, left: -kw / 2, top: -kw / 2 }]} />
            <View pointerEvents="none" style={[st.cirkel, { borderRadius: kw / 2 }]} />
          </>
        ) : null}
        {klok ? (
          <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={StyleSheet.absoluteFill}>
            <View style={[st.vak, vak, { left: 4 * vmin }]}>
              <T style={[st.tijd, { fontSize: 9 * vmin, lineHeight: 9 * vmin }]} kleur="#FFFFFF" allowFontScaling={false}>{klok.tijd}</T>
              <T style={{ fontSize: 3.4 * vmin, lineHeight: 4.4 * vmin, marginTop: vmin }} kleur="#FFFFFF" allowFontScaling={false}>{klok.dag}</T>
            </View>
            {klok.van ? (
              <View style={[st.vak, vak, { right: 4 * vmin }]}>
                <T style={{ fontSize: 2.6 * vmin, lineHeight: 3.4 * vmin }} kleur="#E6E6E6" allowFontScaling={false}>{`Van ${klok.van}`}</T>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
  // The photo frame gets its dark edge, so the black of the screen reads as screen, also on a light page.
  return vorm === 'rond' ? scherm : <View style={st.lijst}>{scherm}</View>;
}

/** Width of the dark edge around the photo frame on each side. */
export const LIJSTRAND = Space.sm;

const st = stijlen(() => ({
  lijst: { padding: LIJSTRAND, borderRadius: Radius.lg, backgroundColor: '#1D1D1F', alignSelf: 'center' },
  scherm: { overflow: 'hidden', backgroundColor: '#000000', borderRadius: Space.xs },
  schermRond: { borderRadius: Radius.lg, alignSelf: 'center' },
  beeld: { position: 'absolute' },
  vul: { width: '100%', height: '100%' },
  ring: { position: 'absolute', borderColor: 'rgba(0,0,0,0.55)' },
  cirkel: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: 2, borderColor: '#FFFFFF' },
  vak: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.62)' },
  tijd: { fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
}));
