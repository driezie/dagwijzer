// Prepares a photo in the browser before it goes to the hub: turned upright, at most 1600 px, JPEG.
// Used by the admin page and the family page (stuur.html). Keeps the frame light and the upload small.
window.fotoKlaarmaken = async function fotoKlaarmaken(bestand, max = 1600) {
  let beeld;
  try {
    // from-image: honour the phone's rotation (EXIF), so a portrait photo does not end up on its side
    beeld = await createImageBitmap(bestand, { imageOrientation: 'from-image' });
  } catch (e) {
    beeld = await new Promise((ok, fout) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => fout(new Error('Deze foto kan de browser niet openen. Probeer een JPG of PNG.'));
      img.src = URL.createObjectURL(bestand);
    });
  }
  const b = beeld.width, h = beeld.height;
  if (!b || !h) throw new Error('Deze foto is leeg.');
  const schaal = Math.min(1, max / Math.max(b, h));
  const doek = document.createElement('canvas');
  doek.width = Math.round(b * schaal); doek.height = Math.round(h * schaal);
  const ctx = doek.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, doek.width, doek.height);  // transparent PNG: white, not black
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(beeld, 0, 0, doek.width, doek.height);
  if (beeld.close) beeld.close();
  return doek.toDataURL('image/jpeg', 0.85);
};
