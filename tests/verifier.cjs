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
const { spawn } = require("node:child_process");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright n'est pas installé sur cette machine (npm install -g playwright, puis npx playwright install chromium).");
  process.exit(2);
}

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "site");
const PROJECT = "demo-kararoulette"; // « demo- » : le simulateur fonctionne sans aucun vrai projet Firebase
const FB_DIR = path.join(ROOT, "node_modules", "firebase");
const FB_VER = require(path.join(FB_DIR, "package.json")).version;
const KARA_TEST = { emulator: true, ytKey: "", config: { apiKey: "demo-key", authDomain: PROJECT + ".firebaseapp.com", projectId: PROJECT, appId: "demo" } };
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
  bohemian: [{ trackName: "Bohemian Rhapsody", artistName: "Queen", releaseDate: "1975-10-31T07:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/test/100x100bb.jpg" }],
};

let browser, dzQuota = 0;
const problems = []; // erreurs de la page, toutes vérifications confondues

async function newPhone(base, seed, testOptions) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", acceptDownloads: true, locale: "fr-FR" });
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
    route.fulfill({ contentType: "text/javascript", body: `${cb}(${JSON.stringify(d)})` });
  });
  await ctx.route("https://*.dzcdn.net/**", (route) => route.fulfill({ status: 404, body: "" }));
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
const tab = (page, v) => page.click(v === "reglages" ? "#t-reglages" : `#t-${v}`);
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
  await page.waitForSelector("#screen h2, #screen .spot");
  await ctx.close();
  check(!errs.length, errs.join(" | "));
});

test("Tirage : chaque chanson sort une fois avant de revenir", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  const box = await page.locator("#spot").boundingBox();
  check(box && box.y + box.height <= 844 - 70, "le bouton « Tirer au sort » devrait être visible sans faire défiler");
  // l'extrait de la chanson tirée est cherché sur Deezer et lancé tout seul
  const extraits = [];
  page.on("request", (r) => { if (/dzcdn\.net\/test-extrait/.test(r.url())) extraits.push(r.url()); });
  await page.click("#spot");
  await until(async () => extraits.length > 0, 8000, "extrait de la chanson tirée lancé automatiquement");
  const seen = [];
  for (let i = 0; i < 6; i++) {
    if (i) { await page.click("#screen [data-pdone]"); await page.click("#spot"); }
    seen.push(await page.locator("#screen h2").innerText());
  }
  check(new Set(seen).size === 6, "une chanson est sortie deux fois : " + seen.join(", "));
  await ctx.close();
});

test("« J'ai chanté » compte la chanson", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.click("#spot");
  const t = await page.locator("#screen h2").innerText();
  await page.click("#screen [data-pdone]");
  const s = Object.values(await songsOf(page)).find((x) => x.title === t);
  check(s.sung === (SEED[Object.keys(SEED).find((k) => SEED[k].title === t)].sung || 0) + 1, "le compteur « chantée » n'a pas augmenté");
  check(/^\d{4}-\d\d-\d\d$/.test(s.lastSung || ""), "la date « dernière fois » n'a pas été notée");
  await ctx.close();
});

test("Vidéo karaoké : trouvée, lue dans l'appli, autre choix retenu, lien collé sans clé", async ({ base }) => {
  // faux YouTube : la recherche renvoie 3 vidéos, le lecteur intégré est une page vide
  let searches = 0;
  const fake = async (ctx) => {
    await ctx.route("https://www.googleapis.com/youtube/**", (route) => {
      searches++;
      const v = (id, t, c) => ({ id: { videoId: id }, snippet: { title: t, channelTitle: c } });
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [v("aaaaaaaaaa1", "Chanson live", "Quelqu&#39;un"), v("bbbbbbbbbb2", "Chanson (Karaoke Version)", "Sing King"), v("cccccccccc3", "Chanson karaoké", "Autre")] }) });
    });
    // faux lecteur YouTube : répond à « listening » et aux commandes comme le vrai (messages JSON)
    const FAKE_PLAYER = `<p>vidéo</p><script>
      let st = 1, t = 0, mu = false;
      const send = (o) => parent.postMessage(JSON.stringify(o), "*");
      addEventListener("message", (e) => {
        const d = JSON.parse(e.data);
        if (d.event === "listening") send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: 180, muted: mu } });
        if (d.event === "command") {
          if (d.func === "pauseVideo") st = 2;
          if (d.func === "playVideo") st = 1;
          if (d.func === "seekTo") t = d.args[0];
          if (d.func === "mute") mu = true;
          if (d.func === "unMute") mu = false;
          send({ event: "infoDelivery", info: { playerState: st, currentTime: t, muted: mu } });
        }
      });
    </script>`;
    await ctx.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: FAKE_PLAYER }));
    await ctx.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  };
  const { ctx, page } = await newPhone(base, SEED, { ytKey: "cle-test" });
  await fake(ctx);
  await page.click("#spot");
  const t = await page.locator("#screen h2").innerText();
  await page.click("#screen [data-ytdraw]");
  const src = () => page.locator("#player iframe").getAttribute("src");
  await until(async () => (await page.locator("#player iframe").count()) && /bbbbbbbbbb2/.test(await src()), 8000, "vidéo karaoké de Sing King choisie en premier");
  check(/^https:\/\/www\.youtube-nocookie\.com\/embed\//.test(await src()), "la vidéo n'est pas lue dans l'appli");
  // les commandes de YouTube sont masquées, nos boutons pilotent le lecteur
  check(/controls=0/.test(await src()) && /enablejsapi=1/.test(await src()), "la barre de commandes de YouTube devrait être masquée : " + (await src()));
  await until(async () => (await page.locator("#player .pl-bar").isVisible()) && /0:00 \/ 3:00/.test(await page.locator("#player .pl-time").innerText()), 6000, "barre de commandes de l'appli reliée au lecteur");
  // en lecture : vitre transparente par-dessus la vidéo ; en pause : notre rideau à la place de l'écran de pause de YouTube
  // au lancement, notre rideau « C'est parti ! » cache les boutons que YouTube montre quelques secondes, puis la vitre transparente
  check((await page.locator("#player .pl-cover").getAttribute("data-mode")) === "go", "le rideau « C'est parti ! » devrait cacher le début");
  await until(async () => (await page.locator("#player .pl-cover").getAttribute("data-mode")) === "play", 10000, "vitre transparente après le lancement");
  await page.click('#player .pl-bar [data-yc="play"]');
  await until(async () => (await page.locator('#player .pl-bar [data-yc="play"]').getAttribute("aria-label")) === "Lecture", 3000, "pause par le bouton de l'appli");
  await until(async () => /En pause/.test(await page.locator("#player .pl-cover").innerText()), 3000, "rideau « En pause » par-dessus la vidéo");
  await page.click("#player .pl-cover");
  // après une pause : la vidéo entièrement visible tout de suite (rien ne cache les paroles)
  await until(async () => (await page.locator("#player .pl-cover").getAttribute("data-mode")) === "play", 3000, "vidéo entièrement visible après la reprise");
  await page.click('#player [data-yc="fwd"]');
  await until(async () => /^0:10 /.test(await page.locator("#player .pl-time").innerText()), 3000, "+10 secondes");
  check((await page.locator("#player .pl-cover").getAttribute("data-mode")) === "play", "après un saut de +10 s, la vidéo devrait rester entièrement visible");
  check(!(await page.locator("#player .pl-band").count()), "aucun bandeau ne devrait cacher la vidéo");
  await page.click('#player [data-yc="mute"]');
  await until(async () => (await page.locator('#player [data-yc="mute"]').getAttribute("aria-label")) === "Remettre le son", 3000, "son coupé");
  // grande vidéo : toute la largeur du téléphone, et presque tout l'écran sur un ordinateur
  let vw = (await page.locator("#player iframe").boundingBox()).width;
  check(vw >= 350, "la vidéo devrait prendre presque toute la largeur du téléphone : " + vw);
  await page.setViewportSize({ width: 1280, height: 800 });
  vw = (await page.locator("#player iframe").boundingBox()).width;
  check(vw >= 780, "sur ordinateur, la vidéo devrait être grande : " + vw);
  await page.setViewportSize({ width: 390, height: 844 });
  check(await page.locator("#player [data-ytfull]").isVisible(), "bouton « Plein écran » absent");
  check(!(await page.locator("#player [data-ytkey]").count()), "les boutons « Plus grave / Plus aigu » devraient avoir disparu");
  const done = await page.locator("#player [data-ytdone]").boundingBox();
  check(done && done.y + done.height <= 844, "« J'ai chanté » devrait être visible sans faire défiler");
  await page.click("#player [data-ytmore]");
  await page.click('#player [data-ytpick="cccccccccc3"]');
  await until(async () => /cccccccccc3/.test(await src()), 3000, "autre vidéo lue");
  let s = Object.values(await songsOf(page)).find((x) => x.title === t);
  check(/cccccccccc3/.test(s.link), "la vidéo choisie n'est pas retenue pour la chanson : " + s.link);
  await page.click("#player [data-ytdone]");
  check(await page.locator("#player").isHidden(), "le lecteur devrait se fermer après « J'ai chanté »");
  s = Object.values(await songsOf(page)).find((x) => x.title === t);
  const seedSung = Object.values(SEED).find((x) => x.title === t).sung || 0;
  check(s.sung === seedSung + 1, "« J'ai chanté » dans le lecteur n'a pas compté la chanson");
  // la même chanson rouverte : la vidéo retenue revient, sans nouvelle recherche
  const id = Object.keys(await songsOf(page)).find((k) => SEED[k] && SEED[k].title === t);
  await tab(page, "catalogue");
  await page.click(`#list button[data-id="${id}"]`);
  await page.click(`#sheet [data-yt="${id}"]`);
  await until(async () => /cccccccccc3/.test((await src()) || ""), 3000, "vidéo retenue relue");
  check(searches === 1, "recherche YouTube relancée inutilement : " + searches);
  await page.keyboard.press("Escape");
  check(await page.locator("#player").isHidden(), "Échap devrait fermer le lecteur");
  await ctx.close();
  // sans clé : on colle le lien
  const B = await newPhone(base, SEED);
  await fake(B.ctx);
  await tab(B.page, "catalogue");
  await B.page.click('#list button[data-id="s3"]');
  await B.page.click('#sheet [data-yt="s3"]');
  check(await B.page.locator("#player .pl-empty").isVisible(), "sans clé, le lecteur devrait proposer de coller un lien");
  await B.page.fill("#pl-url", "pas un lien");
  await B.page.click("#player [data-ytlink]");
  check(/pas une vidéo YouTube/.test(await B.page.locator("#player .msg").innerText()), "un mauvais lien devrait être refusé");
  await B.page.fill("#pl-url", "https://youtu.be/dddddddddd4?si=abc");
  await B.page.click("#player [data-ytlink]");
  await until(async () => /dddddddddd4/.test((await B.page.locator("#player iframe").getAttribute("src")) || ""), 3000, "lien collé lu");
  check((await songsOf(B.page)).s3.link === "https://www.youtube.com/watch?v=dddddddddd4", "le lien collé n'est pas retenu");
  check(searches === 1, "sans clé, aucune recherche YouTube ne devrait partir (" + searches + " recherches au total)");
  await B.ctx.close();
});

