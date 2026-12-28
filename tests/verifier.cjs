// Vérifications automatiques de Kararoulette.
//
// Lancer depuis le dossier du projet :   npm test
// Il faut : `npm install` une fois, Playwright + Chromium, Java, et l'outil Firebase (npm install -g firebase-tools).
//
// Ce script :
//  1. démarre un petit serveur local qui sert le dossier site/, et le simulateur Firebase
//     (comptes + catalogue en ligne, avec les vraies règles d'accès de firestore.rules ; rien n'est envoyé à Google) ;
//  2. ouvre l'appli dans un navigateur invisible, au format téléphone ;
//  3. simule iTunes, ReccoBeats et Wikipédia (aucun appel réel à Internet) ;
//  4. joue les scénarios importants et affiche ✓ ou ✗ pour chacun.
// Le script s'arrête avec un code d'erreur si une vérification échoue.

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawn, spawnSync } = require("node:child_process");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  // KARA_LIST n'a besoin ni de navigateur ni de Playwright : il affiche seulement les noms.
  if (!process.env.KARA_LIST) {
    console.error("Playwright n'est pas installé sur cette machine (npm install -g playwright, puis npx playwright install chromium).");
    process.exit(2);
  }
}

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "site");
const PROJECT = "demo-kararoulette"; // « demo- » : le simulateur fonctionne sans aucun vrai projet Firebase
const FB_DIR = path.join(ROOT, "node_modules", "firebase");
const FB_VER = require(path.join(FB_DIR, "package.json")).version;
const KARA_TEST = { emulator: true, ytKey: "", ytAuto: "aaaaaaaaaa1", config: { apiKey: "demo-key", authDomain: PROJECT + ".firebaseapp.com", projectId: PROJECT, appId: "demo" } };
const SHOTS_DIR = process.env.KARA_SHOTS || "";
// faux lecteur YouTube (les tests peuvent le remplacer par un autre avec ctx.route)
const FAKE_YT = `<p>vidéo</p><script>
  const auto = new URLSearchParams(location.search).get("autoplay") === "1";
  let st = auto ? 1 : -1, t = 0, mu = false, dur = 180;
  const send = (o) => parent.postMessage(JSON.stringify(o), "*");
  addEventListener("message", (e) => {
    const d = JSON.parse(e.data);
    if (d.event === "listening") send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } });
    if (d.event === "command") {
      if (d.func === "pauseVideo") st = 2;
      if (d.func === "playVideo") st = 1;
      if (d.func === "seekTo") t = d.args[0];
      if (d.func === "mute") mu = true;
      if (d.func === "unMute") mu = false;
      send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } });
      send({ event: "onStateChange", info: st });
    }
  });
  window.__ytSet = (o) => { if ("st" in o) st = o.st; if ("t" in o) t = o.t; if ("dur" in o) dur = o.dur; send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } }); send({ event: "onStateChange", info: st }); };
  window.__ytGet = () => ({ st, t, dur, mu });
</script>`;
async function ytFrame(page) {
  await page.waitForSelector("#player iframe", { state: "attached" });
  const end = Date.now() + 6000;
  for (;;) {
    const f = page.frames().find((fr) => /youtube-nocookie\.com/.test(fr.url()));
    if (f) return f;
    if (Date.now() > end) throw new Error("faux lecteur YouTube introuvable");
    await new Promise((r) => setTimeout(r, 100));
  }
}
async function ytSet(page, o) {
  const f = await ytFrame(page);
  await f.evaluate((x) => window.__ytSet(x), o);
}
async function ytGet(page) {
  const f = await ytFrame(page);
  return f.evaluate(() => window.__ytGet());
}
async function ytError(page, id) {
  let f = null;
  const end = Date.now() + 4000;
  for (;;) {
    f = page.frames().find((fr) => /youtube-nocookie\.com/.test(fr.url()) && (!id || fr.url().includes(id)));
    if (f) break;
    if (Date.now() > end) throw new Error("faux lecteur YouTube introuvable");
    await new Promise((r) => setTimeout(r, 100));
  }
  await f.evaluate(() => parent.postMessage(JSON.stringify({ event: "onError", info: 150 }), "*"));
}
const FS = "http://127.0.0.1:8080";
const AUTH = "http://127.0.0.1:9099";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };

// ---------- Chansons de départ ----------
const SEED = {
  s1: { title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01" },
  s2: { title: "Le Lion est mort ce soir", artist: "Pow Wow", year: 1992, style: "Variété française", diff: 1, lang: "fr", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-02" },
  s3: { title: "Highway to Hell", artist: "AC/DC", year: 1979, style: "Rock", diff: 3, lang: "en", mood: "energie", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-03" },
  s4: { title: "Zombie", artist: "The Cranberries", year: 1994, style: "Rock", diff: 2, lang: "en", mood: "energie", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-04" },
  s5: { title: "Hallelujah", artist: "Leonard Cohen", year: 1984, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-05" },
  s6: { title: "Ne me quitte pas", artist: "Jacques Brel", year: 1959, style: "Variété française", diff: 3, lang: "fr", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "https://www.youtube.com/watch?v=exemple", fav: true, sung: 2, added: "2026-01-06" },
};

const SEED_TITLES = Object.fromEntries(Object.entries(SEED).map(([k, v]) => [k, v.title]));

// ---------- Simulateur Firebase + petit serveur local ----------
async function startEmulators() {
  const proc = spawn("firebase", ["emulators:start", "--project", PROJECT], { cwd: ROOT, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  proc.stdout.on("data", (d) => (log += d));
  proc.stderr.on("data", (d) => (log += d));
  proc.on("error", (e) => (log += String(e)));
  const end = Date.now() + 90000;
  for (;;) {
    try {
      await fetch(AUTH + "/");
      await fetch(FS + "/");
      break;
    } catch {}
    if (proc.exitCode !== null || Date.now() > end) {
      console.error("Le simulateur Firebase n'a pas démarré (il faut Java et `npm install -g firebase-tools`).\n" + log.slice(-1500));
      process.exit(2);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return () => {
    try { process.kill(-proc.pid, "SIGTERM"); } catch {}
    // Windows ne connaît pas les groupes de processus : sans taskkill, le simulateur (et son Java) restait allumé
    // après le test et bloquait le port 8080 de la fois suivante.
    if (process.platform === "win32") { try { spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"]); } catch {} }
  };
}
async function resetEmulators() {
  await fetch(`${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
}
// Lit un catalogue directement dans le simulateur (sans passer par les règles) : { id: chanson } ou null.
async function onlineSongs(uid) {
  const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/catalogues/${uid}`, { headers: { Authorization: "Bearer owner" } });
  if (r.status === 404) return null;
  const d = await r.json();
  const f = (((d.fields || {}).songs || {}).mapValue || {}).fields || {};
  return Object.fromEntries(Object.entries(f).map(([id, v]) => [id, Object.fromEntries(Object.entries((v.mapValue || {}).fields || {}).map(([k, x]) => [k, Object.values(x)[0]]))]));
}

// écrit seulement le champ avatar d'un profil directement dans le simulateur (sans passer par l'appli)
async function setProfileAvatar(uid, avatar) {
  await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/profils/${uid}?updateMask.fieldPaths=avatar&currentDocument.exists=true`, {
    method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { avatar: { stringValue: avatar } } }),
  });
}
// lit un document brut dans le simulateur (sans passer par les règles) : { champ: valeur } ou null
async function rawDoc(chemin) {
  const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/${chemin}`, { headers: { Authorization: "Bearer owner" } });
  if (r.status === 404) return null;
  const d = await r.json();
  return Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, Object.values(x)[0]]));
}

async function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const file = path.join(SITE, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
    if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end("introuvable");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(fs.readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, ok));
  return { base: `http://localhost:${server.address().port}/`, async stop() { server.close(); } };
}

// ---------- Faux iTunes / ReccoBeats / Wikipédia ----------
const ITUNES = {
  africa: [{ trackName: "Africa", artistName: "Toto", releaseDate: "1982-04-08T07:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/test/100x100bb.jpg" }],
};

let browser, dzQuota = 0;
const problems = []; // erreurs de la page, toutes vérifications confondues

async function newPhone(base, seed, testOptions, ctxOptions) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", acceptDownloads: true, locale: "fr-FR", ...(ctxOptions || {}) });
  await ctx.route("https://itunes.apple.com/**", (route) => {
    const u = new URL(route.request().url());
    const term = (u.searchParams.get("term") || "").toLowerCase();
    const key = Object.keys(ITUNES).find((k) => term.includes(k));
    const results = key && u.searchParams.get("attribute") !== "artistTerm" ? ITUNES[key] : [];
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` });
  });
  // Les pochettes ne chargent pas : l'appli doit afficher l'initiale du titre à la place.
  await ctx.route("https://*.mzstatic.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  await ctx.route("https://api.reccobeats.com/**", (route) => route.fulfill({ contentType: "application/json", body: '{"content":[]}' }));
  await ctx.route("https://*.wikipedia.org/**", (route) => route.fulfill({ contentType: "application/json", body: '{"query":{"search":[]}}' }));
  await ctx.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
  // faux Deezer (JSONP) : une playlist « Karaoke Hits », et une recherche qui trouve une playlist Disney
  await ctx.route("https://api.deezer.com/**", (route) => {
    const u = new URL(route.request().url()), cb = u.searchParams.get("callback");
    const tr = (t, a) => ({ readable: true, title_short: t, artist: { name: a }, album: { cover_medium: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg" } });
    let d = { data: [], total: 0 };
    if (u.pathname === "/playlist/7280809544/tracks") d = { data: [tr("Halo", "Beyoncé"), tr("Take on Me", "a-ha"), tr("Halo", "Beyoncé")], total: 3 };
    // la première demande de la playlist Disney reçoit « Quota limit exceeded » : l'appli doit patienter et réessayer
    else if (u.pathname === "/playlist/555/tracks") d = (dzQuota = (dzQuota || 0) + 1) === 1 ? { error: { type: "Exception", message: "Quota limit exceeded", code: 4 } } : { data: [tr("Libérée, délivrée", "Anaïs Delva"), tr("Hakuna Matata", "Jimmy Cliff")], total: 2 };
    else if (u.pathname === "/search") {
      // recherche d'un extrait : on renvoie le titre demandé avec un lien d'extrait
      const q = u.searchParams.get("q") || "", t = (q.match(/track:"([^"]*)"/) || [])[1] || q, a = (q.match(/artist:"([^"]*)"/) || [])[1] || "";
      d = { data: [{ title_short: t, artist: { name: a }, preview: "https://cdnt-preview.dzcdn.net/test-extrait.mp3" }] };
    }
    else if (u.pathname === "/search/playlist") d = { data: [{ id: 555, title: "Disney Hits", nb_tracks: 40, user: { name: "Deezer Editor" }, picture_medium: "" }, { id: 556, title: "trop courte", nb_tracks: 3, user: { name: "x" } }] };
    // fiche d'un titre / d'un album (complément d'iTunes pendant l'import) : année et genre
    else if (/^\/track\/\d+$/.test(u.pathname)) d = { id: +u.pathname.split("/")[2], release_date: "1972-05-01", album: { id: 9001, cover_medium: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg" } };
    else if (/^\/album\/\d+$/.test(u.pathname)) d = { id: +u.pathname.split("/")[2], genres: { data: [{ name: "Vocal" }] } };
    route.fulfill({ contentType: "text/javascript", body: `${cb}(${JSON.stringify(d)})` });
  });
  await ctx.route("https://*.dzcdn.net/**", (route) => route.fulfill({ status: 404, body: "" }));
  // faux lecteur YouTube par défaut (remplacé par un route enregistrée plus tard dans les tests qui le veulent)
  await ctx.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: FAKE_YT }));
  await ctx.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  // le kit Firebase est servi depuis node_modules (même version que dans app.js)
  await ctx.route("https://www.gstatic.com/firebasejs/**", (route) => {
    const m = new URL(route.request().url()).pathname.match(/firebasejs\/([^/]+)\/(firebase-[a-z-]+\.js)$/) || [];
    if (m[1] !== FB_VER) return route.fulfill({ status: 404, body: "version " + m[1] + " absente (node_modules a " + FB_VER + ")" });
    route.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(FB_DIR, m[2])) });
  });
  await ctx.addInitScript((t) => (window.KARA_TEST = t), { ...KARA_TEST, ...(testOptions || {}) });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push("Erreur dans la page : " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/i.test(m.text())) problems.push("Blocage de sécurité : " + m.text());
  });
  await page.goto(base);
  if (seed) {
    await page.evaluate((s) => localStorage.setItem("karaoke-songs", JSON.stringify(s)), seed);
    await page.reload();
  }
  await page.waitForSelector("#screen");
  return { ctx, page };
}

const songsOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-songs") || "{}"));
const tab = (page, v) => page.click(v === "reglages" ? "#t-profil" : `#t-${v}`);
// Profil : ouvre l'accueil puis la section demandée (téléphone et PC)
const openProfSec = async (page, sec) => {
  await tab(page, "reglages");
  const row = page.locator(`#prof-side [data-psec="${sec}"]`);
  if (await row.count()) await row.click();
};
async function openSettings(page) {
  await page.click("#set-open");
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
}
async function closeSettings(page) {
  await page.click('#sheet-box[data-kind="party-settings"] .sheet-foot [data-close]');
  await until(() => page.locator("#sheet").isHidden(), 3000, "fenêtre des réglages fermée");
}
async function setMood(page, mood) {
  await openSettings(page);
  await page.click(`#sheet-box [data-fmood="${mood}"]`);
  await closeSettings(page);
}
async function goHome(page) {
  if (await page.locator("#home-bar").isHidden()) { await page.click("#t-tirage"); await page.waitForSelector("#spot"); }
}
// joue une chanson dans le lecteur (le lien de secours des tests démarre la vidéo), puis simule la lecture jusqu'aux deux tiers
async function singViaPlayer(page) {
  await page.click("#screen [data-ytdraw]");
  // carte défi éventuelle (#32) : OK lance la vidéo
  await until(() => page.evaluate(() => !document.querySelector("#player").hidden || !!document.querySelector(".gcard")), 4000, "lecteur ou carte défi");
  if (await page.locator(".gcard").count()) {
    await page.click('.gcard [data-gv="ok"]');
  }
  await page.waitForSelector("#player:not([hidden])");
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party") || "null"); return !p || !p.cur; }), 4000, "chanson comptée aux deux tiers");
  await closePlayerByEscape(page);
}
// ferme le lecteur avec Échap : en plein écran, le premier Échap quitte seulement le plein écran (comme dans un vrai navigateur)
async function closePlayerByEscape(page) {
  if (await page.evaluate(() => document.fullscreenElement === document.querySelector("#player"))) {
    await page.keyboard.press("Escape");
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "Échap quitte le plein écran");
    check(!(await page.locator("#player").isHidden()), "Échap en plein écran ne doit pas fermer le lecteur");
  }
  await page.keyboard.press("Escape");
  await until(() => page.locator("#player").isHidden(), 4000, "lecteur fermé par Échap");
}
// sort du plein écran du lecteur (comme Échap) pour tester la disposition normale (bande sous le cadre, redimensionnement)
async function exitPlayerFullscreen(page) {
  if (await page.evaluate(() => document.fullscreenElement === document.querySelector("#player"))) {
    await page.evaluate(() => document.exitFullscreen());
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "sortie du plein écran");
    await page.waitForTimeout(120);
  }
}
async function until(fn, ms, what) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("délai dépassé : " + what);
    await new Promise((r) => setTimeout(r, 200));
  }
}
function check(cond, msg) {
  if (!cond) throw new Error(msg);
}
// ---------- Jeu de soirée (#32) : petits outils des vérifications ----------
const partyOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party") || "null"));
const setRand = (page, seq) => page.evaluate((s) => { window.__rq = (s || []).slice(); window.KARA_TEST.rand = () => window.__rq.length ? window.__rq.shift() : 0.99; }, seq || []);
async function addGuests(page, names) {
  await openSettings(page);
  await page.click('#sheet-box [data-psheet="people"]');
  await page.waitForSelector('#sheet-box[data-kind="party-people"]');
  for (const n of names) { await page.fill("#p-guest", n); await page.click("[data-pguest]"); }
  await page.click("#sheet-box .sheet-foot [data-close]");
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  await closeSettings(page);
}
async function setMode(page, mode) {
  await openSettings(page);
  await page.click(`#sheet-box [data-pmode="${mode}"]`);
  await closeSettings(page);
}
async function drawResult(page) {
  await page.click("#spot");
  await page.waitForSelector("#screen.result, #screen.ganno-screen .anno-stage");
  return page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
}
async function openDrawPlayer(page, gv) {
  await page.click("#screen [data-ytdraw]");
  await until(() => page.evaluate(() => !document.querySelector("#player").hidden || !!document.querySelector(".gcard")), 4000, "lecteur ou carte défi");
  if (await page.locator(".gcard").count()) await page.click(`.gcard [data-gv="${gv || "ok"}"]`);
  await page.waitForSelector("#player:not([hidden])");
}
// écran « Points gagnés » (#33) : s'affiche à la fermeture du lecteur ; un appui le fait passer
// (avant, la carte « Défi réussi ? » répond « Réussi » par défaut quand la chanson comptée avait un défi)
async function closeGainScreen(page) {
  if (await page.locator(".gcard.defi-result").count()) {
    await page.click('.gcard.defi-result [data-gv="ok"]');
    await page.waitForTimeout(80);
  }
  if (await page.locator("#ggain").count()) {
    await page.click("#ggain");
    await page.waitForTimeout(120);
  }
}
async function playerReady(page) {
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "faux lecteur prêt");
}
async function singNow(page) {
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party") || "null"); return !p || !p.cur; }), 4000, "chanson comptée aux deux tiers");
  await closePlayerByEscape(page);
  await closeGainScreen(page);
  await page.waitForSelector("#spot");
}
async function closePlayerSafe(page) {
  for (let i = 0; i < 4; i++) {
    if (await page.locator("#player").isHidden()) break;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
  }
  await until(() => page.locator("#player").isHidden(), 4000, "lecteur fermé");
  if (await page.evaluate(() => !!document.fullscreenElement)) {
    await page.evaluate(() => { try { document.exitFullscreen(); } catch (e) {} }).catch(() => {});
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "sortie du plein écran");
  }
  await page.waitForTimeout(150);
}
async function openDefiForClock(page) {
  const party = {
    people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
    round: [], done: [],
    cur: { p: "me", key: "dancing queen|abba", id: "s1", pl: "", wheel: "festif", title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", art: "", link: "https://www.youtube.com/watch?v=bbbbbbbbbb2", linkMine: true, from: "draw", special: "defi", defi: "Chante comme le grand méchant d'un film, avec un rire diabolique entre les phrases.", defiList: "scene", defiIdx: 4 },
    seen: [], source: "cats", pls: [], started: new Date().toISOString(),
    game: { mode: "show", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [4], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 0 },
  };
  await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), party);
  await page.reload();
  await page.waitForSelector("#screen.result [data-ytdraw]");
}
// barre + pastille du défi : visibles 4 s au début de la lecture, réaffichées 4 s par une interaction, jamais coupées par glissement / panneau / pause
async function testMenu4s(page, kind) {
  const barSel = kind === "pcwin" ? "#pl-band" : "#pl-bar";
  const playSel = kind === "pcwin" ? "#pl-band .pcp-play" : "#pl-bar .pl-play";
  const state = () => page.evaluate(() => {
    const P = document.querySelector("#player"), lay = P.dataset.lay, full = P.classList.contains("pl-full");
    const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return cs.display !== "none" && cs.visibility === "visible" && parseFloat(cs.opacity) > 0.9 && r.width > 1 && r.height > 1; };
    const bar = lay === "pc" && !full ? document.querySelector("#pl-band") : document.querySelector("#pl-bar");
    const defis = [...document.querySelectorAll(".pvdefi")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).display !== "none"; });
    const defi = defis.find((e) => getComputedStyle(e).visibility === "visible") || defis[0] || null;
    return { menu: P.classList.contains("menu"), bar: vis(bar), defi: vis(defi), barVis: bar && getComputedStyle(bar).visibility, defiVis: defi && getComputedStyle(defi).visibility };
  });
  await openDefiForClock(page);
  await page.click("#screen [data-ytdraw]");
  await until(() => page.evaluate(() => !document.querySelector("#player").hidden || !!document.querySelector(".gcard")), 4000, "lecteur ou carte défi");
  if (await page.locator(".gcard .defi-text").count()) await page.click('.gcard [data-gv="ok"]');
  await page.waitForSelector("#player:not([hidden])");
  if (kind === "pcfull" || kind === "pcwin") await until(() => page.evaluate(() => !!document.fullscreenElement), 4000, "plein écran PC");
  if (kind === "pcwin") await exitPlayerFullscreen(page);
  // laisse le faux lecteur répondre (ytHello toutes les 250 ms) avec l'horloge simulée
  let ready = false;
  for (let i = 0; i < 15 && !ready; i++) {
    await page.clock.runFor(300); await page.waitForTimeout(35);
    ready = await page.evaluate((k) => { const c = document.querySelector("#player .pl-cover"), b = document.querySelector("#pl-bar"); if (!c || b.hidden) return false; return k === "tv" ? c.dataset.mode === "start" : (!!c.dataset.mode && c.dataset.mode !== "start"); }, kind);
  }
  check(ready, "faux lecteur prêt (horloge simulée, " + kind + ")");
  if (kind === "tv") { await page.keyboard.press("Enter"); await page.waitForTimeout(150); await page.clock.runFor(150); }
  await page.waitForTimeout(80);
  let s = await state();
  check(s.menu && s.bar && s.defi, "au début de la lecture, barre et défi visibles ensemble (" + kind + ") : " + JSON.stringify(s));
  if (kind !== "pcwin") check(s.bar && s.defi, "barre et défi synchrones au début (" + kind + ") : " + JSON.stringify(s));
  // après ~4 s sans interaction : les deux disparaissent (la bande PC fenêtre, elle, reste visible)
  await page.clock.runFor(4250); await page.waitForTimeout(60);
  s = await state();
  check(!s.menu && !s.defi, "barre et défi disparus après ~4 s (" + kind + ") : " + JSON.stringify(s));
  if (kind === "pcwin") check(s.bar, "la bande PC fenêtre reste toujours visible (" + kind + ") : " + JSON.stringify(s));
  else check(!s.bar, "barre disparue après ~4 s (" + kind + ") : " + JSON.stringify(s));
  const interact = async () => {
    if (kind === "phone") await page.evaluate(() => document.querySelector("#player .pl-cover").click());
    else if (kind === "tv") await page.keyboard.press("ArrowDown");
    else if (kind === "pcfull") { await page.mouse.move(60, 60); await page.mouse.move(170, 130); }
    else { await page.mouse.move(90, 90); await page.mouse.move(210, 160); }
    await page.waitForTimeout(70);
  };
  await interact();
  s = await state();
  check(s.menu && s.bar && s.defi, "une interaction réaffiche barre et défi ensemble (" + kind + ") : " + JSON.stringify(s));
  await page.clock.runFor(4250); await page.waitForTimeout(60);
  s = await state();
  check(!s.menu && !s.defi && (kind === "pcwin" ? s.bar : !s.bar), "deuxième disparition après ~4 s (" + kind + ") : " + JSON.stringify(s));
  // glissement de la barre de défilement : jamais de disparition pendant le glissement
  await interact();
  const trk = await page.locator(barSel + " .pvtrk").boundingBox();
  check(trk && trk.width > 20, "curseur de défilement introuvable (" + kind + ")");
  await page.mouse.move(trk.x + trk.width * 0.3, trk.y + trk.height / 2);
  await page.mouse.down();
  await page.mouse.move(trk.x + trk.width * 0.6, trk.y + trk.height / 2, { steps: 2 });
  await page.clock.runFor(4600); await page.waitForTimeout(50);
  s = await state();
  check(s.menu && s.bar && s.defi, "pas de disparition pendant un glissement de la barre (" + kind + ") : " + JSON.stringify(s));
  await page.mouse.up(); await page.waitForTimeout(70);
  if (kind === "pcfull") { await page.mouse.move(40, 40); await page.waitForTimeout(70); } // quitte la barre survolée
  await page.clock.runFor(4250); await page.waitForTimeout(60);
  s = await state();
  check(!s.menu && !s.defi, "disparition ~4 s après la fin du glissement (" + kind + ") : " + JSON.stringify(s));
  // pause : la barre et le défi restent visibles sans minuteur, puis 4 s après la reprise
  await interact();
  await page.click(playSel);
  await until(async () => (await ytGet(page)).st === 2, 3000, "pause (" + kind + ")");
  await page.waitForTimeout(80);
  s = await state();
  check(s.menu && s.bar && s.defi, "barre et défi visibles en pause (" + kind + ") : " + JSON.stringify(s));
  await page.clock.runFor(5000); await page.waitForTimeout(50);
  s = await state();
  check(s.menu && s.bar && s.defi, "pas de disparition pendant la pause (" + kind + ") : " + JSON.stringify(s));
  await page.click(playSel);
  await until(async () => (await ytGet(page)).st === 1, 3000, "reprise (" + kind + ")");
  await page.waitForTimeout(80);
  if (kind === "pcfull") { await page.mouse.move(40, 40); await page.waitForTimeout(70); }
  await page.clock.runFor(4250); await page.waitForTimeout(60);
  s = await state();
  check(!s.menu && !s.defi, "disparition ~4 s après la reprise (" + kind + ") : " + JSON.stringify(s));
  // PC plein écran : survoler la barre empêche la disparition
  if (kind === "pcfull") {
    await interact();
    const box = await page.locator("#pl-bar").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width / 2 + 4, box.y + box.height / 2 + 2);
    await page.clock.runFor(4600); await page.waitForTimeout(50);
    s = await state();
    check(s.menu && s.bar && s.defi, "pas de disparition pendant que la souris survole la barre : " + JSON.stringify(s));
    await page.mouse.move(40, 40);
    await page.waitForTimeout(70);
    await page.clock.runFor(4250); await page.waitForTimeout(60);
    s = await state();
    check(!s.menu && !s.defi, "disparition ~4 s après avoir quitté la barre : " + JSON.stringify(s));
  }
  // clic sur le fond de la barre (titre) ou sur la pastille du défi : masquage immédiat, sans attendre 4 s
  const center = async (sel) => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  let hidePt = null;
  if (kind !== "pcwin") {
    await interact();
    s = await state();
    check(s.menu && s.bar && s.defi, "avant le clic de masquage, barre et défi visibles (" + kind + ") : " + JSON.stringify(s));
    hidePt = await center(barSel + " .pvtit");
    await page.mouse.click(hidePt.x, hidePt.y);
    await page.waitForTimeout(60);
    s = await state();
    check(!s.menu && !s.bar && !s.defi, "clic sur le fond de la barre masque tout de suite barre et défi (" + kind + ") : " + JSON.stringify(s));
    await page.clock.runFor(500); await page.waitForTimeout(50);
    s = await state();
    check(!s.menu && !s.bar && !s.defi, "masquage immédiat maintenu, pas de réapparition spontanée (" + kind + ") : " + JSON.stringify(s));
  } else {
    await interact();
    s = await state();
    check(s.menu && s.bar && s.defi, "PC fenêtre : défi visible avant clic : " + JSON.stringify(s));
    hidePt = await center(".pvdefi:visible");
    await page.mouse.click(hidePt.x, hidePt.y);
    await page.waitForTimeout(60);
    s = await state();
    check(!s.menu && !s.defi && s.bar, "PC fenêtre : clic sur le défi le masque tout de suite, la bande reste : " + JSON.stringify(s));
    await page.clock.runFor(500); await page.waitForTimeout(50);
    s = await state();
    check(!s.menu && !s.defi && s.bar, "PC fenêtre : pas de réapparition spontanée du défi : " + JSON.stringify(s));
  }
  if (kind === "pcfull" || kind === "tv" || kind === "pcwin") {
    // protection anti-réapparition immédiate : après 700 ms, un petit mouvement (< 6 px) ne rouvre pas, un vrai (> 6 px) rouvre
    await page.clock.runFor(700);
    await page.mouse.move(hidePt.x + 2, hidePt.y + 1);
    await page.waitForTimeout(60);
    s = await state();
    check(!s.menu && !s.defi && (kind === "pcwin" ? s.bar : !s.bar), "un micro-mouvement de souris après le clic ne rouvre pas (" + kind + ") : " + JSON.stringify(s));
    await page.mouse.move(hidePt.x + 40, hidePt.y + 30);
    await page.waitForTimeout(90);
    s = await state();
    check(s.menu && s.bar && s.defi, "un vrai mouvement de souris rouvre barre et défi pour 4 s (" + kind + ") : " + JSON.stringify(s));
  } else {
    await interact();
    s = await state();
    check(s.menu && s.bar && s.defi, "toucher la vidéo réaffiche barre et défi (" + kind + ") : " + JSON.stringify(s));
  }
  // un bouton de la barre ne masque pas (lecture/pause) et la barre de défilement (piste, étiquettes de temps) non plus
  await page.click(playSel);
  await until(async () => (await ytGet(page)).st === 2, 3000, "pause par bouton (" + kind + ")");
  await page.waitForTimeout(70);
  s = await state();
  check(s.menu && s.bar && s.defi, "clic sur un bouton ne masque pas (" + kind + ") : " + JSON.stringify(s));
  await page.click(playSel);
  await until(async () => (await ytGet(page)).st === 1, 3000, "reprise par bouton (" + kind + ")");
  await page.waitForTimeout(70);
  s = await state();
  check(s.menu && s.bar && s.defi, "bouton lecture : barre et défi toujours visibles (" + kind + ") : " + JSON.stringify(s));
  const trk2 = await page.locator(barSel + " .pvtrk").boundingBox();
  await page.mouse.click(trk2.x + trk2.width / 2, trk2.y + trk2.height / 2);
  await page.waitForTimeout(70);
  s = await state();
  check(s.menu && s.bar && s.defi, "clic sur la barre de défilement ne masque pas (" + kind + ") : " + JSON.stringify(s));
  const tLabel = await page.locator(barSel + " .pvt-c").boundingBox();
  await page.mouse.click(tLabel.x + tLabel.width / 2, tLabel.y + tLabel.height / 2);
  await page.waitForTimeout(70);
  s = await state();
  check(s.menu && s.bar && s.defi, "clic sur l'étiquette de temps ne masque pas (" + kind + ") : " + JSON.stringify(s));
  // clic sur la pastille du défi : masque tout de suite (barre et défi ; sur PC fenêtre le défi seul, la bande reste)
  const defiPt = await center(".pvdefi:visible");
  await page.mouse.click(defiPt.x, defiPt.y);
  await page.waitForTimeout(70);
  s = await state();
  check(!s.menu && !s.defi && (kind === "pcwin" ? s.bar : !s.bar), "clic sur la pastille du défi masque tout de suite (" + kind + ") : " + JSON.stringify(s));
  if (kind === "pcfull" || kind === "pcwin") await page.clock.runFor(700); // laisse passer la protection anti-réapparition
  await interact();
  s = await state();
  check(s.menu && s.bar && s.defi, "après le clic sur le défi, une nouvelle interaction les réaffiche (" + kind + ") : " + JSON.stringify(s));
}
// lance la vidéo (valide la carte défi puis démarre la lecture factice) et revient au résultat sans compter
async function commitDraw(page) {
  await openDrawPlayer(page);
  await playerReady(page);
  await closePlayerSafe(page);
  await page.waitForTimeout(250);
}
const DEFIS_SCENE = [
  "Chante le refrain en chuchotant, version intimiste.", "Chante le dernier refrain comme un chanteur d'opéra.", "Chante un couplet avec toute l'émotion du monde, comme si tu allais pleurer.", "Fais une chorégraphie sur le refrain.", "Fais chanter le refrain au public.", "Fais lever tout le monde au dernier refrain.", "Présente la chanson comme un animateur de télé avant de commencer.", "Fais applaudir le public en rythme.", "Entre sur « scène » comme une rock star.", "Termine par un salut de théâtre et un « Merci ! » comme au Zénith.", "Chante comme si c'était la chanson de ta vie.", "Fais une dédicace avant de commencer.", "Chante comme un crooner de Las Vegas, avec un clin d'œil à chaque phrase.", "Chante en mode comédie musicale : raconte l'histoire avec les mains et le visage.", "Descends dans le public et chante un couplet au milieu des gens.", "Tiens la dernière note le plus longtemps possible.", "Choisis un choriste dans le public pour le refrain.",
];
const DEFIS_DELIRE = [
  "Chante un couplet avec un accent (belge, québécois, marseillais…).", "Chante le refrain en faisant l'écho de toi-même.", "Chante comme un chanteur de metal, voix saturée et headbang compris.", "Chante comme un commentateur de foot surexcité.", "Chaque fois que le public tape dans ses mains, passe de la voix la plus aiguë à la plus grave (et inversement).", "Mime les paroles d'un couplet sans chanter : le public chante à ta place.", "Statue ! Quand le public crie « Statue ! », tu te figes ; tu repars quand il crie « Go ! ».", "Remplace un mot du refrain par « banane » à chaque fois.", "Chante un couplet en te pinçant le nez.", "Chante comme un robot.", "Chante en sautant sur place pendant le refrain.", "Chante comme si tu avais 4 ans.", "Chante comme une diva capricieuse : interromps-toi pour te plaindre de la lumière, du public, du micro.", "Chante comme si tu avais respiré de l'hélium.", "Chante comme un pirate, avec des « Arrr ! » à la fin de chaque phrase.", "Fais la poule pendant tout le refrain.", "Après chaque refrain, trouve une rime improvisée avec le prénom de quelqu'un du public.", "Chante comme le grand méchant d'un film, avec un rire diabolique entre les phrases.", "Chante en berceuse, pour endormir tout le public.", "Chante comme un super-héros qui sauve le monde, pose héroïque à chaque refrain.", "La ferme en chœur : le public fait les chœurs en cris d'animaux (meuh, ouaf, cot-cot) pendant le refrain.",
];
const JOKERS_ALL = ["autre", "choix", "ami", "bouclier"];

// ---------- Les vérifications ----------
const TESTS = [];
const test = (name, fn) => TESTS.push({ name, fn });

test("L'appli s'ouvre aussi en fichier, sans serveur", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => m.type() === "error" && /Content Security Policy/i.test(m.text()) && errs.push(m.text()));
  await page.goto(pathToFileURL(path.join(SITE, "index.html")).href);
  await page.waitForSelector("#screen h2, #screen #spot");
  await ctx.close();
  check(!errs.length, errs.join(" | "));
});

test("Tirage : chaque chanson sort une fois avant de revenir", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  check(await page.locator("#spot").isVisible(), "le bouton « Tirer au sort » devrait être visible");
  const box = await page.locator("#spot").boundingBox();
  check(box && box.y + box.height <= 844 - 70, "le bouton « Tirer au sort » devrait être visible sans faire défiler");
  check(!(await page.locator(".step, #party-tools, #f-moods, #diff-step, #f-diffs, #tv-opts, #tv-close").count()), "les anciens réglages en 4 étapes devraient avoir disparu");
  // l'extrait de la chanson tirée est cherché sur Deezer et lancé tout seul
  const extraits = [];
  page.on("request", (r) => { if (/dzcdn\.net\/test-extrait/.test(r.url())) extraits.push(r.url()); });
  await page.click("#spot");
  await until(async () => extraits.length > 0, 8000, "extrait de la chanson tirée lancé automatiquement");
  const seen = [await page.locator("#screen h2").innerText()];
  for (let i = 1; i < 6; i++) {
    await goHome(page);
    await page.click("#spot");
    seen.push(await page.locator("#screen h2").innerText());
  }
  check(new Set(seen).size === 6, "une chanson est sortie deux fois : " + seen.join(", "));
  await ctx.close();
});

test("Extrait audio : coupé quand on change d'onglet", async ({ base }) => {
  const instrumenter = (page) => page.evaluate(() => {
    window.__ap = { play: 0, pause: 0, audios: [], active: [] };
    const P = HTMLMediaElement.prototype, pause = P.pause;
    P.play = function () {
      if (/test-extrait/.test(String(this.src || ""))) {
        window.__ap.play++;
        window.__ap.audios.push(this);
        if (!window.__ap.active.includes(this)) window.__ap.active.push(this);
      }
      return Promise.resolve();
    };
    P.pause = function () {
      if (/test-extrait/.test(String(this.src || ""))) {
        window.__ap.pause++;
        window.__ap.active = window.__ap.active.filter((x) => x !== this);
      }
      return pause.call(this);
    };
  });
  const etat = (page) => page.evaluate(() => {
    const a = window.__ap.audios[0];
    return { play: window.__ap.play, pause: window.__ap.pause, active: window.__ap.active.length, n: window.__ap.audios.length, vol: a ? a.volume : null };
  });
  // 1) Changement d'onglet de l'appli pendant l'extrait : fondu ~1 s puis pause, sans reprise au retour
  {
    const { ctx, page } = await newPhone(base, SEED);
    await instrumenter(page);
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await until(async () => { const e = await etat(page); return e.n > 0 && e.vol > 0.25; }, 6000, "extrait audio lancé et volume monté au tirage");
    const av = await etat(page);
    await tab(page, "catalogue");
    const t0 = Date.now();
    await page.waitForTimeout(400);
    const mid = await etat(page);
    check(mid.vol < av.vol - 0.01 && mid.vol > 0 && mid.active === 1, "changement d'onglet : le volume de l'extrait doit décroître progressivement (fondu ~1 s) : " + JSON.stringify([av, mid]));
    await until(async () => (await etat(page)).active === 0, 1600, "extrait audio mis en pause après ~1 s de fondu");
    const fin = await etat(page), elapsed = Date.now() - t0;
    check(elapsed >= 700 && elapsed <= 1600, "l'extrait doit se mettre en pause après un fondu d'environ 1 s : " + elapsed + " ms");
    check(fin.vol <= 0.02 && fin.pause >= 1, "extrait éteint (volume 0 et pause) après le fondu : " + JSON.stringify(fin));
    await tab(page, "tirage");
    await page.waitForTimeout(500);
    const apres = await etat(page);
    check(apres.active === 0 && apres.play === av.play && apres.n === av.n, "l'extrait ne doit pas reprendre au retour sur l'onglet : " + JSON.stringify(apres));
    await ctx.close();
  }
  // 2) Page cachée simulée (visibilitychange → hidden) : même fondu ~1 s, pause, aucune reprise au retour
  {
    const { ctx, page } = await newPhone(base, SEED);
    await instrumenter(page);
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await until(async () => { const e = await etat(page); return e.n > 0 && e.vol > 0.25; }, 6000, "extrait audio lancé et volume monté (page cachée)");
    const av = await etat(page);
    const t0 = Date.now();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(400);
    const mid = await etat(page);
    check(mid.vol < av.vol - 0.01 && mid.vol > 0 && mid.active === 1, "page cachée : le volume de l'extrait doit décroître progressivement : " + JSON.stringify([av, mid]));
    await until(async () => (await etat(page)).active === 0, 1600, "extrait en pause après ~1 s de fondu page cachée");
    const fin = await etat(page), elapsed = Date.now() - t0;
    check(elapsed >= 700 && elapsed <= 1700, "page cachée : pause attendue après ~1 s (au plus tard 1,5 s) : " + elapsed + " ms");
    check(fin.vol <= 0.02 && fin.pause >= 1, "page cachée : extrait éteint après le fondu : " + JSON.stringify(fin));
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(500);
    const apres = await etat(page);
    check(apres.active === 0 && apres.play === av.play, "l'extrait ne doit pas reprendre au retour sur la page : " + JSON.stringify(apres));
    await ctx.close();
  }
});

test("Accueil du Tirage : aucun défilement vertical sur téléphone", async ({ base }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    for (const preview of [false, true]) {
      const { ctx, page } = await newPhone(base, SEED, null, { viewport });
      if (preview) await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; });
      const mesure = () => page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, spot: document.querySelector("#spot").getBoundingClientRect().bottom, reg: document.querySelector("#set-open").getBoundingClientRect().bottom }));
      const home = await mesure();
      check(home.sh <= home.ih && home.spot <= home.ih && home.reg <= home.ih, "l'accueil défile (" + viewport.width + "×" + viewport.height + (preview ? ", bandeau d'aperçu" : "") + ") : " + JSON.stringify(home));
      const hd = await page.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width, h: b.height, b: b.bottom }; };
        const b = document.querySelector("#set-open"), av = document.querySelector("#set-sum .avstack .av"), pip = document.querySelector("#set-sum .pip");
        return { set: r("#set-open"), setFont: parseFloat(getComputedStyle(b.querySelector(".sl")).fontSize), rouletteFont: parseFloat(getComputedStyle(document.querySelector("#spot")).fontSize), av: av ? r("#set-sum .avstack .av") : null, pip: pip ? r("#set-sum .pip") : null, cx: innerWidth / 2 };
      });
      check(hd.set.h <= 48 && hd.set.w <= 280 && hd.setFont >= 14 && hd.setFont <= 15, "« Réglages du tirage » compact attendu sur téléphone : " + JSON.stringify(hd.set) + " " + hd.setFont + "px");
      check(Math.abs((hd.set.l + hd.set.r) / 2 - hd.cx) <= 1, "« Réglages du tirage » centré sous la roulette attendu");
      check(hd.rouletteFont >= 18 && hd.rouletteFont <= 22, "texte « TIRER AU SORT » réduit attendu sur téléphone : " + hd.rouletteFont);
      check((!hd.av || (hd.av.w <= 24 && hd.av.h <= 24)) && (!hd.pip || (hd.pip.w <= 24 && hd.pip.h <= 24)), "résumé compact (avatars et pastilles 24 px) attendu");
      await page.click("#spot");
      await page.waitForSelector("#screen.result");
      const res = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight }));
      check(res.sh <= res.ih, "le résultat défile (" + viewport.width + "×" + viewport.height + (preview ? ", bandeau d'aperçu" : "") + ") : " + JSON.stringify(res));
      await ctx.close();
    }
  }
});

test("Accueil du Tirage : classement de la soirée, « Réglages du tirage » visible au-dessus des onglets (téléphone)", async ({ base }) => {
  const party = {
    people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }, { id: "g2", kind: "guest", name: "Karim", avatar: "lion", fond: "orange" }, { id: "g3", kind: "guest", name: "Tom", avatar: "chouette", fond: "violet" }],
    round: [], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString(),
    game: { mode: "show", scores: { me: 50, g1: 85, g2: 60, g3: 30 }, jokers: { me: ["autre", "choix"], g1: ["bouclier", "autre"], g2: ["autre"], g3: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 2 },
  };
  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    for (const preview of [false, true]) {
      const { ctx, page } = await newPhone(base, SEED, { ytKey: "" }, { viewport });
      await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), party);
      await page.reload();
      await page.waitForSelector("#rank-wrap .rk-row");
      if (preview) await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; });
      const m = await page.evaluate(() => {
        const s = document.querySelector("#set-open"), t = document.querySelector("nav.tabs");
        const sr = s.getBoundingClientRect(), tr = t.getBoundingClientRect();
        const rows = [...document.querySelectorAll("#rank-wrap .rk-row")];
        return {
          bas: Math.round(sr.bottom), h: Math.round(sr.height), hautOnglets: Math.round(tr.top), sh: document.documentElement.scrollHeight, ih: innerHeight,
          rows: rows.length,
          complets: rows.every((r) => r.querySelector(".rk-pos") && r.querySelector(".rk-av .av") && r.querySelector(".rk-name") && r.querySelector(".rk-bar") && r.querySelector(".rk-pts")),
          couronne: !!document.querySelector("#rank-wrap .rk-row.first .rk-crown"),
          jokers: [...document.querySelectorAll("#rank-wrap .rk-jk")].every((e) => getComputedStyle(e).display === "none"),
        };
      });
      const lbl = viewport.width + "×" + viewport.height + (preview ? ", bandeau d'aperçu" : "");
      check(m.rows === 4 && m.complets && m.couronne, "classement de 4 personnes incomplet (" + lbl + ") : " + JSON.stringify(m));
      check(m.jokers, "sur téléphone, la ligne des jokers du classement devrait être masquée (" + lbl + ")");
      check(m.h >= 48 && m.bas <= m.hautOnglets && m.bas <= m.ih, "« Réglages du tirage » passe sous les onglets (" + lbl + ") : bas=" + m.bas + " onglets=" + m.hautOnglets + " h=" + m.h);
      check(m.sh <= m.ih, "l'accueil avec classement défile (" + lbl + ") : " + m.sh + " > " + m.ih);
      await ctx.close();
    }
  }
});

test("Résultat du tirage : pastille, pochette en ampoules, actions (ni Chanté, ni étiquettes)", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.click("#spot");
  check(/À toi de chanter\s*!/.test(await page.locator("#screen .tagpill").innerText()), "pastille « À toi de chanter ! » absente");
  check((await page.locator("#screen .bulbs .bulb").count()) > 0 && (await page.locator("#screen .cover .pic").count()) === 1, "pochette dans son cadre d'ampoules absente");
  check((await page.locator("#screen .rtitle").count()) === 1 && (await page.locator("#screen .rartist").count()) === 1, "titre ou artiste absent");
  check(/Lancer la vidéo/.test(await page.locator("#screen [data-ytdraw]").innerText()), "bouton « Lancer la vidéo » absent");
  check((await page.locator("#screen [data-pagain]").count()) === 1 && (await page.locator("#screen [data-pagain]").innerText()).trim() === "Autre chanson", "bouton « Autre chanson » absent");
  check(!(await page.locator("#screen [data-pdone], #screen .tags, #screen .jk-count, #screen [data-pskip]").count()), "le résultat seul ne devrait ni compter ni afficher d'étiquettes, de jokers ou « Passer son tour »");
  const txt = await page.locator("#screen").innerText();
  check(!/Chanté|chanté !|Ajouter à mon catalogue|Playlist|ambiance|difficulté/i.test(txt), "texte en trop sur le résultat : " + txt);
  // seul, pas de « Passer son tour » ; à plusieurs il apparaît
  await ctx.close();
});

test("Vidéo karaoké : « Tourne ton téléphone », paysage, Autre vidéo, comptage aux deux tiers, rideau Bravo", async ({ base }) => {
  const fakeSearch = async (ctx, counter) => {
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/videos")) {
        const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: ids.map((id) => ({ id, status: { embeddable: true, privacyStatus: "public" }, contentDetails: {} })) }) });
        return;
      }
      counter.n++;
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("aaaaaaaaaa1", "Chanson (Karaoke Version)", "Quelqu&#39;un"), v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King"), v("cccccccccc3", "Chanson karaoké", "Autre")] }) });
    });
  };
  // ----- téléphone (écran tactile) : portrait « Tourne ton téléphone », paysage, menu au toucher, lecture/pause, ±10 s -----
  const phoneSearch = { n: 0 };
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { hasTouch: true });
    await fakeSearch(ctx, phoneSearch);
    await page.click("#spot");
    await page.click("#screen [data-ytdraw]");
    const src = () => page.locator("#player iframe").getAttribute("src");
    await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test(await src()), 8000, "vidéo karaoké de Sing King choisie en premier");
    check(/^https:\/\/www\.youtube-nocookie\.com\/embed\//.test(await src()), "la vidéo n'est pas lue dans l'appli");
    check(/controls=0/.test(await src()) && /enablejsapi=1/.test(await src()), "la barre de commandes de YouTube devrait être masquée : " + (await src()));
    // téléphone tenu à la verticale : écran « Tourne ton téléphone », la vidéo est mise en pause
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("rot-on")), 4000, "écran « Tourne ton téléphone »");
    check(await page.locator("#pl-rot").isVisible(), "écran « Tourne ton téléphone » invisible");
    check(/Tourne ton téléphone/.test(await page.locator("#pl-rot").innerText()) && /La vidéo passe en grand/.test(await page.locator("#pl-rot").innerText()), "textes de l'écran de rotation absents");
    await until(async () => (await ytGet(page)).st === 2, 5000, "vidéo en pause tant que le téléphone est vertical");
    check(await page.locator(".pl-outer").isHidden(), "la vidéo ne doit pas apparaître en portrait");
    // téléphone couché : la vidéo reprend (on sort d'abord du plein écran, comme Échap, pour pouvoir simuler la rotation)
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "sortie du plein écran");
    await page.setViewportSize({ width: 844, height: 390 });
    await until(async () => !(await page.evaluate(() => document.querySelector("#player").classList.contains("rot-on"))) && (await ytGet(page)).st === 1, 4000, "la vidéo reprend en paysage");
    check(await page.locator("#pl-frame").isVisible(), "cadre vidéo invisible en paysage");
    // sans défi : pastille masquée ; plus de bouton « J'ai chanté »
    check((await page.locator("#player .pvdefi:visible").count()) === 0, "la pastille « Défi » devrait être masquée sans défi");
    check(!(await page.locator("#player [data-ytdone]").count()) && !/J'ai chanté|Chanté !/.test(await page.locator("#player").innerText()), "le bouton « J'ai chanté » ne doit plus exister dans le lecteur");
    check((await page.locator("#player .pvtrk[role=slider]").count()) === 2 && !(await page.locator('#player [data-yc="back"], #player [data-yc="fwd"]').count()), "barre de défilement attendue, sans boutons −10 s / +10 s");
    // au début de la lecture, barre et défi s'affichent 4 s puis se referment seuls (sans interaction)
    await until(() => page.evaluate(() => !document.querySelector("#player").classList.contains("menu") && getComputedStyle(document.querySelector("#pl-bar")).visibility === "hidden"), 7000, "menu référmé après 4 s sans interaction");
    check(!(await page.evaluate(() => document.querySelector("#player").classList.contains("menu"))), "menu fermé attendu après 4 s sans interaction");
    check((await page.evaluate(() => getComputedStyle(document.querySelector("#pl-bar")).visibility)) === "hidden", "barre cachée quand le menu est fermé");
    await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "play", 9000, "vitre de lecture");
    // un toucher sur la vidéo réaffiche la barre (et le défi) 4 s
    await page.click("#player .pl-cover");
    await page.click("#player .pl-cover");
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "menu ouvert au toucher");
    check(await page.locator("#pl-bar [data-ytmore]").isVisible() && (await page.locator("#pl-bar [data-ytmore]").innerText()).trim() === "Autre vidéo", "lien « Autre vidéo » absent du menu");
    check((await page.locator("#pl-bar .pvctl [data-yc]").count()) === 1 && (await page.locator("#pl-bar .pl-play").count()) === 1, "seul le bouton lecture-pause est attendu dans la barre");
    const pvIcon = (sel) => page.evaluate((s) => { const b = document.querySelector(s), i = b.querySelector("svg"), rb = b.getBoundingClientRect(), ri = i.getBoundingClientRect(); return { dx: +(((ri.left + ri.right) - (rb.left + rb.right)) / 2).toFixed(2), dy: +(((ri.top + ri.bottom) - (rb.top + rb.bottom)) / 2).toFixed(2) }; }, sel);
    const iphone = await pvIcon("#pl-bar .pl-play");
    check(Math.abs(iphone.dx) <= 1 && Math.abs(iphone.dy) <= 1, "icône du bouton lecture centrée dans le disque (téléphone) : " + JSON.stringify(iphone));
    // lecture / pause par le bouton principal
    await page.click('#pl-bar [data-yc="play"]');
    await until(async () => (await ytGet(page)).st === 2, 3000, "pause par le bouton principal");
    await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "pause", 3000, "rideau « En pause »");
    const cur = (await page.locator(".pl-cover").innerText()).trim();
    check(/En pause/.test(cur) && /Reprendre/.test(cur), "rideau de pause incomplet : " + cur);
    await page.click("#player .pl-cover");
    await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "play", 4000, "reprise après le rideau de pause");
    await until(async () => (await ytGet(page)).st === 1, 3000, "lecture reprise");
    // barre de défilement : un clic au milieu vise la moitié de la durée
    const trkPhone = await page.locator("#pl-bar .pvtrk").boundingBox();
    await page.mouse.click(trkPhone.x + trkPhone.width / 2, trkPhone.y + trkPhone.height / 2);
    await until(async () => Math.abs((await ytGet(page)).t - 90) <= 3, 3000, "clic au milieu de la barre = moitié de la durée");
    await ctx.close();
  }
  // ----- ordinateur : bande dessous, Autre vidéo, comptage une seule fois, saut +10 s, changement de vidéo, rideau Bravo -----
  const pcSearch = { n: 0 };
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
  await fakeSearch(ctx, pcSearch);
  await page.click("#spot");
  const t = await page.locator("#screen h2").innerText();
  await page.click("#screen [data-ytdraw]");
  const src = () => page.locator("#player iframe").getAttribute("src");
  await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test(await src()), 8000, "vidéo karaoké de Sing King choisie en premier");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
  await exitPlayerFullscreen(page); // hors plein écran : la bande est sous le cadre
  check((await page.evaluate(() => document.querySelector("#player").dataset.lay)) === "pc", "disposition ordinateur attendue");
  check((await page.locator("#pl-band").isVisible()) && (await page.locator("#pl-pc-h").innerText()) === t, "bande ordinateur avec le titre absente");
  const vw = (await page.locator("#player iframe").boundingBox()).width;
  check(vw >= 1000, "sur ordinateur, la vidéo devrait être grande : " + vw);
  // « Autre vidéo » choisit tout seul la vidéo suivante de la liste classée, avec un message
  check((await page.locator("#pl-more").count()) === 0, "l'ancien panneau de choix « Autre vidéo » ne doit plus exister");
  await page.click("#pl-band [data-ytmore]");
  await until(async () => /aaaaaaaaaa1/.test((await src()) || ""), 3000, "autre vidéo lue (2e de la liste)");
  await until(async () => /Autre vidéo karaoké \(2 sur 3\)/.test(await page.locator("#pl-msg").innerText()), 3000, "message « Autre vidéo karaoké (2 sur 3) »");
  let s = Object.values(await songsOf(page)).find((x) => x.title === t);
  check(/aaaaaaaaaa1/.test(s.link) && s.linkMine !== true, "la vidéo suivante doit devenir le lien de la chanson, sans linkMine : " + JSON.stringify(s));
  // comptage automatique aux deux tiers, une seule fois
  const seedKey = Object.keys(SEED).find((k) => SEED[k].title === t);
  const seedSung = SEED[seedKey].sung || 0;
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden && document.querySelector("#player .pl-video iframe"); }), 6000, "nouvelle vidéo prête");
  await page.waitForTimeout(300);
  const whoBefore = (await page.locator("#pl-who").innerText()).trim();
  check(whoBefore.length > 0 && await page.locator("#pl-who").isVisible(), "pastille du chanteur absente dans la bande");
  await ytSet(page, { t: 60, st: 1 });
  check((await songsOf(page))[seedKey].sung === seedSung, "la chanson ne doit pas être comptée avant les deux tiers");
  await ytSet(page, { t: 100, st: 1 });
  // un saut de la barre de défilement au-delà des deux tiers ne compte pas : il faut que la lecture reprenne et avance
  const trkB = await page.locator("#pl-band .pvtrk").boundingBox();
  await page.mouse.click(trkB.x + trkB.width * 0.7, trkB.y + trkB.height / 2);
  await until(async () => Math.abs((await ytGet(page)).t - 126) <= 3, 3000, "saut vers les 7/10 de la durée");
  await page.waitForTimeout(300);
  check((await songsOf(page))[seedKey].sung === seedSung, "un saut de la barre de défilement au-delà des deux tiers ne doit pas compter la chanson sans lecture");
  await ytSet(page, { t: 130, st: 1 });
  await until(async () => (await songsOf(page))[seedKey].sung === seedSung + 1, 3000, "chanson comptée aux deux tiers");
  // la pastille du chanteur ne change pas après le comptage (party.cur est vidé)
  check((await page.locator("#pl-who").innerText()).trim() === whoBefore && await page.locator("#pl-who").isVisible(), "la pastille « " + whoBefore + " » a changé après le comptage : " + (await page.locator("#pl-who").innerText()).trim());
  // changer de vidéo après le comptage ne recompte jamais la chanson
  await page.click("#pl-band [data-ytmore]");
  await until(async () => /cccccccccc3/.test((await src()) || ""), 3000, "autre vidéo après le comptage");
  await until(async () => /Autre vidéo karaoké \(3 sur 3\)/.test(await page.locator("#pl-msg").innerText()), 3000, "message « Autre vidéo karaoké (3 sur 3) »");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "nouvelle vidéo prête après le comptage");
  await page.waitForTimeout(300);
  await ytSet(page, { t: 150, st: 1 });
  await page.waitForTimeout(300);
  check((await songsOf(page))[seedKey].sung === seedSung + 1, "changer de vidéo après le comptage ne doit pas recompter la chanson");
  check((await page.locator("#pl-who").innerText()).trim() === whoBefore, "la pastille du chanteur doit rester la même après un changement de vidéo");
  // fin de la vidéo : rideau « Bravo ! », « La roue arrive… », puis retour au tirage
  await ytSet(page, { st: 0 });
  await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "end", 3000, "rideau de fin");
  const endTxt = (await page.locator(".pl-cover").innerText()).trim();
  check(/Bravo/.test(endTxt) && /La roue arrive…/.test(endTxt), "rideau « Bravo ! » incomplet : " + endTxt);
  check((await page.locator(".pl-cover .seek").count()) === 1, "trait de progression du rideau de fin absent");
  check((await page.locator(".pl-cover .confetti").count()) >= 8, "confettis statiques du rideau de fin absents");
  await until(() => page.locator("#player").isHidden(), 6000, "retour au tirage après le rideau");
  await until(() => page.locator("#spot").isVisible(), 3000, "écran de tirage retrouvé");
  check((await songsOf(page))[seedKey].sung === seedSung + 1, "la chanson ne doit pas être recomptée à la fin");
  // la même chanson rouverte depuis la fiche : la vidéo retenue revient, sans nouvelle recherche
  const id = Object.keys(await songsOf(page)).find((k) => SEED[k] && SEED[k].title === t);
  await tab(page, "catalogue");
  await page.click(`#list button[data-id="${id}"]`);
  await page.click(`#pane-fiche [data-yt="${id}"]`);
  await until(async () => /cccccccccc3/.test((await src()) || ""), 3000, "vidéo retenue relue");
  check(pcSearch.n === 1, "recherche YouTube relancée inutilement : " + pcSearch.n);
  await closePlayerByEscape(page);
  await ctx.close();
  // sans clé ni lien : fenêtre « Pas de vidéo pour cette chanson » (plus de lien à coller dans le lecteur)
  const B = await newPhone(base, SEED, { ytAuto: "" });
  await tab(B.page, "catalogue");
  await B.page.click('#list button[data-id="s3"]');
  await B.page.click('#sheet [data-yt="s3"]');
  await B.page.waitForSelector("#novideo:not([hidden])", { timeout: 6000 });
  check((await B.page.locator("#pl-more").count()) === 0 && (await B.page.locator("#pl-url").count()) === 0, "le lecteur ne doit plus proposer de coller un lien ni de panneau de choix");
  check(/Pas de vidéo pour cette chanson/.test(await B.page.locator("#novideo .modal-title").innerText()) && /Autre chanson/.test(await B.page.locator("#novideo [data-nvok]").innerText()), "fenêtre « Pas de vidéo » attendue sans clé ni lien");
  await B.page.click("#novideo [data-nvother]");
  await until(() => B.page.locator("#novideo").isVisible(), 3000, "la fenêtre revient quand rien n'est trouvé");
  check(phoneSearch.n === 1 && pcSearch.n === 1, "sans clé, aucune recherche YouTube ne devrait partir (" + phoneSearch.n + "," + pcSearch.n + ")");
  await B.ctx.close();
});

test("Lecteur : un rapport de temps antérieur à un saut de la barre ne fait pas compter la chanson", async ({ base }) => {
  // faux lecteur qui ne répond pas tout de suite au saut : on peut donc envoyer un rapport d'avant le saut, puis celui de la cible
  const { ctx, page } = await newPhone(base, SEED);
  const FAKE_SEEK = `<p>vidéo</p><script>
    let st = 1, t = 0, mu = false, dur = 180;
    const send = (o) => parent.postMessage(JSON.stringify(o), "*");
    addEventListener("message", (e) => {
      const d = JSON.parse(e.data);
      if (d.event === "listening") send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } });
      if (d.event === "command") {
        if (d.func === "pauseVideo") st = 2;
        if (d.func === "playVideo") st = 1;
        if (d.func === "mute") mu = true;
        if (d.func === "unMute") mu = false;
        if (d.func !== "seekTo") { send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } }); send({ event: "onStateChange", info: st }); }
      }
    });
    window.__ytSet = (o) => { if ("st" in o) st = o.st; if ("t" in o) t = o.t; if ("dur" in o) dur = o.dur; send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } }); };
    window.__ytGet = () => ({ st, t, dur, mu });
  </script>`;
  await ctx.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: FAKE_SEEK }));
  await page.click("#spot");
  const t = await page.locator("#screen h2").innerText();
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await playerReady(page);
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "faux lecteur prêt");
  await exitPlayerFullscreen(page);
  const seedKey = Object.keys(SEED).find((k) => SEED[k].title === t);
  const seedSung = SEED[seedKey].sung || 0;
  await ytSet(page, { t: 100, st: 1 });
  const trkS = await page.locator("#pl-band .pvtrk").boundingBox();
  await page.mouse.click(trkS.x + trkS.width * 0.7, trkS.y + trkS.height / 2); // saut vers ~126 s, le lecteur n'a pas encore répondu
  await ytSet(page, { t: 101, st: 1 }); // rapport antérieur au saut : ne doit pas lever le garde-fou
  await ytSet(page, { t: 126, st: 1 }); // le temps rejoint la cible, sans lecture qui avance ensuite : ne compte pas
  await page.waitForTimeout(300);
  check((await songsOf(page))[seedKey].sung === seedSung, "un saut dans la vidéo au-delà des deux tiers ne doit pas compter la chanson sans lecture réelle après le saut");
  await ctx.close();
});

test("Lecteur : barre de défilement (#63) — temps, clic au milieu, clavier, saut sans comptage", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
  });
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const t = await page.locator("#screen h2").innerText();
  const seedKey = Object.keys(SEED).find((k) => SEED[k].title === t);
  const seedSung = SEED[seedKey].sung || 0;
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "vidéo karaoké choisie");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
  await exitPlayerFullscreen(page);
  check((await page.locator('#player [data-yc="back"], #player [data-yc="fwd"]').count()) === 0, "les boutons −10 s / +10 s ne doivent plus exister dans le lecteur");
  check((await page.locator("#pl-band .pcp-ctl [data-yc]").count()) === 1 && (await page.locator("#pl-band .pcp-play").count()) === 1, "seul le bouton lecture-pause reste dans la bande ordinateur");
  check((await page.locator('#pl-band .pvtrk[role="slider"]').count()) === 1 && (await page.locator('#pl-bar .pvtrk[role="slider"]').count()) === 1, "la barre de défilement doit exister dans la bande et la barre plein écran");
  const times = () => page.evaluate(() => {
    const sc = document.querySelector("#pl-band .pvsc"), trk = sc.querySelector(".pvtrk");
    return { c: sc.querySelector(".pvt-c").textContent, d: sc.querySelector(".pvt-d").textContent, fill: parseFloat(sc.querySelector(".pvfill").style.width), now: trk.getAttribute("aria-valuenow"), max: trk.getAttribute("aria-valuemax"), dis: trk.getAttribute("aria-disabled") };
  });
  let tm = await times();
  check(tm.c === "0:00" && tm.d === "3:00" && tm.max === "180" && tm.dis === "false", "temps 0:00 / 3:00 attendus : " + JSON.stringify(tm));
  await ytSet(page, { t: 83, st: 1 });
  await until(async () => (await times()).c === "1:23", 3000, "temps écoulé 1:23");
  tm = await times();
  check(tm.d === "3:00" && Math.abs(tm.fill - (83 / 180) * 100) < 1.5 && tm.now === "83", "remplissage et aria mis à jour avec le temps simulé : " + JSON.stringify(tm));
  // clic au milieu de la piste : seekTo vers la moitié de la durée, sans compter la chanson
  const bx = await page.locator("#pl-band .pvtrk").boundingBox();
  await page.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2);
  await until(async () => Math.abs((await ytGet(page)).t - 90) <= 3, 3000, "clic au milieu = moitié de la durée (90 s)");
  await page.waitForTimeout(300);
  check((await songsOf(page))[seedKey].sung === seedSung, "un clic dans la barre de défilement ne doit pas compter la chanson");
  // clavier sur le curseur : flèche droite = +10 s, Début = 0
  await page.locator("#pl-band .pvtrk").focus();
  await page.keyboard.press("ArrowRight");
  await until(async () => Math.abs((await ytGet(page)).t - 100) <= 3, 3000, "flèche droite sur le curseur = +10 s");
  await page.keyboard.press("Home");
  await until(async () => (await ytGet(page)).t === 0, 3000, "touche Début = début de la vidéo");
  // lecture réelle qui avance au-delà des deux tiers : comptée une seule fois
  await ytSet(page, { t: 130, st: 1 });
  await until(async () => (await songsOf(page))[seedKey].sung === seedSung + 1, 3000, "chanson comptée aux deux tiers après une vraie lecture");
  await ctx.close();
});
test("Lecteur : téléphone paysage, ordinateur (plusieurs tailles), ampoules et mouvement réduit", async ({ base }) => {
  // ----- téléphone couché (écran tactile) 844×390 : la vidéo dans son cadre d'ampoules occupe tout l'écran, menu au toucher -----
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 390, height: 844 }, reducedMotion: "no-preference", hasTouch: true });
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
    });
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test(await page.locator("#player iframe").getAttribute("src")), 8000, "vidéo karaoké choisie");
    await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
    check(await page.evaluate(() => document.querySelector("#player").classList.contains("rot-on")), "écran « Tourne ton téléphone » attendu en portrait");
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "sortie du plein écran");
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(200);
    await until(async () => !(await page.evaluate(() => document.querySelector("#player").classList.contains("rot-on"))), 3000, "paysage après rotation");
    const land = await page.evaluate(() => {
      const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
      const f = document.querySelector("#pl-frame"), bl = f.querySelector(".bulb");
      return {
        lay: document.querySelector("#player").dataset.lay, frame: r("#pl-frame"), video: r(".pl-video"),
        bulbs: f.querySelectorAll(".bulb").length, dims: f.querySelectorAll(".bulb.dim").length,
        anim: getComputedStyle(bl).animationName, dur: getComputedStyle(bl).animationDuration,
        close: r("#player .pl-x"), ih: innerHeight, iw: innerWidth,
      };
    });
    check(land.lay === "phone" && land.frame.h >= 380 && land.frame.w >= 600, "la vidéo couchée devrait occuper tout l'écran : " + JSON.stringify(land));
    check(land.frame.l >= -0.5 && land.frame.r <= land.iw + 0.5 && land.frame.t >= -0.5 && land.frame.b <= land.ih + 0.5, "cadre hors écran : " + JSON.stringify(land.frame));
    check(land.bulbs > 20 && land.dims > 0 && land.anim === "bulbBlink" && land.dur === "1.2s", "ampoules du cadre vidéo absentes ou arrêtées : " + JSON.stringify([land.bulbs, land.dims, land.anim, land.dur]));
    check(land.close.r <= land.iw && land.close.t >= 0 && land.close.w >= 44, "bouton pour fermer le lecteur absent en paysage");
    // sans menu, la barre est cachée ; le toucher sur la vidéo l'ouvre
    await page.click("#player .pl-cover");
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "menu ouvert");
    const bar = await page.locator("#pl-bar").boundingBox();
    check(bar && bar.y + bar.height <= 390 && (await page.locator("#pl-bar").isVisible()), "barre basse attendue dans l'écran : " + JSON.stringify(bar));
    check((await page.evaluate(() => document.querySelector("#pl-frame .pvdefi").hidden)) === true, "pastille défi masquée sans défi attendue");
    await ctx.close();
  }
  // ----- ordinateur : 1280×800, 1440×900, 1920×1080 — la vidéo pleine largeur dans son cadre, bande dessous, rien ne défile -----
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" });
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
    });
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "sortie du plein écran");
    for (const viewport of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }, { width: 1720, height: 870 }, { width: 1920, height: 1080 }]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(200);
      const m = await page.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
        const f = document.querySelector("#pl-frame"), bl = f.querySelector(".bulb");
        return {
          lay: document.querySelector("#player").dataset.lay, sh: document.querySelector("#player").scrollHeight, ih: innerHeight, iw: innerWidth,
          frame: r("#pl-frame"), video: r(".pl-video"), band: r("#pl-band"), play: r("#pl-band [data-yc=play]"),
          title: document.querySelector("#pl-pc-h").innerText, artist: document.querySelector("#pl-pc-a").innerText,
          more: [...document.querySelectorAll("#pl-band [data-ytmore]")].map((e) => e.innerText.trim()),
          bulbs: f.querySelectorAll(".bulb").length, dims: f.querySelectorAll(".bulb.dim").length,
          anim: getComputedStyle(bl).animationName, dur: getComputedStyle(bl).animationDuration,
        };
      });
      check(m.lay === "pc", "disposition ordinateur attendue : " + m.lay);
      check(m.sh <= m.ih + 1, "le lecteur défile sur ordinateur (" + viewport.width + "×" + viewport.height + ")");
      check(Math.abs((m.frame.l + m.frame.r) / 2 - m.iw / 2) <= 1, "cadre vidéo centré attendu");
      check(m.video.w >= 1000 && m.video.w >= m.frame.w - 70, "vidéo pleine largeur attendue : " + m.video.w);
      check(m.band.t >= m.frame.b - 0.5 && Math.abs(m.band.w - m.frame.w) <= 1 && m.band.b <= m.ih + 1, "bande de commandes sous la vidéo attendue : " + JSON.stringify([m.frame, m.band]));
      check(m.title && m.artist && m.more.length === 1 && m.more[0] === "Autre vidéo", "titre, artiste et « Autre vidéo » attendus dans la bande : " + JSON.stringify(m));
      check(m.play && Math.abs(m.play.w - 66) <= 1 && Math.abs(m.play.h - 66) <= 1, "bouton lecture-pause rond de 66 px attendu : " + JSON.stringify(m.play));
      check(m.bulbs > 20 && m.dims > 0 && m.anim === "bulbBlink" && m.dur === "1.2s", "ampoules du cadre vidéo absentes : " + JSON.stringify([m.bulbs, m.dims, m.anim, m.dur]));
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    check((await page.evaluate(() => getComputedStyle(document.querySelector("#player .pl-frame .bulb")).animationName)) === "none", "ampoules fixes en mouvement réduit attendues");
    await ctx.close();
  }
});

test("Lecteur ordinateur : titre et artiste non tronqués, avatar de la pastille lisible, fenêtre étroite en PC", async ({ base }) => {
  const { ctx, page } = await newPhone(base, { s2: SEED.s2 }, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
  });
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "vidéo karaoké choisie");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
  await exitPlayerFullscreen(page); // hors plein écran : bande sous le cadre
  const m = await page.evaluate(() => {
    const t = document.querySelector("#pl-pc-h"), a = document.querySelector("#pl-pc-a"), w = document.querySelector("#pl-who"), av = w.querySelector(".av"), play = document.querySelector("#pl-band [data-yc=play]");
    const ctl = document.querySelector("#pl-band .pcp-ctl"), left = document.querySelector("#pl-band .pcp-left");
    const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
    return {
      title: t.innerText, titleFits: t.scrollWidth <= t.clientWidth + 1, artist: a.innerText, artistFits: a.scrollWidth <= a.clientWidth + 1,
      titleW: t.clientWidth, titleSW: t.scrollWidth, tf: parseFloat(getComputedStyle(t).fontSize), af: parseFloat(getComputedStyle(a).fontSize),
      stacked: a.getBoundingClientRect().top >= t.getBoundingClientRect().bottom - 1, leftAlign: Math.abs(t.getBoundingClientRect().left - a.getBoundingClientRect().left) <= 1,
      gap: ctl.getBoundingClientRect().left - left.getBoundingClientRect().right,
      who: w.innerText.trim(), whoVis: !w.hidden && w.getBoundingClientRect().width > 0, av: av ? r(av) : null, avFont: av ? parseFloat(getComputedStyle(av).fontSize) : 0,
      band: r(document.querySelector("#pl-band")), sh: document.querySelector("#player").scrollHeight, ih: innerHeight,
      playMid: (r(play).l + r(play).r) / 2, iw: innerWidth,
      slider: !!document.querySelector('#pl-band .pvtrk[role="slider"]'), playAfterTitle: r(play).l > r(left).r + 20,
      playIcon: (() => { const i = play.querySelector("svg").getBoundingClientRect(), b = r(play); return { dx: +(((i.left + i.right) - (b.l + b.r)) / 2).toFixed(2), dy: +(((i.top + i.bottom) - (b.t + b.b)) / 2).toFixed(2) }; })(),
    };
  });
  check(m.title === "Le Lion est mort ce soir" && m.artist === "Pow Wow", "titre/artiste attendus dans la bande : " + m.title + " / " + m.artist);
  check(m.titleFits && m.artistFits, "titre et artiste ne doivent pas être tronqués sur ordinateur : " + JSON.stringify(m));
  check(m.stacked && m.leftAlign && m.tf >= 22 && m.af >= 16, "titre et artiste empilés, alignés à gauche, tailles lisibles (≥ 22 px / ≥ 16 px) attendus : " + JSON.stringify(m));
  check(m.gap >= 24, "au moins 24 px entre le bloc titre/artiste et les commandes attendus : " + m.gap);
  check(m.whoVis && m.who.length > 0 && m.av && Math.abs(m.av.w - 32) <= 1 && Math.abs(m.av.h - 32) <= 1 && m.avFont >= 14, "avatar de la pastille (32 px, initiale lisible) attendu : " + JSON.stringify(m));
  check(m.slider && m.playAfterTitle, "barre de défilement et bouton lecture après le titre attendus dans la bande : " + JSON.stringify([m.slider, m.playAfterTitle]));
  check(Math.abs(m.playIcon.dx) <= 1 && Math.abs(m.playIcon.dy) <= 1, "icône du bouton lecture centrée dans le disque (ordinateur) : " + JSON.stringify(m.playIcon));
  check(m.sh <= m.ih + 1 && m.band.b <= m.ih + 1, "cadre + bande doivent tenir sans défilement à 1280×800");
  await ctx.close();
  // fenêtre étroite de PC (sans écran tactile) : mise en page ordinateur, pas d'écran « Tourne ton téléphone »
  const N = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 390, height: 844 } });
  await N.ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
  });
  await N.page.click("#spot");
  await N.page.waitForSelector("#screen.result");
  await N.page.click("#screen [data-ytdraw]");
  await N.page.waitForSelector("#player:not([hidden])");
  await until(async () => (await N.page.locator("#player iframe").count()) > 0, 6000, "vidéo chargée");
  const n = await N.page.evaluate(() => ({ lay: document.querySelector("#player").dataset.lay, rot: document.querySelector("#player").classList.contains("rot-on"), rotHidden: document.querySelector("#pl-rot").hidden, outerHidden: document.querySelector(".pl-outer").hidden }));
  check(n.lay === "pc" && !n.rot && n.rotHidden && !n.outerHidden, "fenêtre étroite de PC : mise en page ordinateur attendue sans « Tourne ton téléphone » : " + JSON.stringify(n));
  // fenêtre étroite : titre/artiste empilés et commandes sans chevauchement
  await exitPlayerFullscreen(N.page);
  await N.page.waitForTimeout(200);
  const nn = await N.page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect(), t = document.querySelector("#pl-pc-h"), a = document.querySelector("#pl-pc-a"), ctl = document.querySelector("#pl-band .pcp-ctl"), left = document.querySelector("#pl-band .pcp-left"), band = document.querySelector("#pl-band").getBoundingClientRect();
    return { stacked: r(a).top >= r(t).bottom - 1, overlapX: Math.min(r(left).right, r(ctl).right) - Math.max(r(left).left, r(ctl).left), overlapY: Math.min(r(left).bottom, r(ctl).bottom) - Math.max(r(left).top, r(ctl).top), tf: parseFloat(getComputedStyle(t).fontSize), af: parseFloat(getComputedStyle(a).fontSize), bandIn: band.left >= -1 && band.right <= innerWidth + 1 && band.bottom <= innerHeight + 1 };
  });
  check(nn.stacked && nn.tf >= 22 && nn.af >= 16 && nn.bandIn, "fenêtre étroite : titre/artiste empilés lisibles dans la fenêtre attendus : " + JSON.stringify(nn));
  check(!(nn.overlapX > 1 && nn.overlapY > 1), "fenêtre étroite : titre/artiste ne doivent pas chevaucher les commandes : " + JSON.stringify(nn));
  await N.ctx.close();
});
test("Lecteur : plein écran PC (barre dans la vidéo, sans bouton ⛶), ampoules et bande à plusieurs tailles", async ({ base }) => {
  const fakeSearch = async (ctx) => {
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
    });
  };
  // mesure : ampoules par rapport à la vidéo et au cadre, barre ou bande du bas dans la fenêtre
  const mesure = (page) => page.evaluate(() => {
    const f = document.querySelector("#pl-frame"), v = document.querySelector("#player .pl-video");
    const bar = document.querySelector("#pl-bar"), band = document.querySelector("#pl-band");
    const fb = f.getBoundingClientRect(), vb = v.getBoundingClientRect();
    const bulbs = [...f.querySelectorAll(":scope > .bulb")].map((e) => e.getBoundingClientRect());
    const overlap = bulbs.filter((x) => x.right > vb.left + 0.01 && x.left < vb.right - 0.01 && x.bottom > vb.top + 0.01 && x.top < vb.bottom - 0.01).length;
    const outside = bulbs.filter((x) => x.left < fb.left - 0.51 || x.right > fb.right + 0.51 || x.top < fb.top - 0.51 || x.bottom > fb.bottom + 0.51).length;
    const vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden";
    const br = bar.getBoundingClientRect(), bd = band.getBoundingClientRect(), pv = document.querySelector("#preview-bar");
    const R = (b) => ({ l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height });
    return {
      lay: document.querySelector("#player").dataset.lay, iw: innerWidth, ih: innerHeight,
      fs: document.fullscreenElement ? document.fullscreenElement.id : "", full: document.querySelector("#player").classList.contains("pl-full"),
      menu: document.querySelector("#player").classList.contains("menu"), frame: R(fb), video: R(vb),
      bulbs: bulbs.length, overlap, outside,
      barVis: vis(bar), bar: R(br), bandVis: vis(band), band: R(bd),
      pv: pv && !pv.hidden ? R(pv.getBoundingClientRect()) : null,
    };
  });
  const checkMesure = (m, quoi) => {
    check(m.bulbs > 20, "ampoules du cadre vidéo absentes (" + quoi + ")");
    check(m.overlap === 0, m.overlap + " ampoule(s) chevauchent la vidéo (" + quoi + ") : " + JSON.stringify([m.frame, m.video]));
    check(m.outside === 0, m.outside + " ampoule(s) sortent du cadre (" + quoi + ") : " + JSON.stringify(m.frame));
    check(m.video.l >= m.frame.l + 4 && m.video.r <= m.frame.r - 4 && m.video.t >= m.frame.t + 4 && m.video.b <= m.frame.b - 4, "la vidéo doit être dans son cadre (" + quoi + ") : " + JSON.stringify([m.frame, m.video]));
    check(m.frame.l >= -0.5 && m.frame.r <= m.iw + 0.5 && m.frame.t >= -0.5 && m.frame.b <= m.ih + 0.5, "cadre hors de la fenêtre (" + quoi + ") : " + JSON.stringify(m.frame));
  };
  // ----- ordinateur : le clic « Lancer la vidéo » passe #player en plein écran (pas de bouton ⛶) -----
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
    await fakeSearch(ctx);
    await ctx.addInitScript(() => {
      window.__fsCalls = [];
      const orig = Element.prototype.requestFullscreen;
      Element.prototype.requestFullscreen = function () { window.__fsCalls.push(this.id || this.tagName); return orig ? orig.apply(this, arguments) : Promise.reject(new Error("non")); };
    });
    await page.reload();
    await page.waitForSelector("#screen");
    check((await page.locator("[data-ytfs]").count()) === 0, "aucun bouton ⛶ « Plein écran » ne doit rester dans la page");
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden && document.fullscreenElement === document.querySelector("#player"); }), 6000, "lecteur prêt en plein écran");
    const calls = await page.evaluate(() => window.__fsCalls.slice());
    check(calls.includes("player") && calls.every((x) => x === "player"), "requestFullscreen devrait être appelé sur #player à l'ouverture : " + JSON.stringify(calls));
    check((await page.evaluate(() => document.querySelector("#player").classList.contains("pl-full"))), "classe du plein écran attendue sur #player");
    // en plein écran : cadre à toute la hauteur disponible (ici largeur 100 %), bande remplacée par la barre dans la vidéo
    let m = await mesure(page);
    check(m.fs === "player" && m.lay === "pc" && m.full, "plein écran ordinateur attendu : " + JSON.stringify([m.lay, m.fs, m.full]));
    checkMesure(m, "PC 1280×800 en plein écran");
    check(!m.bandVis && m.menu && m.barVis, "en plein écran : bande cachée, barre et défi visibles au début de la lecture (4 s) : " + JSON.stringify([m.bandVis, m.menu, m.barVis]));
    check(Math.abs(m.frame.w - 1280) <= 1 && m.frame.h >= 700 && m.video.w >= 1200 && m.video.h >= 660, "cadre et vidéo les plus grands possibles à 1280×800 en plein écran : " + JSON.stringify([m.frame, m.video]));
    // un mouvement de la souris ouvre la barre sur le bas de la vidéo, à l'intérieur du cadre
    await page.mouse.move(200, 300);
    await page.mouse.move(260, 320);
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "barre ouverte au mouvement de la souris");
    m = await mesure(page);
    check(m.barVis, "barre du bas visible attendue en plein écran");
    check(m.bar.l >= m.video.l + 15 && m.bar.r <= m.video.r - 15 && m.bar.t >= m.video.t && m.bar.b <= m.video.b - 15, "barre posée DANS la vidéo (marges 16 px) attendue : " + JSON.stringify([m.bar, m.video]));
    const pcBar = await page.evaluate(() => {
      const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const t = document.querySelector("#pl-bt"), a = document.querySelector("#pl-ba"), ctl = document.querySelector("#pl-bar .pvctl"), tit = document.querySelector("#pl-bar .pvtit"), who = document.querySelector("#pl-who-bar"), more = document.querySelector("#pl-bar [data-ytmore]"), bar = document.querySelector("#pl-bar");
      return {
        title: t.innerText, artist: a.innerText, tf: parseFloat(getComputedStyle(t).fontSize), af: parseFloat(getComputedStyle(a).fontSize),
        stacked: R(a).t >= R(t).b - 1, leftAlign: Math.abs(R(t).l - R(a).l) <= 1,
        gap: R(ctl).l - R(tit).r,
        ctlOk: ctl.querySelectorAll("[data-yc]").length === 1 && !!document.querySelector('#pl-bar .pl-play'),
        slider: !!document.querySelector('#pl-bar .pvtrk[role="slider"]') && !!document.querySelector('#pl-bar .pvsc'),
        whoVis: !who.hidden && who.getBoundingClientRect().width > 0 && who.innerText.trim().length > 0,
        moreTxt: more.innerText.trim(), moreVis: more.getBoundingClientRect().width > 0,
        titleIn: R(t).l >= R(bar).l && R(t).r <= R(bar).r,
        playIcon: (() => { const p = document.querySelector("#pl-bar .pl-play"), i = p.querySelector("svg").getBoundingClientRect(), b = p.getBoundingClientRect(); return { dx: +(((i.left + i.right) - (b.left + b.right)) / 2).toFixed(2), dy: +(((i.top + i.bottom) - (b.top + b.bottom)) / 2).toFixed(2) }; })(),
      };
    });
    check(pcBar.title.length > 0 && pcBar.artist.length > 0 && pcBar.stacked && pcBar.leftAlign && pcBar.tf >= 22 && pcBar.af >= 16, "barre PC : titre et artiste empilés, alignés à gauche, lisibles (≥ 22 / ≥ 16 px) attendus : " + JSON.stringify(pcBar));
    check(pcBar.gap >= 24 && pcBar.titleIn, "barre PC : au moins 24 px entre titre/artiste et les commandes attendus : " + JSON.stringify(pcBar));
    check(pcBar.ctlOk && pcBar.slider && pcBar.whoVis && pcBar.moreVis && pcBar.moreTxt === "Autre vidéo", "barre PC : bouton lecture, barre de défilement, pastille du chanteur et « Autre vidéo » attendus : " + JSON.stringify(pcBar));
    check(Math.abs(pcBar.playIcon.dx) <= 1 && Math.abs(pcBar.playIcon.dy) <= 1, "icône du bouton lecture centrée dans le disque (PC plein écran) : " + JSON.stringify(pcBar.playIcon));
    // plus de panneau de choix : « Autre vidéo » reste utilisable en plein écran et affiche son message
    check((await page.locator("#pl-more").count()) === 0, "l'ancien panneau de choix « Autre vidéo » ne doit plus exister");
    await page.click("#pl-bar [data-ytmore]");
    await until(async () => /Plus d'autre vidéo karaoké pour cette chanson/.test(await page.locator("#pl-msg").innerText()), 4000, "message « Plus d'autre vidéo karaoké pour cette chanson »");
    // la barre se referme seule après ~4 s sans mouvement de la souris
    await page.mouse.move(300, 300);
    await page.mouse.move(340, 320);
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "barre rouverte");
    await page.waitForTimeout(1200);
    check(await page.evaluate(() => document.querySelector("#player").classList.contains("menu")), "la barre ne doit pas se fermer tout de suite");
    await until(() => page.evaluate(() => !document.querySelector("#player").classList.contains("menu")), 6000, "la barre se referme seule après ~4 s sans mouvement");
    // jamais fermée pendant qu'on la survole
    await page.mouse.move(320, 310);
    await page.mouse.move(360, 330);
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "barre rouverte avant survol");
    const barBox = await page.locator("#pl-bar").boundingBox();
    await page.mouse.move(barBox.x + barBox.width / 2, barBox.y + barBox.height / 2);
    await page.waitForTimeout(4600);
    check(await page.evaluate(() => document.querySelector("#player").classList.contains("menu")), "la barre ne doit jamais se fermer pendant qu'on la survole");
    await page.mouse.move(120, 120);
    await until(() => page.evaluate(() => !document.querySelector("#player").classList.contains("menu")), 6000, "la barre se referme après avoir quitté le survol");
    // sortir du plein écran (Échap, geste retour) ne ferme pas le lecteur : il reste ouvert en mode normal
    await page.keyboard.press("Escape");
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "Échap quitte le plein écran");
    await page.waitForTimeout(250);
    check(!(await page.locator("#player").isHidden()), "Échap en plein écran ne doit pas fermer le lecteur");
    // plusieurs tailles d'écran d'ordinateur : ampoules contenues, bande du bas dans la fenêtre, vidéo la plus grande possible
    for (const vp of [{ width: 1280, height: 800 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(250);
      m = await mesure(page);
      check(m.lay === "pc" && m.fs === "" && !m.full, "disposition ordinateur attendue (" + vp.width + "×" + vp.height + ") : " + JSON.stringify([m.lay, m.fs, m.full]));
      checkMesure(m, "PC " + vp.width + "×" + vp.height);
      check(m.bandVis, "bande de commandes absente (PC " + vp.width + "×" + vp.height + ")");
      check(m.band.t >= m.frame.b - 0.5 && m.band.b <= m.ih + 0.5 && m.band.l >= -0.5 && m.band.r <= m.iw + 0.5, "bande du bas coupée ou hors fenêtre (PC " + vp.width + "×" + vp.height + ") : " + JSON.stringify([m.frame, m.band, m.ih]));
      check(m.video.w >= m.frame.w - 70 && m.video.w >= 1000, "vidéo pleine largeur attendue (" + vp.width + "×" + vp.height + ") : " + m.video.w);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(200);
    // bandeau d'aperçu Netlify visible : le lecteur commence sous le bandeau, rien n'est coupé en bas
    await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; window.dispatchEvent(new Event("resize")); });
    await page.waitForTimeout(250);
    m = await mesure(page);
    check(m.pv && m.frame.t >= m.pv.b - 0.5, "le cadre doit rester sous le bandeau d'aperçu : " + JSON.stringify([m.pv, m.frame]));
    checkMesure(m, "PC 1280×800 avec bandeau d'aperçu");
    check(m.bandVis && m.band.b <= m.ih + 0.5 && m.band.t >= m.frame.b - 0.5, "bande du bas coupée avec le bandeau d'aperçu : " + JSON.stringify([m.frame, m.band, m.pv, m.ih]));
    await page.evaluate(() => { document.querySelector("#preview-bar").hidden = true; window.dispatchEvent(new Event("resize")); });
    await page.waitForTimeout(150);
    // Échap en mode normal (sans plein écran) ferme toujours le lecteur
    await page.keyboard.press("Escape");
    await until(() => page.locator("#player").isHidden(), 3000, "Échap ferme le lecteur en mode normal");
    // rouvert depuis la fiche d'une chanson : plein écran demandé, la croix ferme le lecteur et quitte le plein écran
    const sid = Object.keys(SEED)[0];
    await tab(page, "catalogue");
    await page.click(`#list button[data-id="${sid}"]`);
    await page.click(`#pane-fiche [data-yt="${sid}"]`);
    await page.waitForSelector("#player:not([hidden])");
    await until(() => page.evaluate(() => document.fullscreenElement === document.querySelector("#player")), 4000, "plein écran à la réouverture depuis la fiche");
    await page.click("#player [data-ytclose]");
    await until(() => page.locator("#player").isHidden(), 3000, "lecteur fermé par la croix");
    await until(() => page.evaluate(() => !document.fullscreenElement), 3000, "fermer le lecteur doit quitter le plein écran");
    await ctx.close();
  }
  // ----- mode télé : jamais de plein écran, ni de bouton ⛶, ampoules et barre dans l'écran (960×540 et 1280×720) -----
  {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, { ytKey: "cle-test" }, { viewport: { width: 960, height: 540 }, reducedMotion: "no-preference" });
    await fakeSearch(ctx);
    await ctx.addInitScript(() => {
      window.__fsCalls = [];
      const orig = Element.prototype.requestFullscreen;
      Element.prototype.requestFullscreen = function () { window.__fsCalls.push(this.id || this.tagName); return orig ? orig.apply(this, arguments) : Promise.reject(new Error("non")); };
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt en télé");
    check((await page.evaluate(() => window.__fsCalls.length)) === 0 && !(await page.evaluate(() => !!document.fullscreenElement)), "pas de plein écran demandé en mode télé");
    check((await page.locator("[data-ytfs]").count()) === 0, "aucun bouton ⛶ ne doit rester en mode télé");
    await page.keyboard.press("ArrowDown"); // ouvre le menu du bas
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "menu télé ouvert");
    const tvm = await page.evaluate(() => ({ tit: getComputedStyle(document.querySelector("#pl-bar .pvtit")).display, title: document.querySelector("#pl-bt").textContent, artist: document.querySelector("#pl-ba").textContent }));
    check(tvm.tit !== "none" && tvm.title.length > 0 && tvm.artist.length > 0, "barre télé : titre et artiste attendus dans le bloc titre : " + JSON.stringify(tvm));
    for (const vp of [{ width: 960, height: 540 }, { width: 1280, height: 720 }]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(250);
      // un changement de taille referme le menu télé : on le rouvre pour contrôler la barre du bas
      if (!(await page.evaluate(() => document.querySelector("#player").classList.contains("menu")))) { await page.keyboard.press("ArrowDown"); await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "menu télé rouvert"); await page.waitForTimeout(100); }
      const m = await mesure(page);
      check(m.lay === "tv" && m.fs === "", "mode télé attendu (" + vp.width + "×" + vp.height + ") : " + JSON.stringify([m.lay, m.fs]));
      checkMesure(m, "télé " + vp.width + "×" + vp.height);
      check(m.barVis && m.bar.t >= m.frame.t && m.bar.b <= m.frame.b && m.bar.b <= m.ih + 0.5 && m.bar.l >= m.video.l + 15 && m.bar.r <= m.video.r - 15, "barre du menu télé coupée ou hors de la vidéo (" + vp.width + "×" + vp.height + ") : " + JSON.stringify([m.bar, m.video, m.ih]));
    }
    await ctx.close();
  }
});
test("Lecteur : téléphone plein écran, cadre d'ampoules sur tout l'écran et vidéo 16:9 centrée (844×390, 915×412, 932×430, 780×360)", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 844, height: 390 }, hasTouch: true });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
  });
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "vidéo karaoké choisie");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
  // le menu du téléphone s'ouvre au toucher sur la vidéo ; la barre reste posée sur le bas de la vidéo
  await until(async () => ["play", "go"].includes(await page.locator(".pl-cover").getAttribute("data-mode")), 9000, "vitre de lecture");
  if (await page.evaluate(() => document.querySelector("#player").classList.contains("menu"))) { await page.click("#player .pl-cover"); await page.waitForTimeout(80); }
  await page.click("#player .pl-cover");
  await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "menu téléphone ouvert au toucher");
  const first = await page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
    return { video: r("#player .pl-video"), bar: r("#pl-bar"), barVis: getComputedStyle(document.querySelector("#pl-bar")).visibility };
  });
  check(first.barVis === "visible" && first.bar.l >= first.video.l - 0.5 && first.bar.r <= first.video.r + 0.5 && first.bar.t >= first.video.t && first.bar.b <= first.video.b + 0.5, "barre du téléphone posée sur le bas de la vidéo attendue : " + JSON.stringify(first));
  await page.click("#player .pl-cover");
  await page.waitForTimeout(80);
  for (const [w, h] of [[844, 390], [915, 412], [932, 430], [780, 360]]) {
    await exitPlayerFullscreen(page);
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const f = document.querySelector("#pl-frame"), v = document.querySelector("#player .pl-video");
      const fb = f.getBoundingClientRect(), vb = v.getBoundingClientRect();
      const bulbs = [...f.querySelectorAll(":scope > .bulb")].map((e) => e.getBoundingClientRect());
      const overlap = bulbs.filter((x) => x.right > vb.left + 0.01 && x.left < vb.right - 0.01 && x.bottom > vb.top + 0.01 && x.top < vb.bottom - 0.01).length;
      const outside = bulbs.filter((x) => x.left < fb.left - 0.51 || x.right > fb.right + 0.51 || x.top < fb.top - 0.51 || x.bottom > fb.bottom + 0.51).length;
      const cs = getComputedStyle(f);
      return {
        lay: document.querySelector("#player").dataset.lay, rot: document.querySelector("#player").classList.contains("rot-on"), iw: innerWidth, ih: innerHeight,
        frame: { l: fb.left, r: fb.right, t: fb.top, b: fb.bottom, w: fb.width, h: fb.height },
        video: { l: vb.left, r: vb.right, t: vb.top, b: vb.bottom, w: vb.width, h: vb.height },
        n: bulbs.length, overlap, outside, bg: cs.backgroundImage, bgc: cs.backgroundColor,
        bandHidden: document.querySelector("#pl-band").hidden || getComputedStyle(document.querySelector("#pl-band")).display === "none",
        barDisp: getComputedStyle(document.querySelector("#pl-bar")).display,
      };
    });
    const quoi = "téléphone " + w + "×" + h;
    check(m.lay === "phone" && !m.rot, "disposition téléphone paysage attendue (" + quoi + ") : " + JSON.stringify([m.lay, m.rot]));
    check(Math.abs(m.frame.l) <= 0.5 && Math.abs(m.frame.t) <= 0.5 && Math.abs(m.frame.w - m.iw) <= 1 && Math.abs(m.frame.h - m.ih) <= 1, "le cadre d'ampoules doit occuper tout l'écran (" + quoi + ") : " + JSON.stringify(m.frame));
    check(m.n > 20 && m.overlap === 0 && m.outside === 0, "ampoules sur le pourtour de l'écran, aucune sur la vidéo (" + quoi + ") : " + JSON.stringify([m.n, m.overlap, m.outside]));
    check(Math.abs(m.video.w / m.video.h - 16 / 9) < 0.02, "la vidéo 16:9 ne doit pas être recadrée ni zoomée (" + quoi + ") : " + m.video.w + "×" + m.video.h);
    check(m.video.h >= m.ih * 0.95 - 0.5, "vidéo à au moins 95 % de la hauteur utile (" + quoi + ") : " + m.video.h + " / " + m.ih);
    check(Math.abs((m.video.l + m.video.r) / 2 - m.iw / 2) <= 1 && m.video.t >= m.frame.t + 4 && m.video.b <= m.frame.b - 4, "vidéo centrée dans le cadre (" + quoi + ") : " + JSON.stringify(m.video));
    check(/gradient/i.test(m.bg) && !/rgb\(0, 0, 0\)/.test(m.bgc), "les côtés du cadre doivent être aux couleurs de la scène, pas en noir (" + quoi + ") : " + m.bg + " / " + m.bgc);
    check(m.bandHidden && m.barDisp !== "none", "téléphone : bande PC cachée, barre du téléphone présente (" + quoi + ") : " + JSON.stringify([m.bandHidden, m.barDisp]));
  }
  await ctx.close();
});
test("Lecteur : recherche YouTube et messages d'erreur selon la réponse", async ({ base }) => {
  const openSearch = async (handler) => {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
    await ctx.route("https://www.googleapis.com/youtube/**", handler);
    await tab(page, "catalogue");
    await page.click('#list button[data-id="s1"]');
    await page.click('#pane-fiche [data-yt="s1"]');
    await page.waitForSelector("#player:not([hidden])");
    await until(() => page.evaluate(() => { const p = document.querySelector("#pl-msg"); return p.textContent.trim().length > 0; }), 8000, "message de recherche YouTube");
    return { ctx, page, msg: (await page.locator("#pl-msg").innerText()).trim() };
  };
  { // quota épuisé (403 quotaExceeded)
    const r = await openSearch((route) => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: 403, message: "The request cannot be completed because you have exceeded your quota.", errors: [{ reason: "quotaExceeded" }] } }) }));
    check(r.msg === "Le quota de recherches du jour est atteint, réessaie demain.", "message de quota épuisé attendu : " + r.msg);
    await r.ctx.close();
  }
  { // clé refusée / adresse non autorisée (403 sans « quota »)
    const r = await openSearch((route) => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: 403, message: "The referer is not allowed.", errors: [{ reason: "ipRefererBlocked" }] } }) }));
    check(/La clé YouTube refuse cette adresse/.test(r.msg), "message de clé refusée (403 referer) attendu : " + r.msg);
    await r.ctx.close();
  }
  { // 403 générique, sans « quota »
    const r = await openSearch((route) => route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: 403, errors: [{ reason: "forbidden" }] } }) }));
    check(/La clé YouTube refuse cette adresse/.test(r.msg), "message de clé refusée (403 sans quota) attendu : " + r.msg);
    await r.ctx.close();
  }
  { // réseau coupé
    const r = await openSearch((route) => route.abort("failed"));
    check(/Pas de réponse de YouTube/.test(r.msg), "message de panne réseau attendu : " + r.msg);
    await r.ctx.close();
  }
  { // aucun résultat intégrable : message clair, fenêtre « Pas de vidéo », plus de panneau ni de bouton « Chercher sur YouTube »
    const r = await openSearch((route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) }));
    check(r.msg === "Aucune vidéo karaoké lisible ici pour cette chanson. Tire une autre chanson, ou mets un lien dans sa fiche.", "message d'aucune vidéo lisible attendu : " + r.msg);
    await r.page.waitForSelector("#novideo:not([hidden])", { timeout: 4000 });
    const more = await r.page.evaluate(() => ({ panel: document.querySelectorAll("#pl-more").length, links: [...document.querySelectorAll("#player a")].map((a) => a.innerText.trim()), paste: !!document.querySelector("#pl-url") }));
    check(more.panel === 0 && more.paste === false && !more.links.some((t) => /Chercher sur YouTube|Ouvrir dans YouTube|Coller/.test(t)), "plus de panneau, de lien à coller ni de lien YouTube dans le lecteur : " + JSON.stringify(more));
    await r.ctx.close();
  }
});

test("Filtres du tirage et du catalogue indépendants ; ambiance par la roue ; difficulté dans les filtres avancés", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await openSettings(page);
  check((await page.locator('#sheet-box .tiles4 [data-fmood]').count()) === 4, "4 tuiles d'ambiance attendues");
  check((await page.locator('#sheet-box [data-fmood="roue"]').innerText()).includes("Au hasard"), "« Au hasard » attendu en premier");
  await page.click('#sheet-box [data-fmood="festif"]');
  check((await page.locator('#sheet-box [data-fmood="festif"]').getAttribute("aria-pressed")) === "true", "l'ambiance choisie devrait être sélectionnée");
  await page.click('#sheet-box [data-fmood="festif"]');
  check((await page.locator('#sheet-box [data-fmood="roue"]').getAttribute("aria-pressed")) === "true", "toucher l'ambiance choisie devrait revenir à « Au hasard »");
  await page.click('#sheet-box [data-fmood="festif"]');
  await closeSettings(page);
  for (let i = 0; i < 4; i++) {
    await goHome(page);
    await page.click("#spot");
    const t = await page.locator("#screen h2").innerText();
    check(["Dancing Queen", "Le Lion est mort ce soir"].includes(t), "le tirage « Ça danse » a donné : " + t);
  }
  // « Au hasard » : la roue choisit l'ambiance, puis une chanson de cette ambiance
  await goHome(page);
  await setMood(page, "roue");
  for (let i = 0; i < 3; i++) {
    await goHome(page);
    await page.click("#spot");
    const c = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
    check(["festif", "energie", "doux"].includes(c.wheel) && c.mood === c.wheel, "la chanson devrait avoir l'ambiance choisie par la roue : " + JSON.stringify(c));
  }
  // filtres avancés : la difficulté y est ; choisir « Facile » filtre le tirage
  await goHome(page);
  await openSettings(page);
  await page.click('#sheet-box [data-fmood="festif"]');
  await page.click('#sheet-box [data-pfilters]');
  await page.waitForSelector('#sheet-box[data-kind="filters"]');
  check((await page.locator('#sheet-box .tiles3 [data-fk="diff"]').count()) === 3, "les 3 tuiles de difficulté devraient être dans les filtres avancés");
  check(/Difficulté/.test(await page.locator('#sheet-box').innerText()), "libellé « Difficulté » attendu");
  check((await page.locator('#sheet-box [data-fopen="diff"]').count()) === 0, "la difficulté ne doit plus être une ligne repliable");
  await page.click('#sheet-box [data-fk="diff"][data-fv="1"]');
  check((await page.locator('#sheet-box [data-fk="diff"][data-fv="1"]').getAttribute("aria-pressed")) === "true", "la tuile Facile devrait être sélectionnée");
  await page.click('#sheet-box [data-fk="diff"][data-fv="1"]');
  check((await page.locator('#sheet-box .tiles3 [aria-pressed="true"]').count()) === 0, "retoucher la tuile de difficulté choisie devrait revenir à toutes");
  await page.click('#sheet-box [data-fk="diff"][data-fv="1"]');
  await page.click('#sheet-box .ffoot [data-close]');
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  check(/1 actif/.test(await page.locator('#sheet-box [data-pfilters]').innerText()), "la ligne « Filtres avancés » devrait indiquer « 1 actif »");
  await closeSettings(page);
  await page.click("#spot");
  const t1 = await page.locator("#screen h2").innerText();
  check(t1 === "Le Lion est mort ce soir", "avec la difficulté Facile, seule cette chanson devrait sortir : " + t1);
  // le catalogue garde ses propres filtres
  await goHome(page);
  await openSettings(page);
  await page.click('#sheet-box [data-fmood="festif"]');
  await page.click('#sheet-box [data-fmood="roue"]');
  await page.click('#sheet-box [data-pfilters]');
  await page.waitForSelector('#sheet-box[data-kind="filters"]');
  await page.click('#sheet-box .ffoot [data-freset]');
  await page.click('#sheet-box .ffoot [data-close]');
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  await closeSettings(page);
  await tab(page, "catalogue");
  check((await page.locator("#list > li").count()) === 6, "le catalogue devrait montrer les 6 chansons, sans le filtre du tirage");
  await ctx.close();
});

test("Favori depuis la liste du catalogue", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "catalogue");
  await page.locator("#list [data-lfav]").first().click();
  const favs = Object.values(await songsOf(page)).filter((s) => s.fav).length;
  check(favs === 2, "il devrait y avoir 2 favoris, il y en a " + favs);
  await ctx.close();
});

test("Fiche chanson : enregistrement automatique, Annuler, Exclure du tirage, suppression Oui / Non", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("karaoke-songs")); s.s1.link = "https://www.youtube.com/watch?v=exemple"; localStorage.setItem("karaoke-songs", JSON.stringify(s)); });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  const song = async (id) => (await songsOf(page))[id];
  await page.click('#list button[data-id="s1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche ouverte");
  // une seule fiche : plus de boutons Modifier / Chantée, ni d'étoiles, ni de pied Annuler / Enregistrer
  check((await page.locator("#sheet-box [data-edit], #sheet-box [data-sungs], #sheet-box .row3, #sheet-box [data-esave], #sheet-box [data-ecancel]").count()) === 0, "l'ancienne fiche (Modifier, Chantée, Annuler/Enregistrer) ne doit plus exister");
  check(/Lancer la vidéo/.test(await page.locator('#sheet-box [data-yt="s1"]').innerText()), "bouton « Lancer la vidéo » attendu");
  check((await page.locator("#sheet-box .tiles3 [data-fmood]").count()) === 3 && (await page.locator('#sheet-box [data-fmood="roue"], #sheet-box [data-fmood=""]').count()) === 0 && !/Au hasard/.test(await page.locator("#sheet-box").innerText()), "3 tuiles d'ambiance sans « Au hasard » attendues");
  check((await page.locator("#sheet-box .tiles3 [data-fdiff]").count()) === 3, "3 tuiles de difficulté attendues");
  const diffTxt = (await page.locator("#sheet-box .tiles3 [data-fdiff]").allInnerTexts()).join(" ").replace(/\s+/g, " ").trim();
  check(diffTxt === "Facile Moyen Difficile", "tuiles Facile / Moyen / Difficile sans étoiles attendues : " + diffTxt);
  const mics = await page.evaluate(() => [...document.querySelectorAll("#sheet-box [data-fdiff]")].map((b) => ({ n: +b.dataset.fdiff, on: b.querySelectorAll(".dmic:not(.off)").length, off: b.querySelectorAll(".dmic.off").length })));
  check(mics.every((m) => m.on === m.n && m.off === 3 - m.n), "micros pleins/vides selon la difficulté attendus : " + JSON.stringify(mics));
  check((await page.locator("#sheet-box #s-title").innerText()) === "Dancing Queen", "titre dans l'en-tête attendu");
  check(/Disco \/ Funk/.test(await page.locator("#sheet-box .fmeta").innerText()), "ligne style sous l'artiste attendue : " + (await page.locator("#sheet-box .fmeta").innerText()));
  // cœur Favori : petit bouton rond, plus d'interrupteur Favori
  check((await page.locator('#sheet-box .fbtn.fswitch[data-ffav]').count()) === 0 && (await page.locator('#sheet-box [data-ffav]').getAttribute("aria-label")) === "Favori", "cœur Favori rond attendu à la place de l'interrupteur");
  // la fiche fermée tient sans défiler sur téléphone 390×844
  const fitPhone = await page.evaluate(() => { const b = document.querySelector("#sheet-box"); return { sh: b.scrollHeight, ch: b.clientHeight }; });
  check(fitPhone.sh <= fitPhone.ch + 1, "la fiche fermée doit tenir sans défiler à 390×844 : " + JSON.stringify(fitPhone));
  // hors mode développeur : ni « Paramètres avancés » ni son contenu ; « Exclure du tirage » est un bouton à cocher près de « Supprimer »
  check((await page.locator("#sheet-box [data-ftoggle]").count()) === 0 && (await page.locator("#sheet-box #e-title").count()) === 0 && (await page.locator("#sheet-box .fedit").count()) === 0, "hors mode développeur : ni bouton ni contenu Paramètres avancés");
  check((await page.locator("#sheet-box [data-fnokar]").innerText()).includes("Exclure du tirage") && (await page.locator("#sheet-box [data-fnokar]").getAttribute("aria-pressed")) === "false", "bouton à cocher Exclure du tirage attendu");
  const rowBtns = await page.evaluate(() => {
    const a = document.querySelector("#sheet-box [data-fnokar]"), b = document.querySelector("#sheet-box [data-fdel]"), ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
    return { same: Math.abs(ar.top - br.top) <= 2, h: Math.round(ar.height), hb: Math.round(br.height), before: !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING), icon: a.querySelector("use")?.getAttribute("href") };
  });
  check(rowBtns.same && rowBtns.h === 48 && rowBtns.hb === 48 && rowBtns.before && rowBtns.icon === "#i-square", "Exclure du tirage avant Supprimer, même ligne, 48 px, case vide attendus : " + JSON.stringify(rowBtns));
  // mode développeur : Paramètres avancés avec Langue en liste déroulante
  await page.evaluate(() => localStorage.setItem("karaoke-dev", "1"));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche rouverte en mode développeur");
  // ambiance : enregistrée tout de suite, toast « Enregistré » + « Annuler » restaure
  await page.click('#sheet-box [data-fmood="doux"]');
  check((await song("s1")).mood === "doux" && (await song("s1")).moodMine === true, "l'ambiance choisie doit être enregistrée tout de suite");
  await until(() => page.evaluate(() => !document.querySelector("#toast").hidden && /Enregistré/.test(document.querySelector("#toast").innerText)), 2000, "toast « Enregistré »");
  check((await page.locator("#toast [data-toast-act]").innerText()) === "Annuler", "lien « Annuler » attendu dans le toast");
  await page.click("#toast [data-toast-act]");
  check((await song("s1")).mood === "festif", "« Annuler » doit remettre l'ambiance d'avant");
  check((await page.locator('#sheet-box [data-fmood="festif"]').getAttribute("aria-pressed")) === "true", "la tuile de l'ambiance restaurée doit être sélectionnée");
  // toucher à nouveau la tuile choisie retire l'ambiance
  await page.click('#sheet-box [data-fmood="festif"]');
  check((await song("s1")).mood === "" && (await page.locator('#sheet-box [data-fmood="festif"]').getAttribute("aria-pressed")) === "false", "toucher l'ambiance choisie doit la retirer");
  await page.click('#sheet-box [data-fmood="festif"]');
  check((await song("s1")).mood === "festif", "retoucher la même tuile doit remettre l'ambiance");
  // cœur et difficulté enregistrés tout de suite
  await page.click("#sheet-box [data-ffav]");
  check((await song("s1")).fav === true && (await page.locator("#sheet-box [data-ffav]").getAttribute("aria-pressed")) === "true" && /on/.test(await page.locator("#sheet-box [data-ffav]").getAttribute("class")), "favori enregistré tout de suite attendu");
  await page.click("#sheet-box [data-ffav]");
  check((await song("s1")).fav === false, "retoucher le cœur doit retirer le favori");
  await page.click('#sheet-box [data-fdiff="3"]');
  check((await song("s1")).diff === 3 && (await page.locator('#sheet-box [data-fdiff="3"]').getAttribute("aria-pressed")) === "true", "difficulté enregistrée tout de suite attendue");
  const mics3 = await page.evaluate(() => [...document.querySelectorAll("#sheet-box [data-fdiff]")].map((b) => ({ n: +b.dataset.fdiff, on: b.querySelectorAll(".dmic:not(.off)").length })));
  check(mics3.every((m) => m.on === m.n), "micros pleins après changement de difficulté : " + JSON.stringify(mics3));
  // « Paramètres avancés » (mode développeur) : Langue en liste déroulante, puis les champs (sans lien vidéo)
  check((await page.locator("#e-title").isHidden()) && /Paramètres avancés/.test(await page.locator("#sheet-box [data-ftoggle]").innerText()), "les paramètres avancés doivent être repliés au départ");
  await page.click("#sheet-box [data-ftoggle]");
  check((await page.locator("#sheet-box [data-ftoggle]").getAttribute("aria-expanded")) === "true" && (await page.locator("#e-title").isVisible()) && (await page.locator("#e-artist").isVisible()), "champs titre et artiste dépliés attendus");
  check((await page.locator("#e-link, #sheet-box label:has-text('Lien de la vidéo')").count()) === 0, "le champ du lien vidéo ne doit plus exister");
  // langue : liste déroulante 16 px avec « Deviner » puis les langues
  check((await page.locator("#sheet-box #e-lang").count()) === 0, "la langue ne doit plus être dans les paramètres avancés");
  const langSel = await page.evaluate(() => { const s = document.querySelector("#sheet-box #f-lang"); return s ? { tag: s.tagName, fs: getComputedStyle(s).fontSize, opts: [...s.options].map((o) => o.textContent) } : null; });
  check(langSel && langSel.tag === "SELECT" && langSel.fs === "16px" && langSel.opts[0] === "Deviner" && langSel.opts.includes("Français") && langSel.opts.includes("Anglais"), "pilule Langue avec liste 16 px (Deviner + langues) attendue : " + JSON.stringify(langSel));
  await page.selectOption("#sheet-box #f-lang", "fr");
  check((await song("s1")).lang === "fr" && (await song("s1")).langAuto === false, "langue choisie enregistrée tout de suite");
  check(await page.evaluate(() => document.activeElement && document.activeElement.id === "f-lang"), "le focus doit rester sur la liste Langue après le choix");
  await page.fill("#e-title", "Dancing Queen (live)");
  await page.locator("#e-title").blur();
  await until(async () => (await song("s1")).title === "Dancing Queen (live)", 2000, "titre enregistré à la fin de la saisie");
  check((await song("s1")).link === "https://www.youtube.com/watch?v=exemple", "le lien vidéo existant doit être conservé après modification du titre");
  // titre vidé : message clair, l'ancien titre est gardé et la fiche ne se ferme pas
  await page.fill("#e-title", "");
  await page.locator("#e-title").blur();
  await until(async () => /Le titre ne peut pas être vide/.test(await page.locator("#e-msg").innerText()), 2000, "message « Le titre ne peut pas être vide »");
  check((await song("s1")).title === "Dancing Queen (live)", "un titre vide ne doit pas écraser l'ancien titre");
  await page.click("#sheet-box [data-close]");
  await page.waitForTimeout(150);
  check(!(await page.evaluate(() => document.querySelector("#sheet").hidden)), "la fiche ne doit pas se fermer tant que le titre est vide");
  await page.fill("#e-title", "Dancing Queen (live)");
  await page.locator("#e-title").blur();
  // « Exclure du tirage » : bouton à cocher, style allumé, marque dans la liste, chanson jamais tirée
  check(/Exclure du tirage/.test(await page.locator("#sheet-box [data-fnokar]").innerText()), "libellé « Exclure du tirage » attendu");
  await page.click("#sheet-box [data-fnokar]");
  check((await song("s1")).nokar === true && (await page.locator("#sheet-box [data-fnokar]").getAttribute("aria-pressed")) === "true" && /\bon\b/.test(await page.locator("#sheet-box [data-fnokar]").getAttribute("class")), "« Exclure du tirage » enregistré tout de suite attendu");
  const nokarStyle = await page.evaluate(() => { const b = document.querySelector("#sheet-box [data-fnokar]"), cs = getComputedStyle(b); return { color: cs.color, icon: b.querySelector("use")?.getAttribute("href") }; });
  check(nokarStyle.color === "rgb(255, 210, 63)" && nokarStyle.icon === "#i-check", "Exclure du tirage coché : texte jaune et case cochée attendus : " + JSON.stringify(nokarStyle));
  await page.click("#sheet-box [data-ftoggle]");
  await page.click("#sheet-box [data-close]");
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "fiche fermée");
  check(/Hors tirage/.test(await page.locator('#list li:has(button[data-id="s1"])').innerText()), "la ligne de la liste doit afficher « Hors tirage »");
  await tab(page, "tirage");
  const vus = [];
  for (let i = 0; i < 5; i++) {
    await goHome(page);
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    vus.push(await page.locator("#screen .rtitle").innerText());
  }
  check(vus.length === 5 && new Set(vus).size === 5 && !vus.some((t) => /Dancing Queen/.test(t)), "une chanson exclue du tirage ne doit jamais être tirée : " + vus.join(", "));
  // décochée : la chanson redevient tirable, même si elle avait été exclue par la fenêtre « Pas de version karaoké »
  await tab(page, "catalogue");
  await page.evaluate(() => localStorage.setItem("karaoke-novideo", JSON.stringify(["dancing queen|abba"])));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche rouverte pour décocher");
  await page.click("#sheet-box [data-fnokar]");
  check((await song("s1")).nokar === false, "« Exclure du tirage » décoché attendu");
  const nvKeys = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-novideo") || "[]"));
  check(!nvKeys.includes("dancing queen|abba"), "décocher « Exclure du tirage » doit retirer la chanson de karaoke-novideo : " + JSON.stringify(nvKeys));
  await page.click("#sheet-box [data-close]");
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "fiche fermée");
  await tab(page, "tirage");
  await goHome(page);
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  check(/Dancing Queen/.test(await page.locator("#screen .rtitle").innerText()), "une chanson décochée de « Exclure du tirage » doit redevenir tirable : " + (await page.locator("#screen .rtitle").innerText()));
  // suppression : fenêtre Oui / Non, « Non » ne supprime rien, « Oui » supprime puis « Annuler » remet la chanson
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche rouverte");
  check((await page.locator("#sheet-box [data-fdel]").getAttribute("aria-label")) === "Supprimer cette chanson" && /Supprimer/.test(await page.locator("#sheet-box [data-fdel]").innerText()), "petit bouton « Supprimer » avec aria-label attendu");
  await page.click("#sheet-box [data-fdel]");
  await page.waitForSelector(".ask .win-h");
  check((await page.locator(".ask .win-h").innerText()) === "Supprimer cette chanson ?" && /Dancing Queen \(live\)/.test(await page.locator(".ask .win-sub").innerText()), "question « Supprimer cette chanson ? » attendue : " + (await page.locator(".ask").innerText()));
  await page.click('.ask [data-ask="0"]');
  await until(() => page.evaluate(() => !document.querySelector(".ask")), 2000, "fenêtre fermée par « Non »");
  check(!!(await song("s1")) && !(await page.evaluate(() => document.querySelector("#sheet").hidden)), "« Non » ne doit rien supprimer et laisser la fiche ouverte");
  await page.click("#sheet-box [data-fdel]");
  await page.waitForSelector(".ask .win-h");
  await page.click('.ask [data-ask="1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "fiche fermée après suppression");
  check(!(await song("s1")), "« Oui » doit supprimer la chanson");
  await until(() => page.evaluate(() => !document.querySelector("#toast").hidden && /Supprimée/.test(document.querySelector("#toast").innerText)), 2000, "toast « Supprimée »");
  await page.click("#toast [data-toast-act]");
  check((await song("s1")) && (await song("s1")).title === "Dancing Queen (live)", "« Annuler » doit remettre la chanson supprimée");
  await ctx.close();
});

test("Fiche chanson : l'ambiance proposée en arrière-plan ne coupe pas la saisie en cours", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.evaluate(() => localStorage.setItem("karaoke-dev", "1"));
  await page.reload();
  await page.waitForSelector("#screen");
  await ctx.route("https://api.reccobeats.com/**", async (route) => {
    const u = new URL(route.request().url());
    await new Promise((r) => setTimeout(r, 900));
    if (/\/audio-features$/.test(u.pathname)) route.fulfill({ contentType: "application/json", body: JSON.stringify({ energy: 0.8, danceability: 0.8, valence: 0.5 }) });
    else route.fulfill({ contentType: "application/json", body: JSON.stringify({ content: [{ id: "tr1", trackTitle: "Chanson test", artists: [{ name: "Artiste test" }] }] }) });
  });
  await ctx.route("https://itunes.apple.com/**", (route) => {
    const u = new URL(route.request().url());
    const res = [{ trackName: "Chanson test", artistName: "Artiste test", releaseDate: "2020-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/test/100x100bb.jpg" }];
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: res.length, results: res })})` });
  });
  await tab(page, "catalogue");
  await page.fill("#q", "Chanson test");
  await page.click("#s-go");
  await until(async () => (await page.locator("#results li").count()) >= 1, 8000, "résultat iTunes affiché");
  await page.click("#results [data-add]");
  await until(() => page.evaluate(() => !document.querySelector("#toast").hidden && /Ajoutée/.test(document.querySelector("#toast").innerText)), 3000, "toast « Ajoutée »");
  await page.click("#toast [data-toast-act]");
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche de la chanson créée ouverte");
  await page.click("#sheet-box [data-ftoggle]");
  await page.fill("#e-title", "Titre en cours");
  await page.locator("#e-title").focus();
  await until(() => page.evaluate(() => { const s = Object.values(JSON.parse(localStorage.getItem("karaoke-songs") || "{}")).find((x) => x.title === "Chanson test"); return s && s.mood === "festif"; }), 6000, "ambiance proposée par ReccoBeats");
  await page.waitForTimeout(150);
  check((await page.inputValue("#e-title")) === "Titre en cours", "le texte tapé dans « Paramètres avancés » ne doit pas être effacé par l'ambiance proposée");
  check(await page.evaluate(() => document.activeElement && document.activeElement.id === "e-title"), "le focus doit rester dans le champ Titre");
  check((await page.locator('#sheet-box [data-fmood="festif"]').getAttribute("aria-pressed")) === "true", "la tuile de l'ambiance proposée doit être mise à jour");
  await ctx.close();
});

test("Sauvegarde : le champ « Exclure du tirage » est gardé", async ({ base }) => {
  const seed = { ...SEED, s1: { ...SEED.s1, nokar: true } };
  const { ctx, page } = await newPhone(base, seed);
  await openProfSec(page, "sauvegarde");
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("#dl")]);
  const a = JSON.parse(fs.readFileSync(await d.path(), "utf8"));
  check(a.songs.find((s) => s.title === "Dancing Queen").nokar === true, "nokar absent de la sauvegarde");
  await page.evaluate(() => localStorage.setItem("karaoke-songs", "{}"));
  await page.reload();
  await openProfSec(page, "importer");
  await page.setInputFiles("#imp-file", { name: "sauvegarde.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(a)) });
  await page.waitForSelector(".ask");
  check(/Restaurer cette sauvegarde \?/.test(await page.locator(".ask").innerText()), "confirmation de restauration attendue");
  await page.click('.ask [data-ask="1"]');
  await until(async () => Object.keys(await songsOf(page)).length === 6, 5000, "restauration des 6 chansons");
  check(Object.values(await songsOf(page)).find((s) => s.title === "Dancing Queen").nokar === true, "nokar perdu à la restauration");
  await ctx.close();
});

test("Mes chansons : recherche unifiée, « Déjà là » et ajout depuis la recherche", async ({ base }) => {
  const seed = { ...SEED, s7: { title: "Africa", artist: "Toto", year: 1982, style: "Rock", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-07" } };
  const { ctx, page } = await newPhone(base, seed);
  await tab(page, "catalogue");
  check((await page.locator("#v-ajouter").count()) === 0, "la vue Ajouter séparée ne doit plus exister");
  check((await page.locator("#add-open, #add-back, #c-view, #cls-row").count()) === 0, "éléments provisoires (Ajouter, grille, classement rapide) encore présents");
  check((await page.locator("#q").getAttribute("placeholder")) === "Titre ou artiste", "placeholder de recherche attendu : Titre ou artiste");
  check((await page.locator("#list > li").count()) === 7, "les 7 chansons devraient être affichées");
  check((await page.locator("#manual-open").count()) === 0, "le lien « Ajouter à la main, sans recherche » ne doit plus exister");
  // iTunes répond lentement pour rendre l'état « Recherche… » observable
  await ctx.route("https://itunes.apple.com/**", async (route) => {
    const u = new URL(route.request().url());
    const term = (u.searchParams.get("term") || "").toLowerCase();
    const key = Object.keys(ITUNES).find((k) => term.includes(k));
    const results = key && u.searchParams.get("attribute") !== "artistTerm" ? ITUNES[key] : [];
    if (key && u.searchParams.get("attribute") !== "artistTerm") await new Promise((r) => setTimeout(r, 600));
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` });
  });
  await page.fill("#q", "Africa");
  await until(async () => (await page.locator("#list > li").count()) === 1 && /Africa/.test(await page.locator("#list").innerText()), 3000, "liste de mes chansons filtrée");
  check(!/Dancing Queen/.test(await page.locator("#list").innerText()), "la recherche doit filtrer mes chansons");
  await until(async () => (await page.locator("#results li").count()) >= 1, 3000, "classique proposé pendant la frappe");
  check((await page.locator("#add-label").innerText()) === "Pour ajouter", "titre « Pour ajouter » attendu");
  check((await page.locator("#results").innerText()).includes("Déjà là"), "le classique déjà dans mes chansons doit afficher « Déjà là »");
  check((await page.locator("#s-go").innerText()) === "Chercher sur iTunes", "bouton « Chercher sur iTunes » attendu");
  await page.click("#s-go");
  check((await page.locator("#s-status").innerText()) === "Recherche…", "état « Recherche… » attendu pendant la recherche : " + (await page.locator("#s-status").innerText()));
  await until(async () => (await page.locator("#results li").count()) === 2, 15000, "résultat iTunes affiché dans la même zone");
  check((await page.locator("#results li").nth(1).innerText()).includes("Déjà là"), "le résultat iTunes déjà présent doit afficher « Déjà là »");
  // ajout depuis la recherche : un classique qui n'est pas encore dans mes chansons
  await page.fill("#q", "Mamma Mia");
  await until(async () => /Mamma Mia/.test(await page.locator("#results").innerText()), 3000, "classique Mamma Mia proposé");
  const before = Object.keys(await songsOf(page)).length;
  await page.click("#results [data-add]");
  await until(() => page.evaluate(() => !document.querySelector("#toast").hidden && /Ajoutée/.test(document.querySelector("#toast").innerText)), 3000, "message « Ajoutée » après l'ajout");
  check(Object.keys(await songsOf(page)).length === before + 1, "« + » dans la recherche doit ajouter la chanson");
  check(await page.evaluate(() => document.querySelector("#sheet").hidden), "la fiche ne doit plus s'ouvrir d'office après un ajout");
  check((await page.inputValue("#q")) === "", "la recherche est vidée après l'ajout");
  check((await page.locator("#toast [data-toast-act]").innerText()) === "Modifier", "lien « Modifier » attendu dans le message");
  await page.click("#toast [data-toast-act]");
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "« Modifier » ouvre la fiche");
  check((await page.locator("#sheet-box #s-title").innerText()) === "Mamma Mia", "la fiche de la chanson ajoutée attendue");
  await page.click("#sheet-box [data-close]");
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "fiche fermée");
  check(/Mamma Mia/.test(await page.locator("#list").innerText()), "la nouvelle chanson apparaît dans Mes chansons");
  await ctx.close();
});

test("Ajout depuis la recherche : langue, année et ambiance remplies, rattrapage et choix manuels intacts", async ({ base }) => {
  const fastTimers = () => { const o = window.setTimeout; window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms >= 1000 && ms <= 3300 ? 10 : ms, ...a); }; };
  const frTitles = ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"];
  const dzReply = (route, d) => { const u = new URL(route.request().url()); route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify(d)})` }); };
  // 1) ajout depuis la recherche avec pochette : Deezer et iTunes passent par la file, sans inverser titre/artiste ni remplacer la pochette
  {
    const { ctx, page } = await newPhone(base, SEED);
    await page.evaluate(fastTimers);
    const dzSearched = [], dzTops = [], recco = [];
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      let results = [];
      if (term === "xyzzy alpha") results = [{ trackName: "Xyzzy Alpha", artistName: "Artiste Langue", releaseDate: "2020-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/choisie/100x100bb.jpg" }];
      else if (term.includes("xyzzy alpha")) results = [{ trackName: "Artiste Langue", artistName: "Xyzzy Alpha", releaseDate: "1984-05-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/autre/100x100bb.jpg" }];
      route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` });
    });
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url());
      let d = { data: [] };
      if (u.pathname === "/search/artist") {
        const q = u.searchParams.get("q") || ""; dzSearched.push(q);
        if (/artiste langue/i.test(q)) d = { data: [{ id: 950, name: "Artiste Langue" }] };
      } else if (u.pathname === "/artist/950/top") { dzTops.push(950); d = { data: frTitles.map((t) => ({ title: t })) }; }
      dzReply(route, d);
    });
    await ctx.route("https://api.reccobeats.com/**", (route) => {
      const u = new URL(route.request().url());
      if (/\/track\/search$/.test(u.pathname)) {
        recco.push(u.searchParams.get("searchText") || "");
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ content: [{ id: "r1", trackTitle: "Xyzzy Alpha", artists: [{ name: "Artiste Langue" }] }] }) });
      } else route.fulfill({ contentType: "application/json", body: JSON.stringify({ energy: 0.9, danceability: 0.8 }) });
    });
    await tab(page, "catalogue");
    await page.fill("#q", "Xyzzy Alpha");
    await page.click("#s-go");
    await until(async () => (await page.locator("#results li").count()) >= 1, 6000, "résultat de recherche affiché");
    await page.click("#results [data-add]");
    const s = await until(async () => {
      const x = Object.values(await songsOf(page)).find((o) => o.title === "Xyzzy Alpha");
      return x && x.meta === "ok" && x.lang === "fr" && x.mood === "festif" && x.year === 1984 ? x : null;
    }, 15000, "langue, année et ambiance remplies par la file");
    check(s.artist === "Artiste Langue" && s.title === "Xyzzy Alpha", "titre et artiste du résultat choisi ne doivent pas être inversés : " + JSON.stringify([s.title, s.artist]));
    check(/^https:\/\/is1-ssl\.mzstatic\.com\/.*\/choisie\/300x300bb\.jpg$/.test(s.art || "") && !/autre/.test(s.art || ""), "la pochette choisie à l'écran ne doit pas être remplacée : " + s.art);
    check(s.lang === "fr" && s.langAuto === true, "langue de l'artiste (fr) attendue : " + JSON.stringify([s.lang, s.langAuto]));
    check(s.mood === "festif" && s.moodAuto === true, "ambiance (festif) attendue : " + JSON.stringify([s.mood, s.moodAuto]));
    check(s.year === 1984, "année la plus ancienne (1984) attendue malgré l'inversion des infos : " + s.year);
    check(!("pick" in s), "marque temporaire de résultat choisi à retirer après la file : " + JSON.stringify(s));
    check(dzTops.includes(950) && dzSearched.some((q) => /artiste langue/i.test(q)), "langue de l'artiste demandée à Deezer attendue : " + JSON.stringify([dzSearched, dzTops]));
    check(recco.some((t) => /xyzzy alpha/i.test(t)), "ambiance demandée pour la chanson ajoutée attendue : " + JSON.stringify(recco));
    check(await page.locator("#queue").isHidden(), "la ligne de file d'import ne doit pas s'afficher hors de l'écran Importer : " + (await page.locator("#queue").isVisible()));
    await ctx.close();
  }
  // 2) ambiance : service indisponible (première réponse en erreur) puis de retour → la demande est gardée et réessaie
  {
    const { ctx, page } = await newPhone(base, SEED);
    await ctx.addInitScript(() => {
      const o = window.setTimeout, realNow = Date.now.bind(Date); let off = 0;
      window.setTimeout = function (fn, ms, ...a) {
        if (ms >= 1000 && ms <= 3300) return o.call(window, fn, 10, ...a);
        if (ms >= 30000) { const wrapped = function (...args) { off += ms; return fn.apply(this, args); }; return o.call(window, wrapped, 20, ...a); }
        return o.call(window, fn, ms, ...a);
      };
      Date.now = () => realNow() + off;
    });
    await page.evaluate(() => {
      const o = window.setTimeout, realNow = Date.now.bind(Date); let off = 0;
      window.setTimeout = function (fn, ms, ...a) {
        if (ms >= 1000 && ms <= 3300) return o.call(window, fn, 10, ...a);
        if (ms >= 30000) { const wrapped = function (...args) { off += ms; return fn.apply(this, args); }; return o.call(window, wrapped, 20, ...a); }
        return o.call(window, fn, ms, ...a);
      };
      Date.now = () => realNow() + off;
    });
    let reccoCalls = 0;
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      const results = /xyzzy beta/.test(term) ? [{ trackName: "Xyzzy Beta", artistName: "Artiste Retry", releaseDate: "2010-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/beta/100x100bb.jpg" }] : [];
      route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` });
    });
    await ctx.route("https://api.reccobeats.com/**", (route) => {
      const u = new URL(route.request().url());
      if (/\/track\/search$/.test(u.pathname)) {
        reccoCalls++;
        if (reccoCalls === 1) return route.fulfill({ status: 500, body: "erreur" });
        return route.fulfill({ contentType: "application/json", body: JSON.stringify({ content: [{ id: "m1", trackTitle: "Xyzzy Beta", artists: [{ name: "Artiste Retry" }] }] }) });
      }
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ energy: 0.8, danceability: 0.8 }) });
    });
    await tab(page, "catalogue");
    await page.fill("#q", "Xyzzy Beta");
    await page.click("#s-go");
    await until(async () => (await page.locator("#results li").count()) >= 1, 6000, "résultat de recherche affiché (service en panne)");
    await page.click("#results [data-add]");
    const s = await until(async () => {
      const x = Object.values(await songsOf(page)).find((o) => o.title === "Xyzzy Beta");
      return x && x.mood === "festif" ? x : null;
    }, 12000, "ambiance remplie au retour du service");
    check(reccoCalls >= 2, "la demande d'ambiance doit réessayer après la panne (2 essais au moins) : " + reccoCalls);
    check(s.moodAuto === true, "ambiance remplie automatiquement attendue : " + JSON.stringify(s));
    await ctx.close();
  }
  // 3) rattrapage au démarrage d'une chanson existante : ambiance jamais analysée, langue vide ; choix à la main intacts ; pas de nouvelle demande au démarrage suivant
  {
    const { ctx, page } = await newPhone(base, null, { infos: true });
    await ctx.addInitScript(fastTimers);
    const deezerSearched = [], deezerTops = [], reccoTexts = [];
    await ctx.route("https://itunes.apple.com/**", (route) => { const u = new URL(route.request().url()); route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"resultCount":0,"results":[]})` }); });
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url());
      let d = { data: [] };
      if (u.pathname === "/search/artist") {
        const q = u.searchParams.get("q") || ""; deezerSearched.push(q);
        if (/artiste ancien/i.test(q)) d = { data: [{ id: 960, name: "Artiste Ancien" }] };
      } else if (u.pathname === "/artist/960/top") { deezerTops.push(960); d = { data: frTitles.map((t) => ({ title: t })) }; }
      dzReply(route, d);
    });
    await ctx.route("https://api.reccobeats.com/**", (route) => {
      const u = new URL(route.request().url());
      if (/\/track\/search$/.test(u.pathname)) {
        const txt = u.searchParams.get("searchText") || ""; reccoTexts.push(txt);
        const hit = /xyzzy alpha/i.test(txt);
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ content: hit ? [{ id: "m1", trackTitle: "Xyzzy Alpha", artists: [{ name: "Artiste Ancien" }] }] : [] }) });
      } else route.fulfill({ contentType: "application/json", body: JSON.stringify({ energy: 0.3, danceability: 0.2 }) });
    });
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("karaoke-moods2", JSON.stringify({ "xyzzy delta|artiste analyse": "" }));
      const baseSong = { diff: 2, style: "Pop", year: 2020, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" };
      localStorage.setItem("karaoke-songs", JSON.stringify({
        a: { ...baseSong, title: "Xyzzy Alpha", artist: "Artiste Ancien", lang: "", langAuto: true, mood: "" },
        b: { ...baseSong, title: "Xyzzy Beta", artist: "Artiste Inconnu", lang: "", langAuto: true, mood: "festif", moodAuto: false, moodMine: true },
        c: { ...baseSong, title: "Xyzzy Gamma", artist: "Artiste Manuel", lang: "en", langAuto: false, mood: "", moodMine: true },
        d: { ...baseSong, title: "Xyzzy Delta", artist: "Artiste Analyse", lang: "fr", langAuto: false, mood: "" },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(async () => { const s = await songsOf(page); return s.a && s.a.lang === "fr" && s.a.mood === "doux"; }, 15000, "rattrapage de la chanson existante (langue fr et ambiance doux)");
    await until(() => page.evaluate(() => { try { const o = JSON.parse(localStorage.getItem("karaoke-langessai") || "{}"); return "xyzzy beta|artiste inconnu" in o && typeof o["xyzzy beta|artiste inconnu"] === "number"; } catch (e) { return false; } }), 8000, "chanson sans réponse nette mémorisée");
    let list = await songsOf(page);
    check(list.a.lang === "fr" && list.a.langAuto === true && list.a.mood === "doux" && list.a.moodAuto === true, "chanson existante rattrapée : langue fr et ambiance doux attendues : " + JSON.stringify(list.a));
    check(list.b.lang === "" && list.b.langAuto === true, "chanson sans réponse nette garde une langue vide : " + JSON.stringify(list.b));
    check(list.c.lang === "en" && list.c.langAuto === false && list.c.mood === "" && list.c.moodMine === true, "langue et ambiance choisies à la main intactes : " + JSON.stringify(list.c));
    check(list.d.mood === "" && list.d.lang === "fr" && list.d.langAuto === false, "ambiance déjà analysée (cache '') non retentée et chanson intacte : " + JSON.stringify(list.d));
    check(deezerSearched.some((q) => /artiste ancien/i.test(q)) && !deezerSearched.some((q) => /artiste manuel|artiste analyse/i.test(q)), "Deezer seulement pour la langue vide et automatique : " + JSON.stringify(deezerSearched));
    check(deezerTops.length === 1 && deezerTops[0] === 960, "un seul top Deezer attendu (artiste de la chanson à rattraper) : " + JSON.stringify(deezerTops));
    check(reccoTexts.length === 1 && /xyzzy alpha/i.test(reccoTexts[0]), "ambiance demandée seulement pour la chanson jamais analysée : " + JSON.stringify(reccoTexts));
    const moods = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-moods2") || "{}"));
    check(moods["xyzzy alpha|artiste ancien"] === "doux" && moods["xyzzy delta|artiste analyse"] === "" && !("xyzzy gamma|artiste manuel" in moods), "cache d'ambiance attendu (doux, '' gardé, choix à la main non analysé) : " + JSON.stringify(moods));
    const beforeReload = { dz: deezerSearched.length, tops: deezerTops.length, recco: reccoTexts.length };
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await page.waitForTimeout(800);
    list = await songsOf(page);
    check(deezerSearched.length === beforeReload.dz && deezerTops.length === beforeReload.tops && reccoTexts.length === beforeReload.recco, "aucune nouvelle demande au démarrage suivant (ni langue, ni ambiance) : " + JSON.stringify([beforeReload, deezerSearched, deezerTops, reccoTexts]));
    check(list.a.lang === "fr" && list.a.mood === "doux", "chanson rattrapée garde ses infos après rechargement : " + JSON.stringify(list.a));
    check(list.b.lang === "" && list.c.lang === "en" && list.c.langAuto === false && list.c.mood === "" && list.d.mood === "", "choix et absence de réponse gardés après rechargement : " + JSON.stringify([list.b, list.c, list.d]));
    await ctx.close();
  }
  // 4) rattrapage au retour en ligne : une panne Deezer au démarrage n'est pas mémorisée comme réponse nette
  {
    const { ctx, page } = await newPhone(base, null, { infos: true });
    let failOnline = true, onlineCalls = 0;
    await ctx.route("https://itunes.apple.com/**", (route) => { const u = new URL(route.request().url()); route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"resultCount":0,"results":[]})` }); });
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url());
      let d = { data: [] };
      if (u.pathname === "/search/artist") {
        const q = u.searchParams.get("q") || "";
        if (/artiste online/i.test(q)) {
          onlineCalls++;
          d = failOnline ? { error: { type: "Exception", message: "Erreur test", code: 500 } } : { data: [{ id: 961, name: "Artiste Online" }] };
        }
      } else if (u.pathname === "/artist/961/top") d = { data: frTitles.map((t) => ({ title: t })) };
      dzReply(route, d);
    });
    await page.evaluate(() => {
      localStorage.clear();
      const baseSong = { diff: 2, style: "Pop", year: 2020, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok", mood: "doux", moodAuto: false, moodMine: true };
      localStorage.setItem("karaoke-songs", JSON.stringify({
        e: { ...baseSong, title: "Xyzzy Echo", artist: "Artiste Online", lang: "", langAuto: true },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(() => onlineCalls >= 1, 6000, "tentative de langue au démarrage");
    await page.waitForTimeout(400);
    let s = await songsOf(page);
    const triedBefore = await page.evaluate(() => localStorage.getItem("karaoke-langessai"));
    check(s.e.lang === "" && !/"xyzzy echo\|artiste online"/.test(triedBefore || ""), "panne Deezer : langue vide et chanson non mémorisée comme sans réponse : " + JSON.stringify([s.e, triedBefore]));
    failOnline = false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    s = await until(async () => { const x = (await songsOf(page)).e; return x && x.lang === "fr" && x.langAuto === true ? x : null; }, 10000, "langue remplie au retour en ligne");
    check(s.lang === "fr" && s.langAuto === true, "langue fr remplie au retour en ligne attendue : " + JSON.stringify(s));
    await ctx.close();
  }
  // 5) ambiance : pas de second passage en parallèle (verrou) — un seul appel malgré un second déclenchement pendant l'attente
  {
    const { ctx, page } = await newPhone(base, null, { infos: true });
    let calls = 0;
    await ctx.route("https://itunes.apple.com/**", (route) => { const u = new URL(route.request().url()); route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"resultCount":0,"results":[]})` }); });
    await ctx.route("https://api.reccobeats.com/**", async (route) => {
      const u = new URL(route.request().url());
      if (/\/track\/search$/.test(u.pathname)) {
        calls++;
        await new Promise((r) => setTimeout(r, 350));
        return route.fulfill({ contentType: "application/json", body: JSON.stringify({ content: [{ id: "l1", trackTitle: "Xyzzy Lock", artists: [{ name: "Artiste Lock" }] }] }) });
      }
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ energy: 0.8, danceability: 0.8 }) });
    });
    await page.evaluate(() => {
      localStorage.clear();
      const baseSong = { diff: 2, style: "Pop", year: 2020, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok", lang: "fr", langAuto: false };
      localStorage.setItem("karaoke-songs", JSON.stringify({ l: { ...baseSong, title: "Xyzzy Lock", artist: "Artiste Lock", mood: "" } }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(() => calls >= 1, 5000, "première demande d'ambiance lancée");
    await page.evaluate(() => window.dispatchEvent(new Event("online"))); // second déclenchement pendant l'attente
    const s = await until(async () => { const x = (await songsOf(page)).l; return x && x.mood === "festif" ? x : null; }, 6000, "ambiance remplie malgré le second déclenchement");
    await page.waitForTimeout(700);
    check(s.mood === "festif" && s.moodAuto === true, "ambiance festif attendue : " + JSON.stringify(s));
    check(calls === 1, "un seul appel d'ambiance en parallèle (verrou) attendu : " + calls);
    await ctx.close();
  }
  // 6) ambiance : une chanson toujours en erreur (500) passe en fin de file, ne bloque pas les autres, abandonnée après 3 essais dans la session
  {
    const { ctx, page } = await newPhone(base, null, { infos: true });
    await ctx.addInitScript(() => {
      const o = window.setTimeout, realNow = Date.now.bind(Date); let off = 0;
      window.setTimeout = function (fn, ms, ...a) {
        if (ms >= 30000) { const wrapped = function (...args) { off += ms; return fn.apply(this, args); }; return o.call(window, wrapped, 20, ...a); }
        return o.call(window, fn, ms, ...a);
      };
      Date.now = () => realNow() + off;
    });
    let blockCalls = 0, okCalls = 0;
    await ctx.route("https://itunes.apple.com/**", (route) => { const u = new URL(route.request().url()); route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"resultCount":0,"results":[]})` }); });
    await ctx.route("https://api.reccobeats.com/**", (route) => {
      const u = new URL(route.request().url());
      if (/\/track\/search$/.test(u.pathname)) {
        const txt = u.searchParams.get("searchText") || "";
        if (/xyzzy block/i.test(txt)) { blockCalls++; return route.fulfill({ status: 500, body: "erreur" }); }
        if (/xyzzy ok/i.test(txt)) { okCalls++; return route.fulfill({ contentType: "application/json", body: JSON.stringify({ content: [{ id: "m2", trackTitle: "Xyzzy Ok", artists: [{ name: "Artiste Ok" }] }] }) }); }
        return route.fulfill({ contentType: "application/json", body: JSON.stringify({ content: [] }) });
      }
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ energy: 0.8, danceability: 0.8 }) });
    });
    await page.evaluate(() => {
      localStorage.clear();
      const baseSong = { diff: 2, style: "Pop", year: 2020, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok", lang: "fr", langAuto: false, mood: "" };
      localStorage.setItem("karaoke-songs", JSON.stringify({
        x: { ...baseSong, title: "Xyzzy Block", artist: "Artiste Block" },
        y: { ...baseSong, title: "Xyzzy Ok", artist: "Artiste Ok" },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(async () => { const s = (await songsOf(page)).y; return s && s.mood === "festif" && s.moodAuto === true; }, 12000, "l'autre chanson reçoit son ambiance malgré la première en erreur");
    await until(() => blockCalls === 3, 12000, "abandon de la chanson en erreur après 3 essais");
    await page.waitForTimeout(800);
    const list = await songsOf(page);
    check(list.y.mood === "festif" && list.y.moodAuto === true, "la chanson saine ne doit pas être bloquée par la première : " + JSON.stringify(list.y));
    check(list.x.mood === "", "la chanson toujours en erreur reste sans ambiance choisie : " + JSON.stringify(list.x));
    check(blockCalls === 3 && okCalls === 1, "3 essais puis abandon de la chanson en erreur, un appel pour l'autre : " + JSON.stringify([blockCalls, okCalls]));
    const moods = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-moods2") || "{}"));
    check(!("xyzzy block|artiste block" in moods) && moods["xyzzy ok|artiste ok"] === "festif", "une erreur d'ambiance ne doit pas être mise en cache : " + JSON.stringify(moods));
    await ctx.close();
  }
});

test("Mes chansons : filtres en tuiles Ambiance / Difficulté ; retoucher une tuile choisie revient à Au hasard / toutes", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "catalogue");
  await page.click("#c-toggle");
  await page.waitForSelector('#sheet-box[data-kind="filters"]');
  check((await page.locator("#sheet-box #s-title").innerText()) === "Filtres", "titre du panneau « Filtres » attendu");
  const txt = await page.locator("#sheet-box").innerText();
  check(!/Sans ambiance/i.test(txt) && (await page.locator('#sheet-box [data-fk="mood"][data-fv="none"]').count()) === 0, "l'option « Sans ambiance » ne doit plus exister");
  check(!/Infos à vérifier/i.test(txt) && (await page.locator("#sheet-box .fswitch").count()) === 0, "ni « Infos à vérifier » ni interrupteur dans les filtres de Mes chansons");
  check((await page.locator('#sheet-box [data-fopen="mood"], #sheet-box [data-fopen="diff"]').count()) === 0, "Ambiance et Difficulté ne sont plus des lignes repliables");
  const rows = (await page.locator("#sheet-box [data-fopen]").allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim());
  check(rows.length === 3 && /^Langue/.test(rows[0]) && /^Époque/.test(rows[1]) && /^Style/.test(rows[2]), "lignes repliables attendues dans l'ordre Langue, Époque, Style : " + JSON.stringify(rows));
  check((await page.locator('#sheet-box .tiles4 [data-fk="mood"]').count()) === 4, "4 tuiles d'Ambiance attendues");
  const labels = (await page.locator('#sheet-box .tiles4 [data-fk="mood"]').allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim());
  check(labels.join("|") === "Au hasard|Ça danse|Ça envoie|Émotion", "noms des 4 tuiles d'Ambiance : " + labels.join("|"));
  const icons = await page.evaluate(() => [...document.querySelectorAll('#sheet-box .tiles4 [data-fk="mood"]')].map((b) => { const u = b.querySelector("svg.mood-ico use"); return u ? u.getAttribute("href") : ""; }));
  check(icons.join(",") === "#disco-hasard,#disco-danse,#disco-rock,#disco-emotion", "icônes disco des tuiles d'Ambiance : " + icons.join(","));
  check((await page.locator('#sheet-box .tiles4 [data-fk="mood"][data-fv=""]').getAttribute("aria-pressed")) === "true", "« Au hasard » doit être choisie par défaut");
  check((await page.locator('#sheet-box [data-fk="mood"] small, #sheet-box [data-fk="diff"] small').count()) === 0, "aucun compteur dans les tuiles");
  check((await page.locator('#sheet-box .tiles3 [data-fk="diff"]').count()) === 3, "3 tuiles de Difficulté attendues");
  const diffLabels = (await page.locator('#sheet-box .tiles3 [data-fk="diff"]').allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim());
  check(diffLabels.join("|") === "Facile|Moyen|Difficile", "noms des tuiles de Difficulté : " + diffLabels.join("|"));
  const mics = await page.evaluate(() => [...document.querySelectorAll('#sheet-box .tiles3 [data-fk="diff"]')].map((b) => ({ v: b.dataset.fv, on: b.querySelectorAll(".dmic:not(.off)").length, off: b.querySelectorAll(".dmic.off").length })));
  check(mics.every((m) => m.on === +m.v && m.off === 3 - +m.v), "3 micros par tuile de Difficulté (pleins selon le niveau) : " + JSON.stringify(mics));
  check((await page.locator('#sheet-box .tiles3 [aria-pressed="true"]').count()) === 0, "aucune difficulté choisie par défaut");
  // choisir Ça danse filtre la liste, retoucher la tuile revient à Au hasard
  await page.click('#sheet-box [data-fk="mood"][data-fv="festif"]');
  check((await page.locator('#sheet-box [data-fk="mood"][data-fv="festif"]').getAttribute("aria-pressed")) === "true" && (await page.locator('#sheet-box [data-fk="mood"][data-fv=""]').getAttribute("aria-pressed")) === "false", "la tuile Ça danse doit être choisie");
  check((await page.locator("#list > li").count()) === 2, "2 chansons Ça danse attendues dans la liste : " + (await page.locator("#list").innerText()));
  await page.click('#sheet-box [data-fk="mood"][data-fv="festif"]');
  check((await page.locator('#sheet-box [data-fk="mood"][data-fv=""]').getAttribute("aria-pressed")) === "true" && (await page.locator('#sheet-box [data-fk="mood"][data-fv="festif"]').getAttribute("aria-pressed")) === "false", "retoucher Ça danse doit revenir à Au hasard");
  check((await page.locator("#list > li").count()) === 6, "les 6 chansons doivent revenir après avoir retouché la tuile");
  // Difficulté : choisir Facile puis retoucher la tuile revient à toutes
  await page.click('#sheet-box [data-fk="diff"][data-fv="1"]');
  check((await page.locator('#sheet-box [data-fk="diff"][data-fv="1"]').getAttribute("aria-pressed")) === "true" && (await page.locator("#list > li").count()) === 1 && /Le Lion est mort ce soir/.test(await page.locator("#list").innerText()), "la tuile Facile doit filtrer la liste");
  await page.click('#sheet-box [data-fk="diff"][data-fv="1"]');
  check((await page.locator('#sheet-box .tiles3 [aria-pressed="true"]').count()) === 0 && (await page.locator("#list > li").count()) === 6, "retoucher la tuile Difficulté choisie doit revenir à toutes les difficultés");
  await page.click("#sheet-box .ffoot [data-close]");
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "panneau des filtres fermé");
  await ctx.close();
});

test("Mes chansons : Idées pour vous en une seule liste, sans mode, idée masquée", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "catalogue");
  check((await page.locator("#sugg h3").innerText()) === "Idées pour vous", "titre « Idées pour vous » attendu");
  check((await page.locator("#sugg .seg3, #sugg [data-smode], #sg-lang, #sg-mood, #sg-find").count()) === 0, "plus de boutons de mode ni de filtres à part dans les idées");
  await until(async () => (await page.locator("#sg-list > li").count()) === 6, 4000, "6 idées affichées");
  const first = page.locator("#sg-list > li").first();
  const rowText = (await first.innerText()).replace(/\s+/g, " ").trim();
  check((await first.locator("[data-sno]").count()) === 1 && (await first.locator("[data-sadd]").count()) === 1, "chaque idée doit avoir + et ✕");
  check((await page.locator("#sg-more").innerText()) === "Voir plus d'idées" && (await page.locator("#sg-more").isVisible()), "bouton « Voir plus d'idées » attendu");
  await page.click("#sg-more");
  await until(async () => (await page.locator("#sg-list > li").count()) === 12, 3000, "12 idées après « Voir plus d'idées »");
  await page.click("#sg-list > li:first-child [data-sno]");
  await until(async () => {
    const rows = (await page.locator("#sg-list > li").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    return !rows.includes(rowText);
  }, 3000, "idée masquée retirée de la liste");
  const dis = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-dismissed") || "[]"));
  check(dis.length === 1, "l'idée masquée doit être retenue dans karaoke-dismissed");
  await ctx.close();
});

test("Mes chansons : les idées d'artistes sont mises en cache et ne relancent pas iTunes au 2e affichage", async ({ base }) => {
  const seed = { s1: { title: "Africa", artist: "Toto", year: 1982, style: "Rock", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01" } };
  const { ctx, page } = await newPhone(base, seed);
  // tubes déjà en cache (vide) : seuls les appels d'artistes sont comptés
  await page.evaluate(() => localStorage.setItem("karaoke-hits", JSON.stringify({ at: Date.now(), items: [] })));
  await page.reload();
  await page.waitForSelector("#screen");
  const calls = { artist: 0 };
  await ctx.route("https://itunes.apple.com/**", (route) => {
    const u = new URL(route.request().url());
    if (u.searchParams.get("attribute") === "artistTerm" && u.searchParams.get("limit") === "25") calls.artist++;
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"resultCount":0,"results":[]})` });
  });
  await tab(page, "catalogue");
  await until(() => page.evaluate(() => !!localStorage.getItem("karaoke-artideas")), 6000, "cache des idées d'artistes écrit");
  check(calls.artist === 1, "un seul appel iTunes d'artiste attendu au 1er affichage : " + calls.artist);
  const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-artideas")));
  check(cache && cache.key === "Toto" && Array.isArray(cache.items) && typeof cache.at === "number", "cache {at, key, items} attendu : " + JSON.stringify(cache));
  await tab(page, "tirage");
  await page.waitForTimeout(300);
  await tab(page, "catalogue");
  await page.waitForTimeout(600);
  check(calls.artist === 1, "le 2e affichage de Mes chansons ne doit refaire aucun appel iTunes d'artiste : " + calls.artist);
  // au démarrage suivant, le cache est réutilisé
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.waitForTimeout(600);
  check(calls.artist === 1, "le cache des idées d'artistes doit être réutilisé au démarrage : " + calls.artist);
  await ctx.close();
});

test("Mes chansons : état vide et « Voir les idées »", async ({ base }) => {
  const { ctx, page } = await newPhone(base, null);
  await tab(page, "catalogue");
  check(await page.locator("#empty-state").isVisible(), "l'état vide devrait être visible");
  check(await page.locator("#ctools").isHidden() && await page.locator("#list").isHidden(), "la recherche et la liste devraient être cachées quand il n'y a aucune chanson");
  const txt = await page.locator("#empty-state").innerText();
  check(txt.includes("Tu n'as pas encore de chansons") && txt.includes("Ajoute-en depuis les idées."), "textes de l'état vide attendus : " + txt.replace(/\n/g, " / "));
  check((await page.locator("#see-ideas").innerText()) === "Voir les idées", "bouton « Voir les idées » attendu");
  check((await page.locator("#imp-from-cat").innerText()) === "Importer un fichier", "lien « Importer un fichier » attendu");
  const top0 = await page.evaluate(() => document.querySelector("#sugg").getBoundingClientRect().top);
  await page.click("#see-ideas");
  await until(async () => {
    const m = await page.evaluate(() => ({ top: document.querySelector("#sugg").getBoundingClientRect().top, y: window.scrollY, ih: window.innerHeight }));
    return m.y > 0 && m.top < top0 - 40 && m.top < m.ih;
  }, 3000, "défilement jusqu'à la zone Idées pour vous");
  await ctx.close();
});

test("Appli Android : mode TV, pas de bouton Google, bouton retour", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  // on fait croire à la page qu'elle tourne dans l'enveloppe Android (fausse extension « App » de Capacitor)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => 0 });
    // écran de télé (le mode télé exige un plus petit côté d'au moins 500 px)
    Object.defineProperty(screen, "width", { get: () => 960 });
    Object.defineProperty(screen, "height", { get: () => 540 });
    window.Capacitor = { Plugins: { App: { addListener: (n, f) => (window.__back = f), exitApp: () => (window.__exited = true) } } };
  });
  await page.reload();
  await page.waitForSelector("#screen");
  check(await page.evaluate(() => document.documentElement.classList.contains("tv")), "le mode TV (sans écran tactile) n'est pas activé");
  check(await page.locator("#acc-google").isHidden(), "le bouton Google reste visible dans l'appli");
  await tab(page, "catalogue");
  await page.locator("#list [data-open], #list .row, #list li").first().click();
  await until(() => page.evaluate(() => !document.querySelector("#tvcat").hidden), 3000, "fiche ouverte");
  await page.evaluate(() => window.__back());
  check(await page.evaluate(() => document.querySelector("#tvcat").hidden && !document.querySelector("#v-catalogue").hidden), "« retour » devrait fermer la fiche et rester sur la liste");
  await page.evaluate(() => window.__back());
  check(await page.locator("#v-tirage").isVisible(), "« retour » ne ramène pas au tirage");
  await page.evaluate(() => window.__back());
  check(await page.evaluate(() => window.__exited === true), "« retour » sur le tirage ne quitte pas l'appli");
  await ctx.close();
});

test("Mémoire pleine : l'appli prévient au lieu de perdre en silence", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "catalogue");
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    window.__orig = orig;
    Storage.prototype.setItem = function (k, v) {
      if (k === "karaoke-songs") throw new DOMException("plein", "QuotaExceededError");
      return orig.call(this, k, v);
    };
  });
  await page.locator("#list [data-lfav]").first().click();
  check(/Mémoire pleine/.test(await page.locator("#status-t").innerText()), "le message « Mémoire pleine » ne s'affiche pas");
  await page.evaluate(() => (Storage.prototype.setItem = window.__orig));
  await page.locator("#list [data-lfav]").first().click();
  check(!/Mémoire pleine/.test(await page.locator("#status-t").innerText()), "le message « Mémoire pleine » reste après le retour à la normale");
  await ctx.close();
});

test("Import d'une liste CSV + infos iTunes + pochette absente", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await openProfSec(page, "importer");
  const csv = "Titre;Artiste\nAfrica (Remastered 2021);Toto\nUne chanson introuvable;Personne\nZombie;The Cranberries\n";
  await page.setInputFiles("#imp-file", { name: "liste.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await until(async () => Object.keys(await songsOf(page)).length === 8, 5000, "ajout des 2 nouvelles chansons (Zombie est déjà là)");
  const africa = await until(async () => {
    const s = Object.values(await songsOf(page)).find((x) => x.title === "Africa");
    return s && s.meta === "ok" && s;
  }, 40000, "infos iTunes pour Africa");
  check(africa.year === 1982 && africa.style === "Rock", "année ou style non remplis par iTunes");
  check(/^https:\/\/is1-ssl\.mzstatic\.com\/.*300x300bb\.jpg$/.test(africa.art || ""), "pochette non enregistrée en grand format");
  await until(async () => {
    const s = Object.values(await songsOf(page)).find((x) => x.title === "Une chanson introuvable");
    return s && s.meta === "miss";
  }, 40000, "chanson introuvable marquée « non trouvée »");
  // même fichier une deuxième fois : pas de doublon
  await page.setInputFiles("#imp-file", { name: "liste.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.waitForTimeout(500);
  check(Object.keys(await songsOf(page)).length === 8, "le deuxième import a créé des doublons");
  // pochette impossible à charger : l'initiale reste, pas d'image cassée
  await tab(page, "catalogue");
  await page.waitForTimeout(800);
  check((await page.locator("#list .pic img").count()) === 0, "une image de pochette cassée reste affichée");
  check((await page.locator("#list .pic b").count()) === 8, "les initiales des titres manquent");
  await ctx.close();
});

test("Complétion iTunes : le genre Variété française donne la langue française sans écraser un choix à la main", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await ctx.route("https://itunes.apple.com/**", (route) => {
    const u = new URL(route.request().url());
    const term = (u.searchParams.get("term") || "").toLowerCase();
    let results = [];
    if (term.includes("qwerty")) results = [{ trackName: "Qwerty", artistName: "Xyz", releaseDate: "1998-01-01T00:00:00Z", primaryGenreName: "Variété française", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/t1/100x100bb.jpg" }];
    else if (term.includes("chanson")) results = [{ trackName: "Chanson", artistName: "Zzz", releaseDate: "2001-01-01T00:00:00Z", primaryGenreName: "Variété française", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/t2/100x100bb.jpg" }];
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` });
  });
  await openProfSec(page, "importer");
  const csv = "Titre;Artiste;Langue\nQwerty;Xyz;\nChanson;Zzz;Anglais\n";
  await page.setInputFiles("#imp-file", { name: "langue.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await until(async () => Object.keys(await songsOf(page)).length === 8, 5000, "ajout des 2 chansons");
  const auto = await until(async () => { const s = Object.values(await songsOf(page)).find((x) => x.title === "Qwerty"); return s && s.meta === "ok" && s; }, 30000, "infos iTunes pour Qwerty");
  const manual = await until(async () => { const s = Object.values(await songsOf(page)).find((x) => x.title === "Chanson"); return s && s.meta === "ok" && s; }, 30000, "infos iTunes pour Chanson");
  check(auto.style === "Variété française" && auto.lang === "fr" && auto.langAuto === true, "genre Variété française : langue Français (auto) attendue : " + JSON.stringify(auto));
  check(manual.style === "Variété française" && manual.lang === "en" && manual.langAuto === false, "un choix de langue à la main ne doit jamais être écrasé : " + JSON.stringify(manual));
  await ctx.close();
});

test("Import : infos des chansons", async ({ base }) => {
  // File iTunes accélérée pour ce test (l'espacement normal est de 3,1 s par recherche)
  const fastTimers = () => {
    const o = window.setTimeout;
    window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms >= 1000 && ms <= 3300 ? 10 : ms, ...a); };
  };
  const itunesReply = (route, results) => {
    const u = new URL(route.request().url());
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` });
  };
  const dzReply = (route, d) => {
    const u = new URL(route.request().url());
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify(d)})` });
  };
  // 1) découpage des titres de vidéos YouTube (aucune réponse Deezer : rien ne doit être modifié sauf l'inversion par iTunes)
  {
    const { ctx, page } = await newPhone(base, null, { ytToken: "jeton-test" });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const items = [
      ["Daft Punk - Get Lucky (Official Audio) ft. Pharrell Williams, Nile Rodgers", "Daft Punk"],
      ["Mark Ronson - Uptown Funk (Official Video) ft. Bruno Mars", "Mark Ronson"],
      ["Luis Fonsi - Despacito ft. Daddy Yankee", "LuisFonsiVEVO"],
      ["Queen - Bohemian Rhapsody (Official Video Remastered)", "Queen Official"],
      ["Johnny Hallyday - Allumer le feu (Live au Stade de France 1998)", "Johnny Hallyday"],
      ["Céline Dion - Pour que tu m'aimes encore (Vidéo officielle remasterisée en HD)", "Céline Dion"],
      ["Zaz \"Je veux\" (Clip officiel)", "Zaz"],
      ["Joe Dassin \"Les Champs Elysées\" | Archive INA", "Ina Chansons"],
      ["Bohemian Rhapsody - Queen | Cover by Pentatonix", "PTXofficial"],
      ["Adele - Someone Like You | Karaoke Version", "Sing King"],
      ["Les Lacs du Connemara - Michel Sardou | Karaoké", "Karaoké Hits"],
    ];
    const vids = items.map((_, i) => `infos${String(i).padStart(6, "0")}`);
    await ctx.route("https://www.googleapis.com/youtube/v3/**", (route) => {
      const u = new URL(route.request().url());
      let d = { items: [] };
      if (u.pathname.endsWith("/channels")) d = { items: [{ contentDetails: { relatedPlaylists: { likes: "LLtest" } } }] };
      else if (u.pathname.endsWith("/playlists")) d = { items: [{ id: "PLinfos", snippet: { title: "Infos test", thumbnails: { default: { url: "https://i.ytimg.com/vi/x/default.jpg" } } }, contentDetails: { itemCount: items.length } }] };
      else if (u.pathname.endsWith("/playlistItems")) d = { items: items.map(([title, ch], i) => ({ snippet: { title, videoOwnerChannelTitle: ch, resourceId: { videoId: vids[i] } } })) };
      route.fulfill({ contentType: "application/json", body: JSON.stringify(d) });
    });
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      let results = [];
      if (term.includes("adele someone like you")) results = [{ trackName: "Someone Like You", artistName: "Adele", releaseDate: "2011-01-24T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/sl/100x100bb.jpg" }];
      else if (term.includes("queen bohemian rhapsody")) results = [{ trackName: "Bohemian Rhapsody", artistName: "Queen", releaseDate: "1975-10-31T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/br/100x100bb.jpg" }];
      itunesReply(route, results);
    });
    await ctx.route("https://api.deezer.com/**", (route) => { if (new URL(route.request().url()).pathname === "/search") dzReply(route, { data: [] }); else dzReply(route, {}); });
    await openProfSec(page, "importer");
    await page.click("#imp-yt");
    await page.waitForSelector('#sheet-box[data-kind="ytpl"] [data-ytimp]');
    await page.click('#sheet [data-ytimp="1"]');
    await until(async () => /ajoutée/.test(await page.locator("#ytp-msg").innerText()), 8000, "message de fin d'import YouTube");
    await until(async () => { const l = Object.values(await songsOf(page)); return l.length === items.length && l.every((s) => s.meta === "ok" || s.meta === "miss"); }, 30000, "file iTunes terminée pour les 11 vidéos");
    const list = Object.values(await songsOf(page));
    const find = (t, a) => list.find((x) => x.title === t && x.artist === a);
    check(find("Get Lucky", "Daft Punk"), "« Get Lucky … ft. Pharrell » doit donner Get Lucky / Daft Punk : " + JSON.stringify(list.map((s) => s.title + " / " + s.artist)));
    check(find("Uptown Funk", "Mark Ronson"), "« Uptown Funk … ft. Bruno Mars » doit donner Uptown Funk / Mark Ronson");
    check(find("Despacito", "Luis Fonsi"), "« Despacito ft. Daddy Yankee » doit donner Despacito / Luis Fonsi");
    check(find("Bohemian Rhapsody", "Queen"), "« Queen - Bohemian Rhapsody (Official Video Remastered) » doit donner Bohemian Rhapsody / Queen");
    check(find("Allumer le feu", "Johnny Hallyday"), "« Allumer le feu (Live …) » doit donner Allumer le feu / Johnny Hallyday");
    check(find("Pour que tu m'aimes encore", "Céline Dion"), "« Pour que tu m'aimes encore (Vidéo officielle…) » mal découpé");
    check(find("Je veux", "Zaz"), "« Zaz \"Je veux\" (Clip officiel) » doit donner Je veux / Zaz");
    check(find("Les Champs Elysées", "Joe Dassin"), "« Joe Dassin \"Les Champs Elysées\" | Archive INA » doit donner Les Champs Elysées / Joe Dassin");
    check(find("Les Lacs du Connemara", "Michel Sardou"), "« Les Lacs du Connemara - Michel Sardou | Karaoké » mal lu");
    check(find("Someone Like You", "Adele") && !find("Adele", "Someone Like You"), "« Adele - Someone Like You | Karaoke Version » : inversion par iTunes attendue");
    check(!list.some((s) => /pentatonix|cover/i.test((s.title || "") + " " + (s.artist || ""))), "Pentatonix et « cover » ne doivent jamais rester : " + JSON.stringify(list.map((s) => s.title + " / " + s.artist)));
    check(list.filter((s) => s.title === "Bohemian Rhapsody" && s.artist === "Queen").length === 2, "la reprise doit garder l'artiste d'origine (Bohemian Rhapsody / Queen), dans un ordre corrigé par iTunes si besoin");
    await ctx.close();
  }
  // 2) guillemets sans tiret et avec tiret avant le guillemet
  {
    const { ctx, page } = await newPhone(base, null, { ytToken: "jeton-test" });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const items = [
      ['Daft Punk - "Get Lucky"', "Daft Punk"],
      ["Queen – « Bohemian Rhapsody »", "Queen Official"],
      ['Zaz "Je veux" (Clip officiel)', "Zaz"],
    ];
    await ctx.route("https://www.googleapis.com/youtube/v3/**", (route) => {
      const u = new URL(route.request().url());
      let d = { items: [] };
      if (u.pathname.endsWith("/channels")) d = { items: [{ contentDetails: { relatedPlaylists: { likes: "LLtest" } } }] };
      else if (u.pathname.endsWith("/playlists")) d = { items: [{ id: "PLquotes", snippet: { title: "Guillemets", thumbnails: { default: { url: "https://i.ytimg.com/vi/x/default.jpg" } } }, contentDetails: { itemCount: items.length } }] };
      else if (u.pathname.endsWith("/playlistItems")) d = { items: items.map(([title, ch], i) => ({ snippet: { title, videoOwnerChannelTitle: ch, resourceId: { videoId: `quotes0000${i}` } } })) };
      route.fulfill({ contentType: "application/json", body: JSON.stringify(d) });
    });
    await ctx.route("https://itunes.apple.com/**", (route) => itunesReply(route, []));
    await openProfSec(page, "importer");
    await page.click("#imp-yt");
    await page.waitForSelector('#sheet-box[data-kind="ytpl"] [data-ytimp]');
    await page.click('#sheet [data-ytimp="1"]');
    await until(async () => /ajoutée/.test(await page.locator("#ytp-msg").innerText()), 8000, "import guillemets");
    await until(async () => { const l = Object.values(await songsOf(page)); return l.length === 3 && l.every((s) => s.meta === "miss"); }, 15000, "file terminée pour les guillemets");
    const list = Object.values(await songsOf(page));
    const find = (t, a) => list.find((x) => x.title === t && x.artist === a);
    check(find("Get Lucky", "Daft Punk"), "« Daft Punk - \"Get Lucky\" » doit donner Get Lucky / Daft Punk : " + JSON.stringify(list.map((s) => s.title + " / " + s.artist)));
    check(find("Bohemian Rhapsody", "Queen"), "« Queen – « Bohemian Rhapsody » » doit donner Bohemian Rhapsody / Queen");
    check(find("Je veux", "Zaz"), "« Zaz \"Je veux\" (Clip officiel) » doit donner Je veux / Zaz");
    check(!list.some((s) => /["“”«»]|^[-–—]|[-–—]$/.test(s.artist || "") || /["“”«»]/.test(s.title || "")), "guillemets et tirets collés ne doivent pas rester dans les titres ou artistes : " + JSON.stringify(list.map((s) => s.title + " / " + s.artist)));
    await ctx.close();
  }
  // 3) chaîne « Artiste - Topic »
  {
    const { ctx, page } = await newPhone(base, null, { ytToken: "jeton-test" });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    await ctx.route("https://www.googleapis.com/youtube/v3/**", (route) => {
      const u = new URL(route.request().url());
      let d = { items: [] };
      if (u.pathname.endsWith("/channels")) d = { items: [{ contentDetails: { relatedPlaylists: { likes: "LLtest" } } }] };
      else if (u.pathname.endsWith("/playlists")) d = { items: [{ id: "PLtopic", snippet: { title: "Topic", thumbnails: { default: { url: "https://i.ytimg.com/vi/x/default.jpg" } } }, contentDetails: { itemCount: 1 } }] };
      else if (u.pathname.endsWith("/playlistItems")) d = { items: [{ snippet: { title: "Bohemian Rhapsody", videoOwnerChannelTitle: "Queen - Topic", resourceId: { videoId: "topic000001" } } }] };
      route.fulfill({ contentType: "application/json", body: JSON.stringify(d) });
    });
    await ctx.route("https://itunes.apple.com/**", (route) => itunesReply(route, []));
    await openProfSec(page, "importer");
    await page.click("#imp-yt");
    await page.waitForSelector('#sheet-box[data-kind="ytpl"] [data-ytimp]');
    await page.click('#sheet [data-ytimp="1"]');
    await until(async () => /ajoutée/.test(await page.locator("#ytp-msg").innerText()), 8000, "import chaîne Topic");
    await until(async () => Object.values(await songsOf(page)).length === 1, 5000, "chanson de la chaîne Topic ajoutée");
    const s = Object.values(await songsOf(page))[0];
    check(s.title === "Bohemian Rhapsody" && s.artist === "Queen", "chaîne « Queen - Topic » : Bohemian Rhapsody / Queen attendu : " + JSON.stringify([s.title, s.artist]));
    await ctx.close();
  }
  // 3) année la plus ancienne, Vocal → Crooner, Deezer en secours, yearMine / styleMine respectés
  {
    const { ctx, page } = await newPhone(base, null);
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      let results = [];
      if (term.includes("crying time")) results = [
        { trackName: "Crying Time", artistName: "Ray Charles", releaseDate: "2021-01-01T00:00:00Z", primaryGenreName: "Vocal", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/ct1/100x100bb.jpg" },
        { trackName: "Crying Time", artistName: "Ray Charles", releaseDate: "1972-03-01T00:00:00Z", primaryGenreName: "Vocal", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/ct2/100x100bb.jpg" },
      ];
      else if (term.includes("plus ancien")) results = [{ trackName: "Plus Ancien", artistName: "Artiste Plus", releaseDate: "2021-05-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/pa/100x100bb.jpg" }];
      else if (term.includes("annee manuelle")) results = [{ trackName: "Annee Manuelle", artistName: "Artiste Manuelle", releaseDate: "1972-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/am/100x100bb.jpg" }];
      else if (term.includes("deja rock")) results = [{ trackName: "Deja Rock", artistName: "Artiste Rock", releaseDate: "1980-01-01T00:00:00Z", primaryGenreName: "Genre Inconnu", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/dr/100x100bb.jpg" }];
      itunesReply(route, results);
    });
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
      const tr = (id, t, a, alb) => ({ id, title_short: t, title: t, artist: { name: a }, album: { id: alb, cover_medium: "https://cdn-images.dzcdn.net/images/cover/x/250x250.jpg" } });
      let d = { data: [] };
      if (u.pathname === "/search") {
        if (/une chanson deezer/i.test(q)) d = { data: [tr(4242, "Une chanson Deezer", "Artiste Deezer", 9191)] };
        else if (/plus ancien/i.test(q)) d = { data: [tr(5151, "Plus Ancien", "Artiste Plus", 9292)] };
      } else if (u.pathname === "/track/4242") d = { id: 4242, release_date: "1968-05-01", album: { id: 9191 } };
      else if (u.pathname === "/album/9191") d = { id: 9191, genres: { data: [{ name: "Vocal" }] } };
      else if (u.pathname === "/track/5151") d = { id: 5151, release_date: "1969-06-01", album: { id: 9292 } };
      dzReply(route, d);
    });
    await openProfSec(page, "importer");
    const suffixRows = [
      ["Radio Test - Radio Edit", "Radio Test"],
      ["Single Test - Single Version", "Single Test"],
      ["Original Test - Original Mix", "Original Test"],
      ["Extended Test - Extended Mix", "Extended Test"],
      ["Album Test - Album Version", "Album Test"],
      ["Remastered Test - Remastered 2011", "Remastered Test"],
      ["Remaster Test - 2011 Remaster", "Remaster Test"],
      ["Live Test - Live", "Live Test"],
      ["Mono Test - Mono", "Mono Test"],
    ];
    const csv = "Titre;Artiste;Style\nCrying Time;Ray Charles;\nUne chanson Deezer;Artiste Deezer;\nPlus Ancien;Artiste Plus;\nAnnee Manuelle;Artiste Manuelle;\nDeja Rock;Artiste Rock;Rock\n" + suffixRows.map(([row]) => row + ";Artiste Test;").join("\n") + "\n";
    await page.setInputFiles("#imp-file", { name: "infos.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await until(async () => { const l = Object.values(await songsOf(page)); return l.length === 14 && l.every((s) => s.meta === "ok" || s.meta === "miss"); }, 40000, "infos iTunes / Deezer des 14 chansons");
    const list = Object.values(await songsOf(page));
    const by = (t) => list.find((x) => x.title === t);
    const crying = by("Crying Time");
    check(crying.year === 1972, "année la plus ancienne (1972 plutôt que 2021) attendue : " + crying.year);
    check(crying.style === "Crooner", "genre « Vocal » doit donner le style Crooner : " + crying.style);
    const dz = by("Une chanson Deezer");
    check(dz.meta === "ok" && dz.year === 1968 && dz.style === "Crooner" && /^https:\/\/cdn-images\.dzcdn\.net\//.test(dz.art || ""), "Deezer en secours (année 1968, style Crooner, pochette dzcdn) attendu : " + JSON.stringify(dz));
    const oldest = by("Plus Ancien");
    check(oldest.year === 1969 && oldest.style === "Pop", "l'année Deezer (1969) doit participer au « plus ancien » et le style iTunes Pop rester : " + JSON.stringify([oldest.year, oldest.style]));
    for (const [row, want] of suffixRows) check(by(want) && by(want).artist === "Artiste Test", "suffixe de version à retirer sur « " + row + " » (titre attendu « " + want + " ») : " + JSON.stringify(list.map((s) => s.title).filter((t) => !/^(Crying Time|Une chanson Deezer|Plus Ancien|Annee Manuelle|Deja Rock)$/.test(t))));
    const dejaRock = by("Deja Rock");
    check(dejaRock && dejaRock.style === "Rock" && dejaRock.meta === "ok", "un style existant Rock ne doit pas être écrasé par « Autre » (genre iTunes inconnu) : " + JSON.stringify(dejaRock));
    // champs « Mine » : un lookup ne doit plus les écraser
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("karaoke-songs") || "{}");
      const id = Object.keys(s).find((k) => s[k].title === "Annee Manuelle");
      Object.assign(s[id], { year: 1999, style: "Rock", yearMine: true, styleMine: true, meta: "pending", seq: Date.now() });
      localStorage.setItem("karaoke-songs", JSON.stringify(s));
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await until(async () => { const s = Object.values(await songsOf(page)).find((x) => x.title === "Annee Manuelle"); return s && s.meta === "ok"; }, 10000, "lookup de la chanson aux champs Mine");
    const mine = Object.values(await songsOf(page)).find((x) => x.title === "Annee Manuelle");
    check(mine.year === 1999 && mine.style === "Rock" && mine.yearMine === true && mine.styleMine === true, "yearMine / styleMine doivent protéger année et style : " + JSON.stringify([mine.year, mine.style, mine.yearMine, mine.styleMine]));
    await ctx.close();
  }
  // 4) passage automatique unique (recalcul année + style, pochette absente), année Mine respectée, drapeau posé
  {
    const { ctx, page } = await newPhone(base, null, { recheck: true });
    await ctx.addInitScript(fastTimers);
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      let results = [];
      if (term.includes("crying time")) results = [{ trackName: "Crying Time", artistName: "Ray Charles", releaseDate: "1972-01-01T00:00:00Z", primaryGenreName: "Vocal", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/ct/100x100bb.jpg" }];
      else if (term.includes("annee manuelle")) results = [{ trackName: "Annee Manuelle", artistName: "Artiste Manuelle", releaseDate: "1972-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/am/100x100bb.jpg" }];
      else if (term.includes("deja rock")) results = [{ trackName: "Deja Rock", artistName: "Artiste Rock", releaseDate: "1980-01-01T00:00:00Z", primaryGenreName: "Genre Inconnu", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/dr/100x100bb.jpg" }];
      itunesReply(route, results);
    });
    await page.evaluate(() => {
      localStorage.removeItem("karaoke-recheck");
      localStorage.setItem("karaoke-songs", JSON.stringify({
        r1: { title: "Crying Time", artist: "Ray Charles", year: 2021, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" },
        r2: { title: "Annee Manuelle", artist: "Artiste Manuelle", year: 1999, style: "Rock", yearMine: true, styleMine: true, diff: 2, lang: "fr", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-02", meta: "ok" },
        r3: { title: "Deja Rock", artist: "Artiste Rock", year: 1970, style: "Rock", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-03", meta: "ok" },
      }));
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await until(() => page.evaluate(() => localStorage.getItem("karaoke-recheck") === "1"), 15000, "passage automatique terminé et drapeau karaoke-recheck posé");
    let list = Object.values(await songsOf(page));
    const r1 = list.find((s) => s.title === "Crying Time"), r2 = list.find((s) => s.title === "Annee Manuelle"), r3 = list.find((s) => s.title === "Deja Rock");
    check(r1.year === 1972 && r1.style === "Crooner", "passage automatique : année 1972 et style Crooner attendus : " + JSON.stringify([r1.year, r1.style]));
    check(/^https:\/\/is1-ssl\.mzstatic\.com\/.*300x300bb\.jpg$/.test(r1.art || ""), "pochette absente ajoutée par le passage automatique attendue");
    check(r2.year === 1999 && r2.style === "Rock", "le passage automatique ne doit pas écraser yearMine / styleMine : " + JSON.stringify([r2.year, r2.style]));
    check(r3.style === "Rock", "le passage automatique ne doit pas écraser un style Rock par « Autre » : " + r3.style);
    check(r1.meta === "ok" && r2.meta === "ok" && r3.meta === "ok", "le passage automatique ne doit pas modifier les métadonnées");
    // une seule fois : au rechargement suivant, plus aucune recherche iTunes et l'année n'est pas réécrite
    let calls = 0;
    page.on("request", (r) => { if (/itunes\.apple\.com/.test(r.url())) calls++; });
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("karaoke-songs") || "{}");
      for (const x of Object.values(s)) if (x.title === "Crying Time") x.year = 2000;
      localStorage.setItem("karaoke-songs", JSON.stringify(s));
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await page.waitForTimeout(900);
    list = Object.values(await songsOf(page));
    check(list.find((s) => s.title === "Crying Time").year === 2000, "le passage automatique ne doit pas se relancer au rechargement suivant");
    check(calls === 0, "aucune recherche iTunes au rechargement après le passage automatique : " + calls);
    check((await page.evaluate(() => localStorage.getItem("karaoke-recheck"))) === "1", "le drapeau karaoke-recheck doit rester posé");
    await ctx.close();
  }
  // 5) corrections à la main dans la fiche : yearMine / styleMine posés et gardés par la sauvegarde
  {
    const { ctx, page } = await newPhone(base, SEED);
    await page.evaluate(() => localStorage.setItem("karaoke-dev", "1"));
    await page.reload();
    await page.waitForSelector("#screen");
    await tab(page, "catalogue");
    await page.click('#list button[data-id="s1"]');
    await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche ouverte");
    await page.click("#sheet-box [data-ftoggle]");
    await page.waitForSelector("#sheet-box #e-year");
    await page.fill("#sheet-box #e-year", "1985");
    await page.locator("#sheet-box #e-year").blur();
    await until(async () => (await songsOf(page)).s1.year === 1985, 3000, "année modifiée enregistrée");
    await page.selectOption("#sheet-box #e-style", "Crooner");
    await until(async () => { const s = (await songsOf(page)).s1; return s.style === "Crooner" && s.yearMine === true && s.styleMine === true; }, 3000, "style modifié et champs Mine posés");
    await page.click("#sheet-box [data-close]");
    await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "fiche fermée");
    await openProfSec(page, "sauvegarde");
    const [d] = await Promise.all([page.waitForEvent("download"), page.click("#dl")]);
    const a = JSON.parse(fs.readFileSync(await d.path(), "utf8"));
    const saved = a.songs.find((s) => s.title === "Dancing Queen");
    check(saved && saved.year === 1985 && saved.style === "Crooner" && saved.yearMine === true && saved.styleMine === true, "yearMine / styleMine absents de la sauvegarde : " + JSON.stringify(saved));
    await page.evaluate(() => localStorage.setItem("karaoke-songs", "{}"));
    await page.reload();
    await page.waitForSelector("#screen");
    await openProfSec(page, "importer");
    await page.setInputFiles("#imp-file", { name: "sauvegarde.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(a)) });
    await page.waitForSelector(".ask");
    await page.click('.ask [data-ask="1"]');
    await until(async () => Object.keys(await songsOf(page)).length === 6, 5000, "restauration de la sauvegarde");
    const restored = Object.values(await songsOf(page)).find((s) => s.title === "Dancing Queen");
    check(restored.yearMine === true && restored.styleMine === true && restored.year === 1985 && restored.style === "Crooner", "yearMine / styleMine perdus à la restauration : " + JSON.stringify(restored));
    await ctx.close();
  }
  // 6) liste vide au démarrage puis import : la revérification démarre sans rechargement, compteur et bilan dans À propos
  {
    const { ctx, page } = await newPhone(base, null, { recheck: true });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const calls = {};
    await ctx.route("https://itunes.apple.com/**", async (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      let results = [];
      const key = /chanson a/.test(term) ? "a" : /chanson b/.test(term) ? "b" : "";
      if (key) {
        calls[key] = (calls[key] || 0) + 1;
        if (key === "a" && calls.a >= 2) results = [{ trackName: "Chanson A", artistName: "Artiste A", releaseDate: "1970-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/ca/100x100bb.jpg" }];
        else if (key === "b") results = [{ trackName: "Chanson B", artistName: "Artiste B", releaseDate: "1990-01-01T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/cb/100x100bb.jpg" }];
        await new Promise((r) => setTimeout(r, 350));
      }
      itunesReply(route, results);
    });
    const empty = await page.evaluate(() => ({ hidden: document.querySelector("#recheck-line").hidden, text: document.querySelector("#recheck-line").textContent, flag: localStorage.getItem("karaoke-recheck") }));
    check(empty.hidden && empty.text === "" && empty.flag === null, "liste vide au démarrage : ligne cachée et aucun drapeau attendu : " + JSON.stringify(empty));
    await openProfSec(page, "importer");
    const csv = "Titre;Artiste\nChanson A;Artiste A\nChanson B;Artiste B\n";
    await page.setInputFiles("#imp-file", { name: "recheck.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    const seen = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      const st = await page.evaluate(() => { const el = document.querySelector("#recheck-line"); return { hidden: el.hidden, text: el.textContent }; });
      if (!st.hidden && st.text && !seen.includes(st.text)) seen.push(st.text);
      if (seen.some((t) => /^Infos vérifiées/.test(t))) break;
      await page.waitForTimeout(30);
    }
    check(seen.some((t) => /^Vérification des infos : \d+ sur 2$/.test(t)), "compteur « Vérification des infos : x sur 2 » attendu pendant la revérification : " + JSON.stringify(seen));
    check(seen.some((t) => t === "Vérification des infos : 1 sur 2"), "le compteur doit avancer après chaque chanson (1 sur 2 attendu) : " + JSON.stringify(seen));
    check(seen.some((t) => t === "Infos vérifiées : 1 chanson corrigée"), "bilan au singulier « Infos vérifiées : 1 chanson corrigée » attendu : " + JSON.stringify(seen));
    const end = await page.evaluate(() => ({ hidden: document.querySelector("#recheck-line").hidden, text: document.querySelector("#recheck-line").textContent, flag: localStorage.getItem("karaoke-recheck"), bilan: JSON.parse(localStorage.getItem("karaoke-recheck-bilan") || "null") }));
    check(!end.hidden && end.text === "Infos vérifiées : 1 chanson corrigée" && end.flag === "1" && end.bilan && end.bilan.n === 1 && typeof end.bilan.at === "number", "fin : ligne visible, bilan {n:1,at} et drapeau posé : " + JSON.stringify(end));
    await ctx.close();
  }
  // 7) des chansons arrivent pendant la passe : elles sont aussi vérifiées avant le bilan
  {
    const { ctx, page } = await newPhone(base, null, { recheck: true });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    let release1, release2;
    const gate1 = new Promise((r) => (release1 = r)), gate2 = new Promise((r) => (release2 = r));
    const calls = {};
    await ctx.route("https://itunes.apple.com/**", async (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      let results = [];
      if (/song one/.test(term)) {
        calls.one = (calls.one || 0) + 1;
        if (calls.one === 1) await gate1;
        results = [{ trackName: "Song One", artistName: "Artist One", releaseDate: "2000-01-01T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/o/100x100bb.jpg" }];
      } else if (/song two/.test(term)) {
        calls.two = (calls.two || 0) + 1;
        if (calls.two === 1) await gate2;
        results = [{ trackName: "Song Two", artistName: "Artist Two", releaseDate: "1980-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/t/100x100bb.jpg" }];
      }
      itunesReply(route, results);
    });
    await page.evaluate(() => {
      localStorage.removeItem("karaoke-recheck");
      localStorage.removeItem("karaoke-recheck-bilan");
      localStorage.setItem("karaoke-songs", JSON.stringify({
        a: { title: "Song One", artist: "Artist One", year: 2021, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(() => page.evaluate(() => { const el = document.querySelector("#recheck-line"); return !el.hidden && el.textContent === "Vérification des infos : 0 sur 1"; }), 5000, "compteur initial 0 sur 1");
    await openProfSec(page, "importer");
    const add = { app: "ce-soir-je-chante", version: 1, songs: [{ title: "Song Two", artist: "Artist Two", year: 2021, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-02", meta: "ok" }] };
    await page.setInputFiles("#imp-file", { name: "deux.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(add)) });
    await page.waitForSelector(".ask");
    await page.click('.ask [data-ask="1"]');
    await until(async () => Object.keys(await songsOf(page)).length === 2, 5000, "Song Two restaurée pendant la passe");
    release1();
    await until(() => page.evaluate(() => document.querySelector("#recheck-line").textContent === "Vérification des infos : 1 sur 2"), 8000, "compteur 1 sur 2 après l'arrivée de Song Two");
    release2();
    await until(() => page.evaluate(() => localStorage.getItem("karaoke-recheck") === "1"), 10000, "bilan après la 2e passe");
    const list = Object.values(await songsOf(page));
    const one = list.find((s) => s.title === "Song One"), two = list.find((s) => s.title === "Song Two");
    check(one.year === 2000 && one.style === "Rock", "Song One re-vérifiée attendue (2000 / Rock) : " + JSON.stringify([one.year, one.style]));
    check(two.year === 1980 && two.style === "Pop" && /thumb\/t\//.test(two.art || ""), "Song Two arrivée pendant la passe doit aussi être vérifiée (1980, pochette) : " + JSON.stringify([two.year, two.style, two.art]));
    const bilan = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-recheck-bilan") || "null"));
    check(bilan && bilan.n === 2, "bilan n=2 après la 2e passe attendu : " + JSON.stringify(bilan));
    check((await page.locator("#recheck-line").textContent()) === "Infos vérifiées : 2 chansons corrigées", "texte final après la 2e passe attendu : " + (await page.locator("#recheck-line").textContent()));
    await ctx.close();
  }
  // 8) liste vidée pendant la passe : ni drapeau '1' ni bilan
  {
    const { ctx, page } = await newPhone(base, null, { recheck: true });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    let release;
    const gate = new Promise((r) => (release = r));
    await ctx.route("https://itunes.apple.com/**", async (route) => {
      await gate;
      itunesReply(route, []);
    });
    await page.evaluate(() => {
      localStorage.removeItem("karaoke-recheck");
      localStorage.removeItem("karaoke-recheck-bilan");
      localStorage.setItem("karaoke-songs", JSON.stringify({
        a: { title: "Alpha", artist: "Art A", year: 2021, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" },
        b: { title: "Beta", artist: "Art B", year: 2021, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-02", meta: "ok" },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(() => page.evaluate(() => { const el = document.querySelector("#recheck-line"); return !el.hidden && /^Vérification des infos : 0 sur 2$/.test(el.textContent); }), 5000, "compteur initial 0 sur 2");
    await tab(page, "catalogue");
    for (let i = 0; i < 2; i++) {
      await until(async () => (await page.locator("#list button[data-id]").count()) > 0, 3000, "chanson dans la liste");
      await page.locator("#list button[data-id]").first().click();
      await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche ouverte");
      await page.click("#sheet-box [data-fdel]");
      await page.waitForSelector(".ask");
      await page.click('.ask [data-ask="1"]');
      await until(async () => !(await page.locator("#sheet").isVisible()), 3000, "fiche fermée après suppression");
      await until(async () => Object.keys(await songsOf(page)).length === 1 - i, 3000, "suppression enregistrée");
    }
    check(Object.keys(await songsOf(page)).length === 0, "liste vidée pendant la passe attendue");
    release();
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => ({ flag: localStorage.getItem("karaoke-recheck"), bilan: localStorage.getItem("karaoke-recheck-bilan"), hidden: document.querySelector("#recheck-line").hidden, text: document.querySelector("#recheck-line").textContent }));
    check(st.flag === null && st.bilan === null, "liste vidée pendant la passe : ni drapeau '1' ni bilan attendus : " + JSON.stringify(st));
    check(st.hidden && st.text === "", "la ligne doit être masquée après sortie sans bilan : " + JSON.stringify(st));
    await ctx.close();
  }
  // 9) revérification : Deezer d'abord ; Deezer sûr avec année → pas d'appel iTunes et année ancienne conservée
  {
    const { ctx, page } = await newPhone(base, null, { recheck: true });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const itTerms = [];
    let dzSearch = 0, dzTrack = 0, dzAlbum = 0;
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      itTerms.push(term);
      let results = [];
      if (/no match/.test(term)) results = [{ trackName: "No Match", artistName: "Artiste B", releaseDate: "1972-01-01T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/nm/100x100bb.jpg" }];
      itunesReply(route, results);
    });
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
      let d = { data: [] };
      if (u.pathname === "/search") {
        dzSearch++;
        if (/oldie/i.test(q)) d = { data: [{ id: 777, title_short: "Oldie", title: "Oldie", artist: { name: "Artiste A" }, album: { id: 8888, cover_medium: "https://cdn-images.dzcdn.net/images/cover/z/250x250.jpg" } }] };
      } else if (u.pathname === "/track/777") {
        dzTrack++;
        d = { id: 777, release_date: "2005-06-01", album: { id: 8888, cover_medium: "https://cdn-images.dzcdn.net/images/cover/z/250x250.jpg" } };
      } else if (u.pathname === "/album/8888") {
        dzAlbum++;
        d = { id: 8888, genres: { data: [{ name: "Pop" }] } };
      }
      dzReply(route, d);
    });
    await page.evaluate(() => {
      localStorage.removeItem("karaoke-recheck");
      localStorage.removeItem("karaoke-recheck-bilan");
      localStorage.setItem("karaoke-songs", JSON.stringify({
        a: { title: "Oldie", artist: "Artiste A", year: 1960, style: "Rock", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" },
        b: { title: "No Match", artist: "Artiste B", year: 2021, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-02", meta: "ok" },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(() => page.evaluate(() => localStorage.getItem("karaoke-recheck") === "1"), 15000, "revérification Deezer d'abord terminée");
    const list = Object.values(await songsOf(page));
    const oldie = list.find((s) => s.title === "Oldie"), noMatch = list.find((s) => s.title === "No Match");
    check(dzSearch >= 1 && dzTrack >= 1 && dzAlbum >= 1 && oldie.year === 1960 && oldie.style === "Pop" && /cdn-images\.dzcdn\.net/.test(oldie.art || ""), "Oldie : Deezer sûr (année Deezer 2005) doit garder l'année 1960, prendre le style Pop et la pochette dzcdn : " + JSON.stringify(oldie));
    check(itTerms.length === 1 && /no match/.test(itTerms[0]) && !itTerms.some((t) => /oldie/.test(t)), "aucune requête iTunes pour Oldie (Deezer sûr avec année) ; une seule pour No Match attendue : " + JSON.stringify(itTerms));
    check(noMatch.year === 1972 && noMatch.style === "Rock" && /mzstatic\.com/.test(noMatch.art || ""), "No Match : sans résultat Deezer, iTunes doit corriger année, style et pochette : " + JSON.stringify(noMatch));
    check((await page.locator("#recheck-line").textContent()) === "Infos vérifiées : 2 chansons corrigées", "bilan attendu après Deezer d'abord : " + (await page.locator("#recheck-line").textContent()));
    await ctx.close();
  }
  // 10) langue à vide : artistLangDz via les titres Deezer (recheckAll), jamais une langue existante ni un choix à la main
  {
    const { ctx, page } = await newPhone(base, null, { recheck: true });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const calls = { pa: 0, pt: 0, mi: 0, mt: 0, ch: 0, de: 0 };
    const frTitles = ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"];
    const mixedTitles = ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "I don't want to lose you", "You can't stop the rain", "We're never gonna give you up"];
    await ctx.route("https://itunes.apple.com/**", (route) => itunesReply(route, []));
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
      let d = { data: [] };
      if (u.pathname === "/search/artist") {
        if (/pascal obispo/i.test(q)) { calls.pa++; d = { data: [{ id: 501, name: "Pascal Obispo" }] }; }
        else if (/artiste devine/i.test(q)) { calls.de++; d = { data: [{ id: 502, name: "Artiste Devine" }] }; }
        else if (/artiste choix/i.test(q)) { calls.ch++; d = { data: [{ id: 504, name: "Artiste Choix" }] }; }
        else if (/artiste mixte/i.test(q)) { calls.mi++; d = { data: [{ id: 503, name: "Artiste Mixte" }] }; }
      } else if (u.pathname === "/artist/501/top") { calls.pt++; d = { data: frTitles.map((t) => ({ title: t })) }; }
      else if (u.pathname === "/artist/503/top") { calls.mt++; d = { data: mixedTitles.map((t) => ({ title: t })) }; }
      else if (u.pathname === "/artist/502/top" || u.pathname === "/artist/504/top") d = { data: frTitles.map((t) => ({ title: t })) };
      dzReply(route, d);
    });
    await page.evaluate(() => {
      localStorage.removeItem("karaoke-recheck");
      localStorage.removeItem("karaoke-recheck-bilan");
      localStorage.removeItem("karaoke-artlang");
      localStorage.removeItem("karaoke-langfix3");
      const base = { diff: 2, style: "Pop", mood: "doux", moodAuto: false, moodMine: true, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" };
      localStorage.setItem("karaoke-songs", JSON.stringify({
        a: { ...base, title: "Fan", artist: "Pascal Obispo", lang: "", langAuto: true },
        b: { ...base, title: "Lucie", artist: "Pascal Obispo", lang: "", langAuto: true },
        c: { ...base, title: "Choisie", artist: "Artiste Choix", lang: "en", langAuto: false },
        d: { ...base, title: "Deja Devinee", artist: "Artiste Devine", lang: "de", langAuto: true },
        e: { ...base, title: "Mixte", artist: "Artiste Mixte", lang: "", langAuto: true },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(() => page.evaluate(() => localStorage.getItem("karaoke-recheck") === "1"), 20000, "recheckAll avec langues");
    const list = Object.values(await songsOf(page));
    const by = (t) => list.find((s) => s.title === t);
    check(by("Fan").lang === "fr" && by("Fan").langAuto === true && by("Lucie").lang === "fr" && by("Lucie").langAuto === true, "Fan et Lucie (Pascal Obispo, langue vide) doivent passer à fr par les titres Deezer : " + JSON.stringify([by("Fan"), by("Lucie")]));
    check(by("Choisie").lang === "en" && by("Choisie").langAuto === false, "langue choisie à la main (en, langAuto:false) ne doit jamais changer");
    check(by("Deja Devinee").lang === "fr" && by("Deja Devinee").langAuto === true, "langue devinée (de) revue et corrigée en fr par les titres Deezer attendue : " + JSON.stringify(by("Deja Devinee")));
    check(by("Mixte").lang === "", "artiste aux titres mélangés (< 60 %) doit rester sans langue : " + JSON.stringify(by("Mixte")));
    check(calls.pa === 1 && calls.pt === 1, "un seul appel Deezer par artiste (Pascal Obispo, même pour Fan et Lucie) attendu : " + JSON.stringify(calls));
    check(calls.mi === 1 && calls.mt === 1 && calls.ch === 0 && calls.de === 1, "titres mélangés : 1 appel ; aucune recherche pour langue choisie à la main ; 1 pour la langue devinée revue : " + JSON.stringify(calls));
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-artlang") || "{}"));
    check(cache["pascal obispo"] && cache["pascal obispo"].l === "fr" && cache["artiste mixte"] && cache["artiste mixte"].l === "", "cache karaoke-artlang (fr et '' pour le mélange) attendu : " + JSON.stringify(cache));
    await ctx.close();
  }
  // 11) langFixAll : passage unique sur les appareils où recheckAll est déjà terminé, invisible, une seule fois
  {
    const { ctx, page } = await newPhone(base, null, { langfix: true });
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const calls = { s: 0, t: 0 };
    const frTitles = ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"];
    await ctx.route("https://itunes.apple.com/**", (route) => itunesReply(route, []));
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
      let d = { data: [] };
      if (u.pathname === "/search/artist" && /pascal obispo/i.test(q)) { calls.s++; d = { data: [{ id: 601, name: "Pascal Obispo" }] }; }
      else if (u.pathname === "/artist/601/top") { calls.t++; d = { data: frTitles.map((t) => ({ title: t })) }; }
      dzReply(route, d);
    });
    await page.evaluate(() => {
      localStorage.removeItem("karaoke-artlang");
      localStorage.removeItem("karaoke-langfix3");
      localStorage.removeItem("karaoke-recheck-bilan");
      localStorage.setItem("karaoke-recheck", "1");
      const base = { diff: 2, style: "Pop", mood: "doux", moodAuto: false, moodMine: true, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" };
      localStorage.setItem("karaoke-songs", JSON.stringify({
        a: { ...base, title: "Fan", artist: "Pascal Obispo", lang: "", langAuto: true },
        b: { ...base, title: "Lucie", artist: "Pascal Obispo", lang: "", langAuto: true },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(() => page.evaluate(() => localStorage.getItem("karaoke-langfix3") === "1"), 12000, "langFixAll terminé");
    let list = Object.values(await songsOf(page));
    check(list.every((s) => s.lang === "fr" && s.langAuto === true), "langFixAll : Fan et Lucie doivent passer à fr : " + JSON.stringify(list));
    check(calls.s === 1 && calls.t === 1, "langFixAll : un seul appel search/artist et top pour Pascal Obispo attendu : " + JSON.stringify(calls));
    const line = await page.evaluate(() => ({ hidden: document.querySelector("#recheck-line").hidden, text: document.querySelector("#recheck-line").textContent }));
    check(line.hidden && line.text === "", "langFixAll ne doit rien afficher dans #recheck-line : " + JSON.stringify(line));
    // une seule fois : au rechargement les langues vidées ne sont ni rappelées ni remplies par langFixAll
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("karaoke-songs") || "{}");
      for (const x of Object.values(s)) x.lang = "";
      localStorage.setItem("karaoke-songs", JSON.stringify(s));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await page.waitForTimeout(700);
    list = Object.values(await songsOf(page));
    check(list.every((s) => s.lang === ""), "langFixAll ne doit pas se relancer une seconde fois : " + JSON.stringify(list.map((s) => s.lang)));
    check(calls.s === 1 && calls.t === 1, "aucun nouvel appel Deezer au rechargement après langFixAll : " + JSON.stringify(calls));
    check((await page.evaluate(() => localStorage.getItem("karaoke-langfix3"))) === "1", "le drapeau karaoke-langfix3 doit rester posé");
    await ctx.close();
  }
  // 12) lookup (import) : langue vide remplie par artistLangDz, une seule fois pour deux chansons du même artiste
  {
    const { ctx, page } = await newPhone(base, null);
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const calls = { s: 0, t: 0 };
    const frTitles = ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"];
    await ctx.route("https://itunes.apple.com/**", (route) => itunesReply(route, []));
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
      let d = { data: [] };
      if (u.pathname === "/search/artist" && /pascal obispo/i.test(q)) { calls.s++; d = { data: [{ id: 701, name: "Pascal Obispo" }] }; }
      else if (u.pathname === "/artist/701/top") { calls.t++; d = { data: frTitles.map((t) => ({ title: t })) }; }
      dzReply(route, d);
    });
    await openProfSec(page, "importer");
    const csv = "Titre;Artiste\nFan;Pascal Obispo\nLucie;Pascal Obispo\n";
    await page.setInputFiles("#imp-file", { name: "langue.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await until(async () => { const l = Object.values(await songsOf(page)); return l.length === 2 && l.every((s) => s.lang === "fr" && s.langAuto === true); }, 15000, "langue remplie par le lookup d'import");
    check(calls.s === 1 && calls.t === 1, "lookup : un seul appel Deezer pour l'artiste, même avec deux chansons : " + JSON.stringify(calls));
    await ctx.close();
  }
  // 13) langFixAll : Deezer en erreur → pas de drapeau ; Deezer revenu → langue remplie et drapeau posé
  {
    const { ctx, page } = await newPhone(base, null, { langfix: true });
    // horloge accélérée : les attentes de pause (60 s) passent vite et Date.now suit quand le minuteur arrive à son terme
    await ctx.addInitScript(() => {
      const o = window.setTimeout, realNow = Date.now.bind(Date);
      let off = 0;
      window.setTimeout = function (fn, ms, ...a) {
        if (ms < 30000) return o.call(window, fn, ms, ...a);
        const wrapped = function (...args) { off += ms; return fn.apply(this, args); };
        return o.call(window, wrapped, 20, ...a);
      };
      Date.now = () => realNow() + off;
    });
    let fail = true;
    const calls = { s: 0, t: 0 };
    await ctx.route("https://itunes.apple.com/**", (route) => itunesReply(route, []));
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
      let d = { data: [] };
      if (u.pathname === "/search/artist" && /pascal obispo/i.test(q)) {
        calls.s++;
        d = fail ? { error: { type: "Exception", message: "Erreur test", code: 500 } } : { data: [{ id: 801, name: "Pascal Obispo" }] };
      } else if (u.pathname === "/artist/801/top") {
        calls.t++;
        d = { data: ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"].map((t) => ({ title: t })) };
      }
      dzReply(route, d);
    });
    await page.evaluate(() => {
      localStorage.removeItem("karaoke-artlang");
      localStorage.removeItem("karaoke-langfix3");
      localStorage.removeItem("karaoke-recheck-bilan");
      localStorage.setItem("karaoke-recheck", "1");
      const base = { diff: 2, style: "Pop", mood: "doux", moodAuto: false, moodMine: true, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" };
      localStorage.setItem("karaoke-songs", JSON.stringify({
        a: { ...base, title: "Fan", artist: "Pascal Obispo", lang: "", langAuto: true },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await page.waitForTimeout(500);
    let st = await page.evaluate(() => ({ flag: localStorage.getItem("karaoke-langfix3"), lang: JSON.parse(localStorage.getItem("karaoke-songs") || "{}").a?.lang, cache: localStorage.getItem("karaoke-artlang") }));
    check(st.flag === null && st.lang === "" && st.cache === null, "langFixAll en erreur Deezer : ni drapeau ni langue ni cache en erreur attendus : " + JSON.stringify(st));
    check(calls.s >= 1 && calls.t === 0, "erreur Deezer : search/artist tenté sans top attendu : " + JSON.stringify(calls));
    fail = false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await until(() => page.evaluate(() => localStorage.getItem("karaoke-langfix3") === "1"), 10000, "langFixAll réussi après retour de Deezer");
    st = await page.evaluate(() => ({ lang: JSON.parse(localStorage.getItem("karaoke-songs") || "{}").a?.lang, auto: JSON.parse(localStorage.getItem("karaoke-songs") || "{}").a?.langAuto, flag: localStorage.getItem("karaoke-langfix3"), cache: JSON.parse(localStorage.getItem("karaoke-artlang") || "{}")["pascal obispo"] }));
    check(st.lang === "fr" && st.auto === true && st.flag === "1" && calls.t === 1 && st.cache && st.cache.l === "fr", "langFixAll après retour Deezer : fr, cache et drapeau attendus : " + JSON.stringify(st) + " " + JSON.stringify(calls));
    await ctx.close();
  }
  // 14) import : Deezer d'abord quand il est sûr avec année et style reconnu
  {
    const { ctx, page } = await newPhone(base, null);
    await ctx.addInitScript(fastTimers);
    await page.evaluate(fastTimers);
    const itTerms = [];
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
      itTerms.push(term);
      let results = [];
      if (/dz sans style/.test(term)) results = [{ trackName: "Dz Sans Style", artistName: "Artiste Sans Style", releaseDate: "1990-01-01T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/dss/100x100bb.jpg" }];
      else if (/sans deezer/.test(term)) results = [{ trackName: "Sans Deezer", artistName: "Artiste Sans", releaseDate: "1977-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/sd/100x100bb.jpg" }];
      itunesReply(route, results);
    });
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
      const tr = (id, t, a, alb) => ({ id, title_short: t, title: t, artist: { name: a }, album: { id: alb, cover_medium: "https://cdn-images.dzcdn.net/images/cover/z/250x250.jpg" } });
      let d = { data: [] };
      if (u.pathname === "/search") {
        if (/dz complete/i.test(q)) d = { data: [tr(1001, "Dz Complete", "Artiste Dz", 2001)] };
        else if (/dz ancien/i.test(q)) d = { data: [tr(1002, "Dz Ancien", "Artiste Ancien", 2002)] };
        else if (/dz sans style/i.test(q)) d = { data: [tr(1003, "Dz Sans Style", "Artiste Sans Style", 2003)] };
      } else if (u.pathname === "/track/1001") d = { id: 1001, release_date: "1975-03-01", album: { id: 2001, cover_medium: "https://cdn-images.dzcdn.net/images/cover/z/250x250.jpg" } };
      else if (u.pathname === "/album/2001") d = { id: 2001, genres: { data: [{ name: "Vocal" }] } };
      else if (u.pathname === "/track/1002") d = { id: 1002, release_date: "2000-06-01", album: { id: 2002 } };
      else if (u.pathname === "/album/2002") d = { id: 2002, genres: { data: [{ name: "Pop" }] } };
      else if (u.pathname === "/track/1003") d = { id: 1003, release_date: "1988-02-01", album: { id: 2003 } };
      else if (u.pathname === "/album/2003") d = { id: 2003, genres: { data: [] } };
      dzReply(route, d);
    });
    await openProfSec(page, "importer");
    const csv = "Titre;Artiste;Année;Langue\nDz Complete;Artiste Dz;;fr\nDz Ancien;Artiste Ancien;1960;fr\nDz Sans Style;Artiste Sans Style;;fr\nSans Deezer;Artiste Sans;;fr\n";
    await page.setInputFiles("#imp-file", { name: "deezer.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await until(async () => { const l = Object.values(await songsOf(page)); return l.length === 4 && l.every((s) => s.meta === "ok"); }, 30000, "import Deezer d'abord terminé");
    const list = Object.values(await songsOf(page)), by = (t) => list.find((s) => s.title === t);
    const complete = by("Dz Complete");
    check(complete.meta === "ok" && complete.year === 1975 && complete.style === "Crooner" && /cdn-images\.dzcdn\.net/.test(complete.art || ""), "Deezer sûr (année+style) : année 1975, style Crooner, pochette Deezer attendus : " + JSON.stringify(complete));
    check(!itTerms.some((t) => /dz complete/i.test(t)), "aucune requête iTunes pour Dz Complete (Deezer sûr avec année et style) : " + JSON.stringify(itTerms));
    const ancien = by("Dz Ancien");
    check(ancien.year === 1960 && ancien.style === "Pop" && /dzcdn/.test(ancien.art || ""), "Dz Ancien : année du fichier 1960 conservée malgré Deezer 2000, style Pop Deezer : " + JSON.stringify(ancien));
    check(!itTerms.some((t) => /dz ancien/i.test(t)), "aucune requête iTunes pour Dz Ancien : " + JSON.stringify(itTerms));
    const sansStyle = by("Dz Sans Style");
    check(sansStyle.year === 1988 && sansStyle.style === "Rock" && /mzstatic/.test(sansStyle.art || ""), "Dz Sans Style : Deezer sûr sans style → iTunes appelé, année la plus ancienne (1988), style Rock iTunes : " + JSON.stringify(sansStyle));
    check(itTerms.some((t) => /dz sans style/i.test(t)), "iTunes doit être appelé quand Deezer est sûr sans style : " + JSON.stringify(itTerms));
    const sansDz = by("Sans Deezer");
    check(sansDz.year === 1977 && sansDz.style === "Pop" && /mzstatic/.test(sansDz.art || ""), "Deezer absent → iTunes seul (1977, Pop) : " + JSON.stringify(sansDz));
    check(itTerms.some((t) => /sans deezer/i.test(t)), "iTunes doit être appelé quand Deezer est absent : " + JSON.stringify(itTerms));
    await ctx.close();
  }
});

test("Langue : titres clairs, artistes Deezer et revue des langues", async ({ base }) => {
  const { ctx, page } = await newPhone(base, null, { langfix: true });
  const searched = [], tops = [];
  await ctx.route("https://api.deezer.com/**", (route) => {
    const u = new URL(route.request().url()), q = u.searchParams.get("q") || "";
    let d = { data: [] };
    if (u.pathname === "/search/artist") {
      searched.push(q);
      if (/eddie cochran/i.test(q)) d = { data: [{ id: 901, name: "Eddie Cochran" }] };
      else if (/toto cutugno/i.test(q)) d = { data: [{ id: 902, name: "Toto Cutugno" }] };
      else if (/ritchie valens/i.test(q)) d = { data: [{ id: 903, name: "Ritchie Valens" }] };
      else if (/artiste devine/i.test(q)) d = { data: [{ id: 904, name: "Artiste Devine" }] };
      else if (/^dio$/i.test(q.trim())) d = { data: [{ id: 905, name: "Céline Dion" }, { id: 906, name: "Dio" }] };
    } else if (u.pathname === "/artist/901/top") {
      tops.push(901);
      d = { data: ["I Love You", "You Are My Sunshine", "My Way", "The Night Is Young", "I Want To Be With You"].map((t) => ({ title: t })) };
    } else if (u.pathname === "/artist/902/top") {
      tops.push(902);
      d = { data: ["Il cielo è sempre un po' più blu", "Sarà", "Le mamme", "L'italiano", "Mi dici che stai bene con me...", "Voglio l'anima", "Gli amori", "Ninannaò", "C'est Venice", "Et si tu n’existais pas"].map((t) => ({ title: t })) };
    } else if (u.pathname === "/artist/903/top") {
      tops.push(903);
      d = { data: ["I Love You", "You Are My Sunshine", "My Way", "The Night Is Young", "I Want To Be With You"].map((t) => ({ title: t })) };
    } else if (u.pathname === "/artist/904/top") {
      tops.push(904);
      d = { data: ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"].map((t) => ({ title: t })) };
    } else if (u.pathname === "/artist/905/top") {
      tops.push(905);
      d = { data: ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"].map((t) => ({ title: t })) };
    } else if (u.pathname === "/artist/906/top") {
      tops.push(906);
      d = { data: ["I Love You", "You Are My Sunshine", "My Way", "The Night Is Young", "I Want To Be With You"].map((t) => ({ title: t })) };
    }
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify(d)})` });
  });
  await ctx.route("https://itunes.apple.com/**", (route) => {
    const u = new URL(route.request().url());
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"resultCount":0,"results":[]})` });
  });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("karaoke-recheck", "1");
    localStorage.setItem("karaoke-dev", "1");
    localStorage.removeItem("karaoke-langfix3");
    localStorage.removeItem("karaoke-artlang-v");
    localStorage.setItem("karaoke-artlang", JSON.stringify({ old: { l: "fr", at: Date.now() } }));
    localStorage.removeItem("karaoke-recheck-bilan");
    const baseSong = { diff: 2, style: "Pop", year: 2020, mood: "doux", moodAuto: false, moodMine: true, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" };
    localStorage.setItem("karaoke-songs", JSON.stringify({
      cmon: { ...baseSong, title: "C'mon Everybody", artist: "Eddie Cochran", lang: "fr", langAuto: true },
      italiano: { ...baseSong, title: "L'italiano", artist: "Toto Cutugno", lang: "", langAuto: true },
      bamba: { ...baseSong, title: "La Bamba", artist: "Ritchie Valens", lang: "", langAuto: true },
      quand: { ...baseSong, title: "Quand la musique est bonne", artist: "Jean-Jacques Goldman", lang: "", langAuto: true },
      jeveux: { ...baseSong, title: "Je veux", artist: "Zaz", lang: "", langAuto: true },
      manuelle: { ...baseSong, title: "Something Else", artist: "Artiste Manuel", lang: "fr", langAuto: false },
      devine1: { ...baseSong, title: "Mystere Un", artist: "Artiste Devine", lang: "en", langAuto: true },
      devine2: { ...baseSong, title: "Mystere Deux", artist: "Artiste Devine", lang: "en", langAuto: true },
      p1: { ...baseSong, title: "Chanson Simple", artist: "Artiste Commun", lang: "fr", langAuto: true },
      p2: { ...baseSong, title: "La vie est belle", artist: "Artiste Commun", lang: "fr", langAuto: true },
      p3: { ...baseSong, title: "Chanson Sans Indice", artist: "Artiste Commun", lang: "fr", langAuto: true },
      cielo: { ...baseSong, title: "Il cielo è sempre un po' più blu", artist: "Test Cielo", lang: "", langAuto: true },
      sara: { ...baseSong, title: "Sarà", artist: "Test Sara", lang: "", langAuto: true },
      besame: { ...baseSong, title: "Bésame", artist: "Test Besame", lang: "", langAuto: true },
      poco: { ...baseSong, title: "Poco a Poco", artist: "Test Poco", lang: "", langAuto: true },
      lumiere: { ...baseSong, title: "Lumière", artist: "Test Lumiere", lang: "", langAuto: true },
      audela: { ...baseSong, title: "Au-delà", artist: "Test Audela", lang: "", langAuto: true },
      dio: { ...baseSong, title: "Holy Diver", artist: "Dio", lang: "", langAuto: true },
    }));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#screen");
  await until(() => page.evaluate(() => localStorage.getItem("karaoke-langfix3") === "1"), 20000, "langFixAll (revue des langues automatiques) terminé");
  let list = Object.values(await songsOf(page));
  const by = (t) => list.find((s) => s.title === t);
  check(by("C'mon Everybody").lang === "en" && by("C'mon Everybody").langAuto === true, "C'mon Everybody (langue devinée fr revue) doit passer à en par les titres Deezer de l'artiste : " + JSON.stringify(by("C'mon Everybody")));
  check(by("L'italiano").lang === "it" && by("L'italiano").langAuto === true, "L'italiano doit être en it (top Deezer italien) : " + JSON.stringify(by("L'italiano")));
  check(by("La Bamba").lang === "en" && by("La Bamba").langAuto === true, "La Bamba doit être en en, jamais fr : " + JSON.stringify(by("La Bamba")));
  check(by("Quand la musique est bonne").lang === "fr" && by("Quand la musique est bonne").langAuto === true, "Quand la musique est bonne doit être fr : " + JSON.stringify(by("Quand la musique est bonne")));
  check(by("Je veux").lang === "fr" && by("Je veux").langAuto === true, "Je veux / Zaz doit être fr (titre faible après artiste) : " + JSON.stringify(by("Je veux")));
  check(by("Something Else").lang === "fr" && by("Something Else").langAuto === false, "langue fr avec langAuto:false sur titre anglais ne doit jamais changer");
  check(!searched.some((q) => /goldman/i.test(q)), "Quand la musique est bonne (titre clair) doit être fr sans appel Deezer : " + JSON.stringify(searched));
  check(searched.some((q) => /eddie cochran/i.test(q)) && tops.includes(901), "C'mon Everybody doit interroger Deezer (artiste + top) : " + JSON.stringify([searched, tops]));
  check(searched.some((q) => /toto cutugno/i.test(q)) && tops.includes(902), "L'italiano doit interroger le top Deezer italien : " + JSON.stringify([searched, tops]));
  check(searched.some((q) => /ritchie valens/i.test(q)) && tops.includes(903), "La Bamba doit interroger Deezer (artiste + top) : " + JSON.stringify([searched, tops]));
  check(searched.some((q) => /zaz/i.test(q)), "Je veux doit interroger l'artiste Zaz puis retomber sur le titre faible : " + JSON.stringify(searched));
  check(by("Mystere Un").lang === "fr" && by("Mystere Un").langAuto === true && by("Mystere Deux").lang === "fr" && by("Mystere Deux").langAuto === true, "deux langues devinées « en » à tort (titres non clairs) + Deezer artiste français : la revue doit mettre fr aux deux : " + JSON.stringify([by("Mystere Un"), by("Mystere Deux")]));
  check(tops.includes(904), "l'artiste aux deux chansons devinées doit interroger son top Deezer : " + JSON.stringify([searched, tops]));
  const cacheV = await page.evaluate(() => ({ v: localStorage.getItem("karaoke-artlang-v"), o: JSON.parse(localStorage.getItem("karaoke-artlang") || "{}") }));
  check(cacheV.v === "3" && !("old" in cacheV.o), "l'ancien cache karaoke-artlang doit être vidé une seule fois (version 3) : " + JSON.stringify(cacheV));
  check(by("Il cielo è sempre un po' più blu").lang === "it" && by("Sarà").lang === "it", "accents italiens : « Il cielo è sempre un po' più blu » et « Sarà » doivent donner it : " + JSON.stringify([by("Il cielo è sempre un po' più blu"), by("Sarà")]));
  check(by("Bésame").lang === "es" && by("Poco a Poco").lang === "es", "espagnol : « Bésame » et « Poco a Poco » doivent donner es : " + JSON.stringify([by("Bésame"), by("Poco a Poco")]));
  check(by("Lumière").lang === "fr" && by("Lumière").langAuto === true, "« Lumière » (è intérieur) doit donner fr : " + JSON.stringify(by("Lumière")));
  check(by("Au-delà").lang !== "it", "« Au-delà » ne doit pas donner it : " + JSON.stringify(by("Au-delà")));
  check(by("Holy Diver").lang === "en" && tops.includes(906) && !tops.includes(905), "Dio doit choisir l'artiste exact « Dio » (pas Céline Dion) et donner en : " + JSON.stringify([by("Holy Diver"), searched, tops]));
  // propLang depuis la fiche : ne change pas une chanson au titre clair d'une autre langue, mais suit sur une chanson langAuto sans titre clair
  await tab(page, "catalogue");
  await page.click('#list button[data-id="p1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche p1 ouverte");
  await page.click("#sheet-box [data-ftoggle]");
  await page.waitForSelector("#sheet-box #f-lang");
  await page.selectOption("#sheet-box #f-lang", "de");
  await until(async () => { const s = await songsOf(page); return s.p1.lang === "de" && s.p1.langAuto === false; }, 3000, "langue de p1 modifiée par la fiche");
  const afterProp = await songsOf(page);
  check(afterProp.p2.lang === "fr" && afterProp.p2.langAuto === true, "propLang ne doit pas changer une chanson au titre clair d'une autre langue : " + JSON.stringify(afterProp.p2));
  check(afterProp.p3.lang === "de" && afterProp.p3.langAuto === true, "propLang doit suivre sur une chanson langAuto sans titre clair : " + JSON.stringify(afterProp.p3));
  await page.click("#sheet-box [data-close]");
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "fiche p1 fermée");
  // langFixAll ne tourne qu'une fois : on remet une langue fausse, le drapeau karaoke-langfix3 empêche une nouvelle revue au rechargement
  const topsBefore = tops.length, searchedBefore = searched.length;
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("karaoke-songs") || "{}");
    s.cmon.lang = "de"; s.cmon.langAuto = true;
    localStorage.setItem("karaoke-songs", JSON.stringify(s));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#screen");
  await page.waitForTimeout(800);
  list = Object.values(await songsOf(page));
  check(list.find((s) => s.title === "C'mon Everybody").lang === "de", "langFixAll ne doit pas se relancer une seconde fois (langue laissée telle quelle) : " + JSON.stringify(list.find((s) => s.title === "C'mon Everybody")));
  check(tops.length === topsBefore && searched.length === searchedBefore, "aucun nouvel appel Deezer au rechargement avec karaoke-langfix3 posé : " + JSON.stringify([searched, tops]));
  check((await page.evaluate(() => localStorage.getItem("karaoke-langfix3"))) === "1", "le drapeau karaoke-langfix3 doit rester posé");
  await ctx.close();
  // Deezer en panne : un titre faible donne quand même sa langue (sera revu plus tard)
  {
    const { ctx, page } = await newPhone(base, null, { langfix: true });
    await ctx.route("https://api.deezer.com/**", (route) => {
      const u = new URL(route.request().url());
      route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"error":{"type":"Exception","message":"Erreur test","code":500}})` });
    });
    await ctx.route("https://itunes.apple.com/**", (route) => {
      const u = new URL(route.request().url());
      route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"resultCount":0,"results":[]})` });
    });
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("karaoke-recheck", "1");
      localStorage.removeItem("karaoke-langfix3");
      const baseSong = { diff: 2, style: "Pop", year: 2020, mood: "doux", moodAuto: false, moodMine: true, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" };
      localStorage.setItem("karaoke-songs", JSON.stringify({
        weak: { ...baseSong, title: "Je veux", artist: "Zaz", lang: "de", langAuto: true },
      }));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#screen");
    await until(async () => { const s = await songsOf(page); return s.weak && s.weak.lang === "fr" && s.weak.langAuto === true; }, 6000, "titre faible appliqué malgré Deezer en panne");
    check((await page.evaluate(() => localStorage.getItem("karaoke-langfix3"))) === null, "Deezer en panne : le drapeau karaoke-langfix3 ne doit pas être posé (revue plus tard)");
    await ctx.close();
  }
});

test("Fiche chanson : langue modifiable en pilule (téléphone et PC), sans mode développeur", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche ouverte");
  check((await page.locator("#sheet-box [data-ftoggle]").count()) === 0 && (await page.locator("#sheet-box #e-title").count()) === 0, "hors mode développeur : pas de Paramètres avancés");
  const pill = page.locator("#sheet-box .flang-pill");
  check(await pill.isVisible(), "pilule Langue visible sans mode développeur");
  const info = await page.evaluate(() => {
    const el = document.querySelector("#sheet-box .flang-pill"), sel = document.querySelector("#sheet-box #f-lang"), r = el.getBoundingClientRect();
    const p = el.querySelector(".flang-pref"), pr = p.getBoundingClientRect();
    return {
      txt: el.querySelector(".flang-txt b").innerText.trim(), full: el.querySelector(".flang-txt").textContent.replace(/\s+/g, " ").trim(),
      prefW: pr.width, prefH: pr.height, prefPos: getComputedStyle(p).position, h: Math.round(r.height), fs: sel ? getComputedStyle(sel).fontSize : "",
      opts: sel ? [...sel.options].map((o) => o.textContent) : [], globe: !!el.querySelector('use[href="#i-globe"]'),
      chev: !!el.querySelector(".flang-chev use"), eLang: document.querySelectorAll("#sheet-box #e-lang").length,
      border: getComputedStyle(el).borderTopColor, color: getComputedStyle(el).color, pos: getComputedStyle(sel).position, op: getComputedStyle(sel).opacity,
    };
  });
  check(info.txt === "Anglais" && info.full === "Langue : Anglais", "téléphone : seul « Anglais » visible, « Langue : » lu mais caché attendus : " + JSON.stringify(info));
  check(info.prefW <= 1 && info.prefH <= 1 && info.prefPos === "absolute", "préfixe « Langue : » masqué visuellement sur téléphone attendu : " + JSON.stringify(info));
  check(info.h === 48, "hauteur 48 px téléphone attendue : " + info.h);
  check(info.fs === "16px" && info.opts.join("|") === "Deviner|Français|Anglais|Espagnol|Italien|Allemand|Portugais|Autre", "liste Langue 16 px (Deviner + langues) attendue : " + JSON.stringify(info));
  check(info.globe && info.chev && info.eLang === 0 && info.pos === "absolute" && info.op === "0", "icône globe, chevron, select superposé transparent et absence de #e-lang attendus : " + JSON.stringify(info));
  // focus : anneau jaune sur la pilule
  await page.locator("#sheet-box #f-lang").focus();
  const focus = await page.evaluate(() => { const el = document.querySelector("#sheet-box .flang-pill"), cs = getComputedStyle(el); return { within: el.matches(":focus-within"), style: cs.outlineStyle, width: cs.outlineWidth }; });
  check(focus.within && focus.style !== "none" && parseFloat(focus.width) > 0, "anneau de focus visible sur la pilule attendu : " + JSON.stringify(focus));
  await page.selectOption("#sheet-box #f-lang", "it");
  await until(async () => { const s = (await songsOf(page)).s1; return s.lang === "it" && s.langAuto === false; }, 3000, "langue Italien enregistrée");
  check((await pill.locator(".flang-txt b").innerText()).trim() === "Italien", "texte visible « Italien » attendu après choix");
  await until(() => page.evaluate(() => !document.querySelector("#toast").hidden && /Enregistré/.test(document.querySelector("#toast").innerText)), 2000, "toast Enregistré");
  await page.click("#toast [data-toast-act]");
  check((await songsOf(page)).s1.lang === "en" && (await songsOf(page)).s1.langAuto === false, "Annuler doit remettre la langue Anglais d'avant");
  check((await pill.locator(".flang-txt b").innerText()).trim() === "Anglais", "texte visible « Anglais » attendu après Annuler");
  await page.selectOption("#sheet-box #f-lang", "");
  await until(async () => (await songsOf(page)).s1.langAuto === true, 3000, "Deviner remet langAuto:true");
  check((await pill.locator(".flang-txt b").innerText()).trim() === "Non précisée", "texte visible « Non précisée » attendu après Deviner : " + (await pill.locator(".flang-txt b").innerText()));
  // chaque valeur de LANG + Non précisée : texte non coupé à 390×844 et 360×740, préfixe caché, 48 px
  const langCases = [["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["it", "Italien"], ["de", "Allemand"], ["pt", "Portugais"], ["other", "Autre"], ["", "Non précisée"]];
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(vp);
    for (const [v, label] of langCases) {
      await page.selectOption("#sheet-box #f-lang", v);
      await until(async () => { const s = (await songsOf(page)).s1; return v ? (s.lang === v && s.langAuto === false) : s.langAuto === true; }, 3000, "choix " + label);
      const m = await page.evaluate(() => {
        const el = document.querySelector("#sheet-box .flang-pill"), txt = el.querySelector(".flang-txt"), b = txt.querySelector("b"), pref = txt.querySelector(".flang-pref"), r = el.getBoundingClientRect(), tr = txt.getBoundingClientRect(), pr = pref.getBoundingClientRect(), br = b.getBoundingClientRect();
        return { h: Math.round(r.height), label: b.innerText.trim(), cut: txt.scrollWidth > txt.clientWidth + 1 || br.right > tr.right + 1, prefHidden: pr.width <= 1 && pr.height <= 1, inView: r.left >= 0 && r.right <= innerWidth + 1 };
      });
      check(m.label === label && m.h === 48 && !m.cut && m.prefHidden && m.inView, `pilule téléphone ${vp.width}×${vp.height} « ${label} » non coupée, préfixe caché, 48 px attendus : ` + JSON.stringify(m));
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click("#sheet-box [data-close]");
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "fiche fermée");
  // mode développeur : la langue n'est plus dans les Paramètres avancés
  await page.evaluate(() => localStorage.setItem("karaoke-dev", "1"));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song" && !document.querySelector("#sheet").hidden), 3000, "fiche rouverte en mode développeur");
  await page.click("#sheet-box [data-ftoggle]");
  check((await page.locator("#sheet-box #e-title").isVisible()) && (await page.locator("#sheet-box #e-lang").count()) === 0 && (await page.locator("#sheet-box #f-lang").count()) === 1, "Langue retirée des Paramètres avancés, pilule #f-lang présente");
  await ctx.close();
  // PC 1280×800 : même pilule dans le volet, hauteur 40 px
  {
    const { ctx: c2, page: p2 } = await newPhone(base, SEED, null, { viewport: { width: 1280, height: 800 } });
    await tab(p2, "catalogue");
    await p2.click('#list button[data-id="s1"]');
    await until(() => p2.evaluate(() => !document.querySelector("#pane-fiche").hidden && document.querySelector("#pane-fiche #s-title")?.textContent === "Dancing Queen"), 4000, "fiche PC ouverte");
    const pillPc = p2.locator("#pane-fiche .flang-pill");
    check(await pillPc.isVisible(), "pilule Langue visible sur PC sans mode développeur");
    const pcInfo = await p2.evaluate(() => { const el = document.querySelector("#pane-fiche .flang-pill"), r = el.getBoundingClientRect(), p = el.querySelector(".flang-pref"), pr = p.getBoundingClientRect(); return { txt: el.querySelector(".flang-txt").innerText.replace(/\s+/g, " ").trim(), prefW: pr.width, h: Math.round(r.height), eLang: document.querySelectorAll("#pane-fiche #e-lang").length, adv: document.querySelectorAll("#pane-fiche [data-ftoggle]").length }; });
    check(pcInfo.txt === "Langue : Anglais" && pcInfo.prefW > 1 && pcInfo.h === 40 && pcInfo.eLang === 0 && pcInfo.adv === 0, "pilule PC (« Langue : Anglais » visible, 40 px, sans mode développeur) attendue : " + JSON.stringify(pcInfo));
    await p2.selectOption("#pane-fiche #f-lang", "it");
    await until(async () => { const s = (await songsOf(p2)).s1; return s.lang === "it" && s.langAuto === false; }, 3000, "langue Italien enregistrée sur PC");
    check(/^Langue : Italien$/.test((await pillPc.locator(".flang-txt").innerText()).replace(/\s+/g, " ").trim()), "texte « Langue : Italien » attendu sur PC");
    await c2.close();
  }
});

test("Import d'une playlist YouTube du compte Google", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytToken: "jeton-test" });
  let sansJeton = 0, nouvelle = false;
  await ctx.route("https://www.googleapis.com/youtube/v3/**", (route) => {
    const u = new URL(route.request().url());
    if (route.request().headers().authorization !== "Bearer jeton-test") sansJeton++;
    const v = (id, title, ch) => ({ snippet: { title, videoOwnerChannelTitle: ch, resourceId: { videoId: id } } });
    let d = { items: [] };
    if (u.pathname.endsWith("/channels")) d = { items: [{ contentDetails: { relatedPlaylists: { likes: "LLtest" } } }] };
    else if (u.pathname.endsWith("/playlists")) d = { items: [{ id: "PLsoiree", snippet: { title: "Soirée karaoké", thumbnails: { default: { url: "https://i.ytimg.com/vi/x/default.jpg" } } }, contentDetails: { itemCount: 5 } }] };
    else if (u.pathname.endsWith("/playlistItems") && u.searchParams.get("playlistId") === "PLsoiree") {
      d = u.searchParams.get("pageToken") ? { items: [v("cccccccccc3", "Zombie", "The Cranberries - Topic"), v("ddddddddddd", "Deleted video", undefined)].concat(nouvelle ? [v("fffffffffff", "Céline Dion - Pour que tu m'aimes encore (Clip officiel)", "Céline Dion")] : []) }
        : { items: [v("aaaaaaaaaa1", "Someone Like You - Adele | Karaoke Version", "Sing King"), v("bbbbbbbbbb2", "Toto - Africa (Official HD Video)", "TotoVEVO"), v("eeeeeeeeee5", "Bohemian Rhapsody (Official Video Remastered)", "Queen Official")], nextPageToken: "p2" };
    }
    route.fulfill({ contentType: "application/json", body: JSON.stringify(d) });
  });
  await openProfSec(page, "importer");
  await page.click("#imp-yt");
  await page.waitForSelector('#sheet-box[data-kind="ytpl"] [data-ytimp]');
  const rows = await page.locator("#sheet [data-ytimp]").allInnerTexts();
  check(rows.length === 2 && /Vidéos que j'aime/.test(rows[0]) && /Soirée karaoké[\s\S]*5 vidéos/.test(rows[1]), "liste des playlists incorrecte : " + rows.join(" / "));
  await page.click('#sheet [data-ytimp="1"]');
  await until(async () => /ajoutée/.test(await page.locator("#ytp-msg").innerText()), 5000, "message de fin d'import");
  const msg = await page.locator("#ytp-msg").innerText();
  check(/3 chansons ajoutées/.test(msg) && /1 déjà là \(vidéo ajoutée à 1\)/.test(msg) && /1 vidéo ignorée/.test(msg), "message d'import inattendu : " + msg);
  const list = Object.values(await songsOf(page));
  const find = (t, a) => list.find((x) => x.title === t && x.artist === a);
  check(find("Someone Like You", "Adele") && find("Someone Like You", "Adele").link === "https://www.youtube.com/watch?v=aaaaaaaaaa1", "vidéo karaoké mal lue (Someone Like You — Adele)");
  check(find("Africa", "Toto") && find("Africa", "Toto").link.endsWith("bbbbbbbbbb2"), "« Toto - Africa (Official HD Video) » mal lu");
  check(find("Bohemian Rhapsody", "Queen"), "« Bohemian Rhapsody » de la chaîne « Queen Official » mal lu");
  check(find("Zombie", "The Cranberries").link.endsWith("cccccccccc3"), "la vidéo n'a pas été ajoutée à Zombie, déjà dans le catalogue");
  check(list.length === 9, "nombre de chansons inattendu : " + list.length);
  check(sansJeton === 0, "un appel à YouTube a été fait sans le jeton Google");
  // deuxième import : pas de doublon
  await page.click('#sheet [data-ytimp="1"]');
  await until(async () => /aucune nouvelle chanson/i.test(await page.locator("#ytp-msg").innerText()), 5000, "deuxième import sans doublon");
  check(Object.keys(await songsOf(page)).length === 9, "le deuxième import a créé des doublons");
  // la playlist est retenue : « Mettre à jour » n'ajoute que la nouvelle chanson mise sur YouTube
  await page.click("#sheet [data-close]");
  check(/Soirée karaoké/.test(await page.locator("#yt-saved").innerText()), "la playlist importée n'est pas retenue dans Profil");
  nouvelle = true;
  await page.click('#yt-saved [data-ytup="0"]');
  await until(async () => /1 chanson ajoutée/.test(await page.locator("#imp-msg").innerText()), 5000, "mise à jour de la playlist : " + (await page.locator("#imp-msg").innerText()));
  const apres = Object.values(await songsOf(page));
  check(apres.length === 10 && apres.some((x) => x.title === "Pour que tu m'aimes encore" && x.artist === "Céline Dion"), "la nouvelle chanson de la playlist n'a pas été ajoutée");
  await page.reload();
  await openProfSec(page, "importer");
  check(/Soirée karaoké/.test(await page.locator("#yt-saved").innerText()), "la playlist importée est oubliée après réouverture");
  check(/Mettre à jour/.test(await page.locator("#yt-saved").innerText()) && (await page.locator('#yt-saved [data-ytforget][aria-label="Oublier cette playlist"]').count()) === 1, "ligne de playlist importée (Mettre à jour + Oublier) attendue");
  // oublier une playlist passe par la fenêtre Oui / Non : Garder la garde, Oublier la retire
  await page.click('#yt-saved [data-ytforget="0"]');
  await page.waitForSelector(".ask");
  const askForget = await page.evaluate(() => ({ txt: document.querySelector(".ask").innerText, danger: document.querySelectorAll(".ask .btn.danger svg.ic").length, yes: document.querySelector(".ask [data-ask='1']").textContent, no: document.querySelector(".ask [data-ask='0']").textContent }));
  check(/Oublier « Soirée karaoké » \?/.test(askForget.txt) && askForget.danger === 1 && askForget.yes === "Oublier" && askForget.no === "Garder", "fenêtre « Oublier » avec bouton danger et Garder attendue : " + JSON.stringify(askForget));
  await page.click('.ask [data-ask="0"]');
  await page.waitForTimeout(300);
  check(/Soirée karaoké/.test(await page.locator("#yt-saved").innerText()), "« Garder » ne doit pas oublier la playlist");
  await page.click('#yt-saved [data-ytforget="0"]');
  await page.waitForSelector(".ask");
  await page.click('.ask [data-ask="1"]');
  await until(() => page.locator("#yt-saved").isHidden(), 4000, "playlist oubliée");
  check(await page.evaluate(() => document.activeElement && document.activeElement.id === "imp-yt"), "focus sur « Une playlist YouTube » après oubli");
  await page.reload();
  await openProfSec(page, "importer");
  check(await page.locator("#yt-saved").isHidden(), "la playlist oubliée ne doit pas revenir après rechargement");
  await ctx.close();
});

test("Télé : Importer une playlist YouTube — connexion, liste, import, mise à jour, carte", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, { ytToken: "jeton-test" }, { viewport: { width: 960, height: 540 } });
  let nouvelle = false, slow = true, slowImport = true, many = false, empty = false;
  await ctx.route("https://www.googleapis.com/youtube/v3/**", async (route) => {
    const u = new URL(route.request().url());
    const v = (id, title, ch) => ({ snippet: { title, videoOwnerChannelTitle: ch, resourceId: { videoId: id } } });
    let d = { items: [] };
    if (u.pathname.endsWith("/channels")) {
      if (slow) await new Promise((r) => setTimeout(r, 450));
      d = { items: empty ? [] : [{ contentDetails: { relatedPlaylists: { likes: "LLtest" } } }] };
    } else if (u.pathname.endsWith("/playlists")) {
      d = many ? { items: Array.from({ length: 12 }, (_, i) => ({ id: "PLm" + i, snippet: { title: "Playlist " + String(i + 1).padStart(2, "0"), thumbnails: {} }, contentDetails: { itemCount: 10 + i } })) }
        : empty ? { items: [] }
        : { items: [{ id: "PLsoiree", snippet: { title: "Soirée karaoké", thumbnails: { default: { url: "https://i.ytimg.com/vi/x/default.jpg" } } }, contentDetails: { itemCount: 5 } }] };
    } else if (u.pathname.endsWith("/playlistItems")) {
      const id = u.searchParams.get("playlistId");
      if (slowImport) await new Promise((r) => setTimeout(r, 260));
      if (id === "PLsoiree") d = u.searchParams.get("pageToken") ? { items: [v("cccccccccc3", "Zombie", "The Cranberries - Topic"), v("ddddddddddd", "Deleted video", undefined)].concat(nouvelle ? [v("fffffffffff", "Céline Dion - Pour que tu m'aimes encore (Clip officiel)", "Céline Dion")] : []) }
        : { items: [v("aaaaaaaaaa1", "Someone Like You - Adele | Karaoke Version", "Sing King"), v("bbbbbbbbbb2", "Toto - Africa (Official HD Video)", "TotoVEVO"), v("eeeeeeeeee5", "Bohemian Rhapsody (Official Video Remastered)", "Queen Official")], nextPageToken: "p2" };
    }
    route.fulfill({ contentType: "application/json", body: JSON.stringify(d) });
  });
  await page.evaluate(() => localStorage.setItem("karaoke-ytpl", JSON.stringify([{ id: "PLold", name: "Ancienne playlist", at: "2026-12-18" }])));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof:not([hidden])");
  const rowTxt = await page.locator('#tvprof [data-tvprofrow="donnees"]').innerText();
  check(/Importer/.test(rowTxt) && !/sauvegarder/.test(rowTxt), "ligne « Importer » attendue : " + rowTxt);
  check(await page.locator('#tvprof [data-tvprofrow="donnees"] .lcaret').count() === 1, "flèche sur Importer quand l'import est disponible");
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "donnees", "focus sur Importer");
  const card = async () => page.locator("#tvprof .tvs-right").innerText();
  await until(async () => /Une playlist YouTube/.test(await card()) && /Chaque vidéo devient une chanson/.test(await card()) && /Appuie sur OK pour choisir une playlist/.test(await card()) && /Ancienne playlist/.test(await card()) && !/Un fichier/.test(await card()) && !/Télécharger la sauvegarde/.test(await card()) && !/À faire depuis ton téléphone/.test(await card()), 2000, "carte Importer (YouTube, aide, playlists importées, sans fichier ni sauvegarde) : " + await card());
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvprof.tvyt .tvs-body");
  check(await page.evaluate(() => document.querySelector("#sheet").hidden), "écran import télé sans #sheet");
  let s = await page.evaluate(() => ({
    title: document.querySelector("#tvprof .tvprof-title").innerText, left: document.querySelector("#tvprof .tvs-left").innerText, right: document.querySelector("#tvprof .tvs-right").innerText,
    focus: document.activeElement && document.activeElement.dataset.tvytkey, msgRole: document.querySelector("#tvprof .tvyt-msg") && document.querySelector("#tvprof .tvyt-msg").getAttribute("role")
  }));
  check(/Importer une playlist YouTube/.test(s.title) && /Autoriser l'accès à YouTube/.test(s.left), "écran d'import avec « Autoriser l'accès à YouTube » attendu : " + JSON.stringify(s));
  const fitYt = await page.evaluate(() => { const p = document.querySelector("#tvprof"), l = p.querySelector(".tvs-left"), r = p.querySelector(".tvs-right"); return { page: p.classList.contains("tvprof-page"), headOn: !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert, sh: p.scrollHeight, ch: p.clientHeight, lsh: l.scrollHeight, lch: l.clientHeight, rsh: r.scrollHeight, rch: r.clientHeight, docSh: document.documentElement.scrollHeight, ih: innerHeight }; });
  check(fitYt.page && fitYt.headOn && fitYt.sh <= fitYt.ch + 1 && fitYt.lsh <= fitYt.lch + 1 && fitYt.rsh <= fitYt.rch + 1 && fitYt.docSh <= fitYt.ih + 1, "écran Importer YouTube télé tient sans défilement à 960×540, bandeau actif : " + JSON.stringify(fitYt));
  check(!/Connecte-toi avec ton compte Google/.test(s.right) && /Google te demande ton accord pour lire tes playlists\. Cet accord dure environ une heure, ensuite il te sera redemandé\./.test(s.right) && /L'appli lit seulement tes playlists, elle ne change rien sur YouTube/.test(s.right) && s.msgRole === "status" && s.focus === "login", "carte avant connexion sans doublon, aide d'accord d'une heure, mention et focus sur la connexion attendus : " + JSON.stringify(s));
  await page.keyboard.press("Enter");
  await page.waitForTimeout(80);
  for (let i = 0; i < 5; i++) {
    if (await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-tvytback"))) break;
    await page.keyboard.press("ArrowDown");
  }
  check(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-tvytback")), "focus sur Retour pendant la connexion");
  await until(async () => /Soirée karaoké/.test(await page.locator("#tvprof .tvs-left").innerText()), 6000, "playlists YouTube affichées");
  check(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-tvytback")), "le rendu asynchrone des playlists ne vole pas le focus (Retour gardé)");
  slow = false;
  const leftInfo = () => page.evaluate(() => ({ txt: document.querySelector("#tvprof .tvs-left").innerText, keys: [...document.querySelectorAll("#tvprof [data-tvytkey]")].map((b) => b.dataset.tvytkey), focus: document.activeElement && document.activeElement.dataset.tvytkey, right: document.querySelector("#tvprof .tvs-right").innerText, msg: document.querySelector("#tvprof .tvyt-msg").innerText }));
  await page.keyboard.press("ArrowDown");
  let li = await leftInfo();
  check(li.focus === "pl:0" && /Vidéos que j'aime/.test(li.txt) && li.txt.indexOf("Vidéos que j'aime") < li.txt.indexOf("Soirée karaoké") && /Soirée karaoké[\s\S]*5 vidéos/.test(li.txt), "liste des playlists (Vidéos que j'aime d'abord, Soirée karaoké 5 vidéos) et focus pl:0 : " + JSON.stringify(li));
  check(/Vidéos que j'aime/.test(li.right) && /Playlist/.test(li.right) && /Choisis une playlist et appuie sur OK pour ajouter ses chansons\./.test(li.msg), "aperçu à droite de la playlist focus et message : " + JSON.stringify(li));
  await page.keyboard.press("ArrowDown");
  li = await leftInfo();
  check(li.focus === "pl:1" && /Soirée karaoké/.test(li.right) && /5 vidéos/.test(li.right), "aperçu de Soirée karaoké (5 vidéos) au focus pl:1 : " + JSON.stringify(li));
  await page.keyboard.press("Enter");
  await page.waitForTimeout(30);
  await page.keyboard.press("Enter");
  const busyMsg = await page.locator("#tvprof .tvyt-msg").innerText();
  check(/Un import est déjà en cours…/.test(busyMsg), "message d'import déjà en cours attendu : " + busyMsg);
  slowImport = false;
  await until(async () => /Playlist « Soirée karaoké » : 3 chansons ajoutées/.test(await page.locator("#tvprof .tvyt-msg").innerText()), 6000, "message de fin d'import");
  li = await leftInfo();
  check(/3 chansons ajoutées/.test(li.msg) && /1 déjà là/.test(li.msg) && /1 vidéo ignorée/.test(li.msg) && /Les pochettes et les années arrivent petit à petit/.test(li.msg), "message d'import télé attendu : " + li.msg);
  const fitR = await page.evaluate(() => { const r = document.querySelector("#tvprof .tvs-right"), c = r.querySelector(".tvyt-credit").getBoundingClientRect(), rr = r.getBoundingClientRect(); return { sh: r.scrollHeight, ch: r.clientHeight, cb: c.bottom, rb: rr.bottom }; });
  check(fitR.sh <= fitR.ch + 1 && fitR.cb <= fitR.rb + 1, "aperçu, message et mention tiennent à droite à 960×540 : " + JSON.stringify(fitR));
  check(/Importée/.test(li.txt) && li.keys.includes("up:PLsoiree") && li.keys.includes("up:PLold") && li.keys.includes("up:all") && li.focus === "pl:1", "playlist marquée Importée, mises à jour et focus conservé : " + JSON.stringify(li));
  let list = Object.values(await songsOf(page));
  const find = (t, a) => list.find((x) => x.title === t && x.artist === a);
  check(find("Someone Like You", "Adele") && find("Someone Like You", "Adele").link === "https://www.youtube.com/watch?v=aaaaaaaaaa1", "vidéo karaoké mal lue (Someone Like You — Adele)");
  check(find("Africa", "Toto") && find("Africa", "Toto").link.endsWith("bbbbbbbbbb2") && find("Bohemian Rhapsody", "Queen"), "titres Africa / Bohemian Rhapsody mal lus");
  check(find("Zombie", "The Cranberries") && find("Zombie", "The Cranberries").link.endsWith("cccccccccc3") && list.length === 9, "Zombie complétée et 9 chansons attendues : " + list.length);
  check(/Playlists importées/.test(li.txt) && /Tout mettre à jour/.test(li.txt), "section des playlists importées avec « Tout mettre à jour » attendue");
  // mise à jour d'une playlist importée : seule la nouvelle chanson est ajoutée
  await page.keyboard.press("ArrowDown");
  li = await leftInfo();
  check(li.focus === "up:PLsoiree" && /Ancienne playlist/.test(li.right) === false && /Soirée karaoké/.test(li.right), "focus sur « Mettre à jour » de Soirée karaoké : " + JSON.stringify(li.focus));
  nouvelle = true;
  await page.keyboard.press("Enter");
  await until(async () => /1 chanson ajoutée/.test(await page.locator("#tvprof .tvyt-msg").innerText()), 6000, "mise à jour de la playlist");
  li = await leftInfo();
  check(/« Soirée karaoké » : 1 chanson ajoutée/.test(li.msg) && /Les pochettes et les années arrivent/.test(li.msg), "message de mise à jour attendu : " + li.msg);
  list = Object.values(await songsOf(page));
  check(list.length === 10 && list.some((x) => x.title === "Pour que tu m'aimes encore" && x.artist === "Céline Dion"), "nouvelle chanson de la playlist absente");
  check(li.focus === "up:PLsoiree", "le rendu asynchrone de mise à jour garde le focus : " + li.focus);
  // mise à jour de la 2e playlist importée : elle passe en tête mais le focus reste sur elle (repérée par son id)
  await page.keyboard.press("ArrowDown");
  li = await leftInfo();
  check(li.focus === "up:PLold" && /Ancienne playlist/.test(li.right), "focus sur « Mettre à jour » d'Ancienne playlist : " + JSON.stringify(li.focus));
  await page.keyboard.press("Enter");
  await until(async () => /« Ancienne playlist » : aucune chanson lisible/.test(await page.locator("#tvprof .tvyt-msg").innerText()), 6000, "mise à jour d'Ancienne playlist");
  li = await leftInfo();
  const upOrder = li.keys.filter((k) => k.startsWith("up:") && k !== "up:all");
  check(upOrder[0] === "up:PLold" && upOrder[1] === "up:PLsoiree" && li.focus === "up:PLold" && /Ancienne playlist/.test(li.right) && /Playlist importée/.test(li.right), "focus resté sur Ancienne playlist malgré son déplacement en tête : " + JSON.stringify({ upOrder, focus: li.focus, right: li.right }));
  // tout mettre à jour (2 playlists importées)
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  li = await leftInfo();
  check(li.focus === "up:all", "focus sur « Tout mettre à jour » : " + li.focus);
  nouvelle = false;
  await page.keyboard.press("Enter");
  await until(async () => /« Soirée karaoké » : aucune nouvelle chanson/.test(await page.locator("#tvprof .tvyt-msg").innerText()), 6000, "tout mettre à jour");
  li = await leftInfo();
  check(/Soirée karaoké/.test(li.msg) && /Ancienne playlist/.test(li.msg) && li.focus === "up:all", "message de « Tout mettre à jour » et focus : " + JSON.stringify(li));
  // Retour : liste du profil, focus sur Importer, carte avec playlists importées
  await page.keyboard.press("Escape");
  await page.waitForSelector('#tvprof [data-tvprofrow="donnees"]');
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "donnees"), "Retour revient sur Importer");
  await until(async () => /Soirée karaoké/.test(await card()) && /Ancienne playlist/.test(await card()) && !/Un fichier/.test(await card()) && !/Télécharger la sauvegarde/.test(await card()), 2000, "carte Importer avec playlists importées : " + await card());
  check(await page.evaluate(() => document.querySelector("#sheet").hidden), "aucune #sheet après Retour");
  // carte : 4 playlists importées max + « + N autres »
  await page.evaluate(() => localStorage.setItem("karaoke-ytpl", JSON.stringify([1, 2, 3, 4, 5, 6].map((i) => ({ id: "PL" + i, name: "Liste " + i, at: "2026-12-1" + i })))));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof [data-tvprofrow]");
  await page.keyboard.press("ArrowDown");
  await until(async () => /Liste 1/.test(await card()) && /Liste 4/.test(await card()) && /\+ 2 autres/.test(await card()) && !/Liste 5/.test(await card()), 2000, "carte avec 4 playlists max et « + 2 autres » : " + await card());
  // liste de 12 playlists (+ Vidéos que j'aime) : le défilement suit le focus jusqu'en bas
  many = true;
  await page.evaluate(() => localStorage.setItem("karaoke-ytpl", "[]"));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof [data-tvprofrow]");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvprof.tvyt .tvs-body");
  await page.keyboard.press("Enter");
  await page.waitForSelector('#tvprof [data-tvytkey="pl:12"]', { timeout: 6000 });
  const visInfo = () => page.evaluate(() => {
    const a = document.activeElement, l = a && a.closest(".tvyt-list"); if (!l) return { key: a && a.dataset.tvytkey, visible: false };
    const r = a.getBoundingClientRect(), lr = l.getBoundingClientRect();
    return { key: a.dataset.tvytkey, visible: r.top >= lr.top - 1 && r.bottom <= lr.bottom + 1, scrollTop: l.scrollTop };
  });
  let vis = await visInfo();
  check(vis.key === "pl:0" && vis.visible, "première playlist visible au départ : " + JSON.stringify(vis));
  let allVis = true, lastVis = vis;
  for (let i = 1; i <= 12; i++) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(20);
    lastVis = await visInfo();
    if (lastVis.key !== "pl:" + i || !lastVis.visible) allVis = false;
  }
  check(allVis && lastVis.key === "pl:12" && lastVis.scrollTop > 0, "la ligne focus reste visible en descendant jusqu'à la dernière playlist (12 playlists) : " + JSON.stringify(lastVis));
  // aucune playlist sur le compte : le bouton « Autoriser l'accès à YouTube » reste pour réessayer, avec le focus
  many = false; empty = true;
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof [data-tvprofrow]");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvprof.tvyt .tvs-body");
  await page.keyboard.press("Enter");
  await until(async () => /Aucune playlist trouvée sur ce compte YouTube/.test(await page.locator("#tvprof .tvyt-msg").innerText()), 4000, "message aucune playlist");
  const emptyInfo = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.dataset.tvytkey, keys: [...document.querySelectorAll("#tvprof [data-tvytkey]")].map((b) => b.dataset.tvytkey), login: !!document.querySelector('#tvprof [data-tvytkey="login"]'), msg: document.querySelector("#tvprof .tvyt-msg").innerText }));
  check(emptyInfo.login && emptyInfo.focus === "login" && emptyInfo.keys.includes("login") && /Aucune playlist trouvée sur ce compte YouTube/.test(emptyInfo.msg), "bouton Autoriser l'accès à YouTube gardé et focus dessus quand aucune playlist : " + JSON.stringify(emptyInfo));
  await ctx.close();
  // carte « Pas disponible » quand l'import est impossible (#imp-yt caché)
  const U = await newPhone(base + "?tv=1", SEED, { config: {} }, { viewport: { width: 960, height: 540 } });
  await tab(U.page, "reglages");
  await U.page.waitForSelector("#tvprof [data-tvprofrow]");
  await U.page.keyboard.press("ArrowDown");
  check(await U.page.evaluate(() => { const b = document.querySelector("#imp-yt"); return !!(b && b.hidden); }), "#imp-yt masqué quand les comptes sont indisponibles");
  const uc = await U.page.locator("#tvprof .tvs-right").innerText();
  check(/Pas disponible sur cet appareil/.test(uc) && !/Appuie sur OK pour choisir une playlist/.test(uc), "carte « Pas disponible sur cet appareil » attendue : " + uc);
  check(await U.page.locator('#tvprof [data-tvprofrow="donnees"] .lcaret').count() === 0, "pas de flèche sur Importer quand l'import est indisponible");
  const before = Object.keys(await songsOf(U.page)).length;
  await U.page.keyboard.press("Enter");
  await U.page.waitForTimeout(250);
  check(!(await U.page.locator("#tvprof").evaluate((e) => e.classList.contains("tvyt"))) && await U.page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "donnees") && Object.keys(await songsOf(U.page)).length === before, "OK sur Importer indisponible ne fait rien et garde le focus");
  await U.ctx.close();
});

test("Sauvegarde puis restauration : rien ne change", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await openProfSec(page, "sauvegarde");
  const save = async () => {
    await openProfSec(page, "sauvegarde");
    const [d] = await Promise.all([page.waitForEvent("download"), page.click("#dl")]);
    return JSON.parse(fs.readFileSync(await d.path(), "utf8"));
  };
  const a = await save();
  check(a.app === "ce-soir-je-chante" && a.songs.length === 6, "le fichier de sauvegarde n'a pas le bon format");
  await page.evaluate(() => localStorage.setItem("karaoke-songs", "{}"));
  await page.reload();
  await openProfSec(page, "importer");
  await page.setInputFiles("#imp-file", { name: "sauvegarde.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(a)) });
  await page.waitForSelector(".ask");
  await page.click('.ask [data-ask="1"]');
  await until(async () => Object.keys(await songsOf(page)).length === 6, 5000, "restauration des 6 chansons");
  const b = await save();
  // même contenu, sans tenir compte de l'ordre des champs dans chaque chanson
  const same = (x) => JSON.stringify(x.map((o) => Object.fromEntries(Object.entries(o).sort())));
  check(same(a.songs) === same(b.songs), "la sauvegarde restaurée est différente de l'originale");
  await ctx.close();
});

test("Avatars animaux : 15 animaux, anciens identifiants remplacés, ids SVG uniques", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  const info = await page.evaluate(() => {
    const K = window.KARA_AVATARS;
    return {
      n: Object.keys(K.list).length,
      names: Object.values(K.list).map((x) => x.name),
      resolve: [K.resolve("disco"), K.resolve("micro"), K.resolve("renard"), K.resolve("inconnu")],
      svgAll: Object.keys(K.list).every((id) => K.svg(id, "", 1).includes("av-" + id + "-1")),
      legacy: K.svg("disco", "vert", "ctrl").includes("kara-chouette-") && !K.svg("disco", "vert", "ctrl").includes("kara-disco-"),
    };
  });
  check(info.n === 15 && info.names.includes("Chouette disco") && info.names.includes("Flamant rose") && info.names.includes("Koala"), "15 animaux attendus : " + info.names.join(", "));
  check(info.resolve.join(",") === "chouette,renard,renard,", "anciens id « disco » → chouette et « micro » → renard attendus : " + info.resolve.join(", "));
  check(info.svgAll && info.legacy, "chaque animal doit produire son SVG, et « disco » le dessin de la chouette");
  // profil en cache et invité enregistrés avec l'ancien id « disco » : affichés en chouette, sans erreur
  await page.evaluate(() => {
    localStorage.setItem("karaoke-profile", JSON.stringify({ pseudo: "Alex", avatar: "disco", fond: "vert", photo: "" }));
    localStorage.setItem("karaoke-party", JSON.stringify({
      people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "disco", fond: "violet" }],
      round: [], done: [], cur: null, seen: [], source: "cats", pls: [], started: Date.now(),
    }));
  });
  await page.reload();
  await page.waitForSelector("#screen");
  await page.waitForTimeout(300);
  const avs = await page.evaluate(() => [...document.querySelectorAll("#set-sum .avstack .av svg")].map((s) => s.innerHTML));
  check(avs.length === 2 && avs.every((h) => h.includes("kara-chouette-") && !h.includes("kara-disco-")), "profil et invité « disco » devraient s'afficher en chouette (" + avs.length + " avatar(s))");
  const st = await partyOf(page);
  check(st && st.people.find((p) => p.id === "g1").avatar === "chouette", "l'avatar de l'invité devrait être enregistré sous le nouvel id");
  const dup = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    return [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
  });
  check(dup.length === 0, "identifiants SVG en double sur la page : " + dup.join(", "));
  await ctx.close();
});

test("Soirée : participants, chacun son tour, pas de répétition, ambiance, historique", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux (ni défi ni rebondissement) pour ce test
  check(await page.locator("#spot").isVisible(), "« Tirer au sort » visible");
  const spot = await page.locator("#spot").boundingBox();
  check(spot && spot.y + spot.height <= 844 - 70, "« Tirer au sort » devrait être visible sans faire défiler");
  check((await page.locator("#set-sum .avstack .av").count()) === 1 && (await page.locator("#set-sum .pip").count()) === 2, "résumé : 1 avatar, 2 pastilles (source et ambiance)");
  await openSettings(page);
  check((await page.locator("#sheet-box .sheet-title").innerText()) === "Réglages du tirage", "titre « Réglages du tirage »");
  check(!/Mode de soirée/.test(await page.locator("#sheet-box").innerText()), "« Mode de soirée » ne doit pas apparaître sans moteur de jeu");
  await page.click('#sheet-box [data-psheet="people"]');
  await page.waitForSelector('#sheet-box[data-kind="party-people"]');
  for (const n of ["Léa", "Tom"]) { await page.fill("#p-guest", n); await page.click("[data-pguest]"); }
  check((await page.locator("#sheet-box .person").count()) === 3, "il devrait y avoir 3 participants (moi + 2 invités)");
  const kinds = await page.locator("#sheet-box .person .pkind").allInnerTexts();
  check(kinds[0] === "Toi" && kinds.filter((x) => x === "Invité").length === 2, "types des participants incorrects : " + kinds.join(", "));
  check((await page.locator("#sheet-box .person [data-prm]").count()) === 2, "✕ seulement sur les invités (pas sur « Toi »)");
  await page.fill("#p-guest", "Zoé"); await page.click("[data-pguest]");
  check((await page.locator("#sheet-box .person").count()) === 4, "l'invité ajouté n'apparaît pas");
  await page.locator("#sheet-box .person").last().locator("[data-prm]").click();
  check((await page.locator("#sheet-box .person").count()) === 3, "l'invité retiré reste dans la liste");
  await page.click("#sheet-box .sheet-foot [data-close]");
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  check((await page.locator("#sheet-box .who .av").count()) === 3, "3 avatars attendus dans « Qui chante ? »");
  await page.click('#sheet-box [data-fmood="doux"]');
  check((await page.locator('#sheet-box [data-fmood="doux"]').getAttribute("aria-pressed")) === "true", "l'ambiance choisie devrait être sélectionnée");
  await page.click('#sheet-box [data-fmood="doux"]');
  check((await page.locator('#sheet-box [data-fmood="roue"]').getAttribute("aria-pressed")) === "true", "toucher à nouveau l'ambiance choisie devrait revenir à « Au hasard »");
  await closeSettings(page);
  check((await page.locator("#set-sum .avstack .av").count()) === 3, "3 avatars attendus dans le résumé de l'accueil");
  const party = () => page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")));
  const sungBefore = Object.values(await songsOf(page)).reduce((n, s) => n + (s.sung || 0), 0);
  const singers = [];
  for (let i = 0; i < 4; i++) {
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    check((await page.locator("#screen [data-pjokers]").count()) === 1 && /Jokers\s*1/.test(await page.locator("#screen [data-pjokers]").innerText()), "« Jokers » (1) attendu avec le moteur de jeu à plusieurs");
    check((await page.locator("#screen [data-pskip]").count()) === 1, "« Passer son tour » absent à plusieurs");
    check(await page.locator("#screen .tagpill.has-av .av").count() === 1, "pastille du chanteur avec avatar absente");
    const st = await party();
    singers.push(st.cur.p);
    await singViaPlayer(page);
  }
  check(new Set(singers.slice(0, 3)).size === 3, "chacun devrait chanter une fois par tour : " + singers.join(", "));
  check(singers[3] !== singers[2], "la même personne ne devrait pas chanter deux fois de suite");
  const st = await party();
  check(new Set(st.done.map((d) => d.key)).size === 4, "une chanson est sortie deux fois dans la soirée");
  const mine = st.done.filter((d) => d.p === "me").length;
  const sungAfter = Object.values(await songsOf(page)).reduce((n, s) => n + (s.sung || 0), 0);
  check(sungAfter - sungBefore === mine, "« J'ai chanté » devrait compter mes chansons dans mon catalogue");
  // filtre d'ambiance : seulement des chansons 💔 Émotion, puis plus rien quand elles sont toutes chantées
  await setMood(page, "doux");
  let noneSeen = false;
  for (let i = 0; i < 4; i++) {
    await page.click("#spot");
    const q = await party();
    if (q.cur.none) { noneSeen = true; break; }
    check(["Hallelujah", "Ne me quitte pas"].includes(q.cur.title), "le filtre d'ambiance n'est pas respecté : " + q.cur.title);
    await singViaPlayer(page);
  }
  check(noneSeen, "quand toutes les chansons Émotion sont chantées, l'appli devrait le dire");
  check(/Plus aucune chanson/.test(await page.locator("#screen").innerText()), "message « Plus aucune chanson » absent");
  await page.click("#screen [data-pskip]");
  // la soirée (participants et chansons chantées) survit à une réouverture
  await page.reload();
  await page.waitForSelector("#screen");
  check((await party()).done.length >= 4, "la soirée devrait être gardée après réouverture");
  check((await page.locator("#set-sum .avstack .av").count()) === 3, "les 3 participants devraient être gardés après réouverture");
  await openSettings(page);
  check((await page.locator("#sheet-box .who .av").count()) === 3, "les 3 avatars devraient être dans les réglages après réouverture");
  await closeSettings(page);
  await ctx.close();
});

test("Playlists Deezer : fenêtre Playlists, ambiance, ajout, recherche, retour aux réglages", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.evaluate(() => localStorage.setItem("karaoke-moods2", JSON.stringify({ "halo|beyonce": "doux", "take on me|a-ha": "festif" })));
  await page.reload();
  await page.waitForSelector("#screen");
  await openSettings(page);
  await page.click('#sheet-box [data-pplay]');
  await page.waitForSelector('#sheet-box[data-kind="party-songs"]');
  check((await page.locator("#sheet-box .sheet-title").innerText()) === "Playlists", "titre « Playlists »");
  check((await page.locator("#sheet-box #dz-q").getAttribute("placeholder")) === "Chercher une playlist Deezer", "placeholdrice de recherche");
  await page.click('#sheet-box [data-pdz="7280809544"]');
  check((await page.locator('#sheet-box [data-pdz="7280809544"]').getAttribute("aria-pressed")) === "true" && !(await page.locator("#sheet").isHidden()), "la playlist devrait être cochée, la fenêtre reste ouverte");
  check((await page.locator("#sheet-box [data-pdz] .plstate.on").count()) === 1, "coche ronde pleine attendue sur la playlist choisie");
  await until(async () => (await page.evaluate(() => (JSON.parse(localStorage.getItem("karaoke-deezer") || "{}")["7280809544"] || {}).items?.length)) === 2, 8000, "playlist Deezer chargée (2 titres, doublon retiré)");
  check(/Choisir 1 playlist/.test(await page.locator("#sheet-box .sheet-foot").innerText()), "pied « Choisir 1 playlist » attendu");
  check(/fournies par Deezer/.test(await page.locator("#sheet-box .credit").innerText()), "crédit Deezer absent");
  await page.click("#sheet-box .sheet-foot [data-close]");
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  check((await page.locator('#sheet-box [data-pplay]').getAttribute("aria-pressed")) === "true", "le segment « Playlists » devrait être sélectionné au retour");
  await page.click('#sheet-box [data-fmood="doux"]');
  await closeSettings(page);
  check(/#i-playlist/.test(await page.locator("#set-sum").innerHTML()), "pastille Playlists attendue dans le résumé");
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const cur = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
  check(cur.title === "Halo" && cur.mood === "doux" && /^Deezer · /.test(cur.pl), "la playlist douce devrait donner « Halo » (Deezer) : " + JSON.stringify(cur));
  const avant = Object.keys(await songsOf(page)).length;
  await page.click("#screen [data-padd]");
  check(Object.keys(await songsOf(page)).length === avant + 1, "« Ajouter à mes chansons » n'a pas ajouté la chanson");
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song"), 5000, "la fiche s'ouvre pour choisir la difficulté");
  await page.click("#sheet-box [data-close]");
  await goHome(page);
  // deuxième playlist trouvée par la recherche
  await openSettings(page);
  await page.click('#sheet-box [data-pplay]');
  await page.waitForSelector('#sheet-box[data-kind="party-songs"]');
  await page.fill("#dz-q", "disney");
  await page.press("#dz-q", "Enter");
  await until(async () => (await page.locator("#sheet-box [data-pdzf]").count()) === 1, 8000, "résultat de recherche Deezer (playlists trop courtes écartées)");
  await page.click("#sheet-box [data-pdzf]");
  await until(async () => ((await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-deezer") || "{}")["555"])) || {}).items?.length === 2, 10000, "playlist Disney chargée (2e essai après quota)");
  check(/Choisir 2 playlists/.test(await page.locator("#sheet-box .sheet-foot").innerText()), "pied « Choisir 2 playlists » attendu");
  const pls = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).pls);
  check(pls.length === 2 && pls.includes("555"), "les deux playlists devraient être retenues : " + pls.join(", "));
  await page.click("#sheet-box .sheet-foot [data-close]");
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  await page.click('#sheet-box [data-fmood="doux"]'); // revient à Au hasard
  await page.click('#sheet-box [data-pcat]');
  check((await page.locator('#sheet-box [data-pcat]').getAttribute("aria-pressed")) === "true", "le segment « Mes chansons » devrait être sélectionné");
  await closeSettings(page);
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const cur2 = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
  check(cur2.pl === "" && Object.values(SEED).map((s) => s.title).concat(["Halo"]).includes(cur2.title), "avec « Mes chansons », le tirage devrait venir du catalogue : " + JSON.stringify(cur2));
  await ctx.close();
});

test("Jokers et classement : cachés seul, affichés avec party.game", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.evaluate(() => {
    const p = { people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }], round: [], done: [], cur: null, seen: [], game: { mode: "show", scores: { me: 20, g1: 35 }, jokers: { me: ["autre", "choix"], g1: ["autre"] }, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0 } };
    localStorage.setItem("karaoke-party", JSON.stringify(p));
  });
  await page.reload();
  await page.waitForSelector("#screen");
  check((await page.locator("#rank-wrap .rank").count()) === 1, "mini-classement absent avec party.game.scores");
  // sur téléphone, le nombre de jokers du mini-classement est caché exprès (#76) : on lit le contenu complet dans la page
  const rows = await page.locator("#rank-wrap .rk-row").evaluateAll((els) => els.map((e) => e.textContent || ""));
  const jk = page.locator("#rank-wrap .rk-row").nth(1).locator(".rk-jk");
  const jkTxt = ((await jk.count()) === 1 ? (await jk.textContent()) : "").trim();
  check(rows.length === 2 && /Léa/.test(rows[0]) && /35/.test(rows[0]) && /Toi/.test(rows[1]) && /20/.test(rows[1]) && /2 jokers/.test(rows[1]) && (await jk.count()) === 1 && jkTxt === "2 jokers" && (await jk.locator("svg.ic").count()) === 1, "classement incorrect : " + rows.join(" | ") + " / jokers : " + jkTxt);
  const rkJk = await page.locator("#rank-wrap .rk-row .rk-jk").evaluateAll((els) => els.map((e) => getComputedStyle(e).display));
  check(rkJk.length >= 1 && rkJk.every((d) => d === "none"), "sur téléphone, les jokers du mini-classement doivent être masqués : " + JSON.stringify(rkJk));
  check((await page.locator("#rank-wrap .rk-row.first .rk-crown").count()) === 1, "couronne du 1er absente");
  const rank = await page.locator("#rank-wrap").boundingBox();
  check(rank && rank.width > 100, "zone classement vide");
  await openSettings(page);
  check(/Mode de soirée/.test(await page.locator("#sheet-box").innerText()), "« Mode de soirée » devrait apparaître avec le moteur");
  check((await page.locator("#sheet-box [data-pmode]").count()) === 3, "3 modes de soirée attendus");
  check((await page.locator('#sheet-box [data-pmode="show"]').getAttribute("aria-pressed")) === "true", "mode Show sélectionné");
  check((await page.locator("#sheet-box [data-pmode] svg").count()) === 3, "chaque carte de mode de soirée devrait contenir une icône svg");
  check((await page.locator('#sheet-box [data-pmode][aria-pressed="true"]').count()) === 1, "un seul mode de soirée sélectionné à la fois");
  await page.click('#sheet-box [data-pmode="delire"]');
  check((await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).game.mode)) === "delire", "le mode choisi n'est pas enregistré");
  check((await page.locator("#sheet-box [data-fmood]").count()) === 4, "4 ambiances");
  await closeSettings(page);
  check((await page.locator("#set-sum .pipmode").innerText()) === "Délire", "nom du mode attendu dans le résumé");
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; });
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  check((await page.locator("#screen [data-pjokers]").count()) === 1, "bouton « Jokers » absent avec le moteur");
  check(/Jokers\s*\d+/.test(await page.locator("#screen [data-pjokers]").innerText()), "compte de jokers absent : " + (await page.locator("#screen [data-pjokers]").innerText()));
  check((await page.locator("#rank-wrap .rank").count()) === 0, "le classement ne devrait pas rester sur le résultat");
  // seul : le jeu est ignoré (gardé pour la soirée, mais aucun classement)
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.cur = null; p.people = [p.people[0]]; p.round = []; p.seen = []; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen");
  check((await page.locator("#rank-wrap .rank").count()) === 0 && (await page.locator("#rank-wrap").isHidden()), "classement visible quand on est seul");
  check((await page.evaluate(() => !!JSON.parse(localStorage.getItem("karaoke-party") || "{}").game)), "parti seul, party.game doit être gardé pour la soirée");
  await ctx.close();
});

test("Jeu : points (chanter, découverte), carte avant la vidéo, carte « Défi réussi ? » à la fermeture du lecteur, joker gagné", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  let p = await partyOf(page);
  const gId = p.people.find((x) => x.kind === "guest").id;
  check(p.game && p.game.mode === "show" && p.game.scores.me === 0 && p.game.scores[gId] === 0, "party.game Show attendu avec 2 personnes : " + JSON.stringify(p.game));
  check(JSON.stringify(p.game.jokers.me) === '["autre"]' && JSON.stringify(p.game.jokers[gId]) === '["autre"]', "1 joker « autre » au départ pour chacun");
  check(JSON.stringify(p.game.seenDefis) === '{"scene":[],"delire":[]}' && p.game.last === "" && p.game.defis.length === 0 && p.game.nb === 0, "état initial du jeu incorrect : " + JSON.stringify(p.game));
  // tirage forcé : moi, ambiance festif, 1re chanson (Dancing Queen, jamais chantée), défi Show (1/4) : x=0,3 dans [1/5 ; 1/5+1/4[
  await setRand(page, [0, 0, 0, 0.3, 0.5]);
  const cur = await drawResult(page);
  check(cur.p === "me" && cur.title === "Dancing Queen" && cur.defi === DEFIS_SCENE[8], "défi Show attendu sur Dancing Queen : " + JSON.stringify(cur));
  check(!cur.rebond, "pas de rebondissement sur une chanson à défi");
  check((await partyOf(page)).game.seenDefis.scene.length === 0, "le défi ne doit pas encore être consommé avant le démarrage de la vidéo");
  check((await page.locator("#screen [data-pjokers]").count()) === 1 && /Jokers\s*1/.test(await page.locator("#screen [data-pjokers]").innerText()), "bouton Jokers (1) attendu sur le résultat");
  // « Lancer la vidéo » ouvre d'abord la carte défi (#33 : pastille Défi Scène, texte en grand, +20 points et un joker, « C'est parti »)
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard");
  check((await page.locator(".gcard .defi-kind").innerText()) === "Défi Scène" && (await page.locator(".gcard .defi-text").innerText()) === cur.defi, "carte défi avec pastille « Défi Scène » et texte du défi attendue : " + (await page.locator(".gcard").innerText()));
  check(/\+20 points et un joker/.test(await page.locator(".gcard .defi-reward").innerText()), "pastille « +20 points et un joker » attendue");
  check((await page.locator(".gcard [data-gv]").count()) === 1 && /C'est parti/.test(await page.locator('.gcard [data-gv="ok"]').innerText()), "seul « C'est parti » attendu sans Bouclier : " + JSON.stringify(await page.locator(".gcard [data-gv]").allInnerTexts()));
  check(await page.locator("#player").isHidden(), "la vidéo ne doit pas encore démarrer avant « C'est parti »");
  await page.click('.gcard [data-gv="ok"]');
  await page.waitForSelector("#player:not([hidden])");
  const defPill = await page.evaluate(() => { const e = document.querySelector("#pl-frame .pvdefi"); return { hidden: e.hidden, lab: e.querySelector(".pvdefi-lab").textContent, txt: e.querySelector(".pvdefi-t").textContent }; });
  check(!defPill.hidden && defPill.lab === "★ Défi" && defPill.txt === cur.defi, "rappel du défi (étiquette « ★ Défi » puis texte) attendu dans le lecteur : " + JSON.stringify(defPill));
  await playerReady(page);
  p = await partyOf(page);
  check(p.cur.committed === true && p.game.last === "defi" && p.game.seenDefis.scene.length === 1 && p.game.nb === 1, "défi et last validés au démarrage réel de la vidéo : " + JSON.stringify(p.game));
  // en dessous des deux tiers : rien n'est compté, pas de points, pas de joker en plus
  await ytSet(page, { t: 100, st: 1 });
  await page.waitForTimeout(500);
  p = await partyOf(page);
  check(p.cur && p.game.scores.me === 0 && p.game.scores[gId] === 0 && p.game.jokers.me.length === 1, "avant les deux tiers, le défi ne doit pas être réussi ni rapporter de points : " + JSON.stringify(p.game));
  // aux deux tiers : chanté (10) + découverte (10) = 20 tout de suite ; le défi (+20 et un joker) attend la réponse des participants
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers avec défi");
  p = await partyOf(page);
  check(p.game.scores.me === 20 && p.game.scores[gId] === 0, "points attendus sans le défi : moi 20, Léa 0 : " + JSON.stringify(p.game.scores));
  check(p.game.jokers.me.length === 1, "pas de joker gagné avant la réponse au défi : " + JSON.stringify(p.game.jokers));
  check(p.game.seenDefis.scene.length === 1 && p.game.defis.length === 1 && p.done.length === 1, "défi noté et chanson chantée attendus");
  // pendant la vidéo : aucun écran de points (il attend la fermeture du lecteur)
  check((await page.locator("#ggain").count()) === 0, "l'écran « Points gagnés » ne doit pas s'afficher pendant la vidéo");
  await closePlayerByEscape(page);
  // carte « Défi réussi ? » d'abord : pastille Défi Scène, texte du défi, « Réussi » (principal) et « Raté »
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  const resTxt = await page.locator(".gcard.defi-result").innerText();
  check((await page.locator(".gcard.defi-result .defi-kind").innerText()) === "Défi Scène" && (await page.locator(".gcard.defi-result .defi-text").innerText()) === cur.defi && (await page.locator(".gcard.defi-result .win-h").innerText()) === "Défi réussi ?", "carte « Défi réussi ? » avec pastille et texte du défi attendue : " + resTxt.replace(/\n/g, " / "));
  const resBtns = await page.locator(".gcard.defi-result [data-gv]").evaluateAll((els) => els.map((e) => ({ gv: e.dataset.gv, txt: e.innerText.trim(), main: e.classList.contains("main") })));
  check(resBtns.length === 2 && resBtns[0].gv === "ok" && /Réussi/.test(resBtns[0].txt) && resBtns[0].main && resBtns[1].gv === "ko" && /Raté/.test(resBtns[1].txt) && !resBtns[1].main, "boutons « Réussi » (principal) et « Raté » (secondaire) attendus : " + JSON.stringify(resBtns));
  check((await page.locator("#ggain").count()) === 0, "l'écran des points ne doit venir qu'après la réponse au défi");
  await page.click('.gcard.defi-result [data-gv="ok"]');
  // écran « Points gagnés » (#33) : +40, lignes de détail, pastille du joker gagné (un joker est toujours gagné, type aléatoire)
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  check((await page.locator("#ggain .pts-big").innerText()) === "+40", "écran « +40 » attendu : " + (await page.locator("#ggain .pts-big").innerText()));
  const gainTxt = await page.locator("#ggain").innerText();
  check(/Léa|Toi/.test(gainTxt) && /Chantée\s*\+10/.test(gainTxt.replace(/\n/g, " ")) && /Défi réussi\s*\+20/.test(gainTxt.replace(/\n/g, " ")) && /Découverte\s*\+10/.test(gainTxt.replace(/\n/g, " ")), "lignes de détail Chantée +10 / Défi réussi +20 / Découverte +10 attendues : " + gainTxt.replace(/\n/g, " / "));
  check(/Nouveau joker : /.test(gainTxt) && (await page.locator("#ggain .confetti").count()) > 0, "pastille « Nouveau joker » et confettis statiques attendus : " + gainTxt);
  await page.click("#ggain");
  await page.waitForSelector("#spot");
  check((await page.locator("#ggain").count()) === 0, "l'écran « Points gagnés » doit se fermer à un appui");
  p = await partyOf(page);
  check(p.game.scores.me === 40 && p.game.jokers.me.length === 2 && JOKERS_ALL.includes(p.game.jokers.me[1]), "« Réussi » : +20 et un joker attendus : " + JSON.stringify(p.game));
  check((await page.locator("#rank-wrap .rank").count()) === 1, "mini-classement sur l'accueil attendu dès qu'il y a des points");
  const rank = await page.locator("#rank-wrap .rk-row").allInnerTexts();
  check(/Toi/.test(rank[0]) && /40/.test(rank[0]), "classement attendu : Toi 40 : " + rank.join(" | "));
  await ctx.close();
});

test("Jeu : défis sans doublon, liste Scène en Show et Délire en Délire, liste qui repart", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  const setState = async (fn) => { await page.evaluate(fn); await page.reload(); await page.waitForSelector("#screen"); };
  // Show : 0 et 1 déjà tirés, le prochain défi avec rnd=0 doit être le n° 2 de Scène
  await setState(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.cur = null; p.game.seenDefis.scene = [0, 1]; p.game.defis = [0, 1]; p.game.last = "normal"; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await setRand(page, [0, 0, 0, 0.3, 0]);
  let cur = await drawResult(page);
  check(cur.defi === DEFIS_SCENE[2], "3e défi Scène attendu (sans doublon) : " + cur.defi);
  let p = await partyOf(page);
  check(JSON.stringify(p.game.seenDefis.scene) === "[0,1]", "défi non consommé avant la vidéo : " + JSON.stringify(p.game.seenDefis));
  await commitDraw(page);
  p = await partyOf(page);
  check(JSON.stringify(p.game.seenDefis.scene) === "[0,1,2]" && p.game.seenDefis.delire.length === 0, "défi Scène noté, liste Délire intacte : " + JSON.stringify(p.game.seenDefis));
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  // liste épuisée : elle repart à zéro
  await setState(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.cur = null; p.game.seenDefis.scene = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]; p.game.last = "normal"; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await setRand(page, [0, 0, 0, 0.3, 0]);
  cur = await drawResult(page);
  check(cur.defi === DEFIS_SCENE[0], "liste Scène épuisée : elle doit repartir par le début : " + cur.defi);
  await commitDraw(page);
  p = await partyOf(page);
  check(p.game.seenDefis.scene.length === 1 && p.game.seenDefis.scene[0] === 0, "liste Scène repartie attendue : " + JSON.stringify(p.game.seenDefis.scene));
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  // Délire : un défi à chaque chanson, textes Délire uniquement, sans doublon
  await setMode(page, "delire");
  await setRand(page, []);
  cur = await drawResult(page);
  check(cur.defi === DEFIS_DELIRE[20] && !DEFIS_SCENE.includes(cur.defi), "défi Délire attendu en mode Délire : " + cur.defi);
  await commitDraw(page);
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  await setRand(page, []);
  const cur2 = await drawResult(page);
  check(cur2.defi === DEFIS_DELIRE[19] && cur2.defi !== cur.defi && !DEFIS_SCENE.includes(cur2.defi), "2e défi Délire sans doublon attendu : " + cur2.defi);
  await commitDraw(page);
  p = await partyOf(page);
  check(p.game.seenDefis.delire.length === 2 && DEFIS_DELIRE.includes(cur2.defi), "2 défis Délire notés attendus : " + JSON.stringify(p.game.seenDefis.delire));
  await ctx.close();
});

test("Jeu : jokers — Autre chanson, Au choix, Appel à un ami, Bouclier", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  let p = await partyOf(page);
  const gId = p.people.find((x) => x.kind === "guest").id;
  const seedJokers = async (arr, id) => {
    await page.evaluate(([a, who]) => { const x = JSON.parse(localStorage.getItem("karaoke-party")); x.game.jokers[who || "me"] = a; localStorage.setItem("karaoke-party", JSON.stringify(x)); }, [arr, id || "me"]);
    await page.reload();
    await page.waitForSelector("#screen.result, #screen.idle");
  };
  // tirage normal
  await setRand(page, [0, 0, 0, 0.99]);
  let cur = await drawResult(page);
  const key0 = cur.key;
  check(cur.p === "me" && !cur.defi && !cur.rebond, "tirage normal attendu : " + JSON.stringify(cur));
  // 1) Autre chanson : feuille « Tes jokers · Toi », joker consommé, autre chanson pour le même chanteur
  await page.click("#screen [data-pjokers]");
  await page.waitForSelector(".gjokers .jsheet");
  check((await page.locator(".gjokers .jtitle").innerText()) === "Tes jokers · Toi", "titre « Tes jokers · Toi » attendu : " + (await page.locator(".gjokers .jtitle").innerText()));
  const row0 = await page.locator('.gjokers .jc [data-gv="0"]').locator("xpath=..").innerText();
  check(/Autre chanson/.test(row0) && /Tire une autre chanson/.test(row0) && /3 jokers au maximum/.test(await page.locator(".gjokers").innerText()), "ligne « Autre chanson » avec aide « Tire une autre chanson » et mention « 3 jokers au maximum » attendues : " + row0.replace(/\n/g, " / "));
  check((await page.locator(".gjokers .jc").count()) === 1 && /Fermer/.test(await page.locator(".gjokers .jfoot").innerText()), "une ligne par joker + bouton Fermer attendus");
  await setRand(page, []);
  await page.click('.gjokers .jc [data-gv="0"]');
  await until(async () => { const x = await partyOf(page); return x.cur && x.cur.key !== key0; }, 5000, "autre chanson tirée pour le même chanteur");
  p = await partyOf(page);
  check(p.cur.p === "me" && p.game.jokers.me.length === 0, "même chanteur et joker consommé attendus : " + JSON.stringify([p.cur.p, p.game.jokers.me]));
  check((await page.locator("#screen [data-pjokers]").count()) === 0 && (await page.locator("#screen [data-pskip]").count()) === 1, "plus de bouton Jokers à 0, « Passer son tour » toujours là");
  // 2) Au choix : 3 chansons proposées (lignes avec pochette sur téléphone), joker consommé
  await seedJokers(["choix"]);
  await page.click("#screen [data-pjokers]");
  await page.waitForSelector(".gjokers .jc");
  check(/Choisis parmi 3 chansons/.test(await page.locator(".gjokers .jc").innerText()), "aide « Choisis parmi 3 chansons » attendue");
  await page.click('.gjokers .jc [data-gv="0"]');
  await page.waitForSelector(".glist .grow");
  check((await page.locator(".glist .g-h").innerText()) === "Au choix", "titre « Au choix » attendu");
  const choices = await page.locator(".glist .grow").evaluateAll((els) => els.map((e) => ({ title: e.querySelector(".g-name").textContent, artist: e.querySelector(".grow-a").textContent })));
  check(choices.length === 3 && choices.every((c) => c.title), "3 chansons proposées attendues : " + JSON.stringify(choices));
  const chosenTitle = choices[0].title;
  await page.click('.glist .grow[data-gv="0"]');
  await until(async () => (await partyOf(page)).cur && (await partyOf(page)).cur.title === chosenTitle, 4000, "chanson choisie affichée");
  p = await partyOf(page);
  check(p.game.jokers.me.length === 0 && p.cur.title === chosenTitle, "joker « Au choix » consommé et chanson choisie : " + JSON.stringify([p.game.jokers.me, p.cur.title]));
  // 3) Appel à un ami : choisir Léa, duo, les deux gagnent des points
  await seedJokers(["ami"]);
  await page.click("#screen [data-pjokers]");
  await page.waitForSelector(".gjokers .jc");
  check(/Chante en duo avec un ami/.test(await page.locator(".gjokers .jc").innerText()), "aide « Chante en duo avec un ami » attendue");
  await page.click('.gjokers .jc [data-gv="0"]');
  await page.waitForSelector(".glist .grow");
  check((await page.locator(".glist .g-h").innerText()) === "Appel à un ami", "titre « Appel à un ami » attendu");
  const friends = await page.locator(".glist .grow .g-name").allInnerTexts();
  check(friends.length === 1 && friends[0] === "Léa" && /Annuler/.test(await page.locator(".glist .g-cancel").innerText()), "choix du partenaire Léa + Annuler attendus : " + JSON.stringify(friends));
  await page.click(`.glist .grow[data-gv="${gId}"]`);
  await until(async () => (await partyOf(page)).cur && (await partyOf(page)).cur.duo === gId, 4000, "duo enregistré");
  p = await partyOf(page);
  check(p.game.jokers.me.length === 0 && /En duo/.test(await page.locator("#screen .rtitle-block").innerText()) && /Léa/.test(await page.locator("#screen .rtitle-block").innerText()), "mention du duo avec Léa attendue");
  // chanter en duo : les deux gagnent des points ; un écran de points par personne à la fermeture du lecteur
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers (duo)");
  check((await page.locator("#ggain").count()) === 0, "pas d'écran de points pendant la vidéo");
  await closePlayerByEscape(page);
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  const firstGain = await page.locator("#ggain .pts-name").innerText();
  const big1 = await page.locator("#ggain .pts-big").innerText();
  await page.click("#ggain");
  await page.waitForTimeout(100);
  // soit une 2e page pour l'autre personne, soit un seul écran ; dans les deux cas les deux ont marqué
  if (await page.locator("#ggain").count()) {
    const secondName = await page.locator("#ggain .pts-name").innerText();
    check(secondName !== firstGain, "une page par personne attendue : " + firstGain + " / " + secondName);
    await page.click("#ggain");
  }
  await page.waitForSelector("#spot");
  check(/^\+\d+$/.test(big1), "total « +N » attendu : " + big1);
  p = await partyOf(page);
  check(p.game.scores.me >= 10 && p.game.scores[gId] >= 10, "en duo, les deux doivent gagner des points : " + JSON.stringify(p.game.scores));
  // 4) Bouclier : sur la carte défi, « C'est parti » + « Bouclier » ; sans perdre de points, joker consommé, vidéo lancée sans défi
  await setRand(page, [0, 0, 0, 0.3, 0.5]);
  cur = await drawResult(page);
  const defiText = cur.defi;
  const defender = cur.p;
  check(defiText && !cur.rebond, "défi attendu pour tester le bouclier");
  await seedJokers(["bouclier"], defender);
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard");
  check((await page.locator(".gcard .defi-text").innerText()) === defiText, "carte défi avec le texte du défi attendue");
  const cbtns = await page.locator(".gcard [data-gv]").allInnerTexts();
  check(cbtns.length === 2 && /C'est parti/.test(cbtns[0]) && /Bouclier/.test(cbtns[1]) && !/Refuser/.test(cbtns[1]), "boutons « C'est parti » et « Bouclier » attendus : " + JSON.stringify(cbtns));
  await page.click('.gcard [data-gv="shield"]');
  await page.waitForSelector("#player:not([hidden])");
  p = await partyOf(page);
  check(p.cur && !p.cur.defi && p.game.jokers[defender].length === 0, "défi retiré et bouclier consommé attendus : " + JSON.stringify([p.cur.defi, defender, p.game.jokers]));
  check(await page.evaluate(() => document.querySelector("#pl-frame .pvdefi").hidden === true), "pas de rappel de défi dans le lecteur après le bouclier");
  await closePlayerByEscape(page);
  await ctx.close();
});

test("Jeu : jokers — plafond de 3 en main, aucun joker gagné en plus par défi, nouvel invité = 1 joker", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["autre", "autre", "autre"]; p.game.last = "normal"; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen");
  await setRand(page, [0, 0, 0, 0.3, 0.5]);
  const cur = await drawResult(page);
  check(cur.defi && cur.p === "me", "défi attendu");
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers");
  await closePlayerByEscape(page);
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  await page.click('.gcard.defi-result [data-gv="ok"]');
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  const gainTxt = (await page.locator("#ggain").innerText()).replace(/\s+/g, " ");
  check((await page.locator("#ggain .pts-big").innerText()) === "+40" && /Défi réussi \+20/.test(gainTxt), "écran +40 avec « Défi réussi +20 » attendu : " + gainTxt);
  check(/Joker perdu : tu en as déjà 3/.test(gainTxt) && !/Nouveau joker/.test(gainTxt), "avec 3 jokers en main, « Réussi » doit afficher « Joker perdu : tu en as déjà 3 » : " + gainTxt);
  await page.click("#ggain");
  await page.waitForSelector("#spot");
  let p = await partyOf(page);
  const gId = p.people.find((x) => x.kind === "guest").id;
  check(p.game.scores.me === 40 && p.game.scores[gId] === 0, "points attendus : moi 40, Léa 0 : " + JSON.stringify(p.game.scores));
  check(JSON.stringify(p.game.jokers.me) === '["autre","autre","autre"]', "avec 3 jokers en main, le défi réussi n'en ajoute pas : " + JSON.stringify(p.game.jokers.me));
  // un invité qui arrive en cours de soirée reçoit 1 joker « autre »
  await addGuests(page, ["Zoé"]);
  p = await partyOf(page);
  const zId = p.people.find((x) => x.name === "Zoé").id;
  check(p.game.scores[zId] === 0 && JSON.stringify(p.game.jokers[zId]) === '["autre"]', "nouvel invité : score 0 et 1 joker autre : " + JSON.stringify([p.game.scores[zId], p.game.jokers[zId]]));
  await ctx.close();
});

test("Jeu : carte « Défi réussi ? » — Raté sans +20 ni joker, Échap ne ferme pas, Bouclier aucune carte", async ({ base }) => {
  // 1) « Raté » : chant et découverte gardés, ni +20 ni joker, ligne « Défi raté » +0 ; Échap laisse la carte ouverte
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await setRand(page, [0, 0, 0, 0.3, 0.5]); // défi Show sur Dancing Queen (jamais chantée) : 10 + 10
    const cur = await drawResult(page);
    check(cur.defi && cur.p === "me", "défi Show attendu : " + JSON.stringify(cur));
    await openDrawPlayer(page);
    await playerReady(page);
    await ytSet(page, { t: 125, st: 1 });
    await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers");
    let p = await partyOf(page);
    check(p.game.scores.me === 20 && p.game.scores[p.people.find((x) => x.kind === "guest").id] === 0 && p.game.jokers.me.length === 1, "avant la réponse : 20 points (chant + découverte) et pas de joker en plus : " + JSON.stringify(p.game));
    await closePlayerByEscape(page);
    await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    check((await page.locator(".gcard.defi-result").count()) === 1, "Échap ne doit pas fermer la carte « Défi réussi ? »");
    check((await page.locator("#ggain").count()) === 0, "Échap ne doit pas non plus afficher les points à la place");
    await page.click('.gcard.defi-result [data-gv="ko"]');
    await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
    const gainTxt = (await page.locator("#ggain").innerText()).replace(/\s+/g, " ");
    check((await page.locator("#ggain .pts-big").innerText()) === "+20", "« Raté » : total +20 attendu (chant + découverte) : " + gainTxt);
    check(/Chantée \+10/.test(gainTxt) && /Découverte \+10/.test(gainTxt) && /Défi raté \+0/.test(gainTxt), "lignes Chantée +10, Découverte +10 et Défi raté +0 attendues : " + gainTxt);
    check(!/Défi réussi/.test(gainTxt) && !/Nouveau joker/.test(gainTxt), "« Raté » ne doit donner ni +20 ni joker : " + gainTxt);
    await page.click("#ggain");
    await page.waitForSelector("#spot");
    p = await partyOf(page);
    check(p.game.scores.me === 20 && p.game.jokers.me.length === 1, "« Raté » : 20 points et 1 seul joker gardé : " + JSON.stringify(p.game));
    await ctx.close();
  }
  // 2) Bouclier : le défi est retiré avant la vidéo → aucune carte « Défi réussi ? » à la fermeture
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["bouclier"]; p.game.last = "normal"; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
    await page.reload();
    await page.waitForSelector("#screen");
    await setRand(page, [0, 0, 0, 0.3, 0.5]);
    const cur = await drawResult(page);
    check(cur.defi && cur.p === "me", "défi Show attendu pour le Bouclier");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector(".gcard.defi-win");
    await page.click('.gcard [data-gv="shield"]');
    await page.waitForSelector("#player:not([hidden])");
    const p0 = await partyOf(page);
    check(p0.cur && !p0.cur.defi && p0.game.jokers.me.length === 0, "Bouclier : défi retiré et joker consommé : " + JSON.stringify([p0.cur.defi, p0.game.jokers.me]));
    await playerReady(page);
    await ytSet(page, { t: 125, st: 1 });
    await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers après Bouclier");
    await closePlayerByEscape(page);
    await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
    check((await page.locator(".gcard.defi-result").count()) === 0, "Bouclier : aucune carte « Défi réussi ? » attendue");
    const gainTxt = (await page.locator("#ggain").innerText()).replace(/\s+/g, " ");
    check((await page.locator("#ggain .pts-big").innerText()) === "+20" && !/Défi réussi|Défi raté/.test(gainTxt), "Bouclier : +20 (chant + découverte) sans ligne de défi attendu : " + gainTxt);
    const p1 = await partyOf(page);
    check(p1.game.scores.me === 20 && p1.game.jokers.me.length === 0, "Bouclier : 20 points et aucun joker gagné : " + JSON.stringify(p1.game));
    await ctx.close();
  }
});

test("Jeu : carte « Défi réussi ? » — duo, une seule réponse pour les deux chanteurs", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["ami"]; p.game.last = "normal"; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen");
  const gId = (await partyOf(page)).people.find((x) => x.kind === "guest").id;
  await setRand(page, [0, 0, 0, 0.3, 0.5]); // défi Show sur Dancing Queen
  const cur = await drawResult(page);
  check(cur.defi && cur.p === "me", "défi Show attendu avant le duo : " + JSON.stringify(cur));
  // joker « Appel à un ami » : Léa chante en duo
  await page.click("#screen [data-pjokers]");
  await page.waitForSelector(".gjokers .jc");
  await page.click('.gjokers .jc [data-gv="0"]');
  await page.waitForSelector(".glist .grow");
  await page.click(`.glist .grow[data-gv="${gId}"]`);
  await until(async () => { const x = await partyOf(page); return x.cur && x.cur.duo === gId; }, 4000, "duo enregistré");
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers (duo + défi)");
  let p = await partyOf(page);
  check(p.game.scores.me === 20 && p.game.scores[gId] === 20, "avant la réponse : 20 points pour chacun (chant + découverte) : " + JSON.stringify(p.game.scores));
  check(p.game.jokers.me.length === 0 && p.game.jokers[gId].length === 1, "avant la réponse : jokers inchangés (ami consommé pour moi, 1 pour Léa) : " + JSON.stringify(p.game.jokers));
  await closePlayerByEscape(page);
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  check((await page.locator(".gcard.defi-result").count()) === 1, "duo : une seule carte « Défi réussi ? » attendue");
  check((await page.locator(".gcard.defi-result .defi-text").innerText()) === cur.defi, "duo : le texte du défi de la chanson est attendu sur la carte");
  await page.click('.gcard.defi-result [data-gv="ok"]');
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  let pages = 1;
  while (await page.locator("#ggain").count() && pages < 4) {
    if (!(await page.locator("#ggain").count())) break;
    await page.click("#ggain");
    await page.waitForTimeout(120);
    pages++;
  }
  await page.waitForSelector("#spot");
  p = await partyOf(page);
  check(p.game.scores.me === 40 && p.game.scores[gId] === 40, "duo « Réussi » : +20 pour les deux (40 chacun) : " + JSON.stringify(p.game.scores));
  check(p.game.jokers.me.length === 1 && p.game.jokers[gId].length === 2, "duo « Réussi » : un joker gagné pour chacun : " + JSON.stringify(p.game.jokers));
  await ctx.close();
});

test("Jeu : « Défi réussi ? » — rechargement pendant la carte : la carte revient, +20 et un joker une seule fois", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await setRand(page, [0, 0, 0, 0.3, 0.5]); // défi Show sur Dancing Queen (jamais chantée)
  const cur = await drawResult(page);
  check(cur.defi && cur.p === "me", "défi Show attendu : " + JSON.stringify(cur));
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers");
  await closePlayerByEscape(page);
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  let p = await partyOf(page);
  check(p.defiPending && p.defiPending.rows && p.defiPending.rows.length === 1, "la question en attente doit être gardée dans party.defiPending : " + JSON.stringify(p.defiPending));
  check(p.game.scores.me === 20 && p.game.jokers.me.length === 1, "avant la réponse : 20 points et pas de joker gagné : " + JSON.stringify(p.game));
  // rechargement pendant que la carte est ouverte : elle doit revenir, sans rien créditer deux fois
  await page.reload();
  await page.waitForSelector(".gcard.defi-result", { timeout: 4000 });
  check((await page.locator(".gcard.defi-result .defi-text").innerText()) === cur.defi && (await page.locator(".gcard.defi-result .win-h").innerText()) === "Défi réussi ?", "la carte « Défi réussi ? » doit se rouvrir après rechargement");
  const before = await partyOf(page);
  check(before.game.scores.me === 20 && before.game.jokers.me.length === 1, "toujours rien de crédité pour le défi avant la réponse : " + JSON.stringify(before.game));
  await page.click('.gcard.defi-result [data-gv="ok"]');
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  const gainTxt = (await page.locator("#ggain").innerText()).replace(/\s+/g, " ");
  check((await page.locator("#ggain .pts-big").innerText()) === "+40" && /Défi réussi \+20/.test(gainTxt) && /Nouveau joker/.test(gainTxt), "après rechargement, « Réussi » : +40 et un nouveau joker attendus : " + gainTxt);
  p = await partyOf(page);
  check(p.game.scores.me === 40 && p.game.jokers.me.length === 2 && !p.defiPending, "« Réussi » : +20 et un joker une seule fois, question effacée : " + JSON.stringify({ defiPending: p.defiPending, game: p.game }));
  await page.click("#ggain");
  await page.waitForSelector("#spot");
  await page.reload();
  await page.waitForSelector("#spot");
  await page.waitForTimeout(300);
  check((await page.locator(".gcard.defi-result").count()) === 0 && (await page.locator("#ggain").count()) === 0, "après réponse, la carte ne doit plus revenir au rechargement suivant");
  p = await partyOf(page);
  check(p.game.scores.me === 40 && p.game.jokers.me.length === 2, "points et joker ne doivent pas être crédités deux fois : " + JSON.stringify(p.game));
  await ctx.close();
});

test("Jeu : « Défi réussi ? » — remise à zéro de la soirée pendant la carte : aucun crédit, aucune carte au redémarrage", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { userAgent: "Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 KararouletteApp" });
  await ctx.addInitScript(() => { window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "appStateChange") window.__appState = f; }, exitApp: () => {} } } }; });
  await page.reload();
  await page.waitForSelector("#screen");
  check(await page.evaluate(() => typeof window.__appState === "function"), "l'écouteur Capacitor appStateChange est attendu");
  await addGuests(page, ["Léa"]);
  await setRand(page, [0, 0, 0, 0.3, 0.5]);
  const cur = await drawResult(page);
  check(cur.defi && cur.p === "me", "défi Show attendu");
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers");
  await closePlayerByEscape(page);
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  let p = await partyOf(page);
  check(p.defiPending && p.game.scores.me === 20 && p.game.jokers.me.length === 1, "question en attente et 20 points avant la remise à zéro : " + JSON.stringify({ defiPending: !!p.defiPending, game: p.game }));
  // l'appli passe en arrière-plan pendant la carte : la soirée est remise à zéro
  await page.evaluate(() => window.__appState({ isActive: false }));
  await page.waitForTimeout(250);
  check((await page.locator(".gcard.defi-result").count()) === 0 && (await page.locator("#ggain").count()) === 0, "remise à zéro : la carte et l'écran des points doivent disparaître sans créditer");
  p = await partyOf(page);
  check(p && !p.game && !p.defiPending && p.people.length === 1 && !p.cur, "soirée remise à zéro attendue (plus de jeu ni de question en attente) : " + JSON.stringify(p && { game: !!p.game, defiPending: p.defiPending, people: p.people.length, cur: p.cur }));
  await page.reload();
  await page.waitForSelector("#spot");
  await page.waitForTimeout(400);
  check((await page.locator(".gcard.defi-result").count()) === 0 && (await page.locator("#ggain").count()) === 0, "aucune carte ni écran de points ne doit revenir au redémarrage après la remise à zéro");
  p = await partyOf(page);
  check(p && !p.game && !p.defiPending && p.people.length === 1, "aucun crédit ni question en attente au redémarrage : " + JSON.stringify(p && { game: !!p.game, defiPending: p.defiPending, people: p.people.length }));
  await ctx.close();
});

test("Jeu : « Défi réussi ? » — chœur, une seule carte et tous les chanteurs crédités", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa", "Tom"]);
  await page.evaluate((defiTxt) => {
    const p = JSON.parse(localStorage.getItem("karaoke-party"));
    p.cur = { p: "me", key: "dancing queen|abba", id: "s1", pl: "", wheel: "festif", title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", art: "", link: "", from: "", special: "rebond", rebond: { type: "choeur", ack: true }, defi: defiTxt, defiList: "scene", defiIdx: 8 };
    p.game.mode = "show";
    p.game.scores = Object.fromEntries(p.people.map((x) => [x.id, 0]));
    p.game.jokers = Object.fromEntries(p.people.map((x) => [x.id, ["autre"]]));
    p.game.defis = [];
    p.game.last = "normal";
    p.game.seenDefis = { scene: [], delire: [] };
    p.game.nb = 0;
    localStorage.setItem("karaoke-party", JSON.stringify(p));
  }, DEFIS_SCENE[8]);
  await page.reload();
  await page.waitForSelector("#screen.result [data-ytdraw]");
  const ids = (await partyOf(page)).people.map((x) => x.id);
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers (chœur + défi)");
  let p = await partyOf(page);
  check(ids.every((id) => p.game.scores[id] === 20) && ids.every((id) => p.game.jokers[id].length === 1), "avant la réponse : 20 points et 1 joker pour chaque chanteur : " + JSON.stringify(p.game));
  await closePlayerByEscape(page);
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  check((await page.locator(".gcard.defi-result").count()) === 1, "chœur : une seule carte « Défi réussi ? » attendue pour tous les chanteurs");
  await page.click('.gcard.defi-result [data-gv="ok"]');
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  let pages = 1;
  while ((await page.locator("#ggain").count()) && pages < 5) {
    await page.click("#ggain");
    await page.waitForTimeout(120);
    pages++;
  }
  await page.waitForSelector("#spot");
  p = await partyOf(page);
  check(ids.every((id) => p.game.scores[id] === 40), "chœur « Réussi » : +20 pour chaque chanteur (40 chacun) : " + JSON.stringify(p.game.scores));
  check(ids.every((id) => p.game.jokers[id].length === 2) && !p.defiPending, "chœur « Réussi » : un joker gagné pour chacun et question effacée : " + JSON.stringify(p.game.jokers));
  await ctx.close();
});

test("Jeu : mode Tranquille — 1 joker Autre chanson puis plus de bouton, aucun point, pas de podium", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await setMode(page, "tranquille");
  let p = await partyOf(page);
  const gId = p.people.find((x) => x.kind === "guest").id;
  check(p.game.mode === "tranquille" && JSON.stringify(p.game.jokers.me) === '["autre"]', "mode Tranquille avec 1 joker autre attendu");
  await setRand(page, [0, 0, 0]);
  const cur = await drawResult(page);
  check(!cur.defi && !cur.rebond, "aucun défi ni rebondissement en Tranquille : " + JSON.stringify(cur));
  check((await page.locator("#screen [data-pjokers]").count()) === 1 && /Jokers\s*1/.test(await page.locator("#screen [data-pjokers]").innerText()), "1 joker « Autre chanson » au départ en Tranquille");
  // chanter : aucun point, aucun écran « Points gagnés »
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers (Tranquille)");
  await closePlayerByEscape(page);
  await page.waitForTimeout(200);
  check((await page.locator("#ggain").count()) === 0, "Tranquille : aucun écran de points attendu");
  check((await page.locator(".gcard.defi-result").count()) === 0, "Tranquille : aucune carte « Défi réussi ? » attendue");
  await page.waitForSelector("#spot");
  p = await partyOf(page);
  check(p.game.scores.me === 0 && p.game.scores[gId] === 0 && p.game.jokers.me.length === 1, "Tranquille : aucun point, joker inchangé : " + JSON.stringify(p.game));
  // utiliser l'unique joker d'une soirée = plus de bouton Jokers
  await setRand(page, [0, 0, 0]);
  const cur2 = await drawResult(page);
  await setRand(page, []);
  await page.click("#screen [data-pjokers]");
  await page.waitForSelector(".gjokers .jc");
  await page.click('.gjokers .jc [data-gv="0"]');
  await until(async () => { const x = await partyOf(page); return x.cur && x.cur.key !== cur2.key; }, 5000, "autre chanson par le joker");
  p = await partyOf(page);
  check(p.game.jokers[cur2.p].length === 0 && (await page.locator("#screen [data-pjokers]").count()) === 0, "plus de joker ni de bouton Jokers après utilisation : " + JSON.stringify([cur2.p, p.game.jokers]));
  check((await page.locator("#screen [data-pskip]").count()) === 1, "« Passer son tour » reste là");
  check((await page.locator("#screen [data-pagain]").count()) === 0, "pas de bouton « Autre chanson » gratuit à plusieurs");
  // Terminer la soirée : confirmation, pas de podium, remise à zéro
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  await openSettings(page);
  await page.click("#sheet-box [data-pend]");
  await page.waitForSelector(".ask");
  await page.click('.ask [data-ask="1"]');
  await until(() => page.locator("#spot").isVisible(), 4000, "soirée terminée et écran d'accueil");
  check((await page.locator(".gcard, #gpodium").count()) === 0, "pas de podium en mode Tranquille");
  const fin = await partyOf(page);
  check(fin && !fin.game && fin.people.length === 1, "Tranquille : tout repart à zéro après « Terminer la soirée » : " + JSON.stringify(fin && { people: fin.people.length, game: !!fin.game }));
  await ctx.close();
});

// force un rebondissement (type : 0 mystere, 1 cadeau, 2 relais, 3 choeur, 4 blindtest, 5 roue, 6 vol) en mode Délire
async function drawRebond(page, i, count) {
  const seq = [0, 0, 0, 0, (i + 0.5) / (count || 7)];
  await setRand(page, seq);
  return drawResult(page);
}
test("Jeu : rebondissements — Chanson mystère, Le cadeau, Relais, Tous en chœur", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa", "Tom"]);
  await setMode(page, "delire");
  let p = await partyOf(page);
  const ids = p.people.map((x) => x.id);
  const others = ids.filter((x) => x !== "me");
  // 1) Chanson mystère : annonce plein écran, puis résultat avec « ? » et « Chanson mystère » jusqu'au démarrage de la vidéo
  let cur = await drawRebond(page, 0);
  check(cur.rebond && cur.rebond.type === "mystere", "rebondissement mystère attendu : " + JSON.stringify(cur.rebond));
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "CHANSON MYSTÈRE" && /Rebondissement/.test(await page.locator("#screen .anno-stage .g-pill").innerText()), "annonce « CHANSON MYSTÈRE » avec pastille Rebondissement attendue");
  check(!(await page.locator("#screen").innerText()).includes(cur.title), "l'annonce ne doit pas révéler le titre");
  await page.click("#screen [data-gack]");
  await page.waitForSelector("#screen .rtitle");
  check((await page.locator("#screen .rtitle").innerText()) === "Chanson mystère" && /Le titre apparaît au lancement de la vidéo\./.test(await page.locator("#screen .hintline").innerText()), "résultat « Chanson mystère » avec l'indication du lancement attendu");
  check(await page.evaluate(() => { const q = document.querySelector("#screen .bulbs .q"); return !!q && q.querySelector("use") && !document.querySelector("#screen .bulbs img"); }), "« ? » dans le cadre d'ampoules attendu pour une chanson mystère");
  check(!(await page.locator("#screen").innerText()).includes(cur.title), "le titre reste caché sur le résultat");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  p = await partyOf(page);
  check(p.cur.rebond.revealed !== true && (await page.locator("#screen .rtitle").innerText()) === "Chanson mystère", "la vidéo n'a pas encore démarré : le mystère reste caché");
  await playerReady(page);
  await until(async () => (await partyOf(page)).cur && (await partyOf(page)).cur.rebond.revealed === true, 4000, "révélé au vrai démarrage de la vidéo");
  p = await partyOf(page);
  check(p.game.last === "rebond" && p.cur.committed === true, "rebondissement validé au démarrage réel de la vidéo");
  check((await page.locator("#screen .rtitle").innerText()) === cur.title && (await page.locator("#screen .rartist").innerText()) === (cur.artist || "Artiste inconnu"), "titre et artiste révélés sur le résultat : " + (await page.locator("#screen .rtitle").innerText()));
  await page.waitForTimeout(150);
  await closePlayerSafe(page);
  await closeGainScreen(page);
  await page.waitForTimeout(250);
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  // 2) Le cadeau : annonce plein écran avec les boutons avatar, choix direct du bénéficiaire
  cur = await drawRebond(page, 1);
  check(cur.rebond && cur.rebond.type === "cadeau" && cur.rebond.to === null, "rebondissement cadeau attendu : " + JSON.stringify(cur.rebond));
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "LE CADEAU" && /À qui \?/.test(await page.locator("#screen .anno-stage").innerText()), "annonce « LE CADEAU » avec la question « À qui ? » attendue");
  const giver = cur.p;
  const offer = await page.locator("#screen [data-gcadeau]").evaluateAll((els) => els.map((e) => ({ id: e.dataset.gcadeau, txt: e.innerText.trim().split("\n").pop().trim() })));
  const otherNames = (await partyOf(page)).people.filter((x) => x.id !== giver).map((x) => x.name === "Toi" || x.kind === "me" ? "Toi" : x.name);
  check(offer.length === 2 && otherNames.every((n) => offer.some((o) => o.txt === n)), "liste des autres participants à qui offrir attendue : " + JSON.stringify(offer));
  const to = offer[0].id;
  await page.click('#screen [data-gcadeau="' + to + '"]');
  await until(async () => (await partyOf(page)).cur.p === to, 3000, "bénéficiaire choisi");
  p = await partyOf(page);
  check(p.cur.p === to && p.cur.rebond.to === to && to !== giver, "la chanson passe au bénéficiaire choisi : " + JSON.stringify([to, p.cur.p]));
  const toName = p.people.find((x) => x.id === to).name === "Toi" ? "Toi" : p.people.find((x) => x.id === to).name;
  check((await page.locator("#screen .tagpill").innerText()).includes(toName === "Toi" ? "toi" : toName), "pastille du chanteur mise à jour attendue : " + (await page.locator("#screen .tagpill").innerText()));
  await singNow(page);
  p = await partyOf(page);
  const expectTo = cur.title === "Ne me quitte pas" ? 20 : 30; // 10 chant + 10 bonus (+ 10 découverte si jamais chantée)
  check(p.game.scores[to] === expectTo && p.people.filter((x) => x.id !== to).every((x) => p.game.scores[x.id] === 0), "bénéficiaire : " + expectTo + " points, les autres 0 : " + JSON.stringify(p.game.scores));
  // 3) Relais : une 2e personne alterne, les deux gagnent les points
  const allIds = p.people.map((x) => x.id);
  const before3 = p.game.scores;
  cur = await drawRebond(page, 2);
  check(cur.rebond && cur.rebond.type === "relais" && cur.rebond.other && cur.rebond.other !== cur.p, "rebondissement relais avec un 2e chanteur attendu : " + JSON.stringify(cur.rebond));
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "RELAIS", "annonce « RELAIS » attendue");
  await page.click("#screen [data-gack]");
  check(/Relais/.test(await page.locator("#screen .gcard-inline").innerText()), "carte Relais attendue");
  await singNow(page);
  p = await partyOf(page);
  check(p.game.scores[cur.p] > before3[cur.p] && p.game.scores[cur.rebond.other] > before3[cur.rebond.other], "relais : les deux gagnent des points : " + JSON.stringify([before3, p.game.scores]));
  const third = allIds.find((x) => x !== cur.p && x !== cur.rebond.other);
  check(p.game.scores[third] === before3[third], "relais : la 3e personne ne gagne rien");
  // 4) Tous en chœur : tout le monde chante, chacun gagne les points de chant
  const before4 = p.game.scores;
  cur = await drawRebond(page, 3);
  check(cur.rebond && cur.rebond.type === "choeur", "rebondissement chœur attendu : " + JSON.stringify(cur.rebond));
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "TOUS EN CHŒUR", "annonce « TOUS EN CHŒUR » attendue");
  await page.click("#screen [data-gack]");
  check(/Tous en chœur/.test(await page.locator("#screen .gcard-inline").innerText()), "carte Tous en chœur attendue");
  await singNow(page);
  p = await partyOf(page);
  check(p.people.every((x) => p.game.scores[x.id] > before4[x.id]), "chœur : chaque participant gagne des points : " + JSON.stringify([before4, p.game.scores]));
  await ctx.close();
});

test("Jeu : rebondissements — Blind test, Roue de la fortune, Vol de joker", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await setMode(page, "delire");
  let p = await partyOf(page);
  const gId = p.people.find((x) => x.kind === "guest").id;
  // 5) Blind test : titre, artiste et pochette cachés, aucun extrait automatique de 30 s ; seul l'extrait de 10 s joue
  const dzSearch = [];
  page.on("request", (r) => { if (/api\.deezer\.com\/search/.test(r.url())) dzSearch.push(r.url()); });
  let cur = await drawRebond(page, 4);
  check(cur.rebond && cur.rebond.type === "blindtest" && cur.rebond.winner === null, "rebondissement blind test attendu : " + JSON.stringify(cur.rebond));
  // annonce plein écran BLIND TEST : pas de titre, d'artiste ni de pochette affichés ; aucun extrait automatique
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "BLIND TEST", "annonce « BLIND TEST » attendue");
  check(!(await page.locator("#screen").innerText()).includes(cur.title) && !(await page.locator("#screen .bulbs").count()), "titre, artiste et pochette cachés pendant le blind test");
  await page.waitForTimeout(400);
  check(dzSearch.length === 0, "aucun extrait automatique de 30 s ne doit partir au tirage blind test : " + JSON.stringify(dzSearch));
  let box = await page.locator("#screen .anno-stage").innerText();
  check(/Qui a trouvé le titre \?/.test(box) && /Écouter l'extrait \(10 s\)/.test(await page.locator("#screen [data-gblisten]").innerText()), "annonce blind test incomplète : " + box.replace(/\n/g, " / "));
  const winners = await page.locator("#screen [data-gbwinner]").allInnerTexts();
  check(winners.length === 3 && winners.includes("Personne"), "un bouton par participant + « Personne » attendus : " + JSON.stringify(winners));
  check((await page.locator("#screen [data-gblisten]").count()) === 1, "pastille d'extrait 10 s cliquable attendue");
  await page.click("#screen [data-gblisten]");
  check(/Extrait de 10 s en cours/.test(await page.locator("#screen .g-play").innerText()) && (await page.locator("#screen .g-play.wave").count()) === 1, "pastille « Extrait de 10 s en cours » avec ondes attendue après lancement");
  await until(() => dzSearch.length > 0, 4000, "extrait de 10 s demandé au blind test");
  await page.click('#screen [data-gbwinner="' + gId + '"]');
  await until(async () => (await partyOf(page)).cur.rebond.winner === gId, 3000, "gagnant du blind test enregistré");
  p = await partyOf(page);
  check(p.game.scores[gId] === 10 && p.game.scores.me === 0, "gagnant du blind test : +10 attendu : " + JSON.stringify(p.game.scores));
  check((await page.locator("#screen .rtitle").innerText()) === cur.title && (await page.locator("#screen .rartist").innerText()) === (cur.artist || "Artiste inconnu"), "titre et artiste révélés après le choix du gagnant : " + (await page.locator("#screen .rtitle").innerText()));
  check(await page.evaluate(() => { const c = document.querySelector("#screen .bulbs .pic"); return !!c && c.querySelector("b").textContent !== "?" && !c.querySelector("img"); }), "pochette révélée après le choix du gagnant");
  box = await page.locator("#screen .gcard-inline").innerText();
  check(/Léa a trouvé le titre : \+10/.test(box), "résultat du blind test affiché attendu : " + box);
  await singNow(page);
  p = await partyOf(page);
  check(p.game.scores.me >= 10 && p.game.scores[gId] === 10, "puis la personne tirée chante normalement (elle gagne ses points) : " + JSON.stringify(p.game.scores));
  // 6) Roue de la fortune : +5 (secteur 0), puis un joker (secteur 3)
  await setRand(page, [0, 0, 0, 0, (5 + 0.5) / 7]);
  cur = await drawResult(page);
  check(cur.rebond && cur.rebond.type === "roue" && cur.rebond.result === null, "rebondissement roue attendu : " + JSON.stringify(cur.rebond));
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "ROUE DE LA FORTUNE" && /tente sa chance/.test(await page.locator("#screen .anno-stage .g-pill.avpill").innerText()), "annonce « ROUE DE LA FORTUNE » et pastille du chanteur attendues");
  const idleFortune = page.locator("#screen .fwbtn");
  check((await idleFortune.locator(".disco-label").allTextContents()).join("/") === "+5/+10/+20/Joker/Perdu" && (await idleFortune.locator(".disco-pointer").count()) === 1, "les cinq parts de la fortune et le pointeur sont visibles avant le lancement");
  check(!/Touche l'écran pour passer/.test(await page.locator("#screen .anno-stage").innerText()), "la phrase « Touche l'écran pour passer » ne doit plus être sur l'annonce de la roue");
  check((await page.locator("#screen [data-groue]").count()) === 1, "roue cliquable pour lancer attendue");
  const fwBox = await page.locator("#screen [data-groue]").boundingBox();
  check(!!fwBox && fwBox.width >= 250 && Math.abs(fwBox.width - fwBox.height) < 2 && (await page.locator("#screen [data-groue]").isVisible()), "roue de la fortune visible et assez grande sur téléphone (≥ 250 px) : " + JSON.stringify(fwBox));
  for (const [w, h] of [[360, 740], [1280, 800], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    const b = await page.locator("#screen [data-groue]").boundingBox();
    check(!!b && b.width >= 280 && b.y >= 0 && b.y + b.height <= h, "roue de la fortune ≥ 280 px et entière à l'écran en " + w + "×" + h + " : " + JSON.stringify(b));
  }
  const singerR = cur.p;
  const beforeRoue = (await partyOf(page)).game.scores;
  await setRand(page, [0]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await idleFortune.focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector("#screen .wheelbox.spinning");
  check((await page.locator("#screen .wheelbox .disco-label").allTextContents()).join("/") === "+5/+10/+20/Joker/Perdu", "la fortune garde les mêmes quartiers pendant la rotation");
  await page.keyboard.press("Space");
  await until(async () => { const x = await partyOf(page); return x.cur && x.cur.rebond && x.cur.rebond.result; }, 4000, "roue résolue (+5)");
  await page.emulateMedia({ reducedMotion: "reduce" });
  p = await partyOf(page);
  check(p.cur.rebond.result.kind === "pts" && p.cur.rebond.result.pts === 5 && p.game.scores[singerR] === beforeRoue[singerR] + 5, "roue +5 points attendue pour le chanteur : " + JSON.stringify([p.cur.rebond.result, singerR, beforeRoue, p.game.scores]));
  check(/\+5 points/.test(await page.locator("#screen .gcard-inline").innerText()), "résultat +5 points affiché attendu");
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  // 2e roue : un joker (secteur 3)
  await setRand(page, [0, 0, 0, 0, (5 + 0.5) / 7]);
  cur = await drawResult(page);
  check(cur.rebond && cur.rebond.type === "roue", "2e roue attendue");
  const singer2 = cur.p;
  const jkBefore = (await partyOf(page)).game.jokers[singer2].length;
  await setRand(page, [0.65]);
  await page.click("#screen [data-groue]");
  await until(async () => { const x = await partyOf(page); return x.cur && x.cur.rebond && x.cur.rebond.result; }, 4000, "roue résolue (joker)");
  p = await partyOf(page);
  check(p.cur.rebond.result.kind === "joker" && JOKERS_ALL.includes(p.cur.rebond.result.joker) && p.game.jokers[singer2].length === jkBefore + 1, "roue : un joker gagné attendu : " + JSON.stringify([p.cur.rebond.result, singer2, jkBefore, p.game.jokers]));
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  // 7) Vol de joker : choisi au tirage, appliqué seulement au démarrage réel de la vidéo
  const beforeVol = await partyOf(page);
  const gJk = beforeVol.game.jokers[gId].slice();
  check(gJk.length > 0, "Léa devrait avoir au moins un joker avant le vol");
  cur = await drawRebond(page, 6);
  check(cur.rebond && cur.rebond.type === "vol" && cur.rebond.from === gId && gJk.includes(cur.rebond.joker), "rebondissement vol de joker attendu : " + JSON.stringify(cur.rebond));
  p = await partyOf(page);
  const thief = cur.p, jt = cur.rebond.joker;
  check(thief !== gId, "le chanteur ne peut pas se voler lui-même");
  check(p.cur.committed !== true && JSON.stringify(p.game.jokers[gId]) === JSON.stringify(gJk) && p.game.jokers[thief].length === beforeVol.game.jokers[thief].length, "le joker ne doit pas être volé avant le démarrage de la vidéo : " + JSON.stringify(p.game.jokers));
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "VOL DE JOKER" && /Léa/.test(await page.locator("#screen .anno-stage .tgts .tgt.sel").innerText()) && /\d+ jokers?/.test(await page.locator("#screen .anno-stage .tgts .tgt.sel").innerText()), "annonce « VOL DE JOKER » avec la liste des cibles attendue");
  await page.click("#screen [data-gack]");
  const volTxt = await page.locator("#screen .gcard-inline").innerText();
  check(/Vol de joker/.test(volTxt) && /Léa/.test(volTxt) && /à prendre à Léa/.test(volTxt), "carte du vol de joker avec le nom de Léa attendue : " + volTxt);
  await singNow(page);
  p = await partyOf(page);
  const afterG = p.game.jokers[gId];
  check(afterG.length === gJk.length - 1 && gJk.filter((t) => t === jt).length === afterG.filter((t) => t === jt).length + 1, "le joker est retiré à Léa au démarrage de la vidéo : " + JSON.stringify(p.game.jokers));
  check(p.game.jokers[thief].length <= 3 && p.game.jokers[thief].filter((t) => t === jt).length === beforeVol.game.jokers[thief].filter((t) => t === jt).length + 1, "le joker volé va dans la main du chanteur (plafond 3 respecté) : " + JSON.stringify([beforeVol.game.jokers[thief], p.game.jokers[thief]]));
  await ctx.close();
});

test("Jeu : roue de la fortune — chances pondérées (+5 30 %, +10 25 %, +20 5 %, Joker 10 %, Perdu 30 %)", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  // tranches : [0;0,30[ +5, [0,30;0,55[ +10, [0,55;0,60[ +20, [0,60;0,70[ Joker, [0,70;1[ Perdu
  const cases = [
    [0.10, "pts", 5, "+5"],
    [0.57, "pts", 20, "+20"],
    [0.65, "joker", null, "Joker"],
    [0.95, "none", null, "Perdu"],
  ];
  for (const [r, kind, pts, label] of cases) {
    await page.evaluate((seed) => {
      localStorage.setItem("karaoke-songs", JSON.stringify(seed));
      const party = {
        people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
        round: ["me"], done: [], seen: ["dancing queen|abba"], source: "cats", pls: [],
        cur: { p: "me", key: "dancing queen|abba", id: "s1", title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", art: "", link: "", from: "", special: "rebond", rebond: { type: "roue", result: null, ack: false } },
        game: { mode: "show", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 0 },
      };
      localStorage.setItem("karaoke-party", JSON.stringify(party));
    }, SEED);
    await page.reload();
    await page.waitForSelector("#screen [data-groue]");
    await setRand(page, [r]);
    await page.click("#screen [data-groue]");
    await until(async () => { const x = await partyOf(page); return x.cur && x.cur.rebond && x.cur.rebond.result; }, 4000, "roue résolue (" + label + ")");
    const res = (await partyOf(page)).cur.rebond.result;
    check(res.kind === kind && (pts === null || res.pts === pts), "r=" + r + " : " + label + " attendu : " + JSON.stringify(res));
  }
  await ctx.close();
});

test("Jeu : règle « pas deux spéciales d'affilée » en Show, désactivable ; Options développeur « Réglages du jeu »", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  // Show, règle active : un défi, puis la suivante est forcément normale
  await setRand(page, [0, 0, 0, 0.3, 0.5]);
  let cur = await drawResult(page);
  check(cur.defi && !cur.rebond, "1re chanson : défi attendu");
  check((await partyOf(page)).game.last === "", "game.last n'avance pas avant le démarrage de la vidéo");
  await commitDraw(page);
  check((await partyOf(page)).game.last === "defi", "game.last = defi attendu après démarrage de la vidéo");
  await page.click("#screen [data-pskip]");
  await page.waitForSelector("#spot");
  await setRand(page, [0, 0, 0, 0.3, 0.5]); // même si le hasard veut un spécial, la règle impose normal
  cur = await drawResult(page);
  check(!cur.defi && !cur.rebond, "Show : jamais deux chansons spéciales d'affilée : " + JSON.stringify(cur));
  await commitDraw(page);
  check((await partyOf(page)).game.last === "normal", "game.last = normal attendu");
  await ctx.close();
  // Options développeur : valeurs par défaut, modification, persistance, retour aux valeurs par défaut
  {
    const { ctx: c2, page: pg } = await newPhone(base, SEED);
    await tab(pg, "reglages");
    await pg.click('#prof-side [data-psec="apropos"]');
    await pg.waitForSelector("#prof-sec-apropos:not([hidden])");
    for (let i = 0; i < 7; i++) await pg.click("#ver-line");
    await until(() => pg.evaluate(() => localStorage.getItem("karaoke-dev") === "1"), 3000, "options développeur activées");
    await pg.click("#prof-sec-apropos [data-pback]");
    await pg.waitForSelector('#prof-side [data-psec="dev"]');
    await pg.click('#prof-side [data-psec="dev"]');
    await pg.waitForSelector("#prof-sec-dev:not([hidden])");
    const vals = async () => pg.evaluate(() => ["gc-defshow", "gc-rebshow", "gc-defdelire", "gc-rebdelire"].map((id) => document.querySelector("#" + id).value).concat([String(document.querySelector("#gc-suite").checked)]));
    check(JSON.stringify(await vals()) === '["4","5","1","6","true"]', "valeurs par défaut des fréquences attendues : " + JSON.stringify(await vals()));
    await pg.fill("#gc-defshow", "2");
    await pg.locator("#gc-defshow").dispatchEvent("change");
    await pg.locator("#gc-rebshow").fill("3");
    await pg.locator("#gc-rebshow").dispatchEvent("change");
    await pg.locator("#gc-suite").click();
    const saved = await pg.evaluate(() => JSON.parse(localStorage.getItem("karaoke-jeu")));
    check(saved.defisShow === 2 && saved.rebShow === 3 && saved.suite === false && saved.defisDelire === 1 && saved.rebDelire === 6, "réglages du jeu enregistrés sur l'appareil attendus : " + JSON.stringify(saved));
    check(/Réglage enregistré sur cet appareil/.test(await pg.locator("#gc-msg").innerText()), "message d'enregistrement attendu");
    await pg.reload();
    await pg.waitForSelector("#screen");
    await tab(pg, "reglages");
    await pg.click('#prof-side [data-psec="dev"]');
    await pg.waitForSelector("#prof-sec-dev:not([hidden])");
    check(JSON.stringify(await vals()) === '["2","3","1","6","false"]', "réglages conservés après réouverture : " + JSON.stringify(await vals()));
    await pg.click("#gc-reset");
    check(JSON.stringify(await vals()) === '["4","5","1","6","true"]', "retour aux valeurs par défaut attendu : " + JSON.stringify(await vals()));
    const reset = await pg.evaluate(() => JSON.parse(localStorage.getItem("karaoke-jeu")));
    check(reset.defisShow === 4 && reset.rebShow === 5 && reset.defisDelire === 1 && reset.rebDelire === 6 && reset.suite === true, "valeurs par défaut enregistrées attendues : " + JSON.stringify(reset));
    check(/Valeurs par défaut revenues/.test(await pg.locator("#gc-msg").innerText()), "message « Valeurs par défaut revenues » attendu");
    await c2.close();
  }
  // règle désactivée : deux spéciales d'affilée possibles (défis Show à chaque chanson : 1 sur 1)
  {
    const { ctx: c3, page: pg } = await newPhone(base, SEED);
    await addGuests(pg, ["Léa"]);
    await pg.evaluate(() => { localStorage.setItem("karaoke-jeu", JSON.stringify({ defisShow: 1, rebShow: 0, defisDelire: 1, rebDelire: 6, suite: false })); });
    await pg.reload();
    await pg.waitForSelector("#spot");
    await setRand(pg, []);
    const a = await drawResult(pg);
    check(a.defi && !a.rebond, "réglage « Défis Show 1 sur 1 » : défi attendu");
    await commitDraw(pg);
    await pg.click("#screen [data-pskip]");
    await pg.waitForSelector("#spot");
    const b = await drawResult(pg);
    check(b.defi && !b.rebond, "règle désactivée : deuxième défi d'affilée possible : " + JSON.stringify(b));
    await c3.close();
  }
});

test("Jeu : podium — passer la cérémonie coupe le son, rechargement sans animation", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
  await addGuests(page, ["Léa"]);
  await page.addInitScript(() => {
    const active = new Set();
    window.podiumAudio = { plays: [], active };
    HTMLMediaElement.prototype.play = function () {
      window.podiumAudio.plays.push(this.src);
      active.add(this);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () { active.delete(this); };
  });
  async function openPodium() {
    await page.reload();
    await openSettings(page);
    await page.click("#sheet-box [data-pend]");
    await page.click('.ask [data-ask="1"]');
    await page.waitForSelector("#gpodium.pod-playing");
  }
  await openPodium();
  const next = page.locator("#gpodium [data-gpnew]");
  const sound = page.locator("#gpodium .pod-sound");
  check(await next.isHidden(), "Nouvelle soirée doit rester caché pendant la cérémonie");
  await sound.click();
  check(await sound.getAttribute("aria-label") === "Remettre le son" && await page.evaluate(() => localStorage.getItem("karaoke-son") === "0"), "son coupé mémorisé");
  await sound.click();
  check(await next.isHidden() && await page.evaluate(() => localStorage.getItem("karaoke-son") === "1"), "remettre le son ne doit pas passer le podium");
  await until(() => page.evaluate(() => podiumAudio.plays.some(s => s.endsWith("/sons/tambour.mp3")) && podiumAudio.active.size === 1), 9000, "roulement du podium à deux");
  await page.click("#gpodium .pod-title");
  check(await next.isVisible() && await next.evaluate(b => b === document.activeElement), "un clic affiche et focalise Nouvelle soirée sans l'activer");
  check(await page.evaluate(() => podiumAudio.active.size === 0), "le clic doit couper le tambour");
  await page.keyboard.press("Escape");
  check(await next.isVisible(), "Échap ne ferme pas le podium");
  await page.reload();
  await next.waitFor({ state: "visible", timeout: 3000 });
  check(await page.evaluate(() => !document.querySelector("#gpodium.pod-playing") && !podiumAudio.plays.length), "podium rouvert sans cérémonie ni son");
  check(await page.locator("#gpodium .p1 .av.kav-party.kav-loop").count() === 1, "seule la boucle douce du gagnant reprend");

  await page.clock.install();
  for (const key of ["Space", "Enter"]) {
    await next.click();
    await addGuests(page, ["Léa", "Tom"]);
    await openPodium();
    await until(() => page.evaluate(() => {
      const third = document.querySelector("#gpodium .p3");
      const r = third.getBoundingClientRect();
      return Number(getComputedStyle(third).opacity) > 0.95 && r.height > innerHeight / 3 &&
        Math.abs(r.left + r.width / 2 - innerWidth / 2) < 5 &&
        [".p1", ".p2"].every(s => getComputedStyle(document.querySelector("#gpodium " + s)).opacity === "0");
    }), 4000, "le troisième apparaît seul en gros plan au centre");
    check(await page.locator("#gpodium .p3 .av.kav-sing").count() === 1, "le troisième chante à son arrivée");
    if (key === "Enter") {
      // Franchir séparément le début du roulement puis la révélation.
      await page.clock.fastForward(11500);
      await page.clock.fastForward(5000);
      check(await page.evaluate(() => {
        const active = [...podiumAudio.active].map(a => a.src);
        return ["tambour", "victoire"].every(name => active.some(s => s.endsWith(`/sons/${name}.mp3`)));
      }), "tambour et victoire doivent jouer ensemble lors de la révélation");
    }
    await page.keyboard.press(key);
    const party = await partyOf(page);
    check(party.people.length === 3 && party.game.podiumShown && await next.isVisible() &&
      await next.evaluate(b => b === document.activeElement), key + " doit passer la cérémonie sans lancer une nouvelle soirée");
    check(await page.evaluate(() => podiumAudio.active.size === 0), key + " doit mettre tous les sons du podium en pause");
    check(await page.locator("#gpodium .p1 .av.kav-loop").count() === 1 &&
      await page.locator("#gpodium .kav-sing").count() === 0, "passer la cérémonie laisse seulement le gagnant en boucle douce");
  }
  await ctx.close();
});

test("Jeu : Terminer la soirée — podium avec bonus courage, puis tout repart à zéro", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa", "Tom"]);
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("karaoke-party"));
    const [g1, g2] = p.people.filter((x) => x.kind === "guest");
    p.game.mode = "show";
    p.game.scores = { me: 20, [g1.id]: 35, [g2.id]: 10 };
    p.game.jokers = { me: ["autre", "choix"], [g1.id]: ["autre"], [g2.id]: ["autre"] };
    localStorage.setItem("karaoke-party", JSON.stringify(p));
  });
  await page.reload();
  await page.waitForSelector("#screen");
  check((await page.locator("#rank-wrap .rank").count()) === 1 && /35/.test((await page.locator("#rank-wrap .rk-row").first().innerText())), "classement avant la fin attendu avec Léa 35");
  await openSettings(page);
  await page.click("#sheet-box [data-pend]");
  await page.waitForSelector(".ask.gwin");
  check(/Terminer la soirée \?/.test(await page.locator(".ask .win-h").innerText()) && /Les points et les jokers seront remis à zéro\./.test(await page.locator(".ask .win-sub").innerText()), "fenêtre « Terminer la soirée ? » avec son texte attendue : " + (await page.locator(".ask").innerText()).replace(/\n/g, " / "));
  check((await page.locator(".ask .ask-row .btn").allInnerTexts()).join(" | ") === "Non, continuer | Oui, terminer", "boutons « Non, continuer » et « Oui, terminer » attendus");
  check(await page.evaluate(() => document.activeElement === document.querySelector('.ask [data-ask="0"]')), "« Non, continuer » doit avoir le focus par défaut");
  await page.click('.ask [data-ask="1"]');
  // écran PODIUM (#33) : 3 marches, 1re au centre dans un cadre d'ampoules, couronne sur le 1er
  await page.waitForSelector("#gpodium .podium .pod-row");
  check((await page.locator("#gpodium .pod-title").innerText()) === "PODIUM" && (await page.locator("#gpodium .confetti").count()) > 0, "écran PODIUM avec confettis attendu");
  const cols = await page.locator("#gpodium .pod-col").evaluateAll((els) => els.map((e) => ({ pos: e.className.match(/p(\d)/)[1], name: e.querySelector(".step-name").textContent, pts: e.querySelector(".step-pts").textContent, crown: !!e.querySelector(".pod-crown"), bulbs: !!e.querySelector(".bulbs .step.s1"), step: e.querySelector(".step").className + " / " + e.querySelector(".step-medal").textContent })));
  // courage : +5 par joker non utilisé -> Léa 35+5=40, moi 20+10=30, Tom 10+5=15 ; ordre à l'écran : 2e, 1re, 3e
  check(cols.length === 3 && cols[0].name === "Toi" && cols[0].pts === "30" && cols[0].pos === "2" && cols[1].name === "Léa" && cols[1].pts === "40" && cols[1].pos === "1" && cols[1].crown && cols[1].bulbs && cols[2].name === "Tom" && cols[2].pts === "15" && cols[2].pos === "3" && !cols[2].crown, "podium avec bonus courage attendu : " + JSON.stringify(cols));
  check(/step s1.*1/.test(cols[1].step) && /step s2.*2/.test(cols[0].step) && /step s3.*3/.test(cols[2].step) && (await page.locator("#gpodium .bulbs .bulb").count()) > 0, "marches 1/2/3 avec médailles et ampoules autour de la 1re attendues : " + JSON.stringify(cols.map((c) => c.step)));
  const p = await partyOf(page);
  check(p.game.scores.me === 30 && Object.values(p.game.scores).includes(40), "bonus courage ajouté aux scores attendu : " + JSON.stringify(p.game.scores));
  await page.click('#gpodium [data-gpnew]');
  await until(async () => { const x = await partyOf(page); return x && !x.game && x.people.length === 1; }, 4000, "remise à zéro après « Nouvelle soirée »");
  await page.waitForSelector("#spot");
  check((await page.locator("#gpodium").count()) === 0, "l'écran PODIUM doit se fermer après « Nouvelle soirée »");
  check((await page.locator("#rank-wrap .rank").count()) === 0, "plus de classement après la remise à zéro");
  const reset = await partyOf(page);
  check(reset && !reset.game && reset.people.length === 1 && (await page.locator("#set-sum .avstack .av").count()) === 1, "tout repart à zéro (invités et jeu retirés)");
  await ctx.close();
});

test("Jeu : blind test et mystère masquent titre, artiste, pochette et « Ajouter à mes chansons » (hors catalogue) ; mystère révélé au vrai démarrage", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  const mk = (rebond) => {
    const p = {
      people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
      round: ["me"], done: [], seen: [], source: "cats", pls: [],
      cur: { p: "me", key: "halo|beyonce", id: null, title: "Halo", artist: "Beyoncé", year: 2008, style: "Pop", diff: 2, lang: "en", mood: "festif", art: "", link: "", from: "", special: "rebond", rebond },
      game: { mode: "delire", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 0 },
    };
    return p;
  };
  // 1) blind test : annonce plein écran, titre, artiste, pochette et bouton d'ajout cachés jusqu'au choix du gagnant
  await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), mk({ type: "blindtest", winner: null, ack: false }));
  await page.reload();
  await page.waitForSelector("#screen .anno-stage");
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "BLIND TEST", "blind test : annonce « BLIND TEST » attendue");
  check(!(await page.locator("#screen").innerText()).includes("Halo") && !(await page.locator("#screen .rtitle, #screen .rartist, #screen .bulbs, #screen [data-padd]").count()), "blind test : titre, artiste, pochette et bouton d'ajout cachés attendus");
  await page.click('#screen [data-gbwinner="g1"]');
  await until(async () => (await partyOf(page)).cur.rebond.winner === "g1", 3000, "gagnant du blind test");
  await page.waitForSelector("#screen .rtitle");
  check((await page.locator("#screen .rtitle").innerText()) === "Halo" && (await page.locator("#screen .rartist").innerText()) === "Beyoncé", "blind test : titre et artiste révélés après le gagnant");
  check(await page.evaluate(() => { const c = document.querySelector("#screen .bulbs .pic"); return !!c && c.querySelector("b").textContent === "H" && !c.querySelector("img"); }), "blind test : pochette révélée après le gagnant");
  check((await page.locator("#screen [data-padd]").count()) === 1, "blind test : bouton « Ajouter à mes chansons » de retour après le gagnant");
  // 8) mystère : annonce, puis résultat « Chanson mystère » (pochette « ? » et bouton d'ajout cachés) jusqu'au démarrage réel de la vidéo
  await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), mk({ type: "mystere", ack: false }));
  await page.reload();
  await page.waitForSelector("#screen .anno-stage");
  check((await page.locator("#screen .anno-stage .g-ann-title").innerText()) === "CHANSON MYSTÈRE" && !(await page.locator("#screen").innerText()).includes("Halo"), "mystère : annonce sans le titre attendue");
  await page.click("#screen [data-gack]");
  await page.waitForSelector("#screen .rtitle");
  check((await page.locator("#screen .rtitle").innerText()) === "Chanson mystère" && /Le titre apparaît au lancement de la vidéo\./.test(await page.locator("#screen .hintline").innerText()), "mystère : résultat « Chanson mystère » attendu");
  check(await page.evaluate(() => { const q = document.querySelector("#screen .bulbs .q"); return !!q && q.querySelector("use") && !document.querySelector("#screen .bulbs img"); }), "mystère : pochette « ? » masquée attendue");
  check((await page.locator("#screen [data-padd]").count()) === 0, "mystère : bouton « Ajouter à mes chansons » caché attendu");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  check((await page.locator("#screen .rtitle").innerText()) === "Chanson mystère" && (await page.locator("#screen [data-padd]").count()) === 0, "mystère : encore caché tant que la vidéo n'a pas démarré");
  await playerReady(page);
  await until(async () => (await partyOf(page)).cur && (await partyOf(page)).cur.rebond.revealed === true, 4000, "mystère révélé au vrai démarrage de la vidéo");
  check((await page.locator("#screen .rtitle").innerText()) === "Halo" && (await page.locator("#screen .rartist").innerText()) === "Beyoncé", "mystère : titre et artiste révélés au démarrage de la vidéo");
  check(await page.evaluate(() => { const c = document.querySelector("#screen .bulbs .pic"); return !!c && c.querySelector("b").textContent === "H" && !c.querySelector("img"); }), "mystère : pochette révélée au démarrage de la vidéo");
  check((await page.locator("#screen [data-padd]").count()) === 1, "mystère : bouton « Ajouter à mes chansons » réapparu au démarrage de la vidéo");
  await closePlayerSafe(page);
  await ctx.close();
});

test("Jeu : joker « Au choix » garde le défi et le rebondissement de la chanson remplacée", async ({ base }) => {
  // défi gardé
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
    await addGuests(page, ["Léa"]);
    await setRand(page, [0, 0, 0, 0.3, 0.5]);
    const first = await drawResult(page);
    check(first.defi === DEFIS_SCENE[8] && first.defiIdx === 8, "défi Scène initial attendu : " + JSON.stringify(first.defi));
    await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["choix"]; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
    await page.reload();
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-pjokers]");
    await page.waitForSelector(".gjokers .jc");
    await page.click('.gjokers .jc [data-gv="0"]');
    await page.waitForSelector(".glist .grow");
    const chosen = await page.locator(".glist .grow .g-name").first().innerText();
    await page.click('.glist .grow[data-gv="0"]');
    await until(async () => (await partyOf(page)).cur && (await partyOf(page)).cur.title === chosen, 4000, "chanson choisie");
    let p = await partyOf(page);
    check(p.cur.defi === first.defi && p.cur.defiIdx === first.defiIdx && p.cur.defiList === first.defiList && p.cur.special === "defi" && !p.cur.rebond, "le défi de la chanson remplacée doit être gardé : " + JSON.stringify(p.cur));
    check(p.game.seenDefis.scene.length === 0, "le défi gardé ne doit pas encore être consommé");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector(".gcard");
    check((await page.locator(".gcard .defi-text").innerText()) === first.defi, "la carte défi doit s'afficher aussi après « Au choix »");
    await page.click('.gcard [data-gv="ok"]');
    await page.waitForSelector("#player:not([hidden])");
    await playerReady(page);
    p = await partyOf(page);
    check(p.game.seenDefis.scene.includes(first.defiIdx) && p.game.last === "defi", "défi gardé consommé au démarrage de la vidéo");
    await closePlayerSafe(page);
    await ctx.close();
  }
  // rebondissement gardé
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
    await addGuests(page, ["Léa"]);
    await setMode(page, "delire");
    const first = await drawRebond(page, 0);
    check(first.rebond && first.rebond.type === "mystere", "rebondissement mystère initial attendu");
    await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["choix"]; p.cur.rebond.ack = true; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
    await page.reload();
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-pjokers]");
    await page.waitForSelector(".gjokers .jc");
    await page.click('.gjokers .jc [data-gv="0"]');
    await page.waitForSelector(".glist .grow");
    await page.click('.glist .grow[data-gv="0"]');
    await page.waitForTimeout(250);
    const p = await partyOf(page);
    check(p.cur.rebond && p.cur.rebond.type === "mystere" && p.cur.rebond.ack === true && p.cur.rebond.revealed !== true && p.cur.special === "rebond", "le rebondissement de la chanson remplacée doit être gardé : " + JSON.stringify(p.cur));
    check((await page.locator("#screen .rtitle").innerText()) === "Chanson mystère" && /Le titre apparaît au lancement de la vidéo\./.test(await page.locator("#screen .hintline").innerText()), "la chanson choisie reste mystère après « Au choix »");
    await ctx.close();
  }
});

test("Jeu : chanson abandonnée avant la vidéo (Autre chanson, Pas de version karaoké) — défi et vol sans effet", async ({ base }) => {
  // défi abandonné par « Autre chanson » : ni last, ni nb, ni seenDefis ; le même défi peut retomber
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
    await addGuests(page, ["Léa"]);
    await setRand(page, [0, 0, 0, 0.3, 0.5]);
    const first = await drawResult(page);
    check(first.defi === DEFIS_SCENE[8], "1er défi attendu");
    let p = await partyOf(page);
    check(p.game.last === "" && p.game.nb === 0 && p.game.seenDefis.scene.length === 0, "rien de consommé avant la vidéo");
    await page.click("#screen [data-pjokers]");
    await page.waitForSelector(".gjokers .jc");
    check((await page.locator(".gjokers .jc").count()) === 1 && (await page.locator('.gjokers .jfoot [data-gv="close"]').count()) === 1, "joker « Autre chanson » + Fermer attendus");
    await setRand(page, [0.99, 0.3, 0.5]);
    await page.click('.gjokers .jc [data-gv="0"]');
    await until(async () => { const x = await partyOf(page); return x.cur && x.cur.key !== first.key; }, 4000, "nouvelle chanson après le joker");
    p = await partyOf(page);
    check(p.game.last === "" && p.game.nb === 0 && p.game.seenDefis.scene.length === 0, "Autre chanson ne doit pas avancer last, nb ni seenDefis : " + JSON.stringify(p.game));
    check(p.cur.defi === first.defi && p.cur.defiIdx === first.defiIdx, "le tirage spécial rejoué depuis l'état d'avant doit redonner le même défi : " + JSON.stringify([p.cur.defi, first.defi]));
    await commitDraw(page);
    p = await partyOf(page);
    check(p.game.last === "defi" && p.game.nb === 1 && JSON.stringify(p.game.seenDefis.scene) === "[8]" && p.cur.committed === true, "défi seulement consommé au démarrage de la vidéo : " + JSON.stringify(p.game));
    await ctx.close();
  }
  // vol abandonné par « Pas de version karaoké » : le joker n'est pas volé
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" });
    await ctx.route("https://www.googleapis.com/youtube/**", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
    await addGuests(page, ["Léa"]);
    await setMode(page, "delire");
    let p = await partyOf(page);
    const gId = p.people.find((x) => x.kind === "guest").id;
    const before = JSON.stringify(p.game.jokers);
    const cur = await drawRebond(page, 6);
    check(cur.rebond && cur.rebond.type === "vol" && cur.rebond.from === gId, "vol de joker attendu");
    check(JSON.stringify((await partyOf(page)).game.jokers) === before, "le joker ne doit pas être volé avant la vidéo");
    await page.click("#screen [data-gack]");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#novideo:not([hidden])", { timeout: 6000 });
    p = await partyOf(page);
    check(JSON.stringify(p.game.jokers) === before && p.game.nb === 0 && p.game.last === "", "toujours aucun vol avant « Pas de version karaoké »");
    await page.click("#novideo [data-nvok]");
    await until(async () => { const x = await partyOf(page); return x.cur && x.cur.key !== cur.key; }, 5000, "autre chanson après « Pas de version karaoké »");
    p = await partyOf(page);
    check(JSON.stringify(p.game.jokers) === before && p.game.last === "" && p.game.nb === 0 && p.game.seenDefis.delire.length === 0, "« Pas de version karaoké » abandonne le vol et le rebond sans effet : " + JSON.stringify(p.game));
    await ctx.close();
  }
});

test("Jeu : fréquences — un seul hasard par chanson, rebond 1/5 puis défi 1/4 en Show, rebond 1/6 en Délire", async ({ base }) => {
  const cases = [
    ["show", 0.19, "rebond"], ["show", 0.2, "defi"], ["show", 0.449, "defi"], ["show", 0.45, "normal"], ["show", 0.99, "normal"],
    ["delire", 0.16, "rebond"], ["delire", 0.17, "defi"], ["delire", 0.99, "defi"],
  ];
  for (const [mode, x, want] of cases) {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
    await addGuests(page, ["Léa"]);
    if (mode === "delire") await setMode(page, "delire");
    await setRand(page, [0, 0, 0, x]);
    const cur = await drawResult(page);
    const got = cur.rebond ? "rebond" : cur.defi ? "defi" : "normal";
    check(got === want, mode + " avec hasard=" + x + " : " + want + " attendu, " + got + " obtenu : " + JSON.stringify(cur));
    await ctx.close();
  }
});

test("Jeu : rebondissements — l'annonce plein écran remplace le résultat tant que le rebond n'est pas réglé, puis « Lancer la vidéo »", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await setMode(page, "delire");
  let p = await partyOf(page);
  const gId = p.people.find((x) => x.kind === "guest").id;
  // tant que l'annonce est affichée, aucun bouton « Lancer la vidéo » : impossible de lancer la vidéo avant d'avoir réglé le rebond
  const noVideoYet = async (what) => {
    check((await page.locator("#screen [data-ytdraw]").count()) === 0 && (await page.locator("#screen .anno-stage").count()) === 1, what + " : l'annonce doit remplacer le résultat (pas de « Lancer la vidéo »)");
    check(await page.locator("#player").isHidden(), what + " : la vidéo ne doit pas démarrer");
  };
  const openedAndClose = async (what) => {
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])", { timeout: 4000 });
    await closePlayerSafe(page);
    await closeGainScreen(page);
    await page.waitForTimeout(250);
    await page.waitForSelector("#screen [data-pskip]");
    await page.evaluate(() => { const b = document.querySelector("#screen [data-pskip]"); if (b) b.click(); });
    await page.waitForSelector("#spot");
  };
  // mystère : OK d'abord
  let cur = await drawRebond(page, 0);
  await noVideoYet("mystère");
  await page.click("#screen [data-gack]");
  await openedAndClose("mystère validé");
  // roue de la fortune : la roue doit avoir tourné
  cur = await drawRebond(page, 5);
  await noVideoYet("roue");
  await setRand(page, [0]);
  await page.click("#screen [data-groue]");
  await until(async () => { const x = await partyOf(page); return x.cur && x.cur.rebond && x.cur.rebond.result; }, 4000, "roue tournée");
  await openedAndClose("roue tournée");
  // blind test : le gagnant doit être désigné
  cur = await drawRebond(page, 4);
  await noVideoYet("blind test");
  await page.click('#screen [data-gbwinner="' + gId + '"]');
  await until(async () => (await partyOf(page)).cur.rebond.winner === gId, 3000, "gagnant blind test désigné");
  await openedAndClose("blind test résolu");
  // cadeau : choisir le bénéficiaire
  cur = await drawRebond(page, 1);
  await noVideoYet("cadeau");
  await page.click("#screen [data-gcadeau]");
  await until(async () => (await partyOf(page)).cur.rebond.to, 3000, "bénéficiaire choisi");
  await openedAndClose("cadeau choisi");
  await ctx.close();
});

test("Jeu : gBtTimer annulé quand on désigne le gagnant ou qu'on quitte la soirée (plus de message « Extrait terminé »)", async ({ base }) => {
  const fast = () => { const o = window.setTimeout; window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms === 10000 ? 300 : ms, ...a); }; };
  // 1) désigner le gagnant du blind test pendant l'extrait de 10 s
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
    await addGuests(page, ["Léa"]);
    await setMode(page, "delire");
    await page.evaluate(fast);
    const req = [];
    page.on("request", (r) => { if (/api\.deezer\.com\/search/.test(r.url())) req.push(r.url()); });
    const cur = await drawRebond(page, 4);
    const p0 = await partyOf(page);
    const gId2 = p0.people.find((x) => x.kind === "guest").id;
    await page.click("#screen [data-gblisten]");
    await until(() => req.length > 0, 4000, "extrait de 10 s demandé");
    await page.waitForTimeout(120);
    await page.click('#screen [data-gbwinner="' + gId2 + '"]');
    await until(async () => (await partyOf(page)).cur.rebond.winner === gId2, 3000, "gagnant du blind test désigné");
    await page.waitForTimeout(700);
    check(!/Extrait terminé/.test(await page.locator("#toast .t-msg").innerText()), "« Extrait terminé » ne doit pas apparaître après le choix du gagnant : " + (await page.locator("#toast .t-msg").innerText()));
    await ctx.close();
  }
  // 2) quitter la soirée (l'annonce plein écran recouvre l'onglet : on passe par le clic de l'onglet dans la page)
  {
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
    await addGuests(page, ["Léa"]);
    await setMode(page, "delire");
    await page.evaluate(fast);
    const req = [];
    page.on("request", (r) => { if (/api\.deezer\.com\/search/.test(r.url())) req.push(r.url()); });
    await drawRebond(page, 4);
    await page.click("#screen [data-gblisten]");
    await until(() => req.length > 0, 4000, "extrait de 10 s demandé (quitter)");
    await page.waitForTimeout(120);
    await page.evaluate(() => document.querySelector("#t-tirage").click());
    await page.waitForSelector("#spot");
    await page.evaluate(() => document.querySelector("#set-open").click());
    await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
    await page.evaluate(() => document.querySelector("#sheet-box [data-pend]").click());
    await page.waitForSelector(".ask.gwin");
    await page.click('.ask [data-ask="1"]');
    await until(() => page.locator("#spot").isVisible(), 4000, "soirée terminée");
    await page.waitForTimeout(700);
    check(!/Extrait terminé/.test(await page.locator("#toast .t-msg").innerText()), "« Extrait terminé » ne doit pas apparaître après avoir quitté la soirée : " + (await page.locator("#toast .t-msg").innerText()));
    await ctx.close();
  }
});

test("Jeu : retirer une personne jusqu'à 1 garde party.game (jeu ignoré seul, repris à plusieurs)", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa", "Tom"]);
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); const gs = p.people.filter((x) => x.kind === "guest"); p.game.scores = { me: 25, [gs[0].id]: 10, [gs[1].id]: 5 }; p.game.jokers = { me: ["autre", "choix"], [gs[0].id]: ["autre"], [gs[1].id]: ["autre"] }; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen");
  let p = await partyOf(page);
  const guests = p.people.filter((x) => x.kind === "guest");
  await openSettings(page);
  await page.click('#sheet-box [data-psheet="people"]');
  await page.waitForSelector('#sheet-box[data-kind="party-people"]');
  for (const g of guests) { await page.click(`#sheet-box [data-prm="${g.id}"]`); await page.waitForTimeout(80); }
  check((await page.locator("#sheet-box .person").count()) === 1, "il ne doit rester que moi");
  p = await partyOf(page);
  check(p.people.length === 1 && p.game && p.game.scores.me === 25 && JSON.stringify(p.game.jokers.me) === '["autre","choix"]', "party.game et mes points/jokers doivent être gardés seul : " + JSON.stringify(p.game));
  await page.click("#sheet-box .sheet-foot [data-close]");
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  check((await page.locator("#sheet-box [data-pmode]").count()) === 0, "seul : pas de mode de soirée (jeu ignoré)");
  await closeSettings(page);
  check((await page.locator("#rank-wrap .rank").count()) === 0 && (await page.locator("#set-sum .pipmode").count()) === 0, "seul : ni classement ni mode dans le résumé");
  await setRand(page, [0, 0, 0]);
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  check((await page.locator("#screen [data-pagain]").count()) === 1 && (await page.locator("#screen [data-pjokers]").count()) === 0 && (await page.locator("#screen [data-pskip]").count()) === 0, "seul : « Autre chanson » à volonté, ni jokers ni « Passer son tour »");
  await singNow(page);
  p = await partyOf(page);
  check(p.game && p.game.scores.me === 25 && JSON.stringify(p.game.jokers.me) === '["autre","choix"]', "seul : aucun point ni joker ne bouge : " + JSON.stringify(p.game));
  await addGuests(page, ["Zoé"]);
  p = await partyOf(page);
  const zId = p.people.find((x) => x.name === "Zoé").id;
  check(p.game.scores.me === 25 && p.game.scores[zId] === 0 && JSON.stringify(p.game.jokers[zId]) === '["autre"]', "à plusieurs de nouveau : partie reprise, nouvel invité à 0 point et 1 joker : " + JSON.stringify(p.game));
  await page.waitForSelector("#rank-wrap .rank");
  check((await page.locator("#rank-wrap .rank").count()) === 1, "classement de retour à plusieurs");
  await openSettings(page);
  check((await page.locator("#sheet-box [data-pmode]").count()) === 3, "modes de soirée de retour à plusieurs");
  await closeSettings(page);
  await ctx.close();
});

test("Jeu : seul, « Autre chanson » garde le comportement d'avant #32 (pas de pioche dans tout le pool)", async ({ base }) => {
  const seed = { s1: SEED.s1, s3: SEED.s3 }; // deux ambiances différentes
  const { ctx, page } = await newPhone(base, seed, { ytKey: "" });
  await setRand(page, [0, 0, 0]);
  let cur = await drawResult(page);
  check(cur.title === "Dancing Queen", "1er tirage seul attendu sur Dancing Queen : " + cur.title);
  await setRand(page, []);
  await page.click("#screen [data-pagain]");
  await page.waitForTimeout(150);
  cur = (await partyOf(page)).cur;
  check(cur && cur.title === "Dancing Queen", "seul : « Autre chanson » ne doit pas piocher dans une autre ambiance (#32) : " + (cur && cur.title));
  await ctx.close();
});

test("Jeu : carte défi (#33) — pastille selon le mode, Bouclier seulement avec le joker, Échap revient au résultat", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await setMode(page, "delire");
  await setRand(page, [0, 0, 0, 0.5]);
  let cur = await drawResult(page);
  check(cur.defi && cur.defiList === "delire", "défi Délire attendu : " + JSON.stringify(cur));
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard.defi-win");
  check((await page.locator(".gcard .defi-kind").innerText()) === "Défi Délire" && (await page.locator(".gcard .defi-text").innerText()) === cur.defi && /\+20 points et un joker/.test(await page.locator(".gcard .defi-reward").innerText()), "carte défi Délire avec texte et +20 points et un joker attendue");
  check((await page.locator(".gcard [data-gv]").count()) === 1 && (await page.locator('.gcard [data-gv="shield"]').count()) === 0, "sans Bouclier en main, le bouton Bouclier doit être absent");
  await page.keyboard.press("Escape");
  await until(() => page.evaluate(() => !document.querySelector(".gcard")), 3000, "Échap ferme la carte défi");
  check(await page.locator("#player").isHidden() && (await page.locator("#screen.result .rtitle").innerText()) === cur.title, "Échap doit revenir au résultat sans lancer la vidéo");
  // avec un Bouclier : deux boutons, « C'est parti » et « Bouclier »
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["bouclier"]; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard.defi-win");
  const btns = await page.locator(".gcard [data-gv]").evaluateAll((els) => els.map((e) => ({ gv: e.dataset.gv, txt: e.innerText.trim(), main: e.classList.contains("main") })));
  check(btns.length === 2 && btns[0].gv === "ok" && /C'est parti/.test(btns[0].txt) && btns[0].main && btns[1].gv === "shield" && /Bouclier/.test(btns[1].txt) && !btns[1].main, "boutons « C'est parti » (principal) et « Bouclier » (secondaire) attendus : " + JSON.stringify(btns));
  await ctx.close();
});

test("Avatars : Points gagnés, chant à chaque page puis retour au repos", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
  await addGuests(page, ["Léa", "Tom"]);
  await page.evaluate(() => {
    const party = JSON.parse(localStorage.getItem("karaoke-party"));
    party.defiPending = { rows: party.people.slice(1).map(p => ({
      p, pts: 10, lines: [{ ic: "star", label: "Chantée", pts: 10 }],
      defiText: "Chante en dansant", defiKind: "scene", defiPending: true
    })) };
    localStorage.setItem("karaoke-party", JSON.stringify(party));
  });
  await page.reload();
  await page.click('.defi-result [data-gv="ok"]');
  const singing = page.locator("#ggain .av96.kav-sing");
  await singing.waitFor();
  await page.click("#ggain");
  check(await singing.count() === 1 && await page.locator("#ggain .pts-name").innerText() === "Tom", "le deuxième avatar chante aussi");
  await singing.waitFor({ state: "detached", timeout: 3800 });
  check(await page.locator("#ggain .av96").count() === 1, "retour au repos avant la fermeture de la page");
  await ctx.close();
});

test("Jeu : écran Points gagnés (#33) — fermeture automatique, joker perdu à 3, jamais pendant la vidéo", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["autre", "autre", "autre"]; p.game.last = "normal"; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen");
  await setRand(page, [0, 0, 0, 0.3, 0.5]); // défi Show sur Dancing Queen (jamais chantée) : 10 + 10 + 20 = 40
  const cur = await drawResult(page);
  check(cur.defi && cur.p === "me", "défi Show attendu");
  await openDrawPlayer(page);
  await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers");
  await page.waitForTimeout(300);
  check((await page.locator("#ggain").count()) === 0, "aucun écran de points pendant la vidéo");
  await closePlayerByEscape(page);
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  await page.click('.gcard.defi-result [data-gv="ok"]');
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  const txt = await page.locator("#ggain").innerText();
  check(await page.locator("#ggain .kav-sing").count() === 0, "pas de chant quand les animations sont réduites");
  check((await page.locator("#ggain .pts-big").innerText()) === "+40" && /Chantée/.test(txt) && /Défi réussi/.test(txt) && /Découverte/.test(txt), "écran +40 avec lignes de détail attendu : " + txt.replace(/\n/g, " / "));
  check(/Joker perdu : tu en as déjà 3/.test(txt), "pastille « Joker perdu : tu en as déjà 3 » attendue avec 3 jokers en main : " + txt.replace(/\n/g, " / "));
  // disparition toute seule après ~4 s, retour au Tirage avec le classement à jour
  await until(() => page.evaluate(() => !document.querySelector("#ggain")), 6000, "l'écran de points se ferme tout seul");
  await page.waitForSelector("#spot");
  check((await page.locator("#rank-wrap .rank").count()) === 1, "classement à jour après l'écran de points");
  await ctx.close();
});

test("Jeu : podium (#33) — 2 participants puis plus de 3 (4e et 5e en lignes dessous)", async ({ base }) => {
  // 2 participants : seulement 2 marches (2e à gauche, 1re au centre)
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem("karaoke-party"));
      const g = p.people.find((x) => x.kind === "guest");
      p.game.scores = { me: 25, [g.id]: 15 };
      localStorage.setItem("karaoke-party", JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await openSettings(page);
    await page.click("#sheet-box [data-pend]");
    await page.waitForSelector(".ask.gwin");
    await page.click('.ask [data-ask="1"]');
    await page.waitForSelector("#gpodium .pod-col");
    const cols = await page.locator("#gpodium .pod-col").evaluateAll((els) => els.map((e) => ({ pos: e.className.match(/p(\d)/)[1], name: e.querySelector(".step-name").textContent, step: e.querySelector(".step").className })));
    check(cols.length === 2 && cols[0].pos === "2" && cols[0].name === "Léa" && cols[1].pos === "1" && cols[1].name === "Toi" && !/s3/.test(cols.map((c) => c.step).join()), "2 marches attendues pour 2 participants : " + JSON.stringify(cols));
    await page.click("#gpodium [data-gpnew]");
    await until(async () => { const x = await partyOf(page); return x && !x.game && x.people.length === 1; }, 4000, "remise à zéro après le podium à 2");
    await ctx.close();
  }
  // télé agrandie 1920×1080 : la 3e marche est présentée centrée et entière, puis les 3 marches restent centrées et entières
  {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 1920, height: 1080 }, reducedMotion: "no-preference" });
    const people = [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }, { id: "g2", kind: "guest", name: "Tom", avatar: "lion", fond: "orange" }];
    await page.evaluate((party) => localStorage.setItem("karaoke-party", JSON.stringify(party)), { people, round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores: { me: 25, g1: 40, g2: 15 }, jokers: {}, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0, tours: 3, tour: 1, lastSaid: false } });
    await page.reload();
    await page.waitForSelector("#screen");
    await page.click("#set-open");
    await page.waitForSelector("#tvset:not([hidden])");
    await page.click("#tvset [data-pend]");
    await page.waitForSelector(".ask.gwin");
    await page.click('.ask [data-ask="1"]');
    await page.waitForSelector("#gpodium.pod-playing");
    const getP3 = () => page.evaluate(() => {
      const c = document.querySelector("#gpodium .p3"); if (!c) return null;
      const r = c.getBoundingClientRect(), iw = innerWidth, ih = innerHeight;
      return { op: +getComputedStyle(c).opacity, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, iw, ih };
    });
    let p3 = null;
    await until(async () => {
      p3 = await getP3();
      return !!p3 && p3.op > 0.95 && p3.w > 200 && p3.h > 200 && Math.abs(p3.cx - p3.iw / 2) < 8 && Math.abs(p3.cy - p3.ih * 0.54) < 12 && p3.l >= 0 && p3.t >= 0 && p3.r <= p3.iw + 1 && p3.b <= p3.ih + 1;
    }, 4000, "3e marche présentée centrée et entière à 1920×1080");
    check(!!p3 && p3.op > 0.95 && p3.w > 200 && p3.h > 200 && Math.abs(p3.cx - p3.iw / 2) < 8 && Math.abs(p3.cy - p3.ih * 0.54) < 12 && p3.l >= 0 && p3.t >= 0 && p3.r <= p3.iw + 1 && p3.b <= p3.ih + 1, "3e marche présentée centrée et entière à 1920×1080 : " + JSON.stringify(p3));
    await page.click("#gpodium .pod-title");
    await until(() => page.evaluate(() => { const g = document.querySelector("#gpodium"); return !!g && !g.classList.contains("pod-playing"); }), 3000, "cérémonie terminée");
    const fin = await page.evaluate(() => {
      const cols = [...document.querySelectorAll("#gpodium .pod-col")].map((c) => { const r = c.getBoundingClientRect(); return { cls: c.className, l: r.left, t: r.top, r: r.right, b: r.bottom, cx: (r.left + r.right) / 2 }; });
      return { cols, iw: innerWidth, ih: innerHeight };
    });
    const p1 = fin.cols.find((c) => / p1/.test(c.cls)), p2 = fin.cols.find((c) => / p2/.test(c.cls)), p3f = fin.cols.find((c) => / p3/.test(c.cls));
    const minL = Math.min(...fin.cols.map((c) => c.l)), maxR = Math.max(...fin.cols.map((c) => c.r)), minT = Math.min(...fin.cols.map((c) => c.t)), maxB = Math.max(...fin.cols.map((c) => c.b));
    check(fin.cols.length === 3 && !!p1 && !!p2 && !!p3f, "3 marches attendues sur le podium télé : " + JSON.stringify(fin.cols));
    check(minL >= 0 && minT >= 0 && maxR <= fin.iw + 1 && maxB <= fin.ih + 1, "les 3 marches entières dans l'écran 1920×1080 : " + JSON.stringify([minL, minT, maxR, maxB, fin.iw, fin.ih]));
    check(Math.abs(p1.cx - fin.iw / 2) < 2 && Math.abs((minL + maxR) / 2 - fin.iw / 2) < 2 && p2.cx < p1.cx && p3f.cx > p1.cx, "les 3 marches centrées à 1920×1080 : " + JSON.stringify([p2.cx, p1.cx, p3f.cx, minL, maxR]));
    await ctx.close();
  }
  // 5 participants : 3 marches + 4e et 5e en petites lignes
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa", "Tom", "Zoé", "Max"]);
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem("karaoke-party"));
      const gs = p.people.filter((x) => x.kind === "guest");
      p.game.scores = { me: 50, [gs[0].id]: 60, [gs[1].id]: 40, [gs[2].id]: 30, [gs[3].id]: 20 };
      p.game.jokers = { me: [], [gs[0].id]: [], [gs[1].id]: [], [gs[2].id]: [], [gs[3].id]: [] };
      localStorage.setItem("karaoke-party", JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await openSettings(page);
    await page.click("#sheet-box [data-pend]");
    await page.waitForSelector(".ask.gwin");
    await page.click('.ask [data-ask="1"]');
    await page.waitForSelector("#gpodium .pod-more");
    check((await page.locator("#gpodium .pod-col").count()) === 3 && (await page.locator("#gpodium .pod-more li").count()) === 2, "3 marches et 2 lignes pour 5 participants attendues");
    const more = await page.locator("#gpodium .pod-more li").allInnerTexts();
    check(more.length === 2 && /4e/.test(more[0]) && /Zoé/.test(more[0]) && /30/.test(more[0]) && /5e/.test(more[1]) && /Max/.test(more[1]) && /20/.test(more[1]), "4e et 5e en lignes dessous attendus : " + more.join(" | "));
    await ctx.close();
  }
});

test("Jeu : roue et annonces — aucun confetti dans le lecteur, rappel du défi discret", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await addGuests(page, ["Léa"]);
  await setRand(page, [0, 0, 0, 0.3, 0.5]);
  const cur = await drawResult(page);
  check(cur.defi, "défi attendu");
  await openDrawPlayer(page);
  await playerReady(page);
  const inside = await page.evaluate(() => ({
    confetti: document.querySelectorAll("#player .confetti").length,
    screens: document.querySelectorAll("#player #ggain, #player .gpodium, #player .anno-stage, #player .podium").length,
    defi: document.querySelector("#player .pvdefi:not([hidden]) .pvdefi-t").textContent,
    lab: document.querySelector("#player .pvdefi:not([hidden]) .pvdefi-lab").textContent,
  }));
  check(inside.confetti === 0 && inside.screens === 0, "aucun confetti ni écran du jeu dans #player : " + JSON.stringify(inside));
  check(inside.lab === "★ Défi" && inside.defi === cur.defi, "rappel du défi attendu dans le lecteur : " + JSON.stringify(inside));
  await closePlayerSafe(page);
  await ctx.close();
});

test("Mode télé : jokers (#33) — focus sur la première carte, Retour ferme, OK utilise", async ({ base }) => {
  const tv = await newPhone(base + "?tv=1", null, { ytKey: "" }, { viewport: { width: 960, height: 540 } });
  const page = tv.page, ctx = tv.ctx;
  await page.evaluate((seed) => {
    localStorage.setItem("karaoke-songs", JSON.stringify(seed));
    const party = {
      people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
      round: ["g1"], done: [], seen: ["dancing queen|abba"], source: "cats", pls: [],
      cur: { p: "g1", key: "dancing queen|abba", id: null, title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", art: "", link: "", from: "Léa", special: "normal" },
      game: { mode: "show", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre", "choix"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 0 },
    };
    localStorage.setItem("karaoke-party", JSON.stringify(party));
  }, SEED);
  await page.reload();
  await page.waitForSelector("#screen.result [data-pjokers]");
  await page.focus("#screen [data-pjokers]");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".jokertv-wrap .jokcard");
  const st = await page.evaluate(() => ({
    title: document.querySelector(".jv-title").textContent,
    cards: document.querySelectorAll(".jokcard").length,
    focusFirst: document.activeElement === document.querySelector(".jokcard"),
    hint: document.querySelector(".jv-hint").textContent,
    text: [...document.querySelectorAll(".jokcard")].map((c) => c.textContent).join(" | "),
  }));
  check(st.title === "Tes jokers · Léa" && st.cards === 2 && st.focusFirst && /OK pour utiliser/.test(st.hint) && /Retour pour fermer/.test(st.hint), "écran jokers télé attendu (focus sur la 1re carte) : " + JSON.stringify(st));
  check(/Autre chanson/.test(st.text) && /Tire une autre chanson/.test(st.text) && /Au choix/.test(st.text) && /Choisis parmi 3 chansons/.test(st.text), "noms et aides des jokers attendus : " + st.text);
  // Retour (Échap) ferme et redonne le focus au bouton Jokers
  await page.keyboard.press("Escape");
  await until(() => page.evaluate(() => !document.querySelector(".jokertv-wrap")), 3000, "Retour ferme les jokers");
  check(await page.evaluate(() => document.activeElement === document.querySelector("#screen [data-pjokers]")), "le focus doit revenir au bouton Jokers après Retour");
  // OK sur la 1re carte (Autre chanson) : joker consommé et nouvelle chanson ; seed inutile, il n'en reste qu'un « choix »
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.g1 = ["autre"]; p.game.last = "normal"; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen.result [data-pjokers]");
  await page.focus("#screen [data-pjokers]");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".jokertv-wrap .jokcard");
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0; });
  await page.keyboard.press("Enter");
  await until(async () => { const x = await JSON.parse(await page.evaluate(() => localStorage.getItem("karaoke-party"))); return x.game.jokers.g1.length === 0 && x.cur && x.cur.key !== "dancing queen|abba"; }, 5000, "joker utilisé à la télécommande (OK)");
  check((await page.locator(".jokertv-wrap").count()) === 0, "l'écran des jokers se ferme après utilisation");
  check((await page.locator("#screen .anno-stage, #screen.result").count()) >= 1, "retour au tirage/écran du jeu après le joker");
  await ctx.close();
});

test("Mode télé : carte « Défi réussi ? » — focus sur « Réussi », Retour ne ferme pas, OK répond", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", null, { ytKey: "cle-test" }, { viewport: { width: 960, height: 540 }, reducedMotion: "no-preference" });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
  });
  await page.evaluate(([seed, defiTxt]) => {
    localStorage.setItem("karaoke-songs", JSON.stringify(seed));
    const party = {
      people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
      round: ["me"], done: [], seen: ["dancing queen|abba"], source: "cats", pls: [],
      cur: { p: "me", key: "dancing queen|abba", id: null, title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", art: "", link: "", from: "", special: "defi", defi: defiTxt, defiList: "scene", defiIdx: 8 },
      game: { mode: "show", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 0 },
    };
    localStorage.setItem("karaoke-party", JSON.stringify(party));
  }, [SEED, DEFIS_SCENE[8]]);
  await page.reload();
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.click("#screen [data-ytdraw]");
  // carte défi avant la vidéo : OK la valide et lance le lecteur
  await page.waitForSelector(".gcard.defi-win");
  await page.click('.gcard.defi-win [data-gv="ok"]');
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test(await page.locator("#player iframe").getAttribute("src")), 8000, "vidéo karaoké choisie à la télé");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt à la télé");
  await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "start", 4000, "rideau « Prêt ? » à la télé");
  await page.keyboard.press("Enter");
  await until(async () => (await ytGet(page)).st === 1, 3000, "vidéo lancée à la télé");
  await ytSet(page, { t: 125, st: 1 });
  await until(() => partyOf(page).then((x) => !x.cur), 4000, "chanson comptée aux deux tiers à la télé");
  await closePlayerByEscape(page);
  await page.waitForSelector(".gcard.defi-result", { timeout: 3000 });
  const tvState = await page.evaluate(() => {
    const d = document.querySelector(".gcard.defi-result");
    const a = document.activeElement;
    return {
      focusOk: !!a && a.dataset.gv === "ok" && d.contains(a),
      focusTxt: a ? a.innerText.trim() : "",
      btns: [...d.querySelectorAll("[data-gv]")].map((e) => e.dataset.gv + ":" + e.innerText.trim()),
      q: d.querySelector(".win-h").textContent,
    };
  });
  check(tvState.focusOk && /Réussi/.test(tvState.focusTxt), "focus sur « Réussi » attendu à la télé : " + JSON.stringify(tvState));
  check(tvState.q === "Défi réussi ?" && tvState.btns.length === 2 && /^ok:Réussi/.test(tvState.btns[0]) && /^ko:Raté/.test(tvState.btns[1]), "question « Défi réussi ? » et boutons « Réussi » / « Raté » attendus : " + JSON.stringify(tvState));
  // Retour (Échap) ne répond pas : la carte reste ouverte et garde le focus
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check((await page.locator(".gcard.defi-result").count()) === 1, "Retour ne doit pas fermer la carte « Défi réussi ? »");
  const stillFocus = await page.evaluate(() => !!document.activeElement && document.activeElement.dataset.gv === "ok" && !!document.activeElement.closest(".gcard.defi-result"));
  check(stillFocus, "le focus doit rester sur « Réussi » après Retour");
  // OK répond « Réussi » : +40 et un joker, puis écran des points
  await page.keyboard.press("Enter");
  await page.waitForSelector("#ggain .pts-big", { timeout: 3000 });
  const gainTv = (await page.locator("#ggain").innerText()).replace(/\s+/g, " ");
  check((await page.locator("#ggain .pts-big").innerText()) === "+40" && /Défi réussi \+20/.test(gainTv), "écran +40 avec « Défi réussi +20 » attendu après OK sur « Réussi » : " + gainTv);
  const p = await partyOf(page);
  check(p.game.scores.me === 40 && p.game.jokers.me.length === 2, "« Réussi » à la télé : +40 et 2 jokers attendus : " + JSON.stringify(p.game));
  await ctx.close();
});

test("Jeu : vol de joker dont la cible n'est plus une participante — chanson normale, annonce jamais bloquée", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("karaoke-party"));
    p.cur = { p: "me", key: "dancing queen|abba", id: "s1", pl: "", wheel: "festif", title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", art: "", link: "", from: "", special: "rebond", rebond: { type: "vol", from: "g-disparu", joker: "autre", ack: false } };
    localStorage.setItem("karaoke-party", JSON.stringify(p));
  });
  await page.reload();
  await page.waitForSelector("#screen.result [data-ytdraw]", { timeout: 4000 });
  check((await page.locator("#screen .anno-stage").count()) === 0, "plus d'annonce vol bloquée sans bouton");
  check((await page.locator("#screen .rtitle").innerText()) === "Dancing Queen", "la chanson normale doit s'afficher");
  const p = await partyOf(page);
  check(!p.cur.rebond && p.cur.special === "normal", "le rebond vol doit devenir une chanson normale : " + JSON.stringify(p.cur));
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await ctx.close();
});

test("Jeu : carte défi (#33) — plus de carte ni de Bouclier une fois la vidéo vraiment démarrée", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await setRand(page, [0, 0, 0, 0.3, 0.5]);
  const cur = await drawResult(page);
  check(cur.defi && cur.p === "me", "défi attendu pour moi : " + JSON.stringify(cur));
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.game.jokers.me = ["bouclier"]; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload();
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard.defi-win");
  check((await page.locator('.gcard [data-gv="shield"]').count()) === 1, "Bouclier proposé avant le démarrage de la vidéo");
  await page.click('.gcard [data-gv="ok"]');
  await page.waitForSelector("#player:not([hidden])");
  await playerReady(page); // la vidéo démarre vraiment : la chanson est validée (committed)
  let p = await partyOf(page);
  check(p.cur.committed === true && p.cur.defi === cur.defi, "vidéo démarrée : défi validé : " + JSON.stringify(p.cur));
  await closePlayerSafe(page);
  await page.waitForSelector("#screen.result [data-ytdraw]");
  // relancer la vidéo de la même chanson : pas de carte défi, le Bouclier reste en main
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])", { timeout: 4000 });
  await page.waitForTimeout(150);
  check((await page.locator(".gcard").count()) === 0, "la carte défi ne doit pas remontrer après le démarrage réel de la vidéo");
  p = await partyOf(page);
  check(p.game.jokers.me.includes("bouclier"), "le Bouclier ne doit pas pouvoir être consommé à la relance : " + JSON.stringify(p.game.jokers));
  await ctx.close();
});

test("Jeu : carte défi après fermeture rapide du lecteur — plein écran tardif sans écran noir", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "no-preference" });
  const song1 = { p: "me", key: "dancing queen|abba", id: "s1", pl: "", wheel: "festif", title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", art: "", link: "https://www.youtube.com/watch?v=bbbbbbbbbb2", linkMine: true, from: "draw", special: "normal" };
  const defiTxt = "Chante comme le grand méchant d'un film, avec un rire diabolique entre les phrases.";
  const song2 = { p: "me", key: "le lion est mort ce soir|pow wow", id: "s2", pl: "", wheel: "festif", title: "Le Lion est mort ce soir", artist: "Pow Wow", year: 1992, style: "Variété française", diff: 1, lang: "fr", mood: "festif", art: "", link: "https://www.youtube.com/watch?v=bbbbbbbbbb2", linkMine: true, from: "draw", special: "defi", defi: defiTxt, defiList: "scene", defiIdx: 4 };
  const party = {
    people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
    round: [], done: [], cur: song1, seen: [], source: "cats", pls: [], started: new Date().toISOString(),
    game: { mode: "show", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 0 },
  };
  await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), party);
  await page.reload();
  await page.waitForSelector("#screen.result [data-ytdraw]");
  // le navigateur répond à requestFullscreen en retard : la promesse aboutit après la fermeture du lecteur
  await page.evaluate(() => {
    window.__fsDone = false;
    const orig = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = function () {
      const el = this;
      return new Promise((res, rej) => setTimeout(() => {
        let p; try { p = orig.call(el); } catch (e) { rej(e); return; }
        window.__fsDone = true;
        if (p && typeof p.then === "function") p.then(res, rej); else res();
      }, 400));
    };
  });
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await page.evaluate(() => closePlayer());
  await until(() => page.locator("#player").isHidden(), 4000, "lecteur fermé");
  await until(() => page.evaluate(() => window.__fsDone), 3000, "demande de plein écran traitée");
  await page.waitForTimeout(150);
  let st = await page.evaluate(() => ({ fs: document.fullscreenElement ? document.fullscreenElement.id : null, hidden: document.querySelector("#player").hidden, full: document.querySelector("#player").classList.contains("pl-full") }));
  check(st.hidden && !st.fs, "un #player caché ne doit pas rester en plein écran après la fermeture : " + JSON.stringify(st));
  check(!st.full, "la classe pl-full doit être retirée à la fermeture du lecteur");
  // chanson suivante à défi : la carte doit être peinte, pas cachée derrière un plein écran résiduel
  await page.evaluate((s2) => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.cur = s2; localStorage.setItem("karaoke-party", JSON.stringify(p)); party = p; showScreen(); renderParty(); }, song2);
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard.defi-win");
  await page.waitForTimeout(150);
  const card = () => page.evaluate(() => {
    const txt = document.querySelector(".gcard .defi-text");
    const r = txt.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { fs: document.fullscreenElement ? document.fullscreenElement.id : null, hidden: document.querySelector("#player").hidden, drawn: !!(el && el.closest(".gcard")), el: el ? el.tagName + "." + String(el.className).slice(0, 40) : null, txt: txt.textContent, vis: getComputedStyle(txt).visibility, op: getComputedStyle(txt).opacity, rect: [r.width, r.height] };
  });
  st = await card();
  check(st.hidden && !st.fs, "aucun plein écran résiduel à l'ouverture de la carte défi : " + JSON.stringify(st));
  check(st.txt === defiTxt && st.drawn && st.vis === "visible" && parseFloat(st.op) > 0.9 && st.rect[0] > 0 && st.rect[1] > 0, "la carte défi doit être visible et peinte au centre : " + JSON.stringify(st));
  // filet de sécurité : un #player caché resté en plein écran est sorti avant la fenêtre du jeu
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".gcard"));
  await page.evaluate((s1) => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.cur = s1; localStorage.setItem("karaoke-party", JSON.stringify(p)); party = p; showScreen(); renderParty(); }, song1);
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.click("#screen [data-ytdraw]");
  await until(() => page.evaluate(() => document.fullscreenElement === document.querySelector("#player")), 4000, "plein écran du lecteur");
  await page.evaluate(() => { document.querySelector("#player").hidden = true; });
  await page.evaluate((s2) => { const p = JSON.parse(localStorage.getItem("karaoke-party")); p.cur = s2; localStorage.setItem("karaoke-party", JSON.stringify(p)); party = p; showScreen(); renderParty(); }, song2);
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.evaluate(() => document.querySelector("#screen [data-ytdraw]").click());
  await page.waitForSelector(".gcard.defi-win");
  await until(() => page.evaluate(() => !document.fullscreenElement), 4000, "sortie du plein écran avant la carte défi");
  await page.waitForTimeout(150);
  st = await card();
  check(st.drawn && st.vis === "visible" && st.fs === null, "le filet de sécurité doit sortir d'un #player caché en plein écran avant la carte : " + JSON.stringify(st));
  await ctx.close();
});

test("Jeu : podium (#33) — bonus courage ajouté une seule fois, podium rouvert après rechargement", async ({ base }) => {
  // (1) courageDone déjà posé : pas de deuxième bonus
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem("karaoke-party"));
      const g = p.people.find((x) => x.kind === "guest");
      p.game.scores = { me: 20, [g.id]: 35 };
      p.game.jokers = { me: [], [g.id]: ["autre"] }; // +5 s'il n'était pas déjà donné : 35 -> 40 en cas de double ajout
      p.game.courageDone = true;
      localStorage.setItem("karaoke-party", JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await openSettings(page);
    await page.click("#sheet-box [data-pend]");
    await page.waitForSelector(".ask.gwin");
    await page.click('.ask [data-ask="1"]');
    await page.waitForSelector("#gpodium .pod-col");
    const p = await partyOf(page);
    check(p.game.scores.me === 20 && p.game.scores[p.people.find((x) => x.kind === "guest").id] === 35, "le bonus courage ne doit pas être ajouté deux fois : " + JSON.stringify(p.game.scores));
    const pts = await page.locator("#gpodium .step-pts").allInnerTexts();
    check(pts.includes("35") && !pts.includes("40") && pts.includes("20"), "podium avec les points déjà calculés attendu : " + pts.join(", "));
    await ctx.close();
  }
  // (2) rechargement avec podium ouvert : le podium revient, points inchangés, « Nouvelle soirée » remet à zéro
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem("karaoke-party"));
      const g = p.people.find((x) => x.kind === "guest");
      p.game.scores = { me: 30, [g.id]: 40 };
      p.game.jokers = { me: ["autre"], [g.id]: ["autre"] };
      p.game.courageDone = true; p.game.podiumShown = true;
      localStorage.setItem("karaoke-party", JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 4000 });
    const p = await partyOf(page);
    check(p.game.scores.me === 30 && p.game.scores[p.people.find((x) => x.kind === "guest").id] === 40, "rechargement avec podium ouvert : points inchangés : " + JSON.stringify(p.game.scores));
    await page.click("#gpodium [data-gpnew]");
    await until(async () => { const x = await partyOf(page); return x && !x.game && x.people.length === 1; }, 4000, "remise à zéro depuis le podium rouvert");
    check((await page.locator("#gpodium").count()) === 0 && (await page.locator("#spot").isVisible()), "retour au Tirage après « Nouvelle soirée »");
    await ctx.close();
  }
});

test("Jeu : blind test (#33) — la pastille revient à un état neutre « Extrait terminé » à la fin des 10 s", async ({ base }) => {
  const fast = () => { const o = window.setTimeout; window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms === 10000 ? 300 : ms, ...a); }; };
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await setMode(page, "delire");
  await page.evaluate(fast);
  await drawRebond(page, 4);
  await page.click("#screen [data-gblisten]");
  await page.waitForSelector("#screen .g-play.wave");
  check(/Extrait de 10 s en cours/.test(await page.locator("#screen .g-play").innerText()), "pastille « Extrait de 10 s en cours » attendue");
  await until(() => page.evaluate(() => { const b = document.querySelector("#screen .g-play"); return b && !b.classList.contains("wave") && /Extrait terminé/.test(b.innerText); }), 4000, "pastille remise à « Extrait terminé » sans ondes");
  check((await page.locator("#screen .g-play.wave").count()) === 0, "sans ondes animées après la fin");
  await ctx.close();
});

test("Mode télé : Options développeur (7 appuis sur À propos) et Réglages du jeu à la télécommande", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof:not([hidden])");
  check((await page.locator('#tvprof [data-tvprofrow="jeu"]').count()) === 0, "Réglages du jeu ne doit pas être visible sans options développeur");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "compte", "focus sur Compte attendu");
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "apropos", "focus sur À propos après 2 flèches bas");
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(60); }
  check((await page.evaluate(() => localStorage.getItem("karaoke-dev"))) === null && (await page.locator('#tvprof [data-tvprofrow="jeu"]').count()) === 0, "6 appuis sur À propos ne révèlent rien");
  await page.keyboard.press("Enter");
  await until(() => page.evaluate(() => localStorage.getItem("karaoke-dev") === "1"), 3000, "options développeur activées à la télécommande");
  await page.waitForSelector('#tvprof [data-tvprofrow="jeu"]');
  await page.waitForSelector("#tvprof .tvjrows");
  const fitJeu = await page.evaluate(() => { const p = document.querySelector("#tvprof"), l = p.querySelector(".tvs-left"), r = p.querySelector(".tvs-right"), f = p.querySelector(".tvs-foot"); return { cls: p.className, full: p.classList.contains("tvprof-full"), page: p.classList.contains("tvprof-page"), headInert: document.querySelector("header.top").inert && document.querySelector("nav.tabs").inert, sh: p.scrollHeight, ch: p.clientHeight, lsh: l ? l.scrollHeight : 0, lch: l ? l.clientHeight : 0, rsh: r ? r.scrollHeight : 0, rch: r ? r.clientHeight : 0, footOut: !!(f && f.getBoundingClientRect().bottom > p.getBoundingClientRect().bottom + 1), docSh: document.documentElement.scrollHeight, ih: innerHeight }; });
  check(fitJeu.full && !fitJeu.page && fitJeu.headInert && fitJeu.sh <= fitJeu.ch + 1 && !fitJeu.footOut && fitJeu.docSh <= fitJeu.ih + 1, "écran Réglages du jeu télé gardé en plein écran (ne tient pas avec bandeau à 960×540, contenu 464 px pour 416 disponibles), sans défilement de page : " + JSON.stringify(fitJeu));
  check(await page.evaluate(() => { const a = document.activeElement; return !!(a && a.dataset && a.dataset.gcstep === "defisShow:-1"); }), "focus sur le premier réglage du jeu attendu");
  const vals = () => page.evaluate(() => ["defisShow", "rebShow", "defisDelire", "rebDelire"].map((k) => document.querySelector('#tvprof [data-gckey="' + k + '"]').value));
  check(JSON.stringify(await vals()) === '["4","5","1","6"]', "valeurs par défaut attendues dans les champs télé : " + JSON.stringify(await vals()));
  check((await page.locator('#tvprof [data-gctoggle="suite"]').getAttribute("aria-pressed")) === "true" && /Oui/.test(await page.locator('#tvprof [data-gctoggle="suite"]').innerText()), "case « Jamais deux chansons spéciales d'affilée » cochée par défaut");
  // OK sur le bouton − sélectionné : décrémente Défis Show
  await page.keyboard.press("Enter");
  await until(() => page.evaluate(() => { const j = JSON.parse(localStorage.getItem("karaoke-jeu") || "{}"); return j.defisShow === 3; }), 3000, "Défis Show décrémenté à la télécommande");
  check((await vals())[0] === "3", "champ télé mis à jour après le pas à pas : " + JSON.stringify(await vals()));
  check(/Réglage enregistré sur cet appareil/.test(await page.locator("#tv-gc-msg").innerText()), "message d'enregistrement sur la télé attendu");
  // flèche bas : champ numérique focalisable, OK ouvre la saisie du clavier, Échap la ferme
  await page.keyboard.press("ArrowDown");
  check(await page.evaluate(() => { const a = document.activeElement; return !!(a && a.dataset && a.dataset.gckey === "defisShow" && a.tagName === "INPUT" && a.readOnly); }), "champ Défis Show focalisable attendu (verrouillé pour la télécommande)");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#saisie:not([hidden])", { timeout: 3000 });
  await page.keyboard.press("Escape");
  await until(() => page.locator("#saisie").isHidden(), 3000, "saisie télé fermée par Retour");
  check(await page.evaluate(() => { const a = document.activeElement; return !!(a && a.dataset && a.dataset.gckey === "defisShow"); }), "focus rendu au champ Défis Show");
  // case et bouton par défaut
  await page.click('#tvprof [data-gctoggle="suite"]');
  check((await page.locator('#tvprof [data-gctoggle="suite"]').getAttribute("aria-pressed")) === "false" && /Non/.test(await page.locator('#tvprof [data-gctoggle="suite"]').innerText()), "bascule « Non » attendue sur la télé");
  check((await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-jeu")).suite)) === false, "case enregistrée sur l'appareil");
  await page.click("#tvprof [data-gcreset]");
  check(JSON.stringify(await vals()) === '["4","5","1","6"]' && (await page.locator('#tvprof [data-gctoggle="suite"]').getAttribute("aria-pressed")) === "true", "retour aux valeurs par défaut attendu sur la télé : " + JSON.stringify(await vals()));
  await page.waitForTimeout(200);
  await ctx.close();
});

// ---------- Fin de soirée (#99) : 3 ou 5 tours, puis podium automatique ----------
async function toursSkip(page) {
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  await page.click("#screen [data-pskip]");
  await until(() => page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party") || "null"); return p && !p.cur; }), 3000, "tour passé");
}
async function toursPlayOne(page) {
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  await singNow(page);
}
const toursPill = async (page) => {
  const e = page.locator("#tour-home .tour-pill, #rank-wrap .rank-title .tour-pill");
  return (await e.count()) ? (await e.first().innerText()).replace(/\s+/g, " ").trim() : "";
};

test("Tours : fin automatique après 3 tours", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux (ni défi ni rebondissement)
  check((await toursPill(page)) === "Tour 1 sur 3", "« Tour 1 sur 3 » attendu sur l'accueil au départ : " + (await toursPill(page)));
  check((await page.locator("#tour-home .tour-pill").count()) === 1 && (await page.locator("#rank-wrap").isHidden()), "sans classement (scores à 0), l'étiquette est au-dessus du disque");
  await toursPlayOne(page);
  check((await toursPill(page)) === "Tour 1 sur 3", "toujours « Tour 1 sur 3 » après la 1re chanson : " + (await toursPill(page)));
  check((await page.locator("#rank-wrap .rank-title .tour-pill").count()) === 1 && (await page.locator("#tour-home").isHidden()), "avec le classement, l'étiquette est dans le titre du classement");
  await toursPlayOne(page);
  check((await toursPill(page)) === "Tour 2 sur 3", "« Tour 2 sur 3 » attendu après le 1er tour : " + (await toursPill(page)));
  await toursPlayOne(page);
  check((await toursPill(page)) === "Tour 2 sur 3", "toujours « Tour 2 sur 3 » au milieu du 2e tour : " + (await toursPill(page)));
  check((await page.locator(".ask.last-tour").count()) === 0, "l'annonce « Dernier tour ! » ne doit pas apparaître avant le dernier tour");
  await toursPlayOne(page);
  check((await toursPill(page)) === "Dernier tour", "« Dernier tour » attendu après le 2e tour : " + (await toursPill(page)));
  check((await page.locator(".ask.last-tour").count()) === 1, "annonce « Dernier tour ! » attendue au début du dernier tour");
  const ann = (await page.locator(".ask.last-tour").innerText()).replace(/\s+/g, " ");
  check(/Dernier tour\s*!/.test(ann) && /Chacun chante encore une fois, puis place au podium\./.test(ann), "texte de l'annonce attendu : " + ann);
  // fermeture automatique au bout de 3 s
  await page.waitForTimeout(3300);
  check((await page.locator(".ask.last-tour").count()) === 0, "l'annonce « Dernier tour ! » se ferme toute seule après 3 s");
  await toursPlayOne(page);
  check((await toursPill(page)) === "Dernier tour", "« Dernier tour » pendant le dernier tour : " + (await toursPill(page)));
  check((await page.locator(".ask.last-tour").count()) === 0, "l'annonce ne revient pas pendant le dernier tour");
  check((await page.locator("#gpodium").count()) === 0, "pas de podium avant la dernière chanson");
  // dernière chanson : fermeture de l'écran de points puis podium tout seul, bonus courage une seule fois
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  await openDrawPlayer(page); await playerReady(page);
  await ytSet(page, { t: 125, st: 1 });
  await until(() => page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party") || "null"); return p && !p.cur; }), 4000, "dernière chanson comptée");
  await closePlayerByEscape(page);
  await page.waitForSelector("#ggain", { timeout: 4000 });
  const avant = await page.evaluate(() => {
    document.querySelector("#ggain").click();
    const p = JSON.parse(localStorage.getItem("karaoke-party"));
    return { scores: { ...p.game.scores }, jokers: Object.fromEntries(p.people.map((x) => [x.id, (p.game.jokers[x.id] || []).length])), courage: !!p.game.courageDone, tour: p.game.tour };
  });
  check(avant.tour === 3 && !avant.courage, "dernier tour (3) sans bonus courage avant le podium : " + JSON.stringify(avant));
  await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 5000 });
  const apres = await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); return { scores: { ...p.game.scores }, courage: !!p.game.courageDone, podium: !!p.game.podiumShown }; });
  check(apres.courage && apres.podium, "bonus courage et podium enregistrés à la fin du dernier tour");
  for (const id of Object.keys(avant.scores)) check(apres.scores[id] === avant.scores[id] + 5 * avant.jokers[id], "bonus courage (+5 par joker restant) attendu une fois pour " + id + " : " + JSON.stringify([avant, apres]));
  await page.reload();
  await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 5000 });
  const apres2 = await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party")); return { scores: { ...p.game.scores }, annonce: document.querySelectorAll(".ask.last-tour").length }; });
  check(JSON.stringify(apres2.scores) === JSON.stringify(apres.scores) && apres2.annonce === 0, "rechargement sur le podium : pas de second bonus courage ni d'annonce : " + JSON.stringify(apres2));
  await ctx.close();
});

test("Tours : passer son tour compte", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux
  await toursSkip(page);
  check((await toursPill(page)) === "Tour 1 sur 3", "après 1 « Passer son tour » : toujours le tour 1 : " + (await toursPill(page)));
  await toursSkip(page);
  check((await toursPill(page)) === "Tour 2 sur 3", "le tour avance après « Passer son tour » de tout le monde : " + (await toursPill(page)));
  await toursSkip(page); await toursSkip(page);
  check((await toursPill(page)) === "Dernier tour", "« Dernier tour » après 2 tours passés : " + (await toursPill(page)));
  check((await page.locator(".ask.last-tour").count()) === 1, "annonce « Dernier tour ! » attendue");
  await page.click(".ask.last-tour");
  check((await page.locator(".ask.last-tour").count()) === 0, "l'annonce se ferme à un appui");
  await toursSkip(page);
  check((await page.locator("#gpodium").count()) === 0, "pas de podium au milieu du dernier tour");
  await toursSkip(page);
  await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 5000 });
  const p = await partyOf(page);
  check(p.game.tour === 3 && p.game.courageDone === true && p.game.podiumShown === true, "fin après 3 tours passés : " + JSON.stringify({ tour: p.game.tour, courage: p.game.courageDone, podium: p.game.podiumShown }));
  check(p.people.every((x) => p.game.scores[x.id] === 5 * (p.game.jokers[x.id] || []).length), "aucun point de chant, seulement le bonus courage (+5 par joker restant) : " + JSON.stringify(p.game.scores));
  await ctx.close();
});

test("Tours : 5 tours et changement en cours", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux
  await openSettings(page);
  check((await page.locator("#sheet-box [data-ptours]").count()) === 2, "2 boutons de durée attendus");
  check((await page.locator('#sheet-box [data-ptours="3"]').getAttribute("aria-pressed")) === "true" && /3 tours/.test(await page.locator('#sheet-box [data-ptours="3"]').innerText()), "3 tours sélectionné par défaut");
  check(/Durée de la soirée/.test(await page.locator("#sheet-box").innerText()) && /Après le dernier tour, place au podium\./.test(await page.locator("#sheet-box .help").last().innerText()), "rubrique « Durée de la soirée » et aide attendues");
  await page.click('#sheet-box [data-ptours="5"]');
  check((await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).game.tours)) === 5, "5 tours enregistré");
  check((await page.locator('#sheet-box [data-ptours="5"]').getAttribute("aria-pressed")) === "true" && (await page.locator('#sheet-box [data-ptours="3"]').getAttribute("aria-pressed")) === "false", "la feuille se met à jour après le choix");
  await closeSettings(page);
  check((await toursPill(page)) === "Tour 1 sur 5", "« Tour 1 sur 5 » attendu : " + (await toursPill(page)));
  for (let i = 0; i < 6; i++) await toursSkip(page);
  check((await toursPill(page)) === "Tour 4 sur 5", "après 3 tours, « Tour 4 sur 5 » : " + (await toursPill(page)));
  check((await page.locator("#gpodium").count()) === 0 && (await page.locator(".ask.last-tour").count()) === 0, "au tour 3 sur 5, ni podium ni annonce");
  await toursSkip(page); // début du tour 4
  check((await toursPill(page)) === "Tour 4 sur 5", "toujours « Tour 4 sur 5 » au milieu du 4e tour : " + (await toursPill(page)));
  await openSettings(page);
  check((await page.locator('#sheet-box [data-ptours="5"]').getAttribute("aria-pressed")) === "true", "5 tours sélectionné dans la feuille");
  await page.click('#sheet-box [data-ptours="3"]');
  check((await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).game.tours)) === 3, "3 tours enregistré en cours de soirée");
  await closeSettings(page);
  check((await toursPill(page)) === "Dernier tour", "en repassant à 3 tours au tour 4, étiquette « Dernier tour » : " + (await toursPill(page)));
  await toursSkip(page);
  await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 5000 });
  const p = await partyOf(page);
  check(p.game.tour === 4 && p.game.tours === 3, "la soirée se termine à la fin du tour 4 (sans 5e tour) : " + JSON.stringify({ tour: p.game.tour, tours: p.game.tours }));
  await ctx.close();
});

test("Tours : changement de durée après un tour fini", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux
  await openSettings(page);
  await page.click('#sheet-box [data-ptours="5"]');
  await closeSettings(page);
  for (let i = 0; i < 8; i++) await toursSkip(page); // 4 tours terminés (5 tours prévus)
  check((await toursPill(page)) === "Dernier tour", "au début du 5e tour (5 sur 5), « Dernier tour » attendu : " + (await toursPill(page)));
  check((await page.locator(".ask.last-tour").count()) === 1, "annonce « Dernier tour ! » au début du 5e tour");
  await page.click(".ask.last-tour");
  check((await page.locator("#gpodium").count()) === 0 && (await partyOf(page)).game.tour === 4, "4 tours joués, pas encore de podium");
  await openSettings(page);
  check((await page.locator('#sheet-box [data-ptours="5"]').getAttribute("aria-pressed")) === "true", "5 tours sélectionné dans la feuille");
  await page.click('#sheet-box [data-ptours="3"]');
  await closeSettings(page);
  // le tour 4 est déjà fini et on est passé à 3 tours : podium automatique à la fermeture de la feuille, sans nouveau tirage
  await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 5000 });
  const p = await partyOf(page);
  check(p.game.tour === 4 && p.game.tours === 3 && p.game.podiumShown === true && !p.cur, "podium à la fermeture de la feuille, sans 5e tour : " + JSON.stringify({ tour: p.game.tour, tours: p.game.tours, podium: p.game.podiumShown, cur: p.cur }));
  check((await page.locator("#screen.result").count()) === 0, "aucun tirage suivant ne doit ouvrir un tour de trop");
  await ctx.close();
});

test("Tours : Tranquille sans limite", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux
  await setMode(page, "tranquille");
  await openSettings(page);
  check(/Mode de soirée/.test(await page.locator("#sheet-box").innerText()), "mode de soirée présent");
  check((await page.locator("#sheet-box [data-ptours]").count()) === 0 && !/Durée de la soirée/.test(await page.locator("#sheet-box").innerText()), "pas de rubrique « Durée de la soirée » en Tranquille");
  await closeSettings(page);
  check((await page.locator("#tour-home").isHidden()) && (await page.locator(".tour-pill").count()) === 0, "aucune étiquette de tour en Tranquille");
  for (let i = 0; i < 8; i++) {
    await toursSkip(page);
    check((await page.locator(".ask.last-tour").count()) === 0, "aucune annonce « Dernier tour ! » en Tranquille (tour " + (i + 1) + ")");
  }
  check((await page.locator("#gpodium").count()) === 0 && (await page.locator("#spot").isVisible()), "pas de podium après 4 tours en Tranquille");
  const p = await partyOf(page);
  check(p.game && p.game.mode === "tranquille" && p.game.tour === 4 && p.game.podiumShown !== true, "4 tours joués sans fin : " + JSON.stringify({ mode: p.game.mode, tour: p.game.tour }));
  await ctx.close();
});

test("Tours : rechargement au milieu du dernier tour", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "" });
  await addGuests(page, ["Léa"]);
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux
  for (let i = 0; i < 4; i++) await toursSkip(page);
  check((await page.locator(".ask.last-tour").count()) === 1, "annonce « Dernier tour ! » au début du dernier tour");
  await page.click(".ask.last-tour");
  await toursSkip(page); // 1re personne du dernier tour
  const avant = await partyOf(page);
  check(avant.game.tour === 3 && avant.round.length === 1 && avant.game.lastSaid === true, "au milieu du dernier tour, annonce déjà dite : " + JSON.stringify({ tour: avant.game.tour, round: avant.round, lastSaid: avant.game.lastSaid }));
  check((await toursPill(page)) === "Dernier tour", "étiquette « Dernier tour » avant rechargement");
  await page.reload();
  await page.waitForSelector("#spot");
  await setRand(page, []); // tirages normaux après rechargement (le hasard n'est pas gardé d'une page à l'autre)
  check((await page.locator("#tour-home:not([hidden]) .tour-pill").count()) === 1 && /Dernier tour/.test(await page.locator("#tour-home .tour-pill").innerText()), "étiquette « Dernier tour » toujours là après rechargement");
  check((await page.locator(".ask.last-tour").count()) === 0, "l'annonce « Dernier tour ! » ne revient pas après rechargement");
  check((await page.locator("#gpodium").count()) === 0, "la soirée continue après rechargement");
  await toursSkip(page);
  await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 5000 });
  const p = await partyOf(page);
  check(p.game.podiumShown === true && p.game.tour === 3, "podium après la fin du dernier tour : " + JSON.stringify({ tour: p.game.tour, podium: p.game.podiumShown }));
  await ctx.close();
});

test("Tours : télé, ligne « Durée de la soirée » au clavier", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", null, { ytKey: "" }, { viewport: { width: 960, height: 540 } });
  await page.evaluate((seed) => {
    localStorage.setItem("karaoke-songs", JSON.stringify(seed));
    const party = {
      people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
      round: [], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString(),
      game: { mode: "show", scores: { me: 10, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 1 },
    };
    localStorage.setItem("karaoke-party", JSON.stringify(party));
  }, SEED);
  await page.reload();
  await page.waitForSelector("#spot");
  check(await page.evaluate(() => document.documentElement.classList.contains("tv")), "mode télé attendu");
  check((await toursPill(page)) === "Tour 1 sur 3", "étiquette « Tour 1 sur 3 » sur l'accueil télé : " + (await toursPill(page)));
  await page.click("#set-open");
  await page.waitForSelector("#tvset:not([hidden])");
  const secs = (await page.locator("#tvset .tvset-h3").allInnerTexts()).map((s) => s.toLowerCase());
  check(secs.join("|") === "qui chante ?|chansons|filtres avancés|ambiance|mode de soirée|durée de la soirée", "sections de la page unique en soirée (Qui chante ?, Chansons, Filtres avancés / Ambiance, Mode de soirée, Durée de la soirée) : " + JSON.stringify(secs));
  const toursBtns = await page.locator('#tvset [data-tvset-act^="tours:"]').evaluateAll((els) => els.map((e) => ({ v: e.dataset.tvsetAct, on: e.classList.contains("on"), txt: e.innerText.trim(), press: e.getAttribute("aria-pressed") })));
  check(toursBtns.length === 2 && toursBtns[0].v === "tours:3" && toursBtns[0].on && toursBtns[0].press === "true" && toursBtns[0].txt === "3 tours" && toursBtns[1].v === "tours:5" && !toursBtns[1].on && toursBtns[1].txt === "5 tours", "pilules 3 tours / 5 tours attendues : " + JSON.stringify(toursBtns));
  await page.focus('#tvset [data-tvset-act="tours:3"]');
  await page.keyboard.press("ArrowRight");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "tours:5", "flèche droite : 5 tours");
  await page.keyboard.press("Enter");
  await until(() => page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).game.tours === 5), 3000, "5 tours choisis à la télécommande");
  check((await page.locator('#tvset [data-tvset-act="tours:5"]').getAttribute("class")).includes("on") && (await page.locator('#tvset [data-tvset-act="tours:5"]').getAttribute("aria-pressed")) === "true", "5 tours coché et mis à jour");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "tours:5", "le focus reste sur « 5 tours »");
  // Passer en Tranquille : la section Durée de la soirée disparaît, le focus reste sur Tranquille
  await page.focus('#tvset [data-tvset-act="mode:tranquille"]');
  await page.keyboard.press("Enter");
  await until(() => page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).game.mode === "tranquille"), 3000, "mode Tranquille choisi");
  await page.waitForTimeout(150);
  check((await page.locator('#tvset [data-tvset-act^="tours:"]').count()) === 0 && (await page.locator('#tvset .tvset-h3', { hasText: "Durée de la soirée" }).count()) === 0, "la section Durée de la soirée disparaît en Tranquille");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "mode:tranquille" && (await page.locator('#tvset [data-tvset-act="mode:tranquille"]').getAttribute("aria-pressed")) === "true", "focus et choix restent sur Tranquille");
  await ctx.close();
});

test("Animation du tirage : un appui ou une touche la passe tout de suite", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; }); // tirages normaux (ni défi ni rebondissement) pour ce test
  await page.click("#spot");
  await page.waitForSelector("#screen .anim-hint");
  const wheel = page.locator("#screen .wheelbox");
  check((await wheel.locator(".disco-bar").count()) > 0 && (await wheel.locator('.disco-pointer').count()) === 1, "couronne Disco et pointeur fixe attendus pendant l'animation");
  check((await wheel.locator(".disco-label").count()) === 0, "les quartiers des ambiances doivent être sans texte");
  const roueLabels = await page.locator("#screen .sr").innerText();
  check(roueLabels === "Ça danse, Ça envoie, Émotion", "la roue des ambiances liste seulement les 3 ambiances : " + roueLabels);
  check(/Touche l'écran pour passer/.test(await page.locator("#screen").innerText()), "indication pour passer l'animation absente");
  const t0 = Date.now();
  await page.click("#screen");
  await page.waitForSelector("#screen.result", { timeout: 2500 });
  check(Date.now() - t0 < 2000, "le clic devrait passer l'animation tout de suite");
  check((await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur && JSON.parse(localStorage.getItem("karaoke-party")).cur.title)) !== undefined, "résultat non enregistré après saut");
  // avec la barre Espace
  await goHome(page);
  await page.click("#spot");
  await page.waitForSelector("#screen .anim-hint");
  const t1 = Date.now();
  await page.keyboard.press("Space");
  await page.waitForSelector("#screen.result", { timeout: 2500 });
  check(Date.now() - t1 < 2000, "Espace devrait passer l'animation tout de suite");
  // à plusieurs : roue des participants + roue des ambiances + titres, tout passe d'un appui
  await goHome(page);
  await openSettings(page);
  await page.click('#sheet-box [data-psheet="people"]');
  await page.waitForSelector('#sheet-box[data-kind="party-people"]');
  await page.fill("#p-guest", "Léa"); await page.click("[data-pguest]");
  await page.click("#sheet-box .sheet-foot [data-close]");
  await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  await closeSettings(page);
  await page.click("#spot");
  await page.waitForSelector("#screen .anim-hint");
  const t2 = Date.now();
  await page.click("#screen");
  await page.waitForSelector("#screen.result", { timeout: 3000 });
  check(Date.now() - t2 < 2500, "à plusieurs, l'appui devrait passer toute l'animation");
  // sans appui : l'animation dure en entier (roue 6,5 s + gagnant 1,7 s, puis 26 titres puis le gagnant sur 6,5 s et gagnant ~1,3 s)
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("karaoke-party")); p.cur = null; p.people = [p.people[0]]; p.seen = []; p.done = []; p.round = []; localStorage.setItem("karaoke-party", JSON.stringify(p));
    // trois chansons par ambiance pour que le défilement des titres ait bien lieu (≥ 3 chansons)
    const s = JSON.parse(localStorage.getItem("karaoke-songs"));
    s.a1 = { title: "Chanson festive", artist: "Test", year: 2000, style: "Pop", diff: 2, lang: "fr", mood: "festif", fav: false, sung: 0, added: "2026-01-07" };
    s.a2 = { title: "Chanson énergique", artist: "Test", year: 2001, style: "Rock", diff: 2, lang: "fr", mood: "energie", fav: false, sung: 0, added: "2026-01-08" };
    s.a3 = { title: "Chanson douce", artist: "Test", year: 2002, style: "Pop", diff: 2, lang: "fr", mood: "doux", fav: false, sung: 0, added: "2026-01-09" };
    localStorage.setItem("karaoke-songs", JSON.stringify(s));
  });
  await page.reload();
  await page.waitForSelector("#spot");
  const t3 = Date.now();
  await page.click("#spot");
  // Mesurer à chaque image, sans attendre la fin de l'effet d'apparition.
  await page.waitForFunction(() => document.querySelector("#screen .wwin .wemo"), null, { timeout: 16000 });
  const moodStart = await page.evaluate(() => performance.now());
  await page.waitForFunction(() => !document.querySelector("#screen .wwin .wemo"), null, { timeout: 4000 });
  const moodDuration = Math.round(await page.evaluate(() => performance.now()) - moodStart);
  check(moodDuration >= 1400 && moodDuration < 2400, "le panneau des ambiances doit rester environ 1700 ms, pas 3000 (" + moodDuration + " ms)");
  await page.waitForSelector("#screen .drum", { timeout: 16000 });
  check((await page.locator("#screen .anim-hint").count()) === 1, "indication pour passer l'animation absente du défilement des titres");
  await page.waitForSelector("#screen .drum.winner", { timeout: 16000 });
  check(/Et ce sera…/.test(await page.locator("#screen .drum.winner .lab").innerText()), "libellé « Et ce sera… » attendu sur le gagnant");
  await page.waitForSelector("#screen.result", { timeout: 12000 });
  const duree = Date.now() - t3;
  check(duree >= 12000 && duree < 30000, "durées de l'animation ralentie attendues (" + duree + " ms)");
  const amp = await page.locator("#screen .bulbs .bulb").first().evaluate((e) => ({ nom: getComputedStyle(e).animationName, duree: getComputedStyle(e).animationDuration }));
  check(amp.nom === "bulbBlink" && amp.duree === "1.2s", "les ampoules de la pochette devraient clignoter en 1,2 s : " + JSON.stringify(amp));
  await ctx.close();
});

test("Disco : grand groupe, nom complet à midi et deux ambiances disponibles", async ({ base }) => {
  const seed = { s1: SEED.s1, s3: SEED.s3 };
  const { ctx, page } = await newPhone(base, seed, null, { reducedMotion: "no-preference" });
  const name = "Alexandrine <Lumière> & compagnie";
  await page.evaluate((name) => {
    const p = JSON.parse(localStorage.getItem("karaoke-party"));
    p.people.push(...Array.from({ length: 11 }, (_, i) => ({
      id: "g" + i, kind: "guest", name: i === 10 ? name : "Participant " + i, avatar: "lapine"
    })));
    localStorage.setItem("karaoke-party", JSON.stringify(p));
  }, name);
  await page.reload();
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; });
  await page.click("#spot");
  const board = page.locator("#screen .wheelbox");
  await board.waitFor();
  check(await board.locator(".disco-slice").count() === 12, "chaque participant doit garder son quartier");
  check(await board.locator(".disco-label").count() === 0, "les quartiers des participants doivent être sans texte");
  check(await board.locator(".disco-face svg").count() > 0, "les personnages dessinés sont repris dans les quartiers");
  await board.locator(".wwin").waitFor({ timeout: 16000 });
  check(await board.locator(".wwin .av.kav-sing .kav-pose").count() === 1, "le participant choisi chante dans le panneau");
  check(await board.locator(".wwin .av").evaluate(el => el.offsetWidth === 64 && el.offsetHeight === 64), "avatar du gagnant de 64 px sur téléphone");
  check(await board.locator(".wwin b").textContent() === name, "le prénom complet doit s'afficher comme du texte");
  const aligned = await board.locator(".disco-face.is-winner").evaluate((face) => {
    const m = face.getCTM();
    const pointer = face.closest(".wheelbox").querySelector(".disco-pointer").getBoundingClientRect();
    const f = face.getBoundingClientRect();
    const center = (r) => (r.left + r.right) / 2;
    return Math.abs(m.b) < .001 && Math.abs(center(f) - center(pointer)) < 2 && f.top > pointer.top;
  });
  check(aligned, "quartier gagnant bien droit, juste sous le pointeur fixe");
  const overlap = await board.locator(".disco-face").evaluateAll((faces) => {
    const boxes = faces.map((face) => face.getBoundingClientRect());
    return boxes.some((a, i) => boxes.slice(i + 1).some((b) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1));
  });
  check(!overlap, "avatars et noms ne doivent pas se recouvrir, même avec douze participants");
  await page.waitForSelector("#screen .wheel[aria-label*='ambiance']");
  check(await board.locator(".disco-label").count() === 0, "les quartiers des ambiances doivent être sans texte");
  const moods = await page.locator("#screen .sr").innerText();
  check(moods === "Ça danse, Ça envoie", "seules les ambiances disponibles sont listées : " + moods);
  await page.keyboard.press("Space");
  await page.waitForSelector("#screen.result");
  const p = await partyOf(page);
  check(p.cur.p === "g10" && p.cur.wheel === "energie", "le choix du chanteur et de l'ambiance doit rester celui du tirage");
  await ctx.close();
});

test("Disco : icônes seules à l'endroit, dans leur quartier, couleurs alternées", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
  const names = ["Moi", "Alexandrine", "Marie", "Jean-Baptiste", "Léa", "Christophe", "Zoé", "Max", "Sophie-Anne", "Tom", "Inès", "Bob", "Chloé"];
  const inspect = () => page.evaluate(() => {
    const wheel = document.querySelector("#screen .wheel, .fwbtn .wheel");
    if (!wheel) return { missing: true };
    const inv = wheel.getScreenCTM().inverse(), faces = [...wheel.querySelectorAll(".disco-face")];
    const n = faces.length, half = Math.PI / n, issues = [];
    const labels = faces.map((f) => { const l = f.querySelector(".disco-label"); return l ? l.textContent : null; });
    const textCount = labels.filter((l) => l !== null).length;
    faces.forEach((f, j) => {
      const b = f.getCTM().b;
      if (Math.abs(b) > 0.05) issues.push("face " + j + " tournée (b=" + b.toFixed(3) + ")");
      const lab = f.querySelector(".disco-label");
      if (lab) {
        const lb = lab.getBBox();
        // Point du cadre du libellé le plus proche du centre du disque : c'est là que le quartier est le plus étroit.
        const m = lab.getCTM();
        const pts = [[lb.x, lb.y], [lb.x + lb.width, lb.y], [lb.x, lb.y + lb.height], [lb.x + lb.width, lb.y + lb.height]]
          .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m).matrixTransform(inv));
        const minX = Math.min(...pts.map((q) => q.x)), maxX = Math.max(...pts.map((q) => q.x));
        const minY = Math.min(...pts.map((q) => q.y)), maxY = Math.max(...pts.map((q) => q.y));
        const nx = Math.max(minX, Math.min(256, maxX)), ny = Math.max(minY, Math.min(256, maxY));
        const r = Math.hypot(nx - 256, ny - 256), chord = 2 * r * Math.tan(half);
        if (lb.width > chord * 0.98) issues.push("libellé " + j + " « " + lab.textContent + " » trop large : " + lb.width.toFixed(1) + " > " + chord.toFixed(1));
      }
      const ic = f.querySelector("g"), ib = ic.getBBox();
      const ci = new DOMPoint(ib.x + ib.width / 2, ib.y + ib.height / 2).matrixTransform(ic.getCTM()).matrixTransform(inv);
      const ri = Math.hypot(ci.x - 256, ci.y - 256), ichord = 2 * ri * Math.tan(half);
      if (Math.max(ib.width, ib.height) > ichord * 0.98) issues.push("icône " + j + " trop large : " + Math.max(ib.width, ib.height).toFixed(1) + " > " + ichord.toFixed(1));
    });
    // À 12 participants : chaque avatar (cadre compris) reste entièrement dans son quartier et dans le disque.
    if (n === 12 && textCount === 0) {
      const wr = wheel.getBoundingClientRect(), cx = wr.left + wr.width / 2, cy = wr.top + wr.height / 2, Rpx = wr.width * 187 / 512;
      faces.forEach((f, j) => {
        const ic = f.querySelector("g"), anchor = new DOMPoint(0, 0).matrixTransform(ic.getScreenCTM());
        const dir = { x: anchor.x - cx, y: anchor.y - cy };
        const br = ic.getBoundingClientRect();
        [[br.left, br.top], [br.right, br.top], [br.left, br.bottom], [br.right, br.bottom]].forEach(([x, y]) => {
          const rel = { x: x - cx, y: y - cy };
          const dot = dir.x * rel.x + dir.y * rel.y, cross = dir.x * rel.y - dir.y * rel.x;
          if (Math.abs(Math.atan2(cross, dot)) > half + 0.004) issues.push("avatar " + j + " sort de son quartier");
          if (Math.hypot(rel.x, rel.y) > Rpx + 1) issues.push("avatar " + j + " hors du disque");
        });
      });
    }
    const fills = [...wheel.querySelectorAll(".disco-slice")].map((s) => s.getAttribute("fill"));
    const same = fills.some((c, i) => c === fills[(i + 1) % fills.length]);
    const sr = document.querySelector("#screen .sr");
    return { issues, same, fills, labels, textCount, sr: sr ? sr.textContent : "", aria: wheel.getAttribute("aria-label") };
  });
  // Roue des participants : 2 à 13 participants, à mi-parcours (~2 s) du tour
  for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) {
    await page.evaluate(({ n, names }) => {
      const people = names.slice(0, n).map((name, i) => i === 0 ? { id: "me", kind: "me", name } : { id: "g" + i, kind: "guest", name, avatar: "lapine" });
      localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], seen: [], source: "cats", pls: [] }));
    }, { n, names });
    await page.reload();
    await page.waitForSelector("#spot");
    await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; });
    await page.click("#spot");
    await page.waitForSelector("#screen .wheelbox");
    await page.waitForTimeout(2000);
    const r = await inspect();
    check(!r.missing && r.issues.length === 0, n + " participants : " + (r.issues || []).join(" ; "));
    check(!r.same, "deux quartiers voisins ont la même couleur (" + n + " participants) : " + r.fills.join(", "));
    check(r.textCount === 0, "les quartiers des participants doivent être sans texte (" + n + ")");
    check(/^Qui chante/.test(r.aria || ""), "l'image de la roue garde son titre accessible : " + r.aria);
    if (n === 5) check(r.sr === ["Toi", ...names.slice(1, 5)].join(", "), "liste des prénoms pour les lecteurs d'écran attendue : " + r.sr);
    if (n === 12) check(r.sr.includes("Sophie-Anne") && r.sr.includes("Bob"), "liste complète des prénoms attendue à 12 participants : " + r.sr);
  }
  // Avatars identiques voisins : le fond affiché change pour l'un, sans rien enregistrer
  await page.evaluate(() => {
    localStorage.setItem("karaoke-profile", JSON.stringify({ pseudo: "Moi", avatar: "lapine", fond: "" }));
    const people = [{ id: "me", kind: "me", name: "Moi" }, ...["Léa", "Tom", "Zoé"].map((name, i) => ({ id: "g" + (i + 1), kind: "guest", name, avatar: "lapine" }))];
    localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], seen: [], source: "cats", pls: [] }));
  });
  await page.reload();
  await page.waitForSelector("#spot");
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; });
  await page.click("#spot");
  await page.waitForSelector("#screen .wheelbox");
  const dup = await page.evaluate(() => {
    const faces = [...document.querySelectorAll("#screen .wheel .disco-face")];
    const cols = faces.map((f) => {
      const stop = f.querySelector("svg radialGradient stop");
      return stop ? stop.getAttribute("stop-color") : f.querySelector("circle").getAttribute("stroke");
    });
    const saved = JSON.parse(localStorage.getItem("karaoke-party")).people.map((p) => p.fond ?? null);
    return { cols, adjacentSame: cols.some((c, i) => c === cols[(i + 1) % cols.length]), saved };
  });
  check(!dup.adjacentSame, "avatars identiques voisins : fonds d'affichage différents attendus : " + dup.cols.join(", "));
  check(dup.saved.every((f) => f === null), "le fond choisi pour l'affichage ne doit pas être enregistré : " + JSON.stringify(dup.saved));
  // Roue des ambiances
  await page.evaluate(() => localStorage.setItem("karaoke-party", JSON.stringify({ people: [{ id: "me", kind: "me", name: "Moi" }], round: [], done: [], seen: [], source: "cats", pls: [] })));
  await page.reload();
  await page.waitForSelector("#spot");
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; });
  await page.click("#spot");
  await page.waitForSelector("#screen .wheelbox");
  await page.waitForTimeout(2000);
  const moods = await inspect();
  check(!moods.missing && moods.issues.length === 0, "ambiances : " + (moods.issues || []).join(" ; "));
  check(moods.textCount === 0, "les quartiers des ambiances doivent être sans texte");
  check(!moods.same, "ambiances : deux quartiers voisins de même couleur : " + moods.fills.join(", "));
  check(moods.sr === "Ça danse, Ça envoie, Émotion", "liste des ambiances pour les lecteurs d'écran attendue : " + moods.sr);
  check(moods.fills.join() === ["#9c2a6b", "#4c3a99", "#a02b3f", "#9c2a6b", "#4c3a99", "#a02b3f"].join(), "couleurs des ambiances attendues : " + moods.fills.join(", "));
  // Une seule ambiance disponible : le tableau est répété, les quartiers voisins doivent alterner deux tons (dernier/premier compris)
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("karaoke-songs"));
    localStorage.setItem("karaoke-songs", JSON.stringify({ s1: s.s1 }));
    localStorage.setItem("karaoke-party", JSON.stringify({ people: [{ id: "me", kind: "me", name: "Moi" }], round: [], done: [], seen: [], source: "cats", pls: [] }));
  });
  await page.reload();
  await page.waitForSelector("#spot");
  await page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; });
  await page.click("#spot");
  await page.waitForSelector("#screen .wheelbox");
  await page.waitForTimeout(2000);
  const soloMood = await inspect();
  check(!soloMood.missing && soloMood.issues.length === 0, "ambiance seule : " + (soloMood.issues || []).join(" ; "));
  check(soloMood.textCount === 0, "les quartiers de l'ambiance seule doivent être sans texte");
  check(soloMood.sr === "Ça danse", "six quartiers de l'ambiance seule attendus : " + soloMood.sr);
  check(!soloMood.same && new Set(soloMood.fills).size === 2 && soloMood.fills.includes("#9c2a6b") && soloMood.fills.includes("#1f6f78"), "une seule ambiance doit alterner deux tons voisins : " + soloMood.fills.join(", "));
  // Roue de la fortune : au repos puis à mi-parcours, le texte reste
  await page.evaluate(() => {
    localStorage.setItem("karaoke-party", JSON.stringify({
      people: [{ id: "me", kind: "me", name: "Moi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "lapine" }],
      round: [], done: [], seen: [], source: "cats", pls: [], started: 1,
      game: { mode: "delire", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: null, seenDefis: { scene: [], delire: [] }, nb: 0 },
      cur: { p: "me", key: "dancing queen|abba", id: "s1", pl: "", wheel: "festif", title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", mood: "festif", diff: 2, lang: "en", art: "", link: "", from: "Toi", special: "rebond", rebond: { type: "roue", ack: true, result: null } },
    }));
  });
  await page.reload();
  await page.waitForSelector(".fwbtn");
  const idleFortune = await inspect();
  check(!idleFortune.missing && idleFortune.issues.length === 0, "fortune au repos : " + (idleFortune.issues || []).join(" ; "));
  check(!idleFortune.same, "fortune : deux quartiers voisins de même couleur : " + idleFortune.fills.join(", "));
  check(idleFortune.labels.join("/") === "+5/+10/+20/Joker/Perdu", "la fortune garde ses textes : " + idleFortune.labels.join(", "));
  check(idleFortune.labels.at(-1) === "Perdu" && idleFortune.fills.at(-1) === "#8a4a2a", "Perdu doit être en brun cuivré : " + idleFortune.fills.at(-1));
  await page.locator(".fwbtn").focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector("#screen .wheelbox");
  await page.waitForTimeout(2000);
  const fortune = await inspect();
  check(!fortune.missing && fortune.issues.length === 0, "fortune pendant le tour : " + (fortune.issues || []).join(" ; "));
  check(fortune.labels.join("/") === "+5/+10/+20/Joker/Perdu" && fortune.textCount === 5, "la fortune garde ses textes pendant le tour");
  await ctx.close();
});

test("Roue des ambiances : pool sans ambiance tiré dans tout le pool (pas de secteur dé)", async ({ base }) => {
  const seed = { s1: { ...SEED.s1, mood: "" }, s2: { ...SEED.s2, mood: "" } };
  const { ctx, page } = await newPhone(base, seed);
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const cur = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
  check(cur.wheel === "" && ["Dancing Queen", "Le Lion est mort ce soir"].includes(cur.title), "sans ambiance dans le pool, la roue ne doit pas lancer de secteur dé : " + JSON.stringify(cur));
  await ctx.close();
});

test("« Pas de vidéo pour cette chanson » : fenêtre, chanson exclue, autre tirage pour la même personne", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" });
  let nvOtherSearches = 0;
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => { if (new URL(route.request().url()).pathname.endsWith("/search")) nvOtherSearches++; route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }); });
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const titre = await page.locator("#screen .rtitle").innerText();
  const singerBefore = (await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur.p));
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#novideo:not([hidden])", { timeout: 6000 });
  const box = await page.locator("#novideo .modal").boundingBox();
  check(box && box.width > 250, "fenêtre « Pas de vidéo » absente");
  // la fenêtre est dans #player : elle reste visible et utilisable quand le lecteur est en plein écran
  const nvFs = await page.evaluate(() => {
    const m = document.querySelector("#novideo"), r = m.querySelector(".modal").getBoundingClientRect();
    return { inPlayer: m.parentElement === document.querySelector("#player"), vis: !m.hidden && getComputedStyle(m).display !== "none", inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
  });
  check(nvFs.inPlayer && nvFs.vis && nvFs.inside, "fenêtre « Pas de vidéo » attendue dans #player et visible en plein écran : " + JSON.stringify(nvFs));
  check(/Pas de vidéo pour cette chanson/.test(await page.locator("#novideo .modal-title").innerText()) && /Essaie une autre vidéo ou tire une autre chanson\./.test(await page.locator("#novideo .modal-text").innerText()), "textes du message incorrects : " + (await page.locator("#novideo .modal").innerText()));
  check((await page.locator("#novideo [data-nvother]").innerText()).trim() === "Autre vidéo" && /btn main/.test(await page.locator("#novideo [data-nvother]").getAttribute("class")), "bouton principal « Autre vidéo » attendu");
  check((await page.locator("#novideo [data-nvok]").innerText()).trim() === "Autre chanson" && !/btn main/.test(await page.locator("#novideo [data-nvok]").getAttribute("class")), "bouton secondaire « Autre chanson » attendu");
  const nv = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-novideo") || "[]"));
  check(nv.length === 1, "la chanson devrait être notée dans karaoke-novideo");
  check(Object.values(await songsOf(page)).some((s) => s.nokar === true), "la chanson de mon catalogue sans vidéo devrait passer dans « Exclure du tirage »");
  // « Autre vidéo » relance une recherche en ignorant l'échec mémorisé ; si rien, la fenêtre revient avec « Autre chanson »
  const beforeOther = nvOtherSearches;
  await page.click("#novideo [data-nvother]");
  await until(() => nvOtherSearches > beforeOther, 4000, "recherche relancée par « Autre vidéo »");
  await until(async () => (await page.locator("#novideo").isVisible()) && !(await page.evaluate(() => document.querySelector("#novideo").classList.contains("closing"))), 5000, "fenêtre revenue quand rien n'est trouvé");
  check(nvOtherSearches > beforeOther && (await page.locator("#novideo [data-nvok]").isVisible()), "la fenêtre « Pas de vidéo » doit revenir avec « Autre chanson » après une recherche infructueuse");
  check((await page.locator("#pl-more").count()) === 0, "plus de panneau de choix dans le lecteur");
  await closePlayerByEscape(page);
  // « Autre chanson » : la chanson est retirée du tirage et une autre est tirée pour la même personne
  await page.evaluate(() => { localStorage.removeItem("karaoke-novideo"); localStorage.removeItem("karaoke-party"); localStorage.removeItem("karaoke-yt2"); const s = JSON.parse(localStorage.getItem("karaoke-songs") || "{}"); for (const x of Object.values(s)) delete x.nokar; localStorage.setItem("karaoke-songs", JSON.stringify(s)); });
  await page.reload();
  await page.waitForSelector("#spot");
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const titre1 = await page.locator("#screen .rtitle").innerText();
  const singer1 = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur.p);
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#novideo:not([hidden])", { timeout: 6000 });
  await page.click("#novideo [data-nvok]");
  await until(() => page.locator("#player").isHidden(), 3000, "le lecteur devrait se fermer");
  await page.waitForSelector("#screen.result", { timeout: 4000 });
  const titre2 = await page.locator("#screen .rtitle").innerText();
  const singerAfter = (await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur.p));
  check(titre2 !== titre1, "une autre chanson devrait être tirée : " + titre1 + " puis " + titre2);
  check(singerAfter === singer1, "le nouveau tirage devrait être pour la même personne");
  // l'exclusion est bien appliquée : si toutes les chansons sauf une sont dans karaoke-novideo, seule celle-là sort
  const restante = await page.evaluate(() => {
    const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\b(feat|ft)\b.*$/, " ").replace(/[^a-z0-9]+/g, " ").trim();
    const seed = { "Dancing Queen": "ABBA", "Le Lion est mort ce soir": "Pow Wow", "Highway to Hell": "AC/DC", "Zombie": "The Cranberries", "Hallelujah": "Leonard Cohen", "Ne me quitte pas": "Jacques Brel" };
    const keep = "Ne me quitte pas";
    const list = Object.entries(seed).filter(([t]) => t !== keep).map(([t, a]) => norm(t) + "|" + norm(a));
    localStorage.setItem("karaoke-novideo", JSON.stringify(list));
    localStorage.removeItem("karaoke-party");
    const songs = JSON.parse(localStorage.getItem("karaoke-songs") || "{}");
    for (const x of Object.values(songs)) { if (x.title === keep) delete x.nokar; else x.nokar = true; }
    localStorage.setItem("karaoke-songs", JSON.stringify(songs));
    return keep;
  });
  await page.reload();
  await page.waitForSelector("#spot");
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  check((await page.locator("#screen .rtitle").innerText()) === restante, "les chansons de karaoke-novideo devraient être exclues du tirage");
  await ctx.close();
});
test("Vidéos karaoké : vidéos non intégrables ou bloquées écartées, mémoire des chaînes", async ({ base }) => {
  const openSong = async (handler) => {
    const { ctx, page } = await newPhone(base, { s1: SEED.s1 }, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
    await ctx.route("https://www.googleapis.com/youtube/**", handler);
    await tab(page, "catalogue");
    await page.click('#list button[data-id="s1"]');
    await page.click('#pane-fiche [data-yt="s1"]');
    await page.waitForSelector("#player:not([hidden])");
    return { ctx, page };
  };
  // (a) embeddable:false, privée, bloquée en France, autorisée seulement ailleurs : seule la vidéo lisible est jouée
  {
    const searches = [];
    let videos = 0;
    const { ctx, page } = await openSong((route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/videos")) {
        videos++;
        const st = {
          aaaaaaaaaa1: { status: { embeddable: false, privacyStatus: "public" }, contentDetails: {} },
          bbbbbbbbbb2: { status: { embeddable: true, privacyStatus: "private" }, contentDetails: {} },
          cccccccccc3: { status: { embeddable: true, privacyStatus: "public" }, contentDetails: { regionRestriction: { blocked: ["FR"] } } },
          dddddddddd4: { status: { embeddable: true, privacyStatus: "public" }, contentDetails: { regionRestriction: { allowed: ["DE", "BE"] } } },
          eeeeeeeeee5: { status: { embeddable: true, privacyStatus: "public" }, contentDetails: {} },
        };
        const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: ids.map((id) => ({ id, ...(st[id] || { status: { embeddable: false }, contentDetails: {} }) })) }) });
        return;
      }
      searches.push(u.searchParams.get("q") || "");
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [
        v("aaaaaaaaaa1", "Titre (Karaoke Version)", "Sing King"),
        v("bbbbbbbbbb2", "Titre karaoké privé", "Autre"),
        v("cccccccccc3", "Titre bloqué en France (Karaoke Version)", "Autre"),
        v("dddddddddd4", "Titre limité ailleurs (Karaoke Version)", "Autre"),
        v("eeeeeeeeee5", "Titre (Karaoke Version)", "Bonne Chaîne"),
      ] }) });
    });
    await until(async () => /eeeeeeeeee5/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "seule la vidéo lisible devrait être lue");
    check(searches.length === 1, "une seule recherche attendue quand la 1re donne une vidéo lisible : " + searches.length);
    check(videos >= 1, "l'appel de lisibilité (/videos) n'a pas été fait");
    check(!/aaaaaaaaaa1|bbbbbbbbbb2|cccccccccc3|dddddddddd4/.test((await page.locator("#player iframe").getAttribute("src")) || ""), "une vidéo illisible a été jouée");
    // la chaîne de la vidéo effectivement lue monte (+1) dans la mémoire locale
    await until(() => page.evaluate(() => (JSON.parse(localStorage.getItem("karaoke-ytchan") || "{}"))["Bonne Chaîne"] >= 1), 6000, "chaîne lue notée dans karaoke-ytchan");
    await ctx.close();
  }
  // appel /videos en erreur (quota) : la liste déjà obtenue n'est pas cassée (on ne filtre pas)
  {
    const searches = [];
    const { ctx, page } = await openSong((route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/videos")) return route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: 403, message: "Quota exceeded", errors: [{ reason: "quotaExceeded" }] } }) });
      searches.push(u.searchParams.get("q") || "");
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("eeeeeeeeee5", "Titre (Karaoke Version)", "Bonne Chaîne")] }) });
    });
    await until(async () => /eeeeeeeeee5/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "vidéo lue malgré l'échec de l'appel de lisibilité");
    check(searches.length === 1, "échec de /videos : aucune recherche supplémentaire attendue : " + searches.length);
    check(!/quota/i.test(await page.locator("#pl-msg").innerText()), "l'erreur de quota de /videos ne doit pas s'afficher : " + (await page.locator("#pl-msg").innerText()));
    await ctx.close();
  }
});
test("Vidéos karaoké : 2e recherche « karaoke version », maximum 2, échec mémorisé 30 jours et message KaraFun", async ({ base }) => {
  const searches = [];
  let videos = 0;
  const { ctx, page } = await newPhone(base, { s1: SEED.s1 }, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith("/videos")) {
      videos++;
      const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: ids.map((id) => ({ id, status: { embeddable: false, privacyStatus: "public" }, contentDetails: {} })) }) });
      return;
    }
    searches.push(u.searchParams.get("q") || "");
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    // 1re recherche : rien ; 2e : une seule vidéo, non intégrable
    const items = searches.length === 1 ? [] : [v("ffffffffff6", "Titre (Karaoke Version)", "KaraFun")];
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items }) });
  });
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await page.click('#pane-fiche [data-yt="s1"]');
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => /Aucune vidéo karaoké lisible ici pour cette chanson/.test(await page.locator("#pl-msg").innerText()), 8000, "message d'aucune vidéo lisible");
  const msg = await page.locator("#pl-msg").innerText();
  check(msg === "Aucune vidéo karaoké lisible ici pour cette chanson. Tire une autre chanson, ou mets un lien dans sa fiche.", "message attendu : " + msg);
  check(searches.length === 2, "2 recherches attendues (dont la 2e de secours) : " + searches.length);
  check(searches.length === 2 && /karaok/i.test(searches[0]) && !/karaoke version/i.test(searches[0]) && /karaoke version/i.test(searches[1]), "requêtes de recherche inattendues : " + JSON.stringify(searches));
  check(videos === 1, "un seul appel de lisibilité attendu (la 1re recherche était vide) : " + videos);
  // même chanson rouverte : échec mémorisé, aucune nouvelle recherche, message toujours affiché
  await until(() => page.evaluate(() => document.fullscreenElement === document.querySelector("#player")), 3000, "lecteur en plein écran");
  await closePlayerByEscape(page);
  await page.click('#pane-fiche [data-yt="s1"]');
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => /Aucune vidéo karaoké lisible ici pour cette chanson/.test(await page.locator("#pl-msg").innerText()), 4000, "message mémorisé affiché à la réouverture");
  await page.waitForTimeout(400);
  check(searches.length === 2 && videos === 1, "rouvrir la chanson ne doit relancer aucune recherche : " + searches.length + " recherche(s), " + videos + " appel(s) /videos");
  await ctx.close();
});
test("Vidéo karaoké obligatoire : clips et lives refusés, 2e recherche pour un karaoké, sinon « Pas de vidéo »", async ({ base }) => {
  // (a) aucune recherche ne trouve de karaoké : clips et live seulement → fenêtre « Pas de vidéo pour cette chanson », aucune vidéo lancée
  {
    const searches = [];
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" });
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const u = new URL(route.request().url());
      if (!u.pathname.endsWith("/search")) return route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) });
      searches.push(u.searchParams.get("q") || "");
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [
        v("aaaaaaaaaa1", "Chanson (Official Video)", "ArtisteVEVO"),
        v("bbbbbbbbbb2", "Chanson (Live)", "Artiste"),
        v("cccccccccc3", "Chanson karaoké (Live)", "Artiste"),
        v("dddddddddd4", "Chanson - Cover karaoké", "Artiste"),
      ] }) });
    });
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#novideo:not([hidden])", { timeout: 6000 });
    check(/Pas de vidéo pour cette chanson/.test(await page.locator("#novideo .modal-title").innerText()), "fenêtre « Pas de vidéo » attendue quand seuls des clips ou lives existent");
    check((await page.locator("#player iframe").count()) === 0, "aucune vidéo ne doit être lancée sans vrai karaoké");
    check(searches.length === 2 && /karaok/i.test(searches[0]) && /karaoke version/i.test(searches[1]), "la 2e recherche « karaoke version » devrait avoir lieu : " + JSON.stringify(searches));
    await ctx.close();
  }
  // (b) la 1re recherche ne donne que des non-karaoké, la 2e donne un karaoké : la vidéo karaoké de la 2e est choisie
  {
    const searches = [];
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" });
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const u = new URL(route.request().url());
      if (!u.pathname.endsWith("/search")) return route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) });
      searches.push(u.searchParams.get("q") || "");
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      const items = searches.length === 1
        ? [v("aaaaaaaaaa1", "Chanson (Official Video)", "ArtisteVEVO"), v("bbbbbbbbbb2", "Chanson (Live)", "Artiste")]
        : [v("kkkkkkkkkk7", "Chanson (Karaoke Version)", "Sing King")];
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items }) });
    });
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /kkkkkkkkkk7/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "vidéo karaoké de la 2e recherche choisie");
    check(searches.length === 2 && /karaoke version/i.test(searches[1]), "2e recherche « karaoke version » attendue : " + JSON.stringify(searches));
    check(!/aaaaaaaaaa1|bbbbbbbbbb2/.test((await page.locator("#player iframe").getAttribute("src")) || ""), "un clip ou un live ne doit jamais être choisi");
    // la liste mise en cache (karaoke-yt2) ne contient aucune vidéo non karaoké
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-yt2") || "{}"));
    const entries = Object.values(cache);
    check(entries.length === 1 && /kkkkkkkkkk7/.test(entries[0].pick || "") && Array.isArray(entries[0].list) && entries[0].list.length === 1, "cache karaoke-yt2 inattendu : " + JSON.stringify(cache));
    check(entries.every((e) => (e.list || []).every((v) => /karaok/i.test(v.t || "") || /sing king/i.test(v.c || "")) && !/aaaaaaaaaa1|bbbbbbbbbb2/.test((e.list || []).map((v) => v.id).join(",") + "," + e.pick)), "le cache karaoke-yt2 ne doit contenir aucune vidéo non karaoké : " + JSON.stringify(cache));
    await ctx.close();
  }
});
test("Vidéos karaoké (#87) : exemple Good Charlotte — « - Topic », Vocal Guide et Instrumental sans karaoké écartés, secours Funbox/Easy", async ({ base }) => {
  const GC = [
    ["xaJ6CAyvntE", "Lifestyles of the Rich and Famous - Good Charlotte | Karaoke Version", "KaraFun Karaoke"],
    ["3fCPRfpEpn4", "Good Charlotte - Lifestyles of the Rich & Famous (Funbox Karaoke, 2002)", "Funbox Karaoke"],
    ["t72R3UcNRhY", "Good Charlotte • Lifestyles Of The Rich And Famous (CC Karaoke / Instrumental)", "CC Karaoke"],
    ["RVapFC82sY4", "Good Charlotte - Lifestyles Of The Rich & Famous (Karaoke Vocal Guide)", "KaraokeOnVEVO"],
    ["y-jC3H_8Dk4", "Good Charlotte - Lifestyles of the Rich & Famous (Official Video)", "goodcharlotte"],
    ["mlAFMaSwmFI", "Good Charlotte - Lifestyles of the Rich And Famous (Karaoke Version)", "PARTY TYME KARAOKE CHANNEL"],
    ["8BvNV6B4G5w", "Good Charlotte - Lifestyles Of The Rich And Famous (Easy Karaoke Version)", "Easy Karaoke"],
    ["0nLtSshbb24", "Good Charlotte - Lifestyles of the Rich & Famous | Instrumental | FinalStem Instrumental", "FinalStem Instrumental"],
    ["l-nxwC5O2VQ", "Lifestyles of the Rich & Famous (In the Style of Good Charlotte) (Karaoke Version)", "Ameritz Countdown Karaoke - Topic"],
    ["XI7ys-qATbY", "Lifestyles Of The Rich & Famous (karaoke-Version) As Made Famous By: Good Charlotte", "Studio Group - Topic"],
    ["nYKoKt1YAhU", "Lifestyles of the Rich And Famous (Made Popular By Good Charlotte) [Instrumental Version]", "PARTY TYME KARAOKE CHANNEL"],
  ];
  const core = async (notEmbeddable) => {
    const searches = [];
    const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" });
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/videos")) {
        const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
        const map = Object.fromEntries(GC.map(([id, t, c]) => [id, { id, snippet: { title: t, channelTitle: c }, status: { embeddable: !notEmbeddable.includes(id), privacyStatus: "public" }, contentDetails: {} }]));
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: ids.map((id) => map[id]).filter(Boolean) }) });
        return;
      }
      searches.push(u.searchParams.get("q") || "");
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: GC.map(([id, t, c]) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } })) }) });
    });
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    return { ctx, page, searches };
  };
  // (a) KaraFun non intégrable : la version PARTY TYME est choisie, avant Funbox/Easy (instrumental en dernier)
  {
    const { ctx, page, searches } = await core(["xaJ6CAyvntE"]);
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /mlAFMaSwmFI/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "Karaoke Version de PARTY TYME choisie");
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-yt2") || "{}"));
    const e = Object.values(cache)[0] || {};
    check(searches.length === 1, "une seule recherche attendue (des karaokés lisibles existent) : " + searches.length);
    check(e.pick === "mlAFMaSwmFI" && Array.isArray(e.list) && e.list.length === 4 && e.list[0].id === "mlAFMaSwmFI", "choix et ordre attendus (PARTY TYME en tête, 4 karaokés) : " + JSON.stringify(e));
    check(!/l-nxwC5O2VQ|XI7ys-qATbY|nYKoKt1YAhU|y-jC3H_8Dk4|RVapFC82sY4|0nLtSshbb24/.test(JSON.stringify(e.list) + "," + e.pick), "aucune vidéo Topic / Vocal Guide / Instrumental sans karaoké / clip ne doit rester : " + JSON.stringify(e));
    check((e.list || []).every((v) => /karaok/i.test(v.t || "")) && !/- Topic$/i.test((e.list || []).map((v) => v.c || "").join("|")), "la liste ne doit contenir que des vrais karaokés : " + JSON.stringify(e.list));
    check(e.list && e.list[e.list.length - 1].id === "t72R3UcNRhY", "« (CC Karaoke / Instrumental) » doit passer après les autres karaokés : " + JSON.stringify((e.list || []).map((v) => v.id)));
    await ctx.close();
  }
  // (b) PARTY TYME aussi non intégrable : Funbox ou Easy Karaoke, jamais une vidéo « - Topic »
  {
    const { ctx, page } = await core(["xaJ6CAyvntE", "mlAFMaSwmFI"]);
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /3fCPRfpEpn4|8BvNV6B4G5w/.test((await page.locator("#player iframe").getAttribute("src")) || ""), 8000, "Funbox ou Easy Karaoke choisie");
    const src = (await page.locator("#player iframe").getAttribute("src")) || "";
    check(/3fCPRfpEpn4|8BvNV6B4G5w/.test(src) && !/l-nxwC5O2VQ|XI7ys-qATbY|t72R3UcNRhY/.test(src), "Funbox ou Easy Karaoke attendue, jamais Topic ni l'instrumental seul : " + src);
    await ctx.close();
  }
});
test("Vidéos karaoké (#87) : lien d'une chanson non choisi vérifié (clip ignoré, karaoké joué), linkMine respecté, résultat gardé", async ({ base }) => {
  const CLIP = "y-jC3H_8Dk4";
  const KARA = { id: "mlAFMaSwmFI", snippet: { title: "Good Charlotte - Lifestyles of the Rich And Famous (Karaoke Version)", channelTitle: "PARTY TYME KARAOKE CHANNEL" }, status: { embeddable: true, privacyStatus: "public" }, contentDetails: {} };
  const CLIPV = { id: CLIP, snippet: { title: "Good Charlotte - Lifestyles of the Rich & Famous (Official Video)", channelTitle: "goodcharlotte" }, status: { embeddable: true, privacyStatus: "public" }, contentDetails: {} };
  const open = async (link, extra, options) => {
    const seed = { s1: { ...SEED.s1, link, ...(extra || {}) } };
    const st = { searches: [], videoCalls: [], linkChecks: 0, videoError: !!(options && options.videoError) };
    const { ctx, page } = await newPhone(base, seed, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/videos")) {
        const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
        st.videoCalls.push({ ids, part: u.searchParams.get("part") || "" });
        if (ids.includes(CLIP)) st.linkChecks++;
        if (st.videoError) return route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: 403, message: "Quota exceeded", errors: [{ reason: "quotaExceeded" }] } }) });
        const items = [];
        if (ids.includes(CLIP)) items.push(CLIPV);
        if (ids.includes(KARA.id)) items.push(KARA);
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ items }) });
        return;
      }
      st.searches.push(u.searchParams.get("q") || "");
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [{ id: { videoId: KARA.id }, snippet: KARA.snippet }] }) });
    });
    if (options && options.cache) { await page.evaluate((e) => localStorage.setItem("karaoke-yt2", JSON.stringify(e)), options.cache); await page.reload(); await page.waitForSelector("#screen"); }
    await tab(page, "catalogue");
    await page.click('#list button[data-id="s1"]');
    await page.click('#pane-fiche [data-yt="s1"]');
    await page.waitForSelector("#player:not([hidden])");
    return { ctx, page, st };
  };
  const srcOf = (page) => page.locator("#player iframe").getAttribute("src");
  // (a) lien vers le clip sans linkMine : vérifié, ignoré, recherche lancée, karaoké joué ; résultat gardé au 2e essai
  {
    const { ctx, page, st } = await open("https://www.youtube.com/watch?v=" + CLIP);
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /mlAFMaSwmFI/.test((await srcOf(page)) || ""), 8000, "karaoké joué après vérification du clip");
    check(st.linkChecks === 1 && st.videoCalls.some((v) => v.ids.includes(CLIP) && /snippet/.test(v.part)), "la vidéo du lien doit être vérifiée avec snippet : " + JSON.stringify(st.videoCalls));
    check(st.searches.length === 1, "la recherche normale doit remplacer le lien non karaoké : " + st.searches.length);
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-yt2") || "{}"));
    const e = Object.values(cache)[0] || {};
    check(e.vc && e.vc.id === CLIP && e.vc.ok === false, "le refus du lien doit être gardé dans karaoke-yt2 : " + JSON.stringify(cache));
    await closePlayerByEscape(page);
    await page.click('#pane-fiche [data-yt="s1"]');
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /mlAFMaSwmFI/.test((await srcOf(page)) || ""), 5000, "karaoké gardé relu");
    await page.waitForTimeout(300);
    check(st.linkChecks === 1 && st.searches.length === 1, "rouvrir la chanson ne doit ni revérifier ni relancer la recherche : " + JSON.stringify({ v: st.linkChecks, s: st.searches.length }));
    await ctx.close();
  }
  // (b) linkMine:true : le lien choisi est joué tel quel, sans vérification
  {
    const { ctx, page, st } = await open("https://www.youtube.com/watch?v=" + CLIP, { linkMine: true });
    await until(async () => (await page.locator("#player iframe").count()) > 0 && new RegExp(CLIP).test((await srcOf(page)) || ""), 5000, "lien choisi à la main joué");
    await page.waitForTimeout(300);
    check(st.linkChecks === 0 && !st.videoCalls.some((v) => v.ids.includes(CLIP)), "un lien choisi à la main ne doit pas être vérifié : " + JSON.stringify(st.videoCalls));
    await ctx.close();
  }
  // (c) /videos en erreur (quota) : on joue le lien comme avant, sans bloquer
  {
    const { ctx, page, st } = await open("https://www.youtube.com/watch?v=" + CLIP, null, { videoError: true });
    await until(async () => (await page.locator("#player iframe").count()) > 0 && new RegExp(CLIP).test((await srcOf(page)) || ""), 5000, "lien joué malgré l'échec de /videos");
    await page.waitForTimeout(300);
    check(st.linkChecks === 1 && !/quota/i.test(await page.locator("#pl-msg").innerText()), "échec de /videos : le lien doit être joué sans message de quota");
    await ctx.close();
  }
  // (d) lien refusé, liste récente non vide mais sans pick : la 1re vidéo de la liste est prise, sans nouvelle recherche
  {
    const cache0 = { "dancing queen|abba": { at: Date.now(), pick: "", list: [{ id: KARA.id, t: KARA.snippet.title, c: KARA.snippet.channelTitle }], r: 2 } };
    const { ctx, page, st } = await open("https://www.youtube.com/watch?v=" + CLIP, null, { cache: cache0 });
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /mlAFMaSwmFI/.test((await srcOf(page)) || ""), 5000, "1re vidéo de la liste prise sans recherche");
    await page.waitForTimeout(300);
    check(st.linkChecks === 1 && st.searches.length === 0, "lien refusé + liste récente : aucune recherche attendue (quota économisé) : " + JSON.stringify({ v: st.linkChecks, s: st.searches.length }));
    await ctx.close();
  }
});
test("Vidéos karaoké (#87) : anciennes entrées de karaoke-yt2 refiltrées (pick Topic remplacé, choix à la main gardé, liste vide = recherche)", async ({ base }) => {
  const T = "Lifestyles of the Rich & Famous (In the Style of Good Charlotte) (Karaoke Version)";
  const F = { id: "3fCPRfpEpn4", t: "Good Charlotte - Lifestyles of the Rich & Famous (Funbox Karaoke, 2002)", c: "Funbox Karaoke" };
  const TOPIC = { id: "l-nxwC5O2VQ", t: T, c: "Ameritz Countdown Karaoke - Topic" };
  const CLIP = { id: "y-jC3H_8Dk4", t: "Good Charlotte - Lifestyles of the Rich & Famous (Official Video)", c: "goodcharlotte" };
  const run = async (entry) => {
    const st = { searches: 0 };
    const { ctx, page } = await newPhone(base, { s1: SEED.s1 }, { ytKey: "cle-test" });
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/videos")) {
        const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: ids.map((id) => ({ id, snippet: { title: id === "mlAFMaSwmFI" ? "Lifestyles of the Rich & Famous (Karaoke Version)" : T, channelTitle: id === "mlAFMaSwmFI" ? "PARTY TYME KARAOKE CHANNEL" : "Funbox Karaoke" }, status: { embeddable: true, privacyStatus: "public" }, contentDetails: {} })) }) });
        return;
      }
      st.searches++;
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [{ id: { videoId: "mlAFMaSwmFI" }, snippet: { title: "Lifestyles of the Rich & Famous (Karaoke Version)", channelTitle: "PARTY TYME KARAOKE CHANNEL" } }] }) });
    });
    await page.evaluate((e) => localStorage.setItem("karaoke-yt2", JSON.stringify({ "dancing queen|abba": e })), entry);
    await page.reload();
    await page.waitForSelector("#screen");
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    return { ctx, page, st };
  };
  const srcOf = (page) => page.locator("#player iframe").getAttribute("src");
  // (a) pick = vidéo Topic, liste contient encore Funbox : Funbox prise, aucune recherche
  {
    const { ctx, page, st } = await run({ at: Date.now(), pick: TOPIC.id, list: [TOPIC, F] });
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /3fCPRfpEpn4/.test((await srcOf(page)) || ""), 5000, "Funbox choisie à la place de la vidéo Topic");
    await page.waitForTimeout(300);
    check(st.searches === 0, "une entrée refiltrée non vide ne doit pas relancer de recherche : " + st.searches);
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-yt2") || "{}"));
    const e = cache["dancing queen|abba"] || {};
    check(e.r === 2 && e.pick === "3fCPRfpEpn4" && e.mine !== true && (e.list || []).every((v) => v.id === "3fCPRfpEpn4"), "cache refiltré inattendu : " + JSON.stringify(e));
    await ctx.close();
  }
  // (b) choix à la main (mine:true) sur la vidéo Topic : gardé tel quel
  {
    const { ctx, page, st } = await run({ at: Date.now(), pick: TOPIC.id, list: [TOPIC, F], mine: true });
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /l-nxwC5O2VQ/.test((await srcOf(page)) || ""), 5000, "choix à la main gardé");
    await page.waitForTimeout(300);
    check(st.searches === 0, "un choix à la main ne doit pas relancer de recherche : " + st.searches);
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-yt2") || "{}"));
    const e = cache["dancing queen|abba"] || {};
    check(e.r === 2 && e.pick === "l-nxwC5O2VQ" && e.mine === true && (e.list || []).every((v) => v.id !== "l-nxwC5O2VQ"), "cache avec choix à la main inattendu : " + JSON.stringify(e));
    await ctx.close();
  }
  // (c) liste vide après refiltrage (clip + instrumental sans karaoké seuls) : recherche relancée
  {
    const { ctx, page, st } = await run({ at: Date.now(), pick: CLIP.id, list: [CLIP, { id: "nYKoKt1YAhU", t: "Lifestyles (Made Popular By Good Charlotte) [Instrumental Version]", c: "PARTY TYME KARAOKE CHANNEL" }] });
    await until(async () => (await page.locator("#player iframe").count()) > 0 && /mlAFMaSwmFI/.test((await srcOf(page)) || ""), 5000, "recherche relancée quand la liste refiltrée est vide");
    check(st.searches === 1, "une recherche attendue quand la liste refiltrée devient vide : " + st.searches);
    await ctx.close();
  }
});
test("Sauvegarde : le champ linkMine (lien choisi à la main) est gardé", async ({ base }) => {
  const seed = { ...SEED, s1: { ...SEED.s1, link: "https://www.youtube.com/watch?v=aaaaaaaaaa1", linkMine: true } };
  const { ctx, page } = await newPhone(base, seed);
  await openProfSec(page, "sauvegarde");
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("#dl")]);
  const a = JSON.parse(fs.readFileSync(await d.path(), "utf8"));
  check(a.songs.find((s) => s.title === "Dancing Queen").linkMine === true, "linkMine absent de la sauvegarde");
  await page.evaluate(() => localStorage.setItem("karaoke-songs", "{}"));
  await page.reload();
  await openProfSec(page, "importer");
  await page.setInputFiles("#imp-file", { name: "sauvegarde.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(a)) });
  await page.waitForSelector(".ask");
  await page.click('.ask [data-ask="1"]');
  await until(async () => Object.keys(await songsOf(page)).length === 6, 5000, "restauration des 6 chansons");
  check(Object.values(await songsOf(page)).find((s) => s.title === "Dancing Queen").linkMine === true, "linkMine perdu à la restauration");
  await ctx.close();
});
test("Lecteur : « Autre vidéo » choisit la suivante (+ message), vidéo illisible sautée, 2e recherche puis retour à la première, télé OK", async ({ base }) => {
  const V = [
    ["aaaaaaaaaa1", "Titre (Karaoke Version)", "KaraFun Karaoke"],
    ["bbbbbbbbbb2", "Titre (Karaoke Version)", "Sing King"],
    ["cccccccccc3", "Titre karaoké", "Autre Chaîne"],
  ];
  const D = ["dddddddddd4", "Titre (Karaoke Version)", "Nouvelle Chaîne"];
  const mkRoute = (st, second) => (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith("/videos")) {
      const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
      const map = Object.fromEntries([...V, D].map(([id, t, c]) => [id, { id, snippet: { title: t, channelTitle: c }, status: { embeddable: true, privacyStatus: "public" }, contentDetails: {} }]));
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: ids.map((id) => map[id]).filter(Boolean) }) });
      return;
    }
    const q = u.searchParams.get("q") || "";
    st.searches.push(q);
    const isSecond = /karaoke version/.test(q);
    const items = (isSecond ? (second ? [D] : []) : V).map(([id, t, c]) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } }));
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items }) });
  };
  const openS1 = async (extra, opts) => {
    const st = { searches: [] };
    const { ctx, page } = await newPhone(base, { s1: SEED.s1 }, { ytKey: "cle-test", ...(extra || {}) }, { viewport: { width: 1280, height: 800 }, ...(opts || {}) });
    await ctx.route("https://www.googleapis.com/youtube/**", mkRoute(st, opts && opts.second));
    await tab(page, "catalogue");
    await page.click('#list button[data-id="s1"]');
    await page.click('#pane-fiche [data-yt="s1"]');
    await page.waitForSelector("#player:not([hidden])");
    await until(() => page.evaluate(() => document.fullscreenElement === document.querySelector("#player")), 1500, "plein écran PC").catch(() => {});
    await exitPlayerFullscreen(page);
    await until(async () => (await page.locator("#pl-band").isVisible()), 4000, "bande PC visible hors plein écran");
    return { ctx, page, st };
  };
  const srcOf = (page) => page.locator("#player iframe").getAttribute("src");
  const msgOf = async (page) => (await page.locator("#pl-msg").innerText()).trim();
  // (a) vidéo suivante + message (N sur M), nouvelle vidéo = lien de la chanson sans linkMine ; 2e recherche une fois ; retour à la première
  {
    const { ctx, page, st } = await openS1(null, { second: true });
    await until(async () => /aaaaaaaaaa1/.test((await srcOf(page)) || ""), 8000, "1re vidéo karaoké choisie");
    check((await page.locator("#pl-more").count()) === 0 && (await page.locator("#player #pl-url").count()) === 0 && (await page.locator("#player a").count()) === 0, "plus de panneau, de lien à coller ni de lien YouTube dans le lecteur");
    await page.click("#pl-band [data-ytmore]");
    await until(async () => /bbbbbbbbbb2/.test((await srcOf(page)) || ""), 4000, "2e vidéo lue");
    check(await msgOf(page) === "Autre vidéo karaoké (2 sur 3)", "message attendu « Autre vidéo karaoké (2 sur 3) » : " + await msgOf(page));
    let s1 = (await songsOf(page)).s1;
    check(s1.link === "https://www.youtube.com/watch?v=bbbbbbbbbb2" && s1.linkMine !== true, "la vidéo suivante devient le lien de la chanson (sans linkMine) : " + JSON.stringify(s1));
    await page.click("#pl-band [data-ytmore]");
    await until(async () => /cccccccccc3/.test((await srcOf(page)) || ""), 4000, "3e vidéo lue");
    check(await msgOf(page) === "Autre vidéo karaoké (3 sur 3)", "message attendu « Autre vidéo karaoké (3 sur 3) » : " + await msgOf(page));
    // liste épuisée : 2e recherche « karaoke version », fusion sans doublon, la nouvelle vidéo est proposée
    const before = st.searches.length;
    await page.click("#pl-band [data-ytmore]");
    await until(async () => /dddddddddd4/.test((await srcOf(page)) || ""), 6000, "vidéo trouvée par la 2e recherche lue");
    check(st.searches.length === before + 1 && /karaoke version/.test(st.searches[st.searches.length - 1]), "une seule 2e recherche « karaoke version » attendue : " + JSON.stringify(st.searches));
    check(await msgOf(page) === "Autre vidéo karaoké (4 sur 4)", "message attendu « Autre vidéo karaoké (4 sur 4) » : " + await msgOf(page));
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-yt2") || "{}"));
    const e = cache["dancing queen|abba"] || {};
    check(e.pick === "dddddddddd4" && Array.isArray(e.list) && e.list.length === 4 && e.v2 === true && e.mine !== true, "cache attendu après fusion : " + JSON.stringify(e));
    // liste toujours épuisée (2e recherche déjà faite) : retour à la première vidéo, sans nouvelle recherche
    const before2 = st.searches.length;
    await page.click("#pl-band [data-ytmore]");
    await until(async () => /aaaaaaaaaa1/.test((await srcOf(page)) || ""), 4000, "retour à la première vidéo");
    check(await msgOf(page) === "Plus d'autre vidéo karaoké, retour à la première", "message de retour à la première attendu : " + await msgOf(page));
    check(st.searches.length === before2, "la 2e recherche ne doit pas être refaite : " + (st.searches.length - before2));
    await ctx.close();
  }
  // (b) vidéo refusée par le lecteur (onError) : sautée automatiquement + message, elle ne revient pas dans les suivantes
  {
    const { ctx, page, st } = await openS1(null, { second: false });
    await until(async () => /aaaaaaaaaa1/.test((await srcOf(page)) || ""), 8000, "1re vidéo karaoké choisie");
    await page.waitForTimeout(400); // laisse le faux lecteur répondre
    await ytError(page);
    await until(async () => /bbbbbbbbbb2/.test((await srcOf(page)) || ""), 4000, "vidéo suivante après erreur de lecture");
    check(await msgOf(page) === "Cette vidéo ne peut pas être lue ici, on passe à la suivante", "message d'erreur de lecture attendu : " + await msgOf(page));
    const cache = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-yt2") || "{}"));
    const e = cache["dancing queen|abba"] || {};
    check(JSON.stringify(e.skip) === '["aaaaaaaaaa1"]' && e.pick === "bbbbbbbbbb2", "la vidéo illisible doit être retenue dans skip : " + JSON.stringify(e));
    let s1 = (await songsOf(page)).s1;
    check(s1.link === "https://www.youtube.com/watch?v=bbbbbbbbbb2" && s1.linkMine !== true, "la vidéo suivante remplace le lien sans linkMine : " + JSON.stringify(s1));
    await page.click("#pl-band [data-ytmore]");
    await until(async () => /cccccccccc3/.test((await srcOf(page)) || ""), 4000, "3e vidéo lue après la refusée");
    check(!/aaaaaaaaaa1/.test((await srcOf(page)) || ""), "une vidéo refusée ne doit pas revenir");
    await ctx.close();
  }
  // (c) télé : OK sur le bouton « Autre vidéo » passe à la suivante avec le message
  {
    const st = { searches: [] };
    const { ctx, page } = await newPhone(base + "?tv=1", { s1: SEED.s1 }, { ytKey: "cle-test" }, { viewport: { width: 960, height: 540 }, reducedMotion: "no-preference" });
    await ctx.route("https://www.googleapis.com/youtube/**", mkRoute(st, false));
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector("#player:not([hidden])");
    await until(async () => /aaaaaaaaaa1/.test((await srcOf(page)) || ""), 8000, "1re vidéo karaoké en télé");
    await page.keyboard.press("Enter"); // lance la vidéo (rideau « Prêt ? »)
    await page.waitForTimeout(300);
    await page.keyboard.press("ArrowDown");
    await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "menu télé ouvert");
    await page.keyboard.press("ArrowDown");
    await until(() => page.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-ytmore")), 2000, "focus sur « Autre vidéo »");
    await page.keyboard.press("Enter");
    await until(async () => /bbbbbbbbbb2/.test((await srcOf(page)) || ""), 5000, "vidéo suivante à la télé avec OK");
    check(await msgOf(page) === "Autre vidéo karaoké (2 sur 3)", "message « Autre vidéo karaoké (2 sur 3) » attendu à la télé : " + await msgOf(page));
    check((await page.locator("#pl-more").count()) === 0, "plus de panneau à la télé");
    await ctx.close();
  }
});
test("Lecteur : deux vidéos illisibles ne bouclent pas (fenêtre « Pas de vidéo »), appui manuel sans autre vidéo = simple message", async ({ base }) => {
  const A = ["aaaaaaaaaa1", "Titre (Karaoke Version)", "KaraFun Karaoke"], B = ["bbbbbbbbbb2", "Titre (Karaoke Version)", "Sing King"];
  const routeYt = (list, st) => (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith("/videos")) {
      const ids = (u.searchParams.get("id") || "").split(",").filter(Boolean);
      const map = Object.fromEntries([A, B].map(([id, t, c]) => [id, { id, snippet: { title: t, channelTitle: c }, status: { embeddable: true, privacyStatus: "public" }, contentDetails: {} }]));
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: ids.map((i) => map[i]).filter(Boolean) }) });
      return;
    }
    if (st) st.searches.push(u.searchParams.get("q") || "");
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: list.map(([id, t, c]) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } })) }) });
  };
  const openS1 = async (extra, handler) => {
    const { ctx, page } = await newPhone(base, { s1: SEED.s1 }, { ...(extra || {}) }, { viewport: { width: 1280, height: 800 } });
    if (handler) await ctx.route("https://www.googleapis.com/youtube/**", handler);
    await tab(page, "catalogue");
    await page.click('#list button[data-id="s1"]');
    await page.click('#pane-fiche [data-yt="s1"]');
    await page.waitForSelector("#player:not([hidden])");
    await until(() => page.evaluate(() => document.fullscreenElement === document.querySelector("#player")), 1500, "plein écran PC").catch(() => {});
    await exitPlayerFullscreen(page);
    await until(async () => (await page.locator("#pl-band").isVisible()), 4000, "bande PC visible");
    return { ctx, page };
  };
  const srcOf = (page) => page.locator("#player iframe").getAttribute("src");
  // (a) deux vidéos qui échouent toutes deux : une seule fenêtre « Pas de vidéo », aucune boucle (deux src d'iframe seulement)
  {
    const { ctx, page } = await openS1({ ytKey: "cle-test" }, routeYt([A, B]));
    await until(async () => /aaaaaaaaaa1/.test((await srcOf(page)) || ""), 8000, "1re vidéo karaoké choisie");
    await page.waitForTimeout(400);
    await page.evaluate(() => { window.__srcs = [document.querySelector("#player iframe").src]; const ob = new MutationObserver(() => { const f = document.querySelector("#player iframe"); if (f && f.src && window.__srcs[window.__srcs.length - 1] !== f.src) window.__srcs.push(f.src); }); ob.observe(document.querySelector("#player .pl-video"), { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] }); });
    await ytError(page, "aaaaaaaaaa1");
    await until(async () => /bbbbbbbbbb2/.test((await srcOf(page)) || ""), 4000, "2e vidéo après la 1re erreur");
    await page.waitForTimeout(400);
    await ytError(page, "bbbbbbbbbb2");
    await page.waitForSelector("#novideo:not([hidden])", { timeout: 5000 });
    await page.waitForTimeout(800); // laisse le temps à une éventuelle boucle
    const r = await page.evaluate(() => ({ srcs: window.__srcs || [], nv: !document.querySelector("#novideo").hidden, cache: JSON.parse(localStorage.getItem("karaoke-yt2") || "{}") }));
    check(r.srcs.length === 2 && /aaaaaaaaaa1/.test(r.srcs[0]) && /bbbbbbbbbb2/.test(r.srcs[1]), "deux seules vidéos chargées (pas de retour à la première) : " + JSON.stringify(r.srcs));
    check(r.nv && /Pas de vidéo pour cette chanson/.test(await page.locator("#novideo .modal-title").innerText()), "fenêtre « Pas de vidéo » attendue après deux échecs");
    const e = r.cache["dancing queen|abba"] || {};
    check(JSON.stringify(e.skip) === '["aaaaaaaaaa1","bbbbbbbbbb2"]', "les deux vidéos illisibles doivent rester dans skip : " + JSON.stringify(e));
    await ctx.close();
  }
  // (b) sans clé (vidéo de secours des tests), liste vide : appui manuel = message seulement, la vidéo continue, pas de nokar
  {
    const { ctx, page } = await openS1({ ytKey: "" });
    await until(async () => /aaaaaaaaaa1/.test((await srcOf(page)) || ""), 5000, "vidéo de secours lue");
    await page.click("#pl-band [data-ytmore]");
    await until(async () => /Plus d'autre vidéo karaoké pour cette chanson/.test(await page.locator("#pl-msg").innerText()), 3000, "message sans autre vidéo");
    await page.waitForTimeout(400);
    check(await page.locator("#novideo").isHidden(), "aucune fenêtre « Pas de vidéo » ne doit s'ouvrir sur un appui manuel");
    check(/aaaaaaaaaa1/.test((await srcOf(page)) || ""), "la vidéo en cours doit rester lue");
    check((await songsOf(page)).s1.nokar !== true, "la chanson ne doit pas être marquée « Sans karaoké »");
    const nv = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-novideo") || "[]"));
    check(!nv.includes("dancing queen|abba"), "la chanson ne doit pas être ajoutée à karaoke-novideo : " + JSON.stringify(nv));
    await ctx.close();
  }
  // (c) liste à un seul élément (déjà en cours) : appui manuel = message seulement, pas de fenêtre ni de nokar
  {
    const st = { searches: [] };
    const { ctx, page } = await openS1({ ytKey: "cle-test" }, routeYt([A], st));
    await until(async () => /aaaaaaaaaa1/.test((await srcOf(page)) || ""), 8000, "seule vidéo karaoké choisie");
    await page.click("#pl-band [data-ytmore]");
    await until(async () => /Plus d'autre vidéo karaoké pour cette chanson/.test(await page.locator("#pl-msg").innerText()), 5000, "message sans autre vidéo (liste à 1 élément)");
    await page.waitForTimeout(400);
    check(await page.locator("#novideo").isHidden(), "aucune fenêtre « Pas de vidéo » avec une seule vidéo");
    check(/aaaaaaaaaa1/.test((await srcOf(page)) || ""), "la vidéo en cours doit rester lue");
    check((await songsOf(page)).s1.nokar !== true, "la chanson ne doit pas être marquée « Sans karaoké »");
    check(st.searches.length === 2 && /karaoke version/.test(st.searches[1]), "la 2e recherche doit avoir été tentée une fois : " + JSON.stringify(st.searches));
    await page.click("#pl-band [data-ytmore]");
    await page.waitForTimeout(400);
    check(st.searches.length === 2, "la 2e recherche ne doit pas être refaite : " + st.searches.length);
    await ctx.close();
  }
});
test("Mode télé : accueil, réglages en liste + choix, résultat", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  check(await page.evaluate(() => document.documentElement.classList.contains("tv")), "le mode télé (?tv=1) devrait s'activer");
  const spot = await page.locator("#spot").boundingBox();
  const disc = await page.locator(".disco-home").boundingBox();
  check(spot && disc && disc.y + disc.height <= 540 && spot.width >= 145, "le vinyle et son bouton central doivent tenir sur la télé");
  const tvHome = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
    const sb = document.querySelector("#set-open"), cs = getComputedStyle(sb), ic = sb.querySelector(".sl .ic"), ics = getComputedStyle(ic);
    return { set: r("#set-open"), sum: getComputedStyle(document.querySelector("#set-sum")).display, font: parseFloat(getComputedStyle(document.querySelector("#spot")).fontSize), setFont: parseFloat(getComputedStyle(sb.querySelector(".sl")).fontSize), iconW: parseFloat(ics.width), bg: cs.backgroundColor, bgImg: cs.backgroundImage, borderW: cs.borderTopWidth, borderColor: cs.borderTopColor, shadow: cs.boxShadow, cx: (r("#spot").left + r("#spot").right) / 2 };
  });
  check(tvHome.set && Math.abs((tvHome.set.left + tvHome.set.right) / 2 - 480) <= 1 && tvHome.set.bottom <= 540 - 28 + 1 && tvHome.set.bottom >= 540 - 28 - 1 && tvHome.set.height === 40, "« Réglages du tirage » centré sous le disque, en bas (marge 28 px, hauteur 40 px) attendu : " + JSON.stringify(tvHome.set));
  check(disc && tvHome.set.top >= disc.y + disc.height, "« Réglages du tirage » ne doit pas chevaucher le disque : " + JSON.stringify([tvHome.set.top, disc.y + disc.height]));
  check(tvHome.sum === "none" && tvHome.setFont === 14 && tvHome.iconW === 16, "sans résumé, texte 14 px gras et icône 16 px sur la télé : " + JSON.stringify({ sum: tvHome.sum, font: tvHome.setFont, icon: tvHome.iconW }));
  check(tvHome.bg === "rgba(0, 0, 0, 0)" && tvHome.bgImg === "none" && tvHome.borderW === "1px" && tvHome.borderColor !== "rgba(0, 0, 0, 0)" && tvHome.shadow === "none", "bouton transparent, contour fin discret et sans halo rose : " + JSON.stringify({ bg: tvHome.bg, img: tvHome.bgImg, border: [tvHome.borderW, tvHome.borderColor], shadow: tvHome.shadow }));
  check(tvHome.font >= 19 && tvHome.font <= 26, "texte du bouton proportionné au vinyle sur télé : " + tvHome.font);
  check(Math.abs(tvHome.cx - 480) <= 1, "la roulette devrait rester centrée sur la télé : " + tvHome.cx);
  await page.focus("#spot");
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "set-open", "flèche bas depuis la roulette : « Réglages du tirage » attendu");
  check(/rgb\(255, 210, 63\)|255, 210, 63/.test(await page.evaluate(() => getComputedStyle(document.querySelector("#set-open")).boxShadow)), "contour jaune au focus sur « Réglages du tirage »");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvset:not([hidden])");
  check((await page.locator("#tvset .tvset-title").innerText()) === "Réglages du tirage", "titre des réglages télé absent");
  const sect = (await page.locator("#tvset .tvset-h3").allInnerTexts()).map((s) => s.toLowerCase());
  check(sect.join("|") === "qui chante ?|chansons|ambiance|filtres avancés", "sections de la page unique attendues (une personne, sans jeu) : " + JSON.stringify(sect));
  check((await page.locator('#tvset [data-tvset-act^="who:"]').count()) === 1 && (await page.locator('#tvset [data-tvset-act="add"]').count()) === 1, "avatars des participants et bouton Ajouter attendus");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "who:me", "le focus démarre sur le premier élément de « Qui chante ? »");
  check(/Mes chansons/.test(await page.locator("#tvset .tvset-pill.on").innerText()) && /Au hasard/.test(await page.locator("#tvset .tvset-tile.on").innerText()) && (await page.evaluate(() => document.querySelector('#tvset [data-tvset-act="mood:roue"] use')?.getAttribute("href"))) === "#disco-hasard" && /Aucun/.test(await page.locator("#tvset .tvset-filter").innerText()), "réglages par défaut (Mes chansons, Au hasard avec le dé doré, Filtres Aucun) attendus");
  await page.keyboard.press("ArrowRight");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "add", "flèche droite : bouton Ajouter, puis la colonne Ambiance");
  await page.keyboard.press("ArrowRight");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "mood:roue", "flèche droite : Ambiance « Au hasard »");
  await page.keyboard.press("ArrowRight");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "mood:festif", "flèche droite : « Ça danse »");
  await page.keyboard.press("Enter");
  check(/Ça danse/.test(await page.locator("#tvset .tvset-tile.on").innerText()) && (await page.locator('#tvset [data-tvset-act="mood:festif"]').getAttribute("aria-pressed")) === "true", "OK choisit « Ça danse »");
  await page.click("#tvset [data-tvclose]");
  check(await page.locator("#tvset").isHidden(), "« C'est réglé » devrait fermer les réglages télé");
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  check((await page.locator("#screen .rtitle").count()) === 1, "résultat illisible sur la télé");
  check((await page.locator("#screen .bulbs .bulb").count()) > 0, "pochette en ampoules absente sur la télé");
  const sc = await page.locator("#screen").boundingBox();
  check(sc && sc.y + sc.height <= 540, "le résultat devrait tenir à l'écran de la télé");
  await ctx.close();
});

test("Mode télé : échelle réduite, bandeau d'aperçu compact et état vide sans débordement", async ({ base }) => {
  for (const viewport of [{ width: 960, height: 540 }, { width: 1280, height: 720 }]) {
    const { ctx, page } = await newPhone(base + "?tv=1", null, null, { viewport });
    await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; });
    await page.waitForSelector("#screen h2");
    const m = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, height: b.height, width: b.width, left: b.left, right: b.right, sw: e.scrollWidth, cw: e.clientWidth }; };
      const btns = [...document.querySelectorAll("#screen .actions .btn")].map((e) => e.getBoundingClientRect());
      const tk = getComputedStyle(document.documentElement);
      const sc = parseFloat(tk.getPropertyValue("--tv-scale")) || 1;
      return {
        sc, sh: document.documentElement.scrollHeight, ih: innerHeight,
        pv: r("#preview-bar"), h2: r("#screen h2"), em: r("#screen .empty"), set: r("#set-open"),
        btns: btns.map((b) => ({ top: b.top, bottom: b.bottom, left: b.left, right: b.right })),
        h2text: document.querySelector("#screen h2").innerText, emtext: document.querySelector("#screen .empty").innerText,
        fs: { h2: parseFloat(getComputedStyle(document.querySelector("#screen h2")).fontSize), em: parseFloat(getComputedStyle(document.querySelector("#screen .empty")).fontSize), t2: parseFloat(tk.getPropertyValue("--text-size-tv-2")), t5: parseFloat(tk.getPropertyValue("--text-size-tv-5")) },
      };
    });
    check(m.sh <= m.ih, "débordement en mode télé (" + viewport.width + "×" + viewport.height + ") : " + m.sh + " > " + m.ih);
    check(m.pv.height / m.sc <= 30 && m.pv.width > 0, "bandeau d'aperçu télé compact attendu (≈ 28 px × agrandissement) : " + m.pv.height + " / " + m.sc);
    check(m.h2text === "Rien à chanter pour l'instant" && m.fs.h2 <= 36 && m.h2.height / m.sc <= 42 && m.h2.sw <= m.h2.cw, "titre d'accueil télé sur une ligne (≤ 36 px) attendu : " + m.h2text + " " + m.fs.h2 + "px h=" + m.h2.height);
    check(m.emtext === "Ajoute des chansons ou choisis une playlist Deezer." && m.em.height / m.sc <= 40 && m.em.sw <= m.em.cw, "texte d'accueil télé sur une ligne attendu : " + m.emtext);
    const ag = await page.evaluate(() => getComputedStyle(document.querySelector("#screen .actions")).columnGap);
    check(m.btns.length === 2 && Math.abs(m.btns[0].top - m.btns[1].top) < 2 * m.sc && m.btns[1].left > m.btns[0].right && ag === "24px" && (m.btns[1].left - m.btns[0].right) >= 15 * m.sc, "deux boutons côte à côte, écartés de 24 px (× agrandissement) pour que les cadres jaunes ne se touchent pas : gap " + ag + " " + JSON.stringify(m.btns.map((b) => [Math.round(b.left), Math.round(b.right)])) + " sc=" + m.sc);
    check(m.set.bottom <= m.ih - 28 * m.sc + 1, "« Réglages du tirage » devrait rester visible avec 28 px de marge basse : " + Math.round(m.ih - m.set.bottom));
    check(m.fs.em <= 24 && m.fs.t2 === 24 && m.fs.t5 === 48, "échelle de texte télé réduite attendue (24 / 48 px) : " + JSON.stringify(m.fs));
    await ctx.close();
  }
});

test("Mode télé : lecteur, rideaux Prêt ?/En pause/Bravo !, menu et télécommande", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, { ytKey: "cle-test" }, { viewport: { width: 960, height: 540 }, reducedMotion: "no-preference" });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King"), v("cccccccccc3", "Chanson karaoké", "Autre")] }) });
  });
  await ctx.addInitScript(() => { window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "backButton") window.__back = f; }, exitApp: () => {} } } }; });
  await page.reload();
  await page.waitForSelector("#screen");
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const titre = await page.locator("#screen .rtitle").innerText();
  const artiste = Object.values(SEED).find((x) => x.title === titre).artist;
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test(await page.locator("#player iframe").getAttribute("src")), 8000, "vidéo karaoké choisie");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
  // la télé attend : rideau « Prêt ? » plein écran, pastille avec avatar, bouton « Lancer la vidéo »
  await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "start", 4000, "rideau « Prêt ? »");
  const pre = await page.evaluate(() => {
    const c = document.querySelector(".pl-cover"), r = c.getBoundingClientRect();
    return { txt: c.innerText, rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, av: !!c.querySelector(".av"), pos: getComputedStyle(c).position };
  });
  check(pre.pos === "fixed" && pre.rect.l <= 0.5 && pre.rect.t <= 0.5 && pre.rect.r >= 959.5 && pre.rect.b >= 539.5, "rideau plein écran attendu : " + JSON.stringify(pre.rect));
  check(/Prêt \?/.test(pre.txt) && /Lancer la vidéo/.test(pre.txt) && pre.txt.includes(titre) && pre.txt.includes(artiste) && pre.av, "rideau de départ incomplet : " + pre.txt);
  // OK sur le menu fermé lance la vidéo ET affiche la barre 4 s
  await page.keyboard.press("Enter");
  await until(async () => (await ytGet(page)).st === 1, 3000, "OK lance la vidéo");
  await page.waitForTimeout(300);
  check(await page.evaluate(() => { const P = document.querySelector("#player"), b = document.querySelector("#pl-bar"), cs = getComputedStyle(b); return P.classList.contains("menu") && cs.visibility === "visible" && parseFloat(cs.opacity) > 0.9; }), "OK lance la vidéo et affiche la barre");
  await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "play", 9000, "vitre de lecture");
  // OK avec la barre ouverte mais aucun bouton sélectionné = pause, rideau « En pause » avec « Reprendre »
  await page.keyboard.press("Enter");
  await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "pause", 3000, "rideau « En pause »");
  const pz = (await page.locator(".pl-cover").innerText()).trim();
  check(/En pause/.test(pz) && /Reprendre/.test(pz), "rideau de pause incomplet : " + pz);
  await page.keyboard.press("Enter");
  await until(async () => (await ytGet(page)).st === 1, 3000, "reprise en lecture");
  await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "play", 3000, "vitre de lecture après reprise");
  // flèches gauche / droite = ±10 s ET la barre reste ouverte
  await page.keyboard.press("ArrowRight");
  await until(async () => (await ytGet(page)).t === 10, 3000, "flèche droite = +10 s");
  await page.keyboard.press("ArrowLeft");
  await until(async () => (await ytGet(page)).t === 0, 3000, "flèche gauche = −10 s");
  check(await page.evaluate(() => document.querySelector("#player").classList.contains("menu")), "±10 s laissent la barre affichée");
  // une touche ouvre le menu bas (dans la vidéo) : lecture-pause, titre · artiste, Autre vidéo ; barre de défilement
  await page.keyboard.press("ArrowDown");
  await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 2000, "menu ouvert par la télécommande");
  const opened = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, vis: getComputedStyle(e).visibility }; };
    return {
      bar: r("#pl-bar"), frame: r("#pl-frame"), video: r("#player .pl-video"), title: document.querySelector("#pl-bt").textContent, artist: document.querySelector("#pl-ba").textContent,
      active: (document.activeElement && (document.activeElement.getAttribute("aria-label") || document.activeElement.textContent) || "").trim(),
      links: [...document.querySelectorAll("#pl-bar [data-ytmore]")].map((e) => e.innerText.trim()),
      seek: document.querySelectorAll("#player .pl-seek, #player input[type=range]").length,
      slider: document.querySelectorAll('#pl-bar .pvtrk[role="slider"]').length,
      btns: [...document.querySelectorAll("#pl-bar .pvctl [data-yc]")].map((e) => e.getAttribute("aria-label")),
      defi: document.querySelector("#pl-frame .pvdefi").hidden,
    };
  });
  check(opened.bar.vis === "visible" && opened.bar.t >= opened.frame.t && opened.bar.b <= opened.frame.b, "barre du menu dans le cadre attendue : " + JSON.stringify([opened.bar, opened.frame]));
  check(opened.bar.l >= opened.video.l + 15.5 && opened.bar.r <= opened.video.r - 15.5 && opened.bar.b <= opened.video.b - 15.5 && opened.bar.l >= opened.frame.l + 47, "barre posée DANS la vidéo avec 16 px de marge, sans toucher les ampoules : " + JSON.stringify([opened.bar, opened.video, opened.frame]));
  check(opened.title === titre && opened.artist === artiste, "titre et artiste attendus dans la barre : " + JSON.stringify([opened.title, opened.artist]));
  check(opened.links.length === 1 && opened.links[0] === "Autre vidéo", "lien « Autre vidéo » attendu : " + JSON.stringify(opened.links));
  check(opened.seek === 0 && opened.slider === 1, "barre de défilement attendue sur la télé (sans l'ancien curseur) : " + JSON.stringify([opened.seek, opened.slider]));
  check(opened.defi === true, "pastille « Défi » masquée sans défi attendue");
  check(opened.btns.length === 1 && opened.btns.includes("Pause"), "seul le bouton lecture-pause attendu (plus de −10 s / +10 s) : " + JSON.stringify(opened.btns));
  check(opened.active === "Pause", "bouton lecture-pause sélectionné à l'ouverture du menu : " + opened.active);
  // flèche bas : la sélection passe au bouton suivant (« Autre vidéo »)
  await page.keyboard.press("ArrowDown");
  check(/Autre vidéo/.test(await page.evaluate(() => document.activeElement && (document.activeElement.getAttribute("aria-label") || document.activeElement.textContent) || "")), "flèche bas : bouton suivant attendu");
  // Retour : ferme le menu puis, une deuxième fois, le lecteur
  await page.evaluate(() => window.__back());
  await page.waitForTimeout(80);
  check(!(await page.evaluate(() => document.querySelector("#player").classList.contains("menu"))) && !(await page.locator("#player").isHidden()), "Retour menu ouvert : ferme le menu, pas le lecteur");
  // comptage aux deux tiers puis fin de chanson → « Bravo ! », « La roue arrive… », retour au tirage
  const seedKey = Object.keys(SEED).find((k) => SEED[k].title === titre);
  const seedSung = SEED[seedKey].sung || 0;
  await ytSet(page, { t: 125, st: 1 });
  await until(async () => (await songsOf(page))[seedKey].sung === seedSung + 1, 3000, "chanson comptée aux deux tiers sur la télé");
  await ytSet(page, { st: 0 });
  await until(async () => (await page.locator(".pl-cover").getAttribute("data-mode")) === "end", 3000, "rideau « Bravo ! » sur la télé");
  const endTxt = (await page.locator(".pl-cover").innerText()).trim();
  check(/Bravo/.test(endTxt) && /La roue arrive…/.test(endTxt), "rideau de fin incomplet : " + endTxt);
  check((await page.locator(".pl-cover .confetti").count()) >= 8 && (await page.locator(".pl-cover .seek").count()) === 1, "confettis et trait de progression attendus au rideau de fin");
  await until(() => page.locator("#player").isHidden(), 6000, "retour au tirage 3,5 s après");
  await until(() => page.locator("#spot").isVisible(), 3000, "écran de tirage retrouvé");
  check((await songsOf(page))[seedKey].sung === seedSung + 1, "comptée une seule fois attendu");
  await ctx.close();
});

test("Mode télé : agrandissement automatique (1920×1080, 3840×2160) et glissement de la barre à la souris", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, { ytKey: "cle-test" }, { viewport: { width: 1920, height: 1080 }, reducedMotion: "reduce" });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
  });
  await ctx.addInitScript(() => { window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "backButton") window.__back = f; }, exitApp: () => {} } } }; });
  const people = [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }, { id: "g2", kind: "guest", name: "Karim", avatar: "lion", fond: "orange" }];
  await page.evaluate(([songs, people]) => {
    localStorage.setItem("karaoke-songs", JSON.stringify(songs));
    localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores: { me: 0, g1: 0, g2: 0 }, jokers: { me: ["autre"], g1: ["autre"], g2: ["autre"] }, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0, tours: 3, tour: 1, lastSaid: false } }));
  }, [SEED, people]);
  await page.reload();
  await page.waitForSelector("#screen");
  await page.waitForSelector("#rank-wrap:not([hidden])");
  await page.waitForTimeout(350);
  const geo = () => page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    const tk = getComputedStyle(document.documentElement);
    return { scale: parseFloat(tk.getPropertyValue("--tv-scale")), vw: parseFloat(tk.getPropertyValue("--tv-vw")), vh: parseFloat(tk.getPropertyValue("--tv-vh")), iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, header: r("header.top"), disc: r(".disco-home"), set: r("#set-open"), rank: r("#rank-wrap") };
  });
  let g = await geo();
  check(g.scale === 2 && g.vw === 960 && g.vh === 540 && g.sw === 1920 && g.sh === 1080, "agrandissement ×2 à 1920×1080 (surface 960×540) : " + JSON.stringify(g));
  check(Math.abs(g.header.h - 128) <= 1 && Math.abs(g.disc.w - 740) <= 1 && Math.abs(g.header.w - 1920) <= 1 && Math.abs(g.set.h - 80) <= 1 && g.set.b <= 1080 - 56 + 1, "en-tête, disque et bouton agrandis proportionnellement (×2) : " + JSON.stringify([g.header, g.disc, g.set]));
  await page.setViewportSize({ width: 3840, height: 2160 });
  await page.waitForTimeout(200);
  g = await geo();
  check(g.scale === 4 && g.vw === 960 && g.vh === 540 && Math.abs(g.header.h - 256) <= 1 && Math.abs(g.disc.w - 1480) <= 1 && g.sh === 2160 && g.sw === 3840, "agrandissement ×4 à 3840×2160 : " + JSON.stringify(g));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(200);
  // Réglages sur une seule page : tient en soirée, agrandi
  await page.click("#set-open");
  await page.waitForSelector("#tvset:not([hidden])");
  const s1 = await page.evaluate(() => { const b = document.querySelector("#tvset .tvset-body"), t = document.querySelector('#tvset [data-tvset-act="mood:roue"]').getBoundingClientRect(), root = document.querySelector("#tvset").getBoundingClientRect(); return { scroll: b.scrollHeight <= b.clientHeight + 1, tileW: t.width, rootW: root.width, rootH: root.height, iw: innerWidth, ih: innerHeight }; });
  check(s1.scroll && Math.abs(s1.tileW - 184) <= 1 && s1.rootW === 1920 && s1.rootH === 1080, "Réglages du tirage télé agrandis (une page, tuiles 92 px ×2) : " + JSON.stringify(s1));
  // fenêtre Oui / Non (jeu) centrée et entière à l'écran
  await page.click("#tvset [data-pend]");
  await page.waitForSelector(".ask:not([hidden])");
  const ask = await page.evaluate(() => { const b = document.querySelector(".ask .ask-box").getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; });
  check(ask.l >= 0 && ask.t >= 0 && ask.r <= 1920 && ask.b <= 1080 && ask.w >= 700 && Math.abs((ask.l + ask.r) / 2 - 960) <= 2, "fenêtre du jeu agrandie, centrée et entière : " + JSON.stringify(ask));
  await page.click('.ask [data-ask="0"]');
  await until(() => page.locator(".ask").isHidden(), 3000, "fenêtre Oui / Non fermée");
  // Filtres (#tvcat) et Playlists (#tvpl) plein écran agrandis, retour sur les bons boutons
  await page.click('#tvset [data-tvset-act="filters"]');
  await page.waitForSelector("#tvcat:not([hidden])");
  check(await page.evaluate(() => { const r = document.querySelector("#tvcat").getBoundingClientRect(); return r.left === 0 && r.top === 0 && r.right === 1920 && r.bottom === 1080; }), "écran Filtres télé plein écran agrandi");
  await page.keyboard.press("Escape"); await page.waitForTimeout(120);
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct === "filters"), "retour des Filtres sur le bouton Filtres");
  await page.click('#tvset [data-tvset-act="pl"]');
  await page.waitForSelector("#tvpl:not([hidden])");
  check(await page.evaluate(() => { const r = document.querySelector("#tvpl").getBoundingClientRect(); return r.left === 0 && r.top === 0 && r.right === 1920 && r.bottom === 1080; }), "écran Playlists télé plein écran agrandi");
  await page.keyboard.press("Escape"); await page.waitForTimeout(120);
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct === "pl"), "retour des Playlists sur le bouton Playlists");
  await page.click('#tvset [data-tvset-act="cats"]');
  await page.click("#tvset [data-tvclose]");
  // Profil (#tvprof) plein écran agrandi
  await page.click("#t-profil");
  await page.waitForSelector("#tvprof:not([hidden])");
  check(await page.evaluate(() => { const r = document.querySelector("#tvprof").getBoundingClientRect(), h = document.querySelector("header.top").getBoundingClientRect(); return r.left === 0 && Math.abs(r.top - h.bottom) <= 1 && r.right === 1920 && r.bottom === 1080; }), "écran Profil télé agrandi dans la page, sous le bandeau");
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  // Saisie télé (#saisie) plein écran agrandie
  await page.click("#t-catalogue");
  await page.waitForSelector("#tv-search");
  await page.click("#tv-search");
  await page.waitForSelector("#saisie:not([hidden])");
  check(await page.evaluate(() => { const r = document.querySelector("#saisie").getBoundingClientRect(); return r.left === 0 && r.top === 0 && r.right === 1920 && r.bottom === 1080; }), "écran de saisie télé plein écran agrandi");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#saisie").isHidden(), 2000, "saisie fermée");
  await page.click("#t-tirage");
  await page.waitForSelector("#spot");
  await page.waitForTimeout(150);
  await setRand(page);
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
  await until(async () => (await page.locator("#player .pl-cover").getAttribute("data-mode")) === "start", 4000, "rideau Prêt ?");
  await page.keyboard.press("Enter");
  await until(async () => { const c = await page.locator("#player .pl-cover").getAttribute("data-mode"); return c === "play" || c === "go"; }, 6000, "lecture lancée");
  await page.waitForTimeout(250);
  if (!(await page.evaluate(() => document.querySelector("#player").classList.contains("menu")))) { await page.keyboard.press("ArrowDown"); await page.waitForTimeout(150); }
  const tb = await page.locator("#pl-bar .pvtrk").boundingBox();
  check(tb && tb.width > 400 && tb.y > 540, "barre de défilement agrandie dans la vidéo : " + JSON.stringify(tb));
  await page.mouse.move(tb.x + tb.width * 0.25, tb.y + tb.height / 2);
  await page.mouse.down();
  await page.mouse.move(tb.x + tb.width * 0.6, tb.y + tb.height / 2, { steps: 3 });
  await page.mouse.up();
  let got = null;
  try { await until(async () => { const s = await ytGet(page); got = s; return Math.abs(s.t - 108) <= 8; }, 4000, "position de lecture après glissement"); } catch (e) { got = got || await ytGet(page); }
  check(got && Math.abs(got.t - 108) <= 8, "glissement de la barre à la souris à 1920×1080 : temps visé ≈ 60 % de 180 s : " + JSON.stringify(got));
  await ctx.close();
});

test("Mode télé : lecteur à 1812×895 — cadre entier, barre à chaque touche, aucun élément parasite", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, { ytKey: "cle-test" }, { viewport: { width: 1812, height: 895 }, reducedMotion: "no-preference" });
  await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
    const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King")] }) });
  });
  await ctx.addInitScript(() => { window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "backButton") window.__back = f; }, exitApp: () => {} } } }; });
  await page.reload();
  await page.waitForSelector("#screen");
  // bandeau d'aperçu Netlify visible (comme sur une adresse *.netlify.app) et faux tiroir Netlify injecté sur les aperçus
  await page.evaluate(() => {
    const b = document.querySelector("#preview-bar");
    if (b) b.hidden = false;
    window.dispatchEvent(new Event("resize"));
    const d = document.createElement("div");
    d.setAttribute("data-netlify-deploy-id", "test");
    d.innerHTML = '<iframe title="Netlify Drawer" style="width:780px;height:48px;display:block!important"></iframe>';
    document.body.appendChild(d);
  });
  await page.waitForTimeout(180);
  check(await page.evaluate(() => getComputedStyle(document.querySelector("div[data-netlify-deploy-id]")).display === "none"), "le tiroir Netlify des aperçus (iframe app.netlify.com) doit être masqué : sinon encadré gris d'erreur en bas");
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  const titre = await page.locator("#screen h2").innerText();
  const artiste = Object.values(SEED).find((x) => x.title === titre).artist;
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector("#player:not([hidden])");
  await until(() => page.evaluate(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }), 6000, "lecteur prêt");
  await until(async () => (await page.locator("#player .pl-cover").getAttribute("data-mode")) === "start", 4000, "rideau « Prêt ? »");
  const geo = await page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    const f = r("#pl-frame"), pv = r("#preview-bar"), v = r("#player .pl-video");
    const bulbs = [...document.querySelectorAll("#pl-frame > .bulb")].map((e) => e.getBoundingClientRect());
    return { iw: innerWidth, ih: innerHeight, lay: document.querySelector("#player").dataset.lay, frame: f, video: v, pv, bulbs: bulbs.length, bx: Math.min(...bulbs.map((b) => b.left)), bxr: Math.max(...bulbs.map((b) => b.right)), by: Math.min(...bulbs.map((b) => b.top)), byr: Math.max(...bulbs.map((b) => b.bottom)) };
  });
  check(geo.lay === "tv" && Math.abs(geo.frame.l) <= 0.5 && Math.abs(geo.frame.r - geo.iw) <= 0.5 && Math.abs(geo.frame.t - geo.pv.b) <= 0.5 && Math.abs(geo.frame.b - geo.ih) <= 0.5, "cadre à ampoules collé aux quatre bords (toute la fenêtre sous le bandeau d'aperçu) à 1812×895 : " + JSON.stringify(geo));
  check(geo.bulbs > 20 && geo.bx <= 1 && geo.bxr >= geo.iw - 1 && geo.by <= geo.pv.b + 1 && geo.byr >= geo.ih - 1, "ampoules le long des quatre bords de l'écran à 1812×895 : " + JSON.stringify([geo.bulbs, geo.bx, geo.bxr, geo.by, geo.byr]));
  check(Math.abs(geo.video.w / geo.video.h - 16 / 9) < 0.02 && geo.video.l >= geo.frame.l + 4 && geo.video.r <= geo.frame.r - 4 && geo.video.t >= geo.frame.t + 4 && geo.video.b <= geo.frame.b - 4, "vidéo 16:9 entière dans le cadre plein écran : " + JSON.stringify([geo.video, geo.frame]));
  // OK sur le rideau lance la lecture ET ouvre la barre ; ensuite chaque essai repart de la barre fermée (Retour)
  await page.keyboard.press("Enter");
  await until(async () => { const c = await page.locator("#player .pl-cover").getAttribute("data-mode"); return c === "play" || c === "go"; }, 6000, "lecture lancée au OK");
  await page.waitForTimeout(300);
  const barShown = () => page.evaluate(() => { const P = document.querySelector("#player"), b = document.querySelector("#pl-bar"), cs = getComputedStyle(b), r = b.getBoundingClientRect(); return P.classList.contains("menu") && cs.visibility === "visible" && parseFloat(cs.opacity) > 0.9 && r.width > 100 && r.height > 40; });
  check(await barShown(), "OK avec la barre fermée lance la vidéo et affiche la barre");
  const closeMenu = async () => {
    if (await page.evaluate(() => document.querySelector("#player").classList.contains("menu"))) { await page.evaluate(() => window.__back && window.__back()); await page.waitForTimeout(100); }
    return page.evaluate(() => !document.querySelector("#player").classList.contains("menu"));
  };
  const tries = [];
  const tryOpen = async (label, act) => {
    const closed = await closeMenu();
    await page.waitForTimeout(60);
    await act();
    await page.waitForTimeout(180);
    tries.push({ label, closed, shown: await barShown() });
  };
  await tryOpen("ArrowLeft", () => page.keyboard.press("ArrowLeft"));
  await tryOpen("ArrowRight", () => page.keyboard.press("ArrowRight"));
  await tryOpen("Enter", () => page.keyboard.press("Enter"));
  await tryOpen("ArrowDown", () => page.keyboard.press("ArrowDown"));
  await tryOpen("ArrowUp", () => page.keyboard.press("ArrowUp"));
  await tryOpen("MediaPlayPause", () => page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaPlayPause", bubbles: true, cancelable: true }))));
  await tryOpen("souris", async () => { await page.mouse.move(60, 200); await page.mouse.move(220, 260); });
  await tryOpen("clic", async () => { await page.mouse.click(400, 250); });
  check(tries.every((t) => t.closed && t.shown), "la barre télé doit s'afficher à CHAQUE essai depuis la barre fermée (◀ ▶, OK, ▲▼, touche média, souris, clic) : " + JSON.stringify(tries));
  // messages du lecteur : la barre ouverte reste ouverte
  const kept = [];
  for (let i = 0; i < 5; i++) { await ytSet(page, { t: 25, st: 1 }); await page.waitForTimeout(120); kept.push(await barShown()); }
  check(kept.every(Boolean), "la barre télé ouverte doit rester affichée quand le lecteur envoie ses messages : " + kept.join(","));
  const tvNow = await page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const p = document.querySelector("#pl-bar .pl-play"), i = p.querySelector("svg").getBoundingClientRect(), pb = p.getBoundingClientRect();
    return {
      menu: document.querySelector("#player").classList.contains("menu"), bar: r("#pl-bar"), video: r("#player .pl-video"),
      title: document.querySelector("#pl-bt").textContent, artist: document.querySelector("#pl-ba").textContent,
      time: document.querySelector("#pl-bar .pvt-c").textContent, dur: document.querySelector("#pl-bar .pvt-d").textContent,
      track: Math.round(r("#pl-bar .pvtrk").r - r("#pl-bar .pvtrk").l),
      playIcon: { dx: +(((i.left + i.right) - (pb.left + pb.right)) / 2).toFixed(2), dy: +(((i.top + i.bottom) - (pb.top + pb.bottom)) / 2).toFixed(2) },
    };
  });
  check(tvNow.menu && tvNow.title === titre && tvNow.artist === artiste && tvNow.time === "0:25" && tvNow.dur === "3:00" && tvNow.track >= 200, "barre télé complète avec temps et barre de défilement large : " + JSON.stringify(tvNow));
  check(tvNow.bar.l >= tvNow.video.l + 15.5 && tvNow.bar.r <= tvNow.video.r - 15.5 && tvNow.bar.b <= tvNow.video.b - 15.5, "barre télé entière dans la vidéo : " + JSON.stringify([tvNow.bar, tvNow.video]));
  check(Math.abs(tvNow.playIcon.dx) <= 1 && Math.abs(tvNow.playIcon.dy) <= 1, "icône du bouton lecture centrée dans le disque (télé) : " + JSON.stringify(tvNow.playIcon));
  const stray = await page.evaluate(() => [...document.querySelectorAll("body iframe, body img")].filter((e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; for (let p = e; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.display === "none" || cs.visibility === "hidden") return false; } return !e.closest("#player"); }).map((e) => e.tagName + ":" + (e.src || e.alt || "").slice(0, 40)));
  check(stray.length === 0, "aucun élément parasite (iframe ou image) visible hors du lecteur : " + JSON.stringify(stray));
  const bottomTop = await page.evaluate(() => { const e = document.elementsFromPoint(innerWidth / 2, innerHeight - 4)[0]; return e ? (e.closest("#player") ? "player" : e.closest("#preview-bar") ? "preview" : e.tagName + "." + String(e.className).slice(0, 30)) : ""; });
  check(bottomTop === "player" || bottomTop === "preview", "rien ne doit flotter en bas au centre hors du lecteur : " + bottomTop);
  await ctx.close();
});
test("Lecteur : barre et défi 4 s synchrones — téléphone couché", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 844, height: 390 }, hasTouch: true });
  await page.clock.install();
  await testMenu4s(page, "phone");
  await ctx.close();
});
test("Lecteur : barre et défi 4 s synchrones — télé", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, { ytKey: "cle-test" }, { viewport: { width: 960, height: 540 } });
  await page.clock.install();
  await testMenu4s(page, "tv");
  await ctx.close();
});
test("Lecteur : barre et défi 4 s synchrones — PC plein écran", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
  await page.clock.install();
  await testMenu4s(page, "pcfull");
  await ctx.close();
});
test("Lecteur : défi 4 s synchrone avec la barre — PC fenêtre (bande toujours visible)", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" }, { viewport: { width: 1280, height: 800 } });
  await page.clock.install();
  await testMenu4s(page, "pcwin");
  await ctx.close();
});
test("Mode télé : écran de démarrage et saisie (dictée, puis clavier de secours)", async ({ base }) => {
  // écran de démarrage : logo, nom, slogan, barre de progression ; éteint en mouvement réduit
  {
    const { ctx, page } = await newPhone(base + "?tv=1", null, null, { viewport: { width: 960, height: 540 }, reducedMotion: "no-preference" });
    const sp = await page.evaluate(() => { const s = document.querySelector("#splash"); return { disp: getComputedStyle(s).display, txt: s.innerText, logo: !!s.querySelector("img"), bar: !!s.querySelector(".sp-bar span") }; });
    check(sp.disp !== "none" && sp.logo && sp.bar && /KARAROULETTE/.test(sp.txt) && /Le karaoké au hasard\u202f!/.test(sp.txt), "écran de démarrage télé incomplet : " + JSON.stringify(sp));
    await until(() => page.evaluate(() => { const s = document.querySelector("#splash"); return getComputedStyle(s).visibility === "hidden" || parseFloat(getComputedStyle(s).opacity) === 0; }), 5000, "écran de démarrage éteint après ~3 s");
    await ctx.close();
    const R = await newPhone(base + "?tv=1", null, null, { viewport: { width: 960, height: 540 }, reducedMotion: "reduce" });
    check((await R.page.evaluate(() => getComputedStyle(document.querySelector("#splash")).display)) === "none", "écran de démarrage éteint en mouvement réduit attendu");
    await R.ctx.close();
  }
  // clavier de secours (sans reconnaissance vocale)
  {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
    await ctx.addInitScript(() => { try { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; } catch (e) {} });
    await page.reload();
    await page.waitForSelector("#screen");
    await tab(page, "catalogue");
    await page.waitForSelector("#tv-search");
    await page.click("#tv-search");
    await page.waitForSelector("#saisie:not([hidden])");
    check(await page.locator("#kb-view").isVisible() && await page.locator("#dict-view").isHidden(), "clavier de secours attendu sans reconnaissance vocale");
    const kbUI = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s), b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), t: Math.round(b.top), b: Math.round(b.bottom) }; };
      const k = document.querySelector("#kb-rows .kbkey"), cs = getComputedStyle(k), row = document.querySelector("#kb-rows .kb-row"), body = document.querySelector(".kb-body");
      const af = document.activeElement;
      return {
        title: document.querySelector("#kb-title").textContent, ico: document.querySelector("#kb-hico").getAttribute("href"),
        headBg: getComputedStyle(document.querySelector(".kb-head")).backgroundColor, headH: r(".kb-head").h,
        keyW: r("#kb-rows .kbkey").w, keyH: r("#kb-rows .kbkey").h, keyGap: getComputedStyle(row).columnGap, padGap: getComputedStyle(document.querySelector("#kb-rows")).rowGap,
        focusKey: af && af.classList.contains("kbkey"), focusOutline: cs.outlineWidth, focusColor: cs.outlineColor, focusBg: cs.backgroundImage,
        fieldBorder: getComputedStyle(document.querySelector(".kb-field")).borderTopWidth, fieldFont: parseFloat(getComputedStyle(document.querySelector(".kb-val")).fontSize),
        ph: document.querySelector("#kb-text").dataset.ph, phCss: getComputedStyle(document.querySelector("#kb-text"), "::before").content,
        clearTxt: document.querySelector("#kb-clear").innerText.replace(/\s+/g, " ").trim(), dicterHidden: document.querySelector("#kb-dict").hidden,
        hint: document.querySelector(".kb-hint").innerText, scroll: body.scrollHeight <= body.clientHeight + 1,
        useTxt: document.querySelector("#kb-use").innerText.replace(/\s+/g, " ").trim(), cancelTxt: document.querySelector("#kb-cancel").innerText.trim(),
        keys: document.querySelectorAll("#kb-rows .kbkey").length
      };
    });
    check(kbUI.title === "Chercher une chanson" && kbUI.ico === "#i-magnifying-glass" && kbUI.headBg === "rgb(212, 20, 90)" && kbUI.headH === 56, "bandeau magenta et titre « Chercher une chanson » attendus : " + JSON.stringify(kbUI));
    check(kbUI.keys === 34 && kbUI.keyW === 60 && kbUI.keyH === 48 && kbUI.keyGap === "8px" && kbUI.padGap === "8px", "touches 60×48 espacées de 8 px attendues : " + JSON.stringify(kbUI));
    check(kbUI.focusKey && kbUI.focusOutline === "3px" && kbUI.focusColor === "rgb(255, 255, 255)" && /gradient/.test(kbUI.focusBg), "touche sélectionnée dorée avec contour blanc attendue : " + JSON.stringify([kbUI.focusKey, kbUI.focusOutline, kbUI.focusColor]));
    check(kbUI.fieldBorder === "2px" && kbUI.fieldFont === 24 && kbUI.clearTxt.includes("Tout effacer") && kbUI.dicterHidden, "champ bordure jaune 2 px, texte 24 px, « Tout effacer », sans Dicter sans dictée : " + JSON.stringify(kbUI));
    check(kbUI.ph === "Titre ou artiste" && /Titre ou artiste/.test(kbUI.phCss), "aide du champ vide « Titre ou artiste » attendue : " + JSON.stringify([kbUI.ph, kbUI.phCss]));
    check(/Flèches pour choisir une touche, OK pour l'écrire\./.test(kbUI.hint) && kbUI.useTxt === "Valider" && kbUI.cancelTxt === "Annuler" && kbUI.scroll, "aide, pied Annuler / Valider et tout visible à 960×540 attendus : " + JSON.stringify(kbUI));
    const rows = await page.evaluate(() => [...document.querySelectorAll("#kb-rows .kb-row")].map((r) => [...r.querySelectorAll(".kbkey")].map((k) => k.textContent).join("")));
    check(rows[0] === "azertyuiop" && rows[1] === "qsdfghjklm" && rows[2].startsWith("⇧ Maj") && rows[2].includes("wxcvbn'") && rows[2].endsWith("⌫") && /^123/.test(rows[3]) && rows[3].includes("é è à") && rows[3].includes("Espace") && rows[3].endsWith("-&"), "rangées AZERTY, Maj, ⌫, 123, accents, Espace, - & attendues : " + rows.join(" / "));
    await page.click('#kb-rows [data-kb="d"]');
    await page.click('#kb-rows [data-kb="a"]');
    check((await page.locator("#kb-text").innerText()) === "da", "texte tapé attendu");
    await page.click("#kb-clear");
    check((await page.locator("#kb-text").innerText()) === "", "« Tout effacer » vide le champ");
    await page.click('#kb-rows [data-kb="d"]');
    await page.click('#kb-rows [data-kb=" "]');
    await page.click('#kb-rows [data-kb="n"]');
    check((await page.locator("#kb-text").innerText()) === "d n", "Espace attendu : " + (await page.locator("#kb-text").innerText()));
    await page.click('#kb-rows [data-kb="del"]');
    check((await page.locator("#kb-text").innerText()) === "d ", "⌫ efface une lettre : " + (await page.locator("#kb-text").innerText()));
    await page.click('#kb-rows [data-kb="n"]');
    check((await page.locator("#kb-text").innerText()) === "d n", "⌫ + Espace attendus : " + (await page.locator("#kb-text").innerText()));
    await page.click('#kb-use');
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie fermée");
    check((await page.inputValue("#q")) === "d n" && await page.evaluate(() => document.querySelector("#tv-search").hidden && !document.querySelector("#tv-search-view").hidden && !document.querySelector("#tv-qclear").hidden), "le champ d'origine reçoit le texte et la recherche passe en deux colonnes");
    // OK sur la pastille de recherche : efface le champ et rend le focus à « Chercher »
    await page.click("#tv-qclear");
    await until(() => page.evaluate(() => document.querySelector("#q").value === "" && document.querySelector("#tv-search-view").hidden && !document.querySelector("#tv-search").hidden), 2000, "pastille efface la recherche");
    check((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "tv-search", "la pastille rend le focus à « Chercher »");
    // annuler avec Retour (Échap) : le champ garde son texte
    await page.click("#tv-search");
    await page.waitForSelector("#saisie:not([hidden])");
    await page.click('#kb-rows [data-kb="z"]');
    await page.keyboard.press("Escape");
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie annulée");
    check((await page.inputValue("#q")) === "", "annuler ne doit pas changer le champ");
    // Maj (majuscules) + rangée de chiffres (123)
    await page.click("#tv-search");
    await page.waitForSelector("#saisie:not([hidden])");
    await page.click('#kb-rows [data-kbact="shift"]');
    check((await page.locator("#kb-rows [data-kbact='shift']").getAttribute("aria-pressed")) === "true" && (await page.locator('#kb-rows [data-kb="A"]').innerText()) === "A", "Maj : lettres en majuscules attendues");
    await page.click('#kb-rows [data-kb="A"]');
    check((await page.locator("#kb-text").innerText()) === "A" && (await page.locator('#kb-rows [data-kb="a"]').count()) === 1, "Maj vaut pour une lettre puis revient aux minuscules : " + (await page.locator("#kb-text").innerText()));
    await page.click('#kb-rows [data-kbact="shift"]');
    await page.click('#kb-rows [data-kbact="acc"]');
    const accKeys = await page.evaluate(() => [...document.querySelectorAll("#kb-rows .kb-row")][0].innerText.replace(/\s+/g, ""));
    check(accKeys === "ÉÈÊÀÂÇÙÔÎÏ" && (await page.locator('#kb-rows [data-kbact="acc"]').getAttribute("aria-pressed")) === "true", "rangée d'accents en majuscules quand Maj est actif : " + accKeys);
    await page.click('#kb-rows [data-kb="É"]');
    check((await page.locator("#kb-text").innerText()) === "AÉ" && (await page.locator('#kb-rows [data-kb="é"]').count()) === 1, "accent majuscule tapé puis retour aux minuscules : " + (await page.locator("#kb-text").innerText()));
    await page.click('#kb-rows [data-kbact="layer"]');
    const digits = await page.evaluate(() => [...document.querySelectorAll("#kb-rows .kb-row")][0].innerText.replace(/\s+/g, ""));
    check(digits === "0123456789" && (await page.locator("#kb-rows .kbkey").count()) >= 20, "rangée de chiffres 0-9 attendue : " + digits);
    await page.click('#kb-rows [data-kb="7"]');
    check((await page.locator("#kb-text").innerText()) === "AÉ7", "chiffre tapé attendu : " + (await page.locator("#kb-text").innerText()));
    await page.click("#kb-use");
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie fermée après Maj + accents + chiffre");
    check((await page.inputValue("#q")) === "AÉ7", "Maj + accent + chiffre appliqués au champ");
    // e-mail et symboles (@ . - _ / :) dans le champ e-mail de la connexion télé
    await tab(page, "reglages");
    await page.waitForSelector("#tvprof:not([hidden])");
    await page.keyboard.press("Enter"); // Compte -> écran Connexion (liste + choix)
    await page.waitForSelector('#tvprof [data-tvproflogin="email"]');
    await page.click('#tvprof [data-tvproflogin="email"]');
    await page.waitForSelector("#saisie:not([hidden])");
    if (await page.locator("#dict-view").isVisible()) await page.click("#dict-kb");
    await page.waitForSelector("#kb-view:not([hidden])");
    check((await page.locator("#kb-title").textContent()) === "E-mail" && (await page.locator("#kb-hico").getAttribute("href")) === "#i-envelope", "titre et icône E-mail attendus");
    check((await page.locator("#kb-text").getAttribute("data-ph")) === "Ton e-mail", "aide du champ e-mail « Ton e-mail » attendue");
    await page.click('#kb-rows [data-kb="a"]');
    await page.click('#kb-rows [data-kbact="layer"]');
    await page.click('#kb-rows [data-kb="1"]');
    await page.click('#kb-rows [data-kb="@"]');
    const syms = await page.evaluate(() => [...document.querySelectorAll("#kb-rows .kbkey")].map((k) => k.dataset.kb || "").join(""));
    check([".", "-", "_", "/", ":"].every((c) => syms.includes(c)), "symboles @ . - _ / : attendus sur la couche 123 : " + syms);
    await page.click('#kb-rows [data-kbact="layer"]');
    await page.click('#kb-rows [data-kb="b"]');
    await page.click('#kb-rows [data-kbact="layer"]');
    await page.click('#kb-rows [data-kb="."]');
    await page.click('#kb-rows [data-kbact="layer"]');
    await page.click('#kb-rows [data-kb="f"]');
    await page.click('#kb-rows [data-kb="r"]');
    check((await page.locator("#kb-text").innerText()) === "a1@b.fr", "e-mail composé attendu : " + (await page.locator("#kb-text").innerText()));
    await page.click('#kb-use');
    await until(async () => (await page.inputValue("#acc-email")) === "a1@b.fr", 3000, "e-mail appliqué au champ : " + (await page.inputValue("#acc-email")));
    // mot de passe : la saisie s'ouvre toute seule après l'e-mail ; points affichés dans le champ de saisie du clavier
    await page.waitForSelector("#saisie:not([hidden])");
    check(await page.locator("#kb-view").isVisible() && (await page.locator("#kb-text").innerText()) === "", "clavier direct attendu pour un mot de passe");
    check((await page.locator("#kb-title").textContent()) === "Mot de passe" && (await page.locator("#kb-hico").getAttribute("href")) === "#i-lock", "titre et icône Mot de passe attendus");
    check((await page.locator("#kb-text").getAttribute("data-ph")) === "Ton mot de passe", "aide du champ mot de passe « Ton mot de passe » attendue");
    check(await page.locator("#kb-dict").isHidden(), "pas de bouton Dicter pour un mot de passe");
    // repli : aria-label du champ, et champ #tvam-q
    await page.keyboard.press("Escape");
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie mot de passe annulée");
    for (const [id, aria, title, ph] of [["tmp-saisie-test", "Champ perso", "Champ perso", ""], ["tvam-q", "", "Chercher un ami", "Pseudo de ton ami"]]) {
      await page.evaluate(([id, aria]) => { const i = document.createElement("input"); i.id = id; i.readOnly = true; if (aria) i.setAttribute("aria-label", aria); i.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px"; document.body.appendChild(i); i.click(); }, [id, aria]);
      await page.waitForSelector("#saisie:not([hidden])");
      const h = await page.evaluate(() => ({ title: document.querySelector("#kb-title").textContent, ico: document.querySelector("#kb-hico").getAttribute("href"), ph: document.querySelector("#kb-text").dataset.ph }));
      check(h.title === title && h.ph === ph && (id !== "tvam-q" || h.ico === "#i-magnifying-glass"), "titre/aide du champ " + id + " : " + JSON.stringify(h));
      await page.keyboard.press("Escape");
      await until(() => page.locator("#saisie").isHidden(), 2000, "saisie de test fermée");
      await page.evaluate((id) => { const i = document.getElementById(id); if (i) i.remove(); }, id);
    }
    // rouvrir le mot de passe pour le renseigner et valider
    await page.evaluate(() => { const p = document.querySelector("#acc-pass"); if (p) p.click(); });
    await page.waitForSelector("#saisie:not([hidden])");
    await page.click('#kb-rows [data-kb="s"]');
    await page.click('#kb-rows [data-kb="e"]');
    await page.click('#kb-rows [data-kb="c"]');
    check((await page.locator("#kb-text").innerText()) === "•••", "points attendus pour un mot de passe : " + (await page.locator("#kb-text").innerText()));
    await page.click('#kb-use');
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie mot de passe fermée");
    check((await page.inputValue("#acc-pass")) === "sec", "mot de passe appliqué au champ");
    await ctx.close();
  }
  // dictée (fausse reconnaissance vocale du navigateur) puis clavier de secours
  {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
    await ctx.addInitScript(() => {
      window.SpeechRecognition = class { constructor() { window.__sr = this; } start() { this.started = true; } stop() { if (this.onend) this.onend(); } abort() {} };
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await tab(page, "catalogue");
    await page.click("#tv-search");
    await page.waitForSelector("#saisie:not([hidden])");
    check(await page.locator("#dict-view").isVisible() && (await page.locator("#saisie-h").innerText()) === "Parle, je t'écoute", "écran de dictée attendu");
    check((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "dict-mic", "bouton micro sélectionné à l'ouverture");
    check(await page.evaluate(() => !!window.__sr && window.__sr.started && window.__sr.lang === "fr-FR"), "reconnaissance vocale fr-FR démarrée");
    check(await page.evaluate(() => document.querySelector("#saisie").classList.contains("listening")), "barres animées pendant l'écoute attendues");
    await page.evaluate(() => { const r = [{ transcript: "Dancing Queen" }]; r[0].isFinal = true; window.__sr.onresult({ resultIndex: 0, results: [r] }); });
    check((await page.locator("#dict-text").innerText()) === "Dancing Queen", "texte reconnu affiché attendu");
    await page.click("#dict-kb");
    check(await page.locator("#kb-view").isVisible() && (await page.locator("#kb-text").innerText()) === "Dancing Queen", "le clavier de secours garde le texte reconnu");
    check((await page.locator("#kb-dict").isVisible()) && (await page.locator("#kb-title").textContent()) === "Chercher une chanson", "bouton « Dicter » visible quand la dictée est disponible");
    await page.click("#kb-dict");
    check(await page.locator("#dict-view").isVisible() && (await page.locator("#dict-text").innerText()) === "Dancing Queen", "« Dicter » revient à la vue de dictée avec le texte");
    await page.click("#dict-kb");
    await page.waitForSelector("#kb-view:not([hidden])");
    await page.click("#kb-use");
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie fermée");
    check((await page.inputValue("#q")) === "Dancing Queen", "texte dicté appliqué au champ");
    await until(async () => /Dancing Queen/.test(await page.locator('#tv-search-view [data-tvsr-col="left"]').innerText()), 3000, "colonne « Dans mes chansons » filtrée par le champ (événement input déclenché)");
    // mot de passe avec dictée disponible : pas de bouton « Dicter »
    await page.evaluate(() => { const p = document.querySelector("#acc-pass"); if (p) p.click(); });
    await page.waitForSelector("#saisie:not([hidden])");
    check(await page.locator("#kb-view").isVisible() && (await page.locator("#kb-title").textContent()) === "Mot de passe" && await page.locator("#kb-dict").isHidden(), "pas de bouton Dicter pour un mot de passe même avec la dictée disponible");
    await page.keyboard.press("Escape");
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie mot de passe refermée");
    await ctx.close();
  }
});
test("Ordinateur (1280×800) : accueil et résultat tiennent à l'écran", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { viewport: { width: 1280, height: 800 } });
  const spot = await page.locator("#spot").boundingBox();
  const disc = await page.locator(".disco-home").boundingBox();
  check(spot && disc && disc.width >= 480 && disc.y + disc.height <= 800 && Math.abs(spot.width / disc.width - .465) < .02, "grand vinyle Disco avec son bouton central visible sur ordinateur");
  const home = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width, h: b.height, b: b.bottom }; };
    const sb = document.querySelector("#set-open");
    return { sh: document.documentElement.scrollHeight, set: r("#set-open"), setFont: parseFloat(getComputedStyle(sb.querySelector(".sl")).fontSize), rouletteFont: parseFloat(getComputedStyle(document.querySelector("#spot")).fontSize), av: r("#set-sum .avstack .av"), pip: r("#set-sum .pip"), cx: innerWidth / 2 };
  });
  check(home.sh <= 800, "l'accueil ne devrait pas défiler sur ordinateur : " + home.sh);
  check(home.set.h <= 40 && home.set.w <= 280 && home.setFont >= 14 && home.setFont <= 15 && Math.abs((home.set.l + home.set.r) / 2 - home.cx) <= 1, "« Réglages du tirage » compact et centré attendu sur ordinateur : " + JSON.stringify(home.set) + " " + home.setFont + "px");
  check(home.rouletteFont >= 27 && home.rouletteFont <= 30, "texte « TIRER AU SORT » adapté au vinyle sur ordinateur : " + home.rouletteFont);
  check((!home.av || (home.av.w <= 24 && home.av.h <= 24)) && (!home.pip || (home.pip.w <= 24 && home.pip.h <= 24)), "résumé compact (24 px) attendu sur ordinateur");
  await page.click("#spot");
  await page.waitForSelector("#screen.result");
  check((await page.locator("#screen .rtitle").count()) === 1 && (await page.locator("#screen .res-buttons").isVisible()), "résultat ou actions absents sur ordinateur");
  const doc = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.documentElement.scrollHeight, innerHeight]);
  check(doc[0] <= doc[1] && doc[2] <= doc[3], "débordement sur ordinateur : " + doc.join(","));
  // #113 : à 0 point, le classement s'affiche sur PC dès le début de la soirée (sans couronne), reste caché sur téléphone
  const zero = { people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }], round: [], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString(), game: { mode: "show", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0 } };
  await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), zero);
  await page.reload();
  await page.waitForSelector("#screen");
  const pcZero = await page.evaluate(() => { const r = document.querySelector("#rank-wrap"); return { shown: !!r && !r.hidden && !!r.querySelector(".rank"), rows: r ? r.querySelectorAll(".rk-row").length : 0, crown: r ? r.querySelectorAll(".rk-crown").length : 0, first: r ? r.querySelectorAll(".rk-row.first").length : 0, sh: document.documentElement.scrollHeight, ih: innerHeight }; });
  check(pcZero.shown && pcZero.rows === 2 && pcZero.crown === 0 && pcZero.first === 0 && pcZero.sh <= pcZero.ih, "PC à 0 point : classement visible sans couronne ni .first, accueil dans l'écran : " + JSON.stringify(pcZero));
  await ctx.close();
  const ph = await newPhone(base, SEED);
  await ph.page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), zero);
  await ph.page.reload();
  await ph.page.waitForSelector("#screen");
  check(await ph.page.evaluate(() => { const r = document.querySelector("#rank-wrap"); return !r || r.hidden || !r.querySelector(".rank"); }), "téléphone à 0 point : classement caché (règle « au moins un score > 0 »)");
  await ph.ctx.close();
});

test("Ordinateur : aucune barre de défilement de page (accueil et Mes chansons, avec et sans bandeau d'aperçu)", async ({ base }) => {
  for (const [w, h] of [[1280, 800], [1900, 901]]) {
    for (const pv of [false, true]) {
      const { ctx, page } = await newPhone(base, SEED, null, { viewport: { width: w, height: h } });
      if (pv) await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; window.dispatchEvent(new Event("resize")); });
      await page.waitForSelector("#spot");
      await page.waitForTimeout(80);
      const home = await page.evaluate(() => { const t = document.querySelector(".tirage").getBoundingClientRect(); return { doc: document.documentElement.scrollHeight, ih: innerHeight, tirageBottom: t.bottom }; });
      check(home.doc <= home.ih + 1 && home.tirageBottom <= home.ih + 1, "accueil PC " + w + "×" + h + (pv ? " avec bandeau" : "") + " : la page ne doit pas défiler : " + JSON.stringify(home));
      await page.click("#set-open");
      await page.waitForSelector('#sheet-box[data-kind="party-settings"]');
      const set = await page.evaluate(() => { const f = document.querySelector("#sheet-box .sheet-foot").getBoundingClientRect(); return { doc: document.documentElement.scrollHeight, ih: innerHeight, footTop: f.top, footBottom: f.bottom }; });
      check(set.doc <= set.ih + 1 && set.footTop >= 0 && set.footBottom <= set.ih + 1, "Réglages du tirage PC " + w + "×" + h + (pv ? " avec bandeau" : "") + " : pied visible sans défilement de page : " + JSON.stringify(set));
      await closeSettings(page);
      await tab(page, "catalogue");
      await page.waitForSelector("#list li");
      await page.waitForTimeout(150);
      const cat = await page.evaluate(() => {
        const l = document.querySelector(".catlist").getBoundingClientRect(), f = document.querySelector("#pane-fiche").getBoundingClientRect();
        return { doc: document.documentElement.scrollHeight, ih: innerHeight, catTop: l.top, catBottom: l.bottom, paneBottom: f.bottom, catOverflow: getComputedStyle(document.querySelector(".catlist")).overflowY, paneOverflow: getComputedStyle(document.querySelector("#pane-fiche")).overflowY };
      });
      check(cat.doc <= cat.ih + 1, "Mes chansons PC " + w + "×" + h + (pv ? " avec bandeau" : "") + " : la page ne doit pas défiler : " + JSON.stringify(cat));
      check(cat.catBottom <= cat.ih + 1 && cat.paneBottom <= cat.ih + 1 && cat.catTop >= 0, "volets Mes chansons dans l'écran à " + w + "×" + h + (pv ? " avec bandeau" : "") + " : " + JSON.stringify(cat));
      check(cat.catOverflow === "auto" && cat.paneOverflow === "auto", "les deux volets doivent défiler chacun à l'intérieur : " + JSON.stringify(cat));
      await tab(page, "tirage");
      await page.click("#spot");
      await page.waitForSelector("#screen.result");
      await page.waitForTimeout(120);
      const res = await page.evaluate(() => { const r = document.querySelector("#screen.result").getBoundingClientRect(); return { doc: document.documentElement.scrollHeight, ih: innerHeight, top: r.top, bottom: r.bottom }; });
      check(res.doc <= res.ih + 1 && res.top >= 0 && res.bottom <= res.ih + 1, "résultat PC " + w + "×" + h + (pv ? " avec bandeau" : "") + " : visible sans défilement de page : " + JSON.stringify(res));
      await ctx.close();
    }
  }
});

test("Réglages du tirage : cartes de mode sans débordement (390 et 360) et fenêtre PC à la taille du contenu", async ({ base }) => {
  const withParty = { people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }], round: [], done: [], cur: null, seen: [], game: { mode: "show", scores: { me: 0, g1: 0 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0 } };
  for (const [w, h] of [[390, 844], [360, 740]]) {
    const { ctx, page } = await newPhone(base, SEED, null, { viewport: { width: w, height: h } });
    await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), withParty);
    await page.reload();
    await page.waitForSelector("#screen");
    await openSettings(page);
    const m = await page.evaluate(() => {
      const box = document.querySelector("#sheet-box");
      const br = box.getBoundingClientRect();
      return {
        boxH: br.height,
        cards: [...box.querySelectorAll(".mode-card")].map((c) => { const n = c.querySelector(".mode-name"); const cr = c.getBoundingClientRect(), nr = n.getBoundingClientRect(); return { name: n.textContent, sw: n.scrollWidth, cw: cr.width, nl: nr.left, nr: nr.right, cl: cr.left, cr: cr.right, lines: Math.round(nr.height / parseFloat(getComputedStyle(n).lineHeight)) }; }),
      };
    });
    check(m.cards.length === 3, "3 cartes de mode attendues à " + w + "×" + h);
    for (const c of m.cards) {
      check(c.sw <= c.cw + 0.5, "le nom du mode déborde de sa carte à " + w + "×" + h + " : " + JSON.stringify(c));
      check(c.nl >= c.cl - 0.5 && c.nr <= c.cr + 0.5 && c.lines === 1, "le nom du mode n'est pas sur une ligne dans sa carte à " + w + "×" + h + " : " + JSON.stringify(c));
    }
    check(Math.abs(m.boxH - (h - 64)) <= 1, "hauteur de la fenêtre des réglages changée sur téléphone " + w + "×" + h + " : " + m.boxH);
    await ctx.close();
  }
  const { ctx, page } = await newPhone(base, SEED, null, { viewport: { width: 1280, height: 800 } });
  await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), withParty);
  await page.reload();
  await page.waitForSelector("#screen");
  await openSettings(page);
  const pc = await page.evaluate(() => {
    const box = document.querySelector('#sheet-box[data-kind="party-settings"]');
    const br = box.getBoundingClientRect(), body = box.querySelector(".sbody"), foot = box.querySelector(".sheet-foot");
    const pend = box.querySelector("[data-pend]"), fr = foot.getBoundingClientRect(), pr = pend.getBoundingClientRect();
    return { h: br.height, ih: innerHeight, scroll: body.scrollHeight <= body.clientHeight + 1, gap: fr.top - pr.bottom, pendTop: pr.top, boxTop: br.top, pendVisible: pr.top >= br.top && pr.bottom <= fr.top };
  });
  check(pc.h < pc.ih - 24, "fenêtre des réglages trop haute sur PC : " + pc.h + " pour " + pc.ih);
  check(pc.scroll, "la fenêtre des réglages défile encore sur PC 1280×800");
  check(pc.gap >= 8 && pc.pendVisible, "« Terminer la soirée » doit être entièrement visible avec ≥ 8 px au-dessus du pied : " + JSON.stringify(pc));
  await ctx.close();
});

test("Ordinateur : Mes chansons en deux volets, fiche à droite sans feuille, ambiance enregistrée", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { viewport: { width: 1280, height: 800 } });
  await tab(page, "catalogue");
  await until(async () => await page.locator("#pane-fiche #s-title").count() === 1 && await page.locator("#pane-fiche").isVisible(), 3000, "fiche dans le volet de droite");
  const m = await page.evaluate(() => {
    const l = document.querySelector(".catlist").getBoundingClientRect(), f = document.querySelector("#pane-fiche").getBoundingClientRect();
    return { l: { l: l.left, r: l.right, w: l.width }, f: { l: f.left, r: f.right, w: f.width }, sheet: !document.querySelector("#sheet").hidden, cur: document.querySelector('#list [aria-current="true"]')?.dataset.id, title: document.querySelector("#pane-fiche #s-title").innerText, sw: document.documentElement.scrollWidth, iw: innerWidth };
  });
  check(!m.sheet, "sur PC, la fiche ne doit pas être une feuille par-dessus");
  check(m.l.r <= m.f.l + 1 && m.f.l < m.f.r && m.f.r - m.l.l <= 1200.5, "deux volets côte à côte, largeur totale ≤ 1200 px attendus : " + JSON.stringify(m));
  check(m.cur === "s1" && m.title === "Dancing Queen", "la première chanson devrait être sélectionnée : " + JSON.stringify([m.cur, m.title]));
  check(m.sw <= m.iw, "pas de débordement horizontal sur PC");
  // la fiche tient dans la fenêtre à 1280×800, « Supprimer cette chanson » comprise
  const fit = await page.evaluate(() => { const pane = document.querySelector("#pane-fiche"), del = pane.querySelector("[data-fdel]"), pr = pane.getBoundingClientRect(), dr = del.getBoundingClientRect(); return { sh: pane.scrollHeight, ch: pane.clientHeight, ok: dr.bottom <= pr.bottom + 1 && dr.top >= pr.top }; });
  check(fit.ok && fit.sh <= fit.ch + 1, "la fiche PC doit tenir sans défilement à 1280×800, suppression comprise : " + JSON.stringify(fit));
  // PC : pochette 140 px, cœur rond 40 px qui change le favori, champ du lien vidéo absent
  const pcHead = await page.evaluate(() => {
    const p = document.querySelector("#pane-fiche .fhead .pic").getBoundingClientRect(), h = document.querySelector("#pane-fiche [data-ffav]"), hr = h.getBoundingClientRect();
    return { pic: p.width, heartW: hr.width, label: h.getAttribute("aria-label"), pressed: h.getAttribute("aria-pressed"), link: document.querySelectorAll("#pane-fiche #e-link").length };
  });
  check(Math.abs(pcHead.pic - 140) <= 1 && Math.abs(pcHead.heartW - 40) <= 1 && pcHead.label === "Favori" && pcHead.pressed === "false" && pcHead.link === 0, "en-tête PC (pochette 140 px, cœur 40 px, sans champ lien) inattendu : " + JSON.stringify(pcHead));
  await page.click("#pane-fiche [data-ffav]");
  check((await songsOf(page)).s1.fav === true && (await page.locator("#pane-fiche [data-ffav]").getAttribute("aria-pressed")) === "true", "le cœur de la fiche PC doit changer le favori");
  await page.click("#pane-fiche [data-ffav]");
  check((await songsOf(page)).s1.fav === false, "retoucher le cœur PC doit retirer le favori");
  // cliquer une autre ligne change la fiche de droite, sans ouvrir de feuille
  await page.click('#list button[data-id="s2"]');
  await until(async () => (await page.locator("#pane-fiche #s-title").innerText()) === "Le Lion est mort ce soir", 3000, "fiche de la chanson cliquée");
  check(await page.evaluate(() => document.querySelector("#sheet").hidden && document.querySelector('#list [aria-current="true"]').dataset.id === "s2"), "ligne sélectionnée et feuille restée cachée attendues");
  // ambiance enregistrée tout de suite + toast « Enregistré · Annuler »
  await page.click('#pane-fiche [data-fmood="doux"]');
  check((await songsOf(page)).s2.mood === "doux" && (await songsOf(page)).s2.moodMine === true, "l'ambiance choisie dans le volet doit être enregistrée");
  await until(async () => !(await page.locator("#toast").isHidden()) && /Enregistré/.test(await page.locator("#toast").innerText()), 2000, "toast « Enregistré »");
  check((await page.locator("#toast [data-toast-act]").innerText()) === "Annuler", "« Annuler » attendu dans le toast");
  await page.click("#toast [data-toast-act]");
  check((await songsOf(page)).s2.mood === "festif", "« Annuler » doit remettre l'ambiance d'avant");
  check((await page.locator('#pane-fiche [data-fmood="festif"]').getAttribute("aria-pressed")) === "true", "la tuile restaurée doit être sélectionnée dans le volet");
  // hors mode développeur : ni Paramètres avancés ni champs ; en mode développeur : liste déroulante Langue + champs dans le volet
  check((await page.locator("#pane-fiche [data-ftoggle]").count()) === 0 && (await page.locator("#pane-fiche .fedit").count()) === 0, "hors mode développeur : ni Paramètres avancés ni champs dans le volet PC");
  await page.evaluate(() => localStorage.setItem("karaoke-dev", "1"));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await until(async () => (await page.locator("#pane-fiche #s-title").innerText()) === "Dancing Queen" && await page.locator("#pane-fiche").isVisible(), 3000, "fiche PC en mode développeur");
  await page.click("#pane-fiche [data-ftoggle]");
  const pcAdv = await page.evaluate(() => ({ eLang: document.querySelectorAll("#pane-fiche #e-lang").length, lang: document.querySelector("#pane-fiche #f-lang")?.tagName, fs: document.querySelector("#pane-fiche #f-lang") ? getComputedStyle(document.querySelector("#pane-fiche #f-lang")).fontSize : "", title: !!document.querySelector("#pane-fiche #e-title"), link: document.querySelectorAll("#pane-fiche #e-link").length }));
  check(pcAdv.eLang === 0 && pcAdv.lang === "SELECT" && pcAdv.fs === "16px" && pcAdv.title && pcAdv.link === 0, "paramètres avancés PC (sans Langue #e-lang, pilule #f-lang 16 px, Titre, sans lien) attendus : " + JSON.stringify(pcAdv));
  // 1280 → 900 px : plus de volet, puis retour à 1280 : la feuille ouverte passe dans le volet, jamais deux fiches
  await page.setViewportSize({ width: 900, height: 800 });
  await until(() => page.evaluate(() => !document.documentElement.classList.contains("pc2") && document.querySelector("#pane-fiche").hidden && document.querySelector("#sheet").hidden), 3000, "volet masqué à 900 px");
  await page.click('#list button[data-id="s2"]');
  await until(() => page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet-box").dataset.kind === "song"), 3000, "feuille ouverte à 900 px");
  await page.setViewportSize({ width: 1280, height: 800 });
  await until(async () => page.evaluate(() => document.documentElement.classList.contains("pc2") && document.querySelector("#sheet").hidden && !document.querySelector("#pane-fiche").hidden) && (await page.locator("#pane-fiche #s-title").innerText()) === "Le Lion est mort ce soir", 4000, "la feuille passe dans le volet au retour à 1280 px");
  check(await page.evaluate(() => !document.querySelector("#pane-fiche").hidden && document.querySelector("#sheet").hidden), "jamais deux fiches à l'écran");
  await ctx.close();
});

test("Ordinateur étroit (900 px) : la fiche reste une feuille", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { viewport: { width: 900, height: 800 } });
  await tab(page, "catalogue");
  check(await page.locator("#pane-fiche").isHidden(), "pas de volet à droite sous 1024 px");
  await page.click('#list button[data-id="s2"]');
  await until(() => page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet-box").dataset.kind === "song"), 3000, "feuille de l'étape B");
  check((await page.locator("#sheet-box #s-title").innerText()) === "Le Lion est mort ce soir", "titre dans la feuille attendu");
  await page.click("#sheet-box [data-close]");
  await until(() => page.evaluate(() => document.querySelector("#sheet").hidden), 3000, "feuille fermée");
  await ctx.close();
});

test("Télé : recherche en deux colonnes", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => {
    try { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; } catch (e) {}
    window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "backButton") window.__back = f; }, exitApp: () => { window.__exitApp = (window.__exitApp || 0) + 1; } } } };
    const o = window.setTimeout;
    window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms >= 1000 && ms <= 3300 ? 10 : ms, ...a); };
  });
  const terms = [];
  let holdHello = true, releaseHello = null, helloSeen = false, errorTries = 0;
  let holdAway = true, releaseAway = null, awaySeen = false, holdAwayErr = true, releaseAwayErr = null, awayErrSeen = false;
  const item = (trackName, artistName, y, id) => ({ trackName, artistName, releaseDate: y + "-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/" + id + "/100x100bb.jpg" });
  await ctx.route("https://itunes.apple.com/**", async (route) => {
    const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
    terms.push(term);
    const reply = (arr) => route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: arr.length, results: arr })})` });
    if (term.includes("awayerr")) {
      awayErrSeen = true;
      if (holdAwayErr) await new Promise((r) => { releaseAwayErr = r; });
      return route.abort();
    }
    if (term.includes("away")) {
      awaySeen = true;
      if (holdAway) await new Promise((r) => { releaseAway = r; });
      return reply([item("Away One", "Artiste Away", 2010, "aw1"), item("Away Two", "Artiste Away", 2011, "aw2")]);
    }
    if (term.includes("hello")) {
      helloSeen = true;
      if (holdHello) await new Promise((r) => { releaseHello = r; });
      return reply([item("Hello", "Adele", 2015, "hello1"), item("Hello", "Lionel Richie", 1983, "hello2")]);
    }
    if (term.includes("error")) {
      errorTries++;
      if (errorTries === 1) return route.abort();
      return reply([item("Error Song", "Test Artist", 2020, "err1")]);
    }
    if (term.includes("dancing")) return reply([item("Dancing Queen", "ABBA", 1976, "dq"), item("Dancing in the Dark", "Bruce Springsteen", 1984, "did")]);
    if (term.includes("a")) return reply([item("Alpha", "Artiste A", 2001, "a1"), item("Beta", "Artiste B", 2002, "b1"), item("Gamma", "Artiste C", 2003, "c1")]);
    return reply([]);
  });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.waitForSelector("#tv-search");
  const searchTv = async (q) => {
    await page.click("#tv-search");
    await page.waitForSelector("#saisie:not([hidden])");
    await page.waitForSelector("#kb-view:not([hidden])");
    for (const ch of q) await page.click('#kb-rows [data-kb="' + ch + '"]');
    await page.click("#kb-use");
    await until(() => page.locator("#saisie").isHidden(), 2000, "saisie fermée");
  };
  const clearTv = async (how) => {
    if (how === "back") await page.evaluate(() => window.__back()); else await page.keyboard.press("Escape");
    await until(() => page.evaluate(() => document.querySelector("#tv-search-view").hidden && !document.querySelector("#tv-search").hidden), 2000, "recherche télé effacée");
  };
  const viewInfo = () => page.evaluate(() => {
    const v = document.querySelector("#tv-search-view"), l = v.querySelector('[data-tvsr-col="left"]'), r = v.querySelector('[data-tvsr-col="right"]');
    const row = v.querySelector(".tvsr-row"), add = v.querySelector(".tvsr-add"), head = v.querySelector(".tvsr-head");
    const a = document.activeElement;
    const cs = row ? getComputedStyle(row) : null, ca = add ? getComputedStyle(add) : null;
    const qc = document.querySelector("#tv-qclear"), sb = document.querySelector("#tv-search"), tb = document.querySelector(".tvhead-btns");
    return {
      head: document.querySelector("#tvhead").innerText.replace(/\s+/g, " ").trim(),
      labels: [...v.querySelectorAll(".tvsr-head")].map((e) => e.innerText.replace(/\s+/g, " ").trim()),
      leftRows: [...v.querySelectorAll("[data-tvsr-left]")].map((e) => ({ id: e.dataset.tvsrLeft, t: e.querySelector(".tvsr-t").innerText, a: e.querySelector(".tvsr-a").innerText })),
      rightRows: [...v.querySelectorAll("[data-tvsr-right]")].map((e) => ({ i: +e.dataset.tvsrRight, t: e.querySelector(".tvsr-t").innerText, a: e.querySelector(".tvsr-a").innerText })),
      leftText: l ? l.innerText : "", rightText: r ? r.innerText : "",
      rowStyle: cs ? { h: Math.round(row.getBoundingClientRect().height), bg: cs.backgroundColor, radius: parseFloat(cs.borderRadius), fs: parseFloat(getComputedStyle(row.querySelector(".tvsr-t")).fontSize), as: row.querySelector(".tvsr-a") ? parseFloat(getComputedStyle(row.querySelector(".tvsr-a")).fontSize) : null } : null,
      addStyle: ca && add ? { text: add.innerText, bg: ca.backgroundImage !== "none" ? ca.backgroundImage : ca.backgroundColor, color: ca.color, fs: parseFloat(ca.fontSize), weight: ca.fontWeight, tag: add.tagName } : null,
      qc: { vis: !qc.hidden && qc.offsetParent !== null, inHead: tb.contains(qc), beforeFilters: !!(qc.compareDocumentPosition(document.querySelector("#tv-filters")) & Node.DOCUMENT_POSITION_FOLLOWING), text: qc.innerText.replace(/\s+/g, " ").trim(), h: Math.round(qc.getBoundingClientRect().height) },
      searchHidden: sb.hidden, countHidden: document.querySelector("#count2").hidden, hintHidden: document.querySelector("#tv-hint").hidden, addHidden: document.querySelector("#add-zone").hidden, suggHidden: document.querySelector("#sugg").hidden, emptyHidden: document.querySelector("#empty-state").hidden, listHidden: document.querySelector("#list").hidden,
      focus: a ? (a.dataset.tvsrLeft !== undefined ? "left:" + a.dataset.tvsrLeft : a.dataset.tvsrRight !== undefined ? "right:" + a.dataset.tvsrRight : a.dataset.tvsrRetry !== undefined ? "retry" : a.id || a.tagName) : "",
      headFirst: head ? head.querySelector(".tvsr-lab") ? head.querySelector(".tvsr-lab").innerText : "" : "",
    };
  });
  // 1) aucune chanson à moi : chargement, aide, résultats automatiques, focus sur le 1er « À ajouter »
  await searchTv("hello");
  await until(() => helloSeen, 2000, "requête iTunes automatique lancée");
  let vi = await viewInfo();
  check(/Recherche en ligne…/.test(vi.rightText) && /Pas encore dans tes chansons\./.test(vi.leftText), "chargement en ligne et texte gauche attendus : " + JSON.stringify([vi.leftText, vi.rightText]));
  check(vi.searchHidden && vi.countHidden && vi.hintHidden && vi.addHidden && vi.suggHidden && vi.emptyHidden && vi.listHidden, "éléments normaux masqués pendant la recherche télé : " + JSON.stringify([vi.searchHidden, vi.countHidden, vi.hintHidden, vi.addHidden, vi.suggHidden, vi.emptyHidden, vi.listHidden]));
  check(vi.qc.vis && vi.qc.inHead && vi.qc.beforeFilters && /hello/.test(vi.qc.text) && /Effacer/.test(vi.qc.text) && !/Recherche :/.test(vi.qc.text) && Math.abs(vi.qc.h - 48) <= 1, "pastille de recherche dans l'en-tête avant Filtres attendue : " + JSON.stringify(vi.qc));
  check(vi.labels[0] === "Dans mes chansons · 0" && vi.labels[1] === "À ajouter · 0" && terms.length >= 1, "libellés à 0 et appel iTunes automatique sans bouton attendus : " + JSON.stringify([vi.labels, terms]));
  holdHello = false; if (releaseHello) releaseHello();
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-right]").count()) === 2, 4000, "résultats en ligne affichés");
  await page.waitForTimeout(80);
  vi = await viewInfo();
  check(vi.labels[0] === "Dans mes chansons · 0" && vi.labels[1] === "À ajouter · 2" && vi.focus === "right:0", "focus sur le 1er résultat de droite et compteurs à jour attendus : " + JSON.stringify([vi.labels, vi.focus]));
  check(vi.rowStyle && vi.rowStyle.h === 52 && vi.rowStyle.bg === "rgb(52, 17, 44)" && vi.rowStyle.radius >= 12 && vi.rowStyle.fs === 17 && vi.rowStyle.as === 14, "lignes fines 52 px, fond élevé, rayon et tailles attendus : " + JSON.stringify(vi.rowStyle));
  check(vi.addStyle && vi.addStyle.text === "+ Ajouter" && vi.addStyle.tag === "SPAN" && /gradient/.test(vi.addStyle.bg) && vi.addStyle.fs === 14 && +vi.addStyle.weight >= 800, "pastille décorative « + Ajouter » dorée attendue : " + JSON.stringify(vi.addStyle));
  check(await page.locator("#s-go").isHidden() && await page.locator("#results").isHidden(), "aucun bouton « Chercher sur iTunes » visible pendant la recherche télé");
  // OK ajoute : la chanson passe à gauche, le focus reste à droite à la même position
  await page.keyboard.press("Enter");
  await until(async () => Object.values(await songsOf(page)).length === 7, 4000, "premier ajout depuis la colonne de droite");
  await page.waitForTimeout(80);
  vi = await viewInfo();
  check(vi.leftRows.some((s) => s.t === "Hello" && s.a.startsWith("Adele")) && vi.rightRows.length === 1 && vi.rightRows[0].t === "Hello" && vi.rightRows[0].a.startsWith("Lionel") && vi.labels[0] === "Dans mes chansons · 1" && vi.labels[1] === "À ajouter · 1" && vi.focus === "right:0", "ajout : chanson passée à gauche, focus à droite sur la ligne suivante : " + JSON.stringify([vi.leftRows, vi.rightRows, vi.labels, vi.focus]));
  check(/Ajoutée à mes chansons/.test(await page.locator("#toast").innerText()), "message « Ajoutée à mes chansons » attendu : " + await page.locator("#toast").innerText());
  // deuxième ajout : colonne droite vide -> focus sur la chanson ajoutée à gauche
  await page.keyboard.press("Enter");
  await until(async () => Object.values(await songsOf(page)).length === 8, 4000, "deuxième ajout depuis la droite");
  await page.waitForTimeout(80);
  vi = await viewInfo();
  const lionelId = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("karaoke-songs") || "{}"); return Object.keys(s).find((id) => s[id].title === "Hello" && s[id].artist === "Lionel Richie") || ""; });
  check(vi.rightRows.length === 0 && /Rien trouvé en ligne\./.test(vi.rightText) && vi.labels[1] === "À ajouter · 0" && lionelId && vi.focus === "left:" + lionelId, "colonne droite vide : focus sur la chanson ajoutée à gauche : " + JSON.stringify([vi.focus, lionelId, vi.rightText]));
  // Retour de la fiche ouverte par « Modifier » du message d'ajout : focus sur la chanson ajoutée à gauche
  await page.click("#toast [data-toast-act]");
  await page.waitForSelector("#tvcat:not([hidden])");
  check(/Hello/.test(await page.locator("#tvcat").innerText()), "« Modifier » ouvre la fiche télé de la chanson ajoutée");
  await page.evaluate(() => window.__back());
  await until(() => page.locator("#tvcat").isHidden(), 2000, "fiche du message d'ajout fermée");
  check(await page.evaluate((id) => document.activeElement && document.activeElement.dataset.tvsrLeft === id, lionelId), "Retour de la fiche « Modifier » : focus sur la chanson ajoutée à gauche");
  // Retour efface la recherche et rend le focus à « Chercher »
  await clearTv("back");
  check(await page.evaluate(() => document.querySelector("#q").value === "" && document.activeElement && document.activeElement.id === "tv-search" && !document.querySelector("#list").hidden), "Retour efface la recherche et rend le focus à « Chercher »");
  // 2) une chanson à moi : focus à gauche, résultat en ligne déjà présent exclu
  await searchTv("dancing");
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) === 1 && (await page.locator("#tv-search-view [data-tvsr-right]").count()) >= 1, 4000, "résultats dancing");
  await page.waitForTimeout(80);
  vi = await viewInfo();
  check(vi.leftRows.length === 1 && vi.leftRows[0].id === "s1" && vi.rightRows.length === 2 && vi.rightRows.some((r) => r.t === "Dancing in the Dark") && !vi.rightRows.some((r) => r.t === "Dancing Queen") && vi.focus === "left:s1" && vi.labels[0] === "Dans mes chansons · 1" && vi.labels[1] === "À ajouter · 2", "focus à gauche et exclusion de « Dancing Queen » déjà à moi : " + JSON.stringify([vi.leftRows, vi.rightRows, vi.focus, vi.labels]));
  // Retour de la fiche ouverte depuis la recherche : focus sur la même chanson à gauche
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvcat:not([hidden])");
  check(/Dancing Queen/.test(await page.locator("#tvcat").innerText()), "la fiche télé s'ouvre depuis la recherche");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#tvcat").isHidden(), 2000, "fiche télé fermée");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsrLeft === "s1"), "Retour de la fiche : focus sur la même chanson dans la colonne de gauche");
  // Chanson supprimée depuis la fiche : colonne gauche vide -> première ligne de droite
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvcat:not([hidden])");
  await page.click("#tvcat [data-tvcatdel]");
  await page.waitForSelector('.ask [data-ask="1"]');
  const delAsk = await page.locator(".ask").innerText();
  check(/Dancing Queen — ABBA/.test(delAsk), "confirmation de suppression télé avec « Titre — Artiste » : " + delAsk);
  await page.click('.ask [data-ask="1"]');
  await until(() => page.locator("#tvcat").isHidden(), 3000, "fiche fermée après suppression");
  await page.waitForTimeout(100);
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsrRight === "0"), "chanson supprimée depuis la fiche : focus sur la première ligne de droite");
  // Recherche en cours en passant au Tirage : Retour normal, puis retour sur Mes chansons avec le focus dans les colonnes
  await tab(page, "tirage");
  check(await page.evaluate(() => document.querySelector("#v-catalogue").hidden && document.querySelector("#v-tirage").offsetParent !== null), "la recherche en cours est conservée en passant au Tirage");
  await page.evaluate(() => window.__back());
  await page.waitForTimeout(80);
  check(await page.evaluate(() => (window.__exitApp || 0) === 1 && document.querySelector("#q").value === "dancing"), "sur un autre onglet, Retour se comporte normalement sans effacer la recherche : " + JSON.stringify(await page.evaluate(() => [window.__exitApp, document.querySelector("#q").value])));
  await tab(page, "catalogue");
  await page.waitForTimeout(100);
  check(await page.evaluate(() => { const v = document.querySelector("#tv-search-view"); const a = document.activeElement; return !document.querySelector("#v-catalogue").hidden && !v.hidden && !!a && a.closest("#tv-search-view") !== null; }), "retour sur Mes chansons : recherche toujours affichée et focus dans ses colonnes : " + await page.evaluate(() => { const a = document.activeElement; return a ? a.outerHTML.slice(0, 90) : "aucun"; }));
  await clearTv("escape");
  check(await page.evaluate(() => document.activeElement && document.activeElement.id === "tv-search"), "Échap efface aussi la recherche et rend le focus à « Chercher »");
  // 3) flèches dans les colonnes, en-tête et pastille
  await searchTv("a");
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) >= 6 && (await page.locator("#tv-search-view [data-tvsr-right]").count()) === 3, 4000, "résultats a");
  await page.waitForTimeout(80);
  const leftIds = await page.evaluate(() => [...document.querySelectorAll("#tv-search-view [data-tvsr-left]")].map((e) => e.dataset.tvsrLeft));
  check(await page.evaluate((id) => document.activeElement && document.activeElement.dataset.tvsrLeft === id, leftIds[0]), "focus initial sur la première chanson de gauche");
  await page.keyboard.press("ArrowDown");
  check(await page.evaluate((id) => document.activeElement && document.activeElement.dataset.tvsrLeft === id, leftIds[1]), "▼ descend dans la colonne de gauche");
  await page.keyboard.press("ArrowUp");
  check(await page.evaluate((id) => document.activeElement && document.activeElement.dataset.tvsrLeft === id, leftIds[0]), "▲ remonte dans la colonne de gauche");
  await page.keyboard.press("ArrowUp");
  check(await page.evaluate(() => document.activeElement && document.activeElement.id === "tv-qclear"), "▲ depuis la première ligne va sur la pastille de recherche");
  await page.keyboard.press("ArrowDown");
  check(await page.evaluate((id) => document.activeElement && document.activeElement.dataset.tvsrLeft === id, leftIds[0]), "▼ depuis l'en-tête revient sur la première ligne");
  await page.keyboard.press("ArrowRight");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsrRight === "0"), "▶ passe à la colonne de droite, ligne au même rang");
  await page.keyboard.press("ArrowDown");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsrRight === "1"), "▼ descend dans la colonne de droite");
  await page.keyboard.press("ArrowLeft");
  check(await page.evaluate((id) => document.activeElement && document.activeElement.dataset.tvsrLeft === id, leftIds[1]), "◀ repasse à gauche vers la ligne la plus proche");
  await page.keyboard.press("ArrowLeft");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsrRight === "1"), "◀ depuis la première ligne gauche passe à droite au même rang");
  check((await page.locator("#tv-letter").count()) === 0, "le saut de lettre ◀ ▶ ne s'applique pas pendant une recherche");
  // dernière ligne visible en défilant, page sans défilement aux 3 tailles avec/sans bandeau
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
  const lastVis = await page.evaluate(() => { const c = document.querySelector('#tv-search-view [data-tvsr-col="right"]'), a = document.activeElement, cr = c.getBoundingClientRect(), ar = a.getBoundingClientRect(); return { key: a.dataset.tvsrRight, inList: ar.top >= cr.top - 1 && ar.bottom <= cr.bottom + 1 }; });
  check(lastVis.key === "2" && lastVis.inList, "la ligne focus reste visible dans sa colonne : " + JSON.stringify(lastVis));
  for (const [w, h] of [[960, 540], [1812, 895], [1920, 1080]]) {
    for (const pv of [false, true]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(120);
      await page.evaluate((on) => { document.querySelector("#preview-bar").hidden = !on; window.dispatchEvent(new Event("resize")); }, pv);
      await page.waitForTimeout(140);
      const m = await page.evaluate(() => { const v = document.querySelector("#tv-search-view"), r = v.getBoundingClientRect(); return { doc: document.documentElement.scrollHeight, ih: innerHeight, top: r.top, bottom: r.bottom, vis: !v.hidden }; });
      check(m.vis && m.doc <= m.ih + 1 && m.top >= 0 && m.bottom <= m.ih + 1, "recherche télé sans défilement de page à " + w + "×" + h + (pv ? " avec bandeau" : "") + " : " + JSON.stringify(m));
    }
  }
  await page.setViewportSize({ width: 960, height: 540 });
  await page.evaluate(() => { document.querySelector("#preview-bar").hidden = true; window.dispatchEvent(new Event("resize")); });
  await page.waitForTimeout(120);
  await clearTv("escape");
  // 3b) accents et casse : « beyonce » trouve « Beyoncé » ; filtres actifs : message des chansons masquées
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("karaoke-songs") || "{}");
    s.sb = { title: "Halo", artist: "Beyoncé", year: 2008, style: "Pop", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-07" };
    localStorage.setItem("karaoke-songs", JSON.stringify(s));
    location.reload();
  });
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.waitForSelector("#tv-search");
  await searchTv("beyonce");
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) >= 1 && /Halo/.test(await page.locator("#tv-search-view [data-tvsr-left]").innerText()), 4000, "beyonce trouve Beyoncé");
  vi = await viewInfo();
  check(vi.leftRows.length === 1 && vi.leftRows[0].id === "sb" && /Beyoncé/.test(vi.leftRows[0].a) && vi.focus === "left:sb", "recherche télé insensible aux accents et à la casse : " + JSON.stringify(vi.leftRows));
  // bouton « Voir N chansons » des Filtres télé : N égal à la colonne de gauche
  await page.click("#tv-filters");
  await page.waitForSelector("#tvcat.tvcat-filt:not([hidden])");
  const filterN = (await page.locator("#tvcat [data-tvcatclose]").innerText()).trim();
  check(filterN === "Voir 1 chanson", "bouton des Filtres télé : N égal à la colonne de gauche : " + filterN);
  await page.click("#tvcat [data-tvcatclose]");
  await until(() => page.locator("#tvcat").isHidden(), 2000, "filtres télé fermés (N)");
  const setTvFilter = async (v) => {
    await page.click("#tv-filters");
    await page.waitForSelector("#tvcat.tvcat-filt:not([hidden])");
    await page.click('#tvcat [data-tvcatrow="diff"]');
    await page.waitForSelector('#tvcat [data-tvcatchoice="' + v + '"]');
    await page.click('#tvcat [data-tvcatchoice="' + v + '"]');
    await page.click("#tvcat [data-tvcatclose]");
    await until(() => page.locator("#tvcat").isHidden(), 2000, "filtres télé fermés");
  };
  await setTvFilter("1");
  await page.waitForTimeout(100);
  vi = await viewInfo();
  check(vi.focus === "tv-filters" && vi.leftRows.length === 0 && /1 chanson masquée par tes filtres\./.test(vi.leftText) && !/Pas encore dans tes chansons\./.test(vi.leftText), "retour des Filtres sur « Filtres » et message de 1 chanson masquée : " + JSON.stringify([vi.focus, vi.leftText]));
  await setTvFilter("2");
  await page.waitForTimeout(100);
  vi = await viewInfo();
  check(vi.focus === "tv-filters" && vi.leftRows.length === 1 && vi.leftRows[0].id === "sb" && !/masquée/.test(vi.leftText), "avec le bon filtre, la chanson trouvée réapparaît sans message masqué : " + JSON.stringify([vi.focus, vi.leftRows, vi.leftText]));
  await clearTv("escape");
  // 4) erreur puis « Réessayer »
  await searchTv("error");
  await until(async () => /La recherche en ligne ne répond pas\./.test(await page.locator("#tv-search-view .tvsr-list").last().innerText()), 4000, "erreur recherche en ligne");
  await page.waitForTimeout(800 > 0 ? 80 : 0);
  vi = await viewInfo();
  check(/La recherche en ligne ne répond pas\./.test(vi.rightText) && /Réessayer/.test(vi.rightText) && vi.rightRows.length === 0, "message d'erreur et ligne « Réessayer » attendus : " + JSON.stringify(vi.rightText));
  const retryFocus = await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsrRetry !== undefined);
  if (retryFocus) { await page.keyboard.press("Enter"); } else { await page.focus("#tv-search-view [data-tvsr-retry]"); await page.keyboard.press("Enter"); }
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-right]").count()) === 1, 4000, "résultat après Réessayer");
  await page.waitForTimeout(80);
  vi = await viewInfo();
  check(vi.rightRows.length === 1 && vi.rightRows[0].t === "Error Song" && vi.focus === "right:0" && errorTries === 2, "Réessayer relance la recherche et affiche le résultat : " + JSON.stringify([vi.rightRows, vi.focus, errorTries]));
  await clearTv("escape");
  // 4b) pliage dédié à la recherche télé : accents, casse, apostrophes, parenthèses, ft conservés
  await page.evaluate(() => {
    put("srih", { title: "Stay ft. Mikky Ekko", artist: "Rihanna", year: 2013, style: "Pop", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-08" });
    put("ssat", { title: "(I Can't Get No) Satisfaction", artist: "The Rolling Stones", year: 1965, style: "Rock", diff: 2, lang: "en", mood: "energie", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-09" });
  });
  await searchTv("rihanna");
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) >= 1 && /Stay ft\. Mikky Ekko/.test(await page.locator("#tv-search-view [data-tvsr-left]").innerText()), 4000, "rihanna trouve Stay ft. Mikky Ekko");
  vi = await viewInfo();
  check(vi.leftRows.length === 1 && vi.leftRows[0].id === "srih" && /Rihanna/.test(vi.leftRows[0].a) && vi.focus === "left:srih", "« rihanna » trouve « Stay ft. Mikky Ekko » : " + JSON.stringify(vi.leftRows));
  await clearTv("escape");
  await searchTv("can't get no");
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) >= 1 && /Satisfaction/.test(await page.locator("#tv-search-view [data-tvsr-left]").innerText()), 4000, "can't get no trouve Satisfaction");
  vi = await viewInfo();
  check(vi.leftRows.length === 1 && vi.leftRows[0].id === "ssat" && /\(I Can't Get No\) Satisfaction/.test(vi.leftRows[0].t), "« can't get no » trouve « (I Can't Get No) Satisfaction » : " + JSON.stringify(vi.leftRows));
  await clearTv("escape");
  await page.evaluate(() => { const i = document.querySelector("#q"); i.value = "can\u2019t get no"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) === 1 && /Satisfaction/.test(await page.locator("#tv-search-view [data-tvsr-left]").innerText()), 4000, "apostrophe courbe trouve Satisfaction");
  vi = await viewInfo();
  check(vi.leftRows.length === 1 && vi.leftRows[0].id === "ssat", "apostrophe courbe : « can’t get no » trouve « (I Can't Get No) Satisfaction » : " + JSON.stringify(vi.leftRows));
  await clearTv("escape");
  await searchTv("ft");
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) === 1 && /Stay ft\. Mikky/.test(await page.locator("#tv-search-view [data-tvsr-left]").innerText()), 4000, "ft ne garde que les chansons avec ft");
  vi = await viewInfo();
  check(vi.leftRows.length === 1 && vi.leftRows[0].id === "srih", "« ft » ne renvoie que « Stay ft. Mikky Ekko » : " + JSON.stringify(vi.leftRows));
  await clearTv("escape");
  // 5) réponse iTunes ou erreur arrivée pendant qu'on est sur Tirage, chanson ajoutée ou retirée entre-temps
  await searchTv("away");
  await until(() => awaySeen, 2000, "requête away lancée");
  await tab(page, "tirage");
  holdAway = false; if (releaseAway) releaseAway();
  await page.waitForTimeout(120);
  await page.evaluate(() => { put("sx", { title: "Away Song", artist: "Test Away", year: 2020, style: "Pop", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-10" }); });
  await tab(page, "catalogue");
  await page.waitForTimeout(100);
  vi = await viewInfo();
  check(vi.leftRows.length === 1 && vi.leftRows[0].id === "sx" && vi.rightRows.length === 2 && /Away One/.test(vi.rightText) && !/Recherche en ligne/.test(vi.rightText) && vi.focus === "left:sx", "réponse et chanson ajoutée pendant l'absence : résultats affichés au retour, focus dans les colonnes : " + JSON.stringify([vi.leftRows, vi.rightRows, vi.rightText, vi.focus]));
  await tab(page, "tirage");
  await page.evaluate(() => { remove("sx"); });
  await tab(page, "catalogue");
  await page.waitForTimeout(100);
  vi = await viewInfo();
  check(vi.leftRows.length === 0 && vi.rightRows.length === 2 && /Away One/.test(vi.rightText) && !/Recherche en ligne/.test(vi.rightText) && vi.focus === "right:0", "chanson retirée pendant l'absence : colonne gauche à jour au retour, focus sur la première ligne de droite : " + JSON.stringify([vi.leftRows, vi.focus, vi.rightText]));
  await clearTv("escape");
  await searchTv("awayerr");
  await until(() => awayErrSeen, 2000, "requête awayerr lancée");
  await tab(page, "tirage");
  holdAwayErr = false; if (releaseAwayErr) releaseAwayErr();
  await page.waitForTimeout(120);
  await tab(page, "catalogue");
  await page.waitForTimeout(100);
  vi = await viewInfo();
  check(/La recherche en ligne ne répond pas\./.test(vi.rightText) && /Réessayer/.test(vi.rightText) && !/Recherche en ligne…/.test(vi.rightText) && vi.focus === "retry", "erreur arrivée pendant l'absence : message et « Réessayer » au retour, focus dans la recherche : " + JSON.stringify([vi.rightText, vi.focus]));
  await ctx.close();
});
test("Mode télé : Mes chansons en liste + fiche en deux colonnes, filtres et recherche", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => { window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "backButton") window.__back = f; }, exitApp: () => {} } } }; });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.waitForSelector("#tv-search");
  const top = await page.evaluate(() => {
    const card = document.querySelector('#list button[data-id="s1"]'), pic = card.querySelector(".pic");
    return { qShown: document.querySelector("#q").offsetParent !== null, head: document.querySelector("#tvhead").innerText, rows: document.querySelectorAll("#list > li").length, ch: card.getBoundingClientRect().height, ph: pic.getBoundingClientRect().height, searchFocus: document.activeElement && document.activeElement.id };
  });
  check(!top.qShown, "le champ de recherche ne doit pas être affiché sur la télé");
  check(/Mes chansons/.test(top.head) && /Chercher/.test(top.head), "titre « Mes chansons » et bouton « Chercher » attendus : " + top.head);
  check(top.rows === 6 && top.ch >= 64 && top.ch <= 72 && Math.abs(top.ph - 56) <= 1, "lignes de 64-72 px avec pochette 56 px attendues : " + JSON.stringify(top));
  const al = await page.evaluate(() => { const card = document.querySelector('#list button[data-id="s1"]').getBoundingClientRect(), t = document.querySelector('#tvhead .tvhead-t').getBoundingClientRect(), tt = document.querySelector('#list button[data-id="s1"] .t').getBoundingClientRect(), aa = document.querySelector('#list button[data-id="s1"] .a').getBoundingClientRect(); return { card: card.left, title: t.left, fits: tt.top >= card.top && aa.bottom <= card.bottom + 1 }; });
  check(Math.abs(al.card - al.title) <= 1 && Math.abs(al.title - 48) <= 1, "liste alignée sur la marge gauche de 48 px attendue : " + JSON.stringify(al));
  check(al.fits, "le titre et l'artiste ne doivent pas être rognés dans la ligne télé");
  // hors mode développeur : pas de bouton Paramètres avancés à la télé ; Exclure du tirage est dans la rangée du bas
  await page.click('#list button[data-id="s1"]');
  await page.waitForSelector("#tvcat:not([hidden])");
  check((await page.locator("#tvcat [data-tvcatadv]").count()) === 0 && (await page.locator("#tvcat [data-tvcatplay]").count()) === 1, "hors mode développeur : ni Paramètres avancés ni contenu à la télé");
  await page.evaluate(() => window.__back());
  await until(() => page.locator("#tvcat").isHidden(), 2000, "fiche fermée hors mode développeur");
  await page.evaluate(() => localStorage.setItem("karaoke-dev", "1"));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "catalogue");
  await page.waitForSelector("#tv-search");
  // OK sur une chanson : fiche télé refaite en deux colonnes, focus sur « Lancer la vidéo » (mode développeur)
  await page.click('#list button[data-id="s1"]');
  await page.waitForSelector("#tvcat:not([hidden])");
  const active = (sel) => page.evaluate((s) => { const a = document.activeElement; return !!(a && a.matches && a.matches(s)); }, sel);
  const fiche = await page.evaluate(() => ({
    playFocus: !!(document.activeElement && document.activeElement.hasAttribute("data-tvcatplay")),
    rows: document.querySelectorAll("#tvcat [data-tvcatrow]").length,
    inputs: document.querySelectorAll("#tvcat input,#tvcat textarea,#tvcat select").length,
    text: document.querySelector("#tvcat").innerText,
    moods: document.querySelectorAll("#tvcat [data-fmood]").length,
    diffs: document.querySelectorAll("#tvcat [data-fdiff]").length,
    choices: document.querySelectorAll("#tvcat [data-tvcatchoice]").length,
    heart: document.querySelector("#tvcat [data-ffav]")?.getAttribute("aria-label"),
    heartPressed: document.querySelector("#tvcat [data-ffav]")?.getAttribute("aria-pressed"),
    play: document.querySelector("#tvcat [data-tvcatplay]")?.innerText || "",
    adv: document.querySelector("#tvcat [data-tvcatadv]")?.innerText || "",
    del: document.querySelector("#tvcat [data-tvcatdel]")?.innerText || "",
    nokar: document.querySelector("#tvcat [data-fnokar]")?.innerText || "",
    nokarPressed: document.querySelector("#tvcat [data-fnokar]")?.getAttribute("aria-pressed"),
    mics: [...document.querySelectorAll("#tvcat [data-fdiff]")].map((b) => ({ n: +b.dataset.fdiff, on: b.querySelectorAll(".tvf-dmic:not(.off)").length })),
    meta: document.querySelector("#tvcat .tvf-m")?.innerText || "",
  }));
  check(fiche.playFocus, "focus initial sur « Lancer la vidéo » attendu sur la télé");
  check(fiche.rows === 0 && fiche.inputs === 0 && !/Modifier titre et artiste/.test(fiche.text), "nouvelle fiche télé : ni lignes ni saisie texte");
  check(fiche.moods === 3 && fiche.diffs === 3 && fiche.choices === 0, "3 tuiles d'ambiance et 3 de difficulté attendues : " + JSON.stringify([fiche.moods, fiche.diffs, fiche.choices]));
  check(/Lancer la vidéo/.test(fiche.play) && /Paramètres avancés/.test(fiche.adv) && /Supprimer/.test(fiche.del) && /Exclure du tirage/.test(fiche.nokar) && fiche.nokarPressed === "false" && fiche.heart === "Favori" && fiche.heartPressed === "false", "boutons de la fiche télé incomplets : " + JSON.stringify([fiche.play, fiche.adv, fiche.del, fiche.nokar, fiche.heart]));
  const footOrder = await page.evaluate(() => { const a = document.querySelector("#tvcat [data-tvcatadv]"), n = document.querySelector("#tvcat [data-fnokar]"), d = document.querySelector("#tvcat [data-tvcatdel]"); return { advNokar: !!(a.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING), nokarDel: !!(n.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
  check(footOrder.advNokar && footOrder.nokarDel, "ordre des boutons télé : Paramètres avancés, Exclure du tirage puis Supprimer attendu");
  check(/Ambiance/.test(fiche.text) && /Difficulté/.test(fiche.text) && !/Au hasard/.test(fiche.text) && /Pop|Disco/.test(fiche.meta), "titres de la fiche télé incomplets : " + fiche.text);
  check(fiche.mics.every((m) => m.on === m.n), "micros pleins selon la difficulté attendus sur la télé : " + JSON.stringify(fiche.mics));
  const tvInit = await page.evaluate(() => ({ inert: document.querySelector("header.top").inert && document.querySelector("nav.tabs").inert && document.querySelector("#screen").inert, w: document.querySelector("#tvcat .tvf-cov").getBoundingClientRect().width, fs: parseFloat(getComputedStyle(document.querySelector("#tvcat .tvf-title")).fontSize), af: parseFloat(getComputedStyle(document.querySelector("#tvcat .tvf-artist")).fontSize), mf: parseFloat(getComputedStyle(document.querySelector("#tvcat .tvf-m")).fontSize) }));
  check(tvInit.inert, "en-tête, onglets et #screen doivent être inert tant que la fiche télé est ouverte");
  check(tvInit.w >= 180 && tvInit.fs >= 22 && tvInit.af > tvInit.mf, "pochette, titre et artiste plus grand que la ligne meta attendus : " + JSON.stringify(tvInit));
  // flèches : du bouton « Lancer la vidéo » au cœur, OK bascule le favori ; « Annuler » apparaît dans les petits boutons
  await page.keyboard.press("ArrowRight");
  check(await active("#tvcat [data-ffav]"), "flèche droite : cœur Favori attendu");
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.fav === true, 2000, "favori enregistré par OK");
  check(await active("#tvcat [data-ffav]"), "le focus doit rester sur le cœur après OK");
  check((await page.locator("#tvcat [data-tvcatundo]").count()) === 1 && (await page.locator("#tvcat [data-tvcatundo]").innerText()) === "Annuler", "bouton « Annuler » attendu dans la fiche télé");
  // flèches jusqu'aux tuiles d'ambiance (du cœur : haut vers les boutons puis les tuiles) ; OK sur la tuile choisie l'enlève, OK encore la remet
  for (let i = 0; i < 5 && !(await active("#tvcat [data-fmood]")); i++) { await page.keyboard.press("ArrowUp"); await page.waitForTimeout(50); }
  check(await active("#tvcat [data-fmood]"), "flèches : focus sur une tuile d'ambiance attendu");
  for (let i = 0; i < 3 && (await page.evaluate(() => document.activeElement.dataset.fmood)) !== "festif"; i++) { await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(50); }
  check((await page.evaluate(() => document.activeElement.dataset.fmood)) === "festif", "la tuile « Ça danse » devrait être atteinte aux flèches");
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.mood === "", 2000, "OK sur l'ambiance choisie la retire");
  check((await page.evaluate(() => document.activeElement.dataset.fmood)) === "festif", "le focus reste sur la tuile après OK");
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.mood === "festif", 2000, "OK remet l'ambiance");
  await page.keyboard.press("ArrowRight");
  check((await page.evaluate(() => document.activeElement.dataset.fmood)) === "energie", "flèche droite : « Ça envoie » attendue");
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.mood === "energie", 2000, "ambiance enregistrée par OK");
  check((await page.locator("#tvcat [data-tvcatundo]").count()) === 1, "« Annuler » toujours accessible après l'ambiance");
  // « Annuler » dans la fiche remet l'ambiance d'avant
  await page.click("#tvcat [data-tvcatundo]");
  await until(async () => (await songsOf(page)).s1.mood === "festif", 2000, "« Annuler » dans la fiche restaure l'ambiance");
  // flèches jusqu'aux tuiles de difficulté ; OK sur « Difficile » enregistre et garde le focus
  await page.keyboard.press("ArrowRight");
  for (let i = 0; i < 4 && !(await active("#tvcat [data-fdiff]")); i++) { await page.keyboard.press("ArrowUp"); await page.waitForTimeout(50); }
  check(await active("#tvcat [data-fdiff]"), "flèches : focus sur une tuile de difficulté attendu");
  for (let i = 0; i < 3 && (await page.evaluate(() => document.activeElement.dataset.fdiff)) !== "3"; i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(50); }
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.diff === 3, 2000, "difficulté enregistrée par OK");
  check(await active('#tvcat [data-fdiff="3"]') && (await page.evaluate(() => document.querySelector("#tvcat [data-fdiff='3']").querySelectorAll(".tvf-dmic:not(.off)").length)) === 3, "focus et 3 micros pleins attendus après OK");
  // « Paramètres avancés » (mode développeur) : Langue et Style seulement, plus d'Exclure du tirage ici
  await page.click("#tvcat [data-tvcatadv]");
  await page.waitForTimeout(120);
  check(await active('#tvcat [data-tvcatadvrow="lang"]'), "focus sur la ligne Langue à l'ouverture des paramètres avancés");
  const advText = await page.locator("#tvcat").innerText();
  check(/Paramètres avancés/.test(advText) && /Langue/.test(advText) && /Style/.test(advText) && !/Exclure du tirage/.test(advText) && !/Sans karaoké/.test(advText), "contenu des paramètres avancés télé incomplet : " + advText);
  check(/Lancer la vidéo/.test(advText), "la colonne gauche doit rester visible dans les paramètres avancés");
  // Style → choix → OK → retour aux paramètres avancés avec le focus sur Style
  await page.keyboard.press("ArrowDown");
  check(await active('#tvcat [data-tvcatadvrow="style"]'), "flèche bas : ligne Style attendue");
  await page.keyboard.press("Enter");
  await until(async () => (await page.locator("#tvcat [data-tvcatchoice]").count()) >= 10, 2000, "choix de style dans la colonne droite");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvcatchoice)) === "Disco / Funk", "style coché « Disco / Funk » sélectionné attendu");
  for (let i = 0; i < 4; i++) { await page.keyboard.press("ArrowUp"); await page.waitForTimeout(30); }
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvcatchoice)) === "Rock", "flèches : choix « Rock » attendu");
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.style === "Rock", 2000, "style enregistré par OK");
  check((await songsOf(page)).s1.styleMine === true, "un style choisi à la télé doit poser styleMine : " + JSON.stringify((await songsOf(page)).s1.styleMine));
  check((await page.locator("#tvcat [data-tvcatchoice]").count()) === 0 && await active('#tvcat [data-tvcatadvrow="style"]'), "retour aux paramètres avancés, focus sur Style attendu");
  // Choix Langue : titre visible, lignes compactes à fond, 8 px d'écart, choix sélectionné visible ; Retour en cascade
  await page.keyboard.press("ArrowUp");
  check(await active('#tvcat [data-tvcatadvrow="lang"]'), "flèche haut : ligne Langue attendue");
  await page.keyboard.press("Enter");
  await until(async () => (await page.locator("#tvcat [data-tvcatchoice]").count()) >= 7, 2000, "choix de langue dans la colonne droite");
  const langList = await page.evaluate(() => {
    const cap = document.querySelector("#tvcat .tvf-r-list .tvf-cap"), cr = cap.getBoundingClientRect();
    const choices = [...document.querySelectorAll("#tvcat [data-tvcatchoice]")], r0 = choices[0].getBoundingClientRect(), r1 = choices[1].getBoundingClientRect(), chosen = choices.find((b) => b.dataset.tvcatchoice === "en"), kr = chosen.getBoundingClientRect();
    const cs = getComputedStyle(choices[0]);
    return { capText: cap.innerText, capTop: cr.top, capBottom: cr.bottom, capVisible: cr.top >= 28 - 1 && cr.bottom < innerHeight - 28 + 1, n: choices.length, gap: Math.round(r1.top - r0.bottom), bg: cs.backgroundColor, radius: parseFloat(cs.borderRadius), chosenVisible: kr.top >= 28 - 1 && kr.bottom <= innerHeight - 28 + 1, active: document.activeElement && document.activeElement.dataset.tvcatchoice };
  });
  check(langList.capText === "Langue" && langList.capVisible && langList.n >= 7 && langList.gap >= 8 && langList.gap <= 12 && langList.bg === "rgb(52, 17, 44)" && langList.radius >= 8 && langList.chosenVisible && langList.active === "en", "liste Langue télé (titre visible, lignes compactes à fond, choix sélectionné visible) inattendue : " + JSON.stringify(langList));
  await page.evaluate(() => window.__back());
  await page.waitForTimeout(120);
  check((await page.locator("#tvcat [data-tvcatchoice]").count()) === 0 && await active('#tvcat [data-tvcatadvrow="lang"]'), "Retour ferme d'abord les choix Langue, focus rendu à la ligne Langue");
  await page.evaluate(() => window.__back());
  await page.waitForTimeout(120);
  check(!(await page.locator("#tvcat").isHidden()) && (await page.locator("#tvcat [data-tvcatadvrow]").count()) === 0 && (await page.locator("#tvcat [data-tvcatplay]").count()) === 1, "Retour ferme ensuite les paramètres avancés");
  check(await active("#tvcat [data-tvcatadv]"), "focus rendu au bouton Paramètres avancés");
  // Exclure du tirage : bouton à cocher dans la rangée du bas, OK bascule et garde le focus
  await page.keyboard.press("ArrowRight");
  check(await active("#tvcat [data-fnokar]"), "flèche droite : bouton Exclure du tirage attendu");
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.nokar === true, 2000, "Exclure du tirage activé par OK");
  check(await active("#tvcat [data-fnokar]") && (await page.locator("#tvcat [data-fnokar]").getAttribute("aria-pressed")) === "true", "le focus et aria-pressed restent sur le bouton Exclure du tirage");
  const nokarTv = await page.evaluate(() => { const b = document.querySelector("#tvcat [data-fnokar]"), cs = getComputedStyle(b); return { color: cs.color, icon: b.querySelector("use")?.getAttribute("href") }; });
  check(nokarTv.color === "rgb(255, 210, 63)" && nokarTv.icon === "#i-check", "Exclure du tirage coché à la télé : texte jaune et case cochée attendus : " + JSON.stringify(nokarTv));
  await page.keyboard.press("Enter");
  await until(async () => (await songsOf(page)).s1.nokar === false, 2000, "Exclure du tirage désactivé par OK");
  await page.evaluate(() => window.__back());
  await until(async () => page.locator("#tvcat").isHidden(), 2000, "Retour ferme la fiche");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.id)) === "s1", "le focus revient sur la chanson d'origine");
  check(await page.evaluate(() => !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert), "l'en-tête et les onglets ne doivent plus être inert après la fermeture");
  // Filtres sur télé : liste + choix, Tout effacer
  await page.click("#tv-filters");
  await page.waitForSelector("#tvcat:not([hidden])");
  check((await page.locator("#tvcat [data-tvcatrow]").count()) === 7 && /Filtres/.test(await page.locator("#tvcat").innerText()), "panneau Filtres en liste + choix attendu");
  const tvRows = await page.evaluate(() => [...document.querySelectorAll("#tvcat [data-tvcatrow]")].map((b) => b.querySelector(".ltxt").textContent));
  check(tvRows.join("|") === "Ambiance|Difficulté|Langue|Époque|Style|Favoris seulement|Tri", "ordre des filtres télé (ni Infos à vérifier) : " + tvRows.join("|"));
  const tvRowIcons = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#tvcat [data-tvcatrow]")].map((b) => [b.dataset.tvcatrow, b.querySelector("use")?.getAttribute("href") || ""])));
  check(tvRowIcons.mood === "#disco-hasard" && tvRowIcons.diff === "#disco-mic" && tvRowIcons.lang === "#i-compass", "icônes des lignes Ambiance (dé), Difficulté (micro) et Langue (boussole) attendues : " + JSON.stringify(tvRowIcons));
  await page.keyboard.press("ArrowRight");
  await until(async () => (await page.locator("#tvcat [data-tvcatchoice]").count()) >= 4, 2000, "choix d'ambiance des filtres");
  const tvMood = await page.evaluate(() => [...document.querySelectorAll("#tvcat [data-tvcatchoice]")].map((b) => ({ l: b.querySelector(".crow-lab").textContent.trim(), n: b.querySelector(".crow-count") ? b.querySelector(".crow-count").textContent.trim() : "", ico: b.querySelector(".crow-ico use")?.getAttribute("href") || "" })));
  check(tvMood.length === 4 && tvMood.map((x) => x.l).join("|") === "Au hasard|Ça danse|Ça envoie|Émotion" && tvMood.map((x) => x.ico).join(",") === "#disco-hasard,#disco-danse,#disco-rock,#disco-emotion" && tvMood.map((x) => x.n).join(",") === ",2,2,2", "4 choix d'ambiance télé avec icônes disco et compteurs : " + JSON.stringify(tvMood));
  const fitMood = await page.evaluate(() => { const col = document.querySelector("#tvcat .tvs-right"), rows = [...document.querySelectorAll("#tvcat [data-tvcatchoice]")], last = rows[rows.length - 1].getBoundingClientRect(), head = document.querySelector("#tvcat .tvs-colhead").getBoundingClientRect(), firstRow = document.querySelector('#tvcat [data-tvcatrow="mood"]').getBoundingClientRect(); return { scroll: col.scrollHeight <= col.clientHeight + 1, lastBottom: last.bottom, colBottom: col.getBoundingClientRect().bottom, top: head.top, firstTop: firstRow.top }; });
  check(fitMood.scroll && fitMood.lastBottom <= fitMood.colBottom + 1 && Math.abs(fitMood.top - fitMood.firstTop) <= 4, "les 4 choix d'ambiance doivent tenir en haut de la colonne sans défiler à 960×540 : " + JSON.stringify(fitMood));
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await until(async () => (await page.locator("#list > li").count()) === 2 && /Dancing Queen/.test(await page.locator("#list").innerText()), 3000, "liste filtrée sur une ambiance");
  check(!(await page.locator("#tvcat").isHidden()) && await page.evaluate(() => document.querySelector("#sheet").hidden), "le panneau reste ouvert, sans feuille");
  await page.click('#tvcat [data-tvcatreset]');
  await until(async () => (await page.locator("#list > li").count()) === 6, 3000, "Tout effacer remet les 6 chansons");
  await page.click('#tvcat [data-tvcatrow="diff"]');
  await until(async () => (await page.locator("#tvcat [data-tvcatchoice]").count()) === 4, 2000, "choix de difficulté des filtres");
  const tvDiff = await page.evaluate(() => [...document.querySelectorAll("#tvcat [data-tvcatchoice]")].map((b) => ({ l: b.querySelector(".crow-lab").textContent.trim(), n: b.querySelector(".crow-count") ? b.querySelector(".crow-count").textContent.trim() : "", mics: b.querySelectorAll(".tvf-dmic").length, on: b.querySelectorAll(".tvf-dmic:not(.off)").length })));
  check(tvDiff.map((x) => x.l).join("|") === "Toutes|Facile|Moyen|Difficile" && tvDiff.every((x) => x.mics === 3) && tvDiff.map((x) => x.on).join(",") === "0,1,2,3" && tvDiff.map((x) => x.n).join(",") === ",1,2,3", "choix de difficulté télé avec 3 micros et compteurs : " + JSON.stringify(tvDiff));
  const fitDiff = await page.evaluate(() => { const col = document.querySelector("#tvcat .tvs-right"), rows = [...document.querySelectorAll("#tvcat [data-tvcatchoice]")], last = rows[rows.length - 1].getBoundingClientRect(); return { scroll: col.scrollHeight <= col.clientHeight + 1, lastBottom: last.bottom, colBottom: col.getBoundingClientRect().bottom }; });
  check(fitDiff.scroll && fitDiff.lastBottom <= fitDiff.colBottom + 1, "les 4 choix de difficulté doivent tenir sans défiler à 960×540 : " + JSON.stringify(fitDiff));
  await page.click('#tvcat [data-tvcatclose]');
  await until(async () => page.locator("#tvcat").isHidden(), 2000, "panneau de filtres fermé");
  check((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "tv-filters", "focus rendu à Filtres");
  // « Chercher » ouvre la saisie télé et filtre la liste
  await page.click("#tv-search");
  await page.waitForSelector("#saisie:not([hidden])");
  if (await page.locator("#dict-view").isVisible()) await page.click("#dict-kb");
  await page.waitForSelector("#kb-view:not([hidden])");
  await page.click('#kb-rows [data-kb="z"]');
  await page.click('#kb-use');
  await until(async () => page.locator("#saisie").isHidden(), 2000, "saisie fermée");
  check((await page.inputValue("#q")) === "z", "le champ reçoit le texte cherché");
  await until(async () => (await page.locator("#tv-search-view [data-tvsr-left]").count()) === 1 && /Zombie/.test(await page.locator("#tv-search-view [data-tvsr-left]").innerText()), 3000, "colonne gauche filtrée par la recherche télé");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsrLeft === "s4"), "le focus est sur la chanson trouvée à gauche");
  const qline = await page.evaluate(() => { const b = document.querySelector("#tv-qclear"); return { vis: !b.hidden && b.offsetParent !== null, txt: b.innerText.replace(/\s+/g, " ").trim(), inHead: document.querySelector(".tvhead-btns").contains(b) }; });
  check(qline.vis && qline.inHead && /z/.test(qline.txt) && /Effacer/.test(qline.txt) && !/Recherche :/.test(qline.txt), "pastille « ✕ Effacer » dans l'en-tête attendue sur la télé : " + JSON.stringify(qline));
  await page.click("#tv-qclear");
  await until(async () => (await page.locator("#list > li").count()) === 6 && (await page.inputValue("#q")) === "", 3000, "la pastille efface la recherche");
  check((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "tv-search", "le focus revient sur « Chercher »");
  // une idée ajoutée : « Modifier » ouvre la fiche liste + choix de la télé, pas de feuille à champ texte
  await until(async () => (await page.locator("#sg-list > li").count()) === 6, 6000, "idées affichées sur la télé");
  await page.click("#sg-list > li:first-child [data-sadd]");
  await until(async () => !(await page.locator("#toast").isHidden()), 3000, "toast « Ajoutée · Modifier »");
  await page.click("#toast [data-toast-act]");
  await page.waitForSelector("#tvcat:not([hidden])");
  check((await page.locator("#tvcat input, #tvcat textarea, #tvcat select").count()) === 0 && (await page.locator("#tvcat [data-tvcatplay]").count()) === 1 && (await page.locator("#tvcat [data-fmood]").count()) === 3 && await page.evaluate(() => document.querySelector("#sheet").hidden), "« Modifier » sur la télé doit ouvrir la fiche télé, sans champ texte ni feuille");
  await ctx.close();
});

// ---------- Comptes ----------
const EMAIL = "test@exemple.fr";
const PASS = "motdepasse-test";
async function authMode(page, create) {
  const isCreate = (await page.locator("#acc-submit").innerText()).includes("Créer");
  if (isCreate !== !!create) await page.click("#acc-switch");
}
async function signUp(page, email, pass, create) {
  await tab(page, "reglages");
  const go = page.locator("#prof-side [data-popenlogin], #prof-pane [data-popenlogin]").first();
  if (await go.count()) await go.click();
  await authMode(page, create);
  await page.fill("#acc-email", email);
  await page.fill("#acc-pass", pass);
  await page.click("#acc-submit");
}
// après la première connexion d'un compte sans profil, la fenêtre « Bienvenue ! » s'ouvre : on la remplit ou on la ferme
async function welcome(page, pseudo, avatar) {
  await until(() => page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet-box").dataset.kind === "profile"), 10000, "fenêtre « Bienvenue ! »");
  if (!pseudo) return page.click('#sheet-box .ffoot [data-close]');
  await page.fill("#p-pseudo", pseudo);
  await page.click(`#sheet-box [data-av="${avatar || "chouette"}"]`);
  await page.click("#sheet-box [data-psave]");
}
const uidOf = (page) => page.evaluate(() => localStorage.getItem("karaoke-account"));
const statusOf = (page) => page.locator("#status-t").innerText();
const waitOn = (page, ms, label) => until(async () => (await page.locator("#v-reglages").getAttribute("data-on")) === "1", ms, label);
const waitOff = (page, ms, label) => until(async () => (await page.locator("#v-reglages").getAttribute("data-on")) === "0", ms, label);
// déconnexion par la fenêtre Oui / Non (Oui = déconnecter, Non = rester connecté)
async function signOut(page, yes) {
  if (await page.locator("#v-reglages").isHidden()) await tab(page, "reglages");
  const link = page.locator("#prof-side [data-plogout], #prof-pane .prof-out [data-plogout]");
  if (await link.count()) await link.first().click(); else await page.click("#tvprof [data-tvplogout]");
  await page.waitForSelector(".ask");
  await page.click(`.ask [data-ask="${yes ? "1" : "0"}"]`);
}

test("Compte : création, envoi du catalogue, deuxième appareil, mises à jour en direct", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, "court", true);
  check(/8 caractères/.test(await A.page.locator("#acc-pass-err").innerText()), "un mot de passe trop court devrait être refusé");
  check((await A.page.locator("#acc-pass-f.err").count()) === 1, "le champ mot de passe en erreur devrait être signalé");
  await signUp(A.page, EMAIL, PASS, true);
  await waitOn(A.page, 15000, "compte créé et connecté sur A");
  await welcome(A.page);
  const uid = await uidOf(A.page);
  await until(async () => Object.keys((await onlineSongs(uid)) || {}).length === 6, 15000, "les 6 chansons de A arrivent dans le compte");
  await until(async () => /En ligne/.test(await statusOf(A.page)), 8000, "statut « En ligne » sur A");
  check(await A.page.locator("#acc-verify").isVisible(), "le rappel « confirme ton adresse » devrait s'afficher");

  // deuxième appareil, vide : il reçoit le catalogue
  const B = await newPhone(base, null);
  await signUp(B.page, EMAIL, "mauvais-mot-de-passe", false);
  await until(async () => /incorrect/.test(await B.page.locator("#acc-pass-err").innerText()), 8000, "message « mot de passe incorrect »");
  check((await B.page.locator("#acc-pass-f.err").count()) === 1, "le champ mot de passe en erreur devrait être signalé");
  await signUp(B.page, EMAIL, PASS, false);
  await until(async () => Object.keys(await songsOf(B.page)).length === 6, 15000, "l'appareil B reçoit les 6 chansons");
  await welcome(B.page);

  // A met un favori : B le voit tout seul, sans rien toucher
  await tab(A.page, "catalogue");
  await A.page.locator("#list [data-lfav]").first().click();
  const favA = Object.values(await songsOf(A.page)).filter((s) => s.fav).map((s) => s.title).sort().join();
  await until(async () => Object.values(await songsOf(B.page)).filter((s) => s.fav).map((s) => s.title).sort().join() === favA, 10000, "le favori arrive en direct sur B");

  // B supprime une chanson : elle disparaît en ligne et sur A
  await B.page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("karaoke-songs"));
    delete s[Object.keys(s).find((k) => s[k].title === "Zombie")];
    localStorage.setItem("karaoke-songs", JSON.stringify(s));
  });
  await B.page.reload();
  await until(async () => !Object.values((await onlineSongs(uid)) || {}).some((s) => s.title === "Zombie"), 15000, "la suppression arrive en ligne");
  await until(async () => !Object.values(await songsOf(A.page)).some((s) => s.title === "Zombie"), 10000, "la suppression arrive sur A");

  // B se déconnecte par la fenêtre Oui / Non : l'appareil est vidé, le compte garde tout
  await tab(B.page, "reglages");
  await signOut(B.page, true);
  await waitOff(B.page, 8000, "déconnexion de B");
  check(Object.keys(await songsOf(B.page)).length === 0, "l'appareil B devrait être vidé après déconnexion");
  check(Object.keys((await onlineSongs(uid)) || {}).length === 5, "le compte devrait garder ses 5 chansons");
  check(/Sur cet appareil/.test(await statusOf(B.page)), "le statut de B devrait revenir à « Sur cet appareil »");
  await A.ctx.close();
  await B.ctx.close();
});

test("Compte : connexion Google native dans l'appli Android", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  // fausse enveloppe Android avec un faux plugin Google qui renvoie un jeton (le simulateur Firebase accepte un jeton JSON)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    window.Capacitor = { Plugins: { App: { addListener() {}, exitApp() {} },
      FirebaseAuthentication: { signInWithGoogle: async () => ({ credential: { idToken: JSON.stringify({ sub: "g-12345", email: "chanteur@exemple.fr", email_verified: true, provider_id: "google.com" }) } }) } } };
  });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.click("#prof-side [data-popenlogin]");
  check(await page.locator("#acc-google").isVisible(), "le bouton Google doit rester visible quand la connexion native existe");
  await page.click("#acc-google");
  await waitOn(page, 15000, "connecté avec Google via le jeton natif");
  check(/chanteur@exemple\.fr/.test(await page.locator("#prof-side").innerText()), "l'e-mail Google devrait s'afficher");
  await ctx.close();
});

test("Compte : la connexion reste après réouverture, et l'e-mail déjà pris est signalé", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await waitOn(A.page, 15000, "compte créé");
  await welcome(A.page);
  await A.page.reload();
  await until(async () => /En ligne/.test(await statusOf(A.page)), 15000, "toujours connecté après réouverture");
  const B = await newPhone(base, null);
  await signUp(B.page, EMAIL, PASS, true);
  await until(async () => /existe déjà/.test(await B.page.locator("#acc-email-err").innerText()), 8000, "message « un compte existe déjà »");
  await B.page.click("#acc-switch");
  await B.page.fill("#acc-pass", "");
  await B.page.click("#acc-reset");
  await until(async () => /nouveau mot de passe/.test(await B.page.locator("#acc-msg").innerText()), 8000, "message « mot de passe oublié »");
  await A.ctx.close();
  await B.ctx.close();
});

test("Compte : sans mise à jour en direct, la synchronisation marche quand même", async ({ base }) => {
  // certains réseaux ou réglages Firebase bloquent le direct : l'appli doit lire et envoyer quand même
  const A = await newPhone(base, SEED, { noLive: true });
  await signUp(A.page, EMAIL, PASS, true);
  await waitOn(A.page, 15000, "compte créé");
  await welcome(A.page);
  const uid = await uidOf(A.page);
  await until(async () => Object.keys((await onlineSongs(uid)) || {}).length === 6, 15000, "les 6 chansons arrivent en ligne sans le direct");
  await until(async () => /En ligne/.test(await statusOf(A.page)), 8000, "statut « En ligne »");
  const B = await newPhone(base, null, { noLive: true });
  await signUp(B.page, EMAIL, PASS, false);
  await until(async () => Object.keys(await songsOf(B.page)).length === 6, 15000, "B reçoit les 6 chansons sans le direct");
  await welcome(B.page);
  await tab(A.page, "catalogue");
  await A.page.locator("#list [data-lfav]").first().click();
  await until(async () => Object.values((await onlineSongs(uid)) || {}).filter((s) => s.fav === true).length === 2, 10000, "le favori de A arrive en ligne");
  await openProfSec(B.page, "apropos");
  await B.page.click("#acc-sync");
  await until(async () => Object.values(await songsOf(B.page)).filter((s) => s.fav).length === 2, 10000, "« Synchroniser maintenant » récupère le favori sur B");
  await until(async () => /Tout est à jour/.test(await B.page.locator("#about-msg").innerText()), 8000, "message « Tout est à jour » (et non « Synchronisation… » sans fin)");
  await A.ctx.close();
  await B.ctx.close();
});

test("Compte : pseudo unique, avatar, amis, catalogue d'un ami", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await waitOn(A.page, 15000, "compte A créé");
  await welcome(A.page, "Julie_K", "chouette");
  await until(async () => (await A.page.locator("#acc-name").innerText()) === "Julie_K", 8000, "pseudo affiché dans Compte");
  check(await A.page.locator("#t-profil.has-av .av svg").count() === 1, "l'avatar devrait remplacer l'icône de l'onglet Profil");
  const uidA = await uidOf(A.page);
  await until(async () => ((await rawDoc("pseudos/julie_k")) || {}).uid === uidA, 8000, "le pseudo devrait être réservé pour A");

  const C = await newPhone(base, null);
  await signUp(C.page, "marco@exemple.fr", PASS, true);
  await waitOn(C.page, 15000, "compte C créé");
  await welcome(C.page, "julie_K", "chat");
  await until(async () => /déjà pris/.test(await C.page.locator("#p-msg").innerText()), 8000, "« pseudo déjà pris » (même en changeant les majuscules)");
  check((await C.page.locator("#p-msg svg.ic").count()) === 1, "le message « déjà pris » doit avoir une icône");
  await until(async () => /Déjà pris/.test(await C.page.locator("#p-check").innerText()), 5000, "vérification en direct « Déjà pris »");
  check((await C.page.locator("#p-check svg.ic").count()) === 1, "la vérification en direct « Déjà pris » doit avoir une icône");
  await C.page.fill("#p-pseudo", "Marco");
  await C.page.click("#sheet-box [data-psave]");
  await until(() => C.page.locator("#sheet").isHidden(), 8000, "profil de C enregistré");
  const uidC = await uidOf(C.page);

  // C choisit une autre couleur de fond
  await tab(C.page, "reglages");
  await C.page.click("#acc-prof");
  await C.page.click('#sheet-box [data-fond="vert"]');
  await C.page.click("#sheet-box [data-psave]");
  await until(async () => ((await rawDoc(`profils/${uidC}`)) || {}).fond === "vert", 8000, "couleur de fond enregistrée");

  // C cherche Julie et l'ajoute
  await C.page.click('#prof-side [data-psec="amis"]');
  await C.page.fill("#am-q", "jul");
  await until(async () => (await C.page.locator("#am-res li").count()) === 1, 8000, "recherche par début de pseudo");
  await C.page.click("#am-res [data-amadd]");
  await until(async () => /Demande envoyée/.test(await C.page.locator("#am-msg").innerText()), 8000, "demande envoyée");

  // A voit la demande (pastille en haut) et l'accepte
  await until(() => A.page.locator("#t-profil.dot").count(), 10000, "pastille « demande d'ami » chez A");
  await A.page.click('#prof-side [data-psec="amis"]');
  await A.page.click("#am-body [data-amacc]");
  await until(async () => /maintenant ami/.test(await A.page.locator("#am-msg").innerText()), 8000, "amitié acceptée");
  check(await A.page.locator("#t-profil.dot").count() === 0, "la pastille devrait disparaître");

  // C voit Julie dans ses amis, ouvre son catalogue et lui emprunte une chanson
  await until(async () => (await C.page.locator("#am-body [data-amopen]").count()) === 1, 10000, "Julie apparaît dans les amis de C");
  await C.page.click("#am-body [data-amopen]");
  await until(async () => (await C.page.locator("#fr-list li").count()) === 6, 10000, "C voit les 6 chansons de Julie");
  await C.page.locator("#fr-list [data-borrow]").first().click();
  await until(async () => Object.keys(await songsOf(C.page)).length === 1, 5000, "la chanson empruntée arrive dans le catalogue de C");
  // le message « Ajoutée · Modifier » s'affiche ; « Modifier » ouvre la fiche ; fermer revient au catalogue de l'ami
  await until(() => C.page.evaluate(() => !document.querySelector("#toast").hidden && /Ajoutée/.test(document.querySelector("#toast").innerText)), 5000, "message « Ajoutée » après l'ajout");
  check((await C.page.evaluate(() => document.querySelector("#sheet-box").dataset.kind)) === "friend", "le catalogue de l'ami reste ouvert après l'ajout");
  await C.page.click("#toast [data-toast-act]");
  await until(() => C.page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "song"), 5000, "« Modifier » ouvre la fiche");
  await C.page.click('#sheet-box [data-fdiff="3"]');
  await until(async () => Object.values(await songsOf(C.page))[0].diff === 3, 3000, "difficulté enregistrée automatiquement");
  // « Lancer la vidéo » depuis cette fiche : fermer le lecteur garde la fiche liée à l'ami, et sa fermeture revient à son catalogue
  const borrowedId = Object.keys(await songsOf(C.page))[0];
  await C.page.click(`#sheet-box [data-yt="${borrowedId}"]`);
  await C.page.waitForSelector("#player:not([hidden])");
  await C.page.waitForTimeout(300);
  await closePlayerByEscape(C.page);
  await C.page.waitForTimeout(200);
  check((await C.page.evaluate(() => document.querySelector("#sheet-box").dataset.kind)) === "song" && !(await C.page.locator("#sheet").isHidden()), "la fiche reste ouverte après la fermeture du lecteur");
  await C.page.click("#sheet-box [data-close]");
  await until(() => C.page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "friend"), 5000, "retour au catalogue de l'ami après fermeture");
  check(Object.values(await songsOf(C.page))[0].diff === 3, "la difficulté choisie dans la fiche n'a pas été enregistrée");
  check((await C.page.locator("#fr-list .done").count()) === 1, "la chanson empruntée devrait être marquée « Déjà là »");
  // soirée : C ajoute Julie, qui chante dans son propre catalogue
  await C.page.click("#sheet-box [data-close]");
  await tab(C.page, "tirage");
  await openSettings(C.page);
  await C.page.click('#sheet-box [data-psheet="people"]');
  await C.page.waitForSelector('#sheet-box[data-kind="party-people"]');
  await C.page.click(`[data-pfriend="${uidA}"]`);
  await until(async () => /Julie_K/.test(await C.page.locator("#sheet-box").innerText()) && /Ami/.test(await C.page.locator("#sheet-box").innerText()), 10000, "Julie ajoutée comme amie dans la soirée");
  await C.page.click('#sheet-box .sheet-foot [data-close]');
  await C.page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  await closeSettings(C.page);
  // à deux, un tour complet : Julie chante une fois (son tour arrive après moi ou avant) ; tirages normaux (ni défi ni rebondissement)
  await C.page.evaluate(() => { window.KARA_TEST.rand = () => 0.99; });
  let vuJulie = false;
  for (let i = 0; i < 2; i++) {
    await C.page.click("#spot");
    const cJ = await C.page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
    if (cJ.p === `f:${uidA}`) { vuJulie = Object.values(SEED_TITLES).includes(cJ.title); break; }
    await C.page.click("#screen [data-pskip]");
  }
  check(vuJulie, "Julie devrait chanter une chanson de son catalogue");
  if ((await C.page.locator("#screen.result").count()) > 0) await C.page.click("#screen [data-pskip]");
  // un invité pioche dans tous les catalogues présents
  await openSettings(C.page);
  await C.page.click('#sheet-box [data-psheet="people"]');
  await C.page.waitForSelector('#sheet-box[data-kind="party-people"]');
  await C.page.fill("#p-guest", "Léa");
  await C.page.click("[data-pguest]");
  check(/Léa[\s\S]*Invité/.test(await C.page.locator("#sheet-box").innerText()) && (await C.page.locator("#sheet-box .person").count()) === 3, "l'invité Léa devrait être marqué « Invité »");
  await C.page.click('#sheet-box .sheet-foot [data-close]');
  await C.page.waitForSelector('#sheet-box[data-kind="party-settings"]');
  await closeSettings(C.page);
  await C.page.click("#spot");
  const cJ = await C.page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
  check(Object.values(SEED_TITLES).concat(["Pour que tu m'aimes encore", "Halo"]).includes(cJ.title), "la chanson devrait venir des catalogues présents : " + cJ.title);
  await tab(C.page, "reglages");
  await C.page.click('#prof-side [data-psec="amis"]');
  await C.page.click("#am-body [data-amopen]");
  await until(async () => (await C.page.locator("#fr-list li").count()) === 6, 10000, "catalogue de Julie rouvert");

  // A importe sa propre photo : elle est réduite et remplace le personnage, en haut aussi
  await tab(A.page, "reglages");
  await A.page.click("#acc-prof");
  // image de test : moitié gauche rouge, moitié droite bleue (600 × 300)
  const image = Buffer.from((await A.page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 600; c.height = 300; const x = c.getContext("2d");
    x.fillStyle = "#ff0000"; x.fillRect(0, 0, 300, 300); x.fillStyle = "#0000ff"; x.fillRect(300, 0, 300, 300);
    return c.toDataURL("image/png");
  })).split(",")[1], "base64");
  await A.page.setInputFiles("#p-file", { name: "moi.png", mimeType: "image/png", buffer: image });
  await until(() => A.page.locator("#p-crop").isVisible(), 8000, "zone de recadrage affichée");
  // zoom ×2 avec le curseur, puis on fait glisser la photo vers la gauche pour montrer la partie bleue
  await A.page.locator("#p-zoom").fill("2");
  const box = await A.page.locator("#p-crop").boundingBox();
  await A.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await A.page.mouse.down();
  await A.page.mouse.move(box.x - box.width * 2, box.y + box.height / 2, { steps: 8 });
  await A.page.mouse.up();
  await A.page.click("#sheet-box [data-pcrop-ok]");
  await until(async () => /Photo prête/.test(await A.page.locator("#p-msg").innerText()), 8000, "photo cadrée");
  await A.page.click("#sheet-box [data-psave]");
  await until(async () => /^data:image\/jpeg;base64,/.test(((await rawDoc(`profils/${uidA}`)) || {}).photo || ""), 8000, "photo enregistrée dans le profil");
  check(((await rawDoc(`profils/${uidA}`)).photo || "").length <= 40000, "la photo devrait être réduite (40 000 caractères au plus)");
  await until(() => A.page.locator("#t-profil.has-av img").count(), 5000, "la photo s'affiche sur l'onglet Profil");
  const couleur = await A.page.evaluate(async (src) => {
    const i = new Image(); i.src = src; await i.decode();
    const c = document.createElement("canvas"); c.width = c.height = 160; const x = c.getContext("2d"); x.drawImage(i, 0, 0);
    const [r, , b] = x.getImageData(80, 80, 1, 1).data; return b > 150 && r < 100 ? "bleu" : r > 150 && b < 100 ? "rouge" : "autre";
  }, (await rawDoc(`profils/${uidA}`)).photo);
  check(couleur === "bleu", "le cadrage choisi n'a pas été respecté (centre de la photo : " + couleur + ")");
  // une « image » SVG (qui peut contenir du code) est refusée par les règles
  const svgPhoto = await A.page.evaluate(async ([ver, uid]) => {
    const F = await import(`https://www.gstatic.com/firebasejs/${ver}/firebase-firestore.js`);
    try { await F.setDoc(F.doc(F.getFirestore(), "profils", uid), { pseudo: "Julie_K", cle: "julie_k", avatar: "", photo: "data:image/svg+xml;base64,PHN2Zz4=" }); return "autorisé"; } catch (e) { return e.code; }
  }, [FB_VER, uidA]);
  check(svgPhoto === "permission-denied", "une photo SVG devrait être refusée : " + svgPhoto);

  // A change de pseudo : l'ancien est libéré
  await tab(A.page, "reglages");
  await A.page.click("#acc-prof");
  await A.page.fill("#p-pseudo", "JulieK2");
  await A.page.click("#sheet-box [data-psave]");
  await until(async () => (await A.page.locator("#acc-name").innerText()) === "JulieK2", 8000, "nouveau pseudo enregistré");
  check((await rawDoc("pseudos/julie_k")) === null && ((await rawDoc("pseudos/juliek2")) || {}).uid === uidA, "l'ancien pseudo devrait être libéré");

  // C retire Julie de ses amis par la fenêtre Oui / Non : « Garder » ne retire rien, « Retirer » retire des deux côtés
  check(await C.page.locator("#fr-list .done").innerText().then((t) => /Déjà là/.test(t)), "la pastille « Déjà là » attendue");
  await C.page.click("#sheet-box [data-unfriend]");
  await C.page.waitForSelector(".ask");
  await C.page.evaluate(() => { const b = document.querySelector("#sheet-box [data-unfriend]"); if (b) b.click(); });
  check((await C.page.locator(".ask").count()) === 1, "une seule fenêtre Oui / Non à la fois (double appui)");
  const ask = await C.page.evaluate(() => ({
    txt: document.querySelector(".ask").innerText,
    danger: document.querySelectorAll(".ask .btn.danger svg.ic").length,
    yes: document.querySelector(".ask [data-ask='1']").textContent,
    no: document.querySelector(".ask [data-ask='0']").textContent,
  }));
  check(/Retirer .* de tes amis \?/.test(ask.txt) && /Tu ne verras plus ses chansons/.test(ask.txt), "fenêtre « Retirer… de tes amis ? » attendue : " + ask.txt.replace(/\n/g, " / "));
  check(ask.danger === 1 && ask.yes === "Retirer" && ask.no === "Garder", "bouton danger « Retirer » et bouton principal « Garder » attendus : " + JSON.stringify(ask));
  await C.page.click('.ask [data-ask="0"]');
  await C.page.waitForTimeout(300);
  check(!(await C.page.locator("#sheet").isHidden()) && (await rawDoc(`profils/${uidA}/amis/${uidC}`)) !== null, "« Garder » ne doit pas retirer l'ami");
  await C.page.click("#sheet-box [data-unfriend]");
  await C.page.waitForSelector(".ask");
  await C.page.click('.ask [data-ask="1"]');
  await until(() => C.page.locator("#sheet").isHidden(), 8000, "ami retiré");
  check((await rawDoc(`profils/${uidA}/amis/${uidC}`)) === null && (await rawDoc(`profils/${uidC}/amis/${uidA}`)) === null, "l'amitié devrait être supprimée des deux côtés");
  const read = await C.page.evaluate(async ([ver, uid]) => {
    const F = await import(`https://www.gstatic.com/firebasejs/${ver}/firebase-firestore.js`);
    try { await F.getDocFromServer(F.doc(F.getFirestore(), "catalogues", uid)); return "autorisé"; } catch (e) { return e.code; }
  }, [FB_VER, uidA]);
  check(read === "permission-denied", "après « retirer des amis », le catalogue devrait être fermé : " + read);
  await A.ctx.close();
  await C.ctx.close();
});

test("Compte : Bienvenue une fois, grille 15 + 8, cadrage Annuler / Utiliser", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await waitOn(A.page, 15000, "compte A créé");
  await until(() => A.page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet-box").dataset.kind === "profile"), 10000, "fenêtre « Bienvenue »");
  const bw = await A.page.evaluate(() => {
    const av = [...document.querySelectorAll("#sheet-box .avgrid .avcell")], col = [...document.querySelectorAll("#sheet-box .colgrid .colcell")];
    return { title: document.querySelector("#s-title").textContent, btn: document.querySelector("#sheet-box [data-psave]").textContent, later: document.querySelector("#sheet-box .ffoot [data-close]").textContent,
      av: av.length, col: col.length, aw: av[0].offsetWidth, cw: col[0].offsetWidth, labels: av.map((b) => b.getAttribute("aria-label")), intro: document.querySelector("#sheet-box .prof-intro").textContent };
  });
  check(bw.title === "Bienvenue !" && bw.btn === "C'est parti" && bw.later === "Plus tard", "écran Bienvenue attendu : " + JSON.stringify(bw));
  check(/Choisis ton pseudo/.test(bw.intro), "phrase de bienvenue tutoyée attendue : " + bw.intro);
  check(bw.av === 15 && bw.col === 8 && bw.aw >= 48 && bw.cw >= 48, "grille 15 animaux + 8 fonds (48 px) attendue : " + JSON.stringify(bw));
  check(bw.labels.every(Boolean) && bw.labels.includes("Chat rockeur"), "noms des animaux en aria-label attendus : " + bw.labels.join(", "));
  await A.page.fill("#p-pseudo", "Grille_Test");
  await until(async () => /Pseudo libre/.test(await A.page.locator("#p-check").innerText()), 8000, "vérification en direct « Pseudo libre »");
  check((await A.page.locator("#p-check svg.ic").count()) === 1, "« Pseudo libre » avec icône attendu");
  check((await A.page.locator('#p-check[role="status"][aria-live="polite"]').count()) === 1, "role=status et aria-live=polite sur la vérification du pseudo");
  await A.page.click('#sheet-box [data-av="chat"]');
  await A.page.click('#sheet-box [data-fond="vert"]');
  check((await A.page.locator('#sheet-box [data-av="chat"]').getAttribute("aria-pressed")) === "true" && (await A.page.locator('#sheet-box [data-fond="vert"]').getAttribute("aria-pressed")) === "true", "sélection personnage + fond visible attendue");
  await A.page.click("#sheet-box [data-psave]");
  await until(() => A.page.locator("#sheet").isHidden(), 8000, "profil enregistré");
  const uidA = await uidOf(A.page);
  const doc = await rawDoc(`profils/${uidA}`);
  check(doc && doc.pseudo === "Grille_Test" && doc.avatar === "chat" && doc.fond === "vert" && !doc.photo, "profil enregistré avec le personnage et le fond : " + JSON.stringify(doc));
  check((await A.page.locator("#t-profil.has-av .av svg").count()) === 1 && (await A.page.locator("#prof-side .phead .av svg").count()) === 1 && (await A.page.locator("#prof-side .phead .pname").innerText()) === "Grille_Test", "avatar et pseudo affichés dans l'en-tête");
  check((await A.page.evaluate(() => localStorage.getItem("karaoke-welcome"))) === uidA, "compte marqué comme déjà accueilli");
  // modifier le profil : sélection d'un autre personnage et d'un autre fond, enregistrement
  await A.page.click("#acc-prof");
  await A.page.waitForSelector('#sheet-box[data-kind="profile"]');
  check((await A.page.locator("#s-title").innerText()) === "Modifier le profil", "titre « Modifier le profil » attendu");
  check((await A.page.locator("#sheet-box .avgrid .avcell").count()) === 15 && (await A.page.locator("#sheet-box .colgrid .colcell").count()) === 8, "15 animaux et 8 fonds dans modifier le profil");
  await A.page.click('#sheet-box [data-av="chouette"]');
  await A.page.click('#sheet-box [data-fond="orange"]');
  await A.page.click("#sheet-box [data-psave]");
  await until(() => A.page.locator("#sheet").isHidden(), 8000, "modification enregistrée");
  const doc2 = await rawDoc(`profils/${uidA}`);
  check(doc2.avatar === "chouette" && doc2.fond === "orange", "nouveau personnage et nouveau fond enregistrés : " + JSON.stringify(doc2));
  // un profil enregistré avec un ancien id (« disco ») s'affiche en chouette et Chouette disco est coché
  await setProfileAvatar(uidA, "disco");
  await A.page.reload();
  await waitOn(A.page, 15000, "compte A rechargé");
  await tab(A.page, "reglages");
  await A.page.click("#acc-prof");
  await A.page.waitForSelector('#sheet-box[data-kind="profile"]');
  check((await A.page.locator('#sheet-box [data-av="chouette"]').getAttribute("aria-pressed")) === "true" && (await A.page.locator('#sheet-box [data-av="disco"]').count()) === 0, "l'ancien id « disco » devrait être coché sur Chouette disco");
  check((await A.page.locator("#sheet-box .prof-av svg").innerHTML()).includes("kara-chouette-"), "l'aperçu du profil devrait montrer la chouette");
  await A.page.click("#sheet-box .shead2 [data-close]");
  await until(() => A.page.locator("#sheet").isHidden(), 4000, "fenêtre du profil fermée");
  // photo : annuler ne change rien, utiliser la photo l'enregistre
  const image = Buffer.from((await A.page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 300; c.height = 300; const x = c.getContext("2d");
    x.fillStyle = "#00aa00"; x.fillRect(0, 0, 300, 300); return c.toDataURL("image/png");
  })).split(",")[1], "base64");
  await A.page.click("#acc-prof");
  await A.page.setInputFiles("#p-file", { name: "photo.png", mimeType: "image/png", buffer: image });
  await until(() => A.page.locator("#p-crop").isVisible(), 8000, "cadrage affiché");
  check(/Glisse la photo sous le cercle, zoome avec le curseur ou deux doigts/.test(await A.page.locator(".crop-hint").innerText()), "texte d'aide du cadrage attendu");
  await A.page.click('#sheet-box .crop-foot [data-pcrop-no]');
  await A.page.waitForSelector("#p-pseudo");
  check((await A.page.locator("#sheet-box .prof-av img").count()) === 0 && (await A.page.locator("#sheet-box .prof-av svg").count()) === 1, "« Annuler » au cadrage ne change pas l'avatar");
  await A.page.click("#sheet-box [data-psave]");
  await until(() => A.page.locator("#sheet").isHidden(), 8000, "profil réenregistré sans photo");
  check(!(await rawDoc(`profils/${uidA}`)).photo, "« Annuler » au cadrage ne doit pas enregistrer de photo");
  await A.page.click("#acc-prof");
  await A.page.setInputFiles("#p-file", { name: "photo.png", mimeType: "image/png", buffer: image });
  await until(() => A.page.locator("#p-crop").isVisible(), 8000, "cadrage affiché");
  await A.page.click("#sheet-box [data-pcrop-ok]");
  await until(async () => /Photo prête/.test(await A.page.locator("#p-msg").innerText()), 8000, "photo cadrée");
  check((await A.page.locator("#sheet-box .prof-av img").count()) === 1, "aperçu de la photo dans l'en-tête du profil");
  await until(async () => /Pseudo libre/.test(await A.page.locator("#p-check").innerText()), 8000, "vérification du pseudo relancée après le cadrage");
  await A.page.click("#sheet-box [data-psave]");
  await until(() => A.page.locator("#sheet").isHidden(), 8000, "profil avec photo enregistré");
  check(/^data:image\/jpeg/.test((await rawDoc(`profils/${uidA}`)).photo || ""), "« Utiliser la photo » enregistre la photo");
  // « Bienvenue » une seule fois par appareil : « Plus tard », puis rechargement
  const B = await newPhone(base, null);
  await signUp(B.page, "bienvenue@exemple.fr", PASS, true);
  await waitOn(B.page, 15000, "compte B créé");
  await until(() => B.page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet-box").dataset.kind === "profile"), 10000, "Bienvenue B");
  await B.page.click("#sheet-box .ffoot [data-close]");
  await until(() => B.page.locator("#sheet").isHidden(), 4000, "Plus tard ferme Bienvenue");
  const uidB = await uidOf(B.page);
  check((await B.page.evaluate(() => localStorage.getItem("karaoke-welcome"))) === uidB, "compte B marqué comme accueilli");
  await B.page.reload();
  await waitOn(B.page, 15000, "compte B rechargé");
  await B.page.waitForTimeout(1200);
  check(await B.page.locator("#sheet").isHidden(), "Bienvenue ne doit pas réapparaître sur le même appareil");
  await A.ctx.close();
  await B.ctx.close();
});

test("Compte : Amis, demandes Accepter, Refuser, Annuler", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await waitOn(A.page, 15000, "compte A créé");
  await welcome(A.page, "Julie_A", "chouette");
  const C = await newPhone(base, null);
  await signUp(C.page, "marco2@exemple.fr", PASS, true);
  await waitOn(C.page, 15000, "compte C créé");
  await welcome(C.page, "Marco_A", "chat");
  const uidA = await uidOf(A.page), uidC = await uidOf(C.page);
  // C cherche A et envoie une demande
  await C.page.click('#prof-side [data-psec="amis"]');
  check((await C.page.locator("#am-q").getAttribute("placeholder")) === "Chercher un ami par pseudo", "champ « Chercher un ami par pseudo » attendu");
  check(/Tu n'as pas encore d'amis\. Cherche un pseudo pour envoyer une demande\./.test(await C.page.locator("#am-body").innerText()), "état vide des amis attendu");
  await C.page.fill("#am-q", "jul");
  await until(async () => (await C.page.locator("#am-res li").count()) === 1, 8000, "recherche par début de pseudo");
  await C.page.click("#am-res [data-amadd]");
  await until(async () => /Demande envoyée/.test(await C.page.locator("#am-msg").innerText()), 8000, "demande envoyée");
  await until(async () => (await C.page.locator("#am-body [data-amcancel]").count()) === 1, 8000, "ligne « Demandes envoyées » avec Annuler");
  check(/Demandes envoyées/.test(await C.page.locator("#am-body").innerText()), "titre « Demandes envoyées » attendu");
  // C annule sa demande
  await C.page.click("#am-body [data-amcancel]");
  await until(async () => /annulée/.test(await C.page.locator("#am-msg").innerText()), 8000, "message « Demande annulée »");
  check((await rawDoc(`demandes/${uidC}_${uidA}`)) === null, "la demande annulée devrait être supprimée");
  // C renvoie une demande, A la refuse
  await until(async () => (await C.page.locator("#am-res [data-amadd]").count()) === 1, 8000, "bouton Ajouter revenu après annulation");
  await C.page.click("#am-res [data-amadd]");
  await until(async () => (await C.page.locator("#am-body [data-amcancel]").count()) === 1, 8000, "2e demande envoyée");
  await A.page.click('#prof-side [data-psec="amis"]');
  await until(async () => (await A.page.locator("#am-body [data-amref]").count()) === 1, 10000, "demande reçue chez A");
  check(/Demandes reçues/.test(await A.page.locator("#am-body").innerText()) && /Tu n'as pas encore d'amis/.test(await A.page.locator("#am-body").innerText()), "bloc Demandes reçues + état vide des amis attendus");
  check((await A.page.locator("#am-body [data-amacc]").innerText()) === "Accepter" && (await A.page.locator("#am-body [data-amref]").innerText()) === "Refuser", "boutons Accepter / Refuser attendus");
  await A.page.click("#am-body [data-amref]");
  await until(async () => /refusée/.test(await A.page.locator("#am-msg").innerText()), 8000, "message « Demande refusée »");
  check((await rawDoc(`demandes/${uidC}_${uidA}`)) === null && (await A.page.locator("#am-body [data-amref]").count()) === 0, "la demande refusée devrait être supprimée");
  // C renvoie une demande, A l'accepte
  await until(async () => (await C.page.locator("#am-res [data-amadd]").count()) === 1, 8000, "bouton Ajouter revenu après refus");
  await C.page.click("#am-res [data-amadd]");
  await until(async () => (await A.page.locator("#am-body [data-amacc]").count()) === 1, 10000, "nouvelle demande chez A");
  await A.page.click("#am-body [data-amacc]");
  await until(async () => /maintenant ami/.test(await A.page.locator("#am-msg").innerText()), 8000, "amitié acceptée");
  await until(async () => (await A.page.locator("#am-body [data-amopen]").count()) === 1, 8000, "ami dans « Mes amis » chez A");
  const liste = await A.page.locator("#am-body").innerText();
  check(/Mes amis/.test(liste) && /Marco_A/.test(liste) && /Ses chansons/.test(liste), "ligne d'ami avec « Ses chansons » attendue : " + liste);
  check(!/Retirer/.test(liste) && (await A.page.locator("#am-body [data-unfriend], #am-body .btn-quiet-danger").count()) === 0, "« Retirer » ne doit pas apparaître dans la liste des amis");
  check((await A.page.locator('#am-res [data-amadd], #am-res [data-amacc]').count()) <= 1, "résultat de recherche cohérent");
  await A.ctx.close();
  await C.ctx.close();
});

test("Compte : personne ne peut lire le catalogue d'un autre", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await waitOn(A.page, 15000, "compte A créé");
  await welcome(A.page);
  const uidA = await uidOf(A.page);
  await until(async () => Object.keys((await onlineSongs(uidA)) || {}).length === 6, 15000, "catalogue de A en ligne");
  const C = await newPhone(base, null);
  await signUp(C.page, "autre@exemple.fr", PASS, true);
  await waitOn(C.page, 15000, "compte C créé");
  await welcome(C.page);
  const res = await C.page.evaluate(async ([ver, uid]) => {
    const F = await import(`https://www.gstatic.com/firebasejs/${ver}/firebase-firestore.js`);
    const db = F.getFirestore();
    const out = {};
    try { await F.getDoc(F.doc(db, "catalogues", uid)); out.read = "autorisé"; } catch (e) { out.read = e.code; }
    try { await F.setDoc(F.doc(db, "catalogues", uid), { songs: {} }); out.write = "autorisé"; } catch (e) { out.write = e.code; }
    try { await F.setDoc(F.doc(db, "autre", "x"), { a: 1 }); out.other = "autorisé"; } catch (e) { out.other = e.code; }
    const me = F.getFirestore().app && (await import(`https://www.gstatic.com/firebasejs/${ver}/firebase-auth.js`)).getAuth().currentUser.uid;
    const tries = {
      amiChezA: () => F.setDoc(F.doc(db, "profils", uid, "amis", me), { depuis: 1 }),
      amiChezMoiSansDemande: () => F.setDoc(F.doc(db, "profils", me, "amis", uid), { depuis: 1 }),
      pseudoPourA: () => F.setDoc(F.doc(db, "pseudos", "vole"), { uid }),
      pseudoSansProfil: () => F.setDoc(F.doc(db, "pseudos", "monpseudo"), { uid: me }),
      demandeAuNomDeA: () => F.setDoc(F.doc(db, "demandes", uid + "_" + me), { de: uid, pour: me, le: 1 }),
      profilDeA: () => F.setDoc(F.doc(db, "profils", uid), { pseudo: "pirate", cle: "pirate", avatar: "chat" }),
      listeSansLimite: () => F.getDocs(F.collection(db, "profils")),
    };
    for (const [k, fn] of Object.entries(tries)) { try { await fn(); out[k] = "autorisé"; } catch (e) { out[k] = e.code; } }
    return out;
  }, [FB_VER, uidA]);
  check(Object.values(res).every((v) => v === "permission-denied"), "accès non bloqué : " + JSON.stringify(res));
  check(Object.keys((await onlineSongs(uidA)) || {}).length === 6, "le catalogue de A a été modifié par C");
  await A.ctx.close();
  await C.ctx.close();
});

test("Compte : chargement des chansons (ligne et lignes grises) avant la première réponse du compte", async ({ base }) => {
  const { ctx, page } = await newPhone(base, null, { noLive: true }, { reducedMotion: "no-preference" });
  let release;
  const gate = new Promise((r) => (release = r));
  await ctx.route("http://127.0.0.1:8080/**", async (route) => { await gate; await route.continue(); });
  await signUp(page, "chargement@exemple.fr", PASS, true);
  await tab(page, "catalogue");
  await until(() => page.locator("#load-state").isVisible(), 15000, "état de chargement affiché");
  const ls = await page.evaluate(() => ({ txt: document.querySelector("#load-state .loadline").innerText.trim(), rows: document.querySelectorAll("#load-state .skelrow").length, list: document.querySelector("#list").hidden, empty: document.querySelector("#empty-state").hidden, spin: getComputedStyle(document.querySelector("#load-state .loadline .ic")).animationName }));
  check(/Je charge tes chansons\./.test(ls.txt), "message « Je charge tes chansons. » attendu : " + ls.txt);
  check(ls.rows === 6 && ls.list && ls.empty, "6 lignes squelette sans liste ni état vide attendues : " + JSON.stringify(ls));
  check(ls.spin && ls.spin !== "none", "icône qui tourne attendue pendant le chargement");
  release();
  await until(async () => !(await page.locator("#load-state").isVisible()), 15000, "fin de l'état de chargement");
  await until(() => page.locator("#empty-state").isVisible(), 8000, "état vide du compte sans chanson");
  check((await page.locator("#load-state .skelrow").count()) === 6, "lignes squelette toujours présentes (masquées)");
  await ctx.close();
});

test("Compte : bandeau hors ligne au-dessus de la liste, sans la bloquer", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, { noLive: true });
  await signUp(page, "horsligne@exemple.fr", PASS, true);
  await waitOn(page, 15000, "compte créé");
  await welcome(page);
  await until(async () => /En ligne/.test(await statusOf(page)), 8000, "statut en ligne");
  await ctx.setOffline(true);
  await until(async () => /Hors ligne/.test(await statusOf(page)), 10000, "statut hors ligne");
  await tab(page, "catalogue");
  await until(() => page.locator("#offline-banner").isVisible(), 5000, "bandeau hors ligne visible");
  check((await page.locator("#offline-banner").innerText()).trim() === "Hors ligne · tes changements partiront plus tard", "texte du bandeau hors ligne attendu : " + (await page.locator("#offline-banner").innerText()));
  const b = await page.evaluate(() => {
    const ban = document.querySelector("#offline-banner").getBoundingClientRect(), q = document.querySelector("#q").getBoundingClientRect();
    return { banBottom: ban.bottom, qTop: q.top, rows: document.querySelectorAll("#list > li").length, vis: document.querySelector("#list").offsetParent !== null };
  });
  check(b.banBottom <= b.qTop + 1, "bandeau au-dessus du champ de recherche attendu");
  check(b.rows === 6 && b.vis, "la liste doit rester affichée sous le bandeau");
  await ctx.close();
});

test("Compte : rattrapage des infos après lecture du compte (jamais avant ni si la lecture échoue)", async ({ base }) => {
  const fastTimers = () => { const o = window.setTimeout; window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms >= 1000 && ms <= 3300 ? 10 : ms, ...a); }; };
  const frTitles = ["Je t'aime encore", "La vie est belle", "Mon cœur bat pour toi", "On danse encore ce soir", "Quand la musique est bonne"];
  const dzReply = (route, d) => { const u = new URL(route.request().url()); route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify(d)})` }); };
  const INFO_SEED = {
    a: { title: "Zzun Alpha", artist: "Artiste Un", year: 2020, style: "Pop", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" },
    b: { title: "Zzdeux Beta", artist: "Artiste Deux", year: 2020, style: "Pop", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-02", meta: "ok" },
    c: { title: "Zzcinq Gamma", artist: "Artiste Cinq", year: 2020, style: "Pop", diff: 2, lang: "fr", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-03", meta: "ok" },
    d: { title: "Zzquatre Delta", artist: "Artiste Quatre", year: 2020, style: "Pop", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: true, sung: 0, added: "2026-01-04", meta: "ok" },
  };
  const LINK_NEW = "https://www.youtube.com/watch?v=zzzzzzzzzz1";
  const { ctx, page } = await newPhone(base, INFO_SEED, { infos: true, noLive: true });
  await ctx.addInitScript(() => { try { if (localStorage.getItem("karaoke-test-noinfos") === "1") window.KARA_TEST.infos = false; } catch (e) {} });
  await signUp(page, "infos-compte@exemple.fr", PASS, true);
  await waitOn(page, 15000, "compte créé");
  await welcome(page);
  const uid = await uidOf(page);
  await until(async () => Object.keys((await onlineSongs(uid)) || {}).length === 4, 15000, "les 4 chansons en ligne");
  await until(async () => /En ligne/.test(await statusOf(page)), 8000, "statut En ligne");
  const oldBase = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-fb-base") || "{}"));
  await page.evaluate(() => { localStorage.removeItem("karaoke-test-seeded"); localStorage.removeItem("karaoke-test-noinfos"); });
  const dzSearched = [], dzTops = [], recco = [];
  await ctx.route("https://api.deezer.com/**", (route) => {
    const u = new URL(route.request().url());
    let d = { data: [] };
    if (u.pathname === "/search/artist") {
      const q = u.searchParams.get("q") || ""; dzSearched.push(q);
      const m = /artiste (un|deux|cinq|quatre)/i.exec(q);
      if (m) {
        const id = { un: 973, deux: 974, cinq: 975, quatre: 976 }[m[1].toLowerCase()];
        const names = { un: "Artiste Un", deux: "Artiste Deux", cinq: "Artiste Cinq", quatre: "Artiste Quatre" };
        d = { data: [{ id, name: names[m[1].toLowerCase()] }] };
      }
    } else if (/^\/artist\/97[3-6]\/top$/.test(u.pathname)) {
      const id = Number(u.pathname.split("/")[2]); dzTops.push(id); d = { data: frTitles.map((t) => ({ title: t })) };
    }
    dzReply(route, d);
  });
  await ctx.route("https://api.reccobeats.com/**", (route) => {
    const u = new URL(route.request().url());
    if (/\/track\/search$/.test(u.pathname)) {
      const txt = u.searchParams.get("searchText") || ""; recco.push(txt);
      const songs = { "zzun alpha": ["u1", "Zzun Alpha", "Artiste Un"], "zzdeux beta": ["b1", "Zzdeux Beta", "Artiste Deux"], "zzcinq gamma": ["c1", "Zzcinq Gamma", "Artiste Cinq"], "zzquatre delta": ["d1", "Zzquatre Delta", "Artiste Quatre"] };
      const hit = Object.keys(songs).find((k) => txt.toLowerCase().includes(k));
      const content = hit ? [{ id: songs[hit][0], trackTitle: songs[hit][1], artists: [{ name: songs[hit][2] }] }] : [];
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ content }) });
    } else route.fulfill({ contentType: "application/json", body: JSON.stringify({ energy: 0.8, danceability: 0.8 }) });
  });
  const patchRemote = async (mut) => {
    const url = `${FS}/v1/projects/${PROJECT}/databases/(default)/documents/catalogues/${uid}`;
    const r = await fetch(url, { headers: { Authorization: "Bearer owner" } });
    const doc = await r.json();
    const sf = doc.fields.songs.mapValue.fields;
    mut(sf);
    const res = await fetch(url + "?updateMask.fieldPaths=songs", { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify({ fields: { songs: { mapValue: { fields: sf } } } }) });
    if (!res.ok) throw new Error("PATCH distant refusé : " + res.status + " " + (await res.text()));
  };
  let gate = null, releaseGate = null, failRead = false, failReadHits = 0;
  await ctx.route("http://127.0.0.1:8080/**", async (route) => {
    if (failRead) { failReadHits++; await new Promise(() => {}); return; }
    if (gate) await gate;
    await route.continue();
  });
  const setGate = () => { gate = new Promise((r) => (releaseGate = r)); };
  const openGate = () => { if (releaseGate) { const r = releaseGate; releaseGate = null; gate = null; r(); } };
  const patchMissingInfo = () => patchRemote((sf) => {
    const d = sf.d.mapValue.fields;
    d.lang = { stringValue: "" }; d.langAuto = { booleanValue: true };
    delete d.mood; delete d.moodAuto; delete d.moodMine;
  });

  // 1) démarrage d'un appareil avec compte : rien n'est rattrapé tant que le compte n'est pas lu
  await ctx.setOffline(true);
  await patchRemote((sf) => {
    const a = sf.a.mapValue.fields;
    a.fav = { booleanValue: true }; a.diff = { integerValue: "3" }; a.sung = { integerValue: "5" }; a.link = { stringValue: LINK_NEW };
    delete sf.b;
    const c = sf.c.mapValue.fields;
    c.lang = { stringValue: "" }; c.langAuto = { booleanValue: true };
    delete c.mood; delete c.moodAuto; delete c.moodMine;
  });
  await page.goto("about:blank");
  await ctx.addInitScript(fastTimers);
  await ctx.addInitScript((oldBase) => {
    if (localStorage.getItem("karaoke-test-seeded") === "1") return;
    const st = JSON.parse(JSON.stringify(oldBase));
    for (const id of ["a", "b", "c"]) { st[id].lang = ""; st[id].langAuto = true; st[id].mood = ""; delete st[id].moodAuto; delete st[id].moodMine; }
    localStorage.setItem("karaoke-fb-base", JSON.stringify(st));
    localStorage.setItem("karaoke-songs", JSON.stringify(st));
    localStorage.removeItem("karaoke-moods2");
    localStorage.removeItem("karaoke-artlang");
    localStorage.removeItem("karaoke-langessai");
    localStorage.setItem("karaoke-test-seeded", "1");
  }, oldBase);
  setGate();
  await ctx.setOffline(false);
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#screen");
  await page.waitForTimeout(700);
  const early = await songsOf(page);
  check(dzSearched.length === 0 && dzTops.length === 0 && recco.length === 0 && early.a.lang === "" && early.c.lang === "" && early.c.mood === "", "aucun rattrapage avant la lecture du compte : " + JSON.stringify({ dz: dzSearched.length, tops: dzTops.length, recco: recco.length, a: early.a, c: early.c }));
  openGate();
  await until(async () => { const s = await songsOf(page); return s.a && s.a.fav === true && s.c && s.c.lang === "fr" && s.c.mood === "festif"; }, 15000, "lecture du compte puis rattrapage de c");
  await until(async () => /En ligne/.test(await statusOf(page)), 8000, "statut En ligne après lecture");
  await page.waitForTimeout(700);
  let list = await songsOf(page), remote = await onlineSongs(uid);
  check(list.a.fav === true && list.a.diff === 3 && Number(list.a.sung) === 5 && list.a.link === LINK_NEW, "champs modifiés à distance gardés sur a : " + JSON.stringify(list.a));
  check(!list.b && !("b" in (remote || {})) && !Object.values(remote || {}).some((s) => s.title === "Zzdeux Beta"), "chanson supprimée en ligne non ressuscitée : " + JSON.stringify(Object.keys(remote || {})));
  check(list.c.lang === "fr" && list.c.langAuto === true && list.c.mood === "festif" && list.c.moodAuto === true, "c rattrapée après lecture du compte : " + JSON.stringify(list.c));
  await until(async () => { const r = await onlineSongs(uid); return r && r.c && r.c.lang === "fr" && r.c.mood === "festif"; }, 6000, "c rattrapée synchronisée en ligne");

  // 2) retour en ligne : état chargé normalement (compte lu, d sans infos), puis coupure et changement distant
  await ctx.setOffline(true);
  await patchMissingInfo();
  await page.evaluate(() => localStorage.setItem("karaoke-test-noinfos", "1"));
  await ctx.setOffline(false);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#screen");
  await until(async () => /En ligne/.test(await statusOf(page)), 15000, "compte relu (rattrapage encore coupé)");
  const clean = await songsOf(page);
  check(clean.d && clean.d.lang === "" && !clean.d.mood, "état de départ : d sans infos après lecture du compte : " + JSON.stringify(clean.d));
  await ctx.setOffline(true);
  await patchRemote((sf) => { sf.d.mapValue.fields.fav = { booleanValue: false }; });
  await page.evaluate(() => { window.KARA_TEST.infos = true; });
  const beforeOnline = { dz: dzSearched.length, tops: dzTops.length, recco: recco.length };
  setGate();
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(700);
  const during = await songsOf(page);
  check(dzSearched.length === beforeOnline.dz && dzTops.length === beforeOnline.tops && recco.length === beforeOnline.recco && during.d.lang === "" && !during.d.mood, "aucun rattrapage avant la relecture du compte au retour en ligne : " + JSON.stringify({ beforeOnline, dz: dzSearched.length, tops: dzTops.length, recco: recco.length, d: during.d }));
  openGate();
  await until(async () => { const s = await songsOf(page); return s.d && s.d.fav === false && s.d.lang === "fr" && s.d.mood === "festif"; }, 15000, "relecture du compte au retour en ligne");
  list = await songsOf(page);
  check(list.d.fav === false && list.d.lang === "fr" && list.d.mood === "festif", "champs distants gardés après relecture en ligne : " + JSON.stringify(list.d));

  // 3) relecture en échec : aucun rattrapage sur les chansons locales
  await ctx.setOffline(true);
  await patchMissingInfo();
  await ctx.setOffline(false);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#screen");
  await until(async () => /En ligne/.test(await statusOf(page)), 15000, "compte relu pour l'échec");
  const cleanFail = await songsOf(page);
  check(cleanFail.d && cleanFail.d.lang === "" && !cleanFail.d.mood, "état de départ (échec) : d sans infos : " + JSON.stringify(cleanFail.d));
  await page.evaluate(() => {
    window.KARA_TEST.infos = true;
    const o = window.setTimeout;
    window.__restoreTO = () => { window.setTimeout = o; };
    window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms >= 19000 && ms <= 21000 ? 50 : ms, ...a); };
  });
  const beforeFail = { dz: dzSearched.length, tops: dzTops.length, recco: recco.length };
  failRead = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__restoreTO(); });
  const failed = await songsOf(page);
  check(failReadHits > 0 && dzSearched.length === beforeFail.dz && dzTops.length === beforeFail.tops && recco.length === beforeFail.recco && failed.d.lang === "" && !failed.d.mood, "lecture en échec : aucun rattrapage sur les chansons locales : " + JSON.stringify({ failReadHits, beforeFail, dz: dzSearched.length, tops: dzTops.length, recco: recco.length, d: failed.d }));
  await ctx.close();
});

test("Profil : accueil non connecté, écran Connexion et retour", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "reglages");
  check((await page.locator("#prof-side .pnote").innerText()) === "Connecte-toi pour retrouver tes chansons partout", "texte « Connecte-toi pour retrouver tes chansons partout » attendu");
  check((await page.locator("#prof-side [data-popenlogin]").innerText()) === "Se connecter", "gros bouton « Se connecter » attendu");
  const secs = await page.locator("#prof-side .sect .stxt").allInnerTexts();
  check(secs.join("|") === "Importer|Sauvegarde|À propos", "sections sans Amis attendues : " + secs.join("|"));
  check((await page.locator("#prof-side [data-plogout]").count()) === 0, "pas de « Se déconnecter » sans compte");
  await page.click("#prof-side [data-popenlogin]");
  await page.waitForSelector("#prof-sec-login:not([hidden])");
  check((await page.locator("#prof-sec-login .viewhead h2").innerText()) === "Connexion", "titre « Connexion » attendu");
  check((await page.locator("#acc-tab-login, #acc-tab-create").count()) === 0 && (await page.locator("#acc-submit").innerText()) === "Se connecter" && (await page.locator("#acc-submit use").getAttribute("href")) === "#i-sign-in", "écran Connexion en mode Se connecter, avec l'icône de connexion");
  check((await page.locator("#acc-switch").innerText()) === "Créer un compte" && (await page.locator("#acc-email").getAttribute("autocomplete")) === "username" && (await page.locator("#acc-pass").getAttribute("autocomplete")) === "current-password", "lien « Créer un compte » sous le formulaire et autocomplete attendus en connexion");
  check((await page.locator("#acc-reset-wrap").isVisible()) && (await page.locator("#acc-pass-hint").isHidden()), "« Mot de passe oublié ? » visible, aide 8 caractères cachée en connexion");
  await page.click("#acc-switch");
  check((await page.locator("#acc-submit").innerText()) === "Créer un compte" && (await page.locator("#acc-submit use").getAttribute("href")) === "#i-user-plus" && (await page.locator("#acc-switch").innerText()) === "Se connecter" && (await page.locator("#acc-pass-hint").isVisible()) && (await page.locator("#acc-pass").getAttribute("autocomplete")) === "new-password", "mode Créer un compte attendu, avec l'icône et le lien de bascule");
  check((await page.locator("#acc-email").getAttribute("autocomplete")) === "email", "autocomplete e-mail attendu en création de compte");
  check(await page.locator("#acc-reset-wrap").isHidden(), "« Mot de passe oublié ? » caché en création");
  // Entrée dans un champ vide : message d'erreur en ligne sous le champ e-mail
  await page.click("#acc-submit");
  await until(async () => /Tape une adresse e-mail valide/.test(await page.locator("#acc-email-err").innerText()), 2000, "erreur e-mail en ligne");
  check((await page.locator("#acc-email-f.err").count()) === 1 && (await page.locator("#acc-email-err .ic").count()) === 1, "champ e-mail en erreur avec icône attendu");
  await page.click("#prof-sec-login [data-pback]");
  await page.waitForSelector("#prof-sec-login", { state: "hidden" });
  await page.click('#prof-side [data-psec="apropos"]');
  await page.waitForSelector("#prof-sec-apropos:not([hidden])");
  const apropos = await page.locator("#prof-sec-apropos").innerText();
  check((await page.locator("#prof-sec-apropos .viewhead h2").innerText()) === "À propos" && /^\d{4}\.\d{2}\.\d{2}/.test(await page.locator("#app-version").innerText()) && /Deezer/.test(apropos) && /iTunes/.test(apropos) && /ReccoBeats/.test(apropos) && /Wikipédia/.test(apropos) && /YouTube/.test(apropos), "contenu À propos attendu : " + apropos.replace(/\n/g, " / "));
  check(/fournies par Deezer/.test(await page.locator('#prof-sec-apropos a[href="https://www.deezer.com/"]').innerText()), "lien « fournies par Deezer » attendu");
  await page.click("#prof-sec-apropos [data-pback]");
  await page.waitForSelector("#prof-side .phead");
  check((await page.locator("#prof-side [data-psec]").count()) === 3, "retour à l'accueil du Profil");
  // le bouton Profil de la barre du bas ramène toujours à l'accueil
  await page.click('#prof-side [data-psec="sauvegarde"]');
  await page.waitForSelector("#prof-sec-sauvegarde:not([hidden])");
  await tab(page, "reglages");
  check((await page.locator("#prof-side [data-psec]").count()) === 3 && (await page.locator("#prof-sec-sauvegarde").isHidden()), "le bouton Profil ramène à l'accueil");
  await ctx.close();
});

test("Profil : Options développeur cachées (7 appuis sur Version), aperçu et masquer", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "reglages");
  check((await page.locator('#prof-side [data-psec="dev"]').count()) === 0, "Options développeur ne doit pas être visible par défaut");
  await page.click('#prof-side [data-psec="apropos"]');
  await page.waitForSelector("#prof-sec-apropos:not([hidden])");
  const ap = await page.locator("#prof-sec-apropos").innerText();
  check(!/Reclasser avec la musique/.test(ap) && !/Tester une version/.test(ap) && (await page.locator("#prof-sec-apropos #pv-open, #prof-sec-apropos #reclass").count()) === 0, "les options développeur ne doivent pas être dans À propos");
  for (let i = 0; i < 4; i++) await page.click("#ver-line");
  await page.waitForTimeout(2200);
  for (let i = 0; i < 3; i++) await page.click("#ver-line");
  check((await page.evaluate(() => localStorage.getItem("karaoke-dev"))) === null && (await page.locator('#prof-side [data-psec="dev"]').count()) === 0, "le compteur doit repartir à zéro après 2 s et 6 appuis ne révèlent rien");
  for (let i = 0; i < 4; i++) await page.click("#ver-line");
  await until(() => page.evaluate(() => localStorage.getItem("karaoke-dev") === "1"), 3000, "options développeur activées");
  await until(async () => !(await page.locator("#toast").isHidden()) && /Options développeur activées/.test(await page.locator("#toast").innerText()), 3000, "message « Options développeur activées »");
  check((await page.locator('#prof-side [data-psec="dev"]').count()) === 1, "ligne Options développeur attendue dans le Profil");
  await page.click("#prof-sec-apropos [data-pback]");
  await page.waitForSelector('#prof-side [data-psec="dev"]');
  const labels = await page.locator("#prof-side .sect .stxt").allInnerTexts();
  check(labels.includes("Options développeur"), "libellé « Options développeur » attendu : " + labels.join("|"));
  await page.click('#prof-side [data-psec="dev"]');
  await page.waitForSelector("#prof-sec-dev:not([hidden])");
  const dev = await page.locator("#prof-sec-dev").innerText();
  check(/Tester une version/.test(dev) && /Reclasser avec la musique/.test(dev) && /Masquer les options développeur/.test(dev), "contenu Options développeur attendu");
  check(/Réglages du jeu/.test(dev) && /Défis Show/.test(dev) && /Rebondissements Show/.test(dev) && /Défis Délire/.test(dev) && /Rebondissements Délire/.test(dev) && /Jamais deux chansons spéciales d'affilée/.test(dev) && /Revenir aux valeurs par défaut/.test(dev), "section « Réglages du jeu » attendue dans Options développeur : " + dev.replace(/\n/g, " / "));
  check(!/Mode expert/.test(dev), "pas de « Mode expert » dans Options développeur");
  check((await page.locator("#prof-sec-dev #pv-num").count()) === 1 && (await page.locator("#prof-sec-dev #pv-open").count()) === 1 && (await page.locator("#prof-sec-dev #reclass").count()) === 1, "champs aperçu et reclasser attendus");
  check((await page.locator("#prof-sec-dev #gc-defshow, #prof-sec-dev #gc-rebshow, #prof-sec-dev #gc-defdelire, #prof-sec-dev #gc-rebdelire, #prof-sec-dev #gc-suite, #prof-sec-dev #gc-reset").count()) === 6, "champs des réglages du jeu attendus");
  await page.click("#dev-hide");
  await until(() => page.evaluate(() => localStorage.getItem("karaoke-dev") === null), 3000, "options masquées");
  await page.waitForSelector("#prof-sec-apropos:not([hidden])");
  check((await page.locator('#prof-side [data-psec="dev"]').count()) === 0, "la ligne Options développeur doit disparaître");
  for (let i = 0; i < 7; i++) await page.click("#ver-line");
  await until(async () => (await page.locator('#prof-side [data-psec="dev"]').count()) === 1, 3000, "options réactivées");
  await page.click("#prof-sec-apropos [data-pback]");
  await page.click('#prof-side [data-psec="dev"]');
  await page.waitForSelector("#prof-sec-dev:not([hidden])");
  await page.click("#pv-open");
  await until(async () => /Entre le numéro de la demande\./.test(await page.locator("#pv-msg").innerText()), 2000, "message pour numéro vide");
  await page.fill("#pv-num", "abc");
  await page.click("#pv-open");
  check(/Entre le numéro de la demande\./.test(await page.locator("#pv-msg").innerText()), "message clair attendu pour un numéro invalide");
  await page.fill("#pv-num", "12");
  check((await page.locator("#pv-msg").innerText()).trim() === "", "le message doit s'effacer quand on tape un numéro");
  await ctx.route("https://deploy-preview-12--karandomizer.netlify.app/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: "<p>aperçu</p>" }));
  await Promise.all([page.waitForURL("https://deploy-preview-12--karandomizer.netlify.app/"), page.click("#pv-open")]);
  check(page.url() === "https://deploy-preview-12--karandomizer.netlify.app/", "adresse d'aperçu attendue : " + page.url());
  await ctx.close();
});

test("Options développeur : Vérifier les infos", async ({ base }) => {
  const fast = () => { const o = window.setTimeout; window.setTimeout = function (fn, ms, ...a) { return o.call(window, fn, ms >= 1000 && ms <= 3300 ? 10 : ms, ...a); }; };
  const { ctx, page } = await newPhone(base, null, { recheck: true, langfix: true });
  await ctx.addInitScript(fast);
  await page.evaluate(fast);
  let release1, release2;
  const g1 = new Promise((r) => (release1 = r)), g2 = new Promise((r) => (release2 = r));
  let itCalls = 0;
  const itRep = (route, results) => { const u = new URL(route.request().url()); route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` }); };
  await ctx.route("https://itunes.apple.com/**", async (route) => {
    const u = new URL(route.request().url()), term = (u.searchParams.get("term") || "").toLowerCase();
    itCalls++;
    if (itCalls === 1) await g1; else if (itCalls === 2) await g2;
    let results = [];
    if (/chanson une/.test(term)) results = [{ trackName: "Chanson Une", artistName: "Artiste Une", releaseDate: "1990-01-01T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/u/100x100bb.jpg" }];
    else if (/chanson deux/.test(term)) results = [{ trackName: "Chanson Deux", artistName: "Artiste Deux", releaseDate: "1985-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/d/100x100bb.jpg" }];
    itRep(route, results);
  });
  await ctx.route("https://api.deezer.com/**", (route) => {
    const u = new URL(route.request().url());
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}({"data":[]})` });
  });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("karaoke-dev", "1");
    localStorage.setItem("karaoke-recheck", "1");
    localStorage.setItem("karaoke-langfix3", "1");
    localStorage.setItem("karaoke-recheck-bilan", JSON.stringify({ n: 5, at: Date.now() }));
    localStorage.setItem("karaoke-artlang-v", "3");
    localStorage.setItem("karaoke-artlang", JSON.stringify({ "pascal obispo": { l: "", at: Date.now() }, "artiste ok": { l: "fr", at: Date.now() } }));
    const baseSong = { diff: 2, style: "Pop", mood: "doux", moodAuto: false, moodMine: true, link: "", fav: false, sung: 0, added: "2026-01-01", meta: "ok" };
    localStorage.setItem("karaoke-songs", JSON.stringify({
      a: { ...baseSong, title: "Chanson Une", artist: "Artiste Une", year: 2020, lang: "fr", langAuto: true },
      b: { ...baseSong, title: "Chanson Deux", artist: "Artiste Deux", year: 2021, lang: "en", langAuto: false },
    }));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.click('#prof-side [data-psec="dev"]');
  await page.waitForSelector("#prof-sec-dev:not([hidden])");
  check((await page.locator("#prof-sec-dev").innerText()).includes("Infos des chansons") && (await page.locator("#recheck-btn").innerText()) === "Vérifier les infos", "bloc « Infos des chansons » et bouton attendus dans Options développeur");
  check((await page.locator("#recheck-line").textContent()) === "Infos vérifiées : 5 chansons corrigées", "ancien bilan affiché avant le clic attendu : " + (await page.locator("#recheck-line").textContent()));
  await page.click("#recheck-btn");
  check((await page.locator("#recheck-msg").textContent()) === "Vérification lancée. Suis l'avancement dans À propos.", "message de lancement attendu : " + (await page.locator("#recheck-msg").textContent()));
  const after = await page.evaluate(() => ({
    r: localStorage.getItem("karaoke-recheck"), l: localStorage.getItem("karaoke-langfix3"), b: localStorage.getItem("karaoke-recheck-bilan"),
    art: JSON.parse(localStorage.getItem("karaoke-artlang") || "{}"), line: document.querySelector("#recheck-line").textContent,
  }));
  check(after.r === null && after.l === null && after.b === null, "les drapeaux et le bilan doivent être effacés au clic : " + JSON.stringify(after));
  check(!("pascal obispo" in after.art) && after.art["artiste ok"] && after.art["artiste ok"].l === "fr", "seules les entrées '' du cache karaoke-artlang doivent être retirées : " + JSON.stringify(after.art));
  check(after.line === "Vérification des infos : 0 sur 2", "la ligne d'À propos doit repartir à 0 sur 2 : " + after.line);
  await page.click("#recheck-btn");
  check((await page.locator("#recheck-msg").textContent()) === "Une vérification est déjà en cours.", "message « déjà en cours » attendu pendant le passage : " + (await page.locator("#recheck-msg").textContent()));
  release1();
  await until(() => page.evaluate(() => document.querySelector("#recheck-line").textContent === "Vérification des infos : 1 sur 2"), 8000, "la ligne d'À propos avance à 1 sur 2");
  release2();
  await until(() => page.evaluate(() => localStorage.getItem("karaoke-recheck") === "1"), 10000, "revérification manuelle terminée");
  await until(() => page.evaluate(() => localStorage.getItem("karaoke-langfix3") === "1"), 5000, "langFixAll enchaîné après la revérification");
  const final = await page.evaluate(() => ({ line: document.querySelector("#recheck-line").textContent, songs: JSON.parse(localStorage.getItem("karaoke-songs") || "{}") }));
  check(final.line === "Infos vérifiées : 2 chansons corrigées", "bilan final après relance attendu : " + final.line);
  check(final.songs.a.year === 1990 && final.songs.a.style === "Rock" && /mzstatic/.test(final.songs.a.art || "") && final.songs.b.year === 1985 && final.songs.b.style === "Pop", "les infos doivent être revérifiées : " + JSON.stringify([final.songs.a, final.songs.b]));
  check(final.songs.b.lang === "en" && final.songs.b.langAuto === false, "la langue choisie à la main doit rester intacte : " + JSON.stringify([final.songs.b.lang, final.songs.b.langAuto]));
  await ctx.close();
});

test("Bandeau d'aperçu sur une adresse *.netlify.app", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await ctx.route("https://deploy-preview-42--karandomizer.netlify.app/**", (route) => {
    const u = new URL(route.request().url());
    const rel = u.pathname === "/" ? "/index.html" : u.pathname;
    const f = path.join(SITE, decodeURIComponent(rel));
    if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" });
    route.fulfill({ contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) });
  });
  await page.goto("https://deploy-preview-42--karandomizer.netlify.app/");
  await page.waitForSelector("#preview-bar:not([hidden])");
  await page.waitForSelector("#screen");
  const b = await page.evaluate(() => { const e = document.querySelector("#preview-bar"), r = e.getBoundingClientRect(); return { txt: e.innerText, href: e.querySelector("a").getAttribute("href"), h: r.height, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  check(/Version d'essai/.test(b.txt) && /Revenir à la vraie version/.test(b.txt), "texte du bandeau d'aperçu attendu : " + b.txt.replace(/\n/g, " / "));
  check(b.href === "https://karandomizer.netlify.app/", "lien vers la vraie version attendu : " + b.href);
  check(b.h >= 44 && b.h <= 64 && b.sw <= b.iw, "bandeau compact sans débordement attendu : " + JSON.stringify(b));
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto("https://deploy-preview-42--karandomizer.netlify.app/?tv=1");
  await page.waitForSelector("#preview-bar:not([hidden])");
  const tv = await page.evaluate(() => { const e = document.querySelector("#preview-bar"), r = e.getBoundingClientRect(); return { h: r.height, href: e.querySelector("a").getAttribute("href"), txt: e.innerText, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  check(tv.h <= 30 && tv.sw <= tv.iw, "bandeau télé compact attendu : " + JSON.stringify(tv));
  check(tv.href === "https://karandomizer.netlify.app/?tv=1" && /Version d'essai/.test(tv.txt), "lien télé avec ?tv=1 attendu : " + JSON.stringify(tv));
  await ctx.close();
});

test("Compte : accueil du Profil connecté et déconnexion Oui / Non", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, "profil@exemple.fr", PASS, true);
  await waitOn(A.page, 15000, "compte créé");
  await welcome(A.page, "Lea_Test", "lapine");
  await until(async () => (await A.page.locator("#acc-name").innerText()) === "Lea_Test", 8000, "pseudo dans l'en-tête");
  await until(async () => !(await A.page.locator("#toast").isHidden()) && /Profil enregistré/.test(await A.page.locator("#toast").innerText()), 5000, "toast « Profil enregistré » visible sur l'accueil");
  const h = await A.page.evaluate(() => ({
    av: document.querySelectorAll("#prof-side .phead .av svg").length,
    mail: document.querySelector("#prof-side .pmail").textContent,
    secs: [...document.querySelectorAll("#prof-side .sect .stxt")].map((e) => e.textContent),
    edit: document.querySelector("#prof-side #acc-prof").textContent,
    out: document.querySelector("#prof-side [data-plogout]").textContent,
  }));
  check(h.av === 1 && h.mail === "profil@exemple.fr", "avatar et e-mail attendus dans l'en-tête : " + JSON.stringify(h));
  check(h.secs.join("|") === "Amis|Importer|Sauvegarde|À propos" && h.edit === "Modifier le profil" && h.out === "Se déconnecter", "sections et liens attendus : " + JSON.stringify(h));
  // Non : on reste connecté
  await A.page.click("#prof-side [data-plogout]");
  await A.page.waitForSelector(".ask");
  const q = await A.page.locator(".ask").innerText();
  check(/Te déconnecter \?/.test(q) && /Tes chansons restent sauvegardées en ligne/.test(q) && /Non/.test(q) && /Oui/.test(q), "fenêtre Oui / Non attendue : " + q.replace(/\n/g, " / "));
  await A.page.click('.ask [data-ask="0"]');
  await A.page.waitForTimeout(400);
  check((await A.page.locator("#v-reglages").getAttribute("data-on")) === "1", "Non doit garder la connexion");
  // Oui : déconnecté, accueil non connecté, message par le toast
  await signOut(A.page, true);
  await waitOff(A.page, 8000, "déconnexion");
  check(await A.page.locator("#prof-side [data-popenlogin]").isVisible(), "l'accueil non connecté revient après déconnexion");
  await until(async () => !(await A.page.locator("#toast").isHidden()) && /Tu es déconnecté/.test(await A.page.locator("#toast").innerText()), 5000, "toast « Tu es déconnecté » visible sur l'accueil");
  await A.ctx.close();
});

test("Compte : PC 1280×800, Profil en une page en cartes, Amis en grille", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, "pc-a@exemple.fr", PASS, true);
  await waitOn(A.page, 15000, "compte A créé");
  await welcome(A.page, "Julie_PC", "chouette");
  const C = await newPhone(base, null);
  await signUp(C.page, "pc-c@exemple.fr", PASS, true);
  await waitOn(C.page, 15000, "compte C créé");
  await welcome(C.page, "Marco_PC", "chat");
  await C.page.click('#prof-side [data-psec="amis"]');
  await C.page.fill("#am-q", "julie");
  await until(async () => (await C.page.locator("#am-res li").count()) === 1, 8000, "recherche par début de pseudo");
  await C.page.click("#am-res [data-amadd]");
  await until(async () => /Demande envoyée/.test(await C.page.locator("#am-msg").innerText()), 8000, "demande envoyée");
  await until(() => A.page.locator("#t-profil.dot").count(), 10000, "pastille « demande d'ami » chez A");
  await A.page.click('#prof-side [data-psec="amis"]');
  await A.page.click("#am-body [data-amacc]");
  await until(async () => /maintenant ami/.test(await A.page.locator("#am-msg").innerText()), 8000, "amitié acceptée");

  const PC = await newPhone(base, null, null, { viewport: { width: 1280, height: 800 } });
  await signUp(PC.page, "pc-a@exemple.fr", PASS, false);
  await waitOn(PC.page, 15000, "compte A connecté sur PC");
  await until(async () => (await PC.page.locator("#prof-pchead #acc-name").innerText()) === "Julie_PC", 8000, "profil dans la carte du haut sur PC");
  await until(async () => /Marco_PC/.test(await PC.page.locator("#prof-amis").innerText()), 8000, "ami affiché dans la carte Amis");
  const m = await PC.page.evaluate(() => {
    const side = document.querySelector("#prof-side");
    const out = document.querySelector(".prof-out [data-plogout]");
    const im = document.querySelector(".prof-grp-data");
    const vis = (sel) => { const e = document.querySelector(sel); return !!e && !e.hidden && e.offsetParent !== null; };
    return {
      sideHidden: side.hidden && getComputedStyle(side).display === "none",
      labels: [...document.querySelectorAll(".pstats .pstat-l")].map((e) => e.textContent),
      cards: ["#prof-sec-profil", "#prof-amis", ".prof-grp-data", "#prof-sec-apropos"].map(vis),
      amQ: vis("#prof-amis #am-q"),
      amGrid: document.querySelectorAll(".amfgrid .amfr").length,
      amTxt: (document.querySelector("#prof-amis") || {}).innerText || "",
      imTxt: im ? im.innerText : "",
      tiles: [...document.querySelectorAll("#prof-sec-importer .sects .sect")].filter((e) => e.offsetParent !== null).length,
      apropos: (document.querySelector("#prof-sec-apropos") || {}).innerText || "",
      out: out ? out.textContent : "",
      outVis: !!out && out.offsetParent !== null,
      av: document.querySelectorAll("#prof-pchead .av112 svg").length,
      sw: document.documentElement.scrollWidth, iw: innerWidth,
    };
  });
  check(m.sideHidden && m.av === 1, "pas de menu à gauche, grand avatar dans la carte du haut : " + JSON.stringify(m));
  check(m.labels.join("|") === "Chansons|Chansons chantées|Chansons favorites|Chanson la plus chantée", "les 4 libellés des chiffres attendus : " + JSON.stringify(m.labels));
  check(m.cards.every(Boolean) && m.amQ && m.amGrid >= 1 && /Marco_PC/.test(m.amTxt), "toutes les cartes visibles, Amis avec recherche et Marco_PC en grille : " + JSON.stringify(m));
  check(/Importer et sauvegarder/.test(m.imTxt) && m.tiles === 2 && /À propos/.test(m.apropos), "carte Importer et sauvegarder (2 tuiles) et À propos visibles : " + JSON.stringify(m));
  check(m.out === "Se déconnecter" && m.outVis, "« Se déconnecter » visible dans .prof-out");
  check(m.sw <= m.iw, "pas de défilement horizontal : " + JSON.stringify({ sw: m.sw, iw: m.iw }));
  // 1280 → 900 : retour à l'accueil téléphone (Amis n'était pas la dernière section visée)
  await PC.page.evaluate(() => openProfSection("sauvegarde"));
  await PC.page.setViewportSize({ width: 900, height: 800 });
  await until(async () => await PC.page.locator("#prof-side .sect").first().isVisible() && await PC.page.locator("#prof-pane .prof-sec:not([hidden])").count() === 0, 3000, "étroit : retour à l'accueil du Profil");
  await PC.page.setViewportSize({ width: 1280, height: 800 });
  await until(async () => await PC.page.locator("#prof-pchead #acc-name").isVisible() && await PC.page.locator("#prof-amis").isVisible() && await PC.page.locator(".prof-grp-data").isVisible() && await PC.page.locator("#prof-sec-apropos").isVisible(), 3000, "retour en PC : toutes les cartes visibles");
  // dernière section visée = Amis : en étroit, Amis s'ouvre avec le bouton retour
  await PC.page.evaluate(() => openProfSection("amis"));
  await PC.page.setViewportSize({ width: 900, height: 800 });
  await until(async () => await PC.page.locator("#prof-amis").isVisible() && await PC.page.locator("#prof-amis #am-back").isVisible() && await PC.page.locator("#prof-side").isHidden(), 3000, "étroit : Amis ouvert avec bouton retour, pas de volet gauche");
  await PC.page.click("#prof-amis #am-back");
  await until(async () => await PC.page.locator("#prof-side .sect").first().isVisible() && await PC.page.locator("#prof-pane .prof-sec:not([hidden])").count() === 0, 3000, "étroit : retour à l'accueil du Profil");
  await PC.page.setViewportSize({ width: 1280, height: 800 });
  await until(async () => await PC.page.locator("#prof-pchead #acc-name").isVisible() && await PC.page.locator("#prof-amis").isVisible() && await PC.page.locator(".prof-out [data-plogout]").isVisible(), 3000, "retour en PC : toutes les cartes réaffichées");
  await A.ctx.close();
  await C.ctx.close();
  await PC.ctx.close();
});

test("Profil PC : chiffres et non connecté", async ({ base }) => {
  const seed = {
    s1: { title: "Jamais chantée", artist: "Artiste A", year: 2000, style: "Pop", diff: 2, lang: "fr", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01" },
    s2: { title: "Deux fois", artist: "Artiste B", year: 2001, style: "Pop", diff: 2, lang: "fr", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: true, sung: 2, lastSung: "2026-01-02", added: "2026-01-02" },
    s3: { title: "Cinq fois", artist: "Artiste C", year: 2002, style: "Pop", diff: 2, lang: "fr", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 5, lastSung: "2026-01-03", added: "2026-01-03" },
  };
  // comptes impossibles (comme en fichier local) : la carte du haut montre les chiffres
  const { ctx, page } = await newPhone(base, seed, { config: {} }, { viewport: { width: 1280, height: 800 } });
  await tab(page, "reglages");
  await page.waitForSelector(".pstats");
  const readStats = () => page.evaluate(() => ({
    nums: [...document.querySelectorAll(".pstats .pstat-n:not(.pstat-song)")].map((e) => e.textContent),
    labels: [...document.querySelectorAll(".pstats .pstat-l")].map((e) => e.textContent),
    top: (document.querySelector(".pstat-wide .pstat-t") || {}).textContent || "",
    song: (document.querySelector(".pstat-wide .pstat-song") || {}).textContent || "",
    artist: (document.querySelector(".pstat-wide .pstat-a") || {}).textContent || "",
    sub: (document.querySelector(".pstat-wide .pstat-s") || {}).textContent || "",
    sameStyle: (() => { const a = document.querySelector(".pstat-wide .pstat-song"), b = document.querySelector(".pstat-n"); if (!a || !b) return true; const x = getComputedStyle(a), y = getComputedStyle(b); return x.fontFamily === y.fontFamily && x.fontSize === y.fontSize && x.color === y.color && x.lineHeight === y.lineHeight; })(),
    sw: document.documentElement.scrollWidth, iw: innerWidth,
  }));
  let st = await readStats();
  check(st.nums.join("|") === "3|2|1" && st.labels.join("|") === "Chansons|Chansons chantées|Chansons favorites|Chanson la plus chantée", "chiffres 3, 2, 1 et libellés attendus : " + JSON.stringify(st));
  check(st.song === "Cinq fois" && st.artist === "Artiste C" && st.sub === "Chantée 5 fois" && !st.top && st.sameStyle, "chanson la plus chantée attendue (titre, artiste, compteur, même style que les chiffres) : " + JSON.stringify(st));
  const noacc = await page.evaluate(() => ({
    title: (document.querySelector("#prof-pchead .f-title") || {}).textContent || "",
    intro: (document.querySelector("#prof-pchead .f-artist") || {}).textContent || "",
    imTxt: (document.querySelector(".prof-grp-data") || {}).innerText || "",
    tiles: document.querySelectorAll("#prof-sec-importer .sects .sect").length,
    login: document.querySelector("#prof-sec-login").hidden,
    amisHidden: document.querySelector("#prof-amis").hidden,
    solo: document.querySelector(".prof-cols").classList.contains("solo"),
  }));
  check(/Profil/.test(noacc.title) && /Les comptes/.test(noacc.intro), "sans comptes : titre Profil et explication attendus : " + JSON.stringify(noacc));
  check(/Importer et sauvegarder/.test(noacc.imTxt) && noacc.tiles === 2 && noacc.login && noacc.amisHidden && noacc.solo, "carte Importer et sauvegarder avec les 2 tuiles, à gauche, À propos à droite : " + JSON.stringify(noacc));
  // ajouter une favorite met le chiffre à jour
  await tab(page, "catalogue");
  await page.locator('#list .favb[data-lfav="s1"]').click();
  await tab(page, "reglages");
  await until(async () => (await page.evaluate(() => [...document.querySelectorAll(".pstats .pstat-n:not(.pstat-song)")].map((e) => e.textContent).join("|"))) === "3|2|2", 3000, "chiffre des favorites mis à jour");
  // aucune chanson chantée : « Aucune pour l'instant »
  await page.evaluate((s) => { localStorage.setItem("karaoke-songs", JSON.stringify(s)); }, { s1: { ...seed.s1, fav: false } });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForSelector(".pstats");
  st = await readStats();
  check(st.nums.join("|") === "1|0|0" && st.top === "Aucune pour l'instant" && !st.sub && !st.song && !st.artist, "aucune chanson chantée : « Aucune pour l'instant » attendu : " + JSON.stringify(st));
  await ctx.close();
  // comptes possibles mais sans connexion : formulaire dans la carte du haut, 3 avantages à droite
  const P = await newPhone(base, seed, null, { viewport: { width: 1280, height: 800 } });
  await tab(P.page, "reglages");
  await P.page.waitForSelector(".pperks");
  const nc = await P.page.evaluate(() => {
    const vis = (sel) => { const e = document.querySelector(sel); return !!e && !e.hidden && e.offsetParent !== null; };
    const hero = document.querySelector(".prof-hero"), cols = document.querySelector(".prof-cols");
    const login = document.querySelector(".prof-hero #prof-sec-login");
    const prof = document.querySelector(".prof-hero #prof-sec-profil");
    return {
      login: hero.classList.contains("login"),
      email: vis(".prof-hero #prof-sec-login #acc-email"),
      loginLeft: login ? login.getBoundingClientRect().left : 0,
      perksLeft: prof ? prof.getBoundingClientRect().left : 0,
      perks: [...document.querySelectorAll(".prof-hero .pperk")].map((e) => e.innerText.replace(/\n/g, " | ")),
      amisHidden: document.querySelector("#prof-amis").hidden && !vis("#prof-amis"),
      solo: cols.classList.contains("solo"),
      imTxt: (document.querySelector(".prof-grp-data") || {}).innerText || "",
      tiles: [...document.querySelectorAll("#prof-sec-importer .sects .sect")].filter((e) => e.offsetParent !== null).length,
      ap: vis("#prof-sec-apropos"),
      sw: document.documentElement.scrollWidth, iw: innerWidth,
    };
  });
  check(nc.login && nc.email && nc.perks.length === 3 && nc.loginLeft < nc.perksLeft, "formulaire de connexion à gauche et 3 avantages à droite attendus : " + JSON.stringify(nc));
  check(/Tes chansons sur tous tes appareils/.test(nc.perks[0]) && /Ajoute tes amis/.test(nc.perks[1]) && /Tire au sort avec tes amis/.test(nc.perks[2]), "textes des 3 avantages attendus : " + JSON.stringify(nc.perks));
  check(nc.amisHidden && nc.solo && /Importer et sauvegarder/.test(nc.imTxt) && nc.tiles === 2 && nc.ap && nc.sw <= nc.iw, "sans compte : Importer et sauvegarder à gauche, À propos à droite, pas d'Amis : " + JSON.stringify(nc));
  await P.ctx.close();
});

test("Télé : Profil en liste + choix, focus et Retour", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => { window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "backButton") window.__back = f; }, exitApp: () => {} } } }; });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof:not([hidden])");
  const pageTv = await page.evaluate(() => {
    const p = document.querySelector("#tvprof"), t = p.querySelector(".tvprof-title");
    return { cls: p.className, page: p.classList.contains("tvprof-page"), full: p.classList.contains("tvprof-full"), headInert: document.querySelector("header.top").inert, navInert: document.querySelector("nav.tabs").inert, vInert: document.querySelector("#v-reglages").inert, tab: document.querySelector("#t-profil").getAttribute("aria-selected"), title: t ? t.innerText : "", font: t ? getComputedStyle(t).fontFamily : "", sh: p.scrollHeight, ch: p.clientHeight, docSh: document.documentElement.scrollHeight, ih: innerHeight };
  });
  check(pageTv.page && !pageTv.full && !pageTv.headInert && !pageTv.navInert && pageTv.vInert && pageTv.tab === "true", "Profil télé dans la page : bandeau et onglets actifs (Profil sélectionné), contenu du fond inerte : " + JSON.stringify(pageTv));
  check(/profil/i.test(pageTv.title) && /Bungee/i.test(pageTv.font) && pageTv.sh <= pageTv.ch + 1 && pageTv.docSh <= pageTv.ih + 1, "titre de page Profil (style Bungee) sans défilement à 960×540 : " + JSON.stringify(pageTv));
  const rows = await page.locator("#tvprof [data-tvprofrow]").allInnerTexts();
  check(rows.length === 3 && /Se connecter/.test(rows[0]) && /Importer/.test(rows[1]) && /À propos/.test(rows[2]) && /2026\./.test(rows[2]), "lignes du Profil télé non connecté attendues (Se connecter, Importer, À propos + version) : " + rows.join(" / "));
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "compte", "focus sur la première ligne");
  await page.keyboard.press("ArrowUp");
  check((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "t-profil", "flèche haut depuis la première ligne : focus sur l'onglet Profil");
  await page.evaluate(() => { renderProf(); });
  await page.waitForTimeout(80);
  check((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "t-profil", "un redessin du Profil télé ne vole pas le focus de l'onglet");
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "compte", "flèche bas depuis les onglets : retour sur la première ligne");
  const gap = await page.evaluate(() => { const bs = [...document.querySelectorAll("#tvprof [data-tvprofrow]")]; return bs.length > 1 ? bs[1].offsetTop - (bs[0].offsetTop + bs[0].offsetHeight) : 0; });
  check(gap >= 23.5, "espace de 24 px entre les lignes focalisables : " + gap);
  const cardTxt = () => page.locator("#tvprof .tvs-right").innerText();
  await until(async () => /Connecte-toi/i.test(await cardTxt()), 2000, "carte Se connecter affichée");
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "donnees", "focus sur Importer après une flèche bas");
  await until(async () => /Une playlist YouTube/.test(await cardTxt()) && /Chaque vidéo devient une chanson/.test(await cardTxt()) && /Appuie sur OK pour choisir une playlist/.test(await cardTxt()) && !/Un fichier/.test(await cardTxt()) && !/Télécharger la sauvegarde/.test(await cardTxt()) && !/À faire depuis ton téléphone/.test(await cardTxt()), 2000, "carte Importer (une seule case YouTube, aide, sans fichier ni sauvegarde) affichée sans OK : " + await cardTxt());
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "apropos", "focus sur À propos");
  await until(async () => /À PROPOS/i.test(await cardTxt()) && /Version/.test(await cardTxt()) && /Synchronisation/.test(await cardTxt()) && /Apple \(iTunes\)/.test(await cardTxt()) && /Deezer/.test(await cardTxt()), 2000, "carte À propos affichée : " + await cardTxt());
  const aproposTv = await page.evaluate(() => {
    const srcs = [...document.querySelectorAll("#tvprof .tvp-src span")].map((e) => e.innerText);
    const col = document.querySelector("#tvprof .tvs-right"), card = col && col.querySelector(".tvp-card");
    return { srcs, links: document.querySelectorAll("#tvprof .tvp-src a, #tvprof .tvp-src button").length, sh: col ? col.scrollHeight : 0, ch: col ? col.clientHeight : 0, cb: card ? card.getBoundingClientRect().bottom : 0, cr: col ? col.getBoundingClientRect().bottom : 0 };
  });
  check(aproposTv.srcs.length === 5 && aproposTv.srcs.some((s) => /Kevin MacLeod/.test(s) && /CC BY 4\.0/.test(s)) && aproposTv.links === 0, "carte À propos télé : 5 sources dont musique du podium (Kevin MacLeod, CC BY 4.0), sans lien focusable : " + JSON.stringify(aproposTv.srcs));
  check(aproposTv.sh <= aproposTv.ch + 1 && aproposTv.cb <= aproposTv.cr + 1, "carte À propos télé entière sans défilement à 960×540 : " + JSON.stringify([aproposTv.sh, aproposTv.ch, aproposTv.cb, aproposTv.cr]));
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "compte", "retour sur Se connecter");
  await page.keyboard.press("Enter");
  await page.waitForSelector('#tvprof [data-tvproflogin="email"]');
  const loginTv = await page.evaluate(() => { const p = document.querySelector("#tvprof"), l = p.querySelector(".tvs-left"); return { page: p.classList.contains("tvprof-page"), headOn: !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert, sh: p.scrollHeight, ch: p.clientHeight, lsh: l.scrollHeight, lch: l.clientHeight, docSh: document.documentElement.scrollHeight, ih: innerHeight }; });
  check(loginTv.page && loginTv.headOn && loginTv.sh <= loginTv.ch + 1 && loginTv.lsh <= loginTv.lch + 1 && loginTv.docSh <= loginTv.ih + 1, "écran de connexion télé avec bandeau et onglets actifs, sans défilement à 960×540 : " + JSON.stringify(loginTv));
  check(/Tape ton e-mail|Utilise le compte Google/.test(await page.locator("#tvprof .tvs-right").innerText()), "phrase d'aide de la connexion télé attendue");
  check((await page.locator("#tvprof [data-tvproflogin]").count()) === 2 && /Continuer avec Google/.test(await page.locator('#tvprof [data-tvproflogin="google"]').innerText()), "lignes Google et e-mail attendues dans un navigateur (?tv=1) : " + await page.locator("#tvprof .tvs-left").innerText());
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvproflogin)) === "google", "focus sur la ligne Google");
  check(await page.evaluate(() => !document.querySelector("#acc-google").hidden), "le bouton Google web reste disponible dans un navigateur (?tv=1 hors appli)");
  await page.evaluate(() => window.__back());
  await page.waitForSelector("#tvprof [data-tvprofrow]");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "compte", "Retour revient aux lignes");
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "donnees", "focus sur Importer");
  await page.evaluate(() => window.__back());
  await until(async () => page.locator("#tvprof").isHidden(), 2000, "Retour ferme le Profil télé");
  check(await page.locator("#v-tirage").isVisible() && await page.evaluate(() => !document.querySelector("#v-reglages").inert && !document.querySelector("header.top").inert && document.querySelector("#t-tirage").getAttribute("aria-selected") === "true"), "retour au Tirage, fond réactivé et onglet Tirage actif");
  check(await page.evaluate(() => document.querySelector("#sheet").hidden), "aucune fenêtre #sheet ouverte sur la télé");
  // Échap depuis le Profil revient aussi au Tirage comme le Retour
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof:not([hidden])");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#v-tirage:not([hidden])");
  check(await page.evaluate(() => document.querySelector("#tvprof").hidden && document.querySelector("#t-tirage").getAttribute("aria-selected") === "true"), "Échap ferme le Profil télé et revient au Tirage");
  await ctx.close();
});

test("Télé : Filtres du tirage depuis les Réglages (compteurs, Favoris, retour)", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await page.click("#set-open");
  await page.waitForSelector("#tvset:not([hidden])");
  await page.click('#tvset [data-tvset-act="filters"]');
  await page.waitForSelector("#tvcat:not([hidden])");
  const head = await page.evaluate(() => ({ title: document.querySelector("#tvcat .tvset-title").innerText, sheet: document.querySelector("#sheet").hidden, keys: [...document.querySelectorAll("#tvcat [data-tvcatrow]")].map((b) => b.dataset.tvcatrow), labels: [...document.querySelectorAll("#tvcat [data-tvcatrow] .ltxt")].map((b) => b.innerText), focus: document.activeElement && document.activeElement.dataset.tvcatrow, inert: document.querySelector("#tvset").inert && document.querySelector("header.top").inert }));
  check(head.title === "Filtres du tirage" && head.sheet && head.inert && head.keys.join(",") === "diff,lang,era,style,fav" && head.labels.join("|") === "Difficulté|Langue|Époque|Style|Favoris seulement" && head.focus === "diff", "écran Filtres du tirage télé attendu (sans #sheet) : " + JSON.stringify(head));
  const choices = () => page.evaluate(() => [...document.querySelectorAll("#tvcat [data-tvcatchoice]")].map((b) => ({ l: b.querySelector(".crow-lab").textContent.trim(), n: b.querySelector(".crow-count") ? b.querySelector(".crow-count").textContent.trim() : "", on: b.classList.contains("on") })));
  let ch = await choices();
  check(ch.map((x) => x.l).join("|") === "Toutes|Facile|Moyen|Difficile" && ch.map((x) => x.n).join(",") === ",1,3,2", "choix Difficulté visibles tout de suite avec compteurs : " + JSON.stringify(ch));
  await page.keyboard.press("ArrowDown");
  ch = await choices();
  check((await page.evaluate(() => document.activeElement.dataset.tvcatrow)) === "lang" && ch[0].l === "Toutes" && ch[0].n === "" && ch.find((x) => x.l === "Anglais").n === "4" && ch.find((x) => x.l === "Français").n === "2" && ch.find((x) => x.l === "Non précisée").n === "0", "compteurs Langue attendus : " + JSON.stringify(ch));
  await page.keyboard.press("ArrowDown");
  ch = await choices();
  check((await page.evaluate(() => document.activeElement.dataset.tvcatrow)) === "era" && ch.find((x) => x.l === "Avant 1970").n === "1" && ch.find((x) => x.l === "Années 70").n === "2" && ch.find((x) => x.l === "Années 80").n === "1" && ch.find((x) => x.l === "Années 90").n === "2", "compteurs Époque attendus : " + JSON.stringify(ch));
  await page.keyboard.press("ArrowDown");
  ch = await choices();
  check((await page.evaluate(() => document.activeElement.dataset.tvcatrow)) === "style" && ch.find((x) => x.l === "Rock").n === "2" && ch.find((x) => x.l === "Variété française").n === "2" && ch[0].l === "Tous les styles" && ch[0].n === "", "compteurs Style attendus : " + JSON.stringify(ch));
  await page.keyboard.press("ArrowDown");
  ch = await choices();
  check((await page.evaluate(() => document.activeElement.dataset.tvcatrow)) === "fav" && ch.map((x) => x.l).join("|") === "Non|Oui" && ch[0].n === "5" && ch[1].n === "1", "choix Favoris seulement avec compteurs : " + JSON.stringify(ch));
  await page.keyboard.press("ArrowRight");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvcatchoice)) === "0", "flèche droite entre dans les choix");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await until(async () => /Voir 1 chanson/.test(await page.locator("#tvcat [data-tvcatclose]").innerText()), 2000, "Voir 1 chanson après Favoris Oui");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvcatchoice)) === "1" && (await page.evaluate(() => document.querySelector("#sheet").hidden)), "choix Oui sélectionné, focus gardé dans les choix, sans #sheet");
  await page.click("#tvcat [data-tvcatclose]");
  await until(() => page.locator("#tvcat").isHidden(), 2000, "écran Filtres fermé");
  const back = await page.evaluate(() => ({ tvset: !document.querySelector("#tvset").hidden, focus: document.activeElement && document.activeElement.dataset.tvsetAct, val: document.querySelector('#tvset [data-tvset-act="filters"] .tvset-fval').innerText, sheet: document.querySelector("#sheet").hidden, inert: document.querySelector("#tvset").inert, bgInert: document.querySelector("header.top").inert && document.querySelector("nav.tabs").inert && document.querySelector("#tirage").inert }));
  check(back.tvset && back.focus === "filters" && /1 actif/.test(back.val) && back.sheet && !back.inert && back.bgInert, "retour aux Réglages du tirage, focus sur le bouton Filtres, valeur à jour, en-tête/onglets/tiroir inertes : " + JSON.stringify(back));
  // en mode Playlist : Difficulté masquée et aucun compteur dans les Filtres du tirage
  await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("karaoke-party") || "null") || { people: [{ id: "me", kind: "me", name: "Toi" }], round: [], done: [], cur: null, seen: [] }; p.source = "pl"; p.pls = ["7280809544"]; localStorage.setItem("karaoke-party", JSON.stringify(p)); });
  await page.reload(); await page.waitForSelector("#screen"); await page.waitForTimeout(150);
  await page.click("#set-open"); await page.waitForSelector("#tvset:not([hidden])");
  await page.click('#tvset [data-tvset-act="filters"]');
  await page.waitForSelector("#tvcat:not([hidden])");
  const plF = await page.evaluate(() => ({ rows: [...document.querySelectorAll("#tvcat [data-tvcatrow]")].map((b) => b.dataset.tvcatrow), counts: document.querySelectorAll("#tvcat .crow-count").length, choices: document.querySelectorAll("#tvcat [data-tvcatchoice]").length }));
  check(plF.rows.join(",") === "lang,era,style,fav" && plF.counts === 0 && plF.choices >= 4, "Filtres du tirage en mode Playlist : pas de Difficulté ni de compteurs : " + JSON.stringify(plF));
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  await ctx.close();
});

test("Télé : Qui chante ? — retirer, ajouter un invité par la saisie", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => { try { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; } catch (e) {} });
  await page.evaluate(() => localStorage.setItem("karaoke-party", JSON.stringify({ people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }, { id: "g2", kind: "guest", name: "Karim", avatar: "lion", fond: "orange" }], round: [], done: [], cur: null, seen: [], source: "cats", pls: [] })));
  await page.reload();
  await page.waitForSelector("#screen");
  await page.click("#set-open");
  await page.waitForSelector("#tvset:not([hidden])");
  await page.click('#tvset [data-tvset-act="who:me"]');
  await page.waitForSelector("#tvset .tvset-people-wrap");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvchoice)) === "rm:g1", "focus sur le premier participant retirable à l'ouverture du panneau");
  const people = () => page.evaluate(() => ({ rows: [...document.querySelectorAll("#tvset .tvp-prow")].map((b) => b.innerText.replace(/\s+/g, " ").trim()), choices: [...document.querySelectorAll("#tvset [data-tvchoice]")].map((b) => b.dataset.tvchoice), sheet: document.querySelector("#sheet").hidden, staticRow: document.querySelectorAll("#tvset .tvp-prow.static").length }));
  let p = await people();
  check(p.staticRow === 1 && p.choices.includes("rm:g1") && p.choices.includes("rm:g2") && p.choices.includes("addguest") && !p.choices.some((v) => v.startsWith("rm:me")) && p.sheet, "lignes participants avec Retirer (sauf moi) et Ajouter un invité : " + JSON.stringify(p));
  check(p.rows.some((r) => /Toi/.test(r) && !/Retirer/.test(r)) && p.rows.some((r) => /Léa/.test(r) && /Retirer/.test(r) && /Invité/.test(r)), "ligne de moi sans Retirer, participant avec Retirer : " + JSON.stringify(p.rows));
  await page.keyboard.press("Enter");
  await until(async () => !(await partyOf(page)).people.some((x) => x.id === "g1"), 3000, "Léa retirée");
  p = await people();
  check(!p.choices.includes("rm:g1") && p.choices.includes("rm:g2") && (await page.evaluate(() => document.activeElement.dataset.tvchoice)) === "rm:g2", "liste mise à jour, focus sur le suivant : " + JSON.stringify(p.choices));
  await page.keyboard.press("Enter");
  await until(async () => !(await partyOf(page)).people.some((x) => x.id === "g2"), 3000, "Karim retiré");
  p = await people();
  check(p.choices.join(",") === "addguest" && p.staticRow === 1 && (await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvchoice)) === "addguest", "après le dernier retrait, focus sur « Ajouter un invité » : " + JSON.stringify(p.choices));
  await page.keyboard.press("Enter");
  await page.waitForSelector("#saisie:not([hidden])");
  if (await page.locator("#dict-view").isVisible()) await page.click("#dict-kb");
  await page.waitForSelector("#kb-view:not([hidden])");
  check((await page.locator("#kb-title").textContent()) === "Nom de l'invité" && (await page.locator("#kb-hico").getAttribute("href")) === "#i-user-circle" && (await page.locator("#kb-text").getAttribute("data-ph")) === "Prénom de l'invité", "titre et aide « Nom de l'invité » attendus");
  await page.click('#kb-rows [data-kbact="shift"]');
  await page.click('#kb-rows [data-kb="T"]');
  await page.click('#kb-rows [data-kb="o"]');
  await page.click('#kb-rows [data-kb="m"]');
  await page.click('#kb-use');
  await until(() => page.locator("#saisie").isHidden(), 3000, "saisie fermée");
  await until(async () => (await partyOf(page)).people.some((x) => x.kind === "guest" && x.name === "Tom"), 3000, "invité Tom ajouté");
  p = await people();
  check(p.rows.some((r) => /Tom/.test(r)) && p.choices.includes("addguest") && p.staticRow === 1 && p.sheet, "Tom dans la colonne, sans #sheet : " + JSON.stringify(p.rows));
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvchoice)) === "addguest", "focus sur Ajouter un invité après l'ajout");
  check((await page.evaluate(() => { const b = document.querySelector('#tvset [data-tvchoice="addguest"]'); const r = b.getBoundingClientRect(), foot = document.querySelector("#tvset .tvs-foot").getBoundingClientRect(); return r.bottom <= foot.top + 1 && r.top >= 0; })), "Ajouter un invité visible au-dessus du pied");
  // Retour : revient à la page unique avec le focus sur l'avatar d'origine
  await page.keyboard.press("Escape");
  await until(() => page.locator("#tvset .tvset-people-wrap").count().then((n) => n === 0), 2000, "retour à la page des réglages");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "who:me" && (await page.locator("#tvset .tvset-h3").count()) === 6, "Retour revient à la page avec le focus sur « Qui chante ? » : " + await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct));
  // OK sur « Ajouter » ouvre le même panneau, focus sur « Ajouter un invité » ; Retour rend le focus à « Ajouter »
  for (let i = 0; i < 6; i++) {
    if ((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "add") break;
    await page.keyboard.press("ArrowRight");
  }
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "add", "flèche droite : bouton Ajouter");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvset .tvset-people-wrap");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvchoice)) === "addguest", "OK sur Ajouter : panneau participants, focus sur Ajouter un invité");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#tvset .tvset-people-wrap").count().then((n) => n === 0), 2000, "retour à la page depuis le panneau");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvsetAct)) === "add", "Retour depuis le panneau : focus sur Ajouter");
  await ctx.close();
});

test("Télé : Playlists — cocher/décocher, bouton Choisir, retour aux Réglages", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await ctx.route("https://api.deezer.com/**", async (route) => {
    const u = new URL(route.request().url()), cb = u.searchParams.get("callback");
    let d = { data: [], total: 0 };
    if (u.pathname === "/playlist/7280809544/tracks") d = { data: [{ readable: true, title_short: "Halo", artist: { name: "Beyoncé" } }, { readable: true, title_short: "Take on Me", artist: { name: "a-ha" } }], total: 2 };
    else if (u.pathname === "/search/playlist") d = { data: [{ id: 555, title: "Disney Hits", nb_tracks: 40, user: { name: "Deezer Editor" }, picture_medium: "" }] };
    else if (u.pathname.indexOf("/playlist/") === 0) { const id = u.pathname.split("/")[2]; d = { id, title: "Playlist " + id, nb_tracks: 50, picture_medium: "" }; }
    if (u.pathname === "/playlist/700895155/tracks") await new Promise((r) => setTimeout(r, 900));
    route.fulfill({ contentType: "text/javascript", body: cb + "(" + JSON.stringify(d) + ")" });
  });
  await page.click("#set-open");
  await page.waitForSelector("#tvset:not([hidden])");
  check((await page.locator('#tvset [data-tvset-act="cats"]').getAttribute("aria-pressed")) === "true" && (await page.locator('#tvset [data-tvset-act="pl"]').getAttribute("aria-pressed")) === "false", "Chansons : Mes chansons sélectionné au départ");
  await page.click('#tvset [data-tvset-act="pl"]');
  await page.waitForSelector("#tvpl:not([hidden])");
  const info = () => page.evaluate(() => ({ title: document.querySelector("#tvpl .tvset-title").innerText, sheet: document.querySelector("#sheet").hidden, keys: [...document.querySelectorAll("#tvpl [data-tvplkey]")].map((b) => b.dataset.tvplkey), on: [...document.querySelectorAll("#tvpl .tvpl-row.on")].map((b) => b.dataset.tvplkey), foot: document.querySelector("#tvpl [data-tvplclose]").innerText, disabled: document.querySelector("#tvpl [data-tvplclose]").disabled, focus: document.activeElement && document.activeElement.dataset.tvplkey, preview: document.querySelector("#tvpl .tvs-right").innerText, credit: /fournies par Deezer/.test(document.querySelector("#tvpl .tvs-right").innerText) }));
  let i = await info();
  check(i.title === "Playlists" && i.sheet && i.credit && i.keys[0] === "search" && i.keys.length === 18 && i.on.length === 0 && i.disabled && /Choisis une playlist/.test(i.foot), "écran Playlists télé attendu (recherche + 17 playlists, bouton désactivé) : " + JSON.stringify({ title: i.title, n: i.keys.length, foot: i.foot, disabled: i.disabled, credit: i.credit }));
  check(i.focus === "pl:7280809544" && /Karaoke Hits/.test(i.preview) && /OK pour l'ajouter à ta sélection/.test(i.preview), "aperçu de la playlist focus à droite : " + JSON.stringify([i.focus, i.preview]));
  await until(async () => (await page.evaluate(() => document.querySelector('#tvpl [data-tvplkey="pl:1601999415"] .tvpl-n').textContent)) === "80", 5000, "compteur de titres chargé");
  await page.keyboard.press("Enter");
  await until(async () => !(await page.evaluate(() => document.querySelector("#tvpl [data-tvplclose]").disabled)), 3000, "bouton Choisir actif");
  i = await info();
  check(i.on.join(",") === "pl:7280809544" && /Choisir 1 playlist/.test(i.foot) && /OK pour la retirer de ta sélection/.test(i.preview) && i.focus === "pl:7280809544", "playlist cochée, bouton Choisir 1 playlist et aperçu retirer : " + JSON.stringify({ on: i.on, foot: i.foot, focus: i.focus }));
  check((await partyOf(page)).source === "pl" && (await partyOf(page)).pls.includes("7280809544"), "source Playlists et sélection enregistrées");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  i = await info();
  check(i.on.length === 2 && /Choisir 2 playlists/.test(i.foot) && i.focus === "pl:1601999415", "2 playlists cochées : " + JSON.stringify({ on: i.on, foot: i.foot, focus: i.focus }));
  await page.keyboard.press("Enter");
  i = await info();
  check(i.on.join(",") === "pl:7280809544" && /Choisir 1 playlist/.test(i.foot) && /OK pour l'ajouter à ta sélection/.test(i.preview), "playlist décochée après un 2e OK : " + JSON.stringify({ on: i.on, foot: i.foot, preview: i.preview }));
  check(i.sheet, "aucune fenêtre #sheet sur la télé dans Playlists");
  // recherche d'une playlist : résultats sous « Playlists trouvées », cocher
  await page.click('#tvpl [data-tvplkey="search"]');
  await page.waitForSelector("#saisie:not([hidden])");
  if (await page.locator("#dict-view").isVisible()) await page.click("#dict-kb");
  await page.waitForSelector("#kb-view:not([hidden])");
  check((await page.locator("#kb-title").textContent()) === "Chercher une playlist" && (await page.locator("#kb-hico").getAttribute("href")) === "#i-magnifying-glass" && (await page.locator("#kb-text").getAttribute("data-ph")) === "Nom de la playlist", "titre et aide « Chercher une playlist » attendus");
  await page.click('#kb-rows [data-kb="d"]');
  await page.click('#kb-rows [data-kb="i"]');
  await page.click('#kb-rows [data-kb="s"]');
  await page.click('#kb-use');
  await until(() => page.locator("#saisie").isHidden(), 3000, "saisie de recherche fermée");
  await until(async () => /Playlists trouvées/.test(await page.locator("#tvpl .tvs-left").innerText()) && (await page.locator('#tvpl [data-tvplkey="f:0"]').count()) === 1, 4000, "résultat Disney Hits sous « Playlists trouvées »");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvplkey)) === "search", "après la saisie du champ de recherche, focus sur « Chercher une playlist »");
  await page.click('#tvpl [data-tvplkey="f:0"]');
  await until(async () => (await partyOf(page)).pls.includes("555"), 3000, "playlist trouvée ajoutée");
  i = await info();
  check(/Choisir 2 playlists/.test(i.foot) && /Disney Hits/.test(i.preview) && /OK pour la retirer de ta sélection/.test(i.preview), "playlist trouvée cochée, aperçu et bouton à jour : " + JSON.stringify({ foot: i.foot, preview: i.preview }));
  // saisie ouverte : un redessin asynchrone de #tvpl ne doit pas voler le focus hors de #saisie
  await page.click('#tvpl [data-tvplkey="pl:700895155"]');
  await page.click('#tvpl [data-tvplkey="search"]');
  await page.waitForSelector("#saisie:not([hidden])");
  await page.waitForTimeout(1200);
  const keepFocus = await page.evaluate(() => ({ inSaisie: !!document.querySelector("#saisie").contains(document.activeElement), hidden: document.querySelector("#saisie").hidden, pls: (JSON.parse(localStorage.getItem("karaoke-party") || "{}").pls || []) }));
  check(keepFocus.inSaisie && !keepFocus.hidden && keepFocus.pls.includes("700895155"), "le redessin de #tvpl garde le focus dans #saisie : " + JSON.stringify(keepFocus));
  await page.keyboard.press("Escape");
  await until(() => page.locator("#saisie").isHidden(), 2000, "saisie de recherche refermée");
  await page.click("#tvpl [data-tvplclose]");
  await until(() => page.locator("#tvpl").isHidden(), 2000, "écran Playlists fermé");
  const back = await page.evaluate(() => ({ tvset: !document.querySelector("#tvset").hidden, focus: document.activeElement && document.activeElement.dataset.tvsetAct, press: document.querySelector('#tvset [data-tvset-act="pl"]').getAttribute("aria-pressed"), sheet: document.querySelector("#sheet").hidden }));
  check(back.tvset && back.focus === "pl" && back.press === "true" && back.sheet, "retour aux Réglages, focus sur le bouton Playlists (choisi), sans #sheet : " + JSON.stringify(back));
  await ctx.close();
});

test("Télé : classement à 4, 6 et 8 participants, puis 7 premiers + « + N autres » au-delà", async ({ base }) => {
  for (const n of [4, 6, 8]) {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
    const people = [{ id: "me", kind: "me", name: "Toi" }];
    for (let k = 1; k < n; k++) people.push({ id: "g" + k, kind: "guest", name: "Invité " + k, avatar: "chat", fond: "turquoise" });
    const scores = {}, jokers = {};
    people.forEach((p, k) => { scores[p.id] = (n - k) * 10; jokers[p.id] = ["autre"]; });
    await page.evaluate(([people, scores, jokers]) => localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores, jokers, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0, tours: 3, tour: 1, lastSaid: false } })), [people, scores, jokers]);
    await page.reload();
    await page.waitForSelector("#screen");
    await until(() => page.locator("#rank-wrap").isVisible(), 4000, "classement affiché (" + n + " participants)");
    const r = await page.evaluate(() => {
      const wrap = document.querySelector("#rank-wrap"), rows = [...document.querySelectorAll("#rank-wrap .rk-row")], last = rows[rows.length - 1];
      const wr = wrap.getBoundingClientRect(), lr = last.getBoundingClientRect(), foot = document.querySelector("#set-open").getBoundingClientRect(), hd = document.querySelector("header.top").getBoundingClientRect(), disc = document.querySelector(".disco-home").getBoundingClientRect();
      const av = rows[0].querySelector(".rk-av .av").getBoundingClientRect(), title = wrap.querySelector(".rank-title").getBoundingClientRect(), pill = wrap.querySelector(".tour-pill").getBoundingClientRect();
      return {
        rows: rows.length, titleText: wrap.querySelector(".rank-title").innerText, first: !!wrap.querySelector(".rk-row.first"), crown: !!wrap.querySelector(".rk-crown"),
        compact: wrap.classList.contains("compact"), rankCompact: !!wrap.querySelector(".rank.compact"), avW: av.width, avH: av.height,
        midDir: getComputedStyle(rows[0].querySelector(".rk-mid")).display, rowHeights: rows.map((e) => Math.round(e.getBoundingClientRect().height)),
        wrapTop: wr.top, wrapBottom: wr.bottom, wrapLeft: wr.left, wrapRight: wr.right, scrollH: wrap.scrollHeight, clientH: wrap.clientHeight, lastBottom: lr.bottom,
        footTop: foot.top, headerBottom: hd.bottom, discRight: disc.right, ih: innerHeight, iw: innerWidth, docH: document.documentElement.scrollHeight,
        setCx: (foot.left + foot.right) / 2, setBottom: foot.bottom, titleWrap: getComputedStyle(wrap.querySelector(".rank-title")).flexWrap, titleOverflow: wrap.querySelector(".rank-title").scrollWidth <= wrap.querySelector(".rank-title").clientWidth + 1,
        pillInLine: pill.top >= title.top - 1 && pill.bottom <= title.bottom + 1, pillTxt: wrap.querySelector(".tour-pill").innerText.replace(/\s+/g, " ").trim()
      };
    });
    check(r.rows === n && /Classement/.test(r.titleText) && r.pillTxt === "Tour 1 sur 3", "classement à " + n + " participants avec titre et tour : " + JSON.stringify(r));
    check(r.titleWrap === "nowrap" && r.pillInLine && r.titleOverflow, "« Tour 1 sur 3 » sur la ligne du titre (" + n + ") : " + JSON.stringify([r.titleWrap, r.pillInLine, r.titleOverflow]));
    check(r.first && r.crown, "avec des points : 1re ligne .first et couronne (" + n + " participants) : " + JSON.stringify([r.first, r.crown]));
    check(r.compact === (n > 4) && r.rankCompact === (n > 4), "lignes compactes seulement au-delà de 4 participants (" + n + ") : " + JSON.stringify([r.compact, r.rankCompact]));
    if (n > 4) check(Math.abs(r.avW - 32) <= 0.5 && Math.abs(r.avH - 32) <= 0.5 && r.midDir === "grid" && r.rowHeights.every((h) => h <= 34), "avatar 32 px et ligne compacte sur une ligne (" + n + ") : " + JSON.stringify([r.avW, r.avH, r.midDir, r.rowHeights]));
    check(r.scrollH <= r.clientH + 1 && r.lastBottom <= r.wrapBottom + 1, "les " + n + " lignes tiennent sans défiler ni être coupées : " + JSON.stringify([r.scrollH, r.clientH, r.lastBottom, r.wrapBottom]));
    check(r.wrapTop >= r.headerBottom + 3 && r.wrapBottom <= r.footTop - 8 && r.wrapLeft >= 0 && r.wrapRight <= r.iw + 0.5 && r.docH <= r.ih + 1, "cadre du classement entier, sous l'en-tête et au-dessus du bouton (" + n + ") : " + JSON.stringify([r.wrapTop, r.headerBottom, r.wrapBottom, r.footTop]));
    check(r.wrapLeft > r.discRight && r.setCx < r.wrapLeft && r.setBottom <= 540 - 28 + 1, "disque et « Réglages du tirage » à gauche du classement (" + n + ") : " + JSON.stringify([r.discRight, r.wrapLeft, r.setCx]));
    await ctx.close();
  }
  // au-delà de 8 : les 7 premiers puis une ligne « + N autres »
  for (const n of [9, 10]) {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
    const people = [{ id: "me", kind: "me", name: "Toi" }];
    for (let k = 1; k < n; k++) people.push({ id: "g" + k, kind: "guest", name: "Invité " + k, avatar: "chat", fond: "turquoise" });
    const scores = {}, jokers = {};
    people.forEach((p, k) => { scores[p.id] = (n - k) * 10; jokers[p.id] = ["autre"]; });
    await page.evaluate(([people, scores, jokers]) => localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores, jokers, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0, tours: 3, tour: 1, lastSaid: false } })), [people, scores, jokers]);
    await page.reload();
    await page.waitForSelector("#screen");
    await until(() => page.locator("#rank-wrap").isVisible(), 4000, "classement affiché (" + n + " participants)");
    const m = await page.evaluate(() => {
      const wrap = document.querySelector("#rank-wrap"), rows = [...document.querySelectorAll("#rank-wrap .rk-row")], more = wrap.querySelector(".rk-more"), foot = document.querySelector("#set-open").getBoundingClientRect();
      const wr = wrap.getBoundingClientRect(), mr = more.getBoundingClientRect(), lr = rows[rows.length - 1].getBoundingClientRect();
      return { rows: rows.length, more: more ? more.innerText.trim() : "", compact: wrap.classList.contains("compact"), scrollH: wrap.scrollHeight, clientH: wrap.clientHeight, wrapTop: wr.top, wrapBottom: wr.bottom, lastBottom: lr.bottom, moreBottom: mr.bottom, footTop: foot.top, ih: innerHeight, docH: document.documentElement.scrollHeight };
    });
    check(m.rows === 7 && m.more === "+ " + (n - 7) + " autres" && m.compact, "au-delà de 8 : 7 premiers et « + N autres » (" + n + ") : " + JSON.stringify(m));
    check(m.scrollH <= m.clientH + 1 && m.lastBottom <= m.wrapBottom + 1 && m.moreBottom <= m.wrapBottom + 1 && m.wrapBottom <= m.footTop - 8 && m.docH <= m.ih + 1, "classement avec « + N autres » entier et sans défilement (" + n + ") : " + JSON.stringify(m));
    await ctx.close();
  }
  // dès 0 point sur la télé : classement visible pour 2 à 6 participants, accueil toujours dans l'écran
  for (const n of [2, 3, 4, 6]) {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
    const people = [{ id: "me", kind: "me", name: "Toi" }];
    for (let k = 1; k < n; k++) people.push({ id: "g" + k, kind: "guest", name: "Invité " + k, avatar: "chat", fond: "turquoise" });
    const scores = {}, jokers = {};
    people.forEach((p) => { scores[p.id] = 0; jokers[p.id] = ["autre"]; });
    await page.evaluate(([people, scores, jokers]) => localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores, jokers, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0, tours: 3, tour: 1, lastSaid: false } })), [people, scores, jokers]);
    await page.reload();
    await page.waitForSelector("#screen");
    await until(() => page.locator("#rank-wrap").isVisible(), 4000, "classement visible à 0 point (" + n + " participants)");
    const z = await page.evaluate(() => {
      const wrap = document.querySelector("#rank-wrap"), rows = [...document.querySelectorAll("#rank-wrap .rk-row")];
      const pts = rows.map((r) => r.querySelector(".rk-pts").innerText);
      const wr = wrap.getBoundingClientRect(), foot = document.querySelector("#set-open").getBoundingClientRect(), spot = document.querySelector("#spot").getBoundingClientRect();
      return { rows: rows.length, pts, first: !!wrap.querySelector(".rk-row.first"), crown: !!wrap.querySelector(".rk-crown"), wrapTop: wr.top, wrapBottom: wr.bottom, wrapLeft: wr.left, wrapRight: wr.right, ih: innerHeight, iw: innerWidth, sh: document.documentElement.scrollHeight, setBottom: foot.bottom, setCx: (foot.left + foot.right) / 2, spotBottom: spot.bottom, spotTop: spot.top };
    });
    check(z.rows === n && z.pts.every((p) => p === "0"), "classement à 0 point affiché en télé pour " + n + " participants : " + JSON.stringify(z));
    check(!z.first && !z.crown, "à 0 point : ni style .first ni couronne (" + n + " participants) : " + JSON.stringify([z.first, z.crown]));
    check(z.sh <= z.ih + 1 && z.wrapTop >= 0 && z.wrapBottom <= z.ih + 0.5 && z.wrapLeft >= 0 && z.wrapRight <= z.iw + 0.5 && z.setBottom <= 540 - 28 + 1 && z.spotBottom <= z.setBottom + 1, "accueil télé avec classement à 0 point tient à l'écran (" + n + " participants) : " + JSON.stringify(z));
    check(z.setCx < z.wrapLeft, "bouton « Réglages du tirage » centré à gauche du classement (0 point, " + n + ") : " + JSON.stringify([z.setCx, z.wrapLeft]));
    await ctx.close();
  }
});

test("Télé : Réglages du tirage avec 6 et 8 participants tiennent sans défiler", async ({ base }) => {
  for (const n of [6, 8]) {
    const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
    const people = [{ id: "me", kind: "me", name: "Toi" }];
    for (let k = 1; k < n; k++) people.push({ id: "g" + k, kind: "guest", name: "Invité " + k, avatar: "chat", fond: "turquoise" });
    const scores = {}, jokers = {};
    people.forEach((p) => { scores[p.id] = 0; jokers[p.id] = ["autre"]; });
    await page.evaluate(([people, scores, jokers]) => localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores, jokers, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0, tours: 3, tour: 1, lastSaid: false } })), [people, scores, jokers]);
    await page.reload();
    await page.waitForSelector("#screen");
    await page.click("#set-open");
    await page.waitForSelector("#tvset:not([hidden])");
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => {
      const body = document.querySelector("#tvset .tvset-body"), foot = document.querySelector("#tvset .tvs-foot").getBoundingClientRect();
      const who = [...document.querySelectorAll("#tvset .tvset-who")], face = who[0].querySelector(".tvset-who-face").getBoundingClientRect(), whoRow = document.querySelector("#tvset .tvset-who-row");
      const secs = [...document.querySelectorAll("#tvset .tvset-col > .tvset-sec")].map((e) => e.getBoundingClientRect());
      return { many: body.classList.contains("tvset-many"), sh: body.scrollHeight, ch: body.clientHeight, docSh: document.documentElement.scrollHeight, ih: innerHeight, whoN: who.length, whoW: who[0].getBoundingClientRect().width, faceW: face.width, faceH: face.height, gap: getComputedStyle(whoRow).columnGap, rowGap: getComputedStyle(whoRow).rowGap, maxBottom: Math.max(...secs.map((r) => r.bottom)), footTop: foot.top };
    });
    check(m.many, "réglages compacts attendus avec " + n + " participants");
    check(m.sh <= m.ch + 1 && m.docSh <= m.ih + 1, "réglages avec " + n + " participants sans défilement à 960×540 : " + JSON.stringify(m));
    check(m.whoN === n + 1 && Math.abs(m.faceW - 48) <= 0.5 && Math.abs(m.faceH - 48) <= 0.5 && m.whoW <= 56.5, "avatars 48 px et écart réduit avec " + n + " participants : " + JSON.stringify([m.whoN, m.whoW, m.faceW, m.faceH, m.gap, m.rowGap]));
    check(m.gap === "8px" && m.rowGap === "8px" && m.maxBottom <= m.footTop + 1, "contenu des réglages au-dessus du pied (" + n + " participants) : " + JSON.stringify([m.maxBottom, m.footTop]));
    await ctx.close();
  }
});

test("Télé : Réglages du tirage tiennent à 960×540, 1893×844 et 1920×1080 (seul, soirée, avec et sans bandeau)", async ({ base }) => {
  for (const [w, h] of [[960, 540], [1893, 844], [1920, 1080]]) {
    for (const preview of [false, true]) {
      for (const soir of [false, true]) {
        const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: w, height: h } });
        if (soir) await page.evaluate(() => localStorage.setItem("karaoke-party", JSON.stringify({ people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }, { id: "g2", kind: "guest", name: "Karim", avatar: "lion", fond: "orange" }], round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores: { me: 10, g1: 20, g2: 30 }, jokers: { me: ["autre"], g1: ["autre"], g2: ["autre"] }, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 1, tours: 3, tour: 1, lastSaid: false } })));
        await page.reload();
        await page.waitForSelector("#screen");
        if (preview) await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; });
        await page.waitForTimeout(200);
        await page.click("#set-open");
        await page.waitForSelector("#tvset:not([hidden])");
        await page.waitForTimeout(150);
        const m = await page.evaluate(() => {
          const tk = getComputedStyle(document.documentElement), sc = parseFloat(tk.getPropertyValue("--tv-scale")) || 1;
          const body = document.querySelector("#tvset .tvset-body"), foot = document.querySelector("#tvset .tvs-foot").getBoundingClientRect(), br = body.getBoundingClientRect();
          const secs = [...document.querySelectorAll("#tvset .tvset-col > .tvset-sec")].map((e) => e.getBoundingClientRect());
          const ctrls = [...document.querySelectorAll("#tvset .tvset-tile, #tvset .tvset-pill, #tvset .tvset-filter, #tvset .tvset-who")].map((e) => e.getBoundingClientRect());
          const maxBottom = Math.max(...secs.map((r) => r.bottom), ...ctrls.map((r) => r.bottom));
          const tours = [...document.querySelectorAll('#tvset [data-tvset-act^="tours:"]')].map((e) => e.getBoundingClientRect());
          const main = document.querySelector("#tvset .tvs-foot .btn.main").getBoundingClientRect();
          return { sc, sh: body.scrollHeight, ch: body.clientHeight, overflow: getComputedStyle(body).overflowY, docSh: document.documentElement.scrollHeight / sc, ih: innerHeight / sc, bodyTop: br.top / sc, bodyBottom: br.bottom / sc, footTop: foot.top / sc, maxBottom: maxBottom / sc, toursBottom: tours.length ? Math.max(...tours.map((r) => r.bottom)) / sc : 0, secs: secs.length, mainBottom: main.bottom / sc, mainTop: main.top / sc, ro: body.scrollHeight <= body.clientHeight + 1 };
        });
        const lbl = w + "×" + h + (preview ? " bandeau" : "") + (soir ? " soirée" : " seul");
        check(m.ro && m.docSh <= m.ih + 1, "Réglages du tirage sans défilement (" + lbl + ") : " + JSON.stringify(m));
        check(m.secs === (soir ? 6 : 4) && m.maxBottom + 18 <= m.footTop && m.toursBottom <= m.footTop - 18, "sections, pilules et reliefs des boutons au-dessus du pied (" + lbl + ") : " + JSON.stringify(m));
        check(Math.abs(m.footTop - 456) <= 1 && m.mainBottom <= m.ih - 28 + 1 && m.mainBottom >= m.ih - 28 - 1, "pied et bouton « C'est réglé » à 28 px du bas (" + lbl + ") : " + JSON.stringify([m.footTop, m.mainBottom, m.ih]));
        await ctx.close();
      }
    }
  }
});

test("Mode télé : accueil — roulette agrandie et remontée à 960, 1893×844 et 1920 (avec/sans classement et bandeau)", async ({ base }) => {
  for (const [w, h] of [[960, 540], [1893, 844], [1920, 1080]]) {
    for (const preview of [false, true]) {
      for (const n of [1, 2, 8]) {
        const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: w, height: h } });
        if (n > 1) {
          const people = [{ id: "me", kind: "me", name: "Toi" }];
          for (let k = 1; k < n; k++) people.push({ id: "g" + k, kind: "guest", name: "Invité " + k, avatar: "chat", fond: "turquoise" });
          const scores = {}, jokers = {};
          people.forEach((p, k) => { scores[p.id] = (n - k) * 10; jokers[p.id] = ["autre"]; });
          await page.evaluate(([people, scores, jokers]) => localStorage.setItem("karaoke-party", JSON.stringify({ people, round: [], done: [], cur: null, seen: [], source: "cats", pls: [], game: { mode: "show", scores, jokers, defis: [], last: "", seenDefis: { scene: [], delire: [] }, nb: 0, tours: 3, tour: 1, lastSaid: false } })), [people, scores, jokers]);
          await page.reload();
          await page.waitForSelector("#screen");
          await page.waitForSelector("#rank-wrap:not([hidden])");
        }
        if (preview) await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; });
        await page.waitForTimeout(250);
        const m = await page.evaluate(() => {
          const tk = getComputedStyle(document.documentElement), sc = parseFloat(tk.getPropertyValue("--tv-scale")) || 1;
          const L = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return { l: r.left / sc, t: r.top / sc, r: r.right / sc, b: r.bottom / sc, w: r.width / sc, h: r.height / sc, cx: (r.left + r.right) / 2 / sc }; };
          const disc = L(".disco-home"), set = L("#set-open"), head = L("header.top"), rank = L("#rank-wrap"), tour = L("#tour-home"), spot = L("#spot");
          const wrap = document.querySelector("#rank-wrap");
          return { sc, disc, set, head, rank, tour, spot, sh: document.documentElement.scrollHeight, ih: innerHeight, ihL: innerHeight / sc, overflowX: document.documentElement.scrollWidth > innerWidth + 1, compact: wrap.classList.contains("compact"), rows: document.querySelectorAll("#rank-wrap .rk-row").length, scroll: !rank || wrap.scrollHeight <= wrap.clientHeight + 1, setFont: parseFloat(getComputedStyle(document.querySelector("#set-open .sl")).fontSize) };
        });
        const lbl = w + "×" + h + (preview ? " bandeau" : "") + " n=" + n;
        check(m.disc.w >= 320 * 1.149 && m.disc.w <= 320 * 1.201, "roulette agrandie d'environ 15 à 20 % (" + lbl + ") : " + m.disc.w);
        check(m.disc.t >= m.head.b && m.disc.t - m.head.b <= (preview ? 4.5 : 12.5), "roulette remontée sous l'en-tête sans le chevaucher (" + lbl + ") : " + JSON.stringify([m.disc.t, m.head.b]));
        check(m.disc.b <= m.set.t - 7 && m.set.b <= m.ihL - 28 + 1 && Math.abs(m.set.h - 40) <= 0.5 && Math.abs(m.setFont - 14) <= 0.5, "roulette au-dessus du bouton Réglages à 40 px, 14 px (" + lbl + ") : " + JSON.stringify([m.disc.b, m.set.t, m.set, m.setFont]));
        check(m.sh <= m.ih + 1 && !m.overflowX, "accueil télé sans défilement (" + lbl + ") : " + JSON.stringify([m.sh, m.ih, m.overflowX]));
        if (n === 1) check(!m.rank && Math.abs(m.set.cx - m.disc.cx) <= 2 && (!m.tour || m.tour.b <= m.disc.t), "seul : bouton centré sous la roulette, sans pastille de tour qui chevauche (" + lbl + ") : " + JSON.stringify([m.set.cx, m.disc.cx, m.tour]));
        else check(m.rank && m.rank.l >= m.disc.r && m.rank.t >= m.head.b + 4 && m.rank.b <= m.set.t - 8 && m.scroll && m.rows === n && m.compact === (n > 4), "avec classement (" + n + ") : roulette et classement sans chevauchement (" + lbl + ") : " + JSON.stringify({ rank: m.rank, disc: m.disc, head: m.head, set: m.set, rows: m.rows, compact: m.compact }));
        await ctx.close();
      }
    }
  }
});

test("Télé : Mes chansons — cœur dans la ligne, dans le cadre jaune", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  await tab(page, "catalogue");
  await page.waitForSelector("#tvhead:not([hidden])");
  await page.focus('#list button[data-id="s1"]');
  const r = await page.evaluate(() => {
    const li = document.querySelector("#list > li"), card = li.querySelector(".card"), fav = li.querySelector(".favb"), body = card.querySelector(".body"), pic = card.querySelector(".pic");
    const cr = card.getBoundingClientRect(), fr = fav.getBoundingClientRect(), br = body.getBoundingClientRect(), pr = pic.getBoundingClientRect();
    return { cardL: cr.left, cardR: cr.right, cardT: cr.top, cardB: cr.bottom, favL: fr.left, favR: fr.right, favT: fr.top, favB: fr.bottom, favW: fr.width, bodyR: br.right, picL: pr.left, picW: pr.width, inert: fav.inert, pe: getComputedStyle(fav).pointerEvents, shadow: getComputedStyle(card).boxShadow, focusOk: document.activeElement === card };
  });
  check(r.focusOk, "carte focalisée sur la télé");
  check(r.favW >= 48 && r.favL >= r.cardL + 4 && r.favL < r.picL && r.favR <= r.picL + 1, "cœur à gauche de la pochette, dans la ligne : " + JSON.stringify([r.favL, r.favR, r.picL, r.cardL]));
  check(r.picL - r.cardL >= 24 && r.picW >= 48 && r.bodyR <= r.cardR - 15, "marge intérieure entre le bord de la ligne et la pochette (cadre jaune entier), texte à distance : " + JSON.stringify([r.picL - r.cardL, r.bodyR, r.cardR]));
  check(r.favT >= r.cardT && r.favB <= r.cardB && r.favL >= r.cardL && r.favR <= r.cardR, "cœur à l'intérieur du cadre de la ligne : " + JSON.stringify([r.favT, r.favB, r.cardT, r.cardB]));
  check(r.inert && r.pe === "none", "cœur non focusable (inert) sur la télé");
  check(/rgb/.test(r.shadow) && r.shadow !== "none", "cadre jaune de focus présent autour de la ligne : " + r.shadow);
  await ctx.close();
});

test("Compte : Télé, Amis et chansons d'un ami (focus, OK sur Ajouter, Retour)", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, "tv-a@exemple.fr", PASS, true);
  await waitOn(A.page, 15000, "compte A créé");
  await welcome(A.page, "Julie_TV", "chouette");
  const seedC = { s1: SEED.s1, s9: { title: "Halo", artist: "Beyoncé", year: 2008, style: "Pop", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-07" } };
  const C = await newPhone(base, seedC);
  await signUp(C.page, "tv-c@exemple.fr", PASS, true);
  await waitOn(C.page, 15000, "compte C créé");
  await welcome(C.page, "Marco_TV", "chat");
  const uidC = await uidOf(C.page);
  await C.page.click('#prof-side [data-psec="amis"]');
  await C.page.fill("#am-q", "julie");
  await until(async () => (await C.page.locator("#am-res li").count()) === 1, 8000, "recherche");
  await C.page.click("#am-res [data-amadd]");
  await until(async () => (await C.page.locator("#am-body [data-amcancel]").count()) === 1, 8000, "demande de C");
  await until(() => A.page.locator("#t-profil.dot").count(), 10000, "pastille A");
  await A.page.click('#prof-side [data-psec="amis"]');
  await A.page.click("#am-body [data-amacc]");
  await until(async () => /maintenant ami/.test(await A.page.locator("#am-msg").innerText()), 8000, "amitié acceptée");
  // télé : connexion de A, puis Amis et chansons de Marco_TV
  const { ctx, page } = await newPhone(base + "?tv=1", null, null, { viewport: { width: 960, height: 540 } });
  const fitTv = () => page.evaluate(() => {
    const p = document.querySelector("#tvprof"), l = p.querySelector(".tvs-left"), r = p.querySelector(".tvs-right"), f = p.querySelector(".tvs-foot"), lo = p.querySelector("[data-tvplogout]");
    const pr = p.getBoundingClientRect(), fr = f ? f.getBoundingClientRect() : null, lr = lo ? lo.getBoundingClientRect() : null;
    return { cls: p.className, page: p.classList.contains("tvprof-page"), headOn: !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert, sh: p.scrollHeight, ch: p.clientHeight, lsh: l ? l.scrollHeight : 0, lch: l ? l.clientHeight : 0, rsh: r ? r.scrollHeight : 0, rch: r ? r.clientHeight : 0, footOut: !!(fr && fr.bottom > pr.bottom + 1), logout: !!lo, logoutOut: !!(lr && (lr.bottom > pr.bottom + 1 || lr.top < pr.top - 1)), docSh: document.documentElement.scrollHeight, ih: innerHeight };
  });
  await tab(page, "reglages");
  await page.waitForSelector("#tvprof:not([hidden])");
  await page.keyboard.press("Enter");
  await page.waitForSelector('#tvprof [data-tvproflogin="email"]');
  await page.evaluate(([e, p]) => { document.querySelector("#acc-email").value = e; document.querySelector("#acc-pass").value = p; document.querySelector("#acc-submit").click(); }, ["tv-a@exemple.fr", PASS]);
  await until(() => page.evaluate(() => document.querySelector("#t-profil").classList.contains("has-av")), 15000, "compte A connecté sur la télé");
  await until(async () => Object.values(await songsOf(page)).length === 6, 15000, "catalogue de A reçu sur la télé");
  await until(async () => Object.keys((await onlineSongs(uidC)) || {}).length === 2, 15000, "catalogue de C en ligne");
  await until(async () => /Mon profil/.test(await page.locator('#tvprof [data-tvprofrow="profil"]').innerText()), 8000, "profil principal sur la télé");
  await until(() => page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "profil"), 4000, "focus sur Mon profil");
  const profilRow = await page.locator('#tvprof [data-tvprofrow="profil"]').innerText();
  const cardProfil = await page.locator("#tvprof .tvs-right").innerText();
  check(/Julie_TV/.test(profilRow) && /JULIE_TV/i.test(cardProfil) && /Appuie sur OK pour modifier ton profil/.test(cardProfil) && /Chansons/.test(cardProfil) && /Chantées/.test(cardProfil) && /Favorites/.test(cardProfil) && /Chanson la plus chantée/.test(cardProfil), "carte Mon profil (pseudo, conseil, chiffres, chanson la plus chantée) attendue : " + JSON.stringify([profilRow, cardProfil]));
  const statVals = await page.evaluate(() => [...document.querySelectorAll("#tvprof .tvp-stat b")].map((b) => b.textContent));
  check(statVals.length === 3 && statVals[0] === "6" && statVals[1] === "1" && statVals[2] === "1", "chiffres du Profil télé attendus (6 / 1 / 1) : " + JSON.stringify(statVals));
  const fitMain = await fitTv();
  check(fitMain.page && fitMain.headOn && fitMain.sh <= fitMain.ch + 1 && fitMain.lsh <= fitMain.lch + 1 && fitMain.rsh <= fitMain.rch + 1 && !fitMain.footOut && fitMain.logout && !fitMain.logoutOut && fitMain.docSh <= fitMain.ih + 1, "Profil télé connecté tient sans défilement à 960×540, « Se déconnecter » visible, bandeau actif : " + JSON.stringify(fitMain));
  const profilGeom = () => page.evaluate(() => {
    const rc = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, cy: (r.top + r.bottom) / 2 }; };
    const av = rc("#tvprof .tvp-av"), st = rc("#tvprof .tvp-stats"), wi = rc("#tvprof .tvp-wide"), ti = rc("#tvprof .tvprof-title"), hd = rc("header.top");
    return {
      notice: !!document.querySelector('#tvprof [data-tvprofpick="resend"]'),
      song: (document.querySelector("#tvprof .tvp-song") || {}).innerText || "",
      sub: [...document.querySelectorAll("#tvprof .tvp-sub")].map((e) => e.innerText).join(" | "),
      titleCy: ti.cy, headerBottom: hd.b,
      ringBottom: av.b + 4, ringLeft: av.l - 4, statsTop: st.t, statsLeft: st.l, statsBottom: st.b, wideTop: wi.t,
    };
  });
  const checkProfilGeom = (g, where) => {
    check(g.notice && /Ne me quitte pas/.test(g.song) && /Chantée 2 fois/.test(g.sub), "carte Mon profil avec chanson la plus chantée, « Chantée N fois » et lien « Renvoyer l'e-mail de confirmation » (" + where + ") : " + JSON.stringify(g));
    check(Math.abs((g.titleCy - g.headerBottom) - 52) <= 2, "titre Profil centré comme « Mes chansons » (52 px sous le bandeau, " + where + ") : " + JSON.stringify([g.titleCy, g.headerBottom]));
    check(g.statsTop - g.ringBottom >= 7.5 && g.wideTop - g.statsBottom >= 7.5 && Math.abs(g.ringLeft - g.statsLeft) <= 1, "carte Mon profil : 8 px sous l'anneau et entre les cases et « Chanson la plus chantée », anneau aligné sur les cases (" + where + ") : " + JSON.stringify(g));
  };
  const profilExtra = await profilGeom();
  checkProfilGeom(profilExtra, "sans bandeau");
  await page.evaluate(() => { const p = document.querySelector("#preview-bar"); if (p) p.hidden = false; window.dispatchEvent(new Event("resize")); });
  await page.waitForTimeout(140);
  const fitPv = await fitTv();
  check(fitPv.page && fitPv.headOn && fitPv.sh <= fitPv.ch + 1 && fitPv.lsh <= fitPv.lch + 1 && fitPv.rsh <= fitPv.rch + 1 && !fitPv.footOut && fitPv.logout && !fitPv.logoutOut && fitPv.docSh <= fitPv.ih + 1, "Profil télé connecté tient aussi à 960×540 avec le bandeau d'aperçu : " + JSON.stringify(fitPv));
  checkProfilGeom(await profilGeom(), "avec bandeau d'aperçu");
  await page.evaluate(() => { const p = document.querySelector("#preview-bar"); if (p) p.hidden = true; window.dispatchEvent(new Event("resize")); });
  await page.waitForTimeout(120);
  for (const [w, h] of [[1812, 895], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(120);
    const f = await fitTv();
    check(f.page && f.headOn && f.sh <= f.ch + 1 && f.lsh <= f.lch + 1 && f.rsh <= f.rch + 1 && !f.footOut && f.logout && !f.logoutOut && f.docSh <= f.ih + 1, "Profil télé connecté tient aussi sans défilement à " + w + "×" + h + " : " + JSON.stringify(f));
  }
  await page.setViewportSize({ width: 960, height: 540 });
  await page.waitForTimeout(120);
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow)) === "amis", "focus sur Amis après une flèche bas");
  await page.keyboard.press("Enter");
  await until(async () => (await page.locator('#tvprof [data-tvamwho^="fr:"]').count()) === 1, 10000, "Marco_TV dans la liste Amis de la télé");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvamwho)) === "fr:" + uidC, "focus sur la première personne de la liste Amis");
  const fitAmis = await fitTv();
  check(fitAmis.page && fitAmis.headOn && fitAmis.sh <= fitAmis.ch + 1 && fitAmis.lsh <= fitAmis.lch + 1 && fitAmis.rsh <= fitAmis.rch + 1 && fitAmis.docSh <= fitAmis.ih + 1, "écran Amis télé tient sans défilement à 960×540, bandeau actif : " + JSON.stringify(fitAmis));
  await page.keyboard.press("Enter");
  await page.waitForSelector('#tvprof [data-tvampick]');
  const picks = await page.locator('#tvprof [data-tvampick]').allInnerTexts();
  check(picks.join("|").includes("Ses chansons") && picks.join("|").includes("Retirer"), "choix « Ses chansons » / « Retirer » attendus : " + picks.join("|"));
  check(await page.evaluate(() => { const a = document.activeElement; return !!(a && a.dataset && a.dataset.tvampick && a.dataset.tvampick.indexOf("open:") === 0); }), "focus sur « Ses chansons »");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvprof .tvfriend .tvfrow");
  await until(async () => (await page.locator("#tvprof [data-tvfadd]").count()) === 1, 8000, "Halo à ajouter et Dancing Queen déjà là");
  check((await page.locator("#tvprof .tvfrow .pill.soft").count()) === 1 && /Déjà là/.test(await page.locator("#tvprof .tvfrow .pill.soft").innerText()), "pastille « Déjà là » attendue");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvfadd !== undefined), "focus sur « Ajouter » (pas sur « Déjà là »)");
  await page.keyboard.press("Enter");
  await until(async () => Object.values(await songsOf(page)).some((s) => s.title === "Halo"), 8000, "Halo copiée dans les chansons de A");
  await until(async () => (await page.locator("#tvprof .tvfrow .pill.soft").count()) === 2, 5000, "Halo marquée « Déjà là » après l'ajout");
  check(await page.evaluate(() => { const a = document.activeElement; return !!(a && a.hasAttribute && a.hasAttribute("data-tvfriendback")); }), "focus sur « Retour » quand il n'y a plus de « Ajouter »");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvprof [data-tvamwho]");
  const focusBack = await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvamwho);
  check(focusBack === "fr:" + uidC, "Retour revient à Amis avec le focus sur l'ami : " + focusBack);
  // Modifier le profil sur la télé : vrai écran (pas de fenêtre #sheet)
  await page.keyboard.press("Escape");
  await page.waitForSelector("#tvprof [data-tvprofrow]");
  await until(() => page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "amis"), 3000, "focus sur la ligne Amis");
  await page.keyboard.press("ArrowUp");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "profil"), "focus sur Mon profil");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvprof [data-tvpropeditrow]");
  const ed = await page.evaluate(() => ({
    title: document.querySelector("#tvprof .tvprof-title").textContent,
    sheetHidden: document.querySelector("#sheet").hidden,
    rows: [...document.querySelectorAll("#tvprof [data-tvpropeditrow]")].map((b) => b.dataset.tvpropeditrow),
    focus: document.activeElement && document.activeElement.dataset.tvpropeditrow,
    fields: [...document.querySelectorAll("#tvprof input")].map((i) => i.id),
    pseudoRo: document.querySelector("#p-pseudo") && document.querySelector("#p-pseudo").readOnly,
    photos: document.querySelectorAll('#tvprof label[for="p-file"], #tvprof #p-file').length,
    checkRole: !!document.querySelector('#p-check[role="status"][aria-live="polite"]'),
    headerOn: !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert,
    inertBg: document.querySelector("#v-reglages").inert && document.querySelector("#screen").inert,
    avCells: document.querySelectorAll("#tvprof [data-tvpeditav]").length,
  }));
  check(ed.title === "Modifier le profil" && ed.sheetHidden && ed.headerOn && ed.inertBg, "écran Modifier le profil attendu sans fenêtre #sheet, bandeau et onglets actifs : " + JSON.stringify(ed));
  const fitEdit = await fitTv();
  check(fitEdit.page && fitEdit.headOn && fitEdit.sh <= fitEdit.ch + 1 && fitEdit.lsh <= fitEdit.lch + 1 && fitEdit.rsh <= fitEdit.rch + 1 && !fitEdit.footOut && fitEdit.docSh <= fitEdit.ih + 1, "écran Modifier le profil télé tient sans défilement à 960×540, bandeau actif : " + JSON.stringify(fitEdit));
  for (const [w, h] of [[1812, 895], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(120);
    const f = await fitTv();
    check(f.page && f.headOn && f.sh <= f.ch + 1 && f.lsh <= f.lch + 1 && f.rsh <= f.rch + 1 && !f.footOut && f.docSh <= f.ih + 1, "écran Modifier le profil télé tient aussi à " + w + "×" + h + " : " + JSON.stringify(f));
  }
  await page.setViewportSize({ width: 960, height: 540 });
  await page.waitForTimeout(120);
  check(ed.rows.join("|") === "pseudo|avatar|fond" && ed.focus === "pseudo", "3 lignes (Pseudo, Avatar, Couleur du fond) avec focus Pseudo : " + JSON.stringify(ed.rows) + " / " + ed.focus);
  check(ed.fields.join("|") === "p-pseudo" && ed.pseudoRo && ed.photos === 0 && ed.checkRole, "champ pseudo verrouillé, sans import de photo, vérification présente : " + JSON.stringify(ed));
  check(ed.avCells === 0, "la grille d'avatars n'apparaît pas sur la ligne Pseudo");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#saisie:not([hidden])");
  if (await page.locator("#dict-view").isVisible()) await page.click("#dict-kb");
  await page.waitForSelector("#kb-view:not([hidden])");
  check((await page.locator("#kb-title").textContent()) === "Pseudo" && (await page.locator("#kb-hico").getAttribute("href")) === "#i-user-circle" && (await page.locator("#kb-text").getAttribute("data-ph")) === "Ton pseudo", "titre et aide « Pseudo » attendus");
  await page.click('#kb-use');
  await until(() => page.locator("#saisie").isHidden(), 2000, "saisie fermée");
  await until(() => page.evaluate(() => document.activeElement && document.activeElement.dataset.tvpropeditrow === "pseudo"), 2000, "focus revenu sur la ligne Pseudo après validation");
  // Avatar : flèche droite entre dans la grille (15), OK choisit et met à jour l'aperçu
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvpropeditrow)) === "avatar", "focus sur Avatar");
  await page.waitForSelector("#tvprof [data-tvpeditav]");
  const cellCount = await page.locator("#tvprof [data-tvpeditav]").count();
  const selBefore = await page.evaluate(() => { const b = document.querySelector('#tvprof [data-tvpeditav][aria-pressed="true"]'); return b && b.dataset.tvpeditav; });
  check(cellCount === 15 && selBefore === "chouette", "15 avatars avec l'avatar actuel (chouette) sélectionné : " + cellCount + " / " + selBefore);
  await page.keyboard.press("ArrowRight");
  check(await page.evaluate(() => { const a = document.activeElement; return !!(a && a.dataset && a.dataset.tvpeditav !== undefined); }), "flèche droite : focus dans la grille d'avatars");
  await page.keyboard.press("ArrowRight");
  const picked = await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvpeditav);
  await page.keyboard.press("Enter");
  await until(() => page.evaluate((id) => { const b = document.querySelector('#tvprof [data-tvpeditav="' + id + '"]'); const av = document.querySelector("#tvprof .tvp-preview .av"); return !!(b && b.getAttribute("aria-pressed") === "true" && av && av.querySelector("svg")); }, picked), 2000, "avatar choisi et aperçu mis à jour");
  // Retour quitte la grille vers la liste, puis Couleur du fond : grille de 8, OK choisit
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvpropeditrow)) === "avatar", "Retour depuis la grille revient sur la ligne Avatar");
  await page.keyboard.press("ArrowDown");
  check((await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvpropeditrow)) === "fond", "focus sur Couleur du fond");
  await page.waitForSelector("#tvprof [data-tvpeditfond]");
  check((await page.locator("#tvprof [data-tvpeditfond]").count()) === 8, "8 couleurs attendues");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const colPick = await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvpeditfond);
  await page.keyboard.press("Enter");
  await until(() => page.evaluate((id) => { const b = document.querySelector('#tvprof [data-tvpeditfond="' + id + '"]'); return !!(b && b.getAttribute("aria-pressed") === "true"); }, colPick), 2000, "couleur choisie");
  // Enregistrer sur la télé : enregistre le profil (Firestore) et revient sur Mon profil
  await page.click("#tvprof [data-tvpeditsave]");
  await until(async () => /Appuie sur OK pour modifier ton profil/.test(await page.locator("#tvprof .tvs-right").innerText()) && await page.evaluate(() => !!document.querySelector("#tvprof [data-tvprofrow]")), 8000, "retour sur Mon profil après Enregistrer");
  const uidA = await uidOf(page);
  const prof = await rawDoc("profils/" + uidA);
  check(prof && prof.avatar === picked && prof.fond === colPick && prof.pseudo === "Julie_TV", "profil enregistré (avatar/couleur) attendu : " + JSON.stringify([prof && prof.avatar, prof && prof.fond, picked, colPick]));
  check(await page.evaluate(() => document.querySelector("#sheet").hidden && document.activeElement && document.activeElement.dataset.tvprofrow === "profil"), "retour au Profil télé, focus sur Mon profil, sans #sheet");
  // Annuler : rouvre Modifier, change un choix puis Annule -> rien n'est enregistré
  await page.keyboard.press("Enter");
  await page.waitForSelector("#tvprof [data-tvpropeditrow]");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  const picked2 = await page.evaluate(() => document.querySelector('#tvprof [data-tvpeditav][aria-pressed="true"]').dataset.tvpeditav);
  check(picked2 !== picked, "un autre avatar est sélectionné avant Annuler : " + picked2 + " / " + picked);
  await page.click("#tvprof [data-tvpeditcancel]");
  await until(async () => /Appuie sur OK pour modifier ton profil/.test(await page.locator("#tvprof .tvs-right").innerText()) && await page.evaluate(() => !!document.querySelector("#tvprof [data-tvprofrow]")), 4000, "retour sur Mon profil après Annuler");
  const prof2 = await rawDoc("profils/" + uidA);
  check(prof2 && prof2.avatar === picked, "Annuler ne modifie pas le profil enregistré : " + JSON.stringify([prof2 && prof2.avatar, picked]));
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "profil"), "focus sur Mon profil après Annuler");
  // carte Amis (Marco_TV) puis Qui chante ? : ajouter l'ami à la soirée
  await page.keyboard.press("ArrowDown");
  await until(async () => { const t = await page.locator("#tvprof .tvs-right").innerText(); return /Marco_TV/.test(t) && /Appuie sur OK pour voir leurs chansons/.test(t); }, 3000, "carte Amis avec Marco_TV");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#tvprof").isHidden(), 3000, "Profil télé fermé");
  check(await page.evaluate(() => !document.querySelector("header.top").inert && !document.querySelector("#v-reglages").inert), "fond réactivé après fermeture du Profil télé");
  await tab(page, "tirage");
  await page.click("#set-open");
  await page.waitForSelector("#tvset:not([hidden])");
  await page.click('#tvset [data-tvset-act="who:me"]');
  await page.waitForSelector("#tvset .tvset-people-wrap");
  await until(async () => page.evaluate(() => { const a = document.activeElement; return !!(a && a.dataset && a.dataset.tvchoice === "addguest"); }), 2000, "focus sur Ajouter un invité");
  await page.keyboard.press("ArrowDown");
  const frFocus = await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvchoice);
  check(frFocus === "addfriend:" + uidC, "focus sur l'ami à ajouter (Marco_TV) : " + frFocus);
  await page.keyboard.press("Enter");
  await until(async () => ((await partyOf(page)).people || []).some((x) => x.kind === "friend" && x.uid === uidC), 4000, "Marco_TV ajouté à la soirée");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tvchoice === "addguest"), "focus sur Ajouter un invité après l'ajout de l'ami");
  check(await page.evaluate(() => document.querySelector("#sheet").hidden), "aucune fenêtre #sheet ouverte pour Qui chante ?");
  await ctx.close();
  await A.ctx.close();
  await C.ctx.close();
});

/* ---------- #113 : télé, roue et défilé sans barre de défilement ---------- */
test("Télé : roue et défilé sans barre de défilement", async ({ base }) => {
  const seed = { s1: { ...SEED.s1, mood: "festif" }, s2: { ...SEED.s2, mood: "festif" }, s3: { ...SEED.s3, mood: "festif" } };
  for (const [w, h] of [[1812, 895], [960, 540], [1920, 1080]]) {
    for (const pv of [false, true]) {
      const { ctx, page } = await newPhone(base + "?tv=1", seed, null, { viewport: { width: w, height: h }, reducedMotion: "no-preference" });
      await page.evaluate(() => {
        localStorage.setItem("karaoke-party", JSON.stringify({ people: [{ id: "me", kind: "me", name: "Toi" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }], round: [], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString() }));
      });
      await page.reload();
      await page.waitForSelector("#spot");
      if (pv) await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; window.dispatchEvent(new Event("resize")); });
      const lire = () => page.evaluate(() => {
        const d = document.documentElement, sc = document.querySelector("#screen");
        const wheel = sc && sc.querySelector(".wheel");
        return {
          docSh: d.scrollHeight, docCh: d.clientHeight, scSh: sc ? sc.scrollHeight : 0, scCh: sc ? sc.clientHeight : 0,
          label: sc && sc.querySelector(".slogan") ? sc.querySelector(".slogan").innerText : "",
          wheel: wheel ? (wheel.getAttribute("aria-label") || "") : "", drum: !!(sc && sc.querySelector(".drum")),
        };
      });
      const lbl = w + "×" + h + (pv ? " avec bandeau" : "");
      await page.click("#spot");
      const vu = { people: false, mood: false, drum: false };
      const mauvais = [];
      const fin = Date.now() + 25000;
      let saute = false;
      for (;;) {
        const m = await lire();
        const bad = m.docSh > m.docCh + 1 || m.scSh > m.scCh + 1;
        if (/Qui chante/.test(m.wheel) || /Qui chante/.test(m.label)) { vu.people = true; if (bad) mauvais.push({ phase: "people", ...m }); }
        if (/ambiance/.test(m.wheel) || /ambiance/.test(m.label)) { vu.mood = true; if (bad) mauvais.push({ phase: "mood", ...m }); }
        if (m.drum) {
          vu.drum = true; if (bad) mauvais.push({ phase: "drum", ...m });
          if (!saute) { saute = true; await page.click("#screen").catch(() => {}); }
        }
        if (await page.locator("#screen.result").count()) break;
        if (Date.now() > fin) break;
        await page.waitForTimeout(100);
      }
      check(vu.people && vu.mood && vu.drum, "les trois phases de l'animation attendues (" + lbl + ") : " + JSON.stringify(vu));
      check(mauvais.length === 0, "aucune barre de défilement pendant l'animation télé (" + lbl + ") : " + JSON.stringify(mauvais.slice(0, 3)));
      await ctx.close();
    }
  }
});

/* ---------- #91 Bande son : boutons Musique / Sons de l'accueil, réglages, bruitages, musique, télé ---------- */
test("Son : boutons de l'accueil", async ({ base }) => {
  const overlap = (a, b) => !!(a && b && a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5);
  const mesurer = (page) => page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
    return { mus: r("#snd-mus"), fx: r("#snd-fx"), set: r("#set-open"), spot: r("#spot"), tabs: r("nav.tabs"), rank: r("#rank-wrap .rank"), ti: r("#tirage"), sh: document.documentElement.scrollHeight, ih: innerHeight, iw: innerWidth };
  });
  const cases = [
    { label: "390×844", url: base, opts: { viewport: { width: 390, height: 844 } }, size: 48, phone: true },
    { label: "360×740", url: base, opts: { viewport: { width: 360, height: 740 } }, size: 48, phone: true },
    { label: "PC 1280×800", url: base, opts: { viewport: { width: 1280, height: 800 } }, size: 40 },
    { label: "télé 960×540", url: base + "?tv=1", opts: { viewport: { width: 960, height: 540 } }, size: 48, tv: true },
  ];
  for (const c of cases) {
    const { ctx, page } = await newPhone(c.url, SEED, null, c.opts);
    check(await page.locator("#sndbar").isVisible(), "boutons Musique et Sons visibles sur l'accueil (" + c.label + ")");
    check((await page.locator("#snd-mus").getAttribute("aria-label")) === "Musique" && (await page.locator("#snd-fx").getAttribute("aria-label")) === "Sons", "libellés Musique et Sons attendus (" + c.label + ")");
    const m = await mesurer(page);
    check(Math.abs(m.mus.w - c.size) <= 0.5 && Math.abs(m.mus.h - c.size) <= 0.5 && Math.abs(m.fx.w - c.size) <= 0.5 && Math.abs(m.fx.h - c.size) <= 0.5, "taille " + c.size + " px attendue pour Musique et Sons (" + c.label + ") : " + JSON.stringify([m.mus, m.fx]));
    check(!overlap(m.mus, m.fx) && m.fx.l - m.mus.r >= 7.5 && (c.tv ? Math.abs(m.fx.l - m.mus.r - 24) <= 0.5 : Math.abs(m.fx.l - m.mus.r - 8) <= 0.5), "écart " + (c.tv ? 24 : 8) + " px entre Musique et Sons (" + c.label + ") : " + (m.fx.l - m.mus.r));
    check(!overlap(m.mus, m.set) && !overlap(m.fx, m.set), "les boutons ne doivent pas chevaucher « Réglages du tirage » (" + c.label + ") : " + JSON.stringify({ mus: m.mus, set: m.set }));
    check(!overlap(m.mus, m.spot) && !overlap(m.fx, m.spot), "les boutons ne doivent pas chevaucher le disque (" + c.label + ")");
    check(!overlap(m.mus, m.tabs) && !overlap(m.fx, m.tabs), "les boutons ne doivent pas chevaucher les onglets (" + c.label + ")");
    check(m.mus.l >= 0 && m.fx.r <= m.iw && m.mus.t >= 0 && m.mus.b <= m.ih, "boutons dans la fenêtre (" + c.label + ")");
    if (c.phone) {
      check(Math.abs(m.iw - m.fx.r - 16) <= 0.5, "boutons à 16 px du bord droit (" + c.label + ") : " + (m.iw - m.fx.r));
      const g = m.tabs.t - m.mus.b;
      check(g >= 8 && g <= 24, "boutons juste au-dessus des onglets (" + c.label + ") : écart " + g);
      check(m.sh <= m.ih, "l'accueil tient dans 100dvh avec les boutons (" + c.label + ") : " + m.sh + " > " + m.ih);
      // avec le bandeau d'aperçu
      await page.evaluate(() => { const p = document.querySelector("#preview-bar"); if (p) p.hidden = false; });
      await page.waitForTimeout(150);
      const mp = await mesurer(page);
      check(mp.sh <= mp.ih, "l'accueil tient dans 100dvh avec bandeau d'aperçu et boutons (" + c.label + ") : " + mp.sh + " > " + mp.ih);
      check(!overlap(mp.mus, mp.set) && !overlap(mp.fx, mp.set) && !overlap(mp.mus, mp.spot) && !overlap(mp.fx, mp.spot) && !overlap(mp.mus, mp.tabs) && !overlap(mp.fx, mp.tabs), "sans chevauchement avec le bandeau d'aperçu (" + c.label + ") : " + JSON.stringify({ mus: mp.mus, set: mp.set, spot: mp.spot }));
    } else if (c.tv) {
      check(Math.abs(m.iw - m.fx.r - 48) <= 0.5 && Math.abs(m.ih - m.fx.b - 28) <= 0.5, "marges télé 48/28 px attendues : " + JSON.stringify([m.iw - m.fx.r, m.ih - m.fx.b]));
      check(Math.abs(m.fx.b - m.set.b) <= 0.5 && Math.abs(m.mus.b - m.set.b) <= 0.5, "boutons sur la ligne de « Réglages du tirage » à la télé");
    } else {
      const cy = (r) => (r.t + r.b) / 2;
      check(Math.abs(cy(m.mus) - cy(m.set)) <= 0.5 && Math.abs(cy(m.fx) - cy(m.set)) <= 0.5, "boutons sur la même ligne que « Réglages du tirage » sur ordinateur");
      check(Math.abs(m.ti.r - m.fx.r) <= 0.5, "boutons alignés sur le bord droit du contenu (ordinateur) : " + m.fx.r + " vs " + m.ti.r);
    }
    await ctx.close();
  }
  // classement de la soirée sur téléphone (avec et sans bandeau d'aperçu) : aucun chevauchement, l'accueil tient toujours
  const party = {
    people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }, { id: "g2", kind: "guest", name: "Karim", avatar: "lion", fond: "orange" }, { id: "g3", kind: "guest", name: "Tom", avatar: "chouette", fond: "violet" }],
    round: [], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString(),
    game: { mode: "show", scores: { me: 50, g1: 85, g2: 60, g3: 30 }, jokers: { me: ["autre", "choix"], g1: ["bouclier", "autre"], g2: ["autre"], g3: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 2 },
  };
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    for (const preview of [false, true]) {
      const { ctx, page } = await newPhone(base, SEED, { ytKey: "" }, { viewport: vp });
      await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), party);
      await page.reload();
      await page.waitForSelector("#rank-wrap .rk-row");
      if (preview) await page.evaluate(() => { const p = document.querySelector("#preview-bar"); if (p) p.hidden = false; });
      await page.waitForTimeout(150);
      const m = await mesurer(page);
      const lbl = vp.width + "×" + vp.height + (preview ? ", bandeau d'aperçu" : "");
      check(!overlap(m.mus, m.set) && !overlap(m.fx, m.set), "avec classement : pas de chevauchement avec « Réglages du tirage » (" + lbl + ") : " + JSON.stringify({ mus: m.mus, fx: m.fx, set: m.set }));
      check(!overlap(m.mus, m.spot) && !overlap(m.fx, m.spot), "avec classement : pas de chevauchement avec le disque (" + lbl + ")");
      check(!overlap(m.mus, m.tabs) && !overlap(m.fx, m.tabs), "avec classement : pas de chevauchement avec les onglets (" + lbl + ")");
      check(!overlap(m.mus, m.rank) && !overlap(m.fx, m.rank), "avec classement : pas de chevauchement avec le classement (" + lbl + ")");
      check(m.sh <= m.ih, "avec classement : l'accueil tient dans 100dvh (" + lbl + ") : " + m.sh + " > " + m.ih);
      check(m.set.b <= m.mus.t - 7.5, "avec classement : écart d'au moins 8 px entre « Réglages du tirage » et les boutons (" + lbl + ") : " + JSON.stringify({ set: m.set.b, mus: m.mus.t }));
      await ctx.close();
    }
  }
  // cachés sur le résultat d'un tirage et dans Mes chansons / Profil
  {
    const { ctx, page } = await newPhone(base, SEED);
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    check(await page.locator("#sndbar").isHidden(), "les boutons sont cachés sur le résultat d'un tirage");
    await tab(page, "catalogue");
    await page.waitForSelector("#v-catalogue:not([hidden])");
    check(await page.locator("#sndbar").isHidden(), "les boutons sont cachés dans Mes chansons");
    await tab(page, "reglages");
    await page.waitForSelector("#v-reglages:not([hidden])");
    check(await page.locator("#sndbar").isHidden(), "les boutons sont cachés dans Profil");
    await ctx.close();
  }
});

test("Son : aucun chevauchement des boutons avec la pilule (mouvement normal)", async ({ base }) => {
  const overlap = (a, b) => !!(a && b && a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5);
  const mesurer = (page) => page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
    return { mus: r("#snd-mus"), fx: r("#snd-fx"), set: r("#set-open"), spot: r("#spot"), tabs: r("nav.tabs"), rank: r("#rank-wrap .rank"), sh: document.documentElement.scrollHeight, ih: innerHeight };
  });
  const party = {
    people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }, { id: "g2", kind: "guest", name: "Karim", avatar: "lion", fond: "orange" }, { id: "g3", kind: "guest", name: "Tom", avatar: "chouette", fond: "violet" }],
    round: [], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString(),
    game: { mode: "show", scores: { me: 50, g1: 85, g2: 60, g3: 30 }, jokers: { me: ["autre", "choix"], g1: ["bouclier", "autre"], g2: ["autre"], g3: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 2 },
  };
  const sizes = [[360, 600], [360, 740], [390, 844], [320, 568]];
  for (const withRank of [false, true]) {
    // mouvement normal : l'animation d'entrée de la vue ne doit pas déplacer les boutons
    const { ctx, page } = await newPhone(base, SEED, withRank ? { ytKey: "" } : null, { viewport: { width: 360, height: 634 }, reducedMotion: "no-preference" });
    if (withRank) {
      await page.evaluate((p) => localStorage.setItem("karaoke-party", JSON.stringify(p)), party);
      await page.reload();
      await page.waitForSelector("#rank-wrap .rk-row");
    }
    await page.waitForSelector("#sndbar:not([hidden])");
    const verifier = async (w, h) => {
      await page.waitForTimeout(250);
      const m = await mesurer(page);
      const lbl = w + "×" + h + (withRank ? " avec classement" : "");
      check(await page.locator("#sndbar").isVisible(), "boutons Musique et Sons visibles (" + lbl + ")");
      check(!overlap(m.mus, m.set) && !overlap(m.fx, m.set), "aucun chevauchement entre Musique/Sons et « Réglages du tirage » (" + lbl + ") : " + JSON.stringify({ mus: m.mus, fx: m.fx, set: m.set }));
      check(!overlap(m.mus, m.spot) && !overlap(m.fx, m.spot), "aucun chevauchement entre les boutons et le disque (" + lbl + ")");
      check(!overlap(m.mus, m.tabs) && !overlap(m.fx, m.tabs), "aucun chevauchement entre les boutons et les onglets (" + lbl + ")");
      if (withRank) check(!overlap(m.mus, m.rank) && !overlap(m.fx, m.rank), "aucun chevauchement entre les boutons et le classement (" + lbl + ")");
      check(m.set.b <= m.mus.t - 7.5, "écart d'au moins 8 px entre la pilule et les boutons (" + lbl + ") : " + JSON.stringify({ setBas: m.set.b, musHaut: m.mus.t }));
      check(m.sh <= m.ih, "l'accueil tient dans 100dvh avec les boutons (" + lbl + ") : " + m.sh + " > " + m.ih);
    };
    await verifier(360, 634);
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      await verifier(w, h);
    }
    await ctx.close();
  }
});

test("Son : accueil vide sans défilement inutile (320×568 et 390×844)", async ({ base }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    // catalogue vide : l'accueil affiche « Rien à chanter… » sans disque
    const { ctx, page } = await newPhone(base, null, null, { viewport });
    await page.waitForSelector("#screen h2");
    await page.waitForSelector("#sndbar:not([hidden])");
    await page.waitForTimeout(250);
    const m = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, h: b.height, l: b.left, r: b.right }; };
      return {
        sh: document.documentElement.scrollHeight, ih: innerHeight,
        h2: r("#screen h2"), add: r('#screen [data-go="catalogue"]'), set: r("#set-open"),
        mus: r("#snd-mus"), fx: r("#snd-fx"), tabs: r("nav.tabs"),
      };
    });
    const lbl = viewport.width + "×" + viewport.height;
    check(!!m.h2 && m.h2.t >= 0 && m.h2.b <= m.ih, "message d'accueil vide visible (" + lbl + ") : " + JSON.stringify(m.h2));
    check(!!m.set && m.set.t >= 0 && m.set.b <= m.ih, "« Réglages du tirage » visible sans défiler (" + lbl + ") : " + JSON.stringify(m.set));
    check(!!m.add && m.add.t >= 0 && m.add.b <= m.ih, "« Ajouter des chansons » visible sans défiler (" + lbl + ") : " + JSON.stringify(m.add));
    check(!!m.mus && !!m.fx && m.mus.t >= 0 && m.fx.t >= 0 && m.mus.b <= m.ih && m.fx.b <= m.ih, "boutons Musique et Sons visibles sans défiler (" + lbl + ") : " + JSON.stringify({ mus: m.mus, fx: m.fx }));
    check(!!m.tabs && m.fx.b <= m.tabs.t + 0.5 && m.mus.b <= m.tabs.t + 0.5, "boutons Musique et Sons au-dessus des onglets (" + lbl + ") : " + JSON.stringify({ mus: m.mus, fx: m.fx, tabs: m.tabs }));
    check(m.sh <= m.ih + 1, "l'accueil vide ne défile pas (" + lbl + ") : " + m.sh + " > " + m.ih);
    await ctx.close();
  }
});

test("Son : réglages enregistrés", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  check((await page.locator("#snd-mus").getAttribute("aria-pressed")) === "true" && (await page.locator("#snd-fx").getAttribute("aria-pressed")) === "true", "Musique et Sons allumés par défaut");
  check(!(await page.locator("#snd-mus").evaluate((e) => e.classList.contains("off"))) && !(await page.locator("#snd-fx").evaluate((e) => e.classList.contains("off"))), "aucune classe off par défaut");
  await page.click("#snd-mus");
  check((await page.locator("#snd-mus").getAttribute("aria-pressed")) === "false" && (await page.locator("#snd-mus").evaluate((e) => e.classList.contains("off"))), "Musique coupée : aria-pressed=false et classe off attendus");
  check((await page.evaluate(() => localStorage.getItem("karaoke-musique"))) === "0", "clé karaoke-musique = 0 attendue");
  await page.reload();
  await page.waitForSelector("#snd-mus");
  check((await page.locator("#snd-mus").getAttribute("aria-pressed")) === "false" && (await page.locator("#snd-mus").evaluate((e) => e.classList.contains("off"))), "Musique toujours coupée après rechargement");
  await page.click("#snd-fx");
  check((await page.locator("#snd-fx").getAttribute("aria-pressed")) === "false" && (await page.locator("#snd-fx").evaluate((e) => e.classList.contains("off"))), "Sons coupés : aria-pressed=false et classe off attendus");
  check((await page.evaluate(() => localStorage.getItem("karaoke-son"))) === "0", "clé karaoke-son = 0 attendue");
  check((await page.locator("#snd-fx use").getAttribute("href")) === "#i-speaker-slash", "icône haut-parleur barré attendue quand les Sons sont coupés");
  await page.reload();
  await page.waitForSelector("#snd-fx");
  check((await page.locator("#snd-fx").getAttribute("aria-pressed")) === "false" && (await page.locator("#snd-fx use").getAttribute("href")) === "#i-speaker-slash", "Sons toujours coupés après rechargement");
  await page.click("#snd-fx");
  check((await page.locator("#snd-fx").getAttribute("aria-pressed")) === "true" && (await page.evaluate(() => localStorage.getItem("karaoke-son"))) === "1" && (await page.locator("#snd-fx use").getAttribute("href")) === "#i-speaker-high", "Sons rallumés : état et icône haut-parleur attendus");
  await page.click("#snd-mus");
  check((await page.locator("#snd-mus").getAttribute("aria-pressed")) === "true" && (await page.evaluate(() => localStorage.getItem("karaoke-musique"))) === "1", "Musique rallumée : état et clé attendus");
  await ctx.close();
});

test("Son : bruitages du tirage", async ({ base }) => {
  const lireLog = (page) => page.evaluate(() => window.KARA_SON_LOG || []);
  // à plusieurs participants, sans mouvement réduit : clac, tics, ding, bips, ta-da
  // (toutes les chansons en Émotion : la roue d'ambiance garde ≥ 3 chansons pour le défilement des titres)
  {
    const SEED_SON = Object.fromEntries(Object.entries(SEED).map(([k, s]) => [k, { ...s, mood: "doux", moodMine: true }]));
    const { ctx, page } = await newPhone(base, SEED_SON, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa"]);
    await setRand(page, []);
    await page.click("#spot");
    await page.waitForSelector("#screen.result", { timeout: 30000 });
    await page.waitForTimeout(200);
    const log = await lireLog(page);
    check(log.includes("clac"), "clac attendu au tirage : " + JSON.stringify(log));
    check(log.some((x) => x === "tic-1" || x === "tic-2"), "tics de la roue attendus : " + JSON.stringify(log));
    check(log.includes("ding"), "ding de fin de roue attendu : " + JSON.stringify(log));
    check(log.some((x) => /^bip-[1-4]$/.test(x)), "bips du défilement des titres attendus : " + JSON.stringify(log));
    check(log.includes("tada"), "ta-da de la chanson révélée attendu : " + JSON.stringify(log));
    await ctx.close();
  }
  // Sons coupés : aucun bruitage journalisé (la musique a son propre journal)
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await page.evaluate(() => localStorage.setItem("karaoke-son", "0"));
    await page.reload();
    await page.waitForSelector("#spot");
    await setRand(page, []);
    await page.click("#spot");
    await page.waitForSelector("#screen.result", { timeout: 30000 });
    await page.waitForTimeout(200);
    const log = (await lireLog(page)).filter((x) => !/^musique:/.test(x));
    check(log.length === 0, "Sons coupés : aucun bruitage ne doit être journalisé : " + JSON.stringify(log));
    await ctx.close();
  }
  // mouvement réduit : ni tic, ni bip, ni ta-da (le clac reste)
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await setRand(page, []);
    await page.click("#spot");
    await page.waitForSelector("#screen.result");
    await page.waitForTimeout(150);
    const log = await lireLog(page);
    check(log.includes("clac"), "clac attendu même en mouvement réduit : " + JSON.stringify(log));
    const mauvais = log.filter((x) => /^(tic-|bip-)/.test(x) || x === "tada" || x === "ding");
    check(mauvais.length === 0, "mouvement réduit : ni tic, ni bip, ni ding, ni ta-da : " + JSON.stringify(mauvais));
    await ctx.close();
  }
});

test("Son : musique", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
  const lireLog = () => page.evaluate(() => window.KARA_SON_LOG || []);
  // premier geste sur l'accueil : la musique démarre
  await page.mouse.click(8, 200);
  await until(async () => (await lireLog()).includes("musique:on"), 3000, "musique:on après le premier clic sur l'accueil");
  // tirage : la musique continue pendant l'animation (roue, défilement), elle ne s'arrête qu'au résultat
  await page.click("#spot");
  await page.waitForTimeout(350);
  const pendant = await lireLog();
  check(!pendant.slice(pendant.lastIndexOf("musique:on") + 1).includes("musique:off"), "la musique ne doit pas s'arrêter pendant l'animation du tirage : " + JSON.stringify(pendant));
  check((await page.locator("#screen.result").count()) === 0, "le résultat ne doit pas encore être affiché pendant l'animation");
  await page.waitForSelector("#screen.result", { timeout: 30000 });
  await until(async () => { const l = await lireLog(); const i = l.lastIndexOf("musique:on"); return i >= 0 && l.slice(i + 1).includes("musique:off"); }, 3000, "musique:off à l'affichage du résultat");
  {
    const l = await lireLog();
    const on = l.lastIndexOf("musique:on"), off = l.lastIndexOf("musique:off"), clac = l.lastIndexOf("clac");
    check(clac > on && off > clac, "musique:off doit venir après le clac du tirage (au résultat), pas au clac : " + JSON.stringify(l));
  }
  // retour à l'accueil du Tirage : la musique reprend
  await page.click("#t-tirage");
  await until(async () => { const l = await lireLog(); const i = l.lastIndexOf("musique:off"); return i >= 0 && l.slice(i + 1).includes("musique:on"); }, 4000, "musique:on au retour à l'accueil");
  // dans Mes chansons la musique reste, ouvrir le lecteur la coupe, le fermer la remet
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await page.waitForSelector('#sheet-box[data-kind="song"] [data-yt="s1"]');
  const avant = (await lireLog()).length;
  await page.click('#sheet-box [data-yt="s1"]');
  await page.waitForSelector("#player:not([hidden])");
  await until(async () => { const l = await lireLog(); const i = l.lastIndexOf("musique:on"); return i >= 0 && l.slice(i + 1).includes("musique:off"); }, 3000, "musique:off à l'ouverture du lecteur");
  check((await lireLog()).slice(avant).filter((x) => x === "musique:off").length === 1, "une seule coupure à l'ouverture du lecteur");
  await closePlayerByEscape(page);
  await until(async () => { const l = await lireLog(); const i = l.lastIndexOf("musique:off"); return i >= 0 && l.slice(i + 1).includes("musique:on"); }, 3000, "musique:on à la fermeture du lecteur");
  await ctx.close();
  // Musique coupée : jamais de démarrage
  {
    const c2 = await newPhone(base, SEED);
    await c2.page.evaluate(() => localStorage.setItem("karaoke-musique", "0"));
    await c2.page.reload();
    await c2.page.waitForSelector("#spot");
    await c2.page.mouse.click(8, 200);
    await c2.page.click("#spot");
    await c2.page.waitForSelector("#screen.result");
    await c2.page.waitForTimeout(700);
    const log = await c2.page.evaluate(() => window.KARA_SON_LOG || []);
    check(!log.includes("musique:on"), "Musique coupée : jamais musique:on : " + JSON.stringify(log));
    await c2.ctx.close();
  }
});

test("Son : télé", async ({ base }) => {
  const { ctx, page } = await newPhone(base + "?tv=1", SEED, null, { viewport: { width: 960, height: 540 } });
  const actif = (id) => page.evaluate((x) => !!document.activeElement && document.activeElement.id === x, id);
  await until(() => actif("spot"), 6000, "focus initial sur « Tirer au sort » à la télé");
  await page.keyboard.press("ArrowDown");
  await until(() => actif("set-open"), 2000, "flèche bas vers « Réglages du tirage »");
  await page.keyboard.press("ArrowRight");
  await until(() => actif("snd-mus"), 2000, "flèche droite vers Musique");
  await page.keyboard.press("ArrowRight");
  await until(() => actif("snd-fx"), 2000, "flèche droite vers Sons");
  await page.keyboard.press("ArrowLeft");
  await until(() => actif("snd-mus"), 2000, "flèche gauche revient sur Musique");
  await page.keyboard.press("ArrowLeft");
  await until(() => actif("set-open"), 2000, "flèche gauche revient sur « Réglages du tirage »");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await until(() => page.evaluate(() => document.querySelector("#snd-mus").getAttribute("aria-pressed") === "false" && localStorage.getItem("karaoke-musique") === "0"), 3000, "OK sur Musique coupe la musique");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await until(() => page.evaluate(() => document.querySelector("#snd-fx").getAttribute("aria-pressed") === "false" && localStorage.getItem("karaoke-son") === "0"), 3000, "OK sur Sons coupe les sons");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await until(() => page.evaluate(() => document.querySelector("#snd-mus").getAttribute("aria-pressed") === "true" && localStorage.getItem("karaoke-musique") === "1"), 3000, "OK sur Musique rallume la musique");
  await ctx.close();
});

test("Son : pas d'extrait pendant la carte défi ni l'annonce", async ({ base }) => {
  const scriptInstrument = () => {
    window.__ext = { play: 0, pause: 0, playing: 0 };
    const P = HTMLMediaElement.prototype;
    if (!P.__extOrig) P.__extOrig = { play: P.play, pause: P.pause };
    P.play = function () {
      if (/test-extrait/.test(String(this.src || ""))) { window.__ext.play++; window.__ext.playing++; return Promise.resolve(); }
      return P.__extOrig.play.call(this);
    };
    P.pause = function () {
      if (/test-extrait/.test(String(this.src || ""))) { window.__ext.pause++; window.__ext.playing = Math.max(0, window.__ext.playing - 1); return; }
      return P.__extOrig.pause.call(this);
    };
  };
  const instrumenter = (page) => page.evaluate(scriptInstrument);
  const ext = (page) => page.evaluate(() => ({ ...window.__ext }));

  // 1) Carte défi : l'extrait automatique est coupé à l'ouverture, et pas relancé si on ferme sans lancer la vidéo
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await instrumenter(page);
    await setRand(page, [0, 0, 0, 0.3, 0.5]);
    const cur = await drawResult(page);
    check(cur.defi && !cur.rebond, "défi Show attendu pour le tirage défi : " + JSON.stringify(cur));
    await until(async () => { const e = await ext(page); return e.play === 1 && e.playing === 1; }, 4000, "extrait automatique lancé sur le résultat du défi");
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector(".gcard.defi-win");
    await page.waitForTimeout(500);
    let e = await ext(page);
    check(e.playing === 0 && e.pause >= 1, "l'extrait en cours doit être coupé à l'ouverture de la carte défi : " + JSON.stringify(e));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
    check((await page.locator(".gcard").count()) === 0 && (await page.locator("#screen .rtitle").count()) === 1, "Échap ferme la carte défi et revient au résultat");
    e = await ext(page);
    check(e.play === 1 && e.playing === 0, "aucun extrait ne doit être relancé après fermeture de la carte sans lancer la vidéo : " + JSON.stringify(e));
    await ctx.close();
  }
  // 2) Annonce de rebondissement (relais) : aucun extrait pendant l'annonce, un seul après validation, pas relancé au retour ni après rechargement
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await setMode(page, "delire");
    await instrumenter(page);
    const cur = await drawRebond(page, 2);
    check(cur.rebond && cur.rebond.type === "relais", "rebondissement relais attendu : " + JSON.stringify(cur.rebond));
    await page.waitForSelector("#screen .anno-stage");
    await page.waitForTimeout(600);
    let e = await ext(page);
    check(e.play === 0, "aucun extrait automatique ne doit partir pendant l'annonce du relais : " + JSON.stringify(e));
    await page.click("#screen [data-gack]");
    await until(async () => (await ext(page)).play === 1, 4000, "extrait automatique lancé après validation du relais");
    await page.waitForTimeout(400);
    e = await ext(page);
    check(e.play === 1 && e.playing === 1, "un extrait attendu après validation du relais : " + JSON.stringify(e));
    // retour sur le résultat (rafraîchissement de l'écran) : pas de second extrait
    await tab(page, "catalogue");
    await page.waitForSelector("#v-catalogue:not([hidden])");
    await tab(page, "tirage");
    await page.waitForSelector("#screen.result");
    await page.waitForTimeout(600);
    e = await ext(page);
    check(e.play === 1, "un seul extrait par chanson tirée (pas relancé au retour sur le résultat) : " + JSON.stringify(e));
    // rechargement : pas de nouvel extrait
    await page.addInitScript(scriptInstrument);
    await page.reload();
    await page.waitForSelector("#screen.result");
    await page.waitForTimeout(800);
    e = await ext(page);
    check(e.play === 0, "aucun extrait ne doit être relancé après rechargement de la page : " + JSON.stringify(e));
    await ctx.close();
  }
  // 3) Blind test et chanson mystère : aucun extrait automatique de 30 s
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await setMode(page, "delire");
    await instrumenter(page);
    const curB = await drawRebond(page, 4);
    check(curB.rebond && curB.rebond.type === "blindtest", "blind test attendu : " + JSON.stringify(curB.rebond));
    await page.waitForSelector("#screen .anno-stage");
    await page.waitForTimeout(500);
    check((await ext(page)).play === 0, "aucun extrait de 30 s pendant l'annonce du blind test");
    await page.click('#screen [data-gbwinner="me"]');
    await page.waitForSelector("#screen .rtitle");
    await page.waitForTimeout(600);
    check((await ext(page)).play === 0, "aucun extrait de 30 s après le choix du gagnant du blind test");
    await goHome(page);
    await page.waitForSelector("#spot");
    // chanson mystère
    const curM = await drawRebond(page, 0);
    check(curM.rebond && curM.rebond.type === "mystere", "chanson mystère attendue : " + JSON.stringify(curM.rebond));
    await page.waitForSelector("#screen .anno-stage");
    await page.waitForTimeout(500);
    check((await ext(page)).play === 0, "aucun extrait de 30 s pendant l'annonce du mystère");
    await page.click("#screen [data-gack]");
    await page.waitForSelector("#screen .rtitle");
    await page.waitForTimeout(700);
    check((await ext(page)).play === 0, "aucun extrait de 30 s tant que la chanson mystère n'est pas révélée");
    await ctx.close();
  }
  // 4) Réponse Deezer retardée (~1,5 s) : changement d'onglet ou carte défi pendant l'attente → aucun extrait ne démarre
  {
    const retarderDeezer = async (ctx) => {
      await ctx.route("https://api.deezer.com/**", async (route) => {
        const u = new URL(route.request().url());
        if (u.pathname !== "/search") return route.fallback();
        await new Promise((r) => setTimeout(r, 1500));
        const cb = u.searchParams.get("callback");
        const q = u.searchParams.get("q") || "", t = (q.match(/track:"([^"]*)"/) || [])[1] || q, a = (q.match(/artist:"([^"]*)"/) || [])[1] || "";
        const d = { data: [{ title_short: t, artist: { name: a }, preview: "https://cdnt-preview.dzcdn.net/test-extrait.mp3" }] };
        route.fulfill({ contentType: "text/javascript", body: `${cb}(${JSON.stringify(d)})` });
      });
    };
    // a) changement d'onglet pendant l'attente de la réponse Deezer
    {
      const { ctx, page } = await newPhone(base, SEED);
      await addGuests(page, ["Léa"]);
      await retarderDeezer(ctx);
      const reqs = [];
      page.on("request", (r) => { if (/api\.deezer\.com\/search/.test(r.url())) reqs.push(r.url()); });
      await instrumenter(page);
      await setRand(page, [0, 0, 0, 0.3, 0.5]);
      const cur = await drawResult(page);
      check(cur.defi && !cur.rebond, "défi Show attendu pour le tirage défi (réponse retardée) : " + JSON.stringify(cur));
      await until(async () => reqs.length > 0, 4000, "recherche d'extrait Deezer lancée avant le changement d'onglet");
      await tab(page, "catalogue");
      await page.waitForSelector("#v-catalogue:not([hidden])");
      await page.waitForTimeout(2200);
      let e = await ext(page);
      check(e.play === 0, "réponse Deezer retardée après changement d'onglet : aucun extrait ne doit démarrer : " + JSON.stringify(e));
      await tab(page, "tirage");
      await page.waitForSelector("#screen.result");
      await page.waitForTimeout(600);
      e = await ext(page);
      check(e.play === 0, "retour sur le Tirage après la réponse retardée : toujours aucun extrait : " + JSON.stringify(e));
      await ctx.close();
    }
    // b) ouverture de la carte défi pendant l'attente de la réponse Deezer
    {
      const { ctx, page } = await newPhone(base, SEED);
      await addGuests(page, ["Léa"]);
      await retarderDeezer(ctx);
      const reqs = [];
      page.on("request", (r) => { if (/api\.deezer\.com\/search/.test(r.url())) reqs.push(r.url()); });
      await instrumenter(page);
      await setRand(page, [0, 0, 0, 0.3, 0.5]);
      const cur = await drawResult(page);
      check(cur.defi && !cur.rebond, "défi Show attendu pour le tirage défi (carte pendant l'attente) : " + JSON.stringify(cur));
      await until(async () => reqs.length > 0, 4000, "recherche d'extrait Deezer lancée avant l'ouverture de la carte défi");
      await page.click("#screen [data-ytdraw]");
      await page.waitForSelector(".gcard.defi-win");
      await page.waitForTimeout(2200);
      const e = await ext(page);
      check(e.play === 0, "réponse Deezer retardée pendant la carte défi : aucun extrait ne doit démarrer : " + JSON.stringify(e));
      await ctx.close();
    }
  }
});

test("Son : musique du podium", async ({ base }) => {
  const podiumLog = (page) => page.evaluate(() => (window.KARA_SON_LOG || []).filter((x) => String(x).startsWith("podium:")));
  const openPodium = async (page, reload) => {
    if (reload) { await page.reload(); await page.waitForSelector("#screen"); }
    await openSettings(page);
    await page.click("#sheet-box [data-pend]");
    await page.waitForSelector(".ask.gwin");
    await page.click('.ask [data-ask="1"]');
    await page.waitForSelector("#gpodium");
  };
  const sonLog = (page) => page.evaluate(() => window.KARA_SON_LOG || []);
  // 1) Cérémonie animée (3 participants) : groove étouffé au départ, applaudissements aux arrivées,
  //    feutre au tambour, ovation puis fête à reveal + 2,8 s (avant la fin de l'animation), puis off et retour de la musique de menu
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa", "Tom"]);
    // musique de menu déjà avancée (> 1,2 s) avant le podium (#113)
    await page.mouse.click(8, 200);
    await until(() => page.evaluate(() => window.KARA_SON_TEST && window.KARA_SON_TEST.musiquePos() > 1.2), 5000, "musique de menu avancée avant le podium");
    await page.clock.install();
    await openPodium(page, false);
    await page.waitForSelector("#gpodium.pod-playing");
    check((await podiumLog(page)).join(",") === "podium:groove", "musique du podium : groove attendu au départ de la cérémonie : " + JSON.stringify(await podiumLog(page)));
    await page.clock.fastForward(400);
    let full = await sonLog(page);
    check(full.includes("podium-3e") && full.includes("applaudissements-1") && !full.includes("applaudissements-2") && !full.includes("ovation"),
      "podium à 3 : podium-3e puis applaudissements-1 attendus au départ, rien de plus : " + JSON.stringify(full));
    await page.clock.fastForward(5600);
    await page.clock.fastForward(100);
    full = await sonLog(page);
    check(full.includes("podium-2e") && full.includes("applaudissements-2") && full.indexOf("applaudissements-1") < full.indexOf("applaudissements-2") && !full.includes("ovation"),
      "podium à 3 : podium-2e puis applaudissements-2 attendus vers 5,8 s : " + JSON.stringify(full));
    check((await podiumLog(page)).join(",") === "podium:groove", "musique du podium : pas encore de feutre à 6 s : " + JSON.stringify(await podiumLog(page)));
    await page.clock.fastForward(6500);
    let lg = await podiumLog(page);
    check(lg.includes("podium:feutre") && !lg.includes("podium:fete"), "musique du podium : feutre attendu au tambour : " + JSON.stringify(lg));
    check(!(await sonLog(page)).includes("ovation"), "ovation pas encore jouée avant la fanfare : " + JSON.stringify(await sonLog(page)));
    await page.clock.fastForward(4600);
    full = await sonLog(page);
    check(full.filter((x) => x === "ovation").length === 1, "ovation attendue une fois à la fanfare : " + JSON.stringify(full));
    check((await podiumLog(page)).join(",") === "podium:groove,podium:feutre", "musique du podium : fête pas encore à reveal + 0,1 s : " + JSON.stringify(await podiumLog(page)));
    await page.clock.fastForward(2800);
    lg = await podiumLog(page);
    check(lg.join(",") === "podium:groove,podium:feutre,podium:fete", "musique du podium : fête attendue à reveal + 2,8 s : " + JSON.stringify(lg));
    check(await page.locator("#gpodium.pod-playing").count() === 1, "fête doit arriver avant la fin de l'animation (encore en cours à reveal + 2,9 s)");
    // #113 : la musique de menu a avancé avant le podium ; à la fermeture elle doit repartir du début
    const posMusiqueAvant = await page.evaluate(() => window.KARA_SON_TEST.musiquePos());
    check(posMusiqueAvant > 1, "position de la musique de menu avant la fermeture du podium : " + posMusiqueAvant);
    await page.evaluate(() => {
      window.__stopFoule = 0;
      const o = KARA_SON.stopFoule;
      KARA_SON.stopFoule = function () { window.__stopFoule++; return o && o.apply(this, arguments); };
    });
    await page.click("#gpodium [data-gpnew]");
    await page.waitForSelector("#spot");
    await until(async () => (await podiumLog(page)).includes("podium:off"), 2000, "musique du podium : off attendu à la fermeture");
    const posMusiqueApres = await page.evaluate(() => window.KARA_SON_TEST.musiquePos());
    check(posMusiqueApres < 0.75, "la musique de menu doit repartir de 0 après la fermeture du podium : " + JSON.stringify([posMusiqueAvant, posMusiqueApres]));
    lg = await podiumLog(page);
    check(lg.join(",") === "podium:groove,podium:feutre,podium:fete,podium:off", "musique du podium : off attendu après fête : " + JSON.stringify(lg));
    check(await page.evaluate(() => window.__stopFoule) === 1, "Nouvelle soirée doit appeler stopFoule une fois");
    full = await sonLog(page);
    const iOff = full.lastIndexOf("podium:off");
    check(iOff >= 0 && full.slice(iOff + 1).includes("musique:on"), "la musique de menu doit revenir après la fermeture du podium : " + JSON.stringify(full));
    await ctx.close();
  }
  // 2) Appui pour sauter la cérémonie : fête immédiate (pas de feutre)
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa", "Tom"]);
    await page.clock.install();
    await openPodium(page, false);
    await page.waitForSelector("#gpodium.pod-playing");
    check((await podiumLog(page)).join(",") === "podium:groove", "musique du podium : groove avant saut attendu");
    await page.click("#gpodium .pod-title");
    await until(async () => (await podiumLog(page)).includes("podium:fete"), 2000, "musique du podium : fête immédiate quand on saute la cérémonie");
    const lg = await podiumLog(page);
    check(lg.join(",") === "podium:groove,podium:fete", "musique du podium : saut → groove puis fête directement : " + JSON.stringify(lg));
    const full = await sonLog(page);
    check(full.filter((x) => x === "ovation").length === 1 && !full.includes("applaudissements-2"),
      "saut avant la fanfare : ovation jouée une fois, pas d'applaudissements-2 : " + JSON.stringify(full));
    await page.click("#gpodium [data-gpnew]");
    await page.waitForSelector("#spot");
    await until(async () => (await podiumLog(page)).includes("podium:off"), 2000, "musique du podium : off attendu après le saut");
    await ctx.close();
  }
  // 3) Mouvement réduit : directement fête à l'affichage final, ni applaudissements ni ovation
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa", "Tom"]);
    await openPodium(page, false);
    await until(async () => (await podiumLog(page)).includes("podium:fete"), 2000, "musique du podium : fête directe en mouvement réduit");
    const lg = await podiumLog(page);
    check(lg.join(",") === "podium:fete", "musique du podium : mouvement réduit → directement fête : " + JSON.stringify(lg));
    const full = await sonLog(page);
    check(!["applaudissements-1", "applaudissements-2", "ovation", "podium-3e", "podium-2e"].some((x) => full.includes(x)),
      "mouvement réduit : ni applaudissements ni ovation : " + JSON.stringify(full));
    await ctx.close();
  }
  // 3b) Rechargement avec le podium déjà montré (instant) : fête seulement, ni applaudissements ni ovation
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa", "Tom"]);
    await openPodium(page, true);
    await page.waitForSelector("#gpodium.pod-playing");
    await page.reload();
    await page.waitForSelector("#gpodium .podium .pod-row");
    await until(async () => (await podiumLog(page)).includes("podium:fete"), 2000, "musique du podium : fête au rechargement");
    const full = await sonLog(page);
    check((await podiumLog(page)).join(",") === "podium:fete", "rechargement : fête seulement : " + JSON.stringify(await podiumLog(page)));
    check(!["applaudissements-1", "applaudissements-2", "ovation", "podium-3e", "podium-2e"].some((x) => full.includes(x)),
      "rechargement : ni applaudissements ni ovation : " + JSON.stringify(full));
    await ctx.close();
  }
  // 4) Musique coupée (karaoke-musique = 0) : aucune musique du podium, aucune entrée podium:*
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa"]);
    await page.evaluate(() => localStorage.setItem("karaoke-musique", "0"));
    await page.reload();
    await page.waitForSelector("#screen");
    await openPodium(page, false);
    await page.waitForSelector("#gpodium.pod-playing");
    await page.click("#gpodium .pod-title");
    await page.click("#gpodium [data-gpnew]");
    await page.waitForSelector("#spot");
    await page.waitForTimeout(300);
    const lg = await podiumLog(page);
    check(lg.length === 0, "Musique coupée : aucune entrée podium:* ne doit être jouée : " + JSON.stringify(lg));
    await ctx.close();
  }
  // 5) Podium fermé tout de suite (sons pas encore prêts) et musique coupée pendant le podium : la musique de menu repart de 0
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await page.mouse.click(8, 200);
    await until(() => page.evaluate(() => window.KARA_SON_TEST && window.KARA_SON_TEST.musiquePos() > 1.2), 5000, "musique de menu avancée avant le podium immédiat");
    const posAvant = await page.evaluate(() => window.KARA_SON_TEST.musiquePos());
    await page.evaluate(() => { window.KARA_SON.podium("fete"); window.KARA_SON.podium(null); });
    await page.waitForTimeout(100);
    const posApres = await page.evaluate(() => window.KARA_SON_TEST.musiquePos());
    check(posAvant > 1 && posApres < 0.75, "podium fermé tout de suite : la musique de menu repart de 0 : " + JSON.stringify([posAvant, posApres]));
    // podium(null) sans podium ouvert : la musique ne bouge pas
    await until(() => page.evaluate(() => window.KARA_SON_TEST.musiquePos() > 1.2), 5000, "musique de menu avancée avant podium(null) isolé");
    const posSans = await page.evaluate(() => window.KARA_SON_TEST.musiquePos());
    await page.evaluate(() => window.KARA_SON.podium(null));
    await page.waitForTimeout(80);
    const posSansApres = await page.evaluate(() => window.KARA_SON_TEST.musiquePos());
    check(posSans > 1 && posSansApres >= posSans - 0.05, "podium(null) sans podium ouvert ne remet pas la musique à zéro : " + JSON.stringify([posSans, posSansApres]));
    // musique coupée pendant le podium puis réactivée
    await page.evaluate(() => { window.KARA_SON.podium("groove"); window.KARA_SON.setMusique(false); window.KARA_SON.podium(null); window.KARA_SON.setMusique(true); });
    await page.waitForTimeout(150);
    const posCoupe = await page.evaluate(() => window.KARA_SON_TEST.musiquePos());
    check(posCoupe < 0.75, "musique coupée pendant le podium puis réactivée : la musique de menu repart de 0 : " + posCoupe);
    await ctx.close();
  }
});

test("Son : bruitages des annonces et du podium", async ({ base }) => {
  const lireLog = (page) => page.evaluate(() => window.KARA_SON_LOG || []);
  const openPodium = async (page, reload) => {
    if (reload) { await page.reload(); await page.waitForSelector("#screen"); }
    await openSettings(page);
    await page.click("#sheet-box [data-pend]");
    await page.waitForSelector(".ask.gwin");
    await page.click('.ask [data-ask="1"]');
    await page.waitForSelector("#gpodium");
  };
  // 1) Carte défi : defi-carte à l'ouverture
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await setRand(page, [0, 0, 0, 0.3, 0.5]);
    const cur = await drawResult(page);
    check(cur.defi, "défi Show attendu : " + JSON.stringify(cur));
    check(!(await lireLog(page)).includes("defi-carte"), "defi-carte ne doit pas jouer avant l'ouverture de la carte : " + JSON.stringify(await lireLog(page)));
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector(".gcard.defi-win");
    check((await lireLog(page)).includes("defi-carte"), "defi-carte attendu à l'ouverture de la carte défi : " + JSON.stringify(await lireLog(page)));
    await page.keyboard.press("Escape");
    await ctx.close();
  }
  // 2) « Dernier tour ! » : dernier-tour à l'affichage de l'annonce
  {
    const { ctx, page } = await newPhone(base, SEED);
    await page.evaluate(() => {
      const p = {
        people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
        round: ["me", "g1"], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString(),
        game: { mode: "show", scores: { me: 20, g1: 10 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 2, tours: 3, tour: 2, lastSaid: false },
      };
      localStorage.setItem("karaoke-party", JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector("#screen");
    await page.waitForSelector(".ask.last-tour", { timeout: 3000 });
    check((await lireLog(page)).includes("dernier-tour"), "dernier-tour attendu à l'affichage de « Dernier tour ! » : " + JSON.stringify(await lireLog(page)));
    await ctx.close();
  }
  // 3) Choix dans les annonces : cadeau, blind test, vol → choix ; relais et mystère → pas de choix
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await setMode(page, "delire");
    let cur = await drawRebond(page, 1);
    check(cur.rebond && cur.rebond.type === "cadeau", "cadeau attendu : " + JSON.stringify(cur.rebond));
    await page.waitForSelector("#screen .anno-stage");
    let avant = (await lireLog(page)).length;
    await page.click("#screen [data-gcadeau]");
    await until(async () => (await partyOf(page)).cur.rebond.to, 3000, "bénéficiaire choisi");
    check((await lireLog(page)).slice(avant).includes("choix"), "choix attendu au choix du cadeau : " + JSON.stringify((await lireLog(page)).slice(avant)));
    await goHome(page);
    await page.waitForSelector("#spot");
    cur = await drawRebond(page, 4);
    check(cur.rebond && cur.rebond.type === "blindtest", "blind test attendu : " + JSON.stringify(cur.rebond));
    await page.waitForSelector("#screen .anno-stage");
    avant = (await lireLog(page)).length;
    await page.click('#screen [data-gbwinner="me"]');
    await page.waitForSelector("#screen .rtitle");
    check((await lireLog(page)).slice(avant).includes("choix"), "choix attendu au choix du gagnant du blind test : " + JSON.stringify((await lireLog(page)).slice(avant)));
    await goHome(page);
    await page.waitForSelector("#spot");
    cur = await drawRebond(page, 6);
    check(cur.rebond && cur.rebond.type === "vol", "vol de joker attendu : " + JSON.stringify(cur.rebond));
    await page.waitForSelector("#screen .anno-stage");
    avant = (await lireLog(page)).length;
    await page.click("#screen [data-gack]");
    await page.waitForSelector("#screen .rtitle");
    check((await lireLog(page)).slice(avant).includes("choix"), "choix attendu à la validation du vol de joker : " + JSON.stringify((await lireLog(page)).slice(avant)));
    await goHome(page);
    await page.waitForSelector("#spot");
    cur = await drawRebond(page, 2);
    check(cur.rebond && cur.rebond.type === "relais", "relais attendu : " + JSON.stringify(cur.rebond));
    await page.waitForSelector("#screen .anno-stage");
    avant = (await lireLog(page)).length;
    await page.click("#screen [data-gack]");
    await page.waitForSelector("#screen .rtitle");
    check(!(await lireLog(page)).slice(avant).includes("choix"), "pas de son choix pour la validation du relais : " + JSON.stringify((await lireLog(page)).slice(avant)));
    await goHome(page);
    await page.waitForSelector("#spot");
    cur = await drawRebond(page, 0);
    check(cur.rebond && cur.rebond.type === "mystere", "mystère attendu : " + JSON.stringify(cur.rebond));
    await page.waitForSelector("#screen .anno-stage");
    avant = (await lireLog(page)).length;
    await page.click("#screen [data-gack]");
    await page.waitForSelector("#screen .rtitle");
    check(!(await lireLog(page)).slice(avant).includes("choix"), "pas de son choix pour la validation du mystère : " + JSON.stringify((await lireLog(page)).slice(avant)));
    await ctx.close();
  }
  // 4) Podium animé : à 3 → podium-3e, applaudissements-1 puis podium-2e, applaudissements-2 ;
  //    à 2 → podium-2e, applaudissements-2 ; cérémonie sautée → ovation une fois, pas de podium-2e
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa", "Tom"]);
    await page.clock.install();
    await openPodium(page, true);
    await page.waitForSelector("#gpodium.pod-playing");
    await page.clock.fastForward(600);
    let log = await lireLog(page);
    check(log.includes("podium-3e") && log.includes("applaudissements-1") && !log.includes("podium-2e") && !log.includes("applaudissements-2") && !log.includes("ovation"),
      "podium à 3 : podium-3e et applaudissements-1 attendus au départ, pas encore podium-2e : " + JSON.stringify(log));
    await page.clock.fastForward(5600);
    await page.clock.fastForward(100);
    log = await lireLog(page);
    check(log.includes("podium-2e") && log.includes("applaudissements-2") && log.indexOf("podium-3e") < log.indexOf("podium-2e") && log.indexOf("applaudissements-1") < log.indexOf("applaudissements-2"),
      "podium à 3 : podium-2e puis applaudissements-2 attendus après podium-3e : " + JSON.stringify(log));
    await ctx.close();
  }
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa"]);
    await page.clock.install();
    await openPodium(page, true);
    await page.waitForSelector("#gpodium.pod-playing");
    await page.clock.fastForward(600);
    const log = await lireLog(page);
    check(log.includes("podium-2e") && log.includes("applaudissements-2") && !log.includes("podium-3e") && !log.includes("applaudissements-1") && !log.includes("ovation"),
      "podium à 2 : seulement podium-2e et applaudissements-2 attendus : " + JSON.stringify(log));
    await ctx.close();
  }
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa", "Tom"]);
    await page.clock.install();
    await openPodium(page, true);
    await page.waitForSelector("#gpodium.pod-playing");
    await page.click("#gpodium .pod-title");
    await page.clock.fastForward(6000);
    const log = await lireLog(page);
    check(!log.includes("podium-2e") && !log.includes("applaudissements-2") && log.filter((x) => x === "podium-3e").length <= 1,
      "cérémonie sautée : pas de podium-2e ni de son rejoué : " + JSON.stringify(log));
    check(log.filter((x) => x === "ovation").length === 1, "cérémonie sautée : ovation jouée une fois : " + JSON.stringify(log));
    await ctx.close();
  }
  // 5) Sons coupés : aucun des nouveaux bruitages
  {
    const { ctx, page } = await newPhone(base, SEED);
    await addGuests(page, ["Léa"]);
    await page.click("#snd-fx");
    check((await page.evaluate(() => localStorage.getItem("karaoke-son"))) === "0", "Sons coupés attendus");
    await setRand(page, [0, 0, 0, 0.3, 0.5]);
    const cur = await drawResult(page);
    check(cur.defi, "défi Show attendu (Sons coupés)");
    let avant = (await lireLog(page)).length;
    await page.click("#screen [data-ytdraw]");
    await page.waitForSelector(".gcard.defi-win");
    await page.keyboard.press("Escape");
    check(!(await lireLog(page)).slice(avant).includes("defi-carte"), "Sons coupés : pas de defi-carte : " + JSON.stringify((await lireLog(page)).slice(avant)));
    await goHome(page);
    await page.waitForSelector("#spot");
    await setMode(page, "delire");
    const cur2 = await drawRebond(page, 1);
    check(cur2.rebond && cur2.rebond.type === "cadeau", "cadeau attendu (Sons coupés)");
    await page.waitForSelector("#screen .anno-stage");
    avant = (await lireLog(page)).length;
    await page.click("#screen [data-gcadeau]");
    await until(async () => (await partyOf(page)).cur.rebond.to, 3000, "bénéficiaire choisi (Sons coupés)");
    check(!(await lireLog(page)).slice(avant).includes("choix"), "Sons coupés : pas de choix : " + JSON.stringify((await lireLog(page)).slice(avant)));
    await page.evaluate(() => {
      const p = {
        people: [{ id: "me", kind: "me", name: "Alex" }, { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" }],
        round: ["me", "g1"], done: [], cur: null, seen: [], source: "cats", pls: [], started: new Date().toISOString(),
        game: { mode: "show", scores: { me: 20, g1: 10 }, jokers: { me: ["autre"], g1: ["autre"] }, defis: [], last: "normal", seenDefis: { scene: [], delire: [] }, nb: 2, tours: 3, tour: 2, lastSaid: false },
      };
      localStorage.setItem("karaoke-party", JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector(".ask.last-tour", { timeout: 3000 });
    const log = await lireLog(page);
    check(!["defi-carte", "dernier-tour", "choix", "podium-3e", "podium-2e", "applaudissements-1", "applaudissements-2", "ovation"].some((x) => log.includes(x)), "Sons coupés : dernier-tour absent : " + JSON.stringify(log));
    await ctx.close();
  }
  {
    const { ctx, page } = await newPhone(base, SEED, null, { reducedMotion: "no-preference" });
    await addGuests(page, ["Léa", "Tom"]);
    await page.click("#snd-fx");
    await page.clock.install();
    await openPodium(page, true);
    await page.waitForSelector("#gpodium.pod-playing");
    await page.clock.fastForward(18000);
    const log = await lireLog(page);
    check(!["podium-3e", "podium-2e", "applaudissements-1", "applaudissements-2", "ovation"].some((x) => log.includes(x)),
      "Sons coupés : aucun son d'entrée, applaudissement ni ovation du podium : " + JSON.stringify(log));
    await ctx.close();
  }
});

test("Compte : Télé, Bienvenue ! — « Plus tard » et « C'est parti » ferment #tvprof", async ({ base }) => {
  const loginTv = async (page, email) => {
    await tab(page, "reglages");
    await page.waitForSelector("#tvprof:not([hidden])");
    await page.keyboard.press("Enter");
    await page.waitForSelector('#tvprof [data-tvproflogin="email"]');
    await page.evaluate(([e, p]) => { document.querySelector("#acc-email").value = e; document.querySelector("#acc-pass").value = p; document.querySelector("#acc-submit").click(); }, [email, PASS]);
    await page.waitForSelector("#tvprof [data-tvpropeditrow]", { timeout: 15000 });
  };
  // 1) « Plus tard » : le premier écran Bienvenue se ferme entièrement, sans enregistrer de profil
  const A = await newPhone(base, SEED);
  await signUp(A.page, "bien1@exemple.fr", PASS, true);
  await waitOn(A.page, 15000, "compte bien1 créé");
  const T1 = await newPhone(base + "?tv=1", null, null, { viewport: { width: 960, height: 540 } });
  await loginTv(T1.page, "bien1@exemple.fr");
  const w1 = await T1.page.evaluate(() => ({ title: document.querySelector("#tvprof .tvprof-title").innerText, save: document.querySelector("#tvprof [data-tvpeditsave]").innerText.trim(), cancel: document.querySelector("#tvprof [data-tvpeditcancel]").innerText.trim(), headerOn: !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert, bgInert: document.querySelector("#v-reglages").inert && document.querySelector("#screen").inert, sheet: document.querySelector("#sheet").hidden }));
  check(w1.title === "Bienvenue !" && w1.save === "C'est parti" && w1.cancel === "Plus tard" && w1.headerOn && w1.bgInert && w1.sheet, "écran Bienvenue télé attendu (C'est parti / Plus tard, bandeau actif, fond inerte, sans #sheet) : " + JSON.stringify(w1));
  await T1.page.click("#tvprof [data-tvpeditcancel]");
  await until(() => T1.page.locator("#tvprof").isHidden(), 4000, "« Plus tard » ferme #tvprof");
  const closed1 = await T1.page.evaluate(() => ({ tvprof: document.querySelector("#tvprof").hidden, sheet: document.querySelector("#sheet").hidden, bg: !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert && !document.querySelector("#v-reglages").inert && !document.querySelector("#screen").inert, focusBack: !!document.querySelector("#t-tirage") }));
  check(closed1.tvprof && closed1.sheet && closed1.bg, "« Plus tard » ferme #tvprof et réactive le fond : " + JSON.stringify(closed1));
  const uidA = await uidOf(T1.page);
  check((await rawDoc("profils/" + uidA)) === null, "« Plus tard » n'enregistre pas de profil");
  await T1.ctx.close(); await A.ctx.close();
  // 2) « C'est parti » : choisit un avatar puis enregistre et ferme #tvprof
  const B = await newPhone(base, SEED);
  await signUp(B.page, "bien2@exemple.fr", PASS, true);
  await waitOn(B.page, 15000, "compte bien2 créé");
  const T2 = await newPhone(base + "?tv=1", null, null, { viewport: { width: 960, height: 540 } });
  await loginTv(T2.page, "bien2@exemple.fr");
  await T2.page.keyboard.press("ArrowDown");
  await T2.page.waitForSelector("#tvprof [data-tvpeditav]");
  await T2.page.keyboard.press("ArrowRight");
  await T2.page.keyboard.press("Enter");
  const picked = await T2.page.evaluate(() => { const b = document.querySelector('#tvprof [data-tvpeditav][aria-pressed="true"]'); return b && b.dataset.tvpeditav; });
  await T2.page.click("#tvprof [data-tvpeditsave]");
  await until(() => T2.page.locator("#tvprof").isHidden(), 8000, "« C'est parti » ferme #tvprof");
  const uidB = await uidOf(T2.page);
  const profB = await rawDoc("profils/" + uidB);
  check(profB && profB.pseudo === "bien2" && profB.avatar === picked && await T2.page.evaluate(() => document.querySelector("#sheet").hidden && !document.querySelector("header.top").inert && !document.querySelector("nav.tabs").inert && !document.querySelector("#v-reglages").inert), "« C'est parti » enregistre le profil et ferme #tvprof : " + JSON.stringify({ pseudo: profB && profB.pseudo, avatar: profB && profB.avatar, picked }));
  await T2.ctx.close(); await B.ctx.close();
});

if (process.env.KARA_SHOTS) test("Compte : captures d'écran (KARA_SHOTS)", async ({ base }) => {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const shot = async (page, name) => {
    await page.evaluate(() => { const t = document.querySelector("#toast"); if (t) t.hidden = true; });
    await page.waitForTimeout(220);
    await page.screenshot({ path: path.join(SHOTS_DIR, name) });
    console.log("    capture : " + name);
  };
  // comptes de démonstration : RastaBebar (A), Lea (amie, 6 chansons), Julie (demande reçue), Marc (demande envoyée)
  const A = await newPhone(base, { s1: SEED.s1 });
  await signUp(A.page, "rasta@exemple.fr", PASS, true);
  await waitOn(A.page, 15000, "compte A créé");
  await welcome(A.page, "RastaBebar", "renard");
  const Lea = await newPhone(base, SEED);
  await signUp(Lea.page, "lea@exemple.fr", PASS, true);
  await waitOn(Lea.page, 15000, "compte Lea créé");
  await welcome(Lea.page, "Lea", "chat");
  const Julie = await newPhone(base, null);
  await signUp(Julie.page, "julie@exemple.fr", PASS, true);
  await waitOn(Julie.page, 15000, "compte Julie créé");
  await welcome(Julie.page, "Julie", "chouette");
  const Marc = await newPhone(base, null);
  await signUp(Marc.page, "marc@exemple.fr", PASS, true);
  await waitOn(Marc.page, 15000, "compte Marc créé");
  await welcome(Marc.page, "Marc", "licorne");
  // A et Lea amis
  await A.page.click('#prof-side [data-psec="amis"]');
  await A.page.fill("#am-q", "lea");
  await until(async () => (await A.page.locator("#am-res [data-amadd]").count()) === 1, 8000, "recherche Lea");
  await A.page.click("#am-res [data-amadd]");
  await until(async () => (await A.page.locator("#am-body [data-amcancel]").count()) === 1, 8000, "demande vers Lea");
  await until(() => Lea.page.locator("#t-profil.dot").count(), 10000, "pastille Lea");
  await Lea.page.click('#prof-side [data-psec="amis"]');
  await Lea.page.click("#am-body [data-amacc]");
  await until(async () => (await A.page.locator("#am-body [data-amopen]").count()) === 1, 10000, "Lea amie chez A");
  // Julie envoie une demande à A
  await Julie.page.click('#prof-side [data-psec="amis"]');
  await Julie.page.fill("#am-q", "rasta");
  await until(async () => (await Julie.page.locator("#am-res [data-amadd]").count()) === 1, 8000, "recherche A");
  await Julie.page.click("#am-res [data-amadd]");
  await until(async () => (await A.page.locator("#am-body [data-amref]").count()) === 1, 10000, "demande reçue de Julie");
  // A envoie une demande à Marc
  await A.page.fill("#am-q", "marc");
  await until(async () => (await A.page.locator("#am-res [data-amadd]").count()) === 1, 8000, "recherche Marc");
  await A.page.click("#am-res [data-amadd]");
  await until(async () => (await A.page.locator("#am-body [data-amcancel]").count()) === 1, 8000, "demande envoyée à Marc");
  await A.ctx.close();
  await Lea.ctx.close();
  await Julie.ctx.close();
  await Marc.ctx.close();
  // Bienvenue (compte tout neuf) en 390×844 et 1280×800
  for (const [w, h, suffix, email] of [[390, 844, "390x844", "bienvenue-tel@exemple.fr"], [1280, 800, "1280x800", "bienvenue-pc@exemple.fr"]]) {
    const W = await newPhone(base, null, null, { viewport: { width: w, height: h } });
    await signUp(W.page, email, PASS, true);
    await waitOn(W.page, 15000, "compte Bienvenue " + suffix);
    await until(() => W.page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet-box").dataset.kind === "profile"), 10000, "Bienvenue " + suffix);
    await shot(W.page, `bienvenue-${suffix}.png`);
    await W.ctx.close();
  }
  // Profil connecté, Modifier le profil, Amis, Chansons d'un ami, fenêtre Retirer, Importer, Playlist YouTube, À propos, Options développeur, Bandeau d'aperçu
  for (const [w, h, suffix] of [[390, 844, "390x844"], [1280, 800, "1280x800"]]) {
    const S = await newPhone(base, null, { ytToken: "jeton-test" }, { viewport: { width: w, height: h } });
    await S.ctx.route("https://www.googleapis.com/youtube/v3/**", (route) => {
      const u = new URL(route.request().url());
      let d = { items: [] };
      if (u.pathname.endsWith("/channels")) d = { items: [{ contentDetails: { relatedPlaylists: { likes: "LLtest" } } }] };
      else if (u.pathname.endsWith("/playlists")) d = { items: [
        { id: "PL80", snippet: { title: "Karaoké 80" }, contentDetails: { itemCount: 24 } },
        { id: "PLfr", snippet: { title: "Chansons françaises" }, contentDetails: { itemCount: 38 } },
        { id: "PLdisco", snippet: { title: "Soirée disco" }, contentDetails: { itemCount: 29 } },
      ] };
      route.fulfill({ contentType: "application/json", body: JSON.stringify(d) });
    });
    await S.page.evaluate(() => localStorage.setItem("karaoke-ytpl", JSON.stringify([{ id: "PL80", name: "Karaoké 80", at: "2026-12-19" }, { id: "PLfr", name: "Chansons françaises", at: "2026-12-18" }])));
    await S.page.reload();
    await S.page.waitForSelector("#screen");
    await signUp(S.page, "rasta@exemple.fr", PASS, false);
    await waitOn(S.page, 15000, "compte A connecté " + suffix);
    await until(async () => (await S.page.locator("#acc-name:visible").innerText()) === "RastaBebar", 10000, "profil A affiché " + suffix);
    await until(async () => Object.keys(await songsOf(S.page)).length === 1, 15000, "chanson de A " + suffix);
    await S.page.waitForTimeout(400);
    await shot(S.page, `profil-${suffix}.png`);
    await S.page.locator("#acc-prof:visible").click();
    await S.page.waitForSelector('#sheet-box[data-kind="profile"]');
    await S.page.waitForTimeout(300);
    await shot(S.page, `modifier-profil-${suffix}.png`);
    await S.page.click('#sheet-box .shead2 [data-close]');
    await until(() => S.page.locator("#sheet").isHidden(), 4000, "feuille profil fermée");
    if (w < 1024) await S.page.click('#prof-side [data-psec="amis"]');
    await until(async () => (await S.page.locator("#am-body [data-amref]").count()) === 1 && (await S.page.locator("#am-body [data-amopen]").count()) === 1 && (await S.page.locator("#am-body [data-amcancel]").count()) === 1, 12000, "Amis complets " + suffix);
    await S.page.evaluate(() => { const m = document.querySelector("#am-msg"); if (m) m.textContent = ""; });
    await shot(S.page, `amis-${suffix}.png`);
    await S.page.click("#am-body [data-amopen]");
    await until(async () => (await S.page.locator("#fr-list li").count()) === 6, 10000, "chansons de Lea " + suffix);
    await S.page.waitForTimeout(300);
    await shot(S.page, `chansons-ami-${suffix}.png`);
    await S.page.click("#sheet-box [data-unfriend]");
    await S.page.waitForSelector(".ask");
    await shot(S.page, `retirer-${suffix}.png`);
    await S.page.click('.ask [data-ask="0"]');
    await S.page.waitForTimeout(250);
    await S.page.click('#sheet-box .shead2 [data-close]');
    await until(() => S.page.locator("#sheet").isHidden(), 4000, "feuille ami fermée");
    if (w < 1024) {
      await S.page.click("#prof-amis [data-pback]");
      await until(() => S.page.locator("#prof-side .sect").first().isVisible(), 4000, "retour accueil Profil");
    }
    // Importer
    if (w < 1024) await S.page.click('#prof-side [data-psec="importer"]');
    await S.page.waitForSelector("#prof-sec-importer:not([hidden])");
    await until(async () => /Karaoké 80/.test(await S.page.locator("#yt-saved").innerText()), 5000, "playlists importées visibles");
    await shot(S.page, `importer-${suffix}.png`);
    // Playlist YouTube
    await S.page.click("#imp-yt");
    await S.page.waitForSelector('#sheet-box[data-kind="ytpl"] [data-ytimp]');
    await S.page.waitForTimeout(300);
    await shot(S.page, `playlist-youtube-${suffix}.png`);
    await S.page.click('#sheet-box .shead2 [data-close]');
    await until(() => S.page.locator("#sheet").isHidden(), 4000, "feuille playlists fermée");
    if (w < 1024) {
      await S.page.click("#prof-sec-importer [data-pback]");
      await until(() => S.page.locator("#prof-side .sect").first().isVisible(), 4000, "retour accueil Profil après Importer");
    }
    // À propos
    if (w < 1024) await S.page.click('#prof-side [data-psec="apropos"]');
    await S.page.waitForSelector("#prof-sec-apropos:not([hidden])");
    await S.page.waitForTimeout(300);
    await shot(S.page, `a-propos-${suffix}.png`);
    // Options développeur : 7 appuis sur la ligne Version
    for (let i = 0; i < 7; i++) await S.page.click("#ver-line");
    if (w < 1024) {
      await until(async () => (await S.page.locator('#prof-side [data-psec="dev"]').count()) === 1, 3000, "options développeur révélées " + suffix);
      await S.page.click("#prof-sec-apropos [data-pback]");
      await S.page.click('#prof-side [data-psec="dev"]');
    } else {
      await until(async () => await S.page.locator("#prof-sec-dev").isVisible(), 3000, "options développeur révélées " + suffix);
    }
    await S.page.waitForSelector("#prof-sec-dev:not([hidden])");
    await S.page.waitForTimeout(300);
    await shot(S.page, `options-developpeur-${suffix}.png`);
    // Bandeau d'aperçu sur l'accueil du Tirage
    await S.page.click("#t-tirage");
    await S.page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; });
    await S.page.waitForTimeout(350);
    await shot(S.page, `bandeau-apercu-${suffix}.png`);
    await S.ctx.close();
  }
  // Télé 960×540 (?tv=1)
  const TV = await newPhone(base + "?tv=1", null, null, { viewport: { width: 960, height: 540 } });
  await tab(TV.page, "reglages");
  await TV.page.waitForSelector("#tvprof:not([hidden])");
  await TV.page.keyboard.press("Enter");
  await TV.page.waitForSelector('#tvprof [data-tvproflogin="email"]');
  await TV.page.evaluate(([e, p]) => { document.querySelector("#acc-email").value = e; document.querySelector("#acc-pass").value = p; document.querySelector("#acc-submit").click(); }, ["rasta@exemple.fr", PASS]);
  await until(() => TV.page.evaluate(() => document.querySelector("#t-profil").classList.contains("has-av")), 15000, "compte A sur la télé");
  await until(async () => Object.values(await songsOf(TV.page)).length === 1, 15000, "chanson de A sur la télé");
  await until(async () => /^Compte/.test(await TV.page.locator('#tvprof [data-tvprofrow="compte"]').innerText()), 8000, "profil télé");
  await until(() => TV.page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "compte"), 4000, "focus Compte télé");
  await shot(TV.page, "profil-tv-960x540.png");
  // Importer sur la télé : écran playlist YouTube (connexion)
  await TV.page.keyboard.press("ArrowDown");
  await TV.page.keyboard.press("ArrowDown");
  await until(() => TV.page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "donnees"), 3000, "focus sur Importer");
  await TV.page.keyboard.press("Enter");
  await TV.page.waitForSelector("#tvprof.tvyt .tvs-body");
  await until(async () => /Importer une playlist YouTube/.test(await TV.page.locator("#tvprof .tvprof-title").innerText()) && /Autoriser l'accès à YouTube/.test(await TV.page.locator("#tvprof .tvs-left").innerText()), 3000, "écran Importer une playlist YouTube sur télé");
  await shot(TV.page, "importer-tv-960x540.png");
  await TV.page.keyboard.press("Escape");
  await until(() => TV.page.evaluate(() => document.activeElement && document.activeElement.dataset.tvprofrow === "donnees"), 3000, "focus Importer après fermeture");
  await TV.page.keyboard.press("ArrowUp");
  await TV.page.keyboard.press("Enter");
  await until(async () => (await TV.page.locator("#tvprof [data-tvamwho]").count()) === 2, 10000, "Amis télé");
  await TV.page.keyboard.press("Enter");
  await TV.page.waitForSelector("#tvprof [data-tvampick]");
  await shot(TV.page, "amis-tv-960x540.png");
  await TV.page.keyboard.press("ArrowLeft");
  await TV.page.keyboard.press("ArrowDown");
  await until(() => TV.page.evaluate(() => { const a = document.activeElement; return !!(a && a.dataset && a.dataset.tvamwho && a.dataset.tvamwho.indexOf("fr:") === 0); }), 3000, "focus sur Lea");
  await TV.page.keyboard.press("Enter");
  await TV.page.waitForSelector("#tvprof [data-tvampick]");
  await TV.page.keyboard.press("Enter");
  await TV.page.waitForSelector("#tvprof .tvfriend .tvfrow");
  await TV.page.waitForTimeout(600);
  await shot(TV.page, "chansons-ami-tv-960x540.png");
  await TV.ctx.close();
});

// ---------- Choix des vérifications (KARA_ONLY / KARA_LIST / KARA_SHARD) ----------
// KARA_ONLY="Disco,Soirée" : ne garde que les vérifications dont le nom contient un des morceaux
// (sans tenir compte des majuscules ni des accents). Absent ou vide : toutes les vérifications.
const sansAccent = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const morceaux = (process.env.KARA_ONLY || "").split(",").map((s) => sansAccent(s.trim())).filter(Boolean);
let retenus = TESTS;
if (morceaux.length) {
  retenus = TESTS.filter((t) => {
    const n = sansAccent(t.name);
    return morceaux.some((m) => n.includes(m));
  });
  if (!retenus.length) {
    const prefixes = [...new Set(TESTS.map((t) => t.name.split(" : ")[0]))];
    console.error(`Aucune vérification ne correspond à KARA_ONLY="${process.env.KARA_ONLY}".\nPréfixes existants : ${prefixes.join(", ")}`);
    process.exit(1);
  }
}
// L'émulateur Firebase (port 8080/9099) n'est nécessaire qu'aux vérifications qui créent ou lisent un
// compte en ligne : celles dont le nom commence par « Compte » et, par prudence, toute vérification dont
// le code appelle un outil qui parle à l'émulateur. En cas de doute, elle compte comme en ayant besoin.
const OUTILS_EMU = /\b(signUp|welcome|waitOn|uidOf|onlineSongs|rawDoc|resetEmulators)\s*\(/;
const aBesoinEmu = (t) => t.name.startsWith("Compte") || OUTILS_EMU.test(Function.prototype.toString.call(t.fn));

// KARA_SHARD="i/n" : ne garde que le groupe i sur n des vérifications retenues (après KARA_ONLY).
// Répartition lisible : toutes celles qui ont besoin de l'émulateur Firebase (ports fixes) sont dans
// le groupe 1 ; les autres sont réparties dans les groupes 1, 2 et 3 par la table ci-dessous,
// équilibrée d'après les durées mesurées (le groupe 1 reçoit moins de tests en plus pour compenser
// le démarrage de l'émulateur et les tests de comptes). Une vérification absente de la table tombe
// dans le groupe par défaut (groupe 2), sans être oubliée. Pour un n différent de 3, le numéro de
// groupe de la table est ramené dans 1..n.
const SHARD_GROUPES = {
  1: [
    "Fiche chanson : enregistrement automatique, Annuler, Exclure du tirage, suppression Oui / Non",
    "Animation du tirage : un appui ou une touche la passe tout de suite",
    "Tours : fin automatique après 3 tours",
    "Fiche chanson : l'ambiance proposée en arrière-plan ne coupe pas la saisie en cours",
    "Mes chansons : recherche unifiée, « Déjà là » et ajout depuis la recherche",
    "Jeu : règle « pas deux spéciales d'affilée » en Show, désactivable ; Options développeur « Réglages du jeu »",
    "Avatars : Points gagnés, chant à chaque page puis retour au repos",
    "Jeu : rebondissements — l'annonce plein écran remplace le résultat tant que le rebond n'est pas réglé, puis « Lancer la vidéo »",
    "Lecteur : défi 4 s synchrone avec la barre — PC fenêtre (bande toujours visible)",
    "Playlists Deezer : fenêtre Playlists, ambiance, ajout, recherche, retour aux réglages",
    "Complétion iTunes : le genre Variété française donne la langue française sans écraser un choix à la main",
    "Jeu : carte « Défi réussi ? » — Raté sans +20 ni joker, Échap ne ferme pas, Bouclier aucune carte",
    "Lecteur : recherche YouTube et messages d'erreur selon la réponse",
    "Tours : changement de durée après un tour fini",
    "Jeu : « Défi réussi ? » — remise à zéro de la soirée pendant la carte : aucun crédit, aucune carte au redémarrage",
    "Mes chansons : les idées d'artistes sont mises en cache et ne relancent pas iTunes au 2e affichage",
    "Jeu : points (chanter, découverte), carte avant la vidéo, carte « Défi réussi ? » à la fermeture du lecteur, joker gagné",
    "Jeu : « Défi réussi ? » — chœur, une seule carte et tous les chanteurs crédités",
    "Tours : passer son tour compte",
    "Jeu : mode Tranquille — 1 joker Autre chanson puis plus de bouton, aucun point, pas de podium",
    "Filtres du tirage et du catalogue indépendants ; ambiance par la roue ; difficulté dans les filtres avancés",
    "Jeu : roue et annonces — aucun confetti dans le lecteur, rappel du défi discret",
    "Jeu : podium (#33) — bonus courage ajouté une seule fois, podium rouvert après rechargement",
    "Tirage : chaque chanson sort une fois avant de revenir",
    "Jeu : blind test (#33) — la pastille revient à un état neutre « Extrait terminé » à la fin des 10 s",
    "Jeu : Terminer la soirée — podium avec bonus courage, puis tout repart à zéro",
    "Extrait audio : coupé quand on change d'onglet",
    "Jeu : carte défi (#33) — pastille selon le mode, Bouclier seulement avec le joker, Échap revient au résultat",
    "Profil PC : chiffres et non connecté",
    "Sauvegarde : le champ linkMine (lien choisi à la main) est gardé",
    "Jeu : vol de joker dont la cible n'est plus une participante — chanson normale, annonce jamais bloquée",
    "Jeu : seul, « Autre chanson » garde le comportement d'avant #32 (pas de pioche dans tout le pool)",
    "Mode télé : jokers (#33) — focus sur la première carte, Retour ferme, OK utilise",
    "Ordinateur étroit (900 px) : la fiche reste une feuille",
    "Mémoire pleine : l'appli prévient au lieu de perdre en silence",
    "Télé : Profil en liste + choix, focus et Retour",
    "Fiche chanson : langue modifiable en pilule (téléphone et PC), sans mode développeur",
    "Télé : Filtres du tirage depuis les Réglages (compteurs, Favoris, retour)",
    "Télé : classement à 4, 6 et 8 participants, puis 7 premiers + « + N autres » au-delà",
    "Télé : Réglages du tirage avec 6 et 8 participants tiennent sans défiler",
    "Télé : Mes chansons — cœur dans la ligne, dans le cadre jaune",
    "Son : bruitages du tirage",
    "Son : pas d'extrait pendant la carte défi ni l'annonce",
    "Compte : Télé, Bienvenue ! — « Plus tard » et « C'est parti » ferment #tvprof",
    "Compte : création, envoi du catalogue, deuxième appareil, mises à jour en direct",
    "Compte : connexion Google native dans l'appli Android",
    "Compte : la connexion reste après réouverture, et l'e-mail déjà pris est signalé",
    "Compte : sans mise à jour en direct, la synchronisation marche quand même",
    "Compte : pseudo unique, avatar, amis, catalogue d'un ami",
    "Compte : Bienvenue une fois, grille 15 + 8, cadrage Annuler / Utiliser",
    "Compte : Amis, demandes Accepter, Refuser, Annuler",
    "Compte : personne ne peut lire le catalogue d'un autre",
    "Compte : chargement des chansons (ligne et lignes grises) avant la première réponse du compte",
    "Compte : bandeau hors ligne au-dessus de la liste, sans la bloquer",
    "Compte : accueil du Profil connecté et déconnexion Oui / Non",
    "Compte : PC 1280×800, Profil en une page en cartes, Amis en grille",
    "Compte : Télé, Amis et chansons d'un ami (focus, OK sur Ajouter, Retour)",
  ],
  2: [
    "Disco : icônes seules à l'endroit, dans leur quartier, couleurs alternées",
    "Mode télé : lecteur, rideaux Prêt ?/En pause/Bravo !, menu et télécommande",
    "Lecteur : téléphone paysage, ordinateur (plusieurs tailles), ampoules et mouvement réduit",
    "Vidéo karaoké : « Tourne ton téléphone », paysage, Autre vidéo, comptage aux deux tiers, rideau Bravo",
    "Profil : Options développeur cachées (7 appuis sur Version), aperçu et masquer",
    "Disco : grand groupe, nom complet à midi et deux ambiances disponibles",
    "Mode télé : écran de démarrage et saisie (dictée, puis clavier de secours)",
    "Lecteur : deux vidéos illisibles ne bouclent pas (fenêtre « Pas de vidéo »), appui manuel sans autre vidéo = simple message",
    "Mode télé : carte « Défi réussi ? » — focus sur « Réussi », Retour ne ferme pas, OK répond",
    "Lecteur : barre et défi 4 s synchrones — PC plein écran",
    "Lecteur : barre et défi 4 s synchrones — télé",
    "Jeu : rebondissements — Blind test, Roue de la fortune, Vol de joker",
    "Lecteur : barre et défi 4 s synchrones — téléphone couché",
    "Jeu : joker « Au choix » garde le défi et le rebondissement de la chanson remplacée",
    "Tours : 5 tours et changement en cours",
    "Jeu : jokers — Autre chanson, Au choix, Appel à un ami, Bouclier",
    "Accueil du Tirage : classement de la soirée, « Réglages du tirage » visible au-dessus des onglets (téléphone)",
    "Import d'une playlist YouTube du compte Google",
    "Jeu : carte « Défi réussi ? » — duo, une seule réponse pour les deux chanteurs",
    "Jeu : retirer une personne jusqu'à 1 garde party.game (jeu ignoré seul, repris à plusieurs)",
    "Lecteur ordinateur : titre et artiste non tronqués, avatar de la pastille lisible, fenêtre étroite en PC",
    "Lecteur : barre de défilement (#63) — temps, clic au milieu, clavier, saut sans comptage",
    "Accueil du Tirage : aucun défilement vertical sur téléphone",
    "Tours : Tranquille sans limite",
    "Lecteur : un rapport de temps antérieur à un saut de la barre ne fait pas compter la chanson",
    "« Pas de vidéo pour cette chanson » : fenêtre, chanson exclue, autre tirage pour la même personne",
    "Vidéos karaoké : vidéos non intégrables ou bloquées écartées, mémoire des chaînes",
    "Jeu : roue de la fortune — chances pondérées (+5 30 %, +10 25 %, +20 5 %, Joker 10 %, Perdu 30 %)",
    "Vidéo karaoké obligatoire : clips et lives refusés, 2e recherche pour un karaoké, sinon « Pas de vidéo »",
    "Avatars animaux : 15 animaux, anciens identifiants remplacés, ids SVG uniques",
    "Sauvegarde : le champ « Exclure du tirage » est gardé",
    "L'appli s'ouvre aussi en fichier, sans serveur",
    "Profil : accueil non connecté, écran Connexion et retour",
    "Import : infos des chansons",
    "Langue : titres clairs, artistes Deezer et revue des langues",
    "Télé : Importer une playlist YouTube — connexion, liste, import, mise à jour, carte",
    "Télé : Qui chante ? — retirer, ajouter un invité par la saisie",
    "Son : réglages enregistrés",
    "Son : musique",
    "Mode télé : accueil, réglages en liste + choix, résultat",
    "Résultat du tirage : pastille, pochette en ampoules, actions (ni Chanté, ni étiquettes)",
    "Mes chansons : Idées pour vous en une seule liste, sans mode, idée masquée",
    "Roue des ambiances : pool sans ambiance tiré dans tout le pool (pas de secteur dé)",
    "Mes chansons : état vide et « Voir les idées »",
  ],
  3: [
    "Lecteur : plein écran PC (barre dans la vidéo, sans bouton ⛶), ampoules et bande à plusieurs tailles",
    "Soirée : participants, chacun son tour, pas de répétition, ambiance, historique",
    "Jeu : podium — passer la cérémonie coupe le son, rechargement sans animation",
    "Mode télé : lecteur à 1812×895 — cadre entier, barre à chaque touche, aucun élément parasite",
    "Lecteur : « Autre vidéo » choisit la suivante (+ message), vidéo illisible sautée, 2e recherche puis retour à la première, télé OK",
    "Jeu : rebondissements — Chanson mystère, Le cadeau, Relais, Tous en chœur",
    "Jeu : défis sans doublon, liste Scène en Show et Délire en Délire, liste qui repart",
    "Jeu : écran Points gagnés (#33) — fermeture automatique, joker perdu à 3, jamais pendant la vidéo",
    "Jeu : fréquences — un seul hasard par chanson, rebond 1/5 puis défi 1/4 en Show, rebond 1/6 en Délire",
    "Import d'une liste CSV + infos iTunes + pochette absente",
    "Ordinateur : aucune barre de défilement de page (accueil et Mes chansons, avec et sans bandeau d'aperçu)",
    "Vidéos karaoké (#87) : lien d'une chanson non choisi vérifié (clip ignoré, karaoké joué), linkMine respecté, résultat gardé",
    "Jeu : gBtTimer annulé quand on désigne le gagnant ou qu'on quitte la soirée (plus de message « Extrait terminé »)",
    "Jeu : chanson abandonnée avant la vidéo (Autre chanson, Pas de version karaoké) — défi et vol sans effet",
    "Télé : recherche en deux colonnes",
    "Mode télé : Mes chansons en liste + fiche en deux colonnes, filtres et recherche",
    "Lecteur : téléphone plein écran, cadre d'ampoules sur tout l'écran et vidéo 16:9 centrée (844×390, 915×412, 932×430, 780×360)",
    "Vidéos karaoké (#87) : anciennes entrées de karaoke-yt2 refiltrées (pick Topic remplacé, choix à la main gardé, liste vide = recherche)",
    "Tours : rechargement au milieu du dernier tour",
    "Jeu : « Défi réussi ? » — rechargement pendant la carte : la carte revient, +20 et un joker une seule fois",
    "Jeu : podium (#33) — 2 participants puis plus de 3 (4e et 5e en lignes dessous)",
    "Jeu : jokers — plafond de 3 en main, aucun joker gagné en plus par défi, nouvel invité = 1 joker",
    "Jeu : carte défi (#33) — plus de carte ni de Bouclier une fois la vidéo vraiment démarrée",
    "Jeu : blind test et mystère masquent titre, artiste, pochette et « Ajouter à mes chansons » (hors catalogue) ; mystère révélé au vrai démarrage",
    "Réglages du tirage : cartes de mode sans débordement (390 et 360) et fenêtre PC à la taille du contenu",
    "Vidéos karaoké : 2e recherche « karaoke version », maximum 2, échec mémorisé 30 jours et message KaraFun",
    "Ordinateur : Mes chansons en deux volets, fiche à droite sans feuille, ambiance enregistrée",
    "Sauvegarde puis restauration : rien ne change",
    "Mode télé : Options développeur (7 appuis sur À propos) et Réglages du jeu à la télécommande",
    "Mode télé : agrandissement automatique (1920×1080, 3840×2160) et glissement de la barre à la souris",
    "Options développeur : Vérifier les infos",
    "Télé : Playlists — cocher/décocher, bouton Choisir, retour aux Réglages",
    "Télé : Réglages du tirage tiennent à 960×540, 1893×844 et 1920×1080 (seul, soirée, avec et sans bandeau)",
    "Mode télé : accueil — roulette agrandie et remontée à 960, 1893×844 et 1920 (avec/sans classement et bandeau)",
    "Son : boutons de l'accueil",
    "Son : télé",
    "Son : musique du podium",
    "Son : bruitages des annonces et du podium",
    "Vidéos karaoké (#87) : exemple Good Charlotte — « - Topic », Vocal Guide et Instrumental sans karaoké écartés, secours Funbox/Easy",
    "Jokers et classement : cachés seul, affichés avec party.game",
    "Tours : télé, ligne « Durée de la soirée » au clavier",
    "Mes chansons : filtres en tuiles Ambiance / Difficulté ; retoucher une tuile choisie revient à Au hasard / toutes",
    "Bandeau d'aperçu sur une adresse *.netlify.app",
    "Mode télé : échelle réduite, bandeau d'aperçu compact et état vide sans débordement",
    "Favori depuis la liste du catalogue",
    "Ajout depuis la recherche : langue, année et ambiance remplies, rattrapage et choix manuels intacts",
    "Appli Android : mode TV, pas de bouton Google, bouton retour",
    "Ordinateur (1280×800) : accueil et résultat tiennent à l'écran",
    "Télé : roue et défilé sans barre de défilement",
  ],
};
const SHARD_DEFAUT = 2;
const shardBrut = (process.env.KARA_SHARD || "").trim();
let shard = null;
if (shardBrut) {
  const m = /^(\d+)\/(\d+)$/.exec(shardBrut);
  if (!m || Number(m[1]) < 1 || Number(m[2]) < 1 || Number(m[1]) > Number(m[2])) {
    console.error(`KARA_SHARD="${process.env.KARA_SHARD}" invalide : attend « i/n » avec 1 ≤ i ≤ n (ex. 2/3).`);
    process.exit(1);
  }
  shard = { i: Number(m[1]), n: Number(m[2]) };
  const groupeTable = new Map();
  for (const [g, noms] of Object.entries(SHARD_GROUPES)) for (const nom of noms) groupeTable.set(nom, Number(g));
  retenus = retenus.filter((t) => {
    // L'émulateur Firebase ne peut tourner qu'une fois (ports fixes) : toujours le groupe 1.
    const g = aBesoinEmu(t) ? 1 : groupeTable.get(t.name) || SHARD_DEFAUT;
    return ((g - 1) % shard.n) + 1 === shard.i;
  });
}
if (process.env.KARA_LIST) {
  retenus.forEach((t, i) => console.log(`${i + 1}. ${t.name}`));
  process.exit(0);
}
const avecEmulateur = retenus.some(aBesoinEmu);

// ---------- Lancement ----------
(async () => {
  const stopEmu = avecEmulateur ? await startEmulators() : async () => {};
  const srv = await startServer();
  browser = await chromium.launch();
  let failed = 0;
  console.log("Vérification de Kararoulette\n");
  for (const t of retenus) {
    const before = problems.length;
    const t0 = Date.now();
    try {
      if (t.name.startsWith("Compte")) await resetEmulators();
      await t.fn(srv);
      if (problems.length > before) throw new Error(problems.slice(before).join(" | "));
      console.log(`  ✓ ${t.name}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } catch (e) {
      failed++;
      console.log(`  ✗ ${t.name}\n      → ${e.message}`);
    }
  }
  await browser.close();
  await srv.stop();
  stopEmu();
  console.log(failed ? `\n${failed} vérification(s) en échec sur ${retenus.length}.` : shard ? `\nGroupe ${shard.i}/${shard.n} : ${retenus.length} vérification(s) réussie(s).` : `\nTout est bon : ${retenus.length} vérifications réussies.`);
  if (shard) console.log(`Groupe ${shard.i}/${shard.n} : ${retenus.length} vérifications sur ${TESTS.length}. Ce n'est pas la vérification complète.`);
  else if (retenus.length !== TESTS.length) console.log(`Mode ciblé : ${retenus.length} vérifications sur ${TESTS.length}. Ce n'est pas la vérification complète.`);
  process.exit(failed ? 1 : 0);
})();

