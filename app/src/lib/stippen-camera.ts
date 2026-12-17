// Reads the frame's dot code with the camera that the app already has (expo-camera, in build 8 and in Expo Go):
// a quiet photo about twice a second, decoded in JavaScript and read by lib/stippencode. A live frame processor
// (VisionCamera) would be smoother, but needs a new build; this works without one.
import type { CameraView } from 'expo-camera';
import { decode } from 'jpeg-js';

import { leesStippen } from '@/lib/stippencode';

/** A photo size sharp enough for the dots and still quick to decode: about 1280 to 1600 pixels on the long side. */
export function kiesFotoMaat(maten: string[]): string | undefined {
  let best: { maat: string; lang: number } | undefined;
  for (const maat of maten) {
    const r = /^(\d+)x(\d+)$/.exec(maat);
    if (!r) continue;
    const lang = Math.max(Number(r[1]), Number(r[2]));
    if (lang < 960 || lang > 2000) continue;
    if (!best || Math.abs(lang - 1400) < Math.abs(best.lang - 1400)) best = { maat, lang };
  }
  return best?.maat;
}

function naarBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/^data:[^,]*,/, ''));
  const uit = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) uit[i] = bin.charCodeAt(i);
  return uit;
}

/** Takes one quiet photo and looks for the dot code in it: the 8-character code, or null. */
export async function leesUitFoto(cam: CameraView): Promise<string | null> {
  const t0 = Date.now();
  const foto = await cam.takePictureAsync({ base64: true, quality: 0.7, skipProcessing: true, shutterSound: false, exif: false });
  if (!foto?.base64) return null;
  const t1 = Date.now();
  // Never more than about 13 megapixels: a phone that ignores the photo size still decodes, only slower
  const beeld = decode(naarBytes(foto.base64), { useTArray: true, formatAsRGBA: false, maxResolutionInMP: 13, maxMemoryUsageInMB: 200 });
  const t2 = Date.now();
  const uit = leesStippen({ data: beeld.data, breedte: beeld.width, hoogte: beeld.height, kanalen: 3 });
  if (__DEV__) console.log(`stippen ${beeld.width}x${beeld.height}: foto ${t1 - t0} ms, jpeg ${t2 - t1} ms, lezen ${Date.now() - t2} ms, ${uit ? uit.code : 'niets'}`);
  return uit?.code ?? null;
}
