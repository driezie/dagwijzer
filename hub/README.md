# Dagwijzer-hub

Kleine server (Node, draait op Coolify) tussen de tablet en jou:

- **Hartslag**: de tablet meldt zich elke 30 seconden (batterij, laden, wat er nu is, versie, thema).
- **E-mail** (via Resend) als de tablet `OFFLINE_MINUTEN` stil blijft, als hij weer online komt, en als de batterij bijna leeg is en niet laadt.
- **Google Agenda** via de geheime iCal-link: herhalingen, verzette en geschrapte afspraken en hele dagen, in Nederlandse tijd. Wordt elke 5 minuten ververst.
- **Beheerpagina** (wachtwoord): status, screenshot, pagina herladen, bericht sturen, thema en helderheid, onderhoud, updates, logboek.
- **Scherm live overnemen**: de tablet (droidVNC-NG) verbindt zelf naar buiten met poort `VNC_POORT`. Jouw browser (noVNC) verbindt via `/vnc`. Bij oma hoeft niets in de router.
- **Updates zonder USB**: `kiosk/publiceer.py` zet een nieuwe `www.zip` of `kiosk.apk` klaar, en de tablet haalt die op.
- **Fotolijst**: met `LIJST_TOKEN` haalt de Frameo-lijst zijn eigen updates op (kanaal `lijst`, map `updates/lijst`). Die sleutel mag verder niets: geen opdrachten, berichten of antwoorden van oma.

## Instellingen (omgevingsvariabelen in Coolify)

Zie `.env.voorbeeld`. Verplicht: `TABLET_TOKEN` (zelfde als in de kiosk-app) en `BEHEER_WACHTWOORD`.
Voor de agenda: `AGENDA_ICAL_URL`. Voor e-mail: `RESEND_API_KEY` en `MELDING_AAN`. Met `STORINGSMAILS=uit` komen er geen mails meer over offline, weer online en batterij; een antwoord van oma wordt nog wel gemaild.

Gegevens staan in `/data` (volume): toestand, screenshot en updates.

## Poorten

- `3000`: http (via Coolify/Traefik als https op je domein)
- `5500`: tcp, VNC-doorgeefluik (in Coolify als poort doorzetten, bv. `5500:5500`)

## Lokaal testen

```bash
cd hub && npm install
TABLET_TOKEN=test-token-1234567890 BEHEER_WACHTWOORD=testwachtwoord node server.js
```
