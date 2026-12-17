// Photos for the screens: picked from the camera roll or taken with the camera, then shown the way the screen
// will show them, to crop and move (lib/uitsnede.ts, app/uitsnede.tsx). What is sent is a JPEG of exactly that
// part: at most 1600 px for the slideshow and a birthday (like hub/publiek/foto-klaarmaken.js), 800 px for oma's
// photo. The phone's own crop tool is not used: on iOS it only crops square, and not with several photos at once.
import * as ImagePicker from 'expo-image-picker';

import { hub } from './api';
import type { Foto } from './types';
import { alsJpeg, type Bron, type Gekozen, snijBij } from './uitsnede';

const GEEN_CAMERA = 'De app mag de camera niet gebruiken. Zet het aan in de instellingen van je telefoon.';

/** Photos from the camera roll (several when `meer`) or one from the camera, as they are. */
async function kies(bron: 'rol' | 'camera', meer: boolean): Promise<Bron[]> {
  let r: ImagePicker.ImagePickerResult;
  if (bron === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error(GEEN_CAMERA);
    r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  } else {
    // The system photo picker needs no permission on iOS 14+ and Android 13+.
    r = await ImagePicker.launchImageLibraryAsync(
      meer ? { mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 20, quality: 1 } : { mediaTypes: ['images'], quality: 1 });
  }
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

/** Photos for the slideshow, each checked in the preview. `van` is the name the photo frame shows under them. */
export async function kiesFotos(bron: 'rol' | 'camera', van: string): Promise<Gekozen[]> {
  return snijBij(await kies(bron, true), 'fotolijst', van);
}

/** One photo to the slideshow, with the title and description typed in the preview. */
export async function stuurFoto(foto: Gekozen, van: string): Promise<Foto> {
  const j = await hub<{ foto: Foto }>('/api/beheer/fotos', {
    data: await alsJpeg(foto, 1600, 0.82), tekst: foto.tekst ?? '', beschrijving: foto.beschrijving ?? '', van,
  });
  return j.foto;
}

/**
 * The photo for one birthday, checked in the same preview as the slideshow (16:10), at most 1600 px.
 * Returns the data URL for POST /api/beheer/verjaardagen/foto, or null when cancelled.
 */
export async function kiesVerjaardagsfoto(bron: 'rol' | 'camera', naam = ''): Promise<string | null> {
  const [foto] = await snijBij(await kies(bron, false), 'verjaardag', '', naam);
  return foto ? alsJpeg(foto, 1600, 0.82) : null;
}

/**
 * Oma's profile photo: one photo, placed in a round window (always square, always full), made a JPEG of 800 px.
 * Returns the data URL for POST /api/beheer/profiel, or null when cancelled.
 */
export async function kiesProfielfoto(bron: 'rol' | 'camera'): Promise<string | null> {
  const [foto] = await snijBij(await kies(bron, false), 'profiel');
  return foto ? alsJpeg(foto, 800, 0.85) : null;
}
