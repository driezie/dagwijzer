// Test pairing from scratch, as often as you like: a fresh local hub, the photo frame on USB back on its welcome page,
// and the app in Expo Go against that hub. Nothing here talks to a live hub.
//
//   node kiosk/koppeltest.mjs               start the test hub (port 5280) and put the frame back at the start
//   node kiosk/koppeltest.mjs --installeer  first build and install the kiosk app for this hub (kiosk/config.koppeltest.json)
//
// Keys while it runs: r = everything from the start (empty hub, frame back), l = only the frame back, q = stop.
// The frame needs root (the Denver Frameo has it) to wipe the kiosk app's own data; the device owner role stays.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIOSK_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(KIOSK_DIR);
const HUB_DIR = path.join(ROOT, 'hub');
const CONFIG = JSON.parse(fs.readFileSync(path.join(KIOSK_DIR, 'config.koppeltest.json'), 'utf8'));
const HUB_URL = CONFIG.hubUrl.replace(/\/$/, '');
const HUB_PORT = Number(new URL(HUB_URL).port);
const PAGES_PORT = HUB_PORT + 1;
const EXPO_PORT = 8120;
const PKG = 'nl.dagwijzer.kiosk';
const DATA_DIR = `/data/data/${PKG}`;
const BACKUP_DIR = '/data/local/tmp/koppeltest-kopie';  // the frame's own data from before the first test (its old key)
const ADB = process.env.ADB || path.join(process.env.LOCALAPPDATA || '', 'dagwijzer-bouw', 'sdk', 'platform-tools', 'adb.exe');

const say = (t) => console.log(`\x1b[36m›\x1b[0m ${t}`);
const warn = (t) => console.log(`\x1b[33m!\x1b[0m ${t}`);

// ── adb ──
const adb = (...args) => spawnSync(ADB, args, { encoding: 'utf8' });
const su = (cmd) => adb('shell', `su -c '${cmd}'`);
function frameConnected() {
  if (!fs.existsSync(ADB)) { warn(`adb niet gevonden op ${ADB}`); return false; }
  const r = adb('devices');
  return (r.stdout || '').split('\n').slice(1).some((l) => /\tdevice\s*$/.test(l));
}
function installedVersionCode() {
  const m = /versionCode=(\d+)/.exec(adb('shell', 'dumpsys', 'package', PKG).stdout || '');
  return m ? Number(m[1]) : 0;
}

// Before the first wipe, keep the frame's own data (with the key it had for another hub), so it can go back later
function backupOnce() {
  const r = su(`if [ -d ${BACKUP_DIR} ]; then echo al; elif [ -d ${DATA_DIR}/shared_prefs ]; then cp -r ${DATA_DIR}/shared_prefs ${BACKUP_DIR} && chmod 700 ${BACKUP_DIR} && echo kopie; else echo leeg; fi`);
  const out = (r.stdout || '').trim();
  if (out === 'kopie') say(`Eigen gegevens van de lijst bewaard in ${BACKUP_DIR} (alleen root kan erbij)`);
}