test("Filtres du tirage et du catalogue indépendants", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.click('[data-fmood="festif"]');
  for (let i = 0; i < 4; i++) {
    await page.click(i ? "#screen [data-pagain]" : "#spot");
    const t = await page.locator("#screen h2").innerText();
    check(["Dancing Queen", "Le Lion est mort ce soir"].includes(t), "le tirage « Ça danse » a donné : " + t);
  }
  // « 🎡 Au hasard » : la roue choisit l'ambiance, puis une chanson de cette ambiance
  await page.click('[data-fmood="roue"]');
  for (let i = 0; i < 3; i++) {
    await page.click("#screen [data-pagain]");
    const c = await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
    check(["festif", "energie", "doux"].includes(c.wheel) && c.mood === c.wheel, "la chanson devrait avoir l'ambiance choisie par la roue : " + JSON.stringify(c));
    check(/La roue a choisi/.test(await page.locator("#screen").innerText()), "l'écran devrait dire « La roue a choisi … »");
  }
  await page.click('[data-fmood="festif"]');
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

test("Appli Android TV : accueil à tuiles, Retour vers l'accueil, quitter", async ({ base }) => {
  // une vidéo YouTube valide pour la dernière chanson : le lecteur a une vidéo et une liste d'autres vidéos
  const SEED_TV = { ...SEED, s6: { ...SEED.s6, link: "https://www.youtube.com/watch?v=aaaaaaaaaa1" } };
  const { ctx, page } = await newPhone(base, SEED_TV);
  // on fait croire à la page qu'elle tourne dans l'enveloppe Android (fausse extension « App » de Capacitor)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    // écran de télé (le mode télé exige un plus petit côté d'au moins 500 px)
    Object.defineProperty(screen, "width", { get: () => 960 });
    Object.defineProperty(screen, "height", { get: () => 540 });
    window.Capacitor = { Plugins: { App: { addListener: (n, f) => (window.__back = f), exitApp: () => (window.__exited = true) } } };
  });
  await page.setViewportSize({ width: 960, height: 540 });
  await page.reload();
  await page.waitForSelector("#v-accueil", { state: "visible" });
  const clean = (s) => s.replace(/\s+/g, " ").trim();
  check(await page.evaluate(() => document.documentElement.classList.contains("tv")), "le mode TV (sans écran tactile) n'est pas activé");
  check(await page.locator("#acc-google").isHidden(), "le bouton Google reste visible dans l'appli");
  await until(() => page.locator("#v-accueil").isVisible(), 5000, "accueil affiché à l'ouverture");
  check(await page.locator("#v-tirage").isHidden(), "le tirage ne devrait pas être affiché à l'ouverture");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.hv === "tirage"), "« Tirer au sort » devrait avoir le focus à l'ouverture");
  const noms = (await page.locator("#v-accueil .nm").allInnerTexts()).map(clean);
  check(JSON.stringify(noms) === JSON.stringify(["Tirer au sort", "Qui chante ?", "Catalogue", "Trouver des chansons", "Réglages"]), "tuiles inattendues : " + noms.join(" | "));
  check(clean(await page.locator("#home-people").innerText()) === "Vous seul", "légende « Qui chante ? » inattendue");
  check(clean(await page.locator("#home-count").innerText()) === "6 chansons", "légende du catalogue inattendue");
  check((await page.locator('#v-accueil [data-hv="ajouter"] .cap, #v-accueil [data-hv="reglages"] .cap').count()) === 0, "« Trouver des chansons » et « Réglages » ne devraient pas avoir de légende");
  check(await page.locator("nav.tabs").isHidden(), "les onglets devraient être cachés sur la télé");
  check(await page.locator("#t-reglages").isHidden(), "le bouton ⚙ de l'en-tête devrait être caché sur la télé");

  // chaque tuile ouvre son écran ; Échap revient à l'accueil, sur la tuile quittée
  for (const [sel, view] of [['[data-hv="tirage"]', "#v-tirage"], ['[data-hv="catalogue"]', "#v-catalogue"], ['[data-hv="ajouter"]', "#v-ajouter"], ['[data-hv="reglages"]', "#v-reglages"]]) {
    await page.click("#v-accueil " + sel);
    check(await page.locator(view).isVisible(), sel + " n'ouvre pas " + view);
    await page.keyboard.press("Escape");
    check(await page.locator("#v-accueil").isVisible(), "Échap ne ramène pas à l'accueil depuis " + view);
    check(await page.evaluate((s) => document.activeElement && document.activeElement.closest("#v-accueil") && document.activeElement.dataset.hv === s, sel.match(/data-hv="([^"]+)"/)[1]), "le focus devrait revenir sur la tuile quittée (" + view + ")");
  }

  // en mode télé, le bouton ← de Réglages ramène à l'accueil (comme Retour)
  await page.click('#v-accueil [data-hv="reglages"]');
  await page.click("#back");
  check(await page.locator("#v-accueil").isVisible(), "le bouton ← de Réglages devrait ramener à l'accueil sur la télé");

  // « Qui chante ? » ouvre la feuille des participants ; Échap la ferme et on reste sur l'accueil (un seul niveau)
  await page.click('#v-accueil [data-home="people"]');
  check(await page.locator("#sheet").isVisible(), "« Qui chante ? » devrait ouvrir la feuille des participants");
  check(/Qui chante/.test(await page.locator("#sheet-box h2").innerText()), "la feuille ouverte n'est pas « Qui chante ? »");
  await page.keyboard.press("Escape");
  check(await page.locator("#sheet").isHidden(), "Échap devrait fermer la feuille des participants");
  check(await page.locator("#v-accueil").isVisible(), "on devrait rester sur l'accueil après la fermeture de la feuille");

  // panneau des réglages du tirage : Échap le ferme et on reste sur le tirage ; un autre Échap ramène à l'accueil
  await page.click('#v-accueil [data-hv="tirage"]');
  await page.click("#tv-opts");
  check(await page.evaluate(() => document.querySelector("#v-tirage").classList.contains("opts")), "le panneau des réglages du tirage devrait s'ouvrir");
  await page.keyboard.press("Escape");
  check(!(await page.evaluate(() => document.querySelector("#v-tirage").classList.contains("opts"))), "Échap devrait fermer le panneau des réglages");
  check(await page.locator("#v-tirage").isVisible(), "fermer le panneau ne devrait pas quitter le tirage");
  await page.keyboard.press("Escape");
  check(await page.locator("#v-accueil").isVisible(), "un second Échap devrait ramener à l'accueil");

  // Échap sur l'accueil : « Quitter ? », « Non » sélectionné ; Non reste sur l'accueil, Oui quitte
  await page.keyboard.press("Escape");
  check(await page.locator(".ask").isVisible(), "Échap sur l'accueil devrait demander « Quitter ? »");
  check(/Quitter Kararoulette/.test(await page.locator(".ask").innerText()), "texte de la fenêtre « Quitter ? » inattendu");
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.ask === "0"), "« Non » devrait être sélectionné d'emblée");
  await page.keyboard.press("Escape");
  check((await page.locator(".ask").count()) === 0, "Échap devrait fermer la fenêtre « Quitter ? »");
  check(await page.locator("#v-accueil").isVisible(), "« Non » devrait laisser sur l'accueil");
  await page.keyboard.press("Escape");
  await page.click('.ask [data-ask="1"]');
  check(await page.evaluate(() => window.__exited === true), "« Oui » devrait quitter l'appli");

  // lecteur : Échap fait exactement comme le bouton Retour (liste des vidéos → menu → fermeture), puis la fiche
  await page.click('#v-accueil [data-hv="catalogue"]');
  await page.locator("#list .card", { hasText: "Ne me quitte pas" }).click();
  await until(() => page.evaluate(() => !document.querySelector("#sheet").hidden), 3000, "fiche ouverte");
  await page.click("#sheet [data-yt]");
  check(await page.locator("#player").isVisible(), "la vidéo devrait s'ouvrir depuis la fiche");
  await until(() => page.evaluate(() => document.querySelector("#player").classList.contains("menu")), 3000, "menu du lecteur ouvert");
  await page.evaluate(() => document.querySelector("#player [data-ytmore]").click());
  check(await page.evaluate(() => document.querySelector("#player [data-ytmore]").getAttribute("aria-expanded") === "true"), "la liste des vidéos devrait être dépliée");
  await page.keyboard.press("Escape");
  check(await page.evaluate(() => document.querySelector("#player [data-ytmore]").getAttribute("aria-expanded") === "false"), "Échap devrait d'abord replier la liste des vidéos");
  check(await page.locator("#player").isVisible(), "le lecteur devrait rester ouvert après la liste");
  await page.keyboard.press("Escape");
  check(await page.evaluate(() => !document.querySelector("#player").classList.contains("menu")), "Échap devrait ensuite fermer le menu du lecteur");
  check(await page.locator("#player").isVisible(), "le lecteur devrait rester ouvert après le menu");
  await page.keyboard.press("Escape");
  check(await page.locator("#player").isHidden(), "un troisième Échap devrait fermer le lecteur");
  check(await page.locator("#sheet").isVisible(), "la fiche devrait rester ouverte après le lecteur");
  await page.keyboard.press("Escape");
  check(await page.locator("#sheet").isHidden(), "Échap devrait ensuite fermer la fiche");

  // le bouton Retour de la télécommande suit la même règle (on est encore sur le catalogue)
  await page.evaluate(() => window.__back());
  check(await page.locator("#v-accueil").isVisible(), "le bouton Retour de la télécommande devrait ramener à l'accueil");
  await ctx.close();
});

