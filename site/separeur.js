/* Séparation de la voix par l'IA : ce « travailleur » tourne à part (la page reste fluide).
   Modèle Demucs (HTDemucs de Meta) via demucs-web + ONNX Runtime Web (cdn.jsdelivr.net) ; le modèle (≈ 170 Mo)
   vient de Hugging Face, une seule fois : il est ensuite gardé dans le navigateur (Cache Storage « kararoulette-ia »).
   Tout se passe dans l'appareil : la chanson n'est envoyée nulle part.
   Message reçu : {left, right} (Float32Array, 44,1 kHz)
   Messages envoyés : {type:'load', p}, {type:'step', p}, {type:'done', voice:{left,right}, instru:{left,right}}, {type:'error', msg} */
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/ort.webgpu.min.mjs';
const DEMUCS = 'https://cdn.jsdelivr.net/npm/demucs-web@1.0.2/src/index.js';
const MODEL = 'https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx';
let proc = null, dev = '';

// le modèle : depuis la mémoire du navigateur si déjà téléchargé, sinon depuis Internet (avec la progression)
async function modelBuffer() {
  let cache = null;
  try { cache = await caches.open('kararoulette-ia') } catch (e) {}
  if (cache) { const r = await cache.match(MODEL); if (r) return r.arrayBuffer() }
  const res = await fetch(MODEL);
  if (!res.ok) throw new Error('téléchargement du modèle : ' + res.status);
  const total = +res.headers.get('Content-Length') || 172e6, rd = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; postMessage({ type: 'load', p: Math.min(1, got / total) }) }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length }
  if (cache) { try { await cache.put(MODEL, new Response(buf.slice().buffer, { headers: { 'Content-Type': 'application/octet-stream' } })) } catch (e) {} }
  return buf.buffer;
}

async function load() {
  if (proc) return proc;
  const ort = await import(ORT), D = await import(DEMUCS);
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const buf = await modelBuffer();
  const eps = self.navigator && navigator.gpu ? [['webgpu', 'wasm'], ['wasm']] : [['wasm']];
  let err = null;
  for (const ep of eps) {
    try {
      const p = new D.DemucsProcessor({ ort, sessionOptions: { executionProviders: ep }, onProgress: (x) => postMessage({ type: 'step', p: x && x.progress || 0 }) });
      await p.loadModel(buf.slice(0));
      proc = p; dev = ep[0] === 'webgpu' ? 'gpu' : 'cpu'; return proc;
    } catch (e) { err = e }
  }
  throw err;
}

onmessage = async (e) => {
  try {
    const { left, right } = e.data;
    const p = await load();
    postMessage({ type: 'step', p: 0 });
    const r = await p.separate(left, right);
    // musique = batterie + basse + autres instruments ; voix = le chant seul
    const n = left.length, il = new Float32Array(n), ir = new Float32Array(n);
    for (const k of ['drums', 'bass', 'other']) { const t = r[k]; for (let i = 0; i < n; i++) { il[i] += t.left[i]; ir[i] += t.right[i] } }
    const v = r.vocals;
    postMessage({ type: 'done', dev, voice: { left: v.left, right: v.right }, instru: { left: il, right: ir } }, [v.left.buffer, v.right.buffer, il.buffer, ir.buffer]);
  } catch (err) {
    postMessage({ type: 'error', msg: String(err && err.message || err) });
  }
};
