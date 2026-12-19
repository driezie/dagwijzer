"""Bouwt de Dagwijzer kiosk-app (APK) zonder Gradle: aapt2 → javac → d8 → zipalign → apksigner.

Gebruik:  python bouw.py                            (bouwt kiosk/uit/dagwijzer-kiosk.apk)
          python bouw.py --config config.frameo.json (andere instellingen, uitvoer in kiosk/uit-frameo/)
Vereist:  config.local.json naast dit script (zie config.voorbeeld.json) en de bouwtools in
          %LOCALAPPDATA%/dagwijzer-bouw (JDK 17 + Android build-tools 34 + platform 25).

Ook op Linux (GitHub Actions, zie .github/workflows/kiosk.yml). Daar komen de tools uit:
  JAVA_HOME, ANDROID_SDK_ROOT (of ANDROID_HOME), GSAP_DIST (map met gsap.min.js en ScrollToPlugin.min.js).
VERSIE_CODE overschrijft de versieCode uit config.local.json (de workflow nummert zelf op).
"""
import glob, json, os, re, shutil, subprocess, sys, zipfile

HIER = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HIER)                           # de dagwijzer-map (de website)
WINDOWS = os.name == 'nt'
if WINDOWS and 'LOCALAPPDATA' in os.environ and not os.environ.get('ANDROID_SDK_ROOT'):
    BOUW = os.path.join(os.environ['LOCALAPPDATA'], 'dagwijzer-bouw')
    JDK = glob.glob(os.path.join(BOUW, 'jdk-17*'))[0]
    SDK = os.path.join(BOUW, 'sdk')
    GSAP = os.path.join(BOUW, 'downloads', 'gsap315', 'package', 'dist')
else:
    JDK = os.environ['JAVA_HOME']
    SDK = os.environ.get('ANDROID_SDK_ROOT') or os.environ['ANDROID_HOME']
    GSAP = os.environ['GSAP_DIST']
BT = os.path.join(SDK, 'build-tools', '34.0.0')
ANDROID_JAR = os.path.join(SDK, 'platforms', 'android-25', 'android.jar')
EXE = '.exe' if WINDOWS else ''
BAT = '.bat' if WINDOWS else ''
IN_CI = bool(os.environ.get('CI'))
WERK = os.path.join(HIER, 'werk')
UIT = os.path.join(HIER, 'uit')
# KIOSK_SLEUTEL: the signing key from elsewhere (e.g. a git worktree, which has no kiosk/sleutel of its own)
SLEUTEL = os.environ.get('KIOSK_SLEUTEL') or os.path.join(HIER, 'sleutel', 'dagwijzer.keystore')
MIN_SDK = '23'   # Android 6.0: Galaxy Tab (7.1) and the Denver Frameo frame (6.0.1)


def draai(*cmd, **kw):
    print('›', os.path.basename(cmd[0]), *[c if len(c) < 60 else '…' for c in cmd[1:6]])
    subprocess.run(cmd, check=True, **kw)


def web_bundelen(assets):
    """Kopieert Dagritme met alles wat het nodig heeft, zodat het offline werkt."""
    www = os.path.join(assets, 'www')
    for rel in ['dagritme.html', 'wit.html', 'welkom.html', 'shared/dagwijzer.js', 'shared/qrcode.js', 'shared/stippencode.js', 'shared/koppelbeeld.js', 'shared/base.css', 'shared/fonts/figtree.css', 'shared/fonts/figtree.woff2']:
        doel = os.path.join(www, rel)
        os.makedirs(os.path.dirname(doel), exist_ok=True)
        shutil.copy2(os.path.join(ROOT, rel), doel)
    shutil.copytree(os.path.join(ROOT, 'shared', 'themas'), os.path.join(www, 'shared', 'themas'))
    shutil.copytree(os.path.join(ROOT, 'screen'), os.path.join(www, 'screen'))  # the components of wit.html (screen/core.js)
    shutil.copytree(os.path.join(ROOT, 'img', 'ill'), os.path.join(www, 'img', 'ill'))  # illustrations per moment
    shutil.copytree(os.path.join(ROOT, 'img', 'profiel'), os.path.join(www, 'img', 'profiel'))  # profile picture
    os.makedirs(os.path.join(www, 'vendor'), exist_ok=True)
    for f in ('gsap.min.js', 'ScrollToPlugin.min.js'):
        shutil.copy2(os.path.join(GSAP, f), os.path.join(www, 'vendor', f))

    # In de app: GSAP 3.15.1 lokaal in plaats van de CDN (GSAP 4 bèta + terugval)
    p = os.path.join(www, 'dagritme.html')
    html = open(p, encoding='utf-8').read()
    nieuw, n = re.subn(r'<!-- GSAP 4 is nog bèta.*?</script>\s*<script src="https://cdn\.jsdelivr\.net/npm/gsap@[^"]+/ScrollToPlugin\.min\.js"></script>\s*<script>.*?</script>',
                       '<!-- In de kiosk-app: GSAP 3.15.1 lokaal (werkt offline en op Chrome 71) -->\n'
                       '<script src="vendor/gsap.min.js"></script>\n<script src="vendor/ScrollToPlugin.min.js"></script>',
                       html, flags=re.S)
    if n != 1:
        sys.exit('Kon het GSAP-blok in dagritme.html niet vervangen')
    open(p, 'w', encoding='utf-8').write(nieuw)


