# Dagwijzer-app (iOS en Android)

Voor familie en mantelzorgers: op afstand het scherm van oma beheren (het scherm en de fotolijst).
Keuzes en plan: `docs/KEUZES.md`. Afspraken met de hub: `docs/API.md`.

Expo SDK 58, Expo Router (`src/app`), opgezet zoals Pootpad. Geen sleutels in de app: elke telefoon koppelt
met een koppelcode of Google en krijgt dan een eigen sleutel van de hub, bewaard in de beveiligde opslag.

## Schermen

- **Koppelen**: naam en koppelcode, of inloggen met Google. Ander serveradres onder "Ander adres".
- **Vandaag**: scherm en fotolijst (online, wat er op staat), bericht en antwoord van oma, live meekijken.
- **Foto's**: diavoorstelling, foto's kiezen of maken (verkleind tot 1600 px), weghalen, familielink delen of vernieuwen.
- **Dagritme**: momenten bewerken in een blad, ochtend en nacht, terug naar standaard.
- **Instellingen**: oma (naam en foto), kleuren, afspraken, verjaardagen (een eigen foto per verjaardag), meldingen, familie toevoegen (koppelcode maken, ontkoppelen), over Dagwijzer (versie, fotolijst bijwerken), uitloggen. Hulp bij een fotolijst die uit staat opent vanaf de statuskaart op Vandaag.
- **Live meekijken**: beeld van de fotolijst, tikken en vegen, knoppen Omhoog, Omlaag, Terug, Scherm aan, Zachter en Harder.

## Lokaal testen

De app heeft de hub mét app-API nodig (branch `claude/hub-app-api-229c95`, nog niet live).

1. Lokale hub met testwaarden (poort 5262, CORS-proxy voor de webversie op 5264):
   ```powershell
   node app\scripts\dev-hub.mjs <pad naar de hub-map van die branch>
   ```
2. App starten. Telefoon op hetzelfde wifi, in Expo Go:
   ```powershell
   cd app; $env:EXPO_PUBLIC_HUB_URL = "http://<ip-van-de-pc>:5262"; npx expo start
   ```
   Snel kijken op de pc (zonder camera, klok of meldingen): `.claude/launch.json` → `dagwijzer-app-web`.
3. Koppelcode maken: log in op http://localhost:5262 (testwachtwoord staat in `scripts/dev-hub.mjs`)
   en kies **Telefoons met de app → Koppelcode maken**.

Controles: `npm run typecheck`, `npx expo lint`, en de rooktest van alle app-aanroepen tegen een lokale hub:
`node app/scripts/rooktest-hub.mjs <hub-map> img/profiel/oma.jpg` (27 controles).

## Wat niet in Expo Go werkt

- **Pushmeldingen**: alleen in een eigen build (dev-build of store). Daarvoor is eerst een EAS-project nodig
  (`npx eas-cli init`, zet `extra.eas.projectId` in `app.json`).
- **Inloggen met Google in Expo Go**: alleen als de hub `APP_DEV=aan` heeft (dan mag terugkeren naar `exp://`).
  In een build gaat het via `dagwijzer://` en is dat niet nodig.

## Uitbrengen (nog niet gedaan, pas na akkoord van Jelte)

1. Hub-branch mergen en naar main (Coolify rolt de hub uit).
2. `npx eas-cli init`, dan `eas build --profile development` voor een dev-build met meldingen.
3. Store: `eas build --platform ios --profile production --auto-submit` (TestFlight) en de Android-build,
   zoals `scripts/build-ios.ps1` bij Pootpad. Daarna OTA-updates met EAS Update.
