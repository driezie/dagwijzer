// Reads the frame's dot code (shared/stippencode.js draws it) from a camera picture.
// The layout below must stay the same as in shared/stippencode.js; scripts/stippencode-test.mjs checks that.
//
// How the reader works, in short:
// 1. The light disc is the brightest round thing: from a seed point (the middle of the picture, and the brightest
//    spot) rays go outwards until they reach the dark band around the disc. An ellipse through those edge points
//    gives the disc, also when the phone is held at an angle.
// 2. On every ring the dots lie evenly spaced, so one Fourier term says how far the ring is turned. Each dot is then
//    found exactly (its dark centre) and weighed: a big dot carries about six times the ink of a small one.
// 3. The ring sizes (18, 28 and 36 dots) leave only a few ways the rings can line up; the 12 sync dots and the
//    Reed-Solomon check decide which one is right, and put up to 3 wrongly read symbols right.
// No imports: this also runs in Node for the tests (node 24 strips the types).

export const TEKENS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const RINGEN = [
  { r: 0.40, n: 18, symbolen: [0, 1, 2], sync: [1, 0, 1] },
  { r: 0.60, n: 28, symbolen: [3, 4, 5, 6, 7], sync: [0, 1, 1] },
  { r: 0.80, n: 36, symbolen: [8, 9, 10, 11, 12, 13], sync: [1, 1, 0, 1, 0, 0] },
];
export const GROOT = 0.052, KLEIN = 0.021, LOGO = 0.26;

// GF(32), x^5 + x^2 + 1
const EXP: number[] = [], LOG: number[] = [];
{ let x = 1; for (let i = 0; i < 31; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 32) x ^= 37; } for (let i = 31; i < 62; i++) EXP[i] = EXP[i - 31]; }
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const inv = (a: number) => EXP[(31 - LOG[a]) % 31];
const macht = (p: number) => EXP[((p % 31) + 31) % 31];

/** Syndromes S0..S5 of a 14-symbol word (highest power first). */
function syndromen(w: number[]): number[] {
  const s: number[] = [];
  for (let j = 0; j < 6; j++) {
    let v = 0;
    for (const c of w) v = mul(v, EXP[j]) ^ c;
    s.push(v);
  }
  return s;
}

/** Solves a small linear system over GF(32); null when it has no single answer. */
function los(m: number[][], rechts: number[]): number[] | null {
  const n = rechts.length, a = m.map((rij, i) => rij.concat([rechts[i]]));
  for (let k = 0; k < n; k++) {
    let p = k;
    while (p < n && !a[p][k]) p++;
    if (p === n) return null;
    [a[k], a[p]] = [a[p], a[k]];
    const f = inv(a[k][k]);
    for (let j = k; j <= n; j++) a[k][j] = mul(a[k][j], f);
    for (let i = 0; i < n; i++) {
      if (i === k || !a[i][k]) continue;
      const g = a[i][k];
      for (let j = k; j <= n; j++) a[i][j] ^= mul(g, a[k][j]);
    }
  }
  return a.map((rij) => rij[n]);
}

/**
 * Puts up to 3 wrong symbols right. With only 14 symbols it simply tries every set of 1, 2 or 3 places
 * (469 sets at most) and solves for the error values: easy to check, and quick enough.
 */
