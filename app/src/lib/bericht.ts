import type { Status } from '@/lib/types';

/** Today as the hub writes dates ("2026-12-17"), in the phone's own time zone. */
const vandaag = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * The message on the frame has answer buttons and oma has not tapped one yet (and it has not run out).
 * Shown as a small hourglass on the Berichten tab and as a line under the frame on Berichten.
 */
export function wachtOpAntwoord(s: Status | null | undefined) {
  const lb = s?.laatsteBericht;
  if (!lb || !lb.opties?.length) return false;
  if (lb.tot && lb.tot < vandaag()) return false;
  return !(s?.antwoord && s.antwoord.id === lb.id);
}
