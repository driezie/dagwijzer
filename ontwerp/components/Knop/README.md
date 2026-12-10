De twee knoppen van Dagwijzer: de hoofdknop (Gedaan, Gelezen) en de rustige knop (Nu even niet).

**Gebruik** alleen in een Melding of Bericht, hooguit twee tegelijk. De hoofdknop staat altijd rechts.

**De bouwer levert** een woord als tekst (verplicht) en optioneel het vinkje vóór Gedaan/Gelezen.

```html
<div class="dw-knoppen">
  <button class="dw-knop dw-knop--rustig">Nu even niet</button>
  <button class="dw-knop dw-knop--hoofd"><svg class="dw-icoon" viewBox="0 0 48 48"><path d="M10 25l9 9 19-20"/></svg>Gedaan</button>
</div>
```

**Maten:** hoogte `knop-hoogte` (128px), minstens 320px breed, `hoek-m`, `ruimte-6` ertussen, tekst `knop` (44px/700). Hoofdknop: `knop` met `op-knop`. Rustig: rand 4px `inkt`, tekst `inkt`.
**Niet doen:** een kruisje, OK, Annuleren of Sluiten; alleen een icoon; rood of groen als betekenis; een derde knop.
