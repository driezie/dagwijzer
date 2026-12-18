// Signing key for screen page updates (www.zip). The hub only passes the signature along: it cannot make one,
// so whoever takes over the hub cannot put their own page on the screens.
//
//   node updatesleutel.mjs maak                                   create the key pair (once)
//   node updatesleutel.mjs onderteken <versie> <sha256> [pubhex]  print the signature (hex) for one bundle
//
// Private key: ~/.config/dagwijzer/update-sleutel.pem (never in git), or the PEM text itself in
// DAGWIJZER_UPDATE_SLEUTEL (GitHub Actions), or another file in DAGWIJZER_UPDATE_SLEUTEL_PAD.
// Public key: kiosk/update-sleutel.pub.pem (in git); bouw.py bakes it into the app.
//
// ECDSA P-256 with SHA-256: Android 6.0.1 (API 23) verifies that without extra libraries (no Ed25519 there).
// The signed message must stay exactly the same as in Handtekening.java.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PUBLIC_FILE = path.join(HERE, 'update-sleutel.pub.pem');
export const PRIVATE_FILE = process.env.DAGWIJZER_UPDATE_SLEUTEL_PAD || path.join(os.homedir(), '.config', 'dagwijzer', 'update-sleutel.pem');

export const message = (version, sha256) => Buffer.from(`nuenzo-www-1\n${version}\n${String(sha256).toLowerCase()}`, 'utf8');
const publicHex = (key) => (key.type === 'public' ? key : crypto.createPublicKey(key)).export({ type: 'spki', format: 'der' }).toString('hex');

function privateKey() {
  const pem = process.env.DAGWIJZER_UPDATE_SLEUTEL;
  if (pem && pem.trim()) return crypto.createPrivateKey(pem.trim().replace(/\\n/g, '\n'));
  if (!fs.existsSync(PRIVATE_FILE)) {
    throw new Error(`geen ondertekeningssleutel gevonden (${PRIVATE_FILE}); maak hem met "python publiceer.py --maak-sleutel" of zet een back-up terug`);
  }
  return crypto.createPrivateKey(fs.readFileSync(PRIVATE_FILE));
}

export function sign(version, sha256, expectedPublicHex = '') {
  if (!/^[0-9a-f]{64}$/i.test(sha256)) throw new Error('sha256 moet 64 hextekens zijn');
  const key = privateKey();
  const derived = publicHex(key);
  if (expectedPublicHex && derived !== expectedPublicHex.toLowerCase()) {
    throw new Error('deze ondertekeningssleutel hoort niet bij de publieke sleutel in de app (update-sleutel.pub.pem)');
  }
  const signature = crypto.sign('sha256', message(version, sha256), { key, dsaEncoding: 'der' });
  if (!crypto.verify('sha256', message(version, sha256), { key: crypto.createPublicKey(key), dsaEncoding: 'der' }, signature)) {
    throw new Error('handtekening controleert niet');
  }
  return signature.toString('hex');
}

function create() {
  if (fs.existsSync(PRIVATE_FILE)) throw new Error(`${PRIVATE_FILE} bestaat al; niets veranderd`);
  if (fs.existsSync(PUBLIC_FILE)) {
    throw new Error(`${path.basename(PUBLIC_FILE)} bestaat al maar de geheime sleutel ontbreekt: zet de back-up terug naar ${PRIVATE_FILE}`);
  }
  const { privateKey: priv, publicKey: pub } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  fs.mkdirSync(path.dirname(PRIVATE_FILE), { recursive: true });
  fs.writeFileSync(PRIVATE_FILE, priv.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  fs.writeFileSync(PUBLIC_FILE, pub.export({ type: 'spki', format: 'pem' }));
  const fingerprint = crypto.createHash('sha256').update(Buffer.from(publicHex(pub), 'hex')).digest('hex').slice(0, 16);
  console.log(`Geheime sleutel: ${PRIVATE_FILE} (maak er een back-up van, nooit in git)`);
  console.log(`Publieke sleutel: ${PUBLIC_FILE} (wel in git), vingerafdruk ${fingerprint}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (command === 'maak') create();
    else if (command === 'onderteken' && args.length >= 2) process.stdout.write(sign(args[0], args[1], args[2] || ''));
    else { console.error('Gebruik: node updatesleutel.mjs maak | onderteken <versie> <sha256> [publieke-sleutel-hex]'); process.exit(64); }
  } catch (e) {
    console.error(`Fout: ${e.message}`);
    process.exit(1);
  }
}
