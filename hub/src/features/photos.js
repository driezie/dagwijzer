// Photos for the slideshow on the frames. Sent from the app, the admin page or by family through their own link.
// The sender makes each photo a JPEG of at most 1600 px before sending, so the hub needs no image library.
import fs from 'node:fs';
import { config } from '../config.js';
import { randomId, sendFile, sendJson, textField } from '../http.js';
import { Part } from '../households/household.js';
import { push, Notification } from '../notify.js';
import { queueForFrames } from './screens.js';

export const MAX_PHOTOS = 500;
// A title (tekst) and below it a description of at most two lines on the frame
export const MAX_CAPTION = 80, MAX_DESCRIPTION = 140;

// Wire form for screens, the app and the family page
export const photoList = (h) => h.state.photos.map((f) => ({ id: f.id, tekst: f.caption, beschrijving: f.description || '', van: f.sender, tijd: f.time }));

function photosChanged(h) {
  queueForFrames(h, 'fotos');
  h.save(); h.changed(Part.PHOTOS, Part.COMMANDS);
}

// Photos added in the app or on the admin page: the other phones hear it in one notification per sender,
// a while after the last photo, so ten photos in a row give one notification. phone: who sent them (null: admin page).
function photoNews(h, phone, sender) {
  h.photoNews ||= new Map();
  const key = phone ? phone.id : 'beheer';
  const b = h.photoNews.get(key) || { count: 0 };
  b.count++;
  b.sender = sender || (phone && phone.name) || '';
  clearTimeout(b.timer);
  b.timer = setTimeout(() => {
    h.photoNews.delete(key);
    const what = b.count === 1 ? 'een foto' : `${b.count} foto's`;
    push(h, Notification.PHOTO, b.count === 1 ? 'Nieuwe foto' : "Nieuwe foto's", b.sender ? `${b.sender} stuurde ${what}` : `Er is ${what} toegevoegd`, '/fotos', { except: phone ? phone.id : null });
  }, config.photoBundleMs);
  h.photoNews.set(key, b);
}

// source: 'beheer' (app or admin page) or 'familie' (family link); phone: the phone that sent it, if any
export function addPhoto(h, body, source, phone = null) {
  const { data, tekst, beschrijving, van } = JSON.parse(body.toString() || '{}');
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
  const jpg = m && Buffer.from(m[1], 'base64');
  if (!jpg || jpg.length < 1000 || jpg[0] !== 0xFF || jpg[1] !== 0xD8 || jpg[2] !== 0xFF) throw new Error('geen geldige foto');
  if (h.state.photos.length >= MAX_PHOTOS) throw new Error(`er staan al ${MAX_PHOTOS} foto's; haal er eerst een paar weg`);
  const id = `${Date.now().toString(36)}${randomId(4)}`;
  fs.writeFileSync(h.photoFile(id), jpg);
  const photo = { id, caption: textField(tekst, MAX_CAPTION), description: textField(beschrijving, MAX_DESCRIPTION), sender: textField(van, 40), time: Date.now(), source };
  h.state.photos.unshift(photo);
  photosChanged(h);
  h.log(`Foto ontvangen${photo.sender ? ` van ${photo.sender}` : ''}${source === 'familie' ? ' (familielink)' : ''}`);
  if (source === 'familie') push(h, Notification.PHOTO, 'Nieuwe foto', photo.sender ? `${photo.sender} stuurde een foto` : 'Er is een foto ingestuurd', '/fotos');
  else photoNews(h, phone, photo.sender);
  return { id, tekst: photo.caption, beschrijving: photo.description, van: photo.sender, tijd: photo.time, door: source };
}

// The same for the app, the family link and a frame (hold a photo 2 s); source: 'beheer', 'familie' or 'fotolijst'
export function removePhoto(h, id, source) {
  const before = h.state.photos.length;
  h.state.photos = h.state.photos.filter((f) => f.id !== id);
  if (h.state.photos.length === before) return false;
  fs.rm(h.photoFile(id), { force: true }, () => {});
  photosChanged(h);
  h.log(`Foto weggehaald${source === 'familie' ? ' (familielink)' : source === 'fotolijst' ? ' op de fotolijst' : ''}`);
  return true;
}

export function sendPhoto(h, res, id) {
  if (!/^[a-z0-9]{8,40}$/.test(id) || !h.state.photos.some((f) => f.id === id) || !fs.existsSync(h.photoFile(id))) return sendJson(res, 404, { fout: 'geen foto' });
  // A photo never changes (a new one gets a new id), so a frame may keep it as long as it likes
  sendFile(res, h.photoFile(id), 'image/jpeg', 'private, max-age=31536000, immutable');
}
