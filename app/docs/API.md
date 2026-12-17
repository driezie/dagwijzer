# Dagwijzer-app en de hub: afspraken (API-contract)

Stand: 12 december 2026. Dit bestand is de enige bron voor wat de app van de hub verwacht.
De hub (`hub/server.js`) en de app (`app/`) worden apart gebouwd; wijzig dit contract alleen in overleg.

Alle bestaande routes en de sessiecookie van de beheerpagina blijven **ongewijzigd** werken.
Alles hieronder komt erbij.

## 1. Sleutel per telefoon

- Elke gekoppelde telefoon krijgt een eigen sleutel: `dwa_` + 32 willekeurige bytes (base64url).
- De hub bewaart **alleen de sha256** van de sleutel, in `staat.apparaten`:
  ```js
  { id, naam, platform, hash, gemaakt, laatst, door, push: null | 'ExponentPushToken[...]',
    meldingen: { antwoord: true, storing: true, batterij: true, foto: true, agenda: true } }
  ```
  `id` = 8 willekeurige bytes hex. `door` = hoe gekoppeld (`'koppelcode'` of `'google:<email>'`). `laatst` wordt
  bij elk verzoek bijgewerkt (hooguit eens per minuut wegschrijven).
- De app stuurt de sleutel mee als `Authorization: Bearer dwa_...`.
- Er staat **geen** sleutel in de app-bundle. De app bewaart zijn eigen sleutel in de beveiligde opslag van de telefoon.

### Waar de sleutel geldt
Een geldige app-sleutel geeft dezelfde toegang als de sessiecookie tot alle `/api/beheer/*`-routes, **behalve**:
- `GET /api/beheer/vnc` (VNC-wachtwoord) → 403;
- `POST /api/beheer/update/*` (nieuwe versies klaarzetten) → 403.

Ook de WebSocket `/live` (live meekijken) accepteert de sleutel in de header `Authorization: Bearer dwa_...`
tijdens de upgrade. (React Native stuurt headers mee met `new WebSocket(url, undefined, { headers })`.)

Een ongeldige of ingetrokken sleutel geeft `401 { fout: 'niet ingelogd' }`; de app gaat dan terug naar koppelen.

## 2. Koppelen met een koppelcode

### Code maken (ingelogd: cookie of app-sleutel)
`POST /api/beheer/koppelcode` body `{ naam?: string }` (naam = voor wie, max 40 tekens, mag leeg)
→ `200 { code: 'K7QM-3XPA', verloopt: <ms epoch> }`

