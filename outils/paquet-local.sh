#!/bin/bash
# Fabrique « Kararoulette-local.zip » : l'appli (site/) + les lanceurs pour l'essayer sur un ordinateur, sans rien publier.
# Usage : bash outils/paquet-local.sh [dossier de sortie]   (le zip est créé dans ce dossier, par défaut le dossier courant)
set -e
cd "$(dirname "$0")/.."
OUT="$(cd "${1:-.}" && pwd)"; TMP="$(mktemp -d)"; D="$TMP/Kararoulette-local"
mkdir -p "$D/lancer-en-local"
cp -r site "$D/site"
cp "lancer-en-local/Lancer Kararoulette (Windows).bat" "lancer-en-local/Lancer Kararoulette (Mac).command" lancer-en-local/LISEZ-MOI.txt "$D/"
cp lancer-en-local/serveur.ps1 "$D/lancer-en-local/"
chmod +x "$D/Lancer Kararoulette (Mac).command"
rm -f "$OUT/Kararoulette-local.zip"
(cd "$TMP" && zip -qr -X "$OUT/Kararoulette-local.zip" Kararoulette-local)
rm -rf "$TMP"
echo "$OUT/Kararoulette-local.zip"
