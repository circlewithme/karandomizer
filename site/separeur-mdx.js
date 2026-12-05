/* Séparation de la voix par l'IA — moteur MDX-Net (UVR), version « 2 stems ».
   Ce « travailleur » tourne à part (la page reste fluide). Modèle UVR-MDX-NET-Voc_FT (≈ 67 Mo) via
   la bibliothèque web-audio-separation (site/mdx-sep.js) et ONNX Runtime Web, tous deux sur cdn.jsdelivr.net.
   Le modèle vient de Hugging Face une seule fois, puis il est gardé dans le navigateur
   (Cache Storage « web-demix2-models », le cache que lit la bibliothèque). Tout se passe dans l'appareil.
   Message reçu : {left, right} (Float32Array, 44,1 kHz)
   Messages envoyés : {type:'load', p}, {type:'step', p}, {type:'done', voice:{left,right}, instru:{left,right}}, {type:'error', msg}
   Pourquoi ce moteur : voir outils/etude-separation-mdx.md (plus léger et 3 à 5 fois plus rapide que Demucs).
   L'import est dynamique à dessein : la CSP de la page (script-src 'self' itunes.apple.com) laisse passer un
   import() demandé par le travailleur, mais pas un import statique — même chose que dans separeur.js. */

const NAME = 'UVR-MDX-NET-Voc_FT';
const CACHE = 'web-demix2-models';          // cache de la bibliothèque (et non « kararoulette-ia » : l'ancien moteur)
let sep = null, dev = '', model = '';

// charge la bibliothèque (une seule fois) et retient l'adresse du modèle
async function lib() {
  let m;
  try { m = await import('./mdx-sep.js') }
  catch (e) { throw new Error('bibliothèque de séparation indisponible (' + (e && e.message || e) + ')') }
  model = m.MODEL_REGISTRY[NAME].downloadUrl;
  return m;
}

// le modèle : depuis la mémoire du navigateur si déjà téléchargé, sinon depuis Internet (avec la progression)
async function prefetch() {
  let cache = null;
  try { cache = await caches.open(CACHE) } catch (e) {}
  if (cache) { const r = await cache.match(model); if (r) return }
  const res = await fetch(model);
  if (!res.ok) throw new Error('téléchargement du modèle : ' + res.status);
  const total = +res.headers.get('Content-Length') || 67e6, rd = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; postMessage({ type: 'load', p: Math.min(1, got / total) }) }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length }
  if (cache) { try { await cache.put(model, new Response(buf.slice().buffer)) } catch (e) {} }
}

async function load() {
  if (sep) return sep;
  const { createSeparator } = await lib();
  // la carte graphique est-elle vraiment utilisable ? (navigator.gpu ne suffit pas : sans adaptateur,
  // ONNX Runtime retire WebGPU et retombe sur le processeur)
  let gpu = false;
  try { gpu = !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter()) } catch (e) {}
  const eps = gpu ? ['webgpu', 'wasm'] : ['wasm'];
  await prefetch();
  const s = createSeparator(NAME, {
    common: {
      logLevel: 'warn',
      // la bibliothèque signale l'avancement du découpage : on le transmet à la page
      onProgress: (x) => { if (x && x.stage === 'demixing') postMessage({ type: 'step', p: x.fraction || 0 }) },
    },
    // recouvrement 0,20 (au lieu de 0,25) : 44 passages au lieu de 48, sans couture audible
    mdx: { segmentSize: 256, overlap: 0.2, batchSize: 1, hopLength: 1024, executionProviders: eps },
  });
  await s.loadModel();
  sep = s; dev = gpu ? 'gpu' : 'cpu';
  return s;
}

onmessage = async (e) => {
  try {
    const { left, right } = e.data;
    const s = await load();
    postMessage({ type: 'step', p: 0 });
    const n = left.length, mix = [left, right];
    // même préparation que la bibliothèque (ses 4 lignes internes) : niveau d'origine retrouvé à la fin
    const pk = peak(mix);
    const norm = await s.normalize(mix, s.normalizationThreshold, s.amplificationThreshold);
    const src = await s.demix(norm);                 // la voix (canal par canal), à la longueur du mix
    const voice = [0, 1].map((c) => {
      const a = src[c] || new Float32Array(0), o = new Float32Array(n);
      for (let i = 0; i < n; i++) o[i] = (a[i] || 0) * pk;
      return o;
    });
    // la musique = le mix d'origine moins la voix (le « compensate » du modèle), jamais l'inverse
    const instru = [0, 1].map((c) => {
      const a = norm[c], b = voice[c], o = new Float32Array(n);
      for (let i = 0; i < n; i++) o[i] = a[i] - b[i] * s.compensate;
      return o;
    });
    postMessage({ type: 'done', dev, voice: { left: voice[0], right: voice[1] }, instru: { left: instru[0], right: instru[1] } },
      [voice[0].buffer, voice[1].buffer, instru[0].buffer, instru[1].buffer]);
  } catch (err) {
    postMessage({ type: 'error', msg: String(err && err.message || err) });
  }
};

// plus grande valeur absolue, tous canaux confondus (comme peakAmplitude de la bibliothèque)
function peak(chs) {
  let p = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > p) p = v }
  return p;
}
