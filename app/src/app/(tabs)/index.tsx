import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { Avatar } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
import { Button, ButtonRij, Card, Chip, Group, IconTile, LinkButton, Row, Section } from '@/components/ui/kit';
import { HeaderButton, HeroScreen } from '@/components/ui/screen';
import { C, Radius, Space } from '@/constants/theme';
import { beeldBron, hub, opdracht, useHub } from '@/lib/api';
import { geleden, uur } from '@/lib/format';
import { laadProfiel, useProfiel } from '@/lib/profiel';
import { useNu } from '@/lib/nu';
import { laadRitme, useRitme } from '@/lib/ritme';
import { tabletInGebruik, type Fotos, type Moment, type Status } from '@/lib/types';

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
  const nu = useNu();
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useFocusEffect(useCallback(() => { if (!ritme) void laadRitme(); void laadProfiel(); }, [ritme]));

  const t = s?.tablet ?? {};
  const lb = s?.laatsteBericht;
  const aw = s?.antwoord && lb && s.antwoord.id === lb.id ? s.antwoord : null;
  // Read on the photo frame (on the message itself) or on the old tablet
  const gelezen = lb ? (lb.gelezen ?? (t.berichtGelezen?.id === lb.id ? t.berichtGelezen : null)) : null;
  const fotos = f?.fotos ?? [];
  const volgende = volgendMoment(ritme?.ritme, nu);
  const allesGoed = s ? s.lijst.online && (!tabletInGebruik(s) || s.online) : null;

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
      rechts={<>
        <HeaderButton icon="chat" label="Bericht sturen" onPress={() => router.push('/bericht')} />
        <HeaderButton icon="bell" label="Meldingen" onPress={() => router.push('/meldingen')} />
      </>}
      overlay={
        <Pressable onPress={() => router.push('/profiel')} accessibilityRole="button"
          accessibilityLabel={`${profiel.naam}. ${groet(nu)}, ${vandaagTekst(nu)}`} accessibilityHint="Naam en foto aanpassen" style={st.held}>
          <Avatar profiel={profiel} size={88} ring />
          <View style={st.tekst}>
            <T v="largeTitle" numberOfLines={1}>{profiel.naam}</T>
            <T v="subhead" kleur={C.muted}>{groet(nu)}, {vandaagTekst(nu)}</T>
          </View>
        </Pressable>
      }>
      {fout && !s ? <Melding tekst={fout} fout /> : null}

      <Section titel="Bij oma" actie={allesGoed === null ? null : <Chip soort={allesGoed ? 'ok' : 'mis'} label={allesGoed ? 'Alles werkt' : 'Let op'} />}>
        <Group>
          <Row
            icon="frame" tegel={{ bg: 'tegelGroen' }}
            titel="Fotolijst"
            sub={s ? (s.lijst.online ? `Online${s.lijst.nu ? `, toont ${s.lijst.nu}` : ''}` : s.lijst.laatst ? `Offline, gezien ${geleden(s.lijst.laatst)}` : 'Offline') : 'Laden…'}
            onPress={() => router.push('/live')}
            hint="Live meekijken op de fotolijst"
          />
          {s && tabletInGebruik(s) ? (
            <Row
              icon="scherm" tegel={{ bg: 'tegelBlauw' }}
              titel="Tablet"
              sub={s.online ? `Online${t.nu ? `, toont ${t.nu}` : ''}` : `Offline, gezien ${geleden(s.laatsteHartslag)}`}
              onPress={() => router.push('/onderhoud')}
              hint="Opent onderhoud van de tablet"
            />
          ) : null}
        </Group>
      </Section>

      <Section titel="Bericht voor oma" actie={<LinkButton label="Nieuw" onPress={() => router.push('/bericht')} />}>
        <Lijst>
        <Beweeg key={lb?.id ?? 'geen-bericht'}>
        {lb ? (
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
            <ButtonRij>
              <Button label="Nieuw bericht" stijl="tinted" onPress={() => router.push('/bericht')} />
              <Button label="Weghalen" stijl="bordered" onPress={() => void doe(() => opdracht('bericht-weg'), 'Het bericht gaat van het scherm.')} />
            </ButtonRij>
          </Card>
        ) : (
          <Card onPress={() => router.push('/bericht')} label="Er staat geen bericht op het scherm. Bericht sturen" hint="Opent een nieuw bericht">
            <View style={st.rij}>
              <IconTile icon="chat" />
              <View style={st.tekst}>
                <T v="headline">Geen bericht op het scherm</T>
                <T v="subhead" kleur={C.muted}>Stuur oma een groet of een vraag met antwoordknoppen.</T>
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
              <IconTile icon="clock" kleur="warnInk" bg="warnBg" />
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

      <Section titel="Foto's" onPress={() => router.push('/fotos')} actie={<LinkButton label="Alle" onPress={() => router.push('/fotos')} />}>
        {fotos.length ? (
          <Lijst>
          <View style={st.strip}>
            {[...fotos.slice(0, 4), ...Array(Math.max(0, 4 - fotos.length)).fill(null)].map((x: (typeof fotos)[number] | null, i) => x ? (
              <Beweeg key={x.id} style={st.vak}>
                <Pressable onPress={() => router.push('/fotos')} accessibilityRole="button"
                  accessibilityLabel={x.tekst ? `Foto: ${x.tekst}` : `Foto${x.van ? ` van ${x.van}` : ''}`} style={st.beeld}>
                  <Image source={beeldBron(`/api/beheer/foto/${x.id}.jpg`)} style={st.beeld} contentFit="cover" transition={200} />
                </Pressable>
              </Beweeg>
            ) : <Beweeg key={`leeg${i}`} style={[st.vak, st.leeg]}>{null}</Beweeg>)}
          </View>
          </Lijst>
        ) : null}
        <Button label="Foto toevoegen" stijl="tinted" icon="camera" onPress={() => router.push('/fotos')} />
      </Section>

      <Section titel="Snel">
        <Group>
          <Row icon="live" tegel={{ bg: 'tegelGroen' }} titel="Live meekijken" sub="Zie en bedien de fotolijst" onPress={() => router.push('/live')} />
          <Row icon="refresh" tegel={{ bg: 'tegelGrijs' }} titel="Fotolijst herladen" chevron={false}
            onPress={() => void doe(() => hub('/api/beheer/lijst/opdracht', { type: 'herladen' }), 'De fotolijst herlaadt binnen een minuut.')} />
          <Row icon="palette" tegel={{ bg: 'tegelPaars' }} titel="Kleurthema" sub="Kleuren van de fotolijst" onPress={() => router.push('/thema')} />
        </Group>
      </Section>

      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </HeroScreen>
  );
}

const st = StyleSheet.create({
  held: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  rij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  tekst: { flex: 1, gap: Space.xs },
  strip: { flexDirection: 'row', gap: Space.sm },
  vak: { flex: 1, aspectRatio: 1, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: C.soft },
  beeld: { width: '100%', height: '100%' },
  leeg: { backgroundColor: C.surfaceMuted, borderWidth: StyleSheet.hairlineWidth, borderColor: C.separator, borderStyle: 'dashed' },
});
