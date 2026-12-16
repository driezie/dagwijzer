import { View } from 'react-native';

import { T } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { Card, IconTile } from '@/components/ui/kit';
import { SkeletKaart } from '@/components/ui/skelet';
import { C, Space } from '@/constants/theme';
import { useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import type { Status } from '@/lib/types';

const STAPPEN = [
  'Kijk of de stekker van de fotolijst in het stopcontact zit en het scherm aan is.',
  'Kijk of de wifi thuis werkt, bijvoorbeeld op je eigen telefoon.',
  'Haal de stekker van de fotolijst er tien seconden uit en doe hem er weer in.',
];

// Help with the photo frame: is it on, and what to try when it is not. Opens from the yellow wifi button on
// Vandaag when the frame is off. Updating the frame lives under Over Dagwijzer in Instellingen; watching
// along (Meekijken) is its own feature on Vandaag.
export default function Hulp() {
  const { data: s, vernieuw } = useHub<Status>('/api/beheer/status', 10000);
  const aan = s ? s.lijst.online : null;

  return (
    <Pagina titel="Hulp bij de fotolijst" terug vernieuw={vernieuw}>
      {aan === null ? <SkeletKaart /> : aan ? (
        <Groep voet="Alles werkt. Berichten en foto's komen meteen aan.">
          <GroepRij titel="De fotolijst staat aan" icon="wifi" />
        </Groep>
      ) : (
        // Same warning yellow as the round wifi button on Vandaag that leads here.
        <Card toon="warnBg">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
            <IconTile icon="wifiOff" kleur="warnInk" bg="warnBg" />
            <View style={{ flex: 1, gap: Space.xs }}>
              <T v="headline" kleur={C.warnInk}>De fotolijst is niet bereikbaar</T>
              <T v="subhead" kleur={C.warnInk}>{`${s?.lijst.laatst ? `Laatst gezien ${geleden(s.lijst.laatst)}. ` : ''}Berichten en foto's komen aan zodra hij weer online is.`}</T>
            </View>
          </View>
        </Card>
      )}

      {aan === false ? (
        <Card titel="Wat kun je doen?">
          <View style={{ gap: Space.md }}>
            {STAPPEN.map((tekst, i) => (
              <View key={tekst} style={{ flexDirection: 'row', gap: Space.sm }}>
                <T v="headline">{i + 1}.</T>
                <T v="body" style={{ flex: 1 }}>{tekst}</T>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
    </Pagina>
  );
}
