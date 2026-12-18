import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, useWindowDimensions, View } from 'react-native';

import { Melding, Scherm, T } from '@/components/ui';
import { Button, Knoppen } from '@/components/ui/kit';
import { C, MaxWidth, Radius, Space, stijlen } from '@/constants/theme';
import { beeldBron, hub } from '@/lib/api';
import { geleden } from '@/lib/format';

// One photo of the slideshow, big (sheet). Removing happens only here, never with a single tap in the grid.
export default function FotoScherm() {
  const { id, van, tijd, tekst, beschrijving } = useLocalSearchParams<{ id: string; van?: string; tijd?: string; tekst?: string; beschrijving?: string }>();
  const { width, height } = useWindowDimensions();
  const [bezig, setBezig] = useState(false);
  const [verhouding, setVerhouding] = useState(4 / 3); // width / height, known once the photo has loaded
  const [fout, setFout] = useState<string | null>(null);
  const breed = Math.min(width, MaxWidth) - Space.lg * 2;
  const info = [van ? `Van ${van}` : null, tijd ? geleden(Number(tijd)) : null].filter(Boolean).join(', ');

  function weg() {
    Alert.alert('Foto weghalen?', 'De foto verdwijnt van het scherm.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Weghalen', style: 'destructive', onPress: async () => {
        setBezig(true); setFout(null);
        try { await hub('/api/beheer/fotos/weg', { id }); router.back(); }
        catch (e) { setFout((e as Error).message); setBezig(false); }
      } },
    ]);
  }

  return (
    <Scherm blad>
      <Image source={beeldBron(`/api/beheer/foto/${id}.jpg`)} style={[st.beeld, { width: breed, height: Math.min(breed / verhouding, height * 0.6) }]}
        contentFit="contain" cachePolicy="disk" recyclingKey={id} transition={200}
        onLoad={(e) => { if (e.source.width && e.source.height) setVerhouding(e.source.width / e.source.height); }}
        accessible accessibilityRole="image" accessibilityLabel={tekst ? `Foto: ${tekst}` : 'Foto'} />
      {tekst || beschrijving || info ? (
        <View style={st.tekst}>
          {tekst ? <T v="headline">{tekst}</T> : null}
          {beschrijving ? <T v="body">{beschrijving}</T> : null}
          {info ? <T v="subhead" kleur={C.muted}>{info}</T> : null}
        </View>
      ) : null}
      <Melding tekst={fout} fout />
      <Knoppen>
        <Button label="Sluiten" stijl="tinted" onPress={() => router.back()} />
        <Button label="Weghalen" stijl="danger" bezig={bezig} onPress={weg} />
      </Knoppen>
    </Scherm>
  );
}

const st = stijlen(() => ({
  beeld: { borderRadius: Radius.lg, backgroundColor: C.soft, alignSelf: 'center' },
  tekst: { gap: Space.xs },
}));
