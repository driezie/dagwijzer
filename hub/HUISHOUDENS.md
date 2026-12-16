# Meerdere huishoudens op één hub

Ontwerpnotitie voor Jelte, 13 december 2026. Branch `claude/huishoudens`, nog niet live.

## Waarom

Vanavond werd een testscherm gekoppeld aan dezelfde hub als oma. Omdat de hub maar één huishouden kent,
kwam dat scherm bij oma terecht. De app hernoemde oma's profiel en twee schermen schreven om de beurt in
dezelfde status. Vanaf nu is een **huishouden** de grens: wat in het ene huishouden staat, kan een scherm of
telefoon uit een ander huishouden nooit lezen of veranderen.

## Wat een huishouden is

Eén huishouden heeft een eigen:

- profiel (naam en foto), dagritme, thema, bericht en antwoord
- foto's en familielink
- agenda (eigen Google Agenda) en verstopte afspraken
- telefoons (met eigenaar), schermen, logboek
- live meekijken, wachtrij met opdrachten per scherm, status per scherm

Wat voor de hele hub geldt: updates voor schermen (`/data/updates`), de rem op pogingen, en de beheerpagina
met wachtwoord of Google (die hoort bij oma's huishouden, zie hieronder).

## Opslag

```
/data/households.json            lijst met huishoudens en schermen die nog niemand heeft ingesteld
/data/households/1/              oma's huishouden
    state.json  google.json  battery.json  screenshot.png  profile.img  photos/
/data/households/<id>/           elk nieuw huishouden, zelfde indeling
/data/updates/                   ongewijzigd, voor iedereen
/data/backup-before-households/  kopie van oma's oude staat.json en google.json
```

Sleutels van telefoons (`dwa_`) en schermen (`dws_`) staan alleen als sha256 in het huishouden waar ze bij
horen. De hub zoekt bij elk verzoek eerst bij welk huishouden de sleutel hoort, en werkt daarna alleen nog met
dat huishouden.

## Wie bij welk huishouden hoort

| Wie | Huishouden |
|---|---|
| Oude tablet (`TABLET_TOKEN`), fotolijst (`LIJST_TOKEN`), testlijst (`LIJST_TEST_TOKEN`) | oma (1) |
| Beheerpagina met wachtwoord of Google, `UPDATE_TOKEN`, VNC | oma (1) |
| Telefoon (`dwa_`) of scherm (`dws_`) | het huishouden waar die sleutel in staat |
| Familielink (`/stuur#...`) | het huishouden van die link |
| Koppelcode van een telefoon of fotolijst | het huishouden dat de code maakte |
| Google-koppeling in de app (`TOEGESTANE_EMAILS`) | oma (1), zoals nu |
| E-mail (`MELDING_AAN`) en iCal-link (`AGENDA_ICAL_URL`) | alleen oma (1); andere huishoudens krijgen pushmeldingen |

## Een nieuw scherm

1. Het scherm meldt zich aan en krijgt een eigen sleutel. Het hoort dan nog bij niemand.
2. De eerste telefoon die de code van dat scherm gebruikt, maakt een **nieuw huishouden** en wordt eigenaar.
   Dat is anders dan nu: nu krijg je 403 als er al een eigenaar is, of kom je bij oma terecht.
3. De eigenaar voegt meer schermen toe met `POST /api/beheer/scherm/koppelen` (code van het nieuwe scherm),
   en meer telefoons met een koppelcode. Die komen in zijn eigen huishouden.
4. Een telefoon hoort bij één huishouden. Wil iemand bij een ander huishouden, dan koppelt die opnieuw.

Hoogstens `MAX_HOUSEHOLDS` (standaard 50) huishoudens, zodat de kleine server niet volloopt.
`NIEUWE_SCHERMEN=aan` blijft de schakelaar; met deze scheiding is aanzetten veilig.

## Routes

De adressen en JSON-velden blijven precies zoals ze zijn, zodat oma's fotolijst, de oude tablet, de app en
de beheerpagina zonder aanpassing blijven werken. Alleen wat ze terugkrijgen is beperkt tot hun huishouden:

- `/api/tablet/*`: het scherm van de sleutel, zijn huishouden, en zijn eigen wachtrij met opdrachten.
- `/api/app/*` en `/api/beheer/*` met een telefoonsleutel: het huishouden van die telefoon.
- `/stroom` en `/live`: alleen berichten en beelden van het eigen huishouden.
- Nieuw: `GET /api/beheer/huishoudens` (alleen de beheerpagina): hoeveel huishoudens, wanneer gemaakt,
  wanneer voor het laatst gezien. Geen inhoud.
- Nieuw: `POST /api/beheer/apparaten/eigenaar` (`{id, eigenaar}`): de beheerpagina of een eigenaar maakt een
  telefoon eigenaar, zodat ook oma's huishouden een eigenaar kan krijgen die schermen toevoegt.
- `POST /api/beheer/lijst/opdracht` neemt optioneel `scherm` (id) voor één scherm.
- Nieuw: `POST /api/beheer/scherm/weg` (`{id}`): de beheerpagina of een eigenaar haalt een scherm weg; de sleutel
  werkt daarna niet meer. Zo kan het dode testscherm uit oma's huishouden.
- Nieuw: `POST /api/beheer/google/koppel` (`{terug}`): de app koppelt het Google-account (agenda) van het eigen
  huishouden via een adres dat één keer werkt. De beheerpagina koppelt zoals altijd voor oma's huishouden.

## Updates voor schermen

De kiosk-app in kanaal `lijst` is gebouwd met oma's hubadres en haar fotolijstsleutel erin. Vanavond kreeg het
testscherm die app en werd zo een tweede fotolijst van oma. Daarom nu:

- `lijst`: alleen oma's vaste fotolijst (`LIJST_TOKEN`).
- `nieuw`: elk scherm dat met de app is ingesteld, in welk huishouden ook. Publiceren met `?kanaal=nieuw`,
  met een kiosk-app zonder sleutel (de nuenzo-build). Tot daar iets staat, krijgen nieuwe schermen geen update.
- `tablet` en `testlijst` blijven zoals ze waren.

## Meerdere schermen in één huishouden

Elk scherm krijgt een eigen status en een eigen wachtrij. Zo pakt het ene scherm de opdrachten van het
andere niet meer weg, en springt de status niet heen en weer. De app ziet bij `fotolijst` het eerste scherm
dat online is (oma's vaste fotolijst gaat voor), plus een lijst `schermen` met elk scherm apart.
Live meekijken kijkt naar één scherm tegelijk: het scherm dat zich als eerste meldt.

## Overzetten van oma's gegevens (migratie)

Draait één keer bij de start, als `households.json` nog niet bestaat:

1. Kopie van `staat.json` en `google.json` naar `/data/backup-before-households/`.
2. Bestanden en de fotomap verplaatsen (rename, niets kopiëren) naar `/data/households/1/`.
3. `staat.json` omzetten naar de nieuwe vorm `state.json`. Alle schermen en telefoons die er nu in staan,
   blijven bij oma. Schermen die nog niemand instelde gaan naar de wachtrij van de hub.
4. Als laatste `households.json` schrijven. Valt de stroom halverwege uit, dan maakt de volgende start het af.

Terug kan met `migrate.js --undo`. Dat zet oma's bestanden terug in de oude vorm, zodat de vorige versie van de
hub weer draait. Volgorde: hub stoppen, dan op het volume `node src/households/migrate.js --undo /data` draaien
(met de nieuwe image, bijvoorbeeld `docker run --rm -v <volume>:/data <image> node src/households/migrate.js --undo /data`),
en pas daarna de oude image starten. **Start je de oude image zonder undo, dan begint die leeg.** Andere
huishoudens dan oma's kent de oude versie niet. Beide richtingen zitten in een test.

## App en scherm

- **App**: hoeft niet te veranderen. Alles gaat al via de sleutel van de telefoon. Later handig: een knop
  "Scherm toevoegen" voor de eigenaar, en Google Agenda koppelen vanuit de app (nu kan dat alleen op de
  beheerpagina, dus alleen voor oma).
- **Scherm** (`wit.html`, `welkom.html`, `shared/dagwijzer.js`): hoeft niet te veranderen.

## Code

Alle code van de hub is Engels en opgedeeld in mappen:

```
hub/server.js              start: http-server, websockets, klokken
hub/src/config.js          omgevingsvariabelen
hub/src/households/        één huishouden, het register, de migratie
hub/src/features/          schermen, telefoons, koppelen, foto's, profiel, ritme, berichten, agenda, updates
hub/src/realtime/          /stroom, live meekijken, VNC
hub/src/routes/            per soort beller: scherm, app, beheer, familielink, inloggen
```

Tests: `hub/test/huishoudens.mjs` (60 checks, huishoudens gescheiden), `hub/test/migratie.mjs` (34 checks,
heen en terug, ook na een onderbreking), en de bestaande tests blijven groen.

## Open vragen voor Jelte

Deze vier stonden al in het plan van de sessie nuenzo.nl. Hieronder wat er nu gebouwd is; zeg welke anders moet.

1. **Je telefoon hoort al bij oma en je koppelt een nieuw scherm.** Gebouwd: er komt een nieuw huishouden en de
   telefoon gaat daarheen (de app bewaart één koppeling). Oma's huishouden houdt een oude, ongebruikte regel van die
   telefoon, die je kunt ontkoppelen. Wisselen tussen huishoudens in de app (het advies uit het plan) vraagt een
   app-update en is nog niet gebouwd.
2. **Een tweede scherm voor dezelfde persoon** alleen via de eigenaar (`/api/beheer/scherm/koppelen`). Gebouwd zo;
   de knop "Scherm toevoegen" in de app moet nog.
3. **Storingsmails** alleen voor oma; nieuwe huishoudens krijgen pushmeldingen. Gebouwd zo.
4. **Beheerpagina met wachtwoord** alleen voor oma; nieuwe huishoudens regelen alles in de app. Gebouwd zo.

Eén verschil met dat plan: het plan liet oma's bestanden in `/data` staan. Deze bouw zet ze over naar
`/data/households/1`, met kopie vooraf, een weg terug en een test. Reden: één vaste indeling voor elk
huishouden, en de code is nu Engels (ook de opgeslagen velden). Als je liever niets verplaatst, kan
huishouden 1 ook in `/data` blijven; zeg het dan.

## Uitrol

1. Jelte leest dit en zegt ja of nee.
2. Tests lokaal groen, plus een proef met een kopie van oma's echte data (de backup van vanavond).
3. Pas op Jelte's "deploy": verse backup van `/data` op server tempelaar, deploy van branch `nuenzo`,
   daarna `/api/beheer/status` controleren (fotolijst online, profiel, foto's, aantal telefoons).
4. Gaat er iets mis: eerst `migrate.js --undo`, dan de oude image (zie hierboven). Of de backup terugzetten.

## Risico's

- **Migratie op echte data.** Daarom eerst een proef op een kopie, backup vooraf, en een weg terug.
- **Oma's fotolijst moet blijven werken.** De vaste sleutels horen altijd bij huishouden 1, dus niets opnieuw koppelen.
- **Een telefoon in twee huishoudens** kan niet. Voor nu prima, later eventueel meerdere sessies in de app.
- **Review-code voor de App Store** (`REVIEW_CODE`, andere branch) moet straks een eigen demohuishouden
  krijgen, nooit oma's huishouden.
- **Geheugen**: elk huishouden zit in het geheugen. Bij 50 huishoudens met een paar honderd foto's is dat
  alleen de lijst, geen beelden; ruim binnen de 4 GB.
