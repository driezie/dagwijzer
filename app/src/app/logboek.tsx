import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';

import { Melding, T } from '@/components/ui';
import { RondeKnop } from '@/components/ui/balk';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Card } from '@/components/ui/kit';
import { OptieMenu } from '@/components/ui/menu';
import { Pagina } from '@/components/ui/pagina';
import { SkeletRijen } from '@/components/ui/skelet';
import { C, Radius } from '@/constants/theme';
import { beeldBron, useHub } from '@/lib/api';
import { uur } from '@/lib/format';
import { dagKop, gebeurtenissen, type Gebeurtenis } from '@/lib/logboek';
import type { Fotos, Status } from '@/lib/types';

// What happened around oma's screen, newest first and per day: photos, messages, answers, routines,
// appointments, phones and the screen going on or off. Tap a line for the details (with the photos
// themselves). Opens from the bell on Vandaag; which notifications you get is set in Instellingen.
export default function Logboek() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const { data: f, vernieuw: fotosVernieuw } = useHub<Fotos>('/api/beheer/fotos');
  const [techniek, setTechniek] = useState(false);
  const lijst = gebeurtenissen(s, f?.fotos).filter((g) => techniek || g.soort !== 'techniek');

  const dagen: { kop: string; items: Gebeurtenis[] }[] = [];
  for (const g of lijst) {
    const kop = dagKop(g.tijd);
    if (dagen[dagen.length - 1]?.kop === kop) dagen[dagen.length - 1].items.push(g);
    else dagen.push({ kop, items: [g] });
  }

  return (
    <Pagina titel="Logboek" terug vernieuw={() => { void vernieuw(); void fotosVernieuw(); }} bezig={bezig && !!s}
      rechts={
        <OptieMenu label="Opties voor het logboek" groepen={[[{
          titel: techniek ? 'Technische regels verbergen' : 'Technische regels tonen',
          sub: 'Zoals verstuurde pushmeldingen en koppelcodes', icon: 'list', onPress: () => setTechniek((t) => !t),
        }]]}>
          {(open) => <RondeKnop icon="more" label="Meer opties" onPress={open} />}
        </OptieMenu>
      }>
      {!s && bezig ? <Card><SkeletRijen aantal={6} /></Card> : null}
      {!s ? <Melding tekst={fout} fout /> : null}
      {s && !lijst.length ? <T v="body" kleur={C.muted}>Er is nog niets gebeurd.</T> : null}
      {dagen.map((d, i) => (
        <Groep key={d.kop} titel={d.kop}
          voet={i === dagen.length - 1 ? 'Het logboek toont de laatste 30 regels van de hub.' : undefined}>
          {d.items.map((g) => (
            <GroepRij key={g.tijd} titel={g.titel} sub={`${uur(g.tijd)}${g.sub ? `, ${g.sub}` : ''}`}
              icon={g.fotos.length ? undefined : g.icon}
              beeld={g.fotos.length ? (
                <Image source={beeldBron(`/api/beheer/foto/${g.fotos[0].id}.jpg`)} contentFit="cover" cachePolicy="disk"
                  style={{ width: 44, height: 44, borderRadius: Radius.sm, backgroundColor: C.soft }} />
              ) : undefined}
              onPress={() => router.push({ pathname: '/gebeurtenis', params: { t: String(g.tijd) } })} />
          ))}
        </Groep>
      ))}
    </Pagina>
  );
}