// The hub the installed kiosk app talks to (its built-in config.json). Python reads the zip, as bouw.py needs it anyway.
function installedHubUrl() {
  const r = adb('shell', 'pm', 'path', PKG);
  const apk = (/package:(\S+)/.exec(r.stdout || '') || [])[1];
  if (!apk) return '';
  const tmp = path.join(os.tmpdir(), `koppeltest-${process.pid}.apk`);
  // MSYS_NO_PATHCONV: Git Bash would otherwise turn the device path into a Windows path
  spawnSync(ADB, ['pull', apk, tmp], { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  const python = process.platform === 'win32' ? 'python' : 'python3';
  const py = spawnSync(python, ['-c', 'import sys,zipfile,json;print(json.loads(zipfile.ZipFile(sys.argv[1]).read("assets/config.json")).get("hubUrl",""))', tmp], { encoding: 'utf8' });
  fs.rmSync(tmp, { force: true });
  return (py.stdout || '').trim().replace(/\/$/, '');
}

// Back to the very start: the kiosk app forgets its key, the page's storage and any downloaded page, then starts again.
// Without a key the app opens welkom.html (config "aanmelden": true). Only when the app talks to this test hub: wiping an
// app built for a live hub would make the frame sign up there as a new screen.
function resetFrame() {
  if (!frameConnected()) { warn('Geen fotolijst via USB gevonden. Sluit hem aan, zet hem aan en druk op l.'); return false; }
  const target = installedHubUrl();
  if (target !== HUB_URL) {
    warn(`De kiosk-app op de lijst praat met ${target || 'een onbekende hub'}, niet met deze testhub. Niets gewist.`);
    warn('Installeer eerst de testversie: node kiosk/koppeltest.mjs --installeer');
    return false;
  }
  backupOnce();
  // The kiosk app is the home screen, so Android starts it again right after a stop. Stop first and the new copy could
  // read the old settings before rm, keep the key in memory and write it back seconds later. So: wipe, stop, wipe
  // again, start, and only call it clean when no key came back a few seconds after the start; else once more
  // (pm clear is not allowed: the kiosk is the device owner).
  const dirs = ['shared_prefs', 'app_webview', 'files', 'cache'].map((d) => `${DATA_DIR}/${d}`).join(' ');
  const sleutelWeg = `grep -q sleutel ${DATA_DIR}/shared_prefs/dagwijzer.xml 2>/dev/null && echo nog || echo schoon`;
  let schoon = false, r = {};
  for (let poging = 0; poging < 4 && !schoon; poging++) {
    r = su(`rm -rf ${dirs}; am force-stop ${PKG}; rm -rf ${dirs}; sleep 2; am force-stop ${PKG}; rm -rf ${dirs}; ` +
      `am start -n ${PKG}/.Hoofd >/dev/null; sleep 6; ${sleutelWeg}`);
    schoon = (r.stdout || '').includes('schoon');
  }
  if (!schoon) { warn(`Wissen lukte niet: ${(r.stdout || '') + (r.stderr || '')}`.trim()); return false; }
  say('Fotolijst staat weer aan het begin (welkomstscherm)');
  return true;
}

// ── Build and install the kiosk app for this test hub ──
function mainCheckout() {
  const r = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0 ? path.dirname(path.resolve(ROOT, r.stdout.trim())) : ROOT;
}
function install() {
  if (!frameConnected()) { warn('Geen fotolijst via USB gevonden.'); process.exit(1); }
  const code = Math.max(installedVersionCode() + 1, CONFIG.versieCode);
  // The same signing key as the app on the frame, or Android refuses the update (a worktree has no kiosk/sleutel)
  const key = [path.join(KIOSK_DIR, 'sleutel', 'dagwijzer.keystore'), path.join(mainCheckout(), 'kiosk', 'sleutel', 'dagwijzer.keystore')].find((f) => fs.existsSync(f));
  if (!key) { warn('Ondertekeningssleutel kiosk/sleutel/dagwijzer.keystore niet gevonden.'); process.exit(1); }
  say(`Kiosk-app bouwen voor ${HUB_URL} (versionCode ${code})`);
  const python = process.platform === 'win32' ? 'python' : 'python3';
  const b = spawnSync(python, ['bouw.py', '--config', 'config.koppeltest.json'], { cwd: KIOSK_DIR, stdio: 'inherit', env: { ...process.env, VERSIE_CODE: String(code), KIOSK_SLEUTEL: key } });
  if (b.status !== 0) process.exit(1);
  backupOnce();
  const r = adb('install', '-r', path.join(KIOSK_DIR, 'uit-koppeltest', 'dagwijzer-kiosk.apk'));
  if (!/Success/.test(r.stdout || '')) { warn(`Installeren lukte niet: ${(r.stdout || '') + (r.stderr || '')}`.trim()); process.exit(1); }
  say('Geïnstalleerd');
}

// ── The test hub: hub/ from this checkout, empty data each round, new screens allowed ──
let hub = null, dataDir = null;
const secret = () => Array.from({ length: 32 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
function startHub() {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'koppeltest-'));
  hub = spawn(process.execPath, ['server.js'], {
    cwd: HUB_DIR, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(HUB_PORT), VNC_POORT: String(HUB_PORT + 2), DATA_MAP: dataDir,
      TABLET_TOKEN: secret(), BEHEER_WACHTWOORD: secret(), LIJST_TOKEN: '', LIJST_TEST_TOKEN: '', UPDATE_TOKEN: '', RESEND_API_KEY: '',
      MELDING_AAN: '', VNC_WACHTWOORD: '', EXPO_ACCESS_TOKEN: '', AGENDA_ICAL_URL: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
      PUBLIEKE_URL: HUB_URL, APP_DEV: 'aan', NIEUWE_SCHERMEN: 'aan' },
  });
  const show = (d) => String(d).split('\n').filter(Boolean).forEach((l) => console.log(`\x1b[90mhub │ ${l}\x1b[0m`));
  hub.stdout.on('data', show); hub.stderr.on('data', show);
}
async function stopHub() {
  if (!hub) return;
  const h = hub; hub = null;
  await new Promise((ok) => { h.once('exit', ok); h.kill(); });
  fs.rmSync(dataDir, { recursive: true, force: true });
}
async function hubUp() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${HUB_PORT}/gezond`)).ok) return true; } catch { /* not yet */ }
    await new Promise((ok) => setTimeout(ok, 100));
  }
  return false;
}

// ── The screen pages for a look in a browser on this pc (welkom.html?hub=…, wit.html) ──
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json' };
function servePages() {
  http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'welkom.html';
    const file = path.normalize(path.join(ROOT, rel));
    const allowed = /^[a-z-]+\.html$/.test(rel) || /^(shared|img)\//.test(rel);
    if (!allowed || !file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    fs.createReadStream(file).pipe(res);
  }).listen(PAGES_PORT, '0.0.0.0');
}

const portFree = (port) => new Promise((ok) => { const s = net.createServer().once('error', () => ok(false)).listen(port, () => s.close(() => ok(true))); });
function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a.address);
}

async function main() {
  if (process.argv.includes('--installeer')) install();
  for (const p of [HUB_PORT, PAGES_PORT]) if (!(await portFree(p))) { warn(`Poort ${p} is bezet. Stop wat daar draait en probeer opnieuw.`); process.exit(1); }
  const host = new URL(HUB_URL).hostname;
  if (!lanAddresses().includes(host)) warn(`Deze pc heeft niet het adres ${host} (wel: ${lanAddresses().join(', ')}). Pas kiosk/config.koppeltest.json aan en installeer opnieuw.`);

  startHub();
  if (!(await hubUp())) { warn('De testhub start niet.'); process.exit(1); }
  servePages();
  resetFrame();
  console.log(`
  Testhub        ${HUB_URL}  (leeg, nieuwe schermen aan)
  Lijst op de pc http://localhost:${PAGES_PORT}/welkom.html?hub=${encodeURIComponent(HUB_URL)}
  App in Expo Go cd app; $env:EXPO_PUBLIC_HUB_URL = "${HUB_URL}"; npx expo start --go --lan --port ${EXPO_PORT}

  r  alles opnieuw: lege hub en de lijst terug naar het begin (de app gaat dan zelf terug naar Koppelen)
  l  alleen de lijst terug naar het begin
  q  stoppen
`);

  const stop = async () => { await stopHub(); process.exit(0); };
  process.on('SIGINT', stop);
  if (!process.stdin.isTTY) return;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on('data', async (k) => {
    const key = String(k).toLowerCase();
    if (key === 'q' || key === '\u0003') return stop();
    if (key === 'l') resetFrame();
    if (key === 'r') {
      say('Alles opnieuw');
      await stopHub(); startHub();
      if (await hubUp()) say('Testhub leeg gestart');
      resetFrame();
    }
  });
}

main();
