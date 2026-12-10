# Beoordelen

Gebruik deze sectie om een bestaand Dagwijzer-scherm (zoals `dagritme.html` in de repository `driezie/dagwijzer`) te toetsen aan dit systeem en er feedback op te geven. Elke controle heeft een code, zodat feedback er kort naar kan verwijzen ("K3 faalt in de avond").

## Zo beoordeel je

1. **Bekijk het echte scherm op het echte formaat:** 1280 × 800, liggend. Gebruik de testtijden van de app (`?tijd=08:20`, `12:45`, `15:15`, `17:00`, `19:05`, `23:30` en `02:30`), zodat je elk dagdeel, een melding, een bericht en de nacht ziet.
2. **Maak per tijdstip een schermafbeelding** en loop de controles hieronder af. Meet contrast met de echte kleurwaarden uit de CSS, niet op het oog.
3. **Kijk ook naar wat er gebeurt,** niet alleen naar stilstaande beelden: wat verschijnt er bij een melding, wat na een tik, wat als niemand tikt, wat 's nachts.
4. **Schrijf de feedback** in de vorm onderaan. Vergelijk met de componenten en mockups van dit systeem en verwijs naar tokens bij naam.

Ernst: 🔴 = eerst doen (verwarring, nachtrust of veiligheid), 🟠 = belangrijk (leesbaarheid, rust), 🟢 = verbetering (stijl, consistentie).

## Controles

### Oriëntatie
- **O1 🔴** Het woord van het dagdeel is het grootste element op het dagscherm (≥ 160px, `dagdeel`).
- **O2 🔴** De dag staat in woorden direct bij het dagdeel ("donderdag" + "middag").
- **O3 🔴** De tijd is digitaal (HH:MM, dubbele punt, tabulaire cijfers) en ook in woorden. Een wijzerklok is hooguit klein en secundair.
- **O4 🟠** De datum staat er voluit ("10 december 2026").
- **O5 🔴** De dagdelen volgen de echte dag: nacht begint bij bedtijd (niet om middernacht), en de dag wisselt pas bij ochtend.

### Nacht
- **N1 🔴** Tussen bedtijd en opstaan staat er geen volgende activiteit (geen "Hierna: ontbijt").
- **N2 🔴** Het nachtscherm zegt alleen geruststelling: "Het is nacht. Je kunt rustig verder slapen."
- **N3 🔴** 's Nachts geen geluid, geen meldingen, geen pop-ups.
- **N4 🟠** Het nachtscherm geeft weinig licht: donkere `papier`, geen lichte kaarten, gedimde warme tekst.

### Inhoud en drukte
- **I1 🟠** Eén item Nu en hooguit één item Straks op het dagscherm. Geen weer, temperatuur, seconden of nieuws.
- **I2 🟠** Niets om te scrollen; niets verborgen achter tabs of gebaren voor de bewoner.
- **I3 🟢** Bij elk item een echte foto of herkenbaar beeld, altijd met het woord erbij. Geen emoji.
- **I4 🟠** Een lege periode wordt rustig getoond ("Rustige avond. Er hoeft nu niets."), niet als leeg vak of foutmelding.

### Leesbaarheid
- **L1 🔴** Alle tekst ≥ 7:1 contrast op zijn ondergrond, in elk dagdeel (ook tekst op gekleurde vlakken en knoppen).
- **L2 🟠** Kleinste tekst ≥ 36px; tekst op afstand alleen in gewicht 500 of 700.
- **L3 🟠** Geen hoofdletters met spatiëring ("VANDAAG", "NU"), geen negatieve letterafstand, geen cursief.
- **L4 🟢** Eén lettertype (Figtree), lokaal geladen, alleen de stijlen uit de tokens.

### Kleur
- **K1 🟠** Kleur per dagdeel is een extra aanwijzing; elk kleurverschil heeft ook een woord.
- **K2 🟠** Geen lichtblauw naast lichtgroen, geen geel op wit, geen kleurverlopen die het contrast per plek laten wisselen.
- **K3 🟢** Kleuren komen uit de tokens (`papier`, `vlak`, `inkt`, `inkt-zacht`, `dagdeel`, `tint`, `knop`, `op-knop`, `lijn`).
- **K4 🔴** De bewoner ziet nooit rood of een waarschuwing; `signaal-familie` alleen voor de familie.

### Interactie
- **T1 🔴** Elke knop heeft een woord (Gedaan, Gelezen, Nu even niet); geen kruisje, OK of Annuleren.
- **T2 🟠** Knoppen ≥ 120px hoog en ≥ 320px breed, ≥ 48px uit elkaar; de hoofdknop staat rechts.
- **T3 🔴** Niet tikken heeft geen gevolg op het scherm: geen "gemist", geen rood, geen escalatie naar de bewoner. Een melding verdwijnt vanzelf.
- **T4 🟠** Na Gedaan een korte, volwassen bevestiging ("Fijn."), dan vanzelf terug naar Vandaag.
- **T5 🟠** Geen doodlopend scherm: alles keert vanzelf terug naar Vandaag.

### Taal
- **W1 🔴** Geen opdrachten of geheugentoetsen: geen "moet", "vergeet niet", "heb je al", "weet je nog".
- **W2 🟠** Geen kinderlijke toon: geen "goed zo", "knap", verkleinwoorden of "we gaan".
- **W3 🟢** Titel ≤ 3 woorden, zin ≤ 8 woorden, met waar of wie ("Het doosje staat in de keuken.").

### Beweging en geluid
- **B1 🟠** Alleen fades (± 2 s); niets knippert, schuift, stuitert of pulseert.
- **B2 🟠** Geluid is één zachte gong + een gesproken zin, hooguit één herhaling, nooit 's nachts.

## Zo schrijf je de feedback

Per bevinding één regel, gesorteerd op ernst:

```
🔴 N1 · dagritme.html, 02:30 · Er staat "Straks: Ontbijt 08:00" onder de klok.
   Voorstel: verberg Nu/Straks in thema nacht; toon component Nachtscherm.
```

- Begin met de code en het scherm + tijdstip, beschrijf wat je zag (met schermafbeelding), en geef één concreet voorstel dat een component of token uit dit systeem noemt.
- Sluit af met wat al goed is: houd het bestaande wat werkt.
- Twijfel je of iets werkt voor deze ene bewoner? Zeg dat het getest moet worden bij de bewoner zelf: drie vragen na een week — vraagt ze minder vaak welke dag het is, staat ze 's nachts minder vaak op, en raakt ze nergens door van slag?
