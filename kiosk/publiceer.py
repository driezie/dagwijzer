"""Stuurt een update naar de hub; de tablet haalt hem binnen een halfuur op (of direct na "Nu zoeken naar update").

Gebruik:  python publiceer.py           → alleen Dagwijzer (www.zip)
          python publiceer.py --app     → ook de kiosk-app (apk), als de versieCode hoger is
          python publiceer.py --config config.frameo.json [--app]
                                        → de fotolijst (uit uit-frameo/, kanaal "lijst" op de hub)
          python publiceer.py --config config.testlijst.json --app
                                        → alleen de app van de testlijst (kanaal "testlijst")
          python publiceer.py --config config.nuenzo.json [--app]
                                        → alle schermen die met de app zijn ingesteld (kanaal "nieuw",
                                          zonder sleutel in de app; uit uit-nuenzo/)
Het beheerwachtwoord komt uit DAGWIJZER_BEHEER_WACHTWOORD, of wordt gevraagd.
"""
import getpass, http.cookiejar, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

HIER = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(HIER, 'config.local.json'), encoding='utf-8'))
UIT, KANAAL = os.path.join(HIER, 'uit'), ''
if '--config' in sys.argv:
    naam = re.sub(r'^config\.|\.json$', '', os.path.basename(sys.argv[sys.argv.index('--config') + 1]))
    # Channel per config. Only oma's own frame (config.frameo.json) may use "lijst": that build carries her hub key
    kanalen = {'frameo': 'lijst', 'testlijst': 'testlijst', 'nuenzo': 'nieuw', 'nieuw': 'nieuw'}
    if naam not in kanalen:
        sys.exit(f'Onbekende config {naam}: kies uit ' + ', '.join(kanalen))
    UIT, KANAAL = os.path.join(HIER, 'uit-' + naam), '?kanaal=' + kanalen[naam]
versie = json.load(open(os.path.join(UIT, 'versie.json'), encoding='utf-8'))
hub = cfg['hubUrl'].rstrip('/')

jar = http.cookiejar.CookieJar()
web = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
# The hub sits behind Cloudflare, which refuses the default "Python-urllib" agent with a 403
web.addheaders = [('User-Agent', 'dagwijzer-publiceer/1.0')]
sleutel = cfg.get('updateToken')  # publiceersleutel (zelfde als UPDATE_TOKEN op de hub)
if not sleutel and os.environ.get('CI'):
    sys.exit('Geen "updateToken" in config.local.json (nodig om vanuit GitHub Actions te publiceren)')
if not sleutel:
    ww = os.environ.get('DAGWIJZER_BEHEER_WACHTWOORD') or getpass.getpass('Beheerwachtwoord van de hub: ')
    web.open(hub + '/login', urllib.parse.urlencode({'wachtwoord': ww}).encode())
    if not any(c.name == 'dw_sessie' for c in jar):
        sys.exit('Inloggen bij de hub mislukt')

def stuur(pad, bestand, kop):
    if sleutel:
        kop = dict(kop, Authorization='Bearer ' + sleutel)
    data = open(bestand, 'rb').read()
    # A push to main also redeploys the hub (Coolify), so it can be restarting right now: try again for ~3 minutes
    for poging in range(1, 10):
        try:
            req = urllib.request.Request(hub + pad + KANAAL, data=data, method='POST', headers=kop)
            print(pad, '->', json.loads(web.open(req, timeout=60).read()))
            return
        except urllib.error.HTTPError as e:
            if e.code < 500: raise
            fout = e
        except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
            fout = e
        print(f'{pad}: hub niet bereikbaar ({fout}), poging {poging}; over 20 seconden opnieuw')
        time.sleep(20)
    sys.exit(f'{pad}: hub bleef onbereikbaar')

# An older hub files an unknown channel under the tablet: check that it really knows "nieuw" before sending anything
if KANAAL == '?kanaal=nieuw':
    vraag = urllib.request.Request(hub + '/api/beheer/update' + KANAAL, headers={'Authorization': 'Bearer ' + sleutel} if sleutel else {})
    gekend = json.loads(web.open(vraag, timeout=60).read()).get('kanaal')
    if gekend != 'nieuw':
        sys.exit(f'De hub kent het kanaal "nieuw" nog niet (antwoord: {gekend}); niets verstuurd')

# The test frame takes its page from the photo frame's channel: only its own app goes to its channel
if KANAAL != '?kanaal=testlijst':
    stuur('/api/beheer/update/www', os.path.join(UIT, 'www.zip'), {'X-Versie': versie['wwwVersie']})
if '--app' in sys.argv:
    stuur('/api/beheer/update/apk', os.path.join(UIT, 'dagwijzer-kiosk.apk'),
          {'X-Versie-Code': str(versie['versieCode']), 'X-Versie': versie['versie']})
print('Klaar. De fotolijst werkt zichzelf bij binnen een paar minuten.' if KANAAL else
      'Klaar. De tablet werkt zichzelf bij (direct, of uiterlijk binnen 30 minuten).')
