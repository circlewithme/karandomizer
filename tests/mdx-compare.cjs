// Compare les réglages du moteur MDX-Net sur le MÊME son, et mesure l'écart entre les résultats.
//
//   node tests/mdx-compare.cjs
//
// Sert à vérifier une promesse : « calculer plusieurs tranches à la fois » (batch) ne doit pas
// changer le son, et « moins de recouvrement » ne doit changer que les coutures.
// Ce script ne fait pas partie de `npm test` (lent, besoin d'Internet).

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

let chromium;
try { ({ chromium } = require("playwright")); }
catch { console.error("Playwright n'est pas installé (npm install -g playwright, puis npx playwright install chromium)."); process.exit(2); }

const SITE = path.join(__dirname, "..", "site");
const PORT = 8098;
const SEC = 12;
const MODEL = "UVR-MDX-NET-Voc_FT";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };

const serveur = http.createServer((q, r) => {
  const f = path.join(SITE, decodeURIComponent((q.url || "/").split("?")[0]));
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end("non"); return; }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});

(async () => {
  await new Promise((ok) => serveur.listen(PORT, "127.0.0.1", ok));
  console.log("serveur local : http://127.0.0.1:" + PORT + " — " + SEC + " s de son, modèle " + MODEL);

  const nav = await chromium.launch({ headless: true });
  const page = await nav.newPage();
  page.on("pageerror", (e) => console.log("  [pageerror] " + e.message));
  await page.goto("http://127.0.0.1:" + PORT + "/index.html", { waitUntil: "domcontentloaded" });

  const runs = [
    { lab: "référence", overlap: 0.2, batch: 1 },
    { lab: "lot 2", overlap: 0.2, batch: 2 },
    { lab: "lot 4", overlap: 0.2, batch: 4 },
    { lab: "recouvrement 0,15", overlap: 0.15, batch: 1 },
  ];

  const out = [];
  for (const r of runs) {
    const t0 = Date.now();
    const res = await page.evaluate(({ MODEL, SEC, overlap, batch }) => new Promise((ok, ko) => {
      const SR = 44100, n = SEC * SR;
      const left = new Float32Array(n), right = new Float32Array(n);
      // même faux morceau que mdx-direct.cjs (déterministe : pas de bruit aléatoire)
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        const v = 0.25 * Math.sin(2 * Math.PI * 440 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.7 * t));
        const g = 0.2 * Math.sin(2 * Math.PI * 110 * t);
        const b = 0.05 * Math.sin(2 * Math.PI * 3000 * t);
        left[i] = v + g + b; right[i] = v + g * 0.8 - b;
      }
      const w = new Worker("separeur-mdx.js", { type: "module" });
      const fin = setTimeout(() => { w.terminate(); ko(new Error("délai dépassé")); }, 900000);
      w.onmessage = (e) => {
        const d = e.data || {};
        if (d.type === "error") { clearTimeout(fin); ko(new Error(d.msg)); }
        else if (d.type === "done") {
          clearTimeout(fin);
          ok({ dev: d.dev, voice: d.voice.left, instru: d.instru.left });
        }
      };
      w.onerror = (e) => { clearTimeout(fin); ko(new Error(e.message || "travailleur en échec")); };
      w.postMessage({ left, right, model: MODEL, overlap, batch }, [left.buffer, right.buffer]);
    }), { MODEL, SEC, overlap: r.overlap, batch: r.batch });
    out.push({ ...r, ...res, sec: Math.round((Date.now() - t0) / 100) / 10 });
    console.log("  · " + r.lab + " : " + out[out.length - 1].sec + " s (" + res.dev + ")");
  }

  const ref = out[0];
  const diff = (a, b) => {
    let d = 0, e = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i] - b[i]; d += x * x; e += a[i] * a[i]; }
    return Math.sqrt(d / (e + 1e-20));
  };
  const corr = (a, b) => {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
    return ab / Math.sqrt(aa * bb + 1e-20);
  };

  console.log("\nÉcart avec la référence (voix / musique) :");
  const ok = (c, m) => console.log((c ? "  ✓ " : "  ✗ ") + m);
  for (const r of out.slice(1)) {
    const dv = diff(ref.voice, r.voice), di = diff(ref.instru, r.instru);
    console.log("  " + r.lab + " : voix " + (dv * 100).toFixed(2) + " % · musique " + (di * 100).toFixed(2) + " % d'écart · corrélation " + corr(ref.instru, r.instru).toFixed(4));
  }
  const b2 = out[1], b4 = out[2];
  ok(diff(ref.voice, b2.voice) < 0.02 && diff(ref.instru, b2.instru) < 0.02, "lot 2 : même son que la référence (écart < 2 %)");
  ok(diff(ref.voice, b4.voice) < 0.02 && diff(ref.instru, b4.instru) < 0.02, "lot 4 : même son que la référence (écart < 2 %)");
  const f = out[3];
  ok(corr(ref.instru, f.instru) > 0.99, "recouvrement 0,15 : musique toujours fidèle (corrélation > 0,99)");

  await nav.close();
  serveur.close();
  process.exit(0);
})().catch((e) => {
  console.error("\nÉCHEC : " + (e && e.message || e));
  serveur.close();
  process.exit(1);
});
