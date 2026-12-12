import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { Kaart, Keuze, Knop, Knoppen, Melding, Scherm, T } from '@/components/ui';
import { C, Radius, Space } from '@/constants/theme';
import { beeldBron, opdracht, useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import type { Status } from '@/lib/types';

const VOLUME = [0, 20, 40, 60, 80, 100].map((v) => ({ waarde: v, label: v === 0 ? 'Uit' : `${v}%` }));
const HELDER = [25, 50, 75, 100].map((v) => ({ waarde: v, label: `${v}%` }));
const GELUIDEN = [
  { waarde: 'belletje', label: 'Belletje' }, { waarde: 'dingdong', label: 'Ding-dong' }, { waarde: 'klok', label: 'Klok' },
  { waarde: 'marimba', label: 'Marimba' }, { waarde: 'hard', label: 'Hard' },
];

// Maintenance of the screen: sound, brightness, reload, screenshot, unlock for 10 minutes, look for an update.
// Removing the kiosk lock for good stays on the admin page on purpose.
export default function Onderhoud() {
  const { data: s, vernieuw } = useHub<Status>('/api/beheer/status', 10000);
  const [volume, setVolume] = useState(60);
  const [helder, setHelder] = useState(100);
  const [geluid, setGeluid] = useState('belletje');
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  const [wachtShot, setWachtShot] = useState(false);

  async function doe(type: string, waarde: unknown, klaar: string) {
    setMelding(null);
    try { await opdracht(type, waarde); setMelding({ tekst: klaar }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }
  async function shot() {
    setWachtShot(true);
    await doe('screenshot', null, 'Het scherm maakt binnen een minuut een nieuwe schermafbeelding.');
    setTimeout(() => { setWachtShot(false); void vernieuw(); }, 70000);
  }

  return (
    <Scherm titel="Onderhoud" kop={false} vernieuw={vernieuw}>
      <Kaart titel="Op het scherm">
        {s?.screenshotTijd ? (
          <View style={{ gap: Space.xs }}>
            <Image source={beeldBron(`/api/beheer/screenshot?t=${s.screenshotTijd}`)} contentFit="contain" transition={0}
              style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: Radius.md, backgroundColor: C.black }}
              accessibilityLabel="Schermafbeelding van het scherm" />
            <T v="footnote" kleur={C.muted}>Gemaakt {geleden(s.screenshotTijd)}</T>
          </View>
        ) : <T v="body" kleur={C.muted}>Nog geen schermafbeelding.</T>}
        <Knoppen>
          <Knop label={wachtShot ? 'Wacht op het scherm…' : 'Nieuwe schermafbeelding'} onPress={() => void shot()} uit={wachtShot} />
          <Knop label="Pagina herladen" soort="zacht" onPress={() => void doe('herladen', null, 'Het scherm laadt Dagwijzer opnieuw.')} />
        </Knoppen>
      </Kaart>

      <Kaart titel="Geluid">
        <Keuze label="Volume" opties={VOLUME} waarde={volume} kies={setVolume} />
        <Knoppen><Knop label="Volume toepassen" onPress={() => void doe('volume', volume, `Het volume gaat naar ${volume}%.`)} /></Knoppen>
        <T v="subhead" style={{ fontWeight: '600', marginTop: Space.lg, marginBottom: Space.xs }}>Soort geluid</T>
        <Keuze label="Soort geluid" opties={GELUIDEN} waarde={geluid} kies={setGeluid} />
        <Knoppen>
          <Knop label="Laat horen op het scherm" soort="zacht" onPress={() => void doe('geluid', { naam: geluid }, 'Het scherm speelt het geluid af.')} />
          <Knop label="Dit geluid gebruiken" onPress={() => void doe('geluid', { naam: geluid, kies: true }, 'Het scherm gebruikt voortaan dit geluid.')} />
        </Knoppen>
      </Kaart>

      <Kaart titel="Helderheid">
        <Keuze label="Helderheid" opties={HELDER} waarde={helder} kies={setHelder} />
        <Knoppen><Knop label="Helderheid toepassen" onPress={() => void doe('helderheid', helder, `De helderheid gaat naar ${helder}%.`)} /></Knoppen>
      </Kaart>

      <Kaart titel="Vergrendeling en updates">
        <T v="body" kleur={C.muted}>Het scherm zit op slot, zodat oma alleen Dagwijzer ziet. Moet je er even bij, bijvoorbeeld voor de wifi?</T>
        <Knoppen>
          <Knop label="10 minuten openzetten" soort="zacht" onPress={() => void doe('onderhoud', 10, 'De vergrendeling staat 10 minuten open.')} />
          <Knop label="Nu zoeken naar een update" soort="zacht" onPress={() => void doe('update', null, 'Het scherm zoekt binnen een minuut naar een update.')} />
        </Knoppen>
      </Kaart>
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
    </Scherm>
  );
}
