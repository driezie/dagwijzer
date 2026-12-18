// Notifications: e-mail (Resend, main household only) and push to a household's phones (Expo)
import { config } from './config.js';

export const formatTime = (t) => new Intl.DateTimeFormat('nl-NL', { timeZone: config.timeZone, weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(t));

// MELDING_AAN is the main household's family. Other households have no mail address: they get push only.
export async function mail(household, subject, text) {
  if (!household.isMain) return;
  if (!config.resendKey || !config.mailTo) { household.log(`(geen e-mail ingesteld) ${subject}`); return; }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: config.mailFrom, to: config.mailTo.split(',').map((s) => s.trim()), subject, text }),
    });
    household.log(r.ok ? `E-mail verstuurd: ${subject}` : `E-mail mislukt (${r.status}): ${subject}`);
  } catch (e) { household.log(`E-mail mislukt: ${e.message}`); }
}

// Mail about a screen's health (offline, back online); can be switched off on its own
export function outageMail(household, subject, text) {
  if (!household.isMain) return;
  if (!config.outageMails) { household.log(`(storingsmails uit) ${subject}`); return; }
  return mail(household, subject, text);
}

// Notification kinds a phone can switch on or off. The values are wire names.
// ('batterij' still exists in phones' settings for older app versions, but nothing sends it: screens have no battery.)
export const NOTIFICATION_KINDS = ['antwoord', 'gelezen', 'storing', 'batterij', 'foto', 'agenda', 'slaap', 'bericht', 'meekijken'];
export const Notification = { ANSWER: 'antwoord', READ: 'gelezen', OUTAGE: 'storing', PHOTO: 'foto', CALENDAR: 'agenda', SLEEP: 'slaap', MESSAGE: 'bericht', WATCHING: 'meekijken' };
// On for a new phone and for a kind a phone never chose; the rest is off for now (Jelte, 18 December 2026)
export const NOTIFICATIONS_ON = new Set(['antwoord', 'gelezen', 'foto', 'bericht']);
export const defaultNotifications = () => Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, NOTIFICATIONS_ON.has(k)]));
export const notificationSettings = (phone) => Object.fromEntries(NOTIFICATION_KINDS.map((k) =>
  [k, phone.notifications && typeof phone.notifications[k] === 'boolean' ? phone.notifications[k] : NOTIFICATIONS_ON.has(k)]));

// Push to the phones of this household that want this kind; `except`: the phone that did it (it needs no news of itself)
export async function push(household, kind, title, body, url = '/', { except = null } = {}) {
  const targets = household.state.phones.filter((p) => p.push && p.id !== except && notificationSettings(p)[kind]);
  for (let i = 0; i < targets.length; i += 100) await sendPush(household, targets.slice(i, i + 100), title, body, { url, soort: kind });
}

const expoHeaders = () => ({ 'Content-Type': 'application/json', Accept: 'application/json', ...(config.expoToken ? { Authorization: `Bearer ${config.expoToken}` } : {}) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Send to these phones (at most 100). Returns per phone { phone, ok, reason, id }; logs what went wrong.
// Expo taking a notification is not delivery: a while later its receipt says whether Apple or Google delivered it.
export async function sendPush(household, phones, title, body, data = {}, { checkReceipts = true } = {}) {
  let tickets;
  try {
    const r = await fetch(config.expoPushUrl, {
      method: 'POST', signal: AbortSignal.timeout(15000), headers: expoHeaders(),
      body: JSON.stringify(phones.map((p) => ({ to: p.push, title, body, data, sound: 'default', priority: 'high', channelId: 'standaard' }))),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { household.log(`Pushmelding mislukt (${r.status}): ${title}`); return phones.map((phone) => ({ phone, ok: false, reason: `Expo gaf ${r.status}` })); }
    tickets = Array.isArray(j.data) ? j.data : [];
  } catch (e) { household.log(`Pushmelding mislukt: ${e.message}`); return phones.map((phone) => ({ phone, ok: false, reason: e.message })); }
  const results = phones.map((phone, n) => {
    const t = tickets[n] || {};
    if (t.status === 'ok') return { phone, ok: true, id: t.id };
    const reason = (t.details && t.details.error) || t.message || 'onbekend';
    if (reason === 'DeviceNotRegistered') { phone.push = null; household.save(); household.log(`Pushmelding: ${phone.name} krijgt geen meldingen meer (app weg of meldingen uit)`); }
    else household.log(`Pushmelding niet aangenomen voor ${phone.name}: ${reason}`);
    return { phone, ok: false, reason };
  });
  household.log(`Pushmelding verstuurd: ${title} (${phones.length} telefoon${phones.length === 1 ? '' : 's'})`);
  if (checkReceipts) void checkDelivery(household, results, title);
  return results;
}

// Ask Expo whether Apple/Google delivered; log only what failed. Returns the results with ok/reason filled in from the receipts.
export async function checkDelivery(household, results, title, delay = config.receiptDelayMs) {
  const ids = results.filter((x) => x.ok && x.id).map((x) => x.id);
  if (!config.expoReceiptsUrl || !ids.length) return results;
  await wait(delay);
  try {
    const r = await fetch(config.expoReceiptsUrl, { method: 'POST', signal: AbortSignal.timeout(15000), headers: expoHeaders(), body: JSON.stringify({ ids }) });
    const receipts = ((await r.json().catch(() => ({}))).data) || {};
    for (const x of results) {
      const rc = x.id && receipts[x.id];
      if (!rc) { if (x.ok && x.id) x.pending = true; continue; }
      if (rc.status === 'ok') { x.delivered = true; continue; }
      x.ok = false; x.reason = (rc.details && rc.details.error) || rc.message || 'onbekend';
      if (x.reason === 'DeviceNotRegistered') { x.phone.push = null; household.save(); }
      household.log(`Pushmelding niet afgeleverd bij ${x.phone.name}: ${title} (${x.reason}${rc.message && rc.message !== x.reason ? `: ${String(rc.message).slice(0, 120)}` : ''})`);
    }
  } catch (e) { household.log(`Pushmelding: afleverbewijs ophalen mislukt (${e.message})`); }
  return results;
}
