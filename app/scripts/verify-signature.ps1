<#
.SYNOPSIS
  Prüft Signatur und Prüfsumme des Installers und der Programme, die er entpackt.

.DESCRIPTION
  Ein signierter Installer allein genügt nicht: Windows bewertet nach der Installation jedes
  Programm einzeln. Fehlt Gusearch.exe (Starter) oder GusearchApp.exe (Anwendung) die Signatur,
  blockiert Smart App Control den Start, obwohl das Setup signiert war.

  Ohne Parameter werden geprüft:
  - Gusearch-Setup.exe und der Installer aus latest.yml (dieselbe Datei, nur zwei Namen),
  - Gusearch.exe im entpackten Ordner (der Starter, auf den Verknüpfungen zeigen),
  - GusearchApp.exe in versions\<Version>\ (die eigentliche Anwendung).
  Dazu die SHA-512-Prüfsumme des Installers gegen latest.yml.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/verify-signature.ps1
  powershell -ExecutionPolicy Bypass -File scripts/verify-signature.ps1 "release\Gusearch-Update.exe"
#>
param(
  [string]$File = ""
)

$ErrorActionPreference = "Stop"

function Test-One {
  param([string]$Path)

  if (-not (Test-Path -LiteralPath $Path)) {
    Write-Host "Datei:         $Path (fehlt)" -ForegroundColor Red
    return $false
  }
  $full = (Resolve-Path -LiteralPath $Path).Path
  Write-Host "Datei:         $full"
  $sig = Get-AuthenticodeSignature -LiteralPath $full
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
  # Sie beschreibt nur den Installer aus latest.yml, nicht Gusearch-Setup.exe und nicht den Starter.
  $yml = Join-Path (Split-Path -Parent $full) "latest.yml"
  if ($Path -notmatch 'win-unpacked' -and (Test-Path -LiteralPath $yml)) {
    $path = (Select-String -LiteralPath $yml -Pattern "^\s*path:\s*(\S+)" | Select-Object -First 1).Matches[0].Groups[1].Value.Trim()
    $line = Select-String -LiteralPath $yml -Pattern "^\s*sha512:\s*(\S+)" | Select-Object -First 1
    if ($path -and (Split-Path -Leaf $path) -ne (Split-Path -Leaf $full)) {
      Write-Host "Prüfsumme:     latest.yml nennt '$path' – für diese Datei übersprungen" -ForegroundColor Yellow
    } elseif ($line) {
      $expected = $line.Matches[0].Groups[1].Value.Trim()
      $sha = [System.Security.Cryptography.SHA512]::Create()
      try {
        $actual = [Convert]::ToBase64String($sha.ComputeHash([IO.File]::ReadAllBytes($full)))
      } finally { $sha.Dispose() }
      if ($actual -eq $expected) { Write-Host "Prüfsumme:     stimmt mit latest.yml überein" }
      else { Write-Host "Prüfsumme:     weicht von latest.yml ab" -ForegroundColor Red; $ok = $false }
    }
  }

  if ($ok) { Write-Host "Ergebnis:      in Ordnung" -ForegroundColor Green }
  else { Write-Host "Ergebnis:      NICHT in Ordnung" -ForegroundColor Red }
  return $ok
}

if ($File) {
  if (Test-One $File) { exit 0 } else { exit 1 }
}

$manifest = "release\latest.yml"
if (-not (Test-Path -LiteralPath $manifest)) { throw "Kein Installer in release\ gefunden. Erst 'npm run installer' ausführen." }
$core = (Select-String -LiteralPath $manifest -Pattern "^\s*path:\s*(\S+)" | Select-Object -First 1).Matches[0].Groups[1].Value.Trim()

$targets = @((Join-Path "release" "Gusearch-Setup.exe"), (Join-Path "release" $core))
# Der Installer entpackt den Starter und die versionierte Anwendung. Windows prüft beide nach der
# Installation erneut, deshalb reicht der Blick auf das Setup nicht.
$unpacked = Join-Path "release" "win-unpacked"
if (Test-Path -LiteralPath $unpacked) {
  $targets += Join-Path $unpacked "Gusearch.exe"
  $versions = Join-Path $unpacked "versions"
  if (Test-Path -LiteralPath $versions) {
    $targets += Get-ChildItem -LiteralPath $versions -Directory | ForEach-Object { Join-Path $_.FullName "GusearchApp.exe" }
  }
}

$failed = $false
foreach ($target in ($targets | Select-Object -Unique)) {
  if (-not (Test-One $target)) { $failed = $true }
}

if ($failed) { exit 1 }
Write-Host "Ergebnis:      alle geprüften Dateien signiert" -ForegroundColor Green
exit 0
