// Who is calling: every key leads to exactly one household and one role.
//   tablet     the old tablet (TABLET_TOKEN), main household
//   frame      oma's photo frame (LIJST_TOKEN, main household) or a screen set up from the app (dws_, its household)
//   testFrame  the test frame (LIJST_TEST_TOKEN): reads the main household, changes nothing
//   app        a phone with the app (dwa_), its household
import crypto from 'node:crypto';
import { config, sessionSecret } from './config.js';
import { bearer, safeEqual } from './http.js';
import { adminReachable } from './tailnet.js';
import { MAIN_FRAME_ID } from './households/household.js';
import { findPhone, findScreen, mainHousehold } from './households/registry.js';
import { touchPhone } from './features/phones.js';

const hasKey = (token) => token.length >= 16;

export function identifyScreen(key) {
  key = String(key || '');
  if (!key) return null;
  if (safeEqual(key, config.tabletToken)) return { household: mainHousehold(), role: 'tablet' };
  if (hasKey(config.frameToken) && safeEqual(key, config.frameToken)) return { household: mainHousehold(), role: 'frame', screenId: MAIN_FRAME_ID };
  if (hasKey(config.testFrameToken) && safeEqual(key, config.testFrameToken)) return { household: mainHousehold(), role: 'testFrame' };
  const found = findScreen(key);
  return found ? { household: found.household, role: 'frame', screenId: found.screen.id, screen: found.screen } : null;
}

export function identifyPhone(key) {
  const found = findPhone(key);
  if (!found) return null;
  touchPhone(found.household, found.phone);
  return { household: found.household, role: 'app', phone: found.phone };
}

export const identify = (key) => identifyScreen(key) || identifyPhone(key);
export const screenOf = (req) => identifyScreen(bearer(req));
export const phoneOf = (req) => identifyPhone(bearer(req));

// ── Admin session cookie: "<expiry>.<signature>". The admin page belongs to the main household. ──
export function makeSession() {
  const expires = String(Date.now() + 30 * 24 * 3600e3);
  return expires + '.' + crypto.createHmac('sha256', sessionSecret).update(expires).digest('base64url');
}
// With BEHEER_ALLEEN_TAILSCALE=aan a cookie only counts from the tailnet, so a stolen cookie is useless elsewhere.
export function hasSession(req) {
  if (!adminReachable(req)) return false;
  const m = /(?:^|;\s*)dw_sessie=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [expires, signature] = m[1].split('.');
  const expected = crypto.createHmac('sha256', sessionSecret).update(expires || '').digest('base64url');
  return !!signature && safeEqual(signature, expected) && Number(expires) > Date.now();
}
export const sessionCookie = (req, secure) => `dw_sessie=${makeSession()}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}${secure ? '; Secure' : ''}`;

// kiosk/publiceer.py: may publish updates and read the main household's status
export const isPublisher = (req) => config.updateToken.length >= 24 && safeEqual(bearer(req), config.updateToken);
