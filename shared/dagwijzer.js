// Dagwijzer — gedeelde logica voor tijd, dagdeel en dagritme.

// ── Instellingen ─────────────────────────────────────────────────────
// Familie beheert het dagritme en het bericht in een Google Sheet (zie FAMILIE.md).
// Plak hier de twee CSV-links van "Publiceren op internet". Leeg = het voorbeeldritme hieronder.
const INSTELLINGEN = {
  ritmeCsv: '',
  berichtCsv: '',
  verversMinuten: 5,
  // Lettertype van Google Fonts (Medium 500 en Bold 700). Vergelijk ze op lettertypes.html
  lettertype: 'Figtree',
  // Standaardontwerp van Dagritme: zacht, papier, donker, natuur, contrast of lucht.
  // Een ander thema kies je op de tablet (knop Kleuren) of op de beheerpagina; de tablet onthoudt de keuze.
  thema: 'lucht',
  // Weer via Open-Meteo (gratis, geen account). Vul oma's woonplaats in; null = geen weer.
  // Coördinaten vind je door de plaats op te zoeken op https://open-meteo.com
  weer: { plaats: 'De Bilt', lat: 52.10, lon: 5.18 },
  // Dagwijzer-hub (beheer op afstand + Google Agenda). In de kiosk-app komt dit uit de app zelf.
  hub: { url: '', token: '' },
};

// Lettertype laden; ?font=Inter in de URL overschrijft de instelling (om te vergelijken)
(() => {
  const naam = new URLSearchParams(location.search).get('font') || INSTELLINGEN.lettertype;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  // Figtree staat lokaal in shared/fonts (werkt ook zonder internet); andere lettertypes komen van Google Fonts
  link.href = naam === 'Figtree'
    ? 'shared/fonts/figtree.css'
    : `https://fonts.googleapis.com/css2?family=${encodeURIComponent(naam).replace(/%20/g, '+')}:wght@500;700&display=block`;
  document.head.appendChild(link);
  document.documentElement.style.setProperty('--font', `'${naam}', system-ui, sans-serif`);
})();

// Thema laden: shared/themas/<naam>.css. Volgorde: ?thema=papier in de URL, dan de keuze van de beheerpagina,
// dan INSTELLINGEN.thema. "zacht" heeft geen extra bestand nodig. Vergelijk ze op themas.html
const THEMAS = ['zacht', 'papier', 'lucht', 'natuur', 'donker', 'contrast'];
(() => {
  // A page with its own design (wit.html on the photo frame) sets window.DW_GEEN_THEMA before this script
  if (window.DW_GEEN_THEMA) { document.documentElement.dataset.thema = 'eigen'; return; }
  let gekozen = null;
  try { gekozen = localStorage.getItem('dagwijzer-thema'); } catch (e) { /* geen opslag */ }
  if (THEMAS.indexOf(gekozen) < 0) gekozen = null;
  const naam = new URLSearchParams(location.search).get('thema') || gekozen || INSTELLINGEN.thema;
  document.documentElement.dataset.thema = naam || 'zacht';
  if (!naam || naam === 'zacht' || !/^[a-z-]+$/.test(naam)) return;
  const href = `shared/themas/${naam}.css`;
  // Tijdens het laden van de pagina synchroon invoegen: het thema staat er dan vóór de eerste weergave (geen flits)
  if (document.readyState === 'loading') document.write(`<link rel="stylesheet" href="${href}">`);
  else document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${href}">`);
  document.documentElement.dataset.thema = naam;
})();

// Switch theme while the page is open (chosen on the tablet itself): the new stylesheet loads first,
// then the old one goes, so the screen never shows a moment without a theme.
function zetThema(naam) {
  if (THEMAS.indexOf(naam) < 0) return;
  try { localStorage.setItem('dagwijzer-thema', naam); } catch (e) { /* geen opslag */ }
  if (document.documentElement.dataset.thema === naam) return;
  const oud = Array.from(document.querySelectorAll('link[href*="shared/themas/"]'));
  const klaar = () => { oud.forEach((l) => l.remove()); document.documentElement.dataset.thema = naam; };
  if (naam === 'zacht') { klaar(); return; }
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = `shared/themas/${naam}.css`;
  l.onload = klaar; l.onerror = klaar;
  document.head.appendChild(l);
}

