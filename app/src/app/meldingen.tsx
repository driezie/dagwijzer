import { useEffect, useState } from 'react';
import { FieldGroup, Host, ListItem, Switch, Text } from '@expo/ui';
import { Linking } from 'react-native';

import { lijstModifiers } from '@/components/lijst-stijl';
import { C } from '@/constants/theme';
import { hub } from '@/lib/api';
import { pushToestand, type PushToestand, zetPushAan, zetPushUit } from '@/lib/push';
import type { Meldingen } from '@/lib/types';

const SOORTEN: { key: keyof Meldingen; titel: string; sub: string }[] = [
  { key: 'antwoord', titel: 'Oma antwoordt', sub: 'Als oma op een antwoordknop tikt' },
  { key: 'gelezen', titel: 'Oma heeft gelezen', sub: 'Als oma je bericht op de fotolijst gelezen heeft' },
  { key: 'storing', titel: 'Fotolijst offline', sub: 'Als de fotolijst niet bereikbaar is, en als hij weer werkt' },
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

  // Native Form (SwiftUI on iOS) with real toggles; the explanation sits in the section footers.
  return (
    <Host style={{ flex: 1, backgroundColor: C.background }} colorScheme="light">
      <FieldGroup modifiers={lijstModifiers}>
        <FieldGroup.Section title="Deze telefoon">
          <Switch label="Meldingen" value={aan} disabled={bezig || !soorten} onValueChange={(v) => void zet(v)} />
          <FieldGroup.SectionFooter>
            <Text>{toestand === 'geweigerd'
              ? 'Meldingen staan uit voor Dagwijzer in de instellingen van je telefoon.'
              : 'Je telefoon waarschuwt je als er iets is. De e-mails van de server blijven gewoon komen.'}</Text>
          </FieldGroup.SectionFooter>
        </FieldGroup.Section>
        {toestand === 'geweigerd' ? (
          <FieldGroup.Section>
            <ListItem onPress={() => void Linking.openSettings()}>Instellingen openen</ListItem>
          </FieldGroup.Section>
        ) : null}
        {soorten ? (
          <FieldGroup.Section title="Waarvoor">
            {SOORTEN.map((s) => (
              <Switch key={s.key} label={s.titel} value={soorten[s.key] ?? true} disabled={bezig || !aan}
                onValueChange={(v) => void zet(aan, { ...soorten, [s.key]: v })} />
            ))}
            <FieldGroup.SectionFooter>
              <Text>{SOORTEN.map((s) => `${s.titel}: ${s.sub.charAt(0).toLowerCase()}${s.sub.slice(1)}.`).join(' ')}</Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
        ) : null}
        {melding ? (
          <FieldGroup.Section>
            <Text textStyle={{ color: melding.fout ? C.badInk : C.okInk }}>{melding.tekst}</Text>
          </FieldGroup.Section>
        ) : null}
      </FieldGroup>
    </Host>
  );
}
