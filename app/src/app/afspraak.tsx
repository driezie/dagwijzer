import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, TextInput } from 'react-native';

import { Keuze, Melding, s, Scherm, T, Veld, Veldgroep } from '@/components/ui';
import { Button, Knoppen } from '@/components/ui/kit';
import { C } from '@/constants/theme';
import { hub } from '@/lib/api';
import { AGENDA_VOORUIT, datumLang, isoDag, isoPlus } from '@/lib/format';

const naarKlok = (tijd: string) => { const [u, m] = tijd.split(':').map(Number); const d = new Date(); d.setHours(u, m, 0, 0); return d; };
const naarTijd = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
// The date picker works in local time at noon, so no time zone can move the day.
const naarDag = (iso: string) => { const [j, m, d] = iso.split('-').map(Number); return new Date(j, m - 1, d, 12); };
const naarIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const minuten = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const plusUur = (t: string) => { const m = Math.min(minuten(t) + 60, 23 * 60 + 55); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const groot = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** A day or a time: compact picker on iOS, a field that opens the picker on Android, plain text on the web. */
function Kiezer({ label, modus, waarde, zet, min, max }: {
  label: string; modus: 'date' | 'time'; waarde: string; zet: (w: string) => void; min?: string; max?: string;
}) {
  const [open, setOpen] = useState(false);
  const tekst = modus === 'date' ? groot(datumLang(waarde)) : waarde;
  if (Platform.OS === 'web') {
    return <TextInput accessibilityLabel={label} value={waarde} onChangeText={zet} placeholder={modus === 'date' ? 'JJJJ-MM-DD' : '12:00'}
      maxLength={modus === 'date' ? 10 : 5} style={s.veld} />;
  }
  const klok = (
    <DateTimePicker value={modus === 'date' ? naarDag(waarde) : naarKlok(waarde)} mode={modus} is24Hour locale="nl-NL"
      display={Platform.OS === 'ios' ? 'compact' : 'default'} minuteInterval={5} accentColor={C.primary} style={{ alignSelf: 'flex-start' }}
      minimumDate={min ? naarDag(min) : undefined} maximumDate={max ? naarDag(max) : undefined}
      onChange={(e, d) => { setOpen(false); if (e.type === 'set' && d) zet(modus === 'date' ? naarIso(d) : naarTijd(d)); }} />
  );
  if (Platform.OS === 'ios') return klok;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${tekst}, tik om te wijzigen`} onPress={() => setOpen(true)} style={[s.veld, { justifyContent: 'center' }]}>
        <T v="body">{tekst}</T>
      </Pressable>
      {open ? klok : null}
    </>
  );
}

// A new appointment (sheet), opened from the Agenda tab with the day already chosen. It goes into the linked
// Google Agenda (or is kept by the hub) and is on the screen within a minute.
export default function AfspraakScherm() {
  const vandaag = isoDag();
  const laatste = isoPlus(vandaag, AGENDA_VOORUIT);
  const p = useLocalSearchParams<{ datum?: string }>();
  const start = p.datum && p.datum >= vandaag && p.datum <= laatste ? p.datum : vandaag;
  const [titel, setTitel] = useState('');
  const [datum, setDatum] = useState(start);
  const [heleDag, setHeleDag] = useState(false);
  const [tijd, setTijd] = useState('10:00');
  const [eind, setEind] = useState('11:00');
  const [locatie, setLocatie] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  function zetTijd(t: string) {
    // The end moves along, so the appointment keeps its length.
    if (/^\d\d:\d\d$/.test(t) && /^\d\d:\d\d$/.test(tijd) && /^\d\d:\d\d$/.test(eind)) {
      const duur = Math.max(5, minuten(eind) - minuten(tijd));
      const m = Math.min(minuten(t) + duur, 23 * 60 + 55);
      setEind(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    } else if (/^\d\d:\d\d$/.test(t)) setEind(plusUur(t));
    setTijd(t);
  }

  async function bewaar() {
    if (!titel.trim()) return setFout('Geef de afspraak een naam, bijvoorbeeld Kapper.');
    if (!heleDag && minuten(eind) <= minuten(tijd)) return setFout('De eindtijd moet na de begintijd liggen.');
    setBezig(true); setFout(null);
    try {
      await hub('/api/beheer/agenda/nieuw', { titel: titel.trim(), datum, heleDag, tijd: heleDag ? null : tijd, eindTijd: heleDag ? null : eind, locatie: locatie.trim() });
      router.back();
    } catch (e) { setFout((e as Error).message); setBezig(false); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel="Nieuwe afspraak" blad>
        <Veld label="Wat" value={titel} onChangeText={setTitel} maxLength={80} placeholder="Bijvoorbeeld Kapper" autoFocus />

        <Veldgroep label="Welke dag">
          <Kiezer label="Dag" modus="date" waarde={datum} zet={setDatum} min={vandaag} max={laatste} />
        </Veldgroep>

        <Veldgroep label="Hoe laat">
          <Keuze label="Hoe laat" opties={[{ waarde: 'tijd', label: 'Op een tijd' }, { waarde: 'dag', label: 'Hele dag' }]}
            waarde={heleDag ? 'dag' : 'tijd'} kies={(w) => setHeleDag(w === 'dag')} />
        </Veldgroep>

        {heleDag ? null : (
          <>
            <Veldgroep label="Begint om">
              <Kiezer label="Begint om" modus="time" waarde={tijd} zet={zetTijd} />
            </Veldgroep>
            <Veldgroep label="Tot">
              <Kiezer label="Tot" modus="time" waarde={eind} zet={setEind} />
            </Veldgroep>
          </>
        )}

        <Veld label="Waar (mag leeg)" value={locatie} onChangeText={setLocatie} maxLength={80} placeholder="Bijvoorbeeld Thuis" />

        <Melding tekst={fout} fout />
        <Knoppen>
          <Button label="Toevoegen" onPress={() => void bewaar()} bezig={bezig} />
          <Button label="Annuleren" stijl="tinted" onPress={() => router.back()} />
        </Knoppen>
      </Scherm>
    </KeyboardAvoidingView>
  );
}
