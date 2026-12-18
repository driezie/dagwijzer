import { router, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Keuze, Melding, T, Veld } from '@/components/ui';
import { GroepKnop, KnopGroep, RondeKnop } from '@/components/ui/balk';
import { Button, ButtonRij, Chip } from '@/components/ui/kit';
import { type DiaTekst, type KaderGreep, kaderHoogte, LIJSTRAND, UitsnedeKader, ZOOMSTAP } from '@/components/uitsnede-kader';
import { C, MaxWidth, Radius, Size, Space, stijlen } from '@/constants/theme';
import { dagEnDagdeel, uur } from '@/lib/format';
import { type Bron, type Gekozen, grenzen, huidigVerzoek, vormVan, werkkopie, wordtVaag } from '@/lib/uitsnede';

const WOORDEN = {
  fotolijst: { titel: 'Zo komt hij op het scherm', klaar: 'Versturen', label: 'Voorbeeld van de foto op het scherm' },
  verjaardag: { titel: 'Zo komt hij op het scherm', klaar: 'Bewaren', label: 'Voorbeeld van de foto op het scherm' },
  profiel: { titel: 'Zo staat ze op de schermen', klaar: 'Bewaren', label: 'Voorbeeld van de ronde foto' },
} as const;

/** A question with two buttons; the web build (only for a look on the pc) has no Alert. */
function vraag(titel: string, tekst: string, ja: string, doe: () => void) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.(`${titel}\n\n${tekst}`)) doe(); return; }
  Alert.alert(titel, tekst, [{ text: 'Doorgaan', style: 'cancel' }, { text: ja, style: 'destructive', onPress: doe }]);
}

