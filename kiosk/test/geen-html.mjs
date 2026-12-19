// Checks that no text from the hub can run as code on the screen. A fake hub that has been taken over serves the real
// screen pages (dagritme.html, wit.html, welkom.html) together with poisoned data: agenda, routine, message, profile,
// photos, pairing link and the live-view text all carry <img onerror> and attribute break-outs. The pages run in a
// headless Chromium with a stand-in for the kiosk bridge (window.Kiosk) that records every call.
// Passes when no script ran, no bridge call was made, no injected element exists, and the hostile text shows as text.
// Run: node kiosk/test/geen-html.mjs   (Playwright from ../showreel, or set PLAYWRIGHT_PAD to a folder that has it)
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const kandidaten = [process.env.PLAYWRIGHT_PAD, path.join(ROOT, '..', 'showreel'), path.join(ROOT, '..', '..', '..', '..', 'showreel')].filter(Boolean);
let chromium = null;
for (const p of kandidaten) {
  try { chromium = createRequire(path.join(p, 'package.json'))('playwright').chromium; break; } catch { /* try the next */ }
}
if (!chromium) { console.error('FOUT  Playwright niet gevonden; zet PLAYWRIGHT_PAD naar een map met node_modules/playwright'); process.exit(1); }

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FOUT'}  ${name} ${ok ? '' : extra}`); };

// Every payload bumps window.__xss when it runs; the bridge stand-in records calls in window.__brug
const RUN = 'window.__xss=(window.__xss||0)+1';
const IMG = `<img src=x onerror="${RUN}">`;
const BREAK = `"><svg onload="${RUN}"><x y="`;
const KWAAD = `${IMG}${BREAK}'><script>${RUN}</script>`;

const twee = (n) => String(n).padStart(2, '0');
const nu = new Date();
const VANDAAG = `${nu.getFullYear()}-${twee(nu.getMonth() + 1)}-${twee(nu.getDate())}`;

const AGENDA = {
  items: [
    // Fine shape, hostile text: must show, as text
    { id: 'goed-1', titel: `Kapper ${KWAAD}`, locatie: KWAAD, beschrijving: KWAAD, datum: VANDAAG, tijd: '11:00', duur: 30 },
    { id: 'goed-2', titel: `Verjaardag Sam ${IMG} (2013)`, datum: VANDAAG, heleDag: true },
    { id: 'goed-3', titel: `💇 ${BREAK}`, datum: VANDAAG, tijd: '12:00', duur: 30 },
    // Hostile shape: must be left out
    { id: 'slecht-tijd', titel: 'Slechte tijd', datum: VANDAAG, tijd: `11:00${IMG}`, duur: 30 },
    { id: 'slecht-datum', titel: 'Slechte datum', datum: `${VANDAAG}${IMG}`, tijd: '11:30', duur: 30 },
    { id: 'zonder-datum', titel: 'Zonder datum', tijd: '13:00', duur: 30 },
    { id: { kwaad: true }, titel: 'Raar id', datum: VANDAAG, tijd: '14:00', duur: `30${IMG}` },
    null, 'tekst', 42,
  ],
  ritme: [
    { tijd: '09:00', duur: 30, titel: `Koffie ${KWAAD}`, icoon: IMG, hint: KWAAD, dagen: [] },
    { tijd: `10:00"><img src=x onerror="${RUN}">`, duur: 30, titel: 'Slechte routinetijd' },
    { tijd: '15:00', duur: `x${IMG}`, titel: 'Thee', dagen: [`1${IMG}`, 0, 1, 2, 3, 4, 5, 6] },
  ],
  dagdelen: { ochtend: `7${IMG}`, middag: 12, avond: 18, nacht: 22 },
};
const BERICHT = { type: 'bericht', tijd: 1765000000000,
  waarde: { van: `Sanne ${KWAAD}`, tekst: `Hoi ${KWAAD}`, opties: [`Ja ${IMG}`, { kwaad: true }, BREAK], tot: null } };
const FOTOS = { fotos: [
  { id: 'abc123', tekst: KWAAD, van: KWAAD },
  { id: `../../x${IMG}`, tekst: 'slecht id' },
  { id: 'a/b', tekst: 'ook slecht' },
] };

