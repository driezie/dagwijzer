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

// Notification kinds a phone can switch off. The values are wire names; a kind missing on an older phone counts as on.
// ('batterij' still exists in phones' settings for older app versions, but nothing sends it: screens have no battery.)
export const NOTIFICATION_KINDS = ['antwoord', 'gelezen', 'storing', 'batterij', 'foto', 'agenda', 'slaap'];
export const Notification = { ANSWER: 'antwoord', READ: 'gelezen', OUTAGE: 'storing', PHOTO: 'foto', CALENDAR: 'agenda', SLEEP: 'slaap' };
export const notificationSettings = (phone) => Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, !phone.notifications || phone.notifications[k] !== false]));

// Push to the phones of this household that want this kind
export async function push(household, kind, title, body, url = '/') {
  const targets = household.state.phones.filter((p) => p.push && notificationSettings(p)[kind]);
  for (let i = 0; i < targets.length; i += 100) {
    const batch = targets.slice(i, i + 100);
    try {
      const r = await fetch(config.expoPushUrl, {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(config.expoToken ? { Authorization: `Bearer ${config.expoToken}` } : {}) },
        body: JSON.stringify(batch.map((p) => ({ to: p.push, title, body, data: { url, soort: kind }, sound: 'default', priority: 'high', channelId: 'standaard' }))),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { household.log(`Pushmelding mislukt (${r.status}): ${title}`); continue; }
      (Array.isArray(j.data) ? j.data : []).forEach((ticket, n) => {
        if (ticket && ticket.status === 'error' && ticket.details && ticket.details.error === 'DeviceNotRegistered' && batch[n]) {
          batch[n].push = null; household.save();
          household.log(`Pushmelding: ${batch[n].name} krijgt geen meldingen meer (app weg of meldingen uit)`);
        }
      });
      household.log(`Pushmelding verstuurd: ${title} (${batch.length} telefoon${batch.length === 1 ? '' : 's'})`);
    } catch (e) { household.log(`Pushmelding mislukt: ${e.message}`); }
  }
}
