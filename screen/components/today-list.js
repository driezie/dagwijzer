// ── The agenda of today: every moment of the day, the one of now in white ──
// The family's message is not in the list: it stays fixed above it (MessageBar).
const TodayList = (() => {
  /** status: DW.status(d). Returns the elements of the list. */
  function build(status) {
    const rows = [el('p', 'heading', 'Vandaag')];
    for (const item of AgendaRow.unique(status.items)) {
      if (item.id && HideAppointment.isHidden(item.id)) continue;
      const title = plainText(item.titel);
      // The appointment of now: its place and whole description (details); a routine: its sentence or hint
      const more = item.details || item.zin || item.hint;
      const row = AgendaRow.create(item, {
        title,
        phase: item.fase === 'nu' ? 'now' : item.fase === 'klaar' ? 'done' : null,
        hint: item.fase === 'nu' && more ? more : null,
      });
      // An appointment from the calendar can be hidden by holding it (HideAppointment)
      if (item.agenda && item.id) { row.dataset.id = item.id; row.dataset.what = title + (item.heleDag ? ', vandaag de hele dag' : `, vandaag om ${item.tijd}`); }
      rows.push(row);
    }
    if (!status.items.length) rows.push(el('p', 'heading', 'Er staat vandaag niets op de planning.'));
    return rows;
  }
  return { build };
})();
