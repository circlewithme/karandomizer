// Vérification complète de Kararoulette (#61) : les tests et les 3 contrôles qualité en même temps.
//
// Lancer depuis le dossier du projet :   npm run verif-complete
//
// - Lance en parallèle, avec Node (process.execPath) : tests/verifier.cjs,
//   outils/audit-espacement.cjs, outils/audit-lexique.cjs, outils/audit-contraste.cjs.
// - Chaque sortie est écrite dans un journal du dossier temporaire
//   (os.tmpdir()/opencode/verif-complete/<contrôle>.log), pas affichée en direct.
// - À la fin : bilan court (une ligne par contrôle, total des défauts, durée totale) ;
//   pour un contrôle en échec, les dernières lignes de sa sortie sont affichées.
// - Code de sortie 1 si un seul contrôle échoue.
//
// Les 4 programmes ne se gênent pas : chaque serveur local prend un port aléatoire, seul
// l'émulateur Firebase de npm test utilise des ports fixes (8080/9099), et les captures
// ne s'écrivent que sur demande (--shots / KARA_SHOTS). Par précaution chaque processus
// reçoit quand même son propre dossier de captures (AUDIT_SHOTS / KARA_SHOTS).
//
// Cette vérification est complète : les filtres ciblés (KARA_ONLY, KARA_LIST, AUDIT_ONLY,
// LEX_ONLY, CONTRASTE_ONLY) sont ignorés. L'environnement du processus appelant est repris
// (JAVA_HOME, PATH, NODE_PATH…). Si NODE_PATH n'est pas défini, il est déduit de `npm root -g`
// pour trouver Playwright (installé globalement).

const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const LOG_DIR = path.join(os.tmpdir(), "opencode", "verif-complete");

// NODE_PATH : repris s'il est défini, sinon déduit de `npm root -g` (Playwright global).
let nodePath = process.env.NODE_PATH || "";
if (!nodePath) {
  try {
    const r = spawnSync("npm root -g", { encoding: "utf8", shell: true });
    const p = (r.stdout || "").trim().split(/\r?\n/).pop();
    if (p && fs.existsSync(path.join(p, "playwright"))) nodePath = p;
  } catch {}
}

const CHECKS = [
  { key: "tests", label: "Tests (npm test)", script: "tests/verifier.cjs" },
  { key: "espacement", label: "Espacement", script: "outils/audit-espacement.cjs" },
  { key: "lexique", label: "Lexique", script: "outils/audit-lexique.cjs" },
  { key: "contraste", label: "Contraste", script: "outils/audit-contraste.cjs" },
];

fs.mkdirSync(LOG_DIR, { recursive: true });

const FILTRES_A_RETIRER = ["KARA_ONLY", "KARA_LIST", "KARA_SHOTS", "AUDIT_ONLY", "AUDIT_SHOTS", "LEX_ONLY", "CONTRASTE_ONLY", "AUDIT_VERBOSE"];

function lancer(ctrl) {
  const logFile = path.join(LOG_DIR, `${ctrl.key}.log`);
  const out = fs.createWriteStream(logFile);
  const env = { ...process.env };
  for (const k of FILTRES_A_RETIRER) delete env[k];
  if (nodePath) env.NODE_PATH = nodePath;
  env.AUDIT_SHOTS = path.join(LOG_DIR, `captures-${ctrl.key}`);
  const t0 = Date.now();
  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [ctrl.script], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    proc.stdout.pipe(out, { end: false });
    proc.stderr.pipe(out, { end: false });
    proc.on("error", (e) => {
      out.write(`\nErreur de lancement : ${e}\n`);
    });
    proc.on("close", (code, signal) => {
      out.end(() => resolve({ ...ctrl, code: code === null ? 1 : code, signal, logFile, ms: Date.now() - t0 }));
    });
  });
}

// Résumé court tiré de la fin de la sortie de chaque contrôle : { resume, defauts }
function resume(r) {
  const txt = fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile, "utf8") : "";
  const lignes = txt.split(/\r?\n/).filter((l) => l.trim());
  if (r.key === "tests") {
    let m;
    if ((m = txt.match(/Tout est bon : (\d+) vérifications réussies\./))) {
      return { resume: `${m[1]}/${m[1]}`, defauts: 0 };
    }
    if ((m = txt.match(/(\d+) vérification\(s\) en échec sur (\d+)\./))) {
      const failed = Number(m[1]), total = Number(m[2]);
      return { resume: `${total - failed}/${total} (${failed} en échec)`, defauts: failed };
    }
  } else {
    const motifs = {
      espacement: /(\d+)\/(\d+) écran\(s\) sans violation\./,
      lexique: /(\d+)\/(\d+) écran\(s\) sans mot interdit\./,
      contraste: /(\d+)\/(\d+) écran\(s\) avec des contrastes AA suffisants\./,
    };
    const m = txt.match(motifs[r.key]);
    if (m) {
      const ok = Number(m[1]), total = Number(m[2]);
      return { resume: `${ok}/${total} écran(s)`, defauts: total - ok };
    }
  }
  // Sortie inattendue (programme interrompu, erreur avant le résumé…) : un défaut au moins.
  return { resume: lignes.length ? lignes[lignes.length - 1].slice(0, 100) : "sortie vide", defauts: Math.max(1, r.code ? 1 : 0) };
}

function duree(ms) {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

(async () => {
  const t0 = Date.now();
  const resultats = await Promise.all(CHECKS.map(lancer));
  const totalMs = Date.now() - t0;
  let totalDefauts = 0;
  let echec = false;
  console.log("Vérification complète — bilan\n");
  for (const r of resultats) {
    const { resume: rsum, defauts } = resume(r);
    totalDefauts += defauts;
    const ok = r.code === 0;
    if (!ok) echec = true;
    console.log(`  ${ok ? "✓" : "✗"} ${r.label} : ${rsum} — ${defauts} défaut(s) — ${duree(r.ms)}`);
  }
  console.log(`\nTotal des défauts : ${totalDefauts}`);
  console.log(`Durée totale : ${duree(totalMs)}`);
  console.log(`Journaux : ${LOG_DIR}`);
  for (const r of resultats) {
    if (r.code === 0) continue;
    console.log(`\n--- Dernières lignes de ${r.label} (${r.logFile}) ---`);
    const lignes = fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile, "utf8").split(/\r?\n/).filter((l) => l.trim()) : [];
    for (const l of lignes.slice(-25)) console.log(l);
  }
  process.exit(echec ? 1 : 0);
})();
