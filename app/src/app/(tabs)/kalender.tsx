import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { RondeKnop } from '@/components/ui/balk';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Button, Card } from '@/components/ui/kit';
import { Pagina } from '@/components/ui/pagina';
import { SkeletRijen } from '@/components/ui/skelet';
import { C, Space } from '@/constants/theme';
import { hub, useHub } from '@/lib/api';
import { AGENDA_VOORUIT, datumKort, datumLang, isoDag, isoPlus, maandagVan } from '@/lib/format';
import type { Agenda, AgendaItem } from '@/lib/types';

const WEKEN = 3;

const tijdTekst = (i: AgendaItem) => (i.heleDag ? 'Hele dag' : `${i.tijd}${i.eindTijd ? ` – ${i.eindTijd}` : ''}`);
const groot = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Agenda: the appointments of a week, day by day (Monday first, like the column on the screen), with a row
// on each day to add one there. Tap an appointment to delete it (or, when it comes from a linked iCal agenda
// that the app cannot change, to hide it on the screen or put it back). New appointments go into the linked
// Google Agenda; without Google the hub keeps them.
export default function Kalender() {
  const { data: a, fout, bezig, vernieuw, setData } = useHub<Agenda>('/api/beheer/agenda', 60000);
  const [week, setWeek] = useState(0);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const [werk, setWerk] = useState<string | null>(null);
  // Today moves on at midnight while the app stays open.
  const [vandaag, setVandaag] = useState(() => isoDag());
  useEffect(() => { const t = setInterval(() => setVandaag(isoDag()), 60e3); return () => clearInterval(t); }, []);

  const maandag = isoPlus(maandagVan(vandaag), week * 7);
  const dagen = Array.from({ length: 7 }, (_, n) => isoPlus(maandag, n));
  const laatste = isoPlus(vandaag, AGENDA_VOORUIT);
  const toevoegen = a?.toevoegen ?? { kan: true, waar: 'de agenda' };
  const kan = toevoegen.kan;

  const weekNaam = week === 0 ? 'Deze week' : week === 1 ? 'Volgende week' : `Over ${week} weken`;

  function nieuw(datum: string) {
    router.push({ pathname: '/afspraak', params: { datum } });
  }

  async function doe(pad: string, i: AgendaItem, klaar: string) {
    if (!i.id) return;
    setWerk(i.id); setMelding(null);
    try { setData(await hub<Agenda>(pad, { id: i.id })); setMelding({ tekst: klaar }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    setWerk(null);
  }

  function kies(i: AgendaItem) {
    const wie = `${groot(datumLang(i.datum))}, ${i.heleDag ? 'hele dag' : `om ${i.tijd}`}`;
    if (i.wisbaar) {
      Alert.alert(`${i.titel} weghalen?`, `${wie}. De afspraak verdwijnt uit de agenda en van het scherm.`, [
        { text: 'Annuleren', style: 'cancel' },
        { text: 'Weghalen', style: 'destructive', onPress: () => void doe('/api/beheer/agenda/weg', i, `${i.titel} is weggehaald.`) },
      ]);
    } else if (i.verstopt) {
      Alert.alert(`${i.titel} terugzetten?`, `${wie}. Deze afspraak is verstopt op het scherm.`, [
        { text: 'Annuleren', style: 'cancel' },
        { text: 'Terugzetten', onPress: () => void doe('/api/beheer/agenda/terug', i, `${i.titel} staat weer op het scherm.`) },
      ]);
    } else {
      Alert.alert(`${i.titel} verstoppen?`, `${wie}. Deze afspraak komt uit ${a?.bron ?? 'een gekoppelde agenda'} en kan hier niet weg. Verstoppen haalt hem alleen van het scherm.`, [
        { text: 'Annuleren', style: 'cancel' },
        { text: 'Verstoppen', style: 'destructive', onPress: () => void doe('/api/beheer/agenda/verstop', i, `${i.titel} staat niet meer op het scherm.`) },
      ]);
    }
  }

  const items = a?.items ?? [];
  const aantalDezeWeek = items.filter((i) => i.datum >= dagen[0] && i.datum <= dagen[6]).length;

  return (
    <Pagina titel="Agenda" vernieuw={vernieuw} bezig={bezig && !!a}
      actie={kan ? { label: 'Afspraak toevoegen', icon: 'plus', onPress: () => nieuw(week === 0 ? vandaag : dagen[0] > laatste ? laatste : dagen[0]) } : undefined}>
      <View style={st.weekRij}>
        <RondeKnop icon="back" label="Vorige week" speel="terug" uit={week === 0} onPress={() => setWeek((w) => Math.max(0, w - 1))} />
        <View style={st.weekTekst} accessible accessibilityLabel={`${weekNaam}, ${datumKort(dagen[0])} tot en met ${datumKort(dagen[6])}`}>
          <T v="headline">{weekNaam}</T>
          <T v="footnote" kleur={C.muted}>{datumKort(dagen[0])} – {datumKort(dagen[6])}</T>
        </View>
        <RondeKnop icon="chevron" label="Volgende week" uit={week >= WEKEN - 1} onPress={() => setWeek((w) => Math.min(WEKEN - 1, w + 1))} />
      </View>

      {!a && bezig ? <Card><SkeletRijen aantal={4} /></Card> : null}
      <Melding tekst={!a ? fout : null} fout />

      {a && !kan ? (
        <Card>
          <T v="headline">Afspraken toevoegen kan nog niet</T>
          <T v="subhead" kleur={C.muted}>{toevoegen.uitleg ?? 'Deze agenda kan alleen gelezen worden.'}</T>
          {toevoegen.opnieuwKoppelen ? <Button label="Google Agenda opnieuw koppelen" stijl="tinted" onPress={() => router.push('/google')} /> : null}
        </Card>
      ) : null}

      <Melding tekst={melding?.tekst} fout={melding?.fout} />

      {a ? dagen.map((dag) => {
        const vanDag = items.filter((i) => i.datum === dag);
        const voorbij = dag < vandaag;
        const teVer = dag > laatste;
        const titel = `${groot(datumLang(dag))}${dag === vandaag ? ' · vandaag' : ''}`;
        if (voorbij && !vanDag.length) return null;
        return (
          <Groep key={dag} titel={titel} metIcoon={false}
            voet={teVer ? 'Zo ver vooruit staat nog niets op het scherm. Dat kan vanaf twee weken van tevoren.' : undefined}>
            {vanDag.map((i, n) => (
              <GroepRij key={i.id ?? n} titel={i.titel} onPress={werk ? undefined : () => kies(i)}
                sub={[tijdTekst(i), i.locatie, i.verstopt ? 'verstopt op het scherm' : ''].filter(Boolean).join(' · ')} />
            ))}
            {!vanDag.length && (teVer || !kan) ? <GroepRij titel="Niets gepland" /> : null}
            {kan && !voorbij && !teVer ? (
              <GroepRij titel={vanDag.length ? 'Nog een afspraak' : 'Afspraak toevoegen'} icon="plus" speel="plus" onPress={() => nieuw(dag)} />
            ) : null}
          </Groep>
        );
      }) : null}

      {a ? (
        <T v="footnote" kleur={C.muted} style={st.voet}>
          {aantalDezeWeek === 1 ? '1 afspraak' : `${aantalDezeWeek} afspraken`} in deze week.
          {kan ? ` Nieuwe afspraken komen in ${toevoegen.waar}.` : ''}
        </T>
      ) : null}
    </Pagina>
  );
}

const st = StyleSheet.create({
  weekRij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  weekTekst: { flex: 1, alignItems: 'center' },
  voet: { paddingHorizontal: Space.lg },
});
