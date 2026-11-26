# Ce soir, je chante 🎤

Petite application web pour le karaoké : on garde la liste des chansons qu'on aime chanter,
on filtre (ambiance, style, difficulté, époque, langue…) et on **tire une chanson au sort**.
Pensée d'abord pour le téléphone.

## Contenu du dépôt

| Fichier / dossier | À quoi ça sert |
|---|---|
| `index.html` | L'application complète, en un seul fichier. |
| `sauvegardes/` | Les sauvegardes du catalogue (fichiers `.json` exportés depuis l'appli). |
| `CLAUDE.md` | La description détaillée de l'outil (fonctionnement, données, choix faits). |
| `netlify.toml` | Réglage pour publier le site sur Netlify directement depuis GitHub. |

## Utiliser l'application

- **Sur l'ordinateur** : ouvrir `index.html` dans un navigateur, c'est tout.
- **En ligne** : glisser `index.html` sur [Netlify Drop](https://app.netlify.com/drop),
  ou relier ce dépôt à Netlify pour garder toujours la même adresse.

## Retrouver son catalogue

Les chansons sont enregistrées **dans le navigateur** de l'appareil utilisé.
Pour les retrouver ailleurs (autre téléphone, nouvelle adresse du site) :

1. Dans l'appli, onglet **Ajouter** → **Sauvegarde complète** pour exporter un `.json`.
2. Ranger ce fichier dans le dossier `sauvegardes/`.
3. Sur le nouvel appareil : **Ajouter** → **Importer une liste** → choisir le fichier.
