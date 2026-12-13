// Makes hub/.env.lokaal for the local hub (docker-compose.lokaal.yml): random keys, and the address of this pc
// on the home network, so a screen and a phone on the same wifi reach it. Prints no secrets.
// Run: node maak-lokaal-env.mjs            (keeps an existing file)
//      node maak-lokaal-env.mjs --opnieuw  (new keys; screens and phones of the local hub must pair again)
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pad = path.join(path.dirname(fileURLToPath(import.meta.url)), '.env.lokaal');
if (fs.existsSync(pad) && !process.argv.includes('--opnieuw')) { console.log('.env.lokaal bestaat al.'); process.exit(0); }
const lan = Object.values(os.networkInterfaces()).flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal && /^(192\.168|10)\./.test(i.address))?.address || 'localhost';
const sleutel = () => crypto.randomBytes(24).toString('base64url');
fs.writeFileSync(pad, [
  `PUBLIEKE_URL=http://${lan}:5280`,
  `TABLET_TOKEN=${sleutel()}`,
  `BEHEER_WACHTWOORD=${sleutel()}`,
  'NIEUWE_SCHERMEN=aan',
  `UPDATE_TOKEN=${sleutel()}`,
  '',
].join('\n'));
console.log(`.env.lokaal gemaakt. De lokale hub is straks bereikbaar op http://${lan}:5280`);
console.log('Het wachtwoord voor de beheerpagina staat in hub/.env.lokaal (BEHEER_WACHTWOORD).');
