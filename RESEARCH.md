# Onderzoek: wat werkt voor een dagkalender/klok bij dementie

*Opgesteld december 2026 als input voor de keuze tussen `klok.html`, `dagritme.html` en `nu-straks.html`. Geen code gewijzigd.*

**In het kort.** Bestaande producten en richtlijnen zijn het eens over de kern: één zin in gewone taal ("Het is dinsdagmiddag"), dag + dagdeel + datum groot, een vaste dagindeling, en een scherm dat 's nachts donker en rustig is. Twee dingen uit het onderzoek botsen met de huidige ontwerpen:

1. **Digitale tijd is voor mensen met dementie beter leesbaar dan een wijzerklok.** De analoge klok is nu het grootste element in `klok.html` en `dagritme.html`.
2. **'s Nachts tonen de ontwerpen het ontbijt als volgende activiteit.** Na middernacht wordt "Hierna: Ontbijt" getoond. Wie om drie uur wakker wordt, kan dat lezen als "opstaan".

Het tweede punt is het belangrijkste om eerst te verhelpen. Volledige aanbevelingen staan in [§5](#5-aanbevelingen-op-volgorde-van-belang).

---

## 1. Bestaande producten: wat doen ze goed en fout

| Product | Wat het is | Goed | Minder goed |
|---|---|---|---|
| **DayClock / Day Clock** (fysiek, en gratis iPad-app) | Scherm met dag van de week + dagdeel (ochtend/middag/avond/nacht), vaak als één zin | De standaard waar dit idee vandaan komt; tijdstip van de dagdelen is instelbaar; de app kan tijd en datum uitspreken | Geen agenda en geen "wat nu": alleen oriëntatie ([App Store](https://apps.apple.com/nl/app/day-clock/id6448065413), [id.nl](https://id.nl/huis-en-entertainment/computer-en-gaming/software/hoe-je-dementie-kunt-bevechten-met-technologie)) |
| **Dementieklokken uit de winkel** (Geasy, TTD, Twemco, Bollit; Kruidvat, bol, MediaMarkt) | 8–10" schermen met dag, dagdeel, datum, tijd; 20–24 alarmen, medicijnalarmen | Goedkoop, werkt zonder internet, vaak een automatische nachtdimstand | Alarmen alleen in te stellen op het apparaat zelf (niet op afstand); piepjes zonder uitleg; drukke schermen met weer, temperatuur en seconden ([Kruidvat](https://www.kruidvat.nl/geasy-dementieklok-met-24-alarmfuncties/p/mp-00051335), [bol](https://www.bol.com/nl/nl/p/ttd-dementieklok-xxl-10-inch-extra-groot-scherm-kalenderklok-met-dag-datum-weer-analoge-digitale-weergaves-wekker-20-alarmen-en-3-medicijnalarmen-wi-fi-kalenderklok-voor-ouderen-en-slechtzienden-automatische-tijdsynchronisatie/9300000112213618/), [productadviseurs](https://productadviseurs.nl/beste-dementieklok/)) |
| **BBrain** (NL) | Kalenderklok met spraak en afbeeldingen + gratis *BBrain portal*-app voor familie | Familie stuurt berichten op afstand; pictogrammen en spraak | Portal kan weinig: vooral berichten sturen ([App Store](https://apps.apple.com/app/bbrain-portal/id1372811999)) |
| **Compaan** (NL) | Seniorentablet met eigen startscherm en een familieportaal | Familie zet via het portaal agenda-afspraken, goedemorgen-meldingen en medicijnherinneringen klaar; kan meekijken; genoemd door Vilans | Abonnement verplicht (± €299 + €12,95/maand); internetproblemen zijn volgens Compaan zelf de grootste uitdaging ([Consumentenbond](https://www.consumentenbond.nl/tablet/compaan-connect), [handleiding](https://www.zorgring.nl/wp-content/uploads/2024/02/Handleiding-Compaan.pdf), [Telecompaper](https://www.telecompaper.com/achtergrond/tptalks-compaan-over-zorg-op-afstand-hoe-een-tablet-de-zorg-verandert--1529025)) |
| **Skylight Calendar Care** (VS) | Wandscherm met agenda | Familie past het aan vanaf de telefoon en dat is meteen zichtbaar; meerdere mantelzorgers; synchroniseert met Google/Apple-agenda | Duur (~$300); een gezinsagenda in de basis, dus te veel informatie voor iemand met dementie ([Skylight Care](https://myskylight.com/care), [FAQ](https://skylight.zendesk.com/hc/en-us/articles/48784282554907-FAQs)) |
| **Calendar Clock / MemoryBoard** (apps) | Klok + berichten/herinneringen op een iPad | Gratis of goedkoop, familie plant op afstand | Engelstalig; hebben wifi en een smartphone nodig bij de familie ([Calendar Clock](https://apps.apple.com/app/id1582133775), [MemoryBoard](https://apps.apple.com/us/app/the-memoryboard/id6698894688)) |

**Wat we hiervan leren**
- Het **dagdeel in woorden** is wat alle succesvolle producten gemeen hebben. Dagwijzer heeft dat al.
- Producten die het verschil maken voor families, zoals Compaan en Skylight, laten **beheer op afstand** toe. Dat ontbreekt nog: het ritme staat nu vast in `shared/dagwijzer.js`.
- Klachten over winkelklokken gaan over **drukte** (weer, seconden, temperatuur) en **piepjes zonder uitleg**. Dagwijzer laat de seconden al weg, en dat is goed.
- Een **Nederlands overzicht van hulpmiddelen voor dagstructuur** zet een kalenderklok, een tablet (Compaan), een dagactiviteitenbord met pictogrammen en de Google Home-app naast elkaar ([Hulpmiddelenoverzicht dagstructuur](https://irp.cdn-website.com/0a7239e0/files/uploaded/Hulpmiddelenoverzicht-dagstructuur.pdf), [Stappenplan dagstructuur](https://irp.cdn-website.com/0a7239e0/files/uploaded/Stappenplan-dagstructuur-ouderen-v4.pdf)). Vilans en het Kenniscentrum Digitale Zorg beschrijven "hybride dagstructuurondersteuning" als een tablet met een eenvoudig startscherm plus een portaal voor mantelzorgers ([ZN/Vilans 2024](https://www.zn.nl/app/uploads/2024/04/Publicatie-Dagstructuurondersteuning-4-4-2024.pdf)).

---

## 2. Richtlijnen uit zorg en wetenschap

### 2.1 Tijdsoriëntatie en dagdelen
- **Alzheimer Nederland** adviseert een duidelijke dagindeling met vaste momenten (opstaan, eten, rust, activiteiten), een grote kalender en een goed leesbare klok. Een digitale klok die ook laat zien of het ochtend, middag of avond is, wordt expliciet genoemd. Gebeurtenissen afstrepen als ze voorbij zijn helpt ook ([brochure *Thuiswonen met dementie*](https://www.jeroenboschziekenhuis.nl/sites/default/files/documents/2024-02/alzheimer-nederland-brochure_thuiswonen_met_dementie.pdf), [*Dementie, en nu?*](https://www.alzheimer-nederland.nl/sites/default/files/directupload/brochure-dementie-en-nu.pdf)).
- De **Alzheimer's Society (VK)** noemt klokken met dag, datum, tijd *en* dagdeel als hulp bij sundowning en bij 's nachts wakker worden. Ze adviseert ook een vaste routine, 's ochtends naar buiten gaan en korte dutjes in plaats van lang slapen overdag ([slaaptips](https://www.alzheimers.org.uk/cy/node/289246), [slaapbrochure](https://www.alzheimers.org.uk/sites/default/files/2021-03/534LP%20Understanding%20sleep%20problems.pdf)). Rond **de overgang naar zomer- of wintertijd** raadt ze aan de klokken op zaterdag al te verzetten en het in één avond af te ronden ([blog](https://www.alzheimers.org.uk/blog/supporting-people-with-dementia-when-the-clocks-change)).
- **Analoog of digitaal:** twee recente Japanse studies vinden dat mensen met dementie een **digitale klok beter lezen dan een analoge**. Dat geldt ook bij gelijke MMSE-score, en het verschil wordt groter naarmate de cognitie achteruitgaat ([Koreki 2021, n=55](https://doaj.org/article/85c8353de2054e58a3fae1b77a770f17), [Shimosaka 2022, n=104](https://content.iospress.com/articles/journal-of-alzheimers-disease/jad215471)). Alzheimer Nederland noemt de keerzijde: wie altijd wijzers gewend was, kan cijfers juist lastig vinden. **Gevolg:** toon tijd altijd ook digitaal en in woorden, en maak de wijzerklok optioneel of secundair. Test het bij oma zelf.
- **Dag en nacht door elkaar halen** is het grootste risico. Een wijzerklok die "3 uur" aanwijst zegt niet of het dag of nacht is. Daarom moet het dagdeel *in woorden* het dominante element zijn, en 's nachts moet het scherm duidelijk "nacht" uitstralen.

### 2.2 Licht en nachtmodus
- Onderzoek ondersteunt "lichte dagen, donkere nachten": veel licht overdag en weinig licht 's avonds (richtwaarde < 50 lux op ooghoogte). Meer avondlicht hangt samen met slechter slapen. Het bewijs is gemengd, maar de richting is consistent ([review lichttherapie bij dementie](https://pmc.ncbi.nlm.nih.gov/articles/PMC5836917), [avondlicht en slaap](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8679891/), [tailored lighting trial](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10759231/)).
- **Gevolg voor het scherm:** 's avonds en 's nachts donker thema, gedimde helderheid en warme tinten. Een fel tablet naast het bed werkt tegen de nachtrust.

### 2.3 Kleur en contrast
- Bij ouder worden vergeelt de ooglens. Daardoor worden blauw, groen en paars slechter onderscheiden en lijken lichte pasteltinten op elkaar. Richtlijnen voor dementievriendelijke omgevingen vragen **groot lichtcontrast** (≥ 30 punten verschil in lichtreflectie, LRV) en raden af om lichtblauw/groen of geel/wit als combinatie te gebruiken ([Victoria Health, kleur](https://health.vic.gov.au/dementia-friendly-environments/colour), [Newham/Stirling-gebaseerde gids](https://www.newham.gov.uk/downloads/file/1451/good-practice-in-design-of-homes-living-spaces-for-people-with-dementi), [Nature 2023](https://www.nature.com/articles/s41598-023-48513-7.pdf)).
- **Gevolg:** gebruik kleur per dagdeel als *extra* aanwijzing, nooit als enige. Het woord "middag" moet het werk doen. Houd tekst donker op licht met een hoog contrast (doel ≥ 7:1, WCAG AAA). `--zacht` op `--bg` haalt dat nu waarschijnlijk niet; even meten.
- Dagwijzer gebruikt **Atkinson Hyperlegible**, een lettertype dat is ontworpen voor slechtzienden. Dat is een goede keuze.

### 2.4 Taal, lettergrootte en drukte (WCAG cognitieve toegankelijkheid)
- De W3C-gids *Making Content Usable for People with Cognitive and Learning Disabilities* (COGA) is een aanvulling op WCAG. Kernpatronen: gewone, vertrouwde woorden; één idee per scherm; geen afleiding; ondersteuning van het geheugen in plaats van erop te leunen; fouten voorkomen; geen tijdsdruk ([W3C COGA](https://www.w3.org/TR/coga-usable/)).
- **Gevolg:** korte zinnen ("Nu: koffie drinken"), geen afkortingen, geen uppercase-labels met grote letterafstand (die zijn moeilijker te lezen), geen scrollen, geen verborgen menu's, en niets dat knippert of beweegt.
- Lettergrootte: hoe groter hoe beter, met als minimum dat oma de kerninformatie (dag + dagdeel) **vanaf haar stoel** kan lezen. Test op de echte afstand.

### 2.5 Iconen, emoji of foto's
- Bij gebruikers met (lichte tot matige) dementie worden **woorden het best herkend, daarna echte foto's, en abstracte symbolen het slechtst**. Hoe verder de dementie, hoe groter dat verschil ([Liao & Ou, ISHS](https://ishs.org/ishs-article/1459_16/), [Healthdesign: concrete symbolen](https://www.healthdesign.org/insights-solutions/give-me-sign-concrete-symbols-facilitate-orientation-alzheimer%E2%80%99s-disease-dementia)). Mensen met dementie herkennen **vertrouwde, persoonlijke foto's** het best ([Gross e.a. 2004](https://scilit.net/publications/9610193eda641bf429be56325e2f957d)).
- **Gevolg:** emoji zijn klein en abstract, en ze zien er per apparaat anders uit. Zet altijd het woord erbij (dat doet Dagwijzer al). Gebruik op termijn **echte foto's**: van Sanne bij "Bezoek van Sanne", van oma's eigen pillendoosje en van haar eigen theepot.

### 2.6 Herinneringen met geluid
- Spraakherinneringen helpen het meest als ze **vertrouwde, expliciete taal** gebruiken. Een **bekende stem**, bijvoorbeeld een opgenomen bericht van een kleinkind, is een veelbelovend idee, maar het bewijs is nog klein ([IntraVox-studie](https://irep.ntu.ac.uk/id/eprint/52621/1/2284956_Holmquist.pdf), [review voice prompts](https://pmc.ncbi.nlm.nih.gov/articles/PMC6326250)). Een voortdurende herinnering helpt iemand langer bij een taak te blijven, maar beginnen lukt vaak niet zonder hulp ([JMIR Aging 2024](https://aging.jmir.org/2024/1/e56055/PDF)).
- Winkelklokken piepen zonder uitleg, en dat roept onrust op. **Gevolg:** gebruik een zacht signaal (gong) gevolgd door een gesproken zin ("Het is tijd voor je pillen. Het doosje staat in de keuken."). Herhaal niet eindeloos, en speel **'s nachts nooit** geluid af.
- Technisch: browsers blokkeren automatisch afspelen van geluid zonder een tik van de gebruiker ([MDN autoplay](https://developer.mozilla.org/en-US/docs/Web/Media/Autoplay_guide)). In een kioskbrowser (Fully Kiosk) is dat uit te zetten; op een iPad in Safari niet zonder een eerste tik.

---

## 3. Praktische tabletzaken

### 3.1 Vergrendelen (kiosk)
- **iPad: Begeleide toegang (Guided Access).** Zet het aan via *Instellingen → Toegankelijkheid → Begeleide toegang*. Daarna drie keer op de zij- of thuisknop drukken in Safari (of de "web-app" op het beginscherm) om te vergrendelen. Zet daar **"Automatisch slot" op spiegelen/Nooit**, en daarnaast *Beeldscherm en helderheid → Automatisch slot → Nooit*. In oudere iPadOS-versies vergrendelde de iPad toch na 20 minuten als die spiegeloptie uit stond. Test dit op je eigen versie ([Apple Support](https://support.apple.com/en-us/ht202612), [Apple-forum](https://discussions.apple.com/thread/8433367), [Kandji kiosk-gids](https://blog.kandji.io/set-up-manage-ipad-kiosk)).
- **Android (eenvoudig): App vastzetten (screen pinning).** Dit houdt de app voorop, maar herstart hem niet na een crash en houdt het scherm niet aan ([AirDroid](https://www.airdroid.com/mdm/disable-screen-timeout-on-company-owned-android)).
- **Android (aanrader): Fully Kiosk Browser.** Volledig scherm, start bij opstarten, "Keep Screen On", schermhelderheid instelbaar (0–255), en met Plus (eenmalige licentie) een **slaap/wek-schema per dag** en **beheer op afstand** (pagina herladen, helderheid, screenshot) ([features](https://www.fully-kiosk.com/docs/en/features/all), [device management](https://www.fully-kiosk.com/docs/en/configuration/device-management)). Open-source alternatief: [FreeKiosk](https://raw.githubusercontent.com/RushB-fr/freekiosk/main/docs/faq.md).

### 3.2 Scherm altijd aan en helderheid
- Android zonder kioskapp: *Ontwikkelaarsopties → Stay awake / Scherm aan laten bij opladen* ([Android Developers](https://developer.android.com/studio/debug/dev-options)).
- Een webpagina kan de helderheid zelf **niet** regelen. Opties: (a) automatische helderheid aan laten en 's nachts een donker thema tonen; (b) Fully Kiosk laten dimmen op tijd; (c) op iPad Night Shift met schema plus automatische helderheid. Het donkere nachtthema in de webpagina blijft in alle gevallen nodig.
- Code: met de **Screen Wake Lock API** (`navigator.wakeLock`) kan de pagina zelf vragen om het scherm aan te houden. Dat werkt in moderne Chrome en Safari. Het is een aanvulling op de instellingen hierboven, geen vervanging.
- Schakel meldingen, systeemupdate-pop-ups en geluiden van andere apps uit (Niet storen), zodat er nooit iets onverwachts over het scherm verschijnt.

### 3.3 Stroom
- De tablet zit permanent aan de lader. Zet een **laadlimiet** aan om opzwellen en slijtage van de accu te beperken. Bij Samsung heet dat *Batterij beschermen* (80–95 %, soms pas actief na een herstart) ([Samsung](https://www.samsung.com/ca/support/mobile-devices/galaxy-battery-protection-feature-in-one-ui-6-1/), [Samsung Knox](https://docs.samsungknox.com/admin/knox-platform-for-enterprise/kbas/kba-77-how-to-limit-battery-charging-on-samsung-knox-device/)). Op iPad: geoptimaliseerd opladen of een laadlimiet, als het model dat ondersteunt.
- Gebruik een **standaard of muurbeugel** met een vaste kabel, zodat oma hem niet per ongeluk loskoppelt. Een haakse kabel of een magnetische connector vermindert breuk.
- **Tijd:** laat de tablet de tijd automatisch via internet instellen (de zomer- en wintertijd gaan dan vanzelf) en controleer de tijdzone.

---

## 4. Familie op afstand: eenvoudige opties

Van simpel naar meer werk:

| Optie | Hoe | Voor | Tegen |
|---|---|---|---|
| **A. Google Spreadsheet → CSV** (aanrader om te beginnen) | Familie vult een gedeelde sheet in (tijd, dagen, titel, hint, foto-URL) en een tweede tabblad met het "bericht". *Bestand → Delen → Publiceren op internet → CSV*; Dagwijzer haalt dat elke paar minuten op ([Google: publiceren](https://support.google.com/docs/answer/183965)) | Gratis, iedereen kan het, geen server nodig, werkt met de huidige statische site | De gepubliceerde link is openbaar voor wie hem heeft: zet er geen medische details of adres in. Bewerken via de Sheets-app kan foutgevoelig zijn (een typfout in de tijd) |
| **B. Gedeelde Google-agenda (.ics)** | Eenmalige afspraken (kapper, dokter) in een agenda "Oma"; Dagwijzer leest de geheime iCal-link | Familie gebruikt een vertrouwde agenda-app; past goed bij eenmalige afspraken | Herhalende regels in iCal zijn lastig te verwerken; CORS vraagt vaak een kleine proxy |
| **C. Klein beheerformulier + database** (bijv. Supabase of een JSON-bestand achter een wachtwoord) | Eigen eenvoudige "familiepagina" op de telefoon met grote knoppen | Beste ervaring, validatie (geen foute tijden), foto's uploaden | Meer bouwwerk en onderhoud; inloggen regelen |
| **D. Kant-en-klaar** (Compaan, Skylight, Calendar Clock) | Zie §1 | Niets zelf bouwen | Abonnement of Engelstalig; minder rustig dan Dagwijzer |

**Ontwerpregels voor beheer op afstand**
- **Offline blijven werken.** Sla de laatst bekende gegevens op in `localStorage` en toon die als het internet wegvalt. Toon oma nooit een foutmelding; geef de familie een klein, onopvallend teken (bijv. een stipje in de hoek).
- **Vast ritme en losse afspraken scheiden.** Het dagritme verandert zelden. Bezoek en afspraken komen erbij.
- **Bericht van familie met datum en foto,** en automatisch weg na een dag of twee, zodat "Ik kom dinsdag" niet blijft staan als dinsdag voorbij is.
- Kijk mee: met Fully Kiosk Remote Admin kan de familie een screenshot zien en de pagina herladen.

---

## 5. Aanbevelingen op volgorde van belang

Voor alle drie de ontwerpen, met per punt waar het speelt. 🔴 = eerst doen, 🟠 = belangrijk, 🟢 = verbetering.

1. 🔴 **Nacht moet nacht blijven (alle drie).** Tussen bedtijd en opstaan **geen volgende activiteit tonen**. `klok.html` en `nu-straks.html` tonen na middernacht "Hierna: Ontbijt · later · 08:00" (in `DW.status` is `volgend` dan het ontbijt). Toon in plaats daarvan alleen: "Het is **nacht**. Je kunt rustig verder slapen." met maan en een gedimd scherm. In `dagritme.html` geldt hetzelfde: verberg de lijst 's nachts.
2. 🔴 **Nacht begint bij bedtijd, niet om middernacht (gedeeld: `dagdeel()`).** Nu is het van 18:00 tot 24:00 "avond". Om 23:30 staat er dus "Dinsdag**avond**", terwijl oma had moeten slapen. Maak de grenzen instelbaar (zoals DayClock), bijvoorbeeld nacht van 22:00 tot 07:00, en laat bij de overgang naar de nieuwe dag de dag pas wisselen bij "ochtend" om verwarring rond middernacht te voorkomen ("is het nu nog dinsdag?").
3. 🔴 **Tijd altijd digitaal en in woorden, wijzerklok hooguit secundair (`klok.html`, `dagritme.html`).** Onderzoek toont dat digitaal beter leesbaar is. In `klok.html` neemt de wijzerklok de helft van het scherm in; draai de verhouding om: "Dinsdag**middag**" het grootst, daaronder "kwart over drie" en "15:15", en een kleinere wijzerklok of helemaal geen. Test bij oma welke vorm zij zelf leest.
4. 🟠 **Familie op afstand laten beheren (gedeeld).** Haal `RITME` en `BERICHT` uit de code en lees ze uit een gepubliceerde Google Sheet (optie A), met cache in `localStorage`. Laat het bericht verlopen na een ingestelde datum.
5. 🟠 **Kies `nu-straks.html` als basis, aangevuld met de grote zin uit `klok.html`.** Het past het best bij de richtlijnen: één ding tegelijk ("Nu" en "Hierna"), digitale tijd + tijd in woorden, ruimte voor een familiebericht. `dagritme.html` toont de hele dag. Dat is nuttig in een vroeg stadium, maar het zijn veel items tegelijk, en de doorgestreepte items vragen extra verwerking. Houd het eventueel als tweede scherm voor bezoekers en zorg.
6. 🟠 **De "Gedaan"-knop zorgvuldig (`nu-straks.html`).** Bevestigen is goed ("Goed zo!"), maar toon nooit iets negatiefs als er niet gedrukt is. Overweeg de knop alleen bij pillen (zinvol voor de familie om te weten) en geef de familie inzicht via de sheet of database. Een `localStorage`-vlag ziet alleen de tablet zelf.
7. 🟠 **Contrast meten en verhogen (gedeeld: `base.css`).** Controleer `--zacht` op `--bg` en `--bg2` per dagdeel (doel ≥ 7:1, in elk geval ≥ 4,5:1). Het lichtblauwe middagthema is het gevoeligst voor de vergeelde lens: kies een donkerder blauw voor de accenten. Vermijd lichte tekst op de accentkleur (`.deel`-pil in `dagritme.html`, `.nu-label`).
8. 🟠 **Nachtthema dimmer (gedeeld).** `--ink` 's nachts (#E7ECFA) is fel op donkerblauw. Kies een gedempt warm grijs of amber, verklein de tekst niet maar verlaag de helderheid; laat de "kaart"-vlakken weg zodat er weinig licht uit het scherm komt. Combineer met de helderheidsinstelling van de tablet (§3.2).
9. 🟢 **Echte foto's naast woorden (alle drie).** Vervang emoji op termijn door eigen foto's (Sanne, het pillendoosje, de theepot). Houd de tekst altijd erbij. Emoji verschillen per apparaat en zijn abstract.
10. 🟢 **Gesproken herinnering met bekende stem (gedeeld).** Bij de start van een item een zachte gong + opgenomen zin, alleen overdag, maximaal één herhaling. Werkt het betrouwbaarst met Fully Kiosk op Android (autoplay toestaan).
11. 🟢 **Taal en labels (alle drie).** Vermijd hoofdletters met grote spatiëring ("VANDAAG", "NU", "HIERNA"): schrijf "Nu", "Straks". Gebruik "straks" en "later vandaag" in plaats van "later". Schrijf de datum volledig ("dinsdag 1 december 2026"); het jaartal mag erbij, de Alzheimer's Society noemt de datum juist als steun.
12. 🟢 **Robuustheid (gedeeld).** Host het lettertype lokaal in plaats van via Google Fonts (zonder internet valt het anders terug op een systeemlettertype). Voeg `navigator.wakeLock` toe. Laat de pagina zichzelf eens per dag herladen, bijvoorbeeld 's nachts om 03:00, zodat geheugenlekken en vastgelopen state verdwijnen.
13. 🟢 **Altijd een uitweg voor oma, nooit een doodlopende weg.** Geen knoppen die naar een ander scherm leiden en geen gebaren die iets verbergen. In kioskmodus kan oma niets kwijtraken; test dat ook echt (per ongeluk vegen, lang drukken, de aan-uitknop).

**Testen met oma.** Alle richtlijnen hierboven zijn gemiddelden. Laat haar een week met één ontwerp leven en let op drie vragen: vraagt ze minder vaak welke dag het is, staat ze 's nachts minder vaak op, en raakt ze nergens door van slag?

---

## Bronnen (overzicht)

**Producten**
- Day Clock (App Store): https://apps.apple.com/nl/app/day-clock/id6448065413
- id.nl, technologie bij dementie: https://id.nl/huis-en-entertainment/computer-en-gaming/software/hoe-je-dementie-kunt-bevechten-met-technologie
- Geasy dementieklok (Kruidvat): https://www.kruidvat.nl/geasy-dementieklok-met-24-alarmfuncties/p/mp-00051335
- TTD dementieklok XXL (bol): https://www.bol.com/nl/nl/p/ttd-dementieklok-xxl-10-inch-extra-groot-scherm-kalenderklok-met-dag-datum-weer-analoge-digitale-weergaves-wekker-20-alarmen-en-3-medicijnalarmen-wi-fi-kalenderklok-voor-ouderen-en-slechtzienden-automatische-tijdsynchronisatie/9300000112213618/
- Productadviseurs, beste dementieklok: https://productadviseurs.nl/beste-dementieklok/
- BBrain portal: https://apps.apple.com/app/bbrain-portal/id1372811999
- Compaan (Consumentenbond): https://www.consumentenbond.nl/tablet/compaan-connect
- Compaan handleiding (Zorgring): https://www.zorgring.nl/wp-content/uploads/2024/02/Handleiding-Compaan.pdf
- Telecompaper over Compaan: https://www.telecompaper.com/achtergrond/tptalks-compaan-over-zorg-op-afstand-hoe-een-tablet-de-zorg-verandert--1529025
- Skylight Care: https://myskylight.com/care en FAQ https://skylight.zendesk.com/hc/en-us/articles/48784282554907-FAQs
- Calendar Clock: https://apps.apple.com/app/id1582133775
- MemoryBoard: https://apps.apple.com/us/app/the-memoryboard/id6698894688
- Hulpmiddelenoverzicht dagstructuur: https://irp.cdn-website.com/0a7239e0/files/uploaded/Hulpmiddelenoverzicht-dagstructuur.pdf
- Stappenplan dagstructuur ouderen: https://irp.cdn-website.com/0a7239e0/files/uploaded/Stappenplan-dagstructuur-ouderen-v4.pdf
- ZN/Vilans, Dagstructuurondersteuning (2024): https://www.zn.nl/app/uploads/2024/04/Publicatie-Dagstructuurondersteuning-4-4-2024.pdf

**Zorg en wetenschap**
- Alzheimer Nederland, *Thuiswonen met dementie*: https://www.jeroenboschziekenhuis.nl/sites/default/files/documents/2024-02/alzheimer-nederland-brochure_thuiswonen_met_dementie.pdf
- Alzheimer Nederland, *Dementie, en nu?*: https://www.alzheimer-nederland.nl/sites/default/files/directupload/brochure-dementie-en-nu.pdf
- Alzheimer's Society, slaaptips: https://www.alzheimers.org.uk/cy/node/289246
- Alzheimer's Society, *Understanding sleep problems*: https://www.alzheimers.org.uk/sites/default/files/2021-03/534LP%20Understanding%20sleep%20problems.pdf
- Alzheimer's Society, klokwisseling: https://www.alzheimers.org.uk/blog/supporting-people-with-dementia-when-the-clocks-change
- Koreki e.a. 2021, analoge vs digitale klok: https://doaj.org/article/85c8353de2054e58a3fae1b77a770f17
- Shimosaka e.a. 2022: https://content.iospress.com/articles/journal-of-alzheimers-disease/jad215471
- Lichttherapie bij dementie (review): https://pmc.ncbi.nlm.nih.gov/articles/PMC5836917
- Avondlicht en slaap bij dementie: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8679891/
- Tailored lighting intervention: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10759231/
- Victoria Health, kleur in dementievriendelijke omgevingen: https://health.vic.gov.au/dementia-friendly-environments/colour
- Good practice in design for dementia (Newham): https://www.newham.gov.uk/downloads/file/1451/good-practice-in-design-of-homes-living-spaces-for-people-with-dementi
- Nature 2023, kleurwaarneming en leeftijd: https://www.nature.com/articles/s41598-023-48513-7.pdf
- W3C COGA: https://www.w3.org/TR/coga-usable/
- Liao & Ou, woorden/foto's/symbolen: https://ishs.org/ishs-article/1459_16/
- Healthdesign, concrete symbolen: https://www.healthdesign.org/insights-solutions/give-me-sign-concrete-symbols-facilitate-orientation-alzheimer%E2%80%99s-disease-dementia
- Gross e.a. 2004, herkenning eigen foto: https://scilit.net/publications/9610193eda641bf429be56325e2f957d
- IntraVox, persoonlijke stemherinneringen: https://irep.ntu.ac.uk/id/eprint/52621/1/2284956_Holmquist.pdf
- Review voice prompts: https://pmc.ncbi.nlm.nih.gov/articles/PMC6326250
- JMIR Aging 2024, tablet-taakondersteuning: https://aging.jmir.org/2024/1/e56055/PDF

**Tablet en techniek**
- Apple, Begeleide toegang: https://support.apple.com/en-us/ht202612
- Apple-forum, auto-lock in Guided Access: https://discussions.apple.com/thread/8433367
- Kandji, iPad-kiosk: https://blog.kandji.io/set-up-manage-ipad-kiosk
- Fully Kiosk features: https://www.fully-kiosk.com/docs/en/features/all
- Fully Kiosk device management: https://www.fully-kiosk.com/docs/en/configuration/device-management
- FreeKiosk FAQ: https://raw.githubusercontent.com/RushB-fr/freekiosk/main/docs/faq.md
- AirDroid, schermtime-out Android: https://www.airdroid.com/mdm/disable-screen-timeout-on-company-owned-android
- Android ontwikkelaarsopties: https://developer.android.com/studio/debug/dev-options
- Samsung laadlimiet: https://www.samsung.com/ca/support/mobile-devices/galaxy-battery-protection-feature-in-one-ui-6-1/
- Samsung Knox laadlimiet: https://docs.samsungknox.com/admin/knox-platform-for-enterprise/kbas/kba-77-how-to-limit-battery-charging-on-samsung-knox-device/
- MDN autoplay: https://developer.mozilla.org/en-US/docs/Web/Media/Autoplay_guide
- Google, documenten publiceren: https://support.google.com/docs/answer/183965

---

## 6. Vervolg: lettertype, toon en pop-ups

*Toegevoegd na de keuze voor `dagritme.html`. Geen code gewijzigd.*

### 6.1 Lettertype

**Wat het onderzoek zegt**
- **Een "speciaal" font voor slechtzienden heeft geen bewezen voordeel.** Voor APHont en Tiresias, ontworpen voor lezers met een visuele beperking (Tiresias door RNIB), is er volgens onderzoek van de University of Minnesota *geen duidelijk bewijs* dat ze beter werken dan gangbare fonts ([Minnesota, PMC6100668](https://pmc.ncbi.nlm.nih.gov/articles/PMC6100668), [Tiresias](https://www.wikipedia.org/wiki/Tiresias_(typeface))). Wat wél telt: **grootte, x-hoogte, lijndikte en contrast**.
- **Lijndikte (gewicht):** bij volwassenen met slechtziendheid verbetert een **vettere** sans-serif vaak de leessnelheid, maar niet eindeloos: te vet laat de binnenruimtes van letters dichtlopen ([von Ompteda, RCA-proefschrift](https://researchonline.rca.ac.uk/5084/1/PhD%20von%20Ompteda%20-%20RCA%20Repository.pdf)). Clear-print-richtlijnen raden dunne letters af en adviseren vet voor nadruk ([UKAAF](https://webs.uab.cat/act/wp-content/uploads/sites/126/2017/03/ukaaf-creating-clear-print-and-large-print-documents.pdf), [Sensory Trust](https://www.sensorytrust.org.uk/information/factsheets/access-information-print.html)).
- **x-hoogte:** RNIB meet leesbaarheid aan de kleine letter x (min. 2–2,3 mm in clear print, ≥ 2,8 mm in large print op leesafstand) in plaats van aan puntgrootte. Een font met een grote x-hoogte is dus bij dezelfde `font-size` beter leesbaar ([samenvatting RNIB-richtlijn](https://askaboutireland.ie/libraries/public-libraries/jobs-careers/professional-development-/guide-to-communication-sa/9.-how-to-say-it/9.1-how-to-say-it-in-prin/9.1.1-which-font), [RNIB lettergroottes](https://help.rnib.org.uk/help/daily-living/large-print-size)).
- **Dementierichtlijnen** (DSDC Stirling, Alzheimer's Society) zijn het eens: een eenvoudige sans-serif, **vet**, met groot contrast, en de grootte afgestemd op de **afstand** waarop gelezen wordt ([DSDC signage](https://www.dementia.stir.ac.uk/newsblog/signage-and-wayfinding), [Alzheimer's Society documenten](https://www.alzheimers.org.uk/dementia-professionals/dementia-experience-toolkit/real-life-examples/tips-dementia-friendly-documents), [Alzheimer's Society omgevingschecklist](https://www.alzheimers.org.uk/get-involved/dementia-friendly-resources/organisations/dementia-friendly-environment-checklist)).
- **Lexend** claimt sneller te lezen, maar dat rust op één kleine studie bij 20 kinderen, en typografen hebben de methode bekritiseerd ([Typedrawers](https://typedrawers.com/discussion/comment/43205), [Design Observer](https://designobserver.com/the-role-of-letterforms-in-reading-instruction/)). Het is geen reden om over te stappen.
- **Inter en Verdana** zijn prima leesbaar, maar in Inter lijken hoofdletter I en kleine l op elkaar (beide een rechte streep), tenzij je de alternatieve tekens via `font-feature-settings` aanzet. Verdana heeft een grote x-hoogte, maar is een systeemfont (niet op Android) en mist vettere gewichten.

**Waarom Atkinson Hyperlegible goed past**
- Het is door het Braille Institute ontworpen om **verwisselbare tekens uit elkaar te houden**: I/l/1, 0/O, B/8, 6/9 en dergelijke krijgen opzettelijk verschillende vormen ([Wikipedia](https://en.wikipedia.org/wiki/Atkinson_Hyperlegible), [Material Design blog](https://material.io/blog/atkinson-hyperlegible-design)). Voor een **digitale klok** (15:10, 18:00) is dat precies wat je wilt.
- **Atkinson Hyperlegible Next** (2025) heeft 7 gewichten (ExtraLight–ExtraBold) als variabel font, verbeterde tekens en betere spatiëring. De licentie is de **SIL Open Font License 1.1**: gratis te gebruiken, mee te leveren en lokaal te hosten; je mag het font alleen niet onder dezelfde naam aangepast verspreiden ([Adobe Fonts](https://fonts.adobe.com/fonts/atkinson-hyperlegible-next), [Fontsource](https://fontsource.org/fonts/atkinson-hyperlegible-next/about), [licentietekst](https://wiki.mobiusconsortium.org/wiki/Special:Version/License/The_Atkinson_Hyperlegible_Next_Font), [LBB](https://lbbonline.com/news/applied-design-launches-atkinson-hyperlegible-next-typeface)). De originele versie staat ook onder OFL op Google Fonts ([GitHub googlefonts](https://github.com/googlefonts/atkinson-hyperlegible)).

**Advies**
- **Font:** stap over op **Atkinson Hyperlegible Next**, lokaal gehost (`/shared/fonts/…woff2` + `@font-face`), met `font-display: block` en een systeem-sans als fallback. Dan werkt het ook zonder internet (en geen verzoek naar Google bij elke herstart).
- **Gewichten:** alleen **Medium (500)** voor gewone tekst en **Bold (700)** voor dag, dagdeel, tijd en de titel van "nu". Geen Light of Regular 400 op afstand; geen ExtraBold (dichtgelopen letters). Liever 2 gewichten dan 4: minder verschillen is rustiger.
- **Cijfers:** gebruik `font-variant-numeric: tabular-nums` (staat er al in `dagritme.html`) en controleer of het gekozen font die tabulaire cijfers echt heeft; anders verspringt de klok bij elke minuut. Gebruik "15:10" met een dubbele punt, geen punt.
- **Spatiëring:** geen negatieve letterafstand (`letter-spacing: -.02em` in `klok.html` weghalen bij overname), geen hoofdletters met wijde spatiëring voor labels. Regelafstand ≥ 1,2 voor meerregelige tekst.
- **Grootte op afstand:** reken met de x-hoogte. Een veelgebruikte vuistregel uit de bewegwijzering (niet specifiek onderzocht bij dementie) is ongeveer **1 cm hoofdletterhoogte per 3–4 m leesafstand** voor goede lezers; neem voor slechtziende ouderen ruim het dubbele. Voor een tablet op 2–3 m (vanuit de stoel): dag + dagdeel ≥ 2,5 cm hoog, tijd ≥ 2 cm, overige tekst ≥ 1 cm. Meet het op de echte tablet met een liniaal, en vraag oma het voor te lezen.

### 6.2 Toon en autonomie

**Achtergrond**
- **Kitwood (persoonsgerichte zorg)** beschreef 17 vormen van "kwaadaardige sociale psychologie": gedrag dat de persoon ondermijnt, zoals **infantiliseren, ontkrachten (disempowerment), overbluffen, beschuldigen en etiketteren**. Daartegenover staat "positief persoonswerk": **erkennen, onderhandelen, samenwerken, vieren, faciliteren en valideren** ([Kitwood-overzicht, PubMed](https://pubmed.ncbi.nlm.nih.gov/26463810), [Kingston](https://eprints.kingston.ac.uk/43715/1/Harper-L-43715-AAM.pdf), [hoofdstuk 1 Kitwood](https://info.mheducation.com/rs/128-SJW-347/images/Kitwood%20Sample%20Chapter%201.pdf)). Een scherm dat bevelen geeft of complimentjes uitdeelt als aan een kind, valt in de eerste categorie.
- **"Elderspeak"** (verkleinwoordjes, "wij"-vorm, overdreven lieve toon, zoals "Goed zo!") hangt samen met **twee keer zoveel weerstand tegen zorg** bij mensen met dementie; minder elderspeak gaf minder weerstand ([Williams 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2823803), [Williams 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC6184073), [ziekenhuisstudie 2022](https://pubmed.ncbi.nlm.nih.gov/35642656/)).
- **Alzheimer Nederland:** niet tegenspreken of verbeteren, want dat geeft het gevoel te falen; niet te veel verwachten; "Praat met ons, niet over ons" ([*Dementie, en nu?*](https://www.alzheimer-nederland.nl/sites/default/files/directupload/brochure-dementie-en-nu.pdf), [NOS-campagne](https://nos.nl/artikel/2284443-campagne-voor-meer-begrip-bij-dementie-doe-gewoon-en-negeer-me-niet)). Communicatietips van NHS en Alzheimer's Society: korte zinnen, één boodschap tegelijk, geen geheugenvragen ("Weet je nog…?", "Heb je al gegeten?"), wel concrete aanbiedingen ([NHS](https://www.nhs.uk/conditions/dementia/living-with-dementia/communication/), [Alzheimer's Society: wat je beter niet zegt](https://www.alzheimers.org.uk/cy/node/28341)). Een Nederlandstalige cursus geeft het voorbeeld: niet "Heb je al gegeten?" maar "Heb je honger?" ([MAX cursus](https://www.maxvandaag.nl/sessies/cursus/omgaan-met-alzheimer/deel-3-communicatie/)).

**Principes voor de teksten**
1. **Uitnodigen, niet opdragen.** Beschrijf wat er is of kan ("Het is koffietijd"), geen gebiedende wijs ("Drink je koffie").
2. **Geen verwijt, geen geheugentoets.** Nooit "Vergeet niet…", "Je moet nog…", "Heb je al…?".
3. **Volwassen toon.** Geen "goed zo", geen verkleinwoorden, geen "we gaan…". Wel warm: "Lekker", "Fijn".
4. **Concreet en helpend.** Waar staat het, wie komt er? ("Het doosje staat in de keuken.")
5. **Keuze laten.** Er is altijd een "Nu even niet", zonder gevolgen op het scherm.
6. **"Je"** (zoals in de huidige teksten), tenzij oma "u" gewend is; check dat bij de familie. Gebruik haar naam spaarzaam, bijv. alleen in de begroeting.

**Goede en slechte formuleringen**

| Moment | Liever niet | Beter |
|---|---|---|
| Eten | "Je moet nu eten." / "Heb je al gegeten?" / "Tijd om te eten, goed zo!" | "Het is tijd voor het warme eten." / "Het eten wordt zo gebracht." / "Heb je trek? Er staat soep klaar." |
| Drinken | "Drink je water!" / "Je hebt te weinig gedronken." | "Zin in een kopje thee?" / "Er staat thee klaar in de keuken." |
| Pillen | "Pillen innemen!" / "Vergeet je pillen niet." / "Je hebt je pillen nog niet genomen." | "Tijd voor de pillen van vanmiddag." + "Het doosje staat in de keuken." |
| Rusten | "Je moet nu gaan rusten." / "Even een dutje doen, hè?" | "Even rustig aan. Lekker in de stoel." |
| Bezoek | "Sanne komt. Weet je nog wie Sanne is?" / "Vergeet niet dat Sanne komt." | "Sanne komt om 3 uur langs. Je kleindochter." (met foto) |
| Naar bed | "Je moet naar bed." / "Het is al laat!" | "Het is avond. Fijn om naar bed te gaan als je moe bent." / 's nachts: "Het is nacht. Je kunt rustig verder slapen." |
| Bevestiging | "Goed zo!" / "Knap gedaan!" / "✓ Gedaan, goed zo!" (huidige tekst in `nu-straks.html`) | "Fijn." / "Lekker." / "Dank je." / of alleen rustig het vinkje |
| Niet gedaan | "Gemist" / "Niet gedaan" / rood kruis | Niets tonen. Het item gaat gewoon voorbij. |

Pas ook de bestaande `RITME`-titels aan: "Pillen innemen" → "Pillen", "Naar bed" → "Bedtijd", en laat de hint het helpende werk doen.

### 6.3 Volledig-scherm pop-up bij de start van iets

**Wat bekend is over prompts bij dementie**
- Geautomatiseerde aanwijzingen werken, maar **de juiste vorm verschilt per persoon, per taak en per moment**. Prompts moeten dus instelbaar zijn ([Using simple technology to prompt, PMC5424854](https://pmc.ncbi.nlm.nih.gov/articles/PMC5424854), [Optimizing prompts, JMIR Aging 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11380066/)). In de JMIR-studie werden tekst, icoon en foto gecombineerd met geen geluid, een signaalgeluid of een gesproken zin; **gesproken uitleg + beeld** werd het meest bruikbaar gevonden. Starten met een taak lukt vaak alleen met een mens erbij: de tablet ondersteunt, hij vervangt geen zorg.
- **COACH** (begeleiding bij handen wassen) gebruikte **getrapte prompts**: eerst minimaal (alleen geluid of tekst), pas bij geen reactie uitgebreider, en daarna een mens inschakelen. Bij matige dementie gaf dat meer zelfstandigheid en 60% minder hulp van de verzorger ([COACH, BMC Geriatrics 2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2588599)).
- **Vertrouwde, eenduidige taal** maakt prompts effectiever ([review voice prompts](https://pmc.ncbi.nlm.nih.gov/articles/PMC6326250)).
- **Afvinkgegevens zijn geen bewijs.** Onderzoek naar herinneringssystemen laat zien dat logbestanden misleiden: een huisgenoot tikt iets af, iemand tikt zonder het te doen, of het ritme klopt die dag niet ([Remindful 2026](https://arxiv.org/pdf/2604.19574)). Ook bij medicatiedispensers is de open vraag *of* de pil echt genomen is ([UC Davis HiDO-trial](https://health.ucdavis.edu/nursing/news/headlines/clinical-trial-tests-ai-assisted-medication-device-for-older-adults-with-memory-loss/2026/09), [slimme dispenser](https://pmc.ncbi.nlm.nih.gov/articles/PMC10697399)).
- **Schrikreacties en onrust:** er zijn geen studies die specifiek een pop-up meten, maar richtlijnen rond geluid en sundowning (zie §2.6) en het COACH-principe "begin minimaal" wijzen allemaal dezelfde kant op: **zacht beginnen, niet plotseling, niet hard**.

**Ethiek: afvinken en de familie**
- Meekijken is **toezicht**. Het Centrum voor Ethiek en Gezondheid en de VGN-handreiking noemen dezelfde afwegingen bij sensoren en domotica thuis: autonomie, privacy, **instemming**, zichtbaarheid van de techniek en de relatie met de mantelzorger. Bij zorgaanbieders kan zulk toezicht zelfs onder de Wet zorg en dwang vallen ([CEG 2020](https://www.ceg.nl/binaries/ceg/documenten/signalementen/2020/06/30/de-ethiek-van-e-health-deel-3-sensoren-in-de-thuissituatie-2/Sensoren+in+de+thuissituatie.pdf), [VGN handreiking domotica](https://www.vgn.nl/system/files/article/file/domotica%2Bhandreiking.pdf), [JMIR Aging 2025 scoping review](https://aging.jmir.org/2025/1/e64074/PDF)).
- **Advies:** deel alleen wat de familie echt nodig heeft (pillen, eventueel eten), niet alles. Bespreek het met oma zolang dat kan, en houd het zichtbaar ("Sanne ziet of je de pillen hebt gehad"). Toon het de familie als "afgevinkt / niet afgevinkt", **niet** als "gemist", en behandel het als signaal om eens te bellen, niet als controle. Oma ziet nooit een overzicht van wat ze niet deed.

**Ontwerpregels voor de pop-up**
1. **Alleen voor wat ertoe doet.** Standaard alleen bij pillen, maaltijden en bezoek; per item in te stellen door de familie. Geen pop-up voor "televisie kijken" of "rusten".
2. **Zacht binnenkomen.** Fade-in van ± 2 seconden, geen schuiven of stuiteren. Eén zachte gong (geen piep, geen alarm) op een gematigd volume, gevolgd door een gesproken zin (bij voorkeur een opgenomen bekende stem). **Nooit** geluid of pop-up tussen bedtijd en opstaan.
3. **Volledig scherm, één ding.** Grote foto van het echte ding (het pillendoosje, Sanne) of het icoon, de titel in 1 regel, de hint in 1 regel. Dag, dagdeel en tijd blijven klein bovenaan zichtbaar, zodat oma niet het gevoel krijgt dat het "gewone" scherm weg is.
4. **Twee knoppen, met tekst.** Primair: **"Gedaan"** (groot, accentkleur). Secundair: **"Nu even niet"** (rustig, alleen een rand). Geen kruisje, geen "Annuleren", geen "OK", geen "Sluiten". Knoppen ≥ 2 × 2 cm, ver genoeg uit elkaar, en een tik waar dan ook buiten de knoppen doet niets.
5. **Bevestiging kort en volwassen.** Na "Gedaan": een rustig vinkje + "Fijn." gedurende 2–3 seconden, dan terug. Na "Nu even niet": direct terug, zonder tekst, en het item blijft in de lijst staan als "nu".
6. **Niet tikken is ook goed.** Na **± 3 minuten** verdwijnt de pop-up vanzelf; het item blijft gewoon gemarkeerd als "nu" in de lijst. **Maximaal één herinnering** na ± 15 minuten (alleen bij pillen), en daarna niet meer. Geen escalatie op het scherm, geen rode kleuren, geen "gemist".
7. **Escalatie gaat naar de familie, niet naar oma.** Als pillen na een ingestelde tijd niet zijn afgevinkt, kan de familie een seintje krijgen (COACH: "roep een mens erbij"). Oma merkt daar niets van.
8. **Geen falen in de lijst.** Wat niet is afgevinkt gaat na het eindtijdstip gewoon over naar "voorbij", net als wat wel is afgevinkt; een vinkje mag, een kruis nooit. Overweeg om in `dagritme.html` het doorstrepen te vervangen door alleen een vinkje en lichtere tekst.
9. **Fouten herstelbaar.** Per ongeluk "Gedaan"? De familie kan het in het beheer terugzetten; oma hoeft niets te herstellen.
10. **Afvinken is optioneel per item en voor het hele huishouden.** Begin desnoods zonder afvinken: alleen de pop-up als aankondiging en vanzelf verdwijnen. Voeg afvinken pas toe als de familie die informatie echt gebruikt.

**Ontwerpregels voor de teksten**
1. Beschrijf, gebied niet: "Het is tijd voor…" of "Zin in…?" in plaats van gebiedende wijs.
2. Nooit "vergeet niet", "je moet", "heb je al", "weet je nog".
3. Geen "goed zo", geen verkleinwoorden, geen "we".
4. Titel ≤ 3 woorden, hint ≤ 8 woorden, één boodschap.
5. Een helpende hint met **waar** of **wie**: "Het doosje staat in de keuken", "Sanne, je kleindochter".
6. Knoppen: "Gedaan" en "Nu even niet"; bevestiging: "Fijn."
7. 's Nachts alleen geruststelling: "Het is nacht. Je kunt rustig verder slapen."
8. Familieberichten zelf ook zo schrijven: laat de beheerpagina een korte tip tonen ("Schrijf zoals je praat; geen opdrachten").
