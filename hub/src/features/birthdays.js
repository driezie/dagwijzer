// An own photo per birthday, chosen in the app. Birthdays come from the calendar: a title with "verjaardag"
// or "jarig", or a name with an age or birth year in brackets ("Maritza Cost (73)", "Sam (2013)"), read the
// same way as the screen does (screen/components/birthdays.js, Birthdays.list). A photo belongs to the person's name, not to one
// appointment, so it comes back every year until someone replaces or removes it. One photo per person.
// Like the slideshow, the app makes each photo a JPEG of at most 1600 px before sending.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { randomId, sendFile, sendJson, textField } from '../http.js';
import { FILES, Part } from '../households/household.js';
import { queueForFrames } from './screens.js';

export const MAX_BIRTHDAY_PHOTOS = 200;

const BIRTHDAY = /verjaardag|jarig/i;
const AGE = /\(\s*(\d{1,3}|(?:19|20)\d{2})\s*\)/;

/** The key a photo is stored under: the name in lower case with single spaces ("Sanne  Jansen" → "sanne jansen"). */
export const birthdayKey = (name) => String(name || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * The person in a birthday title, or null when the title is not a birthday or has no name.
 * Gives { naam, sleutel, jaar, leeftijd }: jaar is a birth year from the title, leeftijd an age in brackets.
 */
export function birthdayOf(title) {
  const t = String(title || '');
  if (!BIRTHDAY.test(t) && !AGE.test(t)) return null;
  const year = (t.match(/\b(19|20)\d{2}\b/) || [])[0];
  const bracket = (t.match(AGE) || [])[1];
  const name = t.replace(/\(.*?\)/g, '').replace(/verjaardag( van)?|is jarig|jarig/gi, '').replace(/[^\p{L}\s'-]/gu, '')
    .replace(/\s+/g, ' ').trim();
  if (!/\p{L}/u.test(name)) return null;
  const naam = name.charAt(0).toUpperCase() + name.slice(1);
  return { naam, sleutel: birthdayKey(naam), jaar: year ? Number(year) : null, leeftijd: !year && bracket && bracket.length <= 3 ? Number(bracket) : null };
}

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: config.timeZone });
const folder = (h) => h.file(FILES.birthdayPhotos);
const photoFile = (h, id) => path.join(folder(h), `${id}.jpg`);
const photoView = (p) => (p ? { id: p.id, tijd: p.time, door: p.by || '' } : null);

/**
 * For the app: the birthdays in the calendar from today on (as far as the hub fetches it), one per person,
 * then everyone else who has a photo, by name. Each with the photo, if there is one.
 */
export function birthdaysForApp(h) {
  const photos = new Map(h.state.birthdayPhotos.map((p) => [p.key, p]));
  const from = today(), seen = new Set(), list = [];
  for (const i of h.calendar.items) {
    if (!i.datum || i.datum < from) continue;
    const b = birthdayOf(i.titel);
    if (!b || seen.has(b.sleutel)) continue;
    seen.add(b.sleutel);
    const leeftijd = b.jaar ? Number(i.datum.slice(0, 4)) - b.jaar : b.leeftijd;
    list.push({ sleutel: b.sleutel, naam: b.naam, datum: i.datum, leeftijd, foto: photoView(photos.get(b.sleutel)) });
  }
  const others = h.state.birthdayPhotos.filter((p) => !seen.has(p.key)).sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  for (const p of others) list.push({ sleutel: p.key, naam: p.name, datum: null, leeftijd: null, foto: photoView(p) });
  return { verjaardagen: list, dagen: config.calendarDays, max: MAX_BIRTHDAY_PHOTOS };
}

/** For the screens: every person with a photo. The screen finds the person of today's birthday by sleutel. */
export const birthdaysForScreens = (h) => ({ fotos: h.state.birthdayPhotos.map((p) => ({ sleutel: p.key, naam: p.name, id: p.id })) });

function birthdaysChanged(h) {
  queueForFrames(h, 'verjaardagen');  // the frame fetches the list again (screen/components/birthdays.js)
  h.save(); h.changed(Part.BIRTHDAYS, Part.COMMANDS);
}

/** Sets or replaces the photo of one person. body: { naam, data } with data a JPEG data URL; by: who chose it. */
export function setBirthdayPhoto(h, body, by) {
  const input = JSON.parse(body.toString() || '{}');
  const name = textField(input.naam, 40).replace(/\s+/g, ' ');
  const key = birthdayKey(name);
  if (!key) throw new Error('Kies voor wie de foto is.');
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(input.data || ''));
  const jpg = m && Buffer.from(m[1], 'base64');
  if (!jpg || jpg.length < 1000 || jpg[0] !== 0xFF || jpg[1] !== 0xD8 || jpg[2] !== 0xFF) throw new Error('Dit is geen geldige foto.');
  const old = h.state.birthdayPhotos.find((p) => p.key === key);
  if (!old && h.state.birthdayPhotos.length >= MAX_BIRTHDAY_PHOTOS) throw new Error(`Er staan al ${MAX_BIRTHDAY_PHOTOS} verjaardagsfoto's. Haal er eerst een paar weg.`);
  // A new photo gets a new id, so a screen or phone may keep a photo in its cache for good
  const id = `${Date.now().toString(36)}${randomId(4)}`;
  fs.mkdirSync(folder(h), { recursive: true });
  fs.writeFileSync(photoFile(h, id), jpg);
  const photo = { key, name, id, time: Date.now(), by: textField(by, 40) };
  if (old) {
    fs.rm(photoFile(h, old.id), { force: true }, () => {});
    Object.assign(old, photo);
  } else h.state.birthdayPhotos.push(photo);
  birthdaysChanged(h);
  h.log(`Verjaardagsfoto ${old ? 'vervangen' : 'gekozen'} voor ${photo.name}${photo.by ? ` door ${photo.by}` : ''}`);
  return photoView(photo);
}

/** Removes the photo of one person (by sleutel); false when there was none. */
export function removeBirthdayPhoto(h, key, by) {
  const photo = h.state.birthdayPhotos.find((p) => p.key === birthdayKey(key));
  if (!photo) return false;
  h.state.birthdayPhotos = h.state.birthdayPhotos.filter((p) => p !== photo);
  fs.rm(photoFile(h, photo.id), { force: true }, () => {});
  birthdaysChanged(h);
  const who = textField(by, 40);
  h.log(`Verjaardagsfoto weggehaald voor ${photo.name}${who ? ` door ${who}` : ''}`);
  return true;
}

export function sendBirthdayPhoto(h, res, id) {
  if (!/^[a-z0-9]{8,40}$/.test(id) || !h.state.birthdayPhotos.some((p) => p.id === id) || !fs.existsSync(photoFile(h, id))) return sendJson(res, 404, { fout: 'geen foto' });
  sendFile(res, photoFile(h, id), 'image/jpeg', 'private, max-age=31536000, immutable');
}
