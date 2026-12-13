# nu en zo in de App Store: checklist voor Jelte

Stand: 13 december 2026. App Store Connect, app-id 6846595562, bundel `studio.driezie.dagwijzer`.
Alle teksten staan in [teksten.md](teksten.md), de screenshots in [screenshots/iphone-6.9](screenshots/iphone-6.9).

## Al klaar in App Store Connect

- **Business**: Free en Paid Apps Agreement actief (tot 4 juli 2027), bankrekening actief, belastingformulieren
  (W-8BEN en de rest) actief, Digital Services Act actief op accountniveau. Hier hoeft niets meer.
- **App-informatie**: Nederlands als hoofdtaal, naam `nu en zo familie`, subtitel `Rust en houvast bij dementie`,
  categorie Lifestyle, inhoudsrechten "geen inhoud van derden".
- **Leeftijd**: vragenlijst ingevuld, uitkomst 9+ (door het onderwerp gezondheid en welzijn).
- **Versiepagina 1.0** (Nederlands): promotietekst, beschrijving, zoekwoorden, support-URL
  `https://nuenzo.nl/support`, marketing-URL `https://nuenzo.nl`, copyright `2026 Driezie Studio`.
- **App Privacy**: privacy-URL `https://nuenzo.nl/privacy`; vijf gegevenssoorten (naam, berichten, foto's,
  overige inhoud, apparaat-ID), alle voor app-functionaliteit, gekoppeld aan de gebruiker, geen tracking.
- **Prijs**: gratis, in alle 175 landen.
- **Exportnaleving**: `usesNonExemptEncryption: false` zit al in `app/app.json`, dus geen vraag per build.

## Wat jij nog moet doen of kiezen

1. **App-naam**. "nu en zo" is al vastgelegd door een andere ontwikkelaar (niet in jouw account). Ik heb
   `nu en zo familie` opgeslagen, zodat er in elk geval een naam vastligt. Een andere keuze kan, tot je de app instuurt.
   Heb je merkrechten op "nu en zo", dan kun je de naam via "submit a claim" bij die foutmelding opeisen.
2. **Landen** (Prijs en beschikbaarheid, Set Up Availability). Mijn advies: alleen Nederland en België, want de app
   is alleen Nederlands. Sla in elk geval China over: daar vraagt Apple een veiligheidsbeoordeling.
3. **Digital Services Act op app-niveau** (App Compliance). De app staat nu als "non-trader". Met een KvK-inschrijving
   ben je voor de EU waarschijnlijk een trader. Dan komen je adres, telefoonnummer en e-mail op de winkelpagina.
4. **Engelse vertaling**. Naast Nederlands bestaat er nog een Engelse (U.S.) vertaling met de oude naam Dagwijzer.
   Haal die weg (taalmenu rechtsboven bij App-informatie) of vul hem in, anders zien Engelstalige landen "Dagwijzer".
5. **Pagina's online**. Zet `site/privacy.html`, `site/support.html`, `site/stijl.css` en `site/nuenzo-icoon.svg`
   op nuenzo.nl, zodat `/privacy` en `/support` werken. Zonder noindex en niet achter de codepagina. Apple opent ze.
   Controleer in de privacyverklaring de zin over back-ups ("binnen dertig dagen, ook uit de back-ups"): klopt dat
   voor de hub op api.nuenzo.nl?
6. **Screenshots uploaden**. Sleep de vijf PNG's uit `store/screenshots/iphone-6.9` naar "App Previews and
   Screenshots", bij iPhone 6,9 inch. iPad hoeft niet: de app ondersteunt geen iPad.
7. **Contact voor App Review** (versiepagina, onderaan): je naam, telefoonnummer en e-mail. Dat vul ik niet voor
   je in. Zet het vinkje **Sign-in required** uit en plak de reviewnotities uit teksten.md in **Notes**.
8. **Reviewcode op de demo-hub** (zie hieronder) en, aangeraden, een korte video van het echte scherm en het
   koppelen. Zet de link in de notities. Apple vraagt dat bij apps die bij een apparaat horen.
9. **App Privacy publiceren**: op de App Privacy-pagina rechtsboven op **Publish** drukken.
10. **Build kiezen en versienummer**. Na de nieuwe build kies je hem bij "Build" en zet je het versienummer op de
    versiepagina gelijk aan dat van de build (nu staat er 1.0, de app zelf heet 1.0.1 of hoger).
11. **Insturen**. Als alles groen is: **Add for Review**, daarna **Submit for Review**. Dat is jouw klik.
    Kies bij "App Store Version Release" of de app meteen na goedkeuring live gaat of pas als jij het zegt.

## Eerst nog in de app zelf (hoort bij de nieuwe build)

- **Naam en icoon**. De TestFlight-build 1.0.1 (7) heet op het beginscherm nog Dagwijzer, met het oude icoon.
  De sessie "nuenzo.nl live" zet dat om naar nu en zo. Pas daarna is de build goed voor de winkel: Apple wil dat
  de naam op het beginscherm bij de winkelnaam past.
- **Welke server**. De productiebuild praat nu met `https://dagwijzer.driezie.studio` (de hub van oma), via
  `EXPO_PUBLIC_HUB_URL` in `app/eas.json` en `LIVE_HUB` in `app/src/lib/session.ts`. Een app in de winkel hoort met
  `https://api.nuenzo.nl` te praten. Let op: de EAS-updates op kanaal `production` gaan naar alle telefoons, dus
  oma's familie en winkelgebruikers zitten dan op dezelfde server. Kies dus eerst: oma verhuist naar api.nuenzo.nl,
  of de winkelversie krijgt een eigen kanaal. Dat is jouw keuze en raakt de bestanden van de sessie "nuenzo.nl live".
- **"oma" in de app**. Teksten als "Bericht voor oma" en "Oma antwoordde" staan vast in de app. Voor andere gezinnen
  past de naam uit het profiel beter. Dat is geen eis van Apple, wel netjes.

## Reviewer zonder scherm: de reviewcode

Een koppelcode werkt tien minuten en één keer, te kort voor een review van een paar dagen. Daarom kan de hub nu
één vaste code hebben (branch `claude/hungry-chebyshev-b32894`, `hub/server.js`, getest in `hub/test/app-api.mjs`):

- In Coolify bij `dagwijzer-nuenzo` (api.nuenzo.nl) de variabele `REVIEW_CODE` zetten, 8 tekens uit
  `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, bijvoorbeeld in de vorm `ABCD-2345`. Verzin hem zelf en zet hem alleen in Coolify
  en in de reviewnotities.
- De hub opnieuw uitrollen met deze wijziging (eerst samenvoegen in `nuenzo`). Dat doe jij, of ik op jouw "deploy".
- De reviewer ziet dan het testscherm op api.nuenzo.nl. Na goedkeuring de variabele weer weghalen en de telefoons
  "App Review" ontkoppelen.

## Commando's (wachten op jouw go)

Hoogstens één build per week; de laatste was build 7 op 13 december, dus de volgende kan vanaf 20 december.
Eerst de hernoeming en de serverkeuze hierboven samenvoegen, dan vanuit `app/`:

```powershell
npx eas-cli@latest build --platform ios --profile production
```

```powershell
npx eas-cli@latest submit --platform ios --profile production --latest
```

Of in één keer, bouwen en daarna vanzelf uploaden naar App Store Connect:

```powershell
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

`eas submit` uploadt alleen de build naar App Store Connect (en TestFlight). Het stuurt **niets** in voor review.
De submit-instelling staat al in `app/eas.json` (`submit.production.ios.ascAppId: 6846595562`); daar hoeft niets bij.
