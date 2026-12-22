// Audit des contrastes (accessibilité AA, WCAG 2.1) de Kararoulette (#34).
//
// Lancer depuis le dossier du projet :   node outils/audit-contraste.cjs
//   options :  --json                 résultat en JSON seulement
// Variables :  CONTRASTE_ONLY=phone,pc1280,tv   filtre les formats (défaut : téléphone, PC 1280×800, télé)
//
// Parcourt les mêmes écrans que outils/audit-espacement.cjs (mêmes simulacres réseau) et calcule, pour chaque texte
// réellement affiché, le rapport de contraste entre sa couleur (avec transparence éventuelle) et le fond effectif
// (couleurs de fond cumulées jusqu'à la racine). Seuils AA : 4,5:1 pour le texte normal, 3:1 pour le grand texte
// (≥ 24 px, ou ≥ 18,66 px en gras). Les éléments désactivés sont ignorés (exemptés par WCAG).
// Le contrôle porte aussi sur les bordures des champs et boutons (composants d'interface : 3:1).
// Les textes posés sur une image ou un dégradé sans couleur de fond fiable sont comptés à part (non mesurables).
// Code de sortie 1 dès qu'un contraste échoue.

const { chromium } = require("playwright");
const { SCREENS, FORMATS, makePage, startAuditServer, server } = require("./audit-espacement.cjs");

const JSON_OUT = process.argv.includes("--json");
const ONLY = (process.env.CONTRASTE_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);
const FORMAT_KEYS = ["phone", "pc1280", "tv"];

function measureInPage() {
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (parseFloat(cs.opacity) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const cands = ["#ggain", "#gpodium", ".ask.gov", ".ask.gcard", "body > .ask:not(.gov):not(.gcard)", ".anno-stage", "#saisie:not([hidden])", "#player:not([hidden])", "#sheet:not([hidden])", "#tvcat:not([hidden])", "#tvprof:not([hidden])", "#tvset:not([hidden])"];
  let root = document.body, rootName = "page";
  for (const s of cands) {
    const el = document.querySelector(s);
    if (el && vis(el)) { root = s === "#sheet" ? (el.querySelector("#sheet-box") || el) : el; rootName = s; break; }
  }
  const parse = (c) => {
    const m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const desc = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean) : [];
    if (cls.length) s += "." + cls.slice(0, 2).join(".");
    return s;
  };
  // fond effectif : couleurs de fond des ancêtres, de la racine vers l'élément ; null si une image/gradient le masque
  const bgOf = (el) => {
    const chain = [];
    for (let p = el; p && p.nodeType === 1; p = p.parentElement) chain.push(p);
    chain.reverse();
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    let image = false;
    for (const p of chain) {
      const cs = getComputedStyle(p);
      if (cs.backgroundImage && cs.backgroundImage !== "none" && !/^linear-gradient\(.*\)$/.test("")) {
        // un dégradé ou une image sous le texte rend le fond non mesurable, sauf s'il est entièrement couvert
        image = true;
      }
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0.001) { bg = over(c, bg); if (c.a >= 0.999 && cs.backgroundImage === "none") image = false; }
    }
    return image ? null : bg;
  };
  const out = [];
  const seen = new Set();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
  for (let el = walker.currentNode; el; el = walker.nextNode()) {
    if (el.closest("script,style,symbol,svg") && el.tagName.toLowerCase() !== "svg") continue;
    if (!vis(el)) continue;
    if (el.closest(".sr,.bulb,.confetti,#splash,.wflab")) continue; // .wflab : texte posé sur un secteur coloré de la roue (SVG derrière, pas un fond CSS)
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").trim();
    if (!own) continue;
    if (el.closest("[disabled],[aria-disabled=true],.btn[disabled]")) continue;
    if (el.closest("[hidden]")) continue;
    const cs = getComputedStyle(el);
    if (!/^rgb/.test(cs.color)) continue;
    const bg = bgOf(el);
    if (!bg) { if (!seen.has("img")) { seen.add("img"); out.push({ kind: "unmeasured", text: norm(own).slice(0, 40), sel: desc(el), reason: "fond en dégradé ou image" }); } continue; }
    let fg = parse(cs.color);
    if (!fg) continue;
    fg = over(fg, bg);
    const r = ratio(fg, bg);
    const size = parseFloat(cs.fontSize) || 16;
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    if (r + 0.01 < need) out.push({ kind: "text", sel: desc(el), text: norm(own).slice(0, 50), ratio: Math.round(r * 100) / 100, need, color: cs.color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`, size, weight });
  }
  // bordures de champs / boutons secondaires (composants d'interface : 3:1 sur le fond voisin)
  const ui = [...root.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea,.btn,.iconbtn,.field,.search,.plsearch")].filter((el) => vis(el) && !el.closest(".sr") && !el.closest(".pl-cover"));
  for (const el of ui) {
    if (el.matches("#player .pl-cover")) continue;
    const cs = getComputedStyle(el);
    // bordure réellement dessinée seulement : un bouton sans bordure (border:0) ne doit pas être contrôlé
    // sur sa border-color héritée (currentColor = couleur du texte), ce n'est pas un composant d'interface à bordure
    if (parseFloat(cs.borderTopWidth) < 0.5 || cs.borderTopStyle === "none") continue;
    const bc = parse(cs.borderTopColor);
    if (!bc || bc.a < 0.05) continue;
    const bg = bgOf(el.parentElement || el);
    if (!bg) continue;
    // un bouton déjà rempli d'une couleur qui contraste avec le fond voisin (bouton principal, bouton Google…) se voit sans bordure : bordure non requise
    if (cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)") {
      const own = parse(cs.backgroundColor);
      if (own && ratio(over(own, bg), bg) >= 3) continue;
    }
    const fg = over(bc, bg);
    const r = ratio(fg, bg);
    if (r + 0.01 < 3) out.push({ kind: "ui", sel: desc(el), ratio: Math.round(r * 100) / 100, need: 3, color: cs.borderTopColor, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})` });
  }
  return { rootName, items: out };
}

