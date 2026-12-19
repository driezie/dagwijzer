// ── One day: the agenda of tomorrow or of a day chosen in the day column, and the day sheet ──
const DayList = (() => {
  /** Tomorrow at noon (noon: DW.dagNaam() treats early hours as the day before). */
  function tomorrowOf(d) { const m = new Date(d); m.setHours(12, 0, 0, 0); m.setDate(m.getDate() + 1); return m; }

  /** The rows of one day, or one "nothing planned" line. */
  function rows(day) {
    const items = AgendaRow.unique(DW.vandaag(day));
    if (!items.length) return [el('p', 'empty', 'Er staat niets op de planning.')];
    // An appointment: its place and whole description
    return items.map((item) => AgendaRow.create(item, { hint: item.details || item.hint || null }));
  }
  /** The list of a day for the agenda: a heading, then the rows. */
  function build(day, heading, when) {
    const list = rows(day);
    if (list.length === 1 && list[0].classList.contains('empty')) list[0] = el('p', 'heading', `Er staat ${when || 'die dag'} niets op de planning.`);
    return [el('p', 'heading', heading || `${DW.cap(DW.dagNaam(day))} ${day.getDate()} ${DW.MAANDEN[day.getMonth()]}`), ...list];
  }
  function buildTomorrow(d) {
    const m = tomorrowOf(d);
    return build(m, `Morgen, ${DW.dagNaam(m)} ${m.getDate()} ${DW.MAANDEN[m.getMonth()]}`, 'morgen');
  }

  // One day in full on a sheet, opened from the week
  let openDay = null;
  function openSheet(day, n) {
    $('daySheetTitle').textContent = n === 0 ? 'Vandaag' : n === 1 ? 'Morgen' : `${DW.cap(DW.dagNaam(day))} ${day.getDate()} ${DW.MAANDEN[day.getMonth()]}`;
    openDay = day;
    $('dayItems').replaceChildren(...rows(day));
    Sheets.open($('daySheet'));
  }
  // While one day is open, a change from the hub comes in smoothly there too
  function refreshSheet() {
    if (openDay && !$('daySheet').hidden) DW.verversLijst($('dayItems'), rows(openDay));
  }
  Sheets.onClose(() => { openDay = null; });

  return { tomorrowOf, build, buildTomorrow, openSheet, refreshSheet };
})();
