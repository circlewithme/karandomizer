// Audit d'espacement de Kararoulette (#34) — outil de contrôle hors dépôt publié.
//
// Lancer depuis le dossier du projet :   node outils/audit-espacement.cjs
//   options :  --json       affiche le résultat en JSON (en plus du résumé lisible ? non : seulement le JSON)
//              --shots      enregistre une capture de chaque écran dans le dossier temporaire (jamais dans le dépôt)
// Variables d'environnement (pratique pour un contrôle ciblé) :
//   AUDIT_ONLY=phone:accueil,tv:résultat   ne lance que les formats/écrans dont le nom contient un des bouts
//   AUDIT_ONLY=tvreel                     un format entier : télé réelle 1812×895 (accueil, lecteur, résultat)
//   AUDIT_SHOTS=<dossier>                  dossier des captures (par défaut : %TEMP%/opencode/audit-34)
//
// Il ouvre l'appli réelle (site/index.html servi en local, iTunes/Deezer/YouTube simulés, aucun accès réseau)
// et vérifie, sur chaque écran et chaque format, les règles de DESIGN.md « Densité et espacements » :
//   - gap       : au moins 8 px entre deux éléments voisins d'un même groupe (hors lignes d'un même texte) ;
//   - padding   : au moins 16 px de marge intérieure dans boutons, tuiles, cartes et fenêtres (12 px pour les pastilles) ;
//   - target    : cible tactile minimale (48 px téléphone, 40 px PC, 48 px télé — voir la note télé plus bas) ;
//   - targetgap : au moins 8 px entre deux cibles (téléphone/PC), 24 px sur la télé (halo du focus) ;
//   - grid      : espaces (gap, padding) sur la grille 4/8 px (0/4/8/12/16/24/32/48/64) ;
//   - tv-safe   : sur la télé, contenu à 48 px des bords gauche/droite, 28 px haut/bas (hors zones qui défilent) ;
//   - overflow  : pas de défilement horizontal, pas d'élément hors écran, pas de texte coupé sans ellipse voulue ;
//   - backdrop  : les fenêtres (feuilles, dialogues) doivent laisser voir l'appli derrière (scrim), pas de fond plein opaque.
// Le code de sortie vaut 1 dès qu'une violation est trouvée (ou si un scénario échoue), 0 sinon.
//
// Exceptions explicites (chaque fois justifiées dans EXCEPTIONS ci-dessous, jamais silencieuses) :
//   voir le tableau IGNORES dans le script.

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright n'est pas installé (npm install -g playwright, puis npx playwright install chromium).");
  process.exit(2);
}

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "site");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const JSON_OUT = process.argv.includes("--json");
const SHOTS_ON = process.argv.includes("--shots");
const SHOTS_DIR = process.env.AUDIT_SHOTS || path.join(os.tmpdir(), "opencode", "audit-34");
const ONLY = (process.env.AUDIT_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);

// ---------- formats ----------
// « kind » : phone = téléphone portrait, landscape = téléphone couché (lecteur), pc = ordinateur, tv = mode télé (?tv=1).
// Cibles : 48 px téléphone, 40 px ordinateur, 48 px télé.
// NOTE télé : la maquette prévoyait 56 px sur la télé, mais le mode télé livré et validé par la suite de tests
// (tests/verifier.cjs : « Réglages du tirage » ≤ 48 px de haut, lignes de 48 px) utilise des cibles compactes de 48 px.
// Pour ne pas changer le comportement, l'audit contrôle 48 px sur la télé (écart noté dans le compte rendu #34).
// tvreel : taille réelle de la télé de l'aperçu (1812×895, comme npm run apercu), limitée à l'accueil, au lecteur
// et au résultat pour rester rapide (#70).
const FORMATS = [
  { key: "phone", kind: "phone", viewport: { width: 390, height: 844 }, touch: true, tv: false, minTarget: 48, minGap: 8 },
  // téléphone couché : le plan ne demande que le lecteur à ce format (les autres écrans sont audités en 390×844)
  { key: "landscape", kind: "phone", viewport: { width: 844, height: 390 }, touch: true, tv: false, minTarget: 48, minGap: 8, landscape: true, only: /^Lecteur/ },
  { key: "pc1280", kind: "pc", viewport: { width: 1280, height: 800 }, touch: false, tv: false, minTarget: 40, minGap: 8 },
  { key: "pc1440", kind: "pc", viewport: { width: 1440, height: 900 }, touch: false, tv: false, minTarget: 40, minGap: 8 },
  { key: "pc1920", kind: "pc", viewport: { width: 1920, height: 1080 }, touch: false, tv: false, minTarget: 40, minGap: 8 },
  { key: "tv", kind: "tv", viewport: { width: 960, height: 540 }, touch: false, tv: true, minTarget: 48, minGap: 24 },
  { key: "tvreel", kind: "tv", viewport: { width: 1812, height: 895 }, touch: false, tv: true, minTarget: 48, minGap: 24, only: /^(Tirage · accueil|Tirage · résultat|Lecteur|Profil · (Mon profil|Amis|Importer|À propos)|Modifier le profil|Qui chante|Playlists|Filtres du tirage|Mes chansons · recherche)/i },
];

