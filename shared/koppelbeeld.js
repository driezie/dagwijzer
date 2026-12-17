// Koppelbeeld: the picture a screen shows while it waits to be paired (welkom.html, and "Telefoon koppelen" in wit.html).
// A light disc with the pairing code as rings of big and small dots (shared/stippencode.js). The middle of the disc is
// not part of the code: a ring of dots and one dot in the centre grow and shrink in a wave that runs around, so the
// picture looks alive while the code itself stands still and the app reads it at any moment. Each moving dot is its
// own small layer that only scales, which costs the old frame hardware next to nothing.
// The dark page around the disc is part of the code: the app finds the disc by it, so nothing light may come closer
// than about a third of the disc radius.
// Moods: laden, rust, dichtbij (a phone nearby looks), vraag (a phone asks to pair), uit. gevonden(): the code turns
// into a tick. Plain ES2017 (no ?. or ??) for older Android WebViews. Needs shared/stippencode.js.
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var NAVY = '#0E3550';
  // Speed of the wave per mood (1 = one round in GOLF milliseconds)
  var SNELHEID = { laden: 0.6, rust: 1, dichtbij: 2.2, vraag: 1.6, uit: 0.2, klaar: 2 };
  var GOLF = 2800;
  // Radius of the light disc, as part of half the picture. The rest of the picture stays dark.
  var SCHIJF = 0.76;
  // The moving dots in the middle: one ring (radius in disc radii, count) and the centre. They stay inside
  // Stippencode.LOGO, where the app does not look for the code.
  var MIDDEN = { r: 0.2, n: 9 };
  var KLEINST = 0.4;  // smallest size of a moving dot, as part of its largest

  var CSS = [
    '.kb { position: relative; width: 100%; height: 100%; }',
    '.kb > * { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }',
    '.kb canvas { display: block; }',
    '.kb-hart > * { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }',
    '.kb-schijf { border-radius: 50%; background: #E9FBFC; }',
    '.kb-kern, .kb-midden { transition: opacity 500ms ease-out; }',
    '.kb-midden > i { position: absolute; border-radius: 50%; background: ' + NAVY + '; will-change: transform; }',
    '.kb-vink { opacity: 0; transform: scale(0.6); transition: opacity 300ms ease-out, transform 600ms cubic-bezier(0.3, 1.4, 0.5, 1); }',
    '.kb-vink path { stroke-dasharray: 100; stroke-dashoffset: 100; transition: stroke-dashoffset 500ms ease-out 250ms; }',
    '.kb.kb-gevonden .kb-kern, .kb.kb-gevonden .kb-midden { opacity: 0; }',
    '.kb.kb-gevonden .kb-vink { opacity: 1; transform: none; }',
    '.kb.kb-gevonden .kb-vink path { stroke-dashoffset: 0; }',
    '.kb.kb-leeg .kb-kern { opacity: 0.14; }',
    '.kb.kb-uit .kb-kern, .kb.kb-uit .kb-midden { opacity: 0.25; }',
  ].join('\n');

  function canvas(houder, maat) {
    var c = document.createElement('canvas'); c.width = c.height = maat;
    c.style.width = c.style.height = '100%';
    houder.appendChild(c);
    return c.getContext('2d');
  }

  function kaal(tekst) {
    var c = Stippencode.schoon(String(tekst || '').split('?')[0].split('/').pop());
    return c.length === 8 ? c : null;
  }

  function maak(houder) {
    if (!document.getElementById('kb-stijl')) {
      var st = document.createElement('style'); st.id = 'kb-stijl'; st.textContent = CSS; document.head.appendChild(st);
    }
    var stil = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var px = Math.max(200, Math.round(houder.getBoundingClientRect().width * dpr));
    var half = px / 2;
    houder.innerHTML = '';
    var kb = document.createElement('div'); kb.className = 'kb kb-leeg'; houder.appendChild(kb);

    // The light disc, with the code (or a faint stand-in while there is none), the moving middle and the tick. One
    // layer holds them, so when the disc breathes the dots stay where the app expects them.
    var hart = document.createElement('div'); hart.className = 'kb-hart'; kb.appendChild(hart);
    var schijf = document.createElement('div'); schijf.className = 'kb-schijf'; hart.appendChild(schijf);
    var ds = SCHIJF * 100;
    schijf.style.position = 'absolute';
    schijf.style.left = schijf.style.top = (50 - ds / 2) + '%'; schijf.style.width = schijf.style.height = ds + '%';
    var kern = document.createElement('div'); kern.className = 'kb-kern'; hart.appendChild(kern);
    var gk = canvas(kern, px);

    // The middle: the centre dot and a ring around it, each dot at the largest code dot size, scaled down and up
    var midden = document.createElement('div'); midden.className = 'kb-midden'; hart.appendChild(midden);
    var golven = [];
    var maat = 2 * Stippencode.GROOT * SCHIJF * 50;  // diameter in % of the picture
    function stip(x, y, fase, vorm) {
      var el = document.createElement('i');
      el.style.width = el.style.height = maat + '%';
      el.style.left = (50 + x * SCHIJF * 50 - maat / 2) + '%';
      el.style.top = (50 + y * SCHIJF * 50 - maat / 2) + '%';
      el.style.transform = 'scale(' + KLEINST + ')';
      midden.appendChild(el);
      if (!el.animate) return;
      var a = el.animate(vorm, { duration: GOLF, iterations: Infinity, easing: 'linear' });
      a.currentTime = fase * GOLF;
      golven.push(a);
    }
    var klein = 'scale(' + KLEINST + ')';
    // Each ring dot grows and shrinks in the first half of the round; the next one starts a little later, clockwise
    var rondje = [{ transform: klein, easing: 'ease-in-out' }, { transform: 'scale(1)', offset: 0.22, easing: 'ease-in-out' },
      { transform: klein, offset: 0.5 }, { transform: klein }];
    for (var i = 0; i < MIDDEN.n; i++) {
      var hoek = i / MIDDEN.n * TAU - Math.PI / 2;
      stip(Math.cos(hoek) * MIDDEN.r, Math.sin(hoek) * MIDDEN.r, ((MIDDEN.n - i) % MIDDEN.n) / MIDDEN.n, rondje);
    }
    // The centre beats twice a round, gently
    stip(0, 0, 0, [{ transform: 'scale(0.55)', easing: 'ease-in-out' }, { transform: 'scale(0.9)', offset: 0.25, easing: 'ease-in-out' },
      { transform: 'scale(0.55)', offset: 0.5, easing: 'ease-in-out' }, { transform: 'scale(0.9)', offset: 0.75, easing: 'ease-in-out' },
      { transform: 'scale(0.55)' }]);

    var vink = document.createElement('div'); vink.className = 'kb-vink'; hart.appendChild(vink);
    vink.innerHTML = '<svg viewBox="0 0 100 100" style="width:100%;height:100%;display:block" aria-hidden="true">' +
      '<path d="M36 51l10 10 19-22" fill="none" stroke="' + NAVY + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" pathLength="100"/></svg>';

    var link = null, stand = 'laden', snel = SNELHEID.laden, draai = null;

    // The code in the disc: a big dot for a 1, a small one for a 0, rings from the top going clockwise. The sizes are
    // part of the code (the app weighs each dot), so they follow shared/stippencode.js exactly.
    var R = SCHIJF * half;
    function tekenCode(code) {
      gk.clearRect(0, 0, px, px);
      var bits = code ? Stippencode.stippen(code) : null;
      gk.fillStyle = NAVY;
      Stippencode.RINGEN.forEach(function (ring, k) {
        for (var i = 0; i < ring.n; i++) {
          var a = i / ring.n * TAU - Math.PI / 2;
          var d = bits ? (bits[k][i] ? Stippencode.GROOT : Stippencode.KLEIN) : (Stippencode.GROOT + Stippencode.KLEIN) / 2;
          gk.beginPath(); gk.arc(half + Math.cos(a) * ring.r * R, half + Math.sin(a) * ring.r * R, d * R, 0, TAU); gk.fill();
        }
      });
    }
    // While there is no code: dots all the same size in the same places, faint, so nothing jumps when the code arrives
    tekenCode(null);

    // Change the speed of the wave smoothly (about half a second) instead of with a jolt
    function zetSnelheid(doel) {
      clearInterval(draai);
      if (stil) doel = Math.min(doel, 0.2);
      var van = snel, stap = 0;
      draai = setInterval(function () {
        stap++;
        snel = van + (doel - van) * Math.min(1, stap / 8);
        golven.forEach(function (g) { if (g.updatePlaybackRate) g.updatePlaybackRate(snel); else g.playbackRate = snel; });
        if (stap >= 8) clearInterval(draai);
      }, 70);
    }
    zetSnelheid(SNELHEID.laden);

    // A phone asks: the disc breathes, so the screen asks for attention without words
    var adem = null;
    function ademen(aan) {
      if (aan && !adem && hart.animate && !stil) {
        adem = hart.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }],
          { duration: 1400, iterations: Infinity, easing: 'ease-in-out' });
      } else if (!aan && adem) { adem.cancel(); adem = null; }
    }

    function klasse() {
      kb.className = 'kb' + (stand === 'gevonden' ? ' kb-gevonden' : '') + (!link && stand !== 'gevonden' ? ' kb-leeg' : '') + (stand === 'uit' ? ' kb-uit' : '');
    }

    return {
      zet: function (s) {
        if (!SNELHEID[s] || stand === 'gevonden') return;
        stand = s; klasse();
        zetSnelheid(SNELHEID[s]);
        ademen(s === 'vraag');
      },
      // The code to show in the disc (a new one every half hour: drawn in place). A link to /k/CODE works too.
      code: function (tekst) { var c = kaal(tekst); if (c !== link) { link = c; tekenCode(c); } klasse(); },
      nieuweLink: function (tekst) { var c = kaal(tekst); if (link && c !== link) { link = c; tekenCode(c); } },
      toontCode: function () { return !!link && stand !== 'gevonden'; },
      // Paired: the code makes way for a tick
      gevonden: function () {
        ademen(false); stand = 'gevonden'; klasse();
        zetSnelheid(SNELHEID.klaar);
        setTimeout(function () { zetSnelheid(SNELHEID.rust); }, 1800);
      },
      // Back to waiting without a code (after gevonden too), for the next phone
      terug: function () { ademen(false); stand = 'laden'; link = null; tekenCode(null); klasse(); zetSnelheid(SNELHEID.laden); },
    };
  }

  window.Koppelbeeld = { maak: maak };
})();
