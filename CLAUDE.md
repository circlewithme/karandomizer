# Kararoulette

Tagline: **« Le karaoké au hasard ! »** (French spacing: narrow no-break space before « ! »). Shown under the name in the header on desktop (`.tagline`) and at the top of the idle draw screen on phones (`.slogan`).

(Formerly "Ce soir, je chante", briefly "Karandomizer". Renamed in Nov 2026; the GitHub repo and the Netlify address are still `karandomizer`. Do not rename the Netlify site without warning the owner: a new address means a new browser storage, so every device must sign in again, and the new domain must be added to Firebase's authorized domains. the backup file keeps `app:'ce-soir-je-chante'` and localStorage keys keep the `karaoke-` prefix on purpose, so existing backups and catalogues still work.)

Personal karaoke helper web app: keep a catalogue of songs I like to sing, filter it, and **draw a song at random** so I don't have to think about what to sing. The UI is in French. It's used mainly on a smartphone.

The owner is a knowledge manager, not a developer. Explain changes in plain French, without jargon, and prefer simple solutions.

## Current state

- **Three files, no build step, no framework, no dependency except Google Fonts** (split in Nov 2026): `site/index.html` (HTML only, ~170 lines), `site/style.css` (all CSS), `site/app.js` (all JS, one top-level `{ … }` block loaded by a classic `<script src>` at the end of `<body>`). Plus `site/manifest.webmanifest` and icons (`icon.svg`, `icon-180/192/512.png`, `icon-maskable-512.png`) so the app installs on a phone home screen (standalone, no service worker). The maskable icon is the mark scaled to 74 % on the full background so it fits Android's round mask; its source is `logo/kararoulette-icone-adaptable.svg` (render at 512 px with headless Chromium).
- **Content-Security-Policy** in a `<meta>` of `index.html` (works on Netlify and `file://`): scripts only from `'self'` and `itunes.apple.com` (JSONP), styles `'self'` + inline styles + Google Fonts, images `'self' data: blob:` + `*.mzstatic.com`, audio `*.apple.com` + `*.mzstatic.com`, fetch `'self'`, ReccoBeats, en/fr Wikipédia. **Any new external service must be added there, and no inline event handler (`onclick=`, `onerror=`…) may be used**: they are blocked. Other headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) are in `netlify.toml`.
- **No server code.** Accounts and the online catalogue use **Firebase** (Authentication + Firestore), called directly from the browser: no Netlify Function, so syncing costs no Netlify credits. The old secret-code catalogue (`netlify/functions/catalogue.mjs`, Netlify Blobs, `CATALOGUE_CODE`) was removed in Nov 2026. Mood suggestions call ReccoBeats and Wikipédia directly from the browser (no key).
- Hosted on **Netlify, deployed from GitHub** (`main` = production). `netlify.toml` publishes only `site/` (so `sauvegardes/` and docs are never public). Its build command is `npm run build`, a no-op `echo` in `package.json`: keep it, Netlify ignored an empty `command = ""` and ran the UI default `npm run build`, which failed. Every production deploy costs 15 Netlify credits (free plan: 300/month); deploy previews, branch deploys, failed deploys and rollbacks are free. `netlify.toml` has an `ignore` command: a push to `main` that changes nothing in `site/`, `netlify/`, `netlify.toml` or `package*.json` is cancelled (docs, tests, logos, backups cost nothing). Work on a branch, group changes, merge to `main` rarely. Deploy previews use the **same Firebase project** as production: signing in on a preview edits the real catalogue. Each preview domain must be added to Firebase → Authentication → Settings → Authorized domains (no wildcard) for sign-in to work there.
- Repo layout: `site/` (published), `firestore.rules` (Firestore access rules, pasted by the owner in the Firebase console), `firebase.json` (emulator config for tests), `tests/` (automated checks, see Testing), `sauvegardes/` (JSON backups exported from the app, real user data: never edit by hand), `README.md` (French, for the owner, with the Netlify setup steps), `CLAUDE.md`. Default branch: `main`.
- Data lives in the browser's **localStorage**, and, once signed in, in the account's **online catalogue** (Firebase) shared by all devices.

## Features