- 8 tekens uit `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (geen 0/O/1/I/L), getoond als `XXXX-XXXX`.
- 10 minuten geldig, **eenmalig**. Maximaal 5 open codes tegelijk; de oudste vervalt. Een code die op de fotolijst
  staat (`POST /api/tablet/koppelcode`) is een half uur geldig: alleen wie in de kamer is ziet hem.
- Hub bewaart alleen de hash (in het geheugen mag, verloopt toch snel).
- Log: `Koppelcode gemaakt voor <naam>`.

### Code inwisselen (niet ingelogd)
`POST /api/app/koppel` body `{ code: string, naam: string, platform: 'ios' | 'android' | 'web' }`
- `code`: hoofdletterongevoelig, streepje en spaties worden genegeerd.
- `naam`: naam van de telefoon/persoon, max 40 tekens (de app vraagt "Hoe heet je?").
→ `200 { sleutel: 'dwa_...', apparaat: { id, naam }, voor, scherm? }`
  - `voor`: voor wie de schermen van dit gezin zijn (profielnaam, standaard `'Oma'`).
  - `scherm: { model }`: alleen als de code op een fotolijst stond (`POST /api/tablet/koppelcode`); `model` mag leeg zijn.
→ `401 { fout: 'Deze code klopt niet of is verlopen.' }` (na 1 s vertraging)
→ `429 { fout: 'Te veel pogingen. Probeer het over 10 minuten opnieuw.' }` (zelfde rem als `/login`: 5 per 10 min per IP)

Log: `Telefoon gekoppeld: <naam> (<platform>)`.

### Nieuw scherm instellen (de code staat op het scherm zelf)
Alleen als de hub `NIEUWE_SCHERMEN=aan` heeft; anders geeft aanmelden `403` en code en status `401` voor een scherm dat
nog niemand instelde. Een scherm zonder ingebouwde sleutel (kiosk-config `"aanmelden": true`) meldt zich zelf aan en toont een code met QR
(`welkom.html`). Diezelfde `POST /api/app/koppel` werkt dan ook met die code:
→ `200 { sleutel, apparaat: { id, naam, eigenaar: true }, nieuwScherm: true, scherm: { model } }`: deze telefoon heeft het scherm ingesteld
en is de **eigenaar**. De app vraagt daarna ook voor wie het scherm is (`POST /api/beheer/profiel { naam }`).
Het scherm blijft de welkomstpagina tonen tot de app na de laatste stap `POST /api/beheer/scherm/klaar` stuurt
(app-sleutel; geldt voor de schermen die deze telefoon heeft gekoppeld) → `{ ok, schermen }`.
→ `403 { fout: 'Dit scherm kan alleen de eigenaar toevoegen, vanuit de app.' }` als er al een eigenaar is.

Een tweede scherm voegt de eigenaar toe met `POST /api/beheer/scherm/koppelen { code }` (app-sleutel van de eigenaar;
anderen krijgen 403, een foute code 404). Zo'n scherm is meteen klaar.

Routes van het scherm zelf (CORS open, geen cookie):

| Wat | Route |
|---|---|
| Aanmelden, eigen sleutel krijgen (max 10 per uur) | `POST /api/tablet/aanmelden` `{ model? }` → `{ sleutel: 'dws_...' }` |
| Code met QR tonen, 30 minuten | `POST /api/tablet/aanmelden/code` (Bearer `dws_`) → `{ code, verloopt, link }` |
| Al ingesteld? | `GET /api/tablet/aanmelden/status` (Bearer `dws_`) → `{ gekoppeld, klaar?, naam?, platform?, voor? }` (`klaar: false`: de app is nog bezig; `naam`: de naam die de telefoon nu heeft, `null` zolang de app hem nog niet vroeg; `voor`: zodra de eigenaar zei voor wie het scherm is) |

Zodra het scherm is ingesteld, werkt zijn `dws_`-sleutel overal waar de sleutel van de fotolijst werkt. Een scherm dat
binnen een dag niemand instelt, vergeet de hub. `apparaten` en `/api/app/ik` hebben een veld `eigenaar`.

### In de buurt (zelfde wifi, zonder code)
Een scherm dat wacht, is te vinden door een telefoon op hetzelfde netwerk: een nieuw scherm op `welkom.html`, of een
fotolijst met het blad "Telefoon koppelen" open. "Zelfde netwerk" is hetzelfde publieke adres (thuis), of bij een lokaal
adres dezelfde /24 (IPv4) of /64 (IPv6). Het scherm moet altijd zelf op Ja tikken: een vreemde op hetzelfde publieke
adres (gedeelde wifi, CGNAT) kan zo niets koppelen. De lijst bevat geen namen. Code in `hub/src/features/nearby.js`.

Routes van de app (niet ingelogd; `platform` is `'ios' | 'android' | 'web'`):

| Wat | Route |
|---|---|
| Zoeken (max 120 per minuut per adres) | `POST /api/app/zoek` `{ platform }` → `{ schermen: [{ id, model, soort: 'nieuw' \| 'lijst', lokaal }] }` (`lokaal`: het adres van het scherm thuis, `null` bij een oudere lijst) |
| Vragen (max 10 per 10 minuten per adres) | `POST /api/app/verzoek` `{ platform, scherm, naam? }` → `{ verzoek, geheim, verloopt }`; 404 als het scherm niet meer wacht |
| Antwoord ophalen (elke seconde) | `POST /api/app/verzoek/status` `{ platform, verzoek, geheim }` → `{ status: 'wacht' \| 'nee' \| 'verlopen' }`, of bij Ja meteen gekoppeld: `{ status: 'gekoppeld', ...zelfde antwoord als /api/app/koppel }`; 404 `{ status: 'onbekend' }` |

Een verzoek leeft 90 seconden; een nieuwer verzoek voor hetzelfde scherm vervangt het oude. Het antwoord is eenmalig
op te halen. Bij `soort: 'nieuw'` wordt de telefoon eigenaar (`nieuwScherm: true`), bij `'lijst'` lid van het huishouden
van die fotolijst (`voor`, `scherm`), en telt de open code van de fotolijst als gebruikt.

Wat het scherm ziet: `GET /api/tablet/aanmelden/status` en `GET /api/tablet/koppelcode/status` geven ook
`{ telefoon, verzoek }`: `telefoon: true` als een telefoon de laatste 5 seconden zocht, `verzoek: { id, platform, naam } | null`.
Het scherm antwoordt met `POST /api/tablet/aanmelden/antwoord` (nieuw scherm) of `POST /api/tablet/koppel/antwoord`
(fotolijst) `{ verzoek, ja: boolean }`. Een scherm geldt als wachtend zolang het de laatste 15 seconden zijn status vroeg.

Controle op de wifi (vanaf app 1.0.2): het scherm geeft bij zijn status `?lokaal=192.168.1.20:8467` mee (het adres
van de kiosk thuis, `Buurt.java`; alleen privé-IPv4 met poort komt door) en krijgt `buurt` terug, het `id` van deze
wacht. De kiosk geeft dat id op `GET http://<lokaal>/nuenzo` → `{ id }`, alleen zolang het scherm wacht (anders 404).
De app vraagt dat op en toont een scherm met `lokaal` pas als het daar met hetzelfde `id` antwoordt. Op iOS vraagt
die eerste poging "Lokaal netwerk" (`NSLocalNetworkUsageDescription`); Android staat daarvoor gewoon http toe
(`plugins/lokaal-netwerk.js`). Een scherm zonder `lokaal` (oudere kiosk) telt op het publieke adres alleen.

