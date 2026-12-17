// Brakes on guessing and flooding. These are for the whole hub, not per household.

// At most 5 attempts per 10 minutes per address
export const loginAttempts = new Map();
export const pairAttempts = new Map();  // pairing a phone, counted apart from the password login
export function tooManyAttempts(ip, counter = loginAttempts) {
  const now = Date.now(), c = counter.get(ip) || { n: 0, since: now };
  if (now - c.since > 10 * 60e3) { c.n = 0; c.since = now; }
  c.n += 1; counter.set(ip, c);
  return c.n > 5;
}

// A brake over all addresses together, so switching addresses does not help either
export function windowOf(counter, duration) {
  const now = Date.now();
  if (now - counter.since > duration) { counter.n = 0; counter.since = now; }
  return counter;
}
// At most max times per window per address (pairing nearby: looking around, and asking a screen)
export const nearbyLooks = new Map();
export const nearbyRequests = new Map();
export function tooOften(counter, ip, max, duration) {
  const now = Date.now(), c = counter.get(ip) || { n: 0, since: now, duration };
  if (now - c.since > duration) { c.n = 0; c.since = now; }
  c.n += 1; counter.set(ip, c);
  return c.n > max;
}
export const pairFailures = { n: 0, since: 0 };       // wrong pairing attempts: max 30 per 10 minutes
export const pairingCodesMade = { n: 0, since: 0 };   // pairing codes made: max 20 per hour
export const screensSignedUp = { n: 0, since: 0 };    // new screens: max 10 per hour

// Family link: at most 40 photos per hour per address, so a leaked link cannot fill the disk
export const familyUploads = new Map();
export function tooManyFamilyUploads(ip) {
  const now = Date.now(), c = familyUploads.get(ip) || { n: 0, since: now };
  if (now - c.since > 3600e3) { c.n = 0; c.since = now; }
  c.n += 1; familyUploads.set(ip, c);
  return c.n > 40;
}

// Forget addresses whose window has passed, so these counters do not grow forever
setInterval(() => {
  const now = Date.now();
  for (const [counter, duration] of [[loginAttempts, 10 * 60e3], [pairAttempts, 10 * 60e3], [familyUploads, 3600e3],
    [nearbyLooks, 60e3], [nearbyRequests, 10 * 60e3]]) {
    for (const [ip, c] of counter) if (now - c.since > duration) counter.delete(ip);
  }
}, 10 * 60e3).unref();

// Drop expired entries from a Map whose values have `expires`
export function dropExpired(map) {
  const now = Date.now();
  for (const [k, v] of map) if (v.expires < now) map.delete(k);
}
