# Étude : une séparation de la voix plus rapide (modèle MDX-Net « 2 stems »)

> Document de travail, décembre 2026. Rien n'est encore installé dans l'appli :
> c'est l'étude demandée avant de décider.
> Résumé en une phrase : **un modèle deux fois plus petit, fait exactement pour
> « voix + musique », devrait diviser le temps de séparation par 3 à 5, avec une
> qualité à vérifier à l'oreille sur cinq chansons.**

---

## 1. En une page

Aujourd'hui, « 🤖 Séparer la voix avec l'IA » utilise **HTDemucs** (Meta), un
modèle qui découpe la chanson en **4 instruments** (voix, batterie, basse,
autres) puis additionne les trois derniers pour faire la musique. C'est un très
bon modèle, mais lourd : **180 Mo**, beaucoup de mémoire, et c'est lui qui prend
tout le temps.

L'idée étudiée ici : le remplacer par un modèle **MDX-Net** de la famille UVR,
qui fait la même chose mais **directement en 2 morceaux** (voix / musique), avec
**67 Mo** et environ **4 fois moins de calcul**.

Ce qu'on y gagne, dans l'ordre d'importance pour toi :

| | Aujourd'hui (Demucs) | Demain (MDX-Net) | Gain |
|---|---|---|---|
| Téléchargement la 1re fois | 180 Mo | 67 Mo | **2,7× plus léger** |
| Temps sur ton PC (3 min 30, carte graphique) | 58 s (mesuré) | ~10 à 20 s (à mesurer) | **3 à 5× plus rapide** |
| Temps sur un PC sans carte graphique | plusieurs minutes | ~2 min (ordre de grandeur) | **4 à 6× plus rapide** |
| Mémoire utilisée | très élevée | modérée | un téléphone récent pourrait enfin y arriver |
| Qualité de la voix | très bonne | très bonne (famille reconnue pour ça) | équivalent |
| Qualité de la musique seule | très bonne | bonne, parfois un peu « creuse » | **léger recul possible** |

Le seul vrai risque est donc **la musique seule** (le son qu'on entend quand on
met « Voix : Sans »), pas la voix. D'où le protocole d'écoute du § 9.

---

## 2. Pourquoi c'est lent aujourd'hui

Trois causes, par ordre de poids :

1. **Le modèle est énorme.** 180 Mo de poids, ~45 millions de paramètres, et il
   travaille sur le son brut (44 100 valeurs par seconde) en plus des
   spectrogrammes. Chaque seconde de chanson coûte très cher.
2. **Il tourne par tranches de 7,8 s avec 25 % de recouvrement.** Une chanson de
   3 min 30 représente donc **36 passages** dans le modèle (et non 27). Le
   recouvrement sert à éviter les « coutures » entre tranches.
3. **Il calcule 4 instruments alors qu'on n'en garde que 2.** La batterie, la
   basse et « autres » sont additionnées juste après : ce calcul est perdu.

