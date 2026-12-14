import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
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

// Live view of the photo frame over the hub's WebSocket /live (docs/API.md §7): JPEG pictures in, taps and
// swipes out as fractions of the picture. Same behaviour as the admin page.
export default function Live() {
  const insets = useSafeAreaInsets();
  const ws = useRef<WebSocket | null>(null);
  const [beeld, setBeeld] = useState<string | null>(null);
  const [maat, setMaat] = useState<{ w: number; h: number } | null>(null);
  const [vak, setVak] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [tekst, setTekst] = useState('Verbinden met de fotolijst…');
  const druk = useRef<{ x: number; y: number } | null>(null);
  const { data: status } = useHub<Status>('/api/beheer/status');
  const uit = !beeld && status && !status.lijst.online;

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

  // The picture keeps its shape (contain), so find where it really is inside the box.
  function plek(e: GestureResponderEvent) {
    const m = maat ?? { w: 16, h: 10 };
    const schaal = Math.min(vak.w / m.w, vak.h / m.h);
    const b = m.w * schaal, h = m.h * schaal;
    return { x: (e.nativeEvent.locationX - (vak.w - b) / 2) / b, y: (e.nativeEvent.locationY - (vak.h - h) / 2) / h };
  }
  const klem = (v: number) => Math.max(0, Math.min(1, v));

  return (
    <View style={[st.scherm, { paddingTop: insets.top + Space.sm, paddingBottom: insets.bottom + Space.sm }]}>
      <View style={st.kop}>
        <T v="headline" kleur="#FFFFFF">Meekijken</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Sluiten" onPress={() => router.back()} style={st.sluit}>
          <T v="headline" kleur="#FFFFFF">Sluiten</T>
        </Pressable>
      </View>

      <View style={st.vak} onLayout={(e: LayoutChangeEvent) => setVak({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        onStartShouldSetResponder={() => !!beeld} onMoveShouldSetResponder={() => !!beeld}
        onResponderGrant={(e) => { druk.current = plek(e); }}
        onResponderRelease={(e) => {
          const a = druk.current, b = plek(e); druk.current = null;
          if (!a || a.x < 0 || a.x > 1 || a.y < 0 || a.y > 1) return;
          const ver = Math.hypot(b.x - a.x, b.y - a.y);
          if (ver < 0.015) stuur({ soort: 'tik', x: a.x, y: a.y });
          else stuur({ soort: 'veeg', x: a.x, y: a.y, x2: klem(b.x), y2: klem(b.y), ms: Math.round(Math.min(1500, Math.max(400, ver * 1500))) });
        }}
        accessible accessibilityLabel={beeld ? 'Live beeld van de fotolijst. Tik om te tikken, sleep om te vegen.' : tekst}>
        {beeld ? (
          <Image source={{ uri: beeld }} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} cachePolicy="none"
            onLoad={(e) => { if (!maat || maat.w !== e.source.width) setMaat({ w: e.source.width, h: e.source.height }); }} />
        ) : (
          <T v="body" kleur="#FFFFFF" style={{ textAlign: 'center', padding: Space.xl }}>{uit ? `De fotolijst is nu niet bereikbaar${status.lijst.laatst ? ` (laatst gezien ${geleden(status.lijst.laatst)})` : ''}. Kijk of hij aan staat en wifi heeft.` : tekst}</T>
        )}
      </View>
      <T v="footnote" kleur="#D9D4CA" style={{ textAlign: 'center', marginVertical: Space.sm }}>{beeld ? 'Tik op het beeld om op de fotolijst te tikken.' : ' '}</T>

      <View style={st.knoppen}>
        <LiveKnop label="Terug" uit={!beeld} onPress={() => stuur({ soort: 'toets', code: 4 })} />
        <LiveKnop label="Scherm aan" uit={!beeld} onPress={() => stuur({ soort: 'toets', code: 224 })} />
        <LiveKnop label="Zachter" uit={!beeld} onPress={() => stuur({ soort: 'toets', code: 25 })} />
        <LiveKnop label="Harder" uit={!beeld} onPress={() => stuur({ soort: 'toets', code: 24 })} />
      </View>
    </View>
  );
}

function LiveKnop({ label, onPress, uit }: { label: string; onPress: () => void; uit: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: uit }} disabled={uit} onPress={onPress}
      style={({ pressed }) => [st.knop, { opacity: uit ? 0.4 : pressed ? 0.7 : 1 }]}>
      <T v="subhead" kleur="#FFFFFF" style={{ fontWeight: '600' }}>{label}</T>
    </Pressable>
  );
}

const st = stijlen(() => ({
  scherm: { flex: 1, backgroundColor: C.black, paddingHorizontal: Space.lg },
  kop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Space.sm },
  sluit: { minHeight: Size.tap, minWidth: Size.tap, justifyContent: 'center', alignItems: 'flex-end' },
  vak: { flex: 1, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: '#000000', justifyContent: 'center' },
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  knop: { flexGrow: 1, flexBasis: '45%', minHeight: Size.tap, borderRadius: Radius.md, backgroundColor: '#1E4A68', alignItems: 'center', justifyContent: 'center' },
}));
