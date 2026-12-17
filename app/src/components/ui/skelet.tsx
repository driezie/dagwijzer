// Skeletons: calm grey blocks in the shape of what is loading, so the screen keeps its layout and does
// not jump when the data arrives. A slow, soft pulse; still when the phone asks for less motion.
import { createContext, type ReactNode, useContext, useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';

import { C, Radius, Size, Space, stijlen } from '@/constants/theme';

const Puls = createContext<SharedValue<number> | null>(null);

/** One pulse for everything inside, so all blocks breathe together. Read out once as "Laden". */
export function Skelet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const stil = useReducedMotion();
  const puls = useSharedValue(1);
  useEffect(() => {
    if (stil) return;
    puls.value = withRepeat(withTiming(0.5, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(puls);
  }, [stil, puls]);
  return (
    <Puls.Provider value={puls}>
      <View style={style} accessible accessibilityRole="progressbar" accessibilityLabel="Laden" accessibilityState={{ busy: true }}>
        {children}
      </View>
    </Puls.Provider>
  );
}

/** A single grey block. Use inside <Skelet>. */
export function Blok({ breedte = '100%', hoogte = 16, rond = Radius.sm, style }: {
  breedte?: DimensionValue; hoogte?: number; rond?: number; style?: StyleProp<ViewStyle>;
}) {
  const puls = useContext(Puls);
  const a = useAnimatedStyle(() => ({ opacity: puls ? puls.value : 1 }));
  return <Animated.View style={[{ width: breedte, height: hoogte, borderRadius: rond, backgroundColor: C.soft }, a, style]} />;
}

/** Text lines: a line of 17 pt text is 24 high, the block is the x-height part of it. */
export function Regel({ breedte = '100%', klein }: { breedte?: DimensionValue; klein?: boolean }) {
  return <View style={{ height: klein ? 20 : 24, justifyContent: 'center' }}><Blok breedte={breedte} hoogte={klein ? 12 : 16} /></View>;
}

/** List rows as in <Rij>: title and a shorter line under it, with hairlines in between. */
export function SkeletRijen({ aantal = 3 }: { aantal?: number }) {
  return (
    <Skelet>
      {Array.from({ length: aantal }, (_, i) => (
        <View key={i} style={[st.rij, i < aantal - 1 && st.lijn]}>
          <Regel breedte={i % 2 ? '55%' : '70%'} />
          <Regel breedte={i % 2 ? '35%' : '45%'} klein />
        </View>
      ))}
    </Skelet>
  );
}

/** A card with an icon tile and two lines, the shape of the cards on Vandaag. */
export function SkeletKaart() {
  return (
    <Skelet style={st.kaart}>
      <View style={st.kaartRij}>
        <Blok breedte={Size.iconTile} hoogte={Size.iconTile} rond={Radius.md} />
        <View style={{ flex: 1, gap: Space.xs }}>
          <Regel breedte="65%" />
          <Regel breedte="40%" klein />
        </View>
      </View>
    </Skelet>
  );
}

/** Oma on Vandaag: round photo and two lines, in the place of the real ones. */
export function SkeletHeld({ size }: { size: number }) {
  return (
    <Skelet style={st.held}>
      <Blok breedte={size} hoogte={size} rond={size / 2} />
      <View style={{ flex: 1, gap: Space.sm }}>
        <Blok breedte="55%" hoogte={32} />
        <Regel breedte="80%" klein />
      </View>
    </Skelet>
  );
}

/** A grouped list as in the native settings screens: a section title and rows with a switch. */
export function SkeletGroep({ rijen }: { rijen: number[] }) {
  return (
    <Skelet style={{ gap: Space.xl }}>
      {rijen.map((n, g) => (
        <View key={g} style={{ gap: Space.sm }}>
          <View style={{ paddingHorizontal: Space.lg }}><Regel breedte="30%" klein /></View>
          <View style={st.groep}>
            {Array.from({ length: n }, (_, i) => (
              <View key={i} style={[st.groepRij, i < n - 1 && st.lijn]}>
                <View style={{ flex: 1 }}><Regel breedte={i % 2 ? '40%' : '55%'} /></View>
                <Blok breedte={52} hoogte={32} rond={16} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </Skelet>
  );
}

/** Square photo tiles. */
export function SkeletRaster({ aantal = 6, vak }: { aantal?: number; vak: number }) {
  return (
    <Skelet style={st.raster}>
      {Array.from({ length: aantal }, (_, i) => <Blok key={i} breedte={vak} hoogte={vak} />)}
    </Skelet>
  );
}

const st = stijlen(() => ({
  rij: { minHeight: Size.tap + Space.md, justifyContent: 'center', gap: Space.xs, paddingVertical: Space.sm },
  lijn: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  kaart: { backgroundColor: C.melkglas, borderRadius: Radius.glas, padding: Space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.glasRand },
  kaartRij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  raster: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  held: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  groep: { backgroundColor: C.melkglas, borderRadius: Radius.glas, paddingHorizontal: Space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.glasRand },
  groepRij: { minHeight: Size.tap + Space.sm, flexDirection: 'row', alignItems: 'center', gap: Space.md },
}));
