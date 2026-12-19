// ── Profile sheet: the date, what comes next, the messages, two photo widgets for oma, and the settings ──
// Settings for the family stay out of sight on the frame (Jelte): colours, photos and night are set from the app
// or the admin page. The choice buttons are kept in step with the stored settings by Theme.apply().
const ProfileSheet = (() => {
  // A different family photo behind each widget, every time the profile opens
  let widgetTurn = 0;
  async function widgetPhotos() {
    const photos = Photos.list();
    if (!photos.length) return;
    const backdrops = [$('photosButton'), $('birthdaysButton')].map((b) => b.querySelector('.backdrop'));
    for (let n = 0; n < backdrops.length; n++) {
      const photo = photos[(widgetTurn + n) % photos.length], img = backdrops[n];
      if (img.dataset.id === String(photo.id)) continue;
      img.classList.remove('visible');
      try { await Photos.showIn(img, photo); img.dataset.id = photo.id; img.classList.add('visible'); } catch (e) { /* keep the colour */ }
    }
    widgetTurn = (widgetTurn + 2) % Math.max(1, photos.length);
  }

  function open() {
    const d = DW.nu(), s = DW.status(d);
    $('profileDate').textContent = `Het is ${DW.dagNaam(d)} ${d.getDate()}\u00a0${DW.MAANDEN[d.getMonth()]}\u00a0${d.getFullYear()}.`;  // e.g. woensdag 16 december 2026, kept on one line
    $('profileNext').textContent = s.volgend ? `Straks om ${s.volgend.tijd}: ${plainText(s.volgend.titel)}` : s.items.length ? '' : 'Een rustige dag';
    $('familySettings').hidden = true; $('familyButton').setAttribute('aria-expanded', 'false');
    $('profileSheet').querySelector('.settings').scrollTop = 0;
    let about = 'NuenZo';
    try { const c = window.Kiosk && Kiosk.config ? JSON.parse(Kiosk.config()) : null; if (c && c.versie) about += ` ${c.versie}`; } catch (e) { /* no app */ }
    const birthdays = Birthdays.list(d);
    $('birthdaysButtonText').textContent = birthdays.length ? DW.cap(birthdays[0].short) : '';
    $('aboutText').textContent = about + (DW.HUB ? ', verbonden met de agenda' : '');
    Sheets.open($('profileSheet'));
    widgetPhotos();
  }

  /** A row of choice buttons: on a tap, store the chosen data-value. */
  function onChoice(id, selector, choose) {
    $(id).addEventListener('click', (e) => { const b = e.target.closest(selector); if (b) choose(b.dataset.value); });
  }
  onChoice('paletteChoice', '.palette', (value) => { Theme.set({ kleur: value }); Sheets.keepOpen(); });
  onChoice('textChoice', '.btn', (value) => { Theme.set({ tekst: value }); render(DW.nu(), true); });
  onChoice('lightChoice', '.btn', (value) => {
    Theme.set({ licht: Number(value) });
    if (window.Kiosk && Kiosk.helderheid) Kiosk.helderheid(Settings.values.licht);
  });
  onChoice('nightChoice', '.btn', (value) => Theme.set({ nachtUit: value === 'yes' }));
  onChoice('photosChoice', '.btn', (value) => Theme.set({ fotos: value === 'yes' }));
  if (!DW.HUB) { $('photosSetting').hidden = true; $('photosButton').hidden = true; }
  if (!(window.Kiosk && Kiosk.helderheid)) $('lightSetting').hidden = true;
  if (!(window.Kiosk && Kiosk.schermUit)) $('nightSetting').hidden = true;

  $('familyButton').addEventListener('click', () => {
    const show = $('familySettings').hidden;
    $('familySettings').hidden = !show; $('familyButton').setAttribute('aria-expanded', String(show));
    if (show) setTimeout(() => $('familyButton').scrollIntoView({ block: 'start', behavior: 'smooth' }), 0);
    Sheets.keepOpen();
  });
  $('photosButton').addEventListener('click', async () => {
    if (!Photos.list().length) await Photos.load();
    if (!Photos.list().length) {
      $('photosButtonText').textContent = "Er zijn nog geen foto's";
      setTimeout(() => { $('photosButtonText').textContent = 'Van de familie'; }, 4000);
      return;
    }
    Sheets.close(); Slideshow.start({ byHand: true });
  });
  $('profileButton').addEventListener('click', open);

  return { open };
})();
