// The daily routine (moments with a time) and the hours where morning and night start.
// The items are sent to the screens as they are, so they keep their wire field names (tijd, duur, titel, ...).
import { textField } from '../http.js';

export const DEFAULT_RHYTHM = [
  { tijd: '17:00', duur: 45, titel: 'Avondeten', icoon: '🍲', hint: 'Een boterham of soep', dagen: [] },
  { tijd: '22:00', duur: 30, titel: 'Bedtijd', icoon: '🛏️', hint: 'Fijn om te gaan slapen als je moe bent', dagen: [] },
];
export const DEFAULT_DAY_PARTS = { ochtend: 7, middag: 12, avond: 18, nacht: 22 };

export function validateRhythm(input) {
  if (!Array.isArray(input) || input.length > 40) throw new Error('ongeldig dagritme');
  return input.map((item) => {
    const m = String(item.tijd || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) throw new Error(`ongeldige tijd: ${item.tijd}`);
    const title = textField(item.titel, 60);
    if (!title) throw new Error('elk moment heeft een naam nodig');
    const days = Array.isArray(item.dagen) ? [...new Set(item.dagen.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
    return { tijd: `${m[1].padStart(2, '0')}:${m[2]}`, duur: Math.max(5, Math.min(600, Math.round(Number(item.duur) || 30))),
      titel: title, icoon: textField(item.icoon, 8), hint: textField(item.hint, 120), dagen: days.length === 7 ? [] : days,
      melding: !!item.melding };
  }).sort((a, b) => a.tijd.localeCompare(b.tijd));
}

export function validateDayParts(d) {
  const hour = (v, min, max) => { const n = Math.round(Number(v)); if (!(n >= min && n <= max)) throw new Error('ongeldig tijdstip'); return n; };
  return { ochtend: hour(d.ochtend, 4, 11), middag: 12, avond: 18, nacht: hour(d.nacht, 19, 23) };
}
