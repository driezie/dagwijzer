// All households on this hub, and the screens that signed up but nobody set up yet.
// Index: <data>/households.json. Each household: <data>/households/<id>/.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { randomId, safeEqual, sha256, writeJsonAtomic, readJsonFile } from '../http.js';
import { Household, MAIN_HOUSEHOLD_ID } from './household.js';
import { migrateLegacyData } from './migrate.js';
import { claimDataDir, ownsDataDir } from '../lease.js';

export const INDEX_FILE = 'households.json';
export const HOUSEHOLDS_DIR = 'households';

const households = new Map();   // id → Household
let index = { version: 1, households: [], pendingScreens: [] };

const indexPath = () => path.join(config.dataDir, INDEX_FILE);
const householdDir = (id) => path.join(config.dataDir, HOUSEHOLDS_DIR, id);

export function saveIndex() {
  index.households = [...households.values()].map((h) => ({ id: h.id, created: h.state.created }));
  if (ownsDataDir()) writeJsonAtomic(indexPath(), index);
}

// Load every household; on the first start after the update, move the old single-household data into household 1
export function loadHouseholds() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  claimDataDir(config.dataDir);   // from now on an older hub that is still shutting down writes nothing
  migrateLegacyData(config.dataDir);
  index = { ...index, ...readJsonFile(indexPath(), {}) };
  if (!Array.isArray(index.pendingScreens)) index.pendingScreens = [];
  for (const { id } of index.households || []) households.set(id, Household.load(id, householdDir(id)));
  if (!households.has(MAIN_HOUSEHOLD_ID)) {
    households.set(MAIN_HOUSEHOLD_ID, Household.load(MAIN_HOUSEHOLD_ID, householdDir(MAIN_HOUSEHOLD_ID)));
  }
  for (const h of households.values()) h.saveNow();
  saveIndex();
}

export const allHouseholds = () => [...households.values()];
export const mainHousehold = () => households.get(MAIN_HOUSEHOLD_ID);
export const householdById = (id) => households.get(id) || null;
export const canCreateHousehold = () => households.size < config.maxHouseholds;

export function createHousehold() {
  let id;
  do id = 'h' + randomId(6); while (households.has(id));
  const h = Household.load(id, householdDir(id));
  households.set(id, h);
  h.saveNow();
  saveIndex();
  return h;
}

// ── Finding the household that belongs to a key ──

// A phone key (dwa_...): { household, phone } or null
export function findPhone(key) {
  key = String(key || '');
  if (!key.startsWith('dwa_')) return null;
  const hash = sha256(key);
  for (const h of households.values()) {
    const phone = h.state.phones.find((p) => safeEqual(p.hash, hash));
    if (phone) return { household: h, phone };
  }
  return null;
}

// A screen key (dws_...) of a screen that was set up: { household, screen } or null
export function findScreen(key) {
  key = String(key || '');
  if (!key.startsWith('dws_')) return null;
  const hash = sha256(key);
  for (const h of households.values()) {
    const screen = h.state.screens.find((s) => safeEqual(s.hash, hash));
    if (screen) return { household: h, screen };
  }
  return null;
}

export function findByFamilyToken(token) {
  token = String(token || '');
  if (!token) return null;
  for (const h of households.values()) if (h.state.familyToken && safeEqual(token, h.state.familyToken)) return h;
  return null;
}

export function findByGoogleChannel(channelId, token) {
  for (const h of households.values()) {
    const g = h.google;
    if (g && g.channelToken && safeEqual(token || '', g.channelToken) && (g.channels || []).some((c) => c.id === channelId)) return h;
  }
  return null;
}

// ── Screens that signed up and are not set up yet (no household) ──
export const pendingScreens = () => index.pendingScreens;
export function setPendingScreens(list) { index.pendingScreens = list; saveIndex(); }
export function findPendingScreen(key) {
  key = String(key || '');
  if (!key.startsWith('dws_')) return null;
  const hash = sha256(key);
  return index.pendingScreens.find((s) => safeEqual(s.hash, hash)) || null;
}
