# Beheer achter Tailscale

Stand 18 december 2026. Dit is een plan; er is nog niets op een server veranderd.

Doel: alleen Jelte komt bij het beheer van de servers en van de hub, en dat gaat via Tailscale.
Wat **niet** verandert: de schermen (Android 6-lijst, tablet) en de telefoons met de app praten zoals nu
met api.nuenzo.nl en dagwijzer.driezie.studio, van overal. Die krijgen geen Tailscale.

Drie onderdelen:

1. SSH op beide Hetzner-servers alleen via Tailscale (plus Coolify Cloud, dat moet blijven werken).
2. De beheerpagina van de hub alleen via Tailscale (`BEHEER_ALLEEN_TAILSCALE=aan`, staat standaard uit).
3. Terugdraaien als het misgaat.

Elke stap op een server doe ik pas na een los "ja" van Jelte voor die stap. Na elke stap eerst controleren,
dan pas de volgende.

---

## Wat Jelte zelf doet

1. **Account** op https://login.tailscale.com (Personal, gratis). Inloggen met een account dat
   tweestapsverificatie heeft (Google, Apple of GitHub). Ik maak geen account en tik geen sleutels in.
2. **Pc**: Tailscale voor Windows installeren (https://tailscale.com/download), inloggen.
3. **iPhone**: Tailscale uit de App Store, inloggen met hetzelfde account. Handig om in nood vanaf de
   telefoon bij de beheerpagina te kunnen.
4. Bij het aanmelden van elke server (stap 1 hieronder) toont de server een inloglink. Die open jij en je
   keurt de server goed. Daarna in de Tailscale-console bij die server **Disable key expiry** aanzetten.
   Anders valt de server na 180 dagen uit het tailnet en kom je er via Tailscale niet meer in.

De API-sleutel van Tailscale (`tskey-api-...`) staat sinds 18 december 2026 in `~/.config/tailscale/api.env`
(lezen met `grep -m1 '^TAILSCALE_API_KEY=' ~/.config/tailscale/api.env | cut -d= -f2-`, nooit `source`, nooit
afdrukken). Daarmee kan ik alleen lezen wat er in het tailnet zit en per server key expiry uitzetten. Een
API-sleutel verloopt na hoogstens 90 dagen; daarna maak je een nieuwe in de Tailscale-console.

De standaard toegangsregels van Tailscale (alles in je tailnet mag bij elkaar) zijn prima zolang alleen
jouw eigen apparaten erin zitten. Deel het tailnet met niemand.

---

## De valkuil: Coolify Cloud gebruikt SSH

Coolify Cloud (app.coolify.io) beheert beide servers via SSH vanaf zijn eigen adressen. Als poort 22 voor
iedereen dichtgaat, kan Coolify niet meer deployen, bouwen of de webterminal openen. Poort 22 moet dus open
blijven voor Coolify en dicht voor de rest.

Coolify publiceert die adressen (stand 18 december 2026):

| | Adres |
|---|---|
| IPv4 | `94.130.40.7`, `94.130.200.236` |
| IPv6 | `2a01:4f8:13b:234f::/64`, `2a01:4f8:13b:276d::/64` |

Bron: https://coolify.io/ipv4.txt en https://coolify.io/ipv6.txt, gelinkt vanuit
https://coolify.io/docs/knowledge-base/server/firewall. Vlak voor stap 3 haal ik beide lijsten opnieuw op;
ze kunnen veranderen. Verandert Coolify ze later, dan kan Coolify de servers niet meer bereiken
(deploys mislukken, de sites zelf blijven draaien). Dan de nieuwe adressen in de firewall zetten.

Voor een server die door Coolify Cloud wordt beheerd, hoeven volgens die pagina alleen 22 (voor Coolify),
80 en 443 open. De poorten 6001 en 6002 gelden alleen voor zelf-gehoste Coolify.

### Waarom een Hetzner Cloud Firewall en geen ufw

- Een Hetzner Cloud Firewall zit buiten de server. Als SSH wegvalt, koppel je hem in de Hetzner-console met
  één klik los, zonder op de server in te loggen en zonder herstart. Dat is de veiligste terugweg.
- ufw op de server raakt de Docker-poorten niet (Docker zet zijn eigen iptables-regels en gaat langs ufw),
  maar ufw met "alles dicht" kan wel de Rust-server of iets anders op de host afsluiten, en terugdraaien
  vraagt dan een login die je net kwijt bent.
- Let op: een Hetzner Cloud Firewall laat **alleen** door wat erin staat. Daarom eerst een lijst van alle
  poorten die nu open zijn (stap 0). Verkeer via Tailscale komt binnen als versleuteld UDP en valt dus niet
  onder de regels voor poort 22.

SSH via Tailscale gaat met de gewone OpenSSH en dezelfde sleutel als nu, maar naar het tailnet-adres van de
server (`ssh root@tempelaar` of `ssh root@100.x.y.z`). Tailscale SSH zelf zetten we niet aan: dan blijft
alles aan de sleutelkant zoals het is.

---

## Stappen per server

Volgorde voorstel: eerst **tempelaar** (CX23, 46.225.233.177: de hub en tempelaar.driezie.studio), want daar
draait geen Rust. Daarna de **hoofdserver** (CX33, 167.233.152.146). Jelte kiest.

Op de hoofdserver geldt bij elke stap: de Rust-server wordt nooit herstart, niets op die server wordt
herstart, en ik draai geen `apt upgrade`. Voor en na elke stap noteer ik het proces-id van de Rust-server;
dat moet gelijk blijven.

### Stap 0. Inventaris (alleen lezen)

Wat ik doe, via de Coolify-webterminal of SSH zoals nu:

```sh
ss -tulpn                                   # welke poorten luisteren, op welk adres
docker ps --format '{{.Names}}\t{{.Ports}}' # welke containerpoorten publiek zijn
grep -Ei '^(Port|PasswordAuthentication|PermitRootLogin)' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/* 2>/dev/null
free -m                                     # ruimte voor tailscaled (ongeveer 30 tot 50 MB)
. /etc/os-release; echo "$PRETTY_NAME"
```

En in de Hetzner-console: hangt er al een Cloud Firewall aan de server?

Controle: Jelte ziet de lijst met poorten en zegt per poort of hij publiek open moet blijven.
Op de hoofdserver horen daar in elk geval de Rust-poorten bij (spel, query, Rust+), en de vraag of RCON
publiek moet blijven of voortaan alleen via Tailscale gaat. Op tempelaar is poort 5500 (VNC-relay) in een
andere sessie al aan het verdwijnen; die nemen we alleen mee als hij op dat moment nog nodig is.

**Uitkomst tempelaar, 18 december 2026** (alleen gelezen, niets veranderd; Hetzner-naam `huchie`,
Ubuntu 24.04 noble, 3,8 GB RAM waarvan 2,5 GB vrij):

| Poort | Wat | Voorstel |
|---|---|---|
| TCP 22 | sshd (root alleen met sleutel; wachtwoord-inloggen staat aan voor andere gebruikers) | Coolify-adressen **en 167.233.152.146** |
| TCP 80, 443 | Traefik (coolify-proxy) | open voor iedereen |
| UDP 443 | Traefik, HTTP/3 | open voor iedereen |
| TCP 5500 | VNC-relay van de hub | dicht (wordt in een andere sessie gesloten) |
| TCP 8080 | coolify-proxy, Traefik-dashboard; antwoordt nu niet | dicht |

- **Let op**: de hoofdserver (167.233.152.146) logt via SSH in op tempelaar voor de statistieken in Home
  Assistant (sleutel `ha-stats`, alleen vanaf dat adres, alleen het commando `ha-stats`). Zonder dat adres in
  de regel voor poort 22 valt die meter weg.
- Er hangt nog geen Cloud Firewall aan tempelaar of aan de hoofdserver. Er bestaat wel een losse firewall
  `rust-server-fw` (id 11416517, aan niets gekoppeld) met de Rust-poorten (UDP 28015 en 28017, TCP 28016,
  28083 en 8099). Die is een goed begin voor de hoofdserver, na de inventaris daar.
- ufw staat uit, iptables laat alles binnen. DNS loopt via systemd-resolved (127.0.0.53).

**Uitkomst hoofdserver, 18 december 2026** (alleen gelezen, niets veranderd; Hetzner-naam `ubuntu-8gb-nbg1-1`,
Ubuntu 26.04 resolute, 7,7 GB RAM waarvan 3 GB vrij, 9 dagen op):

| Poort | Wat | Voorstel |
|---|---|---|
| TCP 22 | sshd (root alleen met sleutel; wachtwoord-inloggen staat aan voor andere gebruikers) | alleen Coolify-adressen |
| TCP 80, 443 | Traefik (coolify-proxy) | open voor iedereen |
| UDP 443 | Traefik, HTTP/3 | open voor iedereen |
| TCP 8080 | coolify-proxy, Traefik-dashboard; antwoordt nu niet | dicht |

- **Er draait geen Rust-server op deze server**, en ook geen Minecraft: geen proces, geen container, geen
  open spelpoorten. Alleen Coolify-apps, Supabase, Home Assistant en databases zonder publieke poort. De
  Rust-poorten uit `rust-server-fw` zijn hier dus niet nodig. Waar de live Rust-server nu draait, staat niet
  op deze twee Hetzner-servers.
- SSH-logins in de afgelopen 7 dagen kwamen alleen van Jelte's thuisadres (sessies op de pc en
  `home-assistant/deploy.sh`) en van Coolify (94.130.40.7 en 94.130.200.236).
