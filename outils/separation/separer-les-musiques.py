#!/usr/bin/env python3
"""Separer la voix et la musique de toutes les chansons d'un dossier, en une fois.

Pourquoi ce programme : il traite tout un dossier sans le navigateur. ATTENTION : mesure sur ce
PC (carte AMD), DirectML est plus lent que le WebGPU du navigateur — environ 29 s pour une chanson de
3 min 47, contre 25 s dans l'appli pour 3 min 30. Le gain (3 a 5 fois) n'existe que sur une carte
NVIDIA (CUDA). Voir LISEZ-MOI.txt.

Ce qu'il produit, a cote de chaque fichier :
    Artiste - Titre (Instrumental).mp3    la musique seule
    Artiste - Titre (Voix).mp3            la voix seule
L'appli reconnait ces deux fichiers, les associe a la bonne chanson, et vous retrouvez
<< Voix : Avec / Guide / Sans >> dans le karaoke maison, sans rien calculer.

Usage :
    python separer-les-musiques.py                 (dossier « Musique » a cote du depot)
    python separer-les-musiques.py -Dossier "D:\\Musique"
    python separer-les-musiques.py -Refaire        (refait meme si les fichiers existent deja)
    python separer-les-musiques.py -Modele Kim_Vocal_2.onnx

Il faut, une seule fois :  python -m pip install --upgrade "audio-separator[dml]"
(ou "audio-separator[cpu]" si la carte graphique n'est pas reconnue ; c'est plus lent.)
"""

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

RACINE = Path(__file__).resolve().parents[2]
EXT = {".mp3", ".m4a", ".flac", ".wav", ".ogg", ".opus", ".aac"}
MODEL_DEF = "UVR-MDX-NET-Voc_FT.onnx"   # le meme modele que l'appli : voix et choeurs retires
MARQUES = ("instrumental", "vocals", "voix")   # fichiers deja separes : on n'y touche pas
MODELES = RACINE / "outils" / "separation" / "modeles"   # ou le modele est telecharge une fois


def cli():
    """Comment lancer audio-separator : son petit programme, sinon le module Python."""
    exe = Path(sys.executable).parent / "Scripts" / "audio-separator.exe"
    if exe.exists():
        return [str(exe)]
    return [sys.executable, "-c", "from audio_separator.utils.cli import main; main()"]


def dit(txt=""):
    print(txt, flush=True)


def titres(dossier):
    """Les fichiers de musique a separer, dans l'ordre alphabetique."""
    if not dossier.is_dir():
        return []
    out = []
    for f in sorted(dossier.iterdir()):
        if not f.is_file() or f.suffix.lower() not in EXT:
            continue
        bas = f.stem.lower()
        if any(m in bas for m in MARQUES):
            continue
        out.append(f)
    return out


def sorties(src):
    return src.with_name(src.stem + " (Instrumental).mp3"), src.with_name(src.stem + " (Voix).mp3")


def gpu():
    """Quelle carte graphique, s'il y en a une utilisable, et comment la lui dire."""
    try:
        import onnxruntime as ort
    except Exception:
        return "programme de calcul absent", [], ""
    try:
        provs = list(ort.get_available_providers())
    except Exception:
        provs = []
    ver = getattr(ort, "__version__", "?")
    if "DmlExecutionProvider" in provs:
        return "carte graphique (DirectML)", ["--use_directml"], ver + " " + " ".join(provs)
    if "CUDAExecutionProvider" in provs:
        return "carte graphique (CUDA)", [], ver + " " + " ".join(provs)
    return "processeur", [], ver + " " + " ".join(provs)


def separes(tmp):
    """Retrouve les deux fichiers ecrits par audio-separator (leurs noms varient selon la version)."""
    inst = voc = None
    for f in tmp.iterdir():
        b = f.name.lower()
        if "instrumental" in b and inst is None:
            inst = f
        elif ("vocal" in b or "voix" in b) and voc is None:
            voc = f
    return inst, voc


