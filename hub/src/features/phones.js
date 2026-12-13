// Phones with the family app. Each phone has its own key ("dwa_..."); the hub keeps only its sha256,
// in the household the phone belongs to. A phone belongs to exactly one household.
import { randomId, randomKey, sha256 } from '../http.js';
import { notificationSettings } from '../notify.js';

export const PLATFORMS = new Set(['ios', 'android', 'web']);

export function createPhone(h, { name, platform, pairedBy, owner = false }) {
  const key = 'dwa_' + randomKey(32);
  const phone = { id: randomId(8), name, platform, hash: sha256(key), created: Date.now(), lastSeen: Date.now(), pairedBy, push: null,
    notifications: { antwoord: true, gelezen: true, storing: true, batterij: true, foto: true }, owner };
  h.state.phones.push(phone);
  h.save();
  h.log(`Telefoon gekoppeld: ${name} (${platform})`);
  return { sleutel: key, apparaat: { id: phone.id, naam: phone.name, eigenaar: !!phone.owner } };
}

// Note that a phone was used; written to disk at most once a minute
export function touchPhone(h, phone) {
  phone.lastSeen = Date.now();
  if (phone.lastSeen - (h.phonesSavedAt || 0) > 60e3) { h.phonesSavedAt = phone.lastSeen; h.save(); }
}

export function removePhone(h, phone) {
  h.state.phones = h.state.phones.filter((p) => p !== phone);
  h.save();
}

export const hasOwner = (h) => h.state.phones.some((p) => p.owner);

// The phone as the app sees it (/api/app/ik)
export const phoneForApp = (p) => ({ id: p.id, naam: p.name, platform: p.platform, gemaakt: p.created, door: p.pairedBy, eigenaar: !!p.owner,
  meldingen: notificationSettings(p), push: !!p.push });

// The phone in the list of phones (/api/beheer/apparaten)
export const phoneForList = (p, self) => ({ id: p.id, naam: p.name, platform: p.platform, gemaakt: p.created, laatst: p.lastSeen,
  door: p.pairedBy, eigenaar: !!p.owner, push: !!p.push, ikzelf: p === self });
