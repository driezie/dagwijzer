// ── Fullscreen message: opens by itself for a new message, or from the bar or the messages sheet ──
const MessageScreen = (() => {
  const SEEN = 'dagwijzer-volscherm-gezien';
  const screen = $('messageScreen');
  let openId = null;  // the message open on the whole screen

  /** "vandaag om 10:30", "gisteren om 9:15" or "maandag 14 december om 8:00". */
  function when(time) {
    const d = new Date(time);
    const days = Math.round((new Date(DW.nu()).setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 864e5);
    const day = days === 0 ? 'vandaag' : days === 1 ? 'gisteren' : `${DW.dagNaam(d)} ${d.getDate()} ${DW.MAANDEN[d.getMonth()]}`;
    return `${day} om ${DW.digitaal(d)}`;
  }

  /** Show a message (as stored by DW.berichten()). byHand: opened by oma, not by itself. */
  function show(message, byHand) {
    delete screen.dataset.auto;
    screen.classList.toggle('by-hand', !!byHand);
    $('messageSender').textContent = (message.van || '?').charAt(0).toUpperCase();
    $('messageFrom').textContent = `Van ${message.van}${message.tijd ? ', ' + when(message.tijd) : ''}`;
    $('messageText').textContent = message.tekst;
    const replies = $('messageReplies');
    // Answer buttons only when the family gave them; otherwise (or once answered) one button: Gelezen
    const options = !message.antwoord && DW.BERICHT && DW.BERICHT.id === message.id && DW.BERICHT.opties ? DW.BERICHT.opties : [];
    $('messageReadButton').hidden = options.length > 0;
    if (message.antwoord) replies.replaceChildren(el('p', 'answered', `Je antwoordde: ${message.antwoord}`));
    else {
      replies.replaceChildren(...options.map((option) => {
        const b = el('button', 'btn', option);
        b.addEventListener('click', () => {
          stopSound();
          DW.beantwoord(message.id, option);
          replies.replaceChildren(el('p', 'answered', `Verstuurd: ${option}`));
          $('messageReadButton').hidden = true;
          setTimeout(close, 2500);
          render(DW.nu());
        });
        return b;
      }));
    }
    openId = message.id;
    if (screen.dwKopie) { screen.dwKopie.remove(); screen.dwKopie = null; }  // still fading out (Lezen right after Gelezen): the copy goes at once
    screen.hidden = false; screen.classList.remove('entering'); void screen.offsetWidth; screen.classList.add('entering');
    try { localStorage.setItem(SEEN, message.id); } catch (e) { /* no storage */ }
  }
  // Fades out with a small shift (DW.inUit); the 'entering' class goes first, so the fading copy does not slide in again
  function hide() { screen.classList.remove('entering'); DW.inUit(screen, false); }
  /** Close and mark as read. */
  function close() {
    stopSound();
    hide();
    if (openId) DW.markeerGelezen(openId);
    render(DW.nu());
  }

  // A new message sounds once (DW.geluid: never at night, never twice close together, the sound chosen on the
  // admin page), and up to 3 more times, every 5 minutes, while it is still open and unanswered.
  // A message that arrives at night stays silent, also once the morning starts while it is still open.
  const REPEAT_MS = 5 * 60000;
  let soundTimer = null;
  function stopSound() { clearInterval(soundTimer); soundTimer = null; }
  function startSound(id) {
    stopSound();
    if (DW.dagdeel(DW.nu()).key === 'nacht') return;
    DW.geluid('bericht');
    let repeated = 0;
    soundTimer = setInterval(() => {
      const stored = DW.berichten().find((x) => x.id === id);
      if (screen.hidden || !state.message || state.message.id !== id || (stored && stored.antwoord) || repeated >= 3) { stopSound(); return; }
      repeated += 1;
      DW.geluid('bericht');
    }, REPEAT_MS);
  }

  /** Called on every render: open a new unread message by itself (once), or close one the family took back. */
  function update(latest) {
    if (!screen.hidden && screen.dataset.auto && !(latest && latest.tekst && latest.id === screen.dataset.auto)) { stopSound(); hide(); }
    setTimeout(showNew, 0);
  }
  function showNew() {
    const m = state.message;
    if (!m || !screen.hidden) return;
    let seen = null; try { seen = localStorage.getItem(SEEN); } catch (e) { /* no storage */ }
    if (seen === m.id) return;
    const stored = DW.berichten().find((x) => x.id === m.id) || m;
    show(stored);
    screen.dataset.auto = stored.id;
    if (!stored.antwoord) startSound(stored.id);
  }

  $('messageLaterButton').addEventListener('click', () => { stopSound(); hide(); });
  $('messageReadButton').addEventListener('click', close);  // only when there is nothing to answer

  return { show, update, when, isOpen: () => !screen.hidden };
})();
