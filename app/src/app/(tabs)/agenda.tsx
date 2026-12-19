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

/** `bron`: say where it comes from (only hubs that report viaApp, see Agenda.verstoppen). */
const wanneer = (i: AgendaItem, bron: boolean) => [
  i.heleDag ? 'Hele dag' : `${i.tijd}${i.eindTijd ? ` tot ${i.eindTijd}` : ''}`,
  i.locatie || null,
  bron ? (i.viaApp ? 'Via de app' : 'Uit de agenda') : null,
  i.verstopt ? 'Verstopt op het scherm' : null,
].filter(Boolean).join(', ') + (i.beschrijving ? `\n${i.beschrijving}` : '');

const kop = (iso: string, n: number) => {
  const lang = dagLang(iso);
  if (n === 0) return `Vandaag, ${lang}`;
  if (n === 1) return `Morgen, ${lang}`;
  return lang.charAt(0).toUpperCase() + lang.slice(1);
};

type Keuze = { tekst: string; doe: () => void; gevaar?: boolean };
/** A question with Annuleren and one or more choices; the web build (only for a look on the pc) has no Alert,
 *  so there only the first choice is offered. */
function vraag(titel: string, tekst: string, keuzes: Keuze[]) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.(`${titel}\n\n${tekst}`)) keuzes[0].doe(); return; }
  Alert.alert(titel, tekst, [{ text: 'Annuleren', style: 'cancel' },
    ...keuzes.map((k) => ({ text: k.tekst, style: k.gevaar ? 'destructive' as const : 'default' as const, onPress: k.doe }))]);
}

// The coming two weeks, day by day, like the list on the screen. Appointments come from the household's
// Google Agenda; new ones are written straight into it, and the screens fetch them by themselves.
// Under each day: add an appointment on that day. Each appointment says whether it was made in the app or comes
// from the calendar (phone or calendar icon, and in words). The eye hides it on the screen only: it stays in the
// calendar and can be put back. Something made in the app can also be removed from the calendar, in the same question.
// On hubs from before hiding in the app (no `verstoppen`): tap to remove it, or to put a hidden one back.
export default function Agenda() {
  const { data: a, fout, bezig, vernieuw, setData } = useHub<AgendaData>('/api/beheer/agenda');
  const nu = useNu();
  const vandaag = dagVan(nu);
  const [werk, setWerk] = useState<string | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const kan = a?.toevoegen?.kan === true;
  const reden = a?.toevoegen && !a.toevoegen.kan ? a.toevoegen.reden : null;
  const goed = !!a && !a.fout && nu.getTime() - a.bijgewerkt < TE_OUD;
  const oog = a?.verstoppen === true;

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
  const weghalen: (i: AgendaItem) => Keuze = (i) => ({ tekst: oog ? 'Weghalen uit de agenda' : 'Weghalen', gevaar: true,
    doe: () => void doe(i, '/api/beheer/agenda/weg', `${i.titel} is weggehaald.`) });
  function kies(i: AgendaItem) {
    if (i.verstopt) {
      return vraag('Terugzetten op het scherm?', `"${i.titel}" was verstopt op het scherm.`,
        [{ tekst: 'Terugzetten', doe: () => void doe(i, '/api/beheer/agenda/terug', `${i.titel} staat weer op het scherm.`) }]);
    }
    if (oog) {
      const ookWeg = i.viaApp && i.weghalen;
      return vraag('Verstoppen op het scherm?',
        `"${i.titel}" verdwijnt van het scherm, maar blijft in de agenda staan. Je kunt hem hier terugzetten.`
          + (ookWeg ? `\n\nJe hebt hem in de app gemaakt, dus je kunt hem ook uit de agenda weghalen.${i.herhaalt ? ' Alleen deze keer gaat dan weg.' : ''}` : ''),
        [{ tekst: 'Verstoppen', doe: () => void doe(i, '/api/beheer/agenda/verstop', `${i.titel} staat niet meer op het scherm.`) },
          ...(ookWeg ? [weghalen(i)] : [])]);
    }
    vraag('Afspraak weghalen?', `"${i.titel}" verdwijnt uit Google Agenda en van het scherm.${i.herhaalt ? ' Het is een terugkerende afspraak: alleen deze keer gaat weg.' : ''}`,
      [weghalen(i)]);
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
          <Groep key={d} titel={kop(d, n)} metIcoon={kan || oog}>
            {items.map((i, k) => {
              const tik = oog ? !!i.id : i.verstopt || i.weghalen;
              return (
                <GroepRij key={i.id ?? k} titel={i.titel} sub={wanneer(i, oog)} onPress={tik && !werk ? () => kies(i) : undefined}
                  icon={oog ? (i.viaApp ? 'phone' : 'calendar') : undefined}
                  rechts={werk === i.id ? <T v="footnote" kleur={C.muted}>Bezig</T>
                    : oog ? (i.verstopt
                      ? <Icon name="eyeOff" size={20} kleur="primary" label="Verstopt op het scherm, tik om terug te zetten" />
                      : <Icon name="eye" size={20} kleur="muted" label="Op het scherm, tik om te verstoppen" />)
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

