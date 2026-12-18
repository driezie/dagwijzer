// The bar for writing oma a message, fixed at the bottom of Berichten like in a chat app: above the tab bar, and
// on top of the keyboard while you type, so the choices and Versturen stay in reach with the keyboard open.
// - Two small choices sit above the text field: whether oma can answer, and how long it stays. Tapping one
//   shows its options in the bar itself (the keyboard stays open); picking one folds them away again.
// - The keyboard position comes from Reanimated (already in the app, so no new build is needed).
import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, TextInput, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';

import { Keuze, Melding, T } from '@/components/ui';
import { Glas } from '@/components/ui/glas';
import { Icon, type IconName } from '@/components/ui/icon';
import { Beweeg, schuif } from '@/components/ui/motion';
import { useTabRuimte } from '@/components/ui/tabbalk';
import { C, MaxWidth, Radius, Size, Space, stijlen } from '@/constants/theme';

export type Knoppen = 'geen' | 'janee' | 'eigen';
export type Staan = 'vandaag' | 'morgen' | 'week' | 'altijd';
export type Concept = { tekst: string; knoppen: Knoppen; eigen: string; staan: Staan };

const KNOPPEN: { waarde: Knoppen; label: string }[] = [
  { waarde: 'geen', label: 'Zonder antwoord' }, { waarde: 'janee', label: 'Ja of nee' }, { waarde: 'eigen', label: 'Eigen knoppen' },
];
const STAAN: { waarde: Staan; label: string }[] = [
  { waarde: 'vandaag', label: 'Vandaag' }, { waarde: 'morgen', label: 'Tot morgen' },
  { waarde: 'week', label: 'Een week' }, { waarde: 'altijd', label: 'Tot ik het weghaal' },
];
const labelVan = <W,>(l: { waarde: W; label: string }[], w: W) => l.find((o) => o.waarde === w)?.label ?? '';

/** The answer buttons oma gets: none, Ja and Nee, or your own (comma separated, at most four of 30 letters). */
export const optiesVan = (knoppen: Knoppen, eigen: string) => knoppen === 'janee' ? ['Ja', 'Nee']
  : knoppen === 'eigen' ? eigen.split(',').map((o) => o.trim()).filter(Boolean).slice(0, 4).map((o) => o.slice(0, 30)) : [];

