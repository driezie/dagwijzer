# Firewall op de servers

Stand 18 december 2026. Beide Hetzner-servers hebben een Hetzner Cloud Firewall. SSH staat alleen open voor
Coolify Cloud, Jelte's thuisadres en (op tempelaar) de hoofdserver. Tailscale is geprobeerd en weer
weggehaald op Jelte's verzoek; de firewall is gebleven.

| Firewall | id | Server |
|---|---|---|
| `beheer-tempelaar` | 12399619 | `huchie` (id 180319300), 46.225.233.177: de hub (api.nuenzo.nl) en tempelaar.driezie.studio |
| `beheer-hoofdserver` | 12399719 | `ubuntu-8gb-nbg1-1` (id 146942455), 167.233.152.146: de rest van Coolify en Home Assistant |

## Regels (binnenkomend; uitgaand mag alles)

| Poort | Van |
|---|---|
| TCP 22 | Coolify Cloud: `94.130.40.7`, `94.130.200.236`, `2a01:4f8:13b:234f::/64`, `2a01:4f8:13b:276d::/64` |
| | Jelte thuis: `77.164.220.209` |
| | Alleen tempelaar: `167.233.152.146` (Home Assistant haalt elke minuut statistieken op via SSH, sleutel `ha-stats`) |
| TCP 80, 443 en UDP 443 | iedereen (websites, HTTP/3) |
| ICMP | iedereen (ping) |

Alles wat niet in de lijst staat, is dicht. Daardoor zijn sinds 18 december ook dicht: 5500 (VNC-relay van de
hub, tempelaar) en 8080 (Traefik-dashboard, beide servers). Er draait geen Rust- of Minecraft-server op deze
twee servers; daar zijn dus geen spelpoorten voor nodig.

## Onderhoud

- **Thuisadres veranderd** (SSH loopt vast op een time-out): Hetzner-console, Firewalls, de firewall openen,
  bij de regel voor poort 22 het oude adres vervangen door het nieuwe (op https://ifconfig.me te zien).
  Daarna werkt SSH meteen weer. De Coolify-webterminal werkt intussen gewoon.
- **Coolify verandert zijn adressen**: dan mislukken deploys (de sites blijven draaien). De actuele lijsten
  staan op https://coolify.io/ipv4.txt en https://coolify.io/ipv6.txt (gelinkt vanuit
  https://coolify.io/docs/knowledge-base/server/firewall). Nieuwe adressen bij poort 22 zetten.
- **Een nieuwe publieke poort nodig** (bijvoorbeeld een spelserver): eerst een regel in de firewall,
  anders is hij van buiten onbereikbaar.

## Terugdraaien

Hetzner-console, Firewalls, de firewall openen, bij Applied to de server weghalen. Werkt direct, zonder login
en zonder herstart. Of met de API:
`POST /v1/firewalls/<id>/actions/remove_from_resources` met
`{"remove_from":[{"type":"server","server":{"id":<server-id>}}]}`.

## Nog open

- Wachtwoord-inloggen over SSH staat op beide servers nog aan voor andere gebruikers dan root (root kan alleen
  met een sleutel). Uitzetten met `PasswordAuthentication no` is een eigen stap.
- TCP 80 en 443 staan nog open voor iedereen, dus Traefik is ook zonder Cloudflare bereikbaar. Plan om dat
  dicht te zetten met een Cloudflare Tunnel: `TUNNEL.md`.
