// Usage: node app/scripts/dev-hub.mjs <path to hub/>   then EXPO_PUBLIC_HUB_URL=http://localhost:5264 for the web build, or http://<pc-ip>:5262 for a phone
// Local hub (hub-app-api branch) on 5262 plus a CORS proxy on 5264, only for looking at the web build.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const HUB = process.argv[2];
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dw-dev-'));
spawn(process.execPath, ['server.js'], { cwd: HUB, stdio: 'inherit', env: { ...process.env, PORT: '5262', VNC_POORT: '5263', DATA_MAP: data,
  TABLET_TOKEN: 'rooktest-tablet-1234567890', BEHEER_WACHTWOORD: 'rooktest-wachtwoord', LIJST_TOKEN: 'rooktest-lijst-1234567890', APP_DEV: 'aan' } });
http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const p = http.request({ host: '127.0.0.1', port: 5262, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res); });
  req.pipe(p);
}).listen(5264, '0.0.0.0', () => console.log('proxy 5264'));
