// Tests for the dot code: node scripts/stippencode-test.mjs [picture.png ...]
// 1. The frame's drawing (shared/stippencode.js) and the app's reader (src/lib/stippencode.ts) use the same layout.
// 2. Reed-Solomon puts up to 3 wrong symbols right.
// 3. Drawn pictures (turned, at an angle, blurred, with noise) are read back to the same code.
// Given PNG files (for instance a screenshot of the frame), it also reads those.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import * as lezer from '../src/lib/stippencode.ts';

const hier = dirname(fileURLToPath(import.meta.url));
const ctx = {};
vm.runInNewContext(readFileSync(join(hier, '../../shared/stippencode.js'), 'utf8'), ctx);
const teken = ctx.Stippencode;
let fout = 0;
const check = (ok, wat) => { if (!ok) { fout++; console.log('FOUT', wat); } };

// 1. Same layout
check(JSON.stringify(teken.RINGEN) === JSON.stringify(lezer.RINGEN), 'RINGEN verschillen');
check(teken.TEKENS === lezer.TEKENS && teken.GROOT === lezer.GROOT && teken.KLEIN === lezer.KLEIN, 'maten verschillen');

// 2. Reed-Solomon
let zaad = 12345;
const rnd = () => { zaad = (zaad * 1103515245 + 12345) & 0x7fffffff; return zaad / 0x7fffffff; };
const codeNa = () => Array.from({ length: 8 }, () => teken.TEKENS[Math.floor(rnd() * 31)]).join('');
let goedRs = 0;
for (let t = 0; t < 300; t++) {
  const w = teken.symbolen(codeNa());
  check(lezer.rsHerstel(w)?.fouten === 0, 'schoon woord niet herkend');
  const nFout = 1 + (t % 3), kapot = w.slice(), plekken = new Set();
  while (plekken.size < nFout) plekken.add(Math.floor(rnd() * 14));
  for (const p of plekken) kapot[p] ^= 1 + Math.floor(rnd() * 31);
  const h = lezer.rsHerstel(kapot);
  if (h && h.fouten === nFout && h.woord.join() === w.join()) goedRs++;
}
check(goedRs === 300, `RS herstelde ${goedRs} van 300`);
let vierFout = 0;
for (let t = 0; t < 300; t++) {
  const w = teken.symbolen(codeNa()), kapot = w.slice(), plekken = new Set();
  while (plekken.size < 4) plekken.add(Math.floor(rnd() * 14));
  for (const p of plekken) kapot[p] ^= 1 + Math.floor(rnd() * 31);
  const h = lezer.rsHerstel(kapot);
  if (h && h.woord.join() !== w.join()) vierFout++;
}
console.log(`RS: 300/300 hersteld met 1 tot 3 fouten; bij 4 fouten ${vierFout} van 300 verkeerd "hersteld" (de rest geweigerd)`);

// 3. Drawn pictures. The design in units of the disc radius, y pointing down, like the frame draws it.
const LICHT = 246, NAVY = 44;
function ontwerp(bits) {
  const stip = [];
  teken.RINGEN.forEach((ring, k) => {
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2 - Math.PI / 2;
      stip.push([ring.r * Math.cos(a), ring.r * Math.sin(a), bits[k][i] ? teken.GROOT : teken.KLEIN]);
    }
  });
  // The moving middle (shared/koppelbeeld.js): a ring of 9 at 0.2 and a centre dot, caught at some moment of the wave
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 - Math.PI / 2;
    stip.push([0.2 * Math.cos(a), 0.2 * Math.sin(a), teken.GROOT * (0.4 + 0.6 * rnd())]);
  }
  stip.push([0, 0, teken.GROOT * (0.55 + 0.35 * rnd())]);
  return (u, v) => {
    const r = Math.hypot(u, v);
    if (r <= 1) {
      for (const [x, y, d] of stip) if ((u - x) ** 2 + (v - y) ** 2 <= d * d) return NAVY;
      return LICHT;
    }
    if (Math.abs(u) > 3.2 || Math.abs(v) > 2) return Math.abs(u) > 3.4 || Math.abs(v) > 2.2 ? 150 : 12;  // bezel, then the room
    return NAVY;
  };
}

function inverse3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((v) => v / det);
}

/** Renders the design: R = disc radius in pixels, turned, squashed (viewing angle) and with some perspective. */
function teken2(bits, { w = 1280, h = 720, R = 150, hoek = 0, plat = 1, px = 0, py = 0, dx = 0, dy = 0, waas = 0, ruis = 0, licht = 1 }) {
  const f = ontwerp(bits), co = Math.cos(hoek), si = Math.sin(hoek);
  // design -> image: rotate, squash in y, perspective, scale, move
  const M = [R * co, -R * si, w / 2 + dx, R * si * plat, R * co * plat, h / 2 + dy, px, py, 1];
  const N = inverse3([M[0], M[1], 0, M[3], M[4], 0, M[6], M[7], 1]);
  const beeld = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let som = 0;
    for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const X = x + ox - (w / 2 + dx), Y = y + oy - (h / 2 + dy);
      const U = N[0] * X + N[1] * Y + N[2], V = N[3] * X + N[4] * Y + N[5], W = N[6] * X + N[7] * Y + N[8];
      som += f(U / W, V / W);
    }
    beeld[y * w + x] = som / 4;
  }
  let uit = beeld;
  for (let ronde = 0; ronde < 2 && waas > 0; ronde++) {  // two box blurs, about a Gaussian
    const r = Math.max(1, Math.round(waas)), tmp = new Float32Array(w * h), nw = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += uit[y * w + xx]; n++; } } tmp[y * w + x] = s / n; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++; } } nw[y * w + x] = s / n; }
    uit = nw;
  }
  const data = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const n = ruis ? (rnd() + rnd() + rnd() - 1.5) * 2 * ruis : 0;
    data[i] = Math.max(0, Math.min(255, Math.round(uit[i] * licht + n)));
  }
  return { data, breedte: w, hoogte: h };
}

