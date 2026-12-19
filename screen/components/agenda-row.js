// ── One row of the agenda: the time (or "hele dag"), a picture and the title, with an optional hint under it ──
const AgendaRow = (() => {
  // Illustration per kind of moment, matched on words in the title (files in img/ill/); otherwise the emoji
  const ILLUSTRATIONS = [
    [/verjaardag|jarig|feest|\(\s*\d{1,3}\s*\)/i, 'verjaardag'], [/huis|notaris|verhuis|overdracht/i, 'huis'], [/kantoor|werk|vergader/i, 'werk'],
    [/ontbijt/i, 'ontbijt'], [/koffie|thee/i, 'koffie'], [/lunch|warm eten/i, 'lunch'], [/wandel|buiten/i, 'wandelen'],
    [/medicijn|pil/i, 'medicijnen'], [/avondeten|eten/i, 'avondeten'], [/bezoek|komt|visite/i, 'bezoek'],
    [/douche|wassen|bad/i, 'douchen'], [/bed|slapen|nacht/i, 'bedtijd'],
  ];
  /** The same appointment from two calendars shows once. */
  const unique = (items) => {
    const seen = new Set();
    return items.filter((i) => { const k = (i.tijd || '') + '|' + plainText(i.titel).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  };
  function icon(item, title) {
    const box = el('span', 'icon');
    const match = ILLUSTRATIONS.find(([re]) => re.test(title));
    // Agenda items without a matching word get the appointment illustration instead of the calendar emoji
    const name = match ? match[1] : item.agenda ? 'afspraak' : null;
    if (name) { const img = el('img'); img.alt = ''; img.src = `img/ill/${name}.png`; box.append(img); }
    else box.textContent = plainText(item.icoon) || '';
    return box;
  }

  // item.eind is the end in minutes after midnight; past midnight it wraps to the next day (23:30 + 1 hour is 00:30)
  const clockTime = (minutes) => {
    const m = ((minutes % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  // The activity of now also shows when it ends: start time, a short line, and the end time under it
  function timeRange(item) {
    const end = clockTime(item.eind);
    const range = el('span', 'time time-range');
    range.setAttribute('aria-label', `${item.tijd} tot ${end}`);
    range.append(el('span', null, item.tijd), el('i', 'time-divider'), el('span', 'time-end', end));
    return range;
  }
  function timeCell(item) {
    if (item.heleDag) return el('span', 'time all-day', 'hele dag');
    return item.fase === 'nu' && item.eind > 0 ? timeRange(item) : el('span', 'time', item.tijd);
  }

  /** A row for an item of DW.status() or DW.vandaag(). phase: 'now', 'done' or none; hint: text under the title. */
  function create(item, { title = plainText(item.titel), hint = null, phase = null } = {}) {
    const row = el('div', phase ? 'row ' + phase : 'row');
    row.dataset.k = (item.heleDag ? 'hd' : item.tijd) + '|' + title;  // DW.verversLijst() matches rows on data-k
    const text = el('div');
    text.style.minWidth = '0';
    text.append(el('p', 'title', title));
    if (hint) text.append(el('p', 'hint', plainText(hint)));
    row.append(timeCell(item), icon(item, title), text);
    return row;
  }

  return { unique, create };
})();
