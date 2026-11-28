/* Moteur karaoké maison de Kararoulette.
   - la musique vient d'un fichier de l'utilisateur (MP3…), gardé sur l'appareil (IndexedDB), jamais envoyé en ligne ;
   - « Voix » : retire la voix au centre du mixage (méthode rapide : milieu stéréo enlevé, graves et aigus gardés) ;
   - « Tonalité » et « Vitesse » : la musique est étirée (WSOLA) puis lue plus vite ou plus lentement ;
   - paroles synchronisées : format LRC ([mm:ss.xx] ligne), importées ou calées à la main.
   Utilisé par app.js via window.KaraEngine. Aucune bibliothèque externe. */
window.KaraEngine = (() => {
  /* ---------- stockage sur l'appareil ---------- */
  const DB = 'kararoulette-karaoke', ST = 'pistes';
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((ok, ko) => {
      let r;
      try { r = indexedDB.open(DB, 1) } catch (e) { return ko(e) }
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'key' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
    dbp.catch(() => { dbp = null });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((ok, ko) => {
      const t = d.transaction(ST, mode), r = fn(t.objectStore(ST));
      let out;
      if (r) r.onsuccess = () => { out = r.result };
      t.oncomplete = () => ok(out);
      t.onerror = t.onabort = () => ko(t.error || new Error('stockage'));
    });
  }
  const store = {
    get: (k) => tx('readonly', (s) => s.get(k)),
    put: (rec) => { try { navigator.storage && navigator.storage.persist && navigator.storage.persist() } catch (e) {} return tx('readwrite', (s) => s.put(rec)) },
    del: (k) => tx('readwrite', (s) => s.delete(k)),
    keys: () => tx('readonly', (s) => s.getAllKeys()),
  };

  /* ---------- paroles (LRC) ---------- */
  const TS = /\[(\d{1,3}):(\d{1,2}(?:[.,]\d{1,3})?)\]/g;
  function parseLRC(txt) {
    let off = 0;
    const out = [];
    for (const raw of String(txt || '').split(/\r?\n/)) {
      const m = raw.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/i);
      if (m) { off = +m[1] / 1000; continue }
      const ts = [];
      const rest = raw.replace(TS, (_, a, b) => { ts.push(+a * 60 + parseFloat(b.replace(',', '.'))); return '' })
        .replace(/<\d{1,3}:\d{1,2}(?:[.,]\d{1,3})?>/g, '').trim();
      for (const t of ts) out.push({ t: Math.max(0, t - off), x: rest });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  const hasTimes = (txt) => /\[\d{1,3}:\d{1,2}(?:[.,]\d{1,3})?\]/.test(String(txt || ''));
  const two = (n) => String(n).padStart(2, '0');
  function stamp(t) { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return '[' + two(m) + ':' + two(Math.floor(s)) + '.' + two(Math.floor((s % 1) * 100)) + ']' }
  function toLRC(lines) { return lines.map((l) => stamp(l.t) + l.x).join('\n') }
  // texte collé → lignes à caler (les lignes vides et les horodatages sont enlevés)
  function plainLines(txt) { return String(txt || '').split(/\r?\n/).map((l) => l.replace(TS, '').replace(/<[^>]*>/g, '').trim()).filter(Boolean) }
  // ligne en cours à l'instant t (-1 avant la première)
  function lineAt(lines, t) { let lo = 0, hi = lines.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].t <= t) { r = m; lo = m + 1 } else hi = m - 1 } return r }

  /* ---------- étirement du son (WSOLA) ---------- */
  const pause = () => new Promise((r) => setTimeout(r, 0));
  // allonge (f > 1) ou raccourcit (f < 1) la musique sans changer la hauteur
  async function stretch(ctx, buf, f, onProg, alive) {
    const N = 2048, H = N / 2, D = 512, Q = 4, ch = buf.numberOfChannels, n = buf.length;
    const inp = []; for (let c = 0; c < ch; c++) inp.push(buf.getChannelData(c));
    const outLen = Math.max(1, Math.ceil(n * f)), out = [];
    for (let c = 0; c < ch; c++) out.push(new Float32Array(outLen + N));
    const w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    // version mono réduite, pour chercher vite le meilleur raccord
    const m = new Float32Array(Math.ceil(n / Q) + H);
    for (let i = 0, j = 0; j < n; i++, j += Q) { let s = 0; for (let c = 0; c < ch; c++) s += inp[c][j]; m[i] = s }
    const frames = Math.ceil(outLen / H) + 1, L = H / Q;
    let prev = 0;
    for (let k = 0; k < frames; k++) {
      const op = k * H, nom = Math.round(op / f);
      let pos = Math.min(nom, Math.max(0, n - 1));
      if (k > 0) {
        const tq = Math.floor((prev + H) / Q), lo = Math.max(0, nom - D), hi = Math.min(n - N, nom + D);
        if (hi >= lo) {
          let best = lo, bv = -Infinity;
          for (let p = lo; p <= hi; p += Q) {
            const pq = (p / Q) | 0; let s = 0, e = 0;
            for (let i = 0; i < L; i += 2) { const a = m[pq + i]; s += a * m[tq + i]; e += a * a }
            const v = s / Math.sqrt(e + 1e-9); if (v > bv) { bv = v; best = p }
          }
          pos = best;
        }
      }
      for (let c = 0; c < ch; c++) {
        const a = inp[c], o = out[c], end = Math.min(N, n - pos);
        for (let i = 0; i < end; i++) o[op + i] += a[pos + i] * w[i];
      }
      prev = pos;
      if (k % 200 === 199) { if (onProg) onProg(k / frames); await pause(); if (alive && !alive()) return null }
    }
    const b = ctx.createBuffer(ch, outLen, buf.sampleRate);
    for (let c = 0; c < ch; c++) b.getChannelData(c).set(out[c].subarray(0, outLen));
    return b;
  }

  // un fichier mono (gauche = droite) : impossible d'enlever la voix par cette méthode
  function isMono(buf) {
    if (buf.numberOfChannels < 2) return true;
    const l = buf.getChannelData(0), r = buf.getChannelData(1), step = Math.max(1, Math.floor(l.length / 20000));
    let d = 0, s = 0;
    for (let i = 0; i < l.length; i += step) { d += Math.abs(l[i] - r[i]); s += Math.abs(l[i] + r[i]) }
    return s === 0 || d / s < 0.02;
  }

  /* ---------- séparation de la voix par l'IA (travailleur separeur.js) ---------- */
  const dec = (ctx, blob) => blob.arrayBuffer().then((data) => new Promise((ok, ko) => { const p = ctx.decodeAudioData(data, ok, ko); if (p && p.then) p.then(ok, ko) }));
  // la chanson en stéréo 44,1 kHz (ce que le modèle attend)
  async function decode44(blob) {
    const AC = window.AudioContext || window.webkitAudioContext, c = new AC();
    let buf; try { buf = await dec(c, blob) } finally { c.close && c.close() }
    const o = new OfflineAudioContext(2, Math.ceil(buf.duration * 44100), 44100), s = o.createBufferSource();
    s.buffer = buf; s.connect(o.destination); s.start();
    const r = await o.startRendering();
    return [r.getChannelData(0), r.getChannelData(1)];
  }
  // fichier WAV 16 bits (compact, lu partout)
  function wav16(chs, sr) {
    const n = chs[0].length, k = chs.length, b = new ArrayBuffer(44 + n * k * 2), v = new DataView(b);
    const w = (o, x) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)) };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * k * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * k * 2, true); v.setUint16(32, k * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * k * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) { const x = Math.max(-1, Math.min(1, chs[c][i])); v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2 }
    return new Blob([b], { type: 'audio/wav' });
  }
  let sepWorker = null;
  // renvoie {instru, voix} : deux fichiers WAV (musique seule en stéréo, voix seule en mono) ; onProg(texte, 0-1)
  async function separate(blob, onProg) {
    onProg && onProg('Préparation de la chanson…', 0);
    const [left, right] = await decode44(blob);
    let r;
    const fake = window.KARA_TEST && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.KARA_TEST.sep;
    if (fake) r = await fake(left, right);
    else {
      if (!window.Worker || !/^https?:$/.test(location.protocol)) throw new Error('La séparation par l\'IA a besoin de la version en ligne de l\'appli.');
      r = await new Promise((ok, ko) => {
        if (!sepWorker) sepWorker = new Worker('separeur.js', { type: 'module' });
        const W = sepWorker;
        W.onmessage = (e) => {
          const d = e.data || {};
          if (d.type === 'load') onProg && onProg('Téléchargement de l\'IA (une seule fois)… ' + Math.round(d.p * 100) + ' %', d.p * 0.2);
          else if (d.type === 'step') onProg && onProg('L\'IA sépare la voix de la musique… ' + Math.round(d.p * 100) + ' %', 0.2 + 0.75 * d.p);
          else if (d.type === 'done') ok(d);
          else if (d.type === 'error') { W.terminate(); sepWorker = null; ko(new Error(d.msg)) }
        };
        W.onerror = (e) => { W.terminate(); sepWorker = null; ko(new Error(e.message || 'IA indisponible')) };
        W.postMessage({ left, right }, [left.buffer, right.buffer]);
      });
    }
    onProg && onProg('Enregistrement…', 0.97);
    const v = r.voice, n = v.left.length, mono = new Float32Array(n);
    for (let i = 0; i < n; i++) mono[i] = (v.left[i] + v.right[i]) / 2;
    return { instru: wav16([r.instru.left, r.instru.right], 44100), voix: wav16([mono], 44100) };
  }

  /* ---------- lecteur ---------- */
  class Player {
    constructor() { this.ctx = null; this.orig = null; this.buf = null; this.f = 1; this.r = 1; this.pitch = 0; this.speed = 1; this.voice = 1; this.pos = 0; this.playing = false; this.src = null; this.token = 0; this.cache = null; this.onend = null }
    // blob = la musique (ou la musique seule séparée par l'IA) ; vblob = la voix seule séparée par l'IA (facultatif)
    async load(blob, vblob) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Ce navigateur ne sait pas lire la musique ici.');
      if (!this.ctx) { this.ctx = new AC(); this.graph() }
      this.stopSrc();
      this.orig = await dec(this.ctx, blob);
      this.vorig = vblob ? await dec(this.ctx, vblob) : null;
      this.vbuf = this.vorig; this.stems = !!this.vorig;
      this.buf = this.orig; this.f = 1; this.r = 1; this.pitch = 0; this.speed = 1; this.pos = 0; this.cache = null;
      this.mono = !this.stems && isMono(this.orig);
      this.setVoice(1);
      return this.orig.duration;
    }
    // milieu (M) et côtés (S) du stéréo ; la voix est surtout au milieu, entre 150 Hz et 8 kHz
    graph() {
      const c = this.ctx, g = (v) => { const n = c.createGain(); n.gain.value = v; return n }, bq = (type, f) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = 0.707; return n };
      const inp = g(1); inp.channelCount = 2; inp.channelCountMode = 'explicit'; inp.channelInterpretation = 'speakers';
      const sp = c.createChannelSplitter(2); inp.connect(sp);
      const M = g(1), S = g(1);
      const lm = g(0.5), rm = g(0.5), ls = g(0.5), rs = g(-0.5);
      sp.connect(lm, 0); sp.connect(ls, 0); sp.connect(rm, 1); sp.connect(rs, 1);
      lm.connect(M); rm.connect(M); ls.connect(S); rs.connect(S);
      const keep = g(1), lo1 = bq('lowpass', 150), lo2 = bq('lowpass', 150), hi1 = bq('highpass', 8000), hi2 = bq('highpass', 8000);
      M.connect(lo1); lo1.connect(lo2); lo2.connect(keep); M.connect(hi1); hi1.connect(hi2); hi2.connect(keep);
      const gv = g(1), gk = g(0), mix = g(1);
      M.connect(gv); gv.connect(mix); keep.connect(gk); gk.connect(mix);
      const mg = c.createChannelMerger(2), neg = g(-1);
      mix.connect(mg, 0, 0); mix.connect(mg, 0, 1); S.connect(mg, 0, 0); S.connect(neg); neg.connect(mg, 0, 1);
      const master = g(1); mg.connect(master); master.connect(c.destination);
      const vs = g(0); vs.connect(master);   // la voix séparée par l'IA, jouée à part
      this.inp = inp; this.gv = gv; this.gk = gk; this.vs = vs; this.master = master;
    }
    duration() { return this.orig ? this.orig.duration : 0 }
    time() {
      if (!this.playing) return this.pos;
      const b = this.b0 + (this.ctx.currentTime - this.t0) * this.r;
      return Math.min(this.duration(), b / this.f);
    }
    play() {
      if (this.playing || !this.buf) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (this.pos >= this.duration() - 0.05) this.pos = 0;
      const s = this.ctx.createBufferSource();
      s.buffer = this.buf; s.playbackRate.value = this.r; s.connect(this.inp);
      this.b0 = this.pos * this.f; this.t0 = this.ctx.currentTime;
      s.start(0, Math.min(this.b0, this.buf.duration));
      if (this.vbuf) { const v = this.ctx.createBufferSource(); v.buffer = this.vbuf; v.playbackRate.value = this.r; v.connect(this.vs); v.start(0, Math.min(this.b0, this.vbuf.duration)); this.vsrc = v }
      s.onended = () => { if (this.src !== s) return; this.src = null; this.playing = false; this.pos = this.duration(); if (this.onend) this.onend() };
      this.src = s; this.playing = true;
    }
    stopSrc() {
      const s = this.src, v = this.vsrc; this.src = this.vsrc = null; this.playing = false;
      if (s) { s.onended = null; try { s.stop() } catch (e) {} s.disconnect() }
      if (v) { try { v.stop() } catch (e) {} v.disconnect() }
    }
    pause() { if (!this.playing) return; this.pos = this.time(); this.stopSrc() }
    toggle() { this.playing ? this.pause() : this.play() }
    seek(t) { const was = this.playing; this.pos = this.time(); this.stopSrc(); this.pos = Math.max(0, Math.min(this.duration(), t)); if (was) this.play() }
    // v = 1 : voix d'origine ; v = 0 : voix retirée
    setVoice(v) {
      this.voice = v; if (!this.ctx) return;
      const now = this.ctx.currentTime, st = !!this.vorig;
      // avec la voix séparée par l'IA, la musique passe telle quelle et seul le volume de la voix change
      this.gv.gain.setTargetAtTime(st ? 1 : v, now, 0.03); this.gk.gain.setTargetAtTime(st ? 0 : 1 - v, now, 0.03); this.vs.gain.setTargetAtTime(st ? v : 0, now, 0.03);
    }
    // pitch en demi-tons, speed en rapport (1 = normal) ; renvoie une promesse terminée quand le son est prêt
    async setTune(pitch, speed, onProg) {
      if (!this.orig) return false;
      const tok = ++this.token, r = Math.pow(2, pitch / 12), f = r / speed;
      let buf = this.orig, vbuf = this.vorig;
      if (Math.abs(f - 1) > 1e-3) {
        if (this.cache && Math.abs(this.cache.f - f) < 1e-6) { buf = this.cache.buf; vbuf = this.cache.vbuf }
        else {
          const alive = () => tok === this.token, two = !!this.vorig;
          buf = await stretch(this.ctx, this.orig, f, onProg && ((p) => onProg(two ? p / 2 : p)), alive);
          if (!buf) return false;
          if (two) { vbuf = await stretch(this.ctx, this.vorig, f, onProg && ((p) => onProg(0.5 + p / 2)), alive); if (!vbuf) return false }
          this.cache = { f, buf, vbuf };
        }
      }
      if (tok !== this.token) return false;
      const was = this.playing, t = this.time();
      this.stopSrc();
      this.buf = buf; this.vbuf = vbuf; this.f = f; this.r = r; this.pitch = pitch; this.speed = speed; this.pos = t;
      if (was) this.play();
      return true;
    }
    close() { this.token++; this.stopSrc(); this.orig = this.buf = this.vorig = this.vbuf = this.cache = null; this.pos = 0; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend() }
  }

  /* ---------- calage automatique des paroles ---------- */
  // la chanson pour l'oreille de l'IA : 16 kHz, mono, centre du stéréo (là où est la voix), sans graves ni aigus extrêmes
  async function voice16k(blob) {
    const AC = window.AudioContext || window.webkitAudioContext, c = new AC();
    let buf;
    try { const data = await blob.arrayBuffer(); buf = await new Promise((ok, ko) => { const p = c.decodeAudioData(data, ok, ko); if (p && p.then) p.then(ok, ko) }) } finally { c.close && c.close() }
    const n = Math.ceil(buf.duration * 16000), o = new OfflineAudioContext(1, n, 16000);
    const s = o.createBufferSource(); s.buffer = buf;
    const hp = o.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120;
    const lp = o.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000;
    s.connect(hp); hp.connect(lp); lp.connect(o.destination); s.start();
    return (await o.startRendering()).getChannelData(0);
  }
  const wnorm = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '');
  const words = (x) => String(x || '').split(/[\s\-–—]+/).map(wnorm).filter(Boolean);
  function lev(a, b) {
    if (a === b) return 0; const m = a.length, n = b.length; if (!m || !n) return m || n;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur }
    return prev[n];
  }
  // mots trop courants pour situer une ligne à eux seuls
  const COMMON = new Set('that this with just what your like have from they them then when will were been dont cant wont into only some more much very feel make know want wanna gonna yeah dans avec pour mais tout tous elle elles nous vous suis sont etre fait comme plus moins quand cette mon ton son'.split(' '));
  // les petits mots (« I », « a », « je ») comptent moins : ils sont partout et feraient choisir la mauvaise ligne
  const sim = (a, b) => a === b ? (a.length <= 2 ? 1.5 : 3) : (Math.max(a.length, b.length) >= 3 && 1 - lev(a, b) / Math.max(a.length, b.length) >= 0.6) ? 1 : -1;
  // où l'on chante : passages où la voix seule (séparée par l'IA) a du volume ; renvoie [{a, b}] en secondes
  function vad(audio, sr) {
    sr = sr || 16000;
    const F = Math.round(sr * 0.02), n = Math.floor(audio.length / F), e = new Float32Array(n);
    for (let k = 0; k < n; k++) { let s = 0; for (let i = k * F, j = i + F; i < j; i++) s += audio[i] * audio[i]; e[k] = Math.sqrt(s / F) }
    const sorted = Array.from(e).sort((a, b) => a - b), hi = sorted[Math.floor(n * 0.95)] || 0;
    if (hi < 1e-4) return [];
    const thr = Math.max(hi * 0.1, 3e-4), segs = [];
    let a = -1;
    for (let k = 0; k <= n; k++) {
      const on = k < n && e[k] > thr;
      if (on && a < 0) a = k;
      else if (!on && a >= 0) { segs.push({ a: a * 0.02, b: k * 0.02 }); a = -1 }
    }
    // on recolle les petits trous (respirations) et on oublie les bruits très courts
    const out = [];
    for (const g of segs) { const l = out[out.length - 1]; if (l && g.a - l.b < 0.35) l.b = g.b; else out.push({ ...g }) }
    return out.filter((g) => g.b - g.a >= 0.25).map((g) => ({ a: Math.round(g.a * 100) / 100, b: Math.round(g.b * 100) / 100 }));
  }
  // aligne les mots des paroles (lignes) sur les mots entendus (avec leur heure) ; segs = passages chantés (facultatif)
  // renvoie {lines: [{t, x}] (x vide = fin d'une phrase avant un passage instrumental), found: lignes vraiment entendues}
  function align(lines, heard, segs) {
    segs = Array.isArray(segs) && segs.length ? segs : null;
    const near = (t, m) => !segs || segs.some((g) => t >= g.a - m && t <= g.b + m);
    // les mots « entendus » pendant la musique seule sont des inventions de l'IA : on les écarte
    if (segs) heard = heard.filter((h) => near(h.t, 0.6));
    // l'IA qui « tourne en boucle » donne plusieurs mots à la même heure (3 ou plus en moins de 0,06 s) : on les écarte
    heard = heard.filter((h, k) => { let a = k, b = k; while (a > 0 && heard[a].t - heard[a - 1].t < 0.06) a--; while (b < heard.length - 1 && heard[b + 1].t - heard[b].t < 0.06) b++; return b - a < 2 });
    // vitesse du chant de cette chanson : écart habituel entre deux mots (entre 0,15 et 0,45 s)
    const gaps = []; for (let k = 1; k < heard.length; k++) { const d = heard[k].t - heard[k - 1].t; if (d > 0.04 && d < 1) gaps.push(d) }
    gaps.sort((a, b) => a - b);
    const rate = Math.max(0.15, Math.min(0.45, gaps.length ? gaps[(gaps.length - 1) >> 1] : 0.35));
    const L = [], H = [];
    lines.forEach((x, li) => words(x).forEach((w, p) => L.push({ w, li, p })));
    heard.forEach((h) => words(h.w).forEach((w) => H.push({ w, t: h.t })));
    const m = L.length, n = H.length, G = -1;
    // tableau de scores : les mots entendus avant le début et après la fin ne coûtent rien (intro, applaudissements, erreurs de l'IA)
    const S = Array.from({ length: m + 1 }, () => new Float32Array(n + 1)), B = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
    // sauter un mot des paroles coûte un tout petit peu moins à la fin qu'au début : à égalité, les mots entendus
    // vont aux premières lignes possibles (refrains aux lignes identiques), les lignes suivantes restent à placer après
    const gl = (i) => G + 0.01 * i / Math.max(1, m);
    for (let i = 1; i <= m; i++) { S[i][0] = S[i - 1][0] + gl(i); B[i][0] = 1 }
    for (let j = 1; j <= n; j++) { S[0][j] = 0; B[0][j] = 2 }
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      const d = S[i - 1][j - 1] + sim(L[i - 1].w, H[j - 1].w), u = S[i - 1][j] + gl(i), l = S[i][j - 1] + G;
      if (d >= u && d >= l) { S[i][j] = d; B[i][j] = 0 } else if (u >= l) { S[i][j] = u; B[i][j] = 1 } else { S[i][j] = l; B[i][j] = 2 }
    }
    let j = 0; for (let k = 1; k <= n; k++) if (S[m][k] > S[m][j]) j = k;
    let i = m; const at = new Array(m).fill(null), sc = new Array(m).fill(0);
    while (i > 0 && j > 0) { const b = B[i][j]; if (b === 0) { const v = sim(L[i - 1].w, H[j - 1].w); if (v > 0) { at[i - 1] = H[j - 1].t; sc[i - 1] = v } i--; j-- } else if (b === 1) i--; else j-- }
    // heure de chaque ligne : on part du mot reconnu le plus proche du début de la ligne, en reculant à la vitesse du chant ;
    // une ligne n'est retenue que si elle a 2 mots exacts d'au moins 3 lettres, ou 1 mot rare : exact d'au moins 4 lettres
    // (hors mots courants) ou presque exact d'au moins 7 lettres (« wandering » pour « wondering »)
    // (les petits mots « I », « a », « je » se retrouvent partout et faisaient accrocher des lignes au mauvais endroit)
    const cnt = lines.map((x) => Math.max(1, words(x).length)), byLine = lines.map(() => []);
    L.forEach((x, k) => {
      if (at[k] == null) return;
      const n = x.w.length, rare = !COMMON.has(x.w);
      if (sc[k] === 3 && n >= 3) byLine[x.li].push({ e: at[k] - x.p * rate, p: x.p, key: rare && n >= 4 });
      else if (sc[k] === 1 && n >= 7) byLine[x.li].push({ e: at[k] - x.p * rate, p: x.p, key: true, fuzzy: true });
    });
    let t = byLine.map((v) => {
      if (!(v.filter((m) => !m.fuzzy).length >= 2 || v.some((m) => m.key))) return null;
      const es = v.map((m) => m.e).sort((a, b) => a - b), med = es[(es.length - 1) >> 1];
      const ok = v.filter((m) => Math.abs(m.e - med) <= 1.5).sort((a, b) => a.p - b.p);
      return Math.max(0, (ok[0] || { e: med }).e);
    });
    // deux lignes identiques proches (refrain) : ce qui a été entendu va à la première, les suivantes seront placées après
    const same = lines.map((x) => words(x).join(' '));
    for (let q = 0; q < t.length; q++) {
      if (t[q] == null) continue;
      for (let p = Math.max(0, q - 3); p < q; p++) {
        let free = true; for (let k = p; k < q; k++) if (t[k] != null) free = false;
        if (free && same[p] === same[q]) { t[p] = t[q]; t[q] = null; break }
      }
    }
    // les heures doivent avancer : on garde la plus longue suite cohérente (une erreur isolée ne fait plus tout dérailler)
    const ids = t.map((x, k) => x != null ? k : -1).filter((k) => k >= 0), len = [], prv = [];
    ids.forEach((k, a) => { len[a] = 1; prv[a] = -1; for (let b = 0; b < a; b++) if (t[ids[b]] < t[k] - 0.2 && len[b] + 1 > len[a]) { len[a] = len[b] + 1; prv[a] = b } });
    const keep = new Set(); let best = -1; len.forEach((v, a) => { if (best < 0 || v > len[best]) best = a });
    for (let a = best; a >= 0; a = prv[a]) keep.add(ids[a]);
    t = t.map((x, k) => keep.has(k) ? x : null);
    const found = keep.size;
    let idx = t.map((x, k) => x != null ? k : -1).filter((k) => k >= 0);
    // l'IA n'a rien reconnu mais on sait où l'on chante : les lignes sont réparties sur les passages chantés
    if (!idx.length && segs) {
      t[0] = segs[0].a; idx = [0];
      if (t.length > 1) { let tot = 0; for (const g of segs) tot += g.b - g.a; let acc = 0, v = tot - cnt[t.length - 1] * 0.45; for (const g of segs) { const d = g.b - g.a; if (acc + d >= v) { t[t.length - 1] = g.a + Math.max(0, v - acc); break } acc += d } if (t[t.length - 1] > t[0]) idx.push(t.length - 1); else t[t.length - 1] = null }
    }
    if (!idx.length) return { lines: [], found: 0 };
    // temps « chanté » : les lignes pas entendues sont placées dans les passages où l'on chante, jamais pendant la musique seule
    const dur = Math.max(t[idx[idx.length - 1]] + 60, segs ? segs[segs.length - 1].b + 5 : 0);
    const V = (x) => { if (!segs) return x; let v = 0; for (const g of segs) { if (x <= g.a) break; v += Math.min(x, g.b) - g.a } return v };
    const Vi = (v) => { if (!segs) return v; let acc = 0; for (const g of segs) { const d = g.b - g.a; if (acc + d >= v) return g.a + (v - acc); acc += d } return segs[segs.length - 1].b + (v - acc) };
    const ps = 0.45;
    for (let k = idx[0] - 1; k >= 0; k--) t[k] = Math.max(0, Vi(Math.max(0, V(t[k + 1]) - cnt[k] * ps)));
    for (let a = 0; a < idx.length - 1; a++) {
      const p = idx[a], q = idx[a + 1]; if (q - p < 2) continue;
      const vp = V(t[p]), vq = V(t[q]); let tot = 0; for (let k = p; k < q; k++) tot += cnt[k];
      let acc = 0; for (let k = p + 1; k < q; k++) { acc += cnt[k - 1]; t[k] = Vi(vp + (vq - vp) * acc / tot) }
    }
    for (let k = idx[idx.length - 1] + 1; k < t.length; k++) t[k] = Math.min(dur, Vi(V(t[k - 1]) + cnt[k - 1] * ps));
    if (segs) {
      // une ligne qui tomberait juste avant une reprise du chant (ou dans un silence) commence à la reprise
      for (let k = 0; k < t.length; k++) {
        const o = segs.find((g) => g.a >= t[k] - 0.8 && g.a <= t[k] + (near(t[k], 0) ? 0.8 : 2.5));
        if (o && (k === 0 || o.a > t[k - 1] + 0.3) && (k === t.length - 1 || o.a < t[k + 1] - 0.3)) t[k] = o.a;
      }
    }
    for (let k = 1; k < t.length; k++) if (t[k] < t[k - 1] + 0.3) t[k] = t[k - 1] + 0.3;
    const out = [];
    lines.forEach((x, k) => {
      out.push({ t: Math.round(t[k] * 100) / 100, x });
      // fin de phrase avant un passage instrumental (≥ 3 s sans voix) : ligne vide, l'écran affiche ♪ et le compte à rebours
      if (segs) {
        const nt = k + 1 < t.length ? t[k + 1] : Infinity;
        const g = segs.filter((s) => s.a < nt && s.b > t[k]).pop();
        const e = g ? g.b : null;
        if (e != null && e > t[k] + 0.5 && nt - e >= 3) out.push({ t: Math.round((e + 0.3) * 100) / 100, x: '' });
      }
    });
    return { lines: out, found };
  }
  // tout le calage : écoute (travailleur caleur.js) puis alignement ; onProg(texte, 0-1)
  let worker = null;
  // isVoice : blob est la voix seule séparée par l'IA (on peut alors repérer les passages chantés)
  async function autoSync(blob, text, lang, onProg, isVoice) {
    const lines = plainLines(text);
    if (!lines.length) throw new Error('pas de paroles');
    onProg && onProg('Préparation de la chanson…', 0);
    const audio = await voice16k(blob), segs = isVoice ? vad(audio) : [];
    let heard;
    const fake = window.KARA_TEST && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.KARA_TEST.asr;
    if (fake) heard = await fake(audio, lang);
    else {
      if (!window.Worker || !/^https?:$/.test(location.protocol)) throw new Error('Le calage automatique a besoin de la version en ligne de l\'appli.');
      heard = await new Promise((ok, ko) => {
        if (!worker) worker = new Worker('caleur.js', { type: 'module' });
        worker.onmessage = (e) => {
          const d = e.data || {};
          if (d.type === 'load') onProg && onProg('Téléchargement de l\'IA (une seule fois)… ' + Math.round(d.p * 100) + ' %', d.p * 0.3);
          else if (d.type === 'step') onProg && onProg('L\'IA écoute la chanson… ' + Math.round(d.i / d.n * 100) + ' %', 0.3 + 0.7 * d.i / d.n);
          else if (d.type === 'done') ok(d.words || []);
          else if (d.type === 'error') { worker.terminate(); worker = null; ko(new Error(d.msg)) }
        };
        worker.onerror = (e) => { worker.terminate(); worker = null; ko(new Error(e.message || 'IA indisponible')) };
        worker.postMessage({ audio, lang }, [audio.buffer]);
      });
    }
    const res = align(lines, heard, segs);
    // rapport pour comprendre un mauvais calage (gardé avec la chanson, copiable depuis la fenêtre Paroles)
    const r2 = (x) => Math.round(x * 10) / 10;
    const report = 'Calage Kararoulette ' + new Date().toISOString().slice(0, 16) + ' · langue ' + (lang || '?') + ' · voix séparée ' + (isVoice ? 'oui' : 'non') + ' · ' + res.found + '/' + lines.length + ' lignes entendues\n'
      + 'CHANT : ' + segs.map((g) => r2(g.a) + '-' + r2(g.b)).join(' ') + '\n'
      + 'ENTENDU : ' + heard.map((h) => r2(h.t) + ' ' + String(h.w).trim()).join(' | ') + '\n'
      + 'RÉSULTAT :\n' + toLRC(res.lines);
    return { ...res, total: lines.length, heard: heard.length, segs, report };
  }

  return { store, align, vad, autoSync, voice16k, separate, wav16, parseLRC, toLRC, plainLines, hasTimes, lineAt, stretch, isMono, Player };
})();
