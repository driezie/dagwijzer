# Dagwijzer-app: keuzes en plan

## Keuzes van Jelte (12 december 2026)

| Onderwerp | Keuze |
|---|---|
| Doelgroep | **Eigen familie, productklaar**: v1 werkt met de ene hub (dagwijzer.driezie.studio), maar het hub-adres is instelbaar en elke telefoon heeft een eigen sleutel, zodat meer huishoudens later kan |
| Naam | **Dagwijzer** |
| Ontwerp | Stijl van de beheerpagina: warme lichte achtergrond `#F4F1EA`, witte kaarten, inkt `#1E1B16`, accent donkerblauw `#124F8C`, systeemletter. Opbouw en regels zoals Pootpad: 4px-raster, knoppen minimaal 44px, Dynamic Type, lichte modus |
| Inloggen | **Koppelcode + Google**. Koppelcode (8 tekens, 10 min, eenmalig) maak je op de beheerpagina of in de app. Google voor wie in `TOEGESTANE_EMAILS` staat. Geen sleutels in de app-bundle; elke telefoon is op de beheerpagina in te trekken |
| Pushmeldingen v1 | Oma antwoordt, scherm offline en weer online (tablet en fotolijst), batterij bijna leeg, nieuwe foto via de familielink. Per telefoon aan en uit te zetten |
| Functies v1 | Status en bericht sturen; foto's uit de fotorol of camera; dagritme bewerken; live meekijken met de fotolijst |
| Extra's v1 | Kleurthema, logboek, agenda bekijken, onderhoud (herladen, volume, helderheid, screenshot) |
| Werkwijze | Hub-uitbreiding in een **aparte sessie** (alleen `hub/`), de app in deze sessie (alleen `app/`). Contract: `app/docs/API.md` |

## Stack (zoals Pootpad)

- Expo SDK 58, Expo Router (`src/app`), TypeScript, React Compiler, typed routes.
- Beveiligde opslag (`expo-secure-store`) voor de sleutel van de telefoon.
- `expo-image-picker` + `expo-image-manipulator` voor foto's (verkleinen naar 1600 px JPEG, zoals de beheerpagina).
- `expo-notifications` voor push (werkt alleen in een dev-build of store-build, niet in Expo Go op Android).
- `expo-web-browser` + `expo-crypto` voor Google-koppelen met PKCE.
- EAS: profielen `development`, `preview`, `production` zoals Pootpad; bundle-id `studio.driezie.dagwijzer`.

## Schermen

| Tab / scherm | Inhoud |
|---|---|
| Koppelen | Welkom, code invullen (`XXXX-XXXX`), naam, of Inloggen met Google; ander hub-adres onder "Meer opties" |
| **Vandaag** | Status tablet en fotolijst (online, batterij, versie), laatste bericht met antwoord van oma, knop Bericht sturen, knop Live meekijken |
| **Foto's** | Raster van de diavoorstelling, Foto's toevoegen (fotorol of camera), weghalen, familielink delen of vernieuwen |
| **Dagritme** | Lijst momenten, bewerken in een blad (tijd, duur, naam, icoon, hint, dagen), dagdelen, terug naar standaard |
| **Meer** | Kleurthema, Agenda, Logboek, Onderhoud, Telefoons (koppelcode maken, ontkoppelen), Meldingen, Uitloggen |
| Live meekijken | Volledig scherm, JPEG-beelden, tikken en vegen, knoppen Terug, Omhoog en Omlaag |
| Bericht | Blad: van, tekst, antwoordknoppen, laten staan tot |

## Releasewerkwijze (zoals Pootpad, nog niet uitgevoerd)

1. Lokaal: `npx expo start` en testen in Expo Go of een dev-build (`eas build --profile development`).
2. Pas na Jelte's akkoord: EAS-project aanmaken (`eas init`), store-build met `scripts/build-ios.ps1`
   (TestFlight) en een Android-build. OTA-updates met EAS Update, `runtimeVersion` = app-versie.
3. Hub-uitbreiding gaat live met een push naar `main` (Coolify), ook pas na akkoord.
