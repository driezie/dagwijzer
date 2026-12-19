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
  // The four that are on by default first (the hub's NOTIFICATIONS_ON), then the ones that are off for now
  { key: 'antwoord', titel: 'Oma antwoordt' },
  { key: 'gelezen', titel: 'Oma heeft gelezen' },
  { key: 'foto', titel: 'Nieuwe foto' },
  { key: 'bericht', titel: 'Iemand stuurt een bericht' },
  { key: 'storing', titel: 'Scherm offline' },
  { key: 'meekijken', titel: 'Iemand kijkt mee' },
  // No 'agenda' (Afspraak verstopt) any more: the hub no longer sends it, the Agenda tab shows what is hidden
  { key: 'slaap', titel: 'Scherm slaapt en is wakker' },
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
        const t = await pushToestand().catch(() => 'niet-mogelijk' as const);
        setToestand(t);
        // On for the hub, but this phone never gave permission (a reinstall, or the token came from an older install):
        // the notifications would be dropped without a word. Ask now, which also renews the token.
        if (apparaat.push && t === 'uit') {
          try { await zetPushAan(apparaat.meldingen); } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
          setToestand(await pushToestand().catch(() => t));
        }
      } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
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
            ? 'Meldingen staan uit voor NuenZo in de instellingen van je telefoon.'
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
