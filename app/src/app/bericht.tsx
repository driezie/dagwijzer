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
  const van = getSessie()?.naam ?? '';
  const [knoppen, setKnoppen] = useState<'geen' | 'janee' | 'eigen'>('geen');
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
        opties: knoppen === 'janee' ? ['Ja', 'Nee'] : knoppen === 'eigen' ? opties.split(',').map((o) => o.trim()).filter(Boolean).slice(0, 4).map((o) => o.slice(0, 30)) : [],
      });
      router.back();
    } catch (e) {
      setFout((e as Error).message);
      setBezig(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel="Bericht sturen" kop={false} intro="Het bericht staat binnen een minuut groot op de fotolijst, met een zacht belletje.">
        <Veld label="Bericht" value={tekst} onChangeText={setTekst} multiline maxLength={200} placeholder="Hoi oma! Ik kom morgen om 3 uur." autoFocus />
        <View style={{ gap: Space.xs, marginBottom: Space.lg }}>
          <T v="subhead" style={{ fontWeight: '600' }}>Mag oma antwoorden?</T>
          <Keuze label="Mag oma antwoorden?" waarde={knoppen} kies={setKnoppen} opties={[
            { waarde: 'geen', label: 'Nee' }, { waarde: 'janee', label: 'Met Ja of Nee' }, { waarde: 'eigen', label: 'Eigen knoppen' },
          ]} />
          <T v="footnote" kleur={C.muted}>{knoppen === 'geen' ? 'Oma ziet alleen je bericht.' : 'Oma tikt op een knop en jij krijgt het antwoord.'}</T>
        </View>
        {knoppen === 'eigen' ? (
          <Veld label="Knoppen" value={opties} onChangeText={setOpties} maxLength={80} placeholder="Koffie, Thee"
            uitleg="Zet een komma tussen de knoppen. Hooguit vier." />
        ) : null}
        <View style={{ gap: Space.xs, marginBottom: Space.lg }}>
          <T v="subhead" style={{ fontWeight: '600' }}>Hoe lang blijft het staan?</T>
          <Keuze label="Hoe lang blijft het staan?" waarde={staan} kies={setStaan} opties={[
            { waarde: 'vandaag', label: 'Vandaag' }, { waarde: 'morgen', label: 'Tot morgen' },
            { waarde: 'week', label: 'Een week' }, { waarde: 'altijd', label: 'Tot ik het weghaal' },
          ]} />
          <T v="footnote" kleur={C.muted}>{staan === 'altijd' ? 'Het bericht blijft staan tot iemand het weghaalt.' : 'Daarna verdwijnt het bericht vanzelf.'}</T>
        </View>
        <Knop label="Versturen naar oma" onPress={() => void stuur()} bezig={bezig} />
        <Knop label="Annuleren" soort="zacht" onPress={() => router.back()} style={{ marginTop: Space.sm }} />
        <Melding tekst={fout} fout />
      </Scherm>
    </KeyboardAvoidingView>
  );
}
