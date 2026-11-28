/* Calage automatique des paroles : ce « travailleur » tourne à part (la page reste fluide).
   Il écoute la chanson avec Whisper (reconnaissance de la parole, dans le navigateur, rien n'est envoyé)
   et renvoie chaque mot reconnu avec le moment où il est chanté.
   Bibliothèque : Transformers.js (cdn.jsdelivr.net) ; modèle : Hugging Face, téléchargé une fois puis gardé par le navigateur.
   Message reçu : {audio: Float32Array (16 kHz, mono), lang: 'fr'|'en'|…}
   Messages envoyés : {type:'load', p} (téléchargement 0-1), {type:'step', i, n}, {type:'done', words:[{w, t}]}, {type:'error', msg} */
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODEL = 'onnx-community/whisper-base_timestamped';
const LANGS = { fr: 'french', en: 'english', es: 'spanish', it: 'italian', de: 'german', pt: 'portuguese' };
const SR = 16000, WIN = 28, STEP = 24;   // fenêtres de 28 s qui se chevauchent de 4 s (le découpage automatique de la bibliothèque donne des temps faux)
let asr = null;

async function load() {
  if (asr) return asr;
  const T = await import(LIB);
  T.env.allowLocalModels = false;
  const files = {};
  const progress_callback = (x) => {
    if (x && x.status === 'progress' && x.total) {
      files[x.file] = [x.loaded, x.total];
      let a = 0, b = 0; for (const k in files) { a += files[k][0]; b += files[k][1] }
      postMessage({ type: 'load', p: b ? a / b : 0 });
    }
  };
  const tries = [];
  if (self.navigator && navigator.gpu) tries.push({ device: 'webgpu', dtype: 'fp32' });
  tries.push({ device: 'wasm', dtype: 'q8' });
  let err = null;
  for (const o of tries) {
    try { asr = await T.pipeline('automatic-speech-recognition', MODEL, { ...o, progress_callback }); return asr } catch (e) { err = e }
  }
  throw err;
}

// mots d'un morceau : d'abord l'heure de chaque mot, sinon l'heure de chaque phrase (mots répartis dedans)
async function listen(chunk, lang, offset) {
  const opt = { task: 'transcribe', ...(LANGS[lang] ? { language: LANGS[lang] } : {}) };
  const dur = chunk.length / SR;
  const ok = (a) => Array.isArray(a) && a.length && a.every((c) => c.timestamp && isFinite(c.timestamp[0])) && new Set(a.map((c) => c.timestamp[0])).size > Math.min(2, a.length - 1);
  try {
    const r = await asr(chunk, { ...opt, return_timestamps: 'word' });
    if (ok(r.chunks)) return r.chunks.map((c) => ({ w: c.text.trim(), t: offset + Math.min(dur, c.timestamp[0]) })).filter((x) => x.w);
  } catch (e) {}
  try {
    const r = await asr(chunk, { ...opt, return_timestamps: true });
    if (ok(r.chunks)) {
      const out = [];
      for (const c of r.chunks) {
        const ws = c.text.trim().split(/\s+/).filter(Boolean), a = c.timestamp[0], b = isFinite(c.timestamp[1]) ? c.timestamp[1] : a + ws.length * 0.4;
        ws.forEach((w, i) => out.push({ w, t: offset + Math.min(dur, a + (b - a) * i / ws.length) }));
      }
      return out;
    }
  } catch (e) {}
  return [];
}

onmessage = async (e) => {
  try {
    const { audio, lang } = e.data;
    await load();
    const n = Math.max(1, Math.ceil(Math.max(0, audio.length / SR - (WIN - STEP)) / STEP));
    const words = [];
    for (let i = 0; i < n; i++) {
      postMessage({ type: 'step', i, n });
      const s = i * STEP, chunk = audio.subarray(s * SR, Math.min(audio.length, (s + WIN) * SR));
      if (chunk.length < SR) break;
      // on garde le milieu de chaque fenêtre : les bords sont dans la fenêtre voisine
      const lo = i ? s + (WIN - STEP) / 2 : 0, hi = i < n - 1 ? s + WIN - (WIN - STEP) / 2 : Infinity;
      for (const x of await listen(chunk, lang, s)) if (x.t >= lo && x.t < hi) words.push(x);
    }
    postMessage({ type: 'done', words });
  } catch (err) {
    postMessage({ type: 'error', msg: String(err && err.message || err) });
  }
};
