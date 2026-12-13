// Small helpers for requests and responses
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const randomKey = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const randomId = (bytes = 8) => crypto.randomBytes(bytes).toString('hex');

// Constant-time string comparison
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function sendJson(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
export const sendText = (res, status, text, type = 'text/plain; charset=utf-8') => sendJson(res, status, text, type);

export function readBody(req, max = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    req.on('data', (d) => { size += d.length; if (size > max) { reject(new Error('te groot')); req.destroy(); } else parts.push(d); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}
export async function readJson(req, max) {
  return JSON.parse((await readBody(req, max)).toString() || '{}');
}

export const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

// Free text from a client: no control characters, trimmed, at most max characters
export const textField = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

export const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The client's address. Traefik (Coolify) appends the real address as the LAST value of X-Forwarded-For;
// earlier values come from the client itself and could be anything, so a brake must never use them.
export function clientIp(req) {
  const parts = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(req.socket.remoteAddress || '');
}

// The hub's public address: PUBLIEKE_URL, otherwise from the request (behind Traefik: X-Forwarded-Proto)
export function publicAddress(req) {
  if (config.publicUrl) return config.publicUrl;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().replace(/[^A-Za-z0-9.:\[\]-]/g, '');
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}

const MIME_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
export function serveStatic(res, dir, rel) {
  const full = path.normalize(path.join(dir, rel));
  if (!full.startsWith(dir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) return sendJson(res, 404, { fout: 'niet gevonden' });
  res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': full.endsWith('.html') ? 'no-cache' : 'public, max-age=3600' });
  fs.createReadStream(full).pipe(res);
}

export function sendFile(res, file, type, cacheControl = 'no-store') {
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': fs.statSync(file).size, 'Cache-Control': cacheControl });
  fs.createReadStream(file).pipe(res);
}

// Write JSON so a crash halfway never leaves a broken file: write a temporary file, then rename it
export function writeJsonAtomic(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}
export function readJsonFile(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
