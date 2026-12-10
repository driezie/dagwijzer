# Ontwerp: merk en designsysteem van Dagwijzer

Deze map is het ontwerpspoor. Er staat geen app-code in en de app gebruikt deze bestanden nog niet.

| Wat | Waar |
|---|---|
| Designsysteem (live, met componenten en kleuren per dagdeel) | https://claude.ai/artifact/PK86zU5uifnHYFqdj2zAbs |
| Mockups op een canvas (8 schermen + 3 in een interieur) | https://claude.ai/artifact/CiqxhnLhrN4L51xBS1xqFo |
| Alle schermen lokaal, 1280 × 800 | `schermen.html` (open in een browser) |
| Schermafbeeldingen van de schermen | `renders/` |
| Checklist om de huidige app te beoordelen | `beoordelen.md` |
| Kleuren, letters, maten als data | `tokens.json`, `tokens.css` |
| Componenten (CSS + uitleg per component) | `components/` |
| Logo, foto's, sfeerbeelden, mockups in de kamer | `assets/` |

De foto's en interieurbeelden zijn voorbeelden, gemaakt met GPT Image. Vervang ze door eigen foto's van de persoon en het huis.

---

Dagwijzer is een rustig scherm op een 10,1-inch fotolijst (1280 × 800, liggend) voor iemand met dementie of de ziekte van Alzheimer. Het laat altijd zien welke dag het is, welk dagdeel, hoe laat, en wat er nu en straks gebeurt. De familie beheert het op afstand. Dit systeem legt vast hoe dat eruitziet en klinkt, zodat elk scherm herkenbaar, groot en geruststellend is. Gebruik het om nieuwe schermen te bouwen en om bestaande schermen te beoordelen (zie de sectie *Beoordelen*).

## De tien regels

Elke regel hieronder is te toetsen. Een scherm dat er één breekt, is niet af.

1. **Het dagdeel in woorden is het grootste op het scherm.** "middag" in stijl `dagdeel` (160px) in kleur `dagdeel`. Daarna de dag (`dag`), daarna de tijd (`tijd`), daarna wat er nu is (`titel`). Nooit andersom.
2. **Tijd altijd digitaal én in woorden.** `15:10` in stijl `tijd` met tabulaire cijfers, eronder "tien over drie" in `zin`. Geen wijzerklok als hoofdelement, nooit seconden.
3. **Eén ding tegelijk.** Een dagscherm toont hooguit één item *Nu* en één item *Straks*. Een melding toont één ding. Nooit scrollen, nooit verborgen menu's.
4. **Kleur helpt, woorden dragen.** De kleur van het dagdeel is een extra aanwijzing. Alles wat kleur zegt, zegt een woord ook.
5. **Hoog contrast, overal.** Tekst ≥ 7:1 op zijn ondergrond in elk dagdeel (gemeten, zie Kleur). Geen grijze tekst op gekleurde vlakken, geen tekst over foto's.
6. **Groot genoeg om vanuit de stoel te lezen.** De kleinste tekst op de lijst is `label` (36px, ± 4 mm hoofdletterhoogte). Alles wat je kunt aantikken is minstens 120px hoog (± 2 cm).
7. **Nacht is nacht.** Tussen bedtijd en opstaan alleen het nachtscherm: geen volgende activiteit, geen knoppen, geen geluid, zo min mogelijk licht.
8. **Uitnodigen, nooit opdragen of controleren.** Geen "moet", "vergeet niet", "heb je al", "weet je nog". Geen "goed zo". Niet gedaan is nooit zichtbaar.
9. **Rustig.** Niets knippert, stuitert of schuift. Overgangen zijn een fade van 2 seconden. Eén zachte gong, nooit een piep.
10. **Echte foto's met het woord erbij.** Woorden worden het best herkend, daarna echte foto's, daarna symbolen. Nooit een icoon of emoji zonder woord.

## Toon en taal

Dagwijzer praat als een vriendelijke volwassene die naast je zit: kort, warm, concreet. Altijd "je" (tenzij de bewoner "u" gewend is: de familie beslist). De naam van de bewoner alleen in een begroeting.

