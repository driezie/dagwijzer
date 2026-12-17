import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BerichtKaart } from '@/components/bericht-kaart';
import { Melding, T } from '@/components/ui';
import { Beweeg } from '@/components/ui/motion';
import { Avatar } from '@/components/ui/avatar';
import { Glas, useMelkglas } from '@/components/ui/glas';
import { Icon, type IconName } from '@/components/ui/icon';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Button, Card, IconTile, LinkButton, Section } from '@/components/ui/kit';
import { SkeletHeld } from '@/components/ui/skelet';
import { RondeKnop } from '@/components/ui/balk';
import { HeroScreen } from '@/components/ui/screen';
import { kiesTik, useIndruk, useSpeel } from '@/components/ui/tik';
import { C, Radius, Size, Space, stijlen } from '@/constants/theme';
import { beeldBron, opdracht, useHub } from '@/lib/api';
import { dagVan, geleden, uur } from '@/lib/format';
import { gebeurtenissen, isNieuw, useGezien } from '@/lib/logboek';
import { laadProfiel, useProfiel, useProfielGeladen } from '@/lib/profiel';
import { useNu } from '@/lib/nu';
import { laadRitme, useRitme } from '@/lib/ritme';
import type { Agenda, Fotos, Moment, Status } from '@/lib/types';

