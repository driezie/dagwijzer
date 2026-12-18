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

## Ondertekende pagina-updates

Elke `www.zip` gaat met een handtekening naar de hub. Een app met de publieke sleutel erin neemt alleen een pagina aan
die met jouw eigen sleutel ondertekend is. Wie de hub overneemt, kan zo geen eigen code op de schermen zetten: de hub
geeft de handtekening alleen door en kan er zelf geen maken. De app zelf (`kiosk.apk`) was al veilig, omdat Android
dezelfde ondertekeningssleutel eist.

Eenmalig de sleutel maken (Node nodig):

```powershell
cd kiosk
python publiceer.py --maak-sleutel
```

- De geheime sleutel komt in `~/.config/dagwijzer/update-sleutel.pem`, buiten git. Maak er een back-up van (bijvoorbeeld
  in je wachtwoordkluis). Kwijt betekent dat elk scherm eerst een nieuwe app nodig heeft voordat het weer een pagina aanneemt.
- De publieke sleutel komt in `kiosk/update-sleutel.pub.pem`. Die mag en moet in git: `bouw.py` zet hem in elke app.
- Publiceren gaat daarna zoals altijd (`python publiceer.py ...`); het script ondertekent vanzelf. Heeft de build een
  sleutel maar vindt het script de geheime sleutel niet, dan stuurt het niets.
- GitHub Actions publiceert bij elke push naar `main`. Zet daarvoor de inhoud van `update-sleutel.pem` in het secret
  `KIOSK_UPDATE_SLEUTEL`, of publiceer alleen nog met de hand. Zonder dat secret stopt de workflow bij het publiceren.

Wat het scherm doet:

- Een app zonder sleutel (gebouwd voor deze wijziging) werkt zoals eerst en kijkt niet naar de handtekening.
- Een app met sleutel slaat een pagina zonder geldige handtekening over, of een ondertekende pagina van een eerdere dag
  (terugzetten). De huidige pagina blijft dan staan en de reden staat in de log en op de beheerpagina
  ("Update ... geweigerd: ..."). Bij de volgende ronde kijkt het scherm opnieuw, dus een goede pagina komt daarna gewoon door.
- De beheerpagina van de hub toont bij "Klaargezet" of de pagina ondertekend is.

Testen: `node kiosk/test/handtekening.mjs` (een geldige, een geknoeide en een niet ondertekende bundel, met een
wegwerpsleutel) en `node hub/test/huishoudens.mjs`.

## Eerste installatie (eenmalig, via USB)

1. Wis de tablet (fabrieksreset), voeg **geen** Google-account toe, en zet USB-foutopsporing aan.
2. `adb install dagwijzer-kiosk.apk` en `adb install droidvnc-ng-2.22.3.apk`.
3. `adb shell dpm set-device-owner nl.dagwijzer.kiosk/.Beheerder`
4. Bediening op afstand voor droidVNC-NG:
   `adb shell settings put secure enabled_accessibility_services net.christianbeier.droidvnc_ng/net.christianbeier.droidvnc_ng.InputService`
5. Eén keer "scherm delen" vanaf de beheerpagina, tijdens **onderhoud**, en bij de Android-vraag "Don't show again" aanvinken en "Start now" tikken.

## Op een Denver Frameo-fotolijst (Android 6.0.1)

De app werkt vanaf Android 6.0 (API 23), dus ook op de Denver Frameo 10,1 inch (Harmony PFF-1081). Frameo is daar helemaal van verwijderd (back-up in `Documents/Frameo-backup`).

```powershell
python bouw.py --config config.frameo.json
adb install -r uit-frameo/dagwijzer-kiosk.apk
adb shell dpm set-device-owner nl.dagwijzer.kiosk/.Beheerder
```

