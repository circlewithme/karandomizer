# Sons de Kararoulette — fabrication

Fichiers sources des sons publiés dans `site/sons/` (jamais publiés : `outils/` n'est pas dans `site/`).

- `kit.py` fabrique les bruitages (kit B « synthé disco », sol, 117,45 bpm) :
  `python outils/sons/kit.py <dossier>` produit des WAV `B-*.wav` dans `<dossier>`.
  Ensuite, conversion MP3 mono 96 kbit/s avec ffmpeg et renommage :
  `B-tic-a` → `tic-1`, `B-tic-b` → `tic-2`, `B-reussi` → `defi-reussi`, `B-rate` → `defi-rate`
  (les autres noms `B-*` donnent `clac`, `ding`, `bip-1` … `bip-4`, `tada`, `points`, `joker`, `rebond`).
- `boucle.py` découpe la musique Freesound 595383 en boucle de 32 mesures :
  `python outils/sons/boucle.py <source.wav> <boucle.wav>` (puis conversion MP3 112 kbit/s).
- `podium_macleod.py` fabrique les musiques du podium (version S6) et les applaudissements :
  `python outils/sons/podium_macleod.py <Who Likes to Party.mp3> <foule1.mp3> <foule2.mp3> <dossier>`.
  Sources à télécharger à part (jamais dans le dépôt) : « Who Likes to Party » de Kevin MacLeod
  (`https://incompetech.com/music/royalty-free/mp3-royaltyfree/Who%20Likes%20to%20Party.mp3`, CC BY 4.0),
  Freesound 221567 `https://cdn.freesound.org/previews/221/221567_1282865-hq.mp3` (`foule1.mp3`,
  AlaskaRobotics, CC0) et 221568 `https://cdn.freesound.org/previews/221/221568_1282865-hq.mp3` (`foule2.mp3`, AlaskaRobotics, CC0).
  Le script écrit `podium-groove.flac` (couplet, 8 mesures à 117 bpm à partir de 16,689 s), `podium-fete.flac`
  (refrain, 8 mesures à partir de 33,099 s), bouclés par un fondu enchaîné de 20 ms et normalisés à -18 LUFS ;
  `applaudissements-1.mp3` (5 s, -22 LUFS), `applaudissements-2.mp3` (6 s, -20 LUFS) et `ovation.mp3` (14 s, -20 LUFS).
  Tout passe par ffmpeg (décodage, mesure `ebur128`, encodage FLAC stéréo 44,1 kHz / MP3 stéréo 128 kbit/s).
- `sons2.py` fabrique les bruitages d'annonces et d'entrées du podium : `python outils/sons/sons2.py <dossier>` (réutilise `kit.py` du même dossier), puis même conversion MP3 mono 96 kbit/s. Seules sont utilisées : `defi-carte-B` → `defi-carte.mp3`, `dernier-tour-B` → `dernier-tour.mp3`, `choix-B` → `choix.mp3`, `podium-3e-A` → `podium-3e.mp3`, `podium-2e-A` → `podium-2e.mp3`.
