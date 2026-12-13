import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';

import { InstellingenLijst } from '@/components/instellingen-lijst';
import { uitloggen } from '@/lib/api';
import { laadProfiel, useProfiel } from '@/lib/profiel';
import { useSessie } from '@/lib/session';

// Instellingen: a native grouped list (SwiftUI Form on iOS) with a large title that collapses into
// the bar. Oma, the photo frame, you, about, and logging out.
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
    <InstellingenLijst secties={[
      { titel: 'Oma', rijen: [
        { titel: profiel.naam, sub: 'Naam en foto aanpassen', icon: 'person', tegel: 'tegelBlauw', onPress: () => router.push('/profiel') },
      ] },
      { titel: 'Fotolijst', rijen: [
        { titel: 'Kleuren', sub: 'Kies de kleuren van de fotolijst', icon: 'palette', tegel: 'tegelPaars', onPress: () => router.push('/thema') },
        { titel: 'Afspraken', sub: 'Verjaardagen en afspraken uit de agenda', icon: 'calendar', tegel: 'tegelRood', onPress: () => router.push('/agenda') },
        { titel: 'Hulp bij de fotolijst', sub: 'Als er iets niet werkt', icon: 'wrench', tegel: 'tegelGrijs', onPress: () => router.push('/onderhoud') },
      ] },
      { titel: 'Jij', rijen: [
        { titel: 'Meldingen', sub: 'Wanneer je telefoon je waarschuwt', icon: 'bell', tegel: 'tegelRood', onPress: () => router.push('/meldingen') },
        { titel: 'Familie toevoegen', sub: 'Nog iemand de app laten gebruiken', icon: 'phone', tegel: 'tegelBlauw', onPress: () => router.push('/telefoons') },
      ] },
      { titel: 'Over Dagwijzer', rijen: [
        { titel: 'Versie', icon: 'info', tegel: 'tegelGrijs', waarde: Constants.expoConfig?.version ?? '' },
      ] },
      { rijen: [{ titel: 'Uitloggen', icon: 'logout', tegel: 'tegelRood', gevaar: true, onPress: vraagUitloggen }],
        voet: sessie?.naam ? `Je bent ingelogd als ${sessie.naam}. Uitloggen haalt alleen deze telefoon weg, de fotolijst blijft gewoon werken.` : 'Uitloggen haalt alleen deze telefoon weg, de fotolijst blijft gewoon werken.' },
    ]} />
  );
}