test("Appli Android TV : titre d'écran, barre d'aide, halo de sélection", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    Object.defineProperty(screen, "width", { get: () => 960 });
    Object.defineProperty(screen, "height", { get: () => 540 });
  });
  await page.setViewportSize({ width: 960, height: 540 });
  await page.reload();
  await page.waitForSelector("#v-accueil", { state: "visible" });
  const clean = (s) => s.replace(/\s+/g, " ").trim();
  const helpText = () => page.evaluate(() => document.querySelector("#tv-help").innerText.replace(/\s+/g, " ").trim());
  await until(() => page.locator("#tv-help").isVisible(), 5000, "barre d'aide visible sur la télé");

  // chaque écran : titre au centre et barre d'aide avec OK et le bon libellé de Retour
  const screen = async (label, title, back) => {
    check(await page.locator("#tv-title").isVisible(), label + " : titre d'écran absent");
    check(clean(await page.locator("#tv-title").innerText()) === title, label + " : titre inattendu « " + clean(await page.locator("#tv-title").innerText()) + " »");
    check(await page.locator("#tv-help").isVisible(), label + " : barre d'aide absente");
    const t = await helpText();
    check(/OK/.test(t) && /choisir/.test(t), label + " : la barre d'aide ne montre pas « OK choisir » : " + t);
    check(t.includes("Retour : " + back), label + " : libellé de Retour inattendu : " + t);
  };
  await screen("Accueil", "ACCUEIL", "quitter");

  // le halo de sélection (variante C) entoure la tuile sélectionnée, avec un triangle à gauche (ou dedans près du bord)
  const halo = await page.evaluate(() => {
    const a = document.activeElement, c = document.querySelector("#tv-cursor");
    const r = a.getBoundingClientRect(), k = c.getBoundingClientRect();
    return { w: getComputedStyle(a).outlineWidth, hidden: c.hidden, k: k.toJSON(), r: r.toJSON(), ww: innerWidth, wh: innerHeight };
  });
  check(halo.w === "5px", "l'élément actif devrait avoir un anneau de 5 px (outline), il a " + halo.w);
  check(!halo.hidden, "le triangle de sélection devrait être visible sur l'accueil");
  check(halo.k.left >= 0 && halo.k.top >= 0 && halo.k.right <= halo.ww && halo.k.bottom <= halo.wh, "le triangle de sélection sort de l'écran : " + JSON.stringify(halo.k));
  check(halo.k.right <= halo.r.left || halo.k.left >= halo.r.left, "le triangle devrait être à gauche de l'élément, ou dedans près du bord : " + JSON.stringify(halo));

  for (const [hv, title] of [["tirage", "TIRAGE"], ["catalogue", "CATALOGUE"], ["ajouter", "TROUVER DES CHANSONS"], ["reglages", "RÉGLAGES"]]) {
    await page.click(`#v-accueil [data-hv="${hv}"]`);
    await until(() => page.locator("#v-" + hv).isVisible(), 3000, hv + " affiché");
    await screen(hv, title, "accueil");
    if (hv === "catalogue") {
      check(/lettre précédente \/ suivante/.test(await helpText()), "le catalogue devrait rappeler ◀ ▶ lettre précédente / suivante : " + (await helpText()));
      await page.selectOption("#c-sort", "recent");
      await page.waitForTimeout(120);
      check(!/lettre précédente/.test(await helpText()), "l'aide ◀ ▶ devrait disparaître avec le tri « Ajoutées récemment » : " + (await helpText()));
      await page.selectOption("#c-sort", "title");
      await page.waitForTimeout(120);
      // feuille des filtres : son bouton de fermeture prend le focus, le triangle doit être replacé après l'animation
      await page.click("#c-toggle");
      await until(() => page.locator("#sheet").isVisible(), 3000, "feuille des filtres ouverte");
      await page.waitForTimeout(500);
      const fc = await page.evaluate(() => {
        const a = document.activeElement, c = document.querySelector("#tv-cursor");
        const r = a.getBoundingClientRect(), k = c.getBoundingClientRect();
        return { hidden: c.hidden, k: k.toJSON(), r: r.toJSON(), ww: innerWidth, wh: innerHeight };
      });
      check(!fc.hidden && fc.k.left >= 0 && fc.k.top >= 0 && fc.k.right <= fc.ww && fc.k.bottom <= fc.wh, "le triangle de la feuille des filtres est mal placé : " + JSON.stringify(fc));
      check(fc.k.right <= fc.r.left, "le triangle devrait être à gauche du bouton de fermeture : " + JSON.stringify(fc));
      await page.keyboard.press("Escape");
      await until(() => page.locator("#sheet").isHidden(), 3000, "feuille des filtres fermée");
    }
    await page.keyboard.press("Escape");
    await until(() => page.locator("#v-accueil").isVisible(), 3000, "retour à l'accueil depuis " + hv);
  }

  // accueil et tirage tiennent dans 960 × 540 sans défiler, résultat d'un tirage compris
  check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), "l'accueil dépasse 540 px de haut");
  await page.click('#v-accueil [data-hv="tirage"]');
  check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), "l'écran de tirage dépasse 540 px de haut");
  await page.click("#screen #spot");
  await until(() => page.locator("#screen [data-pdone]").isVisible(), 8000, "résultat du tirage affiché");
  check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), "le tirage avec son résultat dépasse 540 px de haut");
  const res = await page.evaluate(() => {
    const b = document.querySelector("#screen [data-pdone]").getBoundingClientRect(), h = document.querySelector("#tv-help").getBoundingClientRect();
    return { visible: b.bottom <= innerHeight && b.top >= 0, above: b.bottom <= h.top };
  });
  check(res.visible && res.above, "le bouton « J'ai chanté » du résultat n'est pas entièrement visible au-dessus de la barre d'aide");

  // catalogue : le dernier élément atteint au focus reste au-dessus de la barre d'aide
  await page.keyboard.press("Escape");
  await page.click('#v-accueil [data-hv="catalogue"]');
  await until(() => page.locator("#v-catalogue").isVisible(), 3000, "catalogue affiché");
  const last = await page.evaluate(() => {
    const cards = [...document.querySelectorAll("#list .card")], a = cards[cards.length - 1];
    a.focus();
    const r = a.getBoundingClientRect(), h = document.querySelector("#tv-help").getBoundingClientRect();
    return { hidden: a !== document.activeElement, bottom: r.bottom, top: h.top, ok: r.bottom <= h.top };
  });
  check(!last.hidden && last.ok, "le dernier élément du catalogue passe sous la barre d'aide (" + JSON.stringify(last) + ")");
  // champ de saisie en édition : « Retour : fermer le clavier » ; on sort : libellé normal
  await page.evaluate(() => document.querySelector("#q").focus());
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  check((await helpText()).includes("Retour : fermer le clavier"), "un champ en édition devrait afficher « Retour : fermer le clavier » : " + (await helpText()));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  check(!/fermer le clavier/.test(await helpText()), "le libellé « fermer le clavier » devrait disparaître après la sortie du champ : " + (await helpText()));

  // feuille ouverte, panneau des réglages du tirage : « Retour : fermer » ; fermés : on revient au libellé de l'écran
  await page.keyboard.press("Escape");
  await page.click('#v-accueil [data-home="people"]');
  await until(() => page.locator("#sheet").isVisible(), 3000, "feuille « Qui chante ? » ouverte");
  check((await helpText()).includes("Retour : fermer"), "une feuille ouverte devrait afficher « Retour : fermer » : " + (await helpText()));
  await page.keyboard.press("Escape");
  await until(() => page.locator("#sheet").isHidden(), 3000, "feuille fermée");
  check((await helpText()).includes("Retour : quitter"), "feuille fermée : « Retour : quitter » attendu sur l'accueil : " + (await helpText()));
  await page.click('#v-accueil [data-hv="tirage"]');
  await page.click("#tv-opts");
  await until(() => page.evaluate(() => document.querySelector("#v-tirage").classList.contains("opts")), 3000, "panneau des réglages ouvert");
  check((await helpText()).includes("Retour : fermer"), "le panneau des réglages devrait afficher « Retour : fermer » : " + (await helpText()));
  // le panneau glisse en translateX : le triangle doit être replacé après le glissement, juste à gauche du bouton sélectionné
  await page.waitForTimeout(500);
  const pc = await page.evaluate(() => {
    const a = document.activeElement, c = document.querySelector("#tv-cursor");
    const r = a.getBoundingClientRect(), k = c.getBoundingClientRect();
    return { hidden: c.hidden, k: k.toJSON(), r: r.toJSON(), ww: innerWidth, wh: innerHeight };
  });
  check(!pc.hidden && pc.k.left >= 0 && pc.k.top >= 0 && pc.k.right <= pc.ww && pc.k.bottom <= pc.wh, "le triangle du panneau des réglages est mal placé : " + JSON.stringify(pc));
  check(pc.k.right <= pc.r.left && pc.r.left - pc.k.right <= 12, "le triangle devrait être juste à gauche du bouton du panneau : " + JSON.stringify(pc));
  await page.keyboard.press("Escape");
  await until(() => page.evaluate(() => !document.querySelector("#v-tirage").classList.contains("opts")), 3000, "panneau des réglages fermé");
  check((await helpText()).includes("Retour : accueil"), "panneau fermé : « Retour : accueil » attendu sur le tirage : " + (await helpText()));

  // lecteur ouvert : pas de barre d'aide par-dessus la vidéo ; fermé : elle revient
  await page.keyboard.press("Escape");
  await page.click('#v-accueil [data-hv="catalogue"]');
  await page.locator("#list .card", { hasText: "Ne me quitte pas" }).click();
  await until(() => page.locator("#sheet").isVisible(), 3000, "fiche ouverte");
  await page.click("#sheet [data-yt]");
  await until(() => page.locator("#player").isVisible(), 3000, "lecteur ouvert");
  check(await page.locator("#tv-help").isHidden(), "la barre d'aide devrait être cachée pendant le lecteur");
  await page.keyboard.press("Escape");
  await until(() => page.locator("#player").isHidden(), 3000, "lecteur fermé");
  check(await page.locator("#tv-help").isVisible(), "la barre d'aide devrait revenir après le lecteur");
  check((await helpText()).includes("Retour : fermer"), "la fiche toujours ouverte devrait afficher « Retour : fermer » : " + (await helpText()));
  await page.keyboard.press("Escape");

  // soirée à deux : un invité, le chanteur et les quatre boutons du résultat tiennent dans l'écran
  await page.evaluate(() => localStorage.removeItem("karaoke-party"));
  await page.reload();
  await until(() => page.locator("#v-accueil").isVisible(), 5000, "accueil après remise à zéro de la soirée");
  await page.click('#v-accueil [data-home="people"]');
  await until(() => page.locator("#sheet").isVisible(), 3000, "feuille des participants ouverte");
  await page.evaluate(() => { const i = document.querySelector("#p-guest"); i.readOnly = false; i.value = "Léa"; });
  await page.click("[data-pguest]");
  await until(() => page.evaluate(() => (JSON.parse(localStorage.getItem("karaoke-party") || "{}").people || []).some((p) => p.name === "Léa")), 3000, "invitée ajoutée à la soirée");
  await page.click("#sheet-box [data-close]");
  await until(() => page.locator("#sheet").isHidden(), 3000, "feuille des participants fermée");
  await page.click('#v-accueil [data-hv="tirage"]');
  await page.click("#screen #spot");
  await until(() => page.locator("#screen [data-pskip]").isVisible(), 8000, "résultat de la soirée à deux affiché");
  const two = await page.evaluate(() => {
    const sc = document.querySelector("#screen"), h = document.querySelector("#tv-help").getBoundingClientRect();
    const btns = [...sc.querySelectorAll("button")], last = btns[btns.length - 1];
    const r = last.getBoundingClientRect();
    return { singer: !!sc.querySelector(".singer"), last: last.textContent.replace(/\s+/g, " ").trim(), bottom: r.bottom, helpTop: h.top, all: btns.every((b) => { const x = b.getBoundingClientRect(); return x.top >= 0 && x.bottom <= h.top; }) };
  });
  check(two.singer, "le résultat de la soirée devrait montrer le chanteur");
  check(two.all && two.bottom <= two.helpTop, "un bouton du résultat de la soirée est coupé ou passe sous la barre d'aide : " + JSON.stringify(two));
  // bandeau d'aperçu : 29 px de moins pour l'écran de tirage et le panneau
  await page.evaluate(() => { document.querySelector("#preview-bar").hidden = false; });
  await page.waitForTimeout(200);
  const pv = await page.evaluate(() => {
    const sc = document.querySelector("#screen"), h = document.querySelector("#tv-help").getBoundingClientRect();
    const btns = [...sc.querySelectorAll("button")], last = btns[btns.length - 1];
    return { scrollH: document.documentElement.scrollHeight, innerH: innerHeight, screenH: sc.getBoundingClientRect().height, lastBottom: last.getBoundingClientRect().bottom, helpTop: h.top };
  });
  check(pv.scrollH <= pv.innerH, "avec le bandeau d'aperçu, la page de tirage dépasse 540 px : " + JSON.stringify(pv));
  check(pv.screenH < 422, "le bandeau d'aperçu devrait réduire la hauteur de l'écran de tirage : " + JSON.stringify(pv));
  check(pv.lastBottom <= pv.helpTop, "avec le bandeau d'aperçu, le dernier bouton du résultat passe sous la barre d'aide : " + JSON.stringify(pv));
  await page.evaluate(() => { document.querySelector("#preview-bar").hidden = true; });
  await ctx.close();
});