def une_chanson(src, modele, dml, refaire, i, n, t0):
    inst, voc = sorties(src)
    if not refaire and inst.exists() and voc.exists():
        dit("[%d/%d] deja fait : %s" % (i, n, src.name))
        return 0, "deja"
    dit("[%d/%d] %s" % (i, n, src.name))
    debut = time.time()
    tmp = Path(tempfile.mkdtemp(prefix="kara-"))
    try:
        cmd = cli() + [str(src), "-m", modele,
               "--output_dir", str(tmp), "--output_format", "mp3", "--output_bitrate", "256k",
               "--model_file_dir", str(MODELES),
               # les memes reglages que l'appli : 20 % de recouvrement entre tranches
               "--mdx_overlap", "0.2", "--mdx_segment_size", "256", "--mdx_hop_length", "1024"] + dml
        r = subprocess.run(cmd, env=ENV)
        if r.returncode != 0:
            dit("    echec (code %d) : fichier laisse de cote" % r.returncode)
            return 1, "echec"
        a, b = separes(tmp)
        if not a or not b:
            dit("    l'IA n'a pas produit deux fichiers : fichier laisse de cote")
            return 1, "echec"
        shutil.move(str(a), str(inst))
        shutil.move(str(b), str(voc))
        d = time.time() - debut
        faits = i - 1
        reste = (time.time() - t0) / max(faits, 1) * (n - i) if faits > 0 else 0
        dit("    ok en %d s%s" % (round(d), ("  (reste environ %d min)" % round(reste / 60)) if reste > 90 else ""))
        return 0, "fait"
    except FileNotFoundError:
        dit("    audio-separator n'est pas installe (voir le LISEZ-MOI)")
        return 2, "absent"
    except Exception as e:                                  # noqa: BLE001 - on continue avec le suivant
        dit("    echec (%s) : fichier laisse de cote" % e)
        return 1, "echec"
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("dossier_libre", nargs="?", default="",
                    help="le dossier a traiter (on peut aussi glisser un dossier sur le .bat)")
    ap.add_argument("-Dossier", "--dossier", default="")
    ap.add_argument("-Modele", "--modele", default=MODEL_DEF,
                    help="autre modele UVR-MDX (Kim_Vocal_2.onnx, UVR_MDXNET_KARA_2.onnx...)")
    ap.add_argument("-Refaire", "--refaire", action="store_true",
                    help="refait la separation meme si les fichiers existent deja")
    args = ap.parse_args()

    choisi = args.dossier or args.dossier_libre
    dossier = Path(choisi).expanduser() if choisi else RACINE / "Musique"
    MODELES.mkdir(parents=True, exist_ok=True)
    dit()
    dit("Kararoulette - separer la voix et la musique")
    dit("===========================================")
    dit()
    dit("Dossier : %s" % dossier)

    # 1) le programme est-il la ?
    r = subprocess.run(cli() + ["--version"], env=ENV,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if r.returncode != 0:
        dit()
        dit("Il manque le programme de separation. Dans un terminal (une seule fois) :")
        dit('    python -m pip install --upgrade "audio-separator[dml]"')
        dit('(si la carte graphique n\'est pas reconnue : "audio-separator[cpu]", ce sera plus lent)')
        return 1

    # 2) ou va travailler l'IA
    ou, dml, info = gpu()
    dit("Calcul : %s" % ou)
    dit("  moteurs disponibles : %s" % (info or "aucun"))
    if ou == "processeur":
        dit("  Sans carte graphique, comptez 1 a 3 minutes par chanson. On peut laisser tourner.")
        dit("  (Pour savoir pourquoi : lancez « Verifier mon materiel.bat ».)")
    dit()

    # 3) les chansons
    fichiers = titres(dossier)
    if not fichiers:
        dit("Aucun fichier de musique a separer dans ce dossier.")
        dit("Normal si les chansons sont deja separees (fichiers en « (Instrumental) » et « (Voix) »).")
        return 0
    dit("%d chanson(s) a traiter. Ctrl+C pour arreter." % len(fichiers))
    dit()

    t0 = time.time()
    faits = echecs = 0
    for i, f in enumerate(fichiers, 1):
        code, etat = une_chanson(f, args.modele, dml, args.refaire, i, len(fichiers), t0)
        if code == 2:                      # programme absent : inutile de continuer
            return 1
        if code == 0 and etat == "fait":
            faits += 1
        elif code != 0:
            echecs += 1

    dit()
    dit("Termine en %d min %02d s : %d chanson(s) separee(s)%s."
        % (int((time.time() - t0) // 60), int((time.time() - t0) % 60), faits,
           (", %d echec(s)" % echecs) if echecs else ""))
    if faits:
        dit()
        dit("Dans l'appli : Reglages > Karaoke maison > « Choisir mon dossier de musique »,")
        dit("et choisissez le meme dossier. La musique et la voix seront associees toutes seules.")
    return 0


# ffmpeg (pour écrire les MP3) : celui du dossier tools, sinon celui de l'ordinateur
ENV = dict(os.environ)
_ff = RACINE / "tools" / "ffmpeg" / "bin"
if _ff.is_dir():
    ENV["PATH"] = str(_ff) + os.pathsep + ENV.get("PATH", "")

if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        dit()
        dit("Arrete. Les chansons deja faites sont gardees.")
        sys.exit(1)