- **Let op**: `home-assistant/deploy.sh` doet SSH naar `root@167.233.152.146`. Na stap 3 moet dat het
  tailnet-adres van deze server worden, anders werkt deployen van Home Assistant niet meer.
- De HTTPS-adressen op `*.167.233.152.146.sslip.io` (Supabase van Pootpad, driezie-dash, buroloopbaan)
  lopen via 443 en blijven werken.
- Home Assistant draait hier en logt elke minuut via SSH in op tempelaar; dat is uitgaand verkeer en blijft werken.
- ufw staat uit, iptables laat alles binnen, geen Cloud Firewall gekoppeld. Tailscale heeft pakketten voor
  Ubuntu 26.04 (`resolute`).

### Stap 1. Tailscale op de server

Wat ik doe (pakketbron van Tailscale zelf, alleen dit pakket, geen andere updates):

```sh
curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/$(. /etc/os-release; echo $VERSION_CODENAME).noarmor.gpg \
  -o /usr/share/keyrings/tailscale-archive-keyring.gpg
curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/$(. /etc/os-release; echo $VERSION_CODENAME).tailscale-keyring.list \
  -o /etc/apt/sources.list.d/tailscale.list
apt-get update && apt-get install -y tailscale
tailscale up --hostname=tempelaar --accept-dns=false --ssh=false
```

