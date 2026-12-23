# AGENTS.md — Kararoulette (OpenCode)

Ce dépôt est utilisé avec OpenCode. **Lis `CLAUDE.md` en entier** : c'est la référence
détaillée (en anglais) sur l'architecture, les fonctionnalités, Firebase, Netlify, l'app
Android et les décisions passées. En cas de contradiction, `CLAUDE.md` fait foi.

## Dépôt

- GitHub : `circlewithme/karandomizer` (public). Nom affiché : Kararoulette.
- Branche par défaut : `main` (= production Netlify).
- Issues : `gh issue list -R circlewithme/karandomizer`

## Règles non négociables

- Le propriétaire est gestionnaire de connaissances, **pas développeur** : expliquer en
  français simple, sans jargon, et préférer les solutions simples.
- Travailler sur une branche, jamais directement sur `main`. Regrouper les changements :
  chaque déploiement de production coûte 15 crédits Netlify.
- Ne jamais éditer `sauvegardes/` à la main (données réelles).
- **Ne jamais fusionner une pull request** : c'est le propriétaire qui merge.
- À chaque merge sur `main`, incrémenter `APP_VERSION` (`AAAA.MM.JJ`, suffixe `-2` si
  plusieurs merges le même jour).
- Toute nouvelle ressource externe doit être ajoutée à la CSP de `site/index.html`.
- Pas de handler inline (`onclick=`, `onerror=`) : bloqué par la CSP.

## Commandes

- Pas d'étape de build : l'application est dans `site/`.
- `npm test` → `node tests/verifier.cjs` (Playwright + émulateur Firebase ; nécessite
  Java 21 et `firebase-tools`).
