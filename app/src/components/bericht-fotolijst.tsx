// The message as oma sees it: a small copy of the photo frame's message screen (screen/components/message-screen.css), in the
// frame's own colour theme. Under it what happened: read or not, and oma's answer.
// While you type in the bar below (components/bericht-schrijven.tsx) it shows your draft instead, so you see
// how it will look before you send it.
// Status is always told with an icon and a word, never by colour alone (Jelte is colour blind).
import { StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { useMelkglas } from '@/components/ui/glas';
import { Icon, type IconName } from '@/components/ui/icon';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { SkeletKaart } from '@/components/ui/skelet';
import { C, type Kleur, Radius, Space, stijlen } from '@/constants/theme';
import { wachtOpAntwoord } from '@/lib/bericht';
import { geleden, uur } from '@/lib/format';
import { useProfiel } from '@/lib/profiel';
import type { Status } from '@/lib/types';

// The frame's colour themes (screen/styles/tokens.css, html[data-palette]): the screen, its light accent, the soft grey, the ink.
const THEMA: Record<string, { vlak: string; accent: string; grijs: string; inkt: string }> = {
  zee: { vlak: '#0E3550', accent: '#B6F0F3', grijs: '#9CC0D2', inkt: '#0E3550' },
  zand: { vlak: '#3A2414', accent: '#F3DDBB', grijs: '#E3CDB2', inkt: '#3A2414' },
  bos: { vlak: '#16361F', accent: '#CDE9C9', grijs: '#B8D7BD', inkt: '#16361F' },
  lavendel: { vlak: '#271C49', accent: '#DDD4F4', grijs: '#CBC1EB', inkt: '#271C49' },
  roos: { vlak: '#3F1424', accent: '#F6D3DC', grijs: '#EBC3CF', inkt: '#3F1424' },
  oker: { vlak: '#33260A', accent: '#F5E3A8', grijs: '#E8D59A', inkt: '#33260A' },
  mint: { vlak: '#0F3530', accent: '#C4EAE2', grijs: '#B0DAD2', inkt: '#0F3530' },
  leisteen: { vlak: '#1C2631', accent: '#D5DDE5', grijs: '#C2CDD8', inkt: '#1C2631' },
  contrast: { vlak: '#000000', accent: '#FFE14D', grijs: '#E6E6E6', inkt: '#000000' },
};

export type Voorbeeld = { tekst: string; opties: string[]; van: string };

export function BerichtFotolijst({ s, concept }: { s: Status | null | undefined; concept: Voorbeeld | null }) {
  const profiel = useProfiel();
  const melk = useMelkglas();
  const lb = s?.laatsteBericht;
  const aw = s?.antwoord && lb && s.antwoord.id === lb.id ? s.antwoord : null;
  const gelezen = lb?.gelezen ?? null;
  const k = THEMA[s?.thema ?? ''] ?? THEMA.zee;
  // What the frame shows: your draft while you type, otherwise the message that is on it now.
  const toon = concept ?? (lb ? { tekst: lb.tekst, opties: lb.opties ?? [], van: lb.van } : null);
  if (!s && !concept) return <SkeletKaart />;
  return (
    <View style={st.blok}>
      <T v="title3" accessibilityRole="header">{concept ? 'Zo ziet oma het' : 'Op het scherm'}</T>

      <View style={[st.scherm, { backgroundColor: k.vlak }]} accessible
        accessibilityLabel={toon
          ? `${concept ? 'Voorbeeld' : 'Op het scherm'}: bericht van ${toon.van}. ${toon.tekst}${toon.opties.length ? `. Antwoordknoppen: ${toon.opties.join(', ')}` : ''}`
          : 'Er staat nu geen bericht op het scherm'}>
        {toon ? (
          <>
            <T v="footnote" kleur={k.accent} style={[st.label, st.vet]}>Nieuw bericht</T>
            <View style={st.midden}>
              <View style={[st.afzender, { backgroundColor: k.accent }]}>
                <T v="headline" kleur={k.inkt}>{(toon.van || 'F').charAt(0).toUpperCase()}</T>
              </View>
              <T v="footnote" kleur={k.grijs}>Van {toon.van}</T>
              <T kleur="#FFFFFF" numberOfLines={4} style={[st.tekst, toon.tekst.length > 90 && st.tekstLang]}>{toon.tekst}</T>
              <View style={st.knoppen}>
                {(toon.opties.length ? toon.opties : ['Gelezen']).map((o) => (
                  <View key={o} style={[st.knop, { backgroundColor: toon.opties.length ? '#FFFFFF' : k.accent }]}>
                    <T v="footnote" kleur={k.inkt} style={st.vet}>{o}</T>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : (
          <View style={st.midden}>
            <T v="subhead" kleur={k.grijs} style={st.centreer}>Er staat nu geen bericht op het scherm</T>
          </View>
        )}
      </View>

      <Lijst>
        <Beweeg key={concept ? 'voorbeeld' : lb ? `nu-${lb.id}` : 'leeg'}>
          {concept ? (
            <T v="footnote" kleur={C.muted} style={st.centreer}>Zo komt het op het scherm als je op versturen tikt.</T>
          ) : !lb ? (
            <T v="footnote" kleur={C.muted} style={st.centreer}>Schrijf hieronder iets. Het staat er binnen een minuut.</T>
          ) : (
            <View style={[st.status, melk]}>
              <Regel icon="send" kleur="muted" tekst={`Verstuurd door ${lb.van}, ${geleden(lb.tijd)}`} />
              <Regel icon={gelezen || aw ? 'check' : 'clock'} kleur={gelezen || aw ? 'okInk' : 'muted'} vet
                tekst={gelezen ? `Gelezen om ${uur(gelezen.tijd)}` : aw ? 'Gelezen' : 'Nog niet gelezen'} />
              {wachtOpAntwoord(s) ? <Regel icon="pending" kleur="primary" vet tekst={`Wacht op antwoord van ${profiel.naam}`} /> : null}
              {aw ? <Regel icon="heart" kleur="primary" vet tekst={`${profiel.naam} antwoordde "${aw.tekst}" om ${uur(aw.tijd)}`} /> : null}
            </View>
          )}
        </Beweeg>
      </Lijst>
    </View>
  );
}

function Regel({ icon, kleur, tekst, vet }: { icon: IconName; kleur: Kleur; tekst: string; vet?: boolean }) {
  return (
    <View style={st.regel}>
      <Icon name={icon} size={16} kleur={kleur} />
      <T v="subhead" kleur={kleur === 'muted' ? C.muted : C.ink} style={[st.regelTekst, vet && st.vet]}>{tekst}</T>
    </View>
  );
}

const st = stijlen(() => ({
  blok: { gap: Space.md },
  // The frame is landscape (16:10); a hairline keeps its edge visible in dark mode too.
  scherm: {
    aspectRatio: 16 / 10, borderRadius: Radius.lg, padding: Space.md, overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.glasRand,
  },
  label: { position: 'absolute', top: Space.md, left: Space.md },
  midden: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Space.xs, paddingHorizontal: Space.lg },
  afzender: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tekst: { fontSize: 20, lineHeight: 24, fontWeight: '700', textAlign: 'center', letterSpacing: -0.2 },
  tekstLang: { fontSize: 16, lineHeight: 20 },
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Space.xs, marginTop: Space.xs },
  knop: { height: 28, paddingHorizontal: Space.md, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  centreer: { textAlign: 'center' },
  status: { borderRadius: Radius.glas, paddingHorizontal: Space.lg, paddingVertical: Space.md, gap: Space.sm },
  regel: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 24 },
  regelTekst: { flexShrink: 1 },
  vet: { fontWeight: '600' },
}));
