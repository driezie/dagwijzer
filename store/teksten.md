# nu en zo in de App Store: alle teksten

Klaar om over te nemen in App Store Connect (app-id 6846595562, bundel `studio.driezie.dagwijzer`).
Taal van de winkelpagina: **Nederlands** (hoofdtaal). Lengtes zijn nageteld tegen de limieten van Apple.

## App-informatie

| Veld | Tekst | Limiet |
|---|---|---|
| Naam | `nu en zo familie` ("nu en zo" is al bezet door een andere ontwikkelaar; staat zo opgeslagen) | 16 / 30 |
| Subtitel | `Rust en houvast bij dementie` | 28 / 30 |
| Hoofdcategorie | Lifestyle | |
| Tweede categorie | leeg laten (Medisch vraagt om extra regelgeving, daar is nu en zo geen medisch hulpmiddel voor) | |
| Inhoudsrechten | Nee, geen inhoud van derden | |
| Leeftijd | 9+ (berekend door Apple, zie hieronder) | |
| Prijs | Gratis | |

## Promotietekst (170 tekens, mag je later zonder review aanpassen)

```
Stuur een bericht of foto naar het rustige scherm van je moeder, vader, oma of opa. Zie wat er vandaag op staat en of het scherm goed werkt.
```
140 / 170

## Beschrijving

```
nu en zo is de app bij het rustige scherm voor iemand met dementie. Het scherm laat in grote, duidelijke letters zien welke dag het is, welk deel van de dag en wat er straks gebeurt. Met de app houd je als familie dat scherm bij, waar je ook bent.

Een bericht sturen
Typ een kort bericht en het staat meteen groot op het scherm. Kies of er antwoordknoppen bij komen, zoals Ja en Nee. Tikt je moeder of opa een antwoord aan, dan zie je dat in de app en krijg je een melding.

Foto's delen
Maak of kies een foto en voeg een kort onderschrift toe. De foto komt op het scherm, tussen de andere foto's van de familie.

Het dagritme klaarzetten
Zet vaste momenten klaar, zoals ontbijt, koffie, wandelen en bedtijd. Het scherm laat op het goede moment zien wat er nu is en wat er straks komt.

Weten dat het goed gaat
Je ziet of het scherm aan staat en verbinding heeft. Valt het scherm uit, dan krijg je een melding. Je kunt meekijken met wat er op het scherm staat.

Samen met de familie
Nodig broers, zussen en kleinkinderen uit met een koppelcode. Iedereen stuurt vanaf de eigen telefoon berichten en foto's naar hetzelfde scherm.

Rustig en veilig
Geen advertenties, geen volgen en geen account met wachtwoord. Je telefoon koppel je met een code die op het scherm staat. De gegevens staan op een server in Duitsland.

Let op
Voor nu en zo heb je een nu en zo-scherm nodig. Zonder scherm kun je de app openen, maar niets versturen. Meer weten? Kijk op nuenzo.nl.
```

## Zoekwoorden (100 tekens, komma's zonder spatie, geen woorden uit de naam)

```
dementie,mantelzorg,fotolijst,dagritme,ouderen,alzheimer,geheugen,klok,familie,oma,opa,berichten
```
96 / 100

## Adressen

| Veld | Adres |
|---|---|
| Support-URL | `https://nuenzo.nl/support` (bestand `site/support.html`) |
| Marketing-URL | `https://nuenzo.nl` (mag leeg tot de productsite er staat) |
| Privacybeleid-URL | `https://nuenzo.nl/privacy` (bestand `site/privacy.html`) |
| Copyright | `2026 Driezie Studio` |

Beide pagina's moeten online staan **voordat** je op "Submit for Review" drukt; Apple opent ze.
Zet ze niet achter de codepagina van de previews en niet op noindex.

## Wat er is nieuw in deze versie (alleen bij latere updates)

Bij de eerste versie vraagt Apple hier niet om.

## App Privacy (de "voedingswaardenlijst")

Antwoord op "Verzamelt deze app gegevens?": **Ja**. Geen enkel gegeven wordt gebruikt om te volgen (tracking: **Nee**).
Alles hieronder: doel **App-functionaliteit**, **gekoppeld aan de gebruiker**, **niet** voor tracking.

| Soort bij Apple | Wat het in nu en zo is |
|---|---|
| Contactgegevens > Naam | de naam die je invult bij het koppelen |
| Gebruikersinhoud > E-mails of tekstberichten | de berichten die je naar het scherm stuurt, en het antwoord |
| Gebruikersinhoud > Foto's of video's | foto's die je naar het scherm stuurt, en de profielfoto |
| Gebruikersinhoud > Andere gebruikersinhoud | onderschriften, dagritme en afspraken |
| Identificatoren > Apparaat-ID | pushadres van de telefoon en de eigen sleutel per telefoon |

Niet aanvinken: locatie, gezondheid (de app meet niets), financiën, contacten, browsegeschiedenis, zoekgeschiedenis,
aankopen, gebruiksgegevens, diagnose (er zit geen crash- of analysedienst in de app), gevoelige info, overige.

## Leeftijdsclassificatie (zo ingevuld)

Alle vragen over inhoud (geweld, seks, grof taalgebruik, drugs, gokken, horror, wedstrijden) **Geen**.
Ouderlijk toezicht, leeftijdscontrole, onbeperkt internet, gebruikersinhoud voor iedereen, social media, berichten
en chat tussen gebruikers, gedeelde locatie, advertenties: **Nee** (familie stuurt berichten naar een scherm, niet
naar elkaar of naar onbekenden). Medische informatie: **Geen**. Gezondheid of welzijn als onderwerp: **Ja**
(de app is er voor mensen met dementie). Uitkomst: **9+**.

## Exportnaleving (versleuteling)

In `app/app.json` staat `ios.config.usesNonExemptEncryption: false`. De app gebruikt alleen https (standaard
versleuteling van iOS), dus vrijgesteld. App Store Connect stelt de vraag daardoor niet meer per build.

## Notities voor de reviewer (in het Engels, Apple leest die)

```
nu en zo is the family companion app for a calm screen for a person with dementia (a dedicated photo frame in the
home of that person). The app has no sign-up and no password. A phone is paired with a screen using a one-time code
that the screen shows, or that another family member creates in the app.

To review without the physical screen, please use this reusable review code on the pairing screen:

    Review code: <REVIEW_CODE>

1. Open the app. On "Koppelen" tap "Code typen" (type code) and enter the code above. Enter any name.
2. The app is now connected to our demo screen. You can send a message (Bericht sturen), add a photo (Foto toevoegen),
   edit the daily rhythm (Dagritme) and look at the live view of the screen (Meekijken).
3. Logging out (Instellingen > Uitloggen) deletes this phone's key and name from the server.

A short video of the physical screen and the pairing flow: <LINK NAAR VIDEO>

The app is in Dutch only. Push notifications are optional and only used for answers from the screen and when the
screen goes offline. The app contains no ads, no analytics and no third-party tracking.
Contact: Jelte Cost, contact@driezie.studio
```
