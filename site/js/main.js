/* nu en zo, website
   - draws the real frame screen (same layout as wit.html) in the living room, live, and in the part-of-day demo
   - "Zo werkt het": a pinned scene where the four steps play out while you scroll (GSAP ScrollTrigger)
   - navigation with a gliding pill, scroll progress and a logo clock that turns as you scroll
   - parallax layers, word-by-word headings, reveal, FAQ accordion
   Everything is readable without JS, without GSAP and with reduced motion. */
(() => {
  'use strict';
  const $ = (s, el = document) => (el ? el.querySelector(s) : null);
  const $$ = (s, el = document) => (el ? Array.from(el.querySelectorAll(s)) : []);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = window.gsap || null;
  const ST = window.ScrollTrigger || null;
  if (G && ST) G.registerPlugin(ST);
  const beweeg = !!(G && ST && !reduce);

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
  const BERICHT = 'Hoi oma! Ik kom vanmiddag om 3 uur langs.';
  const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

  const minuten = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const twee = (n) => String(n).padStart(2, '0');
  const deelVan = (u) => (u >= DELEN.nacht || u < DELEN.ochtend ? 'nacht' : u >= DELEN.avond ? 'avond' : u >= DELEN.middag ? 'middag' : 'ochtend');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // A QR-like pattern (decorative, not scannable): three finder squares and a fixed scatter
  function qr() {
    const n = 25; let d = '', s = 7;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const vinder = (x, y) => { d += `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`; };
    vinder(0, 0); vinder(n - 7, 0); vinder(0, n - 7);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const inVinder = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      if (!inVinder && rnd() > 0.52) d += `M${x} ${y}h1v1h-1z`;
    }
    return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="#0E3550" fill-rule="evenodd"/></svg>`;
  }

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
  const vink = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const logo = '<svg class="lw-logo" viewBox="-30 -30 560 560" aria-hidden="true"><g stroke="#F5C451" stroke-width="28" stroke-linecap="round"><path d="M250 86V24M366 134l43.8-43.8M414 250h62M366 366l43.8 43.8M134 366l-43.8 43.8M86 250H24M134 134L90.2 90.2"/></g><g fill="none" stroke="#fff" stroke-linecap="round" stroke-width="18"><circle cx="250" cy="250" r="111"/><path d="M250 188V250L291.6 274" stroke-width="15"/></g></svg>';

  // One frame: the normal screen, plus the off, welcome and message states of the real product
  function bouwLijst(el) {
    el.innerHTML = `<div class="lijst-in">
      <div class="l-links">${wolk('a')}${wolk('b')}${wolk('c')}${klok()}
        <p class="l-dag"></p><p class="l-datum"></p><p class="l-deel"></p><p class="l-tijd"></p><p class="l-weer"></p></div>
      <div class="l-rechts"></div>
      <div class="l-laag l-welkom">
        <div>${logo}
          <div class="lw-koppen"><p class="lw-kop lw-kop-a">Verbind het scherm met wifi</p><p class="lw-kop lw-kop-b">Stel dit scherm in met de app</p></div>
          <div class="lw-stappen">
            <p class="lw-stap" data-w="wifi"><span class="lw-bol">${vink}</span>Verbinden met wifi</p>
            <p class="lw-stap" data-w="app"><span class="lw-bol">${vink}</span>Koppelen met de app</p>
            <p class="lw-stap" data-w="klaar"><span class="lw-bol">${vink}</span>Instellen afronden in de app</p>
          </div>
        </div>
        <div class="lw-rechts">
          <span class="lw-wifi"><svg viewBox="0 0 24 24"><path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/></svg></span>
          <div class="lw-qrblok"><div class="lw-qr">${qr()}</div><p class="lw-code">K7QM-2PXD</p></div>
        </div>
      </div>
      <div class="l-laag l-vol"><p class="lv-label">Nieuw bericht</p><span class="lv-afz">S</span><p class="lv-van">Van Sanne, net</p>
        <p class="lv-tekst">${esc(BERICHT)}</p><span class="lv-knop">Gelezen</span></div>
      <div class="l-laag l-uit"></div>
    </div>`;
    return { el, uur: $('.l-uur', el), min: $('.l-min', el), tot: null };
  }

  function rechts(deel, nuMin) {
    const balk = `<div class="l-balk"><div class="l-tabs"><span class="aan">Vandaag</span><span>Week</span></div>
      <span class="l-prof"><img src="/img/oma.jpg" alt=""></span></div>`;
    if (deel === 'nacht') return `${balk}<p class="l-kop">Vandaag</p><p class="l-leeg">Er staat niets op de planning.</p>`;
    const bericht = `<div class="l-bericht"><span><small>Bericht van Sanne</small>Hoi oma! Ik kom dinsdag om 3 uur.</span><b>Lezen</b></div>`;
    const over = DAG.filter((d) => minuten(d.t) + d.duur > nuMin).slice(0, deel === 'ochtend' ? 4 : 3);
    const rijen = over.map((d) => rij(d, minuten(d.t) <= nuMin)).join('');
    return `${balk}${deel === 'avond' ? '' : bericht}<p class="l-kop">Vandaag</p>${rijen}`;
  }
  const rij = (d, nu) => `<div class="l-rij${nu ? ' nu' : ''}"><span class="t">${d.t}</span><img src="/img/ill/${d.ill}.png" alt=""><span>${esc(d.naam)}</span></div>`;

  // Hands: count minutes on a 12-hour dial and only ever add, so both hands sweep forward together
  function zetWijzers(l, u, m, animeer) {
    const doel = (u % 12) * 60 + m;
    if (l.tot == null) l.tot = doel;
    else l.tot += ((doel - (l.tot % 720)) % 720 + 720) % 720;
    const min = l.tot * 6, uur = l.tot * 0.5;
    if (G && animeer && !reduce) {
      G.to(l.min, { rotation: min, svgOrigin: '50 50', duration: 1.4, ease: 'power3.inOut' });
      G.to(l.uur, { rotation: uur, svgOrigin: '50 50', duration: 1.4, ease: 'power3.inOut' });
    } else if (G) {
      G.set(l.min, { rotation: min, svgOrigin: '50 50' }); G.set(l.uur, { rotation: uur, svgOrigin: '50 50' });
    } else {
      l.min.setAttribute('transform', `rotate(${min} 50 50)`); l.uur.setAttribute('transform', `rotate(${uur} 50 50)`);
    }
  }

  function teken(l, u, m, animeer) {
    const d = new Date(), deel = deelVan(u), el = l.el, dag = DAGEN[d.getDay()];
    $('.l-dag', el).textContent = dag[0].toUpperCase() + dag.slice(1);
    $('.l-datum', el).textContent = `${d.getDate()} ${MAANDEN[d.getMonth()]} ${d.getFullYear()}`;
    $('.l-deel', el).textContent = deel;
    $('.l-tijd', el).textContent = `${twee(u)}:${twee(m)}`;
    $('.l-weer', el).textContent = WEER[deel];
    const r = $('.l-rechts', el), nieuw = rechts(deel, u * 60 + m);
    if (r.dataset.inhoud !== nieuw) {
      r.dataset.inhoud = nieuw; r.innerHTML = nieuw;
      if (G && animeer && !reduce) G.from(r.children, { y: 16, autoAlpha: 0, duration: .5, stagger: .06, ease: 'power2.out' });
    }
    zetWijzers(l, u, m, animeer);
  }

  // ── Hero: the screen in the living room at the real time (in the night: the afternoon, with the most on it) ──
  const heroEl = $('[data-lijst="live"]');
  if (heroEl) {
    const hero = bouwLijst(heroEl);
    const tik = () => { const n = new Date(), u = n.getHours(); if (deelVan(u) === 'nacht') teken(hero, 15, 11, false); else teken(hero, u, n.getMinutes(), false); };
    tik(); setInterval(tik, 10000);
  }

  // ── Demo: pick a part of the day ──
  const demoEl = $('[data-lijst="demo"]');
  if (demoEl) {
    const demo = bouwLijst(demoEl), knoppen = $$('.dagdeel');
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

  // ── Zo werkt het ──
  const proces = $('.proces');
  const procesEl = $('[data-lijst="proces"]');
  const procesLijst = procesEl ? bouwLijst(procesEl) : null;
  if (procesLijst) teken(procesLijst, 15, 11, false);
  $$('[data-qr]').forEach((q) => { q.innerHTML = qr(); });
  const railKnoppen = $$('.rail-stap'), pStappen = $$('.p-stap');
  const zetWelkom = (wifi, app, klaar) => {
    const st = { wifi, app, klaar };
    $$('.lw-stap', procesEl).forEach((s) => { s.classList.remove('nu', 'klaar'); if (st[s.dataset.w]) s.classList.add(st[s.dataset.w]); });
  };
  let actieveStap = -1;
  const zetStap = (i, animeer) => {
    if (i === actieveStap) return;
    actieveStap = i;
    railKnoppen.forEach((k, n) => { k.classList.toggle('aan', n === i); k.classList.toggle('klaar', n < i); k.setAttribute('aria-current', n === i ? 'step' : 'false'); });
    pStappen.forEach((p, n) => { p.classList.toggle('aan', n === i); if (G && n !== i) G.set(p, { autoAlpha: 0, overwrite: true }); });
    if (G) G.fromTo(pStappen[i], { autoAlpha: 0, y: animeer ? 14 : 0 }, { autoAlpha: 1, y: 0, duration: animeer ? .45 : 0, ease: 'power2.out', overwrite: true });
  };
  const eindstand = () => { if (procesEl) { procesEl.dataset.staat = 'vol'; $('.ps-getypt').textContent = BERICHT; } };
  if (!beweeg) eindstand();

  // ── Menu ──
  const nav = $('#nav'), menu = $('#menu'), menuKnop = $('#menuKnop');
  const zetNavB = () => document.documentElement.style.setProperty('--nav-b', `${Math.round(nav.getBoundingClientRect().bottom)}px`);
  const sluit = () => { menu.classList.remove('open'); menuKnop.setAttribute('aria-expanded', 'false'); document.documentElement.classList.remove('menu-open'); };
  menuKnop.addEventListener('click', () => {
    if (menuKnop.getAttribute('aria-expanded') === 'true') return sluit();
    zetNavB();
    menu.classList.add('open'); menuKnop.setAttribute('aria-expanded', 'true'); document.documentElement.classList.add('menu-open');
    if (beweeg) G.fromTo($$('.nav-groep a, .nav-cta', menu), { x: -24, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: .45, stagger: .05, ease: 'power3.out' });
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) sluit(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('open')) { sluit(); menuKnop.focus(); } });
  window.addEventListener('resize', () => { if (window.innerWidth > 960) sluit(); else if (menu.classList.contains('open')) zetNavB(); });

  // ── Navigation pill: glides to the link under the pointer, rests on the section you are in ──
  const groep = $('.nav-groep'), blob = $('.nav-blob'), links = $$('.nav-groep a');
  let actiefLink = null;
  const blobNaar = (a) => {
    if (!blob) return;
    if (!a) { blob.style.opacity = '0'; return; }
    blob.style.opacity = '1'; blob.style.width = `${a.offsetWidth}px`; blob.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  links.forEach((a) => { a.addEventListener('mouseenter', () => blobNaar(a)); a.addEventListener('focus', () => blobNaar(a)); });
  if (groep) groep.addEventListener('mouseleave', () => blobNaar(actiefLink));
  const markeer = (a) => {
    actiefLink = a;
    links.forEach((l) => l.setAttribute('aria-current', String(l === a)));
    if (groep && !groep.matches(':hover')) blobNaar(a);
  };
  const secties = links.map((a) => document.getElementById(a.dataset.spy)).filter(Boolean);
  if (secties.length && 'IntersectionObserver' in window) {
    const spy = new IntersectionObserver((items) => {
      items.forEach((it) => { if (it.isIntersecting) markeer(it.target.id === 'top' ? null : links.find((a) => a.dataset.spy === it.target.id) || null); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secties.forEach((s) => spy.observe(s));
    const top = $('#top'); if (top) spy.observe(top);
  }

  // ── Scroll progress: a yellow line under the bar, and the hands of the logo clock turn with it ──
  const uurLogo = $('.logo-uur'), minLogo = $('.logo-min');
  let gepland = false;
  const voortgang = () => {
    gepland = false;
    const max = document.documentElement.scrollHeight - innerHeight, p = max > 0 ? Math.min(1, scrollY / max) : 0;
    nav.style.setProperty('--voortgang', p.toFixed(4));
    if (!reduce && G && minLogo) { G.set(minLogo, { rotation: p * 720, svgOrigin: '250 250' }); G.set(uurLogo, { rotation: p * 60, svgOrigin: '250 250' }); }
  };
  addEventListener('scroll', () => { if (!gepland) { gepland = true; requestAnimationFrame(voortgang); } }, { passive: true });
  voortgang();

  // ── Headings word by word ──
  $$('[data-woorden]').forEach((h) => {
    const tekst = h.textContent.trim();
    h.setAttribute('aria-label', tekst);
    h.innerHTML = tekst.split(/\s+/).map((w) => `<span class="woord" aria-hidden="true"><span>${esc(w)}</span></span>`).join(' ');
  });

  // ── Reveal (and the rules under "Rustig ontworpen" draw their line) ──
  const rv = $$('.rv, .regel');
  if (reduce || !('IntersectionObserver' in window)) rv.forEach((e) => e.classList.add('is-in'));
  else {
    const io = new IntersectionObserver((items) => items.forEach((it) => {
      if (it.isIntersecting) { it.target.classList.add('is-in'); io.unobserve(it.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    rv.forEach((e) => io.observe(e));
  }

  // ── GSAP layer ──
  if (beweeg) {
    const heroKop = $('.hero-kop');
    if (heroKop) {
      G.timeline({ defaults: { ease: 'power3.out' } })
        .from($$('.woord > span', heroKop), { yPercent: 110, duration: .9, stagger: .06 }, .1)
        .from(['.hero-boven', '.hero-lead', '.hero-knoppen'], { y: 20, autoAlpha: 0, duration: .8, stagger: .08 }, .35)
        .from('.hero-beeld .kamer', { y: 48, autoAlpha: 0, duration: 1.1 }, .25)
        .from('.hero-beeld .k-lijst-plek', { y: -30, autoAlpha: 0, duration: 1, ease: 'back.out(1.6)' }, .7)
        .from('.hero-beeld .k-voor > *', { y: 40, duration: 1, stagger: .1 }, .5)
        .from('.hero-boog-blauw', { yPercent: 8, duration: 1.4, ease: 'power2.out' }, .2)
        .from('.hero-boog-geel', { yPercent: 6, duration: 1.6, ease: 'power2.out' }, .3);

      // Parallax: the back wall drifts down, the chair and plant come forward
      const heroST = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
      $$('.hero-beeld [data-diepte]').forEach((laag) => {
        const d = Number(laag.dataset.diepte);
        if (d) G.to(laag, { yPercent: d * -120, ease: 'none', scrollTrigger: heroST });
      });
      G.to('.hero-tekst', { y: -60, ease: 'none', scrollTrigger: heroST });
      G.to('.hero-boog-blauw', { yPercent: -6, ease: 'none', scrollTrigger: heroST });
      G.to('.hero-boog-geel', { yPercent: -4, ease: 'none', scrollTrigger: heroST });
    }

    $$('[data-woorden]').forEach((h) => {
      if (h === heroKop) return;
      G.from($$('.woord > span', h), { yPercent: 110, duration: .8, stagger: .05, ease: 'power3.out', scrollTrigger: { trigger: h, start: 'top 88%', once: true } });
    });

    // Cards come in one after the other
    if ($('.kaart')) {
      G.set('.kaart', { y: 48, autoAlpha: 0 });
      ST.batch('.kaart', { start: 'top 90%', once: true, onEnter: (b) => G.to(b, { y: 0, autoAlpha: 1, duration: .8, stagger: .1, ease: 'power3.out' }) });
    }
    // The phone rises past the disc behind it
    if ($('.familie')) {
      G.fromTo('.familie .telefoon', { y: 80 }, { y: -60, ease: 'none', scrollTrigger: { trigger: '.familie', start: 'top bottom', end: 'bottom top', scrub: true } });
      G.fromTo('.telefoon-schijf', { scale: .7 }, { scale: 1.08, ease: 'none', scrollTrigger: { trigger: '.familie', start: 'top bottom', end: 'center center', scrub: true } });
      G.from('.tel-tegel', { scale: .6, autoAlpha: 0, duration: .6, stagger: .08, ease: 'back.out(1.8)', scrollTrigger: { trigger: '.familie .telefoon', start: 'top 75%', once: true } });
    }
    if ($('.verhaal')) G.fromTo('.verhaal-beeld', { y: 50, rotation: -4 }, { y: -50, rotation: 2, ease: 'none', scrollTrigger: { trigger: '.verhaal', start: 'top bottom', end: 'bottom top', scrub: true } });
    if ($('.contact')) {
      G.fromTo('.contact-boog-blauw', { yPercent: 12 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom bottom', scrub: true } });
      G.fromTo('.contact-boog-geel', { yPercent: 8 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom bottom', scrub: true } });
    }

    // ── Zo werkt het: one scrubbed timeline, pinned; the steps follow the scroll ──
    if (proces && procesEl && window.innerHeight >= 560) {
      proces.classList.add('proces-live');
      const plek = $('.k-lijst-plek', proces), snoer = $('.k-snoer path', proces);
      const uit = $('.l-uit', procesEl), welkom = $('.l-welkom', procesEl), vol = $('.l-vol', procesEl);
      const tel = $('.p-telefoon', proces), scan = $('.ps-scan', proces), bericht = $('.ps-bericht', proces);
      const getypt = $('.ps-getypt', proces), typ = { n: 0 };
      const lengte = snoer.getTotalLength();
      G.set(snoer, { strokeDasharray: lengte, strokeDashoffset: lengte });
      G.set(plek, { yPercent: -60, autoAlpha: 0 });
      G.set(uit, { autoAlpha: 1 }); G.set([welkom, vol], { autoAlpha: 0 });
      G.set(tel, { yPercent: 120, autoAlpha: 0 });
      G.set(bericht, { autoAlpha: 0 }); G.set($$('.ps-gelukt, .ps-verstuurd', proces), { autoAlpha: 0 });

      const BEGIN = [2.2, 4.6, 7.0];  // where steps two, three and four begin (timeline seconds)
      const tl = G.timeline({ defaults: { ease: 'power2.inOut' } });
      tl.addLabel('p-start', 0)
        // Neerzetten: the frame comes down onto the sideboard, the cord draws, the screen wakes
        .to(plek, { yPercent: 0, autoAlpha: 1, duration: 1, ease: 'back.out(1.3)' }, .1)
        .to(snoer, { strokeDashoffset: 0, duration: .7 }, .9)
        .to(uit, { autoAlpha: 0, duration: .4 }, 1.5)
        .to(welkom, { autoAlpha: 1, duration: .4 }, 1.5)
        .addLabel('p0', 2.1)
        // Wifi: the wifi sign pulses, then the code appears
        .fromTo('.proces .lw-wifi', { scale: 1 }, { scale: 1.18, duration: .5, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 2.4)
        .to('.proces .lw-kop-a', { autoAlpha: 0, duration: .3 }, 3.7)
        .to('.proces .lw-kop-b', { autoAlpha: 1, duration: .3 }, 3.85)
        .to('.proces .lw-wifi', { autoAlpha: 0, scale: .6, duration: .3 }, 4.4)
        .fromTo('.proces .lw-qrblok', { autoAlpha: 0, scale: .8 }, { autoAlpha: 1, scale: 1, duration: .45, ease: 'back.out(1.6)' }, 4.5)
        .addLabel('p1', 5.0)
        // Scannen: the phone comes in, the scan line sweeps, linked
        .to(tel, { yPercent: 0, autoAlpha: 1, duration: .9, ease: 'power3.out' }, 5.0)
        .fromTo('.proces .ps-lijn', { top: '20%' }, { top: '74%', duration: .4, yoyo: true, repeat: 2, ease: 'sine.inOut' }, 5.8)
        .to('.proces .ps-gelukt', { autoAlpha: 1, duration: .3 }, 6.8)
        .addLabel('p2', 7.0)
        // Bericht: type, send, and it is there in the living room
        .to(scan, { autoAlpha: 0, duration: .3 }, 7.2)
        .to(bericht, { autoAlpha: 1, duration: .3 }, 7.3)
        .to(typ, { n: BERICHT.length, duration: 1.6, ease: 'none', onUpdate: () => { getypt.textContent = BERICHT.slice(0, Math.round(typ.n)); } }, 7.6)
        .to('.proces .ps-knop', { scale: .92, duration: .15, yoyo: true, repeat: 1 }, 9.3)
        .to('.proces .ps-verstuurd', { autoAlpha: 1, duration: .3 }, 9.6)
        .to(welkom, { autoAlpha: 0, duration: .3 }, 9.7)
        .fromTo(vol, { autoAlpha: 0, scale: .9 }, { autoAlpha: 1, scale: 1, duration: .6, ease: 'back.out(1.5)' }, 9.8)
        .fromTo('.proces .lv-tekst', { y: 20 }, { y: 0, duration: .6, ease: 'power3.out' }, 9.9)
        .addLabel('p3', 10.7);

      const naarStatus = () => {
        const t = tl.time();
        zetStap(t < BEGIN[0] ? 0 : t < BEGIN[1] ? 1 : t < BEGIN[2] ? 2 : 3, true);
        zetWelkom(t < 3.7 ? 'nu' : 'klaar', t < 3.7 ? '' : t < 6.8 ? 'nu' : 'klaar', t < 6.8 ? '' : 'nu');
        G.set('.rail-vulling', { scaleX: tl.progress() });
      };
      tl.eventCallback('onUpdate', naarStatus);
      zetStap(0, false); naarStatus();

      const st = ST.create({
        trigger: proces, pin: '.proces-pin', start: 'top top', end: () => `+=${Math.round(innerHeight * 3.2)}`,
        scrub: .6, animation: tl, anticipatePin: 1, invalidateOnRefresh: true,
        snap: /[?&]nosnap/.test(location.search) ? false : { snapTo: 'labelsDirectional', duration: { min: .2, max: .6 }, delay: .15, ease: 'power1.inOut' },
      });
      railKnoppen.forEach((k, i) => k.addEventListener('click', () => {
        window.scrollTo({ top: st.labelToScroll(`p${i}`) + 2, behavior: 'smooth' });
      }));
    } else eindstand();
  }

  // ── FAQ: animated open and close ──
  $$('.faq-item').forEach((d) => {
    const s = $('summary', d), a = $('.faq-antw', d);
    s.addEventListener('click', (e) => {
      if (!G || reduce) return;
      e.preventDefault();
      if (d.open) G.to(a, { height: 0, duration: .35, ease: 'power2.inOut', onComplete: () => { d.open = false; G.set(a, { clearProps: 'height' }); } });
      else { d.open = true; G.fromTo(a, { height: 0 }, { height: a.scrollHeight, duration: .4, ease: 'power2.out', onComplete: () => G.set(a, { clearProps: 'height' }) }); }
    });
  });

  const jaar = $('#jaar'); if (jaar) jaar.textContent = new Date().getFullYear();
})();