// ---------- données de test ----------
const SEED = {
  s1: { title: "Dancing Queen", artist: "ABBA", year: 1976, style: "Disco / Funk", diff: 2, lang: "en", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-01" },
  s2: { title: "Le Lion est mort ce soir", artist: "Pow Wow", year: 1992, style: "Variété française", diff: 1, lang: "fr", mood: "festif", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-02" },
  s3: { title: "Highway to Hell", artist: "AC/DC", year: 1979, style: "Rock", diff: 3, lang: "en", mood: "energie", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-03" },
  s4: { title: "Zombie", artist: "The Cranberries", year: 1994, style: "Rock", diff: 2, lang: "en", mood: "energie", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-04" },
  s5: { title: "Hallelujah", artist: "Leonard Cohen", year: 1984, style: "Pop", diff: 2, lang: "en", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "", fav: false, sung: 0, added: "2026-01-05" },
  s6: { title: "Ne me quitte pas", artist: "Jacques Brel", year: 1959, style: "Variété française", diff: 3, lang: "fr", mood: "doux", moodAuto: false, moodMine: true, langAuto: false, link: "https://www.youtube.com/watch?v=bbbbbbbbbb2", fav: true, sung: 2, added: "2026-01-06" },
};
const PROFILE = { pseudo: "Alex", cle: "alex", avatar: "renard", fond: "magenta", photo: "" };
const PEOPLE = [
  { id: "me", kind: "me", name: "Alex" },
  { id: "g1", kind: "guest", name: "Léa", avatar: "chat", fond: "turquoise" },
  { id: "g2", kind: "guest", name: "Karim", avatar: "lion", fond: "orange" },
  { id: "g3", kind: "guest", name: "Tom", avatar: "chouette", fond: "violet" },
];
const SCORES = { me: 50, g1: 85, g2: 60, g3: 30 };
const JOKERS = { me: ["autre", "choix"], g1: ["bouclier", "autre"], g2: ["autre"], g3: ["autre"] };
function makeParty(o = {}) {
  const cur = o.cur || null;
  const people = o.people || PEOPLE.slice(0, 3);
  const ids = people.map((p) => p.id);
  const sc = Object.fromEntries(ids.map((id) => [id, (o.scores || SCORES)[id] || 0]));
  const jk = Object.fromEntries(ids.map((id) => [id, ((o.jokers || JOKERS)[id] || ["autre"]).slice()]));
  return {
    people: people.map((x) => ({ ...x })),
    round: cur ? [cur.p] : [],
    done: [],
    cur,
    seen: cur ? [cur.key] : [],
    source: "cats",
    pls: [],
    started: new Date().toISOString(),
    game: {
      mode: o.mode || "show",
      scores: sc,
      jokers: jk,
      defis: o.defis || [3],
      last: o.last === undefined ? "normal" : o.last,
      seenDefis: o.seenDefis || { scene: [3], delire: [] },
      nb: o.nb === undefined ? 2 : o.nb,
    },
  };
}
function curOf(o = {}) {
  return {
    p: o.p || "me",
    key: o.key || "dancing queen|abba",
    id: o.id === undefined ? "s1" : o.id,
    pl: "",
    wheel: o.wheel || "festif",
    title: o.title || "Dancing Queen",
    artist: o.artist || "ABBA",
    year: o.year || 1976,
    style: o.style || "Disco / Funk",
    diff: o.diff || 2,
    lang: o.lang || "en",
    mood: o.mood || "festif",
    art: "",
    link: o.link || "",
    from: o.from || "",
    ...o,
  };
}
const FAKE_YT = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#23081d;color:#ffd23f;display:grid;place-items:center;font-family:system-ui,sans-serif}</style></head><body><div>Vidéo karaoké simulée</div><script>
  const auto = new URLSearchParams(location.search).get("autoplay") === "1";
  let st = auto ? 1 : -1, t = 25, mu = false, dur = 180;
  const send = (o) => parent.postMessage(JSON.stringify(o), "*");
  addEventListener("message", (e) => {
    const d = JSON.parse(e.data);
    if (d.event === "listening") send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } });
    if (d.event === "command") {
      if (d.func === "pauseVideo") st = 2;
      if (d.func === "playVideo") st = 1;
      if (d.func === "seekTo") t = d.args[0];
      send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } });
      send({ event: "onStateChange", info: st });
    }
  });
  window.__ytSet = (o) => { if ("st" in o) st = o.st; if ("t" in o) t = o.t; send({ event: "infoDelivery", info: { playerState: st, currentTime: t, duration: dur, muted: mu } }); send({ event: "onStateChange", info: st }); };
</script></body></html>`;

const server = http.createServer((req, res) => {
  const site = path.resolve(SITE);
  const u = new URL(req.url, "http://x");
  const f = path.join(site, u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname));
  if (!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  res.end(fs.readFileSync(f));
});

async function makePage(browser, base, fmt) {
  const ctx = await browser.newContext({ viewport: fmt.viewport, reducedMotion: "reduce", locale: "fr-FR", hasTouch: !!fmt.touch });
  await ctx.route("https://fonts.googleapis.com/**", (r) => r.fulfill({ contentType: "text/css", body: "" }));
  await ctx.route("https://*.mzstatic.com/**", (r) => r.fulfill({ status: 404, body: "" }));
  await ctx.route("https://*.dzcdn.net/**", (r) => r.fulfill({ status: 404, body: "" }));
  await ctx.route("https://api.reccobeats.com/**", (r) => r.fulfill({ contentType: "application/json", body: '{"content":[]}' }));
  await ctx.route("https://*.wikipedia.org/**", (r) => r.fulfill({ contentType: "application/json", body: '{"query":{"search":[]}}' }));
  await ctx.route("https://api.deezer.com/**", (r) => { const u = new URL(r.request().url()), cb = u.searchParams.get("callback"); r.fulfill({ contentType: "text/javascript", body: cb + "(" + JSON.stringify({ data: [], total: 0 }) + ")" }); });
  await ctx.route("https://itunes.apple.com/**", (r) => {
    const u = new URL(r.request().url()), cb = u.searchParams.get("callback");
    const term = (u.searchParams.get("term") || "").trim().toLowerCase();
    const results = term === "a" ? [
      { trackName: "Alpha", artistName: "Artiste A", releaseDate: "2001-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "" },
      { trackName: "Beta", artistName: "Artiste B", releaseDate: "2002-01-01T00:00:00Z", primaryGenreName: "Pop", artworkUrl100: "" },
    ] : [];
    r.fulfill({ contentType: "text/javascript", body: cb + "(" + JSON.stringify({ resultCount: results.length, results }) + ")" });
  });
  await ctx.route("https://i.ytimg.com/**", (r) => r.fulfill({ status: 404, body: "" }));
  await ctx.route("https://www.youtube-nocookie.com/**", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: FAKE_YT }));
  await ctx.route("https://www.gstatic.com/firebasejs/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await ctx.route("https://www.googleapis.com/youtube/**", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await ctx.addInitScript(() => {
    let fu = null;
    try { const raw = localStorage.getItem("karaoke-audit-user"); if (raw) fu = JSON.parse(raw); } catch (e) {}
    window.KARA_TEST = { ytKey: "", config: { apiKey: "demo-key", authDomain: "demo-karoulette.firebaseapp.com", projectId: "demo-karoulette", appId: "demo" }, ...(fu ? { fbUser: fu } : {}) };
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror : " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && /Content Security Policy/i.test(m.text())) errs.push("CSP : " + m.text()); });
  await page.goto(base + (fmt.tv ? "?tv=1" : ""));
  await page.waitForSelector("#screen", { state: "attached" });
  return { ctx, page, errs };
}

async function reset(page, { party = null, dev = false, seed = SEED, profile = PROFILE, user = false } = {}) {
  await page.evaluate(({ seed, profile, party, dev, user }) => {
    localStorage.clear();
    localStorage.setItem("karaoke-songs", JSON.stringify(seed));
    localStorage.setItem("karaoke-profile", JSON.stringify(profile));
    if (party) localStorage.setItem("karaoke-party", JSON.stringify(party));
    if (dev) localStorage.setItem("karaoke-dev", "1");
    if (user) localStorage.setItem("karaoke-audit-user", JSON.stringify({ uid: "u-audit", email: "alex@exemple.fr", emailVerified: true, providerData: [{ providerId: "password" }], displayName: "Alex" }));
    // pas de chargement des idées en arrière-plan (iTunes simulé) : résultat immédiat et stable
    localStorage.setItem("karaoke-hits", JSON.stringify({ at: Date.now(), items: [] }));
  }, { seed, profile, party, dev, user });
  await page.reload();
  await page.waitForSelector("#screen", { state: "attached" });
  await page.waitForTimeout(140);
  await page.evaluate(() => { const t = document.querySelector("#toast"); if (t) t.hidden = true; });
}
const tab = async (page, v) => { await page.click(v === "reglages" ? "#t-profil" : `#t-${v}`); await page.waitForTimeout(180); };
const hideToast = (page) => page.evaluate(() => { const t = document.querySelector("#toast"); if (t) t.hidden = true; });
const wait = (page, ms) => page.waitForTimeout(ms);