- **Beschrijf wat er is, geef geen bevel.** "Het is tijd voor het warme eten." niet "Eet je eten."
- **Help met waar en wie.** "Het doosje staat in de keuken." "Sanne, je kleindochter."
- **Titel ≤ 3 woorden, zin ≤ 8 woorden, één boodschap.** Gewone schrijfwijze: "Nu", "Straks", nooit "NU" of "STRAKS".
- **Datum voluit:** "10 december 2026". Tijd met dubbele punt: "15:10", nooit "15.10" of "3:10 PM".
- **Geen afkortingen, geen jargon:** "Straks", "later vandaag", niet "next", "agenda-item", "reminder".

| Moment | Liever niet | Dagwijzer zegt |
|---|---|---|
| Eten | "Je moet nu eten." / "Heb je al gegeten?" | "Het eten staat klaar in de keuken. Heb je trek?" |
| Drinken | "Drink je water!" | "Er staat koffie klaar." |
| Pillen | "Vergeet je pillen niet." | "Pillen van de middag." + "Het doosje staat in de keuken." |
| Bezoek | "Weet je nog wie Sanne is?" | "Sanne komt langs. Je kleindochter." (met foto) |
| Avond | "Je moet naar bed." | "Rustige avond. Er hoeft nu niets." |
| Nacht | "Het is 02:30." | "Het is nacht. Je kunt rustig verder slapen." |
| Na Gedaan | "Goed zo!" / "Knap!" | "Fijn." |
| Niet gedaan | "Gemist" / rood kruis | Niets. Het item gaat gewoon voorbij. |

Knoppen heten altijd **Gedaan**, **Gelezen** of **Nu even niet**. Nooit OK, Annuleren, Sluiten of een kruisje.

## Kleur

Vier thema's, één per dagdeel: `ochtend`, `middag`, `avond`, `nacht`. Zet het thema op het schermelement (`data-theme="middag"`); alle kleuren volgen vanzelf. Wissel het thema met een overgang van 2 seconden, nooit in één klap.

- `papier` is de achtergrond van het hele scherm: warm geel 's ochtends, licht blauwgrijs 's middags, perzik 's avonds, warm zwart 's nachts.
- `vlak` is voor wat op het papier ligt: de Nu-kaart, de melding, het bericht. 's Nachts is `vlak` gelijk aan `papier`: geen kaarten die licht geven.
- `inkt` voor alle hoofdtekst, `inkt-zacht` voor tweede tekst ("Het is", tijd in woorden, datum, voorbije items).
- `dagdeel` alleen voor het woord van het dagdeel, het label "Nu" en de maan. Donker oker, diep blauw, steenrood, gedimd amber.
- `tint` alleen als vulling achter de rij die nu is, of achter een fotokader zonder foto. Er staat alleen `inkt` op.
- `knop` en `op-knop` voor de hoofdknop. `lijn` is decoratief (scheidingslijnen); randen van knoppen zijn `inkt`.
- `zon` (honing) alleen in het beeldmerk en de dagboog. Nooit tekst.
- `signaal-familie` alleen voor signalen aan de familie (het stipje bij geen verbinding, waarschuwingen op de beheerpagina). De bewoner ziet nooit rood.

**Gemeten contrast** (WCAG, per dagdeel ochtend / middag / avond / nacht):

| Paar | Ochtend | Middag | Avond | Nacht |
|---|---|---|---|---|
| `inkt` op `papier` | 15,8 | 15,5 | 14,9 | 9,9 |
| `inkt-zacht` op `papier` | 8,6 | 8,5 | 8,7 | 7,3 |
| `dagdeel` op `papier` | 8,2 | 8,2 | 8,9 | 7,7 |
| `dagdeel` op `vlak` | 8,8 | 9,2 | 10,1 | 7,7 |
| `inkt` op `tint` | 13,7 | 13,3 | 12,3 | 9,6 |
| `inkt-zacht` op `tint` | 7,4 | 7,2 | 7,3 | 7,1 |
| `op-knop` op `knop` | 16,9 | 17,5 | 16,8 | 7,7 |
| `zon` op `papier` (vorm) | 3,4 | 3,3 | 3,1 | 7,7 |

Kies nooit lichtblauw naast lichtgroen, of geel op wit: een ouder wordende ooglens maakt die combinaties onleesbaar. Kleuren die uit elkaar gehouden moeten worden, verschillen in helderheid, niet alleen in tint.

## Typografie

Eén lettertype: **Figtree** (SIL Open Font License), lokaal meegeleverd in `fonts/figtree.woff2`, zodat het ook zonder internet werkt. Alleen gewicht 500 (gewone tekst) en 700 (dag, dagdeel, tijd, titels, knoppen). Geen 300/400 op afstand, geen 800+.

