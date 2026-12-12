import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';

import { Keuze, Knop, Melding, s, Scherm, T, Veld } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { DAGEN } from '@/lib/format';
import { bewaarMoment, getRitme, haalMomentWeg } from '@/lib/ritme';
import type { Moment } from '@/lib/types';

const LEEG: Moment = { tijd: '12:00', duur: 30, titel: '', icoon: '', hint: '', dagen: [] };
const DUUR = [15, 30, 45, 60, 90, 120].map((m) => ({ waarde: m, label: m < 60 ? `${m} min` : `${m / 60} uur`.replace('1.5', '1,5') }));
const ICONEN = ['🍞', '☕', '🍲', '💊', '🚶', '🛁', '📺', '🛏️'];

const naarDatum = (tijd: string) => { const [u, m] = tijd.split(':').map(Number); const d = new Date(); d.setHours(u, m, 0, 0); return d; };
const naarTijd = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// Edit one moment of the routine (sheet). Saved at once; "Weghalen" removes it.
export default function MomentScherm() {
  const { i } = useLocalSearchParams<{ i: string }>();
  const index = Number(i ?? -1);
  const bestaand = index >= 0 ? getRitme()?.ritme[index] : undefined;
  const [m, setM] = useState<Moment>(bestaand ?? LEEG);
  const [klokOpen, setKlokOpen] = useState(Platform.OS === 'ios');
  // The web build (only for a look on the pc) has no native clock: a plain HH:MM field there.
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const zet = (d: Partial<Moment>) => setM((x) => ({ ...x, ...d }));
  const elkeDag = !m.dagen.length;

  async function bewaar() {
    if (!m.titel.trim()) return setFout('Geef het moment een naam, bijvoorbeeld Lunch.');
    setBezig(true); setFout(null);
    try { await bewaarMoment(index, { ...m, titel: m.titel.trim(), hint: m.hint.trim() }); router.back(); }
    catch (e) { setFout((e as Error).message); setBezig(false); }
  }
  function weg() {
    Alert.alert('Moment weghalen?', `"${m.titel}" verdwijnt uit het dagritme.`, [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Weghalen', style: 'destructive', onPress: async () => {
        try { await haalMomentWeg(index); router.back(); } catch (e) { setFout((e as Error).message); }
      } },
    ]);
  }
  const wisselDag = (n: number) => zet({ dagen: m.dagen.includes(n) ? m.dagen.filter((d) => d !== n) : [...m.dagen, n] });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel={bestaand ? 'Moment bewerken' : 'Nieuw moment'} kop={false}>
        <Veld label="Naam" value={m.titel} onChangeText={(titel) => zet({ titel })} maxLength={60} placeholder="Bijvoorbeeld Lunch" />

        <View style={{ gap: Space.xs, marginBottom: Space.md }}>
          <T v="subhead" style={{ fontWeight: '600' }}>Tijd</T>
          {Platform.OS === 'android' ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Tijd ${m.tijd}, tik om te wijzigen`} onPress={() => setKlokOpen(true)} style={[s.veld, { justifyContent: 'center' }]}>
              <T v="title">{m.tijd}</T>
            </Pressable>
          ) : null}
          {Platform.OS === 'web' ? (
            <TextInput accessibilityLabel="Tijd" value={m.tijd} onChangeText={(tijd) => zet({ tijd })} placeholder="12:00" maxLength={5} style={s.veld} />
          ) : klokOpen ? (
            <DateTimePicker value={naarDatum(m.tijd)} mode="time" is24Hour locale="nl-NL" display={Platform.OS === 'ios' ? 'compact' : 'default'}
              minuteInterval={5} accentColor={C.primary} style={{ alignSelf: 'flex-start' }}
              onChange={(e, d) => { if (Platform.OS === 'android') setKlokOpen(false); if (e.type === 'set' && d) zet({ tijd: naarTijd(d) }); }} />
          ) : null}
        </View>

        <View style={{ gap: Space.xs, marginBottom: Space.md }}>
          <T v="subhead" style={{ fontWeight: '600' }}>Hoe lang</T>
          <Keuze label="Hoe lang" opties={DUUR} waarde={DUUR.some((d) => d.waarde === m.duur) ? m.duur : -1} kies={(duur) => zet({ duur })} />
        </View>

        <View style={{ gap: Space.xs, marginBottom: Space.md }}>
          <T v="subhead" style={{ fontWeight: '600' }}>Plaatje</T>
          <Keuze label="Plaatje" opties={[{ waarde: '', label: 'Geen' }, ...ICONEN.map((x) => ({ waarde: x, label: x }))]} waarde={m.icoon} kies={(icoon) => zet({ icoon })} />
        </View>

        <Veld label="Uitleg op het scherm (mag leeg)" value={m.hint} onChangeText={(hint) => zet({ hint })} maxLength={120} placeholder="Bijvoorbeeld Een boterham met kaas" />

        <View style={{ gap: Space.xs, marginBottom: Space.lg }}>
          <T v="subhead" style={{ fontWeight: '600' }}>Welke dagen</T>
          <View style={s.keuze}>
            {[{ n: -1, kort: 'Elke dag', lang: 'Elke dag' }, ...DAGEN.map(([kort, lang, n]) => ({ n, kort, lang }))].map((d) => {
              const aan = d.n === -1 ? elkeDag : m.dagen.includes(d.n);
              return (
                <Pressable key={d.n} accessibilityRole="checkbox" accessibilityState={{ checked: aan }} accessibilityLabel={d.lang}
                  onPress={() => (d.n === -1 ? zet({ dagen: [] }) : wisselDag(d.n))} style={[s.keuzeOptie, aan && { backgroundColor: C.primary }]}>
                  <T v="subhead" kleur={aan ? C.onPrimary : C.ink} style={{ fontWeight: '600' }}>{d.kort}</T>
                </Pressable>
              );
            })}
          </View>
          <T v="footnote" kleur={C.muted}>{elkeDag ? 'Kies dagen als het moment niet elke dag is.' : `Gekozen: ${DAGEN.filter(([, , n]) => m.dagen.includes(n)).map(([, lang]) => lang).join(', ')}`}</T>
        </View>

        <Knop label="Opslaan" onPress={() => void bewaar()} bezig={bezig} />
        {bestaand ? <Knop label="Moment weghalen" soort="gevaar" onPress={weg} style={{ marginTop: Space.sm }} /> : null}
        <Knop label="Annuleren" soort="zacht" onPress={() => router.back()} style={{ marginTop: Space.sm }} />
        <Melding tekst={fout} fout />
      </Scherm>
    </KeyboardAvoidingView>
  );
}
