import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Melding, Scherm, T } from '@/components/ui';
import { C, Radius, Space } from '@/constants/theme';
import { opdracht, useHub } from '@/lib/api';
import type { Status } from '@/lib/types';

// Same themes as the admin page (shared/themas/*.css): side bar, background, card, accent, ink.
const THEMAS = [
  { id: 'lucht', naam: 'Lucht', uitleg: 'Zacht kleurverloop', zij: '#DDEBFF', bg: '#E6F5EF', kaart: '#F6FAFF', accent: '#174B8C', ink: '#1A2233' },
  { id: 'zacht', naam: 'Zacht', uitleg: 'Warm en licht', zij: '#BFDDF7', bg: '#E6F2FD', kaart: '#FFFFFF', accent: '#0F4C8A', ink: '#0E2A45' },
  { id: 'papier', naam: 'Papier', uitleg: 'Rustig, als een krant', zij: '#F7F4EE', bg: '#F7F4EE', kaart: '#F7F4EE', accent: '#1D4A85', ink: '#1B1A17' },
  { id: 'natuur', naam: 'Natuur', uitleg: 'Linnen en salie', zij: '#DCE6D3', bg: '#F4F1E7', kaart: '#FBFAF4', accent: '#2B5734', ink: '#1F2B1C' },
  { id: 'donker', naam: 'Donker', uitleg: 'Donker en strak', zij: '#14151B', bg: '#0B0C10', kaart: '#171920', accent: '#86BBFF', ink: '#F2F1ED' },
  { id: 'contrast', naam: 'Contrast', uitleg: 'Zo helder mogelijk', zij: '#0A3A73', bg: '#FFFFFF', kaart: '#FFFFFF', accent: '#0A3A73', ink: '#000000' },
];

export default function Thema() {
  const { data: s, vernieuw } = useHub<Status>('/api/beheer/status', 5000);
  const [gevraagd, setGevraagd] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const nu = s?.tablet.thema ?? null;
  const wacht = gevraagd && gevraagd !== nu ? gevraagd : null;

  async function kies(id: string) {
    setGevraagd(id); setFout(null);
    try { await opdracht('thema', id); void vernieuw(); } catch (e) { setFout((e as Error).message); setGevraagd(null); }
  }

  return (
    <Scherm titel="Kleurthema" kop={false} intro="Alle thema's werken hetzelfde en hebben overal minstens 7:1 contrast. Alleen de kleuren verschillen.">
      <View style={st.raster}>
        {THEMAS.map((t) => {
          const actief = (wacht ?? nu) === t.id;
          return (
            <Pressable key={t.id} accessibilityRole="radio" accessibilityState={{ checked: actief }}
              accessibilityLabel={`${t.naam}, ${t.uitleg}${nu === t.id ? ', staat nu aan' : ''}${wacht === t.id ? ', wordt toegepast' : ''}`}
              onPress={() => void kies(t.id)} style={[st.thema, actief && st.actief]}>
              <View style={[st.mini, { backgroundColor: t.bg }]}>
                <View style={{ width: '40%', backgroundColor: t.zij, justifyContent: 'center', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 24, height: 4, borderRadius: 4, backgroundColor: t.ink }} />
                  <View style={{ width: 16, height: 4, borderRadius: 4, backgroundColor: t.accent }} />
                </View>
                <View style={{ flex: 1, padding: 8, gap: 4, justifyContent: 'center' }}>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: t.kaart }} />
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: t.accent }} />
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: t.kaart }} />
                </View>
              </View>
              <T v="headline">{t.naam}</T>
              <T v="footnote" kleur={C.muted}>{wacht === t.id ? 'Wordt toegepast…' : nu === t.id ? 'Staat nu aan' : t.uitleg}</T>
            </Pressable>
          );
        })}
      </View>
      <Melding tekst={fout} fout />
    </Scherm>
  );
}

const st = StyleSheet.create({
  raster: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md },
  thema: { width: '47%', flexGrow: 1, backgroundColor: C.surface, padding: Space.sm, borderRadius: Radius.lg, borderWidth: 2, borderColor: C.border, gap: 2 },
  actief: { borderColor: C.primary, borderWidth: 4, padding: Space.sm - 2 },
  mini: { flexDirection: 'row', height: 64, borderRadius: Radius.sm, overflow: 'hidden', marginBottom: Space.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
});
