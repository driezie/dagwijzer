Het blok "Het is / donderdag / middag": de belangrijkste informatie van elk dagscherm.

**Gebruik** linksboven op het dagscherm (VandaagScherm), altijd. Het dagdeel is het grootste element op het scherm.

**De bouwer levert** de dagnaam en het dagdeel in kleine letters (de zin "Het is donderdag middag" leest als één zin) en zet `data-theme` op het scherm. Markup:

```html
<div class="dw-orientatie">
  <p class="dw-orientatie__aanloop">Het is</p>
  <p class="dw-orientatie__dag">donderdag</p>
  <p class="dw-orientatie__dagdeel">middag</p>
</div>
```

**Doen:** `dag` (104px) in `inkt`, `dagdeel` (160px) in `dagdeel`. Kolom van 620px breed: "ochtend" (het langste woord) past precies.
**Niet doen:** afkorten ("do"), hoofdletters ("MIDDAG"), het dagdeel kleiner maken dan de tijd, een icoon in plaats van het woord. 's Nachts niet tonen: dan alleen het Nachtscherm.