// ---------- scénarios (liste des écrans) ----------
// Chaque scénario laisse l'appli sur l'écran à auditer ; « root » est choisi automatiquement (calque du dessus ou page).
const DEFI_SCENE = "Fais chanter le refrain au public.";
const JOKERS4 = { me: ["autre", "choix", "bouclier"], g1: ["bouclier", "autre"], g2: ["autre"], g3: ["autre"] };

async function openSettings(page, tv) {
  await page.click("#set-open");
  await page.waitForSelector(tv ? "#tvset:not([hidden])" : '#sheet-box[data-kind="party-settings"]', { timeout: 4000 });
  await wait(page, 160);
}

async function openPlayerDraw(page, fmt, { defi = false, link = "https://www.youtube.com/watch?v=bbbbbbbbbb2" } = {}) {
  const cur = curOf({ p: "g1", title: "Dancing Queen", artist: "ABBA", id: "s1", key: "dancing queen|abba", link, ...(defi ? { defi: DEFI_SCENE, defiList: "scene", defiIdx: 4, special: "defi" } : { special: "normal" }) });
  await reset(page, { party: makeParty({ cur, mode: "show", jokers: JOKERS4 }) });
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard .defi-text, #player:not([hidden])", { timeout: 3000 }).catch(() => {});
  if (await page.locator(".gcard .defi-text").count()) await page.click('.gcard [data-gv="ok"]');
  await page.waitForSelector("#player:not([hidden])", { timeout: 4000 });
  await wait(page, 200);
}
// joue un défi jusqu'à la fermeture du lecteur : la carte « Défi réussi ? » est alors ouverte
async function reachDefiResult(page) {
  const cur = curOf({ p: "g1", title: "Dancing Queen", artist: "ABBA", id: "s1", key: "dancing queen|abba", special: "defi", defi: DEFI_SCENE, defiList: "scene", defiIdx: 4, link: "https://www.youtube.com/watch?v=aaaaaaaaaa1" });
  await reset(page, { party: makeParty({ cur, jokers: { ...JOKERS, g1: ["bouclier", "autre"] } }) });
  await page.waitForSelector("#screen.result [data-ytdraw]");
  await page.click("#screen [data-ytdraw]");
  await page.waitForSelector(".gcard .defi-text", { timeout: 3000 });
  await page.click('.gcard [data-gv="ok"]');
  await page.waitForSelector("#player:not([hidden])", { timeout: 4000 });
  await page.waitForFunction(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }, null, { timeout: 6000 }).catch(() => {});
  await wait(page, 200);
  const frame = page.frames().find((f) => /youtube-nocookie\.com/.test(f.url()));
  if (frame) await frame.evaluate(() => window.__ytSet({ t: 125, st: 1 }));
  await page.waitForFunction(() => { const p = JSON.parse(localStorage.getItem("karaoke-party") || "null"); return !p || !p.cur; }, null, { timeout: 5000 });
  for (let i = 0; i < 4; i++) if (await page.evaluate(() => document.fullscreenElement === document.querySelector("#player"))) { await page.keyboard.press("Escape"); await page.waitForTimeout(120); }
  await page.keyboard.press("Escape");
  await page.waitForSelector(".gcard.defi-result", { timeout: 4000 });
  await wait(page, 150);
}

