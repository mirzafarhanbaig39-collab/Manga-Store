import { writeFile } from 'node:fs/promises';
import { fetchAniListCatalog } from '../src/services/anilist.js';
globalThis.window = { localStorage: { setItem() {} } };
const result = await fetchAniListCatalog({ fetchImpl: (_url, options) => fetch('https://graphql.anilist.co', options) });
const catalog = Object.fromEntries(Object.entries(result.catalog).map(([key, items]) => [key, items.map(({ tags, ...media }) => ({ ...media, description: media.description?.slice(0, 1500) }))]));
await writeFile('src/data/catalogSnapshot.json', JSON.stringify({ savedAt: result.savedAt, catalog }));
const slugs = ['one-piece','demon-slayer','solo-leveling','jujutsu-kaisen','naruto','attack-on-titan','bleach','chainsaw-man','blue-lock','death-note','dragon-ball','tokyo-revengers','my-hero-academia','black-clover','hunter-x-hunter','spy-x-family','vinland-saga','berserk'];
const slugById = Object.fromEntries([30013,87216,105398,101517,30011,53390,30012,105778,106130,30021,30042,102988,85486,86123,30026,108556,30642,30002].map((id,index) => [id, slugs[index]]));
for (let i = 0; i < result.catalog.curatedManga.length; i++) {
  const media = result.catalog.curatedManga[i];
  const image = await fetch(media.coverImage.large || media.coverUrl);
  if (!image.ok || !image.headers.get('content-type')?.startsWith('image/')) throw new Error('Cover download failed: ' + media.displayTitle);
  // Keep the remote source format; these files are Vite assets, not renamed conversions.
  const type = image.headers.get('content-type').includes('png') ? 'png' : 'jpg';
  await writeFile(`src/assets/series/${slugById[media.id]}.${type}`, Buffer.from(await image.arrayBuffer()));
  console.log('Saved cover:', media.displayTitle);
}
console.log('Snapshot feeds:', Object.fromEntries(Object.entries(catalog).map(([key, items]) => [key, items.length])));
