import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Card, IconTile, Section } from '@/components/ui/kit';
import { Pagina } from '@/components/ui/pagina';
import { SkeletRijen } from '@/components/ui/skelet';
import { C, MaxWidth, Radius, Space } from '@/constants/theme';
import { beeldBron, useHub } from '@/lib/api';
import { uur } from '@/lib/format';
import { gebeurtenissen, type Logboek } from '@/lib/logboek';
import type { Fotos, Status } from '@/lib/types';

const datumTijd = (t: number) =>
  `${new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(t))} om ${uur(t)}`;

// One line of the activity log with all its context: for photos the photos themselves (who sent them, when,
// with their text), for an answer the message it belongs to, and always what the hub noted.
export default function GebeurtenisScherm() {
  const { t, n } = useLocalSearchParams<{ t: string; n?: string }>();
  const { data: s, fout, bezig } = useHub<Status>('/api/beheer/status', 20000);
  // The line itself comes from the whole log, as far as the Logboek had loaded it
  const { data: lb0 } = useHub<Logboek>(`/api/beheer/logboek?aantal=${Number(n) || 300}`);
  const { data: f } = useHub<Fotos>('/api/beheer/fotos');
  const breed = Math.min(useWindowDimensions().width, MaxWidth) - Space.lg * 2;
  const g = gebeurtenissen(lb0, f?.fotos).find((x) => String(x.tijd) === t);
  const lb = s?.laatsteBericht;
  const antwoordOp = g?.soort === 'antwoord' && lb && s?.antwoord?.id === lb.id ? lb : null;

  return (
    <Pagina titel={g?.soort === 'foto' ? (g.regels.length > 1 ? "Foto's" : 'Foto') : 'Details'} terug>
      {!s && bezig ? <Card><SkeletRijen aantal={3} /></Card> : null}
      {!s ? <Melding tekst={fout} fout /> : null}
      {s && lb0 && !g ? <Melding tekst="Deze regel staat niet meer in het logboek. De hub bewaart alleen de laatste regels." /> : null}
      {g ? (
        <>
          <View style={st.kop}>
            <IconTile icon={g.icon} size={56} />
            <View style={st.tekst}>
              <T v="title3">{g.titel}</T>
              <T v="subhead" kleur={C.muted}>{datumTijd(g.tijd)}</T>
              {g.sub ? <T v="body">{g.sub}</T> : null}
            </View>
          </View>

          {g.soort === 'foto' ? (
            <Section titel={g.fotos.length > 1 ? `De ${g.fotos.length} foto's` : 'De foto'}>
              {g.fotos.length ? g.fotos.map((foto) => (
                <Pressable key={foto.id} accessibilityRole="button" accessibilityHint="Opent de foto"
                  accessibilityLabel={`Foto${foto.van ? ` van ${foto.van}` : ''}, ${uur(foto.tijd)}${foto.tekst ? `, ${foto.tekst}` : ''}`}
                  onPress={() => router.push({ pathname: '/foto', params: { id: foto.id, van: foto.van, tijd: String(foto.tijd), tekst: foto.tekst, beschrijving: foto.beschrijving ?? '' } })}
                  style={({ pressed }) => [st.foto, pressed && { opacity: 0.8 }]}>
                  <Image source={beeldBron(`/api/beheer/foto/${foto.id}.jpg`)} contentFit="cover" cachePolicy="disk" transition={200}
                    style={{ width: breed, height: breed * 0.75, borderRadius: Radius.md, backgroundColor: C.soft }} />
                  {foto.tekst ? <T v="body">{foto.tekst}</T> : null}
                  <T v="footnote" kleur={C.muted}>{foto.van ? `Van ${foto.van}, ` : ''}{datumTijd(foto.tijd)}</T>
                </Pressable>
              )) : <T v="body" kleur={C.muted}>{g.regels.length > 1 ? "Deze foto's staan" : 'Deze foto staat'} niet meer op de fotolijst.</T>}
            </Section>
          ) : null}

          {antwoordOp ? (
            <Section titel="Op dit bericht">
              <Card>
                <T v="headline">&ldquo;{antwoordOp.tekst}&rdquo;</T>
                <T v="footnote" kleur={C.muted}>Van {antwoordOp.van}, {datumTijd(antwoordOp.tijd)}</T>
              </Card>
            </Section>
          ) : null}

          <Groep titel="Wat de hub noteerde" metIcoon={false}>
            {g.regels.map((r, i) => <GroepRij key={`${r.tijd}-${i}`} titel={r.tekst} sub={uur(r.tijd)} />)}
          </Groep>
        </>
      ) : null}
    </Pagina>
  );
}

const st = StyleSheet.create({
  kop: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.md },
  tekst: { flex: 1, gap: Space.xs },
  foto: { gap: Space.sm, marginBottom: Space.lg },
});
