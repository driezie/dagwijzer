// Signing in: the admin page (password or Google), Google for the app (PKCE), linking Google Agenda,
// and Google's push messages about changed appointments.
import crypto from 'node:crypto';
import { config, googleEnabled, googleUrls } from '../config.js';
import { clientIp, readBody, sendJson, sha256, safeEqual, sleep } from '../http.js';
import { dropExpired, loginAttempts, tooManyAttempts } from '../limits.js';
import { hasSession, sessionCookie } from '../auth.js';
import { adminReachable, viaTailnet } from '../tailnet.js';
import { findByGoogleChannel, householdById, mainHousehold } from '../households/registry.js';
import { googleToken, keepChannels, refreshCalendar } from '../features/calendar.js';

// Google for the app: the state remembers where to return to; after Google a 2-minute exchange code
const appStates = new Map();      // state → { returnTo, challenge, expires }
export const exchangeCodes = new Map();  // sha256(code) → { email, challenge, expires }
// Linking Google Agenda for one household: the app asks a one-time ticket (its key never goes in an address),
// opens /auth/google?doel=agenda&kaartje=… in the browser, and the state then remembers the household server-side.
const linkTickets = new Map();    // sha256(ticket) → { householdId, returnTo, expires }
const agendaStates = new Map();   // state → { householdId, returnTo, expires }
export const appReturnAllowed = (t) => t.startsWith('dagwijzer://') || (config.appDev && t.startsWith('exp://'));
const withQuery = (address, q) => `${address}${address.includes('?') ? '&' : '?'}${new URLSearchParams(q)}`;

export function makeGoogleLinkTicket(householdId, returnTo = null) {
  dropExpired(linkTickets);
  const ticket = crypto.randomBytes(24).toString('base64url');
  linkTickets.set(sha256(ticket), { householdId, returnTo, expires: Date.now() + 10 * 60e3 });
  return `${config.publicUrl}/auth/google?${new URLSearchParams({ doel: 'agenda', kaartje: ticket })}`;
}

// Exchange code + PKCE verifier from the app → the Google address, or null. Each code works once.
export function useExchangeCode(code, verifier) {
  const entry = exchangeCodes.get(sha256(code));
  exchangeCodes.delete(sha256(code));  // once, also when the verifier is wrong
  const challenge = crypto.createHash('sha256').update(String(verifier || '')).digest('base64url');
  return entry && entry.expires > Date.now() && safeEqual(challenge, entry.challenge) ? entry.email : null;
}

