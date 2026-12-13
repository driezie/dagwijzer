import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Kaart, Keuze, Knop, Knoppen, Laden, Melding, Rij, Scherm, T } from '@/components/ui';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { C, Space } from '@/constants/theme';
import { dagenTekst } from '@/lib/format';
import { bewaarDagdelen, laadRitme, standaardRitme, useRitme } from '@/lib/ritme';

const OCHTEND = [6, 7, 8, 9, 10].map((u) => ({ waarde: u, label: `${u}:00` }));
const NACHT = [20, 21, 22, 23].map((u) => ({ waarde: u, label: `${u}:00` }));

// The fixed moments of the day, next to the Google Agenda appointments. Applies to the screen and the photo frame.
export default function RitmeScherm() {
  const { ritme: r, fout, bezig } = useRitme();
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useEffect(() => { void laadRitme(); }, []);

  async function dagdeel(d: { ochtend?: number; nacht?: number }) {
    if (!r) return;
    try { await bewaarDagdelen({ ochtend: d.ochtend ?? r.dagdelen.ochtend, nacht: d.nacht ?? r.dagdelen.nacht }); setMelding({ tekst: 'Opgeslagen.' }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  function terug() {
    Alert.alert('Terug naar het standaardritme?', 'Dan blijven alleen avondeten om 17:00 en bedtijd om 22:00 over.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Terugzetten', style: 'destructive', onPress: async () => {
        try { await standaardRitme(); setMelding({ tekst: 'Terug naar het standaardritme.' }); }
        catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
      } },
    ]);
  }

  return (
    <Scherm titel="Dagritme" intro="Vaste momenten van de dag, naast de afspraken uit de agenda. Geldt voor het scherm en de fotolijst."
      vernieuw={() => void laadRitme()} bezig={bezig && !!r}>
      {!r && bezig ? <Laden /> : null}
      {fout && !r ? <Melding tekst={fout} fout /> : null}
      {r ? (
        <>
          <Kaart titel="Momenten" rechts={r.standaard ? <T v="footnote" kleur={C.muted}>standaard</T> : null}>
            <Lijst>
            {r.ritme.length ? r.ritme.map((m, i) => (
              <Beweeg key={`${m.tijd}-${m.titel}`}>
              <Rij laatste={i === r.ritme.length - 1}
                titel={`${m.tijd}  ${m.icoon ? m.icoon + ' ' : ''}${m.titel}`}
                sub={`${m.duur} minuten, ${dagenTekst(m.dagen).toLowerCase()}${m.hint ? `. ${m.hint}` : ''}`}
                onPress={() => router.push({ pathname: '/moment', params: { i: String(i) } })} />
              </Beweeg>
            )) : <Beweeg key="leeg"><T v="body" kleur={C.muted}>Nog geen vaste momenten.</T></Beweeg>}
            </Lijst>
            <Knoppen>
              <Knop label="Moment toevoegen" onPress={() => router.push({ pathname: '/moment', params: { i: '-1' } })} />
            </Knoppen>
          </Kaart>

          <Kaart titel="Dag en nacht">
            <View style={{ gap: Space.sm }}>
              <T v="subhead" style={{ fontWeight: '600' }}>De ochtend begint om</T>
              <Keuze label="De ochtend begint om" opties={OCHTEND} waarde={r.dagdelen.ochtend} kies={(u) => void dagdeel({ ochtend: u })} />
              <T v="subhead" style={{ fontWeight: '600', marginTop: Space.md }}>De nacht begint om</T>
              <Keuze label="De nacht begint om" opties={NACHT} waarde={r.dagdelen.nacht} kies={(u) => void dagdeel({ nacht: u })} />
            </View>
          </Kaart>

          {!r.standaard ? <Knop label="Terug naar het standaardritme" soort="zacht" onPress={terug} /> : null}
        </>
      ) : null}
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Scherm>
  );
}