const DW = (() => {
  const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
    'augustus', 'september', 'oktober', 'november', 'december'];
  const UREN = ['twaalf', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf'];

  // ── Dagritme (voorbeeld, gebruikt als er geen Google Sheet is) ─────
  // dagen: leeg = elke dag, anders lijst met 0=zo … 6=za
  // datum: 'jjjj-mm-dd' voor een losse afspraak op één dag
  // Vast dagritme (afspraken komen uit Google Agenda)
  let RITME = [
    { tijd: '17:00', duur: 45, titel: 'Avondeten', icoon: '🍲', hint: 'Een boterham of soep', melding: true, zin: 'Heb je trek?' },
    { tijd: '22:00', duur: 30, titel: 'Bedtijd', icoon: '🛏️', hint: 'Fijn om te gaan slapen als je moe bent' },
  ];

  // Dagdelen (instelbaar). De nacht loopt van bedtijd tot opstaan.
  const DAGDELEN = { ochtend: 7, middag: 12, avond: 18, nacht: 22 };
  const STANDAARD = { ritme: RITME, dagdelen: Object.assign({}, DAGDELEN) };

  let BERICHT = { van: 'Sanne', tekst: 'Hoi oma! Ik kom dinsdag om 3 uur. Dikke kus ❤️', id: 'voorbeeld' };

  // ── Demo-tijd (alleen met ?demo in de URL) ─────────────────────────
  const params = new URLSearchParams(location.search);

  // ── Familie op afstand: Google Sheet, gepubliceerd als CSV ─────────
  // ?ritme=… en ?bericht=… in de URL overschrijven de instellingen (handig om te testen)
  const BRON = {
    ritme: params.get('ritme') || INSTELLINGEN.ritmeCsv,
    bericht: params.get('bericht') || INSTELLINGEN.berichtCsv,
  };
  const CACHE = 'dagwijzer-sheet';
  let laatsteSucces = 0;

  // Object.fromEntries bestaat pas vanaf Chrome 73; de tablet heeft Chrome 71
  const naarObject = (paren) => paren.reduce((o, [k, v]) => { o[k] = v; return o; }, {});

  function leesCsv(tekst) {
    const rijen = [];
    let rij = [], veld = '', inQuotes = false;
    for (let i = 0; i < tekst.length; i++) {
      const c = tekst[i];
      if (inQuotes) {
        if (c === '"' && tekst[i + 1] === '"') { veld += '"'; i++; }
        else if (c === '"') inQuotes = false;
        else veld += c;
      } else if (c === '"') inQuotes = true;
      else if (c === ',') { rij.push(veld); veld = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && tekst[i + 1] === '\n') i++;
        rij.push(veld); rijen.push(rij); rij = []; veld = '';
      } else veld += c;
    }
    if (veld || rij.length) { rij.push(veld); rijen.push(rij); }
    const kop = (rijen.shift() || []).map((k) => k.trim().toLowerCase());
    return rijen
      .filter((r) => r.some((v) => v.trim()))
      .map((r) => naarObject(kop.map((k, i) => [k, (r[i] || '').trim()])));
  }

  const twee = (n) => String(n).padStart(2, '0');
  const dagSleutel = (d) => `${d.getFullYear()}-${twee(d.getMonth() + 1)}-${twee(d.getDate())}`;

  // "8:00", "08.00", "8:00:00" → "08:00"
  function leesTijd(s) {
    const m = s.match(/^(\d{1,2})[:.](\d{2})/);
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    return `${twee(m[1])}:${m[2]}`;
  }

  // "3-12-2026", "3/12/2026", "2026-12-03" → "2026-12-03"
  function leesDatum(s) {
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${twee(m[2])}-${twee(m[3])}`;
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (m) return `${m[3]}-${twee(m[2])}-${twee(m[1])}`;
    return null;
  }

  // "ma, wo, vr" / "dinsdag zaterdag" / leeg = elke dag
  const DAGCODE = { zo: 0, ma: 1, di: 2, wo: 3, do: 4, vr: 5, za: 6 };
  function leesDagen(s) {
    const t = s.toLowerCase();
    if (!t || t.includes('elke')) return undefined;
    const dagen = t.split(/[\s,;/]+/).map((w) => DAGCODE[w.slice(0, 2)]).filter((n) => n !== undefined);
    return dagen.length ? dagen : undefined;
  }

  // Android 7 (de tablet) kent emoji van na 2016 niet en toont dan een leeg vakje.
  // Bekende nieuwere emoji worden vervangen door een oudere die er wel op staat.
  const OUDE_EMOJI = {
    '🩺': '🏥', '🦷': '🏥', '🧑‍⚕️': '👩‍⚕️', '🫖': '🍵', '🥣': '🍲', '🧁': '🎂', '🥳': '🎉', '🧺': '🛒',
    '🧘': '🛋️', '🧶': '🧵', '🪴': '🌱', '🦮': '🐕', '🧓': '👵', '🧑': '👤', '🛝': '🎈', '🫶': '💛',
    '💇‍♀️': '💇', '💇‍♂️': '💇', '🧑‍🍳': '🍳', '🩹': '💊', '🧹': '🏠', '🧼': '🚿',
  };
  const oudEmoji = (e) => OUDE_EMOJI[e] || OUDE_EMOJI[String(e).replace(/️/g, '')] || e;

  // Tekst uit de sheet komt in HTML terecht: tekens als < en & onschadelijk maken
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ── Shape checks for everything that comes from outside (hub, calendar, sheet, and the copies kept on the device) ──
  // The pages put titel, icoon, hint and zin into HTML (escaped above, so they never hold < > " or '), and tijd, datum
  // and id into text and attributes. Whatever does not have the expected shape is dropped, so no text from the hub can
  // ever become markup or script on the screen (which has the Kiosk bridge).
  const isDatum = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const isTijd = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  // A time from the hub: the whole value must be a time (8:00, 08.00 or 08:00:00), not just its start
  const hubTijd = (v) => (typeof v === 'string' && /^\d{1,2}[:.]\d{2}(:\d{2})?$/.test(v) ? leesTijd(v) : null);
  const duurVan = (v, standaard) => { const n = Math.round(Number(v)); return n > 0 && n <= 1440 ? n : standaard; };
  const dagenVan = (d) => {
    const lijst = Array.isArray(d) ? d.filter((n) => typeof n === 'number' && n % 1 === 0 && n >= 0 && n <= 6) : [];
    return lijst.length ? lijst : undefined;
  };
  const ONVEILIG = /[<>"']/;  // never in an escaped field
  const veiligVeld = (s) => s == null || (typeof s === 'string' && !ONVEILIG.test(s));
  // A moment as the pages get it (after leesRitme, zetHubRitme or agendaNaarRitme): used for what comes back from storage
  function veiligItem(i) {
    return !!i && typeof i === 'object' && isTijd(i.tijd) && (i.datum == null || isDatum(i.datum))
      && typeof i.titel === 'string' && veiligVeld(i.titel) && veiligVeld(i.icoon) && veiligVeld(i.hint) && veiligVeld(i.zin)
      && typeof i.duur === 'number' && isFinite(i.duur) && (i.dagen == null || dagenVan(i.dagen) !== undefined)
      && (i.id == null || (typeof i.id === 'string' && i.id.length <= 200));
  }
  // A message is always shown as text (textContent), never as HTML; this only keeps its shape and length in check
  const tekstVeld = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, max);

  function leesRitme(rijen) {
    return rijen.map((r) => {
      r = naarObject(Object.entries(r).map(([k, v]) => [k, esc(v)]));
      const tijd = leesTijd(r.tijd || '');
      if (!tijd || !r.titel) return null;
      const datum = r.datum ? leesDatum(r.datum) : undefined;
      if (r.datum && !datum) return null; // onleesbare datum: liever weglaten dan op de verkeerde dag tonen
      return {
        tijd, titel: r.titel, datum,
        duur: parseInt(r.duur, 10) > 0 ? parseInt(r.duur, 10) : 30,
        icoon: oudEmoji(r.icoon || '📌'),
        hint: r.hint || '',
        dagen: leesDagen(r.dagen || ''),
        melding: /^(ja|j|x|1|waar|true)$/i.test(r.melding || ''),
        zin: r.zin || '',
      };
    }).filter(Boolean);
  }

  // De onderste geldige regel telt; een bericht met een verlopen "tot"-datum verdwijnt vanzelf
  function leesBericht(rijen) {
    const vandaagSleutel = dagSleutel(logisch(nu()));
    const geldig = rijen.filter((r) => r.van && r.tekst && (!r.tot || (leesDatum(r.tot) || '9999') >= vandaagSleutel));
    const r = geldig[geldig.length - 1];
    return r ? { van: r.van, tekst: r.tekst, id: 'sheet:' + r.van + '|' + r.tekst } : null;
  }

  async function haal(url) {
    const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  }

  function laadCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE));
      if (!c) return;
      const ritme = Array.isArray(c.ritme) ? c.ritme.filter(veiligItem) : [];
      if (BRON.ritme && ritme.length) RITME = ritme;
      if (BRON.bericht && 'bericht' in c) BERICHT = c.bericht && typeof c.bericht === 'object'
        ? { van: tekstVeld(c.bericht.van, 2000), tekst: tekstVeld(c.bericht.tekst, 5000), id: tekstVeld(c.bericht.id, 8000) } : null;
      laatsteSucces = c.tijd || 0;
    } catch { /* geen of kapotte cache: voorbeeldritme blijft staan */ }
  }

  async function laad() {
    try {
      if (BRON.ritme) {
        const nieuw = leesRitme(leesCsv(await haal(BRON.ritme)));
        if (nieuw.length) RITME = nieuw; // lege sheet = vergissing; houd het oude ritme
      }
      if (BRON.bericht) BERICHT = leesBericht(leesCsv(await haal(BRON.bericht)));
      laatsteSucces = Date.now();
      localStorage.setItem(CACHE, JSON.stringify({ ritme: RITME, bericht: BERICHT, tijd: laatsteSucces }));
    } catch (e) {
      // Oma ziet nooit een foutmelding; de laatst bekende versie blijft staan
      console.warn('Dagwijzer: Google Sheet niet bereikbaar, laatste versie blijft staan.', e);
    }
  }

  // ── Weer ───────────────────────────────────────────────────────────
  // ?weer=regen (zon, halfbewolkt, bewolkt, mist, regen, sneeuw, onweer) toont een vast weertype om te bekijken
  const WEERLABEL = { zon: 'zonnig', halfbewolkt: 'licht bewolkt', bewolkt: 'bewolkt', mist: 'mistig', regen: 'regen', sneeuw: 'sneeuw', onweer: 'onweer' };
  const WEERCACHE = 'dagwijzer-weer';
  let WEER = null;

  // WMO-weercodes van Open-Meteo → een eenvoudig type en een gewoon woord
  function weerType(c) {
    if (c === 0) return { type: 'zon', label: 'zonnig' };
    if (c <= 2) return { type: 'halfbewolkt', label: 'licht bewolkt' };
    if (c === 3) return { type: 'bewolkt', label: 'bewolkt' };
    if (c === 45 || c === 48) return { type: 'mist', label: 'mistig' };
    if (c >= 51 && c <= 57) return { type: 'regen', label: 'motregen' };
    if (c >= 61 && c <= 67) return { type: 'regen', label: 'regen' };
    if (c >= 71 && c <= 77) return { type: 'sneeuw', label: 'sneeuw' };
    if (c >= 80 && c <= 82) return { type: 'regen', label: 'regenbuien' };
    if (c === 85 || c === 86) return { type: 'sneeuw', label: 'sneeuwbuien' };
    if (c >= 95) return { type: 'onweer', label: 'onweer' };
    return { type: 'bewolkt', label: 'bewolkt' };
  }

  async function laadWeer() {
    const vast = params.get('weer');
    if (vast && WEERLABEL[vast]) { WEER = { type: vast, label: WEERLABEL[vast], temp: 8 }; return; }
    const w = INSTELLINGEN.weer;
    if (!w) return;
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&current=temperature_2m,weather_code&timezone=auto`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      WEER = { ...weerType(j.current.weather_code), temp: Math.round(j.current.temperature_2m), tijd: Date.now() };
      localStorage.setItem(WEERCACHE, JSON.stringify(WEER));
    } catch {
      // Geen internet: het laatst bekende weer, maar niet ouder dan 6 uur. Anders gewoon geen weer.
      try {
        const c = JSON.parse(localStorage.getItem(WEERCACHE));
        WEER = c && Date.now() - c.tijd < 6 * 3600000 ? c : null;
      } catch { WEER = null; }
    }
  }

  // Klein stipje linksonder voor de familie als de sheet al een uur niet gelukt is
  function stip() {
    if (!BRON.ritme && !BRON.bericht) return;
    let el = document.querySelector('.dw-stip');
    if (!el) { el = document.createElement('div'); el.className = 'dw-stip'; document.body.appendChild(el); }
    el.hidden = Date.now() - laatsteSucces < 60 * 60000;
  }
  const isDemo = params.has('demo');
  let override = null;
  if (params.get('tijd')) {
    const [h, m] = params.get('tijd').split(':').map(Number);
    override = h * 60 + (m || 0);
  }

  function nu() {
    // Test vanaf de beheerpagina: een paar minuten doen alsof het een andere tijd is
    try {
      const t = JSON.parse(localStorage.getItem('dagwijzer-testtijd'));
      if (t && Date.now() < t.tot) return new Date(Date.now() + t.verschil);
    } catch (e) { /* geen test */ }
    const d = new Date();
    if (override != null) d.setHours(Math.floor(override / 60), override % 60, 0, 0);
    return d;
  }

  const min = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const minVan = (d) => d.getHours() * 60 + d.getMinutes();

  function dagdeel(d) {
    const h = d.getHours();
    if (h < DAGDELEN.ochtend || h >= DAGDELEN.nacht) return { key: 'nacht', naam: 'nacht', bijwoord: '’s nachts' };
    if (h < DAGDELEN.middag) return { key: 'ochtend', naam: 'ochtend', bijwoord: '’s ochtends' };
    if (h < DAGDELEN.avond) return { key: 'middag', naam: 'middag', bijwoord: '’s middags' };
    return { key: 'avond', naam: 'avond', bijwoord: '’s avonds' };
  }

  function uurWoord(h) { return UREN[((h % 12) + 12) % 12]; }

  // "kwart over drie", "tien voor half vier", "zes uur"
  function tijdInWoorden(d, mins = minVan(d)) {
    let h = Math.floor(mins / 60);
    let m = Math.round((mins % 60) / 5) * 5;
    if (m === 60) { m = 0; h += 1; }
    const u = uurWoord(h), v = uurWoord(h + 1);
    return {
      0: `${u} uur`, 5: `vijf over ${u}`, 10: `tien over ${u}`, 15: `kwart over ${u}`,
      20: `tien voor half ${v}`, 25: `vijf voor half ${v}`, 30: `half ${v}`,
      35: `vijf over half ${v}`, 40: `tien over half ${v}`, 45: `kwart voor ${v}`,
      50: `tien voor ${v}`, 55: `vijf voor ${v}`,
    }[m];
  }

  const digitaal = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  // Na middernacht is het nog "dinsdagnacht": de dag wisselt pas als het ochtend wordt
  // The day runs from midnight to midnight, like the calendar: after 0:00 Vandaag shows the new day's moments
  // (the part of the day still says "nacht" until the morning). The name is kept so older callers keep working.
  const logisch = (d) => new Date(d);
  const dagNaam = (d) => DAGEN[new Date(d).getDay()];
  const datum = (d) => { const x = new Date(d); return `${x.getDate()} ${MAANDEN[x.getMonth()]} ${x.getFullYear()}`; };
  const volledigeDatum = (d) => `${dagNaam(d)} ${datum(d)}`;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function vandaag(d) {
    return RITME.concat(AGENDA)
      .filter((i) => (i.datum ? i.datum === dagSleutel(d) : !i.dagen || i.dagen.includes(d.getDay())))
      // Hele-dag-afspraken (bv. een verjaardag) bovenaan
      .map((i) => ({ ...i, start: i.heleDag ? -1 : min(i.tijd), eind: i.heleDag ? -1 : min(i.tijd) + i.duur }))
      .sort((a, b) => a.start - b.start);
  }

  function status(d) {
    const t = minVan(d);
    const nacht = dagdeel(d).key === 'nacht';
    const items = vandaag(logisch(d)).map((i) => ({
      ...i,
      fase: i.heleDag ? 'heledag' : t >= i.eind ? 'klaar' : t >= i.start ? 'nu' : 'straks',  // after midnight it is a new day: all still to come
    }));
    return {
      items,
      nacht,
      huidig: items.find((i) => i.fase === 'nu') || null,
      // 's Nachts nooit een volgende activiteit tonen: dat lees je als "opstaan"
      volgend: nacht ? null : items.find((i) => i.fase === 'straks') || null,
      minuten: t,
    };
  }

  // "over 20 minuten", "over ongeveer 2 uur"
  function hoeLang(vanMin, totMin) {
    const diff = totMin - vanMin;
    if (diff <= 1) return 'nu meteen';
    if (diff >= 180) return 'later';
    if (diff < 60) return `over ${Math.round(diff / 5) * 5 || diff} minuten`;
    const u = Math.round(diff / 30) / 2;
    if (u === 1) return 'over een uur';
    return `over ${String(u).replace('.5', ' en een half')} uur`;
  }

  // ── Dagwijzer-hub: Google Agenda, hartslag en opdrachten van de beheerpagina ──
  // In de kiosk-app bestaat window.Kiosk: een brug naar de app (batterij, helderheid, screenshot, scherm delen).
  const KIOSK = window.Kiosk || null;
  const HUB = (() => {
    try {
      const c = KIOSK && KIOSK.config ? JSON.parse(KIOSK.config()) : null;
      if (c && c.hubUrl) return { url: c.hubUrl.replace(/\/$/, ''), token: c.token, versie: c.versie || 'app' };
    } catch (e) { /* geen app-instellingen */ }
    const h = INSTELLINGEN.hub;
    return h && h.url ? { url: h.url.replace(/\/$/, ''), token: h.token, versie: 'web' } : null;
  })();
  // Met een hub komt het bericht van de beheerpagina (of de sheet), niet het voorbeeldbericht
  if (HUB && !BRON.bericht) BERICHT = null;

  const AGENDACACHE = 'dagwijzer-agenda-v2'; // v2: oude test-afspraken niet meer gebruiken
  try { localStorage.removeItem('dagwijzer-agenda'); } catch (e) { /* opruimen */ }
  let AGENDA = [];
  try { const c = JSON.parse(localStorage.getItem(AGENDACACHE)); AGENDA = Array.isArray(c) ? c.filter(veiligItem) : []; } catch (e) { AGENDA = []; }

  // Routine from the admin page (comes with the agenda). Kept on the device, so it also starts right without internet.
  const RITMECACHE = 'dagwijzer-ritme-hub';
  function zetHubRitme(r) {
    if (BRON.ritme) return;  // a Google Sheet goes first
    if (r && Array.isArray(r.ritme)) {
      RITME = r.ritme.map((i) => {
        const tijd = i && hubTijd(i.tijd);
        if (!tijd) return null;  // no readable time: leave it out rather than show it at a wrong moment
        return {
          tijd, duur: duurVan(i.duur, 30), titel: esc(i.titel), icoon: esc(i.icoon), hint: esc(i.hint),
          dagen: dagenVan(i.dagen), melding: !!i.melding, zin: '',
        };
      }).filter(Boolean);
    } else RITME = STANDAARD.ritme;
    // Hours only (0 to 24); anything else keeps the hour it had
    const uren = r && r.dagdelen && typeof r.dagdelen === 'object' ? r.dagdelen : STANDAARD.dagdelen;
    Object.keys(DAGDELEN).forEach((k) => {
      const n = uren[k];
      if (typeof n === 'number' && n % 1 === 0 && n >= 0 && n <= 24) DAGDELEN[k] = n;
    });
  }
  if (HUB) { try { zetHubRitme(JSON.parse(localStorage.getItem(RITMECACHE))); } catch (e) { /* none yet */ } }

  // Een afspraak uit Google Agenda wordt een gewone regel in het dagritme.
  // Begint de titel met een emoji ("💇 Kapper"), dan wordt dat het icoontje.
  // Staat #melding in de beschrijving, dan komt er een rustig scherm in beeld als de afspraak begint.
  function agendaNaarRitme(items) {
    return (Array.isArray(items) ? items : []).map((a) => {
      if (!a || typeof a !== 'object') return null;
      // A day (yyyy-mm-dd) and a time (hh:mm) are needed: without them it would show every day or at a wrong moment
      const tijd = a.heleDag ? '00:00' : hubTijd(a.tijd);
      if (!tijd || !isDatum(a.datum)) return null;
      let titel = String(a.titel || ''), icoon = '📅';
      const m = titel.match(/^(\S+)\s+([\s\S]*)$/);
      if (m && !/[A-Za-z0-9\u00C0-\u024F]/.test(m[1])) { icoon = m[1]; titel = m[2]; }
      const beschrijving = String(a.beschrijving || '');
      const omschrijving = beschrijving.replace(/#melding/gi, '').replace(/\n{3,}/g, '\n\n').trim();
      return {
        tijd, duur: a.heleDag ? 0 : duurVan(a.duur, 30),
        titel: esc(titel), icoon: esc(oudEmoji(icoon)), hint: esc(a.locatie || omschrijving.split('\n')[0] || ''),
        // The photo frame shows the place and the whole description under the title, each on its own lines
        details: esc([a.locatie, omschrijving].filter(Boolean).join('\n')),
        id: typeof a.id === 'string' && a.id.length <= 200 ? a.id : null, datum: a.datum, heleDag: !!a.heleDag, afspraak: true, agenda: true,
        melding: /#melding/i.test(beschrijving), zin: '',
      };
    }).filter(Boolean);
  }

  // Every request to the hub has a time limit. A request that hangs (the connection stays open but nothing comes,
  // e.g. while the hub moves to another server) would otherwise stay forever; after six of them the WebView queues
  // everything else for that host. Without AbortController (old WebView) there is no limit.
  // opties.ctrl: pass your own AbortController to be able to stop the request yourself.
  let laatsteHubSucces = Date.now();
  function hubFetch(pad, opties, ms) {
    opties = opties || {};
    const ctrl = opties.ctrl || (window.AbortController ? new AbortController() : null);
    const headers = { Authorization: 'Bearer ' + HUB.token };
    if (opties.body) headers['Content-Type'] = 'application/json';
    // Only the hub's own address: the key never goes to another server, also not when a full URL is passed
    const url = /^[a-z][a-z0-9+.-]*:/i.test(pad) ? pad : HUB.url + pad;
    if (url.indexOf(HUB.url + '/') !== 0) return Promise.reject(new Error('Alleen de eigen hub: ' + url.slice(0, 80)));
    // The timer stays on while the body is read too; aborting a finished request does nothing
    if (ctrl) setTimeout(() => ctrl.abort(), ms || 20000);
    const o = { method: opties.method || 'GET', headers, body: opties.body, signal: ctrl ? ctrl.signal : undefined };
    if (opties.cache) o.cache = opties.cache;  // photos may come from the WebView cache: they never change
    return fetch(url, o).then((r) => { laatsteHubSucces = Date.now(); return r; });
  }

  // Safety net: no hub request has worked for 5 minutes, while there is a hub. The network stack of the WebView may be
  // stuck, so reload the page. At most once per 30 minutes, not at night and not while a message is open on screen.
  const HERLAAD = 'dagwijzer-herladen';
  function vangnet() {
    if (!HUB || Date.now() - laatsteHubSucces < 5 * 60000) return;
    if (dagdeel(nu()).key === 'nacht' || document.querySelector('[role="dialog"]:not([hidden])')) return;
    const vorige = Number(localStorage.getItem(HERLAAD)) || 0;
    if (Date.now() - vorige < 30 * 60000) return;
    localStorage.setItem(HERLAAD, String(Date.now()));
    location.reload();
  }

  async function laadAgenda() {
    if (!HUB) return;
    try {
      const r = await hubFetch('/api/tablet/agenda');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      AGENDA = agendaNaarRitme(j.items || []);
      localStorage.setItem(AGENDACACHE, JSON.stringify(AGENDA));
      if ('ritme' in j) {
        const r = { ritme: j.ritme, dagdelen: j.dagdelen };
        zetHubRitme(r);
        localStorage.setItem(RITMECACHE, JSON.stringify(r));
      }
    } catch (e) { /* geen internet: de laatst bekende agenda blijft staan */ }
  }

  // Bericht van de beheerpagina gaat voor; "weghalen" verbergt elk bericht tot er een nieuw komt
  function hubBericht() {
    try {
      const b = JSON.parse(localStorage.getItem('dagwijzer-bericht-hub'));
      if (!b) return undefined;
      if (b.weg) return null;
      if (b.tot && b.tot < dagSleutel(logisch(nu()))) return undefined;
      // Shown as text only; strings of a sane length, so an odd value can never become markup or flood the screen
      const opties = Array.isArray(b.opties) ? b.opties.slice(0, 4).map((o) => tekstVeld(o, 80)).filter(Boolean) : [];
      return { van: tekstVeld(b.van, 40), tekst: tekstVeld(b.tekst, 1000), id: tekstVeld(b.id, 40), opties };
    } catch (e) { return undefined; }
  }

  let tekenOpnieuw = null;  // the page's draw function, set in start()
  function voerUit(o) {
    const herlaad = () => setTimeout(() => location.reload(), 1500);  // long enough to see the notice first
    if (o.type === 'herladen') herlaad();
    else if (o.type === 'ritme') laadAgenda().then(() => { if (tekenOpnieuw) tekenOpnieuw(); });  // routine changed: fetch it and draw it now
    else if (o.type === 'bericht') localStorage.setItem('dagwijzer-bericht-hub', JSON.stringify(Object.assign({}, o.waarde, { id: String(o.tijd) })));
    else if (o.type === 'bericht-weg') localStorage.setItem('dagwijzer-bericht-hub', JSON.stringify({ weg: true }));
    else if (o.type === 'helderheid' && KIOSK && KIOSK.helderheid) KIOSK.helderheid(Number(o.waarde));
    else if (o.type === 'volume' && KIOSK && KIOSK.volume) KIOSK.volume(Number(o.waarde));
    else if (o.type === 'instellingen' && KIOSK && KIOSK.instellingen) KIOSK.instellingen(String(o.waarde || 'toegankelijkheid'));
    else if (o.type === 'thema' && THEMAS.indexOf(o.waarde) >= 0 && !window.DW_GEEN_THEMA) {  // pages with their own colours handle it themselves (dw-opdracht)
      zetThema(o.waarde);
    }
    else if (o.type === 'geluid') window.dispatchEvent(new CustomEvent('dw-geluid', { detail: o.waarde || {} }));
    else if (o.type === 'testtijd') {
      const w = o.waarde || {};
      if (!w.tijd) { localStorage.removeItem('dagwijzer-testtijd'); return; }
      const [h, mi] = String(w.tijd).split(':').map(Number), doel = new Date();
      doel.setHours(h, mi || 0, 0, 0);
      if (doel < new Date()) doel.setDate(doel.getDate() + 1);  // vooruit in de tijd: dezelfde nacht, niet vannacht om 0:00 al voorbij
      localStorage.setItem('dagwijzer-testtijd', JSON.stringify({ verschil: doel - Date.now(), tot: Date.now() + Math.min(30, w.minuten || 5) * 60000 }));
    }
    else if (o.type === 'screenshot' && KIOSK && KIOSK.screenshot) KIOSK.screenshot();
    else if (o.type === 'scherm-delen' && KIOSK && KIOSK.schermDelen) KIOSK.schermDelen();
    else if (o.type === 'onderhoud' && KIOSK && KIOSK.onderhoud) KIOSK.onderhoud(Number(o.waarde) || 10);
    else if (o.type === 'kiosk-opheffen' && KIOSK && KIOSK.kioskOpheffen) KIOSK.kioskOpheffen();
    else if (o.type === 'update' && KIOSK && KIOSK.zoekUpdate) KIOSK.zoekUpdate();
    else if (o.type === 'fotos') window.dispatchEvent(new CustomEvent('dw-fotos'));
    else if (o.type === 'profiel') window.dispatchEvent(new CustomEvent('dw-profiel'));
  }

  // Geschiedenis: elk bericht dat ooit op de tablet kwam, nieuwste eerst (de laatste 30)
  const GESCHIEDENIS = 'dagwijzer-berichten';
  function berichten() {
    let lijst = [];
    try { lijst = JSON.parse(localStorage.getItem(GESCHIEDENIS)) || []; } catch (e) { lijst = []; }
    const h = hubBericht(), b = h !== undefined ? h : BERICHT;
    if (b && b.id && b.tekst && !lijst.some((x) => x.id === b.id)) {
      const tijd = /^\d{12,}$/.test(b.id) ? Number(b.id) : Date.now();  // hub-berichten: id is het verstuurmoment
      lijst.unshift({ id: b.id, van: b.van, tekst: b.tekst, tijd });
      lijst = lijst.slice(0, 30);
      try { localStorage.setItem(GESCHIEDENIS, JSON.stringify(lijst)); } catch (e) { /* geen opslag */ }
    }
    return lijst;
  }

  // Gelezen berichten (de beheerpagina laat zien wanneer)
  const berichtGelezen = () => { try { return (JSON.parse(localStorage.getItem('dagwijzer-gelezen')) || {}).id; } catch (e) { return null; } };
  function markeerGelezen(id) {
    try { localStorage.setItem('dagwijzer-gelezen', JSON.stringify({ id, tijd: Date.now() })); } catch (e) { /* geen opslag */ }
    hartslag();
  }
  // Oma tikt op een antwoordknop: gaat mee met elke hartslag tot de hub het heeft (dus ook als het internet even weg is)
  function beantwoord(id, tekst) {
    const tijd = Date.now();
    try {
      localStorage.setItem('dagwijzer-antwoord', JSON.stringify({ id, tekst, tijd }));
      localStorage.setItem('dagwijzer-gelezen', JSON.stringify({ id, tijd }));
      const lijst = JSON.parse(localStorage.getItem(GESCHIEDENIS)) || [];
      lijst.forEach((x) => { if (x.id === id) x.antwoord = tekst; });
      localStorage.setItem(GESCHIEDENIS, JSON.stringify(lijst));
    } catch (e) { /* geen opslag */ }
    hartslag();
  }

  // Elke 10 seconden: "ik leef nog", en meteen de opdrachten van de beheerpagina ophalen.
  // Never two at once: a heartbeat that still runs is left alone, and stopped once it takes longer than 20 seconds.
  let hartslagBezig = null;
  async function hartslag(naRun) {
    if (!HUB) return;
    if (hartslagBezig) {
      if (Date.now() - hartslagBezig.begin < 20000) return;
      if (hartslagBezig.ctrl) hartslagBezig.ctrl.abort();
    }
    const deze = { begin: Date.now(), ctrl: window.AbortController ? new AbortController() : null };
    hartslagBezig = deze;
    let nogEens = false;
    const s = status(nu());
    try {
      const r = await hubFetch('/api/tablet/hartslag', {
        ctrl: deze.ctrl,
        method: 'POST',
        body: JSON.stringify({
          versie: HUB.versie, thema: document.documentElement.dataset.thema,
          nu: s.huidig ? s.huidig.titel.replace(/&[a-z#0-9]+;/gi, '') : s.nacht ? 'nacht' : 'vrije tijd',
          pagina: location.pathname.split('/').pop(), agenda: AGENDA.length,
          sheet: BRON.ritme ? laatsteSucces : null,
          berichtGelezen: (() => { try { return JSON.parse(localStorage.getItem('dagwijzer-gelezen')); } catch (e) { return null; } })(),
          antwoord: (() => { try { return JSON.parse(localStorage.getItem('dagwijzer-antwoord')); } catch (e) { return null; } })(),
          berichtOntvangen: (hubBericht() || {}).id || null,  // receipt: this screen has the family's message
          vnc: KIOSK && KIOSK.vncStatus ? KIOSK.vncStatus() : null,
        }),
      });
      if (r.ok) {
        const j = await r.json();
        if ('meekijken' in j) toonMeekijken(j.meekijken);
        (j.opdrachten || []).forEach((o) => { voerUit(o); window.dispatchEvent(new CustomEvent('dw-opdracht', { detail: o })); });
        if ((j.opdrachten || []).length && naRun) naRun();
        // A new message: tell the hub at once that it arrived (berichtOntvangen), not 10 seconds later
        nogEens = (j.opdrachten || []).some((o) => o.type === 'bericht');
      } else console.error(`Hartslag: HTTP ${r.status}`);  // the kiosk app passes console errors on to the hub
    } catch (e) { console.error(`Hartslag mislukt: ${e && e.message ? e.message : e}`); }
    if (hartslagBezig === deze) hartslagBezig = null;
    if (nogEens) hartslag();
  }

  // ── Someone watches this screen live (from the app or the admin page): a calm bar at the top says who ──
  // The hub sends the text ("Jelte kijkt mee") over the stream at every change and with every heartbeat; null takes
  // the bar away. Without word from the hub for a minute it goes too: then nobody can watch either.
  // Taps go through the bar, so it never stands in the way.
  let meekijkBalk = null, meekijkKlok = null;
  function toonMeekijken(tekst) {
    clearTimeout(meekijkKlok);
    if (!tekst) { if (meekijkBalk) meekijkBalk.hidden = true; return; }
    if (!meekijkBalk) {
      const stijl = document.createElement('style');
      // Top left: on the frame (wit.html) that is the light side with the clock, where the eye goes first
      stijl.textContent = '.dw-meekijken { position: fixed; top: 0; left: var(--rand, 4vmin); z-index: 900;' +
        ' display: flex; align-items: center; gap: 1.5vmin; max-width: 60vw; padding: 1.5vmin 3vmin;' +
        ' border: 1px solid rgba(255,255,255,.4); border-top: 0; border-radius: 0 0 2vmin 2vmin;' +
        ' background: var(--zwart, #0E3550); color: #FFFFFF; font: 700 2.75vmin/1.25 var(--font, system-ui, sans-serif);' +
        ' text-wrap: balance; pointer-events: none; }' +
        ' .dw-meekijken[hidden] { display: none; }' +
        ' .dw-meekijken svg { width: 3.5vmin; height: 3.5vmin; flex: none; }';
      document.head.appendChild(stijl);
      meekijkBalk = document.createElement('div');
      meekijkBalk.className = 'dw-meekijken';
      meekijkBalk.setAttribute('role', 'status');
      meekijkBalk.hidden = true;
      // An eye: someone looks along
      meekijkBalk.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><span></span>';
      document.body.appendChild(meekijkBalk);
    }
    meekijkBalk.lastChild.textContent = String(tekst).slice(0, 120);
    if (meekijkBalk.hidden) { meekijkBalk.hidden = false; beweeg(meekijkBalk, [{ opacity: 0 }, { opacity: 1 }], 300); }
    meekijkKlok = setTimeout(() => toonMeekijken(null), 60000);
  }

  // ── Changes from the hub straight away: the live stream (WebSocket /stroom), or the long poll at /api/tablet/wacht ──
  // They only wake this screen. What changed still comes the one way it always did: as commands with the
  // heartbeat (message, photos, routine, profile, ...), and the agenda from /api/tablet/agenda.
  // The intervals in start() stay as a safety net. After an error the pause grows, so a wifi drop never gives a flood of requests.
  const slaap = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function verwerkWijziging(delen, run) {
    const heeft = (d) => delen.indexOf(d) >= 0;
    const taken = [];
    if (heeft('agenda')) taken.push(laadAgenda());
    if (heeft('opdrachten')) taken.push(hartslag(run));
    await Promise.all(taken);
    run();
  }
  // Which version of each part this page has seen, shared by the stream and the long poll.
  // The first answer counts as new for everything: that catches what changed while this page was loading.
  let bekend = null;
  function nieuweDelen(delen) {
    const nieuw = Object.keys(delen || {}).filter((d) => !bekend || (delen[d] || 0) > (bekend[d] || 0));
    bekend = Object.assign({}, bekend, delen);
    return nieuw;
  }
  // ── Live stream (WebSocket /stroom): changes within a second ──
  // While it is open the long poll below rests. When it cannot connect (an older hub, a proxy without WebSockets)
  // the long poll and the intervals carry on. Reconnects after 2 s, growing to 5 minutes; a connection that has
  // not heard the hub's ping (every 25 s) for 70 s counts as dead.
  let stroomOpen = false;
  function stroomLus(run) {
    if (!window.WebSocket) return;
    let pauze = 2000;
    const verbind = () => {
      let ws = null, stil = null, klaar = false;
      const weg = (lang) => {
        if (klaar) return;
        klaar = true; stroomOpen = false; clearTimeout(stil);
        try { ws.close(); } catch (e) { /* already gone */ }
        setTimeout(verbind, lang ? 5 * 60000 : pauze);
        pauze = Math.min(pauze * 2, 5 * 60000);
      };
      const wacht = () => { clearTimeout(stil); stil = setTimeout(() => weg(false), 70000); };
      try { ws = new WebSocket(HUB.url.replace(/^http/, 'ws') + '/stroom'); } catch (e) { weg(false); return; }
      ws.onopen = () => { ws.send(JSON.stringify({ type: 'hallo', sleutel: HUB.token })); wacht(); };
      ws.onmessage = (e) => {
        wacht();
        let j = null;
        try { j = JSON.parse(e.data); } catch (x) { return; }
        if (j && j.type === 'meekijken') { toonMeekijken(j.tekst); return; }
        if (!j || j.type !== 'wijziging') return;
        stroomOpen = true; pauze = 2000;
        const nieuw = nieuweDelen(j.delen);
        if (nieuw.length) verwerkWijziging(nieuw, run);
      };
      ws.onclose = (e) => weg(e.code === 4001);  // 4001: unknown key, try again much later
    };
    verbind();
  }
  async function wachtLus(run) {
    let sinds = 0, pauze = 2000;
    await slaap(3000);  // give the stream a moment first
    for (;;) {
      if (stroomOpen) { await slaap(5000); continue; }
      const begin = Date.now();
      try {
        // Give up on a request that hangs (wifi gone without the connection closing); the hub answers within 25 s
        const r = await hubFetch(`/api/tablet/wacht?sinds=${sinds}`, { cache: 'no-store' }, 35000);
        // An older hub without this route (404), or a wrong key: try again much later, the intervals keep working
        if (r.status === 404 || r.status === 401) { await slaap(5 * 60000); continue; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const nieuw = nieuweDelen(j.delen);
        sinds = Number(j.versie) || 0; pauze = 2000;
        if (nieuw.length) await verwerkWijziging(nieuw, run);
        else if (Date.now() - begin < 1000) await slaap(5000);  // an immediate answer without news (hub busy): wait a bit
      } catch (e) {
        await slaap(pauze);
        pauze = Math.min(pauze * 2, 60000);
      }
    }
  }

  // ── Calm changes: what comes in or goes away fades, the rest slides into place (FLIP) ──
  // Short and soft (300 ms, ease-out), never bouncy: it is for someone with dementia. With prefers-reduced-motion,
  // the light mode for slow hardware ("licht" in the app config) or without the Web Animations API: no motion at all.
  const RUSTIG = (() => {
    try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch (e) { /* old browser */ }
    try { return !!(window.Kiosk && JSON.parse(window.Kiosk.config()).licht); } catch (e) { return false; }
  })();
  if (RUSTIG) document.documentElement.classList.add('dw-rustig');
  const kanBewegen = () => !RUSTIG && !!(document.body && document.body.animate);
  const ZACHT = 'cubic-bezier(.2,.8,.2,1)';
  function beweeg(el, frames, ms, wacht, fill) {
    if (!kanBewegen() || !el.animate) return null;
    try { return el.animate(frames, { duration: ms || 300, delay: wacht || 0, easing: ZACHT, fill: fill || 'backwards' }); } catch (e) { return null; }
  }
  // An element's key: data-k when the page sets it, otherwise its class and text
  const sleutelVan = (n) => (n.getAttribute && n.getAttribute('data-k')) || (n.className + '|' + n.textContent).slice(0, 300);
  function sleutels(lijst) {
    const tel = {};
    return lijst.map((n) => { const k = sleutelVan(n); tel[k] = (tel[k] || 0) + 1; return k + '#' + tel[k]; });
  }
  // Replace the children of doel with nieuw (nodes, or an HTML string). Unchanged children stay as they are,
  // new ones fade in, removed ones fade out where they were, and the rest slides to its new place.
  // Returns true when it animated. Nothing moves when nothing changed.
  function verversLijst(doel, nieuw) {
    if (typeof nieuw === 'string') {
      const t = document.createElement('div'); t.innerHTML = nieuw;
      nieuw = Array.prototype.filter.call(t.childNodes, (n) => n.nodeType === 1);
    }
    const oud = Array.prototype.filter.call(doel.children, (n) => !n.dwWeg);
    const zet = (lijst) => {
      Array.prototype.slice.call(doel.childNodes).forEach((n) => { if (!n.dwWeg) doel.removeChild(n); });
      lijst.forEach((n) => doel.appendChild(n));
    };
    if (!kanBewegen() || !oud.length || !doel.getClientRects().length) { zet(nieuw); return false; }
    const oudK = sleutels(oud), nieuwK = sleutels(nieuw);
    const perSleutel = {}; oudK.forEach((k, i) => { perSleutel[k] = oud[i]; });
    const resultaat = nieuw.map((n, i) => { const o = perSleutel[nieuwK[i]]; return o && o.isEqualNode(n) ? o : n; });
    if (resultaat.length === oud.length && resultaat.every((n, i) => n === oud[i])) return false;  // nothing changed
    const voor = new Map(oud.map((n) => [n, n.getBoundingClientRect()]));
    const kader = doel.getBoundingClientRect();
    if (getComputedStyle(doel).position === 'static') doel.style.position = 'relative';
    zet(resultaat);
    // Gone: fade out where it stood, out of the flow, so the rest can slide up meanwhile
    oud.forEach((o, i) => {
      if (nieuwK.indexOf(oudK[i]) >= 0) return;
      const r = voor.get(o);
      o.dwWeg = true;
      Object.assign(o.style, { position: 'absolute', margin: '0', pointerEvents: 'none', boxSizing: 'border-box',
        top: (r.top - kader.top + doel.scrollTop) + 'px', left: (r.left - kader.left + doel.scrollLeft) + 'px',
        width: r.width + 'px', height: r.height + 'px' });
      doel.appendChild(o);
      const a = beweeg(o, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], 260);
      const weg = () => { if (o.parentNode) o.parentNode.removeChild(o); };
      if (a) a.onfinish = weg; else weg();
      if (a) o.style.opacity = '0';
    });
    // Stayed or changed: slide from the old place; new: fade in and slide up a little
    resultaat.forEach((n, i) => {
      const o = perSleutel[nieuwK[i]];
      if (!o) { beweeg(n, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 320, 80); return; }
      const dy = voor.get(o).top - n.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) beweeg(n, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], 320);
    });
    return true;
  }
  // Show or hide a popup or card calmly: fade with a small shift and scale. The hidden state changes at once
  // (code may check .hidden straight away); when hiding, a copy fades out on top. opties.hoogte: for an element
  // in the flow, so what is below closes up smoothly instead of jumping.
  function inUit(el, ja, opties) {
    opties = opties || {};
    const van = { opacity: 0, transform: `translateY(${opties.y == null ? 8 : opties.y}px) scale(${opties.schaal || 0.98})` };
    if (ja) {
      if (el.dwSluit) { const a = el.dwSluit; el.dwSluit = null; a.cancel(); return; }  // was closing: stay
      // Shown again while its fading copy is still there (e.g. Lezen right after Gelezen): drop the copy at once
      if (el.dwKopie) { if (el.dwKopie.parentNode) el.dwKopie.parentNode.removeChild(el.dwKopie); el.dwKopie = null; }
      if (!el.hidden) return;
      el.hidden = false;
      if (opties.hoogte && kanBewegen()) {
        const h = el.offsetHeight, cs = getComputedStyle(el);
        beweeg(el, [Object.assign({ height: '0px', marginTop: '0px', marginBottom: '0px', overflow: 'hidden' }, van),
          { height: h + 'px', marginTop: cs.marginTop, marginBottom: cs.marginBottom, overflow: 'hidden', opacity: 1, transform: 'none' }], 300);
      } else beweeg(el, [van, { opacity: 1, transform: 'none' }], 280);
      return;
    }
    if (el.hidden) return;
    if (!kanBewegen() || !el.getClientRects().length) { el.hidden = true; return; }
    if (opties.hoogte) {
      // In the flow: animate the element itself, then hide it (nothing checks its hidden state meanwhile)
      const h = el.offsetHeight, cs = getComputedStyle(el);
      const a = beweeg(el, [{ height: h + 'px', marginTop: cs.marginTop, marginBottom: cs.marginBottom, overflow: 'hidden', opacity: 1, transform: 'none' },
        Object.assign({ height: '0px', marginTop: '0px', marginBottom: '0px', overflow: 'hidden' }, van)], 280, 0, 'forwards');
      el.dwSluit = a;
      if (a) a.onfinish = () => { if (el.dwSluit === a) { el.dwSluit = null; el.hidden = true; a.cancel(); } }; else el.hidden = true;
      return;
    }
    const kopie = el.cloneNode(true);
    kopie.removeAttribute('id');
    Array.prototype.forEach.call(kopie.querySelectorAll('[id]'), (n) => n.removeAttribute('id'));
    kopie.dwWeg = true;
    kopie.setAttribute('aria-hidden', 'true');
    kopie.style.pointerEvents = 'none';
    el.parentNode.insertBefore(kopie, el.nextSibling);
    el.dwKopie = kopie;
    el.hidden = true;
    const a = beweeg(kopie, [{ opacity: 1, transform: 'none' }, van], 260);
    const weg = () => { if (kopie.parentNode) kopie.parentNode.removeChild(kopie); if (el.dwKopie === kopie) el.dwKopie = null; };
    if (a) { kopie.style.opacity = '0'; a.onfinish = weg; } else weg();
  }
  // Something on screen got new content (a name, a picture): a short soft fade
  const zachtNieuw = (el) => beweeg(el, [{ opacity: 0.25 }, { opacity: 1 }], 320);

  // ── Klok tekenen (SVG, geen secondewijzer: rustiger) ───────────────
  function analogeKlok(el, d) {
    if (!el.dataset.ready) {
      let cijfers = '';
      for (let i = 1; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        cijfers += `<text x="${100 + Math.sin(a) * 74}" y="${100 - Math.cos(a) * 74}" class="k-cijfer">${i}</text>`;
      }
      let streepjes = '';
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2, r1 = i % 5 ? 90 : 86;
        streepjes += `<line x1="${100 + Math.sin(a) * r1}" y1="${100 - Math.cos(a) * r1}" x2="${100 + Math.sin(a) * 94}" y2="${100 - Math.cos(a) * 94}" class="${i % 5 ? 'k-min' : 'k-uur'}"/>`;
      }
      el.innerHTML = `<svg viewBox="0 0 200 200" role="img" aria-label="klok">
        <circle cx="100" cy="100" r="98" class="k-rand"/>
        ${streepjes}${cijfers}
        <line x1="100" y1="100" x2="100" y2="52" class="k-uurwijzer"/>
        <line x1="100" y1="100" x2="100" y2="24" class="k-minwijzer"/>
        <circle cx="100" cy="100" r="6" class="k-as"/></svg>`;
      el.dataset.ready = 1;
    }
    const m = d.getMinutes(), h = d.getHours() % 12;
    el.querySelector('.k-uurwijzer').setAttribute('transform', `rotate(${h * 30 + m * 0.5} 100 100)`);
    el.querySelector('.k-minwijzer').setAttribute('transform', `rotate(${m * 6} 100 100)`);
  }

  // ── Elke 10 seconden verversen + demo-schuif ───────────────────────
  // Geeft een belofte terug die klaar is als de eerste gegevens (sheet, weer, agenda) binnen zijn:
  // zo kan het opstartscherm blijven staan tot alles op zijn plek staat.
  function start(render) {
    const run = () => { render(nu()); stip(); };
    tekenOpnieuw = run;
    const eerste = [];
    if (BRON.ritme || BRON.bericht) {
      laadCache();
      eerste.push(laad().then(run));
      setInterval(() => laad().then(run), INSTELLINGEN.verversMinuten * 60000);
    }
    eerste.push(laadWeer().then(run));
    setInterval(() => laadWeer().then(run), 15 * 60000);
    if (HUB) {
      eerste.push(laadAgenda().then(run));
      setInterval(() => laadAgenda().then(run), 5 * 60000);
      hartslag(run);
      // Every 10 seconds "still alive"; messages, photos, routine and commands come at once through wachtLus
      setInterval(() => hartslag(run), 10000);
      stroomLus(run);
      wachtLus(run);
      setInterval(vangnet, 30000);
    }
    run();
    setInterval(run, 10000);
    if (isDemo) demoBalk(run);
    return Promise.all(eerste);
  }

  function demoBalk(run) {
    const bar = document.createElement('div');
    bar.className = 'dw-demo';
    const v = override != null ? override : minVan(new Date());
    bar.innerHTML = `<span>Demo-tijd</span>
      <input type="range" min="0" max="1439" step="5" value="${v}">
      <b>${digitaal(nu())}</b>`;
    const input = bar.querySelector('input'), label = bar.querySelector('b');
    input.addEventListener('input', () => {
      override = +input.value;
      label.textContent = digitaal(nu());
      run();
    });
    document.body.appendChild(bar);
  }

  // Afvinken: per dag en per moment, alleen op deze tablet
  const afvinkSleutel = (d, i) => `dagwijzer-af-${dagSleutel(logisch(d))}-${i.tijd}-${i.titel}`;
  const afvinkStatus = (d, i) => localStorage.getItem(afvinkSleutel(d, i)); // 'gedaan' | 'later' | null
  const zetAfvink = (d, i, waarde) => localStorage.setItem(afvinkSleutel(d, i), waarde);

  // ── Sound: a few calm sounds to choose from (on the admin page), never an alarm ──
  // Made with Web Audio, so no sound file is needed. Never at night, and never twice close together.
  // Shared by the tablet (dagritme.html) and the photo frame (wit.html).
  let geluidCtx = null, laatsteGeluid = 0;
  // One tone: wave form, frequency, start time, loudness, how long it rings
  let tonen = null;  // when set, tones are collected for the kiosk app instead of played here
  function toon(type, f, t, hard, lengte) {
    if (tonen) { tonen.push({ w: type, f, t, h: hard, l: lengte }); return; }
    const o = geluidCtx.createOscillator(), g = geluidCtx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(hard, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + lengte);
    o.connect(g); g.connect(geluidCtx.destination);
    o.start(t); o.stop(t + lengte + 0.1);
  }
  const GELUIDEN = {
    // Three soft rising tones (the first sound)
    belletje: (t, bericht) => (bericht ? [659.25, 830.61, 987.77] : [523.25, 659.25, 783.99]).forEach((f, n) => toon('sine', f, t + n * 0.3, 0.4, 1.6)),
    // Door bell: ding… dong, lower and fuller
    dingdong: (t) => { [[659.25, 0], [523.25, 0.55]].forEach(([f, d]) => { toon('sine', f, t + d, 0.8, 2.2); toon('sine', f * 2, t + d, 0.25, 1.2); }); },
    // Clock: one low, warm stroke with overtones (like a small church bell)
    klok: (t) => { [[392, 0.9, 3.2], [392 * 2.76, 0.3, 1.8], [392 * 5.4, 0.12, 1.0], [196, 0.4, 3.5]].forEach(([f, h, l]) => toon('sine', f, t, h, l)); },
    // Marimba: four short, bright taps going up
    marimba: (t) => [523.25, 659.25, 783.99, 1046.5].forEach((f, n) => { toon('triangle', f, t + n * 0.18, 0.9, 0.6); toon('sine', f * 4, t + n * 0.18, 0.15, 0.15); }),
    // Loud: the same bell, as loud as possible and a bit lower (easy to hear for older people)
    hard: (t) => [392, 493.88, 587.33].forEach((f, n) => { toon('triangle', f, t + n * 0.35, 0.95, 2.0); toon('sine', f, t + n * 0.35, 0.6, 2.0); }),
  };
  const gekozenGeluid = () => { try { return localStorage.getItem('dagwijzer-geluid') || 'belletje'; } catch (e) { return 'belletje'; } };
  // soort: 'bericht', 'moment' or 'test'. naam = a test from the admin page: always heard, also at night
  function geluid(soort, naam) {
    if (!naam && (dagdeel(nu()).key === 'nacht' || Date.now() - laatsteGeluid < 8000)) return false;
    laatsteGeluid = Date.now();
    const speel = GELUIDEN[naam || gekozenGeluid()] || GELUIDEN.belletje;
    // In the kiosk app Android plays the tones itself: Web Audio stays silent on the Frameo
    if (KIOSK && KIOSK.speelTonen) {
      try { tonen = []; speel(0, soort === 'bericht'); KIOSK.speelTonen(JSON.stringify(tonen)); return true; }
      catch (e) { console.error('Geluid mislukt: ' + e); } finally { tonen = null; }
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!geluidCtx) geluidCtx = new AC();
      if (geluidCtx.state === 'suspended') geluidCtx.resume();
      speel(geluidCtx.currentTime + 0.05, soort === 'bericht');
      return true;
    } catch (e) { return false; /* no sound possible */ }
  }
  // From the admin page: play a sound or choose it
  window.addEventListener('dw-geluid', (e) => {
    const w = e.detail || {};
    if (w.kies && GELUIDEN[w.naam]) { try { localStorage.setItem('dagwijzer-geluid', w.naam); } catch (x) { /* no storage */ } }
    geluid('test', GELUIDEN[w.naam] ? w.naam : gekozenGeluid());
  });
  // Some browsers want a tap before sound is allowed; the kiosk app always allows it.
  // The first tap also makes the audio context, so a later message can sound in an ordinary browser.
  document.addEventListener('pointerdown', () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !geluidCtx) geluidCtx = new AC();
      if (geluidCtx && geluidCtx.state === 'suspended') geluidCtx.resume();
    } catch (e) { /* no sound possible */ }
  }, { passive: true });

  return { hubFetch, verversLijst, inUit, zachtNieuw, beweeg, RUSTIG, nu, berichten, berichtGelezen, geluid, markeerGelezen, beantwoord, vandaag, logisch, DAGEN, MAANDEN, afvinkStatus, zetAfvink, dagdeel, tijdInWoorden, digitaal, dagNaam, datum, volledigeDatum, cap, DAGDELEN, status, hoeLang, analogeKlok, start, toonMeekijken,
    get BERICHT() { const h = hubBericht(); return h !== undefined ? h : BERICHT; },
    get HUB() { return HUB; },
    get WEER() { return WEER; },
    get AGENDA() { return AGENDA; } };
})();
