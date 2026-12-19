// ── Birthdays from the agenda: the badge top left (within 20 days) and the birthday sheet ──
const Birthdays = (() => {
  const BIRTHDAY = /verjaardag|jarig/i;
  // A name with an age or birth year in brackets, such as "Maritza Cost (73)" or "Sam (2013)", is a birthday too
  const AGE = /\(\s*(\d{1,3}|(?:19|20)\d{2})\s*\)/;
  const isBirthday = (title) => BIRTHDAY.test(title) || AGE.test(title);
  const LOOK_AHEAD_DAYS = 400; // look as far ahead as the agenda goes

  // Own photos per birthday, chosen in the app. Key: the name in lower case with single spaces, as the hub stores it.
  const photoKey = (name) => String(name).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  let photos = new Map();
  const photoUrls = new Map();
  /** The photo the family chose for this person, or null. */
  const photoFor = (name) => photos.get(photoKey(name)) || null;
  async function loadPhotos() {
    if (!DW.HUB) return;
    try {
      const r = await DW.hubFetch('/api/tablet/verjaardagen');
      if (!r.ok) return;
      photos = new Map(((await r.json()).fotos || []).map((f) => [f.sleutel, f]));
      drawBadge(DW.nu());
    } catch (e) { /* no internet: keep the last known */ }
  }
  // The photo as a blob URL (it needs the hub key), fetched once per photo: a new photo gets a new id
  function photoUrl(id) {
    if (!photoUrls.has(id)) {
      photoUrls.set(id, DW.hubFetch(`/api/tablet/verjaardag/${id}.jpg`)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status)))).then((b) => URL.createObjectURL(b))
        .catch(() => { photoUrls.delete(id); return null; }));
    }
    return photoUrls.get(id);
  }
  // The person's face where there is a photo, else the birthday picture
  async function showFace(img, photo, name) {
    img.dataset.id = photo ? photo.id : '';
    const fallback = () => { img.src = 'img/ill/verjaardag.png'; img.alt = ''; img.classList.remove('face'); };
    if (!photo) return fallback();
    const url = await photoUrl(photo.id);
    if (img.dataset.id !== photo.id) return;  // changed while loading
    if (!url) return fallback();
    img.src = url; img.alt = name ? `Foto van ${name}` : ''; img.classList.add('face');
  }

  /** All birthdays in the agenda from today on (up to `until` days ahead), one per person and day, soonest first.
   *  Each: { item, days, day, name, year, age, short }. Reads the agenda items directly: walking 400 days one by
   *  one took 1.6 s on the frame. */
  function list(d, until = LOOK_AHEAD_DAYS) {
    const today = new Date(d); today.setHours(0, 0, 0, 0);  // calendar day, like the date on the left
    const found = [], seen = new Set();
    for (const item of DW.AGENDA || []) {
      if (!item.datum || !isBirthday(plainText(item.titel))) continue;
      const [y, m, dd] = item.datum.split('-').map(Number);
      const day = new Date(y, m - 1, dd, 12);  // noon: DW.dagNaam() treats early hours as the day before
      const days = Math.round((day - today) / 864e5 - 0.5);
      if (days < 0 || days > until) continue;
      const title = plainText(item.titel);
      const year = (title.match(/\b(19|20)\d{2}\b/) || [])[0];
      const bracket = (title.match(AGE) || [])[1];
      const turns = !year && bracket && bracket.length <= 3 ? Number(bracket) : null;  // "(73)": the age they turn
      let name = title.replace(/\(.*?\)/g, '').replace(/verjaardag( van)?|is jarig|jarig/gi, '').replace(/[^\p{L}\s'-]/gu, '').trim() || 'Iemand';
      name = name.charAt(0).toUpperCase() + name.slice(1);
      const key = name.toLowerCase() + days;
      if (seen.has(key)) continue;
      seen.add(key);
      const when = days === 0 ? 'vandaag' : days === 1 ? 'morgen' : days < 7 ? DW.dagNaam(day) : `${day.getDate()} ${DW.MAANDEN[day.getMonth()]}`;
      found.push({ item, days, day, name, year: year || null, age: year ? day.getFullYear() - Number(year) : turns, short: `${name} is ${when} jarig` });
    }
    return found.sort((a, b) => a.days - b.days);
  }

  let badgeKey = '';
  /** The badge top left: the next birthday within 20 days, or nothing. */
  function drawBadge(d) {
    const next = list(d, 20)[0] || null;
    const photo = next ? photoFor(next.name) : null;
    const key = next ? next.short + (photo ? ' ' + photo.id : '') : '';
    if (key === badgeKey) return;
    badgeKey = key;
    $('birthdayBadge').hidden = !next;
    $('birthdayBadge').classList.toggle('today', !!next && next.days === 0);
    $('birthdayBadgeText').textContent = next ? next.short : '';
    showFace($('birthdayBadge').querySelector('img'), photo, '');
  }

  let shown = 0;
  /** Open the birthday sheet on the index-th coming birthday (or move to it while it is open). */
  function openSheet(index) {
    const all = list(DW.nu());
    shown = Math.max(0, Math.min(all.length - 1, index || 0));
    const b = all[shown];
    $('birthdayPrevious').hidden = $('birthdayNext').hidden = all.length < 2;
    $('birthdayPrevious').disabled = shown === 0;
    $('birthdayNext').disabled = shown >= all.length - 1;
    if (!b) {
      $('birthdayWho').textContent = 'Geen verjaardagen in de agenda';
      $('birthdayDate').textContent = 'Zodra er een verjaardag in de agenda staat, zie je hem hier.';
      $('birthdayWhen').hidden = true;
      showFace($('birthdayPortrait'), null, '');
    } else {
      showFace($('birthdayPortrait'), photoFor(b.name), b.name);
      $('birthdayWho').textContent = b.age ? (b.days === 0 ? `${b.name} is vandaag ${b.age} geworden!` : `${b.name} wordt ${b.age} jaar`) : `${b.name} is jarig`;
      $('birthdayDate').textContent = DW.cap(DW.dagNaam(b.day)) + ' ' + b.day.getDate() + ' ' + DW.MAANDEN[b.day.getMonth()] + ' ' + b.day.getFullYear()
        + (b.item.heleDag ? '' : `, om ${b.item.tijd}`);
      $('birthdayWhen').hidden = false;
      $('birthdayWhen').textContent = b.days === 0 ? 'Vandaag!' : b.days === 1 ? 'Morgen' : `Over ${b.days} dagen`;
    }
    const card = $('birthdaySheet').querySelector('.birthday-card');
    card.classList.remove('switching'); void card.offsetWidth; card.classList.add('switching');
    if ($('birthdaySheet').hidden) Sheets.open($('birthdaySheet'));
    else Sheets.keepOpen();
  }

  $('birthdayPrevious').addEventListener('click', () => openSheet(shown - 1));
  $('birthdayNext').addEventListener('click', () => openSheet(shown + 1));
  $('birthdaysButton').addEventListener('click', () => openSheet(0));
  $('birthdayBadge').addEventListener('click', () => openSheet(0));
  addEventListener('dw-opdracht', (e) => { if (e.detail && e.detail.type === 'verjaardagen') loadPhotos(); });
  loadPhotos();
  setInterval(loadPhotos, 10 * 60000);  // safety net; a new photo comes at once as the command 'verjaardagen'

  return { list, photoFor, drawBadge, openSheet };
})();