export function rsHerstel(woord: number[]): { woord: number[]; fouten: number } | null {
  const n = woord.length, s = syndromen(woord);
  if (s.every((v) => v === 0)) return { woord: woord.slice(), fouten: 0 };
  const plekken: number[] = [];
  const probeer = (nu: number, vanaf: number): number[] | null => {
    if (plekken.length === nu) {
      const xs = plekken.map((i) => n - 1 - i);
      const e = los(Array.from({ length: nu }, (_, j) => xs.map((p) => macht(p * j))), s.slice(0, nu));
      if (!e || e.some((v) => v === 0)) return null;
      for (let j = nu; j < 6; j++) {
        let v = 0;
        xs.forEach((p, l) => { v ^= mul(e[l], macht(p * j)); });
        if (v !== s[j]) return null;
      }
      return e;
    }
    for (let i = vanaf; i < n; i++) {
      plekken.push(i);
      const e = probeer(nu, i + 1);
      if (e) return e;
      plekken.pop();
    }
    return null;
  };
  for (let nu = 1; nu <= 3; nu++) {
    plekken.length = 0;
    const e = probeer(nu, 0);
    if (e) {
      const uit = woord.slice();
      plekken.forEach((i, l) => { uit[i] ^= e[l]; });
      return { woord: uit, fouten: nu };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// The picture

/** A camera picture: grey (1 channel) or RGB(A) bytes, row after row. */
export type Beeld = { data: ArrayLike<number>; breedte: number; hoogte: number; kanalen?: number };
export type Ellips = { cx: number; cy: number; a: number; b: number; hoek: number };
export type Gelezen = { code: string; fouten: number; sync: number; ellips: Ellips };
/** For tests and diagnosis: called with what each step found. */
export type Log = (stap: string, wat?: unknown) => void;
const stil: Log = () => {};

type Grijs = { d: Float32Array; w: number; h: number; f: number };

/** Grey, and smaller when the picture is big (the reader needs about 10 pixels between dots, no more). */
function naarGrijs(b: Beeld): Grijs {
  const k = b.kanalen || 1, f = Math.max(1, Math.round(Math.max(b.breedte, b.hoogte) / 900));
  const w = Math.floor(b.breedte / f), h = Math.floor(b.hoogte / f), d = new Float32Array(w * h), src = b.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let som = 0;
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) {
      const i = ((y * f + dy) * b.breedte + x * f + dx) * k;
      som += k >= 3 ? 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2] : src[i];
    }
    d[y * w + x] = som / (f * f);
  }
  return { d, w, h, f };
}

function otsu(g: Grijs, x0: number, y0: number, x1: number, y1: number): number {
  const hist = new Array(256).fill(0);
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { hist[Math.max(0, Math.min(255, Math.round(g.d[y * g.w + x])))]++; n++; }
  let som = 0;
  for (let i = 0; i < 256; i++) som += i * hist[i];
  let somB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    somB += i * hist[i];
    const mB = somB / wB, mF = (som - somB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; t = i + 0.5; }
  }
  return t;
}

function pixel(g: Grijs, x: number, y: number): number {
  if (x < 0 || y < 0 || x > g.w - 1.001 || y > g.h - 1.001) return NaN;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * g.w + x0;
  return (g.d[i] * (1 - fx) + g.d[i + 1] * fx) * (1 - fy) + (g.d[i + g.w] * (1 - fx) + g.d[i + g.w + 1] * fx) * fy;
}

/**
 * Where to start looking: the middle of the picture, and the three places that look most like a light disc in a
 * dark surround (a light box with a darker ring around it, at three sizes). A white wall is light all over, so it
 * does not count.
 */
