# Dagwijzer kiosk-app (Android 7.1, Galaxy Tab 10.1 GT-P7510)

Een kleine eigen app die alleen Dagwijzer toont: volledig scherm, altijd aan, start vanzelf, geen vergrendelscherm en geen uitweg voor oma. Alles staat in de app zelf, dus hij werkt ook zonder internet.

## Wat de app doet

- **Vergrendelmodus** (als *device owner*): geen statusbalk, geen thuis-, terug- of recente-apps-knop, geen pincode. Dagwijzer is het startscherm.
- **Eigen opstartscherm**: vanaf het eerste moment een donkerblauw vlak met het Dagwijzer-logo (`res/drawable/opstart.xml`), geen zwart of wit Android-venster. Het blijft staan tot Dagwijzer helemaal klaarstaat (lettertype, weer, agenda; hooguit 2,5 s) en vervaagt dan, zodat er niets verspringt. Het logo van de fabrikant dat bij het aanzetten van de tablet verschijnt, zit in de firmware en kan een app niet vervangen.
- **Scherm altijd aan** zolang de lader erin zit, helderheid instelbaar vanaf de beheerpagina.
- **Brug naar Dagwijzer** (`window.Kiosk`): batterij, helderheid, screenshot naar de hub, scherm delen (droidVNC-NG), onderhoud, opheffen, updates.
- **Updates zonder USB** via de hub:
  - *Dagwijzer zelf* (`www.zip`): de app downloadt, controleert de SHA-256, pakt uit en herlaadt.
  - *De app zelf* (`kiosk.apk`): stil geïnstalleerd (alleen als device owner, zelfde ondertekeningssleutel).

## Bouwen

Bouwtools staan in `%LOCALAPPDATA%\dagwijzer-bouw` (JDK 17, Android build-tools 34, platform 25). Geen Gradle nodig.

```powershell
cd kiosk
python bouw.py
```

Uitvoer in `kiosk/uit/`: `dagwijzer-kiosk.apk`, `www.zip` en `versie.json`.

Instellingen staan in `config.local.json` (niet in git; voorbeeld: `config.voorbeeld.json`): hub-adres, tablet-token en de droidVNC-NG-sleutel en het wachtwoord.

**Bewaar `kiosk/sleutel/dagwijzer.keystore` goed** (maak een back-up). Zonder dezelfde sleutel kan de app zichzelf niet meer bijwerken.

## Automatisch updaten (GitHub Actions)

Elke push naar `main` die het scherm of de app raakt, bouwt alles en zet de update klaar op de hub (`.github/workflows/kiosk.yml`). De tablet werkt zichzelf daarna bij. De app zelf gaat alleen mee als `kiosk/src`, `kiosk/res` of het manifest veranderd is. De versieCode nummert de workflow zelf op. Live meekijken: tabblad **Actions** op GitHub.

Eenmalig twee secrets instellen (Settings → Secrets and variables → Actions):

- `KIOSK_CONFIG_JSON`: de inhoud van `config.local.json`, met `"updateToken"` (dezelfde waarde als `UPDATE_TOKEN` op de hub).
- `KIOSK_KEYSTORE_B64`: de ondertekeningssleutel als base64:
  `[Convert]::ToBase64String([IO.File]::ReadAllBytes("kiosk\sleutel\dagwijzer.keystore")) | Set-Clipboard`

Let op: bouw je daarna nog met de hand, zet dan in `config.local.json` een versieCode die hoger is dan die van de laatste automatische build (staat op de beheerpagina), anders negeert de tablet je app.

## Updaten zonder USB (met de hand)

```powershell
python bouw.py
python publiceer.py          # alleen Dagwijzer (scherm, teksten, thema's)
python publiceer.py --app    # ook de app zelf; verhoog eerst "versieCode" in config.local.json
```

De tablet haalt de update direct op (de hub stuurt een opdracht mee), en anders uiterlijk binnen 30 minuten.

## Eerste installatie (eenmalig, via USB)

1. Wis de tablet (fabrieksreset), voeg **geen** Google-account toe, en zet USB-foutopsporing aan.
2. `adb install dagwijzer-kiosk.apk` en `adb install droidvnc-ng-2.22.3.apk`.
3. `adb shell dpm set-device-owner nl.dagwijzer.kiosk/.Beheerder`
4. Bediening op afstand voor droidVNC-NG:
   `adb shell settings put secure enabled_accessibility_services net.christianbeier.droidvnc_ng/net.christianbeier.droidvnc_ng.InputService`
5. Eén keer "scherm delen" vanaf de beheerpagina, tijdens **onderhoud**, en bij de Android-vraag "Don't show again" aanvinken en "Start now" tikken.

## Uitweg

- **Beheerpagina → "Vergrendeling 10 minuten open"**: om bv. wifi in te stellen. Gaat daarna vanzelf weer dicht.
- **Beheerpagina → "Vergrendeling definitief opheffen"**: de app is daarna geen beheerder meer, en het is weer een gewone tablet.
- Via USB kan altijd `adb install -r` met een nieuwe versie.
