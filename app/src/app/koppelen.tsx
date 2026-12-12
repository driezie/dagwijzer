import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import { Kaart, Knop, Melding, Scherm, T, Veld } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { koppelMetCode, koppelMetGoogle, normaliseerHub } from '@/lib/koppelen';
import { STANDAARD_HUB } from '@/lib/session';

// First screen: pair this phone with the hub. With a pairing code from someone who already manages it,
// or with Google for people on the hub's list. A different hub address hides under "Ander adres".
export default function Koppelen() {
  const [naam, setNaam] = useState('');
  const [code, setCode] = useState('');
  const [adres, setAdres] = useState(STANDAARD_HUB);
  const [anderAdres, setAnderAdres] = useState(false);
  const [bezig, setBezig] = useState<'code' | 'google' | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  const codeSchoon = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const toonCode = (v: string) => {
    const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
    setCode(c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
  };

  async function doe(soort: 'code' | 'google') {
    setFout(null);
    if (soort === 'code' && codeSchoon.length !== 8) return setFout('Een koppelcode heeft 8 tekens, bijvoorbeeld K7QM-3XPA.');
    setBezig(soort);
    try {
      const hub = normaliseerHub(adres);
      if (soort === 'code') await koppelMetCode(hub, codeSchoon, naam.trim());
      else await koppelMetGoogle(hub, naam.trim());
      // The root layout sees the new session and shows the tabs.
    } catch (e) {
      setFout((e as Error).message);
    } finally {
      setBezig(null);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel="Dagwijzer" intro="Beheer op afstand het scherm van je naaste: berichten, foto's en het dagritme.">
        <Kaart titel="Koppel deze telefoon">
          <T v="body" kleur={C.muted} style={{ marginBottom: Space.lg }}>
            Vraag iemand die Dagwijzer al beheert om een koppelcode. Die maak je op de beheerpagina of in de app onder Instellingen en dan Telefoons.
          </T>
          <Veld label="Je naam" value={naam} onChangeText={setNaam} placeholder="Bijvoorbeeld Sanne" autoComplete="given-name"
            textContentType="givenName" maxLength={40} returnKeyType="next" uitleg="Zo zien anderen welke telefoon dit is." />
          <Veld label="Koppelcode" value={code} onChangeText={toonCode} placeholder="XXXX-XXXX" autoCapitalize="characters"
            autoCorrect={false} autoComplete="off" maxLength={9} returnKeyType="go" onSubmitEditing={() => void doe('code')}
            style={{ fontSize: 24, letterSpacing: 4, fontVariant: ['tabular-nums'] }} />
          <Knop label="Koppelen" onPress={() => void doe('code')} bezig={bezig === 'code'} uit={!!bezig} />
          <Melding tekst={fout} fout />
        </Kaart>

        <Kaart titel="Of log in met Google">
          <T v="body" kleur={C.muted} style={{ marginBottom: Space.sm }}>
            Kan alleen als je Google-account toegang heeft tot de beheerpagina.
          </T>
          <Knop label="Inloggen met Google" soort="zacht" onPress={() => void doe('google')} bezig={bezig === 'google'} uit={!!bezig} />
        </Kaart>

        <View>
          {anderAdres ? (
            <Veld label="Adres van de server" value={adres} onChangeText={setAdres} autoCapitalize="none" autoCorrect={false}
              keyboardType="url" uitleg="Alleen nodig als jullie een eigen Dagwijzer-server hebben." />
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setAnderAdres(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T v="subhead" kleur={C.primary} style={{ textDecorationLine: 'underline' }}>Ander adres van de server</T>
            </Pressable>
          )}
        </View>
      </Scherm>
    </KeyboardAvoidingView>
  );
}
