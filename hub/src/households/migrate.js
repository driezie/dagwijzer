// One-time move from the single-household layout (<data>/staat.json, fotos/, ...) to household 1
// (<data>/households/1/state.json, photos/, ...), and the way back (--undo) for a rollback.
//
// Safe to run again after a crash halfway: every step checks whether it was done already, and households.json
// is written last, so a start without it finishes the move.
//
// Undo by hand (hub stopped):  node src/households/migrate.js --undo /data
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAIN_ID = '1';
const MAIN_FRAME_ID = 'main-frame';
const INDEX_FILE = 'households.json';
const BACKUP_DIR = 'backup-before-households';

// Old file name → new file name inside the household folder
const RENAMES = [['batterij.json', 'battery.json'], ['screenshot.png', 'screenshot.png'], ['profiel.img', 'profile.img'], ['fotos', 'photos']];

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
function writeJson(file, data) {
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data));
  fs.renameSync(`${file}.tmp`, file);
}

// ── State: old Dutch keys ↔ new English keys ──
export function convertLegacyState(old = {}) {
  const linked = (old.schermen || []).filter((s) => s.gekoppeld);
  const pending = (old.schermen || []).filter((s) => !s.gekoppeld).map((s) => ({ id: s.id, hash: s.hash, created: s.gemaakt, model: s.model || '' }));
  const l = old.lijst || {};
  const oldQueue = Array.isArray(old.lijstOpdrachten) ? old.lijstOpdrachten : [];
  const b = old.laatsteBericht;
  const message = b && b.id ? (() => {
    const { id, tijd, afgeleverd, gelezen, ...content } = b;
    return { id: String(id), time: tijd || 0, content, delivered: afgeleverd || {}, read: gelezen ? { time: gelezen.tijd, by: gelezen.door } : null };
  })() : null;
  const state = {
    version: 1,
    created: Date.now(),
    log: (old.log || []).map((r) => ({ time: r.tijd, text: r.tekst })),
    phones: (old.apparaten || []).map((a) => ({
      id: a.id, name: a.naam, platform: a.platform, hash: a.hash, created: a.gemaakt, lastSeen: a.laatst, pairedBy: a.door,
      push: a.push || null, notifications: a.meldingen || {}, owner: !!a.eigenaar,
    })),
    screens: linked.map((s) => ({
      id: s.id, hash: s.hash, created: s.gemaakt, linkedAt: s.gekoppeld, linkedBy: s.door || null, phoneId: s.apparaat || null,
      // Screens set up before the setup step existed have no 'ingesteld': they count as ready
      readyAt: s.ingesteld === undefined ? s.gekoppeld : s.ingesteld, model: s.model || '',
    })),
    screenStatus: l.laatst || l.hartslag ? {
      [MAIN_FRAME_ID]: { lastSeen: l.laatst || 0, heartbeat: l.hartslag || 0, appVersion: l.versie || '', now: l.nu || '', page: l.pagina || '',
        offlineReported: !!l.offlineGemeld, pageSilentReported: !!l.paginaStilGemeld, liveError: l.fout || null, liveErrorTime: l.foutTijd || 0 },
    } : {},
    // The old queue was shared by every frame: each one gets its own copy, so none misses a command
    screenQueues: Object.fromEntries([MAIN_FRAME_ID, ...linked.map((s) => s.id)].map((id) => [id, oldQueue.map((c) => ({ ...c }))])),
    tablet: { lastHeartbeat: old.laatsteHartslag || 0, info: old.tablet || {}, offlineReported: !!old.offlineGemeld,
      queue: Array.isArray(old.opdrachten) ? old.opdrachten : [], screenshotTime: old.screenshotTijd || 0 },
    profile: old.profiel ? { name: old.profiel.naam || 'Oma', photoType: old.profiel.foto || null, version: old.profiel.versie || 0 } : null,
    photos: (old.fotos || []).map((f) => ({ id: f.id, caption: f.tekst || '', description: f.beschrijving || '', sender: f.van || '', time: f.tijd, source: f.door || null })),
    familyToken: old.familieToken || null,
    rhythm: old.ritme ?? null,
    dayParts: old.dagdelen ?? null,
    theme: old.thema ?? null,
    message,
    answer: old.antwoord ? { id: String(old.antwoord.id), text: old.antwoord.tekst, time: old.antwoord.tijd, by: old.antwoord.door || null } : null,
    hiddenAppointments: (old.verstopt || []).map((v) => ({ id: v.id, title: v.titel, date: v.datum, time: v.tijd, allDay: !!v.heleDag, at: v.op, by: v.door })),
  };
  return { state, pending };
}