(Op Debian `ubuntu` vervangen door `debian`; dat blijkt uit stap 0.)

- `--accept-dns=false` is belangrijk: anders zet Tailscale zijn eigen DNS-server in `/etc/resolv.conf`, en die
  kunnen de Docker-containers niet bereiken. Dan werkt DNS in de containers niet meer.
- `tailscale up` toont een inloglink. Die stuur ik door; Jelte opent hem en keurt de server goed, en zet
  daarna **Disable key expiry** aan voor deze server.
- Installeren met `NEEDRESTART_SUSPEND=1`. Ubuntu 24.04 herstart anders na `apt-get install` zelf diensten
  met verouderde bibliotheken, en daar kunnen Docker en containerd bij zitten (dus de hub of Rust).
- `tailscale up` draait op de achtergrond (`nohup ... > /root/tailscale-up.log`), zodat de inloglink uit dat
  logbestand te halen is terwijl hij wacht.
- Hiermee gaat nog niets dicht. Poort 22 blijft gewoon open zoals nu.

Controle:
- Op de pc: `tailscale status` toont de server.
- Op de pc: `ssh root@tempelaar` (of het 100.x-adres) werkt.
- Op de server: `docker ps` toont dezelfde containers als voor de stap; op de hoofdserver hetzelfde Rust-proces-id.
- https://api.nuenzo.nl/gezond geeft `{"ok":true}`.

Terug: `tailscale down`, of `apt-get remove tailscale`. Dat raakt Docker niet.

**Tempelaar, 18 december 2026**: Tailscale 1.106.6 geinstalleerd met `NEEDRESTART_SUSPEND=1`. Containers,
docker en containerd liepen daarna ongewijzigd door (zelfde starttijden), `/etc/resolv.conf` onveranderd,
api.nuenzo.nl/gezond gaf `ok`. Jelte keurde de server goed; tailnet-adres `100.71.249.32`
(`fd7a:115c:a1e0::f836:f921`), naam `tempelaar`. Key expiry uitgezet via de API. Getest vanaf de pc
(`desktop`, 100.74.174.19): `tailscale ping tempelaar` direct via UDP 41641, en `ssh root@100.71.249.32` werkt
met dezelfde Coolify-sleutel. Containers ongewijzigd. Poort 22 staat nog open voor iedereen (stap 3).

