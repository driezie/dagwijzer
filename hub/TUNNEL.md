# De zijdeur dicht: Cloudflare Tunnel

Stand 19 december 2026. Dit is een plan; er is nog niets op een server of in Cloudflare veranderd.

## Waarom

De Hetzner-firewall (zie `FIREWALL.md`) laat TCP 80, TCP 443 en UDP 443 van iedereen door. Wie het adres van
een server kent, praat dus rechtstreeks met Traefik en slaat Cloudflare over: geen botfilter, geen
DDoS-bescherming. Het adres van de hoofdserver staat bovendien in de `*.sslip.io`-namen.

Met een Cloudflare Tunnel belt een klein programma op de server (`cloudflared`) zelf naar Cloudflare, uitgaand.
Cloudflare stuurt het verkeer voor jouw domeinen door die verbinding naar binnen. Daarna kunnen 80 en 443 dicht
in de Hetzner-firewall: de enige weg naar de websites loopt dan via Cloudflare.

Daarna kan de hub ook het echte adres van de beller vertrouwen (`Cf-Connecting-IP`). Nu ziet hij het adres van
Cloudflare of van Traefik. Daardoor delen alle gebruikers de rem op inloggen en koppelen, en kan "koppelen in
de buurt" twee vreemden voor hetzelfde netwerk houden.

**Wat niet verandert**

- De adressen: api.nuenzo.nl, dagwijzer.driezie.studio en tempelaar.driezie.studio blijven dezelfde. Schermen,
  fotolijst, app en `kiosk/publiceer.py` merken er niets van.
- Coolify Cloud blijft via SSH (poort 22) deployen. De firewallregel voor 22 blijft zoals hij is.
- Home Assistant haalt de statistieken van tempelaar nog steeds via SSH.
- Uitgaand verkeer van de hub (Google, Resend, Expo) blijft hetzelfde.

**Kosten**: niets. Tunnels en origin-certificaten zitten in het gratis plan van Cloudflare.