function zaden(g: Grijs, t: number): [number, number][] {
  const W = g.w + 1, som = new Float64Array(W * (g.h + 1));
  for (let y = 0; y < g.h; y++) {
    let rij = 0;
    for (let x = 0; x < g.w; x++) { rij += g.d[y * g.w + x] > t ? 1 : 0; som[(y + 1) * W + x + 1] = som[y * W + x + 1] + rij; }
  }
  const vak = (x0: number, y0: number, x1: number, y1: number) => {
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(g.w, Math.round(x1)); y1 = Math.min(g.h, Math.round(y1));
    const n = (x1 - x0) * (y1 - y0);
    return n > 0 ? [som[y1 * W + x1] - som[y0 * W + x1] - som[y1 * W + x0] + som[y0 * W + x0], n] : [0, 0];
  };
  const gevonden: { x: number; y: number; b: number; v: number }[] = [];
  for (const deel of [10, 6, 4]) {
    const b = Math.min(g.w, g.h) / deel, stap = Math.max(2, Math.round(b / 4));
    // The dark ring around must be in the picture too: a light corner of a room is not a disc
    for (let y = b; y <= g.h - b; y += stap) for (let x = b; x <= g.w - b; x += stap) {
      const [li, ni] = vak(x - b / 2, y - b / 2, x + b / 2, y + b / 2);
      const [lu, nu] = vak(x - b, y - b, x + b, y + b);
      if (nu - ni <= 0) continue;
      gevonden.push({ x, y, b, v: li / ni - (lu - li) / (nu - ni) });
    }
  }
  gevonden.sort((p, q) => q.v - p.v);
  const uit: [number, number][] = [[g.w / 2, g.h / 2]];
  for (const k of gevonden) {
    if (uit.length >= 4 || k.v < 0.25) break;
    if (uit.every(([x, y]) => Math.hypot(x - k.x, y - k.y) > k.b * 0.6)) uit.push([k.x, k.y]);
  }
  return uit;
}

/**
 * Rays from the seed outwards. A ray stops at the first dark stretch of at least L pixels: inside the disc the
 * longest dark stretch is a big dot (0.10 of the radius), the dark band around the disc is 0.25 of it. L is not
 * known beforehand (the disc can be any size in the picture), so several are tried. For each, an ellipse goes
 * through the edge points; the right L gives edges that nearly all lie on it. Other round things do that too (the
 * clock in the logo, the outside of the turning rings), so this gives every good ellipse, smallest first, and the
 * caller tries to read each.
 */
function vindEllips(g: Grijs, t: number, zx: number, zy: number, log: Log = stil): Ellips[] {
  const K = 96, Ls = [3, 4, 6, 8, 11, 16, 23, 32, 45, 64, 90, 128];
  type Rit = { start: number; lang: number; licht: boolean };
  const ritten: Rit[][] = [];
  for (let k = 0; k < K; k++) {
    const a = (k / K) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), rit: Rit[] = [];
    for (let r = 0; ; r++) {
      const x = Math.round(zx + dx * r), y = Math.round(zy + dy * r);
      if (x < 0 || y < 0 || x >= g.w || y >= g.h) break;
      const licht = g.d[y * g.w + x] > t, laatste = rit[rit.length - 1];
      if (laatste && laatste.licht === licht) laatste.lang++;
      else rit.push({ start: r, lang: 1, licht });
    }
    ritten.push(rit);
  }
  const kandidaten: { e: Ellips; score: number }[] = [];
  for (const L of Ls) {
    const punten: [number, number][] = [];
    ritten.forEach((rit, k) => {
      const donker = rit.find((s) => !s.licht && s.lang >= L && s.start > 0);
      if (!donker) return;
      const a = (k / K) * Math.PI * 2;
      punten.push([zx + Math.cos(a) * donker.start, zy + Math.sin(a) * donker.start]);
    });
    if (punten.length < K * 0.5) continue;
    const e = ellipsDoor(punten);
    if (!e) continue;
    const straal = Math.sqrt(e.a * e.b);
    if (straal < 30 || L < 0.08 * straal || L > 0.3 * straal) continue;  // under 30 pixels the dots are too small
    const score = punten.filter(([x, y]) => Math.abs(verhouding(e, x, y) - 1) < 0.06).length;
    log('ellips', { L, punten: punten.length, score, cx: Math.round(e.cx), cy: Math.round(e.cy), a: Math.round(e.a), b: Math.round(e.b) });
    if (score >= K * 0.5) kandidaten.push({ e, score });
  }
  if (!kandidaten.length) return [];
  const top = Math.max(...kandidaten.map((k) => k.score));
  const goed = kandidaten.filter((k) => k.score >= top * 0.8).map((k) => k.e);
  goed.sort((p, q) => p.a * p.b - q.a * q.b);
  // The same ellipse often comes out of several L's: keep one of each
  return goed.filter((e, i) => !goed.slice(0, i).some((f) => Math.abs(f.a * f.b / (e.a * e.b) - 1) < 0.1 && Math.hypot(f.cx - e.cx, f.cy - e.cy) < 0.1 * f.a));
}

