// ── Colour palette, letter size and glass look: applied to the page from the stored settings ──
// The colours themselves are in screen/styles/tokens.css (html[data-palette]). The palette ids are stored settings
// and commands from the hub, so they stay as they are.
const Theme = (() => {
  // The swatch of each palette shows its left and right side
  const PALETTES = [
    { id: 'zee', name: 'Zee', left: '#F3FBFC', right: '#0E3550' },
    { id: 'zand', name: 'Zand', left: '#FBF5EA', right: '#3A2414' },
    { id: 'bos', name: 'Bos', left: '#F1F7EF', right: '#16361F' },
    { id: 'lavendel', name: 'Lavendel', left: '#F6F3FB', right: '#271C49' },
    { id: 'roos', name: 'Roos', left: '#FCF3F5', right: '#3F1424' },
    { id: 'oker', name: 'Oker', left: '#FCF8EC', right: '#33260A' },
    { id: 'mint', name: 'Mint', left: '#EFF8F6', right: '#0F3530' },
    { id: 'leisteen', name: 'Leisteen', left: '#F3F5F7', right: '#1C2631' },
    { id: 'contrast', name: 'Contrast', left: '#FFFFFF', right: '#000000' },
  ];
  const DEFAULT = 'zee';
  const isPalette = (id) => PALETTES.some((p) => p.id === id);
  // A theme chosen in the app: the frame's own palette id ('bos'), or one of the app's themes mapped to the nearest palette
  const APP_THEMES = { zacht: 'zee', lucht: 'zee', papier: 'zand', natuur: 'bos', donker: 'lavendel', contrast: 'contrast' };
  const GLASS_URL = new URLSearchParams(location.search).get('glas');  // aan, uit or blur: to look at it without the app
  const settings = Settings.values;
  const root = document.documentElement;

  // The palette buttons in the family settings (ProfileSheet handles the taps)
  $('paletteChoice').innerHTML = PALETTES.map((p) => `<button class="palette" data-value="${p.id}" aria-pressed="false">
      <span class="swatch" aria-hidden="true"><i style="background:${p.left}"></i><i style="background:${p.right}"></i></span>
      <span class="name">${p.name}</span></button>`).join('');

  const pressed = (choice, value) => { for (const b of $(choice).children) b.setAttribute('aria-pressed', String(b.dataset.value === value)); };
  /** Apply the stored settings to the page, and show them on the choice buttons in the profile. */
  function apply() {
    // Glass look: never with the Contrast colours, which are there for the clearest possible screen
    const glass = GLASS_URL ? GLASS_URL !== 'uit' : !!settings.glas;
    root.classList.toggle('glass', glass && settings.kleur !== 'contrast');
    if (isPalette(settings.kleur) && settings.kleur !== DEFAULT) root.dataset.palette = settings.kleur;
    else delete root.dataset.palette;
    // The app's start screen (the clock while it loads) takes the palette's background from the next start on;
    // the NuenZo clock itself stays white with sun-yellow rays
    if (window.Kiosk && window.Kiosk.opstartKleur) {
      const style = getComputedStyle(root);
      try { window.Kiosk.opstartKleur(style.getPropertyValue('--dark').trim(), '#FFFFFF'); } catch (e) { /* older app */ }
    }
    pressed('paletteChoice', settings.kleur || DEFAULT);
    root.classList.toggle('large-text', settings.tekst === 'groot');
    pressed('textChoice', settings.tekst || 'normaal');
    pressed('nightChoice', settings.nachtUit ? 'yes' : 'no');
    pressed('photosChoice', settings.fotos === false ? 'no' : 'yes');
    pressed('lightChoice', String(settings.licht || ''));
  }
  /** Store a change and apply it. */
  function set(changes) { Object.assign(settings, changes); Settings.save(); apply(); }

  // Commands from the app or the admin page (the family settings are hidden on oma's frame)
  addEventListener('dw-opdracht', (e) => {
    const c = e.detail || {};
    // Screen off at night, switched on or off from a distance
    if (c.type === 'nacht' && (c.waarde === 'aan' || c.waarde === 'uit')) { set({ nachtUit: c.waarde === 'aan' }); return; }
    // Glass look on or off from the app: switches at once, no reload
    if (c.type === 'glas' && (c.waarde === 'aan' || c.waarde === 'uit')) { set({ glas: c.waarde === 'aan' }); return; }
    if (c.type !== 'thema') return;
    const palette = isPalette(c.waarde) ? c.waarde : APP_THEMES[c.waarde];
    if (!palette || palette === (settings.kleur || DEFAULT)) return;
    set({ kleur: palette }); StatusLight.refresh(); render(DW.nu());
  });

  apply();
  return { apply, set };
})();
