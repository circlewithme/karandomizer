// Calcule à l'avance l'ambiance des chansons des playlists Deezer proposées dans le mode soirée,
// avec exactement les mêmes règles que l'appli (ReccoBeats + Wikipédia), et écrit site/ambiances-deezer.js.
// Ainsi, dans l'appli, les ambiances de ces playlists sont connues tout de suite.
// Lancer (prend 20 à 40 minutes, l'outil reprend là où il s'était arrêté) :
//   NODE_USE_ENV_PROXY=1 node outils/ambiances-deezer.cjs
// Si Wikipédia refuse les demandes (erreur 429, fréquent depuis un serveur), ajouter SANS_WIKI=1 :
// seule la mesure ReccoBeats est utilisée (un peu moins précis pour repérer les ballades).
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const APP = fs.readFileSync(path.join(ROOT, "site/app.js"), "utf8");
const OUT = path.join(ROOT, "site/ambiances-deezer.js");
const WORK = path.join(__dirname, ".ambiances-en-cours.json"); // reprise après interruption (non publié)

// on reprend les fonctions de l'appli telles quelles, pour que les clés et les règles soient identiques
const grab = (re) => { const m = APP.match(re); if (!m) throw new Error("introuvable : " + re); return m[0]; };
eval(grab(/function norm\(t\)\{[^\n]*\}/));
eval(grab(/const VERSION_RE=[^\n]*/).replace(/^const /, "global."));
eval(grab(/function stripVersions\(t\)\{[\s\S]*?\n\}/));
eval(grab(/function sameArtist\(a,list\)\{[^\n]*\}/));
eval(grab(/const BALLAD=[^\n]*/).replace(/^const /, "global."));
const DZ = [...grab(/const DZ_PLAYLISTS=\[[\s\S]*?\n\];/).matchAll(/\['(\d+)','([^']*)'\]/g)].map((m) => m[1]);
const mkey = (r) => norm(r.title) + "|" + norm(r.artist);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJSON(url) {
  for (let k = 0; k < 8; k++) {
    let r;
    try { r = await fetch(url); } catch { await pause(5000 * (k + 1)); continue; }
    if (r.status === 429 || r.status === 503) { await pause(Math.min(60, +(r.headers.get("retry-after") || 0) || 5 * (k + 1)) * 1000); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("http " + r.status);
    const d = await r.json();
    if (d && d.error && /quota/i.test(d.error.message || "")) { await pause(5000); continue; }
    return d;
  }
  throw new Error("trop de demandes");
}
async function rbFeatures(title, artist) {
  const t = norm(stripVersions(title));
  for (let page = 0; page < 2; page++) {
    const d = await getJSON("https://api.reccobeats.com/v1/track/search?" + new URLSearchParams({ searchText: stripVersions(title), size: 50, page }));
    const list = (d && d.content) || [];
    if (!list.length) break;
    const hit = list.find((x) => norm(x.trackTitle) === t && sameArtist(artist, (x.artists || []).map((a) => a.name)));
    if (hit) return getJSON("https://api.reccobeats.com/v1/track/" + encodeURIComponent(hit.id) + "/audio-features");
    await pause(250);
  }
  return null;
}
async function wpBallad(title, artist) {
  for (const host of ["en", "fr"]) {
    const d = await getJSON("https://" + host + ".wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", list: "search", srsearch: stripVersions(title) + " " + artist + (host === "en" ? " song" : " chanson"), srlimit: 5, format: "json", formatversion: 2, origin: "*" }));
    const t = norm(stripVersions(title)), hit = ((d && d.query && d.query.search) || []).find((h) => norm(h.title).includes(t));
    if (!hit) continue;
    const c = await getJSON("https://" + host + ".wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", prop: "categories", titles: hit.title, cllimit: "max", clshow: "!hidden", format: "json", formatversion: 2, origin: "*" }));
    const cats = ((((c && c.query && c.query.pages) || [])[0]) || {}).categories || [];
    return { found: true, ballad: cats.some((x) => BALLAD.test(x.title)) };
  }
  return { found: false, ballad: false };
}
async function moodOf(title, artist) {
  const f = await rbFeatures(title, artist);
  let w = { found: false, ballad: false };
  if (!process.env.SANS_WIKI) try { w = await wpBallad(title, artist); } catch {}
  if (w.ballad && (!f || f.energy < 0.85)) return "doux";
  if (!f) return "";
  if (f.energy < 0.55) return "doux";
  return f.danceability >= 0.6 ? "festif" : "energie";
}
(async () => {
  let done = {};
  try { done = JSON.parse(fs.readFileSync(WORK, "utf8")); } catch {}
  const songs = new Map(), meta = {};
  for (const id of DZ) {
    const m = await getJSON(`https://api.deezer.com/playlist/${id}`);
    meta[id] = { pic: String((m && m.picture_medium) || ""), n: +(m && m.nb_tracks) || 0 };
    for (let idx = 0, total = 1; idx < total && idx < 400; idx += 100) {
      const d = await getJSON(`https://api.deezer.com/playlist/${id}/tracks?limit=100&index=${idx}`);
      total = +d.total || 0;
      for (const t of d.data || []) {
        if (t.readable === false) continue;
        const title = stripVersions(String(t.title_short || t.title || "")).trim(), artist = String((t.artist && t.artist.name) || "").trim();
        if (title && artist) songs.set(mkey({ title, artist }), { title, artist });
      }
      await pause(300);
    }
  }
  const todo = [...songs.entries()].filter(([k]) => !(k in done));
  console.log(`${songs.size} chansons dans ${DZ.length} playlists, ${todo.length} à analyser.`);
  let n = 0;
  for (const [k, s] of todo) {
    try { done[k] = await moodOf(s.title, s.artist); } catch (e) { console.log("  échec", s.title, "—", e.message); continue; }
    if (++n % 20 === 0) { fs.writeFileSync(WORK, JSON.stringify(done)); console.log(`  ${n}/${todo.length}`); }
    await pause(200);
  }
  fs.writeFileSync(WORK, JSON.stringify(done));
  // les chansons sans ambiance trouvée sont gardées avec "" : l'appli ne les réanalyse pas
  const keep = Object.fromEntries(Object.entries(done).filter(([k]) => songs.has(k)).sort());
  fs.writeFileSync(OUT, "/* Ambiances calculées à l'avance pour les chansons des playlists Deezer du mode soirée\n   (outils/ambiances-deezer.cjs, mêmes règles que l'appli). Clé : titre|artiste normalisés. */\nwindow.KARA_DZ_MOODS=" + JSON.stringify(keep) + ";\n/* pochette et nombre de titres de chaque playlist */\nwindow.KARA_DZ_META=" + JSON.stringify(meta) + ";\n");
  const c = Object.values(keep).filter(Boolean);
  console.log(`Écrit : ${c.length} ambiances (danse ${c.filter((x) => x === "festif").length}, envoie ${c.filter((x) => x === "energie").length}, émotion ${c.filter((x) => x === "doux").length}) ; ${songs.size - c.length} sans ambiance trouvée.`);
})();
