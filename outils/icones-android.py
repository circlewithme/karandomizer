# Régénère les icônes, l'écran de démarrage et la bannière TV de l'appli Android
# à partir des logos du dossier logo/.   Lancer :  python3 outils/icones-android.py
import os
from PIL import Image
R = 'android-app/android/app/src/main/res'
MAG = (212, 20, 90); PLUM = (20, 10, 18)
icone = Image.open('logo/kararoulette-icone-1024.png').convert('RGB')
marque = Image.open('logo/kararoulette-micro-de-transparent.png').convert('RGBA')
horiz = Image.open('logo/kararoulette-logo-horizontal.png').convert('RGB')
legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
fg = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
for d, s in legacy.items():
    p = f'{R}/mipmap-{d}/'
    icone.resize((s, s), Image.LANCZOS).save(p + 'ic_launcher.png')
    icone.resize((s, s), Image.LANCZOS).save(p + 'ic_launcher_round.png')
    f = fg[d]; c = Image.new('RGBA', (f, f), (0, 0, 0, 0))
    m = marque.resize((int(f * .62), int(f * .62)), Image.LANCZOS)
    c.paste(m, ((f - m.width) // 2, (f - m.height) // 2), m)
    c.save(p + 'ic_launcher_foreground.png')
open(f'{R}/values/ic_launcher_background.xml', 'w').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#D4145A</color>\n</resources>\n')
# écran de démarrage : fond prune + logo au centre (mêmes tailles que les fichiers d'origine)
for root, _, files in os.walk(R):
    for fn in files:
        if fn == 'splash.png':
            path = os.path.join(root, fn); w, h = Image.open(path).size
            im = Image.new('RGB', (w, h), PLUM); k = int(min(w, h) * .38)
            m = marque.resize((k, k), Image.LANCZOS); im.paste(m, ((w - k) // 2, (h - k) // 2), m); im.save(path)
# bannière Android TV (320x180 dp, xhdpi = 640x360) : fond dégradé plein cadre (comme l'icône),
# logo horizontal dont le texte sombre devient blanc et le slogan jaune
os.makedirs(f'{R}/drawable-xhdpi', exist_ok=True)
W, H = 640, 360
bg = Image.new('RGB', (W, H)); px = bg.load()
for y in range(H):
    for x in range(W):
        t = (x / W * .55 + y / H * .45)                     # dégradé diagonal magenta -> prune
        r = int(233 + (142 - 233) * t); g = int(30 + (14 - 30) * t); bl = int(110 + (68 - 110) * t)
        d = ((x - W * .5) ** 2 + (y - H * .5) ** 2) ** .5 / (W * .6)   # halo doré léger au centre
        k = max(0, 1 - d) ** 2 * .22
        px[x, y] = (int(r + (255 - r) * k), int(g + (210 - g) * k), int(bl + (63 - bl) * k))
# micro-dé au-dessus, « KARAROULETTE » en blanc dessous, sans slogan (illisible en petit) : lisible de loin comme les autres vignettes
lg = Image.open('logo/kararoulette-logo-horizontal-transparent.png').convert('RGBA')
titre = lg.crop((650, 250, lg.width, 420)); pt = titre.load()
for y in range(titre.height):
    for x in range(titre.width):
        r, g, bl, a = pt[x, y]
        if a and r < 110 and g < 60: pt[x, y] = (255, 255, 255, a)
titre = titre.crop(titre.getbbox())
titre = titre.resize((520, int(titre.height * 520 / titre.width)), Image.LANCZOS)
mic = marque.crop(marque.getbbox()); mh = 205
mic = mic.resize((int(mic.width * mh / mic.height), mh), Image.LANCZOS)
total = mh + 22 + titre.height; top = (H - total) // 2
bg.paste(mic, ((W - mic.width) // 2, top), mic)
bg.paste(titre, ((W - titre.width) // 2, top + mh + 22), titre)
bg.save(f'{R}/drawable-xhdpi/banner.png')
print('ok')