- `config.frameo.json` heeft **geen hub**: de hub kent maar één tablet, en met hetzelfde token zou de lijst de opdrachten, berichten en hartslag van oma's tablet overnemen. Zonder hub toont Dagwijzer het ingebouwde dagritme en het voorbeeldbericht.
- Uitvoer in `uit-frameo/`, zodat `publiceer.py` nooit per ongeluk deze versie naar de hub stuurt.
- Scherm delen (droidVNC-NG) werkt niet: die app vraagt Android 7 of hoger.
- De lijst heeft geen terugknop; de uitweg is ADB. De lijst heeft root, dus de beheerdersrol gaat er ook zonder hub af:
  `adb shell "su -c 'rm /data/system/device_owner.xml /data/system/device_policies.xml'"` en daarna `adb reboot`.

### Fotolijst bijwerken zonder kabel

De lijst haalt elke 5 minuten zijn eigen updates op bij de hub (kanaal `lijst`). Hij gebruikt daarvoor
`lijstToken` uit `config.local.json`; op de hub staat dezelfde waarde als `LIJST_TOKEN`. Die sleutel mag
alleen updates ophalen, dus de lijst ziet nooit de opdrachten, berichten of antwoorden van oma.

```
python bouw.py --config config.frameo.json
python publiceer.py --config config.frameo.json          # alleen de pagina
python publiceer.py --config config.frameo.json --app    # ook de app; verhoog eerst versieCode
```

### Testlijst (tweede Denver-lijst)

Om te testen draait dezelfde app op een tweede lijst, met een eigen sleutel `lijstTestToken` (in `config.local.json`,
op de hub `LIJST_TEST_TOKEN`). Die lijst ziet alles wat oma's lijst ziet maar verandert niets op de hub, en haalt
alleen pagina-updates op, nooit de app.

```
python bouw.py --config config.testlijst.json
adb install -r uit-testlijst/dagwijzer-kiosk.apk
adb shell dpm set-device-owner nl.dagwijzer.kiosk/.Beheerder
```

De app staat ook op de hub, in een eigen kanaal `testlijst` (de app van oma's lijst bevat haar sleutel):

```
python publiceer.py --config config.testlijst.json --app    # verhoog eerst versieCode
```

Een Dagwijzer-testlijst werkt zich daarmee zelf bij. Thuisscherm (map `denver`) haalt hem daar ook op met de knop
"Dagwijzer installeren" in Onderhoud.

### Nieuw scherm (instellen met de app)

Een scherm zonder ingebouwde sleutel. Bij de eerste start toont het `welkom.html`: eerst wifi, dan een code met QR.
Wie die code in de Dagwijzer-app gebruikt, wordt eigenaar. De app bewaart dan de eigen sleutel van het scherm en start
Dagwijzer opnieuw op. Het scherm blijft op die pagina tot de app klaar is met instellen.

Twee configs: `config.nieuw.json` tegen de lokale hub op deze pc (zie hub/README.md, "Lokale hub in Docker") en
`config.nuenzo.json` tegen de nieuwe hub op https://api.nuenzo.nl (leeg, los van oma's hub).

```
python bouw.py --config config.nieuw.json
adb install -r uit-nieuw/dagwijzer-kiosk.apk
adb shell dpm set-device-owner nl.dagwijzer.kiosk/.Beheerder
```

In een git-worktree staat de ondertekeningssleutel niet. Geef hem mee met de omgevingsvariabele `KIOSK_SLEUTEL`
(pad naar `kiosk/sleutel/dagwijzer.keystore` in de gewone map), anders maakt bouw.py een nieuwe.

### Het lampje

De lijst heeft één RGB-lampje (`/sys/class/leds/red|green|blue`): alle leds krijgen dezelfde kleur.
De pagina stuurt een patroon met `Kiosk.lampje(json)`, per kanaal een vast getal of een golf
`{min, max, periode, fase}`. De app schrijft het met root (`Lampje.java`). Nu is het wit:
rustig ademen overdag, gedimd 's avonds, uit 's nachts en sneller bij een nieuw bericht.

## Uitweg

- **Beheerpagina → "Vergrendeling 10 minuten open"**: om bv. wifi in te stellen. Gaat daarna vanzelf weer dicht.
- **Beheerpagina → "Vergrendeling definitief opheffen"**: de app is daarna geen beheerder meer, en het is weer een gewone tablet.
- Via USB kan altijd `adb install -r` met een nieuwe versie.
