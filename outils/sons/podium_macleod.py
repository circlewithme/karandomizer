"""Sons du podium (#91, version S6) : « Who Likes to Party » de Kevin MacLeod (CC BY 4.0) et applaudissements.

Usage : python outils/sons/podium_macleod.py <who-likes-to-party.mp3> <foule1.mp3> <foule2.mp3> <dossier_sortie>

Produit dans <dossier_sortie> :
  - podium-groove.flac : couplet, 8 mesures (16.689 s → 33.099 s), boucle avec fondu enchaîné de 20 ms ;
  - podium-fete.flac   : refrain, 8 mesures (33.099 s → 49.509 s), même méthode ;
  - applaudissements-1.mp3, applaudissements-2.mp3, ovation.mp3 : Freesound 221567 / 221568 (AlaskaRobotics, CC0).

Tempo vérifié par analyse d'attaques : 117 bpm exactement (une mesure = 4 × 60 / 117 = 2,05128 s),
premier temps du couplet à 16,689 s (attaque après le silence, motif de 4 mesures identique),
refrain 8 mesures plus loin à 33,099 s. Les deux boucles sont normalisées à -18 LUFS intégré,
crête vraie ≤ -1,5 dBTP. Tout passe par ffmpeg (décodage, mesure ebur128, encodage) ; seul le
fondu enchaîné et le gain sont calculés en numpy.
"""
import re, subprocess, sys
import numpy as np

SR = 44100
BPM = 117.0
START = 16.689                    # premier temps du couplet (s)
BAR = 4 * 60 / BPM                # 2,05128 s
LOOP = 8 * BAR                    # 16,41026 s = 32 temps
XFADE = 0.020                     # fondu enchaîné à la jonction de la boucle (s)
LOOP_LUFS = -18.0
MAX_PEAK = -1.5                   # dBTP


def ff(args, data=None):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-loglevel', 'error'] + args,
                       input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode != 0:
        sys.exit('ffmpeg a echoue : ' + r.stderr.decode('utf-8', 'replace'))
    return r


def decode(path):
    """Stéréo 44,1 kHz, flottants 32 bits."""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', path,
                        '-ac', '2', '-ar', str(SR), '-f', 'f32le', 'pipe:1'],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode != 0:
        sys.exit('ffmpeg ne peut pas lire ' + path + ' : ' + r.stderr.decode('utf-8', 'replace'))
    return np.frombuffer(r.stdout, dtype=np.float32).reshape(-1, 2).astype(np.float64)


def measure(x):
    """Niveau intégré (LUFS) et crête vraie (dBTP) par ebur128 de ffmpeg."""
    raw = x.astype(np.float32).tobytes()
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2',
                        '-i', 'pipe:0', '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'],
                       input=raw, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    txt = r.stderr.decode('utf-8', 'replace')
    i = re.findall(r'I:\s+(-?[0-9.]+) LUFS', txt)
    pk = re.findall(r'Peak:\s+(-?[0-9.]+) dBFS', txt)
    if not i or not pk:
        sys.exit('mesure ebur128 illisible :\n' + txt[-800:])
    return float(i[-1]), float(pk[-1])


def write_flac(x, path):
    ff(['-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0',
        '-c:a', 'flac', '-sample_fmt', 's16', path], data=x.astype(np.float32).tobytes())


def write_mp3(x, path):
    ff(['-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0',
        '-c:a', 'libmp3lame', '-b:a', '128k', path], data=x.astype(np.float32).tobytes())


def gain_pour(x, cible_lufs, plafond=MAX_PEAK):
    lufs, peak = measure(x)
    g = cible_lufs - lufs
    if peak + g > plafond:
        g = plafond - peak
    return 10 ** (g / 20), lufs, peak


def boucle(src, debut, nom, outdir):
    n0 = int(round(debut * SR))
    n1 = int(round((debut + LOOP) * SR))
    xf = int(round(XFADE * SR))
    loop = src[n0:n1].copy()
    tail = src[n1:n1 + xf]
    if len(tail) < xf:
        sys.exit('source trop courte pour ' + nom)
    w = np.linspace(0.0, 1.0, xf)[:, None]
    # le début reçoit la suite naturelle de la fin : la jonction boucle → début est continue
    loop[:xf] = loop[:xf] * np.sqrt(w) + tail * np.sqrt(1 - w)
    g, lufs, peak = gain_pour(loop, LOOP_LUFS)
    out = loop * g
    lufs2, peak2 = measure(out)
    write_flac(out, outdir + '/' + nom)
    print(f'{nom} : {len(loop) / SR:.4f} s (8 mesures), source {lufs:.1f} LUFS / {peak:.1f} dBTP -> '
          f'{lufs2:.1f} LUFS / {peak2:.1f} dBTP (gain {20 * np.log10(g):+.2f} dB)')


def applaudissements(src, duree, fondu, cible_lufs, nom, outdir):
    n = int(round(duree * SR))
    x = src[:n].copy()
    if len(x) < n:
        sys.exit('source trop courte pour ' + nom)
    nf = int(round(fondu * SR))
    # fondu de sortie linéaire qui s’achève à la fin de l’extrait
    x[n - nf:] *= np.linspace(1.0, 0.0, nf)[:, None]
    g, lufs, peak = gain_pour(x, cible_lufs)
    out = x * g
    lufs2, peak2 = measure(out)
    write_mp3(out, outdir + '/' + nom)
    print(f'{nom} : {duree:.1f} s (fondu {fondu:.1f} s), source {lufs:.1f} LUFS / {peak:.1f} dBTP -> '
          f'{lufs2:.1f} LUFS / {peak2:.1f} dBTP (gain {20 * np.log10(g):+.2f} dB)')


def main():
    if len(sys.argv) != 5:
        sys.exit('Usage : python outils/sons/podium_macleod.py <who-likes-to-party.mp3> <foule1.mp3> <foule2.mp3> <dossier_sortie>')
    macleod, foule1, foule2, outdir = sys.argv[1:5]
    km = decode(macleod)
    boucle(km, START, 'podium-groove.flac', outdir)
    boucle(km, START + LOOP, 'podium-fete.flac', outdir)
    f1, f2 = decode(foule1), decode(foule2)
    applaudissements(f1, 5.0, 1.5, -22.0, 'applaudissements-1.mp3', outdir)
    applaudissements(f2, 6.0, 1.5, -20.0, 'applaudissements-2.mp3', outdir)
    applaudissements(f2, 14.0, 5.0, -20.0, 'ovation.mp3', outdir)


if __name__ == '__main__':
    main()