test("Téléphone : onglets alignés sur l'accueil télé, rien de coupé", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  const tabs = await page.evaluate(() =>
    [...document.querySelectorAll("nav.tabs button")].map((b) => {
      const em = b.querySelector(".em");
      const box = b.getBoundingClientRect();
      return { id: b.id, label: b.textContent.replace(em ? em.textContent : "", "").trim(), em: em ? em.textContent : "", height: box.height, cut: b.scrollWidth > b.clientWidth };
    })
  );
  check(JSON.stringify(tabs.map((t) => t.id)) === JSON.stringify(["t-tirage", "t-catalogue", "t-ajouter"]), "onglets inattendus : " + tabs.map((t) => t.id).join(" | "));
  check(JSON.stringify(tabs.map((t) => t.label)) === JSON.stringify(["Tirer au sort", "Catalogue", "Trouver des chansons"]), "libellés d'onglets inattendus : " + tabs.map((t) => t.label).join(" | "));
  check(JSON.stringify(tabs.map((t) => t.em)) === JSON.stringify(["🎡", "📚", "🔎"]), "émojis d'onglets inattendus : " + tabs.map((t) => t.em).join(" | "));
  check(tabs.every((t) => !t.cut), "un libellé d'onglet est coupé : " + JSON.stringify(tabs));
  check(tabs.every((t) => t.height >= 44), "un onglet fait moins de 44 px de haut : " + JSON.stringify(tabs));
  const box = await page.locator("#spot").boundingBox();
  check(box && box.y >= 0 && box.y + box.height <= 844 - 70, "le bouton « Tirer au sort » devrait rester visible sans faire défiler");
  await tab(page, "ajouter");
  check((await page.locator("#search h3").innerText()).trim() === "Trouver des chansons", "le titre de l'écran n'est pas « Trouver des chansons »");
  await ctx.close();
});