const tz = 'Europe/Amsterdam';
const vandaagTekst = (nu: Date) => new Intl.DateTimeFormat('nl-NL', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(nu);
/** Touched this recently counts as "recent": shown in green. */
const RECENT = 15 * 60e3;
/** When oma last touched the screen, in minutes or hours: "Laatst actief 5 minuten geleden". */
function actiefTekst(t: number | null | undefined, nu: Date) {
  // A hub from before taps were logged sends no field at all: then just the date, never a wrong "no activity"
  if (t === undefined) { const d = vandaagTekst(nu); return d.charAt(0).toUpperCase() + d.slice(1); }
  if (!t) return 'Nog geen activiteit op het scherm';
  const m = Math.floor((nu.getTime() - t) / 60e3);
  if (m < 1) return 'Zojuist actief op het scherm';
  if (m < 60) return `Laatst actief ${m === 1 ? '1 minuut' : `${m} minuten`} geleden`;
  const u = Math.floor(m / 60);
  if (u < 24) return `Laatst actief ${u} uur geleden`;
  return `Laatst actief ${geleden(t)}`;
}

/** Today's weekday (0 = Sunday) and time "HH:MM", in Amsterdam time. */
function dagEnTijd(nuDatum: Date) {
  const d = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(nuDatum);
  return {
    dag: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(d.find((p) => p.type === 'weekday')?.value ?? ''),
    tijd: `${d.find((p) => p.type === 'hour')?.value}:${d.find((p) => p.type === 'minute')?.value}`,
  };
}

type Punt = { sleutel: string; titel: string; tijd: string | null; sub?: string; soort: 'afspraak' | 'routine' };
/** Everything on the screen today, as on the frame: appointments and routines together, whole-day first, then by time. */
function vandaagLijst(agenda: Agenda | null, ritme: Moment[] | undefined, nuDatum: Date): Punt[] {
  const vandaag = dagVan(nuDatum), { dag } = dagEnTijd(nuDatum);
  const afspraken: Punt[] = (agenda?.items ?? []).filter((i) => i.datum === vandaag && !i.verstopt).map((i, n) => ({
    sleutel: `a${i.id ?? n}`, titel: i.titel, tijd: i.heleDag ? null : i.tijd, soort: 'afspraak',
    sub: [i.eindTijd && !i.heleDag ? `Tot ${i.eindTijd}` : null, i.locatie || null].filter(Boolean).join(', ') || undefined,
  }));
  const routines: Punt[] = (ritme ?? []).filter((m) => !m.dagen?.length || m.dagen.includes(dag))
    .map((m, n) => ({ sleutel: `r${n}`, titel: m.titel, tijd: m.tijd, sub: m.hint || undefined, soort: 'routine' }));
  return [...afspraken, ...routines].sort((a, b) => (a.tijd ?? '').localeCompare(b.tijd ?? ''));
}

/** The next moment of the daily routine still to come today (Amsterdam time). */
function volgendMoment(ritme: Moment[] | undefined, nuDatum: Date) {
  if (!ritme?.length) return null;
  const { dag, tijd: nu } = dagEnTijd(nuDatum);
  return [...ritme]
    .filter((m) => (!m.dagen?.length || m.dagen.includes(dag)) && m.tijd > nu)
    .sort((a, b) => a.tijd.localeCompare(b.tijd))[0] ?? null;
}

// Home, in the style of Pootpad's Vandaag: the newest photo big on top with a greeting in its faded
// bottom, right under it the four main things to do, then the message for oma and what comes next.
// A card about the frame only shows when it cannot be reached.
export default function Vandaag() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const { data: f, vernieuw: fotosVernieuw } = useHub<Fotos>('/api/beheer/fotos');
  const { data: agenda, vernieuw: agendaVernieuw } = useHub<Agenda>('/api/beheer/agenda', 60000);
  const { ritme } = useRitme();
  const profiel = useProfiel();
  const profielKlaar = useProfielGeladen();
  const nu = useNu();
  const gezien = useGezien();
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useFocusEffect(useCallback(() => { if (!ritme) void laadRitme(); void laadProfiel(); }, [ritme]));

  const lb = s?.laatsteBericht;
  const fotos = f?.fotos ?? [];
  // The newest photos take turns on top, newest first (at most 12, so it stays light).
  const heldFotos = fotos.slice(0, 12).map((x) => beeldBron(`/api/beheer/foto/${x.id}.jpg`)).filter((b) => !!b);
  const volgende = volgendMoment(ritme?.ritme, nu);
  const vandaagPunten = vandaagLijst(agenda, ritme?.ritme, nu);
  const nuTijd = dagEnTijd(nu).tijd;
  const aan = s ? s.lijst.online : null;
  const recent = !!s?.laatsteBediening && nu.getTime() - s.laatsteBediening < RECENT;
  const slaapt = !!s?.lijst.slaapTot && s.lijst.slaapTot > nu.getTime();
  // Log lines that came in since the log was last open on this phone: a green dot on the bell.
  const nieuw = gebeurtenissen(s).filter((g) => isNieuw(g, gezien)).length;

  async function doe(actie: () => Promise<unknown>, klaar: string) {
    setMelding(null);
    try { await actie(); setMelding({ tekst: klaar }); void vernieuw(); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <HeroScreen
      titel="Vandaag"
      fotos={heldFotos}
      vernieuw={() => { void vernieuw(); void fotosVernieuw(); void agendaVernieuw(); void laadRitme(); void laadProfiel(true); }}
      bezig={bezig && !!s}
      rechts={
        <View style={st.kopKnoppen}>
          {/* Frame offline: a yellow round button with the crossed-out wifi, straight to the help page. */}
          {/* Asleep for the night: a calm tag with the moon, the same height as the buttons, instead of the warning */}
          {slaapt ? (
            <Glas style={st.slaap}>
              <View style={st.slaapRij} accessible accessibilityLabel={`De fotolijst staat in de slaapstand tot ${uur(s!.lijst.slaapTot!)}`}>
                <Icon name="moon" size={18} kleur="primary" />
                <T v="subhead" kleur={C.ink}>Slaapstand actief</T>
              </View>
            </Glas>
          ) : aan === false ? (
            <RondeKnop icon="wifiOff" waarschuw speel="wiebel" onPress={() => router.push('/onderhoud')}
              label={`De fotolijst is niet bereikbaar.${s?.lijst.laatst ? ` Laatst gezien ${geleden(s.lijst.laatst)}.` : ''} Tik voor hulp.`} />
          ) : null}
          <RondeKnop icon="bell" speel="wiebel" stip={nieuw > 0} stipKleur="groen" onPress={() => router.push('/logboek')}
            label={nieuw ? `Logboek, ${nieuw === 1 ? '1 nieuwe melding' : `${nieuw} nieuwe meldingen`}` : 'Logboek, wat er gebeurd is'} />
        </View>
      }
      overlay={!profielKlaar ? <SkeletHeld size={88} /> : (
        <Pressable onPress={() => router.push('/profiel')} accessibilityRole="button"
          accessibilityLabel={`${profiel.naam}. ${actiefTekst(s?.laatsteBediening, nu)}`} accessibilityHint="Naam en foto aanpassen" style={st.held}>
          <Avatar profiel={profiel} size={88} ring />
          <View style={st.tekst}>
            <T v="largeTitle" numberOfLines={1}>{profiel.naam}</T>
            {/* Touched in the last 15 minutes: the text in the calm green (ok colour), not the bright one */}
            {/* A new line crossfades in when the time changes, instead of jumping (transitions.dev, text swap) */}
            <Beweeg key={actiefTekst(s?.laatsteBediening, nu)}>
              <T v="subhead" kleur={recent ? C.okInk : C.muted}>{actiefTekst(s?.laatsteBediening, nu)}</T>
            </Beweeg>
          </View>
        </Pressable>
      )}>
      {fout && !s ? <Melding tekst={fout} fout /> : null}

      <View style={st.acties}>
        <Actie icon="calendar" titel="Agenda bekijken" primair onPress={() => router.navigate('/agenda')} />
        <Actie icon="camera2" titel="Foto toevoegen" onPress={() => router.push('/fotos')} />
        <Actie icon="live" titel="Meekijken" onPress={() => router.push('/live')} />
        <Actie icon="chat" titel="Bericht sturen" onPress={() => router.push('/berichten')} />
      </View>

      {/* Today at a glance, as on oma's screen: only to read; changing goes through Agenda bekijken (feedback 16 December 2026) */}
      {agenda || ritme ? (
        <Section titel={`Vandaag, ${vandaagTekst(nu)}`}>
          <Groep>
            {vandaagPunten.length ? vandaagPunten.map((p) => {
              const geweest = !!p.tijd && p.tijd < nuTijd;
              return (
                <GroepRij key={p.sleutel} titel={p.titel} icon={p.soort === 'afspraak' ? 'calendar' : 'clock'}
                  sub={[geweest ? 'Geweest' : null, p.sub].filter(Boolean).join(', ') || undefined}
                  waarde={p.tijd ?? 'Hele dag'} />
              );
            }) : <GroepRij titel="Niets gepland vandaag" />}
          </Groep>
          {/* Under the list, where it stands out more than in the heading (feedback 16 December 2026) */}
          <Button label="Hele agenda bekijken" stijl="tinted" icon="calendar" onPress={() => router.navigate('/agenda')} />
        </Section>
      ) : null}


      <Section titel="Bericht voor oma" actie={lb ? <LinkButton label="Nieuw" onPress={() => router.push('/berichten')} /> : undefined}>
        <BerichtKaart s={s} nieuw={() => router.push('/berichten')} weghalen={() => void doe(() => opdracht('bericht-weg'), 'Het bericht gaat van de fotolijst.')} />
      </Section>

      {volgende ? (
        <Beweeg key={`straks-${volgende.tijd}-${volgende.titel}`}>
        <Section titel="Straks" onPress={() => router.push('/ritme')} actie={<LinkButton label="Routines" onPress={() => router.push('/ritme')} />}>
          <Card onPress={() => router.push('/ritme')} label={`Om ${volgende.tijd}: ${volgende.titel}`} hint="Opent de routines">
            <View style={st.rij}>
              <IconTile icon="clock" kleur="opTegel" bg="zongeel" />
              <View style={st.tekst}>
                <T v="headline">{volgende.titel}</T>
                <T v="subhead" kleur={C.muted}>Om {volgende.tijd}{volgende.hint ? `, ${volgende.hint}` : ''}</T>
              </View>
              <Icon name="chevron" size={14} kleur="muted" />
            </View>
          </Card>
        </Section>
        </Beweeg>
      ) : null}

      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </HeroScreen>
  );
}

/**
 * A big, plain button with an icon: the four main things to do. `primair` (the agenda, top left) is navy
 * with white text and a light blue tile, so the most used thing stands out.
 * The others are plain. Quiet, milk glass like the cards on this page, so they do not shout. Same tile size
 * and outline icons as those cards, so the icons sit in proportion with the text. The block presses in a
 * little under the finger and the icon plays a little move when tapped.
 */
function Actie({ icon, titel, onPress, primair }: { icon: IconName; titel: string; onPress: () => void; primair?: boolean }) {
  const { stijl, speel } = useSpeel(icon === 'camera2' ? 'kantel' : 'sprong');
  const druk = useIndruk(0.97);
  const melk = useMelkglas();
  return (
    <Animated.View style={[st.actieVak, druk.stijl]}>
      <Pressable onPress={() => { kiesTik(); speel(); onPress(); }} onPressIn={druk.in} onPressOut={druk.uit}
        accessibilityRole="button" accessibilityLabel={titel} style={[st.actie, primair ? st.primair : melk]}>
        <Animated.View style={[{ alignSelf: 'flex-start' }, stijl]}>
          {primair ? <IconTile icon={icon} kleur="opTegel" bg="lichtblauw" /> : <IconTile icon={icon} />}
        </Animated.View>
        <T v="headline" kleur={primair ? C.onActie : C.ink}>{titel}</T>
      </Pressable>
    </Animated.View>
  );
}

const st = stijlen(() => ({
  kopKnoppen: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  slaap: { height: Size.tap, borderRadius: Size.tap / 2 },
  slaapRij: { flex: 1, paddingHorizontal: Space.lg, flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  acties: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  actieVak: { flexBasis: '47%', flexGrow: 1 },
  actie: { flexGrow: 1, minHeight: 104, padding: Space.lg, gap: Space.md, borderRadius: Radius.glas, justifyContent: 'space-between' },
  primair: { backgroundColor: C.actie, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)' },
  held: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  rij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  tekst: { flex: 1, gap: Space.xs },
}));
