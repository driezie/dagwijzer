// Core of the screen page (wit.html): DOM helpers, the shared view state, the stored settings and the sheets.
//
// How the screen is built: every component in screen/components/ is a classic script that defines one global
// object (WeatherCard, DayColumn, Slideshow…) with a small interface, plus its own CSS file. The kiosk loads pages
// from file://, where ES modules do not work, so wit.html loads the scripts in order. A component may only call
// a component from an earlier file while it loads; later ones only from event handlers, timers or render().
// render() lives in screen/app.js and draws the whole page from DW (shared/dagwijzer.js).

const $ = (id) => document.getElementById(id);

// Titles arrive HTML-escaped. Decoding through a DOM element cost 193 ms per pass over 227 items on the frame,
// so decode once per title and remember it.
const PLAIN_TEXT = new Map();
function plainText(html) {
  const key = html || '';
  let text = PLAIN_TEXT.get(key);
  if (text === undefined) { const t = document.createElement('textarea'); t.innerHTML = key; text = t.value; PLAIN_TEXT.set(key, text); }
  return text;
}

/** A new element with an optional class name and text (always as text, never as HTML). */
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

/** What the screen shows right now, shared by the components. */
const state = {
  tab: 'today',          // 'today', 'tomorrow', 'week' (hidden for now) or 'day': a day chosen in the day column
  chosenDay: null,       // the day shown when tab is 'day'
  message: null,         // the family's current message while it is unread (set in render)
  lastNow: null,         // the moment of now the agenda last scrolled to
  lastTouch: Date.now(), // the last time anyone touched the screen
};

/** Settings kept on the device. The stored field names are read by older builds too, so they stay as they are:
 *  kleur (palette id), tekst ('normaal' or 'groot'), nachtUit (screen off at night), fotos (slideshow on),
 *  licht (backlight 35, 65 or 100), glas (glass look). */
const Settings = (() => {
  const KEY = 'dagwijzer-lijst-instellingen';
  const values = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(values)); } catch (e) { /* no storage */ } };
  return { values, save };
})();

/** Sheets fill the screen (messages, profile, a day…): open with a button, close with "Sluiten" or by themselves. */
const Sheets = (() => {
  let timer = null;
  const closeHandlers = [];
  const all = () => document.querySelectorAll('.sheet');
  /** Close all sheets after this long without being reset (two minutes unless a sheet needs longer). */
  function keepOpen(ms = 120000) { clearTimeout(timer); timer = setTimeout(close, ms); }
  function open(sheet) {
    all().forEach((s) => { if (s !== sheet) DW.inUit(s, false); });
    DW.inUit(sheet, true);
    keepOpen();
  }
  function close() {
    all().forEach((s) => { DW.inUit(s, false); });
    clearTimeout(timer);
    closeHandlers.forEach((f) => f());
  }
  /** The sheet that is open, or null. */
  const current = () => [...all()].find((s) => !s.hidden) || null;
  document.querySelectorAll('.sheet .close').forEach((b) => b.addEventListener('click', close));
  return { open, close, keepOpen, current, onClose: (f) => closeHandlers.push(f) };
})();
