# nuenzo.nl in Google Search Console

Stand: 13 december 2026.

## Wat er nu is

- nuenzo.nl is vandaag geregistreerd (20:35 UTC) en wijst naar Cloudflare (nero en raphaela).
- De .nl-registry geeft de domeinnaam nog niet door aan de rest van internet. Google en 1.1.1.1 zien hem nog niet. Dat lost zich meestal binnen een paar uur vanzelf op.
- In de Cloudflare-zone staat alleen `api.nuenzo.nl` (naar de server tempelaar). Voor `nuenzo.nl` en `www` staat nog niets.
- Er is nog **geen publieke homepage**. `index.html` in deze repo is het scherm zelf, geen website.

## Klaar op deze branch (`site/`)

- `robots.txt` die alles laat crawlen en naar de sitemap wijst.
- `sitemap.xml` met de homepage.
- `seo-head.html` met titel, beschrijving, canonical, Open Graph en productgegevens, in het Nederlands. Zonder noindex.

## Nog te doen

1. ✓ Jelte is ingelogd bij Google en Cloudflare in de browser van Claude.
2. ✓ Domeinproperty `nuenzo.nl` staat in Search Console en is geverifieerd (13 december 2026).
3. ✓ TXT-regel `google-site-verification=…` staat in Cloudflare op `nuenzo.nl` (naam `@`, DNS only). Verder is er geen DNS gewijzigd.
4. ✓ Geverifieerd via de TXT-regel. Laat die regel in Cloudflare staan, anders vervalt de verificatie.
5. ✓ Homepage, /privacy en /support staan live op nuenzo.nl (Cloudflare Worker "nuenzo-site", gebouwd door de website-sessie). www stuurt door naar nuenzo.nl. robots staat op "index, follow".
6. ✓ Sitemap `https://nuenzo.nl/sitemap.xml` ingediend. De eerste status was "Kan niet ophalen", omdat Google de domeinnaam nog als onbekend in de cache had. Google probeert het vanzelf opnieuw.
7. ✓ Indexering van `https://nuenzo.nl/` aangevraagd. De pagina staat in de prioriteitswachtrij.

## Over een paar dagen nakijken

- Search Console, Sitemaps: de status moet "Geslaagd" worden met 3 ontdekte pagina's. Staat er nog steeds "Kan niet ophalen", dien de sitemap dan opnieuw in.
- Search Console, Pagina's: de homepage moet als geïndexeerd verschijnen. Zoek ook in Google op `site:nuenzo.nl`.
- Laat de TXT-regel `google-site-verification` in Cloudflare staan.