### Layout (UI redesign, Nov 2026)
- Slim magenta header: title + **status line** (dot + short text: grey "Sur cet appareil", green "En ligne · à jour à HH:MM", orange "Hors ligne", yellow pulsing "Infos iTunes : x sur y"); tapping it or the ⚙ button opens **Réglages**.
- Tabs Tirage / Catalogue / Ajouter: **fixed bottom bar on phones** (≤760 px, safe-area aware), classic tabs in the header on desktop. Réglages is a 4th view (`#v-reglages`, back button returns to `lastView`), not a tab.
- **Three moods** (Nov 2026, chosen by the owner after testing what tools can measure), keys kept from the old scheme so data and sync did not change: `festif` = **🕺 Ça danse** (yellow `--festif`), `energie` = **🎸 Ça envoie** (orange `--energie`), `doux` = **💔 Émotion** (pink `--doux`). The old `triste` (« Mélancolique ») is merged into `doux` everywhere: at start-up, in `cleanBackup`, in `cleanServer`, in `CLASSICS`. `MOODL`, `MOODE`, `moodChip`; `.m-<mood>` sets `--m`. Difficulty shown as gold stars ★★☆ everywhere (`dots()`; the owner asked for stars).
- `pic(s)`: cover with the title's initial underneath; one capturing `error` listener on `document` (top of `app.js`) removes any `.pic img` that fails, so a missing cover never shows a broken image (no inline `onerror`, the CSP blocks it).

### Tirage (draw)
- Two modes, switch at the top (`.modes`, above `.draw`, `drawMode` `pick`/`wheel`, kept in `karaoke-mode`). **On phones the karaoke screen (projector or wheel) comes first**, right under the switch, then Ambiance / Difficulté / « Plus de filtres » (`.draw>#screen{order:-1}`, compact idle screen, projector `min(46vw,190px)`): the owner wants « Tirer au sort » visible without scrolling. On desktop: filters left, screen right.
  - **🎯 Je choisis**: the owner wants exactly two things visible on the home screen, **mood and difficulty**. Mood chips with emoji (🎲 Toutes, 🕺 Ça danse, 🎸 Ça envoie, 💔 Émotion; `MOODE`, `moodChip`), a 4-option difficulty selector (`.seg4`, `#f-diffs`, `data-fdiff`: Toutes / ★☆☆ Facile / ★★☆ Moyen / ★★★ Difficile), each group with a small heading (« Ambiance », « Difficulté »: the owner found unlabeled chips unclear), then one **« Plus de filtres »** line (`#f-open`) with a summary (`#f-sum`, "Aucun") and a count badge, then the projector. Difficulty is not in the draw filter sheet (`chipGroups(F, withMood, noDiff)`).
  - **🎡 Surprise**: a roulette wheel (`wheelHTML`, `spinWheel`) with sectors for each mood present in the catalogue (`wheelOrder`), bulbs on the rim, a die as the hub. It spins ~4.6 s, picks a mood, then a song of that mood with the shuffle bag (`pickFrom`), ignoring the other filters. The result says « La roue a choisi 💔 Émotion » and its middle button is « 🎡 Relancer ». `showScreen` does nothing while `wheelBusy`, so a sync during the spin cannot break it. No mood in the catalogue → message + « Classer mes chansons ».
- **Filter sheet** (`openFilters('T'|'C')`, `renderFilters`, shared with the Catalogue): one row per filter (Ambiance and Difficulté for the catalogue only, Époque, Langue, Style) showing its current value; tapping a row unfolds its choices (chips from `chipGroups`, with counts), one row open at a time (`filterOpen`). Then a switch (« ♥ Favoris seulement » for the draw, « ⚠ Infos à vérifier seulement » for the catalogue), « Tout effacer » and « Voir N chansons ». The sheet box carries `data-kind` (`filters`/`song`) so `fillSelects` re-renders it when the catalogue changes. The owner found chips laid out flat for every filter too cluttered: keep filters behind this sheet.
- The karaoke screen (`#screen`) holds the round "Tirer au sort" button when nothing is drawn (`.idle`, button `#spot` with `data-draw`), and the result after a draw, so both are visible without scrolling. Draw **without repeats** ("shuffle bag"): every song of the current selection comes out once before a new round. The bag is kept in localStorage, and the last song of a round never starts the next one.
- **Draw animation** (`draw`, `drawBusy`): about 4.7 s. 22 frames of random titles (never the winner, never twice in a row) with a growing delay (45 ms + up to 380 ms, ease-out), label « Tirage… » then « Ça ralentit… », then the winner alone « Et ce sera… » highlighted (`.drum.winner`: scale + yellow glow, `.screen.win` light sweep, vibration) for 1.3 s, then the result card. `showScreen` and a second `draw` do nothing while `drawBusy`; `aria-busy` on the screen meanwhile. Skipped with reduced motion or fewer than 3 songs.
- Result screen: cover, title, artist, tags, big **Chanter sur YouTube**, then **J'ai chanté** (increments `sung`, sets `lastSung`; becomes "✓ Noté" via `sungNow`), **Une autre** (redraw), **Fiche**, and "N chansons à découvrir avant les répétitions". Light sweep + reveal animation (off with reduced motion), short vibration, scroll into view only if needed.

