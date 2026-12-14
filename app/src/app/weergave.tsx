import { useState } from 'react';

import { Keuze, Melding, Veldgroep } from '@/components/ui';
import { Pagina } from '@/components/ui/pagina';
import type { Weergave } from '@/constants/theme';
import { useWeergave, zetWeergave } from '@/lib/weergave';

// Light, dark or the same as the phone. Switches at once, on this page.
export default function WeergaveScherm() {
  const weergave = useWeergave();
  const [fout, setFout] = useState<string | null>(null);
  async function kies(w: Weergave) {
    setFout(null);
    try { await zetWeergave(w); } catch (e) { setFout((e as Error).message); }
  }
  return (
    <Pagina titel="Weergave" terug intro="Licht of donker. Automatisch volgt de instelling van je telefoon.">
      <Veldgroep label="Weergave van de app">
        <Keuze label="Weergave van de app" waarde={weergave} kies={(w) => void kies(w)} opties={[
          { waarde: 'auto', label: 'Automatisch' }, { waarde: 'licht', label: 'Licht' }, { waarde: 'donker', label: 'Donker' },
        ]} />
      </Veldgroep>
      <Melding tekst={fout} fout />
    </Pagina>
  );
}