/** 1 on the ellipse, less inside, more outside. */
function verhouding(e: Ellips, x: number, y: number): number {
  const co = Math.cos(e.hoek), si = Math.sin(e.hoek);
  const u = (x - e.cx) * co + (y - e.cy) * si, v = -(x - e.cx) * si + (y - e.cy) * co;
  return Math.hypot(u / e.a, v / e.b);
}

/** Least-squares ellipse (a conic through the points), with the worst points dropped twice. */
function ellipsDoor(punten: [number, number][]): Ellips | null {
  let pts = punten;
  let e: Ellips | null = null;
  for (let ronde = 0; ronde < 3; ronde++) {
    if (pts.length < 12) return null;
    let mx = 0, my = 0;
    for (const [x, y] of pts) { mx += x; my += y; }
    mx /= pts.length; my /= pts.length;
    let sc = 0;
    for (const [x, y] of pts) sc += Math.hypot(x - mx, y - my);
    sc = sc / pts.length || 1;
    const N = Array.from({ length: 5 }, () => new Array(6).fill(0));
    for (const [px, py] of pts) {
      const x = (px - mx) / sc, y = (py - my) / sc, rij = [x * x, x * y, y * y, x, y];
      for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) N[i][j] += rij[i] * rij[j]; N[i][5] += rij[i]; }
    }
    const c = losReeel(N);
    if (!c) return null;
    const [A, B, C, D, E] = c;
    const det = 4 * A * C - B * B;
    if (det <= 0) return null;
    const x0 = (B * E - 2 * C * D) / det, y0 = (B * D - 2 * A * E) / det;
    const F = (D * x0 + E * y0) / 2 - 1;
    const hoek = 0.5 * Math.atan2(B, A - C);
    const co = Math.cos(hoek), si = Math.sin(hoek);
    const l1 = A * co * co + B * co * si + C * si * si, l2 = A * si * si - B * co * si + C * co * co;
    if (l1 <= 0 || l2 <= 0 || F >= 0) return null;
    e = { cx: mx + x0 * sc, cy: my + y0 * sc, a: Math.sqrt(-F / l1) * sc, b: Math.sqrt(-F / l2) * sc, hoek };
    const ef = e;
    const rest = pts.map(([x, y]) => Math.abs(verhouding(ef, x, y) - 1));
    const med = rest.slice().sort((p, q) => p - q)[Math.floor(rest.length / 2)];
    const grens = Math.max(0.03, 3 * med);
    const over = pts.filter((_, i) => rest[i] <= grens);
    if (over.length === pts.length) break;
    pts = over;
  }
  return e;
}

