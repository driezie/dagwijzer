# Dagwijzer-hub

Kleine server (Node, draait op Coolify) tussen het scherm bij oma en jou (in de code heet het nog "tablet", zoals `/api/tablet/*`):

- **Hartslag**: het scherm meldt zich elke 30 seconden (wat er nu is, versie, thema). Het scherm hangt altijd aan de stroom; batterijvelden in de hartslag worden nergens meer getoond.
- **E-mail** (via Resend) als het scherm `OFFLINE_MINUTEN` stil blijft en als het weer online komt.
- **Google Agenda** via de geheime iCal-link: herhalingen, verzette en geschrapte afspraken en hele dagen, in Nederlandse tijd. Wordt elke 5 minuten ververst.
- **Beheerpagina** (wachtwoord): status, screenshot, pagina herladen, bericht sturen, thema en helderheid, onderhoud, updates, logboek.
- **Scherm live overnemen**: het scherm (droidVNC-NG) verbindt zelf naar buiten met poort `VNC_POORT`. Jouw browser (noVNC) verbindt via `/vnc`. Bij oma hoeft niets in de router.
- **Updates zonder USB**: `kiosk/publiceer.py` zet een nieuwe `www.zip` of `kiosk.apk` klaar, en het scherm haalt die op.
- **Fotolijst**: met `LIJST_TOKEN` haalt de Frameo-lijst zijn eigen updates op (kanaal `lijst`, map `updates/lijst`). Die sleutel mag verder niets: geen opdrachten, berichten of antwoorden van oma.

- **App voor familie** (iOS en Android, contract in `app/docs/API.md`): elke telefoon krijgt een eigen sleutel (`dwa_...`), de hub bewaart alleen de sha256 ervan. Koppelen met een koppelcode (beheerpagina, kaart "Telefoons met de app", 10 minuten, eenmalig) of met Google (`/auth/google?doel=app`, PKCE). De sleutel mag alles onder `/api/beheer/*` behalve het VNC-wachtwoord en updates klaarzetten, en live meekijken via `/live`. Elke telefoon is op de beheerpagina te ontkoppelen.
- **Profiel van oma**: naam en foto voor de fotolijst, aan te passen in de app of op de beheerpagina (`/api/beheer/profiel`, foto in `/data/profiel.img`). De fotolijst haalt het op via `/api/tablet/profiel` en valt zonder profiel of zonder hub terug op "Oma" en `img/profiel/oma.jpg`.
- **Direct bijwerken**: het scherm en de fotolijst wachten op `GET /api/tablet/wacht?sinds=<versie>` (hoogstens 25 seconden per verzoek). Elke wijziging (bericht, foto's, profiel, ritme, agenda, opdrachten) maakt ze meteen wakker, dus iets uit de app of de beheerpagina staat binnen een seconde op beide schermen. Het bericht zelf halen ze op via `GET /api/tablet/bericht`. De oude intervallen blijven als vangnet.
- **Pushmeldingen** via Expo, naast de mails: antwoord van oma, scherm offline en weer online, nieuwe foto via de familielink, en (alleen push) fotolijst offline en weer online. Per telefoon aan en uit te zetten in de app.

## Instellingen (omgevingsvariabelen in Coolify)

Zie `.env.voorbeeld`. Verplicht: `TABLET_TOKEN` (zelfde als in de kiosk-app) en `BEHEER_WACHTWOORD`.
Voor de agenda: `AGENDA_ICAL_URL`. Voor e-mail: `RESEND_API_KEY` en `MELDING_AAN`. Met `STORINGSMAILS=uit` komen er geen mails meer over offline en weer online; een antwoord van oma wordt nog wel gemaild.

Voor de app: optioneel `EXPO_ACCESS_TOKEN` (pushmeldingen werken ook zonder). `APP_DEV=aan` staat Google-koppelen vanuit Expo Go toe (terugadres `exp://`); laat dit live uit.

Gegevens staan in `/data` (volume): toestand (ook de gekoppelde telefoons), screenshot en updates.

## Poorten

- `3000`: http (via Coolify/Traefik als https op je domein)
- `5500`: tcp, VNC-doorgeefluik (in Coolify als poort doorzetten, bv. `5500:5500`)

## Lokaal testen

```bash
cd hub && npm install
TABLET_TOKEN=test-token-1234567890 BEHEER_WACHTWOORD=testwachtwoord node server.js
```

Test van de app-API (start zelf een hub met testwaarden in een tijdelijke map, en een nep-Expo voor push):

```bash
node hub/test/app-api.mjs
```