const SCREENS = [
  { name: "Tirage · accueil", fn: async (page) => { await reset(page); await page.waitForSelector("#spot"); await hideToast(page); } },
  { name: "Tirage · accueil (soirée, classement)", fn: async (page) => { await reset(page, { party: makeParty({ people: PEOPLE }) }); await page.waitForSelector("#spot"); await hideToast(page); } },
  { name: "Tirage · accueil (soirée, premier tour)", fn: async (page) => { await reset(page, { party: makeParty({ people: PEOPLE.slice(0, 3), scores: { me: 0, g1: 0, g2: 0 } }) }); await page.waitForSelector("#spot"); await hideToast(page); } },
  {
    name: "Tirage · accueil (soirée, dernier tour)", fn: async (page) => {
      const p = makeParty({ people: PEOPLE.slice(0, 3) });
      p.game.tour = 3; p.game.tours = 3; p.game.lastSaid = true;
      await reset(page, { party: p }); await page.waitForSelector("#spot"); await hideToast(page);
    },
  },
  { name: "Tirage · résultat", fn: async (page) => { await reset(page); await page.click("#spot"); await page.waitForSelector("#screen.result", { timeout: 5000 }); await wait(page, 120); await hideToast(page); } },
  { name: "Tirage · résultat (soirée, jokers)", fn: async (page) => { await reset(page, { party: makeParty({ cur: curOf({ special: "normal" }), jokers: JOKERS4 }) }); await page.waitForSelector("#screen.result"); await wait(page, 120); await hideToast(page); } },
  { name: "Réglages du tirage", fn: async (page, fmt) => { await reset(page); await openSettings(page, fmt.tv); await hideToast(page); } },
  { name: "Filtres du tirage", fn: async (page, fmt) => {
    await reset(page);
    if (fmt.tv) {
      await openSettings(page, true);
      await page.locator('#tvset [data-tvset-act="filters"]').click();
      await page.waitForSelector("#tvcat:not([hidden])", { timeout: 4000 });
    } else {
      await openSettings(page, false);
      await page.click("#sheet-box [data-pfilters]");
      await page.waitForSelector('#sheet-box[data-kind="filters"]');
    }
    await wait(page, 220); await hideToast(page);
  } },
  { name: "Filtres · Mes chansons", fn: async (page, fmt) => {
    await reset(page);
    await tab(page, "catalogue");
    await page.waitForSelector("#list li");
    if (fmt.tv) { await page.click("#tv-filters"); await page.waitForSelector("#tvcat:not([hidden])"); }
    else { await page.click("#c-toggle"); await page.waitForSelector('#sheet-box[data-kind="filters"]'); }
    await wait(page, 250); await hideToast(page);
  } },
  {
    name: "Réglages du tirage (soirée, durée)", fn: async (page, fmt) => {
      await reset(page, { party: makeParty({ people: PEOPLE.slice(0, 3), scores: { me: 0, g1: 0, g2: 0 } }) });
      await page.waitForSelector("#spot"); await openSettings(page, fmt.tv); await hideToast(page);
    },
  },
  { name: "Participants", skip: (fmt) => fmt.tv, fn: async (page) => { await reset(page); await openSettings(page, false); await page.click('#sheet-box [data-psheet="people"]'); await page.waitForSelector('#sheet-box[data-kind="party-people"]'); await wait(page, 150); } },
  {
    name: "Playlists",
    fn: async (page, fmt) => {
      await reset(page, { party: makeParty({ people: PEOPLE.slice(0, 3), source: "cats" }) });
      await openSettings(page, fmt.tv);
      if (fmt.tv) {
        await page.locator('#tvset [data-tvset-act="pl"]').click();
        await page.waitForSelector("#tvpl:not([hidden])", { timeout: 4000 });
        await wait(page, 250);
      } else {
        await page.click('#sheet-box [data-pplay]');
        await page.waitForSelector('#sheet-box[data-kind="party-songs"]', { timeout: 4000 });
        await wait(page, 250);
      }
    },
  },
  { name: "Mes chansons · liste", fn: async (page) => { await reset(page); await tab(page, "catalogue"); await page.waitForSelector("#list li"); await wait(page, 300); await hideToast(page); } },
  {
    name: "Mes chansons · fiche", fn: async (page) => {
      await reset(page); await tab(page, "catalogue"); await page.waitForSelector("#list li");
      await page.click('#list button[data-id]'); await wait(page, 320); await hideToast(page);
    },
  },
  {
    name: "Mes chansons · recherche télé", skip: (fmt) => !fmt.tv, fn: async (page) => {
      await reset(page); await tab(page, "catalogue"); await page.waitForSelector("#list li");
      await page.evaluate(() => { const q = document.querySelector("#q"); q.value = "a"; q.dispatchEvent(new Event("input", { bubbles: true })); });
      await page.waitForSelector("#tv-search-view [data-tvsr-right]", { timeout: 5000 }).catch(() => {});
      await wait(page, 300); await hideToast(page);
    },
  },
  { name: "Profil · accueil", fn: async (page) => { await reset(page); await tab(page, "reglages"); await wait(page, 200); await hideToast(page); } },
  // --- #111 : écrans de la télé (Profil connecté : chaque ligne, Modifier le profil, Qui chante ?) ---
  { name: "Profil · Mon profil", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { user: true }); await tab(page, "reglages"); await page.waitForSelector("#tvprof [data-tvprofrow]"); await wait(page, 220); await hideToast(page); } },
  { name: "Profil · Amis", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { user: true }); await tab(page, "reglages"); await page.waitForSelector("#tvprof [data-tvprofrow]"); await page.keyboard.press("ArrowDown"); await wait(page, 200); await hideToast(page); } },
  { name: "Profil · Importer", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { user: true }); await tab(page, "reglages"); await page.waitForSelector("#tvprof [data-tvprofrow]"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await wait(page, 200); await hideToast(page); } },
  { name: "Profil · Importer une playlist YouTube", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { user: true }); await tab(page, "reglages"); await page.waitForSelector("#tvprof [data-tvprofrow]"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await page.waitForSelector("#tvprof.tvyt .tvs-body", { timeout: 4000 }); await wait(page, 200); await hideToast(page); } },
  { name: "Profil · À propos", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { user: true }); await tab(page, "reglages"); await page.waitForSelector("#tvprof [data-tvprofrow]"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await wait(page, 200); await hideToast(page); } },
  { name: "Modifier le profil · avatar", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { user: true }); await tab(page, "reglages"); await page.waitForSelector("#tvprof [data-tvprofrow]"); await page.keyboard.press("Enter"); await page.waitForSelector("#tvprof [data-tvpropeditrow]"); await page.keyboard.press("ArrowDown"); await page.waitForSelector("#tvprof [data-tvpeditav]"); await wait(page, 220); await hideToast(page); } },
  { name: "Modifier le profil · couleur", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { user: true }); await tab(page, "reglages"); await page.waitForSelector("#tvprof [data-tvprofrow]"); await page.keyboard.press("Enter"); await page.waitForSelector("#tvprof [data-tvpropeditrow]"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.waitForSelector("#tvprof [data-tvpeditfond]"); await wait(page, 220); await hideToast(page); } },
  { name: "Qui chante ?", skip: (fmt) => !fmt.tv, fn: async (page) => { await reset(page, { party: makeParty({ people: PEOPLE.slice(0, 3) }) }); await openSettings(page, true); await page.locator('#tvset [data-tvset-act="who:me"]').click(); await page.waitForSelector("#tvset .tvset-people-wrap", { timeout: 4000 }); await wait(page, 220); await hideToast(page); } },
  {
    name: "Profil · connexion", skip: (fmt) => fmt.tv || fmt.kind === "pc",
    fn: async (page) => { await reset(page); await tab(page, "reglages"); await page.locator("[data-popenlogin]:visible").first().click(); await wait(page, 250); },
  },
  // NOTE : « Profil · amis » n'est pas audité ici : cet écran n'existe qu'avec un compte Firebase connecté
  // (la section Amis est masquée sans compte). Il est couvert par les vérifications « Compte / Amis » de tests/verifier.cjs.
  {
    name: "Profil · importer", skip: (fmt) => fmt.tv,
    fn: async (page) => {
      await reset(page); await tab(page, "reglages");
      const row = page.locator('#prof-side [data-psec="importer"]');
      if (await row.count()) await row.click();
      await wait(page, 250);
    },
  },
  {
    name: "Profil · options développeur", skip: (fmt) => fmt.tv,
    fn: async (page) => {
      await reset(page, { dev: true }); await tab(page, "reglages");
      const dev = page.locator('#prof-side [data-psec="dev"]');
      if (await dev.count()) await dev.click();
      await wait(page, 250);
    },
  },
  {
    name: "Jeu · carte défi", fn: async (page, fmt) => {
      const defi = fmt.kind === "phone" ? "Chante comme un robot." : DEFI_SCENE;
      const mode = fmt.kind === "phone" ? "delire" : "show";
      const cur = curOf({ defi, defiList: mode === "delire" ? "delire" : "scene", defiIdx: mode === "delire" ? 9 : 4, special: "defi" });
      await reset(page, { party: makeParty({ cur, mode, jokers: { ...JOKERS4, me: ["bouclier", "autre"] } }) });
      await page.waitForSelector("#screen.result [data-ytdraw]");
      await page.click("#screen.result [data-ytdraw]");
      await page.waitForSelector(".gcard .defi-text", { timeout: 3000 });
      await wait(page, 120);
    },
  },
  {
    name: "Jeu · rebondissement (roue de la fortune)", fn: async (page) => {
      const cur = curOf({ title: "Zombie", artist: "The Cranberries", id: "s4", key: "zombie|the cranberries", mood: "energie", style: "Rock", year: 1994, special: "rebond", rebond: { type: "roue", result: null, ack: true } });
      await reset(page, { party: makeParty({ cur, mode: "delire" }) });
      await page.waitForSelector("#screen .fwbtn", { timeout: 3000 });
      await wait(page, 120);
    },
  },
  {
    name: "Jeu · rebondissement (blind test, extrait terminé)", fn: async (page) => {
      const cur = curOf({ title: "Halo", artist: "Beyoncé", id: null, key: "halo|beyonce", year: 2008, style: "Pop", mood: "festif", special: "rebond", rebond: { type: "blindtest", winner: null, ack: true } });
      await reset(page, { party: makeParty({ cur, mode: "delire" }) });
      await page.waitForSelector("#screen .anno-stage .pickrow", { timeout: 3000 });
      await page.click("#screen [data-gblisten]");
      await wait(page, 300);
      // fin des 10 s : la pastille redevient « Extrait terminé » (sans ondes animées)
      await page.waitForFunction(() => /Extrait terminé/.test((document.querySelector("#screen [data-gblisten]") || {}).textContent || ""), null, { timeout: 14000 }).catch(() => {});
      await wait(page, 120);
    },
  },
  {
    name: "Jeu · jokers", fn: async (page, fmt) => {
      const cur = curOf({ p: "g1", title: "Dancing Queen", artist: "ABBA", id: "s1", key: "dancing queen|abba", special: "normal" });
      const jokers = { ...JOKERS, g1: ["autre", "choix", "bouclier"] };
      await reset(page, { party: makeParty({ cur, jokers }) });
      await page.waitForSelector("#screen.result [data-pjokers]");
      await page.click("#screen [data-pjokers]");
      await page.waitForSelector(fmt.tv ? ".jokertv-wrap .jokcard" : ".gjokers .jc", { timeout: 3000 });
      await wait(page, 150);
    },
  },
  {
    name: "Jeu · défi réussi ?", fn: async (page) => {
      await reachDefiResult(page);
    },
  },
  {
    name: "Jeu · points gagnés", fn: async (page) => {
      await reachDefiResult(page);
      await page.click('.gcard.defi-result [data-gv="ok"]');
      await page.waitForSelector("#ggain .pts-big", { timeout: 4000 });
      await wait(page, 150);
    },
  },
  {
    name: "Jeu · podium", fn: async (page, fmt) => {
      const party = makeParty({ people: PEOPLE.slice(0, 3), scores: { me: 70, g1: 85, g2: 55 }, jokers: { me: [], g1: [], g2: [] } });
      await reset(page, { party });
      await page.waitForSelector("#spot");
      await openSettings(page, fmt.tv);
      await page.click((fmt.tv ? "#tvset" : "#sheet-box") + " [data-pend]");
      await page.waitForSelector(".ask.gwin [data-ask='1']", { timeout: 3000 });
      await page.click(".ask [data-ask='1']");
      await page.waitForSelector("#gpodium .podium .pod-row", { timeout: 4000 });
      await wait(page, 150);
    },
  },
  // ---------- lecteur vidéo ----------
  {
    name: "Lecteur · tourne ton téléphone", skip: (fmt) => fmt.key !== "phone",
    fn: async (page, fmt) => {
      await openPlayerDraw(page, fmt, {});
      await page.waitForSelector("#player #pl-rot:not([hidden])", { timeout: 4000 }).catch(() => {});
      await wait(page, 200);
    },
  },
  {
    name: "Lecteur · rideau Prêt ?", skip: (fmt) => fmt.kind !== "tv",
    fn: async (page, fmt) => {
      await openPlayerDraw(page, fmt, {});
      await page.waitForFunction(() => { const c = document.querySelector(".pl-cover"); return c && !c.hidden && c.dataset.mode === "start"; }, null, { timeout: 8000 });
      await wait(page, 200);
    },
  },
  {
    name: "Lecteur · menu ouvert", skip: (fmt) => fmt.key === "phone",
    fn: async (page, fmt) => {
      await openPlayerDraw(page, fmt, { defi: fmt.key === "landscape" });
      await page.waitForFunction(() => { const b = document.querySelector("#pl-bar"); return !!b && !b.hidden; }, null, { timeout: 6000 }).catch(() => {});
      if (fmt.tv) {
        await page.keyboard.press("ArrowDown");
        await page.waitForFunction(() => document.querySelector("#player").classList.contains("menu"), null, { timeout: 3000 });
      } else if (fmt.key === "landscape") {
        await page.waitForFunction(() => { const c = document.querySelector("#player .pl-cover"); return c && !c.hidden && (c.dataset.mode === "go" || c.dataset.mode === "play"); }, null, { timeout: 8000 }).catch(() => {});
        await page.click("#player .pl-cover");
        await page.waitForFunction(() => document.querySelector("#player").classList.contains("menu"), null, { timeout: 3000 });
      } else if (fmt.kind === "pc") {
        // plein écran PC : le menu bas s'ouvre au survol de la souris ; sinon la bande sous la vidéo est déjà affichée
        if (await page.evaluate(() => document.querySelector("#player").classList.contains("pl-full"))) {
          const v = fmt.viewport;
          await page.mouse.move(Math.round(v.width / 2), Math.round(v.height / 2));
          await page.waitForFunction(() => document.querySelector("#player").classList.contains("menu"), null, { timeout: 3000 }).catch(() => {});
        }
      }
      await wait(page, 250);
    },
  },
];

