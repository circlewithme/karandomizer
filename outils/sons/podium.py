"""Musiques du podium (kit B synthé disco, 117,45 bpm) : groove avant le tambour (sol) et fête après la fanfare (fa).
Usage : python podium.py <dossier_sortie>  — réutilise les instruments de kit.py (même dossier)."""
import os, sys, numpy as np
from scipy.io import wavfile
HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = sys.argv[1]
os.makedirs(OUTDIR, exist_ok=True)
src = open(os.path.join(HERE, 'kit.py'), encoding='utf-8').read()
src = src.split("for kit in ('A', 'B'):")[0]          # seulement les instruments, pas la fabrication des bruitages
g = {'__name__': 'kitlib'}
sys.argv = [sys.argv[0], os.path.join(OUTDIR, '_tmp')]
exec(compile(src, 'kit.py', 'exec'), g)
SR, B8 = g['SR'], g['B8']
BEAT = B8 * 2; BAR = BEAT * 4
f, saw, lp, epiano, strings, lead, clap, kick, hat, cowbell, reverb, mix = (g[k] for k in
    ('f', 'saw', 'lp', 'epiano', 'strings', 'lead', 'clap', 'kick', 'hat', 'cowbell', 'reverb', 'mix'))
env = g['env']

def bass(m, d):
    x = saw(f(m), d) * .7 + np.sin(2 * np.pi * f(m) * np.arange(int(d * SR)) / SR) * .5
    x = lp(x, 900)
    return x * env(len(x), a=.004, d=.08, s=.55, r=.04)

def chord(fn, notes, d, **k):
    return sum(fn(m, d, **k) for m in notes) / len(notes) ** .7

def drums(nbars, claps=True, cow=False, open_hat=True):
    p = []
    for b in range(nbars):
        t0 = b * BAR
        for k in range(4):
            p.append((t0 + k * BEAT, kick(.3), .9))
            p.append((t0 + k * BEAT + B8, hat(.06), .55))
            if claps and k in (1, 3): p.append((t0 + k * BEAT, clap(), .45))
            if cow and k in (0, 2): p.append((t0 + k * BEAT + B8 * 1.5, cowbell(), .35))
        if open_hat: p.append((t0 + 3 * BEAT + B8, hat(.25, True), .45))
    return p

def bassline(roots, per_bar=1):
    p = []
    for i, r in enumerate(roots):
        t0 = i * BAR / per_bar
        for k in range(int(8 / per_bar)):
            m = r if k % 2 == 0 else r + 12
            p.append((t0 + k * B8, bass(m, B8 * .9), .7))
    return p

def stabs(chords_, fn=epiano, vol=.35, per_bar=1):
    p = []
    for i, ch in enumerate(chords_):
        t0 = i * BAR / per_bar
        for k in range(int(4 / per_bar)):
            p.append((t0 + k * BEAT + B8, chord(fn, ch, B8 * .8), vol))
    return p

def pads(chords_, vol=.22):
    return [(i * BAR, chord(strings, ch, BAR * 1.02), vol) for i, ch in enumerate(chords_)]

def loop_render(name, nbars, parts_fn):
    """Rend 3 cycles et garde celui du milieu : la boucle reste continue (queues de réverbération comprises)."""
    L = nbars * BAR
    parts = []
    for c in range(3):
        parts += [(t + c * L, x, v) for t, x, v in parts_fn()]
    full = reverb(mix(3 * L + 1.5, parts), wet=.15)
    a, b = int(L * SR), int(2 * L * SR)
    x = full[a:b]
    x = x * (10 ** (-18 / 20) / (np.sqrt(np.mean(x ** 2)) + 1e-9))
    pk = np.max(np.abs(x))
    if pk > .89: x = x * .89 / pk
    st = np.stack([x, np.roll(x, 90) * .96 + x * .04], 1)
    wavfile.write(os.path.join(OUTDIR, name + '.wav'), SR, (st * 32767).astype(np.int16))
    print(name, round(L, 2), 's')

# --- Groove avant le tambour : sol dorien, Gm7 | Gm7 | C7 | C7 (comme la musique de menu) ---
GM7, C7 = [55, 58, 62, 65], [55, 60, 64, 70]
G_CH = [GM7, GM7, C7, C7]; G_ROOT = [31, 31, 36, 36]
loop_render('podium-groove-A', 4, lambda: drums(4, claps=False, open_hat=False) + bassline(G_ROOT) + stabs(G_CH, vol=.3))
def groove_b():
    p = drums(4, claps=True) + bassline(G_ROOT) + stabs(G_CH, vol=.3) + pads(G_CH, .18)
    # petite montée : charleston en doubles croches sur la dernière mesure
    t0 = 3 * BAR
    p += [(t0 + k * B8 / 2, hat(.04), .35) for k in range(16)]
    return p
loop_render('podium-groove-B', 4, groove_b)

# --- Fête après la fanfare : fa majeur, F | Dm | Bb | C (x2) ---
FM, DM, BB, CM = [60, 65, 69, 72], [62, 65, 69, 74], [62, 65, 70, 74], [60, 64, 67, 72]
F_CH = [FM, DM, BB, CM] * 2; F_ROOT = [29, 26, 34, 36] * 2
loop_render('podium-fete-A', 8, lambda: drums(8) + bassline(F_ROOT) + stabs(F_CH, vol=.3) + pads(F_CH, .22))
HOOK = [(0, 72, 1), (1, 69, 1), (2, 72, 1), (3, 77, 3),          # mesure F
        (8, 74, 1), (9, 69, 1), (10, 74, 1), (11, 77, 3),        # mesure Dm
        (16, 74, 1), (17, 70, 1), (18, 74, 1), (19, 77, 3),      # mesure Bb
        (24, 76, 2), (26, 74, 2), (28, 72, 2), (30, 67, 2)]      # mesure C
def fete_b():
    p = drums(8, cow=True) + bassline(F_ROOT) + stabs(F_CH, vol=.28) + pads(F_CH, .2)
    for rep in (0, 1):
        p += [((rep * 32 + s) * B8, lead(m, d * B8 * .9), .32) for s, m, d in HOOK]
    return p
loop_render('podium-fete-B', 8, fete_b)
