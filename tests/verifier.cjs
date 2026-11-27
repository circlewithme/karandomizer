// Vérifications automatiques de Kararoulette.
//
// Lancer depuis le dossier du projet :   npm test
// (il faut avoir fait `npm install` une fois, et avoir Playwright + Chromium sur la machine).
//
// Ce script :
//  1. démarre un petit serveur local qui sert le dossier site/ et la vraie fonction du catalogue en ligne
//     (avec un faux stockage Netlify sur le disque, effacé à la fin) ;
//  2. ouvre l'appli dans un navigateur invisible, au format téléphone ;
//  3. simule iTunes, ReccoBeats et Wikipédia (aucun appel réel à Internet) ;
//  4. joue les scénarios importants et affiche ✓ ou ✗ pour chacun.
// Le script s'arrête avec un code d'erreur si une vérification échoue.

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright n'est pas installé sur cette machine (npm install -g playwright, puis npx playwright install chromium).");
  process.exit(2);
}

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "site");
const CODE = "code-de-test-pour-verifier";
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

// ---------- Petit serveur local ----------
async function startServer() {
  const { BlobsServer } = await import("@netlify/blobs/server");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kararoulette-blobs-"));
  const token = "jeton-local";
  const blobs = new BlobsServer({ directory: dir, token, port: 0 });
  const { port: bport } = await blobs.start();
  const edge = `http://localhost:${bport}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: edge, uncachedEdgeURL: edge, siteID: "site-de-test", token })).toString("base64");
  process.env.CATALOGUE_CODE = CODE;
  const fn = (await import(pathToFileURL(path.join(ROOT, "netlify/functions/catalogue.mjs")).href)).default;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/catalogue") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const r = await fn(new Request(url, { method: req.method, headers: req.headers, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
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
  const base = `http://localhost:${server.address().port}/`;
  return {
    base,
    async stop() {
      server.close();
      await blobs.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

// ---------- Faux iTunes / ReccoBeats / Wikipédia ----------
const ITUNES = {
  africa: [{ trackName: "Africa", artistName: "Toto", releaseDate: "1982-04-08T07:00:00Z", primaryGenreName: "Rock", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/test/100x100bb.jpg" }],
};

let browser;
const problems = []; // erreurs de la page, toutes vérifications confondues

async function newPhone(base, seed) {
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

test("Le serveur du catalogue refuse les mauvaises demandes", async ({ base }) => {
  const api = base + "api/catalogue";
  check((await fetch(api)).status === 405, "une simple lecture de page devrait être refusée (405)");
  check((await fetch(api, { method: "POST", body: '{"ops":[]}' })).status === 401, "sans code, la réponse devrait être 401");
  check((await fetch(api, { method: "POST", headers: { "x-code": "mauvais-code" }, body: '{"ops":[]}' })).status === 401, "avec un mauvais code, la réponse devrait être 401");
  const bad = await fetch(api, { method: "POST", headers: { "x-code": CODE }, body: JSON.stringify({ ops: [{ id: "<script>", song: { title: "x" } }] }) });
  check(bad.status === 400, "un identifiant bizarre devrait être refusé (400)");
  const big = await fetch(api, { method: "POST", headers: { "x-code": CODE }, body: JSON.stringify({ ops: [{ id: "sbig", song: { title: "x".repeat(30000) } }] }) });
  check(big.status === 400, "une chanson trop grosse devrait être refusée (400)");
});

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
  await page.click("#spot");
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const t = await page.locator("#screen h2").innerText();
    seen.push(t);
    if (i < 5) {
      await page.click("#screen [data-redraw]");
      await until(async () => (await page.locator("#screen h2").innerText()) !== t, 3000, "nouvelle chanson tirée");
    }
  }
  check(new Set(seen).size === 6, "une chanson est sortie deux fois : " + seen.join(", "));
  await ctx.close();
});

test("« J'ai chanté » compte la chanson", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.click("#spot");
  const t = await page.locator("#screen h2").innerText();
  await page.click("#screen [data-sung]");
  const s = Object.values(await songsOf(page)).find((x) => x.title === t);
  check(s.sung === (SEED[Object.keys(SEED).find((k) => SEED[k].title === t)].sung || 0) + 1, "le compteur « chantée » n'a pas augmenté");
  check(/^\d{4}-\d\d-\d\d$/.test(s.lastSung || ""), "la date « dernière fois » n'a pas été notée");
  await ctx.close();
});

test("Filtres du tirage et du catalogue indépendants", async ({ base }) => {
  const { ctx, page } = await newPhone(base, SEED);
  await page.click('[data-fmood="festif"]');
  for (let i = 0; i < 4; i++) {
    await page.click(i ? "#screen [data-redraw]" : "#spot");
    const t = await page.locator("#screen h2").innerText();
    check(["Dancing Queen", "Le Lion est mort ce soir"].includes(t), "le tirage « Ça danse » a donné : " + t);
  }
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

test("Catalogue en ligne partagé entre deux appareils", async ({ base }) => {
  const A = await newPhone(base, SEED);
  const B = await newPhone(base, null);
  const connect = async (page, code) => {
    await tab(page, "reglages");
    await page.fill("#sync-code", code);
    await page.click("#sync-go");
  };
  await connect(A.page, "pas-le-bon-code");
  await until(async () => /Code refusé/.test(await A.page.locator("#sync-msg").innerText()), 5000, "message « Code refusé » après un mauvais code");
  check(await A.page.locator("#sync-on").isHidden(), "un mauvais code a été accepté");
  await A.page.fill("#sync-code", CODE);
  await A.page.click("#sync-go");
  await until(() => A.page.locator("#sync-on").isVisible(), 5000, "connexion de l'appareil A");
  await until(async () => /En ligne/.test(await A.page.locator("#status-t").innerText()), 5000, "statut « En ligne » sur A");

  const server = () => fetch(base + "api/catalogue", { method: "POST", headers: { "x-code": CODE }, body: '{"ops":[]}' }).then((r) => r.json());
  await until(async () => Object.keys((await server()).songs).length === 6, 8000, "les 6 chansons de A arrivent en ligne");
  await connect(B.page, CODE);
  await until(async () => Object.keys(await songsOf(B.page)).length === 6, 8000, "l'appareil B reçoit les 6 chansons");

  // A met une chanson en favori, B la voit après synchronisation
  await A.page.click("#back");
  await tab(A.page, "catalogue");
  await A.page.locator("#list [data-lfav]").first().click();
  const favA = Object.values(await songsOf(A.page)).filter((s) => s.fav).map((s) => s.title).sort().join();
  await A.page.waitForTimeout(2500); // l'envoi part 1,5 s après le dernier changement
  await B.page.click("#sync-now");
  await until(async () => Object.values(await songsOf(B.page)).filter((s) => s.fav).map((s) => s.title).sort().join() === favA, 8000, "le favori arrive sur B");

  // B supprime une chanson, A ne l'a plus après synchronisation
  await B.page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("karaoke-songs"));
    const id = Object.keys(s).find((k) => s[k].title === "Zombie");
    delete s[id];
    localStorage.setItem("karaoke-songs", JSON.stringify(s));
  });
  await B.page.reload();
  await until(async () => !Object.values((await server()).songs).some((s) => s.title === "Zombie"), 8000, "la suppression arrive en ligne");
  await A.page.click("#t-reglages");
  await A.page.click("#sync-now");
  await until(async () => !Object.values(await songsOf(A.page)).some((s) => s.title === "Zombie"), 8000, "la suppression arrive sur A");
  await A.ctx.close();
  await B.ctx.close();
});

// ---------- Lancement ----------
(async () => {
  const srv = await startServer();
  browser = await chromium.launch();
  let failed = 0;
  console.log("Vérification de Kararoulette\n");
  for (const t of TESTS) {
    const before = problems.length;
    const t0 = Date.now();
    try {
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
  console.log(failed ? `\n${failed} vérification(s) en échec sur ${TESTS.length}.` : `\nTout est bon : ${TESTS.length} vérifications réussies.`);
  process.exit(failed ? 1 : 0);
})();