- Stel elke tijd en datum in met `font-variant-numeric: tabular-nums`, zodat de klok niet verspringt. Figtree heeft een gewone nul (geen streep), dat leest vertrouwd.
- Geen negatieve letterafstand, geen hoofdletters met spatiëring, geen cursief. Regelafstand ≥ 1,2 bij tekst over meer regels.
- Gebruik alleen de stijlen uit de tokens; geen tussenmaten.

| Stijl | Px | Op de lijst (hoofdletterhoogte) | Waarvoor |
|---|---|---|---|
| `dagdeel` | 160 / 700 | ± 19 mm | het woord van het dagdeel |
| `nacht` | 112 / 700 | ± 13 mm | "Het is nacht." |
| `dag`, `tijd` | 104 / 700 | ± 12 mm | dagnaam, digitale tijd |
| `titel-groot` | 88 / 700 | ± 10 mm | titel van een melding |
| `titel` | 64 / 700 | ± 7,5 mm | titel van het Nu-item |
| `zin`, `knop` | 44 | ± 5 mm | hints, tijd in woorden, knoppen |
| `tekst` | 40 / 500 | ± 4,5 mm | datum, regels in de daglijst |
| `label` | 36 / 700 | ± 4 mm | "Nu", "Straks", "Bericht van" — het minimum |

De lijst heeft ± 149 pixels per inch: 1 mm is ± 5,9 px. Deze maten zijn gekozen voor een leesafstand van 1 tot 2 meter (lijst op een dressoir of nachtkastje). Staat de lijst verder weg, maak dan alles één stap groter en laat de Straks-regel weg. Controleer het altijd op de echte lijst: vraag de bewoner het dagdeel voor te lezen vanuit de eigen stoel.

De beheerpagina voor de familie (telefoon) gebruikt `beheer-kop`, `beheer-tekst` en `beheer-label`.

## Ruimte en schermindeling

- Het scherm is 1280 × 800 px. Houd rondom `ruimte-6` (48px) vrij: de rand van de lijst valt over de buitenste pixels.
- Spatiëring alleen in stappen: `ruimte-1` 8, `ruimte-2` 16, `ruimte-3` 24, `ruimte-4` 32, `ruimte-6` 48, `ruimte-8` 64, `ruimte-12` 96.
- Afronding: `hoek-l` (44) voor kaarten, `hoek-m` (28) voor knoppen en foto's in kaarten, `hoek-s` (16) voor kleine foto's, `hoek-rond` voor portretten.
- Geen schaduwen. Vlakken onderscheiden zich door kleur (`vlak` op `papier`).

**Het dagscherm (Vandaag)** heeft twee kolommen: links 620px *waar we zijn in de tijd* (Het is / dag / dagdeel, onderaan tijd, tijd in woorden, datum en de dagboog), rechts *wat er is*: de Nu-kaart (vult de hoogte) en daaronder de Straks-regel. Tussen de kolommen `ruimte-8`. Dit is het standaardscherm; alles keert hier vanzelf naar terug.

**Een melding of bericht** vult het hele scherm: bovenaan klein waar we zijn in de tijd (zodat het gewone scherm niet "weg" voelt), in het midden één foto en één titel met één zin, rechtsonder de knoppen.

**Het nachtscherm** staat gecentreerd: maan, "Het is nacht.", "Je kunt rustig verder slapen.", de tijd klein. Verder niets.

## Interactie

- Hooguit twee knoppen tegelijk, altijd met tekst. De hoofdknop (`.dw-knop--hoofd`: Gedaan, Gelezen) staat altijd **rechts**, de rustige knop (`.dw-knop--rustig`: Nu even niet) links ervan, `ruimte-6` ertussen.
- Knoppen zijn `knop-hoogte` (128px) hoog en minstens 320px breed. Tikken naast een knop doet niets.
- Na Gedaan: 2–3 seconden het scherm *Bevestiging* ("Fijn."), dan terug naar Vandaag.
- Wie niet tikt, doet niets fout: een melding verdwijnt na ± 3 minuten vanzelf, met hooguit één herinnering na ± 15 minuten (alleen bij pillen). Escalatie gaat naar de familie, nooit naar het scherm.
- Geen vegen, lang drukken of verborgen gebaren voor de bewoner. Onderhoudsgebaren voor de familie zitten op een plek en in een volgorde die niemand per ongeluk doet, en tonen nooit iets dat de bewoner moet begrijpen.

