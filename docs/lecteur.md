# Lecteur vidéo

Le lecteur (`site/app.js`) intègre `www.youtube-nocookie.com` et le pilote par `postMessage` (messages acceptés seulement de `YT_HOST` et de notre iframe). Refus du propriétaire : pas de lecteurs YouTube non officiels, téléchargement, blocage de pub, vitesse ni hauteur (impossible sur YouTube intégré) ; KaraFun n'a pas d'API publique pour un particulier.

## Comptage

- Pas de bouton « J'ai chanté » : une chanson tirée pour la soirée est comptée seule quand le lecteur signale une lecture réelle qui avance et atteint les 2/3 de la durée (`ytCount` puis `partyDone` et points). Un saut de ±10 s pose `seekPend` et son saut est ignoré (on ne triche pas). `yt.counted` n'est jamais remis à zéro ; `partyDone` ne fait rien sans chanson en cours.
- Une chanson ouverte depuis la fiche n'est jamais comptée (pas de `fromDraw`). Le chanteur affiché et le défi sont gardés dans le lecteur à l'ouverture. Fin de vidéo : rideau « Bravo ! », « La roue arrive… », 3,5 s, puis retour au Tirage (`closePlayer`) ; une vidéo hors tirage propose « Rejouer ».

## Barre de commandes et pastille de défi

- Barre flottante : titre (Bungee jaune) + artiste, séparateur or, bouton lecture/pause rond 66 px, temps, barre de progression rôle slider (glisser, clavier ◀ ▶ = ±10 s), durée, pastille du chanteur, « Autre vidéo ». Pas de boutons −10 s / +10 s, ni muet, ni plein écran.
- Une seule classe d'état (`menu`) et un seul minuteur de 4 s (`PL_MENU_MS`) pilotent la barre et la pastille de défi : visibles 4 s au premier lancement, chaque interaction les réaffiche 4 s ; jamais cachées pendant un glissement (`pvDrag`), le survol de la barre en plein écran PC (`pcBarHover`), ni en pause (le minuteur repart à la reprise). Sur PC en fenêtre, la bande sous la vidéo reste toujours visible ; seule la pastille suit les 4 s.
- Un clic sur le fond de la barre ou sur la pastille les cache tout de suite (`plHideManual`) ; boutons, barre de progression et pastille du chanteur gardent leur action et prolongent le minuteur. Après un masquage manuel, la souris est ignorée ~600 ms et doit bouger de plus de 6 px (`plManualGuard`) avant de réafficher. Au téléphone, ce clic ne déclenche pas celui de la vidéo.
- Pastille de défi : « ★ Défi » sur jaune puis texte du défi en gras, en haut de la vidéo, alignée sur la barre, jamais hors de la vidéo, masquée sans défi ; elle réserve 48 px à droite pour ne pas couvrir la croix de fermeture.

## Dispositions

