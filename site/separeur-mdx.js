/* Séparation de la voix par l'IA — moteur MDX-Net (UVR), version « 2 stems ».
   Ce « travailleur » tourne à part (la page reste fluide). Modèle UVR-MDX-NET (67 Mo) via
   la bibliothèque web-audio-separation (site/mdx-sep.js) et ONNX Runtime Web, tous deux sur cdn.jsdelivr.net.
   Le modèle vient de Hugging Face une seule fois, puis il est gardé dans le navigateur
   (Cache Storage « web-demix2-models », le cache que lit la bibliothèque). Tout se passe dans l'appareil.
   Message reçu : {left, right, model?, overlap?, batch?} (Float32Array, 44,1 kHz)
   Messages envoyés : {type:'load', p}, {type:'step', p}, {type:'done', dev, voice:{left,right}, instru:{left,right}}, {type:'error', msg}
   Pourquoi ce moteur : voir outils/etude-separation-mdx.md (plus léger et 3 à 5 fois plus rapide que Demucs).
   L'import est dynamique à dessein : la CSP de la page (script-src 'self' itunes.apple.com) laisse passer un
   import() demandé par le travailleur, mais pas un import statique — même chose que dans separeur.js. */

const ORT_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/ort.webgpu.min.mjs';
const CACHE = 'web-demix2-models';          // cache de la bibliothèque (et non « kararoulette-ia » : l'ancien moteur)
const DEFAULT = 'UVR-MDX-NET-Voc_FT';
let cur = null;                             // {model, overlap, batch, sep, dev, instru}
let gpu = null;                             // {adapter} : une seule demande, au premier chargement

// charge la bibliothèque (une seule fois)
async function lib() {
  try { return await import('./mdx-sep.js') }
  catch (e) { throw new Error('bibliothèque de séparation indisponible (' + (e && e.message || e) + ')') }
}

// carte graphique : on demande la plus puissante (« high-performance »), sinon Chrome peut choisir la puce
// intégrée d'un portable, plusieurs fois plus lente. On transmet ensuite cet adaptateur à ONNX Runtime,
// pour qu'il utilise exactement celle qu'on a testée.
async function gpuInit() {
  if (gpu) return gpu;
  let adapter = null;
  try { if (self.navigator && navigator.gpu) adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) } catch (e) {}
  try {
    const ort = await import(ORT_URL);       // même module que celui de la bibliothèque (même adresse)
    ort.env.webgpu.powerPreference = 'high-performance';
    if (adapter) ort.env.webgpu.adapter = adapter;
  } catch (e) {}
  gpu = { adapter };
  return gpu;
}

// le modèle : depuis la mémoire du navigateur si déjà téléchargé, sinon depuis Internet (avec la progression)
async function prefetch(url) {
  let cache = null;
  try { cache = await caches.open(CACHE) } catch (e) {}
  if (cache) { const r = await cache.match(url); if (r) return }
  const res = await fetch(url);
  if (!res.ok) throw new Error('téléchargement du modèle : ' + res.status);
  const total = +res.headers.get('Content-Length') || 0, rd = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); got += value.length;
    postMessage({ type: 'load', p: total ? Math.min(1, got / total) : 0 });
  }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length }
  if (cache) { try { await cache.put(url, new Response(buf.slice().buffer)) } catch (e) {} }
}

// prépare (ou réutilise) le séparateur du modèle demandé, avec le recouvrement et le lot demandés
// Temps passé à préparer l'IA (création de la session, compilation des calculs pour la carte graphique) :
// il n'est payé qu'une fois par réglage, mais il est très variable (de 2 s à 1 min) et fausse la comparaison
// si on le compte dans le temps de séparation. On le mesure donc à part et on l'annonce séparément.
let prepMs = 0;

