#!/usr/bin/env python3
# Kararoulette - telecharge les musiques de la liste preparee par l'appli.
#
# L'appli (Reglages > Karaoke maison > Mon catalogue / Mes playlists) ecrit un fichier
# a-telecharger.json. Ce programme le lit, cherche chaque chanson sur YouTube Music
# (l'audio de l'album, pas le clip), et range le MP3 dans le dossier Musique, nomme
# "Artiste - Titre.mp3" pour que l'appli le retrouve toute seule.
#
# Utilisation : double-cliquer sur "Telecharger mes musiques.bat"
#   ou : python telecharger-liste.py
#   autre liste   : python telecharger-liste.py -Liste "C:\...\a-telecharger.json"
#   autre dossier : python telecharger-liste.py -Dossier "D:\Musique"
#
# Ce programme ne fait que recuperer des fichiers ; il n'est pas publie avec le site.

import argparse
import json
import os
import re
import subprocess
import sys
import unicodedata
import urllib.parse
from pathlib import Path

RACINE = Path(__file__).resolve().parent

# Console Windows : toujours ecrire en UTF-8, sans jamais planter sur un accent.
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

# Mots qui trahissent une version qui n'est pas l'audio de l'album.
MAUVAIS = ["live", "remix", "cover", "karaoke", "instrumental", "reaction", "lyric",
           "clip", "slowed", "nightcore", "parody", "tribute", "8d", "sped up",
           "mashup", "reprise", "concert", "acoustic", "piano"]


def dit(txt=""):
    print(txt, flush=True)


def sans_accent(s):
    s = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in s if unicodedata.category(c) != "Mn")


def normalise(s):
    """minuscules, sans accents, sans parentheses, sans ponctuation"""
    s = sans_accent(s).lower()
    s = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def tasse(s):
    return re.sub(r"[^a-z0-9]+", "", sans_accent(s).lower())


def note(titre_video, artiste, titre):
    t, w, a = normalise(titre_video), normalise(titre), normalise(artiste)
    if t == w:
        n = 50
    elif w and w in t:
        n = 25
    elif t and t in w:
        n = 10
    else:
        n = 0
    if a and a in normalise(titre_video):
        n += 20
    if any(m in normalise(titre_video) for m in MAUVAIS):
        n -= 40
    return n


def artiste_correspond(artiste, chaine, artiste_meta):
    a = tasse(artiste)
    if not a:
        return True
    for c in (chaine, artiste_meta):
        c = tasse(c)
        if c and (a in c or c in a):
            return True
    return False


def yt_dlp(args, capturer=True):
    cmd = [sys.executable, "-m", "yt_dlp"] + args
    if capturer:
        return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return subprocess.run(cmd)


def infos_video(vid):
    r = yt_dlp(["--no-warnings", "-O", "%(channel)s\t%(artist)s\t%(track)s",
                "https://www.youtube.com/watch?v=" + vid])
    if r.returncode != 0 or not r.stdout.strip():
        return "", "", ""
    morceaux = (r.stdout.strip().split("\t") + ["", "", ""])[:3]
    return tuple(morceaux)


def chercher(artiste, titre):
    """Renvoie l'adresse de la meilleure video YouTube Music, ou "" si rien de sur."""
    requete = urllib.parse.quote(("%s %s" % (artiste, titre)).strip())
    r = yt_dlp(["--flat-playlist", "-J", "--no-warnings",
                "https://music.youtube.com/search?q=" + requete])
    if r.returncode != 0 or not r.stdout.strip():
        return ""
    try:
        donnees = json.loads(r.stdout)
    except Exception:
        return ""
    videos = [e for e in donnees.get("entries") or [] if e.get("ie_key") == "Youtube" and e.get("id")]
    if not videos:
        return ""

    # les meilleurs titres d'abord, en gardant l'ordre de YouTube Music a egalite
    classement = sorted(enumerate(videos),
                        key=lambda p: (-note(p[1].get("title", ""), artiste, titre), p[0]))
    for _, e in classement[:4]:
        chaine, artiste_meta, _ = infos_video(e["id"])
        if artiste_correspond(artiste, chaine, artiste_meta):
            dit("      YouTube Music : %s (%s)" % (e.get("title"), chaine or "chaine inconnue"))
            return "https://www.youtube.com/watch?v=" + e["id"]

    # aucun artiste reconnu : on garde le meilleur titre plutot que rien
    e = classement[0][1]
    dit("      YouTube Music : %s (artiste non confirme)" % e.get("title"))
    return "https://www.youtube.com/watch?v=" + e["id"]


def nom_fichier(artiste, titre):
    s = "%s - %s" % (artiste, titre) if artiste else titre
    s = re.sub(r'[\\/:*?"<>|%]', " ", s)
    s = re.sub(r"\s+", " ", s).strip().strip(".")
    if len(s) > 110:
        s = s[:110].strip()
    return s or "Sans titre"