## 3. Koppelen met Google

Hergebruikt de bestaande Google-inlog (zelfde redirect-URI `/auth/google/terug`, geen nieuwe Google-client).

1. De app maakt een willekeurige `verifier` (43 tekens base64url) en `uitdaging = base64url(sha256(verifier))`.
2. De app opent in de systeembrowser (expo-web-browser `openAuthSessionAsync`):
   `GET /auth/google?doel=app&terug=<redirect>&uitdaging=<uitdaging>`
   - `terug` moet beginnen met `dagwijzer://`. Alleen als `APP_DEV=aan` in de omgeving staat, mag ook `exp://`
     (Expo Go tijdens ontwikkelen). Anders `400`.
   - De hub bewaart `terug` en `uitdaging` bij de state (bijv. in de `dw_state`-cookie of in het geheugen, 10 min).
3. Na Google, als het e-mailadres in `TOEGESTANE_EMAILS` staat en geverifieerd is, stuurt de hub door naar
   `<terug>?code=<wisselcode>` (wisselcode: 24 willekeurige bytes base64url, 2 minuten geldig, eenmalig, hoort bij
   de uitdaging en het e-mailadres).
   Bij geen toegang: `<terug>?fout=geen-toegang`; bij een andere fout: `<terug>?fout=google`.
4. De app wisselt in: `POST /api/app/koppel` body `{ google: <wisselcode>, verifier, naam, platform }`
   → zelfde antwoord als bij de koppelcode. `door` wordt `google:<email>`. Als `naam` leeg is: het deel vóór de @.

`GET /api/inlog-opties` krijgt erbij: `app: true` (de hub kent de app-API).

## 3b. Google Agenda van het eigen huishouden koppelen (app-sleutel)

Elk huishouden koppelt zijn eigen Google-account; de gegevens staan alleen in de map van dat huishouden.

1. `POST /api/beheer/google/koppel` body `{ terug: <redirect> }` (zelfde regels als bij §3: `dagwijzer://…`,
   of `exp://…` met APP_DEV=aan) → `{ adres }`. 503 als Google niet is ingesteld op de hub.
2. De app opent `adres` met `WebBrowser.openAuthSessionAsync(adres, terug)`. Het adres werkt één keer en tien
   minuten; de sleutel van de telefoon staat er niet in.
3. Na Google: `<terug>?agenda=gekoppeld`, of `<terug>?fout=google`.
4. Daarna: `GET /api/beheer/google` → `{ mogelijk, gekoppeld, email?, agendas?, lijst?, schrijven? }`,
   `POST /api/beheer/google/agendas` `{ ids }` om agenda's te kiezen, `POST /api/beheer/google/ontkoppel`.
   `schrijven: false`: de koppeling mag alleen lezen (van voor de scope `calendar.events`); opnieuw koppelen geeft schrijfrecht.

## 4. Eigen telefoon

- `GET /api/app/ik` (app-sleutel) → `{ apparaat: { id, naam, platform, gemaakt, door, meldingen, push: boolean } }`
- `POST /api/app/uitloggen` (app-sleutel) → trekt de eigen sleutel in → `{ ok: true }`. Log: `Telefoon uitgelogd: <naam>`.

## 5. Telefoons beheren (cookie of app-sleutel)

