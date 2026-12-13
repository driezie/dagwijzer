import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInRight, FadeOutLeft, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Melding, T, Veld } from '@/components/ui';
import { Button, IconTile } from '@/components/ui/kit';
import type { IconName } from '@/components/ui/icon';
import { C, Radius, Space } from '@/constants/theme';
import { hub } from '@/lib/api';
import { zetPushAan } from '@/lib/push';
import { getSessie, werkSessieBij } from '@/lib/session';

// Short setup right after pairing: one question per page. Name, notifications, done.
// Every page can be skipped; everything can be changed later under Meer.
const STAPPEN = 3;
const binnen = FadeInRight.duration(320).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);
const weg = FadeOutLeft.duration(200).reduceMotion(ReduceMotion.System);

export default function Setup() {
  const insets = useSafeAreaInsets();
  const [stap, setStap] = useState(0);
  const [naam, setNaam] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const verder = () => { setFout(null); setStap((s) => s + 1); };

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

  const klaar = () => void werkSessieBij({ ingesteld: true });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[st.pagina, { paddingTop: insets.top + Space.lg, paddingBottom: insets.bottom + Space.xl }]}
        keyboardShouldPersistTaps="handled">
        <View style={st.voortgang} accessibilityLabel={`Stap ${stap + 1} van ${STAPPEN}`}>
          {Array.from({ length: STAPPEN }, (_, i) => (
            <View key={i} style={[st.streep, { backgroundColor: i <= stap ? C.primary : C.border }]} />
          ))}
        </View>
        <T v="footnote" kleur={C.muted} style={{ marginTop: Space.sm }}>Stap {stap + 1} van {STAPPEN}</T>

        <Animated.View key={stap} entering={binnen} exiting={weg} style={st.inhoud}>
          {stap === 0 ? (
            <>
              <Kop icon="check" kleur="okInk" bg="okBg" titel="Gekoppeld" tekst="Deze telefoon is verbonden met de fotolijst van oma. Nog twee korte vragen." />
              <Veld label="Hoe heet je?" value={naam} onChangeText={setNaam} placeholder="Bijvoorbeeld Sanne" autoFocus
                autoComplete="given-name" textContentType="givenName" maxLength={40} returnKeyType="next"
                onSubmitEditing={() => void bewaarNaam()} uitleg="Zo ziet oma van wie een bericht komt." style={{ fontSize: 20 }} />
            </>
          ) : stap === 1 ? (
            <Kop icon="bell" titel="Meldingen aanzetten?" tekst="Je krijgt een melding als oma je bericht gelezen heeft of erop antwoordt, en als de fotolijst niet bereikbaar is." />
          ) : (
            <>
              <Kop icon="heart" kleur="okInk" bg="okBg" titel={`Alles staat klaar${getSessie()?.naam && getSessie()?.naam !== 'Telefoon' ? `, ${getSessie()?.naam}` : ''}`}
                tekst="Dit kun je nu doen." />
              <View style={st.lijst}>
                <Tip icon="chat" tekst="Stuur oma een bericht, met antwoordknoppen" />
                <Tip icon="photo" tekst="Zet foto's op de fotolijst" />
                <Tip icon="clock" tekst="Houd het dagritme en de agenda bij" laatste />
              </View>
            </>
          )}
          <Melding tekst={fout} fout />
        </Animated.View>

        <View style={st.knoppen}>
          {stap === 0 ? (
            <>
              <Button label="Verder" onPress={() => void bewaarNaam()} bezig={bezig} />
              <Overslaan onPress={verder} />
            </>
          ) : stap === 1 ? (
            <>
              <Button label="Meldingen aanzetten" icon="bell" onPress={() => void meldingenAan()} bezig={bezig} />
              <Overslaan label="Niet nu" onPress={verder} />
            </>
          ) : (
            <Button label="Beginnen" onPress={klaar} />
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
    <View style={{ gap: Space.sm, marginBottom: Space.xl }}>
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

const st = StyleSheet.create({
  pagina: { flexGrow: 1, paddingHorizontal: Space.xl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  voortgang: { flexDirection: 'row', gap: Space.xs },
  streep: { flex: 1, height: 4, borderRadius: 2 },
  inhoud: { flex: 1, marginTop: Space.xxl },
  lijst: { backgroundColor: C.surface, borderRadius: Radius.lg, paddingHorizontal: Space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
  tip: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md },
  tipLijn: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.separator },
  knoppen: { gap: Space.xs, marginTop: Space.xl },
  overslaan: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