### Catalogue
- Compact **list** by default (56 px cover, title, artist, one meta line: ambiance, year, difficulty dots, ♥, "Chantée N×", status): about 6 songs on the first phone screen. A button switches to a **grid** of big cards; the choice is kept in `karaoke-view`.
- Each row/card has a ♥ button (`.favb`, `data-lfav`) to toggle the favourite directly.
- Search across title, artist, style, difficulty, language and ambiance.
- Its own filters, **independent from the Tirage filters**: the « Filtres » button (`#c-toggle`, count badge) opens the same filter sheet with Ambiance, Époque, Difficulté, Langue, Style and « Infos à vérifier seulement ». Sort and view buttons sit on the same row.
- Sort: Titre A→Z, Artiste A→Z, **Ajoutées récemment** (`recent`: `added` date, then the time encoded in the id, `idTime`), Les plus chantées (remembered in `karaoke-sort`).
- "N chansons sans ambiance · Classer rapidement" → quick classification mode: one song at a time, 3 big ambiance buttons, "Je ne sais pas", "Écouter sur YouTube".

### Fiche (song sheet, bottom sheet)
- Top: cover, title, artist, year, ✕; tags; times sung; big **Chanter sur YouTube**; **Chantée**, **♥ Favori** and **✏️ Modifier** (`.row3`); **Ambiance** colour chips (marked "proposée" when it came from the classics list).
- No more fold: a short iTunes status (with « Les infos sont bonnes » for `check`) and the link hint sit under the ambiance chips. All other fields (language, link, delete) live in the edit sheet, opened by **✏️ Modifier**. The background page is locked while a sheet is open (`body:has(#sheet:not([hidden]))`).

### Fiche d'édition (all fields in one sheet)
- `openEdit(id|null, {note, back, itunes, title})` / `renderEdit` / `readEdit` / `saveEdit`, sheet `data-kind="edit"`, state in `edit` (`init`, `cur`, `art`, `found`). Fields: title, artist, year, style, ambiance chips, difficulty stars (3 buttons), language (« Deviner »), karaoke link, ♥ favourite switch, and « 🔎 Remplir avec iTunes » (search shown inside the sheet, priority 0; « Choisir » fills title/artist/year/style and the cover). « Supprimer cette chanson » (two-step confirm, existing songs only). Footer « Annuler » / « Enregistrer » (sticky).
- Opens **right after a song is added with +** (search results and ideas; note « Ajoutée ! Vérifiez et complétez la fiche. »), from the song sheet (« ✏️ Modifier », returns to the sheet after save/cancel), and from « Ajouter à la main » (new song, not created until saved). The owner asked for this: no more trip through the Ajouter page; the old `#form`, `startEdit` and `resetForm` were removed.
- `saveEdit` only writes the fields the owner changed (compares `cur` with `init`), so iTunes queue or mood updates that arrive while the sheet is open are not overwritten. Ambiance chosen here sets `moodMine`. Changing the language propagates to the artist's other guessed songs. Tapping outside with unsaved changes keeps the sheet open and asks to save or cancel. When the sheet was opened from an add (`fromAdd`: + in search/ideas, « Ajouter à la main »), saving, cancelling or closing it resets the Ajouter search (`resetAddSearch`: empty field, no results, scroll to top) and keeps a short « Enregistrée / Ajoutée : … » message.
- **Lien choisi**: a pasted YouTube link has priority. Without one, the app opens a YouTube search "title artist karaoke". There's a button to go back to the automatic search.
- iTunes status ("à vérifier" / "non trouvée") with "Les infos sont bonnes", "Chercher sur iTunes", "Modifier", "Supprimer" (two-step confirm, no `confirm()`).