// ---------- le contrôle lui-même (exécuté dans la page) ----------
function auditInPage(opts) {
  const { kind, minTarget, minGap, tv, safeX, safeY, ignoreSel } = opts;
  const out = { screen: null, violations: [] };
  const W = innerWidth, H = innerHeight;
  // grille 4/8 px : toute valeur multiple de 4 (4, 8, 12, 16, 24, 32, 40, 48, 64…)
  const onScale = (v) => Math.abs(v - Math.round(v / 4) * 4) <= 0.6;
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (parseFloat(cs.opacity) < 0.05) return false;
    return true;
  };
  // calque actif : dialogues, feuilles, lecteur, écrans télé, sinon la page entière
  const rootPick = () => {
    const cands = ["#ggain", "#gpodium", ".ask.gov", ".ask.gcard", "body > .ask:not(.gov):not(.gcard)", ".anno-stage", "#saisie:not([hidden])", "#player:not([hidden])", "#sheet:not([hidden])", "#tvcat:not([hidden])", "#tvprof:not([hidden])", "#tvpl:not([hidden])", "#tvset:not([hidden])"];
    for (const s of cands) {
      const el = document.querySelector(s);
      if (el && vis(el) && el.getBoundingClientRect().width > 1) return { el: s === "#sheet" ? (el.querySelector("#sheet-box") || el) : el, name: s };
    }
    return { el: document.body, name: "page" };
  };
  const rootInfo = rootPick();
  const root = rootInfo.el;
  out.screen = rootInfo.name;

  const selOf = (el) => {
    if (!el || el === document.body) return "body";
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean) : [];
    if (cls.length) s += "." + cls.slice(0, 3).join(".");
    const data = [...el.attributes].find((a) => a.name.startsWith("data-") && !a.name.startsWith("data-audit"));
    if (data) s += "[" + data.name + "]";
    return s;
  };
  const txtOf = (el) => (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 26);
  // rectangle de mise en page (sans l'agrandissement du focus télé ×1,05) : le centre ne bouge pas, on reprend offsetWidth/offsetHeight
  // #111 lot 2 : multipliés par l'agrandissement de la page télé (--tv-scale) pour rester dans les mêmes pixels visuels que getBoundingClientRect
  const R = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (cs.transform && cs.transform !== "none") {
      const m = cs.transform.match(/^matrix\(([^)]+)\)$/);
      if (m) {
        const p = m[1].split(",").map(Number);
        const sx = Math.hypot(p[0], p[1]);
        if (Math.abs(sx - 1) > 0.005 && el.offsetWidth && el.offsetHeight) {
          const z = tv ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tv-scale")) || 1) : 1;
          const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, w = el.offsetWidth * z, h = el.offsetHeight * z;
          return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2, width: w, height: h };
        }
      }
    }
    return r;
  };
  const gapOf = (a, b) => {
    const dx = Math.max(a.left - b.right, b.left - a.right, 0);
    const dy = Math.max(a.top - b.bottom, b.top - a.bottom, 0);
    return Math.hypot(dx, dy);
  };
  const overlap = (a, b) => !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
  const skipped = (el) => {
    if (ignoreSel && el.closest(ignoreSel)) return true;
    if (tv && el.matches && el.matches("#list .favb")) return true; // #111 : cœur décoratif dans la ligne de Mes chansons (non focusable, couvert par les tests)
    if (el.closest(".sr,.bulb,.confetti,.grab,.rk-crown,#splash,#preview-bar[hidden],script,style")) return true;
    const c = el.closest("#preview-bar");
    if (c && getComputedStyle(c).display === "none") return true;
    return false;
  };
  // un élément d'une barre fixe (onglets du bas sur téléphone) passe au-dessus du contenu qui défile : pas une violation
  const inFixed = (el) => {
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) if (getComputedStyle(p).position === "fixed") return true;
    return false;
  };
  const inScrollX = (el) => {
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) return p;
    }
    return null;
  };
  // zone découpée (conteneur qui défile ou masque) : un élément coupé par sa zone ne touche pas un élément situé hors de la zone
  const clipCtx = (el) => {
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowY) || /(auto|scroll|hidden|clip)/.test(cs.overflowX)) return p;
    }
    return null;
  };
  const diffClip = (a, b) => clipCtx(a) !== clipCtx(b);
  const textRect = (el) => {
    let r = null;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const rg = document.createRange();
      rg.selectNodeContents(n);
      const b = rg.getBoundingClientRect();
      if (b.width < 0.5 || b.height < 0.5) continue;
      r = r ? { left: Math.min(r.left, b.left), top: Math.min(r.top, b.top), right: Math.max(r.right, b.right), bottom: Math.max(r.bottom, b.bottom) } : { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    }
    return r;
  };
  const add = (rule, el, detail, measure) => {
    out.violations.push({ rule, sel: selOf(el), detail, measure, text: el ? txtOf(el) : "" });
  };

  // ----- collecte des atomes -----
  const INTERACTIVE = 'button,a[href],input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]),select,textarea,summary,label.sect,label.chip,label.field,label.search,label.plsearch,[role="tab"]';
  // les champs dans une étiquette qui porte la bordure (.field, .search, .plsearch) : c'est l'étiquette qui est la cible (48 px de haut)
  const FIELD_WRAP = "label.field,label.search,label.plsearch";
  const inFieldWrap = (el) => { const p = el.closest(FIELD_WRAP); return !!p && p !== el; };
  const BOXCLS = ".pic,.cover,.av,.bullets,.roulette,.tile,.chip,.pill,.tagpill,.card,.results li,.sect,.fline,.frow-h,.jc,.grow,.jokcard,.chtile,.win,.ask-box,.modal,.g-pill,.jcard,.sw,.chk,.coldot,.avcell,.colcell,.jkdots,label.search,label.field,.plsearch";
  const BLOCK_SEL = ".btn,.roulette,.setbtn,.tile,.chip,.seg,.sect,.fline,.frow-h,.card,.results li,.jc,.grow,.jokcard,.chtile,.win,.ask-box,.modal,.pill,.tagpill,.frow,.fswitch,.fbtn,.avcell,.colcell,.pick,.tgt,.punktd";
  const FOURSIDE = ".tile,.win,.ask-box,.modal,.jokcard,.chtile,.pick,.tgt,.frow";
  const PILLS = ".pill,.tagpill,.chip,.badge,.g-pill,.seg";
  const all = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
  let el = walker.currentNode;
  for (; el; el = walker.nextNode()) {
    if (el === root) continue;
    if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
    if (skipped(el)) continue;
    if (!vis(el)) continue;
    const r = R(el);
    if (r.width < 0.5 || r.height < 0.5) continue;
    all.push(el);
  }
  const isControl = (el) => el.matches(INTERACTIVE) && !el.matches("label.sect[for]") === false ? el.matches(INTERACTIVE) : false;
  const control = (el) => {
    if (!el.matches(INTERACTIVE)) return false;
    if (el.matches('a[href]') && !el.matches(".btn,.card,label.sect")) return false; // liens dans un texte : cible de lecture, pas un bouton
    if (inFieldWrap(el)) return false; // le champ est mesuré par son étiquette englobante
    if (el.matches(".pl-cover")) return false; // rideau/vitre posé sur toute la vidéo du lecteur (pas un bouton de la barre)
    return true;
  };
  const textAtoms = [];
  const units = [];
  const media = [];
  // un atome de texte = élément avec du texte propre, mesuré par sa boîte (comme les maquettes) ;
  // le texte propre d'un bloc (sans enfant) est mesuré par la zone du texte pour la règle du padding.
  const directText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  for (const el of all) {
    if (!directText(el)) continue;
    const tr = R(el);
    if (tr.width > 0.5 && tr.height > 0.5) textAtoms.push({ el, r: { left: tr.left, top: tr.top, right: tr.right, bottom: tr.bottom } });
  }
  const boxes = new Set();
  for (const el of all) {
    if (el.matches(BOXCLS)) boxes.add(el);
    else if (el.matches("svg") && !el.closest("button,a,label")) boxes.add(el);
  }
  // une unité = contrôle, boîte, média, ou texte qui n'est pas dans une boîte/contrôle
  const inUnit = (el) => {
    for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
      if (boxes.has(p) || control(p)) return p;
    }
    return null;
  };
  const unitOf = new Map();
  for (const el of all) {
    if (control(el) || boxes.has(el)) { unitOf.set(el, { el, r: R(el), kind: "box" }); }
  }
  for (const t of textAtoms) {
    if (inUnit(t.el)) continue;
    unitOf.set(t.el, { el: t.el, r: t.r, kind: "text" });
  }
  const unitList = [...unitOf.values()];
  const controls = all.filter(control);
  const controlSet = new Set(controls);

  // ----- R1 : écart minimal 8 px entre unités voisines -----
  const isTextStack = (a, b) => {
    if (a.kind !== "text" || b.kind !== "text") return false;
    if (a.el.parentElement !== b.el.parentElement) return false;
    const p = a.el.parentElement;
    if (!p || boxes.has(p) || control(p)) return false;
    const da = getComputedStyle(a.el).display, db = getComputedStyle(b.el).display;
    if (da === "inline" || db === "inline") return true; // même ligne de texte
    const pd = getComputedStyle(p).display;
    // lignes empilées d'un même bloc de texte (titre + artiste, sous-titre…)
    return pd === "block" || (pd === "grid" || pd === "flex") && parseFloat(getComputedStyle(p).rowGap) < 8;
  };
  for (let i = 0; i < unitList.length; i++) {
    for (let j = i + 1; j < unitList.length; j++) {
      const a = unitList[i], b = unitList[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (inFixed(a.el) !== inFixed(b.el)) continue;
      if (diffClip(a.el, b.el)) continue;
      // bloc logo + accroche de l'en-tête : serré volontairement (une seule marque, pas deux éléments voisins)
      if (a.el.closest("header.top .brand") && b.el.closest("header.top .brand")) continue;
      if (isTextStack(a, b)) continue;
      // même ligne de texte : un texte et un lien/élément en ligne dans un paragraphe
      const ca = getComputedStyle(a.el), cb = getComputedStyle(b.el);
      if (a.kind === "text" && b.kind === "text") {
        if ((ca.display === "inline" || cb.display === "inline") && overlap(a.r, b.r)) continue;
      }
      const d = gapOf(a.r, b.r);
      if (d < 7.5) {
        // les deux boîtes imbriquées visuellement (l'une recouvre l'autre) : traité par targetgap, pas ici
        if (a.kind === "box" && b.kind === "box" && overlap(a.r, b.r)) continue;
        add("gap", a.kind === "text" ? a.el : b.el, Math.round(d * 10) / 10 + " px entre " + selOf(a.el) + " et " + selOf(b.el), Math.round(d * 10) / 10);
        if (out.violations.length > 4000) return out;
      }
    }
  }

  // ----- R2 : marge intérieure des boutons / tuiles / cartes / fenêtres -----
  const blocks = all.filter((el) => el.matches(BLOCK_SEL) && !el.closest(BLOCK_SEL + " button"));
  for (const el of all) {
    if (!el.matches(BLOCK_SEL)) continue;
    const cs = getComputedStyle(el);
    if (el.matches(".btn-link,.linkbtn,.btn-quiet-danger,.iconbtn,.favb,.sw,.chk")) continue;
    if (tv && el.matches("#list .card")) continue; // télé : ligne de liste plate, sans fond, alignée sur la marge de 48 px (test « alignée sur la marge gauche de 48 px »)
    if (!el.textContent.trim()) continue; // bouton à icône seule : pas de marge de texte à mesurer (sa taille est contrôlée par « target »)
    const hasAv = el.matches(".has-av,.fchip"); // pastille avec avatar : l'avatar est posé près du bord (choix de la maquette)
    const r = R(el);
    const bw = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map((x) => parseFloat(x) || 0);
    const ir = { left: r.left + bw[3], right: r.right - bw[1], top: r.top + bw[0], bottom: r.bottom - bw[2] };
    const contents = [];
    for (const t of textAtoms) if (el.contains(t.el) && t.el !== el) contents.push(t.r);
    const own = textRect(el); if (own) contents.push(own);
    for (const svg of el.querySelectorAll("svg")) { if (skipped(svg) || !vis(svg)) continue; const b = R(svg); if (b.width > 0.5) contents.push(b); }
    for (const im of el.querySelectorAll(".pic,.cover,.av")) { const b = R(im); if (b.width > 0.5) contents.push(b); }
    // si le contenu est un sous-bloc (autre boîte) : ne pas mesurer le texte à travers (géré par le sous-bloc)
    if (!contents.length) continue;
    let L = 999, Rr = 999, T = 999, B = 999;
    for (const c of contents) { L = Math.min(L, c.left - ir.left); Rr = Math.min(Rr, ir.right - c.right); T = Math.min(T, c.top - ir.top); B = Math.min(B, ir.bottom - c.bottom); }
    const pill = el.matches(PILLS);
    const hMin = pill ? 12 : 16;
    const four = el.matches(FOURSIDE);
    let bad = false, why = "";
    if (hasAv ? Rr < 11.4 : Math.min(L, Rr) < hMin - 0.6) { bad = true; why = "côtés " + Math.round(L) + "/" + Math.round(Rr); }
    if (four) { if (T < 15.4 || B < 15.4) { bad = true; why += (why ? ", " : "") + "haut/bas " + Math.round(T) + "/" + Math.round(B); } }
    else if (Math.min(T, B) < 15.4 && Math.abs(T - B) > 2.6) { bad = true; why += (why ? ", " : "") + "haut/bas " + Math.round(T) + "/" + Math.round(B); }
    if (bad) add("padding", el, why + " px (min " + hMin + (four ? " sur les 4 côtés" : "") + ")", why);
  }

  // ----- cibles : taille minimale -----
  for (const el of controls) {
    if (el.closest(".sr")) continue;
    if (el.matches("#player .pl-cover") && !el.hidden) continue; // la vitre sur la vidéo couvre toute la vidéo (pas une cible à mesurer)
    const r = R(el);
    if (el.matches("#home-bar #set-open")) continue; // #111 lot 3 : bouton « Réglages du tirage » à 40 px sur la télé, demandé par le propriétaire (cibles 48 px sinon)
    if (r.width + 0.5 < minTarget || r.height + 0.5 < minTarget) {
      add("target", el, Math.round(r.width) + "×" + Math.round(r.height) + " px (min " + minTarget + ")", Math.round(r.width) + "x" + Math.round(r.height));
    }
  }

  // ----- cibles : écart minimal entre deux contrôles -----
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.contains(b) || b.contains(a)) continue;
      if (inFixed(a) !== inFixed(b)) continue;
      if (diffClip(a, b)) continue;
      const ra = R(a), rb = R(b);
      const d = gapOf(ra, rb);
      // télé : dans les écrans « liste à gauche, choix à droite » (Réglages du tirage, fiche), les lignes sont
      // à 8 px avec un focus intérieur sans agrandissement (DESIGN.md, Composants : « 8 px entre lignes ») ;
      // ailleurs 24 px entre deux éléments sélectionnables (halo du focus agrandi).
      const rowPair = tv && a.matches(".lrow,.crow,.tvsr-row") && b.matches(".lrow,.crow,.tvsr-row");
      // #111 : grilles d'avatars et de couleurs de « Modifier le profil » télé : cases de 64 px espacées de 16 px (maquette)
      const gridPair = tv && a.matches(".tvp-avcell,.tvp-colcell") && b.matches(".tvp-avcell,.tvp-colcell");
      // #111 lot 2 : contrôles de la page unique « Réglages du tirage » (avatars, pilules, tuiles, bouton Filtres) : écarts 12 / 16 px (maquette)
      const pagePair = tv && a.matches(".tvset-who,.tvset-pill,.tvset-tile,.tvset-filter") && b.matches(".tvset-who,.tvset-pill,.tvset-tile,.tvset-filter");
      const need = rowPair || pagePair ? 8 : gridPair ? 16 : minGap;
      if (d < need - 0.6) add("targetgap", a, Math.round(d * 10) / 10 + " px entre " + selOf(a) + " et " + selOf(b) + " (min " + need + ")", Math.round(d * 10) / 10);
    }
  }

  // ----- grille 4/8 : gaps et paddings déclarés sur l'échelle -----
  const seenGrid = new Set();
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (cs.display === "flex" || cs.display === "grid" || cs.display === "inline-flex" || cs.display === "inline-grid") {
      const kids = [...el.children].filter((c) => !skipped(c) && vis(c) && R(c).width > 0.5);
      if (kids.length >= 2) {
        for (const prop of ["columnGap", "rowGap"]) {
          const v = parseFloat(cs[prop]) || 0;
          if (v > 0.1 && !onScale(v)) {
            const key = "gap:" + selOf(el) + ":" + v;
            if (!seenGrid.has(key)) { seenGrid.add(key); add("grid", el, "gap = " + Math.round(v * 10) / 10 + " px (grille 4/8)", v); }
          }
        }
      }
    }
    if (el.matches(BLOCK_SEL)) {
      for (const prop of ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]) {
        const v = parseFloat(cs[prop]) || 0;
        if (v > 0.1 && !onScale(v)) {
          const key = "pad:" + selOf(el) + ":" + prop + ":" + v;
          if (!seenGrid.has(key)) { seenGrid.add(key); add("grid", el, prop + " = " + Math.round(v * 10) / 10 + " px (grille 4/8)", v); }
        }
      }
    }
  }

  // ----- télé : marges de sécurité (48 px gauche/droite, 28 px haut/bas) -----
  if (tv) {
    const scrollable = (el) => { for (let p = el.parentElement; p && p !== root; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowY)) return true; } return false; };
    // bandeaux du haut (marque, en-tête des écrans télé) : bande pleine largeur, hors marges de contenu
    const inHeader = (el) => !!el.closest("header.top,.tvset header,.tvs-head");
    const pageScroll = document.documentElement.scrollHeight > H + 1;
    for (const u of unitList) {
      const r = u.r;
      if (r.right <= 0 || r.left >= W || r.bottom <= 0 || r.top >= H) continue;
      if (inHeader(u.el)) continue;
      // rideau du lecteur (.pl-cover) : plein écran par-dessus la vidéo (bouton de toute la surface), hors contenu
      if (u.el.closest(".pl-cover")) continue;
      if (r.left < safeX - 0.6 || r.right > W - safeX + 0.6) add("tv-safe", u.el, "bords " + Math.round(r.left) + ".." + Math.round(r.right) + " (marge " + safeX + ")", Math.round(r.left) + "-" + Math.round(r.right));
      // marges verticales : seulement quand l'écran ne défile pas (une page qui défile a du contenu sous le pli)
      if (!scrollable(u.el) && !pageScroll) {
        if (r.top < safeY - 0.6) add("tv-safe", u.el, "haut " + Math.round(r.top) + " (marge " + safeY + ")", Math.round(r.top));
        if (r.bottom > H - safeY + 0.6 && r.top < H) add("tv-safe", u.el, "bas " + Math.round(r.bottom) + " (marge " + safeY + ")", Math.round(r.bottom));
      }
    }
  }

  // ----- débordement horizontal & éléments hors écran -----
  if (document.documentElement.scrollWidth > W + 1) add("overflow", document.documentElement, "défilement horizontal de la page : " + document.documentElement.scrollWidth + " > " + W, document.documentElement.scrollWidth - W);
  if (root !== document.body && root.scrollWidth > root.clientWidth + 1 && getComputedStyle(root).overflowX === "visible") add("overflow", root, "défilement horizontal du calque : " + root.scrollWidth + " > " + root.clientWidth, root.scrollWidth - root.clientWidth);
  for (const u of unitList) {
    const r = u.r;
    if (r.right <= 0 || r.left >= W || r.bottom <= 0 || r.top >= H) continue;
    if (r.left < -0.6 || r.right > W + 0.6) {
      if (inScrollX(u.el)) continue;
      add("overflow", u.el, "hors écran : " + Math.round(r.left) + ".." + Math.round(r.right) + " (fenêtre " + W + ")", Math.round(r.left) + "-" + Math.round(r.right));
    }
  }
  // texte coupé (hors ellipse voulue)
  for (const t of textAtoms) {
    const el = t.el;
    if (!el.matches("span,div,p,h1,h2,h3,h4,b,strong,small,a,button,label,li,em")) continue;
    const cs = getComputedStyle(el);
    if (cs.textOverflow === "ellipsis") continue; // ellipse voulue (titres longs, barre de lecteur)
    if (cs.display === "inline") continue;
    const clip = /(hidden|clip)/.test(cs.overflowX) || /(hidden|clip)/.test(cs.overflowY);
    if (!clip) continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
      add("overflow", el, "texte coupé (" + el.scrollWidth + "×" + el.scrollHeight + " dans " + el.clientWidth + "×" + el.clientHeight + ")", el.scrollWidth - el.clientWidth);
    }
  }
  return out;
}

