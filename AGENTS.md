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
  Java et `firebase-tools`).
- Ouvrir `site/index.html` pour tester hors ligne (sans le catalogue en ligne).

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

## Git / GitHub

- `gh` est authentifié (compte `circlewithme`), protocole HTTPS.
- Ouvrir la PR avec `gh pr create` ; ne pas merger.
- `opencode.jsonc` bloque pour tous les modèles : le merge de PR, l'envoi direct sur `main`,
  les `push --force` et la modification de `sauvegardes/`. Ne pas contourner ces blocages.
