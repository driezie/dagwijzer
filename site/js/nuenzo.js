/* NuenZo website: a line under the header once you scroll, sections that appear while scrolling, and the screen in
   the hero that runs on the visitor's own clock (same day, time, week and moments as the real screen).
   Everything is readable without this file. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Header: a hairline once the page has scrolled
  const balk = document.querySelector('.balk');
  if (balk) {
    const zet = () => balk.classList.toggle('gescrold', window.scrollY > 4);
    zet();
    window.addEventListener('scroll', zet, { passive: true });
  }

  // Appear while scrolling
  const delen = document.querySelectorAll('.verschijn');
  if (reduce || !('IntersectionObserver' in window)) delen.forEach((el) => el.classList.add('in'));
  else {
    const io = new IntersectionObserver((items) => items.forEach((i) => {
      if (i.isIntersecting) { i.target.classList.add('in'); io.unobserve(i.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    delen.forEach((el) => io.observe(el));
  }

  // ── The screen ──
  const scherm = $('scherm');
  if (!scherm) return;
  if (!reduce) scherm.classList.add('beweegt');

  // An example day, like the default rhythm of the real screen
  const DAG = [
    { t: '08:30', duur: 45, naam: 'Ontbijt', ill: 'koffie' },
    { t: '10:00', duur: 60, naam: 'Koffie met Anneke', ill: 'koffie' },
    { t: '11:00', duur: 45, naam: 'Wandelen', ill: 'wandelen' },
    { t: '12:30', duur: 60, naam: 'Lunch', ill: 'lunch' },
    { t: '15:00', duur: 120, naam: 'Verjaardag Sam', ill: 'verjaardag' },
    { t: '17:30', duur: 60, naam: 'Avondeten', ill: 'avondeten' },
    { t: '22:00', duur: 60, naam: 'Bedtijd', ill: 'bedtijd' },
  ];
  const DAGEN = ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'];
  const KORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const twee = (n) => String(n).padStart(2, '0');
  const min = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

  // Hour marks on the clock face
  const NS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('class', 'uur');
    l.setAttribute('x1', 100 + Math.sin(a) * 78); l.setAttribute('y1', 100 - Math.cos(a) * 78);
    l.setAttribute('x2', 100 + Math.sin(a) * 86); l.setAttribute('y2', 100 - Math.cos(a) * 86);
    $('uren').appendChild(l);
  }

  function weeknummer(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dag = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dag);
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }

  let vorige = '';
  function teken() {
    const d = new Date();
    const u = d.getHours(), m = d.getMinutes();
    $('uurwijzer').setAttribute('transform', `rotate(${(u % 12) * 30 + m * 0.5} 100 100)`);
    $('minwijzer').setAttribute('transform', `rotate(${m * 6} 100 100)`);
    $('sTijd').textContent = `${twee(u)}:${twee(m)}`;

    const sleutel = `${d.toDateString()} ${u}:${m}`;
    if (sleutel === vorige) return;
    vorige = sleutel;
    $('sDag').textContent = DAGEN[d.getDay()];
    $('sDatum').textContent = `${d.getDate()} ${MAANDEN[d.getMonth()]}`;

    // The week strip, Monday to Sunday, today in white
    const maandag = new Date(d); maandag.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    let html = `<div class="s-weeknr">Week ${weeknummer(d)}</div>`;
    for (let i = 0; i < 7; i++) {
      const x = new Date(maandag); x.setDate(maandag.getDate() + i);
      const k = x.toDateString() === d.toDateString() ? ' vandaag' : x < d ? ' voorbij' : '';
      html += `<div class="s-dagknop${k}"><b>${KORT[x.getDay()]}</b><small>${x.getDate()}</small></div>`;
    }
    $('sDagen').innerHTML = html;

    // The moments: what is on now (or next) in white at the top, one finished one above it, the rest below
    const nu = u * 60 + m;
    let i = DAG.findIndex((x) => nu < min(x.t) + x.duur);
    if (i < 0) i = DAG.length - 1;
    const bezig = nu >= min(DAG[i].t) && nu < min(DAG[i].t) + DAG[i].duur;
    const start = Math.max(0, Math.min(i - 1, DAG.length - 4));
    $('sRijen').innerHTML = DAG.slice(start, start + 4).map((x, j) => {
      const n = start + j;
      const k = n === i ? ' nu' : n < i ? ' klaar' : '';
      const hint = n === i ? `<span class="hint">${bezig ? 'Nu bezig' : n === DAG.length - 1 && nu >= min(x.t) ? 'Welterusten' : 'Straks'}</span>` : '';
      return `<div class="s-rij${k}"><span class="t">${x.t}</span><img src="/img/ill/${x.ill}.png" alt=""><span class="titel">${x.naam}${hint}</span></div>`;
    }).join('');
  }
  teken();
  setInterval(teken, 10000);
})();
