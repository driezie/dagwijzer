import { useEffect, useState } from 'react';

import { Melding } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { Button, Card } from '@/components/ui/kit';
import { SkeletRijen } from '@/components/ui/skelet';
import { datumKort, geleden } from '@/lib/format';
import { hub, useHub } from '@/lib/api';
import type { Agenda as AgendaData, AgendaItem } from '@/lib/types';

/** The hub fetches the agenda every 5 minutes; three missed rounds count as not up to date. */
const TE_OUD = 20 * 60e3;

const wanneer = (i: AgendaItem) =>
  `${datumKort(i.datum)}, ${i.heleDag ? 'hele dag' : `${i.tijd}${i.eindTijd ? ` tot ${i.eindTijd}` : ''}`}${i.locatie ? `, ${i.locatie}` : ''}`;

// The appointments themselves stay private: this page only shows whether the agenda comes in well (when it
// was last fetched, from where, how many) and lets you fetch it now. Linking Google Agenda stays on the
// admin page. Appointments hidden on the photo frame (hold one for 2 seconds) are listed so they can be
// put back on the screens.
export default function Agenda() {
  const { data: a, fout, bezig, vernieuw } = useHub<AgendaData>('/api/beheer/agenda');
  const [terug, setTerug] = useState<string | null>(null);
  const [haalt, setHaalt] = useState(false);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const alles = a?.items ?? [];
  const verstopt = alles.filter((i) => i.verstopt);
  const aantal = alles.length - verstopt.length;
  // The clock for "up to date", ticking once a minute (not read during render).
  const [nu, setNu] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNu(Date.now()), 60e3); return () => clearInterval(t); }, []);
  const goed = !!a && !a.fout && nu - a.bijgewerkt < TE_OUD;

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

  async function haalNu() {
    setHaalt(true); setMelding(null);
    try { await hub('/api/beheer/agenda/vernieuw', {}); await vernieuw(); setNu(Date.now()); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    setHaalt(false);
  }

  return (
    <Pagina titel="Afspraken" terug vernieuw={vernieuw} bezig={bezig && !!a}
      intro="De afspraken zelf blijven privé. Hier zie je of de agenda goed op de fotolijst komt.">
      {!a && bezig ? <Card><SkeletRijen aantal={3} /></Card> : null}
      <Melding tekst={!a ? fout : null} fout />
      {a ? (
        <Groep voet={a.fout ? a.fout : 'De agenda wordt elke 5 minuten opgehaald.'}>
          <GroepRij icon={goed ? 'check' : 'cross'} gevaar={!goed}
            titel={goed ? 'De agenda is bijgewerkt' : 'De agenda is niet bijgewerkt'}
            sub={`Laatst opgehaald ${geleden(a.bijgewerkt)}, ${aantal === 1 ? '1 afspraak' : `${aantal} afspraken`}`} />
          {a.bron ? <GroepRij icon="calendar" titel="Gekoppeld met" sub={a.bron} /> : null}
          <GroepRij icon="refresh" speel="rond" titel={haalt ? 'Bezig met ophalen' : 'Nu ophalen'} onPress={haalt ? undefined : () => void haalNu()} />
        </Groep>
      ) : null}
      {verstopt.length ? (
        <Groep titel="Verstopt op het scherm" voet="Op de fotolijst verstopt. Ze staan nog wel in de agenda." metIcoon={false}>
          {verstopt.map((i, n) => (
            <GroepRij key={i.id ?? n} titel={i.titel} sub={wanneer(i)}
              rechts={<Button klein stijl="tinted" label="Terugzetten" bezig={terug === i.id} uit={!!terug && terug !== i.id}
                hint={`Zet ${i.titel} weer op het scherm`} onPress={() => void zetTerug(i)} />} />
          ))}
        </Groep>
      ) : null}
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Pagina>
  );
}
