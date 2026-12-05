// Essai direct du moteur de séparation MDX-Net (site/separeur-mdx.js), sans l'appli.
//
//   node tests/mdx-direct.cjs            (ou : npm run essai-mdx)
//
// Ce script télécharge le vrai modèle (67 Mo, une fois) et fait tourner une vraie séparation sur
// 12 secondes de son fabriqué. Il ne fait pas partie de `npm test` : il est lent et il a besoin
// d'Internet (huggingface.co et cdn.jsdelivr.net). Il sert à vérifier l'installation du moteur,
// pas la qualité du résultat (à écouter dans l'appli, voir outils/etude-separation-mdx.md).

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

let chromium;
try { ({ chromium } = require("playwright")); }
catch { console.error("Playwright n'est pas installé (npm install -g playwright, puis npx playwright install chromium)."); process.exit(2); }

const SITE = path.join(__dirname, "..", "site");
const PORT = 8099;
// node tests/mdx-direct.cjs [modèle] [secondes]   (par défaut : UVR-MDX-NET-Voc_FT, 12 s)
const MODEL = process.argv[2] || "UVR-MDX-NET-Voc_FT";
const SEC = +process.argv[3] || 12;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };

const serveur = http.createServer((q, r) => {
  const f = path.join(SITE, decodeURIComponent((q.url || "/").split("?")[0]));
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end("non"); return; }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});

(async () => {
  await new Promise((ok) => serveur.listen(PORT, "127.0.0.1", ok));
  console.log("serveur local : http://127.0.0.1:" + PORT);

  const nav = await chromium.launch({ headless: true });
  const page = await nav.newPage();
  page.on("console", (m) => { const t = m.text(); if (/error|Error|failed|échec/.test(t)) console.log("  [page] " + t.slice(0, 300)); });
  page.on("pageerror", (e) => console.log("  [pageerror] " + e.message));
  await page.goto("http://127.0.0.1:" + PORT + "/index.html", { waitUntil: "domcontentloaded" });

  const t0 = Date.now();
  const res = await page.evaluate(({ MODEL, SEC }) => new Promise((ok, ko) => {
    const SR = 44100, n = SEC * SR;
    const left = new Float32Array(n), right = new Float32Array(n);
    // un faux morceau : basse à gauche/droite, « voix » au centre, un peu de bruit
    for (let i = 0; i < n; i++) {
      const t = i / SR, v = 0.25 * Math.sin(2 * Math.PI * 440 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.7 * t));
      const g = 0.2 * Math.sin(2 * Math.PI * 110 * t), b = 0.05 * (Math.random() * 2 - 1);
      left[i] = v + g + b; right[i] = v + g * 0.8 - b;
    }
    const T0 = Date.now();
    const w = new Worker("separeur-mdx.js", { type: "module" });
    let last = 0, tSep = 0;
    const fin = setTimeout(() => { w.terminate(); ko(new Error("délai dépassé (10 min)")); }, 600000);
    w.onmessage = (e) => {
      const d = e.data || {};
      if (d.type === "load") { if (d.p === 1 || d.p - last > 0.25) { last = d.p; console.log("  téléchargement " + Math.round(d.p * 100) + " %"); } }
      else if (d.type === "step") { if (!tSep) tSep = Date.now(); if (d.p === 0 || d.p - last > 0.25) { last = d.p; console.log("  séparation " + Math.round(d.p * 100) + " %"); } }
      else if (d.type === "done") {
        clearTimeout(fin);
        const v = d.voice, ins = d.instru;
        const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length) };
        const fini = (a) => { for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) return false; return true };
        // ressemblance musique/entrée : la musique doit rester proche du mix
        let a = 0, b = 0, c = 0;
        for (let i = 0; i < n; i++) { a += ins.left[i] * left[i]; b += ins.left[i] * ins.left[i]; c += left[i] * left[i] }
        ok({ dev: d.dev, n, vn: [v.left.length, v.right.length], inn: [ins.left.length, ins.right.length],
             rmsV: rms(v.left), rmsI: rms(ins.left), rmsMix: rms(left), fini: fini(v.left) && fini(ins.left),
             corr: a / Math.sqrt(b * c + 1e-12),
             sepSec: Math.round((Date.now() - tSep) / 100) / 10, totalSec: Math.round((Date.now() - T0) / 100) / 10 });
      }
      else if (d.type === "error") { clearTimeout(fin); ko(new Error(d.msg)); }
    };
    w.onerror = (e) => { clearTimeout(fin); ko(new Error(e.message || "travailleur en échec")); };
    w.postMessage({ left, right, model: MODEL });
  }), { MODEL, SEC });

  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log("\n" + JSON.stringify(res, null, 2));
  const ok = (c, m) => console.log((c ? "  ✓ " : "  ✗ ") + m);
  console.log("\nRésultat (" + MODEL + ", " + SEC + " s) :");
  ok(res.vn[0] === res.n && res.vn[1] === res.n, "voix de la même longueur que l'entrée (" + res.vn[0] + "/" + res.n + ")");
  ok(res.inn[0] === res.n && res.inn[1] === res.n, "musique de la même longueur que l'entrée (" + res.inn[0] + "/" + res.n + ")");
  ok(res.fini, "aucune valeur invalide (NaN/infini)");
  // la voix n'est forcément plus faible que sur un modèle qui sort la voix ; le modèle de karaoké sort la musique
  if (MODEL === "UVR-MDXNET_KARA_2") console.log("  · modèle de karaoké : c'est la musique qui sort en premier (inversée ici)");
  else ok(res.rmsV < res.rmsI, "la voix est bien plus faible que la musique (voix " + res.rmsV.toFixed(4) + " / musique " + res.rmsI.toFixed(4) + ")");
  ok(res.corr > 0.9, "la musique est presque le mixage d'origine (corrélation " + res.corr.toFixed(2) + ")");
  console.log("\nmoteur : " + res.dev + " · " + SEC + " s de son séparés en " + res.sepSec + " s (tout compris, modèle inclus : " + sec + " s)");

  await nav.close();
  serveur.close();
  process.exit(0);
})().catch(async (e) => {
  console.error("\nÉCHEC : " + (e && e.message || e));
  serveur.close();
  process.exit(1);
});
