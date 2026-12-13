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
2. ✓ Domeinproperty `nuenzo.nl` staat in Search Console (nog niet geverifieerd).
3. ✓ TXT-regel `google-site-verification=…` staat in Cloudflare op `nuenzo.nl` (naam `@`, DNS only). Verder is er geen DNS gewijzigd.
4. **Nog open**: verifiëren. De eerste poging gaf "Kan je domein niet vinden", omdat de .nl-registry de domeinnaam nog niet doorgeeft (Cloudflare meldt de zone ook nog als pending). Probeer het over een paar uur opnieuw via Search Console, property nuenzo.nl, Verifiëren.
5. **Jelte beslist**: wat er op nuenzo.nl komt. Een eenvoudige homepage (wat is het, voor wie, app downloaden, contact) plus privacy en support, die de App Store ook vraagt. Waar draait het: Cloudflare Workers static assets ligt voor de hand.
6. **Claude**: de bestanden uit `site/` in die homepage zetten, plus `og.png` (1200 x 630), `favicon.svg` en `apple-touch-icon.png` uit `brand/nuenzo`.
7. **Jelte**: lokale preview bekijken en "deploy" zeggen.
8. **Claude**: daarna in Search Console de sitemap `https://nuenzo.nl/sitemap.xml` indienen en indexering van de homepage aanvragen.
