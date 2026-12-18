import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, type LayoutChangeEvent, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { C, Radius, Size, Space, stijlen } from '@/constants/theme';
import { useHub } from '@/lib/api';
import { noteerEigen } from '@/lib/logboek';
import { geleden } from '@/lib/format';
import { getSessie } from '@/lib/session';
import type { Status } from '@/lib/types';

const TEKENS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function naarBase64(buf: ArrayBuffer) {
  const b = new Uint8Array(buf);
  const delen: string[] = [];
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    delen.push(TEKENS[(n >> 18) & 63] + TEKENS[(n >> 12) & 63] + (i + 1 < b.length ? TEKENS[(n >> 6) & 63] : '=') + (i + 2 < b.length ? TEKENS[n & 63] : '='));
  }
  return delen.join('');
}

type Invoer = { soort: 'tik'; x: number; y: number } | { soort: 'veeg'; x: number; y: number; x2: number; y2: number; ms: number } | { soort: 'toets'; code: number };
type Punt = { x: number; y: number };

/** The round settings button in full screen: its size, and how far from the edge it starts. */
const KNOP = 52;
const RAND = Space.xl + Space.lg;

// Live view of the photo frame over the hub's WebSocket /live (docs/API.md §7): JPEG pictures in, taps and
// swipes out as fractions of the picture. Same behaviour as the admin page.
// "Volledig scherm" turns the picture a quarter so it fills the phone held sideways. The app itself stays
// portrait (turning for real needs a new native build), so the whole view is rotated instead. The buttons for
// the frame then sit behind one round button that can be dragged anywhere, so nothing covers the picture.
export default function Live() {
  const insets = useSafeAreaInsets();
  const ws = useRef<WebSocket | null>(null);
  const [beeld, setBeeld] = useState<string | null>(null);
  const [maat, setMaat] = useState<{ w: number; h: number } | null>(null);
  const [tekst, setTekst] = useState('Verbinden met de fotolijst…');
  const [volledig, setVolledig] = useState(false);
  const { data: status } = useHub<Status>('/api/beheer/status');
  const uit = !beeld && status && !status.lijst.online;
  const leeg = uit ? `De fotolijst is nu niet bereikbaar${status.lijst.laatst ? ` (laatst gezien ${geleden(status.lijst.laatst)})` : ''}. Kijk of hij aan staat en wifi heeft.` : tekst;

  useEffect(() => {
    const s = getSessie();
    if (!s) return;
    const url = s.hub.replace(/^http/, 'ws') + '/live';
    // React Native sends headers with the upgrade; the hub accepts the phone's key there.
    const Sock = WebSocket as unknown as new (u: string, p: string[] | undefined, o: { headers: Record<string, string> }) => WebSocket;
    const w = new Sock(url, undefined, { headers: { Authorization: `Bearer ${s.sleutel}` } });
    w.binaryType = 'arraybuffer';
    ws.current = w;
    let geopend = false;
    const wachtKlok = setTimeout(() => setTekst('De fotolijst reageert nog niet. Staat hij aan en heeft hij internet?'), 35000);
    noteerEigen();
    w.onopen = () => { geopend = true; setTekst('Wachten op het eerste beeld van de fotolijst (tot een halve minuut)…'); };
    w.onmessage = (e) => {
      if (typeof e.data === 'string') return;
      clearTimeout(wachtKlok);
      setBeeld(`data:image/jpeg;base64,${naarBase64(e.data as ArrayBuffer)}`);
    };
    w.onclose = () => {
      clearTimeout(wachtKlok);
      if (ws.current !== w) return;
      ws.current = null;
      setBeeld(null);
      setTekst(geopend ? 'De verbinding is verbroken.' : 'Kon geen verbinding maken met de server.');
    };
    return () => { clearTimeout(wachtKlok); ws.current = null; w.close(); noteerEigen(); };
  }, []);

  const stuur = (o: Invoer) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(o)); };
  const toets = (code: number) => stuur({ soort: 'toets', code });
  const vlak = { beeld, maat, setMaat, leeg, stuur };

  if (volledig) return <VolledigScherm {...vlak} toets={toets} terug={() => setVolledig(false)} />;

  return (
    <View style={[st.scherm, { paddingTop: insets.top + Space.sm, paddingBottom: insets.bottom + Space.sm }]}>
      <View style={st.kop}>
        <T v="headline" kleur="#FFFFFF">Meekijken</T>
        <View style={st.kopRechts}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volledig scherm, houd je telefoon dwars" onPress={() => setVolledig(true)} style={st.kopKnop}>
            <T v="headline" kleur="#FFFFFF">Volledig scherm</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Sluiten" onPress={() => router.back()} style={[st.kopKnop, { alignItems: 'flex-end' }]}>
            <T v="headline" kleur="#FFFFFF">Sluiten</T>
          </Pressable>
        </View>
      </View>

      <Vlak {...vlak} style={st.vak} />
      <T v="footnote" kleur="#D9D4CA" style={{ textAlign: 'center', marginVertical: Space.sm }}>{beeld ? 'Op het scherm staat dat je meekijkt. Tik op het beeld om erop te tikken.' : ' '}</T>

      <View style={st.knoppen}>
        <LiveKnop label="Terug" uit={!beeld} onPress={() => toets(4)} />
        <LiveKnop label="Scherm aan" uit={!beeld} onPress={() => toets(224)} />
        <LiveKnop label="Zachter" uit={!beeld} onPress={() => toets(25)} />
        <LiveKnop label="Harder" uit={!beeld} onPress={() => toets(24)} />
      </View>
    </View>
  );
}

