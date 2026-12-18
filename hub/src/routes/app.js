// /api/app/*: pairing a phone, and the phone's own settings. After pairing, a phone only reaches its own household.
import { config } from '../config.js';
import { clientIp, readJson, sendJson, sleep, textField } from '../http.js';
import { nearbyLooks, nearbyRequests, pairAttempts, pairFailures, tooManyAttempts, tooOften, windowOf } from '../limits.js';
import { canCreateHousehold, createHousehold, mainHousehold } from '../households/registry.js';
import { createPhone, PLATFORMS, phoneForApp, removePhone } from '../features/phones.js';
import { linkScreen, markCodeUsedBy, notePairingPhone, pendingScreenByCode, pendingScreenById, screenInfo, usePairingCode } from '../features/pairing.js';
import { askToPair, requestDone, requestFor, screensNear } from '../features/nearby.js';
import { profileView } from '../features/profile.js';
import { checkDelivery, NOTIFICATION_KINDS, notificationSettings, sendPush } from '../notify.js';
import { closePhoneConnections } from '../realtime/live.js';
import { useExchangeCode } from './auth.js';

// Pairing (no key yet): with a pairing code (joins the household that made it), with the code of a new screen
// (starts a new household, this phone is its owner), or with the exchange code from Google plus the PKCE verifier.
export async function pairRoute(req, res) {
  const reply = (status, data) => { sendJson(res, status, data); return true; };
  const ip = clientIp(req);
  let input = {};
  try { input = await readJson(req, 4000); } catch { return reply(400, { fout: 'ongeldig verzoek' }); }
  const platform = String(input.platform || '');
  if (!PLATFORMS.has(platform)) return reply(400, { fout: 'onbekend platform' });
  if (windowOf(pairFailures, 10 * 60e3).n >= 30 || tooManyAttempts(ip, pairAttempts)) {
    return reply(429, { fout: 'Te veel pogingen. Probeer het over 10 minuten opnieuw.' });
  }
  const givenName = textField(input.naam, 40);
  let household = null, pairedBy = null, pending = null, used = null;
  if (input.google) {
    const email = useExchangeCode(input.google, input.verifier);
    if (email) { household = mainHousehold(); pairedBy = `google:${email}`; }
  } else if ((used = usePairingCode(input.code, givenName))) {
    household = used.household;
    pairedBy = 'koppelcode';
  } else if (config.newScreensAllowed && (pending = pendingScreenByCode(input.code))) {
    if (!canCreateHousehold()) return reply(503, { fout: 'Er kunnen op dit moment geen nieuwe gezinnen bij. Probeer het later opnieuw.' });
    pairedBy = 'eigenaar';
  }
  if (!pairedBy) {
    if (windowOf(pairFailures, 10 * 60e3).n++ === 29) mainHousehold().log('Telefoon koppelen: te veel foute pogingen, 10 minuten op slot');
    await sleep(1000);
    return reply(401, { fout: 'Deze code klopt niet of is verlopen.' });
  }
  pairAttempts.delete(ip);
  const name = givenName || (pairedBy.startsWith('google:') ? pairedBy.slice(7).split('@')[0] : 'Telefoon');

  if (pending) return reply(200, pairNewScreen(pending, givenName, name, platform));
  const paired = createPhone(household, { name, platform, pairedBy });
  if (used) notePairingPhone(household, used.hash, paired.apparaat.id);
  // For the app's "found" moment: who the screens are for, and the frame whose code it was (not for a code made in the app)
  return reply(200, { ...paired, voor: profileView(household).naam, ...(used && used.screenId ? { scherm: screenInfo(household, used.screenId) } : {}) });
}

// The code of a new screen, or its tap after a request nearby: a new household, with this phone as owner.
// The screen waits for the app's setup steps.
function pairNewScreen(pending, givenName, name, platform) {
  const h = createHousehold();
  h.log('Nieuw gezin gemaakt met een nieuw scherm');
  const paired = createPhone(h, { name, platform, pairedBy: 'eigenaar', owner: true });
  linkScreen(h, pending, givenName, paired.apparaat.id, false);
  return { ...paired, nieuwScherm: true, scherm: { model: pending.model || '' } };
}

