"""Nouveaux bruitages (kit B synthé disco) : carte défi, dernier tour, choix dans les annonces, entrées 3e/2e du podium.
Deux variantes de chaque. Usage : python sons2.py <dossier_sortie>"""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
src = open(os.path.join(HERE, 'kit.py'), encoding='utf-8').read().split("for kit in ('A', 'B'):")[0]
g = {'__name__': 'kitlib'}
sys.argv = [sys.argv[0], OUT]
exec(compile(src, 'kit.py', 'exec'), g)
globals().update({k: v for k, v in g.items() if not k.startswith('__')})

def rise(d, f0=300, f1=6000):
    """Souffle filtré qui monte (whoosh)."""
    x = noise(d); out = np.zeros_like(x); blk = 256; zi = None
    from scipy.signal import butter, sosfilt
    for i in range(0, len(x), blk):
        p = i / len(x); fc = f0 * (f1 / f0) ** p
        sos = butter(2, [max(fc * .7, 40) / (SR / 2), min(fc * 1.4, SR / 2 - 200) / (SR / 2)], 'band', output='sos')
        if zi is None: zi = np.zeros((sos.shape[0], 2))
        out[i:i + blk], zi = sosfilt(sos, x[i:i + blk], zi=zi)
    return out * np.linspace(.2, 1, len(out)) ** 2 * 1.5

# ---- 1. Carte du défi (sol) ----
# A « projecteur » : souffle qui monte puis accord sol suspendu (lead + piano) + cymbale
d = 1.8
fin(mix(d, [(0, rise(.55), .5), (.55, chord(lead, [G4, C5, D5, G5], 1.0), .6), (.55, chord(epiano, [G4, C5, D5], 1.0), .4),
            (.55, kick(), .8), (.55, clap(), .4), (.55, cymbal(1.2), .6), (.55, bell(G6, 1.0), .25)]), 'defi-carte-A', tail=.4, pad=.4)
# B « à toi de jouer » : trois coups de lead qui montent (sol, si bémol, do… ré tenu) façon générique télé
mot = [(0, G4, B16 * .8), (B8, Bb4, B16 * .8), (2 * B8, C5, B16 * .8), (3 * B8, D5, .9)]
p = [(s, lead(m, dd), .7) for s, m, dd in mot] + [(s, kick(), .6) for s, _, _ in mot]
p += [(3 * B8, chord(epiano, [G4, Bb4, D5], .9), .45), (3 * B8, cymbal(1.0), .5), (3 * B8, clap(), .4)]
fin(mix(1.9, p), 'defi-carte-B', tail=.4, pad=.4)

# ---- 2. Dernier tour (sol) ----
# A « compte à rebours » : 3 bips qui montent + accord final avec cloche
p = [(i * .28, blip(m, .12, 'fm') * 1.3, .6) for i, m in enumerate([G5, B5, D6])]
p += [(i * .28, cowbell(), .3) for i in range(3)]
p += [(.84, chord(lead, [G4, B4, D5, G5], .9), .6), (.84, bell(G6, 1.0), .35), (.84, kick(), .8), (.84, cymbal(1.2), .6), (.84, clap(), .45)]
fin(mix(2.0, p), 'dernier-tour-A', tail=.4, pad=.4)
# B « dernière ligne droite » : roulement de claps qui accélère + stab
p = []; t = 0; gap = .16
while t < .8: p.append((t, clap(.12) * .5 + np.pad(hat(.05), (0, int(.12 * SR) - int(.05 * SR))) * .5, .5 + t * .5)); t += gap; gap *= .82
p += [(.85, chord(lead, [G4, D5, G5], .25), .7), (.85 + B8, chord(lead, [G4, D5, G5], .9), .7), (.85 + B8, chord(epiano, [B4, D5, G5], .9), .4),
      (.85, kick(), .8), (.85 + B8, kick(), .8), (.85 + B8, cymbal(1.2), .6)]
fin(mix(2.2, p), 'dernier-tour-B', tail=.4, pad=.4)

# ---- 3. Choix dans une annonce (cadeau, blind test, vol) : court ----
# A « ding-ding » : deux notes de piano + cloche
fin(mix(.8, [(0, epiano(D5, .4), .6), (.07, epiano(G5, .6), .6), (.07, bell(D6, .6, 1.5), .25), (.07, hat(), .3)]), 'choix-A', tail=.2)
# B « blip validé » : blip FM montant + petit claquement
fin(mix(.7, [(0, blip(D5 + 12, .07, 'fm'), .6), (.06, blip(G5 + 12, .14, 'fm'), .7), (.06, clap(.2), .25), (.06, bell(G6, .5, 1.0), .15)]), 'choix-B', tail=.2)

# ---- 4. Entrée du 3e et du 2e sur le podium (fa, comme la musique du podium) ----
F4, A4_, C5_, F5_, A5_, C6_ = 65, 69, 72, 77, 81, 84
def entree(notes, top, name, variante):
    if variante == 'A':   # souffle + accord stab + cloche
        p = [(0, rise(.45, 400, 7000), .45), (.45, chord(lead, notes, .5), .6), (.45, chord(epiano, notes, .6), .4),
             (.45, kick(), .8), (.45, clap(), .4), (.45, bell(top, .9), .3), (.45, cymbal(1.0), .35)]
    else:                 # arpège de piano qui monte + stab
        arp = [(i * B16 * .6, epiano(m, .3), .5) for i, m in enumerate(notes)]
        s = len(notes) * B16 * .6
        p = arp + [(s, chord(lead, notes, .45), .6), (s, kick(), .8), (s, clap(), .4), (s, bell(top, .8), .3)]
    fin(mix(1.6, p), name, tail=.3, pad=.2)
for v in 'AB':
    entree([F4, A4_, C5_], C6_, f'podium-3e-{v}', v)               # fa majeur
    entree([A4_, C5_, F5_], F5_ + 12, f'podium-2e-{v}', v)          # même accord, plus haut
print('ok')
