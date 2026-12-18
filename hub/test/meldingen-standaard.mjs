// Default notifications (Jelte, 18 December 2026): only answer, read, new photo and message are on. A new phone starts
// like that, and once every existing phone goes back to it; a choice made after that reset stays.
// Run: node hub/test/meldingen-standaard.mjs
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FOUT'}  ${name} ${ok ? '' : extra}`); };

const ON = { antwoord: true, gelezen: true, storing: false, batterij: false, foto: true, agenda: false, slaap: false, bericht: true, meekijken: false };
const same = (a, b) => JSON.stringify(Object.keys(b).sort().map((k) => [k, a[k]])) === JSON.stringify(Object.keys(b).sort().map((k) => [k, b[k]]));

const phone = (id, key, notifications) => ({ id, name: id, platform: 'ios', hash: sha256(key), created: 1, lastSeen: 1, pairedBy: 'test',
  push: 'ExponentPushToken[test]', notifications, owner: false });

// Two households on disk: "1" from before the reset (everything on, one phone with its own choice),
// "houd" saved after it (its phone chose storing on and foto off, which must stay)
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-meldingen-'));
const write = (id, state) => {
  fs.mkdirSync(path.join(data, 'households', id), { recursive: true });
  fs.writeFileSync(path.join(data, 'households', id, 'state.json'), JSON.stringify({ version: 1, created: 1, log: [], phones: [], ...state }));
};
write('1', { phones: [
  phone('oud', 'dwa_oud-sleutel-1234567890', { antwoord: true, gelezen: true, storing: true, batterij: true, foto: true }),
  phone('eigen', 'dwa_eigen-sleutel-1234567890', { antwoord: false, gelezen: false, storing: true, batterij: false, foto: false, meekijken: true }),
] });
write('houd', { notificationReset: 1, phones: [phone('gekozen', 'dwa_gekozen-sleutel-1234567890', { ...ON, storing: true, foto: false })] });
fs.writeFileSync(path.join(data, 'households.json'), JSON.stringify({ version: 1, households: [{ id: '1', created: 1 }, { id: 'houd', created: 1 }], pendingScreens: [] }));

const port = await freePort();
const BASE = `http://127.0.0.1:${port}`;
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: 'ignore', env: { ...process.env, PORT: String(port), VNC_POORT: String(await freePort()),
  DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
  PUBLIEKE_URL: BASE, APP_DEV: '' } });
const ik = async (key) => (await (await fetch(BASE + '/api/app/ik', { headers: { Authorization: `Bearer ${key}` } })).json()).apparaat.meldingen;

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/gezond')).ok) break; } catch { /* not up yet */ } await wait(100); }

  console.log('Bestaande telefoons');
  check('telefoon met alles aan gaat naar de standaard', same(await ik('dwa_oud-sleutel-1234567890'), ON), JSON.stringify(await ik('dwa_oud-sleutel-1234567890')));
  check('telefoon met een eigen keuze gaat ook naar de standaard', same(await ik('dwa_eigen-sleutel-1234567890'), ON));
  check('keuze van na de omzetting blijft staan', same(await ik('dwa_gekozen-sleutel-1234567890'), { ...ON, storing: true, foto: false }));
  await wait(500);
  const saved = JSON.parse(fs.readFileSync(path.join(data, 'households', '1', 'state.json'), 'utf8'));
  check('omzetting staat op schijf', saved.notificationReset === 1 && saved.phones.every((p) => same(p.notifications, ON)));
  check('logboek noemt de omzetting', saved.log.some((l) => /Meldingen op alle telefoons naar de standaard/.test(l.text)));

  console.log('Na een herstart');
  const r = await fetch(BASE + '/api/app/push', { method: 'POST', headers: { Authorization: 'Bearer dwa_oud-sleutel-1234567890', 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: 'ExponentPushToken[test]', meldingen: { storing: true } }) });
  check('soort weer aanzetten kan', r.ok && (await r.json()).meldingen.storing === true);
  await wait(600);  // saves are debounced by 300 ms
  hub.kill(); await wait(500);
  const again = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: 'ignore', env: { ...process.env, PORT: String(port), VNC_POORT: String(await freePort()),
    DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', RESEND_API_KEY: '', AGENDA_ICAL_URL: '',
    PUBLIEKE_URL: BASE, APP_DEV: '' } });
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/gezond')).ok) break; } catch { /* not up yet */ } await wait(100); }
    check('omzetting gebeurt maar één keer', (await ik('dwa_oud-sleutel-1234567890')).storing === true);
  } finally { again.kill(); }

  console.log('Nieuwe telefoon');
  const { defaultNotifications, notificationSettings } = await import('../src/notify.js');
  check('nieuwe telefoon krijgt de standaard', same(defaultNotifications(), ON));
  check('soort die een telefoon nooit koos volgt de standaard', same(notificationSettings({ notifications: { antwoord: false } }), { ...ON, antwoord: false }));
} finally {
  hub.kill();
  await wait(300);
  fs.rmSync(data, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} fout` : '\nAlles in orde');
process.exit(failed ? 1 : 0);
