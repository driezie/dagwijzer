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

1. **Jelte**: log in op Google in de browser van Claude en open Search Console.
2. **Claude**: domeinproperty `nuenzo.nl` toevoegen en de TXT-code van Google ophalen.
3. **Claude**: alleen die TXT-regel toevoegen in Cloudflare (`nuenzo.nl`, type TXT, naam `@`). Verder geen DNS wijzigen. Jelte logt zelf in bij Cloudflare als dat nodig is.
4. **Claude**: verifiëren in Search Console, zodra de .nl-registry de domeinnaam doorgeeft.
5. **Jelte beslist**: wat er op nuenzo.nl komt. Een eenvoudige homepage (wat is het, voor wie, app downloaden, contact) plus privacy en support, die de App Store ook vraagt. Waar draait het: Cloudflare Workers static assets ligt voor de hand.
6. **Claude**: de bestanden uit `site/` in die homepage zetten, plus `og.png` (1200 x 630), `favicon.svg` en `apple-touch-icon.png` uit `brand/nuenzo`.
7. **Jelte**: lokale preview bekijken en "deploy" zeggen.
8. **Claude**: daarna in Search Console de sitemap `https://nuenzo.nl/sitemap.xml` indienen en indexering van de homepage aanvragen.
