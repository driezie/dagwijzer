import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Keuze, Melding, Rij, T, Veldgroep } from '@/components/ui';
import { RondeKnop } from '@/components/ui/balk';
import { Card } from '@/components/ui/kit';
import { OptieMenu } from '@/components/ui/menu';
import { Pagina } from '@/components/ui/pagina';
import { SkeletRijen } from '@/components/ui/skelet';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { C } from '@/constants/theme';
import { dagenTekst } from '@/lib/format';
import { bewaarDagdelen, laadRitme, standaardRitme, useRitme } from '@/lib/ritme';

const OCHTEND = [6, 7, 8, 9, 10].map((u) => ({ waarde: u, label: `${u}:00` }));
const NACHT = [20, 21, 22, 23].map((u) => ({ waarde: u, label: `${u}:00` }));

// Routines: the fixed moments of the day, next to the Google Agenda appointments. Applies to the screen and the
// photo frame. Opens from Instellingen (and from Vandaag).
export default function RitmeScherm() {
  const { ritme: r, fout, bezig } = useRitme();
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useEffect(() => { void laadRitme(); }, []);

  async function dagdeel(d: { ochtend?: number; nacht?: number }) {
    if (!r) return;
    try { await bewaarDagdelen({ ochtend: d.ochtend ?? r.dagdelen.ochtend, nacht: d.nacht ?? r.dagdelen.nacht }); setMelding({ tekst: 'Opgeslagen.' }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  // Chosen in the options menu, which already says what stays.
  async function terug() {
    setMelding(null);
    try { await standaardRitme(); setMelding({ tekst: 'Terug naar het standaardritme.' }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <Pagina titel="Routines" terug intro="Vaste momenten op de fotolijst, naast de agenda."
      vernieuw={() => void laadRitme()} bezig={bezig && !!r}
      actie={r ? { label: 'Moment toevoegen', onPress: () => router.push({ pathname: '/moment', params: { i: '-1' } }) } : undefined}
      rechts={
        <OptieMenu label="Opties voor de routines" groepen={[[r && !r.standaard && {
          titel: 'Standaardritme terugzetten', sub: 'Alleen avondeten om 17:00 en bedtijd om 22:00 blijven over', icon: 'refresh', gevaar: true, onPress: () => void terug(),
        }]]}>
          {(open) => <RondeKnop icon="more" label="Meer opties" onPress={open} />}
        </OptieMenu>
      }>
      {fout && !r ? <Melding tekst={fout} fout /> : null}
      {!r && bezig ? <Card titel="Momenten"><SkeletRijen aantal={4} /></Card> : null}
      {r ? (
        <>
          <Card titel="Momenten" rechts={r.standaard ? <T v="footnote" kleur={C.muted}>standaard</T> : null}>
            <View>
              <Lijst>
              {r.ritme.length ? r.ritme.map((m, i) => (
                <Beweeg key={`${m.tijd}-${m.titel}`}>
                <Rij laatste={i === r.ritme.length - 1}
                  titel={`${m.tijd}  ${m.icoon ? m.icoon + ' ' : ''}${m.titel}`}
                  sub={`${m.duur} minuten, ${dagenTekst(m.dagen).toLowerCase()}`}
                  onPress={() => router.push({ pathname: '/moment', params: { i: String(i) } })} />
                </Beweeg>
              )) : <Beweeg key="leeg"><T v="body" kleur={C.muted}>Nog geen vaste momenten.</T></Beweeg>}
              </Lijst>
            </View>
          </Card>

          <Card titel="Dag en nacht">
            <Veldgroep label="De ochtend begint om">
              <Keuze label="De ochtend begint om" opties={OCHTEND} waarde={r.dagdelen.ochtend} kies={(u) => void dagdeel({ ochtend: u })} />
            </Veldgroep>
            <Veldgroep label="De nacht begint om">
              <Keuze label="De nacht begint om" opties={NACHT} waarde={r.dagdelen.nacht} kies={(u) => void dagdeel({ nacht: u })} />
            </Veldgroep>
          </Card>

        </>
      ) : null}
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Pagina>
  );
}
