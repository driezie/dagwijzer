// Pairing: codes that add a phone to a household, and new screens that sign themselves up.
import crypto from 'node:crypto';
import { config } from '../config.js';
import { escapeHtml, randomId, randomKey, safeEqual, sha256 } from '../http.js';
import { dropExpired } from '../limits.js';
import { allHouseholds, findPendingScreen, pendingScreens, setPendingScreens } from '../households/registry.js';
import { Part } from '../households/household.js';
import { queueForFrames } from './screens.js';

// Codes: 8 characters without look-alikes (0/O, 1/I/L). Kept in memory as a hash only.
export const CODE_CHARACTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[\s-]/g, '');
export const isCodeShape = (c) => c.length === 8 && [...c].every((t) => CODE_CHARACTERS.includes(t));
const newCode = () => Array.from({ length: 8 }, () => CODE_CHARACTERS[crypto.randomInt(CODE_CHARACTERS.length)]).join('');
const readable = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;

// ── Pairing codes of a household: 10 minutes, once, at most 5 open ──
export function makePairingCode(h) {
  const now = Date.now();
  h.pairingCodes = h.pairingCodes.filter((k) => k.expires > now);
  while (h.pairingCodes.length >= 5) h.pairingCodes.shift();
  const code = newCode();
  const entry = { hash: sha256(code), expires: now + 10 * 60e3 };
  h.pairingCodes.push(entry);
  return { code: readable(code), verloopt: entry.expires };
}

// Use a pairing code: returns the household it belongs to, or null. Remembers for 10 minutes who used it,
// so the frame that shows the code can say "Gekoppeld met Sanne" (never the code itself).
export function usePairingCode(input, name) {
  const hash = sha256(normalizeCode(input));
  for (const h of allHouseholds()) {
    const entry = h.pairingCodes.find((k) => safeEqual(k.hash, hash) && k.expires > Date.now());
    if (!entry) continue;
    h.pairingCodes = h.pairingCodes.filter((k) => k !== entry);
    dropExpired(h.usedPairingCodes);
    h.usedPairingCodes.set(hash, { name: name || 'Telefoon', expires: Date.now() + 10 * 60e3 });
    return h;
  }
  return null;
}

// State of a code for the frame that shows it: used (by whom), still open, or expired/unknown. Only this household's codes.
export function pairingCodeStatus(h, input) {
  const hash = sha256(normalizeCode(input));
  dropExpired(h.usedPairingCodes);
  const used = h.usedPairingCodes.get(hash);
  if (used) return { gebruikt: true, naam: used.name, verlopen: false };
  const open = h.pairingCodes.some((k) => safeEqual(k.hash, hash) && k.expires > Date.now());
  return { gebruikt: false, verlopen: !open };
}

// ── New screens: sign up without a household, set up by a phone ──
// The screen asks for its own key ("dws_..."), shows a code with a QR code, and works as a frame as soon as a
// phone used that code. The first phone that does starts a new household and becomes its owner.
const screenCodes = new Map();  // screen id → { hash, expires }: the code a screen shows, 30 minutes, in memory only

export function signUpScreen(model) {
  const now = Date.now();
  // Screens nobody set up within a day go, and at most 20 wait at a time
  let list = pendingScreens().filter((s) => now - s.created < 864e5);
  if (list.length >= 20) list = list.slice(list.length - 19);
  const key = 'dws_' + randomKey(32);
  list.push({ id: randomId(8), hash: sha256(key), created: now, model });
  setPendingScreens(list);
  return key;
}

export function makeScreenCode(screen) {
  const code = newCode();
  const entry = { hash: sha256(code), expires: Date.now() + 30 * 60e3 };
  screenCodes.set(screen.id, entry);
  return { code: readable(code), bare: code, verloopt: entry.expires };
}
export const screenCodeOpen = (screen) => (screenCodes.get(screen.id)?.expires || 0) > Date.now();

// The pending screen whose open code this is, or null
export function pendingScreenByCode(input) {
  const hash = sha256(normalizeCode(input));
  for (const [id, entry] of screenCodes) {
    if (entry.expires > Date.now() && safeEqual(entry.hash, hash)) return pendingScreens().find((s) => s.id === id) || null;
  }
  return null;
}
export { findPendingScreen };

// Move a pending screen into a household. linkedBy: the name the screen shows; phoneId: the phone that did it.
// ready false: the app still walks through its setup steps, and the screen keeps showing its onboarding until
// that phone calls POST /api/beheer/scherm/klaar.
export function linkScreen(h, pending, linkedBy, phoneId, ready) {
  setPendingScreens(pendingScreens().filter((s) => s.id !== pending.id));
  screenCodes.delete(pending.id);
  const now = Date.now();
  h.state.screens.push({ id: pending.id, hash: pending.hash, created: pending.created, linkedAt: now, linkedBy: linkedBy || null,
    phoneId, readyAt: ready ? now : 0, model: pending.model || '' });
  // A screen that joins a household with the glass look on gets it too (the other screens got it as a command)
  if (h.state.glass) queueForFrames(h, 'glas', 'aan', { screenId: pending.id });
  h.save(); h.changed(Part.COMMANDS);
  h.log(`Nieuw scherm ${ready ? 'ingesteld' : 'gekoppeld'}${linkedBy ? ` door ${linkedBy}` : ''}`);
}

export const screenReady = (s) => s.readyAt !== 0;

// Name the screen shows: the phone's current name (the app asks it after pairing), else who set it up
export function screenLinkedBy(h, s) {
  const phone = s.phoneId && h.state.phones.find((p) => p.id === s.phoneId);
  return (phone && phone.name !== 'Telefoon' ? phone.name : s.linkedBy) || null;
}

// /k/<CODE>: what the phone camera opens after scanning the QR code on a screen. It tries the app at once;
// it never says whether the code is valid (no oracle), the app checks that when pairing.
export function pairingPage(code, hubAddress) {
  const app = `dagwijzer://koppelen?koppel=${code}&hub=${encodeURIComponent(hubAddress)}`;
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>NuenZo koppelen</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #F4F7FA; color: #0B2A3F; }
  main { max-width: 28rem; margin: 0 auto; padding: 48px 24px; display: flex; flex-direction: column; gap: 24px; text-align: center; }
  h1 { font-size: 28px; line-height: 1.2; margin: 0; text-wrap: balance; }
  p { font-size: 18px; line-height: 1.5; margin: 0; text-wrap: pretty; }
  .knop { display: flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 24px; border-radius: 28px;
          background: #0B2A3F; color: #fff; font-size: 20px; font-weight: 600; text-decoration: none; }
  .knop.tweede { background: transparent; color: #0B2A3F; box-shadow: inset 0 0 0 2px #0B2A3F; }
  .code { font-size: 40px; font-weight: 700; letter-spacing: 0.08em; font-variant-numeric: tabular-nums; user-select: all; }
</style>
</head>
<body>
<main>
  <h1>Koppel je telefoon aan NuenZo</h1>
  <a class="knop" href="${escapeHtml(app)}">Open de app NuenZo</a>
${config.appDownloadUrl
    ? `  <a class="knop tweede" href="${escapeHtml(config.appDownloadUrl)}">Installeer de app eerst</a>
  <p>Typ daarna deze code in de app.</p>`
    : '  <p>Heb je de app nog niet? Vraag iemand van de familie om een uitnodiging.</p>'}
  <p class="code">${readable(code)}</p>
</main>
<script>location.href = ${JSON.stringify(app).replace(/</g, '\\u003c')};</script>
</body>
</html>`;
}
