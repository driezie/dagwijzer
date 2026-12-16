import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { Melding } from '@/components/ui';
import { Groep, GroepRij, SchakelRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { SkeletGroep } from '@/components/ui/skelet';
import { hub } from '@/lib/api';
import { pushToestand, type PushToestand, zetPushAan, zetPushUit } from '@/lib/push';
import type { Meldingen } from '@/lib/types';

const SOORTEN: { key: keyof Meldingen; titel: string }[] = [
  { key: 'antwoord', titel: 'Oma antwoordt' },
  { key: 'gelezen', titel: 'Oma heeft gelezen' },
  { key: 'storing', titel: 'Fotolijst offline' },
  { key: 'foto', titel: 'Nieuwe foto' },
  { key: 'agenda', titel: 'Afspraak verstopt' },
  { key: 'slaap', titel: 'Fotolijst slaapt en is wakker' },
];

// Push notifications for this phone. The hub keeps the choice per phone (docs/API.md §6).
export default function MeldingenScherm() {
  const [soorten, setSoorten] = useState<Meldingen | null>(null);
  const [aan, setAan] = useState(false);
  const [toestand, setToestand] = useState<PushToestand | null>(null);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const { apparaat } = await hub<{ apparaat: { meldingen: Meldingen; push: boolean } }>('/api/app/ik');
        setSoorten(apparaat.meldingen); setAan(apparaat.push);
      } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
      setToestand(await pushToestand().catch(() => 'niet-mogelijk' as const));
    })();
  }, []);

  async function zet(nieuwAan: boolean, nieuweSoorten = soorten) {
    if (!nieuweSoorten) return;
    setBezig(true); setMelding(null);
    try {
      if (nieuwAan) await zetPushAan(nieuweSoorten); else await zetPushUit(nieuweSoorten);
      setAan(nieuwAan); setSoorten(nieuweSoorten);
      setToestand(await pushToestand().catch(() => toestand));
    } catch (e) {
      setMelding({ tekst: (e as Error).message, fout: true });
    } finally { setBezig(false); }
  }

  return (
    <Pagina titel="Meldingen" terug>
      {/* Until the hub has answered: a skeleton in the shape of the list, so nothing pops in afterwards. */}
      {!soorten && !melding ? <SkeletGroep rijen={[1, 4]} /> : null}
      {soorten ? (
        <>
          <Groep titel="Deze telefoon" metIcoon={false} voet={toestand === 'geweigerd'
            ? 'Meldingen staan uit voor nu en zo in de instellingen van je telefoon.'
            : 'Je telefoon waarschuwt je als er iets is.'}>
            <SchakelRij titel="Meldingen" waarde={aan} uit={bezig} kies={(v) => void zet(v)} />
            {toestand === 'geweigerd' ? <GroepRij titel="Instellingen openen" onPress={() => void Linking.openSettings()} /> : null}
          </Groep>
          <Groep titel="Waarvoor" metIcoon={false}>
            {SOORTEN.map((s) => (
              <SchakelRij key={s.key} titel={s.titel} waarde={soorten[s.key] ?? true} uit={bezig || !aan}
                kies={(v) => void zet(aan, { ...soorten, [s.key]: v })} />
            ))}
          </Groep>
        </>
      ) : null}
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Pagina>
  );
}
