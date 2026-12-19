// ── All messages on a sheet, opened from the profile; the unread one in white, with its answer buttons ──
const MessagesSheet = (() => {
  function card(message, unread) {
    const c = el('div', 'item' + (unread ? ' unread' : ''));
    c.append(el('p', 'from', `${message.van}, ${MessageScreen.when(message.tijd)}`), el('p', 'text', message.tekst));
    c.querySelector('.text').addEventListener('click', () => { Sheets.close(); MessageScreen.show(message, true); });
    if (message.antwoord) c.append(el('p', 'sent', `Je antwoordde: ${message.antwoord}`));
    else {
      const replies = el('div', 'replies');
      const options = DW.BERICHT && DW.BERICHT.id === message.id && DW.BERICHT.opties ? DW.BERICHT.opties : [];
      for (const option of options) {
        const b = el('button', 'btn', option);
        b.addEventListener('click', () => { DW.beantwoord(message.id, option); open(); render(DW.nu()); });
        replies.append(b);
      }
      if (options.length) c.append(replies);
    }
    return c;
  }
  function open() {
    const all = DW.berichten();
    const target = $('messageList');
    const unread = state.message;
    if (!all.length) target.replaceChildren(el('p', 'empty', 'Er zijn nog geen berichten.'));
    else target.replaceChildren(...all.map((m) => card(m, unread && m.id === unread.id)));
    if (unread) { DW.markeerGelezen(unread.id); render(DW.nu()); }
    Sheets.open($('messagesSheet'));
  }
  $('messagesButton').addEventListener('click', open);
  return { open };
})();
