"""Fabrique deux kits de bruitages disco accordés sur la musique B (sol, ~117,5 bpm)."""
import sys, os, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
BPM = 117.45
B8 = 60 / BPM / 2      # croche
B16 = B8 / 2           # double croche
rng = np.random.default_rng(91)
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

def f(m): return 440 * 2 ** ((m - 69) / 12)
def T(d): return np.arange(int(d * SR)) / SR

def env(n, a=.005, d=.1, s=.6, r=.1, hold=None):
    """ADSR sur n échantillons (hold = durée avant relâchement)."""
    t = np.arange(n) / SR
    hold = n / SR - r if hold is None else hold
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    rel = np.clip((t - hold) / max(r, 1e-4), 0, 1)
    return e * (1 - rel) ** 2

def lp(x, fc, order=2):
    return sosfilt(butter(order, min(fc, SR / 2 - 100) / (SR / 2), 'low', output='sos'), x)
def hp(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), 'high', output='sos'), x)
def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo / (SR / 2), hi / (SR / 2)], 'band', output='sos'), x)

def sweep_lp(x, f0, f1, tau):
    """Filtre passe-bas dont la coupure va de f0 à f1 (exponentiel, constante tau) — par blocs."""
    out = np.zeros_like(x); blk = 256; zi = None
    for i in range(0, len(x), blk):
        t = i / SR
        fc = f1 + (f0 - f1) * np.exp(-t / tau)
        sos = butter(2, min(max(fc, 60), SR / 2 - 200) / (SR / 2), 'low', output='sos')
        if zi is None: zi = np.zeros((sos.shape[0], 2))
        out[i:i + blk], zi = sosfilt(sos, x[i:i + blk], zi=zi)
    return out

def saw(freq, d, detune=0.0):
    t = T(d); x = np.zeros_like(t); fr = freq * (1 + detune)
    n = 1
    while n * fr < 15000:
        x += np.sin(2 * np.pi * n * fr * t + rng.uniform(0, .2)) / n; n += 1
    return x * .6

def square(freq, d):
    t = T(d); x = np.zeros_like(t); n = 1
    while n * freq < 15000:
        x += np.sin(2 * np.pi * n * freq * t) / n; n += 2
    return x * .8

def fm(freq, d, ratio, index, idecay):
    t = T(d)
    I = index * np.exp(-t / idecay)
    return np.sin(2 * np.pi * freq * t + I * np.sin(2 * np.pi * freq * ratio * t))

def noise(d): return rng.uniform(-1, 1, int(d * SR))

# ---------- instruments ----------
def brass(m, d, bright=3500, vib=False, bend=0.0):
    x = sum(saw(f(m), d, dt) for dt in (-.006, 0, .007)) / 3
    if bend:  # chute de hauteur (wah triste) : rééchantillonnage simple
        t = T(d); ph = np.cumsum(f(m) * 2 ** (bend * t / d / 12)) / SR
        x = sum(np.sin(2 * np.pi * k * ph) / k for k in range(1, 25) if k * f(m) < 15000) * .6
    if vib:
        t = T(d); x = x * (1 + .15 * np.sin(2 * np.pi * 5.5 * t) * np.clip(t / .3, 0, 1))
    x = sweep_lp(x, 400, bright, .05) * .7 + sweep_lp(x, bright * 1.6, bright * .5, .25) * .3
    return x * env(len(x), a=.015, d=.12, s=.7, r=min(.12, d / 3))

def strings(m, d):
    x = sum(saw(f(m), d, dt) for dt in (-.01, -.003, .004, .011)) / 4
    x = lp(x, 4000)
    return x * env(len(x), a=.06, d=.3, s=.8, r=min(.3, d / 2))

def bell(m, d, idx=3.0):
    x = fm(f(m), d, 3.5, idx, .15) * .7 + fm(f(m) * 2, d, 1.41, 2, .08) * .2
    return x * np.exp(-T(d) / (d / 3))

