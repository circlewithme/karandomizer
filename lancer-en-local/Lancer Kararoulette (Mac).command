#!/bin/bash
# Lance Kararoulette sur ce Mac : double-cliquez (la première fois : clic droit > Ouvrir).
cd "$(dirname "$0")/site" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
  echo "Il manque Python 3 : macOS va proposer de l'installer (outils de développement). Acceptez, puis relancez ce fichier."
  python3 --version >/dev/null 2>&1; read -r -p "Appuyez sur Entrée pour fermer"; exit 1
fi
for PORT in 8765 8766 8767 8768; do
  if ! lsof -i :$PORT >/dev/null 2>&1; then break; fi
done
echo ""; echo "  Kararoulette tourne sur http://localhost:$PORT/"; echo "  Laissez cette fenêtre ouverte. Pour arrêter : fermez-la."; echo ""
(sleep 1; open "http://localhost:$PORT/") &
exec python3 -m http.server $PORT --bind 127.0.0.1