**Hoofdserver, 18 december 2026**: Tailscale 1.106.6 geinstalleerd (pakketbron `resolute`) met
`NEEDRESTART_SUSPEND=1`, naam `hoofdserver`. Alle 31 containers hadden daarna dezelfde starttijd, docker en
containerd ongewijzigd, `/etc/resolv.conf` onveranderd; driezie.studio, webwel.nl, huchie.nl en
ha.driezie.studio gaven 200. Jelte keurde de server goed; tailnet-adres `100.86.122.53`
(`fd7a:115c:a1e0::9136:7a36`), naam `hoofdserver`. Key expiry uitgezet via de API. Getest vanaf de pc:
`tailscale ping hoofdserver` direct via UDP 41641, en `ssh root@100.86.122.53` werkt met de Coolify-sleutel.
Containers ongewijzigd. Poort 22 staat nog open voor iedereen (stap 3).

### Stap 2. Coolify-check vooraf

Wat ik doe: in Coolify bij de server op **Validate Server** klikken (of Jelte doet het). Zo weten we dat
Coolify nu werkt, en kunnen we na stap 3 vergelijken.

### Stap 3. Hetzner Cloud Firewall: poort 22 alleen voor Coolify

Wat ik doe in de Hetzner-console (Firewalls, nieuwe firewall `beheer-tempelaar` of `beheer-hoofd`):

| Richting | Protocol | Poort | Bron |
|---|---|---|---|
| in | TCP | 22 | de vier Coolify-adressen hierboven; op tempelaar ook `167.233.152.146/32` (Home Assistant-statistieken) |
| in | UDP | 443 | iedereen (HTTP/3 van Traefik) |
| in | TCP | 80 | iedereen |
| in | TCP | 443 | iedereen |
| in | UDP | 41641 | iedereen (Tailscale direct verbinden; zonder werkt het ook, via een relay) |
| in | ICMP | | iedereen |
| in | ... | ... | elke andere poort uit stap 0 die publiek moet blijven (Rust) |

Uitgaand: niets invullen (alles mag naar buiten). Dan de firewall aan de server koppelen.

Tijdens deze stap blijft er een SSH-sessie via Tailscale open, en een tab met de Hetzner-console.

Controle, in deze volgorde:
1. `ssh root@tempelaar` via Tailscale werkt nog (nieuwe sessie, niet de open sessie).
2. `ssh root@46.225.233.177` (publiek adres) loopt vast op een time-out.
3. Coolify: **Validate Server** is groen, en de webterminal opent.
4. https://api.nuenzo.nl/gezond en https://tempelaar.driezie.studio werken. Oma's lijst blijft online
   (`GET /api/beheer/status`, `lijst.online`).
5. Hoofdserver: driezie.studio, webwel.nl, huchie.nl werken; de Rust-server is te vinden in de serverlijst en
   RCON werkt zoals Jelte het gebruikt; de site-monitor in Home Assistant blijft groen.

Faalt 3, dan de firewall direct loskoppelen en de Coolify-adressen opnieuw nakijken.
Faalt 4 of 5, dan de firewall loskoppelen en de ontbrekende poort uit stap 0 erbij zetten.

**Tempelaar, 18 december 2026, 18:20:42 UTC**: Hetzner-firewall `beheer-tempelaar` (id `12399619`) gekoppeld
aan server `huchie` (id 180319300), met precies de regels hierboven (Coolify-lijsten vlak ervoor opnieuw
opgehaald, ongewijzigd). Gecontroleerd:
- SSH op 46.225.233.177 loopt vast op een time-out; SSH via Tailscale (100.71.249.32) werkt.
- Coolify Validate Server: `reachable` en `usable`, met een SSH-login van 94.130.40.7 na de firewall.
- Home Assistant-statistieken: elke minuut een login van 167.233.152.146, ook na de firewall.
- api.nuenzo.nl en dagwijzer.driezie.studio `/gezond` 200, tempelaar.driezie.studio antwoordt; oma's lijst
  online. Poorten 5500 en 8080 geven van buiten geen antwoord meer.

Terugdraaien: Hetzner-console, Firewalls, `beheer-tempelaar`, bij Applied to de server weghalen. Of met de API:
`POST /v1/firewalls/12399619/actions/remove_from_resources` met `{"remove_from":[{"type":"server","server":{"id":180319300}}]}`.

