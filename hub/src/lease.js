// Which hub process owns the data folder. On a redeploy Coolify starts the new hub and only stops the old one some
// seconds later; when the old one shut down it wrote its older state over what the new one had just saved
// (seen 18 December 2026). So each hub claims the folder when it starts, and a hub that finds a newer claim
// stops writing the household files.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeJsonAtomic } from './http.js';

export const LEASE_FILE = 'eigenaar.json';
let file = null;
let me = null;
let lost = false;

export function claimDataDir(dir) {
  file = path.join(dir, LEASE_FILE);
  me = crypto.randomUUID();
  lost = false;
  writeJsonAtomic(file, { id: me, pid: process.pid, started: new Date().toISOString() });
}

// True while this process may write. Without a claim (tests that load a household on their own) it may.
// A missing or unreadable file does not count as a takeover: better to write than to lose a change.
export function ownsDataDir() {
  if (lost) return false;
  if (!me) return true;
  let current;
  try { current = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return true; }
  if (!current || !current.id || current.id === me) return true;
  lost = true;
  console.log(new Date().toISOString(), 'Een nieuwere hub heeft de datamap overgenomen; deze hub schrijft niets meer weg');
  return false;
}
