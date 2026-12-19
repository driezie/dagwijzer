// ── The week overview (its tab is hidden for now): only what is special that day, not the daily routine ──
const WeekList = (() => {
  // Font Awesome Free 6.7.2 chevron-right (solid), CC BY 4.0, https://fontawesome.com/license/free
  const CHEVRON = '<svg class="chevron" viewBox="0 0 320 512" fill="currentColor" aria-hidden="true"><path d="M310.6 233.4c12.5 12.5 12.5 32.8 0 45.3l-192 192c-12.5 12.5-32.8 12.5-45.3 0s-12.5-32.8 0-45.3L242.7 256 73.4 86.6c-12.5-12.5-12.5-32.8 0-45.3s32.8-12.5 45.3 0l192 192z"/></svg>';
  let offset = 0, direction = '';  // weeks from this week; the slide of the last change ('forward' or 'backward')

  function build(d) {
    const week = el('div', 'week' + (direction ? ' ' + direction : ''));
    direction = '';
    const start = offset * 7;
    week.append(el('p', 'heading week-title', offset === 0 ? 'Deze week' : offset === 1 ? 'Volgende week' : `Over ${offset} weken`));
    const birthdays = Birthdays.list(d, start + 6).filter((b) => b.days >= start);
    for (let n = start; n < start + 7; n++) {
      const day = new Date(d); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() + n);
      const row = el('button', 'day-row' + (n === 0 ? ' today' : ''));
      row.addEventListener('click', () => DayList.openSheet(day, n));
      const name = el('p', 'day-name', DW.cap(n === 0 ? 'vandaag' : n === 1 ? 'morgen' : DW.dagNaam(day)) + ' ');
      name.append(el('span', null, `${day.getDate()} ${DW.MAANDEN[day.getMonth()]}`));
      // Only the day and the date: what happens that day shows when you tap it (otherwise it is too much).
      // A birthday is the exception: a small tag such as "Jelte (2004)", so you see at a glance who has a birthday when.
      const text = el('div', 'day-text');
      text.append(name);
      const who = birthdays.filter((b) => b.days === n);
      if (who.length) {
        const tags = el('div', 'birthday-tags');
        for (const b of who) tags.append(el('span', 'birthday-tag', b.year ? `${b.name} (${b.year})` : b.age ? `${b.name} (${b.age})` : b.name));
        text.append(tags);
        row.setAttribute('aria-label', `${name.textContent.trim()}, ${who.map((b) => b.name).join(' en ')} jarig`);
      }
      row.append(text);
      row.insertAdjacentHTML('beforeend', CHEVRON);
      week.append(row);
    }
    const nav = el('div', 'nav-row');
    const back = el('button', 'btn secondary', 'Vorige week'), next = el('button', 'btn', 'Volgende week');
    back.disabled = offset === 0;
    next.disabled = offset >= 3;  // the agenda reaches about two to four weeks ahead
    back.addEventListener('click', () => shift(-1));
    next.addEventListener('click', () => shift(1));
    nav.append(back, next);
    week.append(nav);
    return [week];
  }
  function shift(step) {
    const target = Math.max(0, Math.min(3, offset + step));
    if (target === offset) return;
    direction = step > 0 ? 'forward' : 'backward';
    offset = target;
    $('agenda').scrollTop = 0;
    render(DW.nu());  // the week key changes, so the list is rebuilt with the sideways slide
  }
  return { build, offset: () => offset, reset: () => { offset = 0; } };
})();
