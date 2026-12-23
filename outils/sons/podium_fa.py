"""Groove B transposé en fa (un ton plus bas) pour s'accorder avec la fanfare.
Usage : python podium_fa.py <dossier_sortie>"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1]
src = open(os.path.join(HERE, 'podium.py'), encoding='utf-8').read()
src = src.split('# --- Groove avant le tambour')[0]
g = {'__name__': 'podlib', '__file__': os.path.join(HERE, 'podium.py')}
sys.argv = [sys.argv[0], out]
exec(compile(src, 'podium.py', 'exec'), g)
T = -2
GM7, C7 = [53, 56, 60, 63], [53, 58, 62, 68]          # Fm7 | Bb7
G_CH = [GM7, GM7, C7, C7]; G_ROOT = [29, 29, 34, 34]
drums, bassline, stabs, pads, hat, loop_render = (g[k] for k in ('drums', 'bassline', 'stabs', 'pads', 'hat', 'loop_render'))
BAR, B8 = g['BAR'], g['B8']
def groove_b():
    p = drums(4, claps=True) + bassline(G_ROOT) + stabs(G_CH, vol=.3) + pads(G_CH, .18)
    t0 = 3 * BAR
    p += [(t0 + k * B8 / 2, hat(.04), .35) for k in range(16)]
    return p
loop_render('podium-groove-B-fa', 4, groove_b)
