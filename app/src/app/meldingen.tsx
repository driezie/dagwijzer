import { useEffect, useState } from 'react';
import { Linking, Switch, View } from 'react-native';

import { Kaart, Knop, Melding, Rij, Scherm, T } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { hub } from '@/lib/api';
import { pushToestand, type PushToestand, zetPushAan, zetPushUit } from '@/lib/push';
import type { Meldingen } from '@/lib/types';

const SOORTEN: { key: keyof Meldingen; titel: string; sub: string }[] = [
  { key: 'antwoord', titel: 'Oma antwoordt', sub: 'Als oma op een antwoordknop tikt' },
  { key: 'storing', titel: 'Scherm offline', sub: 'Tablet of fotolijst offline, en weer online' },
  { key: 'batterij', titel: 'Batterij bijna leeg', sub: 'De tablet staat onder 15% en laadt niet' },
  { key: 'foto', titel: 'Nieuwe foto', sub: 'Iemand stuurde een foto via de familielink' },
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
    <Scherm titel="Meldingen" kop={false} intro="Je telefoon waarschuwt je als er iets is. De e-mails van de server blijven gewoon komen.">
      <Kaart>
        <Rij titel="Meldingen op deze telefoon" sub={aan ? 'Aan' : 'Uit'} laatste
          rechts={<Switch value={aan} disabled={bezig || !soorten} onValueChange={(v) => void zet(v)} trackColor={{ true: C.primary }}
            accessibilityLabel="Meldingen op deze telefoon" />} />
      </Kaart>
      {toestand === 'geweigerd' ? (
        <Kaart>
          <T v="body">Meldingen staan uit voor Dagwijzer in de instellingen van je telefoon.</T>
          <Knop label="Instellingen openen" soort="zacht" onPress={() => void Linking.openSettings()} style={{ marginTop: Space.md }} />
        </Kaart>
      ) : null}
      {soorten ? (
        <Kaart titel="Waarvoor">
          {SOORTEN.map((s, i) => (
            <Rij key={s.key} titel={s.titel} sub={s.sub} laatste={i === SOORTEN.length - 1}
              rechts={<Switch value={soorten[s.key]} disabled={bezig || !aan} trackColor={{ true: C.primary }} accessibilityLabel={s.titel}
                onValueChange={(v) => void zet(aan, { ...soorten, [s.key]: v })} />} />
          ))}
        </Kaart>
      ) : null}
      <View><Melding tekst={melding?.tekst} fout={melding?.fout} /></View>
    </Scherm>
  );
}
