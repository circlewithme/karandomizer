// Vérification complète de Kararoulette (#61, #105) : les tests en 3 groupes et les 3 contrôles
// qualité en même temps.
//
// Lancer depuis le dossier du projet :   npm run verif-complete
//
// - Lance en parallèle, avec Node (process.execPath) :
//   · tests/verifier.cjs en 3 groupes équilibrés (KARA_SHARD=1/3, 2/3, 3/3 ; journaux
//     tests-1.log, tests-2.log, tests-3.log ; seul le groupe qui en a besoin démarre
//     l'émulateur Firebase, ports fixes 8080/9099) ;
//   · outils/audit-parallele.cjs (contrôle d'espacement en 3 groupes existants, journaux
//     sous os.tmpdir()/opencode/audit-parallele/) ;
//   · outils/audit-lexique.cjs et outils/audit-contraste.cjs.
// - Chaque sortie est écrite dans un journal du dossier temporaire
//   (os.tmpdir()/opencode/verif-complete/<contrôle>.log), pas affichée en direct.
// - À la fin : bilan court (une ligne « Tests » qui additionne les 3 groupes, puis
//   Espacement, Lexique, Contraste ; total des défauts, durée totale). La ligne Tests échoue
//   si la somme des 3 groupes diffère du total de `KARA_LIST=1 npm test` (aucune vérification
//   oubliée, aucune en double). Pour un contrôle en échec, les dernières lignes de sa sortie
//   sont affichées.
// - Code de sortie 1 si un seul contrôle échoue.
//
// Les contrôles ne se gênent pas : chaque serveur local prend un port aléatoire, seul le
// groupe de tests qui en a besoin utilise l'émulateur Firebase (ports fixes 8080/9099), et
// les captures ne s'écrivent que sur demande (--shots / KARA_SHOTS). Par précaution chaque
// processus reçoit quand même son propre dossier de captures (AUDIT_SHOTS) ; KARA_SHOTS
// n'est pas activé dans la vérification complète (les tests restent à 124).
//
// Cette vérification est complète : les filtres ciblés (KARA_ONLY, KARA_LIST, KARA_SHARD,
// AUDIT_ONLY, LEX_ONLY, CONTRASTE_ONLY) sont ignorés. L'environnement du processus appelant
// est repris (JAVA_HOME, PATH, NODE_PATH…). Si NODE_PATH n'est pas défini, il est déduit de
// `npm root -g` pour trouver Playwright (installé globalement).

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
  { key: "tests-1", label: "Tests groupe 1/3", script: "tests/verifier.cjs", shard: "1/3" },
  { key: "tests-2", label: "Tests groupe 2/3", script: "tests/verifier.cjs", shard: "2/3" },
  { key: "tests-3", label: "Tests groupe 3/3", script: "tests/verifier.cjs", shard: "3/3" },
  { key: "espacement", label: "Espacement", script: "outils/audit-parallele.cjs" },
  { key: "lexique", label: "Lexique", script: "outils/audit-lexique.cjs" },
  { key: "contraste", label: "Contraste", script: "outils/audit-contraste.cjs" },
];

fs.mkdirSync(LOG_DIR, { recursive: true });

const FILTRES_A_RETIRER = ["KARA_ONLY", "KARA_LIST", "KARA_SHARD", "KARA_SHOTS", "AUDIT_ONLY", "AUDIT_SHOTS", "LEX_ONLY", "CONTRASTE_ONLY", "AUDIT_VERBOSE"];

