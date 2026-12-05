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
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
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


# plusieurs chansons se telechargent en meme temps : les lignes ne doivent pas se melanger
VERROU = threading.Lock()


def dire(txt=""):
    with VERROU:
        dit(txt)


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
    """chaine et artiste d'une video ; par la petite API oEmbed d'abord (0,4 s), sinon yt-dlp (3 s)"""
    try:
        u = ("https://www.youtube.com/oembed?format=json&url="
             + urllib.parse.quote("https://www.youtube.com/watch?v=" + vid, safe=""))
        with urllib.request.urlopen(u, timeout=8) as r:
            d = json.loads(r.read().decode("utf-8"))
        chaine = str(d.get("author_name") or "")
        if chaine:
            return chaine, "", ""
    except Exception:
        pass
    r = yt_dlp(["--no-warnings", "-O", "%(channel)s\t%(artist)s\t%(track)s",
                "https://www.youtube.com/watch?v=" + vid])
    if r.returncode != 0 or not r.stdout.strip():
        return "", "", ""
    morceaux = (r.stdout.strip().split("\t") + ["", "", ""])[:3]
    return tuple(morceaux)


def chercher(artiste, titre, dire=dit):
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
            dire("YouTube Music : %s (%s)" % (e.get("title"), chaine or "chaine inconnue"))
            return "https://www.youtube.com/watch?v=" + e["id"]

    # aucun artiste reconnu : on garde le meilleur titre plutot que rien
    e = classement[0][1]
    dire("YouTube Music : %s (artiste non confirme)" % e.get("title"))
    return "https://www.youtube.com/watch?v=" + e["id"]


def nom_fichier(artiste, titre):
    s = "%s - %s" % (artiste, titre) if artiste else titre
    s = re.sub(r'[\\/:*?"<>|%]', " ", s)
    s = re.sub(r"\s+", " ", s).strip().strip(".")
    if len(s) > 110:
        s = s[:110].strip()
    return s or "Sans titre"


def une_chanson(c, musique, ffmpeg, refaire, dire_num, annonce):
    """cherche puis telecharge une chanson ; renvoie (reussi, nom, octets, message d'erreur)"""
    titre = str(c.get("title") or "").strip()
    artiste = str(c.get("artist") or "").strip()
    nom = nom_fichier(artiste, titre)
    cible = musique / (nom + ".mp3")
    annonce()
    source = str(c.get("url") or "").strip()
    if not source:
        source = chercher(artiste, titre, lambda t: dire_num(t))
    if not source:
        dire_num("aucune version sure : recherche libre")
        source = "ytsearch1:%s %s" % (artiste, titre)

    args_ydl = ["-x", "--audio-format", "mp3", "--audio-quality", "0",
                "--embed-metadata", "--no-progress", "--ignore-errors",
                "--no-playlist", "--max-downloads", "1",
                "--match-filter", "duration < 900",
                "-o", str(musique / (nom + ".%(ext)s"))]
    # avec -Refaire, le fichier deja present doit etre ecrase (sinon yt-dlp le saute)
    if refaire:
        args_ydl.append("--force-overwrites")
    if ffmpeg:
        args_ydl += ["--ffmpeg-location", str(ffmpeg)]
    args_ydl.append(source)
    r = yt_dlp(args_ydl)

    if cible.is_file():
        return True, nom, cible.stat().st_size, ""
    err = ""
    for ligne in (r.stderr or "").splitlines():
        if "ERROR" in ligne:
            err = ligne.strip()[:140]
    return False, nom, 0, err or "rien recupere"


def principal():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("-Liste", "--liste", default="")
    ap.add_argument("-Dossier", "--dossier", default="")
    ap.add_argument("-Refaire", "--refaire", action="store_true",
                    help="retélécharge même les chansons déjà présentes")
    ap.add_argument("-Parallele", "--parallele", type=int, default=3,
                    help="chansons telechargees en meme temps (1 a 6, 3 par defaut)")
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
    dit("%d chanson(s) dans la liste." % len(chansons))
    dit()

    # 3) trier : ce qui est deja la, et ce qu'il reste a recuperer
    total = len(chansons)
    ok = deja = rate = 0
    taches = []
    noms = set()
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
        if nom in noms:          # deux chansons du meme nom : un seul fichier possible
            dit("[%d/%d] meme nom qu'une autre, ignoree : %s" % (i, total, nom))
            continue
        noms.add(nom)
        taches.append((i, c))

    # 4) telecharger plusieurs chansons en meme temps (3 par defaut) : bien plus rapide,
    #    chaque chanson passant surtout son temps a attendre le reseau
    if taches:
        n = max(1, min(6, args.parallele))
        dit()
        dit("%d chanson(s) a recuperer, %d en meme temps." % (len(taches), n))
        dit()
        debut = time.time()
        faites = 0
        ex = ThreadPoolExecutor(max_workers=n)
        futs = {}
        try:
            for i, c in taches:
                nom = nom_fichier(str(c.get("artist") or "").strip(), str(c.get("title") or "").strip())
                prefixe = "[%d/%d]" % (i, total)
                futs[ex.submit(une_chanson, c, musique, ffmpeg, args.refaire,
                               lambda t, p=prefixe: dire("%s    %s" % (p, t)),
                               lambda p=prefixe, n=nom: dire("%s %s" % (p, n)))] = (i, nom)
            for f in as_completed(futs):
                i, nom = futs[f]
                faites += 1
                try:
                    bon, nom, taille, err = f.result()
                except Exception as e:
                    bon, err = False, str(e)[:140]
                ecoule = time.time() - debut
                reste = int(ecoule / faites * (len(taches) - faites) / 60 + 0.5)
                if bon:
                    ok += 1
                    dire("[%d/%d] ok  %s  (%s Mo, %d s, reste ~ %d min)"
                         % (i, total, nom, round(taille / 1e6, 1), int(ecoule / faites), reste))
                else:
                    rate += 1
                    dire("[%d/%d] ECHEC  %s  (%s)" % (i, total, nom, err))
        except KeyboardInterrupt:
            for f in futs:
                f.cancel()
            ex.shutdown(wait=False, cancel_futures=True)
            dire()
            dire("Interrompu. Relancez le programme : il saute les chansons deja telechargees.")
            return 1
        finally:
            ex.shutdown(wait=True)

    # 5) bilan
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
        dit("\nInterrompu. Relancez le programme : il saute les chansons deja telechargees.")
        sys.exit(1)