- `GET /api/beheer/apparaten` → `{ apparaten: [{ id, naam, platform, gemaakt, laatst, door, push: boolean, ikzelf: boolean }] }`
  (`ikzelf` = de sleutel van dit verzoek; nooit hash of pushtoken teruggeven)
- `POST /api/beheer/apparaten/weg` body `{ id }` → `{ ok: true }` of `404`. Log: `Telefoon ontkoppeld: <naam>`.

De beheerpagina krijgt een kaart **Telefoons met de app**: lijst, knop "Ontkoppelen" per telefoon, en knop
"Koppelcode maken" die de code groot toont met hoe lang hij nog geldig is.

## 6. Pushmeldingen

- `POST /api/app/push` (app-sleutel) body `{ token: 'ExponentPushToken[...]' | null, meldingen?: { antwoord, storing, batterij, foto, agenda, slaap, bericht, meekijken } }`
- `POST /api/app/push/test` (app-sleutel) stuurt een testmelding naar deze telefoon en wacht kort op het afleverbewijs van Expo: `{ afgeleverd: true | false | null, reden }` (null = nog niet bekend). 409 zonder pushtoken, 429 binnen 20 s na de vorige. Elke pushmelding wordt na 15 s nagekeken; wat Apple of Google niet afleverde, komt met reden in het logboek.
  → `{ ok: true, meldingen }`. `token: null` = geen meldingen meer naar deze telefoon.
  Token moet passen op `/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/`.
- De hub stuurt via `POST https://exp.host/--/api/v2/push/send` (array van berichten, max 100 per verzoek).
  Optioneel `EXPO_ACCESS_TOKEN` in de omgeving → header `Authorization: Bearer`. Zonder werkt het ook.
- Antwoord van Expo met `details.error === 'DeviceNotRegistered'` → `push` van dat apparaat op `null`.
- Pushen gebeurt **naast** de bestaande e-mails; de mails veranderen niet. `STORINGSMAILS` geldt alleen voor mail.

| Soort | Wanneer | Titel | Tekst | `data.url` |
|---|---|---|---|---|
| `antwoord` | oma tikt op een antwoordknop (zelfde plek als de mail) | `Oma antwoordde` | `"<antwoord>" op: <bericht, ingekort tot 60>` | `/` |
| `storing` | tablet offline / weer online (zelfde plek als de storingsmail) | `Tablet offline` / `Tablet weer online` | zelfde inhoud als de mail, kort | `/` |
| `storing` | fotolijst offline: geen teken van leven (`staat.lijst.laatst`) langer dan `OFFLINE_MINUTEN`; en weer online. Nieuw, **alleen push** (geen mail) | `Fotolijst offline` / `Fotolijst weer online` | `Sinds <klok> geen contact.` | `/` |
| `batterij` | tablet ≤ 15% en laadt niet (zelfde plek als de mail) | `Batterij bijna leeg` | `De tablet staat op <n>% en laadt niet.` | `/` |
| `foto` | nieuwe foto via de familielink (`door === 'familie'`) | `Nieuwe foto` | `<van> stuurde een foto` of `Er is een foto ingestuurd` | `/fotos` |
| `foto` | nieuwe foto's uit de app of de beheerpagina: één melding per afzender, `FOTO_BUNDEL_SEC` (20) na de laatste foto; niet naar de telefoon die ze stuurde | `Nieuwe foto` / `Nieuwe foto's` | `<van> stuurde een foto` / `<van> stuurde <n> foto's` | `/fotos` |
| `bericht` | een telefoon of de beheerpagina zet een bericht op de schermen; niet naar de telefoon die het stuurde | `<van> stuurde een bericht` | de tekst, ingekort tot 140 | `/berichten` |
| `meekijken` | iemand begint live mee te kijken; per telefoon hoogstens eens per 10 minuten, niet naar de kijker zelf | `<naam> kijkt mee` / `Er wordt meegekeken` | `Op het scherm van de fotolijst` | `/logboek` |

Bericht naar Expo: `{ to, title, body, data: { url, soort }, sound: 'default', priority: 'high', channelId: 'standaard' }`.

## 7. Wat de app verder gebruikt (bestaat al, ongewijzigd)

