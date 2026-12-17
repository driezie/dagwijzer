import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { GroepKnop, KnopGroep } from '@/components/ui/balk';
import { OptieMenu } from '@/components/ui/menu';
import { Pagina } from '@/components/ui/pagina';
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
      // First the preview of each photo the way the photo frame shows it, to crop and move (lib/uitsnede.ts).
      const van = getSessie()?.naam ?? '';
      const gekozen = await kiesFotos(bron, van);
      if (!gekozen.length) return;
      let gelukt = 0;
      for (const [i, f] of gekozen.entries()) {
        setVoortgang(`Foto ${i + 1} van ${gekozen.length} versturen…`);
        try { await stuurFoto(f, van); gelukt++; }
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

  // Chosen in the options menu, which already says that the old link stops working.
  async function nieuweLink() {
    setMelding(null);
    try { await hub('/api/beheer/familielink/nieuw', {}); await vernieuw(); setMelding({ tekst: 'Er is een nieuwe link. Deel hem opnieuw.' }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  const fotos = data?.fotos ?? [];
  return (
    <Pagina titel="Foto's" intro={data ? `${fotos.length} van de ${data.max} foto's op de fotolijst` : ' '} vernieuw={vernieuw} bezig={bezig && !!data}
      actie={{ label: "Foto's kiezen", onPress: () => void voegToe('rol'), bezig: !!voortgang }}
      rechts={
        <KnopGroep>
          <GroepKnop icon="camera2" label="Foto maken" speel="kantel" uit={!!voortgang} onPress={() => void voegToe('camera')} />
          <OptieMenu label="Opties voor foto's" groepen={[
            [{ titel: 'Familielink delen', sub: "Familie stuurt dan zelf foto's, zonder app", icon: 'share', onPress: () => void deelLink() }],
            [{ titel: 'Nieuwe familielink', sub: 'De oude link werkt dan niet meer', icon: 'link', gevaar: true, onPress: () => void nieuweLink() }],
          ]}>
            {(open) => <GroepKnop icon="more" label="Meer opties" uit={!data} onPress={open} />}
          </OptieMenu>
        </KnopGroep>
      }>
      {voortgang ? <T v="subhead" kleur={C.muted} accessibilityLiveRegion="polite">{voortgang}</T> : null}
      <Melding tekst={melding?.tekst ?? (fout && !data ? fout : null)} fout={melding ? melding.fout : true} />

      {!data && bezig ? <SkeletRaster vak={vak} /> : null}
      {data && !fotos.length ? <T v="body" kleur={C.muted}>Er staan nog geen foto&apos;s klaar.</T> : null}
      {fotos.length ? (
        <View style={st.raster}>
          <Lijst>
          {fotos.map((f) => (
            <Beweeg key={f.id}>
            <Pressable onPress={() => router.push({ pathname: '/foto', params: { id: f.id, van: f.van, tijd: String(f.tijd), tekst: f.tekst, beschrijving: f.beschrijving ?? '' } })}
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
          <Button label="Link delen" stijl="tinted" icon="share" onPress={() => void deelLink()} uit={!data} />
        </Knoppen>
      </Card>
    </Pagina>
  );
}

const st = StyleSheet.create({ raster: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm } });
