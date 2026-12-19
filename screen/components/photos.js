// ── Family photos (sent on the admin page or through the family link): the list, and loading one into an image ──
const Photos = (() => {
  const CACHE = 'dagwijzer-fotos';
  // Only photos with a plain id (it goes into the address /api/tablet/foto/<id>.jpg); caption and sender are shown as text
  const valid = (list) => (Array.isArray(list) ? list : []).filter((p) => p && typeof p.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(p.id));
  let photos = [];
  try { photos = valid(JSON.parse(localStorage.getItem(CACHE))); } catch (e) { photos = []; }
  const store = () => { try { localStorage.setItem(CACHE, JSON.stringify(photos)); } catch (e) { /* full */ } };

  async function load() {
    if (!DW.HUB) return;
    try {
      const r = await DW.hubFetch('/api/tablet/fotos');
      if (!r.ok) return;
      photos = valid((await r.json()).fotos);
      store();
    } catch (e) { /* no internet: keep the last known list */ }
  }
  /** Forget a photo that was removed on this screen. */
  function remove(id) { photos = photos.filter((p) => p.id !== id); store(); }

  /** Load a photo into an <img> and wait until it is decoded. Photos come with the hub key, so they are fetched as a
   *  blob (the WebView keeps them in its cache: they never change). photo.birthday: a birthday photo. */
  async function showIn(img, photo) {
    const id = encodeURIComponent(photo.id);
    const r = await DW.hubFetch(photo.birthday ? `/api/tablet/verjaardag/${id}.jpg` : `/api/tablet/foto/${id}.jpg`);
    if (!r.ok) throw new Error('foto ' + r.status);
    const url = URL.createObjectURL(await r.blob());
    const previous = img.dataset.url;
    img.src = url; img.dataset.url = url;
    if (previous) URL.revokeObjectURL(previous);  // the image showed something else before: that photo can go
    if (img.decode) await img.decode(); else await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; });
  }

  load();
  setInterval(load, 10 * 60000);
  return { list: () => photos, load, remove, showIn };
})();
