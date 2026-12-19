// ── Pair a phone: a short code + the pairing disc (made here, no outside service), valid 10 minutes ──
// The hub gives the code (POST /api/tablet/koppelcode); every second we ask whether a phone used it, or whether
// a phone on the same wifi asks to pair (then this sheet asks Ja or Nee, docs: app/docs/API.md, In de buurt).
const Pairing = (() => {
  let pairing = null, pollTimer = null, countdownTimer = null;
  function stop() { clearInterval(pollTimer); clearInterval(countdownTimer); pollTimer = countdownTimer = null; pairing = null; showRequest(null); nearbyId(''); }
  /** The kiosk answers a phone on the wifi with this id while the frame waits to be paired (Buurt.java); '' stops that. */
  function nearbyId(id) { try { if (window.Kiosk && Kiosk.buurtId) Kiosk.buurtId(id || ''); } catch (e) { /* older app */ } }
  // The disc is made once, the first time the sheet is open (it measures itself)
  let disc = null;
  function getDisc() {
    if (!disc) disc = Koppelbeeld.maak($('pairingDisc'));
    return disc;
  }
  /** Show (or with null hide) the question of a phone nearby; the code and its explanation step aside meanwhile. */
  function showRequest(request) {
    const asking = !!request;
    ['pairingExplanation', 'pairingCode', 'pairingStatus'].forEach((id) => { $(id).hidden = asking; });
    $('pairRequest').hidden = !asking;
    if (disc) disc.zet(asking ? 'vraag' : 'rust');  // the disc breathes while a phone asks
    if (!asking) return;
    const device = request.platform === 'ios' ? 'Een iPhone' : request.platform === 'android' ? 'Een Android-telefoon' : 'Een telefoon';
    // A no-break space keeps "wil koppelen" together: this WebView has no text-wrap: balance
    $('pairRequestTitle').textContent = `${request.naam || device} wil\u00a0koppelen`;
    $('pairRequestYes').disabled = $('pairRequestNo').disabled = false;
  }
  async function answer(yes) {
    if (!pairing || !pairing.request) return;
    const id = pairing.request.id;
    pairing.answered = id;
    $('pairRequestYes').disabled = $('pairRequestNo').disabled = true;
    try { await DW.hubFetch('/api/tablet/koppel/antwoord', { method: 'POST', body: JSON.stringify({ verzoek: id, ja: yes }) }); } catch (e) { /* the phone times out */ }
    if (!pairing) return;
    pairing.request = null; showRequest(null);
    if (!yes) return;
    // "Even koppelen…" until the phone is in; if it never comes (phone gone), back to the countdown after 30 s
    pairing.accepted = true; setStatus('Even koppelen…');
    const thisOne = pairing;
    setTimeout(() => { thisOne.accepted = false; }, 30000);
  }
  function setStatus(text) { $('pairingStatus').textContent = text; }
  // The disc may only lead to a safe web address (https) or to the hub itself
  const safeLink = (l) => typeof l === 'string' && l.length <= 300
    && (/^https:\/\/[^\s"'<>]+$/.test(l) || (!!DW.HUB && l.indexOf(DW.HUB.url + '/') === 0 && !/[\s"'<>]/.test(l)));

  /** Ask the hub for a new code and wait for a phone. */
  async function newCode() {
    stop();
    $('pairingNewCode').hidden = true; $('pairingNewCode').textContent = 'Nieuwe code'; getDisc().terug();
    $('pairingCode').textContent = '····-····'; $('pairingCode').style.fontSize = ''; $('pairingCode').style.letterSpacing = '';
    Sheets.keepOpen(10 * 60000);
    setStatus('Even geduld…');
    let j;
    try {
      const r = await DW.hubFetch('/api/tablet/koppelcode', { method: 'POST', body: '{}' });
      j = await r.json().catch(() => ({}));
      if (!r.ok || typeof j.code !== 'string' || !safeLink(j.link)) { setStatus(j.fout || 'Dat lukte nu niet. Probeer het zo nog eens.'); $('pairingNewCode').hidden = false; return; }
    } catch (e) { setStatus('Geen verbinding met internet. Probeer het zo nog eens.'); $('pairingNewCode').hidden = false; return; }
    pairing = { code: j.code, plain: j.code.replace(/[^A-Z0-9]/gi, ''), expires: j.verloopt, request: null, answered: null, accepted: false };
    $('pairingCode').textContent = j.code;
    getDisc().code(j.code); getDisc().zet('rust');
    const countdown = () => {
      const left = Math.max(0, Math.round((pairing.expires - Date.now()) / 1000));
      if (!left) { expired(); return; }
      if (pairing.accepted) return;  // "Even koppelen…" stays until the phone is in
      setStatus(`Nog ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} geldig`);
    };
    const expired = () => { stop(); getDisc().zet('uit'); setStatus('Deze code is verlopen.'); $('pairingNewCode').hidden = false; };
    countdown(); countdownTimer = setInterval(countdown, 1000);
    pollTimer = setInterval(async () => {
      if ($('pairingSheet').hidden) { stop(); return; }  // closed: stop asking
      if (!pairing) return;
      try {
        // Nearby on the wifi: the hub hears this frame's home address, the kiosk the id to answer the phone with (Buurt.java)
        let local = '';
        try { local = window.Kiosk && Kiosk.buurtAdres ? Kiosk.buurtAdres() : ''; } catch (e) { /* older app */ }
        const r = await DW.hubFetch(`/api/tablet/koppelcode/status?code=${encodeURIComponent(pairing.plain)}${local ? `&lokaal=${encodeURIComponent(local)}` : ''}`);
        if (!r.ok) return;
        const s = await r.json();
        nearbyId(s.gebruikt || s.verlopen ? '' : s.buurt);
        if (s.gebruikt) {
          stop(); getDisc().gevonden();
          setStatus(''); $('pairingExplanation').hidden = true;  // just "Gekoppeld" and the button for another phone
          $('pairingCode').textContent = s.naam ? `Gekoppeld met ${s.naam}` : 'Gekoppeld';
          $('pairingCode').style.fontSize = '6vmin'; $('pairingCode').style.letterSpacing = '0';
          $('pairingNewCode').textContent = 'Nog een telefoon koppelen'; $('pairingNewCode').hidden = false;
          Sheets.keepOpen(60000);  // nobody links another: close after a minute
        } else if (s.verlopen) expired();
        else if (s.verzoek && s.verzoek.id !== pairing.answered && (!pairing.request || pairing.request.id !== s.verzoek.id)) {
          pairing.request = s.verzoek; showRequest(s.verzoek);
          Sheets.keepOpen(10 * 60000);
        } else if (!s.verzoek && pairing.request) { pairing.request = null; showRequest(null); }  // the phone gave up
      } catch (e) { /* try again in a second */ }
    }, 1000);
  }
  function open() {
    $('pairingCode').style.fontSize = ''; $('pairingCode').style.letterSpacing = '';
    Sheets.open($('pairingSheet'));
    Sheets.keepOpen(10 * 60000);  // as long as the code is valid
    newCode();
  }

  $('pairButton').addEventListener('click', open);
  $('pairingNewCode').addEventListener('click', newCode);
  $('pairRequestYes').addEventListener('click', () => answer(true));
  $('pairRequestNo').addEventListener('click', () => answer(false));
  if (!DW.HUB) $('pairButton').hidden = true;

  return { open, newCode, isOpen: () => !$('pairingSheet').hidden };
})();
