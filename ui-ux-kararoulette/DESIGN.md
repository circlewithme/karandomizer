# Carnet de bord : Kararoulette

## Point de reprise

| Champ | Réponse |
|---|---|
| Dernière étape terminée | 5/5 · Livraison (conception terminée : 5 paquets de maquettes validés, plan des lots écrit) |
| Mode | livraison |
| Prochaine action | créer les issues de travail avec le skill to-tickets à partir du « Plan des lots d'application » (une issue par lot, dans l'ordre), puis faire réaliser chaque lot par l'agent Chef (branche issue-<n>-<mot-clé>) |
| Statut d'avancement (sortie de `avancement.py`) | 5/5 étapes terminées, 7 lots à appliquer |
| Phrase pour reprendre dans une nouvelle conversation | Crée les issues de mon DESIGN.md (dossier ui-ux-kararoulette/) avec to-tickets |
| Mis à jour le | 2026-12-19 |

> Ce carnet est rempli **au fur et à mesure** des décisions. Chaque choix est
> écrit ici avec sa raison. Relis-le avant chaque étape : il fait foi.
> Le cahier des charges des fonctions est l'issue #26 (il sert de blueprint).

## Nom du projet

| Champ | Réponse |
|---|---|
| Nom du projet | Kararoulette |

## En-tête

| Champ | Réponse |
|---|---|
| Projet | Appli de karaoké au hasard : on tire une chanson de son catalogue ou d'une playlist, on la chante sur une vidéo karaoké YouTube, seul ou en soirée à plusieurs (avec un mode jeu). |
| Mode | Refondre |
| Mode de séance | Guidé |
| Support(s) | Android TV (télécommande seule) ; téléphone ; PC dans un navigateur (préparer le catalogue et animer une soirée sur grand écran, clavier et souris) |
| Système du smartphone (iOS / Android / les deux ; si inconnu : 48 px) | les deux → 48 px |
| Type | Divertissement |
| **Ambition visuelle** | original, « mais avec raison » : doit rester intuitif (confirmé à l'étape 2) + « scène de karaoké », « jeu télévisé entre amis » |
| Public | Surtout le propriétaire, plus un petit cercle d'amis ; soirée à la maison, vidéo sur la télé, 2 à 6 personnes, beaucoup d'invités sans l'appli. Pas de lancement public. |
| **Périmètre** | tout l'outil (gamification comprise) |
| Blueprint lu | oui : issue #26 (cahier des charges du 19/12/2026) |
| **Livraison visée** | maquettes seulement (puis plan des lots, qui servira au découpage en issues avec `to-tickets` ; le code se fait hors skill, sur `site/index.html`, `site/style.css`, `site/app.js`) |

Cibles minimales : téléphone 48 px, PC 40 px, télé 56 px. Formats vérifiés par le projet : téléphone 390×844, PC 1280×800, télé 960×540 (`?tv=1`).

## Lexique du projet

Un mot = une chose, partout dans l'interface (télé, téléphone et PC ont les mêmes noms).

| Mot retenu | Mots interdits | Remarque |
|---|---|---|
| Tirage | Roulette, Surprise, Je choisis | rubrique d'accueil |
| Mes chansons | Catalogue, Mon catalogue, Nos catalogues | rubrique, source du tirage et « Ajouter à mes chansons » |
| Profil | Réglages (comme rubrique), Mon compte, ⚙ | rubrique qui regroupe compte, amis, import, réglages, sauvegarde |
| Chanson | titre, morceau, piste | |
| Tirer au sort | Lancer la roue, À qui le tour ? | bouton principal du tirage |
| Réglages du tirage | Options, Plus de filtres | panneau derrière un seul bouton |
| Filtres avancés | Plus de filtres | difficulté, époque, langue, style, favoris seulement |
| Ambiance | humeur, mood | Au hasard, Ça danse, Ça envoie, Émotion |
| Lancer la vidéo | Chanter sur YouTube, Lancer la vidéo karaoké | bouton principal du résultat |
| Autre chanson | Une autre, Une autre chanson, Retirer | |
| Autre vidéo | Changer de vidéo | dans le lecteur |
| Passer son tour | Passer, Suivant | |
| Chantée | J'ai chanté, Chanté !, Chanté ! Au suivant | état compté automatiquement aux deux tiers |
| Exclure du tirage / Hors tirage | Sans karaoké, non trouvée, indisponible | bouton à cocher près de « Supprimer » (« Exclure du tirage ») ; mention « Hors tirage » dans la liste |
| Playlist | liste, sélection | toujours Deezer |
| Fiche | édition, fiche d'édition, détail | une seule fiche par chanson |
| Participants | joueurs, personnes, chanteurs | « Qui chante ? » |
| Invité | guest | participant sans compte |
| Ami | contact | participant avec compte |
| Mode de soirée | niveau, difficulté du jeu | Tranquille, Show, Délire |
| Défi | gage, épreuve | Scène (Show) ou Délire (Délire) |
| Réussi / Raté | — | réponse des participants à la carte « Défi réussi ? » : « Réussi » donne +20 points et un joker, « Raté » rien de plus |
| Joker | bonus, carte | Autre chanson, Au choix, Appel à un ami, Bouclier |
| Rebondissement | événement, surprise, twist | 7 types |
| Tour | manche, round | « Tour 2 sur 3 », « Dernier tour » ; un tour = chaque participant a chanté ou passé son tour |
| Durée de la soirée | nombre de tours, limite | 3 tours (par défaut) ou 5 tours ; après le dernier tour, place au podium |
| Points | score | valables pour la soirée seulement |
| Idées pour vous | Idées de chansons, Suggestions, Tubes, Classiques, Vos artistes | une seule liste mélangée |
| Importer | Import | « Un fichier » ou « Une playlist YouTube » |
| Sauvegarde | export, backup | |
| Options développeur | Mode expert | cachées, 7 appuis sur la version |

## Ton

| Champ | Réponse |
|---|---|
| Source | question posée (19/12/2026) |
| Tutoiement ou vouvoiement | **tu**, partout (« C'est à toi ! ») ; les défis gardent leur texte |
| Boutons | verbe + objet, 1 à 3 mots, 4 maximum (« Tirer au sort », « Lancer la vidéo », « Autre chanson ») |
| Messages d'erreur | dire ce qui se passe et quoi faire, sans reproche ni jargon (« Pas de version karaoké pour cette chanson » + « Tirer une autre chanson ») |

## Applis ou captures aimées

| Appli ou capture | Ce qui plaît (en une phrase) | Support |
|---|---|---|
| Spotify | l'univers sombre et la musique au centre, des listes propres avec pochettes | téléphone, PC |
| Netflix | l'interface « salon » pensée pour la télé et la télécommande, identité forte | télé |

## Références inaccessibles

| Référence | Problème (site bloqué, payant…) | Captures demandées au propriétaire | Reçues ? | Remplacée par (mots-clés + profil) |
|---|---|---|---|---|
| aucune | — | — | — | — |

## Tâches fréquentes

Les 3 à 5 tâches que les utilisateurs font le plus souvent (étape 1).

| # | Tâche | Combien de fois par jour / semaine | Support |
|---|---|---|---|
| 1 | Animer une soirée à plusieurs (préparer, puis une chanson après l'autre) | 1 soirée par semaine environ, 10 à 30 chansons (estimé) | télé, PC sur grand écran |
| 2 | Tirer une chanson et la chanter seul | plusieurs fois par semaine (estimé) | téléphone, PC |
| 3 | Ajouter une chanson à mes chansons | quelques fois par semaine (estimé) | téléphone, PC |
| 4 | Retrouver et modifier une chanson (difficulté, ambiance, lien, favori) | quelques fois par semaine (estimé) | téléphone, PC, télé |

Estimées d'après le cahier des charges #26 (usage principal : la soirée à la maison).

## Parcours des tâches (mode UX)

Sans objet (mode Refondre ; les parcours sont audités à l'étape 1).

## Inventaire des écrans, fenêtres et menus

Inventaire de l'appli **cible** (cahier des charges #26), avec la capture de l'écran actuel le plus proche (`travail/avant/`). Les captures « avant » sont prises sur le téléphone (390 px) sauf mention.

### Écrans et objectif de chacun

| Écran / fenêtre / menu | Famille | Objectif | Capture avant | Statut | Lot d'application | Remarque |
|---|---|---|---|---|---|---|
| Navigation 3 rubriques | onglets | Passer entre Tirage, Mes chansons et Profil | tel-clair-01-tirage.png, pc-clair-01-tirage.png | validé | maquettes/lot1-tirage.html | barre en bas sur téléphone, en haut sur PC et télé |
| Écran de démarrage télé | écran | Faire patienter avec le logo au lancement sur la télé | aucune | validé | maquettes/lot3-lecteur.html | |
| Tirage · accueil | écran | Lancer un tirage d'un seul geste et voir le résumé des réglages | tel-clair-01-tirage.png, tv-01-tirage.png | validé | maquettes/lot1-tirage.html | + mini-classement en soirée |
| Tirage · animation | écran | Faire le spectacle (roue des participants, roue des ambiances, défilement) et pouvoir le sauter | aucune | validé | maquettes/lot1-tirage.html | |
| Tirage · résultat | écran | Voir la chanson tirée et lancer la vidéo | tel-clair-02-resultat.png | validé | maquettes/lot1-tirage.html | seul : Autre chanson ; à plusieurs : jokers, Passer son tour |
| Réglages du tirage | panneau | Choisir qui chante, d'où viennent les chansons, l'ambiance, le mode de soirée, les filtres avancés | tv-02-reglages.png, tel-clair-04-filtres.png | validé | maquettes/lot1-tirage.html | |
| Participants | fenêtre | Ajouter ou retirer des amis et des invités | tel-clair-05-participants.png | validé | maquettes/lot1-tirage.html | |
| Playlists | fenêtre | Choisir une ou plusieurs playlists Deezer | tel-clair-06-playlists.png | validé | maquettes/lot1-tirage.html | |
| Pas de version karaoké | message | Expliquer qu'aucune vidéo karaoké n'existe et tirer une autre chanson sans joker | aucune | validé | maquettes/lot1-tirage.html | |
| Carte défi | fenêtre | Annoncer le défi avant la vidéo | aucune | validé | maquettes/lot2-jeu.html | nouveau (jeu) ; fenêtre à part après “Lancer la vidéo”, bouton “C'est parti” |
| Rebondissements | fenêtre | Annoncer et jouer un rebondissement (mystère, cadeau, relais, chœur, blind test, roue de la fortune, vol de joker) | aucune | validé | maquettes/lot2-jeu.html | nouveau (jeu) |
| Jokers | panneau | Voir ses jokers et en utiliser un (dont « Au choix » : 3 chansons proposées) | aucune | validé | maquettes/lot2-jeu.html | nouveau (jeu) |
| Points gagnés | message | Montrer « +15 » après chaque chanson | aucune | validé | maquettes/lot2-jeu.html | nouveau (jeu) |
| Mini-classement | panneau | Voir les points de la soirée depuis le tirage | aucune | validé | maquettes/lot1-tirage.html | nouveau (jeu) ; couvert dans Tirage · accueil |
| Terminer la soirée et podium | fenêtre | Confirmer la fin de soirée et fêter le podium | aucune | validé | maquettes/lot2-jeu.html | nouveau (jeu) |
| Lecteur vidéo | écran | Chanter sur la vidéo karaoké (lecture/pause, −10 s, +10 s, Autre vidéo, rappel du défi) | tel-clair-03-lecteur.png | validé | maquettes/lot3-lecteur.html | rideaux de démarrage, pause et fin |
| Mes chansons | liste | Chercher, retrouver et ajouter des chansons, puis piocher dans « Idées pour vous » | tel-clair-07-catalogue.png, tel-clair-10-ajouter.png, pc-clair-02-catalogue.png | validé | maquettes/lot4-chansons.html | |
| Filtres et tri | panneau | Filtrer et trier mes chansons (dont « Sans ambiance ») | tel-clair-04-filtres.png | validé | maquettes/lot4-chansons.html | |
| Fiche chanson | formulaire | Voir et modifier une chanson au même endroit | tel-clair-08-fiche.png, tel-clair-09-edition.png | validé | maquettes/lot4-chansons.html ; refonte #84 | en-tête pochette + titre + style · chantée + cœur Favori ; Ambiance 3 tuiles ; Difficulté 3 micros ; Exclure du tirage et Supprimer ; Paramètres avancés (mode développeur : Langue, Titre, Artiste, Année, Style, Remplir avec iTunes) ; télé en deux colonnes |
| Message « Ajoutée · Modifier » | message | Confirmer un ajout et ouvrir la fiche d'un appui | aucune | validé | maquettes/lot4-chansons.html | |
| Saisie télé (Dicter) | fenêtre | Écrire à la télécommande : dictée d'abord, clavier en secours | aucune | validé | maquettes/lot3-lecteur.html | |
| Profil | écran | Retrouver compte, pseudo, avatar, amis, import, réglages, sauvegarde, À propos | tel-clair-11-reglages.png | validé | maquettes/lot5-profil.html | |
| Connexion | formulaire | Se connecter ou créer un compte (Google ou e-mail) | tel-clair-11-reglages.png | validé | maquettes/lot5-profil.html | |
| Modifier le profil | formulaire | Choisir pseudo et avatar (personnage ou photo cadrée) | aucune | validé | maquettes/lot5-profil.html | dont « Bienvenue » au premier compte |
| Amis | liste | Chercher un ami, répondre aux demandes, voir ses amis | aucune | validé | maquettes/lot5-profil.html | |
| Chansons d'un ami | fenêtre | Parcourir les chansons d'un ami et en copier | aucune | validé | maquettes/lot5-profil.html | |
| Importer | écran | Importer un fichier ou une playlist YouTube, mettre à jour les playlists importées | tel-clair-11-reglages.png | validé | maquettes/lot5-profil.html | |
| Options développeur | écran | Tester une version avant publication et régler le jeu | tel-clair-11-reglages.png | validé | maquettes/lot5-profil.html | cachées (7 appuis) |
| Fenêtre Oui / Non | fenêtre | Confirmer une action importante (supprimer, terminer, se déconnecter) | aucune | validé | maquettes/lot2-jeu.html, lot4-chansons.html, lot5-profil.html | |
| Bandeau d'aperçu | message | Signaler qu'on est sur une version de test | aucune | validé | maquettes/lot5-profil.html | |
| États vides, chargement et erreur | état vide / chargement / erreur | Dire quoi faire quand il n'y a rien, que ça charge ou que ça échoue (hors ligne, synchronisation) | aucune | validé | maquettes/lot4-chansons.html | |

## Inventaire des fonctionnalités

Sans objet : les décisions garder / fusionner / supprimer sont déjà prises dans le cahier des charges (issue #26).

## Plan des lots d'application (hors skill)

Rédigé à l'étape 5 ; chaque lot sera une issue GitHub (to-tickets), à réaliser par l'agent Chef. Ordre de réalisation = ordre des lots.

| Lot | Contenu (lignes d'inventaire) | Fichiers cibles | Critères de réussite (commande du script + captures) | Dépendances | Phrase pour le lancer | Statut |
|---|---|---|---|---|---|---|
| Lot 1 · Socle | Navigation 3 rubriques, Bandeau d'aperçu, Fenêtre Oui / Non (composant), styles de base : variables de tokens.css (couleurs, Manrope + Bungee, grille 4/8, 3 styles de boutons, focus télé double anneau, focus de liste inset, lien discret .btn-quiet-danger), icônes Phosphor fill en fichiers locaux (CSP), thème sombre seul, renommages du lexique (Tirage, Mes chansons, Profil…) | site/style.css, site/index.html, site/app.js (navigation, bandeau), nouveaux fichiers d'icônes/polices dans site/ | npm test vert ; plus aucune couleur écrite en dur hors variables ; captures 390×844, 1280×800, 960×540 (?tv=1) de la navigation ; contrôle d'espacement sans violation | aucune | Applique le lot 1 de mon DESIGN.md | à faire |
| Lot 2 · Tirage | Tirage · accueil, Tirage · animation, Tirage · résultat, Réglages du tirage (liste + choix sur télé), Participants, Playlists, Pas de version karaoké, Mini-classement | site/index.html, site/style.css, site/app.js (bloc Tirage) | maquettes/lot1-tirage.html comme référence ; npm test (tests du tirage mis à jour) ; captures des 3 formats comparées aux maquettes ; « Tirer au sort » visible sans défiler sur téléphone ; contrôle d'espacement 0 violation | Lot 1 | Applique le lot 2 de mon DESIGN.md | à faire |
| Lot 3 · Lecteur et télé | Écran de démarrage télé, Lecteur vidéo (télé, téléphone paysage, PC, rideaux), Saisie télé (Dicter) | site/style.css, site/app.js (lecteur, mode télé, bloc Appli Android), site/boot.js | maquettes/lot3-lecteur.html ; npm test (lecteur, mode télé simulé) ; captures 960×540 ?tv=1, 844×390, 1280×800 ; le lecteur reste léger sur la télé (pas d'effets lourds) ; à faire vérifier sur la vraie télé par le propriétaire | Lot 1 | Applique le lot 3 de mon DESIGN.md | à faire |
| Lot 4 · Mes chansons | Mes chansons (liste, recherche, idées pour vous), Filtres et tri, Fiche chanson (enregistrement automatique + Annuler), Message « Ajoutée · Modifier », États vides, chargement et erreur | site/index.html, site/style.css, site/app.js (catalogue, filtres, fiche d'édition, ajouter) | maquettes/lot4-chansons.html ; npm test (ajout, modification, filtres, import) ; captures 3 formats ; PC en deux volets ; télé en liste + choix ; fusion des rubriques Catalogue et Ajouter | Lot 1 | Applique le lot 4 de mon DESIGN.md | à faire |
| Lot 5 · Profil | Profil, Connexion, Modifier le profil (dont Bienvenue et cadrage de photo), Amis, Chansons d'un ami, Importer, Options développeur, Fenêtres Oui / Non du profil | site/index.html, site/style.css, site/app.js (comptes, amis, import, réglages) | maquettes/lot5-profil.html ; npm test (comptes, amis, import YouTube) ; captures 3 formats ; Google et Android TV vérifiés par le propriétaire (non testables en local) | Lots 1 et 4 | Applique le lot 5 de mon DESIGN.md | à faire |
| Lot 6 · Jeu de soirée | Carte défi, Rebondissements, Jokers, Points gagnés, Terminer la soirée et podium (+ moteur de jeu : modes Tranquille / Show / Délire, points, jokers, rebondissements, défis) | site/app.js (nouveau bloc jeu), site/style.css, site/index.html | maquettes/lot2-jeu.html ; nouveaux tests dans tests/verifier.cjs (points, jokers, podium) ; captures 3 formats ; le spectacle (confettis) reste hors du lecteur sur télé ; fonctions nouvelles : prévoir un cahier des charges dans l'issue #26 | Lots 2 et 3 | Applique le lot 6 de mon DESIGN.md | à faire |
| Lot 7 · Finitions | nettoyage de l'ancien CSS et des anciens noms, vérification finale sur 3 largeurs PC (1280, 1440, 1920), accessibilité (focus, contrastes AA, mouvement réduit), ajout du script d'audit d'espacement dans outils/, mise à jour de AGENTS.md, docs/ et README, APP_VERSION | site/, outils/, AGENTS.md, docs/, README.md | npm test vert ; script d'audit d'espacement à 0 violation sur les 3 formats ; aucun mot du lexique interdit | Lots 1 à 6 | Applique le lot 7 de mon DESIGN.md | à faire |

## Audit UX de l'existant (refonte et mode UX)

Page visuelle : `travail/audit-parcours.html`. Appuis comptés sur le téléphone, mesurés dans l'appli (texte tapé non compté).

| Zone / écran | Action fréquente | Nombre d'endroits | Nombre de clics | Friction observée | Décision (supprimer / fusionner / déplacer / renommer / garder) |
|---|---|---|---|---|---|
| Tirage | Préparer une soirée | 4 étapes à l'écran + « Plus de filtres » | ≈ 9 → ≈ 7 | réglages étalés sous le bouton, passent sous la barre du bas ; animation de ~10 s impossible à passer | fusionner (résumé = bouton des réglages), déplacer (filtres avancés au fond) |
| Tirage | Chanson suivante en soirée | 3 noms pour « chantée » | 3 → 2 par chanson | « Chanté ! Au suivant » obligatoire | supprimer (comptage aux deux tiers) |
| Tirage · résultat | Lancer la vidéo | 2 noms (« Lancer la vidéo karaoké », « Chanter sur YouTube ») | 1 | 3 gros boutons de même poids | garder 1 principal + « Autre chanson » secondaire ; supprimer la difficulté affichée |
| Lecteur | Chanter | 10 commandes et boutons de secours | — | barre, son, plein écran, liste, coller, chercher, ouvrir | supprimer ; fusionner en « Autre vidéo » |
| Catalogue + Ajouter | Ajouter une chanson | 2 rubriques, 3 sources d'idées | 4 → 2 | fiche d'édition ouverte d'office ; aide de 3 lignes ; 2 listes déroulantes | fusionner en « Mes chansons » ; ajout direct + « Ajoutée · Modifier » |
| Catalogue · fiche | Modifier une chanson | 2 fiches (voir, modifier) | 5 → 3 | ambiance modifiable à 2 endroits ; étoiles et mentions iTunes dans la liste | fusionner en une fiche ; supprimer étoiles, grille, « Classer rapidement » |
| Réglages | Compte, import, sauvegarde | 6 cartes + bouton ⚙ + ligne d'état | — | paragraphes d'aide de 3 à 5 lignes | fusionner en « Profil » ; déplacer « Tester une version » dans les options développeur |

## Journal des décisions UX

| Zone / écran | Action ou élément | Avant (nombre, libellé…) | Décision (garder / fusionner / supprimer / déplacer / renommer) | Après (nombre, libellé…) | Statut (à traiter / audité / maquetté / validé / écarté) |
|---|---|---|---|---|---|

## Test de tâche (par zone)

Sans objet (mode Refondre).

## Classement des actions

| Action | Fréquente / rare | Importante / secondaire | Place dans l'écran |
|---|---|---|---|
| Tirer au sort | fréquente | importante | gros bouton central du Tirage (seul bouton principal) |
| Ouvrir les réglages du tirage | rare (début de soirée) | importante | le résumé sous le gros bouton est le bouton |
| Passer l'animation | fréquente | secondaire | un appui n'importe où (OK, clic, toucher) |
| Lancer la vidéo | fréquente | importante | bouton principal du résultat et de la fiche |
| C'est parti (carte défi) | fréquente en soirée | importante | bouton principal de la carte défi, démarre la vidéo |
| Autre chanson (seul) / jokers (à plusieurs) | fréquente | secondaire | bouton secondaire sous « Lancer la vidéo » |
| Passer son tour | rare | secondaire | bouton secondaire à côté de « Jokers », sous « Lancer la vidéo » |
| Ajouter à mes chansons (chanson de playlist) | rare | secondaire | petit bouton discret du résultat |
| Lecture/pause, −10 s, +10 s | fréquente | importante | rangée du lecteur, lecture/pause au centre |
| Autre vidéo | rare | secondaire | lien discret du lecteur |
| Chercher ou ajouter une chanson | fréquente | importante | champ en haut de Mes chansons |
| Ajouter (+) | fréquente | importante | au bout de chaque ligne « à ajouter » |
| Filtres et tri de Mes chansons | rare | secondaire | une rangée sous la recherche |
| Modifier une chanson | fréquente | secondaire | directement dans la fiche |
| Supprimer une chanson | rare | secondaire (dangereuse) | lien en bas de la fiche, avec confirmation |
| Terminer la soirée | rare | importante | ligne en bas des réglages du tirage, fenêtre Oui / Non |
| Compte, amis, Importer, Sauvegarde | rare | secondaire | sections de Profil |
| Options développeur | très rare | secondaire | cachées (7 appuis sur la version) |

## Relevé de l'existant (refonte uniquement)

Relevé le 2026-12-19 sur `site/` (version 2026.11.29) ; page visuelle : `travail/releve-existant.html`.

| Élément | Valeurs trouvées dans l'existant | À garder ? |
|---|---|---|
| Tailles de texte | 24 tailles (11 à 84 px) + 6 tailles « élastiques » ; sur la télé, textes de 13 à 16 px (minimum conseillé : 24 px) | à décider |
| Couleurs | 55 couleurs écrites en dur + 23 dégradés ; magenta #d4145a, jaune #ffd23f, prune #23081d, 3 couleurs d'ambiance | à décider |
| Polices | 2 : Bungee (titres), Inter (texte) ; 3 graisses (500, 600, 700) | à décider |
| Espacements | plus de 110 valeurs hors grille (3, 7, 10, 14, 18 px…) | non (grille de 4/8 px) |
| Styles de boutons | 10 variantes (.btn, main, big, small, ghost, icon, danger, next, yt, addcat) + puces, tuiles, liens | non (3 styles maximum) |
| Arrondis | 15 valeurs différentes (8 à 26 px, 50 %, 99 px, 999 px) | non (1 ou 2 valeurs) |
| Ombres et animations | 40 ombres ; 14 animations (ampoules, roue, rideaux, démarrage) | à décider |
| Emojis | 41 emojis différents, 117 fois dans l'interface | à décider |
| Cartes | chaque rubrique des Réglages est une carte ; étapes du tirage en cartes et tuiles | non |
| Noms différents pour la même chose | « J'ai chanté » / « Chanté ! Au suivant » / « Chantée » ; « Lancer la vidéo karaoké » / « Chanter sur YouTube » ; « Une autre chanson » / « Une autre » ; « Catalogue » / « Mon catalogue » ; « Réglages » / « Mon compte » ; vous et tu mélangés | non (voir Lexique) |
| Textes trop longs | paragraphes d'aide de 3 à 5 lignes dans Réglages (Mon compte, Ambiances, Importer, Tester une version), sous la recherche d'Ajouter, dans la fiche | non (aide ≤ 1 ligne) |
| Écrans concernés | tous | — |

Cibles tactiles : 35 éléments sous 48 px (boutons et champs à 44 px, interrupteurs à 22 px). Télé : aucun style de focus déclaré dans les règles de base (halo jaune ajouté à part).

## Éléments à garder (refonte uniquement)

Rien n'est retiré sans accord.

| Élément de l'existant | Gardé ? | Notes |
|---|---|---|
| Logo micro-dé | oui (🔒 issue #26) | à améliorer |
| Magenta #d4145a | oui (🔒 issue #26) | à améliorer |
| Jaune projecteur #ffd23f | oui (🔒 issue #26) | à améliorer |
| Prune #23081d | oui (🔒 issue #26) | à améliorer |
| Bungee (titres) | oui (🔒 issue #26) | à améliorer |
| Avatars dessinés (15 personnages) | oui | à retravailler si besoin |
| Ampoules du lecteur | oui | signature « scène de karaoké » |
| Roues animées (participants, ambiances) | oui | look à retravailler |
| Écran de démarrage télé | oui | |
| Emojis d'ambiance (🕺 🎸 💔) | oui | les seuls emojis gardés d'office ; les autres sont à remplacer |
| Thème clair | **non** | sombre partout (comme Spotify et Netflix) |
| Police Inter (texte) | **non** | nouvelle police de texte à choisir à l'étape 3 |

## Profil de départ

- **Profil choisi** : C · « Plateau de jeu » (inspiré de Duolingo) — choisi par le propriétaire : le plus ludique, va avec la gamification ; bandeau magenta, fond prune, boutons en relief (bord inférieur plus foncé), coins très arrondis (16 px), pochette encadrée. Garde-fou : une couleur = un sens, 3 styles de boutons, relief réservé aux boutons (jamais aux cartes ni aux textes) pour ne pas refaire « gadget ».
- **Touche d'un second profil** : Netflix pour la télé (focus très visible : agrandissement + liseré clair, textes ≥ 24 px, rangées horizontales).
- **Élément de caractère** : les ampoules de scène.
- **Signature** : « Notre signature : le cadre d'ampoules de scène ; on ne l'utilise que sur la vidéo du lecteur, la pochette de la chanson tirée et le podium. »
- **Variantes montrées** : `travail/variantes-profils.html` (A Coulisses / B Salle de concert / C Plateau de jeu ; signatures ampoules / projecteur / ticket coupé).

## Statuts

- ✅ **Réglé d'office** : une seule bonne réponse (bonne pratique imposée par le skill) ; le propriétaire peut la contester.
- 🔒 **Déjà tranché** : **SEULEMENT** si la demande ou le brief du propriétaire l'impose — **jamais** parce que « c'était déjà comme ça » dans l'existant.
- 💬 **Demandé** : choix de goût, posé au propriétaire.
- **Icônes et logo** : toujours 💬 (jamais décidés à la place du propriétaire) ; 🔒 seulement si la demande ou le brief l'impose.

---

## Gabarit de maquette

Nouvelle maquette : copier `ui-ux-kararoulette/gabarit-maquette.html` (couleurs, polices, boutons, cibles 48/40/48 px, cadres téléphone 390×844, ordinateur 1280×800 et télé 960×540 avec guides des marges 48/28 px, option télé réelle 1812×895 en commentaire). Dans `maquettes/`, remplacer `href="tokens.css"` par `href="../tokens.css"`.

## Réglages

(étape 3)

### Densité et espacements

| Réglage | Contenu | Statut |
|---|---|---|
| Grille | base 4 px, grille 8 px ; échelle 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px, aucune valeur hors grille | ✅ réglé d'office |
| Densité | C · Aérée partout (divertissement, télé et téléphone) : padding 16–24 px, écart de liste 12–16 px, sections 40–64 px | 🔒 l'usage l'impose (télé à 3 m, soirée) |
| Proximité | écart dans un groupe ≥ 2 fois plus petit qu'entre groupes (ex. 8 px / 24 px) | ✅ réglé d'office |
| Cibles | téléphone 48 px, PC 40 px, télé 56 px ; 8 px minimum entre deux cibles sur téléphone | 🔒 supports (étape 0) |
| Lignes de liste « Mes chansons » | 64 px sur téléphone (≈ 8 chansons à l'écran), 56 px sur PC, rangées horizontales sur la télé | ✅ réglé d'office |
| Télé | marges de sécurité 48 px à gauche et à droite, 28 px en haut et en bas (base 960×540) ; le focus agrandi (×1,05) reste dans les marges | ✅ réglé d'office |

### Typographie

| Réglage | Contenu | Statut |
|---|---|---|
| Polices | Bungee (titres courts, chiffres des points, podium) + Manrope (tout le texte, boutons compris) ; secours `system-ui, sans-serif` | 🔒 Bungee (issue #26) · 💬 Manrope demandé |
| Bungee jusqu'où | titres et points seulement, jamais dans les boutons | 💬 demandé |
| Graisses | 400 texte courant, 600 boutons, libellés et chiffres ; jamais de 300 ni de 3e graisse | ✅ réglé d'office |
| Échelle téléphone | légende 13 · texte 17 · titre de carte 20 · titre de section 22 · grand titre 28 px | ✅ réglé d'office |
| Échelle PC | légende 14 · texte 16 · titre de carte 20 · titre de section 24 · grand titre 32 px (soirée possible sur grand écran) | ✅ réglé d'office |
| Échelle télé | légende 24 · texte 28 · titre de carte 32 · titre de section 40 · grand titre 56 px | ✅ réglé d'office |
| Interligne | 1,4 texte courant, 1,1 titres Bungee ; aide d'une ligne maximum | ✅ réglé d'office |
| Majuscules | Bungee est tout en majuscules : réservé aux titres courts et aux chiffres ; jamais pour une phrase | ✅ réglé d'office |

### Couleurs

| Réglage | Contenu | Statut |
|---|---|---|
| Thème | sombre seul, sur toutes les plateformes, pas de bascule | 🔒 étape 0 |
| Couleurs gardées | magenta #d4145a, jaune #ffd23f, prune #23081d | 🔒 issue #26 |
| Contraste | AA : texte 4,5:1, grand texte et bordures de composants 3:1, vérifié sur chaque couple affiché | ✅ réglé d'office |
| Familles | 1 accent + gris teintés prune + 4 états (succès, avertissement, erreur, info), toujours avec un mot ou une icône | ✅ réglé d'office |
| Portée de l'accent | moyenne : bouton principal, sélection, focus télé, onglet actif | ✅ (divertissement) |
| Accent (agir) | jaune #ffd23f, texte #23081d dessus (12,9:1) : bouton principal, sélection, onglet actif, focus télé | 💬 demandé |
| Marque | magenta #d4145a : bandeau du haut et logo seulement, jamais pour agir (trop proche du rouge d'erreur) | 💬 demandé |
| Fond et surfaces | prune #23081d, surfaces #34112c, texte #f6ebf2 (16,1:1), atténué #d8b9cc (10,4:1) | 💬 demandé |
| Ambiances | pas de couleur propre : l'emoji et le mot portent l'ambiance (tuiles neutres) | 💬 demandé |
| Erreur | #ff6b5b (6,7:1) + ⚠ + texte ; autres états (succès, avertissement, info) à fixer dans tokens.css, toujours avec un mot | ✅ réglé d'office |

### Formes

| Réglage | Contenu | Statut |
|---|---|---|
| Arrondis | 16 px partout (boutons, tuiles, fenêtres), ronds pour avatars | 💬 étape 2 (profil C) |
| Relief | bord inférieur 4 px plus foncé, réservé aux boutons | 💬 étape 2 |
| Ombres | aucune sauf fenêtres par-dessus (une seule ombre douce) | ✅ réglé d'office |

### Icônes

| Réglage | Contenu | Statut |
|---|---|---|
| Style | Phosphor, version pleine (fill), une seule famille partout ; remplacent tous les emojis sauf 🕺 🎸 💔 des ambiances ; à intégrer en fichiers locaux dans `site/` (pas de CDN : la CSP l'interdirait) | 💬 demandé |
| Tailles | 24 px téléphone et PC, 32 px télé ; toujours avec un libellé dans la navigation | ✅ réglé d'office |
| Logo | gardé tel quel (micro-dé, lueur, étincelles) ; conseil donné : le simplifier pour le petit format | 💬 demandé |

### Mouvement

| Réglage | Contenu | Statut |
|---|---|---|
| Durées | 200–300 ms téléphone, 150–250 ms télé ; tout s'arrête si « réduire les animations » est activé | ✅ réglé d'office |
| Ton | spectacle aux moments forts seulement : rebond du « +N », confettis et ampoules sur les points, le podium et les roues ; partout ailleurs fondus courts (250 ms, glissement de 8 px) | 💬 demandé |
| Télé lente | sur la télé, pas de confettis ni d'effets lourds pendant la vidéo ; le spectacle reste hors du lecteur | ✅ réglé d'office |

### Composants

| Réglage | Contenu | Statut |
|---|---|---|
| Styles de boutons | 3 : principal jaune en relief, secondaire contour clair, petit lien souligné | ✅ réglé d'office |
| Focus télé | halo jaune 3 px + agrandissement ×1,05, un seul élément à la fois, toujours un élément sélectionné | ✅ réglé d'office |
| Navigation | barre d'onglets en bas sur téléphone, en haut sur PC et télé (Tirage, Mes chansons, Profil) | 💬 étape 0 |
| Réglages sur télé | modèle unique « liste à gauche, choix à droite » : lignes de 56 px (intitulé + valeur actuelle), focus inset jaune 3 px sans agrandissement (8 px entre lignes), choix de la ligne en cours en colonne à droite avec ✓ sur le choix actuel, un seul bouton principal en bas à gauche ; utilisé par Réglages du tirage, Filtres et tri, Fiche chanson | 💬 demandé |
| Actions destructrices | lien souligné discret (couleur atténuée, taille de légende, sans icône), placé en bas et loin du bouton principal ; le rouge n'apparaît que dans la fenêtre de confirmation | ✅ réglé d'office (bonne pratique, demandée par le propriétaire) |

#### Boutons « HD » (#72, validé sur maquette)

- **Or satiné** (action principale et choix actif : `.btn.main`, `.btn[aria-pressed=true]`, `.seg` / `.tile` / `.mode-card` actifs, onglet actif, bouton rond « + ») : dégradé or avec reflet, relief de 4 px, texte prune `#2a0b22` ; pilule (999 px), tuiles 20 px, boutons ronds 50 %.
- **Verre prune** (boutons secondaires à contour : `.btn`, `.fbtn`, `.tgt`, `.grow`, « Réglages du tirage », fermer / retour, « ✕ ») : fond prune vitré, contour dégradé rose (`#ffa6cf` → `#ff3f8e` → `#e0206f`), halo discret, texte `#fff0f7` ; pilule pour les boutons, rayon 16 px conservé pour les lignes.
- **Prune sombre** (choix non sélectionnés des groupes `.seg`, `.tiles3`, `.tiles4`) : fond prune sombre, contour dégradé discret (`#a0618c` → `#965481`, ≥ 3:1 sur le fond prune et sur les feuilles), texte courant, sans halo rose.
- **États** : désactivé à opacité .42 (forme gardée) ; appui = déplacement de 2 px vers le bas et relief réduit ; focus clavier jaune inchangé, focus télé = ombre de repos + double anneau prune/jaune + ×1,05. Le bouton rond « Tirer au sort » (`.roulette`), `.btn.danger`, le bouton Google, la barre du lecteur et les liens soulignés ne changent pas.

---

## Stratégie d'application (si livraison = application au code ; remplie à l'étape 5, pour l'application hors skill)

- Livraison : maquettes puis issues de travail ; l'application se code hors du skill, lot par lot.
- Méthode : to-tickets crée une issue par lot (étiquettes interface et télé), l'agent Chef réalise chaque issue sur une branche issue-<n>-<mot-clé> et ouvre une PR (Closes #n) ; le propriétaire merge. Chaque lot touche site/ : grouper les merges pour économiser les crédits Netlify (15 crédits par déploiement de production), utiliser l'aperçu gratuit de la PR et l'adresse ?tv=1 pour la télé.
- Référence visuelle : les cinq maquettes ui-ux-kararoulette/maquettes/lot1…lot5 et tokens.css ; en cas d'écart, la maquette fait foi.
- Contrôle : npm test, captures 390×844 / 1280×800 / 960×540 ?tv=1, audit d'espacement (scripts de travail dans le dossier temporaire du projet : à copier dans outils/ au lot 7).
- Hors maquettes (à décider avant le lot concerné) : moteur de jeu du lot 6 (nouvelles fonctions), connexion Google native sur Android TV, vérification sur la vraie télé.

---

## Journal des décisions

| Date | Étape | Type | Décision ou règle contestée | Pourquoi / réponse du skill | Décision retenue |
|---|---|---|---|---|---|
| 2026-12-19 | 0 | Décision | Mode de séance Guidé | refonte de tout l'outil | 💬 demandé |
| 2026-12-19 | 0 | Décision | Refondre, tout l'outil, gamification comprise | issue #26 | 🔒 déjà tranché |
| 2026-12-19 | 0 | Décision | Supports télé (56 px), téléphone Android et iPhone (48 px), PC (40 px) | issue #26 + réponse du propriétaire | 🔒 déjà tranché |
| 2026-12-19 | 0 | Décision | Tutoiement partout | plus festif, les défis tutoient déjà | 💬 demandé |
| 2026-12-19 | 0 | Décision | Garder magenta, jaune, prune, Bungee, logo micro-dé (à améliorer) | issue #26 | 🔒 déjà tranché |
| 2026-12-19 | 0 | Décision | Livraison : maquettes puis plan des lots pour `to-tickets` | réponse du propriétaire | 🔒 déjà tranché |
| 2026-12-19 | 0 | Décision | Gardés : avatars, ampoules du lecteur, roues, écran de démarrage télé, emojis d'ambiance ; abandonnés : thème clair (sombre partout), police Inter | réponse du propriétaire | 💬 demandé |
| 2026-12-19 | 0 | Décision | « Mes chansons » partout (plus de « catalogue ») | un mot = une chose | 💬 demandé |
| 2026-12-19 | 0 | Décision | Inventaire de 31 écrans validé | réponse du propriétaire | 💬 demandé |
| 2026-12-19 | 1 | Décision | Audit des 4 parcours validé, y compris « le résumé des réglages sert de bouton » | moins d'éléments sur le tirage | 💬 demandé |
| 2026-12-19 | 1 | Décision | Fiche chanson : enregistrement automatique + message « Enregistré · Annuler » | une modification à la fois ; plus simple à la télécommande | 💬 demandé |
| 2026-12-19 | 2 | Décision | Profil C « Plateau de jeu » + touche Netflix pour la télé (conseil du skill : B ; le propriétaire préfère le côté jeu) | va avec la gamification ; garde-fous notés dans « Profil de départ » | 💬 demandé |
| 2026-12-19 | 2 | Décision | Signature : ampoules de scène (vidéo, pochette tirée, podium) | dit « karaoké » au premier coup d'œil, déjà gardées | 💬 demandé |
| 2026-12-19 | 2 | Décision | Ambition : original, mais doit rester intuitif | réponse du propriétaire | 💬 demandé |
| 2026-12-19 | 1 | Décision | Défi dans une fenêtre à part après “Lancer la vidéo” | effet de surprise, au prix d'un appui de plus (conseil : sur le résultat) | 💬 demandé |
| 2026-12-19 | 1 | Décision | Après les points, retour au Tirage (pas de roue qui repart seule) | petite pause entre deux chansons | 💬 demandé |
| 2026-12-19 | 1 | Décision | Mini-classement toujours visible sur l'accueil du Tirage en soirée | entretient la compétition | 💬 demandé |
| 2026-12-19 | 3 | Décision | Police du texte : Manrope | nette, chiffres bien dessinés, ne se bat pas avec Bungee (conseil suivi) | 💬 demandé |
| 2026-12-19 | 3 | Décision | Bungee pour titres et points seulement | boutons lisibles, surtout à la télé (conseil suivi) | 💬 demandé |
| 2026-12-19 | 3 | Décision | Jaune pour agir, magenta = marque | un seul sens par couleur (le magenta est proche du rouge d'erreur) (conseil suivi) | 💬 demandé |
| 2026-12-19 | 3 | Décision | Ambiances sans couleur (l'emoji suffit) | moins de couleurs à l'écran (conseil suivi) | 💬 demandé |
| 2026-12-19 | 3 | Décision | Fond prune (#23081d) | l'ambiance actuelle, chaleureuse (conseil suivi) | 💬 demandé |
| 2026-12-19 | 3 | Décision | Icônes pleines (Phosphor fill) | se voient mieux de loin, une seule famille (conseil suivi) | 💬 demandé |
| 2026-12-19 | 3 | Décision | Logo gardé tel quel | conseil : simplifier pour le petit format ; choix du propriétaire | 💬 demandé |
| 2026-12-19 | 3 | Décision | Spectacle aux moments forts (points, podium, roues ; sobre ailleurs) | ambiance jeu télévisé sans gêner la vidéo (conseil suivi) | 💬 demandé |
| 2026-12-19 | 4 | Décision | Fabrication des maquettes : générateur pour la planche de style, écrans de jeu dessinés à la main (maquettes/) | le générateur ne sait pas dessiner roue, pochette à ampoules, lecteur | 💬 demandé |
| 2026-12-19 | 4 | Décision | Focus télé : double anneau prune puis jaune | un halo jaune ne se voit pas sur un bouton jaune | ✅ réglé d'office |
| 2026-12-19 | 4 | Contestation | « Tirer au sort » en roulette ronde avec texte en Bungee (exception à « jamais de Bungee dans les boutons ») | demande du propriétaire (l'ancien bouton rond avait plus de caractère) ; seul bouton concerné | 💬 demandé |
| 2026-12-19 | 4 | Décision | Bouton des réglages du tirage : libellé + pastilles visuelles (avatars empilés, source, mode, ambiance) au lieu du résumé écrit | se lit d'un coup d'œil | 💬 demandé |
| 2026-12-19 | 4 | Décision | « Terminer la soirée » rangé en bas des réglages du tirage (plus sur l'accueil) | action rare | 💬 demandé |
| 2026-12-19 | 4 | Décision | Pas d'ampoules autour des roues (signature limitée à vidéo, pochette tirée, podium) | choix du propriétaire | 💬 demandé |
| 2026-12-19 | 4 | Décision | Résultat : plus d'ambiance ni de pastille Extrait (l'extrait se lance seul) ; Jokers et Passer son tour en deux boutons secondaires égaux, compte de jokers en pastille ; télé : plus d'« Ajouter à mes chansons » ni de mention de playlist | écran plus simple | 💬 demandé |
| 2026-12-19 | 4 | Décision | Réglages du tirage sur la télé : même principe visuel que le téléphone (avatars, tuiles), en plein écran 2 colonnes | plus visuel que la liste | 💬 demandé |
| 2026-12-19 | 4 | Décision | Télé : 24 px minimum entre deux éléments sélectionnables, 32 px entre groupes ; on retire du contenu plutôt que de serrer | le focus agrandi empiétait sur les voisins (retour du propriétaire) | 💬 demandé |
| 2026-12-19 | 4 | Décision | Podium : gagnants posés sur leur marche (la marche ne porte que la médaille), plus de ligne « Bonus courage » ; écarts minimum 8 px entre éléments, 16 px dans un bloc, 24 px entre groupes | podium jugé « cheap », espaces trop serrés (retour du propriétaire) | 💬 demandé |
| 2026-12-19 | 4 | Décision | Règles d'espacement télé vérifiées par un script d'audit : 8 px entre éléments, 16 px dans tuiles/cartes/fenêtres (4 côtés), 32 px entre groupes, intitulé 2 fois plus près de son contenu, 24 px entre éléments sélectionnables ; téléphone et PC à faire ensuite | demande du propriétaire après le podium | 💬 demandé |
| 2026-12-19 | 4 | Décision | Audit d'espacement étendu au téléphone et au PC (8 px entre éléments, 16 px de marge dans boutons/tuiles/cartes, 12 px pour petites pastilles, cibles 48 px tél / 40 px PC) ; sur téléphone, « Jokers » et « Passer son tour » sont empilés en pleine largeur (deux boutons côte à côte ne tenaient pas avec 16 px de marge) ; couronne du classement et du podium posée au-dessus de l'avatar | corrections de 17 cadres des paquets 1 et 2, contrôle à 0 violation | 💬 demandé |
| 2026-12-19 | 4 | Décision | Paquet 2 Jeu de soirée validé (dont jokers et « Passer son tour » empilés sur téléphone, boutons PC plus hauts) | validation du propriétaire | 💬 demandé |
| 2026-12-19 | 4 | Décision | Lecteur télé : vidéo plein écran dans son cadre d'ampoules, menu en bas ouvert par n'importe quelle touche (−10 s, lecture/pause, +10 s, titre, Autre vidéo, rappel du défi), rideaux Prêt ? / En pause / Bravo ! ; saisie télé : dictée d'abord, clavier de secours (touches espacées de 24 px) ; plus de bouton « Chantée » dans le lecteur (comptée aux deux tiers) | cohérent avec le lexique et le journal précédent | 💬 demandé |
| 2026-12-19 | 4 | Décision | Lecteur : télé = vidéo la plus grande possible avec barre de menu basse de 88 px et défi en pastille en haut ; téléphone = bascule automatique en paysage (écran « Tourne ton téléphone » si l'iPhone reste à la verticale) ; PC = vidéo sur toute la largeur, commandes en une bande dessous | retours du propriétaire (menu trop grand, vue portrait serrée) | 💬 demandé |
| 2026-12-19 | 4 | Décision | Paquet 3 Télé et lecteur validé | validation du propriétaire (l'icône étoile du défi gardée ; remplaçable par une icône plus sobre si elle gêne) | 💬 demandé |
| 2026-12-19 | 4 | Décision | Écrans de réglages télé (Réglages du tirage, Filtres et tri, Fiche chanson) refaits en « liste à gauche, choix à droite » | retour du propriétaire : écrans brouillons, trop de choix à la fois, pas de hiérarchie | 💬 demandé |
| 2026-12-19 | 4 | Décision | « Supprimer cette chanson » et « Terminer la soirée » en lien discret, rouge seulement à la confirmation | retour du propriétaire (bonne pratique : action destructrice peu visible) ; appliqué sur télé, téléphone et PC | 💬 demandé |
| 2026-12-19 | 4 | Décision | Paquet 4 Mes chansons validé (PC en deux volets liste + fiche ; télé en liste + choix) | validation du propriétaire | 💬 demandé |
| 2026-12-22 | 6 | Décision | Boutons « HD » (#72) : or satiné pour l'action principale et les choix actifs, verre prune à contour rose dégradé pour les boutons secondaires, prune sombre pour les choix inactifs ; pilules, relief 4 px, appui 2 px, désactivé .42 ; roulette « Tirer au sort » et polices inchangées | les boutons étaient jugés trop simples (« cheap ») ; style validé par le propriétaire sur maquette | 💬 demandé |

## Journal de preuves

| Étape | Fiches réellement lues | Commande du script + résultat résumé | Captures prises (fichiers) | État (terminée / en cours) | Message de fin d'étape (✔) |
|---|---|---|---|---|---|
| 0 Cadrage | 00 | `capture.py --inventaire site/index.html` : 35 candidats ; `controle.py site --existant --support android,ios,pc` : 24 tailles, 55 couleurs en dur, >110 espacements hors grille, 35 cibles < 48 px ; `controle.py site/index.html --existant --support tv` : textes télé 16 px, pas de focus de base | travail/avant/ : 17 captures (téléphone clair et sombre, PC, télé) | terminée | oui |
| 1 UX | 01, 12 | appuis comptés à la main dans l'appli (Playwright, téléphone 390 px) | travail/audit-parcours.html (capture 1440 px regardée) | terminée | oui |
| 2 Profil | 10-profils-references (index), profils spotify-mobile, netflix, plex, duolingo ; 10-liste-noire (éléments de caractère) | — | travail/variantes-profils.html (capture 1440 px regardée) | terminée | oui |
| 1b Schéma de soirée | 01 | — | travail/parcours-soiree.html (capture 1440 px regardée) | terminée | oui |
| 3 séries 1-2 | 03, 09, 04 | — | travail/variantes-typo.html (capture 1440 px regardée) | terminée | oui |
| 3 série 3 | 05, 08 | contrastes WCAG calculés (tous ≥ 4,5:1) | travail/variantes-couleurs.html (capture 1440 px regardée) | terminée | oui |
| 3 série 4 | 06, 08, 09 | — | travail/variantes-forme.html (capture 1440 px regardée) | terminée | oui |
| 4 paquet 1 Tirage | 00, 06 | generer.py --strict : 0 slot non rempli ; controle.py : 12 ✅ 1 ⚠️ 0 ❌ (lexique : « titre » dans des noms de champs) ; vérifications Playwright du paquet : 0 erreur, 0 débordement, focus télé ≥ 13 px de ses voisins | maquettes/lot1-tirage.html (15 puis 14 cadres, 3 tours de retours du propriétaire, captures regardées à 1440 px) | terminée | oui |
| 4 paquet 2 Jeu de soirée | 00, 06 | audit Playwright des espacements télé (12 cadres) puis téléphone et PC (17 cadres, lots 1 et 2) : 0 violation après corrections | maquettes/lot2-jeu.html (15 cadres), captures regardées à 1440 px | terminée | oui |
| 4 paquet 3 Télé et lecteur | 00, 06 | audits Playwright d'espacement : télé 9 cadres, téléphone 1, PC 1 : 0 violation ; 0 erreur de console | maquettes/lot3-lecteur.html (13 cadres après 2 tours de retours du propriétaire), captures regardées | terminée | oui |
| 4 paquet 4 Mes chansons | 00, 06 | audits Playwright d'espacement : télé 5 cadres, téléphone/PC 13 cadres : 0 violation après 3 tours de retours ; 0 erreur de console | maquettes/lot4-chansons.html (18 cadres), captures regardées | terminée | oui |
| 4 paquet 5 Profil | 00, 06 | audits Playwright d'espacement : télé 5 cadres, téléphone/PC 19 cadres : 0 violation ; controle.py sur les 5 maquettes : faux positifs expliqués (focus = classe .tv-focus, mots du lexique en usage normal), vrais défauts corrigés (« Valider », lien de 5 mots, « catalogue », « Import ») ; couverture : 30 lignes d'inventaire sur 31 ont leur cadre, Mini-classement couvert dans Tirage · accueil | maquettes/lot5-profil.html (24 cadres), captures regardées | terminée | oui |
| 4 contrôle final | 00, 06, 10-liste-noire | voir ligne précédente ; lots 1 à 5 : 0 violation d'espacement | maquettes/lot1…lot5 | terminée | oui |
| 5 Livraison | aucune | — | — | terminée | oui |

## Contrôle qualité (étape 4)

Fait : audits d'espacement (télé, téléphone, PC) à 0 violation sur les 5 maquettes ; script controle.py : faux positifs expliqués, vrais défauts corrigés ; couverture de l'inventaire vérifiée (voir Journal de preuves).

## Fichier de réglages généré

| Fichier | Chemin | Date |
|---|---|---|
| Variables CSS (`tokens.css`) | ui-ux-kararoulette/tokens.css | 2026-12-19 |
| Version Tailwind (si le projet l'utilise) | sans objet | |
| Page d'aperçu (`apercu.html`) | ui-ux-kararoulette/apercu.html | 2026-12-19 |
| Écrans (`ecrans.html`) | ui-ux-kararoulette/ecrans.html (générique) + maquettes/lot1-tirage.html | 2026-12-19 |
| Maquettes validées | ui-ux-kararoulette/maquettes/lot1-tirage.html, lot2-jeu.html, lot3-lecteur.html, lot4-chansons.html, lot5-profil.html | 2026-12-19 |

## Livré réellement

Hors skill : l'application se code lot par lot à partir de ce carnet (voir Plan des lots).

## Mesure de séance

| Conversation | Étapes/lots traités | Nombre de messages | Consommation (si le propriétaire la donne) | Remarques |
|---|---|---|---|---|
| conversation 1 | étape 0 | en cours | non donnée | cadrage commencé en mode Plan |
| conversation 2 | étape 4 : paquet 1 validé, paquet 2 maquetté, audit télé | — | non donnée | 4 tours de retours sur le paquet 1, 4 sur le paquet 2 |
| conversation 3 | étape 4 : paquets 2 à 5, contrôle final, étape 5 | — | non donnée | 5 paquets validés, 3 tours de retours sur les écrans télé, reprise « liste + choix » |

## À retenir

1. Sombre, prune/jaune/magenta, Bungee pour les titres et les points, Manrope pour tout le texte : une couleur = un sens (jaune = agir, magenta = marque).
2. Un seul bouton principal par écran ; sur télé, réglages en « liste à gauche, choix à droite » ; actions destructrices en lien discret, rouge seulement à la confirmation.
3. Un mot = une chose (voir Lexique) ; cibles 48 px téléphone, 40 px PC, 56 px télé ; ampoules seulement sur la vidéo, la pochette tirée et le podium.
