# Kararoulette - telecharge les musiques de la liste preparee par l'appli.
#
# L'appli (Reglages > Karaoke maison > Mon catalogue / Mes playlists) ecrit un fichier
# a-telecharger.json. Ce script le lit, cherche chaque chanson (YouTube via yt-dlp) et
# range le MP3 dans le dossier Musique, nomme "Artiste - Titre.mp3" pour que l'appli
# le retrouve toute seule (Reglages > Karaoke maison > Choisir mon dossier de musique).
#
# Utilisation : double-cliquer sur "Telecharger mes musiques.bat"
#   ou : powershell -ExecutionPolicy Bypass -File .\telecharger-liste.ps1
#   autre liste : ... -Liste "C:\...\a-telecharger.json"
#   autre dossier : ... -Dossier "D:\Musique"
#
# Ce script ne fait que recuperer des fichiers ; il n'est pas publie avec le site.

param(
    [string]$Liste = "",
    [string]$Dossier = ""
)

$ErrorActionPreference = "Continue"
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }

function Dit([string]$txt, [string]$couleur) {
    if ($couleur) { Write-Host $txt -ForegroundColor $couleur } else { Write-Host $txt }
}

# ---------- 1. Trouver la liste ----------
if (-not $Liste) {
    $essais = @(
        (Join-Path $root "a-telecharger.json"),
        (Join-Path (Join-Path $env:USERPROFILE "Downloads") "a-telecharger.json"),
        (Join-Path (Join-Path $env:USERPROFILE "Telechargements") "a-telecharger.json")
    )
    foreach ($c in $essais) {
        if (Test-Path -LiteralPath $c) { $Liste = $c; break }
    }
}
if (-not $Liste -or -not (Test-Path -LiteralPath $Liste)) {
    Dit ""
    Dit "Je ne trouve pas a-telecharger.json." "Yellow"
    Dit "Dans Kararoulette : Reglages (l'engrenage) > Karaoke maison > 'Mon catalogue' ou 'Mes playlists'."
    Dit "Le fichier arrive dans Telechargements : laissez-le la, ou copiez-le ici."
    exit 1
}

try {
    $data = Get-Content -LiteralPath $Liste -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
    Dit "Ce fichier n'est pas lisible : $Liste" "Yellow"
    Dit "Ce n'est pas la liste de Kararoulette ? Recommencez depuis l'appli."
    exit 1
}

$chansons = @($data.songs)
if ($chansons.Count -eq 0) {
    Dit "La liste est vide : toutes les chansons ont deja leur musique." "Yellow"
    exit 0
}

# ---------- 2. Dossier de sortie et outils ----------
$outDir = if ($Dossier) { $Dossier } else { Join-Path $root "Musique" }
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$archive = Join-Path $outDir "archive.txt"

$ffmpeg = Join-Path $root "tools\ffmpeg\bin"
if (-not (Test-Path -LiteralPath $ffmpeg)) { $ffmpeg = "" }

& python -c "import yt_dlp" 2>$null
if ($LASTEXITCODE -ne 0) {
    Dit ""
    Dit "Il manque yt-dlp, le programme qui recupere les videos." "Yellow"
    Dit "Dans un terminal :   python -m pip install --upgrade yt-dlp"
    Dit "Il faut aussi ffmpeg (pour convertir en MP3) : soit dans tools\ffmpeg\bin a cote"
    Dit "de ce script, soit installe sur l'ordinateur."
    exit 1
}

# Nom de fichier propre : pas de caractere interdit, pas de "%" (gabarit de yt-dlp).
function Nettoie([string]$s) {
    $s = $s -replace '[\\/:*?"<>|%]', ' '
    $s = $s -replace '\s+', ' '
    $s = $s.Trim().TrimEnd('.')
    if ($s.Length -gt 110) { $s = $s.Substring(0, 110).Trim() }
    if (-not $s) { $s = "Sans titre" }
    return $s
}

Dit ""
Dit ("Liste : " + $Liste)
Dit ("Musiques dans : " + $outDir)
Dit ("" + $chansons.Count + " chanson(s) a recuperer.")
Dit ""

# ---------- 3. Telecharger, une chanson apres l'autre ----------
$total = $chansons.Count
$i = 0
$ok = 0
$deja = 0
$ko = 0
$rates = @()

foreach ($c in $chansons) {
    $i++
    $titre = Nettoie ([string]$c.title)
    $artiste = Nettoie ([string]$c.artist)
    if ($artiste -and $artiste -ne "Sans titre") { $nom = Nettoie ($artiste + " - " + $titre) } else { $nom = $titre }
    $cible = Join-Path $outDir ($nom + ".mp3")

    if (Test-Path -LiteralPath $cible) {
        Dit ("[{0}/{1}] deja la : {2}" -f $i, $total, $nom) "DarkGray"
        $deja++
        continue
    }

    if ($c.url) { $source = [string]$c.url }
    elseif ($artiste -and $artiste -ne "Sans titre") { $source = "ytsearch3:" + $artiste + " " + $titre }
    else { $source = "ytsearch3:" + $titre }

    Dit ("[{0}/{1}] {2}" -f $i, $total, $nom) "Cyan"

    $ydl = @(
        "-m", "yt_dlp",
        "-x", "--audio-format", "mp3", "--audio-quality", "0",
        "--download-archive", $archive,
        "--embed-metadata",
        "--no-progress",
        "--ignore-errors",
        "--no-playlist",
        "--max-downloads", "1",
        "--match-filter", "duration < 900",
        "-o", (Join-Path $outDir ($nom + ".%(ext)s"))
    )
    if ($ffmpeg) { $ydl += @("--ffmpeg-location", $ffmpeg) }
    $ydl += $source
    & python @ydl

    if (Test-Path -LiteralPath $cible) {
        $ok++
    } else {
        $ko++
        $rates += $nom
        Dit ("      rien trouve pour : " + $nom) "Yellow"
    }
}

# ---------- 4. Bilan ----------
Dit ""
Dit ("Termine. " + $ok + " nouvelle(s), " + $deja + " deja la, " + $ko + " introuvable(s).")
if ($ko -gt 0) {
    Dit "Les chansons introuvables peuvent se retrouver a la main : telechargez le MP3"
    Dit "vous-meme dans " + $outDir + ", nomme 'Artiste - Titre.mp3'."
}
Dit ""
Dit "Retournez dans Kararoulette : Reglages > Karaoke maison > 'Choisir mon dossier de musique'."
Dit "L'appli range les fichiers, retire la voix et cale les paroles toute seule."
