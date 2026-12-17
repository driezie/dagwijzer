import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, TextInput } from 'react-native';

import { Keuze, Melding, s, Scherm, T, Veld, Veldgroep } from '@/components/ui';
import { Button, Knoppen } from '@/components/ui/kit';
import { C } from '@/constants/theme';
import { hub } from '@/lib/api';
import { dagLang, dagVan, plusDagen } from '@/lib/format';
import { useNu } from '@/lib/nu';

const DUUR = [30, 60, 90, 120, 180].map((m) => ({ waarde: m, label: m < 60 ? `${m} min` : `${m / 60} uur`.replace('1.5', '1,5') }));
const DAG = /^\d{4}-\d{2}-\d{2}$/;

// The pickers work with a local Date; the hub with YYYY-MM-DD and HH:MM.
const naarDag = (iso: string) => { const [j, m, d] = iso.split('-').map(Number); return new Date(j, m - 1, d, 12); };
const vanDag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const naarTijd = (t: string) => { const [u, m] = t.split(':').map(Number); const d = new Date(); d.setHours(u, m, 0, 0); return d; };
const vanTijd = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const minuten = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const klok = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// A new appointment (sheet), straight into Google Agenda. The screens fetch it by themselves.
export default function AfspraakScherm() {
  const nu = useNu();
  const vandaag = dagVan(nu);
  const { datum: gekozen } = useLocalSearchParams<{ datum?: string }>();
  const [titel, setTitel] = useState('');
  const [datum, setDatum] = useState(gekozen && DAG.test(gekozen) && gekozen >= vandaag ? gekozen : vandaag);
  const [soort, setSoort] = useState<'dag' | 'tijd'>('tijd');
  const [tijd, setTijd] = useState('10:00');
  const [duur, setDuur] = useState(60);
  const [locatie, setLocatie] = useState('');
  const [beschrijving, setBeschrijving] = useState('');
  // Android shows its pickers as a dialog; iOS shows them in place (compact).
  const [open, setOpen] = useState<'dag' | 'tijd' | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar() {
    if (!titel.trim()) return setFout('Geef de afspraak een naam, bijvoorbeeld Kapper.');
    setBezig(true); setFout(null);
    try {
      await hub('/api/beheer/agenda/nieuw', {
        titel: titel.trim(), datum, locatie: locatie.trim(), beschrijving: beschrijving.trim(),
        ...(soort === 'tijd' ? { tijd, eindTijd: klok(Math.min(minuten(tijd) + duur, 23 * 60 + 59)) } : {}),
      });
      router.back();
    } catch (e) {
      setFout((e as Error).message);
      setBezig(false);
    }
  }

  const veldKnop = (tekst: string, label: string, wat: 'dag' | 'tijd') => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${tekst}, tik om te wijzigen`} onPress={() => setOpen(wat)}
      style={[s.veld, { justifyContent: 'center' }]}>
      <T v="headline">{tekst}</T>
    </Pressable>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel="Nieuwe afspraak" intro="Komt in Google Agenda en staat daarna vanzelf op het scherm." blad>
        <Veld label="Naam" value={titel} onChangeText={setTitel} maxLength={120} placeholder="Bijvoorbeeld Kapper" autoFocus />

        <Veldgroep label="Dag">
          {Platform.OS === 'web' ? (
            <TextInput accessibilityLabel="Dag" value={datum} onChangeText={setDatum} placeholder="2026-12-24" maxLength={10} style={s.veld} />
          ) : Platform.OS === 'ios' ? (
            <DateTimePicker value={naarDag(datum)} mode="date" locale="nl-NL" display="compact" accentColor={C.primary}
              minimumDate={naarDag(vandaag)} maximumDate={naarDag(plusDagen(vandaag, 365))} style={{ alignSelf: 'flex-start' }}
              onChange={(e, d) => { if (e.type === 'set' && d) setDatum(vanDag(d)); }} />
          ) : (
            <>
              {veldKnop(dagLang(datum), 'Dag', 'dag')}
              {open === 'dag' ? (
                <DateTimePicker value={naarDag(datum)} mode="date" minimumDate={naarDag(vandaag)} maximumDate={naarDag(plusDagen(vandaag, 365))}
                  onChange={(e, d) => { setOpen(null); if (e.type === 'set' && d) setDatum(vanDag(d)); }} />
              ) : null}
            </>
          )}
        </Veldgroep>

        <Veldgroep label="Hoe laat">
          <Keuze label="Hoe laat" waarde={soort} kies={setSoort} opties={[{ waarde: 'tijd', label: 'Op een tijd' }, { waarde: 'dag', label: 'Hele dag' }]} />
        </Veldgroep>

        {soort === 'tijd' ? (
          <>
            <Veldgroep label="Begintijd">
              {Platform.OS === 'web' ? (
                <TextInput accessibilityLabel="Begintijd" value={tijd} onChangeText={setTijd} placeholder="10:00" maxLength={5} style={s.veld} />
              ) : Platform.OS === 'ios' ? (
                <DateTimePicker value={naarTijd(tijd)} mode="time" locale="nl-NL" display="compact" minuteInterval={5}
                  accentColor={C.primary} style={{ alignSelf: 'flex-start' }}
                  onChange={(e, d) => { if (e.type === 'set' && d) setTijd(vanTijd(d)); }} />
              ) : (
                <>
                  {veldKnop(tijd, 'Begintijd', 'tijd')}
                  {open === 'tijd' ? (
                    <DateTimePicker value={naarTijd(tijd)} mode="time" is24Hour minuteInterval={5}
                      onChange={(e, d) => { setOpen(null); if (e.type === 'set' && d) setTijd(vanTijd(d)); }} />
                  ) : null}
                </>
              )}
            </Veldgroep>
            <Veldgroep label="Hoe lang">
              <Keuze label="Hoe lang" opties={DUUR} waarde={duur} kies={setDuur} />
            </Veldgroep>
          </>
        ) : null}

        <Veld label="Plaats (mag leeg)" value={locatie} onChangeText={setLocatie} maxLength={120} placeholder="Bijvoorbeeld Dorpsstraat 12" />
        <Veld label="Beschrijving (mag leeg)" uitleg="Staat op de fotolijst onder de afspraak." value={beschrijving} onChangeText={setBeschrijving}
          maxLength={400} multiline placeholder="Bijvoorbeeld Pasje meenemen, Anna haalt je op" />

        <Melding tekst={fout} fout />
        <Knoppen>
          <Button label="Toevoegen" onPress={() => void bewaar()} bezig={bezig} />
          <Button label="Annuleren" stijl="tinted" onPress={() => router.back()} />
        </Knoppen>
      </Scherm>
    </KeyboardAvoidingView>
  );
}
