// ── What the person does on the screen goes to the family's log on the phone (feedback 16 December 2026) ──
// Only what was tapped: a day, a week, a tab, a button. Never what a message or photo says.
const ActivityLog = (() => {
  function log(text) {
    try { DW.hubFetch('/api/tablet/bediening', { method: 'POST', body: JSON.stringify({ tekst: text }) }).catch(() => {}); } catch (e) { /* no hub */ }
  }
  const buttonName = (b) => (b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim();
  // This is what the app shows as "Zojuist actief op het scherm": only someone really working on the screen counts,
  // never what comes in from outside (a photo, a message, a command) or a click the page makes itself (Jelte, 19 December 2026)
  document.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    // Connecting a phone is not using the screen: those taps would make the app say it was active right after pairing.
    // Only going to pages counts.
    if (e.target.closest('#pairingSheet, #pairButton')) return;
    const b = e.target.closest('button, [role="button"]');
    if (!b) { if (e.target.closest('#slideshow')) log('Fotoshow gesloten'); return; }
    if (b.classList.contains('day-button')) return log(`${buttonName(b)} bekeken`);
    if (b.classList.contains('tab')) return log(`${buttonName(b)} bekeken`);
    if (b.classList.contains('close')) {
      const heading = b.closest('.sheet') && b.closest('.sheet').querySelector('h2');
      return log(`${heading && heading.textContent.trim() ? heading.textContent.trim() : 'Scherm'} gesloten`);
    }
    if (b.id === 'profileButton') return log('Profiel geopend');
    if (b.id === 'backButton') return log('Terug naar vandaag');
    const name = buttonName(b);
    if (name) log(`Tikte op "${name.slice(0, 60)}"`);
  }, true);
  return { log };
})();
