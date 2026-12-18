const seriesArtFiles = import.meta.glob("../assets/series/*.{png,jpg,jpeg,webp,avif}", {
  eager: true,
  import: "default",
  query: "?url",
});

export const seriesArt = Object.fromEntries(
  Object.entries(seriesArtFiles).map(([path, url]) => [
    path.split("/").pop().replace(/\.(png|jpe?g|webp|avif)$/i, ""),
    url,
  ]),
);

export function getSeriesImage(series, coverKey = series.coverKey) {
  return seriesArt[coverKey] || seriesArt[series.coverKey] || series.posterUrl;
}

const titleAliases = {
  onepiece: "one-piece", demonslayer: "demon-slayer", demonslayerkimetsunoyaiba: "demon-slayer", kimetsunoyaiba: "demon-slayer",
  sololeveling: "solo-leveling", nahonjamanlevelup: "solo-leveling", jujutsukaisen: "jujutsu-kaisen", naruto: "naruto",
  attackontitan: "attack-on-titan", shingekinokyojin: "attack-on-titan", bleach: "bleach", chainsawman: "chainsaw-man",
  bluelock: "blue-lock", deathnote: "death-note", dragonball: "dragon-ball", tokyorevengers: "tokyo-revengers",
  myheroacademia: "my-hero-academia", bokunoheroacademia: "my-hero-academia", blackclover: "black-clover",
  hunterxhunter: "hunter-x-hunter", hunterhunter: "hunter-x-hunter", spyxfamily: "spy-x-family", spyfamily: "spy-x-family",
  vinlandsaga: "vinland-saga", berserk: "berserk",
};
export function getLocalCover(media) {
  for (const title of [media.displayTitle, ...Object.values(media.title || {})]) {
    const key = titleAliases[(title || "").toLowerCase().replace(/[^a-z0-9]/g, "")];
    if (key && seriesArt[key]) return seriesArt[key];
  }
  return null;
}
