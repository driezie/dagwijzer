import { useState } from 'react';
import { View } from 'react-native';

import { Melding, Rij, T } from '@/components/ui';
import { Pagina } from '@/components/ui/pagina';
import { Button, Card } from '@/components/ui/kit';
import { SkeletRijen } from '@/components/ui/skelet';
import { C } from '@/constants/theme';
import { datumKort } from '@/lib/format';
import { hub, useHub } from '@/lib/api';
import type { Agenda as AgendaData, AgendaItem } from '@/lib/types';

const wanneer = (i: AgendaItem) =>
  `${datumKort(i.datum)}, ${i.heleDag ? 'hele dag' : `${i.tijd}${i.eindTijd ? ` tot ${i.eindTijd}` : ''}`}${i.locatie ? `, ${i.locatie}` : ''}`;

// What the screens show. Linking Google Agenda stays on the admin page. Appointments hidden on the photo frame
// (hold one for 2 seconds) stay in the agenda itself; here they can be put back on the screens.
export default function Agenda() {
  const { data: a, fout, bezig, vernieuw } = useHub<AgendaData>('/api/beheer/agenda');
  const [terug, setTerug] = useState<string | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const alles = a?.items ?? [];
  const verstopt = alles.filter((i) => i.verstopt);
  const items = alles.filter((i) => !i.verstopt).slice(0, 40);

  async function zetTerug(i: AgendaItem) {
    if (!i.id) return;
    setTerug(i.id); setMelding(null);
    try {
      await hub('/api/beheer/agenda/terug', { id: i.id });
      await vernieuw();
      setMelding({ tekst: `${i.titel} staat weer op het scherm.` });
    } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    setTerug(null);
  }

  return (
    <Pagina titel="Afspraken" terug vernieuw={vernieuw} bezig={bezig && !!a}
      intro="Uit de agenda, zoals verjaardagen.">
      {!a && bezig ? <Card><SkeletRijen aantal={5} /></Card> : null}
      <Melding tekst={a?.fout ?? (!a ? fout : null)} fout />
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
      {verstopt.length ? (
        <Card titel="Verstopt op het scherm">
          <T v="footnote" kleur={C.muted}>Op de fotolijst verstopt. Ze staan nog wel in de agenda.</T>
          <View>
            {verstopt.map((i, n) => (
              <Rij key={i.id ?? n} laatste={n === verstopt.length - 1} titel={i.titel} sub={wanneer(i)}
                rechts={<Button klein stijl="tinted" label="Terugzetten" bezig={terug === i.id} uit={!!terug && terug !== i.id}
                  hint={`Zet ${i.titel} weer op het scherm`} onPress={() => void zetTerug(i)} />} />
            ))}
          </View>
        </Card>
      ) : null}
      {a ? (
        <Card>
          {items.length ? (
            <View>
              {items.map((i, n) => (
                <Rij key={i.id ?? `${i.datum}-${i.tijd}-${n}`} laatste={n === items.length - 1} titel={i.titel} sub={wanneer(i)} />
              ))}
            </View>
          ) : <T v="body" kleur={C.muted}>Er staan nog geen afspraken in de agenda.</T>}
        </Card>
      ) : null}
    </Pagina>
  );
}