// Before a photo goes to the screens: the photo the way the screen will show it, to crop and move (lib/uitsnede.ts).
// Several photos come one by one. Nothing is sent from here: the page that asked gets the choices back.
export default function UitsnedeScherm() {
  const [verzoek] = useState(huidigVerzoek);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<{ addListener: (soort: 'beforeRemove', doe: () => void) => () => void }>();
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  const [werk, setWerk] = useState<{ i: number; bron: Bron } | null>(null);
  const [fouten, setFouten] = useState<Record<number, string>>({});
  const [zoomNu, setZoomNu] = useState(0);
  const [klok] = useState(() => ({ tijd: uur(Date.now()), dag: dagEnDagdeel(Date.now()) }));
  // Title and description per photo, typed here and shown live on the preview (only for the slideshow)
  const [teksten, setTeksten] = useState<Record<number, { tekst: string; beschrijving: string }>>({});
  const greep = useRef<KaderGreep>(null);
  const gekozen = useRef<Gekozen[]>([]);
  const afgerond = useRef(false);
  const kopieen = useRef(new Map<number, Promise<Bron>>());

  const fotos = verzoek?.fotos ?? [];
  const doel = verzoek?.doel ?? 'fotolijst';
  const vorm = vormVan(doel);
  const woorden = WOORDEN[doel];
  const laatste = i >= fotos.length - 1;

  // The working copy of photo n, made once (the next one is made while you look at this one).
  function kopie(n: number) {
    let p = kopieen.current.get(n);
    if (!p) { p = werkkopie(fotos[n]); kopieen.current.set(n, p); }
    return p;
  }
  useEffect(() => {
    if (!verzoek) { router.back(); return; }
    let weg = false;
    kopie(i).then((bron) => { if (!weg) setWerk({ i, bron }); },
      () => { if (!weg) setFouten((f) => ({ ...f, [i]: 'Deze foto kan niet bijgesneden worden. Hij gaat heel mee als je verder gaat.' })); });
    if (i + 1 < fotos.length) kopie(i + 1).catch(() => {});
    return () => { weg = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, verzoek]);
  // Leaving another way (Android back): nothing is sent. On the way out, so React's double effects in
  // development do not count as leaving.
  useEffect(() => navigation.addListener('beforeRemove', () => {
    if (afgerond.current) return;
    afgerond.current = true;
    verzoek?.klaar([]);
  }), [navigation, verzoek]);

  function klaar(lijst: Gekozen[]) {
    afgerond.current = true;
    if (router.canGoBack()) router.back();
    verzoek?.klaar(lijst);
  }
  const tk = teksten[i] ?? { tekst: '', beschrijving: '' };
  function zetTekst(veld: 'tekst' | 'beschrijving', waarde: string) {
    setTeksten((t) => ({ ...t, [i]: { ...(t[i] ?? { tekst: '', beschrijving: '' }), [veld]: waarde } }));
  }
  /** Keep this photo as it shows now; without a working copy (it failed) the whole photo. */
  function neemDeze() {
    const nu = werk?.i === i ? werk.bron : null;
    const tekst = doel === 'fotolijst' ? { tekst: tk.tekst.trim(), beschrijving: tk.beschrijving.trim() } : {};
    gekozen.current.push(nu ? { bron: nu, deel: greep.current?.deel() ?? null, ...tekst } : { bron: fotos[i], deel: null, ...tekst });
  }
  function verder() {
    if (laatste) klaar(gekozen.current);
    else setI(i + 1);
  }
  function rest() {
    neemDeze();
    for (const b of fotos.slice(i + 1)) gekozen.current.push({ bron: b, deel: null });
    klaar(gekozen.current);
  }
  function annuleer() {
    if (!gekozen.current.length) return klaar([]);
    vraag('Niets versturen?', "De foto's die je al bekeek, gaan dan ook niet mee.", 'Niets versturen', () => klaar([]));
  }

  // The preview as wide as the page allows; oma's round photo a little smaller.
  const pagina = Math.min(width, MaxWidth) - Space.lg * 2;
  const breed = vorm === 'rond' ? Math.min(pagina, 320) : pagina - LIJSTRAND * 2;
  const hoog = kaderHoogte(vorm, breed);
  const bron = werk?.i === i ? werk.bron : null;
  const fout = fouten[i] ?? null;
  const g = bron ? grenzen(vorm, breed, hoog, bron.width, bron.height) : null;
  const dicht = (a: number, b: number) => Math.abs(a - b) <= b * 0.005;
  const stand = g && dicht(zoomNu, g.past) ? 'hele' : g && dicht(zoomNu, g.vult) ? 'vul' : 'anders';
  const vaag = !!bron && wordtVaag(vorm, breed, zoomNu, bron.width, bron.height);
  // What the frame will show over the photo: the slideshow's text, or the birthday slide
  const dia: DiaTekst | undefined = doel === 'fotolijst'
    ? { ...klok, titel: tk.tekst.trim(), beschrijving: tk.beschrijving.trim(), van: verzoek?.van ? `Van ${verzoek.van}, vandaag` : 'Vandaag' }
    : doel === 'verjaardag' ? { ...klok, jarig: true, titel: verzoek?.naam ? `${verzoek.naam} is vandaag jarig` : 'Vandaag jarig' } : undefined;

  if (!verzoek) return null;
  return (
    <View style={[st.vul, { paddingTop: insets.top + Space.sm, paddingBottom: insets.bottom + Space.md }]}>
      <View style={st.balk}>
        <View style={st.kant}><RondeKnop icon="close" label="Annuleren" onPress={annuleer} /></View>
        <T v="headline" numberOfLines={1} accessibilityRole="header" style={st.titel} maxFontSizeMultiplier={1.4}>
          {fotos.length > 1 ? `Foto ${i + 1} van ${fotos.length}` : 'Voorbeeld'}
        </T>
        <View style={[st.kant, st.kantRechts]}>
          <KnopGroep>
            <GroepKnop icon="zoomUit" label="Uitzoomen" uit={!g || zoomNu <= g.min * 1.001} onPress={() => greep.current?.zoom(1 / ZOOMSTAP)} />
            <GroepKnop icon="zoomIn" label="Inzoomen" uit={!g || zoomNu >= g.max * 0.999} onPress={() => greep.current?.zoom(ZOOMSTAP)} />
          </KnopGroep>
        </View>
      </View>

      <KeyboardAvoidingView style={st.vul} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={st.vul} contentContainerStyle={st.inhoud} bounces={false} alwaysBounceVertical={false} keyboardShouldPersistTaps="handled">
        <View style={st.binnen}>
          <T v="title3">{woorden.titel}</T>
          {bron ? (
            <UitsnedeKader ref={greep} bron={bron} vorm={vorm} breed={breed} opZoom={setZoomNu} label={woorden.label} dia={dia} />
          ) : (
            <View style={[st.laden, { width: vorm === 'rond' ? breed : pagina, height: hoog + (vorm === 'rond' ? 0 : LIJSTRAND * 2) }]}>
              {fout ? null : <ActivityIndicator color={C.muted} accessibilityLabel="Foto laden" />}
            </View>
          )}

          {vorm === 'scherm' ? (
            <Keuze label="Hoe de foto op het scherm staat" waarde={stand}
              opties={[{ waarde: 'hele', label: 'Hele foto' }, { waarde: 'vul', label: 'Scherm vullen' }]}
              kies={(w) => (w === 'hele' ? greep.current?.heleFoto() : greep.current?.vullen())} />
          ) : null}
          <T v="subhead" kleur={C.muted}>
            Knijp om in of uit te zoomen en sleep om de foto te verschuiven. Of tik op wat in het midden moet.
          </T>
          {vaag ? <Chip soort="let" label="Zo wordt de foto wat vaag op het scherm" /> : null}
          {doel === 'fotolijst' ? (
            <>
              <Veld label="Titel" placeholder="Bijvoorbeeld Ontbijt met Lotte" value={tk.tekst} maxLength={80}
                onChangeText={(t) => zetTekst('tekst', t)} returnKeyType="done" />
              <Veld label="Beschrijving" uitleg="Op het scherm hoogstens twee regels, onder de titel." placeholder="Wat er op de foto gebeurt"
                value={tk.beschrijving} maxLength={140} multiline onChangeText={(t) => zetTekst('beschrijving', t)} />
            </>
          ) : null}
          <Melding tekst={fout} fout />
        </View>
      </ScrollView>

      <View style={st.onder}>
        <Button label={laatste ? woorden.klaar : 'Volgende foto'} icon={laatste && doel === 'fotolijst' ? 'send' : undefined}
          uit={!bron && !fout} onPress={() => { neemDeze(); verder(); }} />
        {fotos.length > 1 ? (
          <ButtonRij>
            <Button label="Deze overslaan" stijl="bordered" onPress={verder} />
            {!laatste ? <Button label="Rest zo versturen" stijl="tinted" uit={!bron && !fout} onPress={rest} /> : null}
          </ButtonRij>
        ) : null}
      </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = stijlen(() => ({
  vul: { flex: 1, backgroundColor: C.background },
  balk: { flexDirection: 'row', alignItems: 'center', gap: Space.md, height: Size.button, paddingHorizontal: Space.lg, width: '100%', maxWidth: MaxWidth + Space.lg * 2, alignSelf: 'center' },
  // Equal sides keep the title in the exact middle; the right one holds the two zoom buttons.
  kant: { width: Size.tap * 2 + Space.xs * 2, flexDirection: 'row' },
  kantRechts: { justifyContent: 'flex-end' },
  titel: { flex: 1, textAlign: 'center' },
  inhoud: { paddingHorizontal: Space.lg, paddingTop: Space.md, paddingBottom: Space.lg },
  binnen: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.lg },
  laden: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderRadius: Radius.lg, backgroundColor: C.soft },
  onder: { paddingHorizontal: Space.lg, paddingTop: Space.sm, gap: Space.sm, width: '100%', maxWidth: MaxWidth + Space.lg * 2, alignSelf: 'center' },
}));
