import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Melding, Scherm, T, Veld } from '@/components/ui';
import { Avatar } from '@/components/ui/avatar';
import { Button, ButtonRij } from '@/components/ui/kit';
import { C, Space } from '@/constants/theme';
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
      <Scherm titel="Profiel" kop={false} intro="De naam en foto die het scherm en de fotolijst laten zien.">
        <View style={st.foto}>
          <Avatar profiel={profiel} size={144} />
          <T v="footnote" kleur={C.muted}>{profiel.foto ? 'Eigen foto' : 'Standaardfoto'}</T>
        </View>
        <ButtonRij>
          <Button label="Foto kiezen" stijl="tinted" icon="photo" bezig={bezig === 'foto'} onPress={() => void foto('rol')} />
          <Button label="Foto maken" stijl="tinted" icon="camera" uit={bezig === 'foto'} onPress={() => void foto('camera')} />
        </ButtonRij>
        {profiel.foto ? <View style={st.los}><Button label="Standaardfoto terugzetten" stijl="plain" onPress={standaard} /></View> : null}

        <View style={st.naam}>
          <Veld label="Naam" value={naam} onChangeText={setNaam} maxLength={40} placeholder="Oma" autoCapitalize="words"
            uitleg="Zo heet oma op het scherm, bijvoorbeeld Oma of haar voornaam." />
          <Button label="Naam bewaren" bezig={bezig === 'naam'} uit={naam.trim() === profiel.naam} onPress={() => void bewaarNaam()} />
        </View>
        <Melding tekst={melding?.tekst} fout={melding?.fout} />
      </Scherm>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  foto: { alignItems: 'center', gap: Space.sm, marginBottom: Space.xl },
  los: { marginTop: Space.sm },
  naam: { marginTop: Space.xl },
});
