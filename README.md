<img src="site/icon.svg" alt="" width="96">

# Kararoulette

**Le karaoké au hasard !**

Petite application web pour le karaoké : on garde la liste des chansons qu'on aime chanter,
on filtre (ambiance, style, difficulté, époque, langue…) et on **tire une chanson au sort**.
Pensée d'abord pour le téléphone, elle marche aussi sur ordinateur et tablette.

## Contenu du dépôt

| Fichier / dossier | À quoi ça sert |
|---|---|
| `site/` | L'application (`index.html`, un seul fichier) et son icône pour l'écran d'accueil. C'est le seul dossier publié sur Internet. |
| `netlify/functions/catalogue.mjs` | Le petit programme qui garde le catalogue en ligne, protégé par un code secret. |
| `netlify/functions/ambiance.mjs` | Le petit programme qui propose l'ambiance d'une chanson grâce à Last.fm. |
| `sauvegardes/` | Les sauvegardes du catalogue (fichiers `.json` exportés depuis l'appli). Elles ne sont pas publiées. |
| `outils/test-ambiances-lastfm.html` | Page à ouvrir sur l'ordinateur pour tester sa clé Last.fm et voir quelles ambiances seraient proposées à ses chansons. Non publiée. |
| `logo/` | Le logo en images à télécharger : icône carrée, icône arrondie, micro-dé seul, logo horizontal (fond magenta ou transparent). Ces fichiers ne sont pas publiés sur le site. |
| `CLAUDE.md` | La description détaillée de l'outil (fonctionnement, données, choix faits). |
| `netlify.toml`, `package.json` | Les réglages pour Netlify. |

## Mettre le site en ligne (une seule fois)

1. Créer un compte sur [netlify.com](https://www.netlify.com) avec **Sign up with GitHub**.
2. **Add new project** → **Import an existing project** → **GitHub** → autoriser le dépôt `karandomizer`.
3. Branche **`main`**, ne rien changer d'autre, **Deploy**.
4. Choisir le code secret du catalogue :
   **Project configuration** → **Environment variables** → **Add a variable**
   - Key : `CATALOGUE_CODE`
   - Value : votre code, **au moins 8 caractères** : une petite phrase inventée par vous, à ne jamais écrire dans le dépôt (Netlify bloque la mise en ligne s'il la trouve dans les fichiers)
5. (Facultatif) Pour que l'appli propose l'ambiance des chansons : créer une clé gratuite sur
   [last.fm/api/account/create](https://www.last.fm/api/account/create), puis l'ajouter de la même façon :
   - Key : `LASTFM_KEY`
   - Value : la clé « API key » donnée par Last.fm
6. Relancer une mise en ligne pour que les réglages soient pris en compte :
   **Deploys** → **Trigger deploy** → **Deploy project**.
7. Renommer le site si besoin : **Project configuration** → **Change project name**.

Ensuite, chaque modification arrivée sur `main` est mise en ligne automatiquement.

## Le catalogue en ligne

Sur chaque appareil (téléphone, ordinateur…), une seule fois :
**⚙ Réglages** → **Catalogue en ligne** → taper le code secret → **Connecter cet appareil**.

- Le premier appareil connecté envoie ses chansons en ligne.
- Les suivants récupèrent le catalogue en ligne et y ajoutent leurs chansons absentes (les doublons titre + artiste sont ignorés).
- Ensuite, chaque changement est envoyé tout seul, et l'appli récupère les nouveautés à chaque ouverture.
- Sans réseau, l'appli continue de marcher : les changements partent au retour de la connexion.

Si vous changez le code dans Netlify, chaque appareil vous le redemandera.

## Sauvegarde de sécurité

Même avec le catalogue en ligne, gardez de temps en temps une copie :
**⚙ Réglages** → **Télécharger la sauvegarde complète**, puis rangez le fichier dans `sauvegardes/`.
Pour la restaurer : **⚙ Réglages** → **Importer une liste** → choisir le fichier.

## Ouvrir l'appli sans Internet

Ouvrir `site/index.html` dans un navigateur suffit, mais le catalogue en ligne n'est alors pas disponible :
les chansons restent dans ce navigateur.

## Installer l'appli sur le téléphone

Ouvrir le site dans Chrome (Android) ou Safari (iPhone), puis menu **⋮** → **Ajouter à l'écran d'accueil**
(sur iPhone : bouton **Partager** → **Sur l'écran d'accueil**). L'appli s'ouvre alors en plein écran, avec son icône.
