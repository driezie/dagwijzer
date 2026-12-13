// Family link (/stuur#<key>): send, see and remove photos without the app. The key decides the household.
import path from 'node:path';
import { bearer, clientIp, readBody, readJson, sendJson, serveStatic, sleep } from '../http.js';
import { tooManyFamilyUploads } from '../limits.js';
import { findByFamilyToken } from '../households/registry.js';
import { addPhoto, photoList, removePhoto, sendPhoto } from '../features/photos.js';

export async function familyRoutes(req, res, url, publicDir) {
  const p = url.pathname, method = req.method;
  const reply = (status, data) => { sendJson(res, status, data); return true; };
  if (p === '/stuur' || p === '/stuur.html') { serveStatic(res, publicDir, 'stuur.html'); return true; }
  if (p === '/foto-klaarmaken.js') { serveStatic(res, publicDir, 'foto-klaarmaken.js'); return true; }
  if (!p.startsWith('/api/familie/')) return false;

  const h = findByFamilyToken(bearer(req));
  if (p === '/api/familie/check' && method === 'GET') return reply(h ? 200 : 401, { ok: !!h });
  if (!h) { await sleep(1000); return reply(401, { fout: 'Deze link werkt niet meer. Vraag een nieuwe link.' }); }

  if (p === '/api/familie/foto' && method === 'POST') {
    if (tooManyFamilyUploads(clientIp(req))) return reply(429, { fout: 'Even genoeg foto\'s voor nu. Probeer het over een uur opnieuw.' });
    try { return reply(200, { ok: true, foto: addPhoto(h, await readBody(req, 4 * 1024 * 1024), 'familie') }); }
    catch (e) { return reply(400, { fout: e.message }); }
  }
  if (p === '/api/familie/fotos' && method === 'GET') return reply(200, { fotos: photoList(h) });
  if (p.startsWith('/api/familie/foto/') && method === 'GET') { sendPhoto(h, res, path.basename(p, '.jpg')); return true; }
  if (p === '/api/familie/fotos/weg' && method === 'POST') {
    const { id } = await readJson(req, 2000);
    return removePhoto(h, String(id || ''), 'familie') ? reply(200, { ok: true }) : reply(404, { fout: 'Deze foto is al weg.' });
  }
  return false;
}
