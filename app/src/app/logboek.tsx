import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { RondeKnop } from '@/components/ui/balk';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/kit';
import { OptieMenu } from '@/components/ui/menu';
import { Pagina } from '@/components/ui/pagina';
import { SkeletRijen } from '@/components/ui/skelet';
import { C, Radius, Space, stijlen } from '@/constants/theme';
import { beeldBron, useHub } from '@/lib/api';
import { uur } from '@/lib/format';
import { dagKop, gebeurtenissen, huidigGezien, isNieuw, markeerGezien, type Gebeurtenis } from '@/lib/logboek';
import type { Fotos, Status } from '@/lib/types';

// What happened around oma's screen, newest first and per day: photos, messages, answers, routines,
// appointments, phones and the screen going on or off. Tap a line for the details (with the photos
// themselves). Opens from the bell on Vandaag; which notifications you get is set in Instellingen. What came in
// since the last visit is marked new (green dot and "Nieuw"); opening the log clears the dot on the bell.
export default function Logboek() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const { data: f, vernieuw: fotosVernieuw } = useHub<Fotos>('/api/beheer/fotos');
  const [techniek, setTechniek] = useState(false);
  const alles = gebeurtenissen(s, f?.fotos);
  const lijst = alles.filter((g) => techniek || g.soort !== 'techniek');
  // What was new when you opened the log stays marked while you look; the bell on Vandaag goes quiet at once.
  const [sinds] = useState(huidigGezien);
  const nieuwste = alles[0]?.tijd ?? 0;
  useEffect(() => { if (nieuwste) markeerGezien(nieuwste); }, [nieuwste]);
  const aantalNieuw = lijst.filter((g) => isNieuw(g, sinds)).length;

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
      {aantalNieuw ? (
        <View style={st.kop}>
          <View style={st.stip} />
          <T v="subhead" kleur={C.muted}>{aantalNieuw === 1 ? '1 nieuwe melding sinds je vorige keer' : `${aantalNieuw} nieuwe meldingen sinds je vorige keer`}</T>
        </View>
      ) : null}
      {dagen.map((d, i) => (
        <Groep key={d.kop} titel={d.kop}
          voet={i === dagen.length - 1 ? 'Het logboek toont de laatste 30 regels van de hub.' : undefined}>
          {d.items.map((g) => (
            <GroepRij key={g.tijd} titel={g.titel} sub={`${isNieuw(g, sinds) ? 'Nieuw, ' : ''}${uur(g.tijd)}${g.sub ? `, ${g.sub}` : ''}`}
              rechts={isNieuw(g, sinds) ? <View style={st.achter}><View style={st.stip} /><Icon name="chevron" size={14} kleur="muted" /></View> : undefined}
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

const st = stijlen(() => ({
  kop: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingHorizontal: Space.lg },
  achter: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  // A new line: a small green dot, with "Nieuw" in the text as well (the dot alone is not enough).
  stip: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.groen },
}));