test("Appli Android téléphone : onglets visibles, bouton retour inchangé", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    window.Capacitor = { Plugins: { App: { addListener: (n, f) => (window.__back = f), exitApp: () => (window.__exited = true) } } };
  });
  await page.reload();
  await page.waitForSelector("#screen");
  check(!(await page.evaluate(() => document.documentElement.classList.contains("tv"))), "un téléphone ne devrait pas être pris pour une télé");
  check(await page.locator("#v-accueil").isHidden(), "l'accueil ne devrait pas apparaître sur téléphone");
  check(await page.locator("#tv-title").isHidden(), "le titre d'écran de la télé ne devrait pas apparaître sur téléphone");
  check(await page.locator("#tv-help").isHidden(), "la barre d'aide de la télé ne devrait pas apparaître sur téléphone");
  check(await page.locator("#tv-cursor").isHidden(), "le triangle de sélection de la télé ne devrait pas apparaître sur téléphone");
  check(await page.locator("nav.tabs").isVisible(), "les onglets devraient rester visibles sur téléphone");
  check(await page.locator("#t-reglages").isVisible(), "le bouton ⚙ devrait rester visible sur téléphone");
  await tab(page, "catalogue");
  await page.evaluate(() => window.__back());
  check(await page.locator("#v-tirage").isVisible(), "« retour » ne ramène pas au tirage sur téléphone");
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
  await tab(page, "reglages");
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
  await page.click("#back");
  await tab(page, "catalogue");
  await page.waitForTimeout(800);
  check((await page.locator("#list .pic img").count()) === 0, "une image de pochette cassée reste affichée");
  check((await page.locator("#list .pic b").count()) === 8, "les initiales des titres manquent");
  await ctx.close();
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
  await tab(page, "reglages");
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
  check(/Soirée karaoké/.test(await page.locator("#yt-saved").innerText()), "la playlist importée n'est pas retenue dans Réglages");
  nouvelle = true;
  await page.click('#yt-saved [data-ytup="0"]');
  await until(async () => /1 chanson ajoutée/.test(await page.locator("#imp-msg").innerText()), 5000, "mise à jour de la playlist : " + (await page.locator("#imp-msg").innerText()));
  const apres = Object.values(await songsOf(page));
  check(apres.length === 10 && apres.some((x) => x.title === "Pour que tu m'aimes encore" && x.artist === "Céline Dion"), "la nouvelle chanson de la playlist n'a pas été ajoutée");
  await page.reload();
  await tab(page, "reglages");
  check(/Soirée karaoké/.test(await page.locator("#yt-saved").innerText()), "la playlist importée est oubliée après réouverture");
  await ctx.close();
});

