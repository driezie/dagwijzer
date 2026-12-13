import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { Card } from '@/components/ui/kit';
import { SkeletKaart } from '@/components/ui/skelet';
import { Space } from '@/constants/theme';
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
    <Pagina titel="Hulp bij de fotolijst" terug vernieuw={vernieuw}>
      {aan === null ? <SkeletKaart /> : (
        <Groep voet={aan ? 'Gaat er iets mis op het scherm, laad hem dan opnieuw.'
          : `${s?.lijst.laatst ? `Laatst gezien ${geleden(s.lijst.laatst)}. ` : ''}Berichten en foto's komen aan zodra hij weer online is.`}>
          <GroepRij titel={aan ? 'De fotolijst staat aan' : 'De fotolijst is niet bereikbaar'} icon={aan ? 'wifi' : 'wifiOff'} />
          {aan ? <GroepRij titel="Meekijken" icon="live" speel="sprong" onPress={() => router.push('/live')} /> : null}
          {aan ? <GroepRij titel="Opnieuw laden" icon="refresh" speel="rond" onPress={() => void lijst('herladen', 'De fotolijst laadt binnen een minuut opnieuw.')} /> : null}
        </Groep>
      )}

      {aan === false ? (
        <Card titel="Wat kun je doen?">
          <View style={{ gap: Space.md }}>
            {STAPPEN.map((tekst, i) => (
              <View key={tekst} style={{ flexDirection: 'row', gap: Space.sm }}>
                <T v="headline">{i + 1}.</T>
                <T v="body" style={{ flex: 1 }}>{tekst}</T>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {aan ? (
        <Groep titel="Nieuwe versie" voet="De fotolijst werkt zichzelf bij. Niet wachten kan ook.">
          <GroepRij titel="Nu bijwerken" icon="download" speel="sprong" onPress={() => void lijst('update', 'De fotolijst zoekt binnen een minuut naar een nieuwe versie.')} />
        </Groep>
      ) : null}
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Pagina>
  );
}
