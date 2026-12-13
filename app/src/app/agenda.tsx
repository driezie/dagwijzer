import { Melding, Rij, Scherm, T } from '@/components/ui';
import { Card } from '@/components/ui/kit';
import { SkeletRijen } from '@/components/ui/skelet';
import { View } from 'react-native';

import { C } from '@/constants/theme';
import { datumKort } from '@/lib/format';
import { useHub } from '@/lib/api';
import type { Agenda as AgendaData } from '@/lib/types';

// Read only: what the screens show. Linking Google Agenda stays on the admin page.
export default function Agenda() {
  const { data: a, fout, bezig, vernieuw } = useHub<AgendaData>('/api/beheer/agenda');
  const items = (a?.items ?? []).slice(0, 40);
  return (
    <Scherm titel="Afspraken" kop={false} vernieuw={vernieuw} bezig={bezig && !!a}
      intro="Uit de agenda, zoals verjaardagen.">
      {!a && bezig ? <Card><SkeletRijen aantal={5} /></Card> : null}
      <Melding tekst={a?.fout ?? (!a ? fout : null)} fout />
      {a ? (
        <Card>
          {items.length ? (
            <View>
              {items.map((i, n) => (
                <Rij key={`${i.datum}-${i.tijd}-${n}`} laatste={n === items.length - 1} titel={i.titel}
                  sub={`${datumKort(i.datum)}, ${i.heleDag ? 'hele dag' : `${i.tijd}${i.eindTijd ? ` tot ${i.eindTijd}` : ''}`}${i.locatie ? `, ${i.locatie}` : ''}`} />
              ))}
            </View>
          ) : <T v="body" kleur={C.muted}>Er staan nog geen afspraken in de agenda.</T>}
        </Card>
      ) : null}
    </Scherm>
  );
}