export function toLegacyState(s, pending = []) {
  const frame = (s.screenStatus || {})[MAIN_FRAME_ID] || Object.values(s.screenStatus || {})[0] || {};
  const m = s.message;
  return {
    laatsteHartslag: s.tablet.lastHeartbeat, tablet: s.tablet.info, opdrachten: s.tablet.queue, offlineGemeld: s.tablet.offlineReported,
    screenshotTijd: s.tablet.screenshotTime,
    log: s.log.map((r) => ({ tijd: r.time, tekst: r.text })),
    apparaten: s.phones.map((p) => ({ id: p.id, naam: p.name, platform: p.platform, hash: p.hash, gemaakt: p.created, laatst: p.lastSeen,
      door: p.pairedBy, push: p.push, meldingen: p.notifications, ...(p.owner ? { eigenaar: true } : {}) })),
    schermen: [
      ...s.screens.map((x) => ({ id: x.id, hash: x.hash, gemaakt: x.created, gekoppeld: x.linkedAt, door: x.linkedBy, apparaat: x.phoneId, ingesteld: x.readyAt, model: x.model })),
      ...pending.map((x) => ({ id: x.id, hash: x.hash, gemaakt: x.created, gekoppeld: 0, door: null, model: x.model })),
    ],
    lijst: { laatst: frame.lastSeen || 0, hartslag: frame.heartbeat || 0, versie: frame.appVersion || '', nu: frame.now || '', pagina: frame.page || '',
      offlineGemeld: !!frame.offlineReported, paginaStilGemeld: !!frame.pageSilentReported, fout: frame.liveError || null, foutTijd: frame.liveErrorTime || 0 },
    lijstOpdrachten: (s.screenQueues || {})[MAIN_FRAME_ID] || [],
    profiel: s.profile ? { naam: s.profile.name, foto: s.profile.photoType, versie: s.profile.version } : undefined,
    fotos: s.photos.map((f) => ({ id: f.id, tekst: f.caption, ...(f.description ? { beschrijving: f.description } : {}), van: f.sender, tijd: f.time, door: f.source })),
    familieToken: s.familyToken,
    ritme: s.rhythm, dagdelen: s.dayParts, thema: s.theme,
    laatsteBericht: m ? { ...m.content, id: m.id, tijd: m.time, ...(Object.keys(m.delivered || {}).length ? { afgeleverd: m.delivered } : {}),
      ...(m.read ? { gelezen: { tijd: m.read.time, door: m.read.by } } : {}) } : null,
    antwoord: s.answer ? { id: s.answer.id, tekst: s.answer.text, tijd: s.answer.time, door: s.answer.by } : undefined,
    verstopt: s.hiddenAppointments.map((v) => ({ id: v.id, titel: v.title, datum: v.date, tijd: v.time, heleDag: v.allDay, op: v.at, door: v.by })),
  };
}

export function convertLegacyGoogle(g) {
  if (!g) return null;
  return { email: g.email, refreshToken: g.refresh_token, accessToken: g.access_token, expiresAt: g.verloopt, calendarIds: g.agendas || ['primary'], scopes: g.scopes || '',
    channelToken: g.kanaalToken, channels: (g.kanalen || []).map((k) => ({ calendarId: k.agenda, id: k.id, resourceId: k.resourceId, expiresAt: k.verloopt })) };
}
export function toLegacyGoogle(g) {
  if (!g) return null;
  return { email: g.email, refresh_token: g.refreshToken, access_token: g.accessToken, verloopt: g.expiresAt, agendas: g.calendarIds, scopes: g.scopes || '',
    kanaalToken: g.channelToken, kanalen: (g.channels || []).map((k) => ({ agenda: k.calendarId, id: k.id, resourceId: k.resourceId, verloopt: k.expiresAt })) };
}

