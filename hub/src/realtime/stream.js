// Live stream (WebSocket /stroom): changes to the screens, events to the app, within a second, per household.
// The key comes in the first message, {"type":"hallo","sleutel":"..."}: a browser cannot set headers on a WebSocket,
// and a key in the address would end up in proxy logs. A header (Authorization: Bearer ...) works too.
// Screens get {"type":"wijziging",...} (as /api/tablet/wacht) at every change; phones get status, bericht and gewijzigd.
// Frames also get {"type":"meekijken","tekst":...}: who watches them live, or null (see live.js).
// Every 25 seconds a ping, under the Traefik timeout; a connection that misses a ping is closed.
import { WebSocketServer } from 'ws';
import { identify } from '../auth.js';
import { allHouseholds } from '../households/registry.js';
import { frameSeen, reportStatus, statusForApp } from '../features/screens.js';
import { messageForApp } from '../features/messages.js';
import { announceWatching } from './live.js';

export const streamServer = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const MAX_PER_ROLE = { tablet: 4, frame: 8, testFrame: 2, app: 100 };  // per household
let unidentified = 0;  // connections that have not said who they are yet (at most 20, over the whole hub)
export const tooManyUnidentified = () => unidentified >= 20;

function welcome(ws, who) {
  const h = who.household;
  ws.household = h; ws.role = who.role;
  if (who.phone) ws.phoneId = who.phone.id;
  if (who.screenId) ws.screenId = who.screenId;
  const same = [...h.stream].filter((x) => x.role === ws.role);
  if (same.length >= MAX_PER_ROLE[ws.role]) same[0].close(4002, 'Te veel verbindingen');  // the oldest goes
  h.stream.add(ws);
  if (ws.role === 'app') ws.send(JSON.stringify({ type: 'hallo', versie: h.changes.version, status: statusForApp(h), bericht: messageForApp(h) }));
  else ws.send(JSON.stringify({ type: 'wijziging', ...h.changeSnapshot() }));
  if (ws.role === 'frame') announceWatching(h, ws);  // a page that comes back mid-watch shows the bar again
  if (ws.role === 'frame') frameSeen(h, ws.screenId);
  reportStatus(h);
}

// who: from the Authorization header at the upgrade, or null to wait for "hallo"
streamServer.on('connection', (ws, req, who) => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  let waitTimer = null;
  if (who) welcome(ws, who);
  else {
    unidentified++; ws.waiting = true;
    waitTimer = setTimeout(() => ws.close(4001, 'Niet aangemeld'), 5000);
  }
  const doneWaiting = () => { if (ws.waiting) { ws.waiting = false; unidentified--; clearTimeout(waitTimer); } };
  ws.on('message', (d) => {
    if (ws.role || !ws.waiting) return;  // after "hallo" the stream only goes one way
    let o = null;
    try { o = JSON.parse(d.toString()); } catch { /* not JSON */ }
    const found = o && o.type === 'hallo' ? identify(o.sleutel) : null;
    doneWaiting();
    if (found) welcome(ws, found);
    else setTimeout(() => ws.close(4001, 'Onbekende sleutel'), 1000);  // a wrong key: slowly
  });
  ws.on('close', () => { doneWaiting(); if (ws.household && ws.household.stream.delete(ws)) reportStatus(ws.household); });
  ws.on('error', () => {});
});

setInterval(() => {
  for (const h of allHouseholds()) {
    for (const ws of h.stream) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      try { ws.ping(); ws.send('{"type":"ping"}'); } catch { /* closing */ }
    }
  }
}, 25000).unref();
