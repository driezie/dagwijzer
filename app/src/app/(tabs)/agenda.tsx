import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { Melding, T } from '@/components/ui';
import { RondeKnop } from '@/components/ui/balk';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Icon } from '@/components/ui/icon';
import { Button, Card } from '@/components/ui/kit';
import { Pagina } from '@/components/ui/pagina';
import { SkeletRijen } from '@/components/ui/skelet';
import { C } from '@/constants/theme';
import { hub, useHub } from '@/lib/api';
import { dagLang, dagVan, geleden, plusDagen } from '@/lib/format';
import { useNu } from '@/lib/nu';
import type { Agenda as AgendaData, AgendaItem } from '@/lib/types';

/** As far ahead as the hub fetches the calendar (AGENDA_DAGEN). */
const DAGEN = 14;
/** The hub fetches every few minutes; three missed rounds count as not up to date. */
const TE_OUD = 20 * 60e3;

const wanneer = (i: AgendaItem) => [
  i.heleDag ? 'Hele dag' : `${i.tijd}${i.eindTijd ? ` tot ${i.eindTijd}` : ''}`,
  i.locatie || null,
  i.verstopt ? 'Verstopt op het scherm' : null,
].filter(Boolean).join(', ') + (i.beschrijving ? `\n${i.beschrijving}` : '');

const kop = (iso: string, n: number) => {
  const lang = dagLang(iso);
  if (n === 0) return `Vandaag, ${lang}`;
  if (n === 1) return `Morgen, ${lang}`;
  return lang.charAt(0).toUpperCase() + lang.slice(1);
};

/** A question with two buttons; the web build (only for a look on the pc) has no Alert. */
function vraag(titel: string, tekst: string, ja: string, doe: () => void) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.(`${titel}\n\n${tekst}`)) doe(); return; }
  Alert.alert(titel, tekst, [{ text: 'Annuleren', style: 'cancel' }, { text: ja, style: 'destructive', onPress: doe }]);
}

// The coming two weeks, day by day, like the list on the screen. Appointments come from the household's
// Google Agenda; new ones are written straight into it, and the screens fetch them by themselves.
// Under each day: add an appointment on that day. Tap an appointment to remove it (or put a hidden one back).
export default function Agenda() {
  const { data: a, fout, bezig, vernieuw, setData } = useHub<AgendaData>('/api/beheer/agenda');
  const nu = useNu();
  const vandaag = dagVan(nu);
  const [werk, setWerk] = useState<string | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const kan = a?.toevoegen?.kan === true;
  const reden = a?.toevoegen && !a.toevoegen.kan ? a.toevoegen.reden : null;
  const goed = !!a && !a.fout && nu.getTime() - a.bijgewerkt < TE_OUD;

  const dagen = Array.from({ length: DAGEN }, (_, n) => plusDagen(vandaag, n));
  const perDag = new Map<string, AgendaItem[]>(dagen.map((d) => [d, []]));
  for (const i of a?.items ?? []) perDag.get(i.datum)?.push(i);

  const nieuw = (datum: string) => router.push({ pathname: '/afspraak', params: { datum } });

  async function doe(i: AgendaItem, pad: string, klaar: string) {
    if (!i.id) return;
    setWerk(i.id); setMelding(null);
    try { setData(await hub<AgendaData>(pad, { id: i.id })); setMelding({ tekst: klaar }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    setWerk(null);
  }
  async function haalNu() {
    setWerk('ophalen'); setMelding(null);
    try { setData(await hub<AgendaData>('/api/beheer/agenda/vernieuw', {})); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    setWerk(null);
  }
  function kies(i: AgendaItem) {
    if (i.verstopt) {
      return vraag('Terugzetten op het scherm?', `"${i.titel}" was verstopt op de fotolijst.`, 'Terugzetten',
        () => void doe(i, '/api/beheer/agenda/terug', `${i.titel} staat weer op het scherm.`));
    }
    vraag('Afspraak weghalen?', `"${i.titel}" verdwijnt uit Google Agenda en van het scherm.${i.herhaalt ? ' Het is een terugkerende afspraak: alleen deze keer gaat weg.' : ''}`,
      'Weghalen', () => void doe(i, '/api/beheer/agenda/weg', `${i.titel} is weggehaald.`));
  }

  return (
    <Pagina titel="Agenda" vernieuw={() => void vernieuw()} bezig={bezig && !!a}
      rechts={kan ? <RondeKnop icon="plus" speel="plus" label="Afspraak toevoegen" onPress={() => nieuw(vandaag)} /> : undefined}>
      {!a && bezig ? <Card><SkeletRijen aantal={4} /></Card> : null}
      {!a ? <Melding tekst={fout} fout /> : null}

      {a && !kan ? (
        reden ? (
          <Card>
            <T v="headline">{reden === 'geen-google' ? 'Koppel Google Agenda' : 'Koppel Google Agenda opnieuw'}</T>
            <T v="subhead" kleur={C.muted}>
              {reden === 'geen-google'
                ? 'Dan zie je hier de afspraken en kun je zelf afspraken toevoegen. Ze komen vanzelf op het scherm.'
                : 'Geef Google toestemming om afspraken te bewerken. Dan kun je hier zelf afspraken toevoegen en weghalen.'}
            </T>
            <Button label={reden === 'geen-google' ? 'Google Agenda koppelen' : 'Opnieuw koppelen'} onPress={() => router.push('/google')} />
          </Card>
        ) : <Melding tekst="Afspraken toevoegen kan nog niet op deze server." />
      ) : null}

      <Melding tekst={melding?.tekst} fout={melding?.fout} />

      {a ? dagen.map((d, n) => {
        const items = perDag.get(d) ?? [];
        return (
          <Groep key={d} titel={kop(d, n)} metIcoon={kan}>
            {items.map((i, k) => {
              const tik = i.verstopt || i.weghalen;
              return (
                <GroepRij key={i.id ?? k} titel={i.titel} sub={wanneer(i)} onPress={tik && !werk ? () => kies(i) : undefined}
                  rechts={werk === i.id ? <T v="footnote" kleur={C.muted}>Bezig</T>
                    : i.verstopt ? <Icon name="refresh" size={18} kleur="primary" label="Terugzetten" />
                      : i.weghalen ? <Icon name="trash" size={18} kleur="muted" label="Weghalen" /> : undefined} />
              );
            })}
            {kan ? (
              <GroepRij titel="Afspraak toevoegen" icon="plus" speel="plus" onPress={() => nieuw(d)} />
            ) : !items.length ? <GroepRij titel="Niets gepland" /> : null}
          </Groep>
        );
      }) : null}

      {a ? (
        <Groep titel="Hoe de agenda binnenkomt" voet={a.fout ?? (a.bron ? `Gekoppeld met ${a.bron}.` : undefined)}>
          <GroepRij icon={goed ? 'check' : 'cross'} gevaar={!goed}
            titel={goed ? 'De agenda is bijgewerkt' : 'De agenda is niet bijgewerkt'} sub={`Laatst opgehaald ${geleden(a.bijgewerkt)}`} />
          <GroepRij icon="refresh" speel="rond" titel={werk === 'ophalen' ? 'Bezig met ophalen' : 'Nu ophalen bij Google'}
            onPress={werk ? undefined : () => void haalNu()} />
          <GroepRij icon="link" titel="Google Agenda" sub="Account en agenda's kiezen" onPress={() => router.push('/google')} />
        </Groep>
      ) : null}
    </Pagina>
  );
}

