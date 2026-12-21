// Test sur l'aperçu réel d'une pull request (#67) : lecteur vidéo en mode télé.
//
// Lancer depuis le dossier du projet :
//   npm run apercu -- 64
//   APERCU_PR=64 npm run apercu
//
// Variables d'environnement :
//   APERCU_PR=<numéro>              numéro de la PR (si absent de la ligne de commande)
//   APERCU_SIZES="1812x895,960x540" tailles essayées (par défaut 1812x895, 1455x875, 960x540)
//
// Il ouvre l'aperçu Netlify de la PR en mode télé (`?tv=1`), sème une chanson avec un vrai
// lien YouTube dans le stockage local du navigateur, lance un tirage puis la vidéo, et
// vérifie à chaque taille :
//   - aucune erreur de page (ni violation de la CSP ; l'iframe du tiroir que Netlify ajoute
//     lui-même sur les aperçus, `app.netlify.com`, bloquée par notre CSP comme prévu dans
//     CLAUDE.md, n'est pas comptée) ;
//   - le lecteur est ouvert avec la vraie vidéo (iframe YouTube, barre prête) ;
//   - le cadre du lecteur tient entier dans la fenêtre ;
//   - le tiroir Netlify (`div[data-netlify-deploy-id]`) est masqué (aucun élément parasite) ;
//   - le temps écoulé et la durée s'affichent (et la vidéo avance vraiment) ;
//   - la barre de contrôles devient visible à chaque touche (flèches, Entrée) et à chaque
//     mouvement de souris ou clic dans le lecteur, en repartant à chaque fois de l'état FERMÉ
//     (la barre est refermée entre deux essais en cliquant sur son fond, comme le ferait
//     quelqu'un avec la souris ; après ce clic, on attend plus de 600 ms avant de bouger la
//     souris, car l'appli ignore les mouvements trop proches ou trop rapides).
//
// Les captures d'écran sont écrites dans le dossier temporaire du système
// (os.tmpdir()/opencode/apercu/), jamais dans le dépôt.
// Bilan ✓/✗ en français ; code de sortie 1 si une seule vérification échoue.
// Aucune dépendance nouvelle : Playwright est le paquet installé globalement.

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function chargerPlaywright() {
  try {
    return require("playwright");
  } catch (e) {
    try {
      const r = spawnSync("npm root -g", { encoding: "utf8", shell: true });
      const p = (r.stdout || "").trim().split(/\r?\n/).pop();
      if (p && fs.existsSync(path.join(p, "playwright"))) return require(path.join(p, "playwright"));
    } catch {}
    throw e;
  }
}

const prBrut = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : process.env.APERCU_PR;
const PR = String(prBrut || "").replace(/[^\d]/g, "");
if (!PR) {
  console.error("Indique le numéro de la PR : npm run apercu -- 64  (ou APERCU_PR=64 npm run apercu)");
  process.exit(1);
}
const URL = `https://deploy-preview-${PR}--karandomizer.netlify.app/?tv=1`;

const SIZES = (() => {
  const env = (process.env.APERCU_SIZES || "").trim();
  const brut = env || "1812x895,1455x875,960x540";
  const l = [];
  for (const m of brut.split(",")) {
    const r = /^\s*(\d+)x(\d+)\s*$/i.exec(m);
    if (r) l.push([+r[1], +r[2]]);
  }
  return l.length ? l : [[1812, 895], [1455, 875], [960, 540]];
})();

const SHOT_DIR = path.join(os.tmpdir(), "opencode", "apercu");
fs.mkdirSync(SHOT_DIR, { recursive: true });

// "m:ss" ou "h:mm:ss" -> secondes (NaN si vide ou invalide)
function enSecondes(txt) {
  const t = String(txt || "").trim();
  if (!/^\d+(:\d{2})+$/.test(t)) return NaN;
  return t.split(":").reduce((a, b) => a * 60 + +b, 0);
}

