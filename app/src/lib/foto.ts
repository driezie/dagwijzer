// Photos for the slideshow: picked from the camera roll or taken with the camera, made a JPEG of at most
// 1600 px (like hub/publiek/foto-klaarmaken.js) and sent as a data URL to /api/beheer/fotos.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { hub } from './api';
import type { Foto } from './types';

const MAX = 1600;

export async function kiesFotos(bron: 'rol' | 'camera'): Promise<ImagePicker.ImagePickerAsset[]> {
  if (bron === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error('De app mag de camera niet gebruiken. Zet het aan in de instellingen van je telefoon.');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    return r.canceled ? [] : r.assets;
  }
  // The system photo picker needs no permission on iOS 14+ and Android 13+.
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 20, quality: 1 });
  return r.canceled ? [] : r.assets;
}

/** A JPEG data URL of at most 1600 px on the long side, as the hub takes photos for the frame. */
async function alsJpeg(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  const groot = Math.max(asset.width, asset.height);
  if (groot > MAX) ctx.resize(asset.width >= asset.height ? { width: MAX } : { height: MAX });
  const beeld = await ctx.renderAsync();
  const uit = await beeld.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  if (!uit.base64) throw new Error('De foto kon niet klaargemaakt worden.');
  return `data:image/jpeg;base64,${uit.base64}`;
}

export async function stuurFoto(asset: ImagePicker.ImagePickerAsset, van: string, tekst = ''): Promise<Foto> {
  const j = await hub<{ foto: Foto }>('/api/beheer/fotos', { data: await alsJpeg(asset), tekst, van });
  return j.foto;
}

/**
 * The photo for one birthday: one photo, not cropped (the frame shows it whole), at most 1600 px.
 * Returns the data URL for POST /api/beheer/verjaardagen/foto, or null when cancelled.
 */
export async function kiesVerjaardagsfoto(bron: 'rol' | 'camera'): Promise<string | null> {
  const opties: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  let r: ImagePicker.ImagePickerResult;
  if (bron === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error('De app mag de camera niet gebruiken. Zet het aan in de instellingen van je telefoon.');
    r = await ImagePicker.launchCameraAsync(opties);
  } else r = await ImagePicker.launchImageLibraryAsync(opties);
  const a = r.canceled ? null : r.assets[0];
  return a ? alsJpeg(a) : null;
}

/**
 * Oma's profile photo: one photo, cropped square in the system picker, made a JPEG of 800 px.
 * Returns the data URL for POST /api/beheer/profiel, or null when cancelled.
 */
export async function kiesProfielfoto(bron: 'rol' | 'camera'): Promise<string | null> {
  const opties: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
  let r: ImagePicker.ImagePickerResult;
  if (bron === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new Error('De app mag de camera niet gebruiken. Zet het aan in de instellingen van je telefoon.');
    r = await ImagePicker.launchCameraAsync(opties);
  } else r = await ImagePicker.launchImageLibraryAsync(opties);
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.min(a.width, a.height) > 800) ctx.resize(a.width <= a.height ? { width: 800 } : { height: 800 });
  const uit = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!uit.base64) throw new Error('De foto kon niet klaargemaakt worden.');
  return `data:image/jpeg;base64,${uit.base64}`;
}
