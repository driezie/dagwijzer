import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import { InstellingenLijst } from '@/components/instellingen-lijst';
import { hub } from '@/lib/api';
import { laadProfiel, useProfiel } from '@/lib/profiel';
import { useSessie, wisSessie } from '@/lib/session';

// Instellingen: a native grouped list (SwiftUI Form on iOS) with a large title that collapses into
// the bar. Who you are on top, the screens at oma's, this phone, about, and logging out.
export default function Instellingen() {
  const { sessie } = useSessie();
  const profiel = useProfiel();
  useEffect(() => { void laadProfiel(); }, []);
  const server = sessie?.hub.replace(/^https?:\/\//, '') ?? '';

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
    <InstellingenLijst secties={[
      { titel: 'Op de schermen', rijen: [
        { titel: profiel.naam, sub: 'Naam en foto aanpassen', icon: 'person', tegel: 'tegelBlauw', onPress: () => router.push('/profiel') },
      ] },
      { titel: 'Schermen bij oma', rijen: [
        { titel: 'Kleurthema', sub: 'De kleuren van het scherm', icon: 'palette', tegel: 'tegelPaars', onPress: () => router.push('/thema') },
        { titel: 'Onderhoud', sub: 'Geluid, helderheid, herladen', icon: 'wrench', tegel: 'tegelGrijs', onPress: () => router.push('/onderhoud') },
        { titel: 'Live meekijken', sub: 'De fotolijst bekijken en bedienen', icon: 'live', tegel: 'tegelGroen', onPress: () => router.push('/live') },
      ] },
      { titel: 'Overzicht', rijen: [
        { titel: 'Agenda', sub: 'Afspraken op de schermen', icon: 'calendar', tegel: 'tegelRood', onPress: () => router.push('/agenda') },
        { titel: 'Logboek', sub: 'Wat er de laatste tijd gebeurde', icon: 'list', tegel: 'tegelOranje', onPress: () => router.push('/logboek') },
      ] },
      { titel: 'Deze telefoon', rijen: [
        { titel: sessie?.naam ?? '', sub: `Gekoppeld met ${server}`, icon: 'phone', tegel: 'tegelGrijs' },
        { titel: 'Meldingen', sub: 'Wanneer je telefoon je waarschuwt', icon: 'bell', tegel: 'tegelRood', onPress: () => router.push('/meldingen') },
        { titel: 'Telefoons', sub: 'Iemand koppelen of ontkoppelen', icon: 'phone', tegel: 'tegelBlauw', onPress: () => router.push('/telefoons') },
      ] },
      { titel: 'Over Dagwijzer', rijen: [
        { titel: 'Versie', icon: 'info', tegel: 'tegelGrijs', waarde: Constants.expoConfig?.version ?? '' },
        { titel: 'Server', icon: 'server', tegel: 'tegelGrijs', waarde: server },
      ] },
      { rijen: [{ titel: 'Uitloggen', icon: 'logout', tegel: 'tegelRood', gevaar: true, onPress: uitloggen }],
        voet: 'Uitloggen ontkoppelt alleen deze telefoon. De schermen bij oma blijven gewoon werken.' },
    ]} />
  );
}
