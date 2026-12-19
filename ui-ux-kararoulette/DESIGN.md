# Carnet de bord : Kararoulette

## Point de reprise

| Champ | Réponse |
|---|---|
| Dernière étape terminée | aucune (étape 0 · Cadrage en cours : inventaire et relevé faits, attente de « ce qu'on garde ») |
| Mode | conception |
| Prochaine action | faire valider l'inventaire et « Éléments à garder », puis étape 1 · UX |
| Statut d'avancement (sortie de `avancement.py`) | 0/5 étapes terminées, 0 lot |
| Phrase pour reprendre dans une nouvelle conversation | reprends mon DESIGN.md (dossier `ui-ux-kararoulette/`, branche `issue-26-charte`) |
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
| **Ambition visuelle** | affirmé (à confirmer à l'étape 2) + « scène de karaoké », « soirée entre amis » ; esprit Spotify et Netflix avec une identité forte |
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
| Mes chansons | Catalogue (à confirmer : voir question « Mon catalogue ») | rubrique qui réunit catalogue, recherche et ajout |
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
| Sans karaoké | non trouvée, indisponible | marque d'une chanson sans version karaoké |
| Playlist | liste, sélection | toujours Deezer |
| Fiche | édition, fiche d'édition, détail | une seule fiche par chanson |
| Participants | joueurs, personnes, chanteurs | « Qui chante ? » |
| Invité | guest | participant sans compte |
| Ami | contact | participant avec compte |
| Mode de soirée | niveau, difficulté du jeu | Tranquille, Show, Délire |
| Défi | gage, épreuve | Scène (Show) ou Délire (Délire) |
| Joker | bonus, carte | Autre chanson, Au choix, Appel à un ami, Bouclier |
| Rebondissement | événement, surprise, twist | 7 types |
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
| 1 | (étape 1) | | |

## Parcours des tâches (mode UX)

Sans objet (mode Refondre ; les parcours sont audités à l'étape 1).

## Inventaire des écrans, fenêtres et menus

Inventaire de l'appli **cible** (cahier des charges #26), avec la capture de l'écran actuel le plus proche (`travail/avant/`). Les captures « avant » sont prises sur le téléphone (390 px) sauf mention.

### Écrans et objectif de chacun

| Écran / fenêtre / menu | Famille | Objectif | Capture avant | Statut | Lot d'application | Remarque |
|---|---|---|---|---|---|---|
| Navigation 3 rubriques | onglets | Passer entre Tirage, Mes chansons et Profil | tel-clair-01-tirage.png, pc-clair-01-tirage.png | à traiter | | barre en bas sur téléphone, en haut sur PC et télé |
| Écran de démarrage télé | écran | Faire patienter avec le logo au lancement sur la télé | aucune | à traiter | | |
| Tirage · accueil | écran | Lancer un tirage d'un seul geste et voir le résumé des réglages | tel-clair-01-tirage.png, tv-01-tirage.png | à traiter | | + mini-classement en soirée |
| Tirage · animation | écran | Faire le spectacle (roue des participants, roue des ambiances, défilement) et pouvoir le sauter | aucune | à traiter | | |
| Tirage · résultat | écran | Voir la chanson tirée et lancer la vidéo | tel-clair-02-resultat.png | à traiter | | seul : Autre chanson ; à plusieurs : jokers, Passer son tour |
| Réglages du tirage | panneau | Choisir qui chante, d'où viennent les chansons, l'ambiance, le mode de soirée, les filtres avancés | tv-02-reglages.png, tel-clair-04-filtres.png | à traiter | | |
| Participants | fenêtre | Ajouter ou retirer des amis et des invités | tel-clair-05-participants.png | à traiter | | |
| Playlists | fenêtre | Choisir une ou plusieurs playlists Deezer | tel-clair-06-playlists.png | à traiter | | |
| Pas de version karaoké | message | Expliquer qu'aucune vidéo karaoké n'existe et tirer une autre chanson sans joker | aucune | à traiter | | |
| Carte défi | fenêtre | Annoncer le défi avant la vidéo | aucune | à traiter | | nouveau (jeu) |
| Rebondissements | fenêtre | Annoncer et jouer un rebondissement (mystère, cadeau, relais, chœur, blind test, roue de la fortune, vol de joker) | aucune | à traiter | | nouveau (jeu) |
| Jokers | panneau | Voir ses jokers et en utiliser un (dont « Au choix » : 3 chansons proposées) | aucune | à traiter | | nouveau (jeu) |
| Points gagnés | message | Montrer « +15 » après chaque chanson | aucune | à traiter | | nouveau (jeu) |
| Mini-classement | panneau | Voir les points de la soirée depuis le tirage | aucune | à traiter | | nouveau (jeu) |
| Terminer la soirée et podium | fenêtre | Confirmer la fin de soirée et fêter le podium | aucune | à traiter | | nouveau (jeu) |
| Lecteur vidéo | écran | Chanter sur la vidéo karaoké (lecture/pause, −10 s, +10 s, Autre vidéo, rappel du défi) | tel-clair-03-lecteur.png | à traiter | | rideaux de démarrage, pause et fin |
| Mes chansons | liste | Chercher, retrouver et ajouter des chansons, puis piocher dans « Idées pour vous » | tel-clair-07-catalogue.png, tel-clair-10-ajouter.png, pc-clair-02-catalogue.png | à traiter | | |
| Filtres et tri | panneau | Filtrer et trier mes chansons (dont « Sans ambiance ») | tel-clair-04-filtres.png | à traiter | | |
| Fiche chanson | formulaire | Voir et modifier une chanson au même endroit | tel-clair-08-fiche.png, tel-clair-09-edition.png | à traiter | | version télé à choix (favori, ambiance, difficulté, sans karaoké, supprimer) |
| Message « Ajoutée · Modifier » | message | Confirmer un ajout et ouvrir la fiche d'un appui | aucune | à traiter | | |
| Saisie télé (Dicter) | fenêtre | Écrire à la télécommande : dictée d'abord, clavier en secours | aucune | à traiter | | |
| Profil | écran | Retrouver compte, pseudo, avatar, amis, import, réglages, sauvegarde, À propos | tel-clair-11-reglages.png | à traiter | | |
| Connexion | formulaire | Se connecter ou créer un compte (Google ou e-mail) | tel-clair-11-reglages.png | à traiter | | |
| Modifier le profil | formulaire | Choisir pseudo et avatar (personnage ou photo cadrée) | aucune | à traiter | | dont « Bienvenue » au premier compte |
| Amis | liste | Chercher un ami, répondre aux demandes, voir ses amis | aucune | à traiter | | |
| Chansons d'un ami | fenêtre | Parcourir les chansons d'un ami et en copier | aucune | à traiter | | |
| Importer | écran | Importer un fichier ou une playlist YouTube, mettre à jour les playlists importées | tel-clair-11-reglages.png | à traiter | | |
| Options développeur | écran | Tester une version avant publication et régler le jeu | tel-clair-11-reglages.png | à traiter | | cachées (7 appuis) |
| Fenêtre Oui / Non | fenêtre | Confirmer une action importante (supprimer, terminer, se déconnecter) | aucune | à traiter | | |
| Bandeau d'aperçu | message | Signaler qu'on est sur une version de test | aucune | à traiter | | |
| États vides, chargement et erreur | état vide / chargement / erreur | Dire quoi faire quand il n'y a rien, que ça charge ou que ça échoue (hors ligne, synchronisation) | aucune | à traiter | | |

## Inventaire des fonctionnalités

Sans objet : les décisions garder / fusionner / supprimer sont déjà prises dans le cahier des charges (issue #26).

## Plan des lots d'application (hors skill)

(étape 5)

| Lot | Contenu (lignes d'inventaire) | Fichiers cibles | Critères de réussite (commande du script + captures) | Dépendances | Phrase pour le lancer | Statut |
|---|---|---|---|---|---|---|

## Audit UX de l'existant (refonte et mode UX)

(étape 1)

| Zone / écran | Action fréquente | Nombre d'endroits | Nombre de clics | Friction observée | Décision (supprimer / fusionner / déplacer / renommer / garder) |
|---|---|---|---|---|---|

## Journal des décisions UX

| Zone / écran | Action ou élément | Avant (nombre, libellé…) | Décision (garder / fusionner / supprimer / déplacer / renommer) | Après (nombre, libellé…) | Statut (à traiter / audité / maquetté / validé / écarté) |
|---|---|---|---|---|---|

## Test de tâche (par zone)

Sans objet (mode Refondre).

## Classement des actions

(étape 1)

| Action | Fréquente / rare | Importante / secondaire | Place dans l'écran |
|---|---|---|---|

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
| Autres éléments | à décider | voir question du 2026-12-19 |

## Profil de départ

- **Profil choisi** : (étape 2)
- **Touche d'un second profil** :
- **Élément de caractère** :
- **Signature** :

## Statuts

- ✅ **Réglé d'office** : une seule bonne réponse (bonne pratique imposée par le skill) ; le propriétaire peut la contester.
- 🔒 **Déjà tranché** : **SEULEMENT** si la demande ou le brief du propriétaire l'impose — **jamais** parce que « c'était déjà comme ça » dans l'existant.
- 💬 **Demandé** : choix de goût, posé au propriétaire.
- **Icônes et logo** : toujours 💬 (jamais décidés à la place du propriétaire) ; 🔒 seulement si la demande ou le brief l'impose.

---

## Réglages

(étape 3)

### Densité et espacements

| Réglage | Contenu | Statut |
|---|---|---|

### Typographie

| Réglage | Contenu | Statut |
|---|---|---|

### Couleurs

| Réglage | Contenu | Statut |
|---|---|---|

### Formes

| Réglage | Contenu | Statut |
|---|---|---|

### Icônes

| Réglage | Contenu | Statut |
|---|---|---|

### Mouvement

| Réglage | Contenu | Statut |
|---|---|---|

### Composants

| Réglage | Contenu | Statut |
|---|---|---|

---

## Stratégie d'application (si livraison = application au code ; remplie à l'étape 5, pour l'application hors skill)

Sans objet (livraison : maquettes, puis issues de travail).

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

## Journal de preuves

| Étape | Fiches réellement lues | Commande du script + résultat résumé | Captures prises (fichiers) | État (terminée / en cours) | Message de fin d'étape (✔) |
|---|---|---|---|---|---|
| 0 Cadrage | 00 | `capture.py --inventaire site/index.html` : 35 candidats ; `controle.py site --existant --support android,ios,pc` : 24 tailles, 55 couleurs en dur, >110 espacements hors grille, 35 cibles < 48 px ; `controle.py site/index.html --existant --support tv` : textes télé 16 px, pas de focus de base | travail/avant/ : 17 captures (téléphone clair et sombre, PC, télé) | en cours | non |

## Contrôle qualité (étape 4)

(étape 4)

## Fichier de réglages généré

| Fichier | Chemin | Date |
|---|---|---|
| Variables CSS (`tokens.css`) | (étape 3) | |
| Version Tailwind (si le projet l'utilise) | sans objet | |
| Page d'aperçu (`apercu.html`) | (étape 4) | |
| Écrans (`ecrans.html`) | (étape 4) | |

## Livré réellement

Hors skill.

## Mesure de séance

| Conversation | Étapes/lots traités | Nombre de messages | Consommation (si le propriétaire la donne) | Remarques |
|---|---|---|---|---|
| conversation 1 | étape 0 | en cours | non donnée | cadrage commencé en mode Plan |

## À retenir

1. (étape 5)
