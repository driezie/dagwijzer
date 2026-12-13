// The profile of the person the screens are for (name and picture). Without one the screens show 'Oma' and their own picture.
import fs from 'node:fs';
import { sendFile, sendJson, textField } from '../http.js';
import { FILES, Part } from '../households/household.js';
import { queueForFrames } from './screens.js';

const photoPath = (h) => h.file(FILES.profilePhoto);

// Wire form: { naam, foto, versie }
export function profileView(h) {
  const p = h.state.profile;
  return { naam: (p && p.name) || 'Oma', foto: !!(p && p.photoType && fs.existsSync(photoPath(h))), versie: (p && p.version) || 0 };
}

export function updateProfile(h, body) {
  const input = JSON.parse(body.toString() || '{}');
  const p = { name: 'Oma', photoType: null, version: 0, ...(h.state.profile || {}) };
  const what = [];
  if ('naam' in input) {
    const name = textField(input.naam, 40);
    if (!name) throw new Error('de naam mag niet leeg zijn');
    if (name !== p.name) what.push('name');
    p.name = name;
  }
  if ('foto' in input) {
    if (input.foto === null) { fs.rmSync(photoPath(h), { force: true }); p.photoType = null; what.push('photoRemoved'); }
    else {
      const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(input.foto || ''));
      const image = m && Buffer.from(m[2], 'base64');
      const jpeg = image && image[0] === 0xFF && image[1] === 0xD8 && image[2] === 0xFF;
      const png = image && image.subarray(0, 4).toString('latin1') === '\x89PNG';
      if (!image || image.length < 100 || !(jpeg || png)) throw new Error('geen geldige foto (JPEG of PNG)');
      if (image.length > 3 * 1024 * 1024) throw new Error('de foto is te groot (max. 3 MB)');
      fs.writeFileSync(photoPath(h), image);
      p.photoType = jpeg ? 'image/jpeg' : 'image/png';
      what.push('photo');
    }
  }
  p.version = Date.now();
  h.state.profile = p;
  queueForFrames(h, 'profiel');
  h.save(); h.changed(Part.PROFILE, Part.COMMANDS);
  if (what.includes('name')) h.log(`Naam van oma aangepast: ${p.name}`);
  if (what.includes('photo')) h.log('Profielfoto van oma aangepast');
  if (what.includes('photoRemoved')) h.log('Profielfoto van oma terug naar de standaardfoto');
  return profileView(h);
}

export function sendProfilePhoto(h, res) {
  if (!profileView(h).foto) return sendJson(res, 404, { fout: 'geen eigen profielfoto' });
  sendFile(res, photoPath(h), h.state.profile.photoType, 'no-cache');
}
