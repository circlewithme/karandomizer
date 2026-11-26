// Ambiance proposée pour des chansons, d'après les étiquettes Last.fm (« party », « sad », « chill »…).
// Clé Last.fm : variable d'environnement LASTFM_KEY. Protégé par le même code secret que le catalogue (CATALOGUE_CODE).
//
// POST /api/ambiance, en-tête x-code, corps {"songs":[{"title":"…","artist":"…"}, …]} (10 au plus).
// Réponse : {"moods":["festif"|"energie"|"doux"|"triste"|"", …]} dans le même ordre ("" = pas assez d'indices).

import { createHash, timingSafeEqual } from "node:crypto";

const API = "https://ws.audioscrobbler.com/2.0/";
const MAX = 10;

// [étiquette (expression), ambiance, poids]
const RULES = [
  [/^(party|dance|fun|happy|upbeat|feel ?good|feelgood|summer|disco|sing ?along|singalong|catchy|celebration|joyful|groovy|funky|fete|fête|danse)$/, "festif", 1],
  [/party|dance|happy|feel ?good|disco|funk/, "festif", 0.5],
  [/^(energetic|energy|powerful|epic|anthem|rock anthem|aggressive|intense|workout|driving|adrenaline|power|hard rock|heavy|heavy metal)$/, "energie", 1],
  [/energ|power|epic|anthem|metal|punk/, "energie", 0.5],
  [/^(rock|classic rock|80s rock)$/, "energie", 0.3],
  [/^(chill|chillout|mellow|love|romantic|soft|relaxing|relax|calm|beautiful|sweet|tender|gentle|smooth|love song|love songs|lovely|peaceful|easy listening|crooner|amour|doux)$/, "doux", 1],
  [/chill|mellow|romantic|love|soft|relax|smooth|crooner/, "doux", 0.5],
  [/^(ballad|ballads|slow)$/, "doux", 0.5],
  [/^(sad|melancholy|melancholic|melancholia|heartbreak|heartbroken|depressing|depressive|emotional|sorrow|lonely|loneliness|tearjerker|bittersweet|breakup|break up|grief|loss|tristesse|triste|melancolie|mélancolie)$/, "triste", 1],
  [/sad|melanchol|heartbr|depress|tear|lonel|sorrow|grief/, "triste", 0.5],
];

export function pickMood(tags) {
  const score = { festif: 0, energie: 0, doux: 0, triste: 0 };
  for (const t of Array.isArray(tags) ? tags : tags ? [tags] : []) {
    const name = String((t && t.name) || "").toLowerCase().trim();
    const count = Math.max(0, Math.min(100, Number(t && t.count) || 0));
    if (!name || !count) continue;
    for (const [re, mood, w] of RULES) {
      if (re.test(name)) { score[mood] += count * w; break; }
    }
  }
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  return best[1] >= 15 && best[1] >= second[1] * 1.3 ? best[0] : "";
}

const reply = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const digest = (s) => createHash("sha256").update(String(s)).digest();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function moodFor(key, title, artist) {
  if (!title || !artist) return "";
  const url = API + "?method=track.gettoptags&autocorrect=1&format=json&api_key=" + encodeURIComponent(key) +
    "&artist=" + encodeURIComponent(artist) + "&track=" + encodeURIComponent(title);
  try {
    const r = await fetch(url, { headers: { "user-agent": "Kararoulette/1.0 (appli karaoke personnelle)" } });
    if (!r.ok) return "";
    const d = await r.json();
    return pickMood(d && d.toptags && d.toptags.tag);
  } catch {
    return "";
  }
}

export default async (req) => {
  if (req.method !== "POST") return reply(405, { error: "method" });
  const real = String(process.env.CATALOGUE_CODE || "").trim();
  if (real.length < 8) return reply(503, { error: "not-configured" });
  const given = String(req.headers.get("x-code") || "").trim();
  if (!timingSafeEqual(digest(given), digest(real))) return reply(401, { error: "code" });
  const key = String(process.env.LASTFM_KEY || "").trim();
  if (!key) return reply(503, { error: "no-key" });

  let body;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return reply(400, { error: "json" });
  }
  const songs = body && Array.isArray(body.songs) ? body.songs.slice(0, MAX) : null;
  if (!songs) return reply(400, { error: "songs" });

  // Last.fm demande de rester sous ~5 requêtes par seconde : 5 à la fois, puis une courte pause.
  const moods = [];
  for (let i = 0; i < songs.length; i += 5) {
    if (i) await wait(1000);
    const part = songs.slice(i, i + 5).map((s) =>
      moodFor(key, String((s && s.title) || "").slice(0, 200), String((s && s.artist) || "").slice(0, 200)));
    moods.push(...(await Promise.all(part)));
  }
  return reply(200, { moods });
};

export const config = { path: "/api/ambiance" };