**Hoofdserver, 18 december 2026, 18:32:07 UTC**: Hetzner-firewall `beheer-hoofdserver` (id `12399719`)
gekoppeld aan server `ubuntu-8gb-nbg1-1` (id 146942455): TCP 22 alleen voor de vier Coolify-adressen, verder
80, 443, UDP 443, UDP 41641 en ICMP. Gecontroleerd:
- SSH op 167.233.152.146 loopt vast op een time-out; SSH via Tailscale (100.86.122.53) werkt.
- Coolify Validate Server: `reachable` en `usable`, met een SSH-login van 94.130.200.236 na de firewall.
- Alle 31 containers dezelfde starttijd. driezie.studio, webwel.nl, huchie.nl, ha.driezie.studio,
  driezie-dash en api.nuenzo.nl geven 200; Supabase van Pootpad antwoordt (401 zonder sleutel, zoals hoort).
- Home Assistant logt na de firewall nog in op tempelaar voor de statistieken. Poort 8080 antwoordt niet meer.
- `home-assistant/deploy.sh` gebruikt nu `root@100.86.122.53` (commit 7e8cd41 in die repo, niet gepusht).
  Deployen van Home Assistant vraagt dus Tailscale aan op de pc.

Terugdraaien: Hetzner-console, Firewalls, `beheer-hoofdserver`, de server weghalen. Of met de API:
`POST /v1/firewalls/12399719/actions/remove_from_resources` met `{"remove_from":[{"type":"server","server":{"id":146942455}}]}`.

### Stap 4 (later, los te beslissen)

Als stap 3 een week goed gaat: in sshd wachtwoord-inloggen uitzetten als dat nog aan staat
(`PasswordAuthentication no`). Dat is een eigen stap met een eigen "ja".

---

## De beheerpagina van de hub

### Hoe het in de hub werkt (branch `claude/tailscale-91ed64`)

Nieuwe instelling `BEHEER_ALLEEN_TAILSCALE`. Staat standaard uit; zolang hij uit staat, verandert er niets.
Met `BEHEER_ALLEEN_TAILSCALE=aan`:

- Inloggen op de beheerpagina (`POST /login`, en Google met `/auth/google`) lukt alleen vanaf een
  tailnet-adres (`100.64.0.0/10` of `fd7a:115c:a1e0::/48`). Van buiten volgt `/?fout=tailscale` en de
  inlogpagina zegt dat beheer alleen via Tailscale werkt.
- De sessiecookie (30 dagen) telt alleen vanaf het tailnet. Een gestolen cookie werkt dus nergens anders.
  Dat geldt ook voor `/live` en `/vnc` en voor Google Agenda koppelen vanaf de beheerpagina.
- **Niet geraakt**: telefoons met hun `dwa_`-sleutel (`/api/app/*`, `/api/beheer/*`, `/live`), Google voor de
  app (`doel=app`) en Agenda koppelen vanuit de app (met kaartje), de schermen (`/api/tablet/*`, `/stroom`),
  `kiosk/publiceer.py` met `UPDATE_TOKEN`, `/k/...`, `/gezond`, `/privacy`, de familielink.
- `GET /api/inlog-opties` geeft er `alleenTailscale` en `viaTailscale` bij. Met `viaTailscale` kun je
  controleren of de hub je tailnet-adres echt ziet, voordat je de instelling aanzet.
- Google-inlog voor de beheerpagina vervalt zolang de instelling aan staat: Google stuurt je altijd terug naar
  het publieke adres, en dat is niet het tailnet. Inloggen gaat dan met `BEHEER_WACHTWOORD`. Staat dat
  wachtwoord niet in Coolify, dan meldt de hub dat bij het starten (hij stopt niet).

Het adres komt uit de laatste waarde van `X-Forwarded-For`, die Traefik zelf toevoegt. Dat is alleen
betrouwbaar zolang de hub uitsluitend via Traefik bereikbaar is, zoals nu (de hubpoort 3000 staat niet
publiek open). Test: `node hub/test/tailscale.mjs`.

### Stap 5. Een beheeradres in het tailnet

De hub moet via het tailnet bereikbaar zijn, anders ziet hij nooit een tailnet-adres. Voorstel:

1. In Cloudflare bij nuenzo.nl een A-record `beheer` naar het tailnet-adres van tempelaar (100.x.y.z),
   **DNS only** (grijze wolk). Dat adres is van buiten onbereikbaar; alleen apparaten in het tailnet komen er.
