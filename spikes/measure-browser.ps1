# THROWAWAY: measures memory of a freshly started browser (own temp profile) and stops only the processes it started.
# Usage: powershell -File measure-browser.ps1 -Exe <path> -Kind chrome|firefox -Scenario blank|ten -Settle 20
param(
  [Parameter(Mandatory)][string]$Exe,
  [Parameter(Mandatory)][ValidateSet('chrome','firefox')][string]$Kind,
  [Parameter(Mandatory)][ValidateSet('blank','ten')][string]$Scenario,
  [int]$Settle = 20
)
$name = [IO.Path]::GetFileNameWithoutExtension($Exe)
$before = @(Get-Process -Name $name -ErrorAction SilentlyContinue | ForEach-Object Id)
$profile = Join-Path $env:TEMP ("gus-measure-" + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $profile | Out-Null
$urls = 'https://en.wikipedia.org/wiki/Web_browser','https://news.ycombinator.com','https://github.com','https://developer.mozilla.org','https://example.com','https://example.org','https://www.iana.org','https://www.python.org','https://nodejs.org','https://www.electronjs.org'
$pages = if ($Scenario -eq 'ten') { $urls } else { @('about:blank') }
if ($Kind -eq 'chrome') { $args = @("--user-data-dir=$profile",'--no-first-run','--no-default-browser-check','--disable-extensions') + $pages }
else { $args = @('-profile',$profile,'-no-remote') + $pages }
Start-Process -FilePath $Exe -ArgumentList $args | Out-Null
Start-Sleep -Seconds $Settle
$mine = @(Get-Process -Name $name -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id })
$ws = [int](($mine | Measure-Object WorkingSet64 -Sum).Sum / 1MB)
$pv = [int](($mine | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB)
[pscustomobject]@{ Browser=$name; Scenario=$Scenario; Procs=$mine.Count; WorkingSet_MB=$ws; PrivateCommit_MB=$pv } | ConvertTo-Json -Compress
$mine | ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 3
Remove-Item -Recurse -Force $profile -ErrorAction SilentlyContinue
