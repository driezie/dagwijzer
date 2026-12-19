// ── The frame's light: steady, in the colour of the chosen palette (all LEDs share one colour) ──
// No waves: the LED flickers on every step. Brightness per part of the day: the strongest colour channel gets this value.
const StatusLight = (() => {
  const LEVELS = { ochtend: 160, middag: 160, avond: 40, nacht: 0, bericht: 255 };
  function paletteColour() {
    const style = getComputedStyle(document.documentElement);
    const rgb = (v) => { const m = /^#?([0-9a-f]{6})$/i.exec(v.trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].substr(i, 2), 16)) : null; };
    let c = rgb(style.getPropertyValue('--blue'));               // the palette's strong colour
    if (!c || Math.max(...c) < 40) c = rgb(style.getPropertyValue('--aqua'));  // high contrast: black, take its yellow
    return c || [255, 255, 255];
  }
  let current = null;
  /** name: a part of the day ('ochtend', 'middag', 'avond', 'nacht') or 'bericht' for an unread message. */
  function set(name) {
    if (!window.Kiosk || !Kiosk.lampje) return;
    const level = LEVELS[name] || 0, c = paletteColour(), max = Math.max(...c) || 1;
    const colour = level ? { r: Math.round(c[0] / max * level), g: Math.round(c[1] / max * level), b: Math.round(c[2] / max * level) } : {};
    const key = JSON.stringify(colour);
    if (key === current) return;  // also changes when another palette is chosen
    current = key;
    Kiosk.lampje(key);
  }
  /** Send the colour again on the next set() (after a palette change). */
  function refresh() { current = null; }
  return { set, refresh };
})();
