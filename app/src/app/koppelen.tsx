import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Kaart, Knop, Melding, Scherm, T, Veld } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { koppelMetCode, koppelMetGoogle, leesKoppelLink, normaliseerHub } from '@/lib/koppelen';
import { STANDAARD_HUB } from '@/lib/session';

// First screen: pair this phone with the hub. Easiest: scan the QR on the photo frame (Familie, Telefoon koppelen),
// or open its link, which lands here with ?koppel=…&hub=…. Or type a code, or use Google.
// A different hub address hides under "Ander adres".
export default function Koppelen() {
  const params = useLocalSearchParams<{ koppel?: string; hub?: string }>();
  const [naam, setNaam] = useState('');
  const [code, setCode] = useState('');
  const [adres, setAdres] = useState(STANDAARD_HUB);
  const [anderAdres, setAnderAdres] = useState(false);
  const [bezig, setBezig] = useState<'code' | 'google' | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [scannen, setScannen] = useState(false);
  const [camera, vraagCamera] = useCameraPermissions();
  const gezien = useRef(false);

  const codeSchoon = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const toonCode = (v: string) => {
    const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
    setCode(c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
  };

  async function doe(soort: 'code' | 'google', metCode = codeSchoon, metAdres = adres) {
    setFout(null);
    if (soort === 'code' && metCode.length !== 8) return setFout('Een koppelcode heeft 8 tekens, bijvoorbeeld K7QM-3XPA.');
    setBezig(soort);
    try {
      const hub = normaliseerHub(metAdres);
      if (soort === 'code') await koppelMetCode(hub, metCode, naam.trim());
      else await koppelMetGoogle(hub, naam.trim());
      // The root layout sees the new session and shows the tabs.
    } catch (e) {
      setFout((e as Error).message);
    } finally {
      setBezig(null);
    }
  }

  /** A code from the QR or the link: fill it in and pair right away (the name is optional). */
  function gebruik(tekst: string) {
    const k = leesKoppelLink(tekst);
    if (!k) return false;
    toonCode(k.code);
    void doe('code', k.code, vertrouwd(k.hub));
    return true;
  }

  /** A server from a QR or link only counts when it is the usual one or the one typed here: a stranger's QR must not
   * quietly send this phone (and later messages and photos) to another server. */
  function vertrouwd(hub?: string) {
    if (!hub) return adres;
    const schoon = hub.replace(/\/+$/, '').toLowerCase();
    return [STANDAARD_HUB, adres].some((a) => a.replace(/\/+$/, '').toLowerCase() === schoon) ? hub : adres;
  }

  // Opened through the link on the photo frame's QR page: fill in the code and server (adjusting state while rendering,
  // so a second link while this screen is open works too)
  const link = typeof params.koppel === 'string' ? `${params.koppel}|${params.hub ?? ''}` : null;
  const [vorigeLink, setVorigeLink] = useState<string | null>(null);
  if (link !== vorigeLink) {
    setVorigeLink(link);
    if (link) {
      const k = leesKoppelLink(`dagwijzer://koppelen?koppel=${encodeURIComponent(String(params.koppel))}${params.hub ? `&hub=${encodeURIComponent(String(params.hub))}` : ''}`);
      if (!k) setFout('Deze koppellink klopt niet. Typ de code die op het scherm staat.');
      else {
        toonCode(k.code);
      }
    }
  }

  async function openScanner() {
    setFout(null);
    const p = camera?.granted ? camera : await vraagCamera();
    if (!p.granted) {
      if (!p.canAskAgain) setFout('De camera staat uit voor Dagwijzer. Zet hem aan in Instellingen, of typ de code.');
      return;
    }
    gezien.current = false;
    setScannen(true);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel="Dagwijzer" intro="Beheer op afstand het scherm van je naaste: berichten, foto's en het dagritme.">
        <Kaart titel="Koppel deze telefoon">
          <T v="body" kleur={C.muted} style={{ marginBottom: Space.lg }}>
            Tik op het scherm bij oma op Familie en dan op Telefoon koppelen. Scan de QR-code die verschijnt, of typ de code hieronder.
          </T>
          <View style={{ marginBottom: Space.lg }}>
            <Knop label="QR-code scannen" onPress={() => void openScanner()} uit={!!bezig} />
          </View>
          <Veld label="Je naam" value={naam} onChangeText={setNaam} placeholder="Bijvoorbeeld Sanne" autoComplete="given-name"
            textContentType="givenName" maxLength={40} returnKeyType="next" uitleg="Zo zien anderen welke telefoon dit is." />
          <Veld label="Koppelcode" value={code} onChangeText={toonCode} placeholder="XXXX-XXXX" autoCapitalize="characters"
            autoCorrect={false} autoComplete="off" maxLength={9} returnKeyType="go" onSubmitEditing={() => void doe('code')}
            style={{ fontSize: 24, letterSpacing: 4, fontVariant: ['tabular-nums'] }} />
          <Knop label="Koppelen" soort="zacht" onPress={() => void doe('code')} bezig={bezig === 'code'} uit={!!bezig} />
          <Melding tekst={fout} fout />
          <T v="footnote" kleur={C.muted} style={{ marginTop: Space.md }}>
            Een code krijg je ook van iemand die Dagwijzer al beheert, in de app onder Instellingen en dan Telefoons.
          </T>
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

      <Modal visible={scannen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setScannen(false)}>
        <View style={st.scanner}>
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (gezien.current) return;
              if (leesKoppelLink(data)) { gezien.current = true; setScannen(false); gebruik(data); }
            }} />
          <View style={st.kader} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <View style={st.onder}>
            <T v="headline" kleur={C.surface} style={{ textAlign: 'center' }}>Richt de camera op de QR-code op het scherm</T>
            <Knop label="Annuleren" soort="zacht" onPress={() => setScannen(false)} />
            <Pressable accessibilityRole="link" onPress={() => void Linking.openSettings()} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T v="footnote" kleur={C.surface} style={{ textAlign: 'center', textDecorationLine: 'underline' }}>Camera-instellingen</T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  scanner: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  kader: { width: 260, height: 260, borderRadius: 24, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  onder: { position: 'absolute', left: Space.xl, right: Space.xl, bottom: 48, gap: Space.md },
});
