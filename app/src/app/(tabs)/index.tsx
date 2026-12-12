import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Kaart, Knop, Knoppen, Melding, Pil, Scherm, T } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { hub, opdracht, useHub } from '@/lib/api';
import { geleden, uur } from '@/lib/format';
import type { Status } from '@/lib/types';

// Today: is everything working, what did we send, did oma answer. Refreshes every 20 seconds.
export default function Vandaag() {
  const { data: s, fout, bezig, vernieuw } = useHub<Status>('/api/beheer/status', 20000);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  const t = s?.tablet ?? {};
  const lb = s?.laatsteBericht;
  const aw = s?.antwoord && lb && s.antwoord.id === lb.id ? s.antwoord : null;
  const gelezen = lb && t.berichtGelezen?.id === lb.id ? t.berichtGelezen : null;

  async function weg() {
    try { await opdracht('bericht-weg'); setMelding({ tekst: 'Het bericht gaat van het scherm.' }); void vernieuw(); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }
  async function lijst(type: 'herladen' | 'update') {
    try { await hub('/api/beheer/lijst/opdracht', { type }); setMelding({ tekst: 'De fotolijst doet het binnen een minuut.' }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <Scherm titel="Vandaag" vernieuw={vernieuw} bezig={bezig && !!s}>
      {fout && !s ? <Melding tekst={fout} fout /> : null}

      <Kaart titel="Tablet" rechts={s ? <Pil soort={s.online ? 'ok' : 'mis'} tekst={s.online ? 'Online' : 'Offline'} /> : null}>
        <View style={{ gap: Space.xs }}>
          <T v="body">Laatste contact: {s ? geleden(s.laatsteHartslag) : '…'}</T>
          {t.batterij != null ? <T v="body">Batterij: {t.batterij}%{t.laadt ? ', laadt op' : ''}</T> : null}
          {t.nu ? <T v="body">Op het scherm: {t.nu}</T> : null}
          {t.versie ? <T v="footnote" kleur={C.muted}>Versie {t.versie}</T> : null}
        </View>
      </Kaart>

      <Kaart titel="Bericht voor oma">
        {lb ? (
          <View style={{ gap: Space.sm }}>
            <T v="body">&ldquo;{lb.tekst}&rdquo;</T>
            <T v="footnote" kleur={C.muted}>Van {lb.van}, {geleden(lb.tijd)}</T>
            {aw ? <Pil soort="ok" tekst={`Oma antwoordde "${aw.tekst}" om ${uur(aw.tijd)}`} />
              : gelezen ? <Pil soort="ok" tekst={`Gelezen om ${uur(gelezen.tijd)}`} />
              : <Pil tekst="Nog niet gelezen" />}
          </View>
        ) : (
          <T v="body" kleur={C.muted}>Er staat nu geen bericht op het scherm.</T>
        )}
        <Knoppen>
          <Knop label="Bericht sturen" onPress={() => router.push('/bericht')} />
          {lb ? <Knop label="Bericht weghalen" soort="zacht" onPress={() => void weg()} /> : null}
        </Knoppen>
      </Kaart>

      <Kaart titel="Fotolijst" rechts={s ? <Pil soort={s.lijst.online ? 'ok' : 'mis'} tekst={s.lijst.online ? 'Online' : 'Offline'} /> : null}>
        <View style={{ gap: Space.xs }}>
          <T v="body">Laatste contact: {s ? geleden(s.lijst.laatst) : '…'}</T>
          {s?.lijst.nu ? <T v="body">Op het scherm: {s.lijst.nu}</T> : null}
          {s?.lijst.versie ? <T v="footnote" kleur={C.muted}>Versie {s.lijst.versie}</T> : null}
          {s?.lijst.fout ? <T v="footnote" kleur={C.badInk}>Laatste fout bij meekijken: {s.lijst.fout}</T> : null}
        </View>
        <Knoppen>
          <Knop label="Live meekijken" onPress={() => router.push('/live')} hint="Zie wat er op de fotolijst staat en bedien hem" />
          <Knop label="Fotolijst herladen" soort="zacht" onPress={() => void lijst('herladen')} />
        </Knoppen>
      </Kaart>

      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Scherm>
  );
}
