import { router } from 'expo-router';
import { Alert } from 'react-native';

import { Kaart, Knop, Rij, Scherm, T } from '@/components/ui';
import { C } from '@/constants/theme';
import { hub } from '@/lib/api';
import { useSessie, wisSessie } from '@/lib/session';

export default function Meer() {
  const { sessie } = useSessie();

  function uitloggen() {
    Alert.alert('Uitloggen?', 'Deze telefoon wordt ontkoppeld. Opnieuw koppelen kan met een nieuwe koppelcode.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Uitloggen', style: 'destructive', onPress: async () => {
        await hub('/api/app/uitloggen', {}).catch(() => {});
        await wisSessie();
      } },
    ]);
  }

  return (
    <Scherm titel="Meer">
      <Kaart titel="Scherm">
        <Rij titel="Kleurthema" sub="De kleuren van de tablet" onPress={() => router.push('/thema')} />
        <Rij titel="Onderhoud" sub="Geluid, helderheid, herladen, schermafbeelding" onPress={() => router.push('/onderhoud')} />
        <Rij titel="Agenda" sub="De afspraken die de schermen laten zien" onPress={() => router.push('/agenda')} />
        <Rij titel="Logboek" sub="Wat er de laatste tijd gebeurde" onPress={() => router.push('/logboek')} laatste />
      </Kaart>
      <Kaart titel="Deze app">
        <Rij titel="Meldingen" sub="Wanneer je telefoon je waarschuwt" onPress={() => router.push('/meldingen')} />
        <Rij titel="Telefoons" sub="Iemand koppelen of een telefoon ontkoppelen" onPress={() => router.push('/telefoons')} laatste />
      </Kaart>
      <T v="footnote" kleur={C.muted} style={{ marginBottom: 12 }}>
        Gekoppeld als {sessie?.naam} met {sessie?.hub.replace(/^https?:\/\//, '')}
      </T>
      <Knop label="Uitloggen" soort="zacht" onPress={uitloggen} />
    </Scherm>
  );
}