type VlakProps = {
  beeld: string | null; maat: { w: number; h: number } | null; setMaat: (m: { w: number; h: number }) => void;
  leeg: string; stuur: (o: Invoer) => void;
};

/** Full screen, turned a quarter: the picture edge to edge, with one round button that opens the buttons. */
function VolledigScherm({ toets, terug, ...vlak }: VlakProps & { toets: (code: number) => void; terug: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  // Turned, the long side of the phone is the width
  const breed = Math.max(W, H), hoog = Math.min(W, H);
  const [om, setOm] = useState(false);
  const [paneel, setPaneel] = useState(false);
  const [knop, setKnop] = useState<Punt>({ x: breed - RAND, y: RAND });
  const [uitleg, setUitleg] = useState(true);
  useEffect(() => { const t = setTimeout(() => setUitleg(false), 4000); return () => clearTimeout(t); }, []);
  const klem = (p: Punt) => ({ x: Math.max(KNOP / 2, Math.min(breed - KNOP / 2, p.x)), y: Math.max(KNOP / 2, Math.min(hoog - KNOP / 2, p.y)) });

  const gedraaid: ViewStyle = {
    position: 'absolute', width: breed, height: hoog, left: (W - breed) / 2, top: (H - hoog) / 2,
    transform: [{ rotate: om ? '-90deg' : '90deg' }],
  };
  const doe = (f: () => void) => () => { f(); setPaneel(false); };
  // From the screen to the turned view: around the middle of the screen, a quarter back. Worked out here,
  // because platforms differ in whether a touch's own coordinates follow a rotation.
  const naarLokaal = (px: number, py: number): Punt => {
    const sx = px - W / 2, sy = py - H / 2;
    return om ? { x: breed / 2 - sy, y: hoog / 2 + sx } : { x: breed / 2 + sy, y: hoog / 2 - sx };
  };

  return (
    <View style={st.zwart}>
      <StatusBar hidden />
      <View style={gedraaid}>
        <Vlak {...vlak} style={[StyleSheet.absoluteFill, { justifyContent: 'center' }]}
          naarLokaal={naarLokaal} knop={knop} zetKnop={(p) => setKnop(klem(p))} tikKnop={() => setPaneel((x) => !x)}
          dicht={paneel ? () => setPaneel(false) : undefined} />
        {uitleg && !paneel ? (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={st.uitleg} pointerEvents="none">
            <T v="subhead" kleur="#FFFFFF" style={{ textAlign: 'center' }}>Houd je telefoon dwars. Tik op het tandwiel voor de knoppen, sleep het als het in de weg zit.</T>
          </Animated.View>
        ) : null}
        {paneel ? (
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={st.paneel}>
            <View style={st.paneelRij}>
              <LiveKnop rij label="Terug" uit={!vlak.beeld} onPress={doe(() => toets(4))} />
              <LiveKnop rij label="Scherm aan" uit={!vlak.beeld} onPress={doe(() => toets(224))} />
              <LiveKnop rij label="Zachter" uit={!vlak.beeld} onPress={() => toets(25)} />
              <LiveKnop rij label="Harder" uit={!vlak.beeld} onPress={() => toets(24)} />
            </View>
            <View style={st.paneelRij}>
              <LiveKnop rij label="Draai om" onPress={doe(() => setOm((x) => !x))} zacht />
              <LiveKnop rij label="Rechtop" onPress={terug} zacht />
              <LiveKnop rij label="Sluiten" onPress={() => router.back()} zacht />
            </View>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * The live picture. Touches are handled by this view alone (its children never take them), so every point is
 * in its own coordinates, also when it is rotated. A tap or swipe on the picture goes to the frame and shows a
 * ring where the finger was. With `knop`, a round settings button sits on top: tap it, or drag it away.
 * With `dicht`, a tap anywhere only closes the open buttons.
 */
function Vlak({ beeld, maat, setMaat, leeg, stuur, style, naarLokaal, knop, zetKnop, tikKnop, dicht }: VlakProps & {
  style: object;
  /** For a rotated view: turns a point on the screen into a point in this view. */
  naarLokaal?: (pageX: number, pageY: number) => Punt;
  knop?: Punt; zetKnop?: (p: Punt) => void; tikKnop?: () => void; dicht?: () => void;
}) {
  const [vak, setVak] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [ringen, setRingen] = useState<(Punt & { id: number })[]>([]);
  const druk = useRef<{ start: Punt; soort: 'beeld' | 'knop'; vanaf: Punt; ver: number } | null>(null);
  const volgende = useRef(0);

  const punt = (e: GestureResponderEvent): Punt => (naarLokaal
    ? naarLokaal(e.nativeEvent.pageX, e.nativeEvent.pageY)
    : { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
  // The picture keeps its shape (contain), so find where it really is inside the box.
  function deel(p: Punt) {
    const m = maat ?? { w: 16, h: 10 };
    const schaal = Math.min(vak.w / m.w, vak.h / m.h);
    const b = m.w * schaal, h = m.h * schaal;
    return { x: (p.x - (vak.w - b) / 2) / b, y: (p.y - (vak.h - h) / 2) / h };
  }
  const klem = (v: number) => Math.max(0, Math.min(1, v));
  function ring(p: Punt) {
    const id = volgende.current++;
    setRingen((r) => [...r.slice(-4), { ...p, id }]);
    setTimeout(() => setRingen((r) => r.filter((x) => x.id !== id)), 600);
  }

  return (
    <View style={style} pointerEvents="box-only"
      onLayout={(e: LayoutChangeEvent) => setVak({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onStartShouldSetResponder={() => !!beeld || !!knop || !!dicht} onMoveShouldSetResponder={() => false}
      onResponderTerminationRequest={() => druk.current?.soort !== 'knop'}
      onResponderGrant={(e) => {
        const p = punt(e);
        const opKnop = !!knop && Math.hypot(p.x - knop.x, p.y - knop.y) <= KNOP / 2 + Space.sm;
        druk.current = { start: p, soort: opKnop ? 'knop' : 'beeld', vanaf: knop ?? p, ver: 0 };
      }}
      onResponderMove={(e) => {
        const d = druk.current;
        if (!d) return;
        const p = punt(e);
        d.ver = Math.max(d.ver, Math.hypot(p.x - d.start.x, p.y - d.start.y));
        if (d.soort === 'knop' && d.ver > Space.sm) zetKnop?.({ x: d.vanaf.x + p.x - d.start.x, y: d.vanaf.y + p.y - d.start.y });
      }}
      onResponderRelease={(e) => {
        const d = druk.current; druk.current = null;
        if (!d) return;
        if (d.soort === 'knop') { if (d.ver <= Space.sm) tikKnop?.(); return; }
        if (dicht) return dicht();
        if (!beeld) return;
        const a = deel(d.start), b = deel(punt(e));
        if (a.x < 0 || a.x > 1 || a.y < 0 || a.y > 1) return;
        ring(d.start);
        const ver = Math.hypot(b.x - a.x, b.y - a.y);
        if (ver < 0.015) stuur({ soort: 'tik', x: a.x, y: a.y });
        else stuur({ soort: 'veeg', x: a.x, y: a.y, x2: klem(b.x), y2: klem(b.y), ms: Math.round(Math.min(1500, Math.max(400, ver * 1500))) });
      }}
      accessible accessibilityLabel={beeld ? 'Live beeld van de fotolijst. Tik om te tikken, sleep om te vegen.' : leeg}>
      {beeld ? (
        <Image source={{ uri: beeld }} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} cachePolicy="none"
          onLoad={(e) => { if (!maat || maat.w !== e.source.width) setMaat({ w: e.source.width, h: e.source.height }); }} />
      ) : (
        <T v="body" kleur="#FFFFFF" style={{ textAlign: 'center', padding: Space.xl }}>{leeg}</T>
      )}
      {ringen.map((r) => <Ring key={r.id} x={r.x} y={r.y} />)}
      {knop ? (
        <View style={[st.tandwiel, { left: knop.x - KNOP / 2, top: knop.y - KNOP / 2 }]} accessibilityLabel="Knoppen voor de fotolijst">
          <Icon name="gear" size={24} kleur="opFoto" />
        </View>
      ) : null}
    </View>
  );
}

/** Where the finger touched: a ring that grows and fades, so you see that the tap went through. */
const RING = 56;
function Ring({ x, y }: Punt) {
  const v = useSharedValue(0);
  useEffect(() => { v.set(withTiming(1, { duration: 500, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never })); }, [v]);
  const stijl = useAnimatedStyle(() => ({ opacity: 0.9 * (1 - v.value), transform: [{ scale: 0.4 + v.value * 0.9 }] }));
  return <Animated.View pointerEvents="none" style={[st.ring, { left: x - RING / 2, top: y - RING / 2 }, stijl]} />;
}

function LiveKnop({ label, onPress, uit = false, zacht = false, rij = false }: { label: string; onPress: () => void; uit?: boolean; zacht?: boolean; rij?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: uit }} disabled={uit} onPress={onPress}
      style={({ pressed }) => [st.knop, rij && st.knopInRij, zacht && st.knopZacht, { opacity: uit ? 0.4 : pressed ? 0.7 : 1 }]}>
      <T v="subhead" kleur="#FFFFFF" style={{ fontWeight: '600' }}>{label}</T>
    </Pressable>
  );
}

const st = stijlen(() => ({
  scherm: { flex: 1, backgroundColor: C.black, paddingHorizontal: Space.lg },
  zwart: { flex: 1, backgroundColor: '#000000', overflow: 'hidden', userSelect: 'none' },
  kop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Space.sm },
  kopRechts: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  kopKnop: { minHeight: Size.tap, minWidth: Size.tap, justifyContent: 'center' },
  vak: { flex: 1, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: '#000000', justifyContent: 'center' },
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  knop: { flexGrow: 1, flexBasis: '45%', minHeight: Size.tap, paddingHorizontal: Space.md, borderRadius: Radius.md, backgroundColor: '#1E4A68', alignItems: 'center', justifyContent: 'center' },
  knopZacht: { backgroundColor: 'rgba(255,255,255,0.12)' },
  tandwiel: {
    position: 'absolute', width: KNOP, height: KNOP, borderRadius: KNOP / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(6,18,27,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)',
  },
  ring: { position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.25)' },
  uitleg: { position: 'absolute', left: Space.xxl, right: Space.xxl, bottom: Space.xl, padding: Space.md, borderRadius: Radius.md, backgroundColor: 'rgba(6,18,27,0.8)' },
  paneel: {
    position: 'absolute', alignSelf: 'center', top: '50%', width: 520, maxWidth: '86%', transform: [{ translateY: -Size.tap - Space.md }],
    padding: Space.md, gap: Space.sm, borderRadius: Radius.lg, backgroundColor: 'rgba(6,18,27,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  paneelRij: { flexDirection: 'row', gap: Space.sm },
  // In the panel the buttons share one row each
  knopInRij: { flexBasis: 0 },
}));
