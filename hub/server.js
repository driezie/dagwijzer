// NuenZo hub: runs on Coolify. Serves the screens, the family app and the admin page, for many households.
// A household (one person's screens, phones, photos, calendar, ...) is the unit of isolation: every request is
// first tied to one household by its key, and only ever reads or changes that household. See HUISHOUDENS.md.
//
//   src/config.js        settings from environment variables
//   src/households/      storage per household, the registry of households, the one-time migration
//   src/features/        what a household has: screens, phones, pairing, photos, profile, rhythm, messages, calendar
//   src/realtime/        WebSockets: the live stream, live view of a frame, remote control of the old tablet
//   src/routes/          HTTP routes per kind of caller: screens, app, admin (app and admin page), family link, sign-in
import http from 'node:http';
import path from 'node:path';
import { config, checkConfig, HUB_DIR } from './src/config.js';
import { bearer, sendJson, sendText, serveStatic, publicAddress } from './src/http.js';
import { hasSession, identify, isPublisher, phoneOf } from './src/auth.js';
import { allHouseholds, loadHouseholds, mainHousehold } from './src/households/registry.js';
import { isCodeShape, pairingPage } from './src/features/pairing.js';
import { checkFramePagesSilent, checkFramesOffline, reportStatus } from './src/features/screens.js';
import { calendarDue, keepChannels, refreshCalendar } from './src/features/calendar.js';
import { prepareUpdateFolders } from './src/features/updates.js';
import { screenRoutes } from './src/routes/screen.js';
import { appRoutes, nearbyRoute, pairRoute } from './src/routes/app.js';
import { adminRoutes } from './src/routes/admin.js';
import { familyRoutes } from './src/routes/family.js';
import { authRoutes } from './src/routes/auth.js';
import { streamServer, tooManyUnidentified } from './src/realtime/stream.js';
import { liveServer } from './src/realtime/live.js';
import { startVncRelay, vncServer } from './src/realtime/vnc.js';

const problem = checkConfig();
if (problem) { console.error(problem); process.exit(1); }

loadHouseholds();
prepareUpdateFolders();

const PUBLIC_DIR = path.join(HUB_DIR, 'publiek');
const NOVNC_DIR = path.join(HUB_DIR, 'node_modules', '@novnc', 'novnc');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    // Open to every page (a new screen checks here whether it reaches the hub); it says nothing else.
    // /gezond is the old name: app builds and screen pages from before December 2026 still call it.
    if (p === '/health' || p === '/gezond') { res.setHeader('Access-Control-Allow-Origin', '*'); return sendJson(res, 200, { ok: true }); }
    // The QR code on a screen leads here (public, never indexed)
    if (p.startsWith('/k/') && req.method === 'GET') {
      const code = p.slice(3);
      if (!isCodeShape(code)) return sendText(res, 404, 'Niet gevonden');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Referrer-Policy', 'no-referrer');
      return sendText(res, 200, pairingPage(code, publicAddress(req)), 'text/html; charset=utf-8');
    }
    if (p.startsWith('/api/tablet/')) return void await screenRoutes(req, res, url);
    if (p.startsWith('/novnc/')) return serveStatic(res, NOVNC_DIR, p.slice('/novnc/'.length));
    if (await authRoutes(req, res, url)) return;
    if (await familyRoutes(req, res, url, PUBLIC_DIR)) return;
    if (p === '/privacy' || p === '/privacy.html') return serveStatic(res, PUBLIC_DIR, 'privacy.html');

    // ── The app ──
    if (p === '/api/app/koppel' && req.method === 'POST') return void await pairRoute(req, res);
    if ((p === '/api/app/zoek' || p === '/api/app/verzoek' || p === '/api/app/verzoek/status') && req.method === 'POST') return void await nearbyRoute(req, res, p);
    const phone = phoneOf(req);
    if (p.startsWith('/api/app/')) {
      if (!phone) return sendJson(res, 401, { fout: 'niet ingelogd' });
      return void await appRoutes(req, res, url, phone);
    }

    // ── Managing a household: a phone (its household), the admin page or the publisher (the main household) ──
    const session = hasSession(req);
    const isAdminApi = p.startsWith('/api/beheer/');
    if (phone && isAdminApi) {
      if (p === '/api/beheer/vnc' || p === '/api/beheer/huishoudens' || (req.method === 'POST' && p.startsWith('/api/beheer/update/'))) {
        return sendJson(res, 403, { fout: 'Dit kan niet vanuit de app.' });
      }
      if (await adminRoutes(req, res, url, { household: phone.household, phone: phone.phone, session: false })) return;
      return sendJson(res, 404, { fout: 'onbekend' });
    }
    const publisher = isPublisher(req) && (p.startsWith('/api/beheer/update') || p === '/api/beheer/status' || p === '/api/beheer/batterij' ||
      (p === '/api/beheer/fotos' && req.method === 'POST'));  // add photos (e.g. test photos), never read or remove
    if (!session && !publisher) {
      if (p.startsWith('/api/')) return sendJson(res, 401, { fout: 'niet ingelogd' });
      return serveStatic(res, PUBLIC_DIR, 'login.html');
    }
    if (p === '/' || p === '/index.html') return serveStatic(res, PUBLIC_DIR, 'beheer.html');
    if (isAdminApi && await adminRoutes(req, res, url, { household: mainHousehold(), phone: null, session })) return;
    return serveStatic(res, PUBLIC_DIR, p.slice(1));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { fout: 'serverfout' });
  }
});

