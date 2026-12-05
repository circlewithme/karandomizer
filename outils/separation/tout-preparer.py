#!/usr/bin/env python3
"""Toute la chaine en un geste : recuperer la musique, puis separer la voix et la musique.

1. Telechargement : lit la liste ecrite par l'application (a-telecharger.json) et va chercher
   la version studio sur YouTube Music (classement + verification de l'artiste, comme le
   programme de telechargement existant, dont ce script reprend le code).
2. Separation : retire la voix avec le meme modele que l'application, et ecrit a cote de chaque
   chanson « Artiste - Titre (Instrumental).mp3 » et « Artiste - Titre (Voix).mp3 ».

Ensuite, dans l'application : Reglages > Karaoke maison > « Choisir mon dossier de musique ».
Elle associe la musique et la voix, et ne fait plus que les paroles (LRCLIB + calage).

Usage :
    Tout preparer.bat                    (liste trouvee toute seule, dossier « Musique »)
    python tout-preparer.py -Dossier "D:\\Musique"
    python tout-preparer.py -Refaire     (refait tout, meme ce qui est deja la)
    python tout-preparer.py -SansSepar   (telecharge seulement ; l'application separera)

Relancer ne refait rien : les fichiers deja la et les chansons deja separees sont sautes.
"""

import argparse
import importlib.util
import json
import shutil
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

RACINE = Path(__file__).resolve().parents[2]
EXT = {".mp3", ".m4a", ".flac", ".wav", ".ogg", ".opus", ".aac"}
MARQUES = ("instrumental", "vocals", "voix")
MODELES = Path(__file__).resolve().parent / "modeles"
MODEL_DEF = "UVR-MDX-NET-Voc_FT.onnx"


def dit(txt=""):
    print(txt, flush=True)


def charge_telechargeur():
    """Le programme de telechargement existant, reutilise tel quel (une seule source de verite)."""
    p = RACINE / "outils" / "telechargement" / "telecharger-liste.py"
    spec = importlib.util.spec_from_file_location("telecharger_liste", p)
    if not spec or not spec.loader:
        raise RuntimeError("programme de telechargement introuvable : %s" % p)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def trouve_liste(demande):
    if demande and Path(demande).is_file():
        return Path(demande)
    for c in (RACINE / "a-telecharger.json",
              Path.home() / "Downloads" / "a-telecharger.json",
              Path.home() / "Telechargements" / "a-telecharger.json"):
        if c.is_file():
            return c
    return None


