import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { BerichtKaart } from '@/components/bericht-kaart';
import { Keuze, Melding, Veld, Veldgroep } from '@/components/ui';
import { Button, Section } from '@/components/ui/kit';
import { Pagina } from '@/components/ui/pagina';
import { opdracht, useHub } from '@/lib/api';
import { getSessie } from '@/lib/session';
import type { Status } from '@/lib/types';

const plusDagen = (n: number) => {
  const d = new Date(Date.now() + n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Messages for oma, right on the tab (no sheet): write one with optional answer buttons, and see the one that
// is on the photo frame now (read, answered, take it off).
export default function Berichten() {
  const { data: s, fout: laadFout, bezig: laden, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const van = getSessie()?.naam ?? '';
  const [knoppen, setKnoppen] = useState<'geen' | 'janee' | 'eigen'>('geen');
  const [tekst, setTekst] = useState('');
  const [opties, setOpties] = useState('');
  const [staan, setStaan] = useState<'vandaag' | 'morgen' | 'week' | 'altijd'>('vandaag');
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  async function stuur() {
    if (!tekst.trim()) return setMelding({ tekst: 'Schrijf eerst een bericht.', fout: true });
    setBezig(true); setMelding(null);
    try {
      const tot = { vandaag: plusDagen(0), morgen: plusDagen(1), week: plusDagen(6), altijd: null }[staan];
      await opdracht('bericht', {
        van: van.trim() || 'Familie',
        tekst: tekst.trim(),
        tot,
        opties: knoppen === 'janee' ? ['Ja', 'Nee'] : knoppen === 'eigen' ? opties.split(',').map((o) => o.trim()).filter(Boolean).slice(0, 4).map((o) => o.slice(0, 30)) : [],
      });
      setTekst(''); setOpties(''); setKnoppen('geen'); setStaan('vandaag');
      setMelding({ tekst: 'Verstuurd. Het staat binnen een minuut op de fotolijst.' });
      void vernieuw();
    } catch (e) {
      setMelding({ tekst: (e as Error).message, fout: true });
    } finally {
      setBezig(false);
    }
  }

  async function weghalen() {
    setMelding(null);
    try { await opdracht('bericht-weg'); setMelding({ tekst: 'Het bericht gaat van de fotolijst.' }); void vernieuw(); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pagina titel="Berichten" intro="Een bericht staat binnen een minuut op de fotolijst. Oma kan antwoorden met een knop."
        vernieuw={() => void vernieuw()} bezig={laden && !!s}>
        <Section titel="Nieuw bericht">
          <Veld label="Bericht" value={tekst} onChangeText={setTekst} multiline maxLength={200} placeholder="Hoi oma! Ik kom morgen om 3 uur." />
          <Veldgroep label="Mag oma antwoorden?">
            <Keuze label="Mag oma antwoorden?" waarde={knoppen} kies={setKnoppen} opties={[
              { waarde: 'geen', label: 'Nee' }, { waarde: 'janee', label: 'Ja of nee' }, { waarde: 'eigen', label: 'Eigen knoppen' },
            ]} />
          </Veldgroep>
          {knoppen === 'eigen' ? (
            <Veld label="Knoppen" value={opties} onChangeText={setOpties} maxLength={80} placeholder="Koffie, Thee"
              uitleg="Zet een komma tussen de knoppen. Hooguit vier." />
          ) : null}
          <Veldgroep label="Hoe lang blijft het staan?">
            <Keuze label="Hoe lang blijft het staan?" waarde={staan} kies={setStaan} opties={[
              { waarde: 'vandaag', label: 'Vandaag' }, { waarde: 'morgen', label: 'Tot morgen' },
              { waarde: 'week', label: 'Een week' }, { waarde: 'altijd', label: 'Tot ik het weghaal' },
            ]} />
          </Veldgroep>
          <Melding tekst={melding?.tekst ?? null} fout={melding?.fout} />
          <Button label="Versturen" onPress={() => void stuur()} bezig={bezig} />
        </Section>
        {laadFout && !s ? <Melding tekst={laadFout} fout /> : null}
        <Section titel="Op de fotolijst">
          <BerichtKaart s={s} weghalen={() => void weghalen()} />
        </Section>
      </Pagina>
    </KeyboardAvoidingView>
  );
}
