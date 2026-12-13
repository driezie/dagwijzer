import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Melding, T } from '@/components/ui';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { Avatar } from '@/components/ui/avatar';
import { Icon, type IconName } from '@/components/ui/icon';
import { Button, Card, Chip, IconTile, LinkButton, Section } from '@/components/ui/kit';
import { SkeletHeld, SkeletKaart } from '@/components/ui/skelet';
import { GroepKnop, KnopGroep } from '@/components/ui/balk';
import { HeroScreen } from '@/components/ui/screen';
import { kiesTik, useSpeel } from '@/components/ui/tik';
import { C, Radius, Space } from '@/constants/theme';
import { beeldBron, opdracht, useHub } from '@/lib/api';
import { geleden, uur } from '@/lib/format';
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
// bottom, then the two screens, the message for oma, what comes next and the latest photos.
export default function Vandaag() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const { data: f, vernieuw: fotosVernieuw } = useHub<Fotos>('/api/beheer/fotos');
  const { ritme } = useRitme();
  const profiel = useProfiel();
  const profielKlaar = useProfielGeladen();
  const nu = useNu();
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useFocusEffect(useCallback(() => { if (!ritme) void laadRitme(); void laadProfiel(); }, [ritme]));

  const lb = s?.laatsteBericht;
  const aw = s?.antwoord && lb && s.antwoord.id === lb.id ? s.antwoord : null;
  const gelezen = lb?.gelezen ?? null;
  const fotos = f?.fotos ?? [];
  const volgende = volgendMoment(ritme?.ritme, nu);
  const aan = s ? s.lijst.online : null;
  const statusTekst = aan === null ? 'Laden' : aan ? 'De fotolijst staat aan. Tik om mee te kijken.' : 'De fotolijst is niet bereikbaar. Tik voor hulp.';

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
        <KnopGroep>
          <GroepKnop icon="chat" label="Bericht sturen" speel="sprong" onPress={() => router.push('/bericht')} />
          <GroepKnop icon="bell" label="Meldingen" speel="wiebel" onPress={() => router.push('/meldingen')} />
        </KnopGroep>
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

      <Beweeg key={aan === null ? 'laden' : aan ? 'aan' : 'uit'}>
        {aan === null ? <SkeletKaart /> : (
        <Card toon={aan === false ? 'warnBg' : 'surface'} onPress={() => router.push(aan === false ? '/onderhoud' : '/live')}
          label={statusTekst} hint={aan === false ? 'Opent hulp bij problemen' : 'Kijk mee op de fotolijst'}>
          <View style={st.rij}>
            <IconTile icon={aan ? 'frame' : 'wifiOff'} kleur={aan ? 'okInk' : 'warnInk'} bg={aan ? 'okBg' : 'warnBg'} />
            <View style={st.tekst}>
              <T v="headline">{aan ? 'De fotolijst staat aan' : 'De fotolijst is niet bereikbaar'}</T>
              <T v="subhead" kleur={C.muted}>{aan ? 'Tik om mee te kijken' : `${s?.lijst.laatst ? `Laatst gezien ${geleden(s.lijst.laatst)}. ` : ''}Tik voor hulp`}</T>
            </View>
            <Icon name="chevron" size={14} kleur="muted" />
          </View>
        </Card>
        )}
      </Beweeg>

      <View style={st.acties}>
        <Actie icon="chat" titel="Bericht sturen" onPress={() => router.push('/bericht')} />
        <Actie icon="camera2" titel="Foto toevoegen" onPress={() => router.push('/fotos')} />
        <Actie icon="live" titel="Meekijken" onPress={() => router.push('/live')} />
        <Actie icon="clock" titel="Dagritme" onPress={() => router.push('/ritme')} />
      </View>

      <Section titel="Bericht voor oma" actie={lb ? <LinkButton label="Nieuw" onPress={() => router.push('/bericht')} /> : undefined}>
        <Lijst>
        <Beweeg key={!s ? 'laden' : lb?.id ?? 'geen-bericht'}>
        {!s ? <SkeletKaart /> : lb ? (
          <Card>
            <View style={st.rij}>
              <IconTile icon="chat" />
              <View style={st.tekst}>
                <T v="headline">&ldquo;{lb.tekst}&rdquo;</T>
                <T v="footnote" kleur={C.muted}>Van {lb.van}, {geleden(lb.tijd)}</T>
              </View>
            </View>
            <Beweeg key={aw ? 'antwoord' : gelezen ? 'gelezen' : 'ongelezen'}>
              {aw ? <Chip soort="ok" icon="heart" label={`Oma antwoordde "${aw.tekst}" om ${uur(aw.tijd)}`} />
                : gelezen ? <Chip soort="ok" label={`Gelezen om ${uur(gelezen.tijd)}`} />
                : <Chip soort="neutraal" label="Nog niet gelezen" />}
            </Beweeg>
            <Button label="Weghalen" stijl="bordered" klein onPress={() => void doe(() => opdracht('bericht-weg'), 'Het bericht gaat van de fotolijst.')} />
          </Card>
        ) : (
          <Card onPress={() => router.push('/bericht')} label="Er staat geen bericht op de fotolijst. Bericht sturen" hint="Opent een nieuw bericht">
            <View style={st.rij}>
              <IconTile icon="chat" />
              <View style={st.tekst}>
                <T v="headline">Geen bericht op de fotolijst</T>
                <T v="subhead" kleur={C.muted}>Tik om oma een bericht te sturen</T>
              </View>
              <Icon name="chevron" size={14} kleur="muted" />
            </View>
          </Card>
        )}
        </Beweeg>
        </Lijst>
      </Section>

      {volgende ? (
        <Beweeg key={`straks-${volgende.tijd}-${volgende.titel}`}>
        <Section titel="Straks" onPress={() => router.push('/ritme')} actie={<LinkButton label="Dagritme" onPress={() => router.push('/ritme')} />}>
          <Card onPress={() => router.push('/ritme')} label={`Om ${volgende.tijd}: ${volgende.titel}`} hint="Opent het dagritme">
            <View style={st.rij}>
              <IconTile icon="clock" bg="zongeel" />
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
 * A big, plain button with an icon: the four main things to do. Navy with white text and a light blue icon
 * tile, like the dark side of the screen at home. Same tile size and outline icons as the cards on this page,
 * so the icons sit in proportion with the text. The icon plays a little move when tapped.
 */
function Actie({ icon, titel, onPress }: { icon: IconName; titel: string; onPress: () => void }) {
  const { stijl, speel } = useSpeel(icon === 'clock' ? 'rond' : icon === 'camera2' ? 'kantel' : 'sprong');
  return (
    <Pressable onPress={() => { kiesTik(); speel(); onPress(); }} accessibilityRole="button" accessibilityLabel={titel}
      style={({ pressed }) => [st.actie, pressed && { opacity: 0.85 }]}>
      <Animated.View style={[{ alignSelf: 'flex-start' }, stijl]}><IconTile icon={icon} bg="lichtblauw" /></Animated.View>
      <T v="headline" kleur={C.onPrimary}>{titel}</T>
    </Pressable>
  );
}

const st = StyleSheet.create({
  acties: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  actie: { flexBasis: '47%', flexGrow: 1, minHeight: 104, padding: Space.lg, gap: Space.md, borderRadius: Radius.xl,
    backgroundColor: C.primary, justifyContent: 'space-between' },
  held: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  rij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  tekst: { flex: 1, gap: Space.xs },
});