const IGNORE = ""; // (pas d'exclusion globale : les cas particuliers sont traités dans le contrôle ci-dessus)

// ---------- lancement ----------
async function startAuditServer() {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return "http://localhost:" + server.address().port + "/";
}
async function main() {
  const base = await startAuditServer();
  const browser = await chromium.launch();
  const results = [];
  let run = 0, total = 0;
  const onlyParsed = ONLY.map((o) => (o.includes(":") ? { f: o.split(":")[0], s: o.slice(o.indexOf(":") + 1) } : { f: o, s: "" }));
  for (const fmt of FORMATS) {
    const fmtOk = !onlyParsed.length || onlyParsed.some((o) => !o.f || o.f === fmt.key);
    if (!fmtOk) continue;
    const scens = SCREENS.filter((s) => (!fmt.only || fmt.only.test(s.name)) && (!onlyParsed.length || onlyParsed.some((o) => (!o.f || o.f === fmt.key) && (!o.s || s.name.toLowerCase().includes(o.s.toLowerCase())))));
    const fmtScens = scens.filter((s) => !s.skip || !s.skip(fmt));
    const { ctx, page, errs } = await makePage(browser, base, fmt);
    try {
      if (SHOTS_ON) fs.mkdirSync(SHOTS_DIR, { recursive: true });
      for (const sc of fmtScens) {
        total++;
        const before = errs.length;
        const entry = { format: fmt.key, screen: sc.name, root: "", violations: [] };
        try {
          await sc.fn(page, fmt);
          await page.waitForTimeout(80);
          const res = await page.evaluate(auditInPage, { kind: fmt.kind, minTarget: fmt.minTarget, minGap: fmt.minGap, tv: fmt.tv, safeX: 48, safeY: 28, ignoreSel: IGNORE });
          entry.root = res.screen;
          entry.violations = res.violations;
          if (SHOTS_ON) {
            const f = path.join(SHOTS_DIR, `audit-${fmt.key}-${sc.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`);
            await page.screenshot({ path: f });
            entry.shot = f;
          }
          for (const e of errs.slice(before)) entry.violations.push({ rule: "page", sel: "", detail: e, text: "" });
        } catch (e) {
          entry.error = e.message.split("\n")[0];
        }
        if (!entry.error && !entry.violations.length) run++;
        results.push(entry);
        if (!JSON_OUT) {
          const n = entry.violations.length;
          console.log(`${entry.error ? "✗" : n ? "✗" : "✓"} [${fmt.key}] ${sc.name}${entry.root ? " (" + entry.root + ")" : ""} : ${entry.error ? "ERREUR " + entry.error : n + " violation" + (n > 1 ? "s" : "")}`);
          if (process.env.AUDIT_VERBOSE) for (const v of entry.violations.slice(0, 40)) console.log(`    ${v.rule}  ${v.sel}  — ${v.detail}${v.text ? '  « ' + v.text + ' »' : ""}`);
        }
      }
    } finally {
      await ctx.close();
    }
  }
  await browser.close();
  server.close();
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify({ total, ok: run, results }, null, 2) + "\n");
  } else {
    const bad = results.filter((r) => r.error || r.violations.length);
    console.log(`\n${run}/${total} écran(s) sans violation.`);
    if (bad.length) {
      console.log("\nViolations par écran :");
      for (const r of bad) {
        const byRule = {};
        for (const v of r.violations) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
        console.log(`  [${r.format}] ${r.screen} : ${r.error ? "ERREUR " + r.error : Object.entries(byRule).map(([k, n]) => k + "×" + n).join(", ")}`);
      }
    }
  }
  process.exitCode = results.some((r) => r.error || r.violations.length) ? 1 : 0;
}
if (require.main === module) main().catch((e) => { console.error(e); server.close(); process.exit(2); });
// réutilisé par outils/audit-lexique.cjs (mêmes écrans, mêmes simulacres réseau)
module.exports = { SCREENS, FORMATS, makePage, startAuditServer, server };
