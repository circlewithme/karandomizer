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
# bannière Android TV (320x180 dp, xhdpi = 640x360)
os.makedirs(f'{R}/drawable-xhdpi', exist_ok=True)
b = Image.new('RGB', (640, 360), MAG); h = horiz.resize((560, int(560 * horiz.height / horiz.width)), Image.LANCZOS)
b.paste(h, (40, (360 - h.height) // 2)); b.save(f'{R}/drawable-xhdpi/banner.png')
print('ok')
