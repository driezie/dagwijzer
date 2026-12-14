import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { Melding } from '@/components/ui';
import { Avatar } from '@/components/ui/avatar';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { useThema } from '@/constants/theme';
import { useWeergave } from '@/lib/weergave';
import { laadProfiel, useProfiel } from '@/lib/profiel';
import { hub, uitloggen } from '@/lib/api';
import { useSessie } from '@/lib/session';

/** Counts quick taps in `tikken`: true (and starts over) on the 4th tap within 3 seconds. */
function vierdeTik(tikken: number[]) {
  const nu = Date.now();
  const recent = tikken.filter((t) => nu - t < 3000);
  tikken.length = 0;
  if (recent.length >= 3) return true;
  tikken.push(...recent, nu);
  return false;
}

// Instellingen: oma's card on top, then the photo frame (theme, routines, appointments), you, about (with the app version and updating
// the photo frame, as Pootpad has it), and logging out. Grouped rows with plain line icons, like the
// settings of the Claude app. Help for a photo frame that is off opens from the status card on Vandaag.
export default function Instellingen() {
  const { sessie } = useSessie();
  const profiel = useProfiel();
  const thema = useThema();
  const weergave = useWeergave();
  useEffect(() => { void laadProfiel(); }, []);
  const versie = Constants.expoConfig?.version ?? '';
  const build = Constants.expoConfig?.ios?.buildNumber;
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  // Hidden for the family: tapping the app version 4 times opens Android's settings on the photo frame
  // (the frame keeps them open for 10 minutes, then goes back to Dagwijzer by itself).
  const tikken = useRef<number[]>([]);
  function tikVersie() {
    if (!vierdeTik(tikken.current)) return;
    Alert.alert('Instellingen op de fotolijst openen?', 'De instellingen van Android staan dan 10 minuten open op het scherm. Daarna komt nu en zo vanzelf terug.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Openen', onPress: () => void openInstellingen() },
    ]);
  }
  async function openInstellingen() {
    setMelding(null);
    try { await hub('/api/beheer/lijst/opdracht', { type: 'instellingen', waarde: 'alles' }); setMelding({ tekst: 'De instellingen gaan binnen een minuut open op de fotolijst.' }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  async function werkLijstBij() {
    setMelding(null);
    try { await hub('/api/beheer/lijst/opdracht', { type: 'update' }); setMelding({ tekst: 'De fotolijst zoekt binnen een minuut naar een nieuwe versie.' }); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  function vraagUitloggen() {
    Alert.alert('Uitloggen?', 'Je kunt daarna weer inloggen met een nieuwe code van de fotolijst.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Uitloggen', style: 'destructive', onPress: () => void uitloggen() },
    ]);
  }

  return (
    <Pagina titel="Instellingen" vernieuw={() => void laadProfiel(true)}>
      <Groep>
        <GroepRij titel={profiel.naam} sub="Naam en foto aanpassen" beeld={<Avatar profiel={profiel} size={52} />} speel="sprong" onPress={() => router.push('/profiel')} />
      </Groep>
      <Groep titel="Fotolijst">
        <GroepRij titel="Thema" sub="Voor het scherm van de fotolijst, niet de app" icon="palette" speel="kantel" onPress={() => router.push('/thema')} />
        <GroepRij titel="Routines" sub="Vaste momenten van de dag" icon="clock" speel="rond" onPress={() => router.push('/ritme')} />
        <GroepRij titel="Afspraken" sub="Of de agenda goed binnenkomt" icon="calendar" speel="sprong" onPress={() => router.push('/agenda')} />
        <GroepRij titel="Google Agenda" sub="Een Google-account koppelen" icon="link" speel="sprong" onPress={() => router.push('/google')} />
      </Groep>
      <Groep titel="Jij">
        <GroepRij titel="Meldingen" icon="bell" speel="wiebel" onPress={() => router.push('/meldingen')} />
        <GroepRij titel="Familie toevoegen" icon="phone" speel="sprong" onPress={() => router.push('/telefoons')} />
        <GroepRij titel="Weergave" icon={thema === 'donker' ? 'moon' : 'sun'} waarde={{ auto: 'Automatisch', licht: 'Licht', donker: 'Donker' }[weergave]} speel="draai" onPress={() => router.push('/weergave')} />
      </Groep>
      <Groep titel="Over nu en zo" voet="De app nu en zo is gemaakt door Driezie Studio uit Ede.">
        <GroepRij titel="Versie van de app" icon="info" waarde={build ? `${versie} (${build})` : versie} verborgen onPress={tikVersie} />
        <GroepRij titel="Fotolijst bijwerken" sub="Hij werkt zichzelf bij. Niet wachten kan ook." icon="download" speel="sprong" onPress={() => void werkLijstBij()} />
      </Groep>
      <Melding tekst={melding?.tekst} fout={melding?.fout} />
      <Groep voet={sessie?.naam ? `Ingelogd als ${sessie.naam}. De fotolijst blijft gewoon werken.` : 'De fotolijst blijft gewoon werken.'}>
        <GroepRij titel="Uitloggen" icon="logout" gevaar onPress={vraagUitloggen} />
      </Groep>
    </Pagina>
  );
}