test("Sauvegarde puis restauration : rien ne change", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await tab(page, "reglages");
  const save = async () => {
    const [d] = await Promise.all([page.waitForEvent("download"), page.click("#dl")]);
    return JSON.parse(fs.readFileSync(await d.path(), "utf8"));
  };
  const a = await save();
  check(a.app === "ce-soir-je-chante" && a.songs.length === 6, "le fichier de sauvegarde n'a pas le bon format");
  await page.evaluate(() => localStorage.setItem("karaoke-songs", "{}"));
  await page.reload();
  await tab(page, "reglages");
  await page.setInputFiles("#imp-file", { name: "sauvegarde.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(a)) });
  await until(async () => Object.keys(await songsOf(page)).length === 6, 5000, "restauration des 6 chansons");
  const b = await save();
  // même contenu, sans tenir compte de l'ordre des champs dans chaque chanson
  const same = (x) => JSON.stringify(x.map((o) => Object.fromEntries(Object.entries(o).sort())));
  check(same(a.songs) === same(b.songs), "la sauvegarde restaurée est différente de l'originale");
  await ctx.close();
});

test("Soirée : participants, chacun son tour, pas de répétition, historique", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  const spot = await page.locator("#screen [data-pnext]").boundingBox();
  check(spot && spot.y + spot.height <= 844 - 70, "« À qui le tour ? » devrait être visible sans faire défiler");
  check((await page.locator("#party-tools .srcbtn").count()) === 2 && (await page.locator(".step").count()) === 4, "sous l'écran : 4 étapes (qui chante, les chansons, l'ambiance, la difficulté)");
  check(!/Ce soir/.test(await page.locator("#party-tools").innerText()), "« Ce soir » ne devrait pas apparaître sous l'écran");
  const sheet = (w) => page.click(`[data-psheet="${w}"]`);
  const close = () => page.click("#sheet-box [data-close]");
  await sheet("people");
  for (const n of ["Léa", "Tom"]) { await page.fill("#p-guest", n); await page.click("[data-pguest]"); }
  check((await page.locator("#sheet-box .results li").count()) === 3, "il devrait y avoir 3 participants (moi + 2 invités)");
  await close();
  check((await page.locator("#party-tools .faces .face .av").count()) === 3, "les 3 avatars devraient apparaître à l'étape « Qui chante ? »");
  const party = () => page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")));
  const sungBefore = Object.values(await songsOf(page)).reduce((n, s) => n + (s.sung || 0), 0);
  const singers = [];
  for (let i = 0; i < 4; i++) {
    await page.click("#screen [data-pnext]");
    const st = await party();
    singers.push(st.cur.p);
    await page.click("#screen [data-pdone]");
  }
  check(new Set(singers.slice(0, 3)).size === 3, "chacun devrait chanter une fois par tour : " + singers.join(", "));
  check(singers[3] !== singers[2], "la même personne ne devrait pas chanter deux fois de suite");
  const st = await party();
  check(new Set(st.done.map((d) => d.key)).size === 4, "une chanson est sortie deux fois dans la soirée");
  const mine = st.done.filter((d) => d.p === "me").length;
  const sungAfter = Object.values(await songsOf(page)).reduce((n, s) => n + (s.sung || 0), 0);
  check(sungAfter - sungBefore === mine, "« Chanté ! » devrait compter mes chansons dans mon catalogue");
  // filtre d'ambiance : seulement des chansons 💔 Émotion, puis plus rien quand elles sont toutes chantées
  await page.click('[data-fmood="doux"]');
  for (let i = 0; i < 3; i++) {
    await page.click("#screen [data-pnext]");
    const c = (await party()).cur;
    if (c.none) break;
    check(["Hallelujah", "Ne me quitte pas"].includes(c.title), "le filtre d'ambiance n'est pas respecté : " + c.title);
    await page.click("#screen [data-pdone]");
  }
  check((await party()).cur && (await party()).cur.none, "quand tout est chanté, l'appli devrait le dire");
  check(/Plus aucune chanson/.test(await page.locator("#screen").innerText()), "message « plus aucune chanson » absent");
  // ambiance déjà connue pour « Halo » (comme si l'appli l'avait analysée) ; la soirée survit à une réouverture
  await page.evaluate(() => localStorage.setItem("karaoke-moods2", JSON.stringify({ "halo|beyonce": "doux" })));
  await page.reload();
  await sheet("people");
  check((await page.locator("#sheet-box .results li").count()) === 3 && (await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).done.length)) >= 4, "la soirée (participants et chansons chantées) devrait être gardée après réouverture");
  check(!/Ce soir/.test(await page.locator("#sheet-box").innerText()) && (await page.locator("#sheet-box [data-pfor]").count()) === 0, "plus de liste « Ce soir » ni de 🎤 dans « Qui chante ? »");
  await close();
  await page.click('[data-fmood="roue"]');
  // étape 2 : deux boutons « Catalogue » / « Playlist » ; « Playlist » ouvre la liste des playlists Deezer
  await page.click("#screen [data-pskip]");
  check((await page.locator("[data-pcat]").count()) === 1 && (await page.locator("[data-pplay]").count()) === 1, "l'étape 2 devrait proposer « Catalogue » et « Playlist »");
  await page.click("[data-pplay]");
  check(/Playlists/.test(await page.locator("#sheet-box h2").innerText()) && (await page.locator("[data-ppl],[data-psrc]").count()) === 0, "la fenêtre « Playlists » ne devrait proposer que des playlists Deezer");
  await page.click('[data-pdz="7280809544"]');
  check(await page.locator('[data-pdz="7280809544"][aria-pressed="true"]').count() === 1 && !(await page.locator("#sheet").isHidden()), "la playlist devrait être cochée, la fenêtre reste ouverte (plusieurs choix possibles)");
  await until(async () => (await page.evaluate(() => (JSON.parse(localStorage.getItem("karaoke-deezer") || "{}")["7280809544"] || {}).items?.length)) === 2, 8000, "playlist Deezer chargée (2 titres, doublon retiré)");
  await close();
  check(/Karaoke Hits[\s\S]*2 chansons/.test(await page.locator("#party-tools").innerText()), "l'étape « Les chansons » devrait résumer le choix");
  // ambiance : seules les chansons dont l'ambiance est connue (ou analysée) sortent avec un filtre
  await until(async () => !/ambiances/.test(await page.locator("#party-tools").innerText()), 8000, "fin de l'analyse des ambiances de la playlist");
  await page.click('[data-fmood="doux"]');
  await page.click("#screen [data-pnext]");
  check((await party()).cur.title === "Halo" && (await party()).cur.mood === "doux", "avec « Émotion », la playlist devrait donner « Halo » : " + (await party()).cur.title);
  await page.click("#screen [data-pskip]");
  await page.click('[data-fmood="doux"]');
  check(await page.locator('[data-fmood="roue"][aria-pressed="true"]').count() === 1, "toucher à nouveau l'ambiance choisie devrait revenir à « Au hasard »");
  check((await page.locator('[data-fmood=""]').count()) === 0 && (await page.locator('#f-diffs [data-fdiff=""]').textContent()).includes("Au hasard"), "plus de « Toutes » : « Au hasard » à la place");
  check(await page.locator("#diff-step").isHidden(), "avec une playlist, l'étape « La difficulté » devrait être masquée");
  await page.click("#screen [data-pnext]");
  const cd = (await party()).cur;
  check(/^Deezer · /.test(cd.pl) && ["Halo", "Take on Me"].includes(cd.title), "la chanson devrait venir de la playlist Deezer : " + JSON.stringify(cd));
  const avant = Object.keys(await songsOf(page)).length;
  await page.click("#screen [data-padd]");
  check(Object.keys(await songsOf(page)).length === avant + 1, "« Ajouter à mon catalogue » n'a pas ajouté la chanson");
  await until(() => page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "edit"), 5000, "la fiche s'ouvre pour choisir la difficulté");
  await page.click("#sheet-box [data-ecancel]");
  await page.click("#screen [data-pskip]");
  await sheet("songs");
  // une deuxième playlist, trouvée par la recherche : les chansons des deux sont mises en commun
  await page.fill("#dz-q", "disney");
  await page.click("[data-pdzq]");
  await until(async () => (await page.locator("[data-pdzf]").count()) === 1, 8000, "résultat de recherche Deezer (les playlists trop courtes sont écartées)");
  await page.click("[data-pdzf]");
  await until(async () => ((await page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-deezer") || "{}")["555"])) || {}).items?.length === 2, 8000, "playlist Disney chargée");
  await close();
  check(/2 playlists[\s\S]*\d chansons/.test(await page.locator("#party-tools").innerText()), "deux playlists choisies : « 2 playlists »");
  check(/2 playlists[\s\S]*4 chansons/.test(await page.locator("#party-tools").innerText()), "les chansons des deux playlists devraient être réunies (2 + 2 = 4)");
  await page.click("#screen [data-pnext]");
  check(["Libérée, délivrée", "Hakuna Matata", "Halo", "Take on Me"].includes((await party()).cur.title), "la chanson devrait venir d'une des deux playlists");
  await page.click("#screen [data-pskip]");
  await page.click("[data-pcat]");
  check(await page.locator("#diff-step").isVisible(), "avec le catalogue, l'étape « La difficulté » devrait revenir");
  // un extrait qui joue s'arrête quand on termine la soirée
  await page.evaluate(() => {
    window.__plays = 0;
    const M = HTMLMediaElement.prototype, play = M.play, pause = M.pause;
    M.play = function () { window.__plays++; window.__last = this; this.__paused = false; return play.call(this); };
    M.pause = function () { this.__paused = true; return pause.call(this); };
  });
  await page.click("#screen [data-pnext]");
  await until(() => page.evaluate(() => window.__plays > 0), 8000, "l'extrait devrait se lancer après le tirage");
  await page.waitForTimeout(800);
  check(await page.evaluate(() => !window.__last.__paused), "l'extrait devrait encore jouer avant la fin de soirée");
  // fin de soirée
  await sheet("people");
  await page.click("[data-pend]");
  await page.click("[data-ask=\"1\"]");
  await until(() => page.evaluate(() => window.__last.__paused), 3000, "l'extrait devrait s'arrêter quand on termine la soirée");
  const fresh = await party();
  check(!fresh || (fresh.done.length === 0 && fresh.people.length === 1), "la soirée devrait être terminée (une nouvelle soirée vide, avec seulement moi)");
  check((await page.locator("#party-tools .faces .face .av").count()) === 1, "après la fin, il ne reste que vous");
  await ctx.close();
});

// ---------- Comptes ----------
const EMAIL = "test@exemple.fr";
const PASS = "motdepasse-test";
async function signUp(page, email, pass, create) {
  await tab(page, "reglages");
  await page.fill("#acc-email", email);
  await page.fill("#acc-pass", pass);
  await page.click(create ? "#acc-create" : "#acc-login");
}
// après la première connexion d'un compte sans profil, la fenêtre « Bienvenue ! » s'ouvre : on la remplit ou on la ferme
async function welcome(page, pseudo, avatar) {
  await until(() => page.evaluate(() => !document.querySelector("#sheet").hidden && document.querySelector("#sheet-box").dataset.kind === "profile"), 10000, "fenêtre « Bienvenue ! »");
  if (!pseudo) return page.click('#sheet-box .ffoot [data-close]');
  await page.fill("#p-pseudo", pseudo);
  await page.click(`#sheet-box [data-av="${avatar || "disco"}"]`);
  await page.click("#sheet-box [data-psave]");
}
const uidOf = (page) => page.evaluate(() => localStorage.getItem("karaoke-account"));
const statusOf = (page) => page.locator("#status-t").innerText();

test("Compte : création, envoi du catalogue, deuxième appareil, mises à jour en direct", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, "court", true);
  check(/8 caractères/.test(await A.page.locator("#acc-msg").innerText()), "un mot de passe trop court devrait être refusé");
  await signUp(A.page, EMAIL, PASS, true);
  await until(() => A.page.locator("#acc-on").isVisible(), 15000, "compte créé et connecté sur A");
  await welcome(A.page);
  const uid = await uidOf(A.page);
  await until(async () => Object.keys((await onlineSongs(uid)) || {}).length === 6, 15000, "les 6 chansons de A arrivent dans le compte");
  await until(async () => /En ligne/.test(await statusOf(A.page)), 8000, "statut « En ligne » sur A");
  check(await A.page.locator("#acc-verify").isVisible(), "le rappel « confirmez votre adresse » devrait s'afficher");

  // deuxième appareil, vide : il reçoit le catalogue
  const B = await newPhone(base, null);
  await signUp(B.page, EMAIL, "mauvais-mot-de-passe", false);
  await until(async () => /incorrect/.test(await B.page.locator("#acc-msg").innerText()), 8000, "message « mot de passe incorrect »");
  await signUp(B.page, EMAIL, PASS, false);
  await until(async () => Object.keys(await songsOf(B.page)).length === 6, 15000, "l'appareil B reçoit les 6 chansons");
  await welcome(B.page);

  // A met un favori : B le voit tout seul, sans rien toucher
  await A.page.click("#back");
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

  // B se déconnecte : l'appareil est vidé, le compte garde tout
  await tab(B.page, "reglages");
  await B.page.click("#acc-out");
  await until(() => B.page.locator("#acc-off").isVisible(), 8000, "déconnexion de B");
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
  check(await page.locator("#acc-google").isVisible(), "le bouton Google doit rester visible quand la connexion native existe");
  await page.click("#acc-google");
  await until(() => page.locator("#acc-on").isVisible(), 15000, "connecté avec Google via le jeton natif");
  check(/chanteur@exemple\.fr/.test(await page.locator("#acc-on").innerText()), "l'e-mail Google devrait s'afficher");
  await ctx.close();
});

