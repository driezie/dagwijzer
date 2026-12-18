// One household: the unit of isolation. Everything a household has (profile, photos, phones, screens,
// calendar, log, command queues, live view) lives on its Household object and in its own folder.
// Code that handles a request first finds the household from the key, then only touches that household.
import fs from 'node:fs';
import path from 'node:path';
import { randomKey, writeJsonAtomic, readJsonFile } from '../http.js';
import { defaultNotifications } from '../notify.js';
import { ownsDataDir } from '../lease.js';

export const MAIN_HOUSEHOLD_ID = '1';
// The photo frame with the built-in LIJST_TOKEN key has no stored screen record; this is its id
export const MAIN_FRAME_ID = 'main-frame';

// Parts a screen can wait for. The values are the wire names the screens and the app already use.
export const Part = {
  MESSAGE: 'bericht', PHOTOS: 'fotos', PROFILE: 'profiel', RHYTHM: 'ritme',
  CALENDAR: 'agenda', THEME: 'thema', COMMANDS: 'opdrachten', BIRTHDAYS: 'verjaardagen',
};
const ALL_PARTS = Object.values(Part);
const APP_PARTS = [Part.PHOTOS, Part.PROFILE, Part.RHYTHM, Part.CALENDAR, Part.THEME, Part.BIRTHDAYS];  // 'opdrachten' is for screens only

export const FILES = {
  state: 'state.json', google: 'google.json', battery: 'battery.json',
  screenshot: 'screenshot.png', profilePhoto: 'profile.img', photos: 'photos', birthdayPhotos: 'birthdays',
};

export function emptyState() {
  return {
    version: 1,
    created: Date.now(),
    log: [],                  // [{ time, text }], newest first
    phones: [],               // see phones.js
    screens: [],              // screens with a dws_ key; see screens.js
    screenStatus: {},         // screen id → status of that screen
    screenQueues: {},         // screen id → commands waiting for that screen
    tablet: { lastHeartbeat: 0, info: {}, offlineReported: false, queue: [], screenshotTime: 0 },  // the old tablet
    profile: null,            // { name, photoType, version }
    photos: [],               // [{ id, caption, description, sender, time, source }], newest first
    birthdayPhotos: [],       // [{ key, name, id, time, by }], one photo per person; see birthdays.js
    familyToken: null,
    rhythm: null,             // null = the routine built into the screen
    dayParts: null,
    theme: null,
    glass: false,             // glass look on the screens (test, off unless chosen in the app)
    message: null,           // { id, time, content, delivered, read }
    answer: null,             // { id, text, time, by }
    hiddenAppointments: [],   // [{ id, title, date, time, allDay, at, by }]
    notificationReset: 1,     // see NOTIFICATION_RESET below
  };
}

// How many log lines a household keeps (newest first). Room for weeks of taps on the screens as well.
export const LOG_MAX = 5000;

// Raise to put every phone's notifications back to the defaults once more (notify.js NOTIFICATIONS_ON)
const NOTIFICATION_RESET = 1;

export class Household {
  constructor(id, dir, state) {
    this.id = id;
    this.dir = dir;
    this.state = { ...emptyState(), ...state };
    if (!this.state.familyToken) this.state.familyToken = randomKey(24);
    // Once (18 December 2026): every phone goes back to the default notifications, the rest off for now.
    // A household saved before this has no notificationReset; a new one starts with it.
    // (Read from the saved state itself: emptyState() already carries the marker for new households.)
    const reset = ((state && state.notificationReset) || 0) < NOTIFICATION_RESET;
    this.resetNotifications = reset && this.state.phones.length > 0;
    if (reset) {
      for (const p of this.state.phones) p.notifications = defaultNotifications();
      this.state.notificationReset = NOTIFICATION_RESET;
    }
    this.saveTimer = null;

    // Changes for the screens: one rising version, plus per part the version of its last change.
    // Starts at the clock, so after a restart every waiting screen sees a higher version and catches up.
    this.changes = { version: Date.now(), parts: Object.fromEntries(ALL_PARTS.map((p) => [p, 0])) };
    this.waiters = new Set();     // long polls at /api/tablet/wacht: { res, timer }
    this.stream = new Set();      // open /stroom WebSockets of this household
    this.live = { viewers: new Set(), waiters: new Set(), input: [], frame: null, frameTime: 0, frames: 0, sourceScreenId: null };

    // In memory only
    this.pairingCodes = [];       // { hash, expires }
    this.usedPairingCodes = new Map();  // hash → { name, expires }
    this.calendar = { items: [], updatedAt: 0, error: null, source: null };
    this.calendarFetch = { running: null, again: false, last: 0 };
    this.google = readJsonFile(this.file(FILES.google));
    this.batteryLog = readJsonFile(this.file(FILES.battery), []);
    this.lastAppStatus = '';
    this.wrongPageReported = new Set();

    fs.mkdirSync(this.file(FILES.photos), { recursive: true });
  }

