// ── Night: switch the screen fully off (backlight too) and wake it at the start of the morning ──
// No separate night page: the screen is off anyway. Woken in between with the power button, the normal screen
// shows for 30 seconds, then the screen goes off again. Only when switched on for this screen (Settings nachtUit).
const NightMode = (() => {
  let awakeSince = Date.now(), lastSleep = 0;
  const wake = () => { awakeSince = Date.now(); };
  addEventListener('pointerdown', wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  /** Called on every render: switches the screen off when it is night and nobody woke it. */
  function check() {
    // Off from midnight until the morning, not from bedtime: the evening screen stays on until 0:00
    const wakeUp = new Date();   // the real clock, not a test time
    if (wakeUp.getHours() >= DW.DAGDELEN.ochtend || !Settings.values.nachtUit || !(window.Kiosk && Kiosk.schermUit)) return;
    if (Date.now() - awakeSince < 30000 || Date.now() - lastSleep < 30000) return;
    lastSleep = Date.now();
    wakeUp.setHours(DW.DAGDELEN.ochtend, 0, 0, 0);
    // Tell the hub first, so the app shows "Slaapstand" instead of "not reachable"; the screen goes off within 4 seconds either way
    const until = wakeUp.getTime();
    let off = false;
    const switchOff = () => { if (!off) { off = true; Kiosk.schermUit(until); } };
    try { DW.hubFetch('/api/tablet/slaap', { method: 'POST', body: JSON.stringify({ tot: until }) }, 4000).then(switchOff, switchOff); } catch (e) { switchOff(); }
    setTimeout(switchOff, 4000);
  }
  return { check };
})();
