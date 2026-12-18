# Dagwijzer-hub

Kleine server (Node, draait op Coolify) tussen het scherm bij oma en jou (in de code heet het nog "tablet", zoals `/api/tablet/*`):

- **Hartslag**: het scherm meldt zich elke 30 seconden (wat er nu is, versie, thema). Het scherm hangt altijd aan de stroom; batterijvelden in de hartslag worden nergens meer getoond.
- **E-mail** (via Resend) als het scherm `OFFLINE_MINUTEN` stil blijft en als het weer online komt.
- **Google Agenda** via de geheime iCal-link: herhalingen, verzette en geschrapte afspraken en hele dagen, in Nederlandse tijd. Wordt elke 5 minuten ververst (Google ververst die link zelf ook traag).
- **Google Agenda gekoppeld via Google-inlog**: Google seint de hub bij elke wijziging (`POST /google/agenda-melding`, kanaal per agenda, een week geldig en elke dag nagekeken), dus een nieuwe afspraak staat binnen een paar seconden op het scherm. Daarnaast vraagt de hub elke minuut zelf. Werkt alleen met een https-adres in `PUBLIEKE_URL`.
- **Beheerpagina** (wachtwoord): status, screenshot, pagina herladen, bericht sturen, thema en helderheid, onderhoud, updates, logboek.
- **Scherm live overnemen**: het scherm (droidVNC-NG) verbindt zelf naar buiten met poort `VNC_POORT`. Jouw browser (noVNC) verbindt via `/vnc`. Bij oma hoeft niets in de router.
- **Updates zonder USB**: `kiosk/publiceer.py` zet een nieuwe `www.zip` of `kiosk.apk` klaar, en het scherm haalt die op.
- **Fotolijst**: met `LIJST_TOKEN` haalt de Frameo-lijst zijn eigen updates op (kanaal `lijst`, map `updates/lijst`). Die sleutel mag verder niets: geen opdrachten, berichten of antwoorden van oma.
- **Testlijst**: met `LIJST_TEST_TOKEN` (optioneel) toont een tweede lijst dezelfde foto's, agenda, profiel en berichten als de fotolijst, maar verandert niets: geen status, geen opdrachten (die blijven voor oma's lijst), geen foto's weghalen, niet koppelen of live meekijken, en de pagina-updates van de fotolijst. Zijn app komt uit een eigen kanaal `testlijst` (map `updates/testlijst`), want de kiosk-app van de fotolijst bevat oma's sleutel.

