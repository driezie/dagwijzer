import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { Groep, SchakelRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { C, Radius, Space, stijlen } from '@/constants/theme';
import { hub, opdracht, useHub } from '@/lib/api';
import type { Status } from '@/lib/types';

// The screen's own colours (screen/components/theme.js, PALETTES): light side and dark side of the screen.
const KLEUREN = [
  { id: 'zee', naam: 'Zee', links: '#F3FBFC', rechts: '#0E3550' },
  { id: 'zand', naam: 'Zand', links: '#FBF5EA', rechts: '#3A2414' },
  { id: 'bos', naam: 'Bos', links: '#F1F7EF', rechts: '#16361F' },
  { id: 'lavendel', naam: 'Lavendel', links: '#F6F3FB', rechts: '#271C49' },
  { id: 'roos', naam: 'Roos', links: '#FCF3F5', rechts: '#3F1424' },
  { id: 'oker', naam: 'Oker', links: '#FCF8EC', rechts: '#33260A' },
  { id: 'mint', naam: 'Mint', links: '#EFF8F6', rechts: '#0F3530' },
  { id: 'leisteen', naam: 'Leisteen', links: '#F3F5F7', rechts: '#1C2631' },
  { id: 'contrast', naam: 'Contrast', links: '#FFFFFF', rechts: '#000000' },
];

export default function Thema() {
  // The hub remembers the last choice; until it answers, nothing is marked (no guessing).
  const { data: s } = useHub<Status>('/api/beheer/status');
  const [eigen, setEigen] = useState<string | null>(null);
  const gekozen = eigen ?? s?.thema ?? null;
  const [bezig, setBezig] = useState<string | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  // Glass look on the screen (a test): shown as chosen at once, back if the hub says no
  const [glasEigen, setGlasEigen] = useState<boolean | null>(null);
  const glas = glasEigen ?? s?.glas ?? false;
  const [glasBezig, setGlasBezig] = useState(false);

  async function zetGlas(aan: boolean) {
    setGlasBezig(true); setGlasEigen(aan); setMelding(null);
    try {
      await hub('/api/beheer/lijst/opdracht', { type: 'glas', waarde: aan ? 'aan' : 'uit' });
      setMelding({ tekst: aan ? 'Glas staat binnen een minuut op het scherm.' : 'Het scherm is binnen een minuut weer zoals eerst.' });
    } catch (e) { setGlasEigen(null); setMelding({ tekst: (e as Error).message, fout: true }); }
    finally { setGlasBezig(false); }
  }

  async function kies(id: string, naam: string) {
    setBezig(id); setMelding(null);
    try {
      await opdracht('thema', id);
      setEigen(id);
      setMelding({ tekst: `${naam} staat binnen een minuut op het scherm.` });
    } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    finally { setBezig(null); }
  }

  return (
    <Pagina titel="Thema" terug intro="De kleuren van het scherm. De app zelf blijft zoals hij is.">
      <View style={st.raster}>
        {KLEUREN.map((k) => {
          const actief = gekozen === k.id;
          return (
            <Pressable key={k.id} accessibilityRole="radio" accessibilityState={{ checked: actief, busy: bezig === k.id }}
              accessibilityLabel={`${k.naam}${actief ? ', gekozen' : ''}`} disabled={!!bezig}
              onPress={() => void kies(k.id, k.naam)} style={[st.thema, actief && st.actief]}>
              <View style={st.staal}>
                <View style={{ flex: 1, backgroundColor: k.links }} />
                <View style={{ flex: 1, backgroundColor: k.rechts }} />
              </View>
              <T v="headline">{k.naam}</T>
              <T v="footnote" kleur={C.muted}>{bezig === k.id ? 'Wordt verstuurd…' : actief ? 'Gekozen' : ' '}</T>
            </Pressable>
          );
        })}
      </View>
      <Groep titel="Uitstraling" voet="Een proef. Zet glas uit als het scherm er trager van wordt.">
        <SchakelRij titel="Glas" sub="Vlakken als matglas, zoals in deze app" waarde={glas} uit={glasBezig || !s} kies={(v) => void zetGlas(v)} />
      </Groep>
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Pagina>
  );
}

const st = stijlen(() => ({
  raster: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md },
  thema: { width: '47%', flexGrow: 1, backgroundColor: C.melkglas, padding: Space.sm, borderRadius: Radius.lg, borderWidth: 2, borderColor: C.border, gap: 2 },
  actief: { borderColor: C.primary, borderWidth: 4, padding: Space.sm - 2 },
  staal: { flexDirection: 'row', height: 64, borderRadius: Radius.sm, overflow: 'hidden', marginBottom: Space.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
}));
