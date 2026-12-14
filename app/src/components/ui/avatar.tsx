import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { C, stijlen } from '@/constants/theme';
import { profielBron } from '@/lib/profiel';
import type { Profiel } from '@/lib/types';

// The photo built into the screens (img/profiel/oma.jpg), shown as long as no own photo is set.
const STANDAARD = require('../../../assets/images/oma-standaard.jpg');

/** Oma's round photo (her own, or the built-in one). `ring` draws a white ring (over a photo). */
export function Avatar({ profiel, size = 96, ring }: { profiel: Profiel; size?: number; ring?: boolean }) {
  const bron = profielBron(profiel) ?? STANDAARD;
  return (
    <View style={[s.rond, { width: size, height: size, borderRadius: size / 2 }, ring && { borderWidth: 3, borderColor: C.surface }]}
      accessible accessibilityRole="image" accessibilityLabel={`Foto van ${profiel.naam}`}>
      {bron ? (
        <Image source={bron} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : (
        <T kleur={C.onPrimary} style={{ fontSize: size * 0.42, lineHeight: size * 0.5, fontWeight: '700' }}>{profiel.naam.charAt(0).toUpperCase()}</T>
      )}
    </View>
  );
}

const s = stijlen(() => ({
  rond: { backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
}));