(async () => {
  const { chromium } = chargerPlaywright();
  console.log(`Aperçu réel de la PR #${PR} : ${URL}`);
  console.log(`Tailles : ${SIZES.map(([w, h]) => w + "×" + h).join(", ")}`);
  console.log(`Captures : ${SHOT_DIR}`);
  console.log("");

  const br = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  let totalEchecs = 0;

  for (const [W, H] of SIZES) {
    console.log(`— Mode télé ${W}×${H} —`);
    const ctx = await br.newContext({ viewport: { width: W, height: H } });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push("erreur de page : " + String(e.message || e).slice(0, 160)));
    page.on("console", (m) => {
      if (m.type() !== "error" || !/Content Security Policy/i.test(m.text())) return;
      // Le tiroir que Netlify ajoute lui-même sur les aperçus (iframe app.netlify.com) est bloqué
      // par notre CSP : c'est prévu (CLAUDE.md), l'appli le masque en CSS. On ne le compte pas
      // comme une erreur de l'appli.
      if (/Framing 'https:\/\/app\.netlify\.com\//.test(m.text())) return;
      errs.push("CSP : " + m.text().slice(0, 160));
    });

    let echecs = 0;
    const check = (label, ok, detail) => {
      if (!ok) echecs++;
      console.log(`  ${ok ? "✓" : "✗"} ${label}${!ok && detail ? " — " + detail : ""}`);
    };

    const lire = () =>
      page.evaluate(() => {
        const P = document.querySelector("#player");
        const fr = document.querySelector("#pl-frame");
        const bar = document.querySelector("#pl-bar");
        const box = (e) => {
          if (!e) return null;
          const b = e.getBoundingClientRect();
          return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height };
        };
        const cs = bar ? getComputedStyle(bar) : null;
        const drawer = document.querySelector("div[data-netlify-deploy-id]");
        const tc = document.querySelector("#pl-bar .pvt-c");
        const td = document.querySelector("#pl-bar .pvt-d");
        return {
          lay: P ? P.dataset.lay : null,
          menu: !!(P && P.classList.contains("menu")),
          hidden: !P || P.hidden,
          frame: box(fr),
          barHidden: !bar || bar.hidden,
          barVis: cs ? cs.visibility + "/" + cs.opacity : null,
          drawerDisplay: drawer ? getComputedStyle(drawer).display : "absent",
          tc: tc ? tc.textContent.trim() : "",
          td: td ? td.textContent.trim() : "",
          iframe: !!document.querySelector("#player iframe"),
          win: [innerWidth, innerHeight],
        };
      });

    const barreVisible = async () => {
      const s = await lire();
      if (!s.menu || s.barHidden || !s.barVis) return false;
      const [vis, op] = s.barVis.split("/");
      return vis !== "hidden" && vis !== "collapse" && parseFloat(op) > 0.3;
    };

    // Referme la barre en cliquant sur son fond (le titre), comme prévu par l'appli
    const fermerBarre = async () => {
      if (!(await lire()).menu) return true;
      await page.click("#pl-bar #pl-bt", { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(200);
      return !(await lire()).menu;
    };

    try {
      await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 45000 });
      // Sème une chanson avec un vrai lien YouTube (vidéo connue, intégrable)
      await page.evaluate(() => {
        const id = "s1abc";
        const songs = {};
        songs[id] = {
          title: "Girls Just Want to Have Fun",
          artist: "Cyndi Lauper",
          year: 1983,
          style: "Pop",
          diff: 2,
          lang: "en",
          mood: "festif",
          link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          fav: false,
          sung: 0,
          added: "2026-12-21",
        };
        localStorage.setItem("karaoke-songs", JSON.stringify(songs));
        localStorage.setItem("karaoke-dev", "0");
      });
      await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForTimeout(5200); // l'écran de démarrage de la télé (~3 s)

      // Tirage, puis on passe l'animation, puis « Lancer la vidéo »
      await page.click("#spot", { timeout: 10000 });
      await page.waitForTimeout(1500);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(2500);
      await page.click("[data-ytdraw]", { timeout: 10000 });
      await page.waitForTimeout(4000);
      await page.screenshot({ path: path.join(SHOT_DIR, `${W}x${H}-1-rideau.png`) });

      // Attend que le lecteur soit prêt (iframe + barre), puis lance la vidéo (OK / Entrée)
      const t0 = Date.now();
      while (Date.now() - t0 < 15000) {
        const s = await lire();
        if (s.iframe && !s.barHidden) break;
        await page.waitForTimeout(250);
      }
      await page.keyboard.press("Enter");
      // Attend que le temps écoulé avance vraiment (vraie vidéo YouTube)
      const t1 = Date.now();
      let st = await lire();
      while (Date.now() - t1 < 15000) {
        st = await lire();
        if (enSecondes(st.tc) > 0) break;
        await page.waitForTimeout(500);
      }
      await page.screenshot({ path: path.join(SHOT_DIR, `${W}x${H}-2-lecture.png`) });

      check("aucune erreur de page", errs.length === 0, errs.join(" ; "));
      check(
        "le lecteur est ouvert avec la vraie vidéo (iframe YouTube, barre prête)",
        !st.hidden && st.iframe && !st.barHidden && st.lay === "tv",
        JSON.stringify({ hidden: st.hidden, iframe: st.iframe, barHidden: st.barHidden, lay: st.lay })
      );
      const f = st.frame;
      const cadreOk =
        !!f && f.w > 0 && f.h > 0 && f.l >= -0.5 && f.t >= -0.5 && f.r <= st.win[0] + 0.5 && f.b <= st.win[1] + 0.5;
      check(
        "le cadre du lecteur tient entier dans la fenêtre",
        cadreOk,
        f ? `cadre ${Math.round(f.l)},${Math.round(f.t)}→${Math.round(f.r)},${Math.round(f.b)} dans ${st.win[0]}×${st.win[1]}` : "cadre absent"
      );
      check(
        "le tiroir Netlify est masqué (aucun élément parasite)",
        st.drawerDisplay === "none" || st.drawerDisplay === "absent",
        "display=" + st.drawerDisplay
      );
      const tc = enSecondes(st.tc), td = enSecondes(st.td);
      check(
        "le temps écoulé et la durée s'affichent",
        tc > 0 && td > 0,
        `temps « ${st.tc || "vide"} », durée « ${st.td || "vide"} »`
      );

      // La barre devient visible à chaque touche / mouvement de souris / clic, depuis l'état FERMÉ
      const essais = [];
      const essai = async (nom, action) => {
        const ferme = await fermerBarre();
        if (!ferme) {
          essais.push({ nom, ok: false, detail: "la barre ne s'est pas refermée avant l'essai" });
          return;
        }
        await action();
        await page.waitForTimeout(350);
        const ok = await barreVisible();
        essais.push({ nom, ok, detail: ok ? "" : "barre restée cachée" });
      };
      for (const k of ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Enter"]) {
        await essai(k, () => page.keyboard.press(k));
      }
      await essai("mouvement de souris", async () => {
        await page.waitForTimeout(750); // après un clic de fermeture, l'appli ignore les mouvements pendant ~600 ms
        const fr = (await lire()).frame;
        const x = Math.round(fr.l + fr.w * 0.5), y = Math.round(fr.t + fr.h * 0.5);
        await page.mouse.move(x, y);
        await page.mouse.move(x + 40, y + 20, { steps: 5 });
      });
      await essai("clic dans le lecteur", async () => {
        const fr = (await lire()).frame;
        await page.mouse.click(Math.round(fr.l + fr.w * 0.5), Math.round(fr.t + fr.h * 0.5));
      });
      const rates = essais.filter((e) => !e.ok);
      check(
        "la barre de contrôles s'affiche à chaque touche / mouvement de souris depuis l'état fermé",
        rates.length === 0,
        rates.map((e) => e.nom + " (" + e.detail + ")").join(", ")
      );

      // Capture avec la barre rouverte (flèche bas)
      if (!(await barreVisible())) {
        await page.keyboard.press("ArrowDown");
        await page.waitForTimeout(400);
      }
      await page.screenshot({ path: path.join(SHOT_DIR, `${W}x${H}-3-barre.png`) });
    } catch (e) {
      check("scénario complet (ouverture, tirage, vidéo)", false, String((e && e.message) || e).split("\n")[0]);
    }

    console.log(echecs === 0 ? "  → Format conforme." : `  → ${echecs} défaut(s) sur ce format.`);
    console.log("");
    totalEchecs += echecs;
    await ctx.close();
  }

  await br.close();
  console.log(totalEchecs === 0 ? "Bilan : tout est vert ✓ (aucun défaut)." : `Bilan : ${totalEchecs} défaut(s) ✗.`);
  process.exit(totalEchecs === 0 ? 0 : 1);
})().catch((e) => {
  console.error("Impossible de lancer le test :", (e && e.message) || e);
  process.exit(1);
});
