// Audit du lexique et du tutoiement de Kararoulette (#34).
//
// Lancer depuis le dossier du projet :   node outils/audit-lexique.cjs
//   options :  --json      résultat en JSON seulement
// Variables :  LEX_ONLY=phone,pc1280,tv   filtre les formats (par défaut : téléphone, PC 1280×800, télé)
//
// Il parcourt les mêmes écrans que outils/audit-espacement.cjs (mêmes simulacres réseau, aucun accès Internet)
// et lit tout le texte visible (texte affiché + attributs lus par les lecteurs d'écran : placeholder, aria-label,
// title, alt, options) pour signaler :
//   - les mots interdits du tableau « Lexique du projet » de ui-ux-kararoulette/DESIGN.md ;
//   - le vouvoiement (« vous », « votre », « vos », « voulez-vous ») : le ton du projet est le tutoiement (DESIGN.md, Ton).
// Chaque règle qui accepte un emploi légitime le fait explicitement (fonction allow, commentée).
// Code de sortie 1 dès qu'un mot interdit est trouvé.

const { chromium } = require("playwright");
const { SCREENS, FORMATS, makePage, startAuditServer, server } = require("./audit-espacement.cjs");

const JSON_OUT = process.argv.includes("--json");
const LEX_ONLY = (process.env.LEX_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);
const FORMAT_KEYS = ["phone", "pc1280", "tv"]; // même texte partout : les grandes largeurs PC ne changent rien au lexique

// Règles : mot interdit -> expression cherchée dans un texte visible.
// allow(ctx) reçoit { text, where } (where = élément + ancêtres proches) et renvoie true pour un emploi légitime.
const RULES = [
  { name: "Roulette", re: /\broulette\b/i },
  { name: "Surprise", re: /\bsurprises?\b/i },
  { name: "Je choisis", re: /\bje choisis\b/i },
  { name: "Catalogue", re: /\bcatalogues?\b/i },
  { name: "Mon compte", re: /\bmon compte\b/i },
  { name: "⚙ (ampoule/picto Réglages)", re: /⚙/ },
  { name: "Lancer la roue (bouton du tirage)", re: /lancer la roue/i, allow: (s) => /fwbtn|fortune|Roue de la fortune/i.test(s.where) }, // « Roue de la fortune » : rebondissement (nom conservé)
  { name: "À qui le tour ?", re: /à qui le tour/i },
  { name: "Options (bouton seul)", re: /^options$/i },
  { name: "Plus de filtres", re: /plus de filtres/i },
  { name: "J'ai chanté", re: /j'ai chanté/i },
  { name: "Chanté !", re: /chanté\s*!/i },
  { name: "Une autre (bouton)", re: /^une autre(\s+chanson)?$/i },
  { name: "Changer de vidéo", re: /changer de vidéo/i },
  { name: "Chanter sur YouTube", re: /chanter sur youtube/i },
  { name: "Lancer la vidéo karaoké", re: /lancer la vidéo karaoké/i },
  { name: "joueurs", re: /\bjoueurs?\b/i },
  { name: "score", re: /\bscores?\b/i },
  { name: "gage", re: /\bgages?\b/i },
  { name: "épreuve", re: /\bépreuves?\b/i },
  { name: "événement", re: /\bévénements?\b/i },
  { name: "twist", re: /\btwists?\b/i },
  { name: "Idées de chansons / Suggestions / Tubes / Vos artistes", re: /^(idées de chansons|suggestions?|tubes|vos artistes)$/i },
  { name: "Import (au lieu d'Importer)", re: /^import$/i },
  { name: "export / backup", re: /\b(export|backup)\b/i },
  { name: "Mode expert", re: /mode expert/i },
  // « non trouvée » / « indisponible » interdits pour l'état « Exclure du tirage / Hors tirage » ; admis pour l'extrait audio ou les idées indisponibles
  { name: "non trouvée / indisponible (état Exclure du tirage / Hors tirage)", re: /\b(non trouvée|indisponible)\b/i, allow: (s) => /extrait|idées|connexion|itunes|reclass|ambiance/i.test(s.text + " " + s.where) && s.text.length > 24 },
  // tutoiement (DESIGN.md, Ton) : pas de vouvoiement
  // Exception explicite : le libellé « Idées pour vous » est le nom retenu par le tableau « Lexique du projet » (DESIGN.md).
  { name: "vouvoiement (vous / votre / vos)", re: /\b(vous|votre|vos)\b|\bvoulez-vous\b/i, allow: (s) => /idées pour vous/i.test(s.text) && s.text.replace(/idées pour vous/gi, "").trim() === "" },
];

function extractInPage() {
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (parseFloat(cs.opacity) < 0.05) return false;
    return el.getBoundingClientRect().width > 0.5 && el.getBoundingClientRect().height > 0.5;
  };
  const cands = ["#ggain", "#gpodium", ".ask.gov", ".ask.gcard", "body > .ask:not(.gov):not(.gcard)", ".anno-stage", "#saisie:not([hidden])", "#player:not([hidden])", "#sheet:not([hidden])", "#tvcat:not([hidden])", "#tvprof:not([hidden])", "#tvset:not([hidden])"];
  let root = document.body, rootName = "page";
  for (const s of cands) {
    const el = document.querySelector(s);
    if (el && vis(el)) { root = s === "#sheet" ? (el.querySelector("#sheet-box") || el) : el; rootName = s; break; }
  }
  const desc = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean) : [];
    if (cls.length) s += "." + cls.slice(0, 2).join(".");
    return s;
  };
  const whereOf = (el) => {
    const a = [];
    for (let p = el; p && p !== document.body && a.length < 4; p = p.parentElement) a.push(desc(p));
    return a.join(" < ");
  };
  const out = [];
  const add = (el, text, attr) => {
    const t = norm(text);
    if (!t) return;
    out.push({ text: t, sel: desc(el), attr: attr || "texte", where: whereOf(el) });
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
  for (let el = walker.currentNode; el; el = walker.nextNode()) {
    if (el.closest("script,style,symbol,svg") && el.tagName.toLowerCase() !== "svg") continue;
    if (!vis(el)) continue;
    if (el.closest(".sr")) continue; // texte réservé aux lecteurs d'écran : déjà couvert par les attributs, pas affiché
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ");
    if (own.trim()) add(el, own, "texte");
    for (const a of ["placeholder", "aria-label", "title", "alt"]) {
      const v = el.getAttribute(a);
      if (v) add(el, v, a);
    }
    if (el.tagName === "OPTION") add(el, el.textContent, "option");
  }
  // textes des listes déroulantes (souvent dans innerText du select, sinon options)
  root.querySelectorAll("select").forEach((sel) => {
    if (!vis(sel)) return;
    [...sel.options].forEach((o) => add(sel, o.textContent, "option"));
  });
  return { rootName, items: out };
}

