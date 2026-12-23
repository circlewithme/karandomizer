# Sons de Kararoulette — fabrication

Fichiers sources des sons publiés dans `site/sons/` (jamais publiés : `outils/` n'est pas dans `site/`).

- `kit.py` fabrique les bruitages (kit B « synthé disco », sol, 117,45 bpm) :
  `python outils/sons/kit.py <dossier>` produit des WAV `B-*.wav` dans `<dossier>`.
  Ensuite, conversion MP3 mono 96 kbit/s avec ffmpeg et renommage :
  `B-tic-a` → `tic-1`, `B-tic-b` → `tic-2`, `B-reussi` → `defi-reussi`, `B-rate` → `defi-rate`
  (les autres noms `B-*` donnent `clac`, `ding`, `bip-1` … `bip-4`, `tada`, `points`, `joker`, `rebond`).
- `boucle.py` découpe la musique Freesound 595383 en boucle de 32 mesures :
  `python outils/sons/boucle.py <source.wav> <boucle.wav>` (puis conversion MP3 112 kbit/s).
- `podium.py` fabrique les musiques du podium (kit B, 117,45 bpm) : `python outils/sons/podium.py <dossier>` puis `python outils/sons/podium_fa.py <dossier>` ; conversion en garde `ffmpeg -i X.wav -ac 1 -c:a flac X.flac`. Seules les versions « groove B fa » (`podium-groove.flac`) et « fête B » (`podium-fete.flac`) sont publiées, en FLAC (pas de blanc au début, boucle sans coupure).
