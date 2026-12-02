# Dagwijzer beheren vanaf je telefoon (Google Sheet)

Het dagritme en het bericht voor oma staan in een gewone Google Sheet. Wat de familie daar verandert, staat binnen ongeveer 5 minuten op de tablet. Valt het internet weg, dan toont de tablet gewoon de laatst bekende versie. Oma ziet nooit een foutmelding.

## Eenmalig instellen (± 10 minuten, op een computer)

1. **Sheet maken.** Ga naar [sheets.new](https://sheets.new). Kies *Bestand → Importeren → Uploaden* en kies `sjabloon/ritme.csv`. Kies bij importlocatie **Huidig blad vervangen**. Noem het tabblad onderaan **Ritme**.
2. **Tweede tabblad.** Klik linksonder op **+** voor een nieuw tabblad en noem het **Bericht**. Importeer daarin `sjabloon/bericht.csv`, ook met **Huidig blad vervangen**.
3. **Tijden en datums als tekst.** Selecteer in *Ritme* de kolommen `tijd` en `datum` en kies *Opmaak → Getal → Platte tekst*. Doe hetzelfde met de kolom `tot` in *Bericht*. Zo maakt Google van `08:00` geen ander getal.
4. **Publiceren.** Kies *Bestand → Delen → Publiceren op internet*. Kies het tabblad **Ritme** (niet "Hele document") en daarnaast **Door komma's gescheiden waarden (.csv)**. Klik op *Publiceren* en kopieer de link. Herhaal dit voor het tabblad **Bericht**.
5. **Links invullen.** Open `shared/dagwijzer.js` en plak de twee links bovenin:

   ```js
   const INSTELLINGEN = {
     ritmeCsv: 'https://docs.google.com/spreadsheets/d/e/…/pub?gid=0&single=true&output=csv',
     berichtCsv: 'https://docs.google.com/spreadsheets/d/e/…/pub?gid=123456&single=true&output=csv',
     verversMinuten: 5,
   };
   ```

6. **Familie toegang geven.** Deel de sheet via de knop *Delen* met de familieleden die mogen bewerken. Ze kunnen hem in de Google Sheets-app op hun telefoon aanpassen.

## Tabblad "Ritme"

Eén regel per moment van de dag.

| Kolom | Wat | Voorbeeld |
|---|---|---|
| `tijd` | Begintijd, 24 uur | `15:00` |
| `duur` | Hoe lang in minuten (leeg = 30) | `90` |
| `titel` | Wat er gebeurt, kort en gewoon | `Bezoek van Sanne` |
| `icoon` | Eén emoji (leeg = 📌) | `💛` |
| `hint` | Korte uitleg, alleen zichtbaar als het **nu** is | `Je kleindochter komt langs` |
| `dagen` | Op welke dagen. Leeg = elke dag | `di, za` of `ma wo vr` |
| `datum` | Voor een **losse afspraak** op één dag. Dan telt `dagen` niet | `4-12-2026` |
| `melding` | `ja` = op dat moment komt er een rustig scherm in beeld dat oma kan afvinken | `ja` |
| `zin` | De vriendelijke zin op dat scherm (leeg = de titel) | `Tijd voor het warme eten` |

- In de **weekweergave** (knop *Week* op de tablet) staan alleen de bijzondere dingen: losse afspraken met een `datum`, en wat op hooguit 3 dagen per week is (zoals bezoek of het koor). Het vaste dagritme staat daar niet, dat houdt het rustig.
- Losse afspraken (huisarts, kapper, verjaardag) zet je gewoon als extra regel met een `datum`. Na die dag verdwijnen ze vanzelf van het scherm. Je kunt ze later opruimen.
- **Melding:** het scherm komt rustig in beeld (zonder geluid) zodra het moment begint. Oma kan **Gedaan** tikken of **Nu even niet**. Tikt ze niets, dan verdwijnt het na 3 minuten vanzelf. Alleen bij regels met "pil" in de titel komt het na 15 minuten nog één keer terug, en daarna niet meer. Niet afgevinkt wordt nooit als "gemist" getoond. 's Nachts komt er nooit een melding. Afvinken kan ook in de lijst zolang het moment duurt, dus zet de `duur` ruim (bijv. 60 minuten voor pillen).
- Wat oma afvinkt, wordt alleen op de tablet zelf bewaard.
- **Zo schrijf je de teksten** (zie RESEARCH.md §6.2): nodig uit in plaats van op te dragen ("Tijd voor het warme eten", "Zin in een kopje thee?"). Nooit "vergeet niet", "je moet", "heb je al" of "goed zo". Titel hooguit 3 woorden, hint hooguit 8, met waar of wie ("Het doosje staat in de keuken").
- Een regel zonder geldige `tijd` of `titel` wordt overgeslagen. Een onleesbare `datum` ook, zodat iets nooit op de verkeerde dag verschijnt.
- Is het hele tabblad per ongeluk leeg, dan houdt de tablet het vorige ritme.

## Tabblad "Bericht"

| Kolom | Wat | Voorbeeld |
|---|---|---|
| `van` | Wie het stuurt | `Sanne` |
| `tekst` | Het bericht | `Hoi oma! Ik kom dinsdag om 3 uur.` |
| `tot` | Tot en met welke dag het getoond wordt (leeg = altijd) | `2-12-2026` |

De **onderste** geldige regel wordt getoond. Een bericht met een verlopen `tot`-datum verdwijnt vanzelf, zodat "ik kom dinsdag" niet blijft staan als dinsdag voorbij is. Wil je geen bericht tonen, maak de tabel dan leeg (laat de kopregel staan).

## Goed om te weten

- **De gepubliceerde link is openbaar voor iedereen die hem heeft.** Zet er daarom geen adres, achternamen of medische details in. Houd het bij "Pillen innemen".
- Google werkt de gepubliceerde versie met wat vertraging bij. Reken op **maximaal 5 tot 10 minuten** voordat een wijziging op de tablet staat.
- Ziet de familie een klein **rood stipje linksonder** op de tablet? Dan heeft de tablet de sheet al een uur niet kunnen bereiken (meestal wifi). Oma merkt daar verder niets van.
- Testen zonder de code aan te passen kan door de links achter het adres te zetten: `dagritme.html?ritme=<link1>&bericht=<link2>`.