async function load(model, overlap, batch, ep) {
  if (cur && cur.model === model && cur.overlap === overlap && cur.batch === batch && cur.ep === ep) { prepMs = 0; return cur.sep }
  const t0 = performance.now();
  const m = await lib();
  const reg = m.MODEL_REGISTRY[model];
  if (!reg) throw new Error('modèle inconnu : ' + model);
  if (cur) { try { await cur.sep.model.release() } catch (e) {} cur = null }
  const { adapter } = await gpuInit();
  await prefetch(reg.downloadUrl);
  const make = (eps) => {
    const s = m.createSeparator(model, {
      common: {
        logLevel: 'warn',
        // la bibliothèque signale l'avancement du découpage : on le transmet à la page
        onProgress: (x) => { if (x && x.stage === 'demixing') postMessage({ type: 'step', p: x.fraction || 0 }) },
      },
      // segmentSize 256 et hopLength 1024 sont imposés par le modèle ; overlap et batch sont réglables
      mdx: { segmentSize: 256, overlap, batchSize: batch, hopLength: 1024, executionProviders: eps },
    });
    return s;
  };
  // Les voies possibles vers la carte graphique, essayées dans l'ordre : WebNN (la voie la plus récente du
  // navigateur, encore expérimentale), puis WebGPU (la voie habituelle), et le processeur en dernier recours.
  // Une voie qui refuse le modèle ne doit jamais bloquer la chanson : on passe simplement à la suivante.
  const tries = [];
  if (ep === 'webnn') tries.push(['nn', [{ name: 'webnn', deviceType: 'gpu', powerPreference: 'high-performance' }]]);
  if (adapter) tries.push(['gpu', ['webgpu', 'wasm']]);
  tries.push(['cpu', ['wasm']]);
  let s = null, dev = 'cpu', err = null, nnErr = '';
  for (const [how, eps] of tries) {
    let t = null;
    try { t = make(eps); await t.loadModel(); s = t; dev = how; err = null; break }
    catch (e) {
      err = e;
      // on garde la raison du refus de WebNN : elle dit s'il manque une option du navigateur ou si le
      // modèle utilise des calculs qu'elle ne sait pas faire (ce n'est pas la même chose pour la suite)
      if (how === 'nn') nnErr = String((e && e.message) || e || 'refus').slice(0, 200);
      try { t && t.model && await t.model.release() } catch (x) {}
    }
  }
  if (!s) throw err || new Error('aucune voie de calcul disponible');
  // Réchauffage : la toute première utilisation d'un modèle neuf paie la compilation des calculs pour la
  // carte graphique, et ce coût tombe dans le premier calcul — d'où des temps qui varient du simple au double
  // d'une ouverture de page à l'autre. On la paie ici, sur une seconde de silence, pour que le temps annoncé
  // ensuite soit le vrai. (Sur le processeur, il n'y a rien à compiler : rien à faire.)
  if (dev !== 'cpu') { try { await s.demix([new Float32Array(44100), new Float32Array(44100)]) } catch (e) {} }
  const instru = /inst/i.test((reg.modelData && reg.modelData.primary_stem) || '');
  cur = { model, overlap, batch, ep, sep: s, dev, instru, nnErr };
  prepMs = performance.now() - t0;
  return s;
}

onmessage = async (e) => {
  try {
    const d = e.data || {};
    const { left, right } = d;
    const model = d.model || DEFAULT;
    const overlap = typeof d.overlap === 'number' ? d.overlap : 0.2;
    const batch = Math.max(1, Math.round(d.batch || 1));
    const ep = d.ep === 'webnn' ? 'webnn' : 'auto';
    const s = await load(model, overlap, batch, ep);
    const prep = prepMs / 1000;                      // préparation de l'IA, annoncée à part
    postMessage({ type: 'step', p: 0 });
    const t1 = performance.now();
    const n = left.length, mix = [left, right];
    // même préparation que la bibliothèque (ses 4 lignes internes) : niveau d'origine retrouvé à la fin
    const pk = peak(mix);
    const norm = await s.normalize(mix, s.normalizationThreshold, s.amplificationThreshold);
    const src = await s.demix(norm);                 // ce que le modèle sort en premier, à la longueur du mix
    const prim = [0, 1].map((c) => {
      const a = src[c] || new Float32Array(0), o = new Float32Array(n);
      for (let i = 0; i < n; i++) o[i] = (a[i] || 0) * pk;
      return o;
    });
    // l'autre piste = le mix d'origine moins la première × le « compensate » du modèle, jamais l'inverse
    const rest = [0, 1].map((c) => {
      const a = norm[c], b = prim[c], o = new Float32Array(n);
      for (let i = 0; i < n; i++) o[i] = a[i] - b[i] * s.compensate;
      return o;
    });
    // la plupart des modèles sortent la voix d'abord ; ceux de karaoké sortent la musique d'abord
    const voice = cur.instru ? rest : prim, instru = cur.instru ? prim : rest;
    const sep = (performance.now() - t1) / 1000;     // le calcul seul, sans la préparation
    // détail mesuré par la bibliothèque : carte graphique (onnxRun) et découpage du son (stftForward/istft)
    const tim = {};
    try { for (const [k, v] of s.timings) tim[k] = Math.round(v) } catch (e) {}
    postMessage({ type: 'done', dev: cur.dev, ep: cur.ep, nnErr: cur.nnErr || '', prep, sep, tim, voice: { left: voice[0], right: voice[1] }, instru: { left: instru[0], right: instru[1] } },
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