(async () => {
  const base = await startAuditServer();
  const browser = await chromium.launch();
  const results = [];
  let total = 0, bad = 0;
  for (const fmt of FORMATS.filter((f) => FORMAT_KEYS.includes(f.key) && (!ONLY.length || ONLY.includes(f.key)))) {
    const { ctx, page, errs } = await makePage(browser, base, fmt);
    try {
      for (const sc of SCREENS.filter((s) => !s.skip || !s.skip(fmt))) {
        total++;
        const entry = { format: fmt.key, screen: sc.name, failures: [], unmeasured: 0 };
        try {
          await sc.fn(page, fmt);
          await page.waitForTimeout(60);
          const { rootName, items } = await page.evaluate(measureInPage);
          entry.root = rootName;
          for (const it of items) {
            if (it.kind === "unmeasured") { entry.unmeasured++; continue; }
            entry.failures.push(it);
          }
          for (const e of errs.splice(0)) entry.failures.push({ kind: "page", sel: "", text: e, need: 0, ratio: 0 });
        } catch (e) {
          entry.error = e.message.split("\n")[0];
        }
        if (entry.failures.length || entry.error) bad++;
        results.push(entry);
        if (!JSON_OUT) {
          const n = entry.failures.length;
          console.log(`${entry.error ? "✗" : n ? "✗" : "✓"} [${fmt.key}] ${sc.name}${entry.error ? " : ERREUR " + entry.error : n ? " : " + n + " contraste(s) insuffisant(s)" : ""}`);
          for (const f of entry.failures.slice(0, 10)) console.log(`    ${f.kind} ${f.sel} — « ${f.text || ""} » ${f.ratio}:1 < ${f.need}:1 (${f.color || ""} sur ${f.bg || ""})`);
        }
      }
    } finally {
      await ctx.close();
    }
  }
  await browser.close();
  server.close();
  if (JSON_OUT) process.stdout.write(JSON.stringify({ total, bad, results }, null, 2) + "\n");
  else console.log(`\n${total - bad}/${total} écran(s) avec des contrastes AA suffisants.`);
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); server.close(); process.exit(2); });