// Move a file or folder, unless it is already there. A folder that exists on both sides is merged file by file.
function move(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) { fs.renameSync(from, to); return; }
  if (fs.statSync(from).isDirectory()) {
    for (const f of fs.readdirSync(from)) if (!fs.existsSync(path.join(to, f))) fs.renameSync(path.join(from, f), path.join(to, f));
    fs.rmSync(from, { recursive: true, force: true });
  }
}

// Returns true when it moved old data, false when there was nothing to do
export function migrateLegacyData(dataDir) {
  if (fs.existsSync(path.join(dataDir, INDEX_FILE))) return false;
  const legacyFiles = ['staat.json', 'google.json', ...RENAMES.map(([from]) => from)];
  if (!legacyFiles.some((f) => fs.existsSync(path.join(dataDir, f)))) return false;  // a new hub: nothing to move

  const target = path.join(dataDir, 'households', MAIN_ID);
  const backup = path.join(dataDir, BACKUP_DIR);
  fs.mkdirSync(target, { recursive: true });
  fs.mkdirSync(backup, { recursive: true });

  // 1. Keep a copy of the old state and Google link as they were
  for (const f of ['staat.json', 'google.json']) {
    const from = path.join(dataDir, f), to = path.join(backup, f);
    if (fs.existsSync(from) && !fs.existsSync(to)) fs.copyFileSync(from, to);
  }

  // 2. Convert the state and the Google link to the new form
  let pending = [];
  const oldState = path.join(dataDir, 'staat.json');
  if (fs.existsSync(oldState)) {
    if (!fs.existsSync(path.join(target, 'state.json'))) {
      const converted = convertLegacyState(readJson(oldState) || {});
      pending = converted.pending;
      writeJson(path.join(target, 'state.json'), converted.state);
    }
    fs.rmSync(oldState);
  }
  const oldGoogle = path.join(dataDir, 'google.json');
  if (fs.existsSync(oldGoogle)) {
    if (!fs.existsSync(path.join(target, 'google.json'))) writeJson(path.join(target, 'google.json'), convertLegacyGoogle(readJson(oldGoogle)));
    fs.rmSync(oldGoogle);
  }

  // 3. Move the other files and the photos (rename, no copying)
  for (const [from, to] of RENAMES) move(path.join(dataDir, from), path.join(target, to));

  // 4. Last: the index. Without it, the next start runs this again and finishes what is left.
  writeJson(path.join(dataDir, INDEX_FILE), { version: 1, households: [{ id: MAIN_ID, created: Date.now() }], pendingScreens: pending, migrated: Date.now() });
  console.log(new Date().toISOString(), `Oude gegevens overgezet naar huishouden ${MAIN_ID} (kopie in ${BACKUP_DIR}/)`);
  return true;
}

// Back to the single-household layout, for the previous hub version. Only household 1 comes back;
// other households stay in their folders but the old hub does not know them.
export function undoMigration(dataDir) {
  const source = path.join(dataDir, 'households', MAIN_ID);
  const state = readJson(path.join(source, 'state.json'));
  if (!state) throw new Error(`geen ${source}/state.json`);
  const index = readJson(path.join(dataDir, INDEX_FILE)) || {};
  writeJson(path.join(dataDir, 'staat.json'), toLegacyState(state, index.pendingScreens || []));
  const google = readJson(path.join(source, 'google.json'));
  if (google) writeJson(path.join(dataDir, 'google.json'), toLegacyGoogle(google));
  fs.rmSync(path.join(source, 'state.json'));
  fs.rmSync(path.join(source, 'google.json'), { force: true });
  for (const [legacy, current] of RENAMES) move(path.join(source, current), path.join(dataDir, legacy));
  fs.rmSync(path.join(dataDir, INDEX_FILE), { force: true });
}

// Command line: node src/households/migrate.js --undo <data folder>
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, dir] = process.argv.slice(2);
  if (flag !== '--undo' || !dir) { console.error('Gebruik: node src/households/migrate.js --undo <datamap>'); process.exit(1); }
  undoMigration(dir);
  console.log(`Teruggezet naar de oude indeling in ${dir}`);
}
