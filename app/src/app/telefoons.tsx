import { useEffect, useState } from 'react';
import { Alert, Pressable, Share, View } from 'react-native';

import { Kaart, Knop, Laden, Melding, Rij, Scherm, T, Veld } from '@/components/ui';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { C, Size, Space } from '@/constants/theme';
import { hub, useHub } from '@/lib/api';
import { geleden } from '@/lib/format';
import { wisSessie } from '@/lib/session';
import type { Apparaat } from '@/lib/types';

const PLATFORM: Record<string, string> = { ios: 'iPhone', android: 'Android', web: 'Browser' };

// Phones with the app: make a pairing code for someone else, or unpair a phone (docs/API.md §2 and §5).
export default function Telefoons() {
  const { data, fout, bezig, vernieuw } = useHub<{ apparaten: Apparaat[] }>('/api/beheer/apparaten');
  const [voor, setVoor] = useState('');
  const [code, setCode] = useState<{ code: string; verloopt: number } | null>(null);
  const [nu, setNu] = useState(0);
  const [melding, setMelding] = useState<{ tekst: string; fout?: boolean } | null>(null);

  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setNu(Date.now()), 1000);
    return () => clearInterval(t);
  }, [code]);
  const over = code ? Math.max(0, code.verloopt - nu) : 0;
  const verlopen = !!code && over === 0;

  async function maakCode() {
    setMelding(null);
    try { setCode(await hub<{ code: string; verloopt: number }>('/api/beheer/koppelcode', { naam: voor.trim() })); setNu(Date.now()); }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  function ontkoppel(a: Apparaat) {
    Alert.alert(`${a.naam} ontkoppelen?`, a.ikzelf ? 'Dit is je eigen telefoon. Je bent daarna uitgelogd.' : 'Die telefoon kan daarna niets meer met Dagwijzer, tot hij opnieuw gekoppeld is.', [
      { text: 'Annuleren', style: 'cancel' },
      { text: 'Ontkoppelen', style: 'destructive', onPress: async () => {
        try { await hub('/api/beheer/apparaten/weg', { id: a.id }); if (a.ikzelf) await wisSessie(); else void vernieuw(); }
        catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
      } },
    ]);
  }

  const min = Math.floor(over / 60000), sec = Math.floor((over % 60000) / 1000);
  return (
    <Scherm titel="Telefoons" kop={false} vernieuw={vernieuw} bezig={bezig && !!data}>
      <Kaart titel="Iemand koppelen">
        <T v="body" kleur={C.muted} style={{ marginBottom: Space.md }}>
          Maak een koppelcode en geef die aan een familielid. Die vult hem in de Dagwijzer-app in. De code werkt 10 minuten en maar één keer.
        </T>
        {code && !verlopen ? (
          <View style={{ alignItems: 'center', gap: Space.sm, paddingVertical: Space.md }} accessible accessibilityLabel={`Koppelcode ${code.code.split('').join(' ')}, nog ${min} minuten geldig`}>
            <T v="largeTitle" selectable style={{ fontSize: 40, lineHeight: 48, letterSpacing: 4, fontVariant: ['tabular-nums'] }}>{code.code}</T>
            <T v="subhead" kleur={C.muted}>Nog {min}:{String(sec).padStart(2, '0')} geldig</T>
            <Knop label="Code delen" soort="zacht" style={{ alignSelf: 'stretch' }}
              onPress={() => void Share.share({ message: `Je koppelcode voor de Dagwijzer-app: ${code.code} (10 minuten geldig)` })} />
          </View>
        ) : (
          <>
            <Veld label="Voor wie (mag leeg)" value={voor} onChangeText={setVoor} maxLength={40} placeholder="Bijvoorbeeld Pieter" />
            {verlopen ? <T v="subhead" kleur={C.muted} style={{ marginBottom: Space.sm }}>De vorige code is verlopen.</T> : null}
            <Knop label="Koppelcode maken" onPress={() => void maakCode()} />
          </>
        )}
      </Kaart>

      <Kaart titel="Gekoppelde telefoons">
        {!data && bezig ? <Laden /> : null}
        {data?.apparaten.length === 0 ? <T v="body" kleur={C.muted}>Nog geen telefoons gekoppeld.</T> : null}
        <Lijst>
        {data?.apparaten.map((a, i) => (
          <Beweeg key={a.id}>
          <Rij laatste={i === data.apparaten.length - 1}
            titel={`${a.naam}${a.ikzelf ? ' (deze telefoon)' : ''}`}
            sub={`${PLATFORM[a.platform] ?? a.platform}, laatst gezien ${geleden(a.laatst)}${a.push ? ', meldingen aan' : ''}`}
            rechts={
              <Pressable accessibilityRole="button" accessibilityLabel={`${a.naam} ontkoppelen`} onPress={() => ontkoppel(a)}
                style={{ minHeight: Size.tap, minWidth: Size.tap, justifyContent: 'center', paddingHorizontal: Space.sm }}>
                <T v="subhead" kleur={C.badInk} style={{ fontWeight: '600' }}>Ontkoppelen</T>
              </Pressable>
            } />
          </Beweeg>
        ))}
        </Lijst>
      </Kaart>
      <Melding tekst={melding?.tekst ?? (!data ? fout : null)} fout={melding ? melding.fout : true} />
    </Scherm>
  );
}