function lancer(ctrl) {
  const logFile = path.join(LOG_DIR, `${ctrl.key}.log`);
  const out = fs.createWriteStream(logFile);
  const env = { ...process.env };
  for (const k of FILTRES_A_RETIRER) delete env[k];
  if (ctrl.shard) env.KARA_SHARD = ctrl.shard;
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

// Total de vérifications de `KARA_LIST=1 npm test` (sans aucun filtre) : la somme des 3 groupes
// doit lui être exactement égale (aucune vérification oubliée, aucune comptée deux fois).
function compterTotalTests() {
  const env = { ...process.env };
  for (const k of FILTRES_A_RETIRER) delete env[k];
  if (nodePath) env.NODE_PATH = nodePath;
  env.KARA_LIST = "1";
  const r = spawnSync(process.execPath, ["tests/verifier.cjs"], { cwd: ROOT, env, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const n = (r.stdout || "").split(/\r?\n/).filter((l) => /^\d+\. /.test(l)).length;
  if (r.status !== 0 || !n) return null;
  return n;
}

// Résumé d'un groupe de tests : { total (vérifications du groupe), reussis, enEchec, lisible }
function resumeGroupeTests(r) {
  const txt = fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile, "utf8") : "";
  let m;
  let total = null, reussis = null, enEchec = 0;
  if ((m = txt.match(/Groupe \d+\/\d+ : (\d+) vérifications sur \d+\./))) total = Number(m[1]);
  if ((m = txt.match(/Groupe \d+\/\d+ : (\d+) vérification\(s\) réussie\(s\)\./))) reussis = Number(m[1]);
  if ((m = txt.match(/(\d+) vérification\(s\) en échec sur (\d+)\./))) {
    enEchec = Number(m[1]);
    if (total === null) total = Number(m[2]);
  }
  if (reussis === null && total !== null) reussis = total - enEchec;
  return { total, reussis, enEchec, lisible: total !== null && reussis !== null };
}

// Bilan des 3 groupes de tests : somme, comparaison au total attendu, défauts.
function bilanDesTests(groupes, attendu) {
  let totalVus = 0, reussis = 0, enEchec = 0, lisible = true;
  for (const r of groupes) {
    const g = resumeGroupeTests(r);
    if (!g.lisible) { lisible = false; continue; }
    totalVus += g.total;
    reussis += g.reussis;
    enEchec += g.enEchec;
  }
  const ecart = attendu === null || !lisible || totalVus !== attendu;
  let defauts = enEchec + (ecart ? 1 : 0);
  if (groupes.some((r) => r.code !== 0) && defauts === 0) defauts = 1;
  const totalAffiche = attendu !== null ? attendu : totalVus;
  const ok = defauts === 0 && groupes.every((r) => r.code === 0);
  let rsum;
  if (ok) rsum = `${reussis}/${totalAffiche}`;
  else {
    rsum = `${reussis}/${totalAffiche}`;
    if (enEchec) rsum += ` (${enEchec} en échec)`;
    if (ecart) rsum += ` · groupes ${totalVus}/${totalAffiche}${attendu === null ? " (total illisible)" : ""}`;
  }
  return { resume: rsum, defauts, ok, ecart, totalVus, lisible };
}

// Contrôle d'espacement : lit la sortie d'audit-parallele.cjs (une ligne ✓/✗ par groupe)
// et additionne les écrans des 3 groupes : « X/Y écran(s) ».
function resumeEspacement(r) {
  const txt = fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile, "utf8") : "";
  let ok = 0, total = 0, trouve = false;
  for (const l of txt.split(/\r?\n/)) {
    const m = /^\s*[✓✗]\s+.*?:\s*(\d+)\/(\d+) écran\(s\)/.exec(l);
    if (m) {
      ok += Number(m[1]);
      total += Number(m[2]);
      trouve = true;
    }
  }
  if (!trouve) return null;
  const defauts = total - ok;
  return { resume: `${ok}/${total} écran(s)`, defauts: Math.max(defauts, r.code === 0 ? 0 : 1) };
}

// Résumé court tiré de la fin de la sortie d'un contrôle : { resume, defauts }
function resume(r) {
  if (r.key === "espacement") {
    const sp = resumeEspacement(r);
    if (sp) return sp;
  } else {
    const txt = fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile, "utf8") : "";
    const lignes = txt.split(/\r?\n/).filter((l) => l.trim());
    const motifs = {
      lexique: /(\d+)\/(\d+) écran\(s\) sans mot interdit\./,
      contraste: /(\d+)\/(\d+) écran\(s\) avec des contrastes AA suffisants\./,
    };
    const m = txt.match(motifs[r.key]);
    if (m) {
      const ok = Number(m[1]), total = Number(m[2]);
      return { resume: `${ok}/${total} écran(s)`, defauts: total - ok };
    }
    // Sortie inattendue (programme interrompu, erreur avant le résumé…) : un défaut au moins.
    return { resume: lignes.length ? lignes[lignes.length - 1].slice(0, 100) : "sortie vide", defauts: Math.max(1, r.code ? 1 : 0) };
  }
  const txt = fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile, "utf8") : "";
  const lignes = txt.split(/\r?\n/).filter((l) => l.trim());
  return { resume: lignes.length ? lignes[lignes.length - 1].slice(0, 100) : "sortie vide", defauts: Math.max(1, r.code ? 1 : 0) };
}

