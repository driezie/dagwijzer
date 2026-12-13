import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Kaart, Knop, Knoppen, Laden, Melding, Scherm, T } from '@/components/ui';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { C, MaxWidth, Radius, Space } from '@/constants/theme';
import { beeldBron, hub, useHub } from '@/lib/api';
import { kiesFotos, stuurFoto } from '@/lib/foto';
import { geleden } from '@/lib/format';
import { getSessie } from '@/lib/session';
import type { Foto, Fotos } from '@/lib/types';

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

  function haalWeg(f: Foto) {
    Alert.alert('Foto weghalen?', 'De foto verdwijnt uit de diavoorstelling op de fotolijst.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Weghalen', style: 'destructive', onPress: async () => {
        try { await hub('/api/beheer/fotos/weg', { id: f.id }); void vernieuw(); }
        catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
      } },
    ]);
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
    <Scherm titel="Foto's" intro={data ? `${fotos.length} van de ${data.max} foto's in de diavoorstelling` : undefined} vernieuw={vernieuw} bezig={bezig && !!data}>
      <Knoppen>
        <Knop label="Foto's kiezen" onPress={() => void voegToe('rol')} bezig={!!voortgang} />
        <Knop label="Foto maken" soort="zacht" onPress={() => void voegToe('camera')} uit={!!voortgang} />
      </Knoppen>
      {voortgang ? <T v="subhead" kleur={C.muted} style={{ marginTop: Space.sm }} accessibilityLiveRegion="polite">{voortgang}</T> : null}
      <Melding tekst={melding?.tekst ?? (fout && !data ? fout : null)} fout={melding ? melding.fout : true} />

      <View style={[st.raster, { marginTop: Space.xl }]}>
        {!data && bezig ? <Laden /> : null}
        {data && !fotos.length ? <T v="body" kleur={C.muted}>Er staan nog geen foto&apos;s klaar.</T> : null}
        <Lijst>
        {fotos.map((f) => (
          <Beweeg key={f.id}>
          <Pressable onLongPress={() => haalWeg(f)} onPress={() => haalWeg(f)} accessibilityRole="button"
            accessibilityLabel={`Foto${f.van ? ` van ${f.van}` : ''}, ${geleden(f.tijd)}${f.tekst ? `, ${f.tekst}` : ''}`}
            accessibilityHint="Tik om de foto weg te halen">
            <Image source={beeldBron(`/api/beheer/foto/${f.id}.jpg`)} style={{ width: vak, height: vak, borderRadius: Radius.sm, backgroundColor: C.soft }}
              contentFit="cover" cachePolicy="disk" recyclingKey={f.id} transition={200} />
          </Pressable>
          </Beweeg>
        ))}
        </Lijst>
      </View>

      <Kaart titel="Familielink" style={{ marginTop: Space.xl }}>
        <T v="body" kleur={C.muted}>Met deze link kan iedereen in de familie foto&apos;s insturen, zonder app of wachtwoord.</T>
        <Knoppen>
          <Knop label="Link delen" onPress={() => void deelLink()} uit={!data} />
          <Knop label="Nieuwe link maken" soort="zacht" onPress={nieuweLink} uit={!data} />
        </Knoppen>
      </Kaart>
    </Scherm>
  );
}

const st = StyleSheet.create({ raster: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm } });
