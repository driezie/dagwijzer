import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Melding, T } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Icon } from '@/components/ui/icon';
import { Button, Card, Knoppen } from '@/components/ui/kit';
import { Pagina } from '@/components/ui/pagina';
import { SkeletRijen } from '@/components/ui/skelet';
import { C } from '@/constants/theme';
import { hub, useHub } from '@/lib/api';
import type { Status } from '@/lib/types';

type Google = {
  mogelijk: boolean; gekoppeld: boolean; email?: string;
  /** Chosen calendar ids; 'primary' is the main calendar of the account. */
  agendas?: string[];
  lijst?: { id: string; naam: string; hoofd: boolean }[];
  /** The link may add and remove appointments; false for links from before that, missing on older hubs. */
  schrijven?: boolean;
  fout?: string;
};

// Link a Google account to this household, so its appointments come onto the screen and the photo frame.
// Any phone in the household may link or unlink it. The hub opens Google in the browser and keeps the
// account to this household only.
export default function GoogleScherm() {
  const { data: g, fout, bezig, vernieuw } = useHub<Google>('/api/beheer/google');
  const { data: s } = useHub<Status>('/api/beheer/status');
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const [werk, setWerk] = useState(false);

  async function koppel() {
    setMelding(null); setWerk(true);
    try {
      // dagwijzer://agenda in a build; exp://…/--/agenda in Expo Go (the hub allows that only with APP_DEV=aan)
      const terug = Linking.createURL('agenda');
      const { adres } = await hub<{ adres: string }>('/api/beheer/google/koppel', { terug });
      const r = await WebBrowser.openAuthSessionAsync(adres, terug);
      if (r.type !== 'success') return;
      const q = Linking.parse(r.url).queryParams;
      if (q?.agenda === 'gekoppeld') setMelding({ tekst: 'Google Agenda is gekoppeld. De afspraken staan binnen een paar minuten op de fotolijst.' });
      else setMelding({ tekst: 'Koppelen met Google lukte niet. Probeer het opnieuw.', fout: true });
      await vernieuw();
    } catch (e) {
      setMelding({ tekst: (e as Error).message, fout: true });
    } finally {
      setWerk(false);
    }
  }

  function vraagOntkoppel() {
    Alert.alert('Google Agenda ontkoppelen?', `De afspraken van ${g?.email ?? 'dit account'} verdwijnen van het scherm en de fotolijst. Je kunt later opnieuw koppelen.`, [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Ontkoppelen', style: 'destructive', onPress: () => void ontkoppel() },
    ]);
  }
  async function ontkoppel() {
    setMelding(null);
    try { await hub('/api/beheer/google/ontkoppel', {}); setMelding({ tekst: 'Google Agenda is ontkoppeld.' }); await vernieuw(); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  const gekozen = new Set(g?.agendas ?? ['primary']);
  const aan = (a: { id: string; hoofd: boolean }) => gekozen.has(a.id) || (a.hoofd && gekozen.has('primary'));
  async function wissel(a: { id: string; hoofd: boolean }) {
    const ids = (g?.lijst ?? []).filter((x) => (x.id === a.id ? !aan(x) : aan(x))).map((x) => x.id);
    if (!ids.length) return setMelding({ tekst: 'Laat minstens één agenda aan staan.', fout: true });
    setMelding(null);
    try { await hub('/api/beheer/google/agendas', { ids }); await vernieuw(); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <Pagina titel="Google Agenda" terug vernieuw={vernieuw} bezig={bezig && !!g}
      intro="Koppel een Google-account, dan komen de afspraken vanzelf op het scherm en de fotolijst. Alleen dit gezin ziet ze.">
      {!g && bezig ? <Card><SkeletRijen aantal={2} /></Card> : null}
      {!g ? <Melding tekst={fout} fout /> : null}
      {g && !g.mogelijk && !g.gekoppeld ? <Melding tekst="Google Agenda koppelen kan nog niet op deze server." /> : null}
      {g && !g.gekoppeld && g.mogelijk ? (
        <Card>
          <T v="headline">Nog geen Google-account gekoppeld</T>
          {s?.agenda.bron ? <T v="subhead" kleur={C.muted}>Nu komt de agenda binnen via {s.agenda.bron}. Koppel je Google, dan komt die agenda ervoor in de plaats.</T> : null}
          <Button label="Google-account koppelen" onPress={() => void koppel()} bezig={werk} />
        </Card>
      ) : null}
      {g?.gekoppeld ? (
        <>
          {g.schrijven === false ? (
            <Card>
              <T v="headline">Afspraken toevoegen vanuit de app</T>
              <T v="subhead" kleur={C.muted}>Koppel Google nog een keer en geef toestemming om afspraken te bekijken en te bewerken. Dan kun je bij Agenda zelf afspraken toevoegen en weghalen.</T>
              <Button label="Opnieuw koppelen" onPress={() => void koppel()} bezig={werk} />
            </Card>
          ) : null}
          <Groep titel="Gekoppeld account">
            <GroepRij titel={g.email ?? 'Google-account'} sub="De afspraken komen binnen" icon="calendar" />
          </Groep>
          {g.lijst?.length ? (
            <Groep titel="Welke agenda's" voet="Tik om een agenda aan of uit te zetten.">
              {g.lijst.map((a) => (
                <GroepRij key={a.id} titel={a.naam} sub={a.hoofd ? 'Hoofdagenda' : undefined} onPress={() => void wissel(a)}
                  rechts={aan(a) ? <Icon name="check" size={20} kleur="primary" label="Staat aan" /> : <T v="footnote" kleur={C.muted}>uit</T>} />
              ))}
            </Groep>
          ) : null}
          {g.fout ? <Melding tekst={`De agenda's ophalen lukte niet: ${g.fout}`} fout /> : null}
          <Knoppen>
            <Button label="Ontkoppelen" stijl="bordered" onPress={vraagOntkoppel} />
          </Knoppen>
        </>
      ) : null}
      <Melding tekst={melding?.tekst ?? null} fout={melding?.fout} />
    </Pagina>
  );
}
