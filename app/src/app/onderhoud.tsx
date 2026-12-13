import { View } from 'react-native';

import { T } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { Card } from '@/components/ui/kit';
import { SkeletKaart } from '@/components/ui/skelet';
import { Space } from '@/constants/theme';
import { useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import type { Status } from '@/lib/types';

const STAPPEN = [
  'Kijk of de stekker van de fotolijst in het stopcontact zit en het scherm aan is.',
  'Kijk of de wifi thuis werkt, bijvoorbeeld op je eigen telefoon.',
  'Haal de stekker van de fotolijst er tien seconden uit en doe hem er weer in.',
];

// Help with the photo frame: is it on, and what to try when it is not. Opens from the status card on
// Vandaag when the frame is off. Updating the frame lives under Over Dagwijzer in Instellingen; watching
// along (Meekijken) is its own feature on Vandaag.
export default function Hulp() {
  const { data: s, vernieuw } = useHub<Status>('/api/beheer/status', 10000);
  const aan = s ? s.lijst.online : null;

  return (
    <Pagina titel="Hulp bij de fotolijst" terug vernieuw={vernieuw}>
      {aan === null ? <SkeletKaart /> : (
        <Groep voet={aan ? 'Alles werkt. Berichten en foto\'s komen meteen aan.'
          : `${s?.lijst.laatst ? `Laatst gezien ${geleden(s.lijst.laatst)}. ` : ''}Berichten en foto's komen aan zodra hij weer online is.`}>
          <GroepRij titel={aan ? 'De fotolijst staat aan' : 'De fotolijst is niet bereikbaar'} icon={aan ? 'wifi' : 'wifiOff'} />
        </Groep>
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