def epiano(m, d):
    x = fm(f(m), d, 1.0, 2.2, .25) * .8 + fm(f(m), d, 14, .6, .02) * .15
    return x * np.exp(-T(d) / (d / 2.5)) * env(int(d * SR), a=.002, d=1, s=1, r=.05)

def pluck(m, d, damp=.996):
    n = int(d * SR); p = int(SR / f(m)); buf = rng.uniform(-1, 1, p); out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = damp * .5 * (buf[i % p] + buf[(i + 1) % p])
    return out

def lead(m, d, wah=False, bend=0.0):
    t = T(d); fr = f(m) * 2 ** (bend * t / d / 12)
    ph = np.cumsum(fr) / SR
    x = np.sign(np.sin(2 * np.pi * ph)) * .5 + np.sign(np.sin(2 * np.pi * ph * 1.005)) * .5
    x = lp(x, 9000)
    if wah:
        x = sum(sweep_lp(x[i:i + 1], 0, 0, 1) for i in [])  if False else x
        x = sweep_lp(x, 3000, 500, d / 3)
    else:
        x = sweep_lp(x, 6000, 2000, .1)
    return x * .5 * env(len(x), a=.004, d=.08, s=.6, r=min(.08, d / 3))

def blip(m, d, kind='sq'):
    t = T(d)
    x = square(f(m), d) * .5 if kind == 'sq' else np.sin(2 * np.pi * f(m) * t + 1.5 * np.sin(2 * np.pi * f(m) * 2 * t) * np.exp(-t / .02))
    return x * env(len(x), a=.002, d=.03, s=.3, r=.02)

# ---------- percussions ----------
def clap(d=.35):
    n = noise(d); e = np.zeros_like(n); t = T(d)
    for k, o in enumerate((0, .011, .022)):
        e += np.where(t >= o, np.exp(-(t - o) / .006), 0) * (t < o + .03)
    e += np.where(t >= .03, np.exp(-(t - .03) / .09), 0) * .7
    return bp(n * e, 900, 2600) * 1.6

def kick(d=.35):
    t = T(d); fr = 45 + 110 * np.exp(-t / .04)
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t / .12)

def hat(d=.08, open_=False):
    t = T(d); return hp(noise(d), 7000) * np.exp(-t / (.12 if open_ else .02)) * .6

def cowbell(d=.25):
    t = T(d); x = np.sign(np.sin(2 * np.pi * 540 * t)) + np.sign(np.sin(2 * np.pi * 800 * t))
    return bp(x, 500, 2500) * np.exp(-t / .07) * .25

def block(freq=1800, d=.06):
    t = T(d); return (np.sin(2 * np.pi * freq * t) + .5 * np.sin(2 * np.pi * freq * 2.7 * t)) * np.exp(-t / .012)

def cymbal(d=1.2):
    t = T(d); return hp(noise(d), 5000) * np.exp(-t / .45) * .35

def shimmer(d=1.0, top=96):
    out = np.zeros(int(d * SR))
    for i in range(18):
        m = rng.choice([79, 83, 86, 88, 91, 95, top]); s = rng.uniform(0, d * .7)
        b = bell(m, .35, 1.2) * .12
        a = int(s * SR); out[a:a + len(b)] += b[:len(out) - a]
    return out

# ---------- mixage ----------
def mix(d, parts):
    out = np.zeros(int(d * SR))
    for start, x, g in parts:
        a = int(start * SR); x = x[:max(0, len(out) - a)]; out[a:a + len(x)] += x * g
    return out

IR = None
def reverb(x, wet=.18, size=1.1):
    global IR
    if IR is None:
        t = T(size); IR = lp(noise(size), 6000) * np.exp(-t / (size / 5)); IR /= np.sqrt(np.sum(IR ** 2))
    y = fftconvolve(x, IR)[:len(x)]
    return x * (1 - wet) + y * wet * 1.2