## Beeld

- **Echte, eigen foto's zijn het doel.** De foto's in dit systeem (groep *Fotos*) zijn voorbeelden, gemaakt met het beeldmodel van OpenAI (GPT Image via Figma). Vervang ze door foto's van de eigen theepot, het eigen pillendoosje, de echte Sanne.
- Eén onderwerp, groot in beeld, rustige effen achtergrond, daglicht, geen tekst in de foto. Liggend 3:2 of vierkant.
- Mensen: van voren, vriendelijk, alleen het gezicht en de schouders. Een portret is altijd rond (`hoek-rond`) en staat naast de naam en wie het is.
- Sfeerbeelden (groep *Sfeer*) zijn voor de familie, de beheerpagina en presentaties, nooit op de lijst zelf.

## Iconen

Bijna geen. Iconen zijn abstract en worden bij dementie het slechtst herkend.

- Toegestaan: het vinkje (in Gedaan, Gelezen en de daglijst) en de maan (nachtscherm). Allebei lijntekening, `stroke-width` 4 bij 48px, ronde uiteinden (`.dw-icoon`).
- Nooit emoji: ze zijn klein, abstract en zien er per apparaat anders uit.
- Nooit een icoon zonder woord ernaast.

## Logo

Het beeldmerk is de **zonnebaan**: een horizon, de boog van de dag in stippen, en de zon (`zon`, honing) op het moment van de dag. Het woordmerk is "Dagwijzer" in Figtree 700, in `merk-inkt`.

- Gebruik `dagwijzer-logo.svg` op lichte ondergronden en `dagwijzer-logo-nacht.svg` op donkere. Het app-icoon is `dagwijzer-app-icoon.svg`.
- Houd rondom minstens de hoogte van de zon vrij. Niet draaien, niet uitrekken, geen schaduw, de zon niet verkleuren.
- Het logo staat **niet** op de schermen van de bewoner: daar is geen merk nodig, alleen de dag. Het staat op de beheerpagina, het opstartscherm en de doos.
- De **dagboog** (`.dw-dagboog`) is het beeldmerk als klein, levend element op het dagscherm: de zon staat waar de dag is (07:00 links, 22:00 rechts). Het is een aanvulling; het woord van het dagdeel doet het werk. 's Nachts verdwijnt hij.

## Beweging en geluid

- Overgangen: alleen een fade van 2 seconden (dagdeel wisselt, melding komt binnen). Geen schuiven, stuiteren of pulseren. Niets beweegt zonder reden; de tijd ververst stil per minuut.
- Geluid: één zachte gong op gematigd volume, gevolgd door een gesproken zin, bij voorkeur een opgenomen bekende stem. Alleen bij een melding, maximaal één herhaling. **Nooit** tussen bedtijd en opstaan.

## Nacht

Vanaf bedtijd (standaard 22:00) tot opstaan (07:00) geldt thema `nacht` en alleen het *Nachtscherm*. De dag wisselt pas bij "ochtend", niet om middernacht. Geen Nu, geen Straks, geen meldingen, geen geluid, geen kaarten (`vlak` = `papier`). De tekst is gedimd warm (`inkt`, `dagdeel` amber) en blijft even groot; zet daarnaast de schermhelderheid van de lijst 's nachts laag.

## Bouwen met dit systeem

- Laad `tokens.css` en daarna `components/bundle.css`. Zet `data-theme` op het schermelement en gebruik de klassen `dw-…` van de componenten. Alle waarden komen uit de tokens: typ geen kleuren of maten over.
- De huidige app gebruikt andere namen. Vertaling: `--bg` → `--papier`, `--kaart` → `--vlak`, `--ink` → `--inkt`, `--zacht` → `--inkt-zacht`, `--accent` → `--dagdeel`, `--op-accent` → `--op-knop`, `--lijn` → `--lijn`, `body[data-dagdeel="…"]` → `[data-theme="…"]`.
- Componenten (zie Components): Oriëntatie, Tijd, Dagboog, NuKaart, StraksRegel, Knop, Melding, Bevestiging, Bericht, Nachtscherm, Daglijst, VandaagScherm en Logo.
- Mockups in de echte omgeving staan in de assetgroep *Mockups*.