/** Gaussian elimination for the 5 x 6 normal equations. */
function losReeel(m: number[][]): number[] | null {
  const n = m.length, a = m.map((r) => r.slice());
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
    if (Math.abs(a[p][k]) < 1e-12) return null;
    [a[k], a[p]] = [a[p], a[k]];
    for (let i = k + 1; i < n; i++) {
      const f = a[i][k] / a[k][k];
      for (let j = k; j <= n; j++) a[i][j] -= f * a[k][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = a[i][n];
    for (let j = i + 1; j < n; j++) s -= a[i][j] * x[j];
    x[i] = s / a[i][i];
  }
  return x;
}

function mediaan(v: number[]): number {
  const s = v.filter((x) => !Number.isNaN(x)).sort((p, q) => p - q);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
}

type H = number[];  // 3 x 3, row after row: from the code's own plane (disc radius 1) to the picture

function naar(h: H, x: number, y: number): [number, number] {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

/** The homography that best maps the plane points onto the picture points (least squares, h33 = 1). */
function homografie(vlak: [number, number][], beeld: [number, number][]): H | null {
  let mx = 0, my = 0;
  for (const [x, y] of beeld) { mx += x; my += y; }
  mx /= beeld.length; my /= beeld.length;
  let sc = 0;
  for (const [x, y] of beeld) sc += Math.hypot(x - mx, y - my);
  sc = sc / beeld.length || 1;
  const N = Array.from({ length: 8 }, () => new Array(9).fill(0));
  vlak.forEach(([X, Y], i) => {
    const x = (beeld[i][0] - mx) / sc, y = (beeld[i][1] - my) / sc;
    for (const [rij, rechts] of [[[X, Y, 1, 0, 0, 0, -x * X, -x * Y], x], [[0, 0, 0, X, Y, 1, -y * X, -y * Y], y]] as [number[], number][]) {
      for (let a = 0; a < 8; a++) { for (let b = 0; b < 8; b++) N[a][b] += rij[a] * rij[b]; N[a][8] += rij[a] * rechts; }
    }
  });
  const v = losReeel(N);
  if (!v) return null;
  // Undo the scaling of the picture points
  const [a, b, c, d, e, f, g, h] = v;
  return [sc * a + mx * g, sc * b + mx * h, sc * c + mx, sc * d + my * g, sc * e + my * h, sc * f + my, g, h, 1];
}

/** Reads the dots around one ellipse. */
function leesRond(g: Grijs, e: Ellips, log: Log = stil): Gelezen | null {
  const co = Math.cos(e.hoek), si = Math.sin(e.hoek);
  let h: H = [e.a * co, -e.b * si, e.cx, e.a * si, e.b * co, e.cy, 0, 0, 1];
  const lees = (x: number, y: number) => { const [px, py] = naar(h, x, y); return pixel(g, px, py); };
  // Light: the plain edge of the disc, outside the outer ring. Dark: the band around the disc.
  const licht: number[] = [], donker: number[] = [];
  for (let k = 0; k < 72; k++) {
    const b = (k / 72) * Math.PI * 2, c = Math.cos(b), s = Math.sin(b);
    licht.push(lees(0.9 * c, 0.9 * s), lees(0.93 * c, 0.93 * s));
    donker.push(lees(1.1 * c, 1.1 * s), lees(1.14 * c, 1.14 * s));
  }
  const L = mediaan(licht), D = mediaan(donker);
  log('niveaus', { licht: Math.round(L), donker: Math.round(D) });
  if (!(L - D > 25)) return null;
  const inkt = (y: number) => Math.max(0, Math.min(1, (L - y) / (L - D)));
  const straal = Math.sqrt(e.a * e.b);

  /** The dark middle of a dot near (x, y), searched within w pixels; null when there is hardly any ink. */
  const midden = (x: number, y: number, w: number): [number, number, number] => {
    let sx = 0, sy = 0, sw = 0;
    for (let yy = Math.floor(y - w); yy <= Math.ceil(y + w); yy++) for (let xx = Math.floor(x - w); xx <= Math.ceil(x + w); xx++) {
      if ((xx - x) ** 2 + (yy - y) ** 2 > w * w || xx < 0 || yy < 0 || xx >= g.w || yy >= g.h) continue;
      const d = inkt(g.d[yy * g.w + xx]);
      sx += d * xx; sy += d * yy; sw += d;
    }
    return sw > 0 ? [sx / sw, sy / sw, sw] : [x, y, 0];
  };

  const fasen: number[] = [];
  let plekken: [number, number][][] = [];
  // A few rounds: find how far each ring is turned, find each dot's middle, then fit the perspective to the dots.
  // The ellipse alone puts the inner rings a bit off when the phone looks at an angle, so the fit starts with the
  // outer ring (closest to the edge, so best placed; its 36 evenly spaced dots alone fix the perspective) and takes
  // in a ring more each round. In the first rounds a ring may still be hard to see; only the last must be clear.
  const RONDES = 4;
  for (let ronde = 0; ronde < RONDES; ronde++) {
    fasen.length = 0;
    plekken = [];
    const vlak: [number, number][] = [], beeld: [number, number][] = [], gewicht: number[] = [];
    for (const [k, ring] of RINGEN.entries()) {
      const meedoen = k >= RINGEN.length - 1 - ronde;
      // The dots repeat n times around, so the n-th Fourier term points at them
      const M = ring.n * 8;
      let C = 0, S = 0, som = 0;
      for (let k = 0; k < M; k++) {
        const b = (k / M) * Math.PI * 2, c = Math.cos(b), s = Math.sin(b);
        let d = 0;
        for (const dr of [-0.06, -0.03, 0, 0.03, 0.06]) { const y = lees((ring.r + dr) * c, (ring.r + dr) * s); if (!Number.isNaN(y)) d = Math.max(d, inkt(y)); }
        C += d * Math.cos(ring.n * b); S += d * Math.sin(ring.n * b); som += d;
      }
      log('ring', { ronde, n: ring.n, sterkte: som ? +(Math.hypot(C, S) / som).toFixed(2) : 0 });
      if (!som || Math.hypot(C, S) / som < (ronde === RONDES - 1 ? 0.12 : 0.04)) return null;
      const stap = (Math.PI * 2) / ring.n;
      const fase = ((Math.atan2(S, C) / ring.n) % stap + stap) % stap;
      fasen.push(fase);
      // Where the model puts each dot, and the pixel distance to the next one there
      const voor: [number, number][] = [], tussen: number[] = [], vlakP: [number, number][] = [];
      for (let m = 0; m < ring.n; m++) {
        const b = fase + m * stap;
        vlakP.push([ring.r * Math.cos(b), ring.r * Math.sin(b)]);
        voor.push(naar(h, ring.r * Math.cos(b), ring.r * Math.sin(b)));
      }
      for (let m = 0; m < ring.n; m++) { const q = voor[(m + 1) % ring.n]; tussen.push(Math.hypot(q[0] - voor[m][0], q[1] - voor[m][1])); }
      const weinig = 0.1 * Math.PI * (KLEIN * straal) ** 2;
      const zoek = (x0: number, y0: number, m: number): [number, number, number] => {
        let x = x0, y = y0, inktSom = 0;
        for (let k = 0; k < 2; k++) {
          const [nx, ny, sw] = midden(x, y, 0.45 * tussen[m]);
          inktSom = sw;
          if (sw < weinig || Math.hypot(nx - x0, ny - y0) > 0.5 * tussen[m]) break;
          x = nx; y = ny;
        }
        return [x, y, inktSom];
      };
      // Under perspective the dots are not evenly spread around the ellipse: on one side they come closer, on the
      // other further apart, up to half a dot. So walk around the ring: start at the dot the model puts best, and
      // look for each next one a step on from the dot just found.
      let start = 0, bestAf = Infinity;
      for (let m = 0; m < ring.n; m++) {
        const [x, y, sw] = zoek(voor[m][0], voor[m][1], m);
        const af = Math.hypot(x - voor[m][0], y - voor[m][1]) / tussen[m];
        if (sw >= weinig && af < bestAf) { bestAf = af; start = m; }
      }
      const ringPlekken: [number, number][] = new Array(ring.n);
      let vorige: [number, number] | null = null;
      for (let stapje = 0; stapje < ring.n; stapje++) {
        const m = (start + stapje) % ring.n, mv = (m + ring.n - 1) % ring.n;
        const x0 = vorige ? vorige[0] + voor[m][0] - voor[mv][0] : voor[m][0];
        const y0 = vorige ? vorige[1] + voor[m][1] - voor[mv][1] : voor[m][1];
        const [x, y, sw] = zoek(x0, y0, m);
        ringPlekken[m] = [x, y];
        vorige = [x, y];
        if (meedoen && sw >= weinig) { vlak.push(vlakP[m]); beeld.push([x, y]); gewicht.push(tussen[m]); }
      }
      plekken.push(ringPlekken);
    }
    if (log !== stil) log('plekken', { ronde, h, voorspeld: RINGEN.map((ring, k) => Array.from({ length: ring.n }, (_, m) => naar(h, ring.r * Math.cos(fasen[k] + m * 2 * Math.PI / ring.n), ring.r * Math.sin(fasen[k] + m * 2 * Math.PI / ring.n)))), gevonden: plekken });
    if (ronde === RONDES - 1 || vlak.length < 24) break;
    let nieuw = homografie(vlak, beeld);
    if (!nieuw) break;
    // Once more without the dots that do not fit (a dot found next to the right one)
    const n1 = nieuw;
    const past = vlak.map(([X, Y], i) => { const [x, y] = naar(n1, X, Y); return Math.hypot(x - beeld[i][0], y - beeld[i][1]) < 0.3 * gewicht[i]; });
    if (past.filter(Boolean).length >= 24 && past.some((v) => !v)) nieuw = homografie(vlak.filter((_, i) => past[i]), beeld.filter((_, i) => past[i])) || nieuw;
    if (log !== stil) { const nn = nieuw; log('rest', { ronde, rest: +(vlak.reduce((som, [X, Y], i) => { const [x, y] = naar(nn, X, Y); return som + Math.hypot(x - beeld[i][0], y - beeld[i][1]) / gewicht[i]; }, 0) / vlak.length).toFixed(3), fasen: fasen.map((f) => +f.toFixed(3)) }); }
    h = nieuw;
  }

  // Weigh each dot's ink, in its own size (the perspective makes far dots smaller)
  const groottes: number[][] = RINGEN.map((ring, k) => plekken[k].map(([x, y], m) => {
    const b = fasen[k] + (m * 2 * Math.PI) / ring.n;
    const [px, py] = naar(h, ring.r * Math.cos(b), ring.r * Math.sin(b));
    const [qx, qy] = naar(h, ring.r * Math.cos(b + (2 * Math.PI) / ring.n), ring.r * Math.sin(b + (2 * Math.PI) / ring.n));
    const tussen = Math.hypot(qx - px, qy - py);
    const [, , sw] = midden(x, y, 0.45 * tussen);
    const pitch = (2 * Math.PI * ring.r) / ring.n;  // the same distance in disc radii
    return sw / (Math.PI * (GROOT * tussen / pitch) ** 2);
  }));

  // Big or small: split all 82 weights in two groups (Otsu), and check the groups really differ
  const alle = groottes.flat().sort((p, q) => p - q);
  let besteV = -1, grens = 0.5;
  for (let i = 1; i < alle.length; i++) {
    const a1 = alle.slice(0, i), a2 = alle.slice(i);
    const m1 = a1.reduce((s, v) => s + v, 0) / a1.length, m2 = a2.reduce((s, v) => s + v, 0) / a2.length;
    const v = a1.length * a2.length * (m2 - m1) ** 2;
    if (v > besteV) { besteV = v; grens = (alle[i - 1] + alle[i]) / 2; }
  }
  const grote = alle.filter((v) => v > grens), kleine = alle.filter((v) => v <= grens);
  if (!grote.length || !kleine.length) return null;
  const gemG = grote.reduce((s, v) => s + v, 0) / grote.length, gemK = kleine.reduce((s, v) => s + v, 0) / kleine.length;
  log('stippen', { groot: +gemG.toFixed(2), klein: +gemK.toFixed(2), grens: +grens.toFixed(2), aantalGroot: grote.length });
  if (gemG < 0.4 || gemK > 0.5 * gemG) return null;  // a faded (expired) code, or no dots at all
  const bits = groottes.map((maten) => maten.map((v) => (v > grens ? 1 : 0)));
  log('bits', { fasen, bits: bits.map((r) => r.join('')) });

  // Try every way the outer ring can be turned (and mirrored, for a front camera); the inner rings must agree
  const buiten = RINGEN.length - 1, nB = RINGEN[buiten].n;
  let best: Gelezen | null = null, bestScore = Infinity;
  for (const spiegel of [false, true]) {
    for (let j = 0; j < nB; j++) {
      const theta = fasen[buiten] + (spiegel ? -Math.PI / 2 : Math.PI / 2) + (j * 2 * Math.PI) / nB;
      let afwijking = 0, syncFout = 0;
      const ringBits: number[][] = [];
      RINGEN.forEach((ring, k) => {
        const s = ((theta + (spiegel ? Math.PI / 2 : -Math.PI / 2) - fasen[k]) * ring.n) / (2 * Math.PI);
        const sr = Math.round(s);
        afwijking += Math.abs(s - sr);
        const rb: number[] = [];
        for (let i = 0; i < ring.n; i++) {
          const m = spiegel ? sr - i : sr + i;
          rb.push(bits[k][((m % ring.n) + ring.n) % ring.n]);
        }
        ringBits.push(rb);
        const data = ring.symbolen.length * 5;
        ring.sync.forEach((v, i) => { if (rb[data + i] !== v) syncFout++; });
      });
      if (afwijking < 0.9) log('stand', { spiegel, j, afwijking: +afwijking.toFixed(2), syncFout });
      if (afwijking > 0.9 || syncFout > 2) continue;
      const symbolen: number[] = new Array(14).fill(0);
      RINGEN.forEach((ring, k) => ring.symbolen.forEach((t, i) => {
        let v = 0;
        for (let b = 0; b < 5; b++) v = (v << 1) | ringBits[k][i * 5 + b];
        symbolen[t] = v;
      }));
      const h = rsHerstel(symbolen);
      if (!h || h.woord.slice(0, 8).some((v) => v > 30)) continue;
      const score = h.fouten * 2 + syncFout + afwijking;
      if (score < bestScore) {
        bestScore = score;
        best = { code: h.woord.slice(0, 8).map((v) => TEKENS[v]).join(''), fouten: h.fouten, sync: syncFout, ellips: e };
      }
    }
  }
  return best;
}

/** Reads the dot code in a picture: the 8-character code, or null when there is none (or not sharp enough). */
export function leesStippen(beeld: Beeld, log: Log = stil): Gelezen | null {
  const g = naarGrijs(beeld);
  const t = otsu(g, Math.round(g.w * 0.2), Math.round(g.h * 0.2), Math.round(g.w * 0.8), Math.round(g.h * 0.8));
  log('drempel', { t, w: g.w, h: g.h });
  for (const [zx, zy] of zaden(g, t)) {
    log('zaad', { x: Math.round(zx), y: Math.round(zy) });
    for (const e0 of vindEllips(g, t, zx, zy, log)) {
      // Once more from the middle of this ellipse: rays from the centre meet the edge square on
      const opnieuw = vindEllips(g, t, e0.cx, e0.cy).filter((f) => Math.abs(f.a * f.b / (e0.a * e0.b) - 1) < 0.3);
      const e = opnieuw[0] || e0;
      log('probeer', { cx: Math.round(e.cx), cy: Math.round(e.cy), a: Math.round(e.a), b: Math.round(e.b) });
      const uit = leesRond(g, e, log);
      if (uit) {
        const f = g.f;
        return { ...uit, ellips: { cx: e.cx * f, cy: e.cy * f, a: e.a * f, b: e.b * f, hoek: e.hoek } };
      }
    }
  }
  return null;
}