- `KARA_LIST=1 npm test` (PowerShell : `$env:KARA_LIST=1; npm test`) affiche les noms
  numérotés des vérifications (124 aujourd'hui, 125 avec `KARA_SHOTS`) et sort sans rien lancer.
- `KARA_ONLY=... npm test` (`$env:KARA_ONLY="Favori,Soirée"; npm test`) ne lance que les
  vérifications dont le nom contient un des morceaux (sans majuscules ni accents).
  L'émulateur Firebase ne démarre que si une vérification retenue en a besoin.
- `KARA_SHARD=i/n npm test` (par exemple `KARA_SHARD=2/3 npm test`) ne lance que le groupe
  `i` sur `n` des vérifications retenues : les tests sont répartis en 3 groupes équilibrés
  (toutes les vérifications qui ont besoin de l'émulateur Firebase dans un seul groupe), ce
  que `npm run verif-complete` utilise pour lancer les trois groupes en même temps. Sans
  `KARA_SHARD`, le comportement est le même qu'avant.
- Pour que Java 21 et Playwright soient trouvés sous Windows PowerShell :
  ```powershell
  $env:JAVA_HOME = "C:\chemin\vers\jdk-21"
  $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
  $env:NODE_PATH = (npm root -g)
  ```
- **Pendant le travail** : `npm test` filtré avec `KARA_ONLY` sur la partie modifiée, et
  seulement les contrôles qualité concernés, limités aux écrans touchés :
  - espacement : `AUDIT_ONLY=phone:accueil,tv:résultat node outils/audit-espacement.cjs` ;
  - lexique (seulement si des textes changent) : `LEX_ONLY=phone,pc1280,tv node outils/audit-lexique.cjs` ;
  - contraste (seulement si des couleurs ou des textes changent) : `CONTRASTE_ONLY=phone,pc1280,tv node outils/audit-contraste.cjs`.
- **Une seule fois, juste avant la fusion** (quand le propriétaire dit que c'est bon), sur
  la branche à jour : `npm run verif-complete` (tests + 3 contrôles qualité en même temps,
  bilan court à la fin). C'est **obligatoire avant la fusion dès que du code partagé est
  touché, et toujours au niveau 3 ; une retouche de niveau 1 isolée n'en a pas besoin** ; le
  bilan va dans la description de la PR et le chef ne dit « prête à fusionner » qu'à
  0 défaut. Un seul défaut → correction puis nouvelle vérification complète. Jamais de
  fusion par un agent.
- **Pendant le chantier, y compris à chaque retour d'essai du propriétaire sur l'aperçu
  d'une PR ouverte** : seulement les tests ciblés (`KARA_ONLY`) et les audits filtrés sur
  les écrans touchés, plus les captures.
- **Petite correction après relecture** : tests ciblés pendant la correction, puis
  `npm run verif-complete` une seule fois, juste avant la fusion, si du code partagé est
  touché (voir « Niveaux de vérification »).
- `npm run apercu -- <numéro de PR>` (ou `APERCU_PR=<numéro> npm run apercu`) : teste
  l'aperçu Netlify réel de la PR en mode télé (tailles 1812×895, 1455×875, 960×540) avec
  une vraie vidéo YouTube (erreurs de page, cadre du lecteur entier dans la fenêtre, barre
  de commandes visible à chaque touche / mouvement de souris, tiroir Netlify masqué, temps
  et durée affichés). Captures dans `os.tmpdir()/opencode/apercu/`, bilan ✓/✗ en français,
  code de sortie 1 si échec. À lancer après chaque push d'une PR qui touche le lecteur ou
  l'écran télé.
- Ouvrir `site/index.html` pour tester hors ligne (sans le catalogue en ligne).

## Niveaux de vérification

Le chef classe chaque tâche en lisant son plan et annonce le niveau choisi (et pourquoi) au
propriétaire avant de lancer le codeur. Le niveau dépend de ce que le changement touche, pas
de son impression de taille.

1. **Niveau 1, retouche légère** : un texte, une couleur ou un espacement propre à un seul
   écran, sans changer le comportement. Vérifications : test ciblé (`KARA_ONLY`), captures
   d'écran des formats concernés, contrôle de lexique filtré (`LEX_ONLY`) si un texte
   change. **Pas de relecture** par le `reviewer`. Pas de vérification complète si la règle
   ou la fonction modifiée n'est utilisée qu'à cet endroit.
2. **Niveau 2, changement normal** : nouveau comportement, nouveau bouton, nouveau réglage,
   filtre. Vérifications : tests ciblés, captures sur les formats concernés, relecture par le
   `reviewer`, vérification complète une fois avant la mise en ligne si du code partagé est
   touché.
3. **Niveau 3, zone sensible** : lecteur vidéo, comptes et synchronisation, styles communs,
   jeu de soirée, mode télé, appli Android. Vérifications : tout le niveau 2, vérification
   complète obligatoire, contrôles qualité sur tous les formats, et `npm run apercu -- <PR>`
   si le lecteur ou la télé sont touchés.

En cas de doute, on prend le niveau du dessus.

**Code partagé** = une règle CSS, une fonction ou un composant utilisé par plusieurs écrans.
Le chef regarde les fichiers et les règles modifiés pour décider. La vérification complète
n'est obligatoire que si du code partagé est touché (et toujours au niveau 3).

**Limites pour le codeur pendant le travail** :
- jamais `npm test` sans `KARA_ONLY` ;
- contrôles qualité uniquement avec `AUDIT_ONLY` / `LEX_ONLY` / `CONTRASTE_ONLY` sur les
  écrans touchés, **2 lancements au maximum par tâche** ;
- pas de contrôle de contraste si les couleurs ne changent pas ;
- pas de contrôle d'espacement si le texte ne s'allonge pas et qu'aucune taille ne change.
(Information utile : un contrôle de lexique ou de contraste, même limité à un format, dure
environ 2 minutes ; le filtre se règle par format, `AUDIT_ONLY` par écran.)

**Petites retouches regroupées** : si plusieurs petites issues touchent les mêmes fichiers,
les traiter dans une seule branche, avec une seule vérification complète.

Le chef lance lui-même la vérification complète finale (`npm run verif-complete`) en tâche
de fond, une seule fois, pendant qu'il prend ses captures et que le `reviewer` relit en
parallèle.

## Organisation du travail : plan → code → vérification

1. **Plan** — agent `plan`, Claude Opus 5.5 en effort `medium` (`/archi` = Opus `high`
   pour les grosses décisions : Firebase, Netlify, Android TV). Ne modifie aucun fichier.
   Le plan doit être autonome, car le codeur repart de zéro : fichiers à toucher, étapes,
   vérifications à faire (tests, `npm test`). L'écrire dans l'issue ou la description de la PR.
2. **Code** — agent `build`, DeepSeek V4.1 Flash en effort `high` (`/code`). Suit le plan
   étape par étape, sans refonte non demandée, lance `npm test`, résume ce qui a été fait.
3. **Vérification** — agent `reviewer`, Claude Sonnet 5.5, contexte neuf (`/verify`).
   Compare le code au plan, liste les problèmes par gravité avec fichier:ligne, ne modifie rien.
   `/check` (Flash) pour une vérification rapide en cours de route ; `/verify-go` (GLM-5.4)
   si le quota Claude est épuisé.

Règle d'escalade : si la vérification trouve encore un problème bloquant après deux
corrections par DeepSeek, repasser la main à Opus (diagnostic et correction).

L'agent `chef` (Opus) enchaîne ces trois étapes tout seul (sous-agents `codeur` et
`reviewer`), après accord du propriétaire sur le plan.

### Leçons du chantier #63 (à suivre pour gagner du temps)

- **Maquettes** : le chef vérifie chaque version par une mesure ou une capture avant de la
  montrer au propriétaire (pas de remplacement de texte « à l'aveugle » dans une maquette)
  et regroupe les retouches par lots au lieu de les enchaîner une par une.
- **Captures dès le plan** : quand une tâche touche l'écran, le plan donné au codeur lui
  demande dès le premier tour des captures de chaque format concerné (téléphone,
  ordinateur, plein écran, télé…) avec le composant dans son état utile (ex. barre du
  lecteur ouverte, pas le rideau « Prêt ? »), pour voir les défauts tout de suite.
- **Une seule vérification complète** : `npm run verif-complete` n'est lancée qu'une fois,
  par le chef, en tâche de fond (environ 3 minutes maintenant), après avoir reçu toutes
  les corrections (relecture + contrôle visuel), et seulement si du code partagé est touché
  ou au niveau 3. Entre-temps, seulement les tests ciblés (`KARA_ONLY`) et les audits
  filtrés.
- **Relecture et contrôle visuel en même temps** : le `reviewer` est lancé en parallèle des
  captures du chef, et doit pouvoir lancer les tests ciblés (si le shell lui est refusé, le
  chef le signale et fait lui-même la vérification manquante).

## Interface et captures d'écran

- Goûts et refus du propriétaire : voir `CLAUDE.md` (sections Features et Mode télé),
  par exemple pas de mise en page étirée, filtres derrière une feuille, un élément par étape.
- Style : bandeau magenta `#d4145a`, jaune projecteur `#ffd23f`, écran prune `#23081d`,
  polices Bungee (titres) et Inter ; thèmes clair et sombre (`light-dark()`).
- Formats à vérifier :
  - téléphone 390×844 (format principal ; « Tirer au sort » visible sans défiler) ;
  - ordinateur 1280×800 si la mise en page ordinateur est concernée ;
  - télé 960×540 en ajoutant `?tv=1` à l'adresse (mode télé forcé), si la télé est concernée.
- Pour les captures : Playwright est installé globalement ; ouvrir `site/index.html`
  directement (`file://`) suffit pour l'interface. `tests/verifier.cjs` montre comment
  ouvrir l'appli avec un catalogue de test et comment simuler iTunes, Deezer et YouTube.
- Cibles tactiles d'au moins 44 px, champs de saisie en 16 px, `prefers-reduced-motion` respecté.
- Les captures locales ne couvrent pas : le catalogue en ligne (Firebase), les vraies
  vidéos YouTube, les pochettes et extraits réels, la vraie télé. Les faire vérifier par le
  propriétaire sur l'aperçu Netlify de la PR (`deploy-preview-<n>--karandomizer.netlify.app`,
  gratuit) ou sur l'appareil.

## Git / GitHub

- `gh` est authentifié (compte `circlewithme`), protocole HTTPS.
- **Toujours partir d'une issue** (voir les consignes communes d'OpenCode) : pas de
  branche sans issue, branche `issue-<numéro>-<mot-clé>`, PR avec `Closes #<numéro>`.
  Regrouper dans une même PR les petites issues qui touchent `site/` : chaque merge qui
  change `site/` coûte 15 crédits Netlify. Seule exception : petite retouche demandée
  explicitement sans issue.
- Étiquettes : `idée` (plan à valider), `prêt` (plan validé), `bug`, `interface`
  (ce qu'on voit à l'écran), `télé` (mode télé / appli Android TV).
- Ouvrir la PR avec `gh pr create` ; ne pas merger.
- **Permissions (règle voulue)** : les agents (`chef`, `codeur`, `reviewer`) peuvent faire
  `git push` sur les branches `issue-*` (jamais sur `main`, jamais `--force`, déjà bloqués
  par `opencode.jsonc`), et le `reviewer` peut lancer les tests ciblés (`KARA_ONLY`,
  `KARA_LIST`, `npm run apercu`). Si une commande est refusée, ne pas contourner : le
  signaler au propriétaire.
- `opencode.jsonc` bloque pour tous les modèles : le merge de PR, l'envoi direct sur `main`,
  les `push --force` et la modification de `sauvegardes/`. Ne pas contourner ces blocages.
