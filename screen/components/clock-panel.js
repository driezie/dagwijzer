// ── Left panel: the weather sky, the birthday badge, the clock, the day, the date, the time and the weather card ──
const ClockPanel = (() => {
  /** d: the time to show (DW.nu()); daypart: DW.dagdeel(d). */
  function draw(d, daypart) {
    WeatherSky.draw(DW.WEER);
    Birthdays.drawBadge(d);
    DW.analogeKlok($('clock'), d);
    $('dayName').textContent = DW.cap(DW.dagNaam(d));
    $('date').textContent = `${d.getDate()} ${DW.MAANDEN[d.getMonth()]}`;  // no year: not needed here
    $('time').textContent = DW.digitaal(d);
    WeatherCard.draw(DW.WEER, !!daypart && daypart.key === 'nacht');
  }
  return { draw };
})();
