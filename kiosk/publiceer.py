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
          python publiceer.py --maak-sleutel
                                        → eenmalig: de sleutel waarmee elke pagina-update ondertekend wordt
Het beheerwachtwoord komt uit DAGWIJZER_BEHEER_WACHTWOORD, of wordt gevraagd.

Elke www.zip gaat ondertekend naar de hub (updatesleutel.mjs, Node). Een app met een publieke sleutel erin
(update-sleutel.pub.pem, zie bouw.py) weigert een pagina zonder geldige handtekening.
"""
import getpass, hashlib, http.cookiejar, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

HIER = os.path.dirname(os.path.abspath(__file__))
ONDERTEKENAAR = os.path.join(HIER, 'updatesleutel.mjs')

if '--maak-sleutel' in sys.argv:
    sys.exit(subprocess.run(['node', ONDERTEKENAAR, 'maak']).returncode)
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

def handtekening(zip_pad):
    """Signature (hex) over version + SHA-256 of the bundle, or '' when this build has no key and none is at hand."""
    sha = hashlib.sha256(open(zip_pad, 'rb').read()).hexdigest()
    publiek = versie.get('updateSleutel', '')
    sleutel_er = bool((os.environ.get('DAGWIJZER_UPDATE_SLEUTEL') or '').strip()) or os.path.exists(
        os.environ.get('DAGWIJZER_UPDATE_SLEUTEL_PAD') or os.path.join(os.path.expanduser('~'), '.config', 'dagwijzer', 'update-sleutel.pem'))
    if not publiek and not sleutel_er:
        print('Let op: pagina niet ondertekend (deze build heeft geen update-sleutel)')
        return ''
    r = subprocess.run(['node', ONDERTEKENAAR, 'onderteken', versie['wwwVersie'], sha, publiek], capture_output=True, text=True)
    if r.returncode != 0:
        # This build only accepts signed pages: sending it unsigned would leave every screen on its old page
        sys.exit('Niet ondertekend, niets verstuurd. ' + r.stderr.strip())
    return r.stdout.strip()

# The test frame takes its page from the photo frame's channel: only its own app goes to its channel
if KANAAL != '?kanaal=testlijst':
    zip_pad = os.path.join(UIT, 'www.zip')
    kop = {'X-Versie': versie['wwwVersie']}
    teken = handtekening(zip_pad)
    if teken:
        kop['X-Handtekening'] = teken
    stuur('/api/beheer/update/www', zip_pad, kop)
if '--app' in sys.argv:
    stuur('/api/beheer/update/apk', os.path.join(UIT, 'dagwijzer-kiosk.apk'),
          {'X-Versie-Code': str(versie['versieCode']), 'X-Versie': versie['versie']})
print('Klaar. De fotolijst werkt zichzelf bij binnen een paar minuten.' if KANAAL else
      'Klaar. De tablet werkt zichzelf bij (direct, of uiterlijk binnen 30 minuten).')