export function BerichtSchrijven({ stuur, onHoogte, onConcept }: {
  /** Sends the message; throws with a readable message when it fails. */
  stuur: (c: Concept) => Promise<void>;
  /** The bar's height, so the page can leave room for it. */
  onHoogte: (h: number) => void;
  /** What is being written now (empty text: nothing), so the page can show it as oma will see it. */
  onConcept?: (c: Concept) => void;
}) {
  const [tekst, setTekst] = useState('');
  const [knoppen, setKnoppen] = useState<Knoppen>('geen');
  const [eigen, setEigen] = useState('');
  const [staan, setStaan] = useState<Staan>('vandaag');
  const [kies, setKies] = useState<'knoppen' | 'staan' | null>(null);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  useEffect(() => { onConcept?.({ tekst, knoppen, eigen, staan }); }, [onConcept, tekst, knoppen, eigen, staan]);

  // A "sent" note goes away by itself; an error stays until the next try.
  useEffect(() => {
    if (!melding || melding.fout) return;
    const t = setTimeout(() => setMelding(null), 4000);
    return () => clearTimeout(t);
  }, [melding]);

  // Above the tab bar, or above the keyboard when that is higher (it slides along with it).
  const tabRuimte = useTabRuimte();
  const toetsenbord = useAnimatedKeyboard();
  const plek = useAnimatedStyle(() => ({ bottom: Math.max(toetsenbord.height.value, tabRuimte) + Space.sm }));

  const leeg = !tekst.trim();
  async function verstuur() {
    if (leeg || bezig) return;
    setBezig(true); setMelding(null);
    try {
      await stuur({ tekst: tekst.trim(), knoppen, eigen, staan });
      setTekst(''); setEigen(''); setKnoppen('geen'); setStaan('vandaag'); setKies(null);
      // Sent: the keyboard goes away, so the frame with the new message is in full view (feedback 17 December 2026).
      Keyboard.dismiss();
      setMelding({ tekst: 'Verstuurd. Het staat binnen een minuut op de fotolijst.' });
    } catch (e) {
      setMelding({ tekst: (e as Error).message, fout: true });
    } finally {
      setBezig(false);
    }
  }

  return (
    <Animated.View style={[st.plek, plek]} onLayout={(e: LayoutChangeEvent) => onHoogte(e.nativeEvent.layout.height)}>
      <Glas style={st.balk}>
        <Animated.View layout={schuif} style={st.binnen}>
          <Melding tekst={melding?.tekst ?? null} fout={melding?.fout} />
          {kies ? (
            <Beweeg key={kies} style={st.kiezen}>
              <T v="subhead" style={st.vet}>{kies === 'knoppen' ? 'Mag oma antwoorden?' : 'Hoe lang blijft het staan?'}</T>
              {kies === 'knoppen' ? (
                <Keuze label="Mag oma antwoorden?" waarde={knoppen} opties={KNOPPEN} kies={(w) => { setKnoppen(w); setKies(null); }} />
              ) : (
                <Keuze label="Hoe lang blijft het staan?" waarde={staan} opties={STAAN} kies={(w) => { setStaan(w); setKies(null); }} />
              )}
            </Beweeg>
          ) : (
            <View style={st.keuzes}>
              <Keuzeknop icon="chat" label={labelVan(KNOPPEN, knoppen)} vraag="Mag oma antwoorden?" onPress={() => setKies('knoppen')} />
              <Keuzeknop icon="clock" label={labelVan(STAAN, staan)} vraag="Hoe lang blijft het staan?" onPress={() => setKies('staan')} />
            </View>
          )}
          {knoppen === 'eigen' ? (
            <TextInput value={eigen} onChangeText={setEigen} maxLength={80} placeholder="Knoppen, bijvoorbeeld Koffie, Thee"
              placeholderTextColor={C.muted} accessibilityLabel="Eigen knoppen, met een komma ertussen. Hooguit vier."
              style={[st.veld, st.klein]} />
          ) : null}
          <View style={st.rij}>
            <TextInput value={tekst} onChangeText={setTekst} multiline rows={1} maxLength={200} placeholder="Bericht aan oma"
              placeholderTextColor={C.muted} accessibilityLabel="Bericht aan oma" style={[st.veld, st.tekst]} />
            <Pressable onPress={() => void verstuur()} disabled={leeg || bezig} accessibilityRole="button" accessibilityLabel="Versturen"
              accessibilityState={{ disabled: leeg || bezig, busy: bezig }}
              style={({ pressed }) => [st.stuur, { opacity: leeg ? 0.4 : pressed ? 0.76 : 1 }]}>
              {bezig ? <ActivityIndicator color={C.onPrimary} /> : <Icon name="send" size={20} kleur="onPrimary" />}
            </Pressable>
          </View>
        </Animated.View>
      </Glas>
    </Animated.View>
  );
}

/** One of the two choices above the text field: an icon, what is chosen now, and a small arrow. */
function Keuzeknop({ icon, label, vraag, onPress }: { icon: IconName; label: string; vraag: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${vraag} ${label}`} accessibilityHint="Kiezen"
      hitSlop={Space.xs} style={({ pressed }) => [st.keuze, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={16} kleur="primary" />
      <T v="subhead" kleur={C.primary} style={st.vet}>{label}</T>
      <View style={st.pijl}><Icon name="chevron" size={12} kleur="primary" /></View>
    </Pressable>
  );
}

const st = stijlen(() => ({
  plek: { position: 'absolute', left: 0, right: 0, paddingHorizontal: Space.md },
  balk: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', borderRadius: Radius.glas + Space.xs },
  binnen: { padding: Space.sm, gap: Space.sm },
  keuzes: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  keuze: {
    minHeight: Size.tap - Space.sm, flexDirection: 'row', alignItems: 'center', gap: Space.xs,
    paddingHorizontal: Space.md, borderRadius: Radius.pill, backgroundColor: C.primarySoft,
  },
  pijl: { transform: [{ rotate: '90deg' }] },
  kiezen: { gap: Space.sm, paddingHorizontal: Space.xs, paddingTop: Space.xs },
  rij: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.sm },
  veld: {
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.muted, borderRadius: Radius.glas,
    paddingHorizontal: Space.lg, fontSize: 17, color: C.ink,
  },
  // 10 + 22 + 10 + the two 1 px borders = 44: one line is exactly a tap target high, and it grows with the text.
  tekst: { flex: 1, minHeight: Size.tap, maxHeight: 132, lineHeight: 22, paddingTop: 10, paddingBottom: 10 },
  klein: { minHeight: Size.tap },
  stuur: { width: Size.tap, height: Size.tap, borderRadius: Size.tap / 2, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  vet: { fontWeight: '600' },
}));
