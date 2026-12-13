// The message that is on the photo frame now: text, who sent it, whether oma read it or answered, and a button
// to take it off. Without a message: a card that says so, which opens the Berichten tab when `nieuw` is given.
// Used on Vandaag and on the Berichten tab.
import { StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Button, Card, Chip, IconTile } from '@/components/ui/kit';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { SkeletKaart } from '@/components/ui/skelet';
import { C, Space } from '@/constants/theme';
import { geleden, uur } from '@/lib/format';
import type { Status } from '@/lib/types';

export function BerichtKaart({ s, weghalen, nieuw }: { s: Status | null | undefined; weghalen: () => void; nieuw?: () => void }) {
  const lb = s?.laatsteBericht;
  const aw = s?.antwoord && lb && s.antwoord.id === lb.id ? s.antwoord : null;
  const gelezen = lb?.gelezen ?? null;
  return (
    <Lijst>
      <Beweeg key={!s ? 'laden' : lb?.id ?? 'geen-bericht'}>
        {!s ? <SkeletKaart /> : lb ? (
          <Card>
            <View style={st.rij}>
              <IconTile icon="chat" />
              <View style={st.tekst}>
                <T v="headline">&ldquo;{lb.tekst}&rdquo;</T>
                <T v="footnote" kleur={C.muted}>Van {lb.van}, {geleden(lb.tijd)}</T>
              </View>
            </View>
            <Beweeg key={aw ? 'antwoord' : gelezen ? 'gelezen' : 'ongelezen'}>
              {aw ? <Chip soort="ok" icon="heart" label={`Oma antwoordde "${aw.tekst}" om ${uur(aw.tijd)}`} />
                : gelezen ? <Chip soort="ok" label={`Gelezen om ${uur(gelezen.tijd)}`} />
                : <Chip soort="neutraal" label="Nog niet gelezen" />}
            </Beweeg>
            <Button label="Weghalen" stijl="bordered" klein onPress={weghalen} />
          </Card>
        ) : (
          <Card onPress={nieuw} label={nieuw ? 'Er staat geen bericht op de fotolijst. Bericht sturen' : undefined}
            hint={nieuw ? 'Opent Berichten' : undefined}>
            <View style={st.rij}>
              <IconTile icon="chat" />
              <View style={st.tekst}>
                <T v="headline">Geen bericht op de fotolijst</T>
                {nieuw ? <T v="subhead" kleur={C.muted}>Tik om oma een bericht te sturen</T> : null}
              </View>
              {nieuw ? <Icon name="chevron" size={14} kleur="muted" /> : null}
            </View>
          </Card>
        )}
      </Beweeg>
    </Lijst>
  );
}

const st = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  tekst: { flex: 1, gap: Space.xs },
});
