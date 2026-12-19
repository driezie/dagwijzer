// ── Hold an appointment of today 2 seconds: ask whether it may be hidden. Moving the finger (scrolling) cancels. ──
// Hiding is only visual: the hub leaves it out for the screens, the app gets a message and can put it back.
const HideAppointment = (() => {
  const JUST_HIDDEN = new Map();  // id -> time: hidden here, until the agenda from the hub follows
  /** True for an appointment hidden here in the last minute (the agenda from the hub may not know yet). */
  function isHidden(id) { const t = JUST_HIDDEN.get(id); return !!t && Date.now() - t < 60000; }

  const agenda = $('agenda'), dialog = $('hideDialog');
  let holdTimer = null, row = null, start = null, closeTimer = null, held = false;
  function close() { clearTimeout(closeTimer); dialog.hidden = true; row = null; }
  agenda.addEventListener('pointerdown', (e) => {
    held = false;
    const r = e.target.closest('.row[data-id]');
    if (!r || !DW.HUB || state.tab !== 'today') return;
    clearTimeout(holdTimer); start = { x: e.clientX, y: e.clientY };
    holdTimer = setTimeout(() => {
      holdTimer = null; held = true; row = r;
      $('hideDialogWhat').textContent = r.dataset.what || '';
      $('hideDialogConfirm').disabled = false; $('hideDialogConfirm').textContent = 'Verstoppen';
      dialog.hidden = false;
      closeTimer = setTimeout(close, 30000);  // nobody answers: it stays
    }, 2000);
  });
  agenda.addEventListener('pointermove', (e) => {
    if (holdTimer && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > innerHeight * 0.02) { clearTimeout(holdTimer); holdTimer = null; }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => agenda.addEventListener(n, () => { clearTimeout(holdTimer); holdTimer = null; }));
  agenda.addEventListener('contextmenu', (e) => { if (e.target.closest('.row[data-id]')) e.preventDefault(); });
  agenda.addEventListener('click', (e) => { if (held) { held = false; e.stopPropagation(); } }, true);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  $('hideDialogKeep').addEventListener('click', close);
  $('hideDialogConfirm').addEventListener('click', async () => {
    const r = row; if (!r) return;
    const id = r.dataset.id;
    $('hideDialogConfirm').disabled = true; $('hideDialogConfirm').textContent = 'Bezig';
    try {
      const a = await DW.hubFetch('/api/tablet/agenda/verstop', { method: 'POST', body: JSON.stringify({ id }) });
      if (a.status === 403) { const j = await a.json().catch(() => ({})); close(); Notice.show(j.fout || 'Dit kan hier niet'); return; }
      if (!a.ok && a.status !== 404) throw new Error('HTTP ' + a.status);
    } catch (e) { $('hideDialogConfirm').disabled = false; $('hideDialogConfirm').textContent = 'Lukte niet, nog eens'; return; }
    JUST_HIDDEN.set(id, Date.now());
    close(); Notice.show('Afspraak verstopt');
    render(DW.nu());
  });
  return { isHidden };
})();