### Ajouter (add)
- **One search field** (`#s-q`): matching `CLASSICS` appear while typing ("Dans les classiques", `localFound`), "Chercher" adds iTunes results ("Sur iTunes", `found`). Each row: cover, extract ▶, **+** adds directly (`addSuggestion`), or "✓ Déjà là". Adding opens the edit sheet. « Ajouter à la main » opens the edit sheet for a new song.
- **Idées de chansons** (6 at a time, "Voir plus d'idées" +6), rows with ▶ / + / ✕ icon buttons, three sources (`suggMode`, `.seg3`):
  - *🎤 Tubes* (default, `hits`): songs that karaoke labels publish on iTunes. `loadHits` asks iTunes (`attribute=artistTerm`, 200 results each) for the catalogues of `KLABELS` (Karaoké Playback Français, Univers Karaoké, Ameritz, Party Tyme Karaoke, The Karaoke Channel, Zoom Karaoke) and `fromKaraokeLabel` turns titles like « My Way (Karaoké - Rendu célèbre par Frank Sinatra) » or « Africa (In the Style of Toto) [Karaoke Version] » into the real title + artist (`KPAT`, `KCUT`, `stripVersions`). Songs offered by several labels rank first. About 840 songs; cached 7 days in `karaoke-hits`; loaded only when the Ajouter tab is open (~18 s the first time, low priority). Language filter only (guessed, French labels → `fr`). Adding one sets `meta:'pending'`, so the queue fetches the original's cover, year and style.
  - Songs already in the catalogue are hidden from all idea lists and marked « ✓ Déjà là » in search results: `inCatalogue` matches the normalised title (versions stripped) and a loosely matching artist (one contains the other, or a shared name when split on « and / et / with / x / vs », e.g. « Prince » vs « Prince & The Revolution »). A same title by a really different artist stays proposed.
  - *Classiques*: built-in list `CLASSICS` (~117 songs: title, artist, year, style, lang, mood), filterable by language and ambiance, excluding songs already in the catalogue. Buttons: add / ✕ hide forever (`karaoke-dismissed`).
  - *Vos artistes*: picks the top 8 artists of the catalogue (count + favourites + times sung) and asks iTunes (`attribute=artistTerm`) for their other songs, without live versions, remixes, karaoke versions or duplicates. Max 4 per artist, with a 30-second preview.
- **Réglages** (⚙), kept minimal on purpose (the owner found it cluttered): Mon compte; **Importer** = one « Importer un fichier » button (JSON backup, CSV or TXT; iTunes completion always on) plus the queue progress; **Sauvegarde** = one « Télécharger la sauvegarde complète » button. The CSV export, « Copier la liste », the paste-text area, « Compléter le catalogue existant » and « Ajouter des exemples » were removed from the UI (the import parsers are unchanged).
- **Importer un fichier** (CSV, TXT or JSON backup):
  - CSV: delimiter auto-detected (`,` `;` tab), columns found by header name (title/titre, artist/artiste, année, style/genre, difficulté, langue, ambiance/mood, lien, favori, fois chantée, dernière fois).
  - Repairs CSV lines mangled by Excel (whole line wrapped in quotes, doubled quotes, stray `;`).
  - Cleans titles: removes version mentions in brackets or after " - " (Live, Remaster, Single Version, Radio Mix, year…), keeps real subtitles ("Sway (Quien Sera)").
  - Videos from karaoke channels ("My Way - Frank Sinatra (Piano Karaoke)" by "KaraoKeysPH…"): recovers the real title and artist.
  - Duplicates (same normalised title + artist) are skipped.
  - Text lines: `Titre - Artiste` or `Titre ; Artiste ; Style ; Difficulté ; Année ; Langue`.
  - Option "Compléter avec iTunes": songs are added immediately with `meta:'pending'`, then a **persistent queue** fills artist, year, style and cover one by one (progress bar, pause/resume, resumes after reload, retries after 1 minute, pauses after 3 failures). "Compléter le catalogue existant" queues songs never processed.
  - Matching: compares the input with the top 5 results (normalised title/artist score). Confident → `ok`; plausible or no artist given → `check` ("À vérifier"); nothing close → `miss`. Never overwrites a field the user provided.
