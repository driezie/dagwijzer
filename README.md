# Dagwijzer

Een rustig tabletscherm voor iemand met dementie: welke dag, welk dagdeel, hoe laat, en wat er nu en straks gebeurt.

## Bekijken

```powershell
python -m http.server 5190
```

Open daarna http://localhost:5190. Voeg `?demo` toe aan een pagina voor een tijdschuif, of `?tijd=15:15` voor een vaste tijd.

## Voorbeelden

- `klok.html` — A: grote klok + "het is dinsdagmiddag"
- `dagritme.html` — B: klok links, de hele dag als lijst rechts
- `nu-straks.html` — C: kaarten "Nu" en "Hierna", Gedaan-knop, bericht van familie

Het dagritme en het familiebericht kan de familie beheren in een Google Sheet: zie [FAMILIE.md](FAMILIE.md). Zonder sheet wordt het voorbeeldritme bovenin `shared/dagwijzer.js` gebruikt.

## Thema's en lettertype

Dagritme heeft zes thema's (zacht, papier, lucht, natuur, donker, contrast). Vergelijk ze op `themas.html` en kies er een op de beheerpagina van de hub (*Kleurthema van de tablet*): de tablet onthoudt die keuze. `thema` bovenin `shared/dagwijzer.js` is het standaardthema; `?thema=papier` achter het adres probeert er een uit. De thema's staan in `shared/themas/`; in elk thema is het contrast per dagdeel gemeten op minstens 7:1. Lettertypes vergelijken: `lettertypes.html`.
