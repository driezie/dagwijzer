import { View } from 'react-native';

import { Melding, Rij } from '@/components/ui';
import { Pagina } from '@/components/ui/pagina';
import { Card } from '@/components/ui/kit';
import { SkeletRijen } from '@/components/ui/skelet';
import { useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import type { Status } from '@/lib/types';

export default function Logboek() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  return (
    <Pagina titel="Logboek" terug vernieuw={vernieuw} bezig={bezig && !!s}>
      {!s && bezig ? <Card><SkeletRijen aantal={6} /></Card> : null}
      {!s ? <Melding tekst={fout} fout /> : null}
      {s ? (
        <Card>
          <View>
            {s.log.map((l, i) => <Rij key={`${l.tijd}-${i}`} titel={l.tekst} sub={geleden(l.tijd)} laatste={i === s.log.length - 1} />)}
          </View>
        </Card>
      ) : null}
    </Pagina>
  );
}
