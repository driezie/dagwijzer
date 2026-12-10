De tijd digitaal (groot) met daaronder de tijd in woorden en de datum voluit.

**Gebruik** linksonder op het dagscherm. Digitaal is voor mensen met dementie beter leesbaar dan een wijzerklok; de woorden helpen wie cijfers lastig vindt.

**De bouwer levert** de tijd als `HH:MM` (24-uurs, dubbele punt), de tijd in woorden per 5 minuten ("tien over drie", "kwart over drie", "half vier") en de datum zonder dagnaam (die staat al in Oriëntatie).

```html
<div class="dw-tijd">
  <p class="dw-tijd__cijfers">15:10</p>
  <p class="dw-tijd__woorden">tien over drie</p>
  <p class="dw-datum">10 december 2026</p>
</div>
```

**Doen:** `tijd` 104px met `tabular-nums`; ververs stil één keer per minuut.
**Niet doen:** seconden, knipperende dubbele punt, "15.10", AM/PM, een wijzerklok als hoofdelement.
