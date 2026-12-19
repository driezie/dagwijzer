// ── Weather card: a picture of the weather, the outside temperature and in words what it is like ──
const WeatherCard = (() => {
  // Small flat pictures in a 48×48 box. Only these fixed strings go into innerHTML, never data from outside.
  const CLOUD_PATH = 'M15 36H35A8 8 0 0 0 35.5 20A11 11 0 0 0 14.6 18.4A9 9 0 0 0 15 36Z';
  const MOON = '<path class="wx-moon" d="M31 10A15 15 0 1 0 38 33A12 12 0 0 1 31 10Z"/>';
  const cloud = (transform, dark) => `<path class="wx-cloud${dark ? ' wx-cloud-dark' : ''}" d="${CLOUD_PATH}" transform="${transform}"/>`;
  function sun(cx, cy, r) {
    let rays = '';
    for (let angle = 0; angle < 360; angle += 45) {
      const x = Math.cos(angle * Math.PI / 180), y = Math.sin(angle * Math.PI / 180);
      rays += `M${(cx + x * (r + 3.5)).toFixed(1)} ${(cy + y * (r + 3.5)).toFixed(1)}L${(cx + x * (r + 7.5)).toFixed(1)} ${(cy + y * (r + 7.5)).toFixed(1)}`;
    }
    return `<path class="wx-ray" d="${rays}"/><circle class="wx-sun" cx="${cx}" cy="${cy}" r="${r}"/>`;
  }
  // type is one of the weather types of shared/dagwijzer.js (zon, halfbewolkt, bewolkt, mist, regen, sneeuw, onweer)
  function icon(type, night) {
    switch (type) {
      case 'zon': return night ? MOON : sun(24, 24, 9);
      case 'halfbewolkt': return (night ? `<g transform="translate(1 1) scale(.62)">${MOON}</g>` : sun(16, 16, 6)) + cloud('translate(6 7) scale(.85)');
      case 'mist': return '<path class="wx-fog" d="M8 17H34M14 25H40M8 33H32"/>';
      case 'regen': return cloud('translate(0 -6)') + '<path class="wx-drop" d="M18 35l-2 6M25.5 35l-2 6M33 35l-2 6"/>';
      case 'sneeuw': return cloud('translate(0 -6)')
        + '<circle class="wx-flake" cx="17" cy="38" r="2.4"/><circle class="wx-flake" cx="25" cy="43" r="2.4"/><circle class="wx-flake" cx="33" cy="38" r="2.4"/>';
      case 'onweer': return cloud('translate(0 -6)', true) + '<path class="wx-bolt" d="M26 30L19 40H25L22 47L31 36H25L28 30Z"/>';
      default: return cloud('translate(0 2)');
    }
  }
  let drawnKey = '';
  /** weather: DW.WEER or null (then the card hides); night: draw a moon instead of the sun. */
  function draw(weather, night) {
    $('weather').hidden = !weather;
    if (!weather) { drawnKey = ''; return; }
    const key = [weather.type, weather.temp, weather.label, night].join('|');
    if (key === drawnKey) return;  // redrawn only when something changed
    drawnKey = key;
    $('weatherIcon').innerHTML = icon(weather.type, night);
    $('weatherTemp').textContent = `${weather.temp}°`;
    $('weatherText').textContent = `Buiten · ${weather.label}`;
  }
  return { draw };
})();