**Volgorde**: eerst alleen **tempelaar** (oma's hub). Daar draaien alleen domeinen die al bij Cloudflare staan,
en het levert het meeste op. De **hoofdserver** is een eigen beslissing, met meer voorwerk (stap 8).

Elke stap op een server of in Cloudflare doe ik pas na een los "ja" van Jelte voor die stap. Na elke stap eerst
controleren, dan pas de volgende. Sleutels (tunneltoken, privésleutel van het certificaat) tikt Jelte zelf in;
ze komen niet in de chat en niet in git.

---

## Gekozen aanpak, en waarom niet de makkelijkste

Coolify beschrijft twee manieren (docs: Integrations, Networking, Cloudflare, Tunnels):

1. **All resources**: tunnel naar `http://localhost:80`, en per app in Coolify *Redirect HTTP to HTTPS* uit.
2. **Full TLS**: tunnel naar `https://localhost:443`, met een Cloudflare-origincertificaat in Traefik.

We nemen **Full TLS**. Bij manier 1 krijgt de hub van Traefik `X-Forwarded-Proto: http` mee. Daardoor zet de
hub het inlogkoekje `dw_sessie` zonder `Secure` (`hub/src/routes/auth.js`, `sessionCookie`). Ook moet dan bij
elke app de redirect uit. Met Full TLS blijft alles in Coolify op https staan zoals nu.

Bijkomend voordeel: het origincertificaat is 15 jaar geldig. Let's Encrypt via poort 80 is daarna niet meer
nodig, en dat zou ook niet meer werken met poort 80 dicht.

---

## Stap 0. Inventaris (alleen lezen)

Wat ik doe, via de Coolify-webterminal op tempelaar:

```sh
# Welke hostnamen Traefik op deze server bedient
docker ps -q | xargs docker inspect -f '{{json .Config.Labels}}' | grep -oE 'Host\(`[^`]+`\)' | sort -u
ls /data/coolify/proxy /data/coolify/proxy/dynamic
```

En vanaf de pc, per hostname:

```sh
curl -sI https://api.nuenzo.nl/gezond | grep -iE '^(server|cf-ray)'
curl -sI https://dagwijzer.driezie.studio/gezond | grep -iE '^(server|cf-ray)'
curl -sI https://tempelaar.driezie.studio | grep -iE '^(server|cf-ray)'
# De zijdeur: antwoordt Traefik zonder Cloudflare?
curl -skI --resolve api.nuenzo.nl:443:46.225.233.177 https://api.nuenzo.nl/gezond | head -1
```

In het Cloudflare-dashboard, per zone (nuenzo.nl, driezie.studio):

- DNS: staat elk van de drie records op **Proxied** (oranje wolk) of **DNS only**?
- SSL/TLS, Overview: welke modus (Flexible, Full, Full (strict))?
- Security: staat Bot Fight Mode aan? (De publiceerstap uit GitHub Actions en Google's agendameldingen gaan
  hier al doorheen.)

Controle: Jelte bevestigt welke hub-hostname in oma's fotolijst en tablet staat (`hubUrl` in
`kiosk/config.local.json`).

**Let op, de fotolijst draait Android 6.** Staat de hostname van de fotolijst nu op *DNS only*, dan heeft die
lijst nog nooit een certificaat van Cloudflare gezien. Oude Android-versies vertrouwen niet elke nieuwe
certificaatketen. Dan eerst met de testlijst (`config.testlijst.json`) proberen op een hostname die wel via
Cloudflare loopt, voordat oma's lijst omgaat. Staat hij al op *Proxied*, dan werkt het al.

---

## Stap 1. De hub voorbereiden (code, instelling staat uit)

Een nieuwe instelling `ACHTER_CLOUDFLARE`, standaard uit; zolang hij uit staat, verandert er niets. Met
`ACHTER_CLOUDFLARE=aan` neemt `clientIp()` in `hub/src/http.js` het adres uit `Cf-Connecting-IP` (dat zet
Cloudflare zelf; de beller kan het niet vervalsen zolang alles via Cloudflare loopt). Ontbreekt die kop, dan
geldt het oude gedrag. Ook de hartslag van het scherm (`routes/screen.js`, `t.info.ip`) gebruikt dan
`clientIp()` in plaats van de ruwe `X-Forwarded-For`.

```js
export function clientIp(req) {
  if (config.behindCloudflare) {
    const cf = String(req.headers['cf-connecting-ip'] || '').trim();
    if (cf) return cf;
  }
  const parts = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(req.socket.remoteAddress || '');
}
```

**Nooit aanzetten zolang de zijdeur open is**: dan kan iedereen die rechtstreeks naar de server gaat een eigen
`Cf-Connecting-IP` meesturen en zo om de remmen heen. Aanzetten gebeurt pas in stap 6.

Test: `node hub/test/cloudflare-adres.mjs`. Met de instelling uit telt de kop niet; met de instelling aan telt
hij, en zonder kop valt de hub terug op `X-Forwarded-For`.

Deze code gaat mee met een gewone deploy van oma's hub: na Jelte's "deploy", met eerst een backup van `/data`
op tempelaar, zoals altijd.

---

## Stap 2. Origincertificaten in Traefik op tempelaar

Wat Jelte doet in Cloudflare, per zone (nuenzo.nl en driezie.studio; één certificaat per zone):

1. SSL/TLS, Origin Server, **Create Certificate**.
2. Sleutel RSA (2048), hostnamen `nuenzo.nl, *.nuenzo.nl` (en `driezie.studio, *.driezie.studio`),
   geldigheid 15 jaar.
3. Certificaat en privésleutel in PEM-vorm bewaren (de sleutel toont Cloudflare maar één keer).

Wat ik doe op tempelaar (Jelte plakt de inhoud zelf in de bestanden):

```sh
mkdir -p /data/coolify/proxy/certs && cd /data/coolify/proxy/certs
# nuenzo.cert, nuenzo.key, driezie.cert, driezie.key: inhoud plakken met nano
chmod 600 *.key
```

In Coolify, Servers, tempelaar, Proxy, **Dynamic Configuration**, nieuw bestand `origin-certs.yaml`:

```yaml
tls:
  certificates:
    - certFile: /traefik/certs/nuenzo.cert
      keyFile: /traefik/certs/nuenzo.key
    - certFile: /traefik/certs/driezie.cert
      keyFile: /traefik/certs/driezie.key
```

**Alleen als alle drie de records op Proxied staan** (stap 0). Een origincertificaat wordt alleen door Cloudflare
vertrouwd, niet door browsers of door de fotolijst. Staat een record op *DNS only*, dan krijgt wie die hostname
opent direct een certificaatfout. Zet zo'n record dan eerst op Proxied en controleer of alles werkt (zie de
waarschuwing over Android 6 in stap 0). Dat is een eigen stap.

Ook de SSL/TLS-modus moet **Full** of **Full (strict)** zijn; beide nemen een origincertificaat aan. Bij
Flexible praat Cloudflare gewone http met de server; dan eerst naar Full (strict).

Via Cloudflare verandert er dan niets voor bezoekers. Via de zijdeur zien ze voortaan een certificaatfout;
dat is geen verlies, want die weg gaat in stap 5 dicht.

Een wildcard dekt bij het gratis plan één niveau (`dagwijzer.driezie.studio` wel, `a.b.driezie.studio` niet).
Alle hostnamen op tempelaar zijn één niveau diep.

Controle:
- `docker logs coolify-proxy --since 5m` toont geen fout over de certificaten.
- `curl -sI https://api.nuenzo.nl/gezond` geeft nog steeds 200 (via Cloudflare).

Terug: het bestand `origin-certs.yaml` weghalen in Coolify. Traefik gebruikt dan weer Let's Encrypt.

---

## Stap 3. Tunnel en cloudflared op tempelaar

Wat Jelte doet in Cloudflare: Networking, Tunnels, **Create tunnel**, naam `tempelaar`, type Docker. Uit het
getoonde `docker run`-commando alleen het token bewaren (begint met `eyJ`).

Wat ik doe in Coolify: in het project van tempelaar **+ New**, dienst **Cloudflared**. Jelte zet het token in
de omgevingsvariabele die de dienst vraagt. Dan deployen. Het standaardsjabloon draait met host-netwerk, dus
`localhost` is de server zelf, waar Traefik op 443 luistert.

Er wordt nog niets omgezet: zolang er geen route is, gaat er geen verkeer door de tunnel.

Controle:
- In Cloudflare staat de tunnel op **Healthy**.
- `docker ps` op tempelaar: alle containers hebben dezelfde starttijd als voor de stap, plus de nieuwe
  cloudflared-container.

Terug: de Cloudflared-dienst in Coolify stoppen en weghalen, de tunnel in Cloudflare verwijderen.

---

## Stap 4. Hostnamen één voor één naar de tunnel

Volgorde: eerst `tempelaar.driezie.studio` (geen schermen erachter), dan `api.nuenzo.nl`, dan
`dagwijzer.driezie.studio`. De hostname van oma's fotolijst gaat als laatste (zie stap 0).

Per hostname, in Cloudflare:

1. DNS, Records: het bestaande A-record (naar 46.225.233.177) **verwijderen**. Cloudflare maakt geen
   tunnelrecord aan zolang er al een record met die naam bestaat.
2. Tunnel `tempelaar`, Configure, Routes, **Add route**, type *Published Application*:
   - Subdomain en Domain: de hostname (geen `*`: liever precies weten wat erdoor gaat).
   - Path: leeg.
   - Service URL: `https://localhost:443`.
   - Additional application settings, TLS, **Origin Server Name**: de hostname zelf (bijvoorbeeld
     `api.nuenzo.nl`). **Disable TLS certificate verification** blijft uit.
3. Cloudflare maakt een CNAME naar `<tunnel-id>.cfargotunnel.com`, Proxied. Staat dat record er na een
   minuut niet, dan zelf aanmaken (zie Coolify-docs, *Known issues*).

Tussen het weghalen van het A-record en het nieuwe CNAME ligt hooguit een minuut. Schermen en app houden
hun WebSocket open, of verbinden daarna opnieuw (pauze 2 seconden, oplopend).

**Let op, de rem op inloggen**: vanaf deze stap komen alle bezoekers voor Traefik vanaf hetzelfde adres
(cloudflared op de server zelf). De rem op inloggen en koppelen (5 pogingen per 10 minuten per adres) geldt
dan voor iedereen samen. Stap 5 en 6 daarom in dezelfde sessie doen.

Controle, per hostname:
- `curl -sI https://<hostname>/gezond` geeft 200, met `server: cloudflare` en een `cf-ray`.
- Na `api.nuenzo.nl` en `dagwijzer.driezie.studio`: inloggen op de beheerpagina werkt; `GET /api/beheer/status`
  toont scherm en fotolijst `verbonden: true` (WebSocket `/stroom` werkt via de tunnel).
- App op 4G: status, foto sturen, bericht sturen, live meekijken.
- `python kiosk/publiceer.py` kan de status lezen (of de volgende run van GitHub Actions slaagt).
- Een nieuwe afspraak in Google Agenda staat binnen een minuut op de fotolijst.
- Foto's uploaden via de familielink (`/stuur#...`) werkt.

Terug, per hostname: de route in de tunnel weghalen, het CNAME weghalen en het A-record naar
46.225.233.177 (Proxied) terugzetten. Stap 2 blijft dan staan; via Cloudflare werkt het origincertificaat ook
zonder tunnel, mits SSL/TLS-modus Full of Full (strict).

---

## Stap 5. Poort 80 en 443 dicht op tempelaar

Wat ik doe in de Hetzner-console: Firewalls, `beheer-tempelaar` (id 12399619), de regels voor TCP 80,
TCP 443 en UDP 443 weghalen. Er blijven over: TCP 22 (Coolify, thuis, hoofdserver) en ICMP.

UDP 443 (HTTP/3) is niet meer nodig: bezoekers praten HTTP/3 met Cloudflare, niet met de server.

Controle, in deze volgorde:
1. De zijdeur: `curl -skI --resolve api.nuenzo.nl:443:46.225.233.177 https://api.nuenzo.nl/gezond` loopt vast
   op een time-out.
2. Alle controles van stap 4 nog een keer, voor alle drie de hostnamen.
3. Coolify, Servers, tempelaar, **Validate Server**: groen. De webterminal opent.
4. Home Assistant toont de statistieken van tempelaar nog (SSH, dus onveranderd).
5. Oma's fotolijst en tablet blijven online (beheerpagina) en volgen een nieuw bericht binnen een seconde.

Terug: de drie regels weer toevoegen (TCP 80, TCP 443, UDP 443, bron iedereen). Werkt direct.

---

## Stap 6. De hub het echte adres laten lezen

Wat ik doe in Coolify bij dagwijzer-nuenzo: `ACHTER_CLOUDFLARE=aan` en opnieuw deployen (na Jelte's
"deploy", met eerst een backup van `/data`).

Alleen na stap 5: zonder dichte zijdeur is de kop te vervalsen.

Controle:
- Beheerpagina: bij het scherm staat oma's eigen adres bij de hartslag, niet een 172.x of 127.0.0.1.
- Vijf keer een fout wachtwoord vanaf de telefoon op 4G: de telefoon krijgt de rem, de pc thuis kan nog
  gewoon inloggen.
- Koppelen in de buurt: telefoon op oma's wifi vindt het scherm; op 4G niet.

Terug: `ACHTER_CLOUDFLARE` weghalen en opnieuw deployen.

---

## Stap 7. Opruimen

- `FIREWALL.md` bijwerken: tempelaar laat alleen nog 22 en ICMP binnen; websites lopen via de tunnel.
- Traefik kan voor deze hostnamen nog proberen Let's Encrypt te vernieuwen, en dat mislukt nu poort 80 dicht
  is. Dat is onschuldig: Traefik gebruikt het origincertificaat. Nakijken in `docker logs coolify-proxy` of
  het voorkomt; zo ja, alleen noteren, niets aan veranderen.
- Over twee weken nakijken: draait cloudflared nog (Cloudflare toont *Healthy*), en zijn er in Cloudflare,
  Security, Events geen geblokkeerde verzoeken van de schermen of van GitHub Actions.

---

## Stap 8. De hoofdserver (later, eigen beslissing)

Zelfde aanpak, maar eerst dit voorwerk:

| Wat | Waarom |
|---|---|
| Alle domeinen als zone in Cloudflare | Een tunnel werkt alleen voor domeinen waarvan Cloudflare de DNS doet. Nakijken voor webwel.nl, huchie.nl en buroloopbaan (bij klantdomeinen eerst de eigenaar vragen). |
| `*.sslip.io` vervangen | sslip.io-namen kunnen niet door een tunnel. Eigen namen geven, bijvoorbeeld onder driezie.studio. De Supabase van Pootpad zit in de Pootpad-app ingebakken: eerst een app-update met het nieuwe adres uitbrengen en wachten tot oude versies weg zijn, anders vallen die om. |
| Hostnamen met twee niveaus | Een gratis origincertificaat dekt `*.driezie.studio`, niet `x.y.driezie.studio`. Zulke namen eerst platslaan. |
| Home Assistant | ha.driezie.studio werkt via de tunnel (WebSockets gaan mee). De companion-app en de site-monitor nalopen. |

Pas als alles via de tunnel loopt, gaan 80 en 443 dicht in `beheer-hoofdserver`. Tot dan blijft de zijdeur
daar open, maar oma's hub zit op een andere server.

---

## Valkuilen

- **Uploadgrens**: Cloudflare (gratis) neemt verzoeken tot 100 MB aan. Foto's (1600 px) en `www.zip` blijven
  daar ver onder; `kiosk.apk` nakijken (`kiosk/uit/`). Dit geldt nu al als de proxy aanstaat.
- **Stille verbindingen**: Cloudflare sluit een WebSocket na 100 seconden stilte. De hub pingt elke 25 seconden
  en de lange wacht (`/api/tablet/wacht`) duurt hooguit 25 seconden; dat past.
- **cloudflared valt uit**: dan zijn de sites onbereikbaar tot hij weer draait. De fotolijst blijft tonen wat
  hij heeft (de pagina's zitten in de kiosk-app). Coolify herstart de container vanzelf; de Coolify-webterminal
  werkt via SSH en blijft dus een terugweg.
- **De tunnel omzeilt de firewall**: wat als route in de tunnel staat, is bereikbaar, ongeacht de
  Hetzner-firewall. Alleen hostnamen toevoegen die publiek horen te zijn; geen wildcard `*`.
- **Geen Coolify-dashboard op de server**: Coolify Cloud draait niet op deze servers, dus de waarschuwing in de
  Coolify-docs over poort 8000 geldt hier niet.

## Terugdraaien in één keer

1. Hetzner-console, `beheer-tempelaar`: regels TCP 80, TCP 443 en UDP 443 (iedereen) terugzetten.
2. Cloudflare, DNS: de CNAME-records naar de tunnel vervangen door A-records naar 46.225.233.177, Proxied.
3. Coolify: `ACHTER_CLOUDFLARE` weghalen en deployen; de Cloudflared-dienst stoppen.

Het origincertificaat mag blijven staan, zolang de records op Proxied staan en de SSL/TLS-modus Full of
Full (strict) is.

## Beslissen voor we beginnen

- Tweestapsverificatie aan op Cloudflare, Hetzner, Coolify en GitHub?
- Welke hub-hostname gebruikt oma's fotolijst, en staat die nu op Proxied?
- Stap 1 (hubcode) eerst in een eigen sessie bouwen en testen, of meenemen in deze?