test("Dicter : le bouton remplit la recherche et lance iTunes, messages simples", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  // fausse enveloppe Android avec un faux module de reconnaissance vocale (aucun micro ici)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    const st = (window.__speech = { permission: "granted", matches: ["Bohemian Rhapsody"], options: null });
    window.Capacitor = { Plugins: { App: { addListener: (n, f) => { if (n === "appStateChange") window.__appState = f; }, exitApp() {} },
      SpeechRecognition: {
        available: async () => ({ available: true }),
        checkPermissions: async () => ({ speechRecognition: st.permission }),
        requestPermissions: async () => ({ speechRecognition: st.permission }),
        start: (o) => {
          st.options = o;
          if (!st.defer) return Promise.resolve({ matches: st.matches });
          return new Promise((res) => { st.finish = () => res({ matches: st.matches }); });
        },
      } } };
  });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "ajouter");
  await until(() => page.locator("#dictate").isVisible(), 5000, "« 🎤 Dicter » visible quand le module existe");
  await page.click("#dictate");
  await until(async () => (await page.inputValue("#s-q")) === "Bohemian Rhapsody", 5000, "le champ devrait contenir la phrase dictée");
  await until(async () => (await page.locator("#results li").count()) > 0, 10000, "la recherche iTunes devrait s'afficher après la dictée");
  check(/Queen/.test(await page.locator("#results").innerText()), "les résultats iTunes devraient s'afficher après la dictée");
  check((await page.locator("#dictate").innerText()).trim() === "🎤 Dicter", "le bouton devrait revenir à « 🎤 Dicter »");
  check(!(await page.locator("#dictate").isDisabled()), "le bouton devrait être réactivé après la dictée");
  check(await page.evaluate(() => window.__speech.options && window.__speech.options.language) === "fr-FR", "la dictée devrait être demandée en français");

  // pendant la dictée, l'appli passe en arrière-plan (fenêtre système) : la soirée ne doit pas être vidée
  await page.evaluate(() => localStorage.setItem("karaoke-party", JSON.stringify({ people: [{ id: "me", kind: "me", name: "Vous" }, { id: "g1", kind: "guest", name: "Léa" }], round: [], done: [], cur: null })));
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "ajouter");
  await page.evaluate(() => { window.__speech.defer = true; });
  await page.click("#dictate");
  await until(() => page.evaluate(() => typeof window.__speech.finish === "function"), 5000, "dictée en attente (fenêtre système ouverte)");
  await page.evaluate(() => window.__appState({ isActive: false }));
  check(await page.evaluate(() => (JSON.parse(localStorage.getItem("karaoke-party") || "{}").people || []).some((p) => p.name === "Léa")), "la soirée ne devrait pas être remise à zéro pendant la dictée");
  await page.evaluate(() => { window.__speech.finish(); window.__speech.defer = false; });
  await until(async () => (await page.locator("#dictate").innerText()).trim() === "🎤 Dicter", 5000, "bouton remis en état après la dictée en attente");

  // micro refusé : message clair, champ inchangé
  await page.evaluate(() => { window.__speech.permission = "denied"; });
  await page.fill("#s-q", "Africa");
  await page.click("#dictate");
  await until(async () => /Autorisez le micro/.test(await page.locator("#s-status").innerText()), 5000, "message « autorisez le micro »");
  check((await page.inputValue("#s-q")) === "Africa", "le champ ne devrait pas changer quand le micro est refusé");
  check((await page.locator("#dictate").innerText()).trim() === "🎤 Dicter", "le bouton devrait revenir à « 🎤 Dicter » après un refus");

  // rien compris : message simple, bouton remis en état
  await page.evaluate(() => { window.__speech.permission = "granted"; window.__speech.matches = []; });
  await page.click("#dictate");
  await until(async () => /Je n'ai pas compris/.test(await page.locator("#s-status").innerText()), 5000, "message « je n'ai pas compris »");
  check((await page.locator("#dictate").innerText()).trim() === "🎤 Dicter", "le bouton devrait revenir à « 🎤 Dicter » après un échec");
  await ctx.close();
});

test("Dicter : bouton caché sans module, et sur la télé après le champ", async ({ base }) => {
  // navigateur normal : pas de module
  const A = await newPhone(base, SEED);
  await tab(A.page, "ajouter");
  check(await A.page.locator("#dictate").isHidden(), "dans un navigateur, « 🎤 Dicter » doit rester caché");
  await A.ctx.close();

  // appli Android d'avant le module : le bouton reste caché aussi
  const B = await newPhone(base, SEED);
  await B.ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    window.Capacitor = { Plugins: { App: { addListener() {}, exitApp() {} } } };
  });
  await B.page.reload();
  await B.page.waitForSelector("#screen");
  await tab(B.page, "ajouter");
  check(await B.page.locator("#dictate").isHidden(), "dans l'appli sans module, « 🎤 Dicter » doit rester caché");
  await B.ctx.close();

  // télé : le bouton existe et la télécommande passe du champ à « 🎤 Dicter »
  const T = await newPhone(base, SEED);
  await T.ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    Object.defineProperty(screen, "width", { get: () => 960 });
    Object.defineProperty(screen, "height", { get: () => 540 });
    window.Capacitor = { Plugins: { App: { addListener() {}, exitApp() {} },
      SpeechRecognition: { available: async () => ({ available: true }), checkPermissions: async () => ({ speechRecognition: "granted" }), requestPermissions: async () => ({ speechRecognition: "granted" }), start: async () => ({ matches: ["Africa"] }) } } };
  });
  await T.page.setViewportSize({ width: 960, height: 540 });
  await T.page.reload();
  await T.page.waitForSelector("#v-accueil", { state: "visible" });
  await T.page.click('#v-accueil [data-hv="ajouter"]');
  await until(() => T.page.locator("#dictate").isVisible(), 5000, "« 🎤 Dicter » visible sur la télé");
  await T.page.focus("#s-q");
  await T.page.keyboard.press("Tab");
  check(await T.page.evaluate(() => document.activeElement && document.activeElement.id) === "dictate", "sur la télé, la touche Tab devrait passer du champ à « 🎤 Dicter »");
  await T.ctx.close();
});