if (process.argv[2] === '--los') {  // node scripts/stippencode-test.mjs --los '{"R":220}'
  const code = codeNa(), b = teken2(teken.stippen(code), JSON.parse(process.argv[3] || '{}'));
  console.log('code', code);
  console.log('verwacht', teken.stippen(code).map((r) => r.join('')));
  const stil = process.argv[4] === 'kort';
  console.log('gelezen', lezer.leesStippen(b, (stap, wat) => {
    if (stap === 'bits') {
      wat.bits.forEach((r, k) => {
        const v = teken.stippen(code)[k].join(''), n = r.length, past = [];
        for (let s = 0; s < n; s++) { if ((r + r).slice(s, s + n) === v) past.push('+' + s); const omg = [...(r + r).slice(s, s + n)].reverse().join(''); if (omg === v) past.push('-' + s); }
        console.log('  ring', k, 'fase', wat.fasen[k].toFixed(3), r, 'past bij', past.join(' ') || 'niets');
      });
    } else if (stap === 'plekken') {
      // How far the predicted and the found dots are from the real ones, in dot spacings
      const o = JSON.parse(process.argv[3] || '{}'), R = o.R || 150, co = Math.cos(o.hoek || 0), si = Math.sin(o.hoek || 0), plat = o.plat || 1;
      const echt = (u, v) => { const W = (o.px || 0) * u + (o.py || 0) * v + 1; return [640 + (o.dx || 0) + (R * co * u - R * si * v) / W, 360 + (o.dy || 0) + (R * si * plat * u + R * co * plat * v) / W]; };
      const afstand = (lijst, k) => { const ring = teken.RINGEN[k], tussen = 2 * Math.PI * ring.r / ring.n * R; let som = 0; for (const [x, y] of lijst) { let min = 1e9; for (let i = 0; i < ring.n; i++) { const a = i / ring.n * 2 * Math.PI - Math.PI / 2; const [ex, ey] = echt(ring.r * Math.cos(a), ring.r * Math.sin(a)); min = Math.min(min, Math.hypot(ex - x, ey - y)); } som += min; } return (som / lijst.length / tussen).toFixed(2); };
      console.log('  ronde', wat.ronde, 'voorspeld', wat.voorspeld.map(afstand).join(' '), 'gevonden', wat.gevonden.map(afstand).join(' '));
    } else if (!stil || stap !== 'stand') console.log(' ', stap, JSON.stringify(wat));
  })?.code);
  process.exit(0);
}
const proeven = [
  ['recht, groot', { R: 220 }],
  ['recht, klein', { R: 90 }],
  ['gedraaid', { R: 160, hoek: 1.1 }],
  ['schuin 40 graden', { R: 180, hoek: 0.4, plat: 0.77 }],
  ['perspectief', { R: 170, hoek: -0.7, plat: 0.85, px: 0.08, py: -0.06 }],
  ['uit het midden', { R: 140, hoek: 2.5, dx: 260, dy: -110 }],
  ['wazig', { R: 170, hoek: 0.3, waas: 3 }],
  ['ruis en donker', { R: 150, hoek: 2, ruis: 10, licht: 0.6 }],
  ['alles samen', { R: 130, hoek: -2.2, plat: 0.82, px: -0.07, waas: 2, ruis: 6, licht: 0.8, dx: -120, dy: 60 }],
  ['groot beeld', { w: 1920, h: 1080, R: 300, hoek: 0.9, plat: 0.9, waas: 2 }],
];
for (const [naam, opties] of proeven) {
  let goed = 0, lezen = 0;
  const n = 6;
  for (let k = 0; k < n; k++) {
    const code = codeNa(), b = teken2(teken.stippen(code), { ...opties, hoek: (opties.hoek || 0) + k * 0.37 });
    const t1 = performance.now();
    const uit = lezer.leesStippen(b);
    lezen += performance.now() - t1;
    if (uit && uit.code === code) goed++;
    else if (uit) { fout++; console.log('FOUT verkeerde code', naam, code, uit.code); }
  }
  console.log(`${goed === n ? 'goed' : 'MIS '}  ${naam}: ${goed}/${n}  (lezen ${Math.round(lezen / n)} ms per beeld)`);
  if (goed < n - 1) fout++;
}
// No code: an empty disc must not give a code
{
  const leeg = teken.RINGEN.map((r) => new Array(r.n).fill(0));
  check(lezer.leesStippen(teken2(leeg, { R: 180 })) === null, 'lege schijf gaf een code');
}

// Real pictures
const vraag = createRequire(import.meta.url);
for (const pad of process.argv.slice(2)) {
  const { PNG } = vraag('pngjs');
  const png = PNG.sync.read(readFileSync(pad));
  const t0 = performance.now();
  const uit = lezer.leesStippen({ data: png.data, breedte: png.width, hoogte: png.height, kanalen: 4 });
  console.log(pad, uit ? `${uit.code} (fouten ${uit.fouten}, sync ${uit.sync})` : 'niets gevonden', `${Math.round(performance.now() - t0)} ms`);
}

console.log(fout ? `${fout} fout(en)` : 'Alles goed');
process.exit(fout ? 1 : 0);
