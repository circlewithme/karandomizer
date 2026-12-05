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

// petit fichier WAV stéréo : une « voix » au centre (440 Hz, identique à gauche et à droite) et des instruments sur les côtés
function wavStereo(sec, center, left, right) {
  const sr = 44100, n = Math.round(sec * sr), b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sr, c = center ? 0.3 * Math.sin(2 * Math.PI * center * t) : 0;
    const l = c + (left ? 0.2 * Math.sin(2 * Math.PI * left * t) : 0), r = c + (right ? 0.2 * Math.sin(2 * Math.PI * right * t) : 0);
    b.writeInt16LE(Math.round(l * 32000), 44 + i * 4); b.writeInt16LE(Math.round(r * 32000), 46 + i * 4);
  }
  return b;
}

test("Karaoké maison : musique, paroles qui défilent, voix retirée, tonalité, calage, tirage", async ({ base }) => {
  const { ctx, page } = await newPhone(base, { s5: SEED.s5 }, { noPrep: true });   // ici, chaque étape est lancée à la main
  // séparation de la voix par l'IA (simulée : la « voix » est le centre, la musique les côtés).
  // Posée dès le départ : sa présence tient aussi lieu de carte graphique pour l'appli.
  await page.evaluate(() => {
    window.__sepN = 0;
    const f = async (l, r) => {
      const n = l.length, v = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n);
      for (let i = 0; i < n; i++) { v[i] = (l[i] + r[i]) / 2; a[i] = (l[i] - r[i]) / 2; b[i] = -a[i] }
      return { voice: { left: v, right: v }, instru: { left: a, right: b } };
    };
    window.KARA_TEST.sep = async (l, r) => { window.__sepN++; return { ...(await f(l, r)), prep: 2, sep: 4, tim: { onnxRun: 3000, stftForward: 500, istft: 400, overlapAdd: 100 } } };
  });
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s5"]');
  await page.waitForSelector('#sheet label[for="k-file"]');
  await page.setInputFiles("#k-file", { name: "hallelujah.wav", mimeType: "audio/wav", buffer: wavStereo(30, 440, 220, 330) });
  await until(async () => /Musique ajoutée/.test(await page.locator("#s-msg").innerText()), 8000, "musique ajoutée");
  check(await page.locator('#sheet [data-kopen="s5"]').isVisible(), "pas de bouton « Lancer le karaoké maison »");
  // le moteur installé : MDX-Net (2 stems, 67 Mo). Un retour à Demucs doit être un choix, pas un accident.
  const moteur = await page.evaluate(() => ({ e: window.KaraEngine.sepEngine, mo: window.KaraEngine.sepMb }));
  check(moteur.e === "mdx" && moteur.mo === 67, "moteur de séparation inattendu : " + JSON.stringify(moteur));
  check(/67 Mo/.test(await page.locator("#k-sep").innerText()), "la fiche n'annonce pas la taille du modèle (67 Mo)");
  await page.click('#sheet [data-ksep="s5"]');
  await until(async () => /Voix séparée/.test(await page.locator("#s-msg").innerText()), 15000, "voix séparée");
  // le message détaille où passe le temps : préparation de l'IA, carte graphique, découpage du son
  const sepMsg = await page.locator("#s-msg").innerText();
  check(/préparer l'IA/.test(sepMsg) && /carte graphique/.test(sepMsg) && /découper le son/.test(sepMsg), "le message ne détaille pas le temps : " + sepMsg);
  const stems = await page.evaluate(() => window.KaraEngine.store.get("hallelujah|leonard cohen").then((r) => ({ i: r.instru && r.instru.size, v: r.voix && r.voix.size })));
  check(stems.i > 30 * 44100 * 4 && stems.v > 30 * 44100 * 2, "musique et voix séparées non enregistrées : " + JSON.stringify(stems));
  check(/Voix séparée par l'IA/.test(await page.locator("#k-sep").innerText()), "la fiche n'indique pas la voix séparée");
  // « Refaire la séparation » : on efface la voix et la musique séparées, puis on refait (pour comparer deux réglages)
  check(await page.locator('#sheet [data-kredo="s5"]').isVisible(), "pas de bouton « Refaire la séparation »");
  await page.click('#sheet [data-kredo="s5"]');
  await until(async () => (await page.evaluate(() => window.__sepN)) === 2, 15000, "seconde séparation");
  await until(async () => /Voix séparée/.test(await page.locator("#s-msg").innerText()), 15000, "voix séparée (2e)");
  check(/Voix séparée par l'IA/.test(await page.locator("#k-sep").innerText()), "la fiche n'indique pas la voix séparée après « Refaire »");
  // réglage d'essai (localhost seulement) : le bouton change le réglage sans recharger la page,
  // pour comparer deux réglages sur la même chanson
  check(await page.locator("#sheet [data-ksepcyc]").isVisible(), "pas de bouton de réglage d'essai dans la fiche");
  await page.click("#sheet [data-ksepcyc]");
  const cyc = await page.evaluate(() => ({ lab: window.KaraEngine.sepLab, b: window.KaraEngine.sepBatch }));
  check(cyc.lab === "lot2" && cyc.b === 2, "le bouton de réglage d'essai ne change pas le réglage : " + JSON.stringify(cyc));
  check(/Réglage d'essai/.test(await page.locator("#s-msg").innerText()), "le bouton n'explique pas ce qu'il vient de faire");
  // paroles : un .lrc collé
  await page.click('#sheet [data-klyr="s5"]');
  await page.fill("#k-text", "[ti:Hallelujah]\n[00:00.30]Première ligne\n[00:01.80]Deuxième ligne\n[00:25.00]Dernière ligne");
  await page.click("#sheet [data-ksavel]");
  await until(async () => /3 lignes calées/.test(await page.locator("#k-msg").innerText()), 3000, "paroles enregistrées");
  await page.click("#sheet [data-kback]");
  await page.click('#sheet [data-kopen="s5"]');
  await page.waitForSelector("#kara:not([hidden]) .k-bar:not([hidden])");
  await until(async () => /Deuxième ligne/.test(await page.locator("#kara .k-cur").innerText().catch(() => "")), 6000, "la deuxième ligne s'affiche en rythme");
  check(/Dernière ligne/.test(await page.locator("#kara .k-next").innerText()), "la ligne suivante n'est pas annoncée");
  // le jaune avance mot par mot dans l'ordre de lecture (jamais un mot plus loin coloré avant un mot plus haut)
  await page.waitForTimeout(300);
  const ws = await page.$$eval("#kara .k-cur .kw", (e) => e.map((x) => +(x.style.getPropertyValue("--w") || 0)));
  check(ws.length === 2 && ws.every((v, k) => k === 0 || v <= ws[k - 1]) && ws[0] > 0, "le jaune n'avance pas mot par mot : " + JSON.stringify(ws));
  // longue pause musicale : ♪ et compte à rebours
  await page.evaluate(() => { const k = document.querySelector("#kara .k-seek"); k.value = 15; k.dispatchEvent(new Event("change")) });
  await until(async () => /♪/.test(await page.locator("#kara .k-cur").innerText()), 3000, "pause musicale affichée");
  // voix retirée, tonalité +1, vitesse 90 %
  await page.click('#kara [data-kvoice="0"]');
  check((await page.getAttribute('#kara [data-kvoice="0"]', "aria-pressed")) === "true", "« Sans » la voix non choisi");
  check(/Voix séparée par l'IA/.test(await page.locator("#kara .k-body").innerText()), "le lecteur n'utilise pas la voix séparée");
  await page.click('#kara [data-kpitch="1"]');
  await page.click('#kara [data-kspeed="-5"]');
  await page.click('#kara [data-kspeed="-5"]');
  await until(async () => /\+1/.test(await page.locator("#kara .k-opt").nth(1).innerText()) && /90 %/.test(await page.locator("#kara .k-opt").nth(2).innerText()), 2000, "réglages affichés");
  await until(async () => (await page.locator("#kara .k-busy").innerText()) === "" && (await page.evaluate(() => document.querySelector("#kara .k-busy") !== null)), 15000, "tonalité prête");
  // le moteur lui-même : la voix au centre disparaît, l'étirement garde la bonne durée
  const eng = await page.evaluate(async () => {
    const E = window.KaraEngine, sr = 44100, n = sr * 2, energy = async (voice, center) => {
      const pl = new E.Player(); pl.ctx = new OfflineAudioContext(2, n, sr); pl.graph(); pl.setVoice(voice);
      const b = pl.ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin(2 * Math.PI * 440 * i / sr) + (center ? 0 : (c ? 0.2 : -0.2) * Math.sin(2 * Math.PI * 300 * i / sr)) }
      const s = pl.ctx.createBufferSource(); s.buffer = b; s.connect(pl.inp); s.start();
      const out = await pl.ctx.startRendering(); let e = 0; for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = sr; i < n; i++) e += d[i] * d[i] } return e;
    };
    const withV = await energy(1, true), without = await energy(0, true), sides = await energy(0, false);
    const ctx = new OfflineAudioContext(2, 10, sr), b = ctx.createBuffer(2, sr * 3, sr);
    const st = await E.stretch(ctx, b, 1.25), lrc = E.parseLRC("[offset:500]\n[00:01.00][00:03.50]Refrain\n[01:02.25]Fin <00:01.00>mot");
    return { ratio: without / withV, sides: sides / withV, len: st.length / b.length, lrc, back: E.toLRC([{ t: 62.25, x: "Fin" }]) };
  });
  check(eng.ratio < 0.05, "la voix au centre n'est pas retirée (reste " + (eng.ratio * 100).toFixed(1) + " %)");
  check(eng.sides > 0.1, "les instruments sur les côtés ont disparu avec la voix");
  check(Math.abs(eng.len - 1.25) < 0.01, "étirement de la mauvaise durée : " + eng.len);
  check(eng.lrc.length === 3 && eng.lrc[0].t === 0.5 && eng.lrc[1].t === 3 && eng.lrc[2].x === "Fin mot", "lecture LRC fausse : " + JSON.stringify(eng.lrc));
  check(eng.back === "[01:02.25]Fin", "écriture LRC fausse : " + eng.back);
  // calage automatique : l'IA est simulée (elle entend un mot parasite au début et rate la 3e ligne)
  const al = await page.evaluate(() => window.KaraEngine.align(["Première ligne", "Deuxième ligne", "Troisième ligne là", "Dernière ligne"],
    [{ w: "Sous-titres", t: 0.1 }, { w: "première", t: 1 }, { w: "ligne", t: 1.4 }, { w: "deuxième", t: 4 }, { w: "ligne,", t: 4.3 }, { w: "Dernière", t: 12 }, { w: "lignes", t: 12.4 }]));
  check(al.found === 3 && JSON.stringify(al.lines.map((l) => l.t)) === "[1,4,7.2,12]", "alignement faux : " + JSON.stringify(al));
  // avec la voix séparée : on chante de 5 à 8 s, de 10 à 13 s et de 30 à 33 s ; l'IA « entend » une ligne à 20 s, pendant la musique seule
  const al2 = await page.evaluate(() => {
    const E = window.KaraEngine, sr = 16000, a = new Float32Array(sr * 40);
    for (const [x, y] of [[5, 8], [10, 13], [30, 33]]) for (let i = x * sr; i < y * sr; i++) a[i] = 0.3 * Math.sin(2 * Math.PI * 220 * i / sr);
    const segs = E.vad(a);
    return { segs, r: E.align(["Bonjour tout le monde", "Encore une phrase", "Et voici la fin"],
      [{ w: "Bonjour", t: 5 }, { w: "monde", t: 5.9 }, { w: "Encore une phrase", t: 20 }, { w: "voici", t: 30.4 }, { w: "fin", t: 31 }], segs) };
  });
  // l'IA qui tourne en boucle (4 mots à la même seconde) est ignorée ; la vitesse du chant est mesurée (0,2 s par mot) ;
  // une ligne répétée du refrain prend ce qui a été entendu dans la première des deux
  const al3 = await page.evaluate(() => window.KaraEngine.align(["Un deux trois quatre", "Le refrain magique", "Autre chose ici", "Le refrain magique", "Fin du morceau"],
    [{ w: "Un", t: 1 }, { w: "deux", t: 1.2 }, { w: "trois", t: 1.4 }, { w: "quatre", t: 1.6 }, { w: "refrain", t: 5 }, { w: "magique", t: 5.4 },
     { w: "fin", t: 7 }, { w: "du", t: 7 }, { w: "morceau", t: 7.01 }, { w: "fin", t: 7.02 }, { w: "fin", t: 20 }, { w: "morceau", t: 20.5 }]));
  check(JSON.stringify(al3.lines.map((l) => l.t)) === "[1,4.8,9.87,14.93,20]", "calage avec boucle de l'IA / refrain faux : " + JSON.stringify(al3.lines));
  check(JSON.stringify(al2.segs) === '[{"a":5,"b":8},{"a":10,"b":13},{"a":30,"b":33}]', "passages chantés mal repérés : " + JSON.stringify(al2.segs));
  check(JSON.stringify(al2.r.lines[0].w.map((w) => w.t)) === "[5,5.45,5.73,5.9]", "heure des mots fausse : " + JSON.stringify(al2.r.lines[0].w));
  check(JSON.stringify(al2.r.lines.map((l) => ({ t: l.t, x: l.x }))) === '[{"t":5,"x":"Bonjour tout le monde"},{"t":10,"x":"Encore une phrase"},{"t":13.3,"x":""},{"t":30,"x":"Et voici la fin"},{"t":33.3,"x":""}]',
    "calage avec les passages chantés faux : " + JSON.stringify(al2.r.lines));
  await page.keyboard.press("Escape");
  await page.evaluate(() => (window.KARA_TEST.asr = async (audio) => audio.length > 16000 * 29 ? [{ w: "Première", t: 2 }, { w: "ligne", t: 2.4 }, { w: "Deuxième", t: 6 }, { w: "ligne", t: 6.5 }, { w: "Dernière", t: 20 }, { w: "ligne", t: 20.4 }] : []));
  await page.click('#sheet [data-klyr="s5"]');
  await page.fill("#k-text", "Première ligne\nDeuxième ligne\nDernière ligne");
  await page.click('#sheet [data-kauto="s5"]');
  await until(async () => /Paroles calées : 3 lignes entendues/.test(await page.locator("#k-msg").innerText()), 8000, "calage automatique terminé");
  const auto = await page.evaluate(() => window.KaraEngine.store.get("hallelujah|leonard cohen").then((r) => r.lrc));
  check(auto === "[00:02.00]<00:02.00>Première <00:02.40>ligne\n[00:06.00]<00:06.00>Deuxième <00:06.50>ligne\n[00:20.00]<00:20.00>Dernière <00:20.40>ligne\n[00:30.30]", "calage automatique mal enregistré : " + auto);
  await until(async () => await page.locator("#sheet [data-kreport]").isVisible(), 3000, "bouton du rapport de calage");
  await page.click("#sheet [data-kback]");
  await page.click('#sheet [data-kopen="s5"]');
  await page.waitForSelector("#kara:not([hidden]) .k-bar:not([hidden])");
  // recaler les paroles en écoutant
  await page.click("#kara [data-kresync]");
  await page.waitForSelector("#kara [data-ktap]");
  check(/Première ligne/.test(await page.locator("#kara .k-cur").innerText()), "le calage ne montre pas la première ligne");
  await page.waitForTimeout(400);
  await page.click("#kara [data-ktap]");
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.click("#kara [data-kfin]");
  const getRec = () => page.evaluate(() => window.KaraEngine.store.get("hallelujah|leonard cohen").then((r) => r && { lrc: r.lrc, text: r.text, name: r.name }));
  await until(async () => /Dernière ligne/.test((await getRec()).text || ""), 3000, "calage enregistré");
  const rec = await getRec();
  check(rec && rec.lrc.split("\n").length === 2 && /Deuxième ligne/.test(rec.lrc), "calage non enregistré : " + JSON.stringify(rec));
  check(/Dernière ligne/.test(rec.text), "les lignes pas encore calées sont perdues");
  await page.keyboard.press("Escape");
  check(await page.locator("#kara").isHidden(), "Échap ne ferme pas le karaoké");
  // LRCLIB (simulé) : paroles calées mot par mot, enregistrées, et le jaune suit l'heure de chaque mot
  // comme l'écrit LRCLIB : listes non décalées sous leur titre, et un mot en deux syllabes (« Hel » + « lo »)
  const LF = "version: '1.0'\nmetadata:\n  title: Hallelujah\n  artist: Leonard Cohen\n  instrumental: false\nlines:\n- text: Hello world\n  start_ms: 1000\n  end_ms: 5000\n  words:\n  - text: Hel\n    start_ms: 1000\n  - text: 'lo '\n    start_ms: 1300\n  - text: world\n    start_ms: 2500\n- text: \"It's me\"\n  start_ms: 6000\n  words: []\nplain: |\n  Hello world\n  It's me\n";
  let lrcAsked = "";
  await ctx.route("https://lrclib.net/**", (route) => {
    const req = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "lrclib-client, content-type" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const u = new URL(req.url());
    if (u.pathname === "/api/get") lrcAsked = req.url();
    // la version trouvée d'abord n'est calée que ligne par ligne ; une autre (id 7) l'est mot par mot
    const body = u.pathname === "/api/get" ? { id: 3, trackName: "Hallelujah", artistName: "Leonard Cohen", duration: 31, instrumental: false, hasWordSync: false, syncedLyrics: "[00:01.00]Hello world\n[00:06.00]It's me" }
      : u.pathname === "/api/v2/search" ? [{ id: 3, duration: 31, hasWordSync: false }, { id: 9, duration: 45, hasWordSync: true, instrumental: false }, { id: 7, duration: 30, hasWordSync: true, instrumental: false }]
      : u.pathname === "/api/get/7" ? { id: 7, trackName: "Hallelujah", artistName: "Leonard Cohen", duration: 30, instrumental: false, hasWordSync: true, syncedLyrics: "[00:01.00]Hello world\n[00:06.00]It's me", lyricsfile: LF } : null;
    route.fulfill(body ? { contentType: "application/json", headers: cors, body: JSON.stringify(body) } : { status: 404, headers: cors, body: "" });
  });
  await page.click('#sheet [data-klyr="s5"]');
  await page.click('#sheet [data-klrclib="s5"]');
  await until(async () => /trouvées sur LRCLIB : 2 lignes, calées mot par mot/.test(await page.locator("#k-msg").innerText()), 8000, "paroles LRCLIB");
  check(/version n° 7\b/.test(await page.locator("#k-msg").innerText()), "mauvaise version LRCLIB (celle de 45 s ne doit pas être prise)");
  check(/track_name=Hallelujah/.test(lrcAsked) && /duration=30/.test(lrcAsked), "LRCLIB mal interrogé : " + lrcAsked);
  const lr = await page.evaluate(() => window.KaraEngine.store.get("hallelujah|leonard cohen").then((r) => r.lrc));
  check(lr === "[00:01.00]<00:01.00>Hello <00:02.50>world\n[00:06.00]It's me", "paroles LRCLIB mal enregistrées : " + lr);
  // pas de version à 1 s près : une version jusqu'à 3 s d'écart est prise en dernier recours (écart signalé) ; au-delà, rien
  const near3 = await page.evaluate(() => window.KaraEngine.lrclib("Hallelujah", "Leonard Cohen", 33.2, 3, 1));
  check(near3 && near3.id === 3 && near3.gap === 2.2, "une version à 2,2 s d'écart devrait être prise en dernier recours : " + JSON.stringify(near3 && { id: near3.id, gap: near3.gap, far: near3.far }));
  const far = await page.evaluate(() => window.KaraEngine.lrclib("Hallelujah", "Leonard Cohen", 35, 3, 1));
  check(far && far.far === 4, "une version à 4 s d'écart ne doit pas être prise : " + JSON.stringify(far && { far: far.far, id: far.id }));
  await page.click("#sheet [data-kback]");
  await page.click('#sheet [data-kopen="s5"]');
  await page.waitForSelector("#kara:not([hidden]) .k-bar:not([hidden])");
  await page.evaluate(() => { const k = document.querySelector("#kara .k-seek"); k.value = 2; k.dispatchEvent(new Event("change")) });
  await until(async () => { const v = await page.$$eval("#kara .k-cur .kw", (e) => e.map((x) => +(x.style.getPropertyValue("--w") || 0))); return v.length === 2 && v[0] > 0.3 && v[0] < 1 && v[1] === 0 }, 3000, "le jaune suit l'heure de chaque mot (Hello en cours, world pas encore)");
  const sh = await page.evaluate(() => { const E = window.KaraEngine, L = [1, 5, 9, 13].map((t) => ({ t, x: "ligne" })); return E.fitShift(L, [1.5, 5.5, 9.5, 13.5].map((a) => ({ a, b: a + 2 }))) });
  check(sh === 0.5, "recalage des paroles LRCLIB sur le fichier faux : " + sh);
  await page.keyboard.press("Escape");
  await page.click("#sheet [data-close]");
  // depuis le tirage : bouton « Karaoké maison », « J'ai chanté » compte la chanson
  await tab(page, "tirage");
  await page.click("#spot");
  await page.waitForSelector("#screen [data-kdraw]");
  await page.click("#screen [data-kdraw]");
  await page.waitForSelector("#kara:not([hidden]) [data-kdone]");
  await page.click("#kara [data-kdone]");
  check(await page.locator("#kara").isHidden(), "le karaoké reste ouvert après « J'ai chanté »");
  check((await songsOf(page)).s5.sung === 1, "« J'ai chanté » dans le karaoké n'a pas compté la chanson");
  // retirer la musique : deux appuis
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s5"]');
  await page.click('#sheet [data-kdel="s5"]');
  await page.click('#sheet [data-kdel="s5"]');
  await until(async () => await page.locator('#sheet label[for="k-file"]').isVisible(), 3000, "musique retirée");
  await ctx.close();
});

test("Karaoké maison : sans carte graphique, l'IA n'est pas proposée", async ({ base }) => {
  // téléphone ou télé : pas de carte graphique utilisable (ici, Chromium sans GPU). La séparation par l'IA
  // prendrait des heures sur le processeur : l'appli doit le dire et ne pas la lancer.
  const { ctx, page } = await newPhone(base, { s5: SEED.s5 }, { noPrep: true });
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s5"]');
  await page.waitForSelector('#sheet label[for="k-file"]');
  await page.setInputFiles("#k-file", { name: "hallelujah.wav", mimeType: "audio/wav", buffer: wavStereo(3, 440, 220, 330) });
  await until(async () => /Musique ajoutée/.test(await page.locator("#s-msg").innerText()), 8000, "musique ajoutée");
  check((await page.evaluate(() => window.KaraEngine.sepGpu())) === false, "le test croit avoir une carte graphique");
  check((await page.locator("#sheet [data-ksep]").count()) === 0, "le bouton « Séparer la voix avec l'IA » est proposé sans carte graphique");
  const txt = await page.locator("#k-sep").innerText();
  check(/besoin d'une carte graphique/.test(txt), "la fiche n'explique pas pourquoi l'IA n'est pas proposée : " + txt);
  // le reste du karaoké maison reste disponible (lecture, paroles, tonalité, méthode rapide)
  check(await page.locator('#sheet [data-kopen="s5"]').isVisible(), "le karaoké maison devrait rester disponible sans carte graphique");
  // et le catalogue signale d'un micro les chansons prêtes pour le karaoké maison
  await page.click("#sheet [data-close]");
  await tab(page, "catalogue");
  const row = await page.locator('#list button[data-id="s5"]').innerText();
  check(/🎤/.test(row), "pas de repère « prête en karaoké maison » dans la liste : " + row);
  await ctx.close();
});

test("Karaoké maison : dossier de musique, voix et paroles préparées toutes seules", async ({ base }) => {
  const { ctx, page } = await newPhone(base, { s1: SEED.s1, s3: SEED.s3, s5: SEED.s5 });
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "lrclib-client, content-type" };
  await ctx.route("https://lrclib.net/**", (route) => {
    const req = route.request(), u = new URL(req.url()), t = u.searchParams.get("track_name") || "";
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    let body = null;
    // Dancing Queen : paroles calées ligne par ligne ; Highway to Hell : seulement le texte (l'IA doit le caler)
    if (u.pathname === "/api/get" && t === "Dancing Queen") body = { id: 1, duration: 12, instrumental: false, hasWordSync: false, syncedLyrics: "[00:01.00]You can dance\n[00:04.00]You can jive" };
    else if (u.pathname === "/api/search" && t === "Highway to Hell") body = [{ id: 5, duration: 12, instrumental: false, plainLyrics: "Living easy\nLiving free" }];
    else if (u.pathname === "/api/v2/search") body = [];
    route.fulfill(body ? { contentType: "application/json", headers: cors, body: JSON.stringify(body) } : { status: 404, headers: cors, body: "" });
  });
  await page.evaluate(() => {
    window.KARA_TEST.sep = async (l, r) => { const n = l.length, v = new Float32Array(n), a = new Float32Array(n); for (let i = 0; i < n; i++) { v[i] = (l[i] + r[i]) / 2; a[i] = (l[i] - r[i]) / 2 } return { voice: { left: v, right: v }, instru: { left: a, right: a } } };
    window.KARA_TEST.asr = async () => [{ w: "Living", t: 1 }, { w: "easy", t: 1.5 }, { w: "Living", t: 3 }, { w: "free", t: 3.5 }];
  });
  await tab(page, "reglages");
  // un vrai dossier sur le disque (le choix d'un dossier l'exige)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kara-musique-"));
  fs.writeFileSync(path.join(dir, "ABBA - Dancing Queen.wav"), wavStereo(12, 440, 220, 330));
  fs.writeFileSync(path.join(dir, "07 - Highway to Hell.wav"), wavStereo(12, 330, 220, 0));
  fs.writeFileSync(path.join(dir, "Inconnu - Truc.wav"), wavStereo(2, 440, 0, 0));
  fs.writeFileSync(path.join(dir, "pochette.jpg"), "x");
  await page.setInputFiles("#k-dir", dir);
  await until(async () => /2 musiques retrouvées et ajoutées sur 3 fichiers/.test(await page.locator("#k-dirmsg").innerText()), 8000, "musiques retrouvées dans le dossier");
  const rec = (k) => page.evaluate((k) => window.KaraEngine.store.get(k).then((r) => r && { voix: !!r.voix, lrc: r.lrc, src: r.src || "", pend: !!r.pend }), k);
  await until(async () => { const a = await rec("dancing queen|abba"), b = await rec("highway to hell|ac dc"); return a && b && a.voix && b.voix && a.lrc && b.lrc && !a.pend && !b.pend }, 20000, "voix séparée et paroles calées pour les deux chansons");
  const a = await rec("dancing queen|abba"), b = await rec("highway to hell|ac dc");
  check(a.src === "lrclib" && /You can jive/.test(a.lrc), "paroles LRCLIB non prises pour Dancing Queen : " + JSON.stringify(a));
  check(/^\[00:01\.00\]<00:01\.00>Living <00:01\.50>easy\n\[00:03\.00\]/.test(b.lrc), "texte de LRCLIB non calé par l'IA pour Highway to Hell : " + JSON.stringify(b.lrc));
  check(!(await rec("hallelujah|leonard cohen")), "une chanson sans fichier a reçu une musique");
  await until(async () => /Préparation terminée/.test(await page.locator("#k-prep").innerText()), 5000, "état « Préparation terminée » dans Réglages");
  // étiquettes d'un vrai MP3 (ID3, accents en UTF-16) et noms de fichiers
  const tg = await page.evaluate(async () => {
    const enc = (s) => { const b = []; for (const c of s) { const x = c.charCodeAt(0); b.push(x & 255, x >> 8) } return b };
    const fr = (id, body) => { const n = body.length; return [...id].map((c) => c.charCodeAt(0)).concat([0, 0, 0, n, 0, 0], body) };
    const frames = fr("TIT2", [1, 0xff, 0xfe, ...enc("Ne me quitte pas")]).concat(fr("TPE1", [3, ...new TextEncoder().encode("Jacques Brel")]));
    const n = frames.length, head = [0x49, 0x44, 0x33, 3, 0, 0, 0, 0, (n >> 7) & 127, n & 127];
    return { id3: await window.KaraEngine.readTags(new Blob([new Uint8Array([...head, ...frames, 0, 0, 0])])), nm: window.KaraEngine.nameTags("03 - Zombie.flac", "Musique/The Cranberries/No Need to Argue/03 - Zombie.flac") };
  });
  check(tg.id3.title === "Ne me quitte pas" && tg.id3.artist === "Jacques Brel", "étiquettes ID3 mal lues : " + JSON.stringify(tg.id3));
  check(tg.nm.title === "Zombie" && tg.nm.artist === "The Cranberries", "nom de fichier mal lu : " + JSON.stringify(tg.nm));
  fs.rmSync(dir, { recursive: true, force: true });
  await ctx.close();
});

test("Karaoké maison : une musique séparée sur l'ordinateur s'associe toute seule", async ({ base }) => {
  // le programme de l'ordinateur (outils/separation) écrit deux fichiers par chanson ; l'appli doit
  // les associer à la bonne chanson, sans rien recalculer
  const { ctx, page } = await newPhone(base, { s4: SEED.s4 }, { noPrep: true });
  await tab(page, "reglages");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kara-sep-"));
  fs.writeFileSync(path.join(dir, "The Cranberries - Zombie (Instrumental).wav"), wavStereo(3, 0, 220, 330));
  fs.writeFileSync(path.join(dir, "The Cranberries - Zombie (Voix).wav"), wavStereo(3, 440, 0, 0));
  await page.setInputFiles("#k-dir", dir);
  await until(async () => /1 musique retrouvée/.test(await page.locator("#k-dirmsg").innerText()), 8000, "paire musique + voix trouvée");
  const r = await page.evaluate(() => window.KaraEngine.store.get("zombie|the cranberries").then((x) => x && ({ v: !!x.voix, ext: !!x.ext, name: x.name, as: x.audio.size, vs: x.voix.size })));
  check(r && r.v && r.ext, "la voix du fichier séparé n'est pas enregistrée : " + JSON.stringify(r));
  check(r && /\(Instrumental\)/.test(r.name), "ce n'est pas la musique (instrumental) qui a été prise : " + (r && r.name));
  check(r && r.as > 3 * 44100 * 2 && r.vs > 3 * 44100 * 1.5, "contenu inattendu pour la musique et la voix : " + JSON.stringify(r));
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s4"]');
  await page.waitForSelector("#k-sep .hint");
  const txt = await page.locator("#k-sep").innerText();
  check(/séparées sur l'ordinateur/.test(txt), "la fiche ne dit pas que la séparation vient de l'ordinateur : " + txt);
  check((await page.locator('#sheet [data-kredo="s4"]').count()) === 0, "« Refaire la séparation » ne devrait pas être proposé pour des fichiers importés");
  check(await page.locator('#sheet [data-kopen="s4"]').isVisible(), "le karaoké maison devrait être disponible");
  fs.rmSync(dir, { recursive: true, force: true });
  await ctx.close();
});

test("Karaoké maison : arrêter et reprendre la préparation automatique", async ({ base }) => {
  const { ctx, page } = await newPhone(base, { s1: SEED.s1, s3: SEED.s3 });
  await ctx.route("https://lrclib.net/**", (route) => route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" }));
  const slowSep = (ms) => page.evaluate((ms) => {
    window.KARA_TEST.sep = async (l, r) => {
      await new Promise((ok) => setTimeout(ok, ms));
      const n = l.length, v = new Float32Array(n), a = new Float32Array(n);
      for (let i = 0; i < n; i++) { v[i] = (l[i] + r[i]) / 2; a[i] = (l[i] - r[i]) / 2 }
      return { voice: { left: v, right: v }, instru: { left: a, right: a } };
    };
  }, ms);
  await tab(page, "reglages");
  await slowSep(1500);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kara-stop-"));
  fs.writeFileSync(path.join(dir, "ABBA - Dancing Queen.wav"), wavStereo(12, 440, 220, 330));
  fs.writeFileSync(path.join(dir, "07 - Highway to Hell.wav"), wavStereo(12, 330, 220, 0));
  await page.setInputFiles("#k-dir", dir);
  await until(async () => /2 musiques retrouvées/.test(await page.locator("#k-dirmsg").innerText()), 8000, "musiques retrouvées");
  // le bouton d'arrêt apparaît dès que la préparation travaille
  await until(async () => page.locator("#k-stop").isVisible(), 5000, "bouton « Arrêter » visible");
  await page.click("#k-stop");
  check(/en pause/.test(await page.locator("#k-prep").innerText()), "l'état devrait dire « en pause » : " + (await page.locator("#k-prep").innerText()));
  check((await page.locator("#k-stop").innerText()).includes("Reprendre"), "le bouton devrait proposer « Reprendre »");
  const nb = () => page.evaluate(async () => {
    const k = window.KaraEngine, ks = await k.store.keys();
    let voix = 0, pend = 0;
    for (const key of ks) { const r = await k.store.get(key); if (r && r.voix) voix++; if (r && r.pend) pend++ }
    return { voix, pend };
  });
  // la chanson en cours finit, mais la file s'arrête là
  await page.waitForTimeout(4000);
  const mid = await nb();
  check(mid.voix <= 1, "une seule chanson devrait être préparée après l'arrêt : " + JSON.stringify(mid));
  check(mid.pend >= 1, "la chanson non préparée doit rester en attente : " + JSON.stringify(mid));
  // après rechargement, rien ne repart tout seul
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForTimeout(2500);
  check(/en pause/.test(await page.locator("#k-prep").innerText()), "la pause doit être gardée après rechargement : " + (await page.locator("#k-prep").innerText()));
  check((await nb()).voix === mid.voix, "aucune chanson ne doit être préparée pendant la pause");
  // « Reprendre » relance la file
  await slowSep(200);
  await page.click("#k-stop");
  await until(async () => { const s = await nb(); return s.voix === 2 && s.pend === 0 }, 15000, "les deux chansons préparées après « Reprendre »");
  await until(async () => /Préparation terminée/.test(await page.locator("#k-prep").innerText()), 5000, "état final");
  check(!(await page.locator("#k-stop").isVisible()), "le bouton doit disparaître quand tout est prêt");
  fs.rmSync(dir, { recursive: true, force: true });
  await ctx.close();
});

test("Karaoké maison : tout supprimer et recommencer", async ({ base }) => {
  const { ctx, page } = await newPhone(base, { s1: SEED.s1, s3: SEED.s3 });
  await ctx.route("https://lrclib.net/**", (route) => route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" }));
  await page.evaluate(() => {
    window.KARA_TEST.sep = async (l, r) => {
      const n = l.length, v = new Float32Array(n), a = new Float32Array(n);
      for (let i = 0; i < n; i++) { v[i] = (l[i] + r[i]) / 2; a[i] = (l[i] - r[i]) / 2 }
      return { voice: { left: v, right: v }, instru: { left: a, right: a } };
    };
  });
  await tab(page, "reglages");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kara-wipe-"));
  fs.writeFileSync(path.join(dir, "ABBA - Dancing Queen.wav"), wavStereo(12, 440, 220, 330));
  fs.writeFileSync(path.join(dir, "07 - Highway to Hell.wav"), wavStereo(12, 330, 220, 0));
  await page.setInputFiles("#k-dir", dir);
  await until(async () => /2 musiques retrouvées/.test(await page.locator("#k-dirmsg").innerText()), 8000, "musiques retrouvées");
  const keys = () => page.evaluate(async () => (await window.KaraEngine.store.keys()).length);
  await until(async () => (await page.evaluate(async () => {
    const k = window.KaraEngine, ks = await k.store.keys();
    let voix = 0;
    for (const key of ks) { const r = await k.store.get(key); if (r && r.voix) voix++ }
    return voix;
  })) === 2, 20000, "les deux musiques préparées avant la suppression");
  // premier appui : il demande confirmation, rien n'est encore supprimé
  await page.click("#k-wipe");
  check(/Confirmer/.test(await page.locator("#k-wipe").innerText()), "le bouton devrait demander confirmation : " + (await page.locator("#k-wipe").innerText()));
  check(/2 musiques/.test(await page.locator("#k-wipemsg").innerText()), "le message devrait annoncer 2 musiques : " + (await page.locator("#k-wipemsg").innerText()));
  check((await keys()) === 2, "rien ne doit être supprimé au premier appui");
  // deuxième appui : tout part
  await page.click("#k-wipe");
  await until(async () => (await keys()) === 0, 8000, "musiques supprimées de l'appareil");
  await until(async () => /Tout est supprimé/.test(await page.locator("#k-wipemsg").innerText()), 5000, "message de fin");
  check((await page.locator("#k-wipe").innerText()).includes("Supprimer toutes les musiques"), "le bouton doit redevenir normal");
  check(!(await page.locator("#k-stop").isVisible()), "plus rien ne doit être en préparation");
  // le catalogue n'est pas touché
  const nbSongs = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("karaoke-songs"))).length);
  check(nbSongs === 2, "le catalogue doit garder ses 2 chansons : " + nbSongs);
  // et ça reste vide après rechargement (rien ne se remet en préparation tout seul)
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await page.waitForTimeout(2500);
  check((await keys()) === 0, "les musiques doivent rester supprimées après rechargement");
  check(!/en pause/.test(await page.locator("#k-prep").innerText()), "la pause ne doit pas rester : " + (await page.locator("#k-prep").innerText()));
  // une chanson du catalogue propose de nouveau d'ajouter sa musique
  await tab(page, "catalogue");
  await page.click('#list button[data-id="s1"]');
  await until(async () => page.locator('#sheet label[for="k-file"]').isVisible(), 5000, "la fiche propose d'ajouter la musique");
  fs.rmSync(dir, { recursive: true, force: true });
  await ctx.close();
});

test("Karaoké maison : réglages d'essai du moteur (localhost seulement)", async ({ base }) => {
  // ?sep=… ne marche que sur localhost : la version en ligne ignore ce paramètre
  const { ctx, page } = await newPhone(base + "?sep=kara2", {}, { noPrep: true });
  const e = await page.evaluate(() => ({ m: window.KaraEngine.sepModel, mo: window.KaraEngine.sepMb, lab: window.KaraEngine.sepLab, b: window.KaraEngine.sepBatch }));
  check(e.lab === "kara2" && e.m === "UVR_MDXNET_KARA_2" && e.mo === 53 && e.b === 2, "réglage d'essai non appliqué : " + JSON.stringify(e));
  // une valeur inconnue ne change rien
  await page.goto(base + "?sep=nimporte");
  await page.waitForSelector("#screen");
  const d = await page.evaluate(() => ({ m: window.KaraEngine.sepModel, lab: window.KaraEngine.sepLab, b: window.KaraEngine.sepBatch }));
  check(d.lab === "" && d.m === "UVR-MDX-NET-Voc_FT" && d.b === 1, "une valeur inconnue devrait être ignorée (et le lot rester à 1) : " + JSON.stringify(d));
  // le lot de passages se règle aussi par l'adresse
  await page.goto(base + "?sep=lot2");
  await page.waitForSelector("#screen");
  const l2 = await page.evaluate(() => ({ lab: window.KaraEngine.sepLab, b: window.KaraEngine.sepBatch }));
  check(l2.lab === "lot2" && l2.b === 2, "?sep=lot2 devrait calculer deux passages à la fois : " + JSON.stringify(l2));
  // la nouvelle voie vers la carte graphique (WebNN) se choisit aussi
  await page.goto(base + "?sep=nn");
  await page.waitForSelector("#screen");
  const nn = await page.evaluate(() => ({ lab: window.KaraEngine.sepLab, ep: window.KaraEngine.sepEp }));
  check(nn.lab === "nn" && nn.ep === "webnn", "?sep=nn devrait demander WebNN : " + JSON.stringify(nn));
  await ctx.close();
});

test("Karaoké maison : la liste à télécharger pour le programme de l'ordinateur", async ({ base }) => {
  const seed = { s1: { ...SEED.s1, link: "https://www.youtube.com/watch?v=xFrGuyw1V8s" }, s2: SEED.s2, s3: SEED.s3 };
  const { ctx, page } = await newPhone(base, seed, { noPrep: true });
  await tab(page, "reglages");

  // le panneau annonce combien de chansons n'ont pas encore de musique ici
  await until(async () => /Mon catalogue \(3\)/.test(await page.locator("#k-dl-cat").innerText()), 5000, "compte des chansons sans musique");
  check(/Mes playlists \(0\)/.test(await page.locator("#k-dl-pl").innerText()), "aucune playlist ne devrait être comptée : " + (await page.locator("#k-dl-pl").innerText()));

  // « Mon catalogue » écrit a-telecharger.json
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#k-dl-cat")]);
  check(dl.suggestedFilename() === "a-telecharger.json", "nom du fichier : " + dl.suggestedFilename());
  const list = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  check(list.type === "a-telecharger" && Array.isArray(list.songs), "le fichier n'a pas la bonne forme : " + JSON.stringify(list).slice(0, 200));
  check(list.songs.length === 3, "il devrait y avoir 3 chansons, il y en a " + list.songs.length);
  check(list.songs.every((s) => s.title && "artist" in s && s.url === ""), "chaque chanson doit avoir un titre, un artiste et pas d'adresse par défaut : " + JSON.stringify(list.songs));
  check(/Liste prête : 3 chansons/.test(await page.locator("#k-dlmsg").innerText()), "message de fin : " + (await page.locator("#k-dlmsg").innerText()));

  // le réglage « liens YouTube » ajoute l'adresse des chansons qui en ont une
  await page.click("#k-dl-link");
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("#k-dl-cat")]);
  const list2 = JSON.parse(fs.readFileSync(await dl2.path(), "utf8"));
  const withUrl = list2.songs.filter((s) => s.url);
  check(withUrl.length === 1 && withUrl[0].title === "Dancing Queen", "seule Dancing Queen a un lien YouTube : " + JSON.stringify(withUrl));
  check(withUrl[0] && withUrl[0].url === "https://www.youtube.com/watch?v=xFrGuyw1V8s", "adresse YouTube attendue : " + (withUrl[0] && withUrl[0].url));

  // playlists Deezer cochées : leurs chansons sont proposées (sans doublon)
  await page.evaluate(() => {
    localStorage.setItem("karaoke-party", JSON.stringify({ people: [], source: "pl", pls: ["7280809544"], round: [], done: [], seen: [], started: false }));
    localStorage.setItem("karaoke-deezer", JSON.stringify({ 7280809544: { at: Date.now(), name: "Karaoke Hits", items: [{ title: "Halo", artist: "Beyoncé", art: "" }, { title: "Take on Me", artist: "a-ha", art: "" }] } }));
  });
  await page.reload();
  await page.waitForSelector("#screen");
  await tab(page, "reglages");
  await until(async () => /Mes playlists \(2\)/.test(await page.locator("#k-dl-pl").innerText()), 5000, "compte des chansons des playlists");
  const [dl3] = await Promise.all([page.waitForEvent("download"), page.click("#k-dl-pl")]);
  const list3 = JSON.parse(fs.readFileSync(await dl3.path(), "utf8"));
  check(list3.songs.length === 2 && list3.songs[0].title === "Halo" && list3.songs[0].artist === "Beyoncé", "chansons de la playlist : " + JSON.stringify(list3.songs));

  // une chanson de playlist téléchargée entre au catalogue avec sa musique
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kara-playlist-"));
  fs.writeFileSync(path.join(dir, "Beyonce - Halo.wav"), wavStereo(2, 440, 220, 330));
  await page.setInputFiles("#k-dir", dir);
  await until(async () => /1 chanson de playlist entrée au catalogue/.test(await page.locator("#k-dirmsg").innerText()), 8000, "chanson de playlist entrée au catalogue");
  const titres = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("karaoke-songs"))).map((s) => s.title));
  check(titres.includes("Halo"), "Halo devrait être entré au catalogue : " + JSON.stringify(titres));
  check(/Mes playlists \(1\)/.test(await page.locator("#k-dl-pl").innerText()), "Halo ne doit plus être proposé au téléchargement : " + (await page.locator("#k-dl-pl").innerText()));
  fs.rmSync(dir, { recursive: true, force: true });

  // « Remplacer les musiques déjà ajoutées » : la chanson revient dans la liste…
  await page.click("#k-dl-rep");
  check(/Mes playlists \(2\)/.test(await page.locator("#k-dl-pl").innerText()), "avec « Remplacer », Halo revient dans la liste : " + (await page.locator("#k-dl-pl").innerText()));
  // …et un fichier différent remplace celui déjà ajouté (même nom, autre contenu)
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "kara-remplace-"));
  fs.writeFileSync(path.join(dir2, "Beyonce - Halo.wav"), wavStereo(4, 300, 500, 700));
  await page.setInputFiles("#k-dir", dir2);
  await until(async () => /1 musique remplacée/.test(await page.locator("#k-dirmsg").innerText()), 8000, "musique remplacée");
  check(/1 musique remplacée sur 1 fichier/.test(await page.locator("#k-dirmsg").innerText()), "message de remplacement : " + (await page.locator("#k-dirmsg").innerText()));
  const rec = await page.evaluate(async () => {
    const k = window.KaraEngine;
    const ks = await k.store.keys();
    for (const key of ks) { const r = await k.store.get(key); if (r && r.title === "Halo") return { size: r.size, pend: !!r.pend, voix: !!r.voix }; }
    return null;
  });
  check(rec && rec.pend && !rec.voix, "la musique remplacée doit être préparée à nouveau : " + JSON.stringify(rec));
  // le même fichier une deuxième fois : rien à refaire
  await page.setInputFiles("#k-dir", dir2);
  await until(async () => /déjà dans l'appli, rien à changer/.test(await page.locator("#k-dirmsg").innerText()), 8000, "fichier identique reconnu");
  fs.rmSync(dir2, { recursive: true, force: true });

  await ctx.close();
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

test("Appli Android : mode TV, pas de bouton Google, bouton retour", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  // on fait croire à la page qu'elle tourne dans l'enveloppe Android (fausse extension « App » de Capacitor)
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 12) KararouletteApp" });
    // un écran de télé (le plus petit côté doit faire au moins 500 px pour le mode télé)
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
  await until(() => page.evaluate(() => !document.querySelector("#sheet").hidden), 3000, "fiche ouverte");
  await page.evaluate(() => window.__back());
  check(await page.evaluate(() => document.querySelector("#sheet").hidden), "« retour » ne ferme pas la fiche");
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

test("Infos iTunes : l'original du morceau, appliqué sans clic", async ({ base }) => {
  // Une chanson ajoutée à la main doit recevoir année, style et pochette toute seule, et si iTunes
  // propose une version live avant l'originale, c'est l'originale qui doit gagner.
  const { ctx, page } = await newPhone(base, {});
  await ctx.route("https://itunes.apple.com/**", (route) => {
    const u = new URL(route.request().url());
    const results = [
      { trackName: "Zombie (Live)", artistName: "The Cranberries", collectionName: "No Need to Argue (Live)", releaseDate: "2005-03-01T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/live/100x100bb.jpg" },
      { trackName: "Zombie", artistName: "The Cranberries", collectionName: "No Need to Argue", releaseDate: "1994-09-26T00:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/orig/100x100bb.jpg" },
    ];
    route.fulfill({ contentType: "text/javascript", body: `${u.searchParams.get("callback")}(${JSON.stringify({ resultCount: results.length, results })})` });
  });
  await tab(page, "ajouter");
  await page.click("#manual-open");
  await page.fill("#e-title", "Zombie");
  await page.fill("#e-artist", "The Cranberries");
  await page.click("[data-esave]");
  const z = await until(async () => {
    const all = Object.values(await songsOf(page));
    const s = all.find((x) => x.title === "Zombie");
    return s && s.year ? s : null;
  }, 20000, "année, style et pochette remplis sans clic");
  check(z.year === 1994, "l'année de l'originale (1994) n'a pas été prise : " + z.year);
  check(z.style === "Rock", "le style n'a pas été rempli : " + z.style);
  check(/\/orig\//.test(z.art || ""), "la pochette de la version live a été prise : " + z.art);
  check(z.meta === "ok" || z.meta === "check", "état inattendu : " + z.meta);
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
  // SEULEMENT="mot" : ne lance que les vérifications dont le nom contient ce mot (plus rapide pendant le travail)
  if (process.env.SEULEMENT) TESTS.splice(0, TESTS.length, ...TESTS.filter((t) => t.name.includes(process.env.SEULEMENT)));
  // SAUF="Compte" : saute les vérifications dont le nom commence par ce mot (sans Java 21, les émulateurs Firebase ne démarrent pas)
  if (process.env.SAUF) TESTS.splice(0, TESTS.length, ...TESTS.filter((t) => !t.name.startsWith(process.env.SAUF)));
  const stopEmu = TESTS.some((t) => t.name.startsWith("Compte")) ? await startEmulators() : () => {};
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