(async () => {
  const base = await startAuditServer();
  const browser = await chromium.launch();
  const results = [];
  let total = 0, bad = 0;
  for (const fmt of FORMATS.filter((f) => FORMAT_KEYS.includes(f.key) && (!LEX_ONLY.length || LEX_ONLY.includes(f.key)))) {
    const { ctx, page, errs } = await makePage(browser, base, fmt);
    try {
      for (const sc of SCREENS.filter((s) => !s.skip || !s.skip(fmt))) {
        total++;
        const entry = { format: fmt.key, screen: sc.name, violations: [] };
        try {
          await sc.fn(page, fmt);
          await page.waitForTimeout(60);
          const { rootName, items } = await page.evaluate(extractInPage);
          for (const item of items) {
            for (const rule of RULES) {
              rule.re.lastIndex = 0;
              if (!rule.re.test(item.text)) continue;
              if (rule.allow && rule.allow(item)) continue;
              const key = rule.name + "|" + item.text;
              if (entry.violations.some((v) => v.key === key)) continue;
              entry.violations.push({ key, rule: rule.name, text: item.text.slice(0, 120), sel: item.sel, attr: item.attr, root: rootName });
            }
          }
          for (const e of errs.splice(0)) entry.violations.push({ key: "page|" + e, rule: "erreur de page", text: e, sel: "", attr: "" });
        } catch (e) {
          entry.error = e.message.split("\n")[0];
        }
        if (entry.violations.length || entry.error) bad++;
        results.push(entry);
        if (!JSON_OUT) {
          const n = entry.violations.length;
          console.log(`${entry.error ? "✗" : n ? "✗" : "✓"} [${fmt.key}] ${sc.name}${entry.error ? " : ERREUR " + entry.error : n ? " : " + n + " mot(s) interdit(s)" : ""}`);
          for (const v of entry.violations.slice(0, 12)) console.log(`    « ${v.text} » — ${v.rule} (${v.sel})`);
        }
      }
    } finally {
      await ctx.close();
    }
  }
  await browser.close();
  server.close();
  if (JSON_OUT) process.stdout.write(JSON.stringify({ total, bad, results }, null, 2) + "\n");
  else console.log(`\n${total - bad}/${total} écran(s) sans mot interdit.`);
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); server.close(); process.exit(2); });
