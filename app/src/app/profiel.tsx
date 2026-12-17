import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { Avatar } from '@/components/ui/avatar';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Button } from '@/components/ui/kit';
import { Pagina } from '@/components/ui/pagina';
import { Blok, Skelet } from '@/components/ui/skelet';
import { C, Size, Space, stijlen } from '@/constants/theme';
import { kiesProfielfoto } from '@/lib/foto';
import { bewaarProfiel, laadProfiel, useProfiel, useProfielGeladen } from '@/lib/profiel';

// Oma's name and photo on the screens (the screen and the photo frame), as a page like the other settings
// (feedback 17 December 2026: the sheet did not fit). A new photo is saved at once; the screens show it
// within a few minutes. The name is saved with its own button.
export default function ProfielScherm() {
  const profiel = useProfiel();
  const klaar = useProfielGeladen();
  // null = not edited yet: the field follows the hub (also when it answers after the page opened)
  const [eigenNaam, setNaam] = useState<string | null>(null);
  const naam = eigenNaam ?? profiel.naam;
  const [bezig, setBezig] = useState<'foto' | 'naam' | null>(null);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);
  useEffect(() => { void laadProfiel(true); }, []);

  async function foto(bron: 'rol' | 'camera') {
    if (bezig) return;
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

  const veranderd = klaar && naam.trim() !== profiel.naam;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pagina titel="Profiel" terug>
        <View style={st.kop}>
          {klaar ? <Avatar profiel={profiel} size={120} /> : <Skelet><Blok breedte={120} hoogte={120} rond={60} /></Skelet>}
          <T v="title" style={st.midden}>{klaar ? profiel.naam : ' '}</T>
          <T v="subhead" kleur={C.muted} style={st.midden}>Zo staat ze op de fotolijst en het scherm.</T>
        </View>

        <Groep titel="Foto">
          <GroepRij icon="photo" titel="Foto kiezen" sub="Uit je fotobibliotheek" waarde={bezig === 'foto' ? 'Opslaan…' : undefined}
            onPress={() => void foto('rol')} />
          <GroepRij icon="camera" titel="Foto maken" onPress={() => void foto('camera')} />
          {profiel.foto ? <GroepRij icon="refresh" titel="Standaardfoto terugzetten" onPress={standaard} /> : null}
        </Groep>

        <Groep titel="Naam" voet="Zo heet ze op de schermen, bijvoorbeeld Oma of haar voornaam.">
          <View style={st.veldRij}>
            <TextInput value={klaar ? naam : ''} editable={klaar} onChangeText={setNaam} maxLength={40} placeholder="Oma"
              placeholderTextColor={C.muted} autoCapitalize="words" returnKeyType="done" accessibilityLabel="Naam"
              onSubmitEditing={() => { if (veranderd) void bewaarNaam(); }} style={st.veld} />
          </View>
        </Groep>

        <Melding tekst={melding?.tekst} fout={melding?.fout} />
        {veranderd ? <Button label="Naam bewaren" bezig={bezig === 'naam'} onPress={() => void bewaarNaam()} /> : null}
      </Pagina>
    </KeyboardAvoidingView>
  );
}

const st = stijlen(() => ({
  kop: { alignItems: 'center', gap: Space.sm, paddingTop: Space.sm },
  midden: { textAlign: 'center' },
  veldRij: { minHeight: 56, justifyContent: 'center', paddingHorizontal: Space.lg },
  veld: { minHeight: Size.tap, fontSize: 17, color: C.ink },
}));