| Doel | Route |
|---|---|
| Status van tablet en fotolijst, laatste bericht en antwoord, de 30 nieuwste logregels zonder bediening | `GET /api/beheer/status` |
| Het hele logboek (tot 5000 regels, nieuwste eerst), ook wat er op het scherm is aangetikt | `GET /api/beheer/logboek?aantal=300` geeft `{ log, totaal }` |
| Opdracht naar de tablet (`bericht`, `bericht-weg`, `thema`, `volume`, `helderheid`, `herladen`, `screenshot`, `geluid`, `onderhoud`) | `POST /api/beheer/opdracht` `{ type, waarde }` |
| Opdracht naar de fotolijst (`herladen`, `update`, `instellingen` met `waarde` `alles` of `wifi`: Android-instellingen 10 minuten open) | `POST /api/beheer/lijst/opdracht` `{ type, waarde? }` |
| Foto's: lijst, familielink, max | `GET /api/beheer/fotos` |
| Foto sturen (JPEG ≤ 1600 px als data-URL, `{ data, tekst, van }`) | `POST /api/beheer/fotos` |
| Foto bekijken | `GET /api/beheer/foto/<id>.jpg` |
| Foto weghalen | `POST /api/beheer/fotos/weg` `{ id }` |
| Nieuwe familielink | `POST /api/beheer/familielink/nieuw` |
| Dagritme lezen en bewaren | `GET` / `POST /api/beheer/ritme` |
| Agenda (verstopte afspraken met `verstopt: true`, elke afspraak met `id`) | `GET /api/beheer/agenda` |
| Verstopte afspraak weer op de schermen | `POST /api/beheer/agenda/terug` `{ id }` |
| Afspraak toevoegen in Google Agenda (`toevoegen.kan` in `GET /api/beheer/agenda`) | `POST /api/beheer/agenda/nieuw` `{ titel, datum, tijd?, eindTijd?, locatie?, beschrijving? }` (beschrijving hoogstens 400 tekens, met regels) → agenda + `{ id }` |
| Afspraak weghalen uit Google Agenda (alleen met `weghalen: true`; bij `herhaalt` alleen deze keer) | `POST /api/beheer/agenda/weg` `{ id }` → agenda |
| Screenshot van de tablet | `GET /api/beheer/screenshot` |
| Batterijgeschiedenis | `GET /api/beheer/batterij` |
| Live meekijken fotolijst | WebSocket `/live`: binaire berichten = JPEG-beelden; zelf sturen: JSON `{ soort: 'tik', x, y }`, `{ soort: 'veeg', x, y, x2, y2, ms }`, `{ soort: 'toets', code }` met x/y als fractie 0..1 |

## 7b. Eigen foto per verjaardag (`hub/src/features/birthdays.js`)

Verjaardagen komen uit de agenda: een titel met "verjaardag" of "jarig", of een naam met een leeftijd of geboortejaar
tussen haakjes ("Sanne (73)", "Sam (2013)"), net zoals het scherm ze leest. Eén foto per persoon. De foto hoort bij de
naam (`sleutel`: de naam in kleine letters met enkele spaties), dus hij komt elk jaar terug tot iemand hem vervangt.

| Doel | Route |
|---|---|
| Lijst: verjaardagen uit de agenda vanaf vandaag (één per persoon), daarna iedereen met een foto zonder datum | `GET /api/beheer/verjaardagen` → `{ verjaardagen: [{ sleutel, naam, datum, leeftijd, foto: { id, tijd, door } \| null }], dagen, max }` |
| Foto kiezen of vervangen (JPEG ≤ 1600 px als data-URL) | `POST /api/beheer/verjaardagen/foto` `{ naam, data }` → lijst |
| Foto weghalen | `POST /api/beheer/verjaardagen/weg` `{ sleutel }` → lijst |
| Foto bekijken | `GET /api/beheer/verjaardag/<id>.jpg` |
| Voor de schermen: wie een foto heeft | `GET /api/tablet/verjaardagen` → `{ fotos: [{ sleutel, naam, id }] }` en `GET /api/tablet/verjaardag/<id>.jpg` |

Een wijziging geeft op de stroom `{ type: 'gewijzigd', deel: 'verjaardagen' }`. Test: `node hub/test/verjaardagen.mjs`.

## 8. Testen

`hub/test/app-api.mjs` start de hub lokaal met testwaarden in een tijdelijke `DATA_MAP` en controleert:
koppelcode maken met cookie, inwisselen, verkeerde code (401), dubbel inwisselen (401), sleutel op `/api/beheer/status`,
sleutel geweigerd op `/api/beheer/vnc`, `/api/app/ik`, apparaten-lijst zonder hash, ontkoppelen (daarna 401),
pushtoken bewaren en weigeren bij een ongeldig token, WebSocket `/live` met sleutel (verbinding open) en zonder (dicht).
Draaien: `node hub/test/app-api.mjs`.