def fin(x, name, tail=.04, pad=0.0):
    if pad: x = np.concatenate([x, np.zeros(int(pad * SR))])
    x = reverb(x)
    n = int(tail * SR); x[-n:] *= np.linspace(1, 0, n)
    x = x * (10 ** (-18 / 20) / (np.sqrt(np.mean(x ** 2)) + 1e-9))   # même volume perçu
    pk = np.max(np.abs(x))
    if pk > .89: x = x * .89 / pk
    st = np.stack([x, np.roll(x, 90) * .96 + x * .04], 1)   # léger élargissement
    wavfile.write(os.path.join(OUT, name + '.wav'), SR, (st * 32767).astype(np.int16))

def chord(fn, notes, d, **k): return sum(fn(m, d, **k) for m in notes) / len(notes) ** .7

# Notes : G4 = 67. Sol « neutre » (quinte) pour les sons de lancement, sol majeur pour la victoire.
G4, A4, Bb4, B4, C5, D5, F5, G5, B5, D6, G6 = 67, 69, 70, 71, 72, 74, 77, 79, 83, 86, 91

for kit in ('A', 'B'):
    C = kit == 'A'   # A = cuivres disco, B = synthé disco
    stab = (lambda ns, d: chord(brass, ns, d)) if C else (lambda ns, d: chord(lead, ns, d) * .8 + chord(epiano, ns, d) * .5)

    # 1. clac de lancement
    fin(mix(.6, [(0, kick(), .9), (0, clap(), .7), (0, stab([G4, D5, G5], .22), .8), (.0, hat(.3, True), .4)]), f'{kit}-clac')

    # 2. roue qui ralentit (démo 4,5 s) puis ding
    parts = []; t = 0; gap = .045; i = 0
    while t < 4.3:
        tick = block(1700 + (i % 2) * 200, .05) * .55 if C else pluck([G5, D5][i % 2], .08, .97) * .9
        parts.append((t, tick, 1)); t += gap; gap *= 1.075; i += 1
    fin(mix(4.6, parts), f'{kit}-roue')

    # 3. ding (arrêt de la roue)
    d = 1.4
    ding = mix(d, [(0, bell(D6, d), .55), (0, bell(G6, d), .45), (0, stab([G4, D5, G5], .25), .45 if C else .3), (0, cowbell(), .5 if C else 0)])
    fin(ding, f'{kit}-ding')

    # 4. bips du défilement des titres (démo : 14 bips qui ralentissent)
    parts = []; t = 0; notes = [G5, Bb4 + 12, C5 + 12, D6, F5 + 12, D6, C5 + 12, Bb4 + 12]
    for i in range(14):
        parts.append((t, blip(notes[i % 8], .07, 'sq' if C else 'fm'), .5)); t += .11 + i * .014
    fin(mix(t + .2, parts), f'{kit}-bips')

    # 5. ta-da (chanson révélée)
    d = 1.7
    if C:
        tada = mix(d, [(0, brass(D5, B16 * .9), .6), (B16, chord(brass, [G4, B4, D5, G5], 1.3, vib=True), .9),
                       (B16, clap(), .4), (B16, kick(), .7), (B16, cymbal(1.5), .8), (B16, strings(G5 + 12, 1.2), .25)])
    else:
        arp = [(i * B16 * .5, epiano(m, .3), .5) for i, m in enumerate([G4, B4, D5, G5])]
        tada = mix(d, arp + [(B16 * 2, chord(lead, [G4, B4, D5, G5], 1.2), .7), (B16 * 2, bell(G6, 1.4), .35),
                              (B16 * 2, kick(), .7), (B16 * 2, cymbal(1.5), .8), (B16 * 2, clap(), .4)])
    fin(tada, f'{kit}-tada')

    # 6. points gagnés (pièces : arpège brillant)
    d = 1.0
    ns = [G5, B5, D6, G6]
    pts = mix(d, [(i * .055, bell(m, .6, 1.5) if C else blip(m, .12, 'fm') * 1.4, .5) for i, m in enumerate(ns)] +
              [(.22, shimmer(.7), .6), (0, cowbell() if C else hat(), .35)])
    fin(pts, f'{kit}-points')

    # 7. joker (magique : glissando montant pentatonique)
    d = 1.6
    pent = [G4, A4, B4, D5, 76, G5, 81, B5, D6, 88, G6]
    gl = [(i * .045, pluck(m, .5, .995) * .6 if C else epiano(m, .4) * .6, 1) for i, m in enumerate(pent)]
    jk = mix(d, gl + [(.45, shimmer(1.1), .9), (.5, strings(G5, 1.0) if C else chord(lead, [G5, D6], .9) * .5, .3)])
    fin(jk, f'{kit}-joker')

    # 8. annonce d'un rebondissement (ta-ta … TAAA + roulement)
    d = 2.0
    roll = [(i * .04, clap(.12) * .35 + np.pad(hat(.05), (0, int(.12 * SR) - int(.05 * SR))) * .5, .5 + i * .03) for i in range(10)]
    motif = [(0.45, G4, B16 * .8), (0.45 + B16, G4, B16 * .8), (0.45 + B8 + B16, Bb4, B16 * .8), (0.45 + 2 * B8, C5, B16 * .8), (0.45 + 2 * B8 + B16, D5, 1.1)]
    m_parts = [(s, brass(m, dd, vib=dd > .5) if C else lead(m, dd), .8) for s, m, dd in motif]
    reb = mix(d, roll + m_parts + [(0.45 + 2 * B8 + B16, kick(), .7), (0.45 + 2 * B8 + B16, cymbal(1.4), .6)])
    fin(reb, f'{kit}-rebond', tail=.6, pad=.8)

    # 9. défi réussi (fanfare + claps en rythme)
    d = 2.4
    fan = [(0, D5, B16), (B16, G5, B16), (2 * B16, B5, B16), (3 * B16, D6, 1.5)]
    parts = [(s, brass(m, dd, vib=dd > .5) if C else lead(m, dd), .7) for s, m, dd in fan]
    parts += [(3 * B16, chord(brass if C else epiano, [G4, B4, D5], 1.6), .5)]
    parts += [(3 * B16 + k * B8 * 2, clap(), .45) for k in range(4)] + [(3 * B16, kick(), .7), (3 * B16, cymbal(1.8), .7)]
    fin(mix(d, parts), f'{kit}-reussi', tail=.6, pad=.8)

    # 10. défi raté (wah-wah gentil qui descend)
    d = 2.4
    fall = [(0, G4, .32), (.36, 66, .32), (.72, 65, .32), (1.08, 64, 1.3)]
    if C:
        parts = [(s, brass(m - 12, dd, bright=1400, vib=dd > .5, bend=-1.5 if dd > .5 else 0), .8) for s, m, dd in fall]
    else:
        parts = [(s, lead(m - 12, dd, wah=True, bend=-1.5 if dd > .5 else 0), .8) for s, m, dd in fall]
    fin(mix(d, parts), f'{kit}-rate', tail=.6, pad=.8)

# ---------- sons à l'unité (kit B) : déclenchés par le code au rythme exact de l'animation ----------
fin(mix(.25, [(0, pluck(G5, .2, .97) * .9, 1)]), 'B-tic-a', tail=.05)
fin(mix(.25, [(0, pluck(D5, .2, .97) * .9, 1)]), 'B-tic-b', tail=.05)
for k, m in enumerate([G5, Bb4 + 12, C5 + 12, D6]):
    fin(mix(.16, [(0, blip(m, .07, 'fm'), .5)]), f'B-bip-{k + 1}', tail=.03)

print('ok')