  static load(id, dir) {
    fs.mkdirSync(dir, { recursive: true });
    const h = new Household(id, dir, readJsonFile(path.join(dir, FILES.state), {}));
    if (h.resetNotifications) h.log('Meldingen op alle telefoons naar de standaard: antwoord, gelezen, nieuwe foto en bericht');
    delete h.resetNotifications;
    return h;
  }

  get isMain() { return this.id === MAIN_HOUSEHOLD_ID; }
  file(name) { return path.join(this.dir, name); }
  photoFile(photoId) { return path.join(this.dir, FILES.photos, `${photoId}.jpg`); }

  // Saved at most every 300 ms; saveNow for tests and shutdown
  save() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 300);
  }
  // A hub whose data folder was taken over by a newer one (a redeploy) writes nothing more: see lease.js
  saveNow() {
    clearTimeout(this.saveTimer);
    if (!ownsDataDir()) return;
    writeJsonAtomic(this.file(FILES.state), this.state);
  }
  saveBattery() { if (ownsDataDir()) fs.writeFile(this.file(FILES.battery), JSON.stringify(this.batteryLog), () => {}); }
  saveGoogle() {
    if (!ownsDataDir()) return;
    if (this.google) writeJsonAtomic(this.file(FILES.google), this.google);
    else fs.rmSync(this.file(FILES.google), { force: true });
  }

  // The log keeps a lot: taps on the screens are in it too (feedback 16 December 2026); the app picks what to show
  log(text) {
    this.state.log.unshift({ time: Date.now(), text });
    this.state.log = this.state.log.slice(0, LOG_MAX);
    this.save();
    console.log(new Date().toISOString(), `[${this.id}]`, text);
    // Tell the phones the log grew (at most once a second), so the bell and the Logboek follow at once
    if (!this.logNewsTimer) this.logNewsTimer = setTimeout(() => { this.logNewsTimer = null; this.broadcast(['app'], { type: 'logboek' }); }, 1000);
  }

  // What /api/tablet/wacht and the stream send: { versie, delen } (wire names)
  changeSnapshot() { return { versie: this.changes.version, delen: this.changes.parts }; }

  // Send to this household's stream connections with one of the given roles
  broadcast(roles, data) {
    const text = JSON.stringify(data);
    for (const ws of this.stream) if (roles.includes(ws.role) && ws.readyState === ws.OPEN && ws.bufferedAmount < 1e6) ws.send(text);
  }

  // Something changed: wake this household's waiting screens and tell its phones
  changed(...parts) {
    this.changes.version = Math.max(this.changes.version + 1, Date.now());
    for (const p of parts) this.changes.parts[p] = this.changes.version;
    const snapshot = JSON.stringify(this.changeSnapshot());
    for (const w of this.waiters) {
      clearTimeout(w.timer);
      w.res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      w.res.end(snapshot);
    }
    this.waiters.clear();
    this.broadcast(['tablet', 'frame', 'testFrame'], { type: 'wijziging', ...this.changeSnapshot() });
    for (const p of parts) if (APP_PARTS.includes(p)) this.broadcast(['app'], { type: 'gewijzigd', deel: p, versie: this.changes.version });
  }
}
