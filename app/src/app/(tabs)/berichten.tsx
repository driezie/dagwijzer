import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BerichtFotolijst, type Voorbeeld } from '@/components/bericht-fotolijst';
import { BerichtSchrijven, optiesVan, type Concept } from '@/components/bericht-schrijven';
import { Melding } from '@/components/ui';
import { RondeKnop } from '@/components/ui/balk';
import { Pagina } from '@/components/ui/pagina';
import { opdracht, useHub } from '@/lib/api';
import { getSessie } from '@/lib/session';
import type { Status } from '@/lib/types';

const plusDagen = (n: number) => {
  const d = new Date(Date.now() + n * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Messages for oma: on top a small copy of the photo frame with the message as she sees it (and whether she read
// or answered it); at the bottom a fixed bar to write the next one (components/bericht-schrijven.tsx). While you
// type, the frame shows your draft. The bin in the header takes the message off the frame.
export default function Berichten() {
  const { data: s, fout: laadFout, bezig: laden, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const van = getSessie()?.naam?.trim() || 'Familie';
  const [balkHoogte, setBalkHoogte] = useState(0);
  const [voorbeeld, setVoorbeeld] = useState<Voorbeeld | null>(null);
  const [weg, setWeg] = useState<{ tekst: string; fout?: boolean } | null>(null);

  const opConcept = useCallback((c: Concept) => {
    setVoorbeeld(c.tekst.trim() ? { tekst: c.tekst.trim(), opties: optiesVan(c.knoppen, c.eigen), van } : null);
  }, [van]);

  async function stuur(c: Concept) {
    const tot = { vandaag: plusDagen(0), morgen: plusDagen(1), week: plusDagen(6), altijd: null }[c.staan];
    await opdracht('bericht', { van, tekst: c.tekst, tot, opties: optiesVan(c.knoppen, c.eigen) });
    setWeg(null);
    void vernieuw();
  }

  async function weghalen() {
    setWeg(null);
    try { await opdracht('bericht-weg'); setWeg({ tekst: 'Het bericht gaat van de fotolijst.' }); void vernieuw(); }
    catch (e) { setWeg({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <View style={{ flex: 1 }}>
      <Pagina titel="Berichten" vernieuw={() => void vernieuw()} bezig={laden && !!s}
        rechts={s?.laatsteBericht ? <RondeKnop icon="trash" label="Bericht van de fotolijst halen" onPress={() => void weghalen()} /> : undefined}>
        {laadFout && !s ? <Melding tekst={laadFout} fout /> : null}
        <Melding tekst={weg?.tekst ?? null} fout={weg?.fout} />
        <BerichtFotolijst s={s} concept={voorbeeld} />
        {/* Room for the writing bar, so the last line never hides behind it */}
        <View style={{ height: balkHoogte }} />
      </Pagina>
      <BerichtSchrijven stuur={stuur} onHoogte={setBalkHoogte} onConcept={opConcept} />
    </View>
  );
}
