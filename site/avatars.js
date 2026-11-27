/* Avatars de Kararoulette : petits personnages dessinés dans le style du logo.
   Chaque avatar = un nom + un dessin SVG (100 × 100, fond rond compris).
   Utilisé par app.js (window.KARA_AVATARS). Pour en ajouter un : nouvelle ligne, identifiant en minuscules. */
(() => {
  const INK = "#23081d";
  // visage commun : deux yeux avec reflet, un sourire, deux joues
  const face = (x, y, s = 1, mouth = "smile") => {
    const e = 7 * s, r = 4.2 * s, k = 0.9 * s;
    const m = mouth === "open"
      ? `<path d="M${x - 5 * s} ${y + 6 * s} q${5 * s} ${9 * s} ${10 * s} 0 z" fill="${INK}"/><path d="M${x - 2.6 * s} ${y + 9.6 * s} q${2.6 * s} ${2.4 * s} ${5.2 * s} 0" fill="#ff6b8b"/>`
      : `<path d="M${x - 5 * s} ${y + 6 * s} q${5 * s} ${5.5 * s} ${10 * s} 0" fill="none" stroke="${INK}" stroke-width="${2.6 * s}" stroke-linecap="round"/>`;
    return `<circle cx="${x - e}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + e}" cy="${y}" r="${r}" fill="${INK}"/>`
      + `<circle cx="${x - e + 1.4 * s}" cy="${y - 1.4 * s}" r="${1.4 * s}" fill="#fff"/><circle cx="${x + e + 1.4 * s}" cy="${y - 1.4 * s}" r="${1.4 * s}" fill="#fff"/>`
      + `<ellipse cx="${x - e - 4 * s}" cy="${y + 6 * s}" rx="${3.4 * s}" ry="${2.2 * s}" fill="#ff6b8b" opacity=".55"/><ellipse cx="${x + e + 4 * s}" cy="${y + 6 * s}" rx="${3.4 * s}" ry="${2.2 * s}" fill="#ff6b8b" opacity=".55"/>`
      + m + `<!--${k}-->`;
  };
  const shades = (x, y, s = 1) =>
    `<path d="M${x - 15 * s} ${y - 4 * s}h${30 * s}" stroke="${INK}" stroke-width="${2.6 * s}" stroke-linecap="round"/>`
    + `<rect x="${x - 15 * s}" y="${y - 4 * s}" width="${13 * s}" height="${9 * s}" rx="${4 * s}" fill="${INK}"/><rect x="${x + 2 * s}" y="${y - 4 * s}" width="${13 * s}" height="${9 * s}" rx="${4 * s}" fill="${INK}"/>`
    + `<path d="M${x - 12 * s} ${y - 1.5 * s}l${4 * s} 0M${x + 5 * s} ${y - 1.5 * s}l${4 * s} 0" stroke="#fff" stroke-width="${1.6 * s}" stroke-linecap="round" opacity=".8"/>`
    + `<path d="M${x - 5 * s} ${y + 10 * s} q${5 * s} ${5 * s} ${10 * s} 0" fill="none" stroke="${INK}" stroke-width="${2.6 * s}" stroke-linecap="round"/>`;
  const spark = (x, y, s = 1, c = "#fff6c9") => `<path d="M${x} ${y - 6 * s}l${1.8 * s} ${4.2 * s} ${4.2 * s} ${1.8 * s}-${4.2 * s} ${1.8 * s}-${1.8 * s} ${4.2 * s}-${1.8 * s}-${4.2 * s}-${4.2 * s}-${1.8 * s} ${4.2 * s}-${1.8 * s}z" fill="${c}"/>`;
  const bg = (c1, c2) => `<defs><radialGradient id="g" cx="50%" cy="38%" r="65%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/>`;
  const GOLD = "#ffd23f", GOLD2 = "#e99a10";

  const A = {
    micro: ["Micro-dé", bg("#ff3d86", "#a80d47")
      + `<path d="M43 66h14l-3 24a4 4 0 0 1-4 3.4h0a4 4 0 0 1-4-3.4z" fill="${GOLD2}"/><rect x="38" y="62" width="24" height="7" rx="3" fill="${INK}"/>`
      + `<rect x="24" y="18" width="52" height="46" rx="14" fill="${GOLD}"/><rect x="28" y="21" width="44" height="9" rx="4.5" fill="#fff" opacity=".35"/>`
      + face(50, 40) + spark(83, 20, 0.9) + spark(15, 34, 0.7)],
    disco: ["Boule disco", bg("#8b5cf6", "#3b1a7a")
      + `<path d="M50 0v14" stroke="#cfc6e6" stroke-width="2"/><circle cx="50" cy="52" r="34" fill="#d9d4ea"/>`
      + `<g stroke="#9d93bd" stroke-width="1.4" fill="none"><path d="M17 42h66M16 54h68M20 66h60M29 77h42M28 29h44"/><path d="M50 18v68M36 21q-8 31 0 62M64 21q8 31 0 62M24 31q-6 21 0 42M76 31q6 21 0 42"/></g>`
      + `<path d="M30 30l8 0 0 8-8 0zM58 62l8 0 0 8-8 0zM66 36l7 0 0 7-7 0z" fill="#fff" opacity=".9"/>`
      + shades(50, 50) + spark(84, 22, 0.9) + spark(16, 78, 0.7, GOLD)],
    vinyle: ["Vinyle", bg("#ffe27a", "#f2a516")
      + `<circle cx="50" cy="52" r="36" fill="${INK}"/><circle cx="50" cy="52" r="29" fill="none" stroke="#4a1d40" stroke-width="1.5"/><circle cx="50" cy="52" r="23" fill="none" stroke="#4a1d40" stroke-width="1.5"/>`
      + `<path d="M24 36a30 30 0 0 1 16-14" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".35" fill="none"/>`
      + `<circle cx="50" cy="52" r="17" fill="#ff3d86"/>` + face(50, 49, 0.62, "open")],
    etoile: ["Pop star", bg("#ff5ea8", "#b0124f")
      + `<path d="M50 12l10.6 22.4 24.4 3.2-17.9 16.9 4.5 24.2L50 66.9 28.4 78.7l4.5-24.2L15 37.6l24.4-3.2z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3" stroke-linejoin="round"/>`
      + face(50, 46, 0.85, "open") + spark(85, 80, 0.8) + spark(18, 16, 0.7)],
    cassette: ["Cassette", bg("#3ad6c5", "#0b7f86")
      + `<rect x="14" y="26" width="72" height="50" rx="8" fill="#ff8a3d"/><rect x="22" y="33" width="56" height="24" rx="5" fill="#fff3df"/>`
      + `<circle cx="37" cy="45" r="7.5" fill="${INK}"/><circle cx="63" cy="45" r="7.5" fill="${INK}"/><circle cx="39" cy="43" r="2.4" fill="#fff"/><circle cx="65" cy="43" r="2.4" fill="#fff"/>`
      + `<path d="M30 76l6-11h28l6 11" fill="#e2702a"/><path d="M44 66q6 5 12 0" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
      + `<ellipse cx="26" cy="64" rx="3.4" ry="2.2" fill="#ff6b8b" opacity=".6"/><ellipse cx="74" cy="64" rx="3.4" ry="2.2" fill="#ff6b8b" opacity=".6"/>`],
    note: ["Double croche", bg("#5bb8ff", "#1f5fb8")
      + `<path d="M36 70V26l38-8v44" stroke="${INK}" stroke-width="6" fill="none" stroke-linejoin="round"/><path d="M36 26l38-8v10l-38 8z" fill="${INK}"/>`
      + `<ellipse cx="28" cy="72" rx="14" ry="11" fill="${GOLD}" stroke="${INK}" stroke-width="3"/><ellipse cx="66" cy="64" rx="14" ry="11" fill="${GOLD}" stroke="${INK}" stroke-width="3"/>`
      + face(28, 70, 0.55) + face(66, 62, 0.55)],
    chat: ["Chat rock", bg("#ff9f43", "#c2410c")
      + `<path d="M22 40L26 14l18 16zM78 40L74 14 56 30z" fill="#4a3b52"/><path d="M27 33l2-12 9 8zM73 33l-2-12-9 8z" fill="#ff9fbe"/>`
      + `<ellipse cx="50" cy="56" rx="33" ry="29" fill="#4a3b52"/>` + shades(50, 50, 0.95)
      + `<path d="M47 60l3 3 3-3z" fill="#ff9fbe"/><path d="M14 58h14M14 64l14-2M86 58H72M86 64l-14-2" stroke="#d7cde0" stroke-width="1.6" stroke-linecap="round"/>`],
    guitare: ["Guitare", bg("#4ade80", "#15803d")
      + `<g transform="translate(9 10) scale(.82) rotate(32 50 50)"><rect x="45.5" y="2" width="9" height="46" rx="2" fill="#7c4a1e"/><path d="M45.5 12h9M45.5 20h9M45.5 28h9M45.5 36h9" stroke="#e8c690" stroke-width="1.2"/>`
      + `<rect x="42" y="-6" width="16" height="12" rx="3" fill="${INK}"/><circle cx="40" cy="-2" r="2" fill="${GOLD}"/><circle cx="60" cy="-2" r="2" fill="${GOLD}"/>`
      + `<path d="M50 44c-8-6-24-4-24 9 0 6 4 8 2 13-3 9 6 22 22 22s25-13 22-22c-2-5 2-7 2-13 0-13-16-15-24-9z" fill="#ff3d86" stroke="${INK}" stroke-width="2.6"/>`
      + `<rect x="41" y="78" width="18" height="4" rx="2" fill="${INK}"/></g>`
      + face(44, 65, 0.65) + spark(18, 22, 0.8, GOLD) + spark(84, 80, 0.6)],
    couronne: ["Roi du karaoké", bg("#7c3aed", "#3b0764")
      + `<path d="M18 70l-4-40 20 16 16-26 16 26 20-16-4 40z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3" stroke-linejoin="round"/>`
      + `<rect x="18" y="68" width="64" height="12" rx="4" fill="${GOLD2}"/><circle cx="34" cy="74" r="3" fill="#ff3d86"/><circle cx="50" cy="74" r="3" fill="#5bb8ff"/><circle cx="66" cy="74" r="3" fill="#4ade80"/>`
      + face(50, 54, 0.75) + spark(84, 18, 0.8) + spark(14, 16, 0.6)],
    glace: ["Glace", bg("#a7f3d0", "#2bb39a")
      + `<path d="M34 54l16 40 16-40z" fill="#f4b860" stroke="#c98a2e" stroke-width="2.4" stroke-linejoin="round"/><path d="M38 62l22 12M42 72l14 8M62 62l-22 12M58 72l-14 8" stroke="#c98a2e" stroke-width="1.6"/>`
      + `<circle cx="50" cy="38" r="22" fill="#ff9fbe"/><path d="M28 44q6 10 12 2 5 8 10 1 5 7 10 0 6 8 12-3" fill="#ff9fbe"/>`
      + `<circle cx="50" cy="14" r="5" fill="#e11d48"/><path d="M50 9q2-6 7-6" stroke="#15803d" stroke-width="2" fill="none"/>`
      + face(50, 36, 0.75) + `<path d="M36 26l3 1M58 22l2 3M64 32l3-1" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`],
    eclair: ["Éclair", bg("#3b4cca", "#141c5e")
      + `<path d="M58 8L22 56h22l-8 36 40-52H52z" fill="${GOLD}" stroke="${GOLD2}" stroke-width="3" stroke-linejoin="round"/>`
      + face(47, 50, 0.7, "open") + spark(80, 76, 0.8) + spark(18, 22, 0.6)],
    coeur: ["Cœur", bg("#ff8fb8", "#d4145a")
      + `<path d="M50 86C22 68 12 52 14 38c2-14 18-22 30-12l6 6 6-6c12-10 28-2 30 12 2 14-8 30-36 48z" fill="#ff3d6e" stroke="#b5123f" stroke-width="3" stroke-linejoin="round"/>`
      + `<path d="M24 36q2-8 10-9" stroke="#fff" stroke-width="3.4" stroke-linecap="round" fill="none" opacity=".6"/>`
      + face(50, 50, 0.85) + spark(86, 20, 0.7)],
  };
  // chaque dessin reçoit un identifiant de dégradé propre, pour pouvoir en afficher plusieurs sur la même page
  const out = {};
  for (const [id, [name, body]] of Object.entries(A))
    out[id] = { name, svg: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body.replaceAll('id="g"', `id="av-${id}"`).replaceAll("url(#g)", `url(#av-${id})`).replace(/<!--[^>]*-->/g, "")}</svg>` };
  window.KARA_AVATARS = out;
})();