def principal():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("-Liste", "--liste", default="")
    ap.add_argument("-Dossier", "--dossier", default="")
    ap.add_argument("-Refaire", "--refaire", action="store_true",
                    help="retélécharge même les chansons déjà présentes")
    args = ap.parse_args()

    # 1) la liste
    liste = Path(args.liste) if args.liste else None
    if not liste or not liste.is_file():
        liste = None
        for c in (RACINE / "a-telecharger.json",
                  Path.home() / "Downloads" / "a-telecharger.json",
                  Path.home() / "Telechargements" / "a-telecharger.json"):
            if c.is_file():
                liste = c
                break
    if not liste:
        dit()
        dit("Je ne trouve pas a-telecharger.json.")
        dit("Dans Kararoulette : Reglages (l'engrenage) > Karaoke maison > 'Mon catalogue' ou 'Mes playlists'.")
        dit("Le fichier arrive dans Telechargements : laissez-le la, ou copiez-le ici.")
        return 1

    try:
        donnees = json.loads(liste.read_text(encoding="utf-8-sig"))
    except Exception:
        dit("Ce fichier n'est pas lisible : %s" % liste)
        dit("Ce n'est pas la liste de Kararoulette ? Recommencez depuis l'appli.")
        return 1

    chansons = donnees.get("songs") or []
    if not chansons:
        dit("La liste est vide : toutes les chansons ont deja leur musique.")
        return 0

    # 2) dossier de sortie et outils
    musique = Path(args.dossier) if args.dossier else RACINE / "Musique"
    musique.mkdir(parents=True, exist_ok=True)
    archive = musique / "archive.txt"

    ffmpeg = RACINE / "tools" / "ffmpeg" / "bin"
    if not ffmpeg.is_dir():
        ffmpeg = None

    if yt_dlp(["--version"]).returncode != 0:
        dit()
        dit("Il manque yt-dlp, le programme qui recupere les videos.")
        dit("Dans un terminal :   python -m pip install --upgrade yt-dlp")
        dit("Il faut aussi ffmpeg (pour convertir en MP3) : soit dans tools\\ffmpeg\\bin a cote")
        dit("de ce fichier, soit installe sur l'ordinateur.")
        return 1

    dit()
    dit("Liste : %s" % liste)
    dit("Musiques dans : %s" % musique)
    dit("%d chanson(s) a recuperer." % len(chansons))
    dit()

    # 3) telecharger, une chanson apres l'autre
    total = len(chansons)
    ok = deja = rate = 0
    for i, c in enumerate(chansons, 1):
        titre = str(c.get("title") or "").strip()
        artiste = str(c.get("artist") or "").strip()
        if not titre:
            continue
        nom = nom_fichier(artiste, titre)
        cible = musique / (nom + ".mp3")
        if cible.is_file() and not args.refaire:
            dit("[%d/%d] deja la : %s" % (i, total, nom))
            deja += 1
            continue

        dit("[%d/%d] %s%s" % (i, total, nom, " (a refaire)" if cible.is_file() else ""))
        source = str(c.get("url") or "").strip()
        if not source:
            source = chercher(artiste, titre)
        if not source:
            source = "ytsearch1:%s %s" % (artiste, titre)

        args_ydl = ["-x", "--audio-format", "mp3", "--audio-quality", "0",
                    "--embed-metadata", "--no-progress", "--ignore-errors",
                    "--no-playlist", "--max-downloads", "1",
                    "--match-filter", "duration < 900",
                    "-o", str(musique / (nom + ".%(ext)s"))]
        # avec -Refaire, l'archive ne doit pas bloquer une nouvelle prise
        # et le fichier deja present doit etre ecrase (sinon yt-dlp le saute)
        if args.refaire:
            args_ydl.append("--force-overwrites")
        else:
            args_ydl += ["--download-archive", str(archive)]
        if ffmpeg:
            args_ydl += ["--ffmpeg-location", str(ffmpeg)]
        args_ydl.append(source)
        yt_dlp(args_ydl, capturer=False)

        if cible.is_file():
            ok += 1
        else:
            rate += 1
            dit("      rien recupere pour : %s" % nom)

    # 4) bilan
    dit()
    dit("Termine. %d nouvelle(s), %d deja la, %d introuvable(s)." % (ok, deja, rate))
    if rate:
        dit("Les chansons introuvables peuvent se retrouver a la main : telechargez le MP3")
        dit("vous-meme dans %s, nomme 'Artiste - Titre.mp3'." % musique)
    dit()
    dit("Retournez dans Kararoulette : Reglages > Karaoke maison > 'Choisir mon dossier de musique'.")
    dit("L'appli range les fichiers, retire la voix et cale les paroles toute seule.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(principal())
    except KeyboardInterrupt:
        dit("\nInterrompu.")
        sys.exit(1)
