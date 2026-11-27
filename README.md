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

## Le mode soirée 🎉

Onglet **Tirage** → **🎉 Soirée**, sur le téléphone ou l'ordinateur qui passe YouTube sur la télé.

1. Ajoutez les participants : des **invités** (juste un prénom) et, si vous avez un compte, vos **amis** (ils chantent dans leur propre catalogue).
2. Touchez **À qui le tour ?** : l'appli choisit qui chante (chacun passe une fois avant que le tour recommence), puis une chanson pour cette personne. Les invités reçoivent une chanson des catalogues de la soirée.
3. **Chanté !** passe à la suite. Une chanson chantée ce soir ne ressort pas. L'ambiance et la difficulté choisies en dessous s'appliquent aussi.
4. **Chansons** (en haut de la liste) : **Nos catalogues** (avec l'interrupteur **Tout mettre en commun** pour que chacun pioche dans tous les catalogues) ou **Une playlist** toute prête : celles de l'appli (incontournables du karaoké, chansons françaises, tubes en anglais, années 60–70, 80, 90 à aujourd'hui, tubes des karaokés), 17 **playlists Deezer** choisies parmi celles des équipes de Deezer (karaoké, variété française, duos, années 80 à 2020, slows, Disney…), ou n'importe quelle autre playlist Deezer trouvée avec **Chercher** (il faut une connexion). Une chanson qui plaît peut être gardée avec **+ Ajouter à mon catalogue**.
5. **Terminer la soirée** la range dans « Soirées précédentes » (qui a chanté quoi).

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
