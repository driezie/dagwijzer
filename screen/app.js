// The screen page's main loop: render() draws everything from DW (shared/dagwijzer.js), every 10 seconds and on
// every change from the hub. Also: going back to Vandaag when nobody touches the screen, and the start screen.

let lastListKey = null, lastView = null, switchTimer = null;

/** Draw the page for time d. animate: a new view (another tab or day), so the list slides in. */
function render(d, animate) {
  const daypart = DW.dagdeel(d);
  document.documentElement.dataset.daypart = daypart.key;
  NightMode.check();
  const status = DW.status(d);

  const latest = DW.BERICHT;
  DW.berichten();  // keeps the history up to date
  state.message = latest && latest.id && latest.tekst && DW.berichtGelezen() !== latest.id ? latest : null;
  $('unreadCounter').hidden = !state.message;
  MessageScreen.update(latest);
  $('messagesButton').classList.toggle('unread', !!state.message);
  $('profileButton').classList.toggle('unread', !!state.message);

  ClockPanel.draw(d, daypart);
  Slideshow.drawClock(d, daypart);
  MessageBar.draw();
  DayList.refreshSheet();
  DayColumn.draw(d);

  // Rebuild the list only when its content changes, so nothing flickers or animates every 10 seconds
  const tab = state.tab, chosen = state.chosenDay && DW.datum(state.chosenDay);
  const key = JSON.stringify([tab, WeekList.offset(), chosen, DW.datum(d), state.message && state.message.id,
    tab === 'today' ? status.items.map((i) => [i.tijd, i.titel, i.fase, i.details, !!(i.id && HideAppointment.isHidden(i.id))])
      : tab === 'tomorrow' || tab === 'day' ? DW.vandaag(DayColumn.shownDay(d)).map((i) => [i.tijd, i.titel, i.hint, i.details])
        : DW.vandaag(d).length + ':' + daypart.key + ':' + (DW.AGENDA || []).length]);
  const agenda = $('agenda');
  if (key !== lastListKey || animate) {
    // Same view and day, new content (from the hub): only what changed moves. A new view: rebuild with the slide-in.
    const view = JSON.stringify([tab, WeekList.offset(), chosen, DW.datum(d)]);
    const sameView = !animate && lastView === view;
    lastView = view;
    lastListKey = key;
    const list = tab === 'week' ? WeekList.build(d) : tab === 'tomorrow' ? DayList.buildTomorrow(d)
      : tab === 'day' ? DayList.build(state.chosenDay) : TodayList.build(status);
    if (sameView) DW.verversLijst(agenda, list); else agenda.replaceChildren(...list);
    if (animate) {
      agenda.classList.remove('switching'); void agenda.offsetWidth; agenda.classList.add('switching');
      clearTimeout(switchTimer); switchTimer = setTimeout(() => agenda.classList.remove('switching'), 700);
    }
  }
  // Keep the current moment in view when it changes
  const now = status.huidig ? status.huidig.titel + status.huidig.tijd : 'none';
  if (tab === 'today' && now !== state.lastNow) {
    state.lastNow = now;
    const row = agenda.querySelector('.row.now') || agenda.querySelector('.row:not(.done)');
    if (row) agenda.scrollTop = Math.max(0, row.offsetTop - agenda.offsetTop - agenda.clientHeight / 3);
  }
  StatusLight.set(daypart.key === 'nacht' ? 'nacht' : state.message ? 'bericht' : daypart.key);  // the light stays off at night, even with a new message
}

// ── Touch and idle ──
// html.touched for 30 s after a touch; html.drifting lets the weather sky move (weather-sky.css)
(() => {
  const root = document.documentElement;
  let touchedTimer = null;
  addEventListener('pointerdown', () => {
    state.lastTouch = Date.now();
    root.classList.add('touched');
    root.classList.remove('drifting');
    clearTimeout(touchedTimer); touchedTimer = setTimeout(() => root.classList.remove('touched'), 30000);
  }, { capture: true, passive: true });
  // Every 3 minutes the sky drifts for 20 seconds, if nobody touched the screen in the last minute
  setInterval(() => {
    if (Date.now() - state.lastTouch < 60000) return;
    root.classList.add('drifting');
    setTimeout(() => root.classList.remove('drifting'), 20000);
  }, 180000);

  // One minute without touching the screen: close any open sheet and go back to Vandaag, at the top
  const BACK_AFTER_MS = 60000;
  setInterval(() => {
    if (Date.now() - state.lastTouch < BACK_AFTER_MS) return;
    if (Pairing.isOpen()) return;  // linking a phone (downloading the app) can take a while
    // What gets put back, for the line in the family's log (only when something was away from Vandaag)
    const back = [];
    const sheet = Sheets.current();
    if (sheet) {
      const heading = sheet.querySelector('h2');
      back.push(`${heading && heading.textContent.trim() ? heading.textContent.trim() : 'een venster'} stond open`);
      Sheets.close();
    }
    if (state.tab !== 'today') { back.push(state.tab === 'tomorrow' ? 'Morgen stond open' : 'een andere dag stond open'); Tabs.select('today'); }
    if (DayColumn.scrollToTop() && !back.length) back.push('een andere week stond open');
    if ($('agenda').scrollTop) $('agenda').scrollTop = 0;
    if (back.length) ActivityLog.log(`Vanzelf terug naar vandaag na een minuut zonder aanraking. ${DW.cap(back.join(' en '))}.`);
  }, 5000);
})();

// ── Start ──
// The start screen stays until the font is loaded, the first data (weather, agenda) is in and the pictures
// on screen are decoded, at most 3 seconds (no internet). Then everything is already in its final place.
(() => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const font = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  const pictures = () => Promise.all(Array.from(document.querySelectorAll('img')).filter((i) => i.offsetParent)
    .map((i) => (i.decode ? i.decode().catch(() => {}) : Promise.resolve())));
  const profilePhoto = new Promise((r) => { if (!Profile.DEFAULT.photo) return r(); const img = new Image(); img.onload = img.onerror = r; img.src = Profile.DEFAULT.photo; });
  Promise.race([Promise.all([DW.start(render), font, profilePhoto]).then(pictures), wait(3000)])
    .catch(() => {})
    .then(() => { Tabs.placeIndicator(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })
    .then(() => {
      const startScreen = $('startScreen');
      // In the app its own start screen lies on top and fades; this one can go at once
      if (window.Kiosk && window.Kiosk.klaar) { window.Kiosk.klaar(); startScreen.remove(); return; }
      startScreen.classList.add('gone');
      setTimeout(() => startScreen.remove(), 600);
    });
})();
