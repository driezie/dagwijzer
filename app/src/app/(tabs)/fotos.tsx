import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Melding, Scherm, T } from '@/components/ui';
import { Button, Card, Knoppen } from '@/components/ui/kit';
import { SkeletRaster } from '@/components/ui/skelet';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { C, MaxWidth, Radius, Space } from '@/constants/theme';
import { beeldBron, hub, useHub } from '@/lib/api';
import { kiesFotos, stuurFoto } from '@/lib/foto';
import { geleden } from '@/lib/format';
import { getSessie } from '@/lib/session';
import type { Fotos } from '@/lib/types';

// The slideshow on the photo frame: add from the camera roll or camera, remove, share the family link.
export default function FotosScherm() {
  const { data, fout, bezig, vernieuw } = useHub<Fotos>('/api/beheer/fotos');
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const [voortgang, setVoortgang] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const kolommen = 3;
  const vak = Math.floor((Math.min(width, MaxWidth) - Space.lg * 2 - Space.sm * (kolommen - 1)) / kolommen);

  async function voegToe(bron: 'rol' | 'camera') {
    setMelding(null);
    try {
      const assets = await kiesFotos(bron);
      if (!assets.length) return;
      const van = getSessie()?.naam ?? '';
      let gelukt = 0;
      for (const [i, a] of assets.entries()) {
        setVoortgang(`Foto ${i + 1} van ${assets.length} versturen…`);
        try { await stuurFoto(a, van); gelukt++; }
        catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); break; }
      }
      if (gelukt) setMelding({ tekst: gelukt === 1 ? 'De foto staat erbij. De fotolijst laat hem binnen een paar minuten zien.' : `${gelukt} foto's staan erbij.` });
    } catch (e) {
      setMelding({ tekst: (e as Error).message, fout: true });
    } finally {
      setVoortgang(null);
      void vernieuw();
    }
  }

  async function deelLink() {
    const s = getSessie();
    if (!s || !data) return;
    await Share.share({ message: `Stuur zelf foto's naar de fotolijst van oma met deze link: ${s.hub}/stuur#${data.familieToken}` });
  }

  function nieuweLink() {
    Alert.alert('Nieuwe familielink maken?', 'De oude link werkt daarna niet meer. Deel de nieuwe link opnieuw met de familie.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Nieuwe link', onPress: async () => {
        try { await hub('/api/beheer/familielink/nieuw', {}); await vernieuw(); setMelding({ tekst: 'Er is een nieuwe link. Deel hem opnieuw.' }); }
        catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
      } },
    ]);
  }

  const fotos = data?.fotos ?? [];
  return (
    <Scherm titel="Foto's" intro={data ? `${fotos.length} van de ${data.max} foto's op de fotolijst` : ' '} vernieuw={vernieuw} bezig={bezig && !!data}>
      <Knoppen>
        <Button label="Foto's kiezen" onPress={() => void voegToe('rol')} bezig={!!voortgang} />
        <Button label="Foto maken" stijl="tinted" onPress={() => void voegToe('camera')} uit={!!voortgang} />
        {voortgang ? <T v="subhead" kleur={C.muted} accessibilityLiveRegion="polite">{voortgang}</T> : null}
      </Knoppen>
      <Melding tekst={melding?.tekst ?? (fout && !data ? fout : null)} fout={melding ? melding.fout : true} />

      {!data && bezig ? <SkeletRaster vak={vak} /> : null}
      {data && !fotos.length ? <T v="body" kleur={C.muted}>Er staan nog geen foto&apos;s klaar.</T> : null}
      {fotos.length ? (
        <View style={st.raster}>
          <Lijst>
          {fotos.map((f) => (
            <Beweeg key={f.id}>
            <Pressable onPress={() => router.push({ pathname: '/foto', params: { id: f.id, van: f.van, tijd: String(f.tijd), tekst: f.tekst } })}
              accessibilityRole="button" accessibilityLabel={`Foto${f.van ? ` van ${f.van}` : ''}, ${geleden(f.tijd)}${f.tekst ? `, ${f.tekst}` : ''}`}
              accessibilityHint="Opent de foto" style={({ pressed }) => pressed && { opacity: 0.8 }}>
              <Image source={beeldBron(`/api/beheer/foto/${f.id}.jpg`)} style={{ width: vak, height: vak, borderRadius: Radius.sm, backgroundColor: C.soft }}
                contentFit="cover" cachePolicy="disk" recyclingKey={f.id} transition={200} />
            </Pressable>
            </Beweeg>
          ))}
          </Lijst>
        </View>
      ) : null}

      <Card titel="Familielink">
        <T v="body" kleur={C.muted}>Hiermee stuurt de familie foto&apos;s, zonder app.</T>
        <Knoppen>
          <Button label="Link delen" onPress={() => void deelLink()} uit={!data} />
          <Button label="Nieuwe link maken" stijl="tinted" onPress={nieuweLink} uit={!data} />
        </Knoppen>
      </Card>
    </Scherm>
  );
}

const st = StyleSheet.create({ raster: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm } });
