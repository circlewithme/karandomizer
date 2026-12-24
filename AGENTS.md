# AGENTS.md — Kararoulette

Complète les consignes communes (`C:\Users\RastaBebar\.config\opencode\AGENTS.md`) sans les répéter.
Détails dans `docs/` (liste à la fin) ; `CLAUDE.md` ne fait que renvoyer ici.

## L'appli en bref

Aide au karaoké personnelle, en français et au tutoiement : garder une liste de chansons, la filtrer, en tirer une au sort et la chanter sur une vidéo karaoké YouTube. Surtout téléphone, aussi PC et Android TV (télécommande). Trois rubriques : Tirage, Mes chansons, Profil.
Pas de build ni de framework : scripts classiques dans `site/` (`index.html`, `style.css`, `app.js`, `tokens.css`, `avatars.js`, `ambiances-deezer.js`, `disco.js`, `boot.js`, `sons.js`, `sons/`). Comptes et catalogue en ligne par Firebase, sans serveur ; Netlify ne publie que `site/`.
Dossiers : `site/` (publié), `outils/`, `tests/verifier.cjs`, `ui-ux-kararoulette/` (`DESIGN.md`, `tokens.css`, maquettes), `sauvegardes/` (données réelles), `android-app/`, `docs/`.

## Commandes

- Tester l'interface : ouvrir `site/index.html` ; `tests/verifier.cjs` montre comment lancer l'appli avec un catalogue de test et simuler iTunes, Deezer et YouTube.
- `npm test` : toutes les vérifications (Playwright et émulateur Firebase ; Java 21, `firebase-tools`, `npm install` requis). Windows PowerShell : régler `JAVA_HOME`, `PATH`, `NODE_PATH`.
- `KARA_LIST=1 npm test` liste les vérifications ; `KARA_ONLY="Favori,Soirée" npm test` (PowerShell : `$env:KARA_ONLY="Favori,Soirée"; npm test`) n'en lance que quelques-unes par morceaux de nom, sans accents ni majuscules.
- `npm run verif-complete` : vérification complète (3 groupes de tests + espacement, lexique et contraste en parallèle).
- `npm run apercu` avec le numéro de PR (ou `APERCU_PR`) : teste l'aperçu Netlify réel en mode télé, captures dans le dossier temporaire. À lancer après chaque push qui touche le lecteur ou l'écran télé.
- Contrôles ciblés : `AUDIT_ONLY=phone:accueil,tv:résultat node outils/audit-espacement.cjs`, `LEX_ONLY=phone,pc1280,tv node outils/audit-lexique.cjs`, `CONTRASTE_ONLY=phone,pc1280,tv node outils/audit-contraste.cjs` ; `npm run audit` lance l'espacement en 3 groupes.

## Règles strictes

- Seul le propriétaire fusionne une PR (action bloquée par `opencode.jsonc`). Chaque fusion sur `main` peut coûter 15 crédits Netlify : regrouper les petits changements.
- `APP_VERSION` (dans `site/app.js`, format AAAA.MM.JJ, suffixe `-2`…) change seulement quand `site/` change : une PR de documentation ne met rien en ligne.
- CSP dans une balise meta de `site/index.html` : toute nouvelle ressource externe s'y ajoute ; aucun gestionnaire inline (onclick, onerror…), bloqué par la CSP.
- Texte venu du stockage, d'un fichier ou d'iTunes : `esc()` ou `textContent` ; liens `https://` seulement ; pochettes mzstatic/dzcdn seulement ; `askYesNo` au lieu de `alert`/`confirm`/`prompt` (sécurité et cohérence).
- `sauvegardes/` est intouchable (vraies données ; bloqué par `opencode.jsonc`).
- Ne jamais renommer le site Netlify, `'ce-soir-je-chante'` (sauvegardes) ni le préfixe `karaoke-` des clés du navigateur : un nouveau domaine = stockage perdu partout, domaines Firebase à refaire, anciens catalogues et sauvegardes cassés.
- `firestore.rules` : le propriétaire doit le recoller à la main dans la console Firebase après toute modification, sinon les nouvelles fonctions sont refusées.
- Seul `site/` est publié ; `netlify.toml` annule la mise en ligne si rien n'a changé dans `site/` ni `netlify.toml`. Garder le build factice `npm run build`.
- Refus fermes : pas de paroles dans l'appli (droit d'auteur ; un bouton « Paroles » ne serait qu'un lien) ; pas de lecteurs YouTube non officiels, téléchargement ni blocage de pub ; pas d'enchaînement automatique après une chanson ; pas de vitesse ni de hauteur (refusé, impossible sur YouTube intégré).
- Mode télé : `?tv=1` le force ; sinon `boot.js` le détecte (application Android `KararouletteApp`, sans tactile, petit côté ≥ 500 px). `?tv=1` reste en sessionStorage. Garder la télé légère.
- Lexique et tutoiement : un mot = une chose, référence `ui-ux-kararoulette/DESIGN.md` ; textes en français.
- Valeurs de style : `site/tokens.css` et `ui-ux-kararoulette/tokens.css` ont les mêmes valeurs, hors exceptions (`--youtube` et `--youtube-contrast` n'existent que dans `site/tokens.css`). Hors exceptions décoratives (`docs/tests-et-qualite.md`), tout passe par les variables.
- Étiquettes GitHub (en plus de « idée » et « prêt ») : « bug », « interface » (ce qu'on voit à l'écran), « télé » (mode télé / appli Android TV).

Goûts d'interface du propriétaire : thème sombre seul ; Manrope pour le texte, Bungee pour titres courts et points seulement ; jaune pour agir, magenta de marque pour le bandeau et le logo seulement ; cibles 48 px téléphone, 40 px PC, 48 px télé ; focus jaune (double anneau à la télé) ; `prefers-reduced-motion` respecté ; pas de page étirée ; un seul tirage, un élément par étape, filtres derrière une feuille ; après les points, retour au Tirage ; actions destructrices discrètes, rouge seulement dans la confirmation ; ampoules en signature seulement sur la vidéo, la pochette tirée et le podium ; icônes pleines, pas d'emoji dans les tuiles d'ambiance.

Pièges de structure :

- `site/style.css` : anciennes règles en tête puis blocs par lot ; plusieurs se surchargent ou sont surchargées plus loin ; des classes ne servent qu'au code (`m-festif`, `m-energie`, `m-doux`, confettis `c-a`…) : ne pas nettoyer à l'aveugle.
- `site/app.js` : tout le JS dans un seul bloc, plus une seconde IIFE (import de playlist YouTube) ; scripts classiques. Roues : flou de vitesse sur l'élément HTML, jamais sur un groupe SVG (Chrome pixelise).

## Vérifications dans ce projet

- Zones sensibles (niveau 3) : lecteur vidéo, comptes et synchronisation Firebase, jeu de soirée, mode télé et appli Android, styles communs, toute donnée dans `sauvegardes/`.
- Pendant le travail : seulement les tests ciblés (`KARA_ONLY`) et les contrôles filtrés sur les écrans touchés ; le relecteur ne lance pas de tests.
- `npm run verif-complete` : une seule fois, par le chef, après les corrections de la relecture, si du code partagé est touché ou au niveau 3 (jamais pour une retouche isolée de niveau 1) ; 0 défaut pour dire « prête à fusionner », sinon corriger puis relancer.
- `npm run apercu` avec le numéro de PR : après chaque push qui touche le lecteur ou l'écran télé, et au niveau 3 dans ces zones.
- Captures de chaque format concerné (téléphone 390×844, PC 1280×800, télé 960×540 avec `?tv=1`), dans le dossier temporaire, jamais dans le dépôt, dans l'état utile. Les captures locales ne montrent ni Firebase, ni les vraies vidéos, ni la vraie télé : le propriétaire vérifie sur l'aperçu ou l'appareil.

## Fiches `docs/`

- `docs/lecteur.md` : à lire quand on touche au lecteur vidéo, à ses contrôles, au choix ou à la recherche des vidéos YouTube, aux rideaux ou au comptage.
- `docs/tele-android.md` : à lire quand on touche au mode télé, aux écrans télé, à la saisie télé, à l'appli Android ou à l'APK.
- `docs/jeu-de-soiree.md` : à lire quand on touche au jeu de soirée (modes, points, jokers, défis, rebondissements, podium, tours) ou aux sons et à la musique.
- `docs/tirage-et-chansons.md` : à lire quand on touche au tirage, à l'accueil, aux réglages et filtres du tirage, à Mes chansons, à la fiche, au modèle de données ou aux clés du navigateur.
- `docs/profil-et-comptes.md` : à lire quand on touche au Profil, aux comptes Firebase, à la synchronisation, aux amis, aux profils, avatars et règles d'accès, ou à la sauvegarde (téléchargement du fichier).
- `docs/import-et-ambiances.md` : à lire quand on touche à l'import (fichier, restauration d'une sauvegarde JSON, playlist YouTube), à la file iTunes, à la langue devinée ou aux ambiances et à leurs API.
- `docs/tests-et-qualite.md` : à lire quand on touche aux tests, aux contrôles qualité, aux captures ou aux exceptions de couleur.
