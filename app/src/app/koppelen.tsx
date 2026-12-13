import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Knop, Melding, Scherm, T, Veld } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Button, IconTile } from '@/components/ui/kit';
import Animated, { Easing, FadeInDown, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { C, Radius, Size, Space } from '@/constants/theme';
import { koppelMetCode, leesKoppelLink, normaliseerHub } from '@/lib/koppelen';
import { STANDAARD_HUB } from '@/lib/session';

// First screen: pair this phone with the hub, only with the QR on the photo frame (Profiel, Telefoon koppelen),
// its link (lands here with ?koppel=…&hub=…) or by typing the code. No sign-in and no server address to fill in.
export default function Koppelen() {
  const params = useLocalSearchParams<{ koppel?: string; hub?: string }>();
  const [naam, setNaam] = useState('');
  const [code, setCode] = useState('');
  const adres = STANDAARD_HUB;
  const [bezig, setBezig] = useState<'code' | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [scannen, setScannen] = useState(false);
  const [metHand, setMetHand] = useState(false);
  const [camera, vraagCamera] = useCameraPermissions();
  const gezien = useRef(false);

  const codeSchoon = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const toonCode = (v: string) => {
    const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
    setCode(c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
  };

  async function doe(soort: 'code', metCode = codeSchoon, metAdres = adres) {
    setFout(null);
    if (metCode.length !== 8) return setFout('Een koppelcode heeft 8 tekens, bijvoorbeeld K7QM-3XPA.');
    setBezig(soort);
    try {
      const hub = normaliseerHub(metAdres);
      await koppelMetCode(hub, metCode, naam.trim());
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
        setMetHand(true);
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
      <Scherm>
        <Animated.View entering={stap(0)} style={st.held} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {/* A small photo frame showing the pairing QR: what you will look for on the screen */}
          <View style={st.lijst}>
            <View style={st.scherm}>
              <View style={{ flex: 1, gap: 8, justifyContent: 'center' }}>
                <View style={[st.streep, { width: '70%', backgroundColor: C.ink }]} />
                <View style={[st.streep, { width: '45%' }]} />
                <View style={[st.streep, { width: '55%' }]} />
              </View>
              <QrScan />
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={stap(1)}>
          <T v="largeTitle" accessibilityRole="header" style={{ textAlign: 'center' }}>Welkom bij Dagwijzer</T>
          <T v="body" kleur={C.muted} style={{ textAlign: 'center', marginTop: Space.sm, marginBottom: Space.xl }}>
            Stuur berichten en foto&apos;s naar het scherm van oma en houd het dagritme bij, waar je ook bent.
          </T>
        </Animated.View>

        <Animated.View entering={stap(2)} style={st.stappen}>
          <View style={st.stapRij}>
            <IconTile icon="scherm" />
            <T v="body" style={{ flex: 1 }}>Tik op het scherm bij oma op <T v="headline">Profiel</T> en dan op <T v="headline">Telefoon koppelen</T>.</T>
          </View>
          <View style={st.lijn} />
          <View style={st.stapRij}>
            <IconTile icon="qr" />
            <T v="body" style={{ flex: 1 }}>Scan de QR-code die verschijnt. Deze telefoon is dan meteen gekoppeld.</T>
          </View>
        </Animated.View>

        <Animated.View entering={stap(3)} style={{ gap: Space.sm, marginTop: Space.xl }}>
          <Button label="QR-code scannen" icon="qr" onPress={() => void openScanner()} uit={!!bezig} bezig={bezig === 'code' && !metHand} />
          {!metHand ? (
            <Button label="Code typen" icon="keyboard" stijl="tinted" onPress={() => setMetHand(true)} uit={!!bezig} />
          ) : null}
        </Animated.View>

        {metHand ? (
          <Animated.View entering={stap(0)} style={[st.stappen, { marginTop: Space.lg }]}>
            <Veld label="Koppelcode" value={code} onChangeText={toonCode} placeholder="XXXX-XXXX" autoCapitalize="characters" autoFocus
              autoCorrect={false} autoComplete="off" maxLength={9} returnKeyType="go" onSubmitEditing={() => void doe('code')}
              uitleg="De code staat onder de QR-code op het scherm. Iemand die al gekoppeld is, kan er ook een maken onder Meer en dan Telefoons."
              style={{ fontSize: 24, letterSpacing: 4, fontVariant: ['tabular-nums'] }} />
            <Veld label="Je naam (mag leeg)" value={naam} onChangeText={setNaam} placeholder="Bijvoorbeeld Sanne" autoComplete="given-name"
              textContentType="givenName" maxLength={40} returnKeyType="go" onSubmitEditing={() => void doe('code')}
              uitleg="Zo zien anderen welke telefoon dit is." />
            <Button label="Koppelen" onPress={() => void doe('code')} bezig={bezig === 'code'} uit={!!bezig} />
          </Animated.View>
        ) : null}

        <Melding tekst={fout} fout />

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

/** The QR in the little frame, with a slow scan line going over it (still with Reduce Motion). */
function QrScan() {
  const stil = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (stil) return;
    const gang = { duration: 1400, easing: Easing.inOut(Easing.cubic) };
    y.value = withDelay(700, withRepeat(withSequence(withTiming(1, gang), withTiming(0, gang)), -1));
  }, [stil, y]);
  const lijn = useAnimatedStyle(() => ({ transform: [{ translateY: 8 + y.value * 46 }], opacity: stil ? 0 : 1 }));
  return (
    <View style={st.qrVak}>
      <Icon name="qr" size={44} kleur="ink" />
      <Animated.View style={[st.scanlijn, lijn]} />
    </View>
  );
}

/** Calm staggered entrance; skipped with Reduce Motion. */
const stap = (i: number) => FadeInDown.duration(420).delay(80 + i * 90).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);

const st = StyleSheet.create({
  held: { alignItems: 'center', marginTop: Space.xl, marginBottom: Space.xl },
  lijst: { width: 220, aspectRatio: 1.6, padding: 10, borderRadius: 20, backgroundColor: C.ink },
  scherm: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, backgroundColor: C.surface },
  streep: { height: 8, borderRadius: 4, backgroundColor: C.border },
  qrVak: { width: 64, height: 64, borderRadius: 10, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  scanlijn: { position: 'absolute', top: 0, left: 6, right: 6, height: 2, borderRadius: 1, backgroundColor: C.primary },
  stappen: { backgroundColor: C.surface, borderRadius: Radius.lg, padding: Space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
  stapRij: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  lijn: { height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginVertical: Space.md, marginLeft: Size.iconTile + Space.md },
  scanner: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  kader: { width: 260, height: 260, borderRadius: 24, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  onder: { position: 'absolute', left: Space.xl, right: Space.xl, bottom: 48, gap: Space.md },
});
