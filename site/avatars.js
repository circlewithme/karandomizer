/* Avatars de Kararoulette : personnages dessinés dans le style du logo, sur un fond rond dont on choisit la couleur.
   window.KARA_AVATARS = {
     list:   { id: { name, color } }        → les personnages (color = couleur de fond proposée par défaut)
     colors: { cle: { name, c1, c2 } }      → les 8 couleurs de fond (dégradé c1 → c2)
     svg(id, couleur, n)                    → le dessin SVG (n rend les identifiants uniques sur la page)
   }
   Règle de dessin (demande de la propriétaire) : un grand visage bien lisible, au moins 40 % de la largeur. */
(() => {
  const INK = "#23081d", GOLD = "#ffd23f", GOLD2 = "#e99a10", PINK = "#ff6b8b";
  // visage commun : grands yeux avec reflet, joues, sourire (ou bouche ouverte qui chante)
  const face = (x, y, s = 1, mouth = "smile") => {
    const e = 10 * s, r = 5.6 * s;
    const m = mouth === "open"
      ? `<path d="M${x - 6.5 * s} ${y + 7 * s}q${6.5 * s} ${12 * s} ${13 * s} 0z" fill="${INK}"/><path d="M${x - 3.4 * s} ${y + 11.6 * s}q${3.4 * s} ${3 * s} ${6.8 * s} 0" fill="${PINK}"/>`
      : `<path d="M${x - 6.5 * s} ${y + 7.5 * s}q${6.5 * s} ${7 * s} ${13 * s} 0" fill="none" stroke="${INK}" stroke-width="${3.2 * s}" stroke-linecap="round"/>`;
    return `<circle cx="${x - e}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + e}" cy="${y}" r="${r}" fill="${INK}"/>`
      + `<circle cx="${x - e + 1.9 * s}" cy="${y - 1.9 * s}" r="${2 * s}" fill="#fff"/><circle cx="${x + e + 1.9 * s}" cy="${y - 1.9 * s}" r="${2 * s}" fill="#fff"/>`
      + `<ellipse cx="${x - e - 4.5 * s}" cy="${y + 8 * s}" rx="${4.2 * s}" ry="${2.8 * s}" fill="${PINK}" opacity=".6"/><ellipse cx="${x + e + 4.5 * s}" cy="${y + 8 * s}" rx="${4.2 * s}" ry="${2.8 * s}" fill="${PINK}" opacity=".6"/>`
      + m;
  };
  const shades = (x, y, s = 1) =>
    `<path d="M${x - 19 * s} ${y - 5 * s}h${38 * s}" stroke="${INK}" stroke-width="${3 * s}" stroke-linecap="round"/>`
    + `<rect x="${x - 19 * s}" y="${y - 5 * s}" width="${17 * s}" height="${12 * s}" rx="${5 * s}" fill="${INK}"/><rect x="${x + 2 * s}" y="${y - 5 * s}" width="${17 * s}" height="${12 * s}" rx="${5 * s}" fill="${INK}"/>`
    + `<path d="M${x - 15 * s} ${y - 1.5 * s}h${5 * s}M${x + 6 * s} ${y - 1.5 * s}h${5 * s}" stroke="#fff" stroke-width="${2 * s}" stroke-linecap="round" opacity=".8"/>`
    + `<path d="M${x - 7 * s} ${y + 13 * s}q${7 * s} ${7 * s} ${14 * s} 0" fill="none" stroke="${INK}" stroke-width="${3.2 * s}" stroke-linecap="round"/>`;
  const spark = (x, y, s = 1, c = "#fff6c9") => `<path d="M${x} ${y - 6 * s}l${1.8 * s} ${4.2 * s} ${4.2 * s} ${1.8 * s}-${4.2 * s} ${1.8 * s}-${1.8 * s} ${4.2 * s}-${1.8 * s}-${4.2 * s}-${4.2 * s}-${1.8 * s} ${4.2 * s}-${1.8 * s}z" fill="${c}"/>`;

  const COLORS = {
    magenta: { name: "Magenta", c1: "#ff3d86", c2: "#a80d47" },
    jaune: { name: "Jaune", c1: "#ffe27a", c2: "#f2a516" },
    orange: { name: "Orange", c1: "#ffa94d", c2: "#c2410c" },
    violet: { name: "Violet", c1: "#8b5cf6", c2: "#3b1a7a" },
    bleu: { name: "Bleu", c1: "#5bb8ff", c2: "#1f5fb8" },
    turquoise: { name: "Turquoise", c1: "#3ad6c5", c2: "#0b7f86" },
    vert: { name: "Vert", c1: "#4ade80", c2: "#15803d" },
    nuit: { name: "Nuit", c1: "#3b4cca", c2: "#141c5e" },
  };

  const D = {
    micro: ["Micro-dé", "magenta",
      `<path d="M42 70h16l-3 22a4 4 0 0 1-4 3.4h-2a4 4 0 0 1-4-3.4z" fill="${GOLD2}"/><rect x="36" y="65" width="28" height="8" rx="3.5" fill="${INK}"/>`
      + `<rect x="18" y="12" width="64" height="56" rx="17" fill="${GOLD}"/><rect x="23" y="16" width="54" height="10" rx="5" fill="#fff" opacity=".35"/>`
      + face(50, 40, 1.05, "open"), spark(82, 18, 0.65) + spark(18, 18, 0.5)],
    disco: ["Boule disco", "violet",
      `<circle cx="50" cy="52" r="38" fill="#e2ddf0"/>`
      + `<g stroke="#a59bc4" stroke-width="1.4" fill="none"><path d="M14 40h72M12 54h76M16 68h68M27 81h46M26 26h48"/><path d="M50 14v76M34 17q-9 35 0 70M66 17q9 35 0 70M21 28q-7 24 0 48M79 28q7 24 0 48"/></g>`
      + `<path d="M26 28h8v8h-8zM68 66h8v8h-8z" fill="#fff"/>` + shades(50, 50, 1.05), spark(82, 18, 0.65)],
    etoile: ["Pop star", "magenta",
      `<path d="M50 6l12.4 26.2 28.6 3.8-21 19.8 5.3 28.4L50 70.4 24.7 84.2 30 55.8 9 36l28.6-3.8z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3.4" stroke-linejoin="round"/>`
      + face(50, 46, 0.95, "open"), spark(82, 82, 0.65)],
    vinyle: ["Vinyle", "jaune",
      `<circle cx="50" cy="50" r="42" fill="${INK}"/><circle cx="50" cy="50" r="38" fill="none" stroke="#4a1d40" stroke-width="1.6"/>`
      + `<path d="M17 36a36 36 0 0 1 18-20" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".35" fill="none"/>`
      + `<circle cx="50" cy="50" r="30" fill="#ff3d86"/><circle cx="50" cy="50" r="2.4" fill="${INK}" opacity=".5"/>` + face(50, 45, 0.95)],
    cassette: ["Cassette", "turquoise",
      `<rect x="8" y="20" width="84" height="60" rx="10" fill="#ff8a3d"/><rect x="15" y="27" width="70" height="34" rx="8" fill="#fff3df"/>`
      + `<circle cx="34" cy="44" r="12" fill="#fff"/><circle cx="66" cy="44" r="12" fill="#fff"/><circle cx="35" cy="45" r="7.5" fill="${INK}"/><circle cx="67" cy="45" r="7.5" fill="${INK}"/>`
      + `<circle cx="37.5" cy="42" r="2.6" fill="#fff"/><circle cx="69.5" cy="42" r="2.6" fill="#fff"/>`
      + `<path d="M24 80l7-12h38l7 12z" fill="#e2702a"/><path d="M42 66q8 8 16 0" stroke="${INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`
      + `<ellipse cx="20" cy="66" rx="4.2" ry="2.8" fill="${PINK}" opacity=".7"/><ellipse cx="80" cy="66" rx="4.2" ry="2.8" fill="${PINK}" opacity=".7"/>`],
    note: ["Note", "bleu",
      `<path d="M66 64V10q14 4 18 18" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<ellipse cx="44" cy="64" rx="30" ry="24" transform="rotate(-18 44 64)" fill="${GOLD}" stroke="${INK}" stroke-width="3.4"/>`
      + face(42, 62, 0.95)],
    guitare: ["Guitare", "vert",
      `<g transform="rotate(22 50 62)"><rect x="45" y="0" width="10" height="36" rx="2" fill="#7c4a1e"/><path d="M45 8h10M45 15h10M45 22h10M45 29h10" stroke="#e8c690" stroke-width="1.3"/>`
      + `<rect x="41" y="-10" width="18" height="13" rx="3" fill="${INK}"/><circle cx="39" cy="-4" r="2.4" fill="${GOLD}"/><circle cx="61" cy="-4" r="2.4" fill="${GOLD}"/>`
      + `<path d="M50 32c-9 0-19 4-19 13 0 5 4 7 2 11-7 4-13 10-13 19 0 14 13 23 30 23s30-9 30-23c0-9-6-15-13-19-2-4 2-6 2-11 0-9-10-13-19-13z" fill="#ff3d86" stroke="${INK}" stroke-width="3"/>`
      + `<rect x="40" y="90" width="20" height="4" rx="2" fill="${INK}"/></g>`
      + face(46, 68, 0.95)],
    chat: ["Chat rock", "orange",
      `<path d="M16 42L20 10l22 18zM84 42L80 10 58 28z" fill="#4a3b52"/><path d="M22 34l2-14 11 9zM78 34l-2-14-11 9z" fill="#ff9fbe"/>`
      + `<ellipse cx="50" cy="57" rx="38" ry="33" fill="#4a3b52"/>` + shades(50, 52, 1.05)
      + `<path d="M46 62l4 4 4-4z" fill="#ff9fbe"/><path d="M8 60h16M8 67l16-2M92 60H76M92 67l-16-2" stroke="#d7cde0" stroke-width="1.8" stroke-linecap="round"/>`],
    couronne: ["Roi du karaoké", "violet",
      `<path d="M12 74L8 26l22 18 20-30 20 30 22-18-4 48z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3.4" stroke-linejoin="round"/>`
      + `<rect x="12" y="72" width="76" height="14" rx="5" fill="${GOLD2}"/><circle cx="30" cy="79" r="3.6" fill="#ff3d86"/><circle cx="50" cy="79" r="3.6" fill="#5bb8ff"/><circle cx="70" cy="79" r="3.6" fill="#4ade80"/>`
      + face(50, 52, 1)],
    coeur: ["Cœur", "magenta",
      `<path d="M50 90C18 70 6 52 8 36 10 18 30 10 44 22l6 6 6-6c14-12 34-4 36 14 2 16-10 34-42 54z" fill="#ff3d6e" stroke="#b5123f" stroke-width="3.4" stroke-linejoin="round"/>`
      + `<path d="M20 32q3-10 13-11" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/>`
      + face(50, 46, 1.05), spark(82, 18, 0.65)],
    eclair: ["Éclair", "nuit",
      `<path d="M62 4L16 56h28l-10 40 52-58H56z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3.4" stroke-linejoin="round"/>`
      + face(46, 46, 0.82, "open"), spark(82, 82, 0.65) + spark(18, 18, 0.5)],
    enceinte: ["Enceinte", "nuit",
      `<rect x="16" y="8" width="68" height="86" rx="12" fill="#2b2140" stroke="${INK}" stroke-width="3"/><rect x="20" y="12" width="60" height="6" rx="3" fill="#fff" opacity=".12"/>`
      + `<circle cx="35" cy="40" r="13" fill="#4a3b62"/><circle cx="65" cy="40" r="13" fill="#4a3b62"/><circle cx="35" cy="40" r="9" fill="${GOLD}"/><circle cx="65" cy="40" r="9" fill="${GOLD}"/>`
      + `<circle cx="36" cy="41" r="5" fill="${INK}"/><circle cx="66" cy="41" r="5" fill="${INK}"/><circle cx="38" cy="38.5" r="1.9" fill="#fff"/><circle cx="68" cy="38.5" r="1.9" fill="#fff"/>`
      + `<path d="M34 64q16 18 32 0z" fill="${INK}"/><path d="M42 70q8 6 16 0" fill="${PINK}"/>`
      + `<ellipse cx="23" cy="60" rx="4" ry="2.6" fill="${PINK}" opacity=".7"/><ellipse cx="77" cy="60" rx="4" ry="2.6" fill="${PINK}" opacity=".7"/>`, `<path d="M7 36q-4 14 0 28M93 36q4 14 0 28" stroke="#fff6c9" stroke-width="2.6" fill="none" stroke-linecap="round"/>`],
    casque: ["Casque audio", "turquoise",
      `<circle cx="50" cy="56" r="31" fill="${GOLD}"/>`
      + `<path d="M16 56a34 34 0 0 1 68 0" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/>`
      + `<rect x="8" y="44" width="16" height="28" rx="7" fill="#ff3d86" stroke="${INK}" stroke-width="3"/><rect x="76" y="44" width="16" height="28" rx="7" fill="#ff3d86" stroke="${INK}" stroke-width="3"/>`
      + face(50, 54, 0.95, "open")],
    maracas: ["Maracas", "orange",
      `<g transform="rotate(30 70 50)"><rect x="66" y="56" width="8" height="34" rx="4" fill="#7c4a1e"/><ellipse cx="70" cy="40" rx="15" ry="19" fill="#4ade80" stroke="${INK}" stroke-width="2.6"/></g>`
      + `<g transform="rotate(-24 40 54)"><rect x="35" y="62" width="10" height="34" rx="5" fill="#7c4a1e"/><ellipse cx="40" cy="40" rx="25" ry="28" fill="#ff3d86" stroke="${INK}" stroke-width="3"/>`
      + `<circle cx="26" cy="24" r="2.6" fill="${GOLD}"/><circle cx="54" cy="24" r="2.6" fill="${GOLD}"/><circle cx="40" cy="16" r="2.6" fill="${GOLD}"/></g>` + face(40, 46, 0.85), `<path d="M88 14l-5 6M92 26l-7 2M80 8l-1 7" stroke="#fff6c9" stroke-width="2.6" stroke-linecap="round"/>`],
    projecteur: ["Projecteur", "violet",
      `<path d="M38 84h24l6 12H32z" fill="${INK}"/>`
      + `<circle cx="50" cy="46" r="38" fill="#3b2a52" stroke="${INK}" stroke-width="3"/><circle cx="50" cy="46" r="30" fill="${GOLD}"/>`
      + `<circle cx="50" cy="46" r="30" fill="none" stroke="#fff6c9" stroke-width="3" opacity=".7"/>` + face(50, 43, 0.95), `<circle cx="14" cy="22" r="3" fill="#ff3d86"/><circle cx="86" cy="22" r="3" fill="#5bb8ff"/>`],
  };

  // FIT[id] = [échelle, décalage x, décalage y] : mesuré automatiquement pour que chaque personnage
  // occupe le cercle comme le vinyle (même taille apparente, bien centré). Recalculer si un dessin change.
  const FIT = {
    micro: [0.934, 3.3, -0.2],
    disco: [1.115, -5.73, -7.96],
    etoile: [0.887, 5.65, 10.08],
    vinyle: [1.018, -0.92, -0.92],
    cassette: [0.9, 5, 5],
    note: [0.934, 3.29, 4.69],
    guitare: [0.738, 12.54, 15.86],
    chat: [0.866, 6.7, 6.7],
    couronne: [0.844, 7.8, 8.64],
    coeur: [0.877, 6.13, 3.28],
    eclair: [0.847, 6.81, 7.65],
    enceinte: [0.834, 8.3, 7.46],
    casque: [0.942, 2.9, 0.31],
    maracas: [0.892, 5.6, 3.14],
    projecteur: [0.898, 5.12, 4],
  };
  const list = {};
  for (const [id, [name, color]] of Object.entries(D)) list[id] = { name, color };
  function svg(id, color, n) {
    const d = D[id];
    if (!d) return "";
    const c = COLORS[color] || COLORS[d[1]];
    const g = `av-${id}-${n || 0}`;
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><radialGradient id="${g}" cx="50%" cy="38%" r="65%"><stop offset="0" stop-color="${c.c1}"/><stop offset="1" stop-color="${c.c2}"/></radialGradient>`
      + `<clipPath id="${g}c"><circle cx="50" cy="50" r="50"/></clipPath></defs><circle cx="50" cy="50" r="50" fill="url(#${g})"/><g clip-path="url(#${g}c)">${FIT[id] ? `<g transform="translate(${FIT[id][1]} ${FIT[id][2]}) scale(${FIT[id][0]})">${d[2]}</g>` : d[2]}${d[3] || ""}</g></svg>`;
  }
  window.KARA_AVATARS = { list, colors: COLORS, svg, _main: (id) => (D[id] ? D[id][2] : ""), _fit: FIT };
})();
