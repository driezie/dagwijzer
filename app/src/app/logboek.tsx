import { Melding } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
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
        <Groep metIcoon={false}>
          {s.log.map((l, i) => <GroepRij key={`${l.tijd}-${i}`} titel={l.tekst} sub={geleden(l.tijd)} />)}
        </Groep>
      ) : null}
    </Pagina>
  );
}
