# Ce soir, je chante

Personal karaoke helper web app: keep a catalogue of songs I like to sing, filter it, and **draw a song at random** so I don't have to think about what to sing. The UI is in French. It's used mainly on a smartphone.

The owner is a knowledge manager, not a developer. Explain changes in plain French, without jargon, and prefer simple solutions.

## Current state

- **One self-contained file: `index.html`** (~960 lines: HTML + CSS + JS, no build step, no framework, no dependency except Google Fonts).
- Hosted as a static site on **Netlify Drop** (drag and drop the file). No backend. `netlify.toml` is ready for a future GitHub → Netlify deploy (publish the root, no build).
- Repo layout: `index.html` (the app), `sauvegardes/` (JSON backups exported from the app, real user data: never edit by hand), `README.md` (French, for the owner), `CLAUDE.md`. Default branch: `main`.
- Data lives in the browser's **localStorage**: one browser = one catalogue. Changing the site address (each new Netlify Drop deploy) means the catalogue must be moved with the backup/restore feature.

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

Other localStorage keys: `karaoke-q-total` (queue progress), `karaoke-bag` (remaining draw ids), `karaoke-sort`, `karaoke-dismissed` (hidden suggestions).

## Key code (index.html, one `<script>` block)

- `put(id, song)` / `remove(id)`: the **only** write path. `put` runs `withLang` + `withMood` (fills guesses when the field is undefined), saves, re-renders.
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

- `col` and the `if(col){…}` branches in `put`/`remove` come from an earlier prototype hosted as a Claude artifact (cloud database). They are dead code here (`col` is always `null`).
- The earlier Claude-artifact prototype ("Compléter avec Claude", synced database) is separate and no longer maintained.

## Testing

No test suite yet. Changes were checked with Playwright (Python, headless Chromium, 390 px phone viewport), iTunes mocked by intercepting `https://itunes.apple.com/**` and answering `callback({...})`:

```python
await page.route('https://itunes.apple.com/**', handler)  # read 'callback' and 'term' from the query string
await page.goto('file:///…/index.html')
```

Check after each change: no `pageerror`, import of a real YouTube Music CSV, queue, draw without repeats, filters independence, backup round trip (JSON identical after restore).

## Ideas not done yet

- Real sync between devices (e.g. Supabase) instead of localStorage + backups.
- "Paroles" button (link only).
- Choose and remember the exact karaoke video automatically.
- Proper repo structure (split CSS/JS), automated tests, deploy from GitHub to Netlify (stable address, so no more catalogue moves).
