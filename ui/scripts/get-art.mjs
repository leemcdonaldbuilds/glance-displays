// Fetches the scene pictures from Unsplash into public/art.
//
//   set UNSPLASH_ACCESS_KEY=<your key>     (free, from https://unsplash.com/developers)
//   node scripts/get-art.mjs
//
// Each use case gets a few pictures, so a scene can be told apart at a glance. The photographer
// is recorded in public/art/index.json and shown when you hover a picture in the app.
import { mkdir, writeFile } from 'node:fs/promises';

const key = process.env.UNSPLASH_ACCESS_KEY;
if (!key) { console.error('Set UNSPLASH_ACCESS_KEY first. A free key comes from https://unsplash.com/developers'); process.exit(1); }

const USES = [
  ['gaming', 'Gaming', 'gaming setup neon'],
  ['couch', 'Couch and TV', 'living room tv night'],
  ['film', 'Film night', 'home cinema projector'],
  ['work', 'Work', 'tidy desk monitor workspace'],
  ['code', 'Coding', 'code on screen dark'],
  ['calls', 'Calls', 'video call laptop'],
  ['create', 'Making things', 'video editing music studio desk'],
  ['focus', 'Focus', 'minimal desk lamp night'],
  ['sim', 'Racing and flight', 'sim racing rig'],
  ['present', 'Presenting', 'conference room screen'],
];
const EACH = 3;
const api = (path) => fetch('https://api.unsplash.com' + path, { headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' } });

await mkdir('public/art', { recursive: true });
const index = [];
for (const [id, label, query] of USES) {
  const found = await api(`/search/photos?query=${encodeURIComponent(query)}&orientation=landscape&content_filter=high&per_page=${EACH}`);
  if (!found.ok) { console.error(`${label}: Unsplash said ${found.status}`); continue; }
  const { results } = await found.json();
  for (const [n, photo] of results.entries()) {
    const picture = await fetch(`${photo.urls.raw}&w=640&h=360&fit=crop&q=70&fm=jpg`);
    if (!picture.ok) continue;
    const file = `${id}-${n + 1}.jpg`;
    await writeFile(`public/art/${file}`, Buffer.from(await picture.arrayBuffer()));
    await api(new URL(photo.links.download_location).pathname + new URL(photo.links.download_location).search); // Unsplash asks to be told about each download
    index.push({ use: id, label, src: `/art/${file}`, by: photo.user.name, link: photo.links.html });
    console.log(file, 'by', photo.user.name);
  }
}
await writeFile('public/art/index.json', JSON.stringify(index, null, 1));
console.log(`${index.length} pictures saved`);
