// Scene pictures for the phone page. The window makes a small copy of each one and hands it to the
// network side, which gives it only to a device that has the key.
import type { Scene } from './data';
import { mark } from './machines';

/** Three pixels for each one the phone's row is wide. About 15 KB each. */
const WIDE = 300;
export interface PhonePic { v: string; bytes: number[] }
const made = new Map<string, Promise<PhonePic | null>>(); // by where the picture comes from

async function make(src: string): Promise<PhonePic | null> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const by = Math.min(1, WIDE / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * by)); c.height = Math.max(1, Math.min(WIDE * 2, Math.round(img.naturalHeight * by)));
    const g = c.getContext('2d')!;
    g.fillStyle = '#1c1c1c'; g.fillRect(0, 0, c.width, c.height); // a JPEG has no see-through parts
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, Math.round(img.naturalWidth * by), Math.round(img.naturalHeight * by));
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.82));
    return blob && { v: mark(src), bytes: [...new Uint8Array(await blob.arrayBuffer())] };
  } catch { return null; } // a picture that will not open: the phone shows an icon
}

/** A small copy for every scene that has a picture. Each picture is only worked on once. */
export async function phonePics(scenes: Scene[]): Promise<({ scene: string } & PhonePic)[]> {
  const src = (s: Scene) => (s.art?.kind === 'image' ? s.art.src : '');
  for (const old of made.keys()) if (!scenes.some(s => src(s) === old)) made.delete(old);
  const all = await Promise.all(scenes.filter(src).map(async s => {
    if (!made.has(src(s))) made.set(src(s), make(src(s)));
    const p = await made.get(src(s))!;
    return p && { scene: s.id, ...p };
  }));
  return all.filter(p => !!p);
}
