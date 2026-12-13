// Remote control of the old tablet: a relay between the tablet (droidVNC-NG) and the admin page (noVNC).
// The tablet connects out by itself (droidVNC-NG "repeater" mode), so nothing has to be opened in the router at home.
// Only the main household has this tablet, and only the admin page (session) may use it.
import net from 'node:net';
import { WebSocketServer } from 'ws';
import { config } from '../config.js';
import { safeEqual } from '../http.js';
import { mainHousehold } from '../households/registry.js';

let tabletVnc = null;  // { socket, rest }
export const vncReady = () => !!tabletVnc;

export function startVncRelay() {
  net.createServer((sock) => {
    sock.setNoDelay(true);
    sock.on('error', () => {});
    let buffer = Buffer.alloc(0);
    const timer = setTimeout(() => sock.destroy(), 15000);
    const onData = (d) => {
      buffer = Buffer.concat([buffer, d]);
      if (buffer.length < 250) return;
      clearTimeout(timer);
      sock.off('data', onData);
      sock.pause();
      const id = buffer.subarray(0, 250).toString('latin1').replace(/\0[\s\S]*$/, '');
      if (!safeEqual(id, `ID:${config.vncId}`)) { sock.destroy(); return; }
      if (tabletVnc) tabletVnc.socket.destroy();
      tabletVnc = { socket: sock, rest: buffer.subarray(250) };
      sock.on('close', () => { if (tabletVnc && tabletVnc.socket === sock) tabletVnc = null; });
      mainHousehold().log('Scherm klaar om op afstand te bedienen');
    };
    sock.on('data', onData);
  }).listen(config.vncPort, () => console.log(`VNC-doorgeefluik op poort ${config.vncPort}`));
}

export const vncServer = new WebSocketServer({ noServer: true, handleProtocols: (p) => (p.has('binary') ? 'binary' : false) });
vncServer.on('connection', (ws) => {
  if (!tabletVnc) { ws.close(4004, 'Scherm niet verbonden voor bediening op afstand'); return; }
  const { socket, rest } = tabletVnc;
  tabletVnc = null;
  const h = mainHousehold();
  h.log('Scherm delen gestart');
  if (rest.length) ws.send(rest);
  socket.on('data', (d) => { if (ws.readyState === ws.OPEN) ws.send(d); });
  socket.on('close', () => ws.close());
  ws.on('message', (d) => socket.write(d));
  ws.on('close', () => { socket.destroy(); h.log('Scherm delen gestopt'); });
  socket.resume();
});
