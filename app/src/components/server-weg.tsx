// Covers the whole app while the hub does not answer: then nothing works, so nothing can be tapped either.
// It keeps asking the hub every few seconds and goes away by itself when the hub is back.
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { Button, IconTile } from '@/components/ui/kit';
import { C, MaxWidth, Space, stijlen } from '@/constants/theme';
import { peilServer, useBereik } from '@/lib/bereik';

const ELKE = 3000;
// A single hiccup that the first check clears does not flash the cover.
const NA = 800;

const tijd = (t: number) => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function ServerWeg() {
  const bereik = useBereik();
  const weg = bereik !== 'ok';
  const [zichtbaar, setZichtbaar] = useState(false);
  const [laatst, setLaatst] = useState<number | null>(null);
  const [bezig, setBezig] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!weg) return;
    const peil = () => { if (AppState.currentState === 'active') void peilServer().then(() => setLaatst(Date.now())); };
    peil();
    const t = setTimeout(() => setZichtbaar(true), NA);
    const p = setInterval(peil, ELKE);
    return () => { clearTimeout(t); clearInterval(p); setZichtbaar(false); };
  }, [weg]);

  async function nu() {
    setBezig(true);
    await peilServer();
    setLaatst(Date.now());
    setBezig(false);
  }

  const herstart = bereik === 'herstart';
  return (
    <Modal visible={weg && zichtbaar} animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View style={[st.vlak, { paddingTop: insets.top + Space.xl, paddingBottom: insets.bottom + Space.xl }]}
        accessibilityViewIsModal accessibilityLiveRegion="polite">
        <View style={st.midden}>
          <IconTile icon={herstart ? 'server' : 'wifiOff'} size={64} />
          <T v="title" style={st.tekst} accessibilityRole="header">
            {herstart ? 'De server start even opnieuw' : 'Geen verbinding met de server'}
          </T>
          <T kleur={C.muted} style={st.tekst}>
            {herstart
              ? 'Dit duurt meestal minder dan een minuut. Je kunt nu even niets doen. De app gaat vanzelf verder zodra de server er weer is.'
              : 'Controleer je wifi of mobiele data. Je kunt nu even niets doen. De app probeert het steeds opnieuw en gaat vanzelf verder.'}
          </T>
          <View style={st.wacht}>
            <ActivityIndicator color={C.primary} />
            <T v="footnote" kleur={C.muted}>{laatst ? `Opnieuw geprobeerd om ${tijd(laatst)}` : 'Bezig met verbinden'}</T>
          </View>
        </View>
        <View style={st.knop}>
          <Button label="Nu opnieuw proberen" icon="refresh" stijl="tinted" bezig={bezig} onPress={() => void nu()} />
        </View>
      </View>
    </Modal>
  );
}

const st = stijlen(() => ({
  vlak: { flex: 1, backgroundColor: C.background, paddingHorizontal: Space.xl, justifyContent: 'space-between' as const },
  midden: { flex: 1, justifyContent: 'center' as const, alignItems: 'center' as const, gap: Space.lg, alignSelf: 'center' as const, maxWidth: MaxWidth },
  tekst: { textAlign: 'center' as const, textWrap: 'balance' as const },
  wacht: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: Space.sm, marginTop: Space.sm },
  knop: { alignSelf: 'stretch' as const, maxWidth: MaxWidth, width: '100%' as const, marginHorizontal: 'auto' as const },
}));
