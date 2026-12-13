// A message from the family on the screens, whether it arrived and was read, and the answer the person tapped.
import { Part } from '../households/household.js';
import { formatTime, mail, push, Notification } from '../notify.js';

// Wire form for the app and the stream (null when there is no message)
export function messageForApp(h) {
  const m = h.state.message;
  if (!m || !m.id) return null;
  const c = m.content || {};
  const a = h.state.answer && h.state.answer.id === m.id ? h.state.answer : null;
  return { id: m.id, van: c.van || '', tekst: c.tekst || '', tijd: m.time || null, opties: Array.isArray(c.opties) ? c.opties : [],
    afgeleverd: m.delivered || {}, gelezen: m.read ? { tijd: m.read.time, door: m.read.by } : null,
    antwoord: a ? { tekst: a.text, tijd: a.time, door: a.by || null } : null };
}

// Wire form for /api/beheer/status (laatsteBericht, antwoord)
export function messageForAdmin(h) {
  const m = h.state.message;
  if (!m) return null;
  return { ...m.content, id: m.id, tijd: m.time, ...(Object.keys(m.delivered || {}).length ? { afgeleverd: m.delivered } : {}),
    ...(m.read ? { gelezen: { tijd: m.read.time, door: m.read.by } } : {}) };
}
export function answerForAdmin(h) {
  const a = h.state.answer;
  return a ? { id: a.id, tekst: a.text, tijd: a.time, door: a.by } : null;
}

export const sendMessageToApps = (h) => h.broadcast(['app'], { type: 'bericht', bericht: messageForApp(h) });

export function setMessage(h, content, time) {
  h.state.message = { id: String(time), time, content: content || {}, delivered: {}, read: null };
}
export function clearMessage(h) { h.state.message = null; }

// The answer to a message (yes/no/...), from the tablet or a frame: reported once, also when it comes in late.
// Every screen sends its last answer with every heartbeat, so only an answer newer than the last one counts;
// otherwise two screens with different last answers would take turns and notify every few seconds.
export function handleAnswer(h, a, by) {
  if (!a || !a.id || !a.tekst) return;
  const time = Number(a.tijd) || 0;
  const last = h.state.answer;
  if (last && (time <= last.time || (last.id === String(a.id) && last.time === time))) return;
  const answer = { id: String(a.id), text: String(a.tekst).slice(0, 80), time: time || Date.now(), by };
  h.state.answer = answer;
  const m = h.state.message && h.state.message.id === answer.id ? h.state.message : null;
  const c = (m && m.content) || {};
  h.log(`Oma antwoordde: ${answer.text}`);
  mail(h, `nu en zo: oma antwoordde "${answer.text}"`,
    `Oma tikte om ${formatTime(answer.time)} op "${answer.text}"` + (m ? `\n\nOp het bericht van ${c.van}: "${c.tekst}"` : '') + '\n');
  push(h, Notification.ANSWER, 'Oma antwoordde', `"${answer.text}"${m ? ` op: ${String(c.tekst || '').slice(0, 60)}` : ''}`);
  h.save(); h.changed(Part.MESSAGE); sendMessageToApps(h);
}

// The screens report which message they have (received) and which one was seen (read), with every heartbeat
export function handleMessageStatus(h, info, by) {
  const m = h.state.message;
  if (!m || !m.id) return;
  let changed = false;
  if (info.berichtOntvangen && String(info.berichtOntvangen) === m.id && !(m.delivered && m.delivered[by])) {
    m.delivered = { ...(m.delivered || {}), [by]: Date.now() }; changed = true;
  }
  const r = info.berichtGelezen;
  if (r && String(r.id) === m.id && !m.read) {
    m.read = { time: Math.min(Number(r.tijd) || Date.now(), Date.now()), by }; changed = true;
    // Once per message (read is set only once); an answer already in goes first, it had its own notification
    if (!(h.state.answer && h.state.answer.id === m.id)) push(h, Notification.READ, 'Oma heeft je bericht gelezen', `"${String((m.content || {}).tekst || '').slice(0, 60)}"`, '/');
  }
  if (changed) { h.save(); sendMessageToApps(h); }
}
