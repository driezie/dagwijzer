import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, AppState, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View,
} from 'react-native';
import Animated, {
  Easing, FadeIn, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NuenZoLogo } from '@/components/nuenzo-logo';
import { T } from '@/components/ui';
import { Space } from '@/constants/theme';
import {
  klaar, koppelCode, leesKoppelLink, modelNaam, normaliseerHub, opWifi, verzoekStatus, vraagKoppelen, wifiCheck, zoekInDeBuurt,
  type GevondenScherm, type KoppelAntwoord, type Verzoek,
} from '@/lib/koppelen';
import { STANDAARD_HUB } from '@/lib/session';
import { kiesFotoMaat, leesUitFoto } from '@/lib/stippen-camera';

const NAVY = '#0E3550', WIT = '#FFFFFF', ZACHT = '#B9D3E0';
// Made with ChatGPT for nu en zo: a grandmother and her daughter looking at the photo frame together (we see its back)
const FOTO = require('../../assets/images/intro.jpg');
type Fase = 'intro' | 'kiezen' | 'vragen' | 'typen' | 'gekoppeld';

// First screen: pair this phone with a photo frame. The frame and this screen show the same turning disc.
// On the same wifi the app finds a frame that waits by itself (the frame asks "Ja?" with a tap); otherwise scan the
// code in the frame's disc, or type it. A link from the frame's QR page fills in the code (and still needs a tap).
export default function Koppelen() {
  const params = useLocalSearchParams<{ koppel?: string; hub?: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const hub = STANDAARD_HUB;
  const [fase, setFase] = useState<Fase>('intro');
  const [gevonden, setGevonden] = useState<GevondenScherm | null>(null);
  const [gekoppeld, setGekoppeld] = useState<KoppelAntwoord | null>(null);
  const [code, setCode] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [scannen, setScannen] = useState(false);
  const [camera, vraagCamera] = useCameraPermissions();
  const gezien = useRef(false);
  const cam = useRef<CameraView>(null);
  const [camKlaar, setCamKlaar] = useState(false);
  const [fotoMaat, setFotoMaat] = useState<string | undefined>();
  const [scanLang, setScanLang] = useState(false);  // no code after a while: a hint and a way out
  const verzoek = useRef<Verzoek | null>(null);

  // Look for a frame nearby every 1.5 seconds while this screen waits (the frame lights up as soon as it sees us).
  // The hub knows the screens behind the same internet address; a screen that tells its address at home must also
  // answer there, on the wifi (that asks iOS for "Lokaal netwerk"). An older frame counts on the hub alone.
  const zoekt = fase === 'intro' || fase === 'kiezen' || fase === 'typen';
  const [nietOpWifi, setNietOpWifi] = useState(false);
  useEffect(() => {
    if (!zoekt || scannen) return;
    let weg = false, bezig = false, mis = 0, actief = AppState.currentState === 'active';
    const kijk = async () => {
      if (!actief || bezig) return;
      bezig = true;
      try {
        const lijst = await zoekInDeBuurt(normaliseerHub(hub));
        const ziet = await Promise.all(lijst.map((s) => (s.lokaal && wifiCheck ? opWifi(s) : Promise.resolve(true))));
        const nieuw = lijst.find((_, i) => ziet[i]) ?? null;
        mis = !nieuw && lijst.length ? mis + 1 : 0;  // in the house, but not on this wifi (or not allowed yet)
        if (weg) return;
        setNietOpWifi(mis >= 3);
        setGevonden((oud) => {
          if (nieuw && !oud) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          return nieuw;
        });
      } catch { /* no network or an older hub: just scan or type */ } finally { bezig = false; }
    };
    void kijk();
    const t = setInterval(kijk, 1500);
    const sub = AppState.addEventListener('change', (s) => { actief = s === 'active'; if (actief) void kijk(); });
    return () => { weg = true; clearInterval(t); sub.remove(); };
  }, [zoekt, scannen, hub]);

  // Paired: a moment for the tick, then keep the session (the root layout then moves on to the setup steps)
  async function gelukt(j: KoppelAntwoord) {
    setGekoppeld(j); setFase('gekoppeld'); setFout(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await new Promise((r) => setTimeout(r, 1400));
    await klaar(normaliseerHub(hub), j);
  }

  // Ask the frame we found, then wait for the tap on it
  async function vraag() {
    if (!gevonden) return;
    setFout(null); setFase('vragen');
    try {
      const v = await vraagKoppelen(normaliseerHub(hub), gevonden);
      verzoek.current = v;
      while (verzoek.current === v) {
        await new Promise((r) => setTimeout(r, 1000));
        if (verzoek.current !== v) return;  // cancelled
        const s = await verzoekStatus(normaliseerHub(hub), v);
        if (s.status === 'gekoppeld') { verzoek.current = null; return void (await gelukt(s)); }
        if (s.status === 'wacht') continue;
        verzoek.current = null; setGevonden(null);
        setFout(s.status === 'nee' ? 'Op het scherm is op Nee getikt.' : 'Er is niet op Ja getikt. Probeer het opnieuw.');
        setFase('kiezen');
      }
    } catch (e) {
      verzoek.current = null; setFout((e as Error).message); setFase('kiezen');
    }
  }
  function stopVragen() { verzoek.current = null; setFase('kiezen'); }

  const codeSchoon = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const toonCode = (v: string) => {
    const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
    setCode(c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
  };
  async function metCode(c = codeSchoon, adres = hub) {
    setFout(null);
    if (c.length !== 8) return setFout('Een koppelcode heeft 8 tekens, bijvoorbeeld K7QM-3XPA.');
    setBezig(true);
    try { await gelukt(await koppelCode(normaliseerHub(adres), c, '')); } catch (e) { setFout((e as Error).message); } finally { setBezig(false); }
  }

  /** A server from a QR or link only counts when it is the usual one: a stranger's QR must not quietly send this phone
   * (and later messages and photos) to another server. */
  const vertrouwd = (h?: string) => (h && h.replace(/\/+$/, '').toLowerCase() === hub.replace(/\/+$/, '').toLowerCase() ? h : hub);

  // Opened through the link on the frame's QR page: fill in the code (adjusting state while rendering, so a second link
  // while this screen is open works too). Pairing still takes a tap: a link from a stranger must not pair by itself.
  const link = typeof params.koppel === 'string' ? `${params.koppel}|${params.hub ?? ''}` : null;
  const [vorigeLink, setVorigeLink] = useState<string | null>(null);
  if (link !== vorigeLink) {
    setVorigeLink(link);
    if (link) {
      const k = leesKoppelLink(`dagwijzer://koppelen?koppel=${encodeURIComponent(String(params.koppel))}`);
      if (!k) setFout('Deze koppellink klopt niet. Typ de code die op het scherm staat.');
      else { toonCode(k.code); setFase('typen'); }
    }
  }

  async function openScanner() {
    setFout(null);
    const p = camera?.granted ? camera : await vraagCamera();
    if (!p.granted) {
      if (!p.canAskAgain) setFout('De camera staat uit voor NuenZo. Zet hem aan in Instellingen, of typ de code.');
      return;
    }
    gezien.current = false;
    setCamKlaar(false); setScanLang(false);
    setScannen(true);
  }

  // A code was seen (the dot code, or a QR on an older frame): pair with it at once
  const gescand = useRef<(c: string, adres?: string) => void>(() => {});
  useEffect(() => {
    gescand.current = (c, adres) => {
      if (gezien.current) return;
      gezien.current = true; setScannen(false);
      toonCode(c);
      void metCode(c, adres ?? hub);
    };
  });

  // While the scanner is open: a quiet photo about twice a second, read for the dot code on the frame
  useEffect(() => {
    if (!scannen || !camKlaar) return;
    let weg = false;
    const begin = Date.now();
    void (async () => {
      while (!weg) {
        const t0 = Date.now();
        try {
          const c = cam.current ? await leesUitFoto(cam.current) : null;
          if (c && !weg) { gescand.current(c); return; }
        } catch { /* the camera was busy or closing: try again */ }
        if (!weg && Date.now() - begin > 12000) setScanLang(true);
        await new Promise((ok) => setTimeout(ok, Math.max(120, 500 - (Date.now() - t0))));
      }
    })();
    return () => { weg = true; };
  }, [scannen, camKlaar]);

  const maat = Math.min(width * 0.8, height * 0.4, 360);  // the scanner's round frame

  // The logo stands in the middle of the top of the screen. When the steps below reach into that space (the keyboard
  // pushes them up while typing the code), it shrinks and moves up into what is left above them, smoothly.
  const [onderTop, setOnderTop] = useState(0);
  const [logoHoogte, setLogoHoogte] = useState(0);
  const vakBoven = height * 0.62;
  const ruimte = (onderTop > 0 ? Math.min(vakBoven, onderTop - Space.lg) : vakBoven) - insets.top;
  const krap = logoHoogte > 0 && ruimte < vakBoven - insets.top - 1;
  const logoSchaal = krap ? Math.max(0.4, Math.min(1, (ruimte * 0.7) / logoHoogte)) : 1;
  const logoOmhoog = krap ? (vakBoven - insets.top - ruimte) / 2 : 0;
  const schaal = useSharedValue(1), omhoog = useSharedValue(0);
  useEffect(() => {
    const t = { duration: 260, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };
    schaal.set(withTiming(logoSchaal, t));
    omhoog.set(withTiming(logoOmhoog, t));
  }, [logoSchaal, logoOmhoog, schaal, omhoog]);
  const logoStand = useAnimatedStyle(() => ({ transform: [{ translateY: -omhoog.get() }, { scale: schaal.get() }] }));
  const toestel = Platform.OS === 'ios' ? 'iPhone' : 'telefoon';

  return (
    <View style={{ flex: 1, backgroundColor: NAVY }}>
      <StatusBar style="light" />
      {/* A photo with a navy veil that turns solid at the bottom, where the steps are; the logo in the middle */}
      <Image source={FOTO} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" accessible={false} />
      <LinearGradient colors={['rgba(14,53,80,0.58)', 'rgba(14,53,80,0.72)', NAVY]} locations={[0, 0.5, 0.82]}
        style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={[st.boven, { paddingTop: insets.top, height: vakBoven }]} pointerEvents="none">
        <Animated.View style={logoStand} onLayout={(e) => setLogoHoogte(e.nativeEvent.layout.height)}>
          <NuenZoLogo maat={Math.min(width * 0.44, 200)} />
          {fase === 'intro' ? (
            <Animated.View entering={FadeIn.duration(500).delay(700).reduceMotion(ReduceMotion.System)} style={{ alignItems: 'center' }}>
              <T v="headline" kleur={WIT} style={st.ondertitel} lineBreakStrategyIOS="push-out" textBreakStrategy="balanced">
                {'De app om foto\'s, berichten en\nafspraken op het scherm te zetten'}
              </T>
            </Animated.View>
          ) : null}
        </Animated.View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.onderVak} pointerEvents="box-none">
        <View style={[st.onder, { paddingBottom: insets.bottom + Space.xl }]} onLayout={(e) => setOnderTop(e.nativeEvent.layout.y)}>
          {/* Each step replaces the previous one at once and fades in (an exit animation would stack both for a moment) */}
          <Animated.View key={fase + (gevonden ? 'g' : '')} entering={erin} style={st.blok}>
            {fase === 'intro' ? (
              <Knop label="Aan de slag" onPress={() => setFase('kiezen')} />
            ) : fase === 'kiezen' && gevonden ? (
              <>
                <T v="title" kleur={WIT} accessibilityRole="header" style={st.midden}>Scherm gevonden</T>
                <T v="body" kleur={ZACHT} style={st.midden}>{modelNaam(gevonden.model)}, hier in de buurt</T>
                <Knop label="Koppelen" onPress={() => void vraag()} />
                <Knop label="Liever de cirkel scannen" stijl="rand" onPress={() => void openScanner()} />
              </>
            ) : fase === 'kiezen' ? (
              <>
                <T v="title" kleur={WIT} accessibilityRole="header" style={st.midden}>Koppel je scherm</T>
                <View style={st.zoekRij} accessibilityLiveRegion="polite">
                  <ActivityIndicator color={ZACHT} size="small" />
                  <T v="subhead" kleur={ZACHT}>Zoeken op je wifi</T>
                </View>
                {nietOpWifi ? (
                  <View style={st.wifiHint}>
                    <T v="subhead" kleur={WIT} style={st.midden} lineBreakStrategyIOS="push-out" textBreakStrategy="balanced">
                      {Platform.OS === 'ios'
                        ? 'Je telefoon ziet het scherm niet op de wifi. Zit hij op dezelfde wifi, en staat Lokaal netwerk aan voor NuenZo?'
                        : 'Je telefoon ziet het scherm niet op de wifi. Zit hij op dezelfde wifi als het scherm?'}
                    </T>
                    {Platform.OS === 'ios' ? (
                      <Pressable accessibilityRole="link" onPress={() => void Linking.openSettings()} style={st.link}>
                        <T v="footnote" kleur={WIT} style={[st.midden, { textDecorationLine: 'underline' }]}>Open instellingen</T>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                <Knop label="Scan de cirkel" onPress={() => void openScanner()} />
                <Knop label="Typ de code" stijl="rand" onPress={() => setFase('typen')} />
              </>
            ) : fase === 'vragen' ? (
              <>
                <T v="title" kleur={WIT} accessibilityRole="header" style={st.midden}>Tik op het scherm op Ja</T>
                <T v="body" kleur={ZACHT} style={st.midden}>Daar staat nu: Een {toestel} wil koppelen.</T>
                <Knop label="Annuleren" stijl="rand" onPress={stopVragen} />
              </>
            ) : fase === 'typen' ? (
              <>
                <T v="title" kleur={WIT} accessibilityRole="header" style={st.midden}>Typ de code</T>
                <TextInput value={code} onChangeText={toonCode} placeholder="XXXX-XXXX" placeholderTextColor="rgba(255,255,255,0.4)"
                  accessibilityLabel="Koppelcode" accessibilityHint="De code staat bij de cirkel op het scherm"
                  autoCapitalize="characters" autoFocus autoCorrect={false} autoComplete="off" maxLength={9} returnKeyType="go"
                  onSubmitEditing={() => void metCode()} style={st.veld} />
                <Knop label="Koppelen" onPress={() => void metCode()} bezig={bezig} />
                <Knop label="Terug" stijl="rand" onPress={() => { setFout(null); setFase('kiezen'); }} />
              </>
            ) : (
              <>
                <T v="title" kleur={WIT} accessibilityRole="header" style={st.midden}>Gekoppeld</T>
                <T v="body" kleur={ZACHT} style={st.midden}>
                  {gekoppeld?.voor ? `Scherm van ${gekoppeld.voor}` : modelNaam(gekoppeld?.scherm?.model)}
                </T>
              </>
            )}
            {fout ? (
              <Animated.View entering={FadeIn.duration(200)} style={st.fout} accessibilityRole="alert" accessibilityLiveRegion="polite">
                <T v="subhead" kleur={WIT} style={st.midden}>{fout}</T>
              </Animated.View>
            ) : null}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={scannen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setScannen(false)}>
        <View style={st.scanner}>
          <StatusBar style="light" />
          {/* The dot code is read from quiet photos; a QR (older frames still show one) the camera reads by itself */}
          <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" animateShutter={false} pictureSize={fotoMaat}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onCameraReady={() => {
              void (async () => {
                try { const m = kiesFotoMaat((await cam.current?.getAvailablePictureSizesAsync()) ?? []); if (m) setFotoMaat(m); } catch { /* keep the default */ }
                setCamKlaar(true);
              })();
            }}
            onBarcodeScanned={({ data }) => {
              const k = leesKoppelLink(data);
              if (k) gescand.current(k.code, vertrouwd(k.hub));
            }} />
          {/* The round frame matches the light disc on the photo frame */}
          <View style={[st.kader, { width: maat * 0.8, height: maat * 0.8, borderRadius: maat * 0.4 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <View style={[st.scanOnder, { bottom: insets.bottom + Space.xl }]}>
            <T v="headline" kleur={WIT} style={st.midden}>Richt op de cirkel op het scherm</T>
            {scanLang ? (
              <Animated.View entering={FadeIn.duration(300)} style={st.blok}>
                <T v="subhead" kleur={WIT} style={st.midden}>Kom wat dichterbij, zodat de cirkel het rondje vult. Of typ de code die erbij staat.</T>
                <Knop label="Typ de code" onPress={() => { setScannen(false); setFase('typen'); }} />
              </Animated.View>
            ) : null}
            <Knop label="Annuleren" stijl="rand" onPress={() => setScannen(false)} />
            <Pressable accessibilityRole="link" onPress={() => void Linking.openSettings()} style={st.link}>
              <T v="footnote" kleur={WIT} style={[st.midden, { textDecorationLine: 'underline' }]}>Camera-instellingen</T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** Big round button on the navy screen: white (main action) or with a light edge. No shadow. */
function Knop({ label, onPress, stijl = 'vol', bezig }: { label: string; onPress: () => void; stijl?: 'vol' | 'rand'; bezig?: boolean }) {
  const vol = stijl === 'vol';
  return (
    <Pressable onPress={() => { void Haptics.selectionAsync().catch(() => {}); onPress(); }} disabled={bezig} accessibilityRole="button"
      accessibilityLabel={label} accessibilityState={{ busy: bezig }}
      style={({ pressed }) => [st.knop, vol ? st.knopVol : st.knopRand, pressed && { opacity: 0.8 }]}>
      {bezig ? <ActivityIndicator color={vol ? NAVY : WIT} /> : <T v="headline" kleur={vol ? NAVY : WIT}>{label}</T>}
    </Pressable>
  );
}

/** Calm entrance of each step's text; skipped with Reduce Motion. */
const erin = FadeInDown.duration(380).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);

const st = StyleSheet.create({
  boven: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  verloop: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  onderVak: { flex: 1, justifyContent: 'flex-end' },
  onder: { paddingHorizontal: Space.xl, width: '100%', maxWidth: 480, alignSelf: 'center' },
  blok: { gap: Space.md },
  midden: { textAlign: 'center' },
  // What the app is, under the logo; never a single word alone on the last line
  ondertitel: { marginTop: Space.md, maxWidth: 320, paddingHorizontal: Space.lg, textAlign: 'center' },
  zoekRij: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.sm, minHeight: 24, marginBottom: Space.sm },
  knop: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.xl },
  knopVol: { backgroundColor: WIT },
  knopRand: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
  veld: {
    minHeight: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
    color: WIT, fontSize: 24, fontWeight: '700', letterSpacing: 3, textAlign: 'center', fontVariant: ['tabular-nums'],
  },
  fout: { padding: Space.md, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)' },
  scanner: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  kader: { borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  scanOnder: { position: 'absolute', left: Space.xl, right: Space.xl, gap: Space.md },
  link: { minHeight: 44, justifyContent: 'center' },
  wifiHint: { alignItems: 'center', marginBottom: Space.sm },
});
