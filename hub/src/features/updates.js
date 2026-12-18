// Software updates without USB: the latest published screen page (www.zip) and kiosk app (kiosk.apk).
// These are for the whole hub, not per household. Channel "tablet" (old tablet) lives in updates/,
// "lijst" (oma's photo frame, built-in key) in updates/lijst/, "testlijst" (only its kiosk.apk) in updates/testlijst/,
// and "nieuw" (every screen set up from the app, any household) in updates/nieuw/.
// Never give a screen of another household the "lijst" channel: that kiosk.apk is built with oma's hub address and
// frame key inside, so the screen would become a second copy of oma's frame.
// A page bundle may carry a signature (X-Handtekening, made by kiosk/updatesleutel.mjs on Jelte's pc). The hub only
// stores and serves it: it has no private key, so it cannot sign a bundle of its own. Kiosks with a key refuse
// bundles without a valid signature.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { readBody, sendFile, sendJson } from '../http.js';
import { allHouseholds, mainHousehold } from '../households/registry.js';
import { MAIN_FRAME_ID, Part } from '../households/household.js';
import { queueForFrames, queueForTablet } from './screens.js';

const UPDATES_DIR = path.join(config.dataDir, 'updates');
export const CHANNELS = { tablet: UPDATES_DIR, lijst: path.join(UPDATES_DIR, 'lijst'), testlijst: path.join(UPDATES_DIR, 'testlijst'), nieuw: path.join(UPDATES_DIR, 'nieuw') };
export function prepareUpdateFolders() { for (const dir of Object.values(CHANNELS)) fs.mkdirSync(dir, { recursive: true }); }

export const channelOf = (url) => ({ lijst: 'lijst', testlijst: 'testlijst', nieuw: 'nieuw' })[url.searchParams.get('kanaal')] || 'tablet';

export function updateInfo(channel = 'tablet') {
  const read = (n) => { try { return JSON.parse(fs.readFileSync(path.join(CHANNELS[channel], n), 'utf8')); } catch { return null; } };
  return { kanaal: channel, www: read('www.json'), apk: read('kiosk.json') };
}

export function sendUpdateFile(res, dir, name) {
  const file = path.join(dir, path.basename(name));
  if (!fs.existsSync(file)) return sendJson(res, 404, { fout: 'geen update' });
  sendFile(res, file, 'application/octet-stream');
}

// kind: 'www' or 'apk'
export async function publishUpdate(req, kind, channel = 'tablet') {
  const dir = CHANNELS[channel];
  const data = await readBody(req, 60 * 1024 * 1024);
  const hash = crypto.createHash('sha256').update(data).digest('hex');
  const log = (text) => mainHousehold().log(text);
  if (kind === 'www' && channel === 'testlijst') throw new Error('de testlijst krijgt de pagina van de fotolijst, alleen een apk hier');
  if (kind === 'www') {
    const version = String(req.headers['x-versie'] || '').replace(/[^A-Za-z0-9._-]/g, '');
    if (!version || data.subarray(0, 2).toString() !== 'PK') throw new Error('versie of zip ontbreekt');
    const signature = String(req.headers['x-handtekening'] || '').trim().toLowerCase();
    if (signature && !/^[0-9a-f]{16,512}$/.test(signature)) throw new Error('handtekening ongeldig');
    fs.writeFileSync(path.join(dir, 'www.zip'), data);
    fs.writeFileSync(path.join(dir, 'www.json'), JSON.stringify({ versie: version, sha256: hash, grootte: data.length, tijd: Date.now(), ...(signature && { handtekening: signature }) }));
    log(`Nieuwe Dagwijzer-versie klaargezet (${channel}): ${version}${signature ? ', ondertekend' : ', niet ondertekend'}`);
  } else {
    const versionCode = Number(req.headers['x-versie-code']);
    if (!Number.isInteger(versionCode) || versionCode < 1 || data.subarray(0, 2).toString() !== 'PK') throw new Error('versiecode of apk ontbreekt');
    fs.writeFileSync(path.join(dir, 'kiosk.apk'), data);
    fs.writeFileSync(path.join(dir, 'kiosk.json'), JSON.stringify({ versieCode: versionCode, versie: String(req.headers['x-versie'] || ''), sha256: hash, grootte: data.length, tijd: Date.now() }));
    log(`Nieuwe kiosk-app klaargezet (${channel}): ${versionCode}`);
  }
  if (channel === 'tablet') { const h = mainHousehold(); queueForTablet(h, 'update'); h.save(); h.changed(Part.COMMANDS); }
  // "lijst" is only oma's built-in frame; "nieuw" is every app-set-up screen in every household
  if (channel === 'lijst') { const h = mainHousehold(); queueForFrames(h, 'update', null, { screenId: MAIN_FRAME_ID }); h.save(); h.changed(Part.COMMANDS); }
  if (channel === 'nieuw') {
    for (const h of allHouseholds()) {
      for (const s of h.state.screens) queueForFrames(h, 'update', null, { screenId: s.id });
      if (h.state.screens.length) { h.save(); h.changed(Part.COMMANDS); }
    }
  }
  return updateInfo(channel);
}
