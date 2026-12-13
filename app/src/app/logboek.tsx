import { View } from 'react-native';

import { Kaart, Melding, Rij, Scherm } from '@/components/ui';
import { SkeletRijen } from '@/components/ui/skelet';
import { useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import type { Status } from '@/lib/types';

export default function Logboek() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  return (
    <Scherm titel="Logboek" kop={false} vernieuw={vernieuw} bezig={bezig && !!s}>
      {!s && bezig ? <Kaart><SkeletRijen aantal={6} /></Kaart> : null}
      {!s ? <Melding tekst={fout} fout /> : null}
      {s ? (
        <Kaart>
          <View>
            {s.log.map((l, i) => <Rij key={`${l.tijd}-${i}`} titel={l.tekst} sub={geleden(l.tijd)} laatste={i === s.log.length - 1} />)}
          </View>
        </Kaart>
      ) : null}
    </Scherm>
  );
}
