import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';

import { Melding, Rij, T, Veld } from '@/components/ui';
import { OptieMenu, RijMeer } from '@/components/ui/menu';
import { Pagina } from '@/components/ui/pagina';
import { Button, Card, Knoppen } from '@/components/ui/kit';
import { SkeletRijen } from '@/components/ui/skelet';
import { Beweeg, Lijst } from '@/components/ui/motion';
import { C, Space } from '@/constants/theme';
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

  // Chosen in the options menu of that phone, which already says what happens.
  async function ontkoppel(a: Apparaat) {
    setMelding(null);
    try { await hub('/api/beheer/apparaten/weg', { id: a.id }); if (a.ikzelf) await wisSessie(); else { void vernieuw(); setMelding({ tekst: `${a.naam} is weggehaald.` }); } }
    catch (e) { setMelding({ tekst: (e as Error).message, fout: true }); }
  }

  const min = Math.floor(over / 60000), sec = Math.floor((over % 60000) / 1000);
  return (
    <Pagina titel="Familie toevoegen" terug vernieuw={vernieuw} bezig={bezig && !!data}>
      <Card titel="Nog iemand toevoegen">
        <T v="body" kleur={C.muted}>Stuur een code naar een familielid. Die typt hem in de app. De code werkt 10 minuten.</T>
        {code && !verlopen ? (
          <View style={{ alignItems: 'center', gap: Space.sm }} accessible accessibilityLabel={`Code ${code.code.split('').join(' ')}, nog ${min} minuten geldig`}>
            <T v="largeTitle" selectable style={{ fontSize: 40, lineHeight: 48, letterSpacing: 4, fontVariant: ['tabular-nums'] }}>{code.code}</T>
            <T v="subhead" kleur={C.muted}>Nog {min}:{String(sec).padStart(2, '0')} geldig</T>
            <Knoppen>
              <Button label="Code versturen" stijl="tinted"
                onPress={() => void Share.share({ message: `Je code voor de Dagwijzer-app: ${code.code}. Open de app, kies Code typen en vul hem in. De code werkt 10 minuten.` })} />
            </Knoppen>
          </View>
        ) : (
          <>
            <Veld label="Voor wie (mag leeg)" value={voor} onChangeText={setVoor} maxLength={40} placeholder="Bijvoorbeeld Pieter" />
            {verlopen ? <T v="subhead" kleur={C.muted}>De vorige code is verlopen.</T> : null}
            <Button label="Code maken" onPress={() => void maakCode()} />
          </>
        )}
      </Card>

      <Card titel="Wie gebruikt de app">
        {!data && bezig ? <SkeletRijen aantal={2} /> : null}
        {data?.apparaten.length === 0 ? <T v="body" kleur={C.muted}>Nog niemand.</T> : null}
        {data?.apparaten.length ? (
        <View>
        <Lijst>
        {data?.apparaten.map((a, i) => (
          <Beweeg key={a.id}>
          <Rij laatste={i === data.apparaten.length - 1}
            titel={`${a.naam}${a.ikzelf ? ' (deze telefoon)' : ''}`}
            sub={`${PLATFORM[a.platform] ?? a.platform}, laatst gezien ${geleden(a.laatst)}`}
            rechts={
              <OptieMenu label={`Opties voor ${a.naam}`} groepen={[[{
                titel: 'Weghalen', icon: 'trash', gevaar: true, onPress: () => void ontkoppel(a),
                sub: a.ikzelf ? 'Dit is je eigen telefoon. Je bent daarna uitgelogd.' : 'Die telefoon kan daarna niets meer met Dagwijzer.',
              }]]}>
                {(open) => <RijMeer label={`Opties voor ${a.naam}`} onPress={open} />}
              </OptieMenu>
            } />
          </Beweeg>
        ))}
        </Lijst>
        </View>
        ) : null}
      </Card>
      <Melding tekst={melding?.tekst ?? (!data ? fout : null)} fout={melding ? melding.fout : true} />
    </Pagina>
  );
}
