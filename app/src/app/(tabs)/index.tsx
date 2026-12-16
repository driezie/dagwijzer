import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BerichtKaart } from '@/components/bericht-kaart';
import { Melding, T } from '@/components/ui';
import { Beweeg } from '@/components/ui/motion';
import { Avatar } from '@/components/ui/avatar';
import { Icon, type IconName } from '@/components/ui/icon';
import { Card, IconTile, LinkButton, Section } from '@/components/ui/kit';
import { SkeletHeld } from '@/components/ui/skelet';
import { RondeKnop } from '@/components/ui/balk';
import { HeroScreen } from '@/components/ui/screen';
import { kiesTik, useSpeel } from '@/components/ui/tik';
import { C, Radius, Space, stijlen } from '@/constants/theme';
import { beeldBron, opdracht, useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import { gebeurtenissen, isNieuw, useGezien } from '@/lib/logboek';
import { laadProfiel, useProfiel, useProfielGeladen } from '@/lib/profiel';
import { useNu } from '@/lib/nu';
import { laadRitme, useRitme } from '@/lib/ritme';
import type { Fotos, Moment, Status } from '@/lib/types';

const tz = 'Europe/Amsterdam';
function groet(nu: Date) {
  const h = Number(new Intl.DateTimeFormat('nl-NL', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(nu));
  return h < 6 ? 'Goedenacht' : h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond';
}
const vandaagTekst = (nu: Date) => new Intl.DateTimeFormat('nl-NL', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(nu);

/** The next moment of the daily routine still to come today (Amsterdam time). */
function volgendMoment(ritme: Moment[] | undefined, nuDatum: Date) {
  if (!ritme?.length) return null;
  const d = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(nuDatum);
  const dag = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(d.find((p) => p.type === 'weekday')?.value ?? '');
  const nu = `${d.find((p) => p.type === 'hour')?.value}:${d.find((p) => p.type === 'minute')?.value}`;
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
  const { ritme } = useRitme();
  const profiel = useProfiel();
  const profielKlaar = useProfielGeladen();
  const nu = useNu();
  const gezien = useGezien();
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useFocusEffect(useCallback(() => { if (!ritme) void laadRitme(); void laadProfiel(); }, [ritme]));

  const lb = s?.laatsteBericht;
  const fotos = f?.fotos ?? [];
  const volgende = volgendMoment(ritme?.ritme, nu);
  const aan = s ? s.lijst.online : null;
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
      foto={fotos[0] ? beeldBron(`/api/beheer/foto/${fotos[0].id}.jpg`) : null}
      vernieuw={() => { void vernieuw(); void fotosVernieuw(); void laadRitme(); void laadProfiel(true); }}
      bezig={bezig && !!s}
      rechts={
        <View style={st.kopKnoppen}>
          {/* Frame offline: a yellow round button with the crossed-out wifi, straight to the help page. */}
          {aan === false ? (
            <RondeKnop icon="wifiOff" waarschuw speel="wiebel" onPress={() => router.push('/onderhoud')}
              label={`De fotolijst is niet bereikbaar.${s?.lijst.laatst ? ` Laatst gezien ${geleden(s.lijst.laatst)}.` : ''} Tik voor hulp.`} />
          ) : null}
          <RondeKnop icon="bell" speel="wiebel" stip={nieuw > 0} stipKleur="groen" onPress={() => router.push('/logboek')}
            label={nieuw ? `Logboek, ${nieuw === 1 ? '1 nieuwe melding' : `${nieuw} nieuwe meldingen`}` : 'Logboek, wat er gebeurd is'} />
        </View>
      }
      overlay={!profielKlaar ? <SkeletHeld size={88} /> : (
        <Pressable onPress={() => router.push('/profiel')} accessibilityRole="button"
          accessibilityLabel={`${profiel.naam}. ${groet(nu)}, ${vandaagTekst(nu)}`} accessibilityHint="Naam en foto aanpassen" style={st.held}>
          <Avatar profiel={profiel} size={88} ring />
          <View style={st.tekst}>
            <T v="largeTitle" numberOfLines={1}>{profiel.naam}</T>
            <T v="subhead" kleur={C.muted}>{groet(nu)}, {vandaagTekst(nu)}</T>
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
 * The others are plain. Quiet, in the same colours as the cards on
 * this page (surface with a hairline, the soft icon tile), so they do not shout. Same tile size and outline
 * icons as those cards, so the icons sit in proportion with the text. The icon plays a little move when tapped.
 */
function Actie({ icon, titel, onPress, primair }: { icon: IconName; titel: string; onPress: () => void; primair?: boolean }) {
  const { stijl, speel } = useSpeel(icon === 'camera2' ? 'kantel' : 'sprong');
  return (
    <Pressable onPress={() => { kiesTik(); speel(); onPress(); }} accessibilityRole="button" accessibilityLabel={titel}
      style={({ pressed }) => [st.actie, primair && st.primair, pressed && { opacity: 0.85 }]}>
      <Animated.View style={[{ alignSelf: 'flex-start' }, stijl]}>
        {primair ? <IconTile icon={icon} kleur="opTegel" bg="lichtblauw" /> : <IconTile icon={icon} />}
      </Animated.View>
      <T v="headline" kleur={primair ? C.onActie : C.ink}>{titel}</T>
    </Pressable>
  );
}

const st = stijlen(() => ({
  kopKnoppen: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  acties: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  actie: { flexBasis: '47%', flexGrow: 1, minHeight: 104, padding: Space.lg, gap: Space.md, borderRadius: Radius.xl,
    backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator, justifyContent: 'space-between' },
  primair: { backgroundColor: C.actie, borderColor: C.actie },
  held: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  rij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  tekst: { flex: 1, gap: Space.xs },
}));
