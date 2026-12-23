"""Découpe la musique B en boucle de 32 mesures (117,45 bpm) avec un fondu enchaîné à la jonction."""
import sys, numpy as np, librosa
from scipy.io import wavfile
src, dst = sys.argv[1], sys.argv[2]
y, sr = librosa.load(src, sr=44100, mono=False)
bar = 4 * 60 / 117.45
start = 2.02
n0, n1 = int(start * sr), int((start + 32 * bar) * sr)
xf = int(.08 * sr)
loop = y[:, n0:n1].copy()
tail = y[:, n1:n1 + xf]
w = np.linspace(0, 1, xf)
# le début de la boucle reçoit la suite naturelle de la fin : la jonction ne s'entend pas
loop[:, :xf] = loop[:, :xf] * np.sqrt(w) + tail * np.sqrt(1 - w)
pk = np.max(np.abs(loop)); loop = loop / pk * .89
wavfile.write(dst, sr, (loop.T * 32767).astype(np.int16))
print('boucle', round(loop.shape[1] / sr, 2), 's')
