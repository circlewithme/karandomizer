// Recadre les avatars de site/avatars.js pour qu'ils occupent tous le cercle comme le vinyle.
// Lancer depuis le dossier du projet :  node outils/cadrer-avatars.cjs
// Mesure chaque dessin (sans les étincelles) dans un navigateur invisible, puis réécrit le tableau FIT.
const { chromium } = require("playwright");
const fs = require("fs");
const FILE = "site/avatars.js";
const RAYON = 43; // le dessin entier tient dans un cercle de ce rayon (le fond fait 50)
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent("<html><body></body></html>");
  await p.addScriptTag({ content: fs.readFileSync(FILE, "utf8") });
  const mesures = await p.evaluate(async () => {
    const A = window.KARA_AVATARS, out = {};
    for (const id of Object.keys(A.list)) {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 200 200" width="400" height="400">' + A._main(id) + "</svg>";
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = c.height = 400;
      const x = c.getContext("2d");
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, 400, 400).data;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      const pts = [];
      for (let j = 0; j < 400; j++) for (let i = 0; i < 400; i++) if (d[(j * 400 + i) * 4 + 3] > 40) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); pts.push(i, j); }
      const u = (v) => v / 2 - 50, cx = (u(x0) + u(x1 + 1)) / 2, cy = (u(y0) + u(y1 + 1)) / 2;
      let r = 0;
      for (let k = 0; k < pts.length; k += 2) r = Math.max(r, Math.hypot(u(pts[k] + 0.5) - cx, u(pts[k + 1] + 0.5) - cy));
      out[id] = { cx, cy, r };
    }
    return out;
  });
  await b.close();
  const lignes = Object.entries(mesures).map(([id, m]) => {
    const s = RAYON / m.r;
    return `    ${id}: [${+s.toFixed(3)}, ${+(50 - s * m.cx).toFixed(2)}, ${+(50 - s * m.cy).toFixed(2)}],`;
  });
  let src = fs.readFileSync(FILE, "utf8");
  src = src.replace(/  const FIT = \{[\s\S]*?\n  \};/, "  const FIT = {\n" + lignes.join("\n") + "\n  };");
  fs.writeFileSync(FILE, src);
  console.log("Cadrage mis à jour pour " + lignes.length + " avatars.");
})();