server.on('upgrade', (req, sock, head) => {
  const p = new URL(req.url, 'http://x').pathname;
  // The live stream: screens and phones; who it is comes from the header or the first message
  if (p === '/stroom') {
    const who = identify(bearer(req));
    if (!who && tooManyUnidentified()) { sock.destroy(); return; }
    return streamServer.handleUpgrade(req, sock, head, (ws) => streamServer.emit('connection', ws, req, who));
  }
  // Live view of a frame: the admin page (main household) or a phone (its household). Remote control of the tablet: admin page only.
  const session = hasSession(req);
  const phone = !session && p === '/live' ? phoneOf(req) : null;
  if (p === '/live' && !session && !phone) mainHousehold().log('Fotolijst live: verbinding geweigerd (niet ingelogd)');
  if (!(session || phone) || (p !== '/vnc' && p !== '/live')) { sock.destroy(); return; }
  if (p === '/vnc' && !config.vncRelay) { sock.destroy(); return; }
  if (p === '/vnc') return vncServer.handleUpgrade(req, sock, head, (ws) => vncServer.emit('connection', ws, req));
  liveServer.handleUpgrade(req, sock, head, (ws) => {
    ws.household = phone ? phone.household : mainHousehold();
    if (phone) ws.phoneId = phone.phone.id;
    liveServer.emit('connection', ws, req);
  });
});

// ── Clocks, for every household ──
const HUB_START = Date.now();
setInterval(() => { for (const h of allHouseholds()) checkFramesOffline(h); }, 60e3);
setInterval(() => { for (const h of allHouseholds()) checkFramePagesSilent(h, HUB_START); }, Math.min(60e3, config.pageSilentMs / 4));
setInterval(() => { for (const h of allHouseholds()) reportStatus(h); }, 5000);  // online turns to offline by the clock
setInterval(() => { for (const h of allHouseholds()) if (calendarDue(h)) refreshCalendar(h); }, 60e3);
setInterval(() => { for (const h of allHouseholds()) keepChannels(h); }, 3600e3);
for (const h of allHouseholds()) { refreshCalendar(h); keepChannels(h); }

if (config.vncRelay) startVncRelay();
server.listen(config.port, () => console.log(`NuenZo hub op poort ${config.port} (${allHouseholds().length} huishouden${allHouseholds().length === 1 ? '' : 's'})`));

// Write every household to disk before stopping (Coolify sends SIGTERM on a redeploy)
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => { for (const h of allHouseholds()) { try { h.saveNow(); } catch { /* keep going */ } } process.exit(0); });
}
