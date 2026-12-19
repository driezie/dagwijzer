// ── A small bar above the list with the latest message oma has not read yet (also at night) ──
// Tapping it opens the message on the whole screen, with the answer buttons. Once read or answered it goes away.
// The same bar stands above the day sheet.
const MessageBar = (() => {
  // Quick answers when the sender gave none
  const QUICK_REPLIES = ['Leuk!', 'Dank je wel', 'Bel me even'];
  function current() {
    const m = state.message;  // set in render(): the current message, only while unread
    if (!m || !m.id || !m.tekst) return null;
    const stored = DW.berichten().find((x) => x.id === m.id);
    return { id: m.id, van: m.van, tekst: m.tekst, opties: m.opties && m.opties.length ? m.opties : QUICK_REPLIES,
      antwoord: (stored && stored.antwoord) || null, tijd: stored && stored.tijd };
  }
  function card(message, small) {
    const c = el('div', 'message-card compact' + (small ? ' small' : ''));
    const read = () => MessageScreen.show(DW.berichten().find((x) => x.id === message.id) || message, true);
    const text = el('button', 'text');  // tap the text or Lezen: read it on the whole screen
    text.setAttribute('aria-label', `Bericht van ${message.van} lezen`);
    text.append(el('span', 'from', `Bericht van ${message.van}`), el('span', 'body', message.tekst));
    text.addEventListener('click', read);
    const button = el('button', 'btn read', 'Lezen');
    button.addEventListener('click', read);
    c.append(text, button);
    return c;
  }
  let drawnKey = null;
  function draw() {
    const message = current();
    const key = JSON.stringify([message, state.tab]);
    if (key === drawnKey) return;
    drawnKey = key;
    for (const [target, small] of [[$('messageBar'), state.tab === 'week'], [$('daySheetMessageBar'), true]]) {
      if (!message) { DW.inUit(target, false, { hoogte: true, y: -8 }); continue; }  // read, answered or taken away: fades and closes up
      const old = target.firstElementChild;
      const c = card(message, small);
      target.replaceChildren(c);
      if (target.hidden || target.dwSluit) { DW.inUit(target, true, { hoogte: true, y: -8 }); continue; }
      // Another message replaces the one shown: a soft fade of the bar
      const previous = old && old.querySelector('.body');
      if (previous && previous.textContent !== message.tekst) DW.zachtNieuw(c);
    }
  }
  return { draw };
})();
