// A message from the family only goes to the screens in its known shape: { van, tekst, tot, opties }, strings of a
// sane length, line breaks kept. The screens show it as text; this keeps odd or oversized values away from them too.
// See also kiosk/test/geen-html.mjs (the screen pages against a hub that sends hostile data). Run: node hub/test/bericht-vorm.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const [port, vncPort] = [await freePort(), await freePort()];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-bericht-vorm-'));
const BASE = `http://127.0.0.1:${port}`;
const FRAME = 'test-lijst-token-1234567890';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const hub = spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), VNC_POORT: String(vncPort),
  DATA_MAP: data, TABLET_TOKEN: 'test-tablet-token-1234567890', BEHEER_WACHTWOORD: 'testwachtwoord', LIJST_TOKEN: FRAME,
  RESEND_API_KEY: '', AGENDA_ICAL_URL: '', PUBLIEKE_URL: BASE, APP_DEV: '', EXPO_PUSH_URL: 'http://127.0.0.1:9/push' } });
let output = ''; hub.stdout.on('data', (d) => { output += d; }); hub.stderr.on('data', (d) => { output += d; });
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FOUT'}  ${name} ${ok ? '' : extra}`); };
const KWAAD = '<img src=x onerror="alert(1)">';

try {
  // The check itself
  const { cleanMessage } = await import('../src/features/messages.js');
  const m = cleanMessage({ van: 'Sanne\u0000\nvan hiernaast', tekst: 'Regel een\nRegel twee\u0007', tot: '2026-12-31', opties: ['Ja', 'Nee'], foto: 'javascript:x', extra: { a: 1 } });
  check('gewoon bericht blijft gelijk', m.tekst === 'Regel een\nRegel twee' && m.tot === '2026-12-31' && m.opties.join() === 'Ja,Nee', JSON.stringify(m));
  check('naam zonder regeleinde of stuurteken', m.van === 'Sanne  van hiernaast', JSON.stringify(m.van));
  check('onbekende velden vallen weg', Object.keys(m).sort().join() === 'opties,tekst,tot,van', Object.keys(m).join());
  const lang = cleanMessage({ van: 'x'.repeat(500), tekst: 'y'.repeat(5000), opties: ['a'.repeat(200), 'b', 'c', 'd', 'e', 'f'] });
  check('lengtes begrensd', lang.van.length === 40 && lang.tekst.length === 1000 && lang.opties.length === 4 && lang.opties[0].length === 80);
  const raar = cleanMessage({ van: { naam: 'x' }, tekst: 'Hoi', tot: `2026-12-31${KWAAD}`, opties: [{ a: 1 }, 7, KWAAD, ''] });
  check('geen objecten of getallen als tekst', raar.van === '' && raar.opties.length === 1 && raar.opties[0] === KWAAD, JSON.stringify(raar));
  check('tot alleen als datum', raar.tot === null);
  let leeg = false; try { cleanMessage({ van: 'Sanne', tekst: '   ' }); } catch { leeg = true; }
  check('bericht zonder tekst geweigerd', leeg);
  let geenObject = false; try { cleanMessage(KWAAD); } catch { geenObject = true; }
  check('een kale tekenreeks is geen bericht', geenObject);

  // Through the hub: what the frame gets
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) break; } catch { /* not up yet */ } await wait(100); }
  const login = await fetch(BASE + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'wachtwoord=testwachtwoord' });
  const Cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const send = (waarde) => fetch(BASE + '/api/beheer/opdracht', { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'bericht', waarde }) });
  const heartbeat = () => fetch(BASE + '/api/tablet/hartslag', { method: 'POST', headers: { Authorization: `Bearer ${FRAME}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pagina: 'wit.html' }) }).then((r) => r.json());
  await heartbeat();  // the frame is known

  check('bericht zonder tekst: 400', (await send({ van: 'Sanne' })).status === 400);
  const r = await send({ van: `Sanne ${KWAAD}`, tekst: `Hoi ${KWAAD}`, opties: ['Ja', { a: 1 }], stiekem: 'nee', tot: 'morgen' });
  check('bericht met vreemde velden: toch verstuurd', r.status === 200);
  const o = ((await heartbeat()).opdrachten || []).find((x) => x.type === 'bericht');
  const w = (o && o.waarde) || {};
  check('lijst krijgt het bericht in de vaste vorm', Object.keys(w).sort().join() === 'opties,tekst,tot,van', JSON.stringify(w));
  check('tekst blijft tekst (het scherm toont hem als tekst)', w.tekst === `Hoi ${KWAAD}` && w.opties.join() === 'Ja' && w.tot === null, JSON.stringify(w));
  const status = await (await fetch(BASE + '/api/beheer/status', { headers: { Cookie } })).json();
  check('beheerpagina ziet hetzelfde bericht', status.laatsteBericht && status.laatsteBericht.tekst === `Hoi ${KWAAD}` && !('stiekem' in status.laatsteBericht),
    JSON.stringify(status.laatsteBericht));
} catch (e) { failed++; console.log(e, output); }
hub.kill();
console.log(failed ? `${failed} FOUT` : 'Alles goed');
process.exit(failed ? 1 : 0);