- **Télé** : cadre d'ampoules plein écran sous le bandeau d'aperçu, bandes latérales prune rayées, vidéo 16:9 la plus grande possible et centrée ; barre sur deux lignes. La vidéo démarre **en pause** (`autoplay=0`) sur le rideau « Prêt ? » (chanteur, titre, artiste, « Lancer la vidéo ») ; rideau « En pause » + « Reprendre ». **N'importe quelle** touche de la télécommande ouvre le menu (◀ ▶ ±10 s, OK lecture/pause, ▲▼ focus entre boutons, touches média si présentes) ; une souris qui bouge (> 6 px) ou un clic l'ouvre aussi. Retour ferme le menu puis le lecteur.
- **Téléphone** : verrouillage en paysage (`screen.orientation.lock`) ; si l'écran reste en portrait, « Tourne ton téléphone » (vidéo en pause) puis reprise en paysage. En paysage, la vidéo encadrée d'ampoules remplit l'écran ; un appui réaffiche menu et pastille 4 s (pas de bascule immédiate) ; croix de fermeture en haut à droite.
- **Ordinateur** : vidéo pleine largeur dans son cadre + bande dessous (titre, bouton 66 px, barre, chanteur, « Autre vidéo », pastille en surimpression). En plein écran, la barre est dans la vidéo, s'ouvre au mouvement de souris ou au clic, se cache après 4 s avec la pastille.
- `fitPlayer` calcule `--pl-top`/`--pl-vh` depuis la fenêtre réelle (bandeau d'aperçu, clavier mobile). Le mur prune rayé et le rideau partagent le même motif centré (`--pl-wall-tile`) pour des coins sans raccord.

## Rideau sur la vidéo

- `.pl-cover` couvre la vidéo ; en lecture son `clip-path` laisse libre le coin en bas à droite (150×60 px, 100×44 au téléphone) pour le logo YouTube. Modes : `play` (transparent, appui = pause), `go` (« C'est parti ! » 5,5 s au premier lancement), `start`, `pause`, `end` (mention « Vidéo YouTube » sur le coin logo).
- Sécurité : aucun rideau avant que le lecteur ait répondu (`ready`). Si la lecture n'est pas confirmée en 2,5 s (`ytWatchPlay`), le rideau tombe (`noCover`) avec « Touche la vidéo pour la lancer. » (l'iPhone peut refuser la lecture automatique).
- Après une pause ou un saut, plus rien ne couvre la vidéo (demande du propriétaire de voir les paroles en entier) : le titre et les boutons YouTube s'affichent quelques secondes, c'est accepté.

## Quelle vidéo

- D'abord le `link` de la chanson si c'est un lien YouTube (`ytId` accepte watch, youtu.be, shorts, embed, live, m./music.), même quand ma chanson est tirée pour quelqu'un d'autre. Un lien **non choisi à la main** (sans `linkMine`) est vérifié d'abord si une clé YouTube existe (`videos?part=snippet,status,contentDetails`, 1 unité) : gardé seulement s'il est lisible et passe `isKaraoke`, sinon ignoré et recherche normale ; résultat gardé 30 jours dans `karaoke-yt2`. Sans clé ou sur erreur/quota, le lien joue comme avant.
- Sinon vidéo en cache dans `karaoke-yt2` (`pick`, `list`, `skip`, `v2`, `mine` ; 400 entrées max, liste 30 jours ; `skip` = ids illisibles, 20 max ; anciennes entrées sans `r:2` refiltrées à la lecture, un choix `mine:true` reste).
- Sinon recherche **YouTube Data API v3** (`ytSearch`) seulement si `YOUTUBE_KEY` est rempli dans `site/app.js` (clé restreinte à cette API et aux référents du site et des aperçus ; tests avec clé vide). Une recherche coûte 100 des 10 000 unités gratuites par jour (≈ 100 chansons/jour) ; échec retenu 30 jours.
- Règles karaoké (`isKaraoke`) : « karaok » obligatoire dans le titre ; refusé si la chaîne finit par « - Topic » ou si le titre contient vocal guide, guide vocal, with vocals, with lead vocal, avec voix, backing track, remix, slowed, sped up, nightcore, 8d ; jamais live entre crochets ou après tiret, reaction, cover, tuto ; « instrumental » avec « karaok » accepté mais classé après (pénalité +4). Classement : « karaok » dans le titre, chaînes connues (`YT_GOOD`), mémoire des chaînes. Si rien, 2e recherche « karaoke version » (2 maximum). Chaînes qui refusent l'intégration mémorisées 30 jours (`karaoke-ytchan`).
- La vidéo trouvée automatiquement n'est gardée que sur l'appareil. Un lien choisi à la main est écrit dans `link` (synchronisé) avec `linkMine:true` quand on le modifie dans la fiche (`saveBlock`) ou qu'on crée une chanson avec lien ; « Autre vidéo » et `onError` écrivent la suivante comme une vidéo trouvée (sans `linkMine`).

## « Autre vidéo » et pas de vidéo

- Plus de panneau avec liste, champ pour coller, « Chercher sur YouTube » ni « Ouvrir dans YouTube » dans le lecteur : le lien reste modifiable dans la fiche.
- « Autre vidéo » (désactivé pendant une recherche) prend la suivante qui n'est ni la courante ni dans `skip` (seul `onError` ajoute à `skip`, avec `ytChanBump(-1)`), bascule sans toucher au comptage ni au défi et sans rejouer « C'est parti ! », puis écrit le lien comme ci-dessus ; message « Autre vidéo karaoké (N sur M) ». Liste épuisée : 2e recherche « karaoke version » une fois par chanson (`v2:true`, sans doublon) ; toujours rien → retour à la première, `skip` vidé, message « Plus d'autre vidéo karaoké, retour à la première » ; liste vide → fenêtre « Pas de vidéo pour cette chanson ».
- `onError` saute la vidéo seul en affichant un message ; l'id est ajouté à `skip` même si l'erreur arrive pendant une recherche. Toutes les vidéos refusées → fenêtre « Pas de vidéo » sans vider `skip` et sans boucle.
- « Autre vidéo » manuel sans autre vidéo (liste vide ou une seule en cours) affiche seulement « Plus d'autre vidéo karaoké pour cette chanson » et continue : jamais la fenêtre « Pas de vidéo », jamais `nokar`.
- Fenêtre `#novideo` : « Essaie une autre vidéo ou tire une autre chanson. » avec « Autre vidéo » (principale, relance une recherche en oubliant l'échec mémorisé) et « Autre chanson » (secondaire, pour le même chanteur sans coûter de joker ; la fenêtre revient s'il n'y a rien). Lecteur ouvert sans vidéo : message de recherche puis cette fenêtre. Chanson retenue dans `karaoke-novideo` (pour mes chansons la référence reste `nokar`, pour amis et invités la liste locale `karaoke-novideo`).
- Trois messages français distincts : aucune vidéo lisible (avec le conseil de mettre un lien dans la fiche), quota du jour atteint (réessayer demain), recherche YouTube sans réponse (réessayer plus tard).

## Décisions et idées

- La télé ne passe jamais en plein écran du navigateur (le lecteur l'est déjà) ; garder le lecteur léger sur télé lente.
- Paroles protégées par le droit d'auteur : jamais dans l'appli ; un futur bouton « Paroles » ne peut être qu'un lien (idée non réalisée). Autre idée non réalisée : file d'attente de chansons dans le lecteur (l'enchaînement automatique reste refusé).
