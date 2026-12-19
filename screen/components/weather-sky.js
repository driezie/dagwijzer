// ── Weather sky: a calm CSS animation behind the left panel, redrawn only when the weather type changes ──
const WeatherSky = (() => {
  const CLOUDS = { zon: 0, halfbewolkt: 2, bewolkt: 3, mist: 0, regen: 3, sneeuw: 2, onweer: 3 };
  const random = (a, b) => a + Math.random() * (b - a);
  // One outline, so a see-through cloud has no seams: three circles (left 50,70 r30; top 100,52 r40; right 156,75 r25)
  // joined where they cross, with a flat bottom that touches the side circles at their lowest point (round ends, no corners)
  const CLOUD_PATH = 'M50 100H156A25 25 0 1 0 139.8 55.9A40 40 0 0 0 61.2 42.15A30 30 0 1 0 50 100Z';
  const cloud = (i, dark) => {
    const pos = [[4, -10, 66], [22, 40, 54], [38, 2, 44]][i];
    return `<svg class="sky-cloud${dark ? ' dark' : ''}" viewBox="0 0 200 110" style="top:${pos[0]}%;left:${pos[1]}%;width:${pos[2]}%;animation-duration:${60 + i * 20}s">
      <path d="${CLOUD_PATH}"/></svg>`;
  };
  // The sun as a child draws it, like the sun in the weather pill (weather-card.js): a flat disc
  // with short lines around it, in the same proportions (no gradients, like the flat clouds)
  const RAYS = Array.from({ length: 10 }, (_, i) => {
    const a = i / 10 * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a);
    return `M${(50 + x * 30.5).toFixed(1)} ${(50 + y * 30.5).toFixed(1)}L${(50 + x * 40.5).toFixed(1)} ${(50 + y * 40.5).toFixed(1)}`;
  }).join('');
  const SUN = `<svg class="sky-sun" viewBox="0 0 100 100" aria-hidden="true">
    <path class="sky-sun-rays" d="${RAYS}"/><circle class="sky-sun-disc" cx="50" cy="50" r="22"/></svg>`;
  let drawnKey = '';
  /** weather: DW.WEER ({ type, label, temp }) or null. Only fixed strings and numbers go into the HTML. */
  function draw(weather) {
    const key = weather ? weather.type : 'none';
    if (key === drawnKey) return;
    drawnKey = key;
    let h = '';
    if (weather) {
      const type = weather.type;
      if (type === 'zon' || type === 'halfbewolkt') h += SUN;
      for (let i = 0; i < (CLOUDS[type] || 0); i++) h += cloud(i, type === 'onweer');
      if (type === 'regen' || type === 'onweer') h += '<i class="sky-rain back"></i><i class="sky-rain front"></i>';
      if (type === 'sneeuw')
        for (let i = 0; i < 18; i++) h += `<i class="sky-flake" style="left:${random(2, 96)}%;animation-duration:${random(10, 15)}s;animation-delay:-${random(0, 15)}s"></i>`;
      if (type === 'mist') [22, 50, 76].forEach((top, i) => { h += `<i class="sky-fog" style="top:${top}%;animation-duration:${30 + i * 8}s"></i>`; });
    }
    $('sky').innerHTML = h;
  }
  return { draw };
})();