test("Compte : la connexion reste après réouverture, et l'e-mail déjà pris est signalé", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await until(() => A.page.locator("#acc-on").isVisible(), 15000, "compte créé");
  await welcome(A.page);
  await A.page.reload();
  await until(async () => /En ligne/.test(await statusOf(A.page)), 15000, "toujours connecté après réouverture");
  const B = await newPhone(base, null);
  await signUp(B.page, EMAIL, PASS, true);
  await until(async () => /existe déjà/.test(await B.page.locator("#acc-msg").innerText()), 8000, "message « un compte existe déjà »");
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
  await until(() => A.page.locator("#acc-on").isVisible(), 15000, "compte créé");
  await welcome(A.page);
  const uid = await uidOf(A.page);
  await until(async () => Object.keys((await onlineSongs(uid)) || {}).length === 6, 15000, "les 6 chansons arrivent en ligne sans le direct");
  await until(async () => /En ligne/.test(await statusOf(A.page)), 8000, "statut « En ligne »");
  const B = await newPhone(base, null, { noLive: true });
  await signUp(B.page, EMAIL, PASS, false);
  await until(async () => Object.keys(await songsOf(B.page)).length === 6, 15000, "B reçoit les 6 chansons sans le direct");
  await welcome(B.page);
  await A.page.click("#back");
  await tab(A.page, "catalogue");
  await A.page.locator("#list [data-lfav]").first().click();
  await until(async () => Object.values((await onlineSongs(uid)) || {}).filter((s) => s.fav === true).length === 2, 10000, "le favori de A arrive en ligne");
  await tab(B.page, "reglages");
  await B.page.click("#acc-sync");
  await until(async () => Object.values(await songsOf(B.page)).filter((s) => s.fav).length === 2, 10000, "« Synchroniser maintenant » récupère le favori sur B");
  await until(async () => /Tout est à jour/.test(await B.page.locator("#acc-msg").innerText()), 8000, "message « Tout est à jour » (et non « Synchronisation… » sans fin)");
  await A.ctx.close();
  await B.ctx.close();
});

test("Compte : pseudo unique, avatar, amis, catalogue d'un ami", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await until(() => A.page.locator("#acc-on").isVisible(), 15000, "compte A créé");
  await welcome(A.page, "Julie_K", "disco");
  await until(async () => (await A.page.locator("#acc-name").innerText()) === "Julie_K", 8000, "pseudo affiché dans Mon compte");
  check(await A.page.locator("#t-reglages.has-av .av svg").count() === 1, "l'avatar devrait remplacer la roue crantée en haut");
  const uidA = await uidOf(A.page);
  await until(async () => ((await rawDoc("pseudos/julie_k")) || {}).uid === uidA, 8000, "le pseudo devrait être réservé pour A");

  const C = await newPhone(base, null);
  await signUp(C.page, "marco@exemple.fr", PASS, true);
  await until(() => C.page.locator("#acc-on").isVisible(), 15000, "compte C créé");
  await welcome(C.page, "julie_K", "chat");
  await until(async () => /déjà pris/.test(await C.page.locator("#p-msg").innerText()), 8000, "« pseudo déjà pris » (même en changeant les majuscules)");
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
  await C.page.click("#acc-friends");
  await C.page.fill("#am-q", "jul");
  await until(async () => (await C.page.locator("#am-res li").count()) === 1, 8000, "recherche par début de pseudo");
  await C.page.click("#am-res [data-amadd]");
  await until(async () => /Demande envoyée/.test(await C.page.locator("#am-msg").innerText()), 8000, "demande envoyée");

  // A voit la demande (pastille en haut) et l'accepte
  await until(() => A.page.locator("#t-reglages.dot").count(), 10000, "pastille « demande d'ami » chez A");
  await A.page.click("#acc-friends");
  await A.page.click("#am-body [data-amacc]");
  await until(async () => /maintenant amis/.test(await A.page.locator("#am-msg").innerText()), 8000, "amitié acceptée");
  check(await A.page.locator("#t-reglages.dot").count() === 0, "la pastille devrait disparaître");

  // C voit Julie dans ses amis, ouvre son catalogue et lui emprunte une chanson
  await until(async () => (await C.page.locator("#am-body [data-amopen]").count()) === 1, 10000, "Julie apparaît dans les amis de C");
  await C.page.click("#am-body [data-amopen]");
  await until(async () => (await C.page.locator("#fr-list li").count()) === 6, 10000, "C voit les 6 chansons de Julie");
  await C.page.locator("#fr-list [data-borrow]").first().click();
  await until(async () => Object.keys(await songsOf(C.page)).length === 1, 5000, "la chanson empruntée arrive dans le catalogue de C");
  // la fiche de modification s'ouvre tout de suite ; « Enregistrer » ramène au catalogue de l'ami
  await until(() => C.page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "edit"), 5000, "fiche de modification ouverte après l'ajout");
  await C.page.click('#sheet-box [data-ediff="3"]');
  await C.page.click("#sheet-box [data-esave]");
  await until(() => C.page.evaluate(() => document.querySelector("#sheet-box").dataset.kind === "friend"), 5000, "retour au catalogue de l'ami après « Enregistrer »");
  check(Object.values(await songsOf(C.page))[0].diff === 3, "la difficulté choisie dans la fiche n'a pas été enregistrée");
  check((await C.page.locator("#fr-list .done").count()) === 1, "la chanson empruntée devrait être marquée « Déjà là »");
  // soirée : C ajoute Julie, qui chante dans son propre catalogue
  await C.page.click("#sheet-box [data-close]");
  await tab(C.page, "tirage");
  await C.page.click('[data-psheet="people"]');
  await C.page.click(`[data-pfriend="${uidA}"]`);
  await until(async () => /Julie_K[\s\S]*Son catalogue · 6 chansons/.test(await C.page.locator("#sheet-box").innerText()), 10000, "Julie dans la soirée avec ses 6 chansons");
  await C.page.click("#sheet-box [data-close]");
  // à deux, un tour complet : Julie chante une fois
  for (let i = 0; i < 2; i++) { await C.page.click("#screen [data-pnext]"); if ((await C.page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur.p)) === `f:${uidA}`) break; await C.page.click("#screen [data-pdone]"); }
  // un invité pioche dans tous les catalogues présents : 6 chansons sans doublon (celle empruntée par Marco est déjà chez Julie)
  await C.page.click('[data-psheet="people"]');
  await C.page.fill("#p-guest", "Léa");
  await C.page.click("[data-pguest]");
  check(/Léa[\s\S]*Invité · [56] chansons/.test(await C.page.locator("#sheet-box").innerText()), "l'invité devrait avoir les 6 chansons de la soirée, sans doublon");
  await C.page.click("#sheet-box [data-close]");
  const cJ = await C.page.evaluate(() => JSON.parse(localStorage.getItem("karaoke-party")).cur);
  check(Object.values(SEED_TITLES).includes(cJ.title), "la chanson de Julie devrait venir de son catalogue : " + cJ.title);
  await tab(C.page, "reglages");
  await C.page.click("#acc-friends");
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
  await until(() => A.page.locator("#t-reglages.has-av img").count(), 5000, "la photo s'affiche en haut");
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

  // C retire Julie de ses amis : il ne peut plus lire son catalogue
  await C.page.click("#sheet-box [data-unfriend]");
  await C.page.click("#sheet-box [data-unfriend]");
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

test("Compte : personne ne peut lire le catalogue d'un autre", async ({ base }) => {
  const A = await newPhone(base, SEED);
  await signUp(A.page, EMAIL, PASS, true);
  await until(() => A.page.locator("#acc-on").isVisible(), 15000, "compte A créé");
  await welcome(A.page);
  const uidA = await uidOf(A.page);
  await until(async () => Object.keys((await onlineSongs(uidA)) || {}).length === 6, 15000, "catalogue de A en ligne");
  const C = await newPhone(base, null);
  await signUp(C.page, "autre@exemple.fr", PASS, true);
  await until(() => C.page.locator("#acc-on").isVisible(), 15000, "compte C créé");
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

// ---------- Lancement ----------
(async () => {
  const stopEmu = await startEmulators();
  const srv = await startServer();
  browser = await chromium.launch();
  let failed = 0;
  console.log("Vérification de Kararoulette\n");
  for (const t of TESTS) {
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
  console.log(failed ? `\n${failed} vérification(s) en échec sur ${TESTS.length}.` : `\nTout est bon : ${TESTS.length} vérifications réussies.`);
  process.exit(failed ? 1 : 0);
})();
