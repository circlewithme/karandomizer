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

  /* ---------- lecteur ---------- */
  class Player {
    constructor() { this.ctx = null; this.orig = null; this.buf = null; this.f = 1; this.r = 1; this.pitch = 0; this.speed = 1; this.voice = 1; this.pos = 0; this.playing = false; this.src = null; this.token = 0; this.cache = null; this.onend = null }
    async load(blob) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Ce navigateur ne sait pas lire la musique ici.');
      if (!this.ctx) { this.ctx = new AC(); this.graph() }
      this.stopSrc();
      const data = await blob.arrayBuffer();
      this.orig = await new Promise((ok, ko) => { const p = this.ctx.decodeAudioData(data, ok, ko); if (p && p.then) p.then(ok, ko) });
      this.buf = this.orig; this.f = 1; this.r = 1; this.pitch = 0; this.speed = 1; this.pos = 0; this.cache = null;
      this.mono = isMono(this.orig);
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
      this.inp = inp; this.gv = gv; this.gk = gk; this.master = master;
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
      s.onended = () => { if (this.src !== s) return; this.src = null; this.playing = false; this.pos = this.duration(); if (this.onend) this.onend() };
      this.src = s; this.playing = true;
    }
    stopSrc() { const s = this.src; this.src = null; this.playing = false; if (s) { s.onended = null; try { s.stop() } catch (e) {} s.disconnect() } }
    pause() { if (!this.playing) return; this.pos = this.time(); this.stopSrc() }
    toggle() { this.playing ? this.pause() : this.play() }
    seek(t) { const was = this.playing; this.pos = this.time(); this.stopSrc(); this.pos = Math.max(0, Math.min(this.duration(), t)); if (was) this.play() }
    // v = 1 : voix d'origine ; v = 0 : voix retirée
    setVoice(v) {
      this.voice = v; if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.gv.gain.setTargetAtTime(v, now, 0.03); this.gk.gain.setTargetAtTime(1 - v, now, 0.03);
    }
    // pitch en demi-tons, speed en rapport (1 = normal) ; renvoie une promesse terminée quand le son est prêt
    async setTune(pitch, speed, onProg) {
      if (!this.orig) return false;
      const tok = ++this.token, r = Math.pow(2, pitch / 12), f = r / speed;
      let buf = this.orig;
      if (Math.abs(f - 1) > 1e-3) {
        if (this.cache && Math.abs(this.cache.f - f) < 1e-6) buf = this.cache.buf;
        else {
          buf = await stretch(this.ctx, this.orig, f, onProg, () => tok === this.token);
          if (!buf) return false;
          this.cache = { f, buf };
        }
      }
      if (tok !== this.token) return false;
      const was = this.playing, t = this.time();
      this.stopSrc();
      this.buf = buf; this.f = f; this.r = r; this.pitch = pitch; this.speed = speed; this.pos = t;
      if (was) this.play();
      return true;
    }
    close() { this.token++; this.stopSrc(); this.orig = this.buf = this.cache = null; this.pos = 0; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend() }
  }

  return { store, parseLRC, toLRC, plainLines, hasTimes, lineAt, stretch, isMono, Player };
})();
