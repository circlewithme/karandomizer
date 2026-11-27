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
| `netlify/functions/catalogue.mjs` | Le petit programme qui garde le catalogue en ligne, protégé par un code secret. |
| `sauvegardes/` | Les sauvegardes du catalogue (fichiers `.json` exportés depuis l'appli). Elles ne sont pas publiées. |
| `logo/` | Le logo en images à télécharger : icône carrée, icône arrondie, micro-dé seul, logo horizontal (fond magenta ou transparent). Ces fichiers ne sont pas publiés sur le site. |
| `tests/` | Les vérifications automatiques (voir plus bas). Non publiées. |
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
5. Relancer une mise en ligne pour que les réglages soient pris en compte :
   **Deploys** → **Trigger deploy** → **Deploy project**.
6. Renommer le site si besoin : **Project configuration** → **Change project name**.

Ensuite, chaque modification arrivée sur `main` est mise en ligne automatiquement
(sauf si elle ne touche que la documentation, les tests, les logos ou les sauvegardes : voir plus bas).

## Économiser les crédits Netlify

Le forfait gratuit donne **300 crédits par mois**. Seule la **mise en ligne de la version officielle** (`main`)
coûte : **15 crédits**, soit 20 mises en ligne par mois au maximum. Les versions d'essai sont gratuites.

- **Travailler sur une branche, jamais directement sur `main`.** Chaque demande de fusion (« pull request ») sur GitHub
  reçoit de Netlify une **version d'essai gratuite**, avec sa propre adresse : on la teste sur le téléphone.
  Attention : cette version d'essai a sa propre mémoire dans le navigateur, mais elle partage le **vrai** catalogue en ligne.
  Si on l'y connecte avec le code, les essais modifient les vraies chansons : faire une sauvegarde avant.
- **Regrouper** plusieurs améliorations dans une seule fusion vers `main` : une fusion = 15 crédits.
- **Les changements sans effet sur l'appli ne coûtent rien** : `netlify.toml` demande à Netlify d'annuler la mise en ligne
  si seuls la documentation, les tests, les logos ou les sauvegardes ont changé.
- **Revenir à une version précédente est gratuit** (Netlify → **Deploys** → choisir une ancienne version → **Publish deploy**).
- Les visites et le catalogue en ligne consomment aussi un peu (pages vues, appels du catalogue), mais très peu pour un usage personnel.
  Le suivi se trouve dans Netlify → **Usage & billing**.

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
Pour la restaurer : **⚙ Réglages** → **Importer un fichier** → choisir le fichier.

## Vérifier que tout marche

`npm test` lance une série de vérifications automatiques dans un navigateur invisible, au format téléphone :
tirage sans répétition, filtres, favoris, import d'une liste avec les infos iTunes, sauvegarde puis restauration,
catalogue en ligne partagé entre deux appareils, alerte « mémoire pleine »… Chaque ligne affiche ✓ ou ✗.
Il faut que Node.js et Playwright soient installés ; c'est le cas dans les sessions Claude Code.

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
