<#
.SYNOPSIS
  Prüft die Authenticode-Signatur und die Prüfsumme der Gusearch-Installer.
  Ohne Datei: den HTML-Installer und den NSIS-Installer aus latest.yml.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/verify-signature.ps1
  powershell -ExecutionPolicy Bypass -File scripts/verify-signature.ps1 "release\Gusearch Setup 0.1.0.exe"
#>
param(
  [string]$File = ""
)

$ErrorActionPreference = "Stop"

if (-not $File) {
  $manifest = "release\latest.yml"
  if (-not (Test-Path -LiteralPath $manifest)) { throw "Kein Installer in release\ gefunden. Erst 'npm run installer' ausführen." }
  $core = (Select-String -LiteralPath $manifest -Pattern "^\s*path:\s*(\S+)" | Select-Object -First 1).Matches[0].Groups[1].Value.Trim()
  $failed = $false
  foreach ($name in @("Gusearch-Setup.exe", $core)) {
    & $PSCommandPath (Join-Path "release" $name)
    if ($LASTEXITCODE -ne 0) { $failed = $true }
  }
  exit [int]$failed
}
if (-not (Test-Path -LiteralPath $File)) { throw "Datei nicht gefunden: $File" }
$File = (Resolve-Path -LiteralPath $File).Path
Write-Host "Datei: $File"

$sig = Get-AuthenticodeSignature -LiteralPath $File
Write-Host "Signaturstatus: $($sig.Status)"
if ($sig.SignerCertificate) {
  Write-Host "Signiert von:  $($sig.SignerCertificate.Subject)"
  Write-Host "Gültig bis:    $($sig.SignerCertificate.NotAfter)"
} else {
  Write-Host "Signiert von:  (kein Zertifikat)"
}
if ($sig.TimeStamperCertificate) { Write-Host "Zeitstempel:   $($sig.TimeStamperCertificate.Subject)" }

$ok = $sig.Status -eq "Valid"

# latest.yml daneben: electron-builder schreibt dort die SHA512-Prüfsumme (Base64) hinein.
$yml = Join-Path (Split-Path -Parent $File) "latest.yml"
if (Test-Path -LiteralPath $yml) {
  $path = (Select-String -LiteralPath $yml -Pattern "^\s*path:\s*(\S+)" | Select-Object -First 1).Matches[0].Groups[1].Value.Trim()
  $line = Select-String -LiteralPath $yml -Pattern "^\s*sha512:\s*(\S+)" | Select-Object -First 1
  if ($path -and (Split-Path -Leaf $path) -ne (Split-Path -Leaf $File)) {
    # GitHub-Assets werden ohne Leerzeichen hochgeladen; lokal heißt die Datei weiter "Gusearch Setup ....exe".
    Write-Host "Prüfsumme:     latest.yml nennt '$path' – für diese Datei übersprungen" -ForegroundColor Yellow
  } elseif ($line) {
    $expected = $line.Matches[0].Groups[1].Value.Trim()
    $sha = [System.Security.Cryptography.SHA512]::Create()
    try {
      $actual = [Convert]::ToBase64String($sha.ComputeHash([IO.File]::ReadAllBytes($File)))
    } finally { $sha.Dispose() }
    if ($actual -eq $expected) { Write-Host "Prüfsumme:     stimmt mit latest.yml überein" }
    else { Write-Host "Prüfsumme:     weicht von latest.yml ab" -ForegroundColor Red; $ok = $false }
  }
} else {
  Write-Host "Prüfsumme:     keine latest.yml gefunden (kein Release-Build?)"
}

if ($ok) { Write-Host "Ergebnis:      in Ordnung" -ForegroundColor Green; exit 0 }
Write-Host "Ergebnis:      NICHT in Ordnung" -ForegroundColor Red
exit 1
