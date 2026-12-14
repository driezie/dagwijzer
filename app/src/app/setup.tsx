import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInRight, FadeOutLeft, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Melding, T, Veld } from '@/components/ui';
import { Button, IconTile } from '@/components/ui/kit';
import type { IconName } from '@/components/ui/icon';
import { C, Radius, Space, stijlen } from '@/constants/theme';
import { hub } from '@/lib/api';
import { zetPushAan } from '@/lib/push';
import { getSessie, werkSessieBij } from '@/lib/session';

// Short setup right after pairing: one question per page. Name, notifications, done.
// The owner of a new screen first says who the screen is for. Every page can be skipped; everything can be
// changed later under Instellingen.
type Stap = 'voorWie' | 'naam' | 'meldingen' | 'klaar';
const binnen = FadeInRight.duration(320).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);
const weg = FadeOutLeft.duration(200).reduceMotion(ReduceMotion.System);

export default function Setup() {
  const insets = useSafeAreaInsets();
  // Read once: the session's nieuwScherm stays true until setup is done
  const [nieuw] = useState(() => !!getSessie()?.nieuwScherm);
  const stappen: Stap[] = nieuw ? ['voorWie', 'naam', 'meldingen', 'klaar'] : ['naam', 'meldingen', 'klaar'];
  const [i, setI] = useState(0);
  const stap = stappen[i];
  const [voorWie, setVoorWie] = useState('');
  const [naam, setNaam] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const verder = () => { setFout(null); setI((n) => Math.min(n + 1, stappen.length - 1)); };

  async function bewaarVoorWie() {
    const n = voorWie.trim();
    if (!n) return setFout('Vul een naam in, of tik op Overslaan.');
    setBezig(true); setFout(null);
    try { await hub('/api/beheer/profiel', { naam: n }); verder(); }
    catch (e) { setFout((e as Error).message); }
    finally { setBezig(false); }
  }

  async function bewaarNaam() {
    const n = naam.trim();
    if (!n) return setFout('Vul je naam in, of tik op Overslaan.');
    setBezig(true); setFout(null);
    // The hub learns the name too, so others see who this phone is; a hub without that route keeps the old name
    await hub('/api/app/naam', { naam: n }).catch(() => {});
    await werkSessieBij({ naam: n });
    setBezig(false);
    verder();
  }

  async function meldingenAan() {
    setBezig(true); setFout(null);
    try {
      await zetPushAan({ antwoord: true, gelezen: true, storing: true, batterij: false, foto: true });
      verder();
    } catch (e) {
      setFout((e as Error).message);
    } finally {
      setBezig(false);
    }
  }

  async function klaar() {
    if (nieuw) {
      // The new screen keeps showing its onboarding until this call; then it starts Dagwijzer
      setBezig(true); setFout(null);
      try { await hub('/api/beheer/scherm/klaar', {}); }
      catch (e) { setFout((e as Error).message); setBezig(false); return; }
    }
    await werkSessieBij({ ingesteld: true, nieuwScherm: false });
  }
  const wie = voorWie.trim() || 'oma';
  const ikNaam = getSessie()?.naam;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[st.pagina, { paddingTop: insets.top + Space.lg, paddingBottom: insets.bottom + Space.xl }]}
        keyboardShouldPersistTaps="handled">
        <View style={st.voortgang} accessibilityLabel={`Stap ${i + 1} van ${stappen.length}`}>
          {stappen.map((s, n) => (
            <View key={s} style={[st.streep, { backgroundColor: n <= i ? C.primary : C.border }]} />
          ))}
        </View>
        <T v="footnote" kleur={C.muted} style={{ marginTop: Space.sm }}>Stap {i + 1} van {stappen.length}</T>

        <Animated.View key={stap} entering={binnen} exiting={weg} style={st.inhoud}>
          {stap === 'voorWie' ? (
            <>
              <Kop icon="check" kleur="okInk" bg="okBg" titel="Het scherm is ingesteld"
                tekst="Jij bent de eigenaar. Je kunt straks familie uitnodigen. Eerst een paar korte vragen." />
              <Veld label="Voor wie is het scherm?" value={voorWie} onChangeText={setVoorWie} placeholder="Bijvoorbeeld Oma Truus" autoFocus
                autoComplete="off" maxLength={40} returnKeyType="next" onSubmitEditing={() => void bewaarVoorWie()}
                uitleg="Die naam staat op het scherm en in de app." style={{ fontSize: 20 }} />
            </>
          ) : stap === 'naam' ? (
            <>
              {nieuw ? null : (
                <Kop icon="check" kleur="okInk" bg="okBg" titel="Gekoppeld" tekst="Deze telefoon is verbonden met de fotolijst van oma. Nog twee korte vragen." />
              )}
              <Veld label="Hoe heet je?" value={naam} onChangeText={setNaam} placeholder="Bijvoorbeeld Sanne" autoFocus
                autoComplete="given-name" textContentType="givenName" maxLength={40} returnKeyType="next"
                onSubmitEditing={() => void bewaarNaam()} uitleg={`Zo ziet ${wie} van wie een bericht komt.`} style={{ fontSize: 20 }} />
            </>
          ) : stap === 'meldingen' ? (
            <Kop icon="bell" titel="Meldingen aanzetten?"
              tekst={`Je krijgt een melding als ${wie} je bericht gelezen heeft of erop antwoordt, en als het scherm niet bereikbaar is.`} />
          ) : (
            <>
              <Kop icon="heart" kleur="okInk" bg="okBg" titel={`Alles staat klaar${ikNaam && ikNaam !== 'Telefoon' ? `, ${ikNaam}` : ''}`}
                tekst={nieuw ? 'Tik op Beginnen, dan start nu en zo op het scherm. Dit kun je daarna doen.' : 'Dit kun je nu doen.'} />
              <View style={st.lijst}>
                {nieuw ? <Tip icon="phone" tekst="Nodig familie uit, onder Instellingen" /> : null}
                <Tip icon="chat" tekst={`Stuur ${wie} een bericht, met antwoordknoppen`} />
                <Tip icon="photo" tekst="Zet foto's op het scherm" />
                <Tip icon="clock" tekst="Houd de routines en de agenda bij" laatste />
              </View>
            </>
          )}
          <Melding tekst={fout} fout />
        </Animated.View>

        <View style={st.knoppen}>
          {stap === 'voorWie' ? (
            <>
              <Button label="Verder" onPress={() => void bewaarVoorWie()} bezig={bezig} />
              <Overslaan onPress={verder} />
            </>
          ) : stap === 'naam' ? (
            <>
              <Button label="Verder" onPress={() => void bewaarNaam()} bezig={bezig} />
              <Overslaan onPress={verder} />
            </>
          ) : stap === 'meldingen' ? (
            <>
              <Button label="Meldingen aanzetten" icon="bell" onPress={() => void meldingenAan()} bezig={bezig} />
              <Overslaan label="Niet nu" onPress={verder} />
            </>
          ) : (
            <Button label="Beginnen" onPress={() => void klaar()} bezig={bezig} />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Kop({ icon, titel, tekst, kleur = 'primary', bg = 'primarySoft' }: {
  icon: IconName; titel: string; tekst: string; kleur?: 'primary' | 'okInk'; bg?: 'primarySoft' | 'okBg';
}) {
  return (
    <View style={{ gap: Space.sm }}>
      <Animated.View entering={FadeIn.delay(120).duration(300).reduceMotion(ReduceMotion.System)}>
        <IconTile icon={icon} kleur={kleur} bg={bg} size={64} />
      </Animated.View>
      <T v="largeTitle" accessibilityRole="header" style={{ marginTop: Space.md }}>{titel}</T>
      <T v="body" kleur={C.muted}>{tekst}</T>
    </View>
  );
}

function Tip({ icon, tekst, laatste }: { icon: IconName; tekst: string; laatste?: boolean }) {
  return (
    <View style={[st.tip, !laatste && st.tipLijn]}>
      <IconTile icon={icon} />
      <T v="body" style={{ flex: 1 }}>{tekst}</T>
    </View>
  );
}

function Overslaan({ label = 'Overslaan', onPress }: { label?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={st.overslaan}>
      <T v="headline" kleur={C.primary}>{label}</T>
    </Pressable>
  );
}

const st = stijlen(() => ({
  pagina: { flexGrow: 1, paddingHorizontal: Space.xl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  voortgang: { flexDirection: 'row', gap: Space.xs },
  streep: { flex: 1, height: 4, borderRadius: 2 },
  inhoud: { flex: 1, marginTop: Space.xxl, gap: Space.xl },
  lijst: { backgroundColor: C.surface, borderRadius: Radius.lg, paddingHorizontal: Space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
  tip: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md },
  tipLijn: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.separator },
  knoppen: { gap: Space.xs, marginTop: Space.xl },
  overslaan: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
}));