export async function authRoutes(req, res, url) {
  const p = url.pathname, method = req.method;
  const redirect = (location, cookies) => { res.writeHead(303, { Location: location, ...(cookies ? { 'Set-Cookie': cookies } : {}) }); res.end(); return true; };

  // BEHEER_ALLEEN_TAILSCALE=aan: signing in to the admin page only from the tailnet (password and Google)
  if (p === '/login' && method === 'POST' && !adminReachable(req)) return redirect('/?fout=tailscale');
  if (p === '/login' && method === 'POST') {
    const ip = clientIp(req);
    const form = new URLSearchParams((await readBody(req, 10000)).toString());
    if (!config.adminPassword || tooManyAttempts(ip) || !safeEqual(form.get('wachtwoord') || '', config.adminPassword)) {
      await sleep(1000);
      return redirect('/?fout=1');
    }
    loginAttempts.delete(ip);
    return redirect('/', sessionCookie(req, (req.headers['x-forwarded-proto'] || '').includes('https')));
  }
  if (p === '/uitloggen') return redirect('/', 'dw_sessie=; Path=/; Max-Age=0');
  if (p === '/api/inlog-opties') {
    sendJson(res, 200, { google: googleEnabled, wachtwoord: !!config.adminPassword, app: true, alleenTailscale: config.adminTailnetOnly, viaTailscale: viaTailnet(req) });
    return true;
  }

  // Sign in with Google, link Google Agenda, or pair a phone (doel=app): first to Google...
  if (p === '/auth/google' && googleEnabled) {
    const goal = ['agenda', 'app'].includes(url.searchParams.get('doel')) ? url.searchParams.get('doel') : 'login';
    if (goal === 'login' && !adminReachable(req)) return redirect('/?fout=tailscale');
    const state = crypto.randomBytes(18).toString('base64url');
    if (goal === 'agenda') {
      // With a ticket from the app: that household. Without: the admin page, for the main household.
      const ticket = url.searchParams.get('kaartje');
      let link = null;
      if (ticket) {
        link = linkTickets.get(sha256(ticket));
        linkTickets.delete(sha256(ticket));  // once
        if (!link || link.expires < Date.now()) { sendJson(res, 400, { fout: 'deze koppellink is verlopen; probeer het opnieuw vanuit de app' }); return true; }
      } else if (hasSession(req)) link = { householdId: mainHousehold().id, returnTo: null };
      else return redirect('/');
      dropExpired(agendaStates);
      agendaStates.set(state, { householdId: link.householdId, returnTo: link.returnTo, expires: Date.now() + 10 * 60e3 });
    }
    if (goal === 'app') {
      const returnTo = url.searchParams.get('terug') || '', challenge = url.searchParams.get('uitdaging') || '';
      if (!appReturnAllowed(returnTo) || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) { sendJson(res, 400, { fout: 'ongeldig terugadres of uitdaging' }); return true; }
      dropExpired(appStates);
      appStates.set(state, { returnTo, challenge, expires: Date.now() + 10 * 60e3 });
    }
    // Agenda: read the calendars, and add or remove appointments from the app (calendar.events)
    const scope = goal === 'agenda' ? 'openid email https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events' : 'openid email';
    const q = new URLSearchParams({
      client_id: config.googleClientId, redirect_uri: `${config.publicUrl}/auth/google/terug`, response_type: 'code', scope, state,
      ...(goal === 'agenda' ? { access_type: 'offline', prompt: 'consent' } : { prompt: 'select_account' }),
    });
    const secure = config.publicUrl.startsWith('https') ? '; Secure' : '';
    return redirect(`${googleUrls.auth}?${q}`, `dw_state=${state}.${goal}; HttpOnly; SameSite=Lax; Path=/auth; Max-Age=600${secure}`);
  }

  // Google says an appointment changed: fetch that household's calendar again. Always 200, so Google does not keep retrying.
  if (p === '/google/agenda-melding' && method === 'POST') {
    const h = findByGoogleChannel(String(req.headers['x-goog-channel-id'] || ''), String(req.headers['x-goog-channel-token'] || ''));
    if (h && req.headers['x-goog-resource-state'] !== 'sync') refreshCalendar(h);
    res.writeHead(200); res.end(); return true;
  }

  // ...and back from Google
  if (p === '/auth/google/terug' && googleEnabled) {
    const m = /(?:^|;\s*)dw_state=([^.;]+)\.(login|agenda|app)/.exec(req.headers.cookie || '');
    // For the app, every outcome goes back to the app's own address
    const states = m && m[2] === 'app' ? appStates : m && m[2] === 'agenda' ? agendaStates : null;
    const app = states ? states.get(m[1]) : null;
    if (app) states.delete(m[1]);
    const toApp = app && app.returnTo && app.expires > Date.now() ? (q) => redirect(withQuery(app.returnTo, q), 'dw_state=; Path=/auth; Max-Age=0') : null;
    if (!m || !safeEqual(m[1], url.searchParams.get('state') || '') || !url.searchParams.get('code') || (m[2] === 'app' && !toApp) || (m[2] === 'agenda' && !(app && app.expires > Date.now()))) {
      if (toApp) return toApp({ fout: 'google' });
      return redirect('/?fout=google');
    }
    const goal = m[2];
    const clearState = 'dw_state=; Path=/auth; Max-Age=0';
    try {
      const t = await googleToken({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: `${config.publicUrl}/auth/google/terug` });
      const who = await (await fetch(googleUrls.userinfo, { headers: { Authorization: `Bearer ${t.access_token}` } })).json();
      const email = String(who.email || '').toLowerCase();
      const allowed = who.email_verified && config.allowedEmails.includes(email);
      // Google sign-in (TOEGESTANE_EMAILS) is for the main household; an agenda link for the household it was asked for
      const h = goal === 'agenda' ? householdById(app.householdId) : mainHousehold();
      if (!h) throw new Error('huishouden bestaat niet meer');
      if (goal === 'app') {
        if (!allowed) { h.log(`Telefoon koppelen met Google geweigerd voor ${email || 'onbekend'}`); return toApp({ fout: 'geen-toegang' }); }
        dropExpired(exchangeCodes);
        const code = crypto.randomBytes(24).toString('base64url');
        exchangeCodes.set(sha256(code), { email, challenge: app.challenge, expires: Date.now() + 2 * 60e3 });
        return toApp({ code });
      }
      if (goal === 'login') {
        if (!adminReachable(req)) return redirect('/?fout=tailscale', clearState);
        if (!allowed) { h.log(`Google-inlog geweigerd voor ${email || 'onbekend'}`); return redirect('/?fout=geen-toegang', clearState); }
        h.log(`Ingelogd met Google: ${email}`);
        return redirect('/', [clearState, sessionCookie(req, config.publicUrl.startsWith('https'))]);
      }
      if (!t.refresh_token) throw new Error('Google gaf geen blijvende toegang; probeer opnieuw');
      // `scopes`: what the account allowed; whoever unticks "change appointments" at Google only gets reading
      h.google = { email, refreshToken: t.refresh_token, accessToken: t.access_token, expiresAt: Date.now() + (t.expires_in || 3600) * 1000, calendarIds: ['primary'], scopes: String(t.scope || '') };
      h.saveGoogle();
      h.log(`Google Agenda gekoppeld: ${email}`);
      refreshCalendar(h); keepChannels(h);
      if (toApp) return toApp({ agenda: 'gekoppeld' });
      return redirect('/?agenda=gekoppeld', clearState);
    } catch (e) {
      ((goal === 'agenda' && app && householdById(app.householdId)) || mainHousehold()).log(`Google mislukt: ${e.message}`);
      if (toApp) return toApp({ fout: 'google' });
      return redirect('/?fout=google');
    }
  }
  return false;
}
