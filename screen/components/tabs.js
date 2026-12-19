// ── Tabs Vandaag and Morgen: the white indicator slides to the chosen tab, then the list slides in ──
// A day from the day column (not today or tomorrow) hides the tabs and shows "Terug naar vandaag" instead.
const Tabs = (() => {
  function placeIndicator() {
    const t = document.querySelector('.tab[aria-selected="true"]');
    document.querySelector('.tabs').hidden = !t;
    $('backButton').hidden = !!t;
    if (!t) return;
    $('tabIndicator').style.width = t.offsetWidth + 'px';
    $('tabIndicator').style.transform = `translateX(${t.offsetLeft}px)`;
  }
  /** Show a tab: 'today', 'tomorrow' or 'week'. */
  function select(name) {
    // The day column follows, also when the tab was already chosen: back to the week of that day
    DayColumn.scrollToWeekOf(name === 'tomorrow' ? DayList.tomorrowOf(DW.nu()) : DW.nu());
    if (state.tab === name) return;
    state.tab = name; state.lastNow = null; state.chosenDay = null;
    document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    placeIndicator();
    WeekList.reset();
    if (name !== 'today') $('agenda').scrollTop = 0;
    render(DW.nu(), true);
  }
  /** Show one day in the agenda (from the day column). Today and tomorrow have their own tab. */
  function showDay(day) {
    const n = DayColumn.daysBetween(day, DW.nu());
    if (n === 0) return select('today');
    if (n === 1) return select('tomorrow');
    state.tab = 'day'; state.chosenDay = DayColumn.dayStart(day); state.lastNow = null;
    document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', 'false'));
    placeIndicator();
    $('agenda').scrollTop = 0;
    render(DW.nu(), true);
  }

  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => select(t.dataset.tab)));
  $('backButton').addEventListener('click', () => select('today'));
  addEventListener('resize', placeIndicator);
  if (document.fonts) document.fonts.ready.then(placeIndicator);
  setTimeout(placeIndicator, 0);

  return { select, showDay, placeIndicator };
})();