function duree(ms) {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

(async () => {
  const t0 = Date.now();
  const attenduTests = compterTotalTests();
  const resultats = await Promise.all(CHECKS.map(lancer));
  const totalMs = Date.now() - t0;
  const parCle = Object.fromEntries(resultats.map((r) => [r.key, r]));
  const groupes = resultats.filter((r) => r.key.startsWith("tests-"));
  const bTests = bilanDesTests(groupes, attenduTests);
  // Si le bilan échoue à cause du total (aucun groupe en échec), on montre les 3 journaux ;
  // sinon seulement les groupes en échec.
  let fichiersTests = groupes.filter((r) => r.code !== 0).map((r) => ({ label: r.label, logFile: r.logFile }));
  if (!fichiersTests.length && !bTests.ok) fichiersTests = groupes.map((r) => ({ label: r.label, logFile: r.logFile }));
  const lignes = [
    {
      ok: bTests.ok,
      label: "Tests (npm test)",
      resume: bTests.resume,
      defauts: bTests.defauts,
      ms: Math.max(...groupes.map((r) => r.ms)),
      files: fichiersTests,
    },
  ];
  for (const key of ["espacement", "lexique", "contraste"]) {
    const r = parCle[key];
    const res = resume(r);
    const ok = r.code === 0 && res.defauts === 0;
    lignes.push({ ok, label: r.label, resume: res.resume, defauts: res.defauts, ms: r.ms, files: [{ label: r.label, logFile: r.logFile }] });
  }
  let totalDefauts = 0;
  let echec = false;
  console.log("Vérification complète — bilan\n");
  for (const l of lignes) {
    totalDefauts += l.defauts;
    if (!l.ok) echec = true;
    console.log(`  ${l.ok ? "✓" : "✗"} ${l.label} : ${l.resume} — ${l.defauts} défaut(s) — ${duree(l.ms)}`);
  }
  console.log(`\nTotal des défauts : ${totalDefauts}`);
  console.log(`Durée totale : ${duree(totalMs)}`);
  console.log(`Journaux : ${LOG_DIR}`);
  if (attenduTests === null) {
    console.log("Total de `KARA_LIST=1 npm test` illisible : impossible de vérifier que les 3 groupes couvrent toutes les vérifications.");
  } else if (bTests.totalVus !== attenduTests) {
    console.log(`Groupes de tests : ${bTests.totalVus} vérification(s) comptée(s) sur ${attenduTests} attendue(s) par \`KARA_LIST=1 npm test\`.`);
  }
  for (const l of lignes) {
    if (l.ok) continue;
    for (const f of l.files) {
      console.log(`\n--- Dernières lignes de ${f.label} (${f.logFile}) ---`);
      const lignesLog = fs.existsSync(f.logFile) ? fs.readFileSync(f.logFile, "utf8").split(/\r?\n/).filter((x) => x.trim()) : [];
      if (!lignesLog.length) console.log("  (journal vide ou illisible)");
      for (const x of lignesLog.slice(-25)) console.log(x);
    }
  }
  process.exit(echec ? 1 : 0);
})();