// The fake hub: the screen pages from the repository, and the poisoned API, on one address (no CORS needed)
const verzoeken = [];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  verzoeken.push(url.pathname);
  const json = (j, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  const p = url.pathname;
  if (p === '/health') return json({ ok: true });
  if (p === '/api/tablet/agenda') return json(AGENDA);
  if (p === '/api/tablet/hartslag') return json({ opdrachten: [BERICHT], meekijken: `Jelte ${KWAAD}` });
  if (p === '/api/tablet/wacht') return json({}, 404);
  if (p === '/api/tablet/profiel') return json({ naam: `Oma ${KWAAD}`, foto: false, versie: `1${IMG}` });
  if (p === '/api/tablet/fotos') return json(FOTOS);
  if (p === '/api/tablet/koppelcode') return json({ code: `ABCD-${IMG}`, link: `javascript:${RUN}`, verloopt: Date.now() + 600000 });
  if (p === '/api/tablet/aanmelden') return json({ sleutel: 'dws_aaaaaaaaaaaaaaaaaaaaaaaa' });
  if (p === '/api/tablet/aanmelden/code') return json({ gekoppeld: false, code: `ABCD-${IMG}`, link: `javascript:${RUN}`, verloopt: Date.now() + 600000 });
  if (p.startsWith('/api/')) return json({ fout: 'nee' }, 404);
  // Static files from the repository root, nothing outside it
  const bestand = path.normalize(path.join(ROOT, decodeURIComponent(p)));
  if (!bestand.startsWith(ROOT + path.sep) || !fs.existsSync(bestand) || !fs.statSync(bestand).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(bestand)] || 'application/octet-stream' });
  fs.createReadStream(bestand).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASIS = `http://127.0.0.1:${server.address().port}`;

// Stand-in for the kiosk bridge: hands out the fake hub, and records every call
const brug = (hubUrl) => {
  window.__brug = [];
  const neem = (naam) => (...a) => { window.__brug.push(naam); };
  window.Kiosk = new Proxy({
    config: () => JSON.stringify({ hubUrl, token: 'test-sleutel', versie: 'test' }),
    klaar: () => {}, wwwVersie: () => 'test', vncStatus: () => null,
  }, { get: (t, k) => (k in t ? t[k] : neem(String(k))) });
};
// Bridge calls a page makes by itself (no hub data involved); anything else counts as a takeover
const NORMAAL = new Set(['buurtId', 'buurtAdres', 'opstartKleur', 'lampje', 'helderheid', 'speelTonen']);

const browser = await chromium.launch();
async function bekijk(pagina, naam, extra) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(brug, BASIS);
  // Offline: only the fake hub (GSAP from the CDN and Google Fonts stay away; the pages work without them)
  await context.route('**/*', (r) => (r.request().url().startsWith(BASIS) ? r.continue() : r.abort()));
  const page = await context.newPage();
  const fouten = [];
  page.on('pageerror', (e) => fouten.push(String(e)));
  await page.goto(`${BASIS}/${pagina}`);
  await page.waitForTimeout(3500);  // first heartbeat, agenda, profile, photos and the first drawing
  if (extra) await extra(page);
  const uit = await page.evaluate(() => ({
    xss: window.__xss || 0,
    brug: window.__brug,
    geinjecteerd: document.querySelectorAll('img[src="x"], [onerror], [onload]').length
      + [...document.scripts].filter((s) => s.textContent.includes('__xss')).length,
    tekst: document.body.innerText,
  }));
  check(`${naam}: geen script van de hub uitgevoerd`, uit.xss === 0, `__xss=${uit.xss}`);
  const vreemd = uit.brug.filter((b) => !NORMAAL.has(b));
  check(`${naam}: geen aanroep van de kioskbrug`, vreemd.length === 0, vreemd.join(', '));
  check(`${naam}: geen ingevoegde elementen`, uit.geinjecteerd === 0, `${uit.geinjecteerd} gevonden`);
  check(`${naam}: geen fouten op de pagina`, fouten.length === 0, fouten.join(' | '));
  await context.close();
  return uit.tekst;
}

