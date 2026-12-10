# THROWAWAY: runs the S2 exe and samples memory of its whole process tree at each *-measure phase.
param([string]$Exe = "$env:TEMP\gus-s2-target\release\s2-tauri.exe")
Remove-Item phase.txt, overlay-create-ms.txt -ErrorAction SilentlyContinue
$env:S2_AUTOTEST = '1'
$p = Start-Process -FilePath $Exe -WorkingDirectory (Get-Location) -PassThru
function Tree($rootId) {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object System.Collections.Generic.List[int]; $ids.Add($rootId)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($c in $all | Where-Object { $_.ParentProcessId -eq $ids[$i] }) { if (-not $ids.Contains([int]$c.ProcessId)) { $ids.Add([int]$c.ProcessId) } } }
  $ps = $ids | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue } | Where-Object { $_ }
  [pscustomobject]@{ Procs = $ps.Count; WorkingSet_MB = [int](($ps | Measure-Object WorkingSet64 -Sum).Sum / 1MB); PrivateCommit_MB = [int](($ps | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB) }
}
$seen = @{}
$deadline = (Get-Date).AddSeconds(200)
while ((Get-Date) -lt $deadline -and -not $p.HasExited) {
  $ph = if (Test-Path phase.txt) { (Get-Content phase.txt -Raw).Trim() } else { '' }
  if ($ph -and -not $seen[$ph]) {
    $seen[$ph] = $true
    if ($ph -like '*-measure' -or $ph -eq 'overlay-open') { Write-Output ("{0}: {1}" -f $ph, (Tree $p.Id | ConvertTo-Json -Compress)) }
  }
  Start-Sleep -Milliseconds 400
}
if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force }
if (Test-Path overlay-create-ms.txt) { "overlay create ms: " + (Get-Content overlay-create-ms.txt) }
