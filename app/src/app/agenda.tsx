import { Kaart, Laden, Melding, Rij, Scherm, T } from '@/components/ui';
import { C } from '@/constants/theme';
import { datumKort, geleden } from '@/lib/format';
import { useHub } from '@/lib/api';
import type { Agenda as AgendaData } from '@/lib/types';

// Read only: what the screens show. Linking Google Agenda stays on the admin page.
export default function Agenda() {
  const { data: a, fout, bezig, vernieuw } = useHub<AgendaData>('/api/beheer/agenda');
  const items = (a?.items ?? []).slice(0, 40);
  return (
    <Scherm titel="Agenda" kop={false} vernieuw={vernieuw} bezig={bezig && !!a}
      intro={a ? `${a.bron ? `Uit ${a.bron}, ` : ''}bijgewerkt ${geleden(a.bijgewerkt)}. Koppelen doe je op de beheerpagina.` : undefined}>
      {!a && bezig ? <Laden /> : null}
      <Melding tekst={a?.fout ?? (!a ? fout : null)} fout />
      {a ? (
        <Kaart>
          {items.length ? items.map((i, n) => (
            <Rij key={`${i.datum}-${i.tijd}-${n}`} laatste={n === items.length - 1} titel={i.titel}
              sub={`${datumKort(i.datum)}, ${i.heleDag ? 'hele dag' : `${i.tijd}${i.eindTijd ? ` tot ${i.eindTijd}` : ''}`}${i.locatie ? `, ${i.locatie}` : ''}`} />
          )) : <T v="body" kleur={C.muted}>Geen afspraken gevonden.</T>}
        </Kaart>
      ) : null}
    </Scherm>
  );
}