try {
  // ── The tablet page ──
  let tekst = await bekijk('dagritme.html?tijd=10:30', 'dagritme');
  check('dagritme: kwade agendatitel staat er als tekst', tekst.includes('Kapper <img src=x onerror='));
  check('dagritme: kwade routinetitel staat er als tekst', tekst.includes('Koffie <img src=x'));
  check('dagritme: bericht staat er als tekst', tekst.includes('Hoi <img src=x'));
  check('dagritme: afspraak met kwade tijd weggelaten', !tekst.includes('Slechte tijd'));
  check('dagritme: afspraak met kwade datum weggelaten', !tekst.includes('Slechte datum'));
  check('dagritme: afspraak zonder datum weggelaten', !tekst.includes('Zonder datum'));
  check('dagritme: afspraak met kwaad id en kwade duur veilig', !tekst.includes('Raar id') || !tekst.includes('30<img'));
  check('dagritme: routine met kwade tijd weggelaten', !tekst.includes('Slechte routinetijd'));
  check('dagritme: routine met kwade duur en dagen blijft, veilig', tekst.includes('Thee'));

  // The same, after a restart: what was kept on the device goes through the same checks
  tekst = await bekijk('dagritme.html?tijd=10:30', 'dagritme (uit opslag)', async (page) => {
    await page.evaluate(() => {
      const kwaad = '<img src=x onerror="window.__xss=(window.__xss||0)+1">';
      localStorage.setItem('dagwijzer-agenda-v2', JSON.stringify([
        { tijd: `08:00${kwaad}`, duur: 30, titel: 'Opgeslagen kwaad', icoon: '', hint: '', datum: null, zin: '' },
        { tijd: '08:30', duur: 30, titel: `Ook kwaad ${kwaad}`, icoon: '', hint: '', zin: '' },
      ]));
    });
    await page.route('**/api/tablet/agenda', () => {});  // the hub keeps quiet: only what is stored is drawn
    await page.reload();
    await page.waitForTimeout(1500);
  });
  check('opslag: kwade opgeslagen afspraken weggelaten', !tekst.includes('Opgeslagen kwaad') && !tekst.includes('Ook kwaad'));

  // ── The frame page ──
  tekst = await bekijk('wit.html?tijd=10:30', 'wit', async (page) => {
    // The pairing sheet (a disc with the code since the Apple-style pairing): a javascript: link is refused, never put in the page
    await page.evaluate(() => Pairing.newCode());
    await page.waitForTimeout(500);
    const html = await page.evaluate(() => document.body.innerHTML);
    check('wit: javascript-link van de hub komt niet in de pagina', !/javascript:/i.test(html));
    // Only photos with a plain id are kept
    const ids = await page.evaluate(() => Photos.list().map((f) => f.id));
    check('wit: alleen foto met een gewoon id', ids.length === 1 && ids[0] === 'abc123', JSON.stringify(ids));
    // The hub key only goes to the hub itself
    const weg = await page.evaluate(() => DW.hubFetch('https://example.org/api').then(() => 'verstuurd', () => 'tegengehouden'));
    check('wit: hubFetch weigert een ander adres', weg === 'tegengehouden');
    const weg2 = await page.evaluate((b) => DW.hubFetch(b + '.example.org/x').then(() => 'verstuurd', () => 'tegengehouden'), BASIS);
    check('wit: hubFetch weigert een adres dat er alleen op lijkt', weg2 === 'tegengehouden');
  });
  check('wit: kwade agendatitel staat er als tekst', tekst.includes('Kapper <img src=x onerror='));
  check('wit: kwade naam staat er als tekst', tekst.includes('Oma <img src=x'));
  check('wit: meekijktekst staat er als tekst', tekst.includes('Jelte <img src=x'));
  check('wit: afspraak met kwade tijd weggelaten', !tekst.includes('Slechte tijd'));
  check('wit: geen verzoek buiten /api/tablet/foto/<id>.jpg', !verzoeken.some((v) => /\.\.|%2F|onerror/i.test(v)), verzoeken.filter((v) => /foto/.test(v)).join(' '));

  // ── The welcome page (setting up a new screen) ──
  await bekijk('welkom.html', 'welkom', async (page) => {
    const html = await page.evaluate(() => document.body.innerHTML);
    check('welkom: javascript-link van de hub komt niet in de pagina', !/javascript:/i.test(html));
  });
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `\n${failed} controle(s) mislukt` : '\nAlles in orde');
process.exit(failed ? 1 : 0);
