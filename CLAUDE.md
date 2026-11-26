# Ce soir, je chante

Personal karaoke helper web app: keep a catalogue of songs I like to sing, filter it, and **draw a song at random** so I don't have to think about what to sing. The UI is in French. It's used mainly on a smartphone.

The owner is a knowledge manager, not a developer. Explain changes in plain French, without jargon, and prefer simple solutions.

## Current state

- **One self-contained file: `site/index.html`** (~1000 lines: HTML + CSS + JS, no build step, no framework, no dependency except Google Fonts).
- **One Netlify Function: `netlify/functions/catalogue.mjs`** (the online catalogue, see below). Its only dependency is `@netlify/blobs` (`package.json`).
- Hosted on **Netlify, deployed from GitHub** (`main` = production). `netlify.toml` publishes only `site/` (so `sauvegardes/` and docs are never public). Its build command is `npm run build`, a no-op `echo` in `package.json`: keep it, Netlify ignored an empty `command = ""` and ran the UI default `npm run build`, which failed. Every push to `main` is a production deploy and costs 15 Netlify credits (free plan: 300/month): group changes, don't push `main` for every small fix.
- Repo layout: `site/` (published), `netlify/functions/`, `sauvegardes/` (JSON backups exported from the app, real user data: never edit by hand), `README.md` (French, for the owner, with the Netlify setup steps), `CLAUDE.md`. Default branch: `main`.
- Data lives in the browser's **localStorage**, and, once a device is connected, in the **online catalogue** shared by all devices.

## Features

### Tirage (draw)
- Filters: Ambiance, Style, Difficulté, Époque (decade), Langue, Favoris seulement.
- Big round "Tirer au sort" button. Draw **without repeats** ("shuffle bag"): every song of the current selection comes out once before a new round. The bag is kept in localStorage, and the last song of a round never starts the next one.
- Result screen: cover, title, artist, tags, "N chansons à découvrir avant les répétitions", buttons **Chanter sur YouTube**, **J'ai chanté** (increments `sung`, sets `lastSung`), **Relancer**, **Fiche**.

