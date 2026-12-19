// ── Notice bottom right when a change from the admin page or the app arrives. Quiet, for the family. ──
const Notice = (() => {
  const FOR_COMMAND = { thema: 'Kleuren aangepast', herladen: 'Scherm wordt vernieuwd', update: 'Zoeken naar een nieuwe versie', ritme: 'Dagritme bijgewerkt',
    glas: 'Weergave aangepast', bericht: 'Nieuw bericht ontvangen', 'bericht-weg': 'Bericht weggehaald', fotos: "Foto's bijgewerkt", profiel: 'Profiel bijgewerkt' };
  let timer = null;
  function show(text) {
    $('noticeText').textContent = text;
    $('notice').classList.add('shown');
    clearTimeout(timer); timer = setTimeout(() => $('notice').classList.remove('shown'), 5000);
  }
  addEventListener('dw-opdracht', (e) => { const text = FOR_COMMAND[e.detail && e.detail.type]; if (text) show(text); });
  // After an update: say once that the new version is there
  try {
    const config = window.Kiosk && Kiosk.config ? JSON.parse(Kiosk.config()) : null, version = config && config.versie;
    const previous = localStorage.getItem('dagwijzer-versie');
    if (version && previous && previous !== version) setTimeout(() => show('Bijgewerkt naar de nieuwste versie'), 2500);
    if (version) localStorage.setItem('dagwijzer-versie', version);
  } catch (e) { /* no app */ }
  return { show };
})();
