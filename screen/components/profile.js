// ── Who this screen belongs to: the name and picture on the profile button and in the profile sheet ──
// Built-in default; the hub may set another name and picture (set by family in the app or on the admin page).
// Without internet the last known name stays and the built-in picture, so the screen never ends up empty.
const Profile = (() => {
  const DEFAULT = { name: 'Oma', photo: 'img/profiel/oma.jpg' };
  const CACHE = 'dagwijzer-profiel';
  let name = DEFAULT.name;

  function showName(newName) {
    const changed = $('profileName').textContent && $('profileName').textContent !== newName;
    $('profileButtonAvatar').textContent = $('profileAvatar').textContent = newName.charAt(0).toUpperCase();
    $('profileName').textContent = $('profileButtonName').textContent = newName;
    if (changed) [$('profileButtonAvatar'), $('profileButtonName'), $('profileAvatar'), $('profileName')].forEach(DW.zachtNieuw);
  }
  // Profile picture; the initial stays underneath in case the picture does not load
  function showPhoto(url) {
    const img = new Image();
    img.onload = () => {
      for (const avatar of [$('profileButtonAvatar'), $('profileAvatar')]) {
        const background = `url("${url}")`;
        if (avatar.style.backgroundImage === background) continue;  // the same picture: nothing moves
        const replaces = avatar.classList.contains('has-photo');  // a new picture replaces an old one: fade it in softly
        avatar.style.backgroundImage = background; avatar.classList.add('has-photo');
        if (replaces) DW.zachtNieuw(avatar);
      }
    };
    img.src = url;
  }

  let version = null, objectUrl = null;
  async function load() {
    if (!DW.HUB) return;
    try {
      const r = await DW.hubFetch('/api/tablet/profiel');
      if (!r.ok) return;
      const p = await r.json();
      if (p.versie === version) return;
      if (p.naam) { showName(String(p.naam)); localStorage.setItem(CACHE, JSON.stringify({ naam: p.naam })); }
      if (p.foto) {
        const b = await DW.hubFetch(`/api/tablet/profiel.jpg?v=${encodeURIComponent(String(p.versie))}`);
        if (!b.ok) return;
        const url = URL.createObjectURL(await b.blob());
        showPhoto(url);
        if (objectUrl) setTimeout(URL.revokeObjectURL, 5000, objectUrl);
        objectUrl = url;
      } else if (DEFAULT.photo) showPhoto(DEFAULT.photo);
      version = p.versie;
    } catch (e) { /* hub not reachable: keep what is shown */ }
  }

  try { const c = JSON.parse(localStorage.getItem(CACHE)); if (c && c.naam) name = String(c.naam); } catch (e) { /* no cache yet */ }
  showName(name);
  if (DEFAULT.photo) showPhoto(DEFAULT.photo);
  load();
  setInterval(load, 10 * 60000);  // safety net; a change on the hub comes at once as the command 'profiel'
  addEventListener('dw-profiel', () => { load(); });

  return { DEFAULT, showName, showPhoto, load };
})();
