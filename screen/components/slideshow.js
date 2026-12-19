// ── Slideshow of family photos when nobody has touched the screen for a while ──
// Starts after 3 minutes without touch; not at night, not with an unread message, an open sheet or a moment that is on now.
// Touch: back to the day overview. ?dia=10 in the URL starts it after 10 seconds (for testing).
// Hold a photo 2 seconds: ask whether it may go. While asking, the slideshow stands still on that photo.
const Slideshow = (() => {
  const params = new URLSearchParams(location.search);
  const START_AFTER_MS = (Number(params.get('dia')) || 180) * 1000;
  const NEXT_AFTER_MS = 12000;
  // After an hour of photos the frame goes back to Vandaag and stays there: from then on the slideshow only starts
  // with "Foto's bekijken" in the profile, also after a restart (?diamax=60 in the URL: after 60 seconds, for testing)
  const MAX_MS = (Number(params.get('diamax')) || 3600) * 1000;
  const BY_HAND_ONLY = 'dagwijzer-dia-handmatig';
  const byHandOnly = () => { try { return localStorage.getItem(BY_HAND_ONLY) === '1'; } catch (e) { return false; } };
  const setByHandOnly = () => { try { localStorage.setItem(BY_HAND_ONLY, '1'); } catch (e) { /* no storage */ } };

  const show = $('slideshow');
  const layers = show.querySelectorAll('.layer');
  // round goes up on every stop, so a photo that is still loading from before is ignored
  let on = false, byHand = false, since = 0, timer = null, queue = [], layer = 0, current = null, round = 0, busy = false;
  let count = 0, birthdayTurn = 0;

  // On a birthday every third slide is the photo chosen for that person (several people: in turn)
  function birthdaySlide() {
    const today = Birthdays.list(DW.nu(), 0).map((b) => ({ b, photo: Birthdays.photoFor(b.name) })).filter((x) => x.photo);
    if (!today.length) return null;
    const { b, photo } = today[birthdayTurn++ % today.length];
    return { id: photo.id, birthday: true, name: b.name, age: b.age };
  }
  // When a photo was sent: vandaag, gisteren, a weekday within a week, else the date
  function sentWhen(time) {
    if (!time) return '';
    const t = new Date(time), now = DW.nu();
    const day = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12);  // noon: DW.dagNaam() treats early hours as the day before
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12) - day) / 864e5);
    if (days <= 0) return 'vandaag';
    if (days === 1) return 'gisteren';
    if (days < 7) return DW.dagNaam(day);
    return `${day.getDate()} ${DW.MAANDEN[day.getMonth()]}` + (day.getFullYear() !== now.getFullYear() ? ` ${day.getFullYear()}` : '');
  }
  // The text on a slide: a title, a description of at most two lines, and who sent it when
  function caption(photo) {
    if (photo.birthday) {
      const pill = el('p', 'slide-pill'), cake = new Image();
      cake.src = 'img/ill/verjaardag.png'; cake.alt = '';
      pill.append(cake, 'Vandaag jarig');
      return [pill, el('p', 'slide-title', `${photo.name} is vandaag jarig`), ...(photo.age ? [el('p', 'slide-description', `${photo.age} jaar geworden`)] : [])];
    }
    const from = [photo.van ? `Van ${photo.van}` : '', sentWhen(photo.tijd)].filter(Boolean).join(', ');
    return [...(photo.tekst ? [el('p', 'slide-title', photo.tekst)] : []), ...(photo.beschrijving ? [el('p', 'slide-description', photo.beschrijving)] : []),
      ...(from ? [el('p', 'slide-from', DW.cap(from))] : [])];
  }
  /** The clock in the corner of the slideshow (called on every render). */
  function drawClock(d, daypart) {
    $('slideTime').textContent = DW.digitaal(d);
    $('slideDay').textContent = `${DW.cap(DW.dagNaam(d))} ${daypart.naam}`;
  }
  function allowed() {
    const d = DW.nu();
    return Settings.values.fotos !== false && Photos.list().length > 0 && !byHandOnly() && Date.now() - state.lastTouch >= START_AFTER_MS
      && DW.dagdeel(d).key !== 'nacht' && !state.message && !MessageScreen.isOpen()
      && !Sheets.current() && !DW.status(d).huidig;
  }
  // A photo that is not 16:10 gets its own colours at the sides: drawn tiny, a little blurred, then stretched
  function drawFill(img, fill) {
    const fits = Math.abs(img.naturalWidth / img.naturalHeight - 1.6) < 0.03;
    fill.classList.toggle('empty', fits);
    if (fits) return;
    const c = fill.getContext('2d'), k = Math.max(fill.width / img.naturalWidth, fill.height / img.naturalHeight) * 1.2;
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    c.clearRect(0, 0, fill.width, fill.height);
    c.filter = 'blur(2px)';
    c.drawImage(img, (fill.width - w) / 2, (fill.height - h) / 2, w, h);
  }
  async function next() {
    if (busy) return;
    busy = true;
    try { await swap(round); } finally { busy = false; }
  }
  async function swap(thisRound) {
    for (let attempt = 0; attempt < 3 && on && thisRound === round; attempt++) {
      const birthday = ++count % 3 === 0 ? birthdaySlide() : null;
      if (!birthday && !queue.length) {
        // A new random order each round, mixing old and new photos; never the same photo twice in a row
        queue = Photos.list().slice();
        for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
        if (queue.length > 1 && current && queue[0].id === current.id) queue.push(queue.shift());
      }
      const photo = birthday || queue.shift();
      const incoming = layers[1 - layer], outgoing = layers[layer];
      try {
        const img = incoming.querySelector('.photo');
        await Photos.showIn(img, photo);
        drawFill(img, incoming.querySelector('.fill'));
        if (!on || thisRound !== round) return;
        incoming.classList.add('visible'); outgoing.classList.remove('visible');
        layer = 1 - layer; current = photo;
        $('slideCaption').classList.toggle('birthday-slide', !!photo.birthday);
        $('slideCaption').replaceChildren(...caption(photo));
        return;
      } catch (e) { /* skip a photo that does not load */ }
    }
    if (on && thisRound === round && !layers[layer].classList.contains('visible')) stop();  // nothing loads (no internet): back to the day
  }
  /** Start the slideshow. byHand ("Foto's bekijken"): also at night, until touched. */
  function start(opts) {
    byHand = !!(opts && opts.byHand);
    on = true; since = Date.now();
    const d = DW.nu(); drawClock(d, DW.dagdeel(d));
    show.classList.add('shown'); show.setAttribute('aria-hidden', 'false');
    next();
    timer = setInterval(next, NEXT_AFTER_MS);
  }
  function stop() {
    if (!on) return;
    on = false; byHand = false; round++; clearInterval(timer); timer = null;
    clearTimeout(removeTimer); $('removePhotoDialog').hidden = true; toRemove = null;
    show.classList.remove('shown'); show.setAttribute('aria-hidden', 'true');
    setTimeout(() => {
      if (on) return;
      for (const l of layers) {
        l.classList.remove('visible');
        const img = l.querySelector('.photo');
        if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
        img.removeAttribute('src'); delete img.dataset.url;
      }
    }, 900);
  }

  // New or removed photos: a new one comes next in the slideshow, a removed one is skipped; the change is a crossfade
  addEventListener('dw-fotos', async () => {
    const before = Photos.list().map((p) => p.id);
    await Photos.load();
    const ids = Photos.list().map((p) => p.id);
    queue = queue.filter((p) => ids.indexOf(p.id) >= 0);
    queue.unshift(...Photos.list().filter((p) => before.indexOf(p.id) < 0));
    if (on && current && !current.birthday && ids.indexOf(current.id) < 0) { if (Photos.list().length) next(); else stop(); }  // the last one gone: the slideshow fades out
  });

  // ── Remove a photo: hold it 2 seconds ──
  let holdTimer = null, held = false, toRemove = null, removeTimer = null;
  // "Toegevoegd op 10 december, 3 dagen geleden" (counted in calendar days)
  function added(time) {
    if (!time) return '';
    const d = new Date(time), now = new Date();
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    const options = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== now.getFullYear()) options.year = 'numeric';
    const date = d.toLocaleDateString('nl-NL', options);
    return `Toegevoegd op ${date}, ${days <= 0 ? 'vandaag' : days === 1 ? 'gisteren' : `${days} dagen geleden`}`;
  }
  function closeRemove() {
    clearTimeout(removeTimer); $('removePhotoDialog').hidden = true; toRemove = null;
    if (on && !timer) timer = setInterval(next, NEXT_AFTER_MS);
  }
  show.addEventListener('pointerdown', () => {
    held = false;
    if (!$('removePhotoDialog').hidden || !current || current.birthday || !DW.HUB) return;  // a birthday photo is removed in the app
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      holdTimer = null; held = true;
      if (!on || !current) return;
      toRemove = current;
      clearInterval(timer); timer = null;
      $('removePhotoConfirm').disabled = false; $('removePhotoConfirm').textContent = 'Weghalen';
      $('removePhotoAdded').textContent = added(toRemove.tijd); $('removePhotoAdded').hidden = !toRemove.tijd;
      $('removePhotoDialog').hidden = false;
      removeTimer = setTimeout(closeRemove, 30000);  // nobody answers: the photo stays
    }, 2000);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => show.addEventListener(n, () => { clearTimeout(holdTimer); holdTimer = null; }));
  show.addEventListener('contextmenu', (e) => e.preventDefault());
  $('removePhotoDialog').addEventListener('click', (e) => e.stopPropagation());  // a tap here does not close the slideshow
  $('removePhotoKeep').addEventListener('click', closeRemove);
  $('removePhotoConfirm').addEventListener('click', async () => {
    const photo = toRemove; if (!photo) return;
    $('removePhotoConfirm').disabled = true; $('removePhotoConfirm').textContent = 'Bezig';
    try {
      const r = await DW.hubFetch('/api/tablet/foto/weg', { method: 'POST', body: JSON.stringify({ id: photo.id }) });
      if (!r.ok && r.status !== 404) throw new Error('HTTP ' + r.status);
    } catch (e) { $('removePhotoConfirm').disabled = false; $('removePhotoConfirm').textContent = 'Lukte niet, nog eens'; return; }
    Photos.remove(photo.id); queue = queue.filter((p) => p.id !== photo.id);
    closeRemove(); Notice.show('Foto weggehaald');
    if (Photos.list().length) next(); else stop();
  });
  // A tap: back to the day
  show.addEventListener('click', () => {
    if (held) { held = false; return; }  // the end of a long press is not a tap
    if (!$('removePhotoDialog').hidden) return;
    state.lastTouch = Date.now();
    stop();
    if (state.tab !== 'today') Tabs.select('today');
  });

  setInterval(() => {
    if (!on && allowed()) start();
    else if (on && $('removePhotoDialog').hidden && Date.now() - since >= MAX_MS) {
      setByHandOnly(); stop();
      if (state.tab !== 'today') Tabs.select('today');
    }
    else if (on && (state.message || MessageScreen.isOpen() || (!byHand && DW.dagdeel(DW.nu()).key === 'nacht'))) stop();  // a new message or the night goes first
  }, Math.min(10000, START_AFTER_MS / 2));

  return { start, stop, drawClock, isOn: () => on };
})();
