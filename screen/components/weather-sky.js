// ── Weather sky: a calm CSS animation behind the left panel, redrawn only when the weather type changes ──
const WeatherSky = (() => {
  const CLOUDS = { zon: 0, halfbewolkt: 2, bewolkt: 3, mist: 0, regen: 3, sneeuw: 2, onweer: 3 };
  const random = (a, b) => a + Math.random() * (b - a);
  const cloud = (i, dark) => {
    const pos = [[4, -10, 66], [22, 40, 54], [38, 2, 44]][i];
    return `<svg class="sky-cloud${dark ? ' dark' : ''}" viewBox="0 0 200 110" style="top:${pos[0]}%;left:${pos[1]}%;width:${pos[2]}%;animation-duration:${60 + i * 20}s">
      <circle cx="62" cy="70" r="32"/><circle cx="104" cy="52" r="42"/><circle cx="148" cy="72" r="28"/><rect x="62" y="66" width="86" height="34" rx="6"/></svg>`;
  };
  let drawnKey = '';
  /** weather: DW.WEER ({ type, label, temp }) or null. Only fixed strings and numbers go into the HTML. */
  function draw(weather) {
    const key = weather ? weather.type : 'none';
    if (key === drawnKey) return;
    drawnKey = key;
    let h = '';
    if (weather) {
      const type = weather.type;
      if (type === 'zon' || type === 'halfbewolkt') h += '<div class="sky-sun"></div>';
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
