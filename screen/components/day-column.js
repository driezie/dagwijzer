// ── Middle: the day column. Four weeks, Monday to Sunday, one week in view; today marked, the shown day white ──
const DayColumn = (() => {
  const SHORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  const dayStart = (x) => { const k = new Date(x); k.setHours(12, 0, 0, 0); return k; };
  const daysBetween = (a, b) => Math.round((dayStart(a) - dayStart(b)) / 864e5);
  const mondayOf = (d) => { const m = dayStart(d); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
  // ISO week number (the one on Dutch calendars)
  function weekNumber(x) {
    const t = new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  }
  /** The day the agenda shows, or null (the week overview). */
  function shownDay(d) {
    if (state.tab === 'today') return dayStart(d);
    if (state.tab === 'tomorrow') return DayList.tomorrowOf(d);
    if (state.tab === 'day' && state.chosenDay) return state.chosenDay;
    return null;
  }

  let drawnKey = null, scrollTarget = null, scrollTimer = null;
  const column = $('dayColumn');
  function draw(d) {
    const shown = shownDay(d);
    const key = [DW.datum(d), shown && DW.datum(shown)].join('|');
    if (key === drawnKey) return;
    // Scroll down for next week; letting go settles on a whole week (CSS scroll snap). Each week starts with its
    // number, so you see where next week begins (feedback 16 December 2026)
    const monday = mondayOf(d);
    const weeks = [];
    for (let w = 0; w < 4; w++) {
      const block = el('div', 'week-block');
      const first = new Date(monday); first.setDate(monday.getDate() + w * 7);
      block.append(el('p', 'week-number', `Week ${weekNumber(first)}`));
      for (let i = 0; i < 7; i++) {
        const day = new Date(first); day.setDate(first.getDate() + i);
        const n = daysBetween(day, d);
        const b = el('button', 'day-button' + (n === 0 ? ' today' : n < 0 ? ' past' : ''));
        b.append(el('b', null, SHORT[day.getDay()]), el('small', null, String(day.getDate())));
        b.setAttribute('aria-pressed', String(!!shown && daysBetween(shown, day) === 0));
        b.setAttribute('aria-label', `${DW.cap(DW.dagNaam(day))} ${day.getDate()} ${DW.MAANDEN[day.getMonth()]}`);
        b.addEventListener('click', () => Tabs.showDay(day));
        block.append(b);
      }
      weeks.push(block);
    }
    const newDay = !drawnKey || drawnKey.split('|')[0] !== DW.datum(d);
    drawnKey = key;
    const top = column.scrollTop;
    column.replaceChildren(...weeks);
    column.scrollTop = newDay ? 0 : top;  // a new day starts at this week; otherwise stay on the week you scrolled to
    if (scrollTarget != null) column.scrollTo({ top: scrollTarget, behavior: 'smooth' });  // a scroll back was underway: carry on
  }
  /** Scroll to the week that holds this day (0 = this week; tomorrow can be next week on a Sunday). */
  function scrollToWeekOf(day) {
    const week = Math.max(0, Math.floor(daysBetween(day, mondayOf(DW.nu())) / 7));
    scrollTarget = week * column.clientHeight;
    column.scrollTo({ top: scrollTarget, behavior: 'smooth' });
    clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { scrollTarget = null; }, 1000);
  }
  /** Back to this week; true when it was scrolled away. */
  function scrollToTop() {
    if (!column.scrollTop) return false;
    column.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }

  // Scrolling through the weeks: one line in the family's log when the column settles on another week, only when a finger moved it
  let touched = 0, loggedWeek = 0, settleTimer = null;
  ['touchstart', 'pointerdown'].forEach((t) => column.addEventListener(t, () => { touched = Date.now(); }, { passive: true }));
  column.addEventListener('scroll', () => {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      const blocks = column.querySelectorAll('.week-block');
      const i = Math.round(column.scrollTop / Math.max(1, column.clientHeight));
      if (i === loggedWeek || !blocks[i]) return;
      loggedWeek = i;
      if (Date.now() - touched < 4000 && scrollTarget == null) {
        ActivityLog.log(`${blocks[i].querySelector('.week-number').textContent} bekeken${i === 0 ? ' (deze week)' : ''}`);
      }
    }, 700);
  }, { passive: true });

  return { draw, shownDay, scrollToWeekOf, scrollToTop, dayStart, daysBetween };
})();
