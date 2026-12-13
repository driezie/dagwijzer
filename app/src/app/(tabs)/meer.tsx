import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Pagina } from '@/components/ui/pagina';
import { laadProfiel, useProfiel } from '@/lib/profiel';
import { uitloggen } from '@/lib/api';
import { useSessie } from '@/lib/session';

// Instellingen: oma's card on top, then the photo frame, you, about, and logging out. Grouped rows with
// plain line icons, like the settings of the Claude app.
export default function Instellingen() {
  const { sessie } = useSessie();
  const profiel = useProfiel();
  useEffect(() => { void laadProfiel(); }, []);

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
        <GroepRij titel="Kleuren" icon="palette" speel="kantel" onPress={() => router.push('/thema')} />
        <GroepRij titel="Afspraken" icon="calendar" speel="sprong" onPress={() => router.push('/agenda')} />
        <GroepRij titel="Hulp bij de fotolijst" icon="wrench" speel="wiebel" onPress={() => router.push('/onderhoud')} />
      </Groep>
      <Groep titel="Jij">
        <GroepRij titel="Meldingen" icon="bell" speel="wiebel" onPress={() => router.push('/meldingen')} />
        <GroepRij titel="Familie toevoegen" icon="phone" speel="sprong" onPress={() => router.push('/telefoons')} />
      </Groep>
      <Groep titel="Over Dagwijzer">
        <GroepRij titel="Versie" icon="info" waarde={Constants.expoConfig?.version ?? ''} />
      </Groep>
      <Groep voet={sessie?.naam ? `Ingelogd als ${sessie.naam}. De fotolijst blijft gewoon werken.` : 'De fotolijst blijft gewoon werken.'}>
        <GroepRij titel="Uitloggen" icon="logout" gevaar onPress={vraagUitloggen} />
      </Groep>
    </Pagina>
  );
}
