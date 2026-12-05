<img src="site/icon.svg" alt="" width="96">

# Kararoulette

**Le karaoké au hasard !**

Petite application web pour le karaoké : on garde la liste des chansons qu'on aime chanter,
on filtre (ambiance, style, difficulté, époque, langue…) et on **tire une chanson au sort**.
Pensée d'abord pour le téléphone, elle marche aussi sur ordinateur et tablette.

## Contenu du dépôt

| Fichier / dossier | À quoi ça sert |
|---|---|
| `site/` | L'application : `index.html` (la structure de la page), `style.css` (l'apparence), `app.js` (le fonctionnement), et ses icônes pour l'écran d'accueil. C'est le seul dossier publié sur Internet. |
| `firestore.rules` | Les règles d'accès du catalogue en ligne (à coller dans Firebase) : chaque compte ne voit que ses chansons. |
| `firebase.json` | Les réglages du simulateur Firebase utilisé par les vérifications automatiques. |
| `sauvegardes/` | Les sauvegardes du catalogue (fichiers `.json` exportés depuis l'appli). Elles ne sont pas publiées. |
| `logo/` | Le logo en images à télécharger : icône carrée, icône arrondie, micro-dé seul, logo horizontal (fond magenta ou transparent). Ces fichiers ne sont pas publiés sur le site. |
| `tests/` | Les vérifications automatiques (voir plus bas). Non publiées. |
| `outils/` | Petits outils pour Claude (par exemple le cadrage automatique des avatars). Non publiés. |
| `CLAUDE.md` | La description détaillée de l'outil (fonctionnement, données, choix faits). |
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

**⚙ Réglages** → **Mon compte** → **Continuer avec Google**, ou un e-mail et un mot de passe.

- La première connexion sur un appareil ajoute à votre compte les chansons de cet appareil (les doublons titre + artiste sont ignorés).
- Ensuite, chaque changement est envoyé tout seul et arrive **en direct** sur vos autres appareils.
- Sans réseau, l'appli continue de marcher : les changements partent au retour de la connexion.
- **Se déconnecter** vide l'appareil ; vos chansons restent dans votre compte.
- Sans compte, l'appli marche comme avant : les chansons restent sur l'appareil.
- **Profil** : à la première connexion, l'appli propose de choisir un **pseudo** (unique) et un **avatar** : un personnage avec la couleur de fond de votre choix, ou **votre propre photo** (recadrée et réduite automatiquement, visible par les autres utilisateurs). Modifiable ensuite dans **Mon compte**.
- **Amis** : **Mon compte** → **👥 Mes amis** → taper le début de son pseudo → **Ajouter**. Votre ami accepte (une pastille jaune apparaît sur son avatar en haut). Vous pouvez alors voir son catalogue et lui « emprunter » des chansons avec **+**.

**Important : chaque fois que le fichier `firestore.rules` change, il faut le recoller dans Firebase**
(Firestore Database → Règles → tout remplacer → Publier). Sinon, les nouvelles fonctions sont refusées.

## Activer les comptes (Firebase, une seule fois)

1. Aller sur [console.firebase.google.com](https://console.firebase.google.com) avec votre compte Google → **Créer un projet** (nom : `kararoulette`, Google Analytics : non).
2. **Authentication** → **Commencer** → onglet **Mode de connexion** : activer **Google** puis **Adresse e-mail/Mot de passe**.
3. Toujours dans **Authentication** → **Paramètres** → **Domaines autorisés** → ajouter `karandomizer.netlify.app`
   (et l'adresse de la version d'essai, par exemple `deploy-preview-5--karandomizer.netlify.app`, pour tester avant de publier).
4. **Firestore Database** → **Créer une base de données** → emplacement **europe-west9 (Paris)** → **mode production**.
   Puis onglet **Règles** : remplacer tout le texte par le contenu du fichier `firestore.rules` → **Publier**.
5. **⚙ Paramètres du projet** → **Vos applications** → icône **</>** (Web) → nom `Kararoulette` → **Enregistrer l'application**.
   Firebase affiche un bloc `firebaseConfig` : copier les valeurs `apiKey`, `authDomain`, `projectId`, `appId` dans `FIREBASE` au début de la partie « Comptes » de `site/app.js`
   (ou les donner à Claude). Ce ne sont pas des secrets : elles sont faites pour être visibles dans l'appli ; la sécurité vient des règles de l'étape 4.

L'ancienne variable Netlify `CATALOGUE_CODE` ne sert plus : vous pouvez la supprimer.

## Le tirage (seul ou en soirée) 🎤

Onglet **Tirage** : un seul gros bouton, et en dessous quelques lignes.

- **🎵 Chansons** : votre catalogue, ou **une playlist Deezer** (17 sélections faites par les équipes de Deezer — karaoké, variété française, duos, années 80 à 2020, slows, Disney… — ou n'importe quelle autre trouvée avec **Chercher** ; il faut une connexion).
- **👥 Qui chante ?** : vous seul par défaut. Ajoutez des **invités** (juste un prénom) ou vos **amis** (ils chantent dans leur propre catalogue ; les invités piochent dans tous les catalogues) : le bouton devient **À qui le tour ?**, la roue des participants choisit qui chante (chacun passe une fois avant que le tour recommence).
- **Ambiance** : **🎡 Au hasard** fait tourner la roue des ambiances avant de choisir la chanson. **Difficulté** et **Plus de filtres** comme avant.
- **📜 Ce soir** : qui a chanté quoi, et **Terminer la soirée**.

Sur la chanson tirée : **▶** sur la pochette joue un extrait de 30 secondes (avec un fondu), **Chanter sur YouTube**, **J'ai chanté / Chanté !**, **Une autre**. Une chanson qui plaît peut être gardée avec **+ Ajouter à mon catalogue**.

## Les vidéos karaoké 🎬

Après un tirage (ou depuis la fiche d'une chanson), « Lancer la vidéo karaoké » ouvre la vidéo **dans l'appli**, en grand. Touchez le plein écran de la vidéo, ou tournez le téléphone, pour l'agrandir.

- **La vidéo ne va pas ?** « 🎬 Changer de vidéo » propose d'autres vidéos karaoké : celle que vous choisissez est retenue pour la chanson et revient la prochaine fois (sur tous vos appareils si vous êtes connecté).
- **Pas de vidéo trouvée ?** « Chercher sur YouTube », copiez le lien de la bonne vidéo (« Partager » puis « Copier le lien »), revenez dans l'appli et touchez « Coller le lien copié ».
- Quelques chaînes interdisent la lecture en dehors de YouTube : choisissez une autre vidéo, ou « Ouvrir dans YouTube ».

### Recherche automatique des vidéos (facultatif, gratuit)

Sans réglage, l'appli ne peut pas chercher toute seule (Google l'interdit sans « clé ») : vous collez le lien une fois par chanson. Pour qu'elle trouve la vidéo toute seule, créez une clé gratuite (environ 100 nouvelles chansons par jour ; une vidéo trouvée est retenue, la rechercher ne coûte qu'une fois) :

1. Ouvrez https://console.cloud.google.com/ avec le compte Google de Firebase, et choisissez en haut le projet **kararoulette**.
2. Menu ☰ → **API et services** → **Bibliothèque** → cherchez **YouTube Data API v3** → **Activer**.
3. **API et services** → **Identifiants** → **Créer des identifiants** → **Clé API**.
4. Sur la clé créée → **Modifier** : *Restrictions relatives aux applications* = **Sites web**, ajoutez `https://karandomizer.netlify.app/*` ; *Restrictions relatives aux API* = **YouTube Data API v3**. Enregistrez.
5. Envoyez la clé à Claude (elle est faite pour être visible dans une page web, comme celle de Firebase, la restriction de l'étape 4 la protège) : il la colle dans l'appli.

### Importer une playlist YouTube de son compte Google

**Réglages → Importer → « Importer une playlist YouTube »** : Google demande la permission de *voir* votre compte YouTube (l'appli ne peut rien modifier), puis vos playlists s'affichent (et « Vidéos que j'aime »). Touchez-en une : chaque vidéo devient une chanson du catalogue, avec cette vidéo comme lien pour chanter. Titre et artiste sont lus dans le titre de la vidéo, puis complétés par iTunes (pochette, année, style). Les chansons déjà présentes ne sont pas ajoutées en double (elles reçoivent la vidéo si elles n'en avaient pas). La permission dure une heure ; après, Google la redemande. La playlist n'est **pas suivie en direct** : les playlists importées restent listées sous le bouton, et **« 🔄 Mettre à jour »** relit la playlist pour ajouter les nouvelles chansons (« Tout mettre à jour » pour toutes). Une chanson retirée sur YouTube reste dans le catalogue.

À régler une fois dans Google (sinon Google affiche une erreur ou refuse) :

1. https://console.cloud.google.com/ → projet **kararoulette** → **Google Auth Platform** (ou « Écran de consentement OAuth »).
2. **Accès aux données** → **Ajouter ou supprimer des champs d'application** → cochez `.../auth/youtube.readonly` (« Afficher votre compte YouTube ») → **Mettre à jour** → **Enregistrer**.
3. **Audience** : si l'appli est « En test », ajoutez l'adresse Gmail de chaque personne qui pourra importer (100 au maximum). Si elle est « En production », tout le monde peut, mais Google affiche « Google n'a pas validé cette application » : touchez **Paramètres avancés** → **Accéder à kararoulette**. Pour supprimer ce message, il faudrait faire valider l'appli par Google (long, demande une page de confidentialité).

## Le karaoké maison 🎤

L'appli peut chanter **vos propres fichiers de musique** : elle retire la voix avec l'IA, cherche les paroles, les cale mot par mot et les fait défiler. Tout se passe sur votre ordinateur ; les fichiers ne sont jamais envoyés.

### 1. Récupérer la musique

**⚙ Réglages → 🎤 Karaoké maison → « 📋 Mon catalogue »** (les chansons qui n'ont pas encore de musique) ou **« 📋 Mes playlists »** (celles cochées dans Tirage → 2 Les chansons → 🎵 Playlist). Un fichier **`a-telecharger.json`** arrive dans vos Téléchargements.

Double-cliquez ensuite sur **`outils/telechargement/Telecharger mes musiques.bat`** : il lit la liste, cherche chaque chanson **sur YouTube Music** et range le MP3 dans son dossier `Musique`, nommé « Artiste - Titre ». Il télécharge **trois chansons à la fois** (environ 5 secondes par chanson) et affiche le temps restant. Relancer ne retélécharge rien : il saute ce qui est déjà là (voir `LISEZ-MOI.txt` à côté, il explique aussi comment changer de dossier ou le nombre de chansons en même temps).

YouTube Music donne **l'audio de l'album**, pas le clip : le programme écarte les versions live, remix, reprises et karaokés, et vérifie que la chaîne correspond bien à l'artiste. Il annonce son choix avant de télécharger (« YouTube Music : La Vie En Rose (Edith Piaf Officiel) »), et signale « artiste non confirmé » quand il n'est pas sûr — vous pouvez alors remplacer le MP3 à la main.

**Déjà téléchargé en mauvaise qualité ?** Cochez « Remplacer les musiques déjà ajoutées », refaites la liste, puis double-cliquez sur **`Refaire mes musiques.bat`** (à côté de l'autre) : il reprend chaque chanson même si le MP3 est déjà là et écrase l'ancien fichier. L'appli recalcule ensuite la voix et les paroles.

Le réglage « Utiliser les liens YouTube enregistrés » fait prendre la vidéo déjà liée à la chanson au lieu d'une recherche : à éviter si ce lien est une version karaoké (elle n'a plus de voix à retirer).

### 2. Laisser l'appli préparer

**« 📁 Choisir mon dossier de musique »** → le dossier `Musique`. L'appli retrouve le fichier de chaque chanson, **sépare la voix**, cherche les paroles sur LRCLIB et les cale toute seule, une chanson après l'autre (comptez environ une minute de préparation par chanson). Une chanson d'une playlist Deezer téléchargée entre au catalogue au passage.

Il faut Chrome ou Edge sur un ordinateur : la séparation est lente sur téléphone et impossible sur la plupart des télés.

### 3. Plus rapide : séparer sur l'ordinateur (facultatif)

La séparation dans le navigateur prend environ **25 secondes par chanson**. Un programme de bureau, avec la même intelligence et le même réglage, fait **3 à 5 fois mieux** et traite tout le dossier d'un coup.

- **Une seule fois :** double-cliquez sur **`outils/separation/Installer (une fois).bat`** (plusieurs Go, 10 à 20 minutes ; il affiche à la fin le matériel trouvé).
- **Ensuite :** **`outils/separation/Separer mes musiques.bat`**. Il écrit, à côté de chaque chanson, `Artiste - Titre (Instrumental).mp3` et `Artiste - Titre (Voix).mp3`, et annonce le temps restant.
- **Dans l'appli :** choisissez à nouveau le dossier `Musique` (Réglages → Karaoké maison). La musique et la voix sont **associées toutes seules** à la bonne chanson ; la fiche indique « 🎼 Musique et voix séparées sur l'ordinateur » et il n'y a plus rien à calculer.

Le fichier d'origine peut être supprimé : l'appli préfère toujours la version séparée. Tout est expliqué dans `outils/separation/LISEZ-MOI.txt`.

**Pour tout arrêter :** la préparation continue en arrière-plan, même si vous fermez la fenêtre. Dans **Réglages → Karaoké maison**, le bouton **« ⏹ Arrêter la préparation »** met tout en pause immédiatement — rien n'est perdu, les chansons déjà faites restent faites. La pause tient même après avoir fermé l'appli ; **« ▶ Reprendre la préparation »** continue là où vous en étiez.

**Pour repartir de zéro :** toujours dans **Réglages → Karaoké maison**, en bas, **« 🗑 Supprimer toutes les musiques »** (deux appuis pour confirmer) efface de l'appareil toutes les musiques, les voix séparées et les paroles du karaoké maison. Votre catalogue, vos comptes et les fichiers du dossier `Musique` ne sont pas touchés : il suffit de choisir le dossier à nouveau pour tout réimporter proprement.

## Sauvegarde de sécurité

Même avec le catalogue en ligne, gardez de temps en temps une copie :
**⚙ Réglages** → **Télécharger la sauvegarde complète**, puis rangez le fichier dans `sauvegardes/`.
Pour la restaurer : **⚙ Réglages** → **Importer un fichier** → choisir le fichier.

## Vérifier que tout marche

`npm test` lance une série de vérifications automatiques dans un navigateur invisible, au format téléphone :
tirage sans répétition, filtres, favoris, import d'une liste avec les infos iTunes, sauvegarde puis restauration,
comptes (création, deuxième appareil, mises à jour en direct, déconnexion, personne ne lit le catalogue d'un autre), alerte « mémoire pleine »…
Chaque ligne affiche ✓ ou ✗. Les comptes sont testés avec un simulateur Firebase : rien n'est envoyé à Google.
Il faut Node.js, Playwright, Java et l'outil Firebase (`npm install -g firebase-tools`).

## Ouvrir l'appli sans Internet

Ouvrir `site/index.html` dans un navigateur suffit (en gardant les fichiers du dossier `site/` ensemble), mais le catalogue en ligne n'est alors pas disponible :
les chansons restent dans ce navigateur.

## Installer l'appli sur le téléphone

Ouvrir le site dans Chrome (Android) ou Safari (iPhone), puis menu **⋮** → **Ajouter à l'écran d'accueil**
(sur iPhone : bouton **Partager** → **Sur l'écran d'accueil**). L'appli s'ouvre alors en plein écran, avec son icône.

## Les ambiances

Trois ambiances : 🕺 **Ça danse**, 🎸 **Ça envoie**, 💔 **Émotion**. L'appli les propose toute seule
(énergie de la musique mesurée par ReccoBeats, ballades repérées sur Wikipédia), sans compte ni clé.
**⚙ Réglages → Ambiances → « ✨ Reclasser avec la musique »** range tout le catalogue d'un coup.
Une ambiance choisie à la main n'est jamais modifiée par l'appli.

## Appli Android (téléphone et Android TV)

L'appli Android est une « enveloppe » qui affiche le site Kararoulette (`android-app/`). Les mises à jour du site arrivent donc toutes seules dans l'appli, sans réinstaller.

**Obtenir le fichier APK** : sur GitHub, onglet **Releases** (à droite de la page du dépôt) → dernière « Appli Android » → télécharger `Kararoulette.apk`. Pour en refaire un : onglet **Actions** → « Appli Android (APK) » → **Run workflow**.

**Installer** : ouvrir le fichier sur le téléphone (autoriser « sources inconnues » si Android le demande). Sur Android TV : copier l'APK sur une clé USB ou utiliser l'appli « Send Files to TV », puis l'ouvrir avec un gestionnaire de fichiers. L'icône apparaît dans les applications de la TV.

Dans l'appli : connexion par e-mail + mot de passe, ou avec Google (fenêtre Google d'Android ; demande le fichier `google-services.json`, voir ci-dessous), le bouton « retour » ferme la fenêtre ouverte puis quitte, et sur TV la télécommande (flèches + OK) déplace un grand halo jaune.