- **App voor familie** (iOS en Android, contract in `app/docs/API.md`): elke telefoon krijgt een eigen sleutel (`dwa_...`), de hub bewaart alleen de sha256 ervan. Koppelen met een koppelcode (beheerpagina, kaart "Telefoons met de app", 10 minuten, eenmalig) of met Google (`/auth/google?doel=app`, PKCE). De sleutel mag alles onder `/api/beheer/*` behalve het VNC-wachtwoord en updates klaarzetten, en live meekijken via `/live`. Elke telefoon is op de beheerpagina te ontkoppelen. Meldingsoorten: `antwoord`, `gelezen` (oma heeft je bericht gelezen; één keer per bericht, niet als ze al antwoordde), `storing`, `batterij`, `foto`, `agenda`, `slaap`, `bericht` (een andere telefoon stuurt een bericht), `meekijken` (een andere telefoon kijkt live mee); een soort die bij een oudere telefoon ontbreekt, staat aan. Na het koppelen geeft de app zijn naam door met `POST /api/app/naam` `{ naam }` (max. 40 tekens, leeg geeft 400).
- **Koppelen vanaf de fotolijst**: de fotolijst vraagt met zijn eigen sleutel `POST /api/tablet/koppelcode` en krijgt `{ code, verloopt, link }` (een half uur geldig; een code uit de app 10 minuten); hij toont de code en de stippencirkel (`shared/koppelbeeld.js`), oudere lijsten een QR-code naar `link` (`/k/<CODE>`). Die openbare pagina (noindex) opent de app met `dagwijzer://koppelen?koppel=<CODE>&hub=<adres>` en toont de code om over te typen; hij zegt nooit of een code geldig is. Met de optionele env `APP_DOWNLOAD_URL` (alleen https, bijvoorbeeld een TestFlight-uitnodiging) toont die pagina ook de knop "Installeer de app eerst"; zonder vraagt hij om een uitnodiging van de familie. Met `GET /api/tablet/koppelcode/status?code=<CODE>` ziet de fotolijst `{ gebruikt, naam, platform, verlopen }` en kan hij "Gekoppeld met Sanne" tonen; `naam` is de naam die de telefoon nu heeft (`null` zolang de app hem nog niet vroeg). Zelfde rem als op de beheerpagina: 20 codes per uur.
- **Koppelen in de buurt** (`src/features/nearby.js`, contract in `app/docs/API.md`, "In de buurt"): een telefoon op hetzelfde netwerk vindt een scherm dat wacht (`POST /api/app/zoek`), vraagt (`/api/app/verzoek`) en haalt het antwoord op (`/api/app/verzoek/status`); het scherm toont de vraag en tikt Ja of Nee (`/api/tablet/aanmelden/antwoord` of `/api/tablet/koppel/antwoord`). Alles in het geheugen, niets op schijf. Het netwerk komt uit `clientIp` (laatste X-Forwarded-For): controleer achter de proxy van de server dat dit het adres van de telefoon is.
- **Profiel van oma**: naam en foto voor de fotolijst, aan te passen in de app of op de beheerpagina (`/api/beheer/profiel`, foto in `/data/profiel.img`). De fotolijst haalt het op via `/api/tablet/profiel` en valt zonder profiel of zonder hub terug op "Oma" en `img/profiel/oma.jpg`.
- **Direct bijwerken**: het scherm en de fotolijst houden een WebSocket open op `/stroom` (zie hieronder) en krijgen elke wijziging binnen een seconde. Lukt de WebSocket niet, dan wachten ze op `GET /api/tablet/wacht?sinds=<versie>` (hoogstens 25 seconden per verzoek), en daarnaast blijven de oude intervallen als vangnet. Dat is alleen een seintje: wat er veranderd is, komt zoals altijd als opdracht met de hartslag (bericht, foto's, ritme, profiel) of via `/api/tablet/agenda`. Met elke hartslag melden ze `berichtOntvangen` (id van het bericht dat ze hebben) en `berichtGelezen`.
- **Foto's weghalen**: op de familiepagina (`/stuur#<sleutel>`) staan onder het formulier alle foto's van de fotolijst, elk met Weghalen (twee keer tikken). Op de fotolijst zelf: houd een foto in de diavoorstelling 2 seconden vast en kies Weghalen. API: `GET /api/familie/fotos`, `GET /api/familie/foto/<id>.jpg`, `POST /api/familie/fotos/weg` en `POST /api/tablet/foto/weg` (`{id}`).
- **Afspraken verstoppen**: houd op de fotolijst een afspraak van vandaag 2 seconden vast en kies Verstoppen. Dat is alleen wat je ziet: de afspraak blijft in de agenda, maar de hub laat hem weg voor de tablet en de fotolijst. Telefoons krijgen een melding (soort `agenda`) en zien hem in de app bij Afspraken onder Verstopt, met Terugzetten. Elke afspraak heeft een vaste `id` (hash van agenda, afspraak en begin). Verstopte afspraken van voor gisteren ruimt de hub zelf op. API: `POST /api/tablet/agenda/verstop` (`{id}`, fotolijst of tablet; de testlijst mag het niet) en `POST /api/beheer/agenda/terug` (`{id}`). `GET /api/beheer/agenda` geeft alle afspraken, verstopte met `verstopt: true`. Test: `node test/agenda-verstoppen.mjs`.
- **Pushmeldingen** via Expo, naast de mails: antwoord van oma, scherm offline en weer online, nieuwe foto via de familielink, en (alleen push) fotolijst offline en weer online. Per telefoon aan en uit te zetten in de app.

## Instellingen (omgevingsvariabelen in Coolify)

Zie `.env.voorbeeld`. Verplicht: `TABLET_TOKEN` (zelfde als in de kiosk-app) en `BEHEER_WACHTWOORD`.
Voor de agenda: `AGENDA_ICAL_URL`. Voor e-mail: `RESEND_API_KEY` en `MELDING_AAN`. Met `STORINGSMAILS=uit` komen er geen mails meer over offline en weer online; een antwoord van oma wordt nog wel gemaild.

Voor de app: optioneel `EXPO_ACCESS_TOKEN` (pushmeldingen werken ook zonder). `APP_DEV=aan` staat Google-koppelen vanuit Expo Go toe (terugadres `exp://`); laat dit live uit.

Gegevens staan in `/data` (volume), per huishouden een eigen map: `households/<id>/` met `state.json`, foto's,
profielfoto, Google-koppeling en screenshot. Oma's huishouden is `households/1`. `households.json` is de lijst met
huishoudens en schermen die nog niemand instelde; `updates/` is voor alle schermen samen. Zie `HUISHOUDENS.md`.
`MAX_HOUSEHOLDS` (standaard 50) is het hoogste aantal huishoudens.

## Code

Alle code is Engels; teksten voor gebruikers zijn Nederlands. Adressen, JSON-velden en omgevingsvariabelen
die schermen, app en Coolify al gebruiken bleven zoals ze waren.

- `server.js`: start, http-server, websockets, klokken
- `src/config.js`, `src/http.js`, `src/limits.js`, `src/auth.js`: instellingen, hulpjes, remmen, wie belt er
- `src/households/`: `household.js` (één huishouden), `registry.js` (alle huishoudens, sleutel naar huishouden), `migrate.js`
- `src/features/`: schermen, telefoons, koppelen, foto's, profiel, ritme, berichten, agenda, updates
- `src/realtime/`: `/stroom`, live meekijken, VNC
- `src/routes/`: per soort beller: `screen.js` (`/api/tablet`), `app.js`, `admin.js` (`/api/beheer`), `family.js`, `auth.js`

## Poorten

- `3000`: http (via Coolify/Traefik als https op je domein)
- `5500`: tcp, VNC-doorgeefluik voor de oude tablet. Staat standaard uit. Alleen met `VNC_DOORGEEFLUIK=aan` luistert de hub hier, en dan moet de poort in Coolify doorgezet worden (bv. `5500:5500`). Deze poort staat open voor heel internet en controleert alleen `VNC_ID`, dus laat hem uit als de tablet niet gebruikt wordt.

## Lokaal testen

```bash
cd hub && npm install
TABLET_TOKEN=test-token-1234567890 BEHEER_WACHTWOORD=testwachtwoord node server.js
```

Test van de app-API (start zelf een hub met testwaarden in een tijdelijke map, en een nep-Expo voor push):

```bash
node hub/test/app-api.mjs
node hub/test/huishoudens.mjs      # huishoudens kunnen niets van elkaar zien of veranderen
node hub/test/migratie.mjs         # oma's oude gegevens naar huishouden 1, en terug
node hub/test/scherm-aanmelden.mjs
node hub/test/agenda-verstoppen.mjs
```

## Lokale hub in Docker (nieuwe schermen instellen)

Een hub die alleen op deze pc draait, met eigen lege gegevens: oma's hub komt er niet aan te pas. Een scherm en een
telefoon op dezelfde wifi bereiken hem op `http://<pc>:5280`.

```powershell
cd hub
node maak-lokaal-env.mjs                                  # eenmalig: hub/.env.lokaal met eigen sleutels (niet in git)
docker compose -f docker-compose.lokaal.yml up -d --build
```

De app ertegen, naast de gewone Expo-server (de app bewaart voor deze hub een eigen koppeling, de echte blijft staan):

```powershell
cd app
$env:EXPO_PUBLIC_HUB_URL = "http://192.168.0.172:5280"; npx expo start --go --lan --port 8082
```

Het scherm zelf: `kiosk/config.nieuw.json`, zie kiosk/README.md. Test: `node hub/test/scherm-aanmelden.mjs`.

Nieuwe schermen kunnen zich alleen aanmelden met `NIEUWE_SCHERMEN=aan` (de lokale hub en oma's hub zetten dat aan).
Zonder die instelling weigert de hub nieuwe schermen en geeft hij een scherm dat nog niemand instelde geen code.
Elk nieuw scherm dat een telefoon instelt, begint een eigen huishouden; die telefoon is daar de eigenaar.
Een scherm erbij in een bestaand huishouden koppelt alleen de eigenaar (`POST /api/beheer/scherm/koppelen`).

## Live stroom: `/stroom` (WebSocket)

Eén WebSocket voor het scherm, de fotolijst en de app: `wss://dagwijzer.driezie.studio/stroom`.

**Aanmelden.** Stuur direct na het openen `{"type":"hallo","sleutel":"<sleutel>"}`, binnen 5 seconden. De app mag in plaats daarvan
`Authorization: Bearer dwa_...` meesturen bij het openen (React Native: `new WebSocket(url, undefined, { headers })`). De sleutel bepaalt
de rol: `TABLET_TOKEN` is het scherm, `LIJST_TOKEN` de fotolijst, een app-sleutel `dwa_...` een telefoon. Een onbekende sleutel wordt
na 1 seconde gesloten met code 4001; een telefoon die ontkoppeld wordt of uitlogt ook. Na `hallo` stuurt alleen de hub nog berichten.

**Ping.** Elke 25 seconden een WebSocket-ping en `{"type":"ping"}` (Traefik sluit stille verbindingen). Wie een ping mist, wordt gesloten.
Hoor je 70 seconden niets, verbind dan opnieuw, met een oplopende pauze (2 seconden tot 5 minuten).

**Naar het scherm en de fotolijst**: bij het aanmelden en bij elke wijziging
`{"type":"wijziging","versie":1797120867322,"delen":{"bericht":1797120867322,"fotos":0,"profiel":0,"ritme":0,"agenda":0,"thema":0,"opdrachten":1797120867322}}`
(hetzelfde als `/api/tablet/wacht`). Een deel met een hogere versie dan je kende is veranderd; haal dat deel op.

**Naar de app**
- Bij het aanmelden: `{"type":"hallo","versie":...,"status":{...zoals status...},"bericht":{...zoals bericht, of null}}`
- `{"type":"status","scherm":{"online":true,"verbonden":true,"laatst":1797120867000,"nu":"Koffie","pagina":"dagritme.html","thema":"licht"},"fotolijst":{"online":true,"verbonden":false,"laatst":1797120860000,"nu":"vrije tijd"}}`
  bij elke verandering van online, verbonden of wat er op het scherm staat (`nu` is het huidige moment, of `nacht` / `vrije tijd`).
  `verbonden` is de live verbinding nu; `online` is verbonden of een hartslag binnen de offline-grens (scherm `OFFLINE_MINUTEN`, fotolijst 3 minuten).
- `{"type":"bericht","bericht":{"id":"1797120867322","van":"Sanne","tekst":"...","tijd":1797120867322,"opties":["Ja","Nee"],"afgeleverd":{"scherm":1797120867333,"fotolijst":1797120867332},"gelezen":{"tijd":1797120885268,"door":"scherm"},"antwoord":{"tekst":"Ja","tijd":1797120885268,"door":"scherm"}}}`
  bij een nieuw of weggehaald bericht (`bericht: null`), en zodra een scherm het heeft (`afgeleverd`), oma het gelezen heeft of antwoordt.
  `afgeleverd` betekent dat de pagina op dat scherm het bericht binnen heeft; 's nachts staat het er pas 's ochtends op.
- `{"type":"gewijzigd","deel":"fotos","versie":...}` met `deel` = `fotos`, `profiel`, `ritme`, `agenda` of `thema`: haal het opnieuw op.
- `{"type":"logboek"}`: het logboek is langer geworden (hoogstens eens per seconde): haal status of logboek opnieuw op.
- `{"type":"ping"}`: niets mee doen.
