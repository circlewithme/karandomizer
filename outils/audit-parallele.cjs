// Audit d'espacement en parallèle (#70) — outil de contrôle hors dépôt publié.
//
// Lancer depuis le dossier du projet :   npm run audit     (ou node outils/audit-parallele.cjs)
//
// - Lance jusqu'à 3 processus `node outils/audit-espacement.cjs` en même temps, un par groupe de formats :
//     1. téléphone : phone + landscape (844×390, lecteur seulement)
//     2. ordinateur : pc1280 + pc1440 + pc1920
//     3. télé : tv (960×540) + tvreel (1812×895, accueil/lecteur/résultat seulement)
// - Chaque sortie est écrite dans un journal du dossier temporaire
//   (os.tmpdir()/opencode/audit-parallele/<groupe>.log), pas affichée en direct.
// - À la fin : bilan court (une ligne par groupe ✓/✗, écrans sans violation, défauts, durée),
//   total des défauts et durée totale ; pour un groupe en échec, ses dernières lignes sont affichées.
// - Code de sortie 1 si un seul groupe échoue.
//
// AUDIT_ONLY=phone:accueil,pc1280:résultat (ou AUDIT_ONLY=tvreel) est respecté : seuls les groupes
// qui contiennent un des formats demandés sont lancés, avec ce même filtre.
// L'environnement du processus appelant est repris (JAVA_HOME, PATH, NODE_PATH…). Si NODE_PATH n'est
// pas défini, il est déduit de `npm root -g` pour trouver Playwright (installé globalement).

const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const LOG_DIR = path.join(os.tmpdir(), "opencode", "audit-parallele");
const SCRIPT = "outils/audit-espacement.cjs";

// NODE_PATH : repris s'il est défini, sinon déduit de `npm root -g` (Playwright global).
let nodePath = process.env.NODE_PATH || "";
if (!nodePath) {
  try {
    const r = spawnSync("npm root -g", { encoding: "utf8", shell: true });
    const p = (r.stdout || "").trim().split(/\r?\n/).pop();
    if (p && fs.existsSync(path.join(p, "playwright"))) nodePath = p;
  } catch {}
}

const GROUPES = [
  { key: "phone", label: "Téléphone (phone, landscape)", formats: ["phone", "landscape"] },
  { key: "pc", label: "Ordinateur (pc1280, pc1440, pc1920)", formats: ["pc1280", "pc1440", "pc1920"] },
  { key: "tv", label: "Télé (tv, tvreel)", formats: ["tv", "tvreel"] },
];

// Filtre demandé par l'appelant : AUDIT_ONLY=format[:écran],… (même syntaxe que audit-espacement.cjs).
const ONLY = (process.env.AUDIT_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);

function filtreDuGroupe(g) {
  if (!ONLY.length) return "";
  const garde = ONLY.filter((o) => g.formats.includes(o.split(":")[0]));
  return garde.join(",");
}

function duree(ms) {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

function lancer(g, auditOnly) {
  const logFile = path.join(LOG_DIR, `${g.key}.log`);
  const out = fs.createWriteStream(logFile);
  const env = { ...process.env };
  if (auditOnly) env.AUDIT_ONLY = auditOnly; else delete env.AUDIT_ONLY;
  if (nodePath) env.NODE_PATH = nodePath;
  env.AUDIT_SHOTS = path.join(LOG_DIR, `captures-${g.key}`);
  const t0 = Date.now();
  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [SCRIPT], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    proc.stdout.pipe(out, { end: false });
    proc.stderr.pipe(out, { end: false });
    proc.on("error", (e) => {
      out.write(`\nErreur de lancement : ${e}\n`);
    });
    proc.on("close", (code, signal) => {
      out.end(() => resolve({ ...g, code: code === null ? 1 : code, signal, logFile, ms: Date.now() - t0 }));
    });
  });
}

// Résumé court tiré de la fin du journal du groupe : { resume, defauts }
function resume(r) {
  const txt = fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile, "utf8") : "";
  const lignes = txt.split(/\r?\n/).filter((l) => l.trim());
  const m = txt.match(/(\d+)\/(\d+) écran\(s\) sans violation\./);
  if (m) {
    const ok = Number(m[1]), total = Number(m[2]);
    return { resume: `${ok}/${total} écran(s)`, defauts: total - ok };
  }
  return { resume: lignes.length ? lignes[lignes.length - 1].slice(0, 100) : "sortie vide", defauts: Math.max(1, r.code ? 1 : 0) };
}

(async () => {
  const aLancer = [];
  for (const g of GROUPES) {
    // Chaque groupe ne lance que ses propres formats (et, si l'appelant a donné AUDIT_ONLY, seulement ceux demandés).
    const f = ONLY.length ? filtreDuGroupe(g) : g.formats.join(",");
    if (f) aLancer.push({ g, auditOnly: f });
  }
  if (!aLancer.length) {
    console.error(`AUDIT_ONLY="${process.env.AUDIT_ONLY}" ne correspond à aucun format connu (${GROUPES.flatMap((g) => g.formats).join(", ")}).`);
    process.exit(1);
  }
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const t0 = Date.now();
  const resultats = await Promise.all(aLancer.map(({ g, auditOnly }) => lancer(g, auditOnly)));
  const totalMs = Date.now() - t0;
  let totalDefauts = 0;
  let echec = false;
  console.log("Audit d'espacement en parallèle — bilan\n");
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
