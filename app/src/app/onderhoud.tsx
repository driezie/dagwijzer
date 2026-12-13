import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Kaart, Knop, Knoppen, Melding, Scherm, T } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { hub, useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import type { Status } from '@/lib/types';

const STAPPEN = [
  'Kijk of de stekker van de fotolijst in het stopcontact zit en het scherm aan is.',
  'Kijk of de wifi thuis werkt, bijvoorbeeld op je eigen telefoon.',
  'Haal de stekker van de fotolijst er tien seconden uit en doe hem er weer in.',
];

// Help with the photo frame: is it on, what to try when it is not, and two remote fixes (reload, look for an update).
export default function Hulp() {
  const { data: s, vernieuw } = useHub<Status>('/api/beheer/status', 10000);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const aan = s ? s.lijst.online : null;

  async function lijst(type: 'herladen' | 'update', klaar: string) {
    setMelding(null);
    try { await hub('/api/beheer/lijst/opdracht', { type }); setMelding({ tekst: klaar }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  return (
    <Scherm titel="Hulp bij de fotolijst" kop={false} vernieuw={vernieuw}>
      <Kaart titel={aan === null ? 'Even kijken…' : aan ? 'De fotolijst staat aan' : 'De fotolijst is niet bereikbaar'}>
        <T v="body" kleur={C.muted}>
          {aan === null ? 'Laden…'
            : aan ? 'Alles werkt. Gaat er toch iets mis op het scherm, laad de fotolijst dan opnieuw.'
            : `${s?.lijst.laatst ? `Laatst gezien ${geleden(s.lijst.laatst)}. ` : ''}Berichten en foto's komen aan zodra hij weer online is.`}
        </T>
        {aan ? (
          <Knoppen>
            <Knop label="Meekijken" onPress={() => router.push('/live')} />
            <Knop label="Opnieuw laden" soort="zacht" onPress={() => void lijst('herladen', 'De fotolijst laadt binnen een minuut opnieuw.')} />
          </Knoppen>
        ) : null}
      </Kaart>

      {aan === false ? (
        <Kaart titel="Wat kun je doen?">
          <View style={{ gap: Space.md }}>
            {STAPPEN.map((tekst, i) => (
              <View key={tekst} style={{ flexDirection: 'row', gap: Space.sm }}>
                <T v="headline">{i + 1}.</T>
                <T v="body" style={{ flex: 1 }}>{tekst}</T>
              </View>
            ))}
          </View>
        </Kaart>
      ) : null}

      {aan ? (
        <Kaart titel="Nieuwe versie">
          <T v="body" kleur={C.muted}>De fotolijst haalt zelf nieuwe versies op. Wil je niet wachten, dan kan het nu.</T>
          <Knoppen>
            <Knop label="Nu bijwerken" soort="zacht" onPress={() => void lijst('update', 'De fotolijst zoekt binnen een minuut naar een nieuwe versie.')} />
          </Knoppen>
        </Kaart>
      ) : null}
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Scherm>
  );
}
