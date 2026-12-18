import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Melding, T } from '@/components/ui';
import { Groep, GroepRij } from '@/components/ui/groep';
import { Icon } from '@/components/ui/icon';
import { Pagina } from '@/components/ui/pagina';
import { SkeletGroep } from '@/components/ui/skelet';
import { C, Radius, Space, stijlen } from '@/constants/theme';
import { beeldBron, useHub } from '@/lib/api';
import { dagVan } from '@/lib/format';
import { useNu } from '@/lib/nu';
import type { Verjaardag, Verjaardagen } from '@/lib/types';
import { wanneerJarig } from '@/lib/verjaardag';

const MINI = 52;

/** The chosen photo small in front of the row, or an empty square with a photo icon. */
function Mini({ v }: { v: Verjaardag }) {
  if (!v.foto) return <View style={st.leeg}><Icon name="photo" size={22} kleur="muted" /></View>;
  return (
    <Image source={beeldBron(`/api/beheer/verjaardag/${v.foto.id}.jpg`)} style={st.mini} contentFit="cover" cachePolicy="disk"
      recyclingKey={v.foto.id} transition={200} accessible={false} />
  );
}

// Instellingen → Verjaardagen: an own photo per birthday. The birthdays come from the agenda (as far ahead as
// the hub fetches it); everyone who already has a photo stays in the list, also when their birthday is further away.
// Tap a row to choose, take or remove the photo (verjaardag.tsx).
export default function VerjaardagenScherm() {
  const { data, fout, bezig, vernieuw } = useHub<Verjaardagen>('/api/beheer/verjaardagen');
  const vandaag = dagVan(useNu());
  const lijst = data?.verjaardagen ?? [];
  const binnenkort = lijst.filter((v) => v.datum);
  const verder = lijst.filter((v) => !v.datum);
  const dagen = data?.dagen ?? 14;
  const open = (v: Verjaardag) => router.push({ pathname: '/verjaardag', params: { sleutel: v.sleutel, naam: v.naam } });
  const rij = (v: Verjaardag, sub: string) => (
    <GroepRij key={v.sleutel} titel={v.naam} sub={sub} beeld={<Mini v={v} />} speel="sprong" onPress={() => open(v)} />
  );

  return (
    <Pagina titel="Verjaardagen" terug vernieuw={vernieuw} bezig={bezig && !!data}
      intro="Kies per verjaardag een eigen foto. Op de verjaardag laat de fotolijst die foto zien. De foto hoort bij de naam, dus volgend jaar staat hij er weer.">
      <Melding tekst={fout && !data ? fout : null} fout />
      {!data && bezig ? <SkeletGroep rijen={[3]} /> : null}
      {data ? (
        binnenkort.length ? (
          <Groep titel="Binnenkort jarig" voet={`Uit de agenda van de komende ${dagen} dagen.`}>
            {binnenkort.map((v) => rij(v, wanneerJarig(v, vandaag) ?? ''))}
          </Groep>
        ) : (
          <View style={st.leegTekst}>
            <T v="headline">Geen verjaardagen in de agenda</T>
            <T v="body" kleur={C.muted}>{`De komende ${dagen} dagen is er niemand jarig. Zodra er een verjaardag in de agenda staat, kies je hier een foto.`}</T>
          </View>
        )
      ) : null}
      {verder.length ? (
        <Groep titel="Foto staat klaar" voet="Hun verjaardag staat nog niet in de agenda. Zodra hij erin staat, schuiven ze naar boven.">
          {verder.map((v) => rij(v, 'Voor de volgende verjaardag'))}
        </Groep>
      ) : null}
      {data ? (
        <T v="footnote" kleur={C.muted} style={st.uitleg}>
          Een afspraak telt als verjaardag als er verjaardag of jarig in de naam staat, of een leeftijd tussen haakjes, zoals Sanne (73).
        </T>
      ) : null}
    </Pagina>
  );
}

const st = stijlen(() => ({
  mini: { width: MINI, height: MINI, borderRadius: Radius.sm, backgroundColor: C.soft },
  leeg: { width: MINI, height: MINI, borderRadius: Radius.sm, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  leegTekst: { gap: Space.xs, paddingHorizontal: Space.lg },
  uitleg: { paddingHorizontal: Space.lg },
}));