- **Sauvegarde**:
  - *Sauvegarde complète* `.json` (`{app:'ce-soir-je-chante', version:1, exported, songs:[…]}`): all fields. Restoring it merges: an existing song (same title + artist) is updated only with the fields present in the file, new songs are added.

### Ambiance proposée (ReccoBeats + Wikipédia)
- Why: Last.fm's API returns empty tags for most songs (tested, abandoned); audio measures alone cannot tell tender from sad (lyrics), so the owner moved to 3 moods.
- `moodOf(title, artist)`: **ReccoBeats** (free, no key, CORS ok, `https://api.reccobeats.com`) `GET /v1/track/search?searchText=<title>&size=50&page=` → match normalised title + artist (`sameArtist`) → `GET /v1/track/<id>/audio-features` (energy, danceability, valence…). **Wikipédia** (en, then fr; `origin=*`): search « title artist song/chanson », then the page's categories; `BALLAD` = « …ballads », « ballade », « Songs about death/heartache/loneliness… ». Rule: ballad and energy < 0.85 → `doux`; no ReccoBeats data → `''`; energy < 0.55 → `doux`; danceability ≥ 0.6 → `festif`; else `energie`. On the owner's 75 songs this matched their judgement for ~75 % (energetic vs emotional: ~88 %).
- `getJSON` retries on 429/503 (honours `Retry-After`, up to 60 s) and on network errors (Wikipédia's 429 has no CORS header, so the browser reports a network error). A Wikipédia failure for one song falls back to ReccoBeats only. `ambOffUntil` pauses everything 60 s after a hard failure. Cloud test environments get throttled hard by Wikipédia; a phone normally does not.
- Cache per normalised title + artist in `karaoke-moods2` (`''` too); `knownMood` (cache, then CLASSICS). `ambAvailable` = online page (http/https) and not paused.
- Uses: « Tubes » ideas show a mood and can be filtered (`moodScan`, at most 40 analysed per filter); songs added without mood get one **right away** (`autoMood(id, true)`: immediate, retries a cached « not found »), shown live in the open edit sheet (« recherche en cours… », then « proposée, touchez pour changer »; `edit.moodWait`, `edit.moodProposed`; saving without touching it keeps it as `moodAuto`); catalogue row « ✨ Proposer » for songs without mood; **Réglages → Ambiances → « ✨ Reclasser avec la musique »** (`reclassifyAll`) re-sorts every song except those the owner set by hand. A mood chosen by hand (sheet chips, quick classify) sets **`moodMine:true`** and is never changed automatically. Songs not found keep their current mood.

### Comptes et catalogue en ligne (Firebase, Nov 2026)
- Owner's needs: themselves + friends/colleagues now, maybe public later (« faire les choses carrées »); sign-in with **Google** and **e-mail + mot de passe**; free only; later a **soirée** mode (participants with an account bring their catalogue and the draw uses all of them; guests join with a simple link, no account → plan: Firebase anonymous auth). Firebase chosen over Netlify Identity (would cost function credits, uncertain future) and Supabase (free projects pause after a week idle).
- Réglages panel « Mon compte » (`#account`): « Continuer avec Google » (`signInWithPopup`, falls back to `signInWithRedirect`), e-mail + password (« Se connecter », « Créer un compte » min 8 chars + `sendEmailVerification`, « Mot de passe oublié ? » = `sendPasswordResetEmail`), then « Connecté : … », verification reminder, « Synchroniser maintenant », « Se déconnecter ». French error messages in `authMsg`. `auth.languageCode='fr'`.
- **Config**: `FIREBASE` constant in `app.js` (public web config: apiKey, authDomain, projectId, appId — not secrets). Empty → `canSync` false, panel says accounts are not activated. SDK `FB_VER` (13.2.0, modular ESM from `https://www.gstatic.com/firebasejs/<ver>/firebase-{app,auth,firestore}.js`, dynamic `import()`), **loaded only when an account is used on this device** (`karaoke-account` set) or a sign-in button is tapped (`loadFb`). Keep `FB_VER` equal to the `firebase` devDependency (tests serve the SDK from `node_modules`).
- **Data**: one document per account `catalogues/{uid}` = `{songs:{id: song}, updated}` (1 read per app open instead of one per song; limit 1 MiB ≈ 3000 songs, enforced at 3000 by the rules). `firestore.rules`: only the owner can read/write their document, only keys `songs`/`updated`, songs is a map ≤ 3000; everything else denied.
- **Sync**: localStorage stays the source of the UI. `syncBase` (`karaoke-fb-base`) = last known online state. `onSnapshot` (live) → `onRemote`: ignores snapshots with pending writes; first time for this account on this device (`syncBase` null) keeps the online version and uploads local songs whose normalised title + artist is not online; otherwise local changes = `diffOps(syncBase, songs)` are re-applied on top of the online state. `syncNow` sends `diffOps` with one `updateDoc` using `FieldPath('songs', id)` per song (`deleteField()` for deletions), so different songs edited on two devices never overwrite each other; per-song last write wins. 20 s timeout, retry after 30 s when offline. The live listener is not trusted alone (it hung on the owner's first real test): `pullNow` also reads the document once with `getDoc` on sign-in, on « Synchroniser maintenant », and on `visibilitychange`/`online` while no server snapshot has arrived (`liveOk`); `syncNow` pulls first when `syncBase` is null; `creating` prevents two `setDoc` of the empty document. Error messages end with the Firebase code in brackets (`offMsg`, `errCode`) to help diagnose. Test hook `KARA_TEST.noLive` disables the listener. `saveLocal()` schedules it (1.5 s); also on `visibilitychange` and `online`.
- Signing in on a device whose local songs belong to another account (`karaoke-account` ≠ uid) empties it first. **Signing out empties the device** (songs, base, bag; the account keeps everything); if changes could not be sent, a second tap (« Se déconnecter quand même ») is required.
- Header status: « Sur cet appareil » (no account), « Connexion… », « En ligne · à jour à HH:MM », « Hors ligne · envoi plus tard ».
- Test hook: on `localhost`/`127.0.0.1` only, `window.KARA_TEST = {config, emulator:true}` replaces the config and connects to the Firebase emulators (auth 9099, firestore 8080, allowed in the CSP).
- Only songs are synced; the draw bag, sort, dismissed suggestions and iTunes queue progress stay per device.
- To do for a public launch: privacy page, account deletion, Apple badge near previews/covers, App Check.

## Data model

`songs` is an object `{ id: song }` saved as JSON in `localStorage['karaoke-songs']`. Ids look like `s<base36 time><random>`.

| Field | Type | Notes |
|---|---|---|
| `title`, `artist` | string | `artist` may be empty |
| `year` | int or null | Époque is derived from it (avant 1970, then by decade) |
| `style` | string | one of `STYLES` (Pop, Rock, Variété française, Rap, R&B / Soul, Disco / Funk, Électro, Metal, Reggae, Jazz, Comédie musicale / Film, Country, Autre) or free text |
| `diff` | 1, 2 or 3 | Facile / Moyen / Difficile, personal judgement |
| `lang` / `langAuto` | `fr en es it de pt other` or `''` / bool | `langAuto` = guessed |
| `mood` / `moodAuto` / `moodMine` | `festif energie doux` or `''` / bool / bool | `moodAuto` = proposed (CLASSICS, ReccoBeats/Wikipédia); `moodMine` = chosen by hand, never reclassified |
| `link` | string | chosen karaoke URL, must start with `https://` |
| `fav` | bool | |
| `sung` / `lastSung` | int / `YYYY-MM-DD` | |
| `added` | `YYYY-MM-DD` | |
| `art` | string | iTunes cover, 300×300, only `https://*.mzstatic.com/` accepted (`safeImg`) |
| `meta` | `pending check miss ok` | iTunes completion status; `seq` = queue order while pending |
| `itunes` | string | "title — artist" of the iTunes match, shown for `check` |
| `demo` | bool | demo songs |

Other localStorage keys: `karaoke-q-total` (queue progress), `karaoke-bag` (remaining draw ids), `karaoke-sort`, `karaoke-dismissed` (hidden suggestions), `karaoke-account` (uid of the account whose songs are on this device), `karaoke-fb-base` (last known online catalogue; the old `karaoke-sync-code`/`karaoke-sync-base` are deleted at start-up), `karaoke-view` (`rows`/`grid`), `karaoke-mode` (`pick`/`wheel`), `karaoke-hits` (`{at, items:[{title,artist,lang}]}`, 7-day cache), `karaoke-moods2` (`{normTitle|normArtist: mood or ""}`, ReccoBeats + Wikipédia results).

## Key code (site/app.js)

- `saveLocal()` catches a full or blocked localStorage: `saveErr` becomes true, the header status shows « Mémoire pleine · faites une sauvegarde » (orange, priority over the sync status in `showSync`) and `#bk-msg` explains; it clears itself at the next successful save.

- `put(id, song)` / `remove(id)`: the normal write path. `put` runs `withLang` + `withMood` (fills guesses when the field is undefined), saves, re-renders. Any write must end with `saveLocal()` so the online catalogue gets it (`saveLocal(true)` = save without syncing, used only after applying server data).
- Accounts/sync: `loadFb`, `onUser`, `onRemote`, `syncNow`, `scheduleSync`, `diffOps`, `applyOps`, `cleanServer`, `authMsg`, `accRun`, `showSync` (also sets the header status; use it instead of a hard-coded idle status). `setStatus(text, state)` with state `local ok warn busy`.
- Display helpers: `pic`, `initial`, `moodTag`, `dots`, `tags`, `metaLine`, `IC` (inline SVG icons), `resultRow`/`renderResults`/`itemFor` (search and idea rows), `playPreview`, `poolText`, `setView` (also `reglages`).
- `render()`: refreshes filters, counters, catalogue cards, result screen, suggestions (when the Ajouter tab is open).
- `filtered(useQ)`: `useQ=false` → Tirage filters `fT`, `useQ=true` → Catalogue filters `fC` + search + sort.
- `draw()`: shuffle bag.
- `itunes(term, limit, attr, prio)`: **JSONP** call to `https://itunes.apple.com/search` (`country=fr`, `entity=song`) through **one queue (`itQ`, `itPump`), one call every 3.1 s**, because Apple allows about 20 calls per minute. Every iTunes call must go through it. Priority: 0 = a search the user typed, 1 = normal (queue lookups, artist ideas), 2 = karaoke hits loading.
- `fromItunes`, `mapGenre` (iTunes genre → `STYLES`), `bigArt`.
- Queue: `pendingList`, `lookup`, `runQueue`, `showQueue`, `enqueue`, `score`, `norm` (lowercase, no accents, no brackets/feat).
- Import: `parseImport`, `repairLine`, `splitCSV`, `stripVersions`, `fromKaraokeChannel`, `importText`, `restoreJSON`, `cleanBackup`.
- Language: `guessTitleLang` (stop words + accents/apostrophes per language, ambiguous → `''`), `artistLang` (reuse the artist's other songs). Changing a language in the sheet propagates it to the artist's other *guessed* songs.
- Ambiance: `MOODL`, `CLASSICS`, `CLASSIC_MOOD`, `withMood`, `openClassify`.
- Suggestions: `renderSugg`, `findArtistIdeas`, `addSuggestion`, `loadHits`, `fromKaraokeLabel`.
- Moods: `moodOf`, `rbFeatures`, `wpBallad`, `getJSON`, `askMoods`, `moodScan`, `autoMood`/`flushAutoMood`, `proposeAllMoods`, `reclassifyAll`, `knownMood`, `mkey`, `clsNote`.

## Constraints and decisions (keep them)

- **No lyrics in the app.** Lyrics are copyrighted: Musixmatch's free API only gives 30%, Genius's API gives none, and scraping is not acceptable. Karaoke videos on YouTube already show lyrics. A future "Paroles" button may only *link* to a lyrics site.
- **Metadata: iTunes Search API** (no key, JSONP works from a static page or a local file). About 20 calls/minute. If the site becomes public, Apple's terms ask for a store badge near previews and covers. Deezer and MusicBrainz were considered; Spotify's developer API is too restricted since 2026; Last.fm needs a key and is non-commercial only.
- **Mood**: there is no real mood API (Spotify audio features closed to new apps since late 2024; Last.fm API tags are mostly empty). Moods are proposed from ReccoBeats audio measures + Wikipédia « ballad » categories, from `CLASSICS`, and set by hand (`moodMine`, never overwritten). Never present a proposed mood as certain: keep `moodAuto` and the « proposée » label.
- **Security**: everything coming from storage, files or iTunes is text. Always escape with `esc()` or use `textContent`. Only `https://` links, and only mzstatic covers.
- Phone first: 44 px touch targets, 16 px inputs, no `alert`/`confirm`/`prompt`, `prefers-reduced-motion` respected, light and dark themes via `light-dark()`.
- Design: magenta "curtain" band `#d4145a`, spotlight yellow `#ffd23f`, plum karaoke screen `#23081d`; fonts Bungee (titles) + Inter.
- Logo: a microphone whose head is a golden die showing five (karaoke + random), tilted, on the magenta gradient with a yellow spotlight glow and two sparkles. Source `site/icon.svg`; the header uses the same mark without background (inline `svg.logo`, gradient ids `lg-*`). PNG icons are rendered from `icon.svg` with headless Chromium. `logo/` (not published) holds downloadable exports for the owner: square and rounded 1024 px icons, the mark alone on transparent, horizontal logo (mark + Bungee wordmark + tagline) on magenta and on transparent.

## Leftovers to clean

- The earlier Claude-artifact prototype ("Compléter avec Claude", synced database) is separate and no longer maintained.
- Restoring a JSON backup adds `moodAuto:false` to songs whose `mood` is `''` (harmless, the backup round trip is otherwise identical).

## Testing

**`npm test`** (`tests/verifier.cjs`; needs `npm install` (the `firebase` SDK), global Playwright/Chromium, Java and `npm i -g firebase-tools`; the Firestore emulator jar is downloaded once) runs 12 checks in ~25 s and prints ✓/✗ in French: it starts the Firebase emulators (`firebase emulators:start --project demo-kararoulette`, real `firestore.rules`, wiped before each « Compte » check) and a local server serving `site/`, routes `www.gstatic.com/firebasejs/**` to `node_modules/firebase`, opens phone-sized contexts (390 px, reduced motion), mocks iTunes (JSONP), ReccoBeats, Wikipédia, Google Fonts and makes mzstatic covers 404. Covered: `file://` opening, draw without repeats + button visible without scrolling, « J'ai chanté », filters independence, favourite from the list, « Mémoire pleine » warning, CSV import + iTunes queue (`ok`/`miss`) + no duplicates + cover fallback, backup round trip (same content, field order ignored), accounts (password too short, creation + upload, verification reminder, wrong password, second device receives the catalogue, live favourite propagation without tapping anything, delete propagation, sign-out empties the device, stays signed in after reload, e-mail already used, password reset message, sync without the live listener (`noLive`), another account cannot read/write someone's catalogue nor any other path). Google sign-in is not covered (popup): check it on the deploy preview. Any `pageerror` or CSP violation fails the check. **Run it before every merge to `main`**, and add a check when adding a feature. Real network (iTunes, covers, previews) cannot be reached from the cloud test environment: check those on the deploy preview.

Older manual checks (Python Playwright scripts, not kept):

The UI redesign was checked with a third script (one phone context): projector visible without scrolling, mood chip count, draw without repeats over a whole mood, result fully visible, "J'ai chanté" feedback, filter badge/reset, filters independence, list density, grid toggle kept after reload, sheet fold behaviour, link validation, Escape, add from classics while typing, add from iTunes (cover + year), manual add, "Tout modifier" round trip, two-step delete, ideas paging and hiding, classify chips, dark-theme sheet title colour, cover fallback with covers blocked.

Check after each change: no `pageerror`, import of a real YouTube Music CSV, queue, draw without repeats, filters independence, backup round trip (JSON identical after restore).

The old secret-code catalogue (removed) was tested with the local Netlify Blobs server. The mood classification was tested in Chromium with the real ReccoBeats and Wikipédia categories replayed from a saved copy (the cloud test IP is throttled by Wikipédia).

## Ideas not done yet

- "Paroles" button (link only).
- Choose and remember the exact karaoke video automatically.
- Split `app.js` further by theme (draw, catalogue, add, sync, moods) if it keeps growing.
- Accounts, step 2: soirée mode (see Comptes). Step 3: privacy page, account deletion, public-launch checklist.
