// ── Maintenance sheet: hold the clock 5 s. Not for oma, for family setting up wifi. ──
// Opens Android's wifi settings through the kiosk bridge (unlocks the kiosk for 10 minutes; Hoofd locks it again on
// return after that).
const Maintenance = (() => {
  const clock = $('clock');
  let hold = null;
  const release = () => { clearTimeout(hold); hold = null; };
  const kiosk = () => window.Kiosk && Kiosk.instellingen;
  async function open() {
    Sheets.open($('maintenanceSheet'));
    $('wifiButton').disabled = $('androidSettingsButton').disabled = !kiosk();
    try { $('maintenanceVersion').textContent = (window.Kiosk && Kiosk.wwwVersie && Kiosk.wwwVersie()) || '-'; } catch (e) { /* old app */ }
    $('maintenanceNetwork').textContent = 'Even kijken…';
    let ok = false;
    try { const r = await DW.hubFetch('/health', { cache: 'no-store' }, 6000); ok = !!(r && r.ok); } catch (e) { ok = false; }
    $('maintenanceNetwork').textContent = ok ? 'Verbonden met de server van NuenZo' : (navigator.onLine ? 'Wifi aan, maar de server is niet bereikbaar' : 'Geen verbinding. Tik op Wifi instellen.');
  }
  clock.addEventListener('pointerdown', () => { release(); hold = setTimeout(() => { hold = null; open(); }, 5000); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((e) => clock.addEventListener(e, release));
  clock.addEventListener('contextmenu', (e) => e.preventDefault());
  $('wifiButton').addEventListener('click', () => { if (kiosk()) Kiosk.instellingen('wifi'); });
  $('androidSettingsButton').addEventListener('click', () => { if (kiosk()) Kiosk.instellingen('alles'); });
  $('reloadButton').addEventListener('click', () => location.reload());
  return { open };
})();