def phase_telechargement(liste, musique, refaire, parallele):
    dl = charge_telechargeur()
    try:
        chansons = json.loads(liste.read_text(encoding="utf-8-sig")).get("songs") or []
    except Exception:
        dit("La liste n'est pas lisible : %s" % liste)
        return 0, 0
    total = len(chansons)
    if not total:
        dit("La liste est vide : toutes les chansons ont deja leur musique.")
        return 0, 0

    ffmpeg = RACINE / "tools" / "ffmpeg" / "bin"
    ffmpeg = ffmpeg if ffmpeg.is_dir() else None

    taches, noms, deja = [], set(), 0
    for i, c in enumerate(chansons, 1):
        titre = str(c.get("title") or "").strip()
        artiste = str(c.get("artist") or "").strip()
        if not titre:
            continue
        nom = dl.nom_fichier(artiste, titre)
        if (musique / (nom + ".mp3")).is_file() and not refaire:
            dit("[%d/%d] deja la : %s" % (i, total, nom))
            deja += 1
            continue
        if nom in noms:
            dit("[%d/%d] meme nom qu'une autre, ignoree : %s" % (i, total, nom))
            continue
        noms.add(nom)
        taches.append((i, c))

    if not taches:
        dit("%d chanson(s) deja sur l'ordinateur : rien a telecharger." % deja)
        return 0, 0

    n = max(1, min(6, parallele))
    dit()
    dit("%d chanson(s) a recuperer, %d en meme temps." % (len(taches), n))
    dit()
    debut = time.time()
    ok = rate = 0
    with ThreadPoolExecutor(max_workers=n) as ex:
        futs = {}
        for i, c in taches:
            nom = dl.nom_fichier(str(c.get("artist") or "").strip(), str(c.get("title") or "").strip())
            prefixe = "[%d/%d]" % (i, total)
            futs[ex.submit(dl.une_chanson, c, musique, ffmpeg, refaire,
                           lambda t, p=prefixe: dit("%s    %s" % (p, t)),
                           lambda p=prefixe, nn=nom: dit("%s %s" % (p, nn)))] = (i, nom)
        for f in as_completed(futs):
            i, nom = futs[f]
            try:
                bon, nom, taille, err = f.result()
            except Exception as e:                                    # noqa: BLE001
                bon, err = False, str(e)
            if bon:
                ok += 1
            else:
                rate += 1
                dit("[%d/%d] echec : %s (%s)" % (i, total, nom, err))
    dit()
    dit("Telechargement : %d reussie(s), %d echec(s), en %d min %02d s."
        % (ok, rate, int((time.time() - debut) // 60), int((time.time() - debut) % 60)))
    return ok, rate


def gpu():
    try:
        import onnxruntime as ort
    except Exception:
        return False, "programme de calcul absent"
    try:
        provs = list(ort.get_available_providers())
    except Exception:
        provs = []
    if "DmlExecutionProvider" in provs:
        return True, "carte graphique (DirectML)"
    if "CUDAExecutionProvider" in provs:
        return False, "carte graphique (CUDA)"
    return False, "processeur (ce sera plus lent)"


def a_separer(musique):
    out = []
    for f in sorted(musique.iterdir()):
        if not f.is_file() or f.suffix.lower() not in EXT:
            continue
        if any(m in f.stem.lower() for m in MARQUES):
            continue
        inst = f.with_name(f.stem + " (Instrumental).mp3")
        voc = f.with_name(f.stem + " (Voix).mp3")
        if inst.is_file() and voc.is_file():
            continue
        out.append(f)
    return out


def phase_separation(musique, refaire):
    try:
        from audio_separator.separator import Separator
    except Exception:
        dit()
        dit("Le programme de separation n'est pas installe : l'application fera la separation")
        dit("toute seule apres l'import (25 s par chanson). Pour l'installer une fois :")
        dit("    « Installer (une fois).bat » (a cote de ce fichier).")
        return None

    dml, ou = gpu()
    fichiers = a_separer(musique)
    if not fichiers:
        dit()
        dit("Toutes les chansons du dossier sont deja separees.")
        return 0

    dit()
    dit("Separation : %d chanson(s), calcul sur %s." % (len(fichiers), ou))
    if ou.startswith("processeur"):
        dit("  Comptez 1 a 3 minutes par chanson ; Ctrl+C pour arreter (rien n'est perdu).")
    MODELES.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="kara-"))
    debut = time.time()
    faits = echecs = 0
    try:
        sep = Separator(log_level=30, model_file_dir=str(MODELES), output_dir=str(tmp),
                        output_format="mp3", output_bitrate="256k", use_directml=dml,
                        mdx_params={"hop_length": 1024, "segment_size": 256, "overlap": 0.2,
                                    "batch_size": 1, "enable_denoise": False})
        sep.load_model(MODEL_DEF)          # une seule fois pour tout le lot
        for i, f in enumerate(fichiers, 1):
            dit("[%d/%d] %s" % (i, len(fichiers), f.name))
            t = time.time()
            try:
                sep.separate(str(f))
                # audio-separator ecrit « base_(Instrumental)_modele.mp3 » et « base_(Vocals)… »
                cands = [p for p in tmp.iterdir() if p.name.startswith(f.stem) and p.suffix.lower() == ".mp3"]
                inst = next((p for p in cands if "instrumental" in p.name.lower()), None)
                voc = next((p for p in cands if "vocal" in p.name.lower() or "voix" in p.name.lower()), None)
                if not inst or not voc:
                    dit("    l'IA n'a pas produit deux fichiers : laisse de cote")
                    echecs += 1
                    continue
                shutil.move(str(inst), str(f.with_name(f.stem + " (Instrumental).mp3")))
                shutil.move(str(voc), str(f.with_name(f.stem + " (Voix).mp3")))
                faits += 1
                dit("    ok en %d s" % round(time.time() - t))
            except Exception as e:                                    # noqa: BLE001
                echecs += 1
                dit("    echec (%s) : laisse de cote" % e)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    d = time.time() - debut
    dit()
    dit("Separation : %d faite(s)%s, en %d min %02d s."
        % (faits, (", %d echec(s)" % echecs) if echecs else "", int(d // 60), int(d % 60)))
    return faits


def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("dossier_libre", nargs="?", default="",
                    help="le dossier de musique (on peut aussi glisser un dossier sur le .bat)")
    ap.add_argument("-Liste", "--liste", default="")
    ap.add_argument("-Dossier", "--dossier", default="")
    ap.add_argument("-Refaire", "--refaire", action="store_true",
                    help="recommence meme ce qui est deja la")
    ap.add_argument("-Parallele", "--parallele", type=int, default=3,
                    help="telechargements en meme temps (1 a 6, 3 par defaut)")
    ap.add_argument("-SansTele", "--sanstel", action="store_true",
                    help="ne telecharge rien : on prepare seulement les fichiers deja la")
    ap.add_argument("-SansSepar", "--sanssepar", action="store_true",
                    help="telecharge seulement ; l'application separera la voix")
    args = ap.parse_args()

    choisi = args.dossier or args.dossier_libre
    musique = Path(choisi).expanduser() if choisi else RACINE / "Musique"
    musique.mkdir(parents=True, exist_ok=True)

    dit()
    dit("Kararoulette - tout preparer")
    dit("============================")
    dit()
    dit("Dossier de musique : %s" % musique)
    dit()

    liste = None if args.sanstel else trouve_liste(args.liste)
    if liste:
        dit("Liste : %s" % liste)
        if args.refaire:
            dit("  (Refaire : les fichiers deja la seront retéléchargés)")
        phase_telechargement(liste, musique, args.refaire, args.parallele)
    else:
        dit("Pas de telechargement : on prepare les fichiers deja la.")
        dit("(Dans l'appli : Reglages > Karaoke maison > « Mon catalogue » ou « Mes playlists »")
        dit(" ecrit cette liste dans vos Telechargements.)")
        dit()
        dit("On prepare donc les fichiers deja dans le dossier.")

    if not args.sanssepar:
        phase_separation(musique, args.refaire)
    else:
        dit()
        dit("Separation laissee a l'application (-SansSepar).")

    dit()
    dit("==============================================")
    dit("Maintenant, dans Kararoulette :")
    dit("  Reglages (l'engrenage) > Karaoke maison > « Choisir mon dossier de musique »")
    dit("  et choisissez : %s" % musique)
    dit()
    dit("L'application associe la musique et la voix, puis cale les paroles toute seule.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        dit()
        dit("Arrete. Ce qui est fait est garde ; relancer reprend ou on s'etait arrete.")
        sys.exit(1)
