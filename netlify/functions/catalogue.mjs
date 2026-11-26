// Catalogue en ligne de « Ce soir, je chante ».
// Garde toutes les chansons dans le stockage Netlify (Netlify Blobs), protégé par un code secret.
// Le code est réglé dans Netlify : variable d'environnement CATALOGUE_CODE (8 caractères minimum).
//
// Une seule adresse : POST /api/catalogue avec l'en-tête x-code et le corps {"ops":[...]}.
// Chaque opération est {"id":"…","song":{…}} pour ajouter ou modifier une chanson,
// ou {"id":"…","song":null} pour la supprimer. Avec "ops": [] on lit simplement le catalogue.
// La réponse contient toujours le catalogue complet : {"songs":{ id: chanson }}.

import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

const MAX_BODY = 3_000_000; // 3 Mo par envoi
const MAX_SONG = 20_000; // 20 Ko par chanson
const MAX_SONGS = 10_000;
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;

const reply = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const digest = (s) => createHash("sha256").update(String(s)).digest();
const isSong = (s) => s !== null && typeof s === "object" && !Array.isArray(s) && typeof s.title === "string";

export default async (req) => {
  if (req.method !== "POST") return reply(405, { error: "method" });

  const real = String(process.env.CATALOGUE_CODE || "").trim();
  if (real.length < 8) return reply(503, { error: "not-configured" });
  const given = String(req.headers.get("x-code") || "").trim();
  if (!timingSafeEqual(digest(given), digest(real))) return reply(401, { error: "code" });

  const text = await req.text();
  if (text.length > MAX_BODY) return reply(413, { error: "too-big" });
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "json" });
  }
  const ops = body && Array.isArray(body.ops) ? body.ops : null;
  if (!ops) return reply(400, { error: "ops" });
  for (const op of ops) {
    if (!op || typeof op.id !== "string" || !ID.test(op.id)) return reply(400, { error: "id" });
    if (op.song !== null && (!isSong(op.song) || JSON.stringify(op.song).length > MAX_SONG))
      return reply(400, { error: "song" });
  }

  const store = getStore({ name: "catalogue", consistency: "strong" });
  // Si deux appareils écrivent en même temps, on relit et on réapplique (5 essais).
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await store.getWithMetadata("songs", { type: "json" });
    const saved = current && current.data && typeof current.data === "object" && !Array.isArray(current.data) ? current.data : {};
    const songs = {};
    for (const [id, s] of Object.entries(saved)) if (ID.test(id) && isSong(s)) songs[id] = s;
    if (!ops.length) return reply(200, { songs });

    for (const op of ops) {
      if (op.song === null) delete songs[op.id];
      else songs[op.id] = op.song;
    }
    if (Object.keys(songs).length > MAX_SONGS) return reply(413, { error: "too-many" });

    const result = await store.setJSON("songs", songs, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
    if (result.modified) return reply(200, { songs });
  }
  return reply(409, { error: "busy" });
};

export const config = { path: "/api/catalogue" };
