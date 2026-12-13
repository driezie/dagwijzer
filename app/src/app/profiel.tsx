import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Knop, Knoppen, Melding, Scherm, Veld } from '@/components/ui';
import { Avatar } from '@/components/ui/avatar';
import { Button, ButtonRij } from '@/components/ui/kit';
import { Space } from '@/constants/theme';
import { kiesProfielfoto } from '@/lib/foto';
import { bewaarProfiel, laadProfiel, useProfiel } from '@/lib/profiel';

// Oma's name and photo on the screens (the screen and the photo frame). A new photo is saved at once; the
// screens show it within a few minutes.
export default function ProfielScherm() {
  const profiel = useProfiel();
  const [naam, setNaam] = useState(profiel.naam);
  const [bezig, setBezig] = useState<'foto' | 'naam' | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useEffect(() => { void laadProfiel(true); }, []);

  async function foto(bron: 'rol' | 'camera') {
    setMelding(null);
    try {
      const data = await kiesProfielfoto(bron);
      if (!data) return;
      setBezig('foto');
      await bewaarProfiel({ foto: data });
      setMelding({ tekst: 'De nieuwe foto staat binnen een paar minuten op de schermen.' });
    } catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    finally { setBezig(null); }
  }

  function standaard() {
    Alert.alert('Standaardfoto terugzetten?', 'De schermen tonen dan weer de foto die er vanaf het begin op stond.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Terugzetten', style: 'destructive', onPress: async () => {
        try { await bewaarProfiel({ foto: null }); setMelding({ tekst: 'De standaardfoto staat weer op de schermen.' }); }
        catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
      } },
    ]);
  }

  async function bewaarNaam() {
    const n = naam.trim();
    if (!n) return setMelding({ tekst: 'Vul een naam in.', fout: true });
    setBezig('naam'); setMelding(null);
    try { await bewaarProfiel({ naam: n }); router.back(); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
    finally { setBezig(null); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Scherm titel="Profiel" blad intro="Zo staat oma op de fotolijst.">
        <View style={st.foto}>
          <Avatar profiel={profiel} size={128} />
          <ButtonRij>
            <Button label="Foto kiezen" stijl="tinted" icon="photo" bezig={bezig === 'foto'} onPress={() => void foto('rol')} />
            <Button label="Foto maken" stijl="tinted" icon="camera" uit={bezig === 'foto'} onPress={() => void foto('camera')} />
          </ButtonRij>
          {profiel.foto ? <Button label="Standaardfoto terugzetten" stijl="plain" onPress={standaard} /> : null}
        </View>

        <Veld label="Naam" value={naam} onChangeText={setNaam} maxLength={40} placeholder="Oma" autoCapitalize="words" />
        <Melding tekst={melding?.tekst} fout={melding?.fout} />
        <Knoppen>
          <Knop label="Naam bewaren" bezig={bezig === 'naam'} uit={naam.trim() === profiel.naam} onPress={() => void bewaarNaam()} />
        </Knoppen>
      </Scherm>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  foto: { alignItems: 'center', gap: Space.lg },
});
