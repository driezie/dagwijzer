import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Keuze, Knop, Melding, Scherm, T, Veld } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { opdracht } from '@/lib/api';
import { getSessie } from '@/lib/session';

const plusDagen = (n: number) => {
  const d = new Date(Date.now() + n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Message for the screen, with optional answer buttons (same as the admin page).
export default function Bericht() {
  const [van, setVan] = useState(getSessie()?.naam ?? '');
  const [tekst, setTekst] = useState('');
  const [opties, setOpties] = useState('');
  const [staan, setStaan] = useState<'vandaag' | 'morgen' | 'week' | 'altijd'>('vandaag');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function stuur() {
    if (!tekst.trim()) return setFout('Schrijf eerst een bericht.');
    setBezig(true); setFout(null);
    try {
      const tot = { vandaag: plusDagen(0), morgen: plusDagen(1), week: plusDagen(6), altijd: null }[staan];
      await opdracht('bericht', {
        van: van.trim() || 'Familie',
        tekst: tekst.trim(),
        tot,
        opties: opties.split(',').map((o) => o.trim()).filter(Boolean).slice(0, 4).map((o) => o.slice(0, 30)),
      });
      router.back();
    } catch (e) {
      setFout((e as Error).message);
      setBezig(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel="Bericht sturen" kop={false} intro="Binnen een minuut verschijnt het bericht over het hele scherm bij oma, met een zacht belletje. Oma kan meteen antwoorden.">
        <Veld label="Bericht" value={tekst} onChangeText={setTekst} multiline maxLength={200} placeholder="Hoi oma! Ik kom morgen om 3 uur." autoFocus />
        <Veld label="Van" value={van} onChangeText={setVan} maxLength={40} placeholder="Je naam" />
        <Veld label="Antwoordknoppen (mag leeg)" value={opties} onChangeText={setOpties} maxLength={80} placeholder="Ja, Nee"
          uitleg="Scheid ze met een komma. Oma kan erop tikken en jij krijgt het antwoord." />
        <View style={{ gap: Space.xs, marginBottom: Space.lg }}>
          <T v="subhead" style={{ fontWeight: '600' }}>Laten staan</T>
          <Keuze label="Laten staan" waarde={staan} kies={setStaan} opties={[
            { waarde: 'vandaag', label: 'Vandaag' }, { waarde: 'morgen', label: 'Tot morgen' },
            { waarde: 'week', label: 'Een week' }, { waarde: 'altijd', label: 'Tot ik het weghaal' },
          ]} />
          <T v="footnote" kleur={C.muted}>{staan === 'altijd' ? 'Het bericht blijft staan tot iemand het weghaalt.' : 'Daarna verdwijnt het bericht vanzelf.'}</T>
        </View>
        <Knop label="Versturen" onPress={() => void stuur()} bezig={bezig} />
        <Knop label="Annuleren" soort="zacht" onPress={() => router.back()} style={{ marginTop: Space.sm }} />
        <Melding tekst={fout} fout />
      </Scherm>
    </KeyboardAvoidingView>
  );
}