// Pairing nearby (no key yet): the app looks for screens that wait on its network, asks one to pair, and picks up the
// answer that someone gave with a tap on that screen. Yes pairs right there, with the same answer as /api/app/koppel.
export async function nearbyRoute(req, res, p) {
  const reply = (status, data) => { sendJson(res, status, data); return true; };
  const ip = clientIp(req);
  let input = {};
  try { input = await readJson(req, 2000); } catch { return reply(400, { fout: 'ongeldig verzoek' }); }
  const platform = String(input.platform || '');
  if (!PLATFORMS.has(platform)) return reply(400, { fout: 'onbekend platform' });

  // The app asks every second or two while its first screen is open
  if (p === '/api/app/zoek') {
    if (tooOften(nearbyLooks, ip, 120, 60e3)) return reply(429, { fout: 'Even rustig aan.' });
    return reply(200, { schermen: screensNear(ip, platform) });
  }
  if (p === '/api/app/verzoek') {
    if (tooOften(nearbyRequests, ip, 10, 10 * 60e3)) return reply(429, { fout: 'Te veel pogingen. Probeer het over 10 minuten opnieuw.' });
    const asked = askToPair(String(input.scherm || ''), ip, platform, textField(input.naam, 40));
    if (!asked) return reply(404, { fout: 'Dit scherm is niet meer in de buurt.' });
    return reply(200, asked);
  }
  // p === '/api/app/verzoek/status'
  const found = requestFor(String(input.verzoek || ''), String(input.geheim || ''));
  if (!found) return reply(404, { status: 'onbekend' });
  const { entry, request } = found;
  if (request.answer === 'nee') { requestDone(entry); return reply(200, { status: 'nee' }); }
  if (request.answer !== 'ja') return reply(200, { status: request.expires > Date.now() ? 'wacht' : 'verlopen' });
  requestDone(entry);
  const givenName = request.name || '', name = givenName || 'Telefoon';
  if (entry.kind === 'nieuw') {
    const pending = config.newScreensAllowed ? pendingScreenById(entry.pendingId) : null;
    if (!pending) return reply(410, { fout: 'Dit scherm wacht niet meer. Probeer het opnieuw.' });
    if (!canCreateHousehold()) return reply(503, { fout: 'Er kunnen op dit moment geen nieuwe gezinnen bij. Probeer het later opnieuw.' });
    return reply(200, { status: 'gekoppeld', ...pairNewScreen(pending, givenName, name, request.platform) });
  }
  const h = entry.h;
  const paired = createPhone(h, { name, platform: request.platform, pairedBy: 'in de buurt' });
  markCodeUsedBy(h, entry.codeHash, givenName, paired.apparaat.id);
  return reply(200, { status: 'gekoppeld', ...paired, voor: profileView(h).naam, scherm: screenInfo(h, entry.screenId) });
}

// The phone's own routes; who = { household, phone }
export async function appRoutes(req, res, url, who) {
  const p = url.pathname, method = req.method, h = who.household, phone = who.phone;
  const reply = (status, data) => { sendJson(res, status, data); return true; };
  if (p === '/api/app/ik' && method === 'GET') return reply(200, { apparaat: phoneForApp(phone) });
  if (p === '/api/app/uitloggen' && method === 'POST') {
    removePhone(h, phone);
    closePhoneConnections(h, phone.id);
    h.log(`Telefoon uitgelogd: ${phone.name}`);
    return reply(200, { ok: true });
  }
  // The app asks for the name after pairing (first-run steps)
  if (p === '/api/app/naam' && method === 'POST') {
    let input = {};
    try { input = await readJson(req, 2000); } catch { return reply(400, { fout: 'Vul een naam in.' }); }
    const name = textField(typeof input.naam === 'string' ? input.naam : '', 40);
    if (!name) return reply(400, { fout: 'Vul een naam in.' });
    phone.name = name;
    h.save(); h.log(`Telefoon heet nu ${name}`);
    return reply(200, { ok: true, apparaat: phoneForApp(phone) });
  }
  // A test notification to this phone: sends it, then waits for Expo's receipt to say whether Apple/Google delivered it
  if (p === '/api/app/push/test' && method === 'POST') {
    if (!phone.push) return reply(409, { fout: 'Meldingen staan uit op deze telefoon.' });
    if ((phone.lastTestPush || 0) > Date.now() - 20e3) return reply(429, { fout: 'Wacht even voor je nog een testmelding stuurt.' });
    phone.lastTestPush = Date.now();
    const [sent] = await sendPush(h, [phone], 'Testmelding', 'Meldingen van NuenZo komen aan op deze telefoon.', { url: '/meldingen', soort: 'test' }, { checkReceipts: false });
    if (!sent.ok) return reply(200, { afgeleverd: false, reden: sent.reason });
    const [checked] = await checkDelivery(h, [sent], 'Testmelding', Math.min(config.receiptDelayMs, 6000));
    return reply(200, { afgeleverd: checked.ok ? (checked.delivered ? true : null) : false, reden: checked.ok ? null : checked.reason });
  }

  if (p === '/api/app/push' && method === 'POST') {
    const { token, meldingen } = await readJson(req, 4000);
    if (token !== null && !/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/.test(String(token))) return reply(400, { fout: 'ongeldig pushtoken' });
    phone.push = token;
    if (meldingen && typeof meldingen === 'object') {
      phone.notifications ||= {};
      for (const kind of NOTIFICATION_KINDS) if (typeof meldingen[kind] === 'boolean') phone.notifications[kind] = meldingen[kind];
    }
    h.save();
    return reply(200, { ok: true, meldingen: notificationSettings(phone) });
  }
  return reply(404, { fout: 'onbekend' });
}
