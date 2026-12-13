import { router } from 'expo-router';
import { useState } from 'react';

import { BerichtKaart } from '@/components/bericht-kaart';
import { Melding } from '@/components/ui';
import { Section } from '@/components/ui/kit';
import { Pagina } from '@/components/ui/pagina';
import { opdracht, useHub } from '@/lib/api';
import type { Status } from '@/lib/types';

// Messages for oma: what is on the photo frame now (read, answered), and the main action to send a new one.
export default function Berichten() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  async function weghalen() {
    setMelding(null);
    try { await opdracht('bericht-weg'); setMelding({ tekst: 'Het bericht gaat van de fotolijst.' }); void vernieuw(); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <Pagina titel="Berichten" intro="Een bericht staat binnen een minuut op de fotolijst. Oma kan antwoorden met een knop."
      vernieuw={() => void vernieuw()} bezig={bezig && !!s}
      actie={{ label: 'Bericht sturen', icon: 'chat', onPress: () => router.push('/bericht') }}>
      {fout && !s ? <Melding tekst={fout} fout /> : null}
      <Section titel="Op de fotolijst">
        <BerichtKaart s={s} weghalen={() => void weghalen()} />
      </Section>
      <Melding tekst={melding?.tekst ?? null} fout={melding?.fout} />
    </Pagina>
  );
}