### Catalogue
- Cards in a grid (2 columns on phones, up to 5 on desktop): cover (or a gradient with the title's initial), favourite heart, title, artist, "Chantée N fois", tags (ambiance, style, difficulté, époque, langue, status).
- Search across title, artist, style, difficulty, language and ambiance.
- Its own filters, **independent from the Tirage filters**: Ambiance, Style, Difficulté, Époque, Langue, "À vérifier seulement". They sit in a collapsible "Filtres" panel (closed on phones, open on desktop) with an "N actifs" badge.
- Sort: Titre A→Z, Artiste A→Z, Les plus chantées (remembered).
- "N chansons sans ambiance · Classer rapidement" → quick classification mode: one song at a time, 4 big ambiance buttons, "Je ne sais pas", "Écouter sur YouTube".

### Fiche (song sheet, bottom sheet)
- Cover, title, artist, year, tags, quick **Langue** select (marked "devinée" when guessed), quick **Ambiance** buttons (marked "proposée" when it came from the classics list).
- Times sung and last date, "Chanter sur YouTube", favourite toggle.
- **Lien choisi**: a pasted YouTube link has priority. Without one, the app opens a YouTube search "title artist karaoke". There's a button to go back to the automatic search.
- iTunes status ("à vérifier" / "non trouvée") with "Les infos sont bonnes", "Chercher sur iTunes", "Modifier", "Supprimer" (two-step confirm, no `confirm()`).

### Ajouter (add)
- **Suggestions**:
  - *Classiques du karaoké*: built-in list `CLASSICS` (~117 songs: title, artist, year, style, lang, mood), filterable by language and ambiance, excluding songs already in the catalogue. Buttons: add / ✕ hide forever (`karaoke-dismissed`).
  - *De vos artistes*: picks the top 8 artists of the catalogue (count + favourites + times sung) and asks iTunes (`attribute=artistTerm`) for their other songs, without live versions, remixes, karaoke versions or duplicates. Max 4 per artist, with a 30-second preview.
- **Rechercher sur iTunes**: results with cover, year, genre, preview; "Choisir" fills the form.
- **Form**: title, artist, year, style, ambiance, language (or guess), difficulty (Facile / Moyen / Difficile, personal), karaoke link.
- **Importer une liste**: paste text or pick a file (CSV, TXT or JSON backup).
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
  - *Export tableau* `.csv` for Excel (`;`, UTF-8 BOM, French headers). It can be re-imported, but cover and status are not read back.
  - *Copier la liste*: short text version.
- "Ajouter des exemples": 8 demo songs.

### Catalogue en ligne (sync)
- Panel "Catalogue en ligne" in Ajouter: secret code → "Connecter cet appareil"; then "Synchroniser maintenant" / "Déconnecter cet appareil". Header status shows "Catalogue en ligne · synchronisé à HH:MM".
- Server: `POST /api/catalogue`, header `x-code` (compared in constant time with env var `CATALOGUE_CODE`, min 8 chars, else 503), body `{ops:[{id,song}|{id,song:null}]}`; `ops:[]` = read. Applies ops to the blob `songs` in store `catalogue` (strong consistency, conditional write with `onlyIfMatch`/`onlyIfNew`, 5 retries), returns the full `{songs}`. Validates ids (`^[A-Za-z][A-Za-z0-9_-]{0,39}$`), song size (20 KB), body (3 MB), count (10 000).
- Client: `saveLocal()` schedules a sync (1.5 s debounce) — every write path goes through it, including direct `songs[id]=` writes followed by `saveLocal()`. `syncNow()` diffs the current catalogue against `syncBase` (last server state, `karaoke-sync-base`), sends only the changes, then rebuilds `songs` = server state + changes made during the request. Per-song last write wins.
- First connection of a device (`syncBase` null): reads the server, keeps the server version for songs with the same normalised title + artist, uploads local-only songs.
- Syncs on start, on `visibilitychange` (pull when reopened, flush with `keepalive` when hidden), on `online`. Offline: changes stay local and are sent later. 401 → code forgotten (base kept), 503 → "code not set in Netlify", 404 → site not deployed from GitHub. Disabled on `file://`.
- `CATALOGUE_CODE` is a Netlify secret: Netlify secret scanning fails the deploy if its value appears in any repo file. Never write an example code in docs.
- Only songs are synced; the draw bag, sort, dismissed suggestions and iTunes queue progress stay per device.

## Data model

`songs` is an object `{ id: song }` saved as JSON in `localStorage['karaoke-songs']`. Ids look like `s<base36 time><random>`.

| Field | Type | Notes |
|---|---|---|
| `title`, `artist` | string | `artist` may be empty |
| `year` | int or null | Époque is derived from it (avant 1970, then by decade) |
| `style` | string | one of `STYLES` (Pop, Rock, Variété française, Rap, R&B / Soul, Disco / Funk, Électro, Metal, Reggae, Jazz, Comédie musicale / Film, Country, Autre) or free text |
| `diff` | 1, 2 or 3 | Facile / Moyen / Difficile, personal judgement |
| `lang` / `langAuto` | `fr en es it de pt other` or `''` / bool | `langAuto` = guessed |
| `mood` / `moodAuto` | `festif energie doux triste` or `''` / bool | `moodAuto` = taken from `CLASSICS` |
| `link` | string | chosen karaoke URL, must start with `https://` |
| `fav` | bool | |
| `sung` / `lastSung` | int / `YYYY-MM-DD` | |
| `added` | `YYYY-MM-DD` | |
| `art` | string | iTunes cover, 300×300, only `https://*.mzstatic.com/` accepted (`safeImg`) |
| `meta` | `pending check miss ok` | iTunes completion status; `seq` = queue order while pending |
| `itunes` | string | "title — artist" of the iTunes match, shown for `check` |
| `demo` | bool | demo songs |

Other localStorage keys: `karaoke-q-total` (queue progress), `karaoke-bag` (remaining draw ids), `karaoke-sort`, `karaoke-dismissed` (hidden suggestions), `karaoke-sync-code` (secret code of this device), `karaoke-sync-base` (last known server catalogue).

## Key code (site/index.html, one `<script>` block)

- `put(id, song)` / `remove(id)`: the normal write path. `put` runs `withLang` + `withMood` (fills guesses when the field is undefined), saves, re-renders. Any write must end with `saveLocal()` so the online catalogue gets it (`saveLocal(true)` = save without syncing, used only after applying server data).
- Sync: `scheduleSync`, `syncNow`, `diffOps`, `applyOps`, `cleanServer`, `showSync` (also sets the header status; use it instead of a hard-coded idle status).
- `render()`: refreshes filters, counters, catalogue cards, result screen, suggestions (when the Ajouter tab is open).
- `filtered(useQ)`: `useQ=false` → Tirage filters `fT`, `useQ=true` → Catalogue filters `fC` + search + sort.
- `draw()`: shuffle bag.
- `itunes(term, limit, attr)`: **JSONP** call to `https://itunes.apple.com/search` (`country=fr`, `entity=song`) through a **global throttle (one call every 3.1 s)**, because Apple allows about 20 calls per minute. Every iTunes call must go through it.
- `fromItunes`, `mapGenre` (iTunes genre → `STYLES`), `bigArt`.
- Queue: `pendingList`, `lookup`, `runQueue`, `showQueue`, `enqueue`, `score`, `norm` (lowercase, no accents, no brackets/feat).
- Import: `parseImport`, `repairLine`, `splitCSV`, `stripVersions`, `fromKaraokeChannel`, `importText`, `restoreJSON`, `cleanBackup`.
- Language: `guessTitleLang` (stop words + accents/apostrophes per language, ambiguous → `''`), `artistLang` (reuse the artist's other songs). Changing a language in the sheet propagates it to the artist's other *guessed* songs.
- Ambiance: `MOODL`, `CLASSICS`, `CLASSIC_MOOD`, `withMood`, `openClassify`.
- Suggestions: `renderSugg`, `findArtistIdeas`, `addSuggestion`.

## Constraints and decisions (keep them)

- **No lyrics in the app.** Lyrics are copyrighted: Musixmatch's free API only gives 30%, Genius's API gives none, and scraping is not acceptable. Karaoke videos on YouTube already show lyrics. A future "Paroles" button may only *link* to a lyrics site.
- **Metadata: iTunes Search API** (no key, JSONP works from a static page or a local file). About 20 calls/minute. If the site becomes public, Apple's terms ask for a store badge near previews and covers. Deezer and MusicBrainz were considered; Spotify's developer API is too restricted since 2026; Last.fm needs a key and is non-commercial only.
- **No mood API**: ambiance is manual, plus suggestions from `CLASSICS`.
- **Security**: everything coming from storage, files or iTunes is text. Always escape with `esc()` or use `textContent`. Only `https://` links, and only mzstatic covers.
- Phone first: 44 px touch targets, 16 px inputs, no `alert`/`confirm`/`prompt`, `prefers-reduced-motion` respected, light and dark themes via `light-dark()`.
- Design: magenta "curtain" band `#d4145a`, spotlight yellow `#ffd23f`, plum karaoke screen `#23081d`; fonts Bungee (titles) + Inter.

## Leftovers to clean

- The earlier Claude-artifact prototype ("Compléter avec Claude", synced database) is separate and no longer maintained.
- Restoring a JSON backup adds `moodAuto:false` to songs whose `mood` is `''` (harmless, the backup round trip is otherwise identical).

## Testing

No test suite yet. Changes were checked with Playwright (Python, headless Chromium, 390 px phone viewport), iTunes mocked by intercepting `https://itunes.apple.com/**` and answering `callback({...})`:

```python
await page.route('https://itunes.apple.com/**', handler)  # read 'callback' and 'term' from the query string
await page.goto('file:///…/index.html')
```

Check after each change: no `pageerror`, import of a real YouTube Music CSV, queue, draw without repeats, filters independence, backup round trip (JSON identical after restore).

The online catalogue was tested with a small Node server that serves `site/` and calls the real function, backed by the local Netlify Blobs server (`BlobsServer` from `@netlify/blobs/server`, context passed in `NETLIFY_BLOBS_CONTEXT` as base64 JSON `{edgeURL, uncachedEdgeURL, siteID, token}`), plus two Playwright browser contexts acting as two devices: wrong code, first connection, merge on a second device, edit/delete propagation, offline then `online`, reload, disconnect, server without `CATALOGUE_CODE`, `file://`. Note: the local Blobs server does not make conditional writes atomic, so concurrent-write tests only pass on real Netlify.

## Ideas not done yet

- "Paroles" button (link only).
- Choose and remember the exact karaoke video automatically.
- Proper repo structure (split CSS/JS), automated tests.
- Install as an app on the phone (web manifest + icon).