2. In Coolify bij dagwijzer-nuenzo het domein `http://beheer.nuenzo.nl` toevoegen (http, want Let's Encrypt
   kan een tailnet-adres niet controleren; het verkeer is via Tailscale toch versleuteld).
3. Eerst kijken of nuenzo.nl HSTS met subdomeinen stuurt; dan dwingt de browser https af en werkt http niet.
   Dan een andere naam kiezen of later een certificaat via Tailscale regelen.

**Gekozen, 18 december 2026**: geen record bij Cloudflare, maar de MagicDNS-naam van tempelaar in het tailnet,
`http://tempelaar.taila96487.ts.net`. Die naam bestaat alleen binnen het tailnet (MagicDNS staat aan), dus er
komt geen tailnet-adres in de publieke DNS en Cloudflare blijft onaangeroerd. Gecontroleerd vooraf: nuenzo.nl
en ts.net sturen geen HSTS en staan niet op de preloadlijst; de naam wijst vanaf de pc naar 100.71.249.32, en
Traefik antwoordt daar (nu nog 503, want er is nog geen route). Het domein staat sinds 18 december 2026 in
Coolify bij dagwijzer-nuenzo (naast api.nuenzo.nl en dagwijzer.driezie.studio), met `force_domain_override`
omdat de gestopte oude app `dagwijzer-hub` dagwijzer.driezie.studio ook nog noemt; dat was al zo en is niet
veranderd. Het domein werkt pas na de volgende deploy van oma's hub.

Dit vraagt een deploy van oma's hub. Dus pas na Jelte's "deploy", met eerst een backup van `/data` op
tempelaar, zoals altijd. Deze deploy neemt ook de hubwijziging mee (instelling nog uit).

Controle: op de pc met Tailscale aan `http://tempelaar.taila96487.ts.net/api/inlog-opties` openen. `viaTailscale` moet
`true` zijn. Is het `false` (de hub ziet dan bijvoorbeeld een 172.x-adres van Docker), dan de instelling
**niet** aanzetten en eerst uitzoeken hoe Traefik het adres doorgeeft.

### Stap 6. De instelling aanzetten

In Coolify `BEHEER_ALLEEN_TAILSCALE=aan` zetten en opnieuw deployen (weer na "deploy").

Controle:
- Via Tailscale: inloggen op `http://tempelaar.taila96487.ts.net` met het wachtwoord werkt, de beheerpagina werkt,
  live meekijken werkt.
- Zonder Tailscale (telefoon op 4G, Tailscale uit): https://dagwijzer.driezie.studio toont de melding,
  inloggen lukt niet.
- De app op de telefoon (4G, zonder Tailscale) werkt gewoon: status, foto's, berichten, live meekijken.
- Oma's lijst blijft online; `kiosk/publiceer.py` kan de status lezen.

---

## Terugdraaien

**SSH kwijt na stap 3**
1. Hetzner-console, Firewalls, de firewall loskoppelen van de server. Werkt direct, zonder login, zonder
   herstart. Daarna werkt SSH op het publieke adres weer zoals voorheen.
2. Werkt dat niet: de webconsole van Hetzner (Console-knop bij de server) geeft een scherm op de server zelf.
   Daar is het root-wachtwoord voor nodig. Kent niemand dat, dan kan Hetzner het resetten, maar dat kan een
   herstart vragen. Op de hoofdserver niet doen zonder overleg, want dan gaat de Rust-server ook uit.
3. Coolify zelf (app.coolify.io) zit niet achter Tailscale. De webterminal van Coolify blijft werken zolang
   de Coolify-adressen in de firewall staan, en is dus ook een terugweg.

**Tailscale weg of kapot**: de servers blijven gewoon werken; alleen SSH via Tailscale valt weg. Terug via
stap 1 hierboven (firewall loskoppelen) en daarna `tailscale up` opnieuw.

**Beheerpagina onbereikbaar na stap 6**: in Coolify `BEHEER_ALLEEN_TAILSCALE` weghalen en opnieuw deployen.
Coolify zit niet achter Tailscale, dus dat kan altijd. Schermen en app merken hier niets van.

---

## Beslissen voor we beginnen

- Heeft Jelte het Tailscale-account en de pc en iPhone erin?
- Met welke server beginnen we (voorstel: tempelaar)?
- Moet RCON van de Rust-server publiek blijven, of voortaan alleen via Tailscale?
