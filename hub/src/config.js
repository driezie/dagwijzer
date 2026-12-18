// Settings, all from environment variables (set in Coolify). The variable names are the ones already in use
// on the live hub, so they stay as they are.
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const HUB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const env = process.env;
const isOn = (v) => (v || '').toLowerCase() === 'aan';

export const config = {
  port: Number(env.PORT || 3000),
  vncPort: Number(env.VNC_POORT || 5500),
  dataDir: env.DATA_MAP || path.join(HUB_DIR, 'data'),
  timeZone: env.TIJDZONE || 'Europe/Amsterdam',
  publicUrl: (env.PUBLIEKE_URL || '').replace(/\/$/, ''),

  // Keys built into oma's devices; they always belong to the main household
  tabletToken: env.TABLET_TOKEN || '',
  frameToken: env.LIJST_TOKEN || '',
  testFrameToken: env.LIJST_TEST_TOKEN || '',
  // For kiosk/publiceer.py: may only publish updates and read the status
  updateToken: env.UPDATE_TOKEN || '',

  // Admin page login (the main household)
  adminPassword: env.BEHEER_WACHTWOORD || '',
  googleClientId: env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: env.GOOGLE_CLIENT_SECRET || '',
  allowedEmails: (env.TOEGESTANE_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  // BEHEER_ALLEEN_TAILSCALE=aan: admin login and admin session only from the tailnet (src/tailnet.js, TAILSCALE.md)
  adminTailnetOnly: isOn(env.BEHEER_ALLEEN_TAILSCALE),

  // Calendar: the iCal link is the main household's fallback when Google is not linked
  icalUrl: env.AGENDA_ICAL_URL || '',
  calendarDays: Number(env.AGENDA_DAGEN || 14),

  // Mail (Resend) goes to the main household's family only; other households get push notifications
  resendKey: env.RESEND_API_KEY || '',
  mailTo: env.MELDING_AAN || '',
  mailFrom: env.MELDING_VAN || 'NuenZo <onboarding@resend.dev>',
  // STORINGSMAILS=uit: no mail when a screen goes offline or comes back (answers still mail)
  outageMails: (env.STORINGSMAILS || 'aan').toLowerCase() !== 'uit',
  offlineMinutes: Number(env.OFFLINE_MINUTEN || 10),
  // The page on a frame sends a heartbeat every 10 s; only the tests change this
  pageSilentMs: Number(env.PAGINA_STIL_SEC || 180) * 1000,

  // Remote control of the old tablet (droidVNC-NG in repeater mode). Off unless VNC_DOORGEEFLUIK=aan:
  // then the hub listens on VNC_POORT, a tcp port open to the internet that only checks VNC_ID.
  vncRelay: isOn(env.VNC_DOORGEEFLUIK),
  vncId: env.VNC_ID || 'dagwijzer',
  vncPassword: env.VNC_WACHTWOORD || '',

  // App on family phones: push via Expo; APP_DEV=aan also allows exp:// (Expo Go) as the Google return address
  expoToken: env.EXPO_ACCESS_TOKEN || '',
  expoPushUrl: env.EXPO_PUSH_URL || 'https://exp.host/--/api/v2/push/send',
  // Where Expo says whether Apple or Google really delivered a notification. Off when a test sets its own push URL.
  expoReceiptsUrl: env.EXPO_RECEIPTS_URL || (env.EXPO_PUSH_URL ? '' : 'https://exp.host/--/api/v2/push/getReceipts'),
  receiptDelayMs: Number(env.PUSH_BEWIJS_SEC || 15) * 1000,
  // Photos from the app come together in one notification for the other phones, this long after the last one
  photoBundleMs: Number(env.FOTO_BUNDEL_SEC || 20) * 1000,
  appDev: isOn(env.APP_DEV),
  // Where the app can be installed (TestFlight, later the App Store); only https links
  appDownloadUrl: /^https:\/\//.test(env.APP_DOWNLOAD_URL || '') ? env.APP_DOWNLOAD_URL : '',

  // New screens may sign themselves up; each one that is set up starts its own household
  newScreensAllowed: env.NIEUWE_SCHERMEN === 'aan',
  maxHouseholds: Number(env.MAX_HOUSEHOLDS || 50),
};

// Google's addresses. GOOGLE_NEP_URL (tests only) points them all at a stand-in server.
const fakeGoogle = (env.GOOGLE_NEP_URL || '').replace(/\/$/, '');
export const googleUrls = {
  auth: fakeGoogle ? `${fakeGoogle}/auth` : 'https://accounts.google.com/o/oauth2/v2/auth',
  token: fakeGoogle ? `${fakeGoogle}/token` : 'https://oauth2.googleapis.com/token',
  revoke: fakeGoogle ? `${fakeGoogle}/revoke` : 'https://oauth2.googleapis.com/revoke',
  userinfo: fakeGoogle ? `${fakeGoogle}/userinfo` : 'https://openidconnect.googleapis.com/v1/userinfo',
  calendar: fakeGoogle ? `${fakeGoogle}/calendar/v3` : 'https://www.googleapis.com/calendar/v3',
};
export const googleEnabled = !!(config.googleClientId && config.googleClientSecret && config.publicUrl);

export function checkConfig() {
  if (config.tabletToken.length < 16) return 'TABLET_TOKEN (min. 16 tekens) is verplicht.';
  if (config.adminPassword && config.adminPassword.length < 8) return 'BEHEER_WACHTWOORD moet min. 8 tekens zijn.';
  if (!config.adminPassword && !(googleEnabled && config.allowedEmails.length)) {
    return 'Stel BEHEER_WACHTWOORD in, of Google-inlog (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIEKE_URL, TOEGESTANE_EMAILS).';
  }
  return null;
}

// Unchanged from the single-household hub, so existing admin sessions stay valid
export const sessionSecret = crypto.createHash('sha256').update('dagwijzer-sessie:' + config.tabletToken + config.adminPassword).digest();
