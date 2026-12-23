// A picture the user picks from their own files. It is kept inside the settings file, which is
// written out whole each time something changes and sent to the tray menu too, so a photo straight
// from a camera is made smaller first.

/** The longest side, in pixels. More than any place in Glance draws a picture at. */
const LONGEST = 1280;
/** A file this small is kept exactly as it is, movement and all. */
const SMALL = 300 * 1024;

const asIs = (file: File) => new Promise<string>((yes, no) => {
  const r = new FileReader();
  r.onload = () => yes(String(r.result));
  r.onerror = () => no(r.error);
  r.readAsDataURL(file);
});

/** The picture as an address that holds all of it. */
export async function ownPicture(file: File): Promise<string> {
  if (file.size <= SMALL) return asIs(file);
  const from = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = from;
    await img.decode();
    const by = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * by));
    c.height = Math.max(1, Math.round(img.naturalHeight * by));
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    // WebP keeps see-through parts. Where the system cannot write it, this gives a PNG instead.
    const made = c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', 0.86);
    return made.length < file.size * 4 / 3 ? made : await asIs(file);
  } catch {
    return asIs(file); // a kind of picture that cannot be redrawn
  } finally {
    URL.revokeObjectURL(from);
  }
}
