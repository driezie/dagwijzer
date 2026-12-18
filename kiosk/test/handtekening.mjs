// Checks that the kiosk's Handtekening.java accepts what updatesleutel.mjs signs, and nothing else.
// Runs the Java class on a plain JVM (no Android needed). Uses a throwaway key in a temp folder, never the real one.
// Run: node kiosk/test/handtekening.mjs   (JDK from JAVA_HOME, or %LOCALAPPDATA%/dagwijzer-bouw/jdk-17*)
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIOSK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIGNER = path.join(KIOSK, 'updatesleutel.mjs');
const exe = process.platform === 'win32' ? '.exe' : '';

function jdk() {
  if (process.env.JAVA_HOME) return process.env.JAVA_HOME;
  const bouw = path.join(process.env.LOCALAPPDATA || '', 'dagwijzer-bouw');
  const found = fs.existsSync(bouw) && fs.readdirSync(bouw).find((n) => n.startsWith('jdk-17'));
  if (!found) throw new Error('geen JDK: zet JAVA_HOME');
  return path.join(bouw, found);
}
const JAVA = path.join(jdk(), 'bin', 'java' + exe), JAVAC = path.join(jdk(), 'bin', 'javac' + exe);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nuenzo-handtekening-'));
const keyFile = path.join(tmp, 'sleutel.pem');
const newKey = () => crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pubHex = (k) => k.publicKey.export({ type: 'spki', format: 'der' }).toString('hex');
const ours = newKey(), other = newKey();
fs.writeFileSync(keyFile, ours.privateKey.export({ type: 'pkcs8', format: 'pem' }));

// The signer exactly as publiceer.py calls it, with the throwaway key
const env = { ...process.env, DAGWIJZER_UPDATE_SLEUTEL_PAD: keyFile, DAGWIJZER_UPDATE_SLEUTEL: '' };
const sign = (version, sha, expectPub = '') => spawnSync(process.execPath, [SIGNER, 'onderteken', version, sha, expectPub], { env, encoding: 'utf8' });

// A tiny entry point next to Handtekening (same package, so it can call the package-private method)
const src = path.join(tmp, 'src', 'nl', 'dagwijzer', 'kiosk');
fs.mkdirSync(src, { recursive: true });
fs.copyFileSync(path.join(KIOSK, 'src', 'nl', 'dagwijzer', 'kiosk', 'Handtekening.java'), path.join(src, 'Handtekening.java'));
fs.writeFileSync(path.join(src, 'Controle.java'), `package nl.dagwijzer.kiosk;
public class Controle {
  public static void main(String[] a) {
    String r = Handtekening.weigering(a[0], a[1], a[2], a[3], a[4]);
    System.out.print(r == null ? "OK" : r);
  }
}
`);
const classes = path.join(tmp, 'klassen');
execFileSync(JAVAC, ['--release', '8', '-encoding', 'UTF-8', '-d', classes, path.join(src, 'Handtekening.java'), path.join(src, 'Controle.java')]);
const verify = (key, version, sha, sig, current = '20261201-00000000') =>
  execFileSync(JAVA, ['-cp', classes, 'nl.dagwijzer.kiosk.Controle', key, version, sha, sig, current], { encoding: 'utf8' });

let failed = 0, passed = 0;
const check = (name, ok, extra = '') => { if (ok) { passed++; console.log(`  ok    ${name}`); } else { failed++; console.log(`  FOUT  ${name} ${extra}`); } };

const zip = Buffer.from('PK\u0003\u0004 een pagina');
const sha = crypto.createHash('sha256').update(zip).digest('hex');
const tamperedSha = crypto.createHash('sha256').update(Buffer.concat([zip, Buffer.from('<script>')])).digest('hex');
const version = '20261218-1a2b3c4d';

console.log('Ondertekenen (updatesleutel.mjs)');
const signed = sign(version, sha, pubHex(ours));
check('ondertekent met de juiste sleutel', signed.status === 0 && /^[0-9a-f]+$/.test(signed.stdout), signed.stderr);
const sig = signed.stdout.trim();
const wrong = sign(version, sha, pubHex(other));
check('weigert als de sleutel niet bij de app hoort', wrong.status !== 0 && wrong.stdout === '', wrong.stdout);
const noKey = spawnSync(process.execPath, [SIGNER, 'onderteken', version, sha], { env: { ...env, DAGWIJZER_UPDATE_SLEUTEL_PAD: path.join(tmp, 'weg.pem') }, encoding: 'utf8' });
check('zonder geheime sleutel geen handtekening', noKey.status !== 0 && noKey.stdout === '');
const fromEnv = spawnSync(process.execPath, [SIGNER, 'onderteken', version, sha, pubHex(ours)],
  { env: { ...env, DAGWIJZER_UPDATE_SLEUTEL_PAD: path.join(tmp, 'weg.pem'), DAGWIJZER_UPDATE_SLEUTEL: fs.readFileSync(keyFile, 'utf8') }, encoding: 'utf8' });
check('sleutel uit DAGWIJZER_UPDATE_SLEUTEL (GitHub Actions)', fromEnv.status === 0 && fromEnv.stdout.length > 0, fromEnv.stderr);

console.log('Controleren in de app (Handtekening.java)');
check('geldige bundel: OK', verify(pubHex(ours), version, sha, sig) === 'OK');
check('controlesom in hoofdletters: OK', verify(pubHex(ours), version, sha.toUpperCase(), sig) === 'OK');
check('geknoeide bundel (andere controlesom): geweigerd', verify(pubHex(ours), version, tamperedSha, sig) === 'handtekening klopt niet');
check('andere versie met dezelfde handtekening: geweigerd', verify(pubHex(ours), '20261218-ffffffff', sha, sig) === 'handtekening klopt niet');
check('niet ondertekende bundel: geweigerd', verify(pubHex(ours), version, sha, '') === 'niet ondertekend');
const otherSig = crypto.sign('sha256', Buffer.from(`nuenzo-www-1\n${version}\n${sha}`), { key: other.privateKey, dsaEncoding: 'der' }).toString('hex');
check('ondertekend met een andere sleutel (bv. van de hub): geweigerd', verify(pubHex(ours), version, sha, otherSig) === 'handtekening klopt niet');
check('onzin als handtekening: geweigerd', verify(pubHex(ours), version, sha, 'zz').startsWith('handtekening klopt niet'));
check('geen controlesom: geweigerd', verify(pubHex(ours), version, 'abc', sig) === 'controlesom ontbreekt');
check('oudere ondertekende pagina (terugzetten): geweigerd', verify(pubHex(ours), version, sha, sig, '20261219-00000000').startsWith('ouder dan'));
check('zelfde dag, andere pagina: OK', verify(pubHex(ours), version, sha, sig, '20261218-99999999') === 'OK');
check('huidige pagina is de ingebouwde: OK', verify(pubHex(ours), version, sha, sig, 'ingebouwd') === 'OK');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed} geslaagd, ${failed} fout`);
process.exit(failed ? 1 : 0);
