import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, useWindowDimensions, View } from 'react-native';

import { Melding, Scherm, T } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Button, ButtonRij, Knoppen } from '@/components/ui/kit';
import { C, MaxWidth, Radius, Space, stijlen } from '@/constants/theme';
import { beeldBron, hub, useHub } from '@/lib/api';
import { kiesVerjaardagsfoto } from '@/lib/foto';
import { dagVan, geleden } from '@/lib/format';
import { useNu } from '@/lib/nu';
import type { Verjaardagen } from '@/lib/types';
import { wanneerJarig } from '@/lib/verjaardag';

/** A question with two buttons; the web build (only for a look on the pc) has no Alert. */
function vraag(titel: string, tekst: string, ja: string, doe: () => void) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.(`${titel}\n\n${tekst}`)) doe(); return; }
  Alert.alert(titel, tekst, [{ text: 'Annuleren', style: 'cancel' }, { text: ja, style: 'destructive', onPress: doe }]);
}

// One birthday (sheet): the chosen photo big, and choose, take or remove it. A new photo replaces the old one.
export default function VerjaardagScherm() {
  const { sleutel, naam: naamParam } = useLocalSearchParams<{ sleutel: string; naam?: string }>();
  const { data, setData } = useHub<Verjaardagen>('/api/beheer/verjaardagen');
  const vandaag = dagVan(useNu());
  const { width, height } = useWindowDimensions();
  const [bezig, setBezig] = useState<'rol' | 'camera' | 'weg' | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const [verhouding, setVerhouding] = useState(4 / 3); // width / height, known once the photo has loaded
  const v = data?.verjaardagen.find((x) => x.sleutel === sleutel);
  const naam = v?.naam ?? naamParam ?? '';
  const breed = Math.min(width, MaxWidth) - Space.lg * 2;
  const wanneer = v ? wanneerJarig(v, vandaag) : null;

  async function kies(bron: 'rol' | 'camera') {
    setMelding(null);
    try {
      const foto = await kiesVerjaardagsfoto(bron, naam);
      if (!foto) return;
      setBezig(bron);
      setData(await hub<Verjaardagen>('/api/beheer/verjaardagen/foto', { naam, data: foto }));
      setMelding({ tekst: `De foto staat klaar voor de verjaardag van ${naam}.` });
    } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    finally { setBezig(null); }
  }

  function weg() {
    vraag('Foto weghalen?', `Op de verjaardag van ${naam} laat het scherm dan de gewone foto's zien.`, 'Weghalen', async () => {
      setBezig('weg'); setMelding(null);
      try {
        setData(await hub<Verjaardagen>('/api/beheer/verjaardagen/weg', { sleutel }));
        setMelding({ tekst: 'De foto is weggehaald.' });
      } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
      finally { setBezig(null); }
    });
  }

  // Someone without a birthday in the agenda whose photo was just removed is no longer in the list.
  const nietMeer = !!data && !v;
  return (
    <Scherm titel={naam} intro={wanneer ?? (v?.foto ? 'Voor de volgende verjaardag' : undefined)} blad>
      {v?.foto ? (
        <Image source={beeldBron(`/api/beheer/verjaardag/${v.foto.id}.jpg`)} style={[st.beeld, { width: breed, height: Math.min(breed / verhouding, height * 0.5) }]}
          contentFit="contain" cachePolicy="disk" recyclingKey={v.foto.id} transition={200}
          onLoad={(e) => { if (e.source.width && e.source.height) setVerhouding(e.source.width / e.source.height); }}
          accessible accessibilityRole="image" accessibilityLabel={`Foto voor de verjaardag van ${naam}`} />
      ) : (
        <View style={[st.leeg, { width: breed, height: Math.min(breed * 0.6, height * 0.35) }]}>
          <Icon name="photo" size={32} kleur="muted" />
          <T v="body" kleur={C.muted}>{nietMeer ? 'Geen foto' : 'Nog geen eigen foto'}</T>
        </View>
      )}
      {v?.foto ? (
        <T v="subhead" kleur={C.muted}>{[v.foto.door ? `Gekozen door ${v.foto.door}` : 'Gekozen', geleden(v.foto.tijd)].join(', ')}</T>
      ) : (
        <T v="body" kleur={C.muted}>Zonder eigen foto laat het scherm op de verjaardag de gewone foto&apos;s zien.</T>
      )}
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
      <ButtonRij>
        <Button label={v?.foto ? 'Andere foto' : 'Foto kiezen'} icon="photo" bezig={bezig === 'rol'} uit={!naam || (!!bezig && bezig !== 'rol')} onPress={() => void kies('rol')} />
        <Button label="Foto maken" stijl="tinted" icon="camera" bezig={bezig === 'camera'} uit={!naam || (!!bezig && bezig !== 'camera')} onPress={() => void kies('camera')} />
      </ButtonRij>
      <Knoppen>
        {v?.foto ? <Button label="Foto weghalen" stijl="danger" icon="trash" bezig={bezig === 'weg'} uit={!!bezig && bezig !== 'weg'} onPress={weg} /> : null}
        <Button label="Klaar" stijl="plain" onPress={() => router.back()} />
      </Knoppen>
    </Scherm>
  );
}

const st = stijlen(() => ({
  beeld: { borderRadius: Radius.lg, backgroundColor: C.soft, alignSelf: 'center' },
  leeg: { borderRadius: Radius.lg, backgroundColor: C.soft, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: Space.sm },
}));