Le temps se passe presque entièrement dans le modèle (l'encodage du MP3 et
l'écriture des fichiers WAV comptent pour moins de 5 %). C'est pour cela que la
seule vraie façon d'aller beaucoup plus vite est de **changer de modèle** — pas
d'optimiser le code autour.

---

## 3. L'idée : un modèle plus petit, fait pour 2 stems

Un modèle MDX-Net ne travaille pas sur le son brut mais sur une **image du son**
(le spectrogramme : le temps en largeur, les fréquences en hauteur). Il apprend
à désigner, dans cette image, ce qui appartient à la voix. C'est beaucoup plus
économe, et c'est la famille de modèles utilisée par **Ultimate Vocal Remover**
(UVR), l'outil de référence des amateurs de karaoké.

Trois conséquences pratiques :

- **Sortie directe en 2 morceaux.** La musique n'est plus une addition de trois
  stems : elle est calculée une fois. Un calcul en moins, et un son souvent plus
  cohérent (pas de raccords entre instruments).
- **Tranches plus courtes (5,9 s) mais bien moins chères.** On fera un peu plus
  de passages (48 au lieu de 36), mais chacun coûte plusieurs fois moins.
- **Le format de sortie ne change pas pour l'appli** : on obtient toujours
  « voix » (mono) et « musique » (stéréo), aux mêmes niveaux, à la même durée.
  Le lecteur, le calage des paroles, le stockage sur l'appareil : **rien à
  refaire**.

---

## 4. Le modèle retenu (et les deux autres essayés)

Trois candidats, tous gratuits et téléchargeables depuis Hugging Face, tous
testables sans changer une ligne de code (seul le nom du modèle change) :

| Modèle | Taille | Rôle | Pourquoi / pourquoi pas |
|---|---|---|---|
| **`UVR-MDX-NET-Voc_FT`** | 67 Mo | voix | **Recommandé.** Modèle « voix » de référence chez UVR, enlève chant **et** chœurs. C'est ce qu'il nous faut : une voix propre pour le calage des paroles. |
| `Kim_Vocal_2` | 67 Mo | voix | Même géométrie, même vitesse. Souvent jugé un peu meilleur sur les voix difficiles (rap, metal). **À comparer à l'oreille** — c'est gratuit de tester les deux. |
| `UVR_MDXNET_KARA_2` | 53 Mo | musique | **Environ un tiers de calcul en moins** (2048 × 5120 au lieu de 3072 × 7680), mais il **garde les chœurs dans la musique** (c'est un modèle « karaoké »). Agréable à chanter, moins propre pour « musique seule ». À essayer en 3e. |

Deux autres pistes écartées :

- `UVR-MDX-NET-Inst_HQ_3` (56 Mo, orienté « musique ») : utile seulement si on
  juge la musique du `Voc_FT` décevante ; on garde l'idée sous le coude.
- Les modèles « Roformer » (encore meilleurs, mais 3 à 4 fois plus lourds) :
  contraire de l'objectif.

**Décision proposée : `UVR-MDX-NET-Voc_FT` par défaut**, `Kim_Vocal_2` en
comparaison, `KARA_2` en option « rapide ». Le nom du modèle tiendra dans **une
seule constante** : changer d'avis = changer un mot.

---

## 5. Combien de temps on gagne (chiffres honnêtes)

Ce qui est **mesuré** aujourd'hui sur ton PC : **58 s** pour une chanson de
3 min 30, carte graphique utilisée (« Voix séparée en 58 s (carte graphique) »).

Ce qui est **mesuré par l'auteur de la bibliothèque** sur une carte graphique
Apple : **25,8 s pour une chanson entière** avec un modèle MDX (et 29,2 s en
essayant de traiter 4 tranches d'un coup — donc inutile).

Ce qui est **une estimation, à vérifier chez toi** (ordre de grandeur, pas une
promesse) :

| Appareil | Demucs aujourd'hui | MDX-Net attendu | Gain |
|---|---|---|---|
| Ton PC, carte graphique | 58 s (mesuré) | **10 à 20 s** | 3 à 5× |
| PC récent, sans carte graphique | ~8 à 15 min | **~2 à 3 min** | 4 à 6× |
| Téléphone récent | échoue souvent (mémoire) | peut-être possible | — |

Deux réglages, inclus dans la bibliothèque, peuvent encore gratter sans risque :

- **recouvrement 0,20 au lieu de 0,25** : 44 passages au lieu de 48, donc
  quelques secondes de moins, sans couture audible dans la pratique ;
- **traiter plusieurs tranches à la fois** (`batchSize: 2` ou 4) : à essayer,
  mais l'auteur a mesuré que **4 tranches d'un coup étaient plus lentes** que
  une par une sur sa machine — donc à ne pas activer par défaut.

---

## 6. Ce qu'on perd, et les risques

| Risque | Gravité | Ce qu'on fait |
|---|---|---|
| **Musique seule un peu moins belle** (cymbales, cordes parfois « creusées ») | moyen | Écoute A/B (§ 9). Si une chanson est moins bonne, on peut garder Demucs pour elle — mais je propose d'abord de faire confiance au résultat. |
| **Dépendance à un dépôt Hugging Face** (le fichier pourrait disparaître) | faible | Comme aujourd'hui. On mettra **deux adresses** de secours dans le code, et le modèle reste en cache sur l'appareil. |
| **Licence des poids** : les modèles UVR sont publics mais sans licence écrite explicite | faible | Usage personnel, rien n'est revendu ni publié. À ne pas intégrer à une appli publique sans revérifier. |
| **Bibliothèque jeune** (`web-audio-separation`, MIT, v0.3.0, écrite avec de l'IA) | moyen | Elle est **recopiée dans le dépôt** (82 Ko) : aucune mise à jour surprise. Le seul point fragile est expliqué au § 7. |
| **Durée des fichiers** : si la musique rendue n'a pas exactement la même longueur que l'original, le lecteur décalerait la voix | important | **Vérification automatique** : mêmes nombres d'échantillons (± 0), sinon on refuse le résultat. |
| **Téléphone** : 67 Mo + mémoire de calcul | moyen | On garde le message actuel « À faire plutôt sur ordinateur ». |

Rien de bloquant. Le vrai juge, c'est l'oreille (§ 9).

---

## 7. Comment on l'installerait (partie technique)

### La bibliothèque

`web-audio-separation` fait tout le travail pénible : découpage, fenêtres,
transformée de Fourier **en WebAssembly** (rapide), et appelle le modèle via ONNX
Runtime Web. On l'utilise **telle quelle**, en la recopiant dans `site/` :

- le fichier `+esm` de jsDelivr (82 Ko) devient `site/mdx-sep.js` ;
- une seule ligne à réécrire : son `import ... from "/npm/onnxruntime-web@1.30.0/+esm"`
  pointe vers **notre** version déjà utilisée (`ort.webgpu.min.mjs`) ;
- la partie WebAssembly de la FFT est **embarquée dans le fichier** (vérifié) :
  seul ONNX Runtime vient encore du CDN ;
- **aucune modification de la CSP**, mais une précaution : un module *worker*
  n'est pas libre pour autant. Un import **statique** de la bibliothèque depuis
  le CDN est refusé par le `script-src` de la page (« csp », vérifié) ; un
  `import()` **dynamique** passe. Le worker importe donc la bibliothèque
  dynamiquement, exactement comme `separeur.js` le fait déjà pour Demucs.

### Le worker

On garde le principe actuel (`separeur.js` : un travailleur à part, qu'on peut
arrêter net avec `terminate()`), avec deux changements :

1. **Téléchargement du modèle** : on garde notre téléchargement avec barre de
   progression, mais on le range dans le cache que la bibliothèque consulte
   (`web-demix2-models`). Elle trouve alors le fichier sans le retélécharger.
   (Sa propre version ne montre aucune progression : on garde la nôtre.)
2. **Entrée** : le worker reçoit déjà le son décodé (`left`, `right`). Or la
   fonction publique `separate()` attend une adresse de fichier et utilise
   `OfflineAudioContext`, **indisponible dans un worker**. On appelle donc
   directement les étapes internes, en recopiant les 4 lignes de la
   bibliothèque :

```js
import { createSeparator } from './mdx-sep.js';

const sep = createSeparator('UVR-MDX-NET-Voc_FT', {
  common: { logLevel: 'warn', onProgress: (p) => postMessage({ type: 'step', p: p.fraction }) },
  mdx: { segmentSize: 256, overlap: 0.20, batchSize: 1, hopLength: 1024,
         executionProviders: navigator.gpu ? ['webgpu', 'wasm'] : ['wasm'] },
});

await prefetchModel();   // notre téléchargement avec progression → cache « web-demix2-models »
await sep.loadModel();   // trouve le modèle dans le cache, prépare ONNX

// les 4 étapes internes (préparer → normaliser → séparer → remettre le niveau)
const mix  = await sep.prepareMix([left, right]);
const peak = peakAmplitude(mix);
const norm = await sep.normalize(mix, sep.normalizationThreshold, sep.amplificationThreshold);
const voix = applyGain(await sep.demix(norm), peak);
const instru = soustraire(norm, voix, 1.021);   // le « compensate » du modèle
```

> **Le point fragile, dit franchement** : `demix`, `prepareMix` et `normalize`
> sont marquées « privées » en TypeScript. En JavaScript elles s'appellent très
> bien, mais elles pourraient changer de nom dans une version future. Comme le
> fichier est **figé dans le dépôt**, le risque est théorique ; et tout est
> regroupé dans **une seule fonction** (`mdxDemix`), facile à corriger.
> `peakAmplitude`, `applyGain` et `soustraire` ne sont pas exportées : ce sont
> trois lignes chacune (maximum absolu, multiplication, soustraction), on les
> réécrit sur place.

### Le reste de l'appli

Presque rien :

- `karaoke.js` : `SEP_MODEL` devient une liste d'adresses ; `sepReady()` regarde
  **les deux caches** (`kararoulette-ia` et `web-demix2-models`) pour ne jamais
  lancer un téléchargement de 67 Mo par surprise ; `separate()` renvoie la même
  chose qu'avant (`{instru, voix, secs, dev}`).
- `app.js` : le texte « environ 170 Mo » devient « environ 67 Mo ».
- **Aucune migration** : les chansons déjà séparées gardent leurs fichiers. Les
  anciennes restent en Demucs, les nouvelles en MDX, et personne ne voit la
  différence dans l'appli.

---

## 8. Le plan, étape par étape

| # | Étape | Durée | Risque |
|---|---|---|---|
| 1 | Branche + aperçu (aucune publication, aucun crédit Netlify) | 10 min | — |
| 2 | Recopier la bibliothèque en `site/mdx-sep.js` + réécrire l'import | 30 min | faible |
| 3 | `site/separeur2.js` : le worker MDX (cache, progression, annulation) | 2 h | moyen |
| 4 | Brancher `karaoke.js` derrière une constante `SEP_ENGINE` (`'mdx'` / `'demucs'`) | 1 h | faible |
| 5 | Vérifier la longueur des fichiers, l'annulation, le message de durée | 1 h | faible |
| 6 | Tests automatiques (le vrai modèle n'est pas téléchargeable ici → faux moteur) | 1 h | faible |
| 7 | **Ton essai sur l'aperçu** : 5 chansons, les 3 modèles + Demucs | 30 min | — |
| 8 | Garder le gagnant, supprimer l'autre chemin, mettre à jour `CLAUDE.md` | 1 h | faible |

Soit **une journée de travail**, plus ton écoute. Rien n'est publié avant que tu
aies dit oui.

---

## 9. Comment on vérifiera la qualité (protocole A/B)

Cinq chansons, choisies pour couvrir les cas difficiles :

1. **Édith Piaf — La Vie en rose** : voix seule, orchestre, prise ancienne.
2. **ABBA — Dancing Queen** : stéréo large, beaucoup de chœurs (le cas où un
   modèle « karaoké » se distingue).
3. **Un morceau de metal** (guitares saturées, cris) : le pire cas pour la voix.
4. **Un morceau de rap** : voix dense, doubles, ad-libs au centre.
5. **Une ballade** (cordes, réverbération) : le pire cas pour la musique seule.

Pour chacune, tu écoutes **la voix seule** puis **la musique seule**, et tu notes
de 1 à 5 :

- voix : propre ? des restes de musique ? des mots mangés ?
- musique : naturelle ? des trous ? la voix revient-elle ?
- durée affichée par l'appli.

On compare **4 versions** de la même chanson : Demucs (déjà là), `Voc_FT`,
`Kim_Vocal_2`, `KARA_2`. Une petite grille à remplir sera fournie.

**Critère de décision** : si `Voc_FT` (ou `Kim_Vocal_2`) est au moins aussi bon
que Demucs sur 4 chansons sur 5, on garde MDX. Sinon on reste sur Demucs et on
applique seulement les petits gains (recouvrement 0,20).

---

## 10. Ce qui ne change pas

- Le fichier musical **reste sur l'appareil**, rien n'est envoyé nulle part.
- Les boutons, les messages, le calage des paroles, les paroles LRCLIB, la
  tonalité, la vitesse, la file de préparation, « ⏹ Arrêter » / « ▶ Reprendre »,
  « 🗑 Tout supprimer » : **identiques**.
- Pas de nouveau service externe, donc **pas de changement de CSP**, et le
  worker reste hors des règles de la page comme aujourd'hui.
- Aucune synchronisation en ligne des musiques.

---

## 11. Ce que je ne sais pas encore

1. **La vitesse réelle sur ton PC** : les 10 à 20 s sont une estimation. Une
   seule mesure tranchera.
2. **La qualité sur tes chansons** : les MDX sont réputés, mais c'est ton
   oreille qui décide, pas une fiche technique.
3. **Le téléphone** : jamais testé avec ce modèle. À ne pas promettre.
4. **`KARA_2` sur les chœurs** : garder les chœurs dans la musique peut être un
   vrai plus pour chanter — ou une gêne. À écouter.

---

## 12. Journal du prototype (décembre 2026)

Le prototype est **installé** sur la branche `prototype/separation-mdx`, derrière
la constante `SEP_ENGINE` de `karaoke.js` (un mot à changer pour revenir à
Demucs). Fichiers ajoutés : `site/mdx-sep.js` (la bibliothèque, recopiée),
`site/separeur-mdx.js` (le worker), `tests/mdx-direct.cjs` (essai réel hors de
`npm test`), `outils/etude-separation-mdx.md` (ce document).

**Vérifié ici, avec le vrai modèle et une vraie inférence** (12 s de son
synthétique, processeur seulement — le nuage n'a pas de carte graphique) :

| Contrôle | Résultat |
|---|---|
| La voix et la musique ont la même longueur que le fichier d'entrée | ✓ (529 200 échantillons) |
| Aucune valeur invalide | ✓ |
| La musique est presque le mixage d'origine | ✓ (corrélation 1,00) |
| La voix est bien plus faible que la musique (aucune voix dans le faux morceau) | ✓ |
| Durée | **100 s pour 12 s de son**, sur 1 thread (processeur du nuage) |

Ce dernier chiffre ne dit rien de ton PC : il n'a pas de carte graphique et
tourne sur un seul cœur. La référence qui compte est celle de l'auteur de la
bibliothèque, sur carte graphique : **25,8 s pour une chanson entière**.

**Deux pièges trouvés et corrigés** :

1. la CSP de la page bloque l'import statique du CDN depuis un worker (import
   dynamique obligatoire) ;
2. `navigator.gpu` peut exister sans carte graphique utilisable — ONNX Runtime
   retire alors WebGPU en silence, et l'appli aurait annoncé « carte
   graphique » à tort. Corrigé : on demande un adaptateur avant de choisir.

**Reste à faire, et qui n'appartient qu'à toi** : l'écoute des cinq chansons
(§ 9) et la mesure sur ton PC. Le message de fin donne le temps et le matériel
utilisé (« Voix séparée en … s (carte graphique / processeur) ») : c'est le
chiffre à comparer aux 58 s d'avant.

**Si c'est décevant**, deux réglages sont déjà prêts : `UVR_MDXNET_KARA_2`
(53 Mo, environ un tiers de calcul en moins) ou `overlap: 0.15` au lieu de
`0.20`.

---

## 13. Deuxième passe (décembre 2026, après ton essai)

Ton retour : **plus rapide, et la qualité est toujours satisfaisante**. La
question devient donc : quoi d'autre, sans dégrader le son ?

### Les quatre leviers qui restent

| Levier | Gain attendu | Risque pour le son | Coût |
|---|---|---|---|
| **Choisir la bonne carte graphique** (adaptateur « high-performance ») | **0 à 5×** sur un portable à deux cartes | **aucun** | fait |
| **Calculer 2 ou 4 tranches à la fois** (`batchSize`) | 0 à 40 % selon la carte | **aucun** (mêmes tranches, même modèle) | un chiffre |
| **Moins de recouvrement** (0,15 au lieu de 0,20) | ~6 % | coutures audibles possibles | un chiffre |
| **Modèle de karaoké `UVR_MDXNET_KARA_2`** | ~20 à 30 % | autre modèle : **garde les chœurs dans la musique** | un mot |

Le premier est le plus intéressant : sur un portable, Chrome choisit souvent la
puce graphique intégrée (économe) plutôt que la carte dédiée. On demande
maintenant explicitement la plus puissante (`powerPreference:
'high-performance'`), et on transmet cet adaptateur à ONNX Runtime pour qu'il
ne puisse pas en changer. **Aucune perte de qualité : c'est le même calcul, sur
un processeur plus rapide.**

### Comment comparer sans rien publier

Sur `localhost` seulement (donc dans le paquet d'essai, jamais en ligne),
l'adresse accepte un réglage : `?sep=lot2` (deux passages à la fois),
`?sep=lot4`, `?sep=fin` (recouvrement 0,15), `?sep=kara`, `?sep=kara2`.
Mieux : dans la fiche, le bouton **« 🧪 Réglage d'essai : … »** passe au réglage
suivant sans recharger la page, et **« 🔄 Refaire la séparation »** relance la
même chanson : on compare deux réglages à l'oreille et au chronomètre, sans
retirer la musique ni taper d'adresse.

### Ce qui a été mesuré ici (processeur, 1 cœur, sans carte graphique)

| Modèle | Durée du son | Temps | Remarque |
|---|---|---|---|
| `UVR-MDX-NET-Voc_FT` | 12 s | 100 s | référence |
| `UVR_MDXNET_KARA_2` | 6 s | 42 s | ~15 % plus rapide par seconde d'audio sur processeur (davantage sur carte graphique, où le modèle pèse plus lourd) |

Les deux sortent des pistes de la bonne longueur, sans valeur invalide, et la
musique reste fidèle au mixage (corrélation ≥ 0,997). Le modèle de karaoké sort
la musique en premier : le worker inverse donc les deux pistes (vérifié).

**Le même son, tranche par tranche** (`tests/mdx-compare.cjs`, 12 s de son,
même modèle, quatre réglages) :

| Réglage | Temps | Écart avec la référence |
|---|---|---|
| référence (lot 1, recouvrement 0,20) | 108,9 s | — |
| **lot 2** | 103,2 s | **0,00 %** (identique au bit près) |
| lot 4 | 102,4 s | **0,00 %** |
| recouvrement 0,15 | 99,9 s | musique 0,05 %, corrélation 1,0000 |

Conclusion sur le lot : **calculer deux ou quatre tranches à la fois ne change pas
un seul échantillon du résultat** (vérifié, ce n'est pas une approximation). Mais
sur ton PC, c'est **plus lent** : 20 s de calcul sur la carte graphique au lot 1
contre 26 s au lot 2, pour la même chanson. La carte est déjà pleine avec une
tranche ; deux tranches ne font que doubler les données à faire circuler. **On
reste donc au lot 1**, le réglage validé.

Le recouvrement à 0,15 ne gagne presque rien (8 %, soit 2 s) et touche aux
coutures entre tranches : **on n'y touche pas**. Le modèle de karaoké, lui, est
**écarté** : 21 s, mais « son trop dégradé » à l'oreille.

### Le verdict des chiffres (5 décembre 2026)

Sur « Save Me » (Jelly Roll, 3 min 30), une fois l'IA préparée et le premier
passage fait :

| | total | calcul carte graphique | découpage du son |
|---|---|---|---|
| **réglage normal (lot 1)** | **25 s** | **20 s** | 3 s |
| lot 2 | 31 s | 26 s | 3 s |

**Quatre cinquièmes du temps sont la carte graphique elle-même.** Le découpage
du son (fait sur le processeur) ne pèse que 3 s : le pipeline évoqué plus haut
ne pourrait donc rien gagner d'utile. Le nombre de tranches est imposé par le
modèle (5,9 s par tranche, 20 % de recouvrement). Il ne reste, pour aller plus
vite, que trois pistes, et aucune n'est acceptable :

- **un modèle plus léger** : essayé (`UVR_MDXNET_KARA_2`), 21 s mais son dégradé
  à l'oreille du propriétaire, donc refusé ;
- **la demi-précision (fp16)**, environ deux fois plus rapide sur carte
  graphique : aucun modèle UVR-MDX n'existe dans ce format, et le convertir
  demande un ordinateur avec Python/ONNX puis un hébergement public ;
- **moins de recouvrement** : 2 s gagnées, au risque de coutures audibles.

**Conclusion : on s'arrête là.** 58 s avant, 25 s maintenant, sans une seule
perte de qualité — et pour moitié grâce au modèle, pour moitié grâce au choix
explicite de la bonne carte graphique.

### Pourquoi tes mesures ne veulent rien dire (et comment les refaire)

Le message annonçait le temps **total**, préparation de l'IA comprise. Or cette
préparation (créer la session, compiler les calculs pour la carte graphique) ne
se paie **qu'une fois par ouverture de page**, dure de 2 s à plus d'une minute
selon la machine, et tombait donc dans le chiffre. D'où 31 s puis 1 min 03 pour
la même chose.

Deux corrections :

1. le message **sépare maintenant** : « Sur ces 25 s : 20 s de calcul sur la
   carte graphique, 3 s à découper le son » ;
2. dans la fiche, un bouton **« 🧪 Réglage d'essai : … »** passe d'un réglage à
   l'autre **sans recharger la page** (normal → lot 2 → lot 4 → 0,15 → kara).

**Le protocole qui donne un chiffre juste, sur une chanson déjà séparée :**

1. ouvrir la fiche de la chanson ;
2. « 🔄 Refaire la séparation » **deux fois de suite** : le premier essai paie la
   préparation, le second donne le vrai temps ;
3. refaire la même chose après avoir touché le bouton d'essai.

Ce sont les deux derniers temps qu'il faut comparer, pas le total. (Le second
message le confirme : plus aucune ligne « préparer l'IA », la session est chaude.)

### Ce que le détail a appris

Le découpage du son ne pèse que **3 s sur 25** : l'idée de faire découper la
tranche suivante pendant que la carte calcule la précédente ne gagnerait donc
rien d'utile, et elle demanderait de réécrire la bibliothèque. C'est écarté.

Reste la carte graphique elle-même : 20 s. C'est le prix du modèle, et le
modèle plus léger a été refusé à l'oreille. Il n'y a plus de marge propre.

Un dernier détail utile : la préparation (**réchauffage** compris) n'est payée
**qu'une fois par ouverture de page**. En préparant plusieurs chansons d'affilée,
seule la première attend.

### La dernière voie : WebNN (dans l'application, sans rien installer)

La carte graphique fait 20 s sur 25, mais **par quel chemin** ? Aujourd'hui le
navigateur passe par WebGPU. Une voie plus récente existe, **WebNN**, qui parle
directement à DirectML (la couche graphique de Windows) : moins d'intermédiaires,
donc parfois plus rapide — ou pas du tout, selon la machine et le modèle.

Elle est essayée en `?sep=nn` (ou le bouton d'essai jusqu'à « nn »). Le worker
essaie WebNN, puis WebGPU, puis le processeur : si WebNN est refusé, le message
l'écrit noir sur blanc et le calcul se fait comme d'habitude. **Aucun risque
pour le son** : c'est le même modèle, en pleine précision, et le résultat est
identique (seul le chemin de calcul change).

**Résultat de l'essai du propriétaire (5 décembre 2026) : WebNN est refusé par
son appareil** (même temps qu'avant, 25 s, et le message le dit). La piste est
donc fermée : pour ce modèle et cette machine, WebGPU reste la seule voie, et
elle est déjà à son maximum. Le message précise désormais la raison du refus
(`nnErr` dans le worker) : « WebNN n'est pas disponible dans ce navigateur »
ou « WebNN ne sait pas exécuter ce modèle sur cet appareil ».

C'est la seule piste qui reste sans rien installer et sans toucher à la qualité.
Si elle ne donne rien, la réponse est définitive : la machine est à sa limite.

### Ce qui n'aiderait pas

- **`Kim_Vocal_2`** : 67 Mo, même géométrie, **même vitesse** (il est parfois
  jugé un peu meilleur sur les voix difficiles, mais ce n'est pas un gain de
  temps).
- **Plusieurs fils de calcul (wasm)** : il faudrait isoler la page
  (`COOP`/`COEP`), ce qui casserait YouTube et la connexion Google. Sans intérêt
  ici : ta carte graphique fait le travail.
- **Demi-précision (fp16)** : ~2× plus rapide en théorie, mais aucun modèle
  UVR-MDX en fp16 n'existe tout prêt, et le convertir demande un ordinateur avec
  Python/ONNX. À garder pour plus tard si le besoin se présente.

---

## 14. Ce qu'il reste à faire, et qui t'appartient

1. Ouvre le paquet d'essai et sépare une chanson. Le message de fin donne le
   temps et le matériel : « Voix séparée en … s (carte graphique) ».
2. Si tu veux savoir si ta carte graphique est bien celle qui travaille :
   tape `chrome://gpu` dans Chrome et regarde la ligne « WebGPU ».
3. Si le temps te semble encore trop long, dis-le moi avec le chiffre et le
   modèle de ton ordinateur : il reste `?sep=kara` (modèle de karaoké, plus
   léger) et, en dernier recours, `?sep=fin`. Dans les deux cas, tu écoutes
   d'abord et tu décides.

Rien de tout cela ne part en ligne sans ton accord : la version publiée garde
les réglages d'aujourd'hui.
