// Crop and move a photo before it goes to the screens (wish of Jelte, 17 December 2026). After choosing or
// taking photos, the app shows each one the way a screen will show it (app/uitsnede.tsx): the photo frame is a
// landscape screen of 1280 x 800 that shows every photo whole on black (screen/components/slideshow.css, `.slideshow .photo { object-fit: contain }`),
// oma's photo is round. What you see is what is sent: the app crops the photo to exactly that part and makes the
// usual JPEG of it. The hub and the screens stay as they are; they only get a photo that is already cropped.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { router } from 'expo-router';
import { Platform } from 'react-native';

/** Where the photo goes. Decides the shape of the preview and the words on its buttons. */
export type Doel = 'fotolijst' | 'verjaardag' | 'profiel';
/** 'scherm': the photo frame, 16:10, the whole photo fits and black fills the rest. 'rond': oma's round photo, always full. */
export type Vorm = 'scherm' | 'rond';
export const vormVan = (doel: Doel): Vorm => (doel === 'profiel' ? 'rond' : 'scherm');

/** The photo frame's screen (Denver Frameo 10.1 inch, landscape). */
export const SCHERM = { breed: 1280, hoog: 800 } as const;

/** A photo on the phone and its size in pixels, upright. */
export type Bron = { uri: string; width: number; height: number };
/** A part of a photo, in that photo's own pixels. */
export type Deel = { x: number; y: number; breed: number; hoog: number };
/** One photo to send: `deel` is the part to keep, null for the whole photo. */
/** A photo to send: the part to keep, and for the slideshow its title (tekst) and description. */
export type Gekozen = { bron: Bron; deel: Deel | null; tekst?: string; beschrijving?: string };

type Verzoek = { fotos: Bron[]; doel: Doel; van: string; naam: string; klaar: (gekozen: Gekozen[]) => void };
let verzoek: Verzoek | null = null;

/**
 * Show the photos one by one in the preview, where they can be cropped and moved. Resolves with the photos to
 * send (in the same order; skipped ones left out), or with an empty list when cancelled.
 * `van` is the name the photo frame shows under a photo ("Van Sanne"); `naam` the person of a birthday photo.
 */
export async function snijBij(fotos: Bron[], doel: Doel, van = '', naam = ''): Promise<Gekozen[]> {
  if (!fotos.length) return [];
  verzoek?.klaar([]); // an older preview still open: it stops
  // iOS answers while the photo picker is still sliding away; a new screen can only come up once it is gone.
  if (Platform.OS === 'ios') await new Promise((r) => setTimeout(r, 450));
  return new Promise((resolve) => {
    const eigen: Verzoek = {
      fotos, doel, van, naam,
      klaar: (gekozen) => { if (verzoek === eigen) verzoek = null; resolve(gekozen); },
    };
    verzoek = eigen;
    router.push('/uitsnede');
  });
}

/** The open request, for the preview screen. */
export const huidigVerzoek = () => verzoek;

/** Largest side of the copy the preview works on: room to zoom in and still send 1600 px. */
const WERK_MAX = 3200;

/**
 * An upright JPEG copy of the photo, at most 3200 px. The preview shows this copy and the crop is measured on it,
 * so what the preview shows and what is cut always match (whatever rotation the original file carries).
 */
export async function werkkopie(bron: Bron): Promise<Bron> {
  const ctx = ImageManipulator.manipulate(bron.uri);
  if (Math.max(bron.width, bron.height) > WERK_MAX) ctx.resize(bron.width >= bron.height ? { width: WERK_MAX } : { height: WERK_MAX });
  const beeld = await ctx.renderAsync();
  const uit = await beeld.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  return { uri: uit.uri, width: uit.width, height: uit.height };
}

/**
 * The photo as a JPEG data URL: the chosen part only, at most `max` px on its long side.
 * Photo frame and birthday: 1600 px (like hub/publiek/foto-klaarmaken.js). Oma's photo: 800 px.
 */
export async function alsJpeg({ bron, deel }: Gekozen, max: number, kwaliteit: number): Promise<string> {
  const ctx = ImageManipulator.manipulate(bron.uri);
  let breed = bron.width, hoog = bron.height;
  if (deel) {
    ctx.crop({ originX: deel.x, originY: deel.y, width: deel.breed, height: deel.hoog });
    breed = deel.breed; hoog = deel.hoog;
  }
  if (Math.max(breed, hoog) > max) ctx.resize(breed >= hoog ? { width: max } : { height: max });
  const uit = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: kwaliteit, base64: true });
  if (!uit.base64) throw new Error('De foto kon niet klaargemaakt worden.');
  return `data:image/jpeg;base64,${uit.base64}`;
}

/* ---------- Geometry of the preview (also used on the UI thread, hence 'worklet') ----------
 * The window (kader) is the screen in the preview, kw x kh points. The photo (bw x bh pixels) is drawn at
 * `schaal` points per pixel, its middle `tx`, `ty` points away from the middle of the window. */

/** Smallest and largest zoom. 'scherm' starts with the whole photo in view; 'rond' is always full. */
export function grenzen(vorm: Vorm, kw: number, kh: number, bw: number, bh: number) {
  'worklet';
  const past = Math.min(kw / bw, kh / bh);
  const vult = Math.max(kw / bw, kh / bh);
  return { past, vult, min: vorm === 'rond' ? vult : past, max: vult * 4 };
}

/**
 * Keep the photo where the screen would put it: larger than the window, no edge may come inside; smaller than the
 * window, it sits in the middle (the photo frame centres a photo that does not fill it).
 */
export function klem(t: number, schaal: number, kader: number, beeld: number) {
  'worklet';
  const over = (beeld * schaal - kader) / 2;
  return over <= 0 ? 0 : Math.min(over, Math.max(-over, t));
}

/** The part of the photo inside the window, in the photo's pixels; null when that is the whole photo. */
export function deelIn(kw: number, kh: number, bw: number, bh: number, schaal: number, tx: number, ty: number): Deel | null {
  const links = kw / 2 + tx - (bw * schaal) / 2;
  const boven = kh / 2 + ty - (bh * schaal) / 2;
  const x0 = Math.max(0, Math.round((Math.max(0, links) - links) / schaal));
  const y0 = Math.max(0, Math.round((Math.max(0, boven) - boven) / schaal));
  const x1 = Math.min(bw, Math.round((Math.min(kw, links + bw * schaal) - links) / schaal));
  const y1 = Math.min(bh, Math.round((Math.min(kh, boven + bh * schaal) - boven) / schaal));
  if (x0 <= 1 && y0 <= 1 && x1 >= bw - 1 && y1 >= bh - 1) return null;
  return { x: x0, y: y0, breed: Math.max(1, x1 - x0), hoog: Math.max(1, y1 - y0) };
}

/**
 * True when the photo will look soft: on the photo frame one pixel of the photo would become more than 1.6 pixels
 * of the screen; for oma's photo the kept part is under 300 px.
 */
export function wordtVaag(vorm: Vorm, kw: number, schaal: number, bw: number, bh: number) {
  if (vorm === 'rond') return Math.min(bw, bh, kw / schaal) < 300;
  return (schaal * SCHERM.breed) / kw > 1.6;
}
