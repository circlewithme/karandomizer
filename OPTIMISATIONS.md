# Idées pour plus tard — gagner du temps sur les chantiers

Fichier de travail (jamais publié : Netlify ne publie que `site/`). Les points restants
de l'audit du chantier #63, pour plus tard.

## 1. Audit d'espacement plus rapide

**Pourquoi** : l'audit complet prend plusieurs minutes et on attend souvent tous les
écrans alors qu'un chantier n'en touche qu'un ou deux.

**Comment** : le découper davantage par écrans touchés (filtrer plus finement avec
`AUDIT_ONLY`), ou le lancer en deux processus en parallèle (par exemple téléphone d'un
côté, ordinateur et télé de l'autre).

## 2. Tailles réelles dans les audits

**Pourquoi** : les audits utilisent la télé en 960×540 alors que la vraie télé de
l'aperçu mesure souvent 1812×895 ; certains défauts ne se voient qu'à cette taille.

**Comment** : ajouter aux audits une taille télé réelle (1812×895), au moins pour le
lecteur et l'accueil, comme le fait déjà `npm run apercu`.

## 3. Regrouper les retours du propriétaire

**Pourquoi** : relancer le codeur pour chaque petite retouche enchaîne les allers-retours
et finit par coûter plus de temps qu'un seul lot.

**Comment** : après le premier aperçu montré au propriétaire, attendre d'avoir tous ses
retours (ou lui demander de les noter au fil de l'eau), puis les traiter en une seule
fois.

## 4. Poser les questions d'appareil dès le début d'un chantier télé

**Pourquoi** : plusieurs corrections du lecteur venaient de choses qu'on ne peut voir que
sur un vrai appareil (télé, télécommande, navigateur de la télé) et qui ont été
découvertes tard.

**Comment** : au début d'un chantier qui touche la télé, demander tout de suite au
propriétaire la taille de son écran, son navigateur ou son appareil, et comment il lance
la télécommande.

## 5. Alléger `CLAUDE.md`

**Pourquoi** : `CLAUDE.md` est devenu très long ; chaque agent le lit en entier et des
règles anciennes (par exemple l'ancien lecteur) s'y contredisent parfois.

**Comment** : mettre en tête un résumé d'une page (l'essentiel à connaître) et ranger le
détail par section plus bas, en supprimant les règles dépassées.

## 6. Gabarit de maquette réutilisable

**Pourquoi** : les maquettes de la refonte et du lecteur ont été refaites à chaque fois,
avec des erreurs de texte ou de mesure à rattraper.

**Comment** : créer un petit gabarit (un fichier modèle dans `ui-ux-kararoulette/`) avec
les couleurs, les polices et les tailles des trois formats (téléphone, ordinateur, télé),
à copier pour chaque nouvelle maquette.