def main():
    global UIT
    cfg_naam = 'config.local.json'
    if '--config' in sys.argv:
        cfg_naam = sys.argv[sys.argv.index('--config') + 1]
        # Own output folder, so a variant never overwrites the files publiceer.py sends to the hub
        UIT = os.path.join(HIER, 'uit-' + re.sub(r'^config\.|\.json$', '', os.path.basename(cfg_naam)))
    cfg_pad = os.path.join(HIER, cfg_naam)
    if not os.path.exists(cfg_pad):
        sys.exit(f'{cfg_naam} ontbreekt (kopieer config.voorbeeld.json)')
    cfg = json.load(open(cfg_pad, encoding='utf-8'))
    # "@key" takes that value from config.local.json, so secrets never end up in a committed config
    lokaal_pad = os.path.join(HIER, 'config.local.json')
    for k, v in list(cfg.items()):
        if isinstance(v, str) and v.startswith('@'):
            lokaal = json.load(open(lokaal_pad, encoding='utf-8')) if os.path.exists(lokaal_pad) else {}
            if not lokaal.get(v[1:]):
                sys.exit(f'{k}: "{v[1:]}" ontbreekt in config.local.json')
            cfg[k] = lokaal[v[1:]]
    versie = cfg.get('versie', '1.0')
    code = int(os.environ.get('VERSIE_CODE') or cfg.get('versieCode', 1))
    # Public key for page updates (see updatesleutel.mjs): with it, the app only takes a www.zip signed with
    # Jelte's own key. Without the file the app works as before.
    sleutel_pad = os.path.join(HIER, 'update-sleutel.pub.pem')
    if os.path.exists(sleutel_pad):
        import base64
        pem = open(sleutel_pad, encoding='ascii').read()
        der = base64.b64decode(''.join(l for l in pem.splitlines() if l and not l.startswith('-----')))
        cfg['updateSleutel'] = der.hex()
    else:
        print('Let op: geen update-sleutel.pub.pem, deze app neemt ook niet-ondertekende pagina-updates aan')
    cfg['versieCode'] = code

    shutil.rmtree(WERK, ignore_errors=True)
    os.makedirs(WERK); os.makedirs(UIT, exist_ok=True)
    assets = os.path.join(WERK, 'assets')
    web_bundelen(assets)

    # Versie van de web-bundel: datum + korte controlesom van de inhoud (verandert alleen als er iets verandert)
    import hashlib, time
    h = hashlib.sha256()
    www = os.path.join(assets, 'www')
    for f in sorted(glob.glob(os.path.join(www, '**', '*'), recursive=True)):
        if os.path.isfile(f):
            h.update(os.path.relpath(f, www).replace(os.sep, '/').encode()); h.update(open(f, 'rb').read())
    cfg['wwwVersie'] = time.strftime('%Y%m%d') + '-' + h.hexdigest()[:8]
    json.dump(cfg, open(os.path.join(assets, 'config.json'), 'w', encoding='utf-8'), ensure_ascii=False)

    # Losse update voor de hub (Dagwijzer bijwerken zonder USB)
    with zipfile.ZipFile(os.path.join(UIT, 'www.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
        for f in sorted(glob.glob(os.path.join(www, '**', '*'), recursive=True)):
            if os.path.isfile(f): z.write(f, os.path.relpath(f, www).replace(os.sep, '/'))
    json.dump({'wwwVersie': cfg['wwwVersie'], 'versieCode': code, 'versie': versie, 'updateSleutel': cfg.get('updateSleutel', '')},
              open(os.path.join(UIT, 'versie.json'), 'w', encoding='utf-8'))

    exe = lambda naam: os.path.join(BT, naam.replace('.exe', EXE).replace('.bat', BAT))
    # 1. Resources compileren en de basis-APK linken (manifest + resources + assets)
    draai(exe('aapt2.exe'), 'compile', '--dir', os.path.join(HIER, 'res'), '-o', os.path.join(WERK, 'res.zip'))
    gen = os.path.join(WERK, 'gen'); os.makedirs(gen)
    basis = os.path.join(WERK, 'basis.apk')
    draai(exe('aapt2.exe'), 'link', '-I', ANDROID_JAR, '--manifest', os.path.join(HIER, 'AndroidManifest.xml'),
          '-A', assets, '--java', gen, '--min-sdk-version', MIN_SDK, '--target-sdk-version', '25',
          '--version-code', str(code), '--version-name', versie, '-o', basis, os.path.join(WERK, 'res.zip'))

    # 2. Java compileren (Java 8 voor Android 7.1)
    klassen = os.path.join(WERK, 'klassen'); os.makedirs(klassen)
    bronnen = glob.glob(os.path.join(HIER, 'src', '**', '*.java'), recursive=True) + glob.glob(os.path.join(gen, '**', '*.java'), recursive=True)
    # --release 8: Java-standaardklassen van de JDK zelf; android.jar alleen voor de Android-API.
    # (Het oude platform 25 mist klassen die javac nodig heeft voor lambda's; d8 zet ze daarna om.)
    draai(os.path.join(JDK, 'bin', 'javac' + EXE), '--release', '8', '-encoding', 'UTF-8',
          '-classpath', ANDROID_JAR, '-d', klassen, *bronnen)

    # 3. Naar Android-bytecode (dex)
    env = dict(os.environ, JAVA_HOME=JDK, PATH=os.path.join(JDK, 'bin') + os.pathsep + os.environ['PATH'])
    dex = os.path.join(WERK, 'dex'); os.makedirs(dex)
    draai(exe('d8.bat'), '--release', '--min-api', MIN_SDK, '--lib', ANDROID_JAR, '--output', dex,
          *glob.glob(os.path.join(klassen, '**', '*.class'), recursive=True), env=env)

    # 4. dex toevoegen, uitlijnen en ondertekenen
    with zipfile.ZipFile(basis, 'a', zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(dex, 'classes.dex'), 'classes.dex')
    uitgelijnd = os.path.join(WERK, 'uitgelijnd.apk')
    draai(exe('zipalign.exe'), '-f', '-p', '4', basis, uitgelijnd)

    if not os.path.exists(SLEUTEL) and IN_CI:
        # Nooit een nieuwe sleutel in de cloud: met een andere sleutel kan de tablet de app niet meer bijwerken
        sys.exit('kiosk/sleutel/dagwijzer.keystore ontbreekt (GitHub-secret KIOSK_KEYSTORE_B64)')
    if not os.path.exists(SLEUTEL):
        os.makedirs(os.path.dirname(SLEUTEL), exist_ok=True)
        draai(os.path.join(JDK, 'bin', 'keytool' + EXE), '-genkeypair', '-keystore', SLEUTEL, '-alias', 'dagwijzer',
              '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass', 'dagwijzer', '-keypass', 'dagwijzer',
              '-dname', 'CN=Dagwijzer kiosk')
    apk = os.path.join(UIT, 'dagwijzer-kiosk.apk')
    draai(exe('apksigner.bat'), 'sign', '--ks', SLEUTEL, '--ks-pass', 'pass:dagwijzer', '--ks-key-alias', 'dagwijzer',
          '--min-sdk-version', MIN_SDK, '--out', apk, uitgelijnd, env=env)
    draai(exe('apksigner.bat'), 'verify', '--min-sdk-version', MIN_SDK, apk, env=env)
    print(f'\nKlaar: {apk} ({os.path.getsize(apk) // 1024} KB), versie {versie} ({code})')


if __name__ == '__main__':
    main()
