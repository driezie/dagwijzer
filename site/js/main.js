/* nu en zo, homepage
   - draws the real frame screen (same layout as wit.html) in the hero, live, and in the part-of-day demo
   - signature: the clock hands sweep forward to the new time when you pick a part of the day
   - menu, reveal, word-by-word headings, FAQ accordion. Everything works without GSAP and with reduced motion. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = window.gsap || null;
  if (G && window.ScrollTrigger) G.registerPlugin(window.ScrollTrigger);

  // ── The day on the screen (example family, like the default rhythm of the real screen) ──
  const DAG = [
    { t: '10:00', duur: 60, naam: 'Koffie met Anneke', ill: 'koffie' },
    { t: '11:00', duur: 45, naam: 'Wandelen', ill: 'wandelen' },
    { t: '12:30', duur: 60, naam: 'Lunch', ill: 'lunch' },
    { t: '15:00', duur: 120, naam: 'Verjaardag Sam', ill: 'verjaardag' },
    { t: '17:30', duur: 60, naam: 'Avondeten', ill: 'avondeten' },
    { t: '22:00', duur: 60, naam: 'Bedtijd', ill: 'bedtijd' },
  ];
  const DELEN = { ochtend: 7, middag: 12, avond: 18, nacht: 22 };
  const WEER = { ochtend: 'Buiten 6° · zonnig', middag: 'Buiten 8° · bewolkt', avond: 'Buiten 5° · helder', nacht: 'Buiten 3° · helder' };
  const DEMO = {
    ochtend: { u: 9, m: 20, kop: 'Goedemorgen, zo ziet de dag eruit',
      tekst: 'In de ochtend staat de hele dag klaar. Koffie met Anneke, een wandeling en de lunch, elk met een tijd, een woord en een plaatje.' },
    middag: { u: 15, m: 11, kop: 'Wat er nu gebeurt, staat bovenaan',
      tekst: 'Het moment van nu is wit gemarkeerd. Een bericht van familie staat erboven, met één knop om het te lezen. Wat voorbij is, verdwijnt vanzelf.' },
    avond: { u: 20, m: 45, kop: 'Rustig naar de nacht toe',
      tekst: 'In de avond wordt de lijst korter. Alleen bedtijd staat er nog, zodat de dag vanzelf tot rust komt.' },
    nacht: { u: 23, m: 10, kop: 'Nacht blijft nacht',
      tekst: 'Na bedtijd staat er geen volgende afspraak, alleen dat het nacht is. Zo denkt niemand midden in de nacht dat het tijd is om op te staan.' },
  };
  const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

  const minuten = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const twee = (n) => String(n).padStart(2, '0');
  const deelVan = (u) => (u >= DELEN.nacht || u < DELEN.ochtend ? 'nacht' : u >= DELEN.avond ? 'avond' : u >= DELEN.middag ? 'middag' : 'ochtend');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const wolk = (k) => `<svg class="l-wolk ${k}" viewBox="0 0 200 110" aria-hidden="true"><path d="M40 100a32 32 0 0 1 4-63 44 44 0 0 1 82-10 34 34 0 0 1 52 30 22 22 0 0 1-4 43z"/></svg>`;
  const klok = () => {
    let streepjes = '';
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 * Math.PI) / 180, r1 = i % 3 ? 37 : 34, r2 = 40;
      streepjes += `<line x1="${50 + r1 * Math.sin(a)}" y1="${50 - r1 * Math.cos(a)}" x2="${50 + r2 * Math.sin(a)}" y2="${50 - r2 * Math.cos(a)}"/>`;
    }
    return `<div class="l-klok"><svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" fill="#fff" stroke="#B6F0F3" stroke-width="4"/>
      <g stroke="#9CC0D2" stroke-width="1.6" stroke-linecap="round">${streepjes}</g>
      <line class="l-wijzer l-uur" x1="50" y1="50" x2="50" y2="29" stroke="#0E3550" stroke-width="4.4" stroke-linecap="round"/>
      <line class="l-wijzer l-min" x1="50" y1="50" x2="50" y2="17" stroke="#0E3550" stroke-width="3" stroke-linecap="round"/>
      <circle cx="50" cy="50" r="3" fill="#0E3550"/></svg></div>`;
  };

  // Build one frame: a fixed shell (clock and left side) and a right side that is redrawn
  function bouwLijst(el) {
    el.innerHTML = `<div class="lijst-in">
      <div class="l-links">${wolk('a')}${wolk('b')}${wolk('c')}${klok()}
        <p class="l-dag"></p><p class="l-datum"></p><p class="l-deel"></p><p class="l-tijd"></p><p class="l-weer"></p></div>
      <div class="l-rechts"></div></div>`;
    return { el, uur: $('.l-uur', el), min: $('.l-min', el), hoek: null };
  }

  function rechts(deel, nuMin) {
    const balk = `<div class="l-balk"><div class="l-tabs"><span class="aan">Vandaag</span><span>Week</span></div>
      <span class="l-prof"><img src="img/oma.jpg" alt=""></span></div>`;
    if (deel === 'nacht') {
      return `${balk}<p class="l-kop">Vandaag</p><p class="l-leeg">Er staat niets op de planning.</p>`;
    }
    const bericht = `<div class="l-bericht"><span><small>Bericht van Sanne</small>Hoi oma! Ik kom dinsdag om 3 uur.</span><b>Lezen</b></div>`;
    const over = DAG.filter((d) => minuten(d.t) + d.duur > nuMin).slice(0, deel === 'ochtend' ? 4 : 3);
    const rijen = over.map((d) => rij(d, minuten(d.t) <= nuMin)).join('');
    return `${balk}${deel === 'avond' ? '' : bericht}<p class="l-kop">Vandaag</p>${rijen}`;
  }
  const rij = (d, nu) => `<div class="l-rij${nu ? ' nu' : ''}"><span class="t">${d.t}</span><img src="img/ill/${d.ill}.png" alt=""><span>${esc(d.naam)}</span></div>`;

  // Hands: always sweep forward, so the clock "turns" to the new time
  function zetWijzers(l, u, m, animeer) {
    // Count minutes on a 12-hour dial and only ever add, so both hands move forward together
    const doel = (u % 12) * 60 + m;
    if (l.tot == null) l.tot = doel;
    else l.tot += ((doel - (l.tot % 720)) % 720 + 720) % 720;
    l.hoek = { min: l.tot * 6, uur: l.tot * 0.5 };
    if (G && animeer && !reduce) {
      G.to(l.min, { rotation: l.hoek.min, svgOrigin: '50 50', duration: 1.4, ease: 'power3.inOut' });
      G.to(l.uur, { rotation: l.hoek.uur, svgOrigin: '50 50', duration: 1.4, ease: 'power3.inOut' });
    } else {
      l.min.setAttribute('transform', `rotate(${l.hoek.min} 50 50)`);
      l.uur.setAttribute('transform', `rotate(${l.hoek.uur} 50 50)`);
      if (G) { G.set(l.min, { rotation: l.hoek.min, svgOrigin: '50 50' }); G.set(l.uur, { rotation: l.hoek.uur, svgOrigin: '50 50' }); }
    }
  }

  function teken(l, u, m, animeer) {
    const d = new Date();
    const deel = deelVan(u);
    const el = l.el;
    const dag = DAGEN[d.getDay()];
    $('.l-dag', el).textContent = dag[0].toUpperCase() + dag.slice(1);
    $('.l-datum', el).textContent = `${d.getDate()} ${MAANDEN[d.getMonth()]} ${d.getFullYear()}`;
    $('.l-deel', el).textContent = deel;
    $('.l-tijd', el).textContent = `${twee(u)}:${twee(m)}`;
    $('.l-weer', el).textContent = WEER[deel];
    const r = $('.l-rechts', el);
    const nieuw = rechts(deel, u * 60 + m);
    if (r.dataset.inhoud !== nieuw) {
      r.dataset.inhoud = nieuw;
      r.innerHTML = nieuw;
      if (G && animeer && !reduce) G.from(r.children, { y: 16, autoAlpha: 0, duration: .5, stagger: .06, ease: 'power2.out' });
    }
    zetWijzers(l, u, m, animeer);
  }

  // Hero: the screen at the real time
  const heroEl = $('[data-lijst="live"]');
  if (heroEl) {
    const hero = bouwLijst(heroEl);
    // Live during the day; in the night the hero shows the afternoon, the moment with the most on screen
    const tik = () => {
      const n = new Date(), u = n.getHours();
      if (deelVan(u) === 'nacht') teken(hero, 15, 11, false); else teken(hero, u, n.getMinutes(), false);
    };
    tik();
    setInterval(tik, 10000);
  }

  // Demo: pick a part of the day
  const demoEl = $('[data-lijst="demo"]');
  if (demoEl) {
    const demo = bouwLijst(demoEl);
    const knoppen = $$('.dagdeel');
    const kies = (deel, animeer) => {
      const s = DEMO[deel];
      knoppen.forEach((k) => k.setAttribute('aria-pressed', String(k.dataset.deel === deel)));
      teken(demo, s.u, s.m, animeer);
      demoEl.setAttribute('aria-label', `Het scherm in de ${deel}, om ${twee(s.u)}:${twee(s.m)}`);
      const tijd = $('#uitlegTijd'), kop = $('#uitlegKop'), tekst = $('#uitlegTekst');
      const zet = () => { tijd.textContent = `${deel[0].toUpperCase() + deel.slice(1)}, ${twee(s.u)}:${twee(s.m)}`; kop.textContent = s.kop; tekst.textContent = s.tekst; };
      if (G && animeer && !reduce) {
        G.to([tijd, kop, tekst], { autoAlpha: 0, y: -8, duration: .2, stagger: .03, onComplete: () => {
          zet(); G.fromTo([tijd, kop, tekst], { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: .45, stagger: .06, ease: 'power2.out' });
        } });
      } else zet();
    };
    knoppen.forEach((k) => k.addEventListener('click', () => kies(k.dataset.deel, true)));
    kies('middag', false);
  }

  // ── Menu ──
  const nav = $('#nav'), menu = $('#menu'), menuKnop = $('#menuKnop');
  const zetNavB = () => document.documentElement.style.setProperty('--nav-b', `${Math.round(nav.getBoundingClientRect().bottom)}px`);
  const sluit = () => { menu.classList.remove('open'); menuKnop.setAttribute('aria-expanded', 'false'); document.documentElement.classList.remove('menu-open'); };
  menuKnop.addEventListener('click', () => {
    const open = menuKnop.getAttribute('aria-expanded') !== 'true';
    if (!open) return sluit();
    zetNavB();
    menu.classList.add('open'); menuKnop.setAttribute('aria-expanded', 'true'); document.documentElement.classList.add('menu-open');
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) sluit(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('open')) { sluit(); menuKnop.focus(); } });
  window.addEventListener('resize', () => { if (window.innerWidth > 900) sluit(); else if (menu.classList.contains('open')) zetNavB(); });

  // ── Headings word by word ──
  $$('[data-woorden]').forEach((h) => {
    const woorden = h.textContent.trim().split(/\s+/);
    h.setAttribute('aria-label', h.textContent.trim());
    h.innerHTML = woorden.map((w) => `<span class="woord" aria-hidden="true"><span>${esc(w)}</span></span>`).join(' ');
  });

  // ── Reveal ──
  const rv = $$('.rv:not([data-woorden])');
  if (reduce || !('IntersectionObserver' in window)) rv.forEach((e) => e.classList.add('is-in'));
  else {
    const io = new IntersectionObserver((items) => items.forEach((it) => {
      if (it.isIntersecting) { it.target.classList.add('is-in'); io.unobserve(it.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    rv.forEach((e) => io.observe(e));
  }

  // ── GSAP layer ──
  if (G && !reduce) {
    const heroKop = $('.hero-kop');
    if (heroKop) G.timeline({ defaults: { ease: 'power3.out' } })
      .from('.logo-hand', { rotation: -360, svgOrigin: '250 250', duration: 1.6, ease: 'power2.inOut' }, 0)
      .from($$('.woord > span', heroKop), { yPercent: 110, duration: .9, stagger: .06 }, .1)
      .from(['.hero-boven', '.hero-lead', '.hero-knoppen'], { y: 20, autoAlpha: 0, duration: .8, stagger: .08 }, .35)
      .from('.lijst-hero', { y: 40, autoAlpha: 0, duration: 1.1 }, .3)
      .from('.hero-boog-blauw', { yPercent: 8, duration: 1.4, ease: 'power2.out' }, .2)
      .from('.hero-boog-geel', { yPercent: 6, duration: 1.6, ease: 'power2.out' }, .3);

    $$('[data-woorden]').forEach((h) => {
      if (h === heroKop) return;
      G.from($$('.woord > span', h), { yPercent: 110, duration: .8, stagger: .05, ease: 'power3.out',
        scrollTrigger: { trigger: h, start: 'top 88%', once: true } });
    });
    // The two arcs of the box rise a little as the contact band comes in
    if (window.ScrollTrigger && $('.contact')) {
      G.from(['.contact-boog-blauw', '.contact-boog-geel'], { yPercent: 10, duration: 1.4, stagger: .1, ease: 'power2.out',
        scrollTrigger: { trigger: '.contact', start: 'top 80%', once: true } });
    }
    // Logo clock turns once more when you hover the brand
    $$('.nav .merk').forEach((m) => m.addEventListener('mouseenter', () => {
      if (!G.isTweening('.logo-hand')) G.fromTo('.logo-hand', { rotation: 0 }, { rotation: 360, svgOrigin: '250 250', duration: 1.2, ease: 'power2.inOut' });
    }));
  }

  // ── FAQ: animated open and close ──
  $$('.faq-item').forEach((d) => {
    const s = $('summary', d), a = $('.faq-antw', d);
    s.addEventListener('click', (e) => {
      if (!G || reduce) return;
      e.preventDefault();
      if (d.open) {
        G.to(a, { height: 0, duration: .35, ease: 'power2.inOut', onComplete: () => { d.open = false; G.set(a, { clearProps: 'height' }); } });
      } else {
        d.open = true;
        G.fromTo(a, { height: 0 }, { height: a.scrollHeight, duration: .4, ease: 'power2.out', onComplete: () => G.set(a, { clearProps: 'height' }) });
      }
    });
  });

  const jaar = $('#jaar'); if (jaar) jaar.textContent = new Date().getFullYear();
})();
