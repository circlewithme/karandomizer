# Kararoulette en local (Windows) : un tout petit serveur web qui sert le dossier site\ sur http://localhost.
# Lance par "Lancer Kararoulette (Windows).bat". Rien n'est installe. Fermer la fenetre arrete l'appli.
# (Fichier en ASCII seulement : Windows PowerShell 5.1 lit mal les accents sans BOM.)
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\site'))
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.ico' = 'image/x-icon'
  '.json' = 'application/json'; '.webmanifest' = 'application/manifest+json'; '.txt' = 'text/plain; charset=utf-8'
}
$l = $null
foreach ($port in 8765..8775) {
  try { $l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$port/"); $l.Start(); break } catch { $l = $null }
}
if (-not $l) { Write-Host 'Impossible de demarrer le serveur local (ports 8765 a 8775 occupes).'; Read-Host 'Appuyez sur Entree pour fermer'; exit 1 }
$url = "http://localhost:$port/"
Write-Host ''
Write-Host "  Kararoulette tourne sur $url"
Write-Host '  Laissez cette fenetre ouverte pendant que vous utilisez l appli.'
Write-Host '  Pour arreter : fermez cette fenetre.'
Write-Host ''
Start-Process $url
while ($l.IsListening) {
  $c = $null
  try {
    $c = $l.GetContext()
    $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath)
    if ($p.EndsWith('/')) { $p += 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $root ($p.TrimStart('/') -replace '/', '\')))
    if ($f.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and [IO.File]::Exists($f)) {
      $b = [IO.File]::ReadAllBytes($f)
      $t = $types[[IO.Path]::GetExtension($f).ToLower()]
      if (-not $t) { $t = 'application/octet-stream' }
      $c.Response.ContentType = $t
      $c.Response.Headers.Add('Cache-Control', 'no-store')
      $c.Response.ContentLength64 = $b.Length
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    } else { $c.Response.StatusCode = 404 }
    $c.Response.Close()
  } catch { if ($c) { try { $c.Response.Abort() } catch {} } }
}
