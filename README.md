<img src="site/icon.svg" alt="" width="96">

# Kararoulette

**Le karaoké au hasard !**

Petite application de karaoké : tu gardes la liste des chansons que tu aimes chanter, tu règles le tirage
(ambiance, difficulté, époque, langue, style, playlist Deezer) et tu **tires une chanson au sort**.
Tu peux chanter seul, ou animer une **soirée** à plusieurs avec un **jeu** (défis, jokers, rebondissements, points, podium).
Pensée d'abord pour le téléphone, elle marche aussi sur ordinateur et sur la télé (application Android TV).

L'appli a trois rubriques : **Tirage**, **Mes chansons** et **Profil**.

## Contenu du dépôt

| Fichier / dossier | À quoi ça sert |
|---|---|
| `site/` | L'application : `index.html` (la structure de la page), `tokens.css` (couleurs, tailles, espacements de la charte), `style.css` (l'apparence), `app.js` (le fonctionnement), `avatars.js` (les personnages d'avatar), `ambiances-deezer.js` (ambiances déjà calculées pour les playlists proposées), `boot.js` (mode télé et démarrage), et les icônes pour l'écran d'accueil. C'est le seul dossier publié sur Internet. |
| `firestore.rules` | Les règles d'accès du catalogue en ligne (à coller dans Firebase) : chaque compte ne voit que ses chansons, et ses amis peuvent les lire. |
| `firebase.json` | Les réglages du simulateur Firebase utilisé par les vérifications automatiques. |
| `sauvegardes/` | Les sauvegardes du catalogue (fichiers `.json` exportés depuis l'appli). Elles ne sont pas publiées. |
| `logo/` | Le logo en images à télécharger : icône carrée, icône arrondie, micro-dé seul, logo horizontal (fond magenta ou transparent). Ces fichiers ne sont pas publiés sur le site. |
| `tests/` | Les vérifications automatiques (`npm test`, voir plus bas). Non publiées. |
| `outils/` | Petits outils pour Claude : `audit-espacement.cjs` et `audit-lexique.cjs` (contrôles de qualité), cadrage des avatars, ambiances Deezer, icônes Android. Non publiés. |
| `ui-ux-kararoulette/` | Le carnet de conception (`DESIGN.md`), les réglages (`tokens.css`) et les maquettes validées. Non publiés. |
| `android-app/` | L'enveloppe Android (téléphone et Android TV) qui affiche le site. Non publiée sur Netlify. |
| `AGENTS.md`, `docs/` | Les consignes lues par les agents : `AGENTS.md` (toujours chargé, court) et les fiches détaillées dans `docs/`, lues seulement quand le sujet l'exige. |
| `netlify.toml`, `package.json` | Les réglages pour Netlify. |

## Mettre le site en ligne (une seule fois)

1. Créer un compte sur [netlify.com](https://www.netlify.com) avec **Sign up with GitHub**.
2. **Add new project** → **Import an existing project** → **GitHub** → autoriser le dépôt `karandomizer`.
3. Branche **`main`**, ne rien changer d'autre, **Deploy**.
4. Pour les comptes : voir « Activer les comptes (Firebase) » plus bas.
5. Renommer le site si besoin : **Project configuration** → **Change project name**.

Ensuite, chaque modification arrivée sur `main` est mise en ligne automatiquement
(sauf si elle ne touche que la documentation, les tests, les logos ou les sauvegardes : voir plus bas).

## Économiser les crédits Netlify

Le forfait gratuit donne **300 crédits par mois**. Seule la **mise en ligne de la version officielle** (`main`)
coûte : **15 crédits**, soit 20 mises en ligne par mois au maximum. Les versions d'essai sont gratuites.

- **Travailler sur une branche, jamais directement sur `main`.** Chaque demande de fusion (« pull request ») sur GitHub
  reçoit de Netlify une **version d'essai gratuite**, avec sa propre adresse : on la teste sur le téléphone.
  Attention : cette version d'essai a sa propre mémoire dans le navigateur, mais elle utilise les **vrais** comptes.
  Si on s'y connecte, les essais modifient les vraies chansons : faire une sauvegarde avant.
- **Regrouper** plusieurs améliorations dans une seule fusion vers `main` : une fusion = 15 crédits.
- **Les changements sans effet sur l'appli ne coûtent rien** : `netlify.toml` demande à Netlify d'annuler la mise en ligne
  si seuls la documentation, les tests, les logos ou les sauvegardes ont changé.
- **Revenir à une version précédente est gratuit** (Netlify → **Deploys** → choisir une ancienne version → **Publish deploy**).
- Les visites consomment aussi un tout petit peu. Le catalogue en ligne, lui, est chez Firebase (gratuit) : il ne coûte aucun crédit Netlify.
  Le suivi se trouve dans Netlify → **Usage & billing**.

## Les comptes

Rubrique **Profil** → **Se connecter** (ou **Continuer avec Google**, ou un e-mail et un mot de passe).

- La première connexion sur un appareil ajoute à ton compte les chansons de cet appareil (les doublons titre + artiste sont ignorés).
- Ensuite, chaque changement est envoyé tout seul et arrive **en direct** sur tes autres appareils.
- Sans réseau, l'appli continue de marcher : les changements partent au retour de la connexion.
- **Se déconnecter** vide l'appareil ; tes chansons restent dans ton compte.
- Sans compte, l'appli marche comme avant : les chansons restent sur l'appareil.
- **Modifier le profil** : une fois connecté, **Profil** → **Modifier le profil** pour choisir un **pseudo** (unique) et un **avatar** : un personnage avec la couleur de fond de ton choix, ou **ta propre photo** (recadrée et réduite automatiquement, visible par les autres utilisateurs).
- **Amis** : **Profil** → **Amis** → taper le début de son pseudo → **Ajouter**. Ton ami accepte (une pastille jaune apparaît sur son avatar). Tu peux alors voir ses chansons et lui « emprunter » des chansons avec **+**.

**Important : chaque fois que le fichier `firestore.rules` change, il faut le recoller dans Firebase**
(Firestore Database → Règles → tout remplacer → Publier). Sinon, les nouvelles fonctions sont refusées.

## Activer les comptes (Firebase, une seule fois)

1. Aller sur [console.firebase.google.com](https://console.firebase.google.com) avec ton compte Google → **Créer un projet** (nom : `kararoulette`, Google Analytics : non).
2. **Authentication** → **Commencer** → onglet **Mode de connexion** : activer **Google** puis **Adresse e-mail/Mot de passe**.
3. Toujours dans **Authentication** → **Paramètres** → **Domaines autorisés** → ajouter `karandomizer.netlify.app`
   (et l'adresse de la version d'essai, par exemple `deploy-preview-5--karandomizer.netlify.app`, pour tester avant de publier).
4. **Firestore Database** → **Créer une base de données** → emplacement **europe-west9 (Paris)** → **mode production**.
   Puis onglet **Règles** : remplacer tout le texte par le contenu du fichier `firestore.rules` → **Publier**.
5. **Paramètres du projet** → **Vos applications** → icône **</>** (Web) → nom `Kararoulette` → **Enregistrer l'application**.
   Firebase affiche un bloc `firebaseConfig` : copier les valeurs `apiKey`, `authDomain`, `projectId`, `appId` dans `FIREBASE` au début de la partie « Comptes » de `site/app.js`
   (ou les donner à Claude). Ce ne sont pas des secrets : elles sont faites pour être visibles dans l'appli ; la sécurité vient des règles de l'étape 4.

L'ancienne variable Netlify `CATALOGUE_CODE` ne sert plus : tu peux la supprimer.

## Le tirage (seul ou en soirée) 🎤

Rubrique **Tirage** : un seul gros bouton **Tirer au sort**, et en dessous un bouton **Réglages du tirage** (avec un résumé visuel : participants, source, mode, ambiance).

Les **Réglages du tirage** s'ouvrent dans un panneau (sur téléphone et ordinateur ; sur la télé, liste à gauche et choix à droite) :

- **Qui chante ?** : toi seul par défaut. **Ajouter** ouvre la fenêtre **Participants** : ajoute des **invités** (juste un prénom) ou tes **amis** (ils chantent dans leur propre catalogue ; les invités piochent dans tous les catalogues). À partir de deux participants, la roue des participants choisit qui chante (chacun passe une fois avant que le tour recommence).
- **Chansons** : **Mes chansons** (ton catalogue filtré) ou **Playlists** (une ou plusieurs playlists Deezer : 17 playlists proposées — karaoké, variété française, duos, années 80 à 2020, slows, Disney… — ou une recherche ; il faut une connexion).
- **Ambiance** : **Au hasard** (la roue des ambiances choisit Ça danse, Ça envoie ou Émotion), ou une ambiance précise (4 tuiles illustrées : dé doré, boule à facettes, guitare, cœur brisé).
- **Mode de soirée** (à partir de deux participants) : **Tranquille**, **Show** ou **Délire** (voir « Le jeu de soirée » plus bas).
- **Filtres avancés** : difficulté (3 tuiles avec micros, retoucher la tuile choisie revient à toutes), langue, époque, style, favoris seulement. Dans **Mes chansons**, les mêmes filtres commencent par 4 tuiles d'ambiance (Au hasard, Ça danse, Ça envoie, Émotion) ; il n'y a plus d'option « Sans ambiance » ni d'« Infos à vérifier ».
- **Terminer la soirée** (en bas) : demande **Oui / Non**, ajoute le bonus courage, affiche le **podium**, puis remet tout à zéro.

Sur la chanson tirée : la pochette s'affiche dans son cadre d'ampoules (un extrait de 30 secondes se lance tout seul), puis **Lancer la vidéo** (bouton principal), **Autre chanson** (seul) ou **Jokers** + **Passer son tour** (à plusieurs), et **Ajouter à mes chansons** si la chanson ne vient pas de ton catalogue.
Une chanson est **comptée chantée toute seule** aux deux tiers de la vidéo : il n'y a plus de bouton « J'ai chanté ».

## Le jeu de soirée 🎲

À partir de deux participants (montée de la soirée), le tirage devient un jeu, sur cet appareil seulement :

- **Modes** : **Tranquille** (aucun point, aucun défi), **Show** (défis **Scène**), **Délire** (défis **Délire**). Le mode se choisit dans les Réglages du tirage.
- **Points** : chanter 10, défi réussi +20, découverte +10, cadeau +10, courage +5 par joker non utilisé à la fin. Les points comptent pour la soirée seulement ; un mini-classement s'affiche sur l'accueil du Tirage et le **podium** à la fin.
- **Défis** : une carte « Ton défi » avant la vidéo (ou **Bouclier** pour refuser un défi sans perdre de points).
- **Jokers** (3 au maximum en main, 1 au départ) : **Autre chanson**, **Au choix** (3 chansons proposées), **Appel à un ami** (duo), **Bouclier**.
- **Rebondissements** (annoncés avant la chanson) : chanson mystère, cadeau, relais, tous en chœur, blind test, roue de la fortune, vol de joker.
- **Points gagnés** : un écran récapitule les points après chaque chanson (fermeture automatique ou un appui).
- **Réglages du jeu** : dans **Profil** → **À propos** → ligne **Version** → 7 appuis rapides (Options développeur) → **Réglages du jeu** (fréquences des défis et rebondissements, jamais deux chansons spéciales d'affilée).

## Les vidéos karaoké 🎬

Après un tirage (ou depuis la fiche d'une chanson), **Lancer la vidéo** ouvre la vidéo **dans l'appli**, en grand.

- Sur la **télé**, une fenêtre **Prêt ?** attend : OK (ou **Lancer la vidéo**) démarre. N'importe quelle touche ouvre le menu bas (−10 s, lecture/pause, +10 s, titre · artiste, Autre vidéo) ; OK met en pause, ◀ ▶ reculent/avancent de 10 s, Retour ferme le menu puis le lecteur.
- Sur **téléphone**, tiens-le en paysage (sinon « Tourne ton téléphone ») ; toucher la vidéo ouvre ou ferme le menu bas.
- Sur **ordinateur**, la vidéo est en grand avec une bande de commandes dessous (en plein écran, le menu s'ouvre au mouvement de la souris).
- **La vidéo ne va pas ?** **Autre vidéo** propose d'autres vidéos karaoké et permet de coller un lien : celle que tu choisis est retenue pour la chanson et revient la prochaine fois (sur tous tes appareils si tu es connecté).
- **Pas de vidéo trouvée ?** La fenêtre « Pas de vidéo pour cette chanson » propose **Autre vidéo** ou **Autre chanson** ; tu peux chercher sur YouTube, copier le lien de la bonne vidéo (« Partager » puis « Copier le lien ») et le coller dans **Autre vidéo**.
- Quelques chaînes interdisent la lecture en dehors de YouTube : choisis une autre vidéo, ou « Ouvrir dans YouTube ».
- Au bout de la vidéo : « Bravo ! La roue arrive… » puis retour au Tirage.

### Recherche automatique des vidéos (facultatif, gratuit)

Sans réglage, l'appli ne peut pas chercher toute seule (Google l'interdit sans « clé ») : tu colles le lien une fois par chanson. Pour qu'elle trouve la vidéo toute seule, crée une clé gratuite (environ 100 nouvelles chansons par jour ; une vidéo trouvée est retenue, la rechercher ne coûte qu'une fois) :

1. Ouvre https://console.cloud.google.com/ avec le compte Google de Firebase, et choisis en haut le projet **kararoulette**.
2. Menu ☰ → **API et services** → **Bibliothèque** → cherche **YouTube Data API v3** → **Activer**.
3. **API et services** → **Identifiants** → **Créer des identifiants** → **Clé API**.
4. Sur la clé créée → **Modifier** : *Restrictions relatives aux applications* = **Sites web**, ajoute `https://karandomizer.netlify.app/*` ; *Restrictions relatives aux API* = **YouTube Data API v3**. Enregistre.
5. Envoie la clé à Claude (elle est faite pour être visible dans une page web, comme celle de Firebase, la restriction de l'étape 4 la protège) : il la colle dans l'appli.

### Importer une playlist YouTube de son compte Google

**Profil → Importer → « Une playlist YouTube »** : Google demande la permission de *voir* ton compte YouTube (l'appli ne peut rien modifier), puis tes playlists s'affichent (et « Vidéos que j'aime »). Touche-en une : chaque vidéo devient une chanson de **Mes chansons**, avec cette vidéo comme lien pour chanter. Titre et artiste sont lus dans le titre de la vidéo, puis complétés par iTunes (pochette, année, style). Les chansons déjà présentes ne sont pas ajoutées en double (elles reçoivent la vidéo si elles n'en avaient pas). La permission dure une heure ; après, Google la redemande. La playlist n'est **pas suivie en direct** : les playlists importées restent listées sous le bouton, et **« 🔄 Mettre à jour »** relit la playlist pour ajouter les nouvelles chansons (« Tout mettre à jour » pour toutes). Une chanson retirée sur YouTube reste dans Mes chansons.

À régler une fois dans Google (sinon Google affiche une erreur ou refuse) :

1. https://console.cloud.google.com/ → projet **kararoulette** → **Google Auth Platform** (ou « Écran de consentement OAuth »).
2. **Accès aux données** → **Ajouter ou supprimer des champs d'application** → coche `.../auth/youtube.readonly` (« Afficher votre compte YouTube » — texte de Google) → **Mettre à jour** → **Enregistrer**.
3. **Audience** : si l'appli est « En test », ajoute l'adresse Gmail de chaque personne qui pourra importer (100 au maximum). Si elle est « En production », tout le monde peut, mais Google affiche « Google n'a pas validé cette application » : touche **Paramètres avancés** → **Accéder à kararoulette**. Pour supprimer ce message, il faudrait faire valider l'appli par Google (long, demande une page de confidentialité).

## Mes chansons et la fiche

- La rubrique **Mes chansons** réunit la recherche (titre ou artiste), les filtres et tri (Titre A → Z, Artiste A → Z, Ajoutées récemment, Les plus chantées), la liste de tes chansons (♥ pour les favoris, ligne grise par chanson) et **Idées pour vous** (une seule liste mélangée : classiques du karaoké, tubes des maisons de karaoké, autres chansons de tes artistes).
- Cherche une chanson : les classiques apparaissent pendant la frappe, **Chercher sur iTunes** complète ; **+** ajoute directement la chanson et ouvre sa fiche.
- Un appui sur une chanson ouvre sa **fiche** (plein écran sur téléphone, à droite sur ordinateur à partir de 1024 px, en deux colonnes sur la télé) : un **cœur Favori** près du titre, **Lancer la vidéo**, **Ambiance** (3 tuiles : Ça danse, Ça envoie, Émotion), **Difficulté** (3 micros), et en bas deux petits boutons **Exclure du tirage** (la chanson ne sera plus tirée) et **Supprimer** (confirmation Oui / Non). En **mode développeur** seulement, **Paramètres avancés** ajoute Langue, Titre, Artiste, Année, Style et **Remplir avec iTunes**. Les réglages s'enregistrent tout seuls, avec **Annuler** dans le message en bas.

## Sauvegarde de sécurité

Même avec le compte en ligne, garde de temps en temps une copie :
**Profil** → **Sauvegarde** → **Télécharger la sauvegarde**, puis range le fichier dans `sauvegardes/`.
Pour la restaurer : **Profil** → **Importer** → **Un fichier** → choisir le fichier.

## Vérifier que tout marche

- `npm test` lance les vérifications automatiques dans un navigateur invisible (tirage, lecteur, fiche, import, comptes, amis, jeu de soirée, mode télé…). Chaque ligne affiche ✓ ou ✗. Les comptes sont testés avec un simulateur Firebase : rien n'est envoyé à Google.
  Il faut Node.js, Playwright, Java 21 et l'outil Firebase (`npm install -g firebase-tools`).
- `node outils/audit-espacement.cjs` vérifie les espacements et les cibles tactiles sur tous les écrans et tous les formats (téléphone, téléphone couché pour le lecteur, ordinateur en 1280×800, 1440×900 et 1920×1080, télé) : 0 violation attendue. Options : `--json`, `--shots` (captures dans un dossier temporaire), `AUDIT_ONLY=phone:accueil` pour un contrôle ciblé.
- `node outils/audit-lexique.cjs` relit tout le texte visible et signale les mots interdits du lexique (Roulette, Catalogue, Mon compte, J'ai chanté…) et le vouvoiement : 0 mot interdit attendu.
- `node outils/audit-contraste.cjs` calcule le contraste (règle AA) de chaque texte affiché et des bordures de champs/boutons : 0 contraste insuffisant attendu.
- Ces trois contrôles et `npm test` n'ont besoin d'aucun accès Internet (iTunes, Deezer, YouTube et Firebase sont simulés).

## Ouvrir l'appli sans Internet

Ouvrir `site/index.html` dans un navigateur suffit (en gardant les fichiers du dossier `site/` ensemble), mais le catalogue en ligne n'est alors pas disponible :
les chansons restent dans ce navigateur.

## Installer l'appli sur le téléphone

Ouvrir le site dans Chrome (Android) ou Safari (iPhone), puis menu **⋮** → **Ajouter à l'écran d'accueil**
(sur iPhone : bouton **Partager** → **Sur l'écran d'accueil**). L'appli s'ouvre alors en plein écran, avec son icône.

## Les ambiances

Trois ambiances : 🕺 **Ça danse**, 🎸 **Ça envoie**, 💔 **Émotion**. L'appli les propose toute seule
(énergie de la musique mesurée par ReccoBeats, ballades repérées sur Wikipédia), sans compte ni clé.
**Profil → Options développeur → Ambiances → « Reclasser avec la musique »** range tout d'un coup.
Une ambiance choisie à la main n'est jamais modifiée par l'appli.
Les Options développeur sont cachées : **Profil → À propos**, puis 7 appuis rapides sur la ligne **Version**.

## Appli Android (téléphone et Android TV)

L'appli Android est une « enveloppe » qui affiche le site Kararoulette (`android-app/`). Les mises à jour du site arrivent donc toutes seules dans l'appli, sans réinstaller.
Sur Android TV, mets l'adresse du site avec `?tv=1` à la fin pour essayer le mode télé dans un navigateur (par exemple celui de l'appli « Downloader ») ; l'aperçu d'une demande de fusion (`deploy-preview-<numéro>--karandomizer.netlify.app`) est mis à jour gratuitement à chaque envoi.

**Obtenir le fichier APK** : sur GitHub, onglet **Releases** (à droite de la page du dépôt) → dernière « Appli Android » → télécharger `Kararoulette.apk`. Pour en refaire un : onglet **Actions** → « Appli Android (APK) » → **Run workflow**.

**Installer** : ouvrir le fichier sur le téléphone (autoriser « sources inconnues » si Android le demande). Sur Android TV : copier l'APK sur une clé USB ou utiliser l'appli « Send Files to TV », puis l'ouvrir avec un gestionnaire de fichiers. L'icône apparaît dans les applications de la TV.

Dans l'appli : connexion par e-mail + mot de passe, ou avec Google (fenêtre Google d'Android ; demande le fichier `google-services.json`, voir ci-dessous), le bouton « retour » ferme la fenêtre ouverte puis quitte, et sur TV la télécommande (flèches + OK) déplace un grand halo jaune.
