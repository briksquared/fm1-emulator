param([Parameter(Mandatory=$true)][string]$Request, [Parameter(Mandatory=$true)][string]$Executable, [Parameter(Mandatory=$true)][string]$Sha256, [Parameter(Mandatory=$true)][string]$Product, [switch]$Elevated)
$ErrorActionPreference = 'Stop'
# Electron may inherit PowerShell 7's module path; this worker runs in Windows PowerShell 5.1.
$env:PSModulePath = "$env:WINDIR\System32\WindowsPowerShell\v1.0\Modules;$env:ProgramFiles\WindowsPowerShell\Modules"
$r = Get-Content -LiteralPath $Request -Raw | ConvertFrom-Json
# Trust the command line, NOT the user-writable request.json, for anything security-critical. The
# staging directory is derived from $Request (passed by the parent), so the firmware and result
# paths are pinned to it, and the expected package hash/product come from $Sha256/$Product (also on
# the command line). Tampering with request.json then cannot redirect the write or fake the hash.
$dir = Split-Path -Parent $Request
$file = Join-Path $dir 'firmware.fwsc'
$result = Join-Path $dir 'result.json'
function Report([string]$state, [string]$message, [string]$backup = '') {
  $json = @{ state=$state; message=$message; backup=$backup } | ConvertTo-Json -Compress
  [IO.File]::WriteAllText($result + '.tmp', $json)
  Move-Item -LiteralPath ($result + '.tmp') -Destination $result -Force
}
try {
  if (!$Elevated) {
    Report 'starting' 'Requesting administrator access for USB recovery…'
    $process = Start-Process powershell.exe -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+$PSCommandPath+'"'),'-Request',('"'+$Request+'"'),'-Executable',('"'+$Executable+'"'),'-Sha256',('"'+$Sha256+'"'),'-Product',('"'+$Product+'"'),'-Elevated') -Verb RunAs -WindowStyle Hidden -PassThru -Wait
    if ($process.ExitCode -ne 0) {
      # The elevated child already wrote its specific reason to the result file; don't clobber it with
      # a generic message. Only synthesize one if the child left no terminal result.
      $final = ''
      try { $final = (Get-Content -LiteralPath $result -Raw | ConvertFrom-Json).state } catch {}
      if ($final -ne 'error' -and $final -ne 'done') { Report 'error' 'USB recovery stopped before completion. Check the recovery log and keep the FM-1 connected.' }
      exit 1
    }
    exit 0
  }
  # The engine path comes from the trusted command line ($Executable), NOT from the user-writable
  # request.json, so tampering with that file cannot redirect this elevated process at an arbitrary
  # executable. Refuse anything that is not the bundled engine on disk.
  if (-not (Test-Path -LiteralPath $Executable -PathType Leaf)) { throw 'The bundled USB recovery engine was not found. Reinstall this app.' }
  function Engine([string[]]$EngineArgs) {
    $log = Join-Path (Split-Path -Parent $Request) ('engine-' + [Guid]::NewGuid().ToString() + '.log')
    $process = Start-Process -FilePath $Executable -ArgumentList $EngineArgs -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput $log -RedirectStandardError ($log+'.err')
    if ($process.ExitCode -ne 0) { throw ('USB recovery engine failed ('+$process.ExitCode+'). Nothing further was attempted. Logs are saved with this recovery session.') }
  }
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $Sha256) { throw 'The staged firmware checksum changed. Choose the package again.' }
  if (Get-Process -Name 'M-Flasher' -ErrorAction SilentlyContinue) { throw 'A separate recovery tool is open. Finish its current operation and close that window, then retry here.' }
  $rom = @(Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match '^USB\\VID_4C4A&PID_8057\\' })
  if ($rom.Count -gt 1) { throw 'Connect only one FM-1 for USB recovery.' }
  if ($rom.Count -eq 0) {
    Report 'download' 'Switching the running FM-1 to ROM download mode…'
    Engine @('download-mode')
    Start-Sleep -Seconds 2
    $rom = @(Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match '^USB\\VID_4C4A&PID_8057\\' })
  }
  if ($rom.Count -ne 1) { throw 'The FM-1 did not enter ROM download mode. Its firmware may require a physical recovery key or adapter. No firmware was written.' }
  Report 'backup' 'Reading and verifying a full flash backup…'
  New-Item -ItemType Directory -Path $r.backupDir | Out-Null
  Engine @('backup',('"'+$r.backupDir+'"'))
  $bins = @(Get-ChildItem -LiteralPath $r.backupDir -Filter '*.bin' -File)
  if ($bins.Count -ne 1 -or $bins[0].Length -ne 1048576) { throw 'A complete 1 MiB backup was not created. No firmware was written.' }
  $meta = Get-Content -LiteralPath ([IO.Path]::ChangeExtension($bins[0].FullName,'.json')) -Raw | ConvertFrom-Json
  # Cross-flash guard (brick prevention): the connected unit the engine just backed up must be the
  # same board FAMILY as the staged package — never write an SMK-37 package to an FM-1 or the
  # reverse. The engine names the FM-1 "FM-1" and the SMK-37 "SMK-37 Pro / Elite (probably)" — it
  # reads the same flash/calibration on Pro and Elite and cannot tell them apart, so an exact-string
  # match (the old list) rejected every real SMK-37 unit. Match on family instead: an SMK package
  # (Elite recovers both Pro and Elite) goes only to an SMK unit, an FM-1 package only to an FM-1.
  # This still refuses every cross-family write (the actual brick risk) and refuses an unrecognised
  # model (fail-safe). Entering ROM mode and the backup above are read-only, so a refusal here can
  # never harm the unit.
  $unitFamily = if ($meta.model -match '^FM-1') { 'FM-1' } elseif ($meta.model -match 'SMK-37') { 'SMK-37' } else { '' }
  $pkgFamily  = if ($Product -match '^FM-1_')  { 'FM-1' } elseif ($Product -match '^SMK-37')    { 'SMK-37' } else { '' }
  if (-not $unitFamily) { throw ('The connected unit reported an unsupported model (' + $meta.model + '). Backup preserved; no firmware was written.') }
  if (-not $pkgFamily -or $unitFamily -ne $pkgFamily) { throw ('The connected unit (' + $meta.model + ') is a different board family than this firmware package (' + $Product + '). Backup preserved; no firmware was written.') }
  if ($meta.sha256 -ne (Get-FileHash -LiteralPath $bins[0].FullName -Algorithm SHA256).Hash) { throw 'The backup checksum did not verify. No firmware was written.' }
  if ($meta.flash -notin @('0x856014','0xB36014')) { throw 'Unknown flash chip. Backup preserved; no firmware was written.' }
  if ($meta.flash -eq '0xB36014') { throw 'This package has not been qualified for the newer flash chip by this app. Backup preserved; no firmware was written.' }
  # TOCTOU guard: re-verify the staged firmware immediately before writing, so a swap between the
  # first check and here cannot flash different bytes.
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $Sha256) { throw 'The staged firmware changed before writing. Nothing was written.' }
  Report 'writing' 'Installing firmware and verifying each write. Keep USB and power connected.' $bins[0].FullName
  Engine @('firmware',('"'+$file+'"'),'--yes')
  # Bundled 0.6.1 has no restart command. Never infer a reboot from successful writing.
  Report 'done' ('Write verified. Power-cycle the FM-1, then press Check to verify '+$Product+'.') $bins[0].FullName
} catch {
  Report 'error' $_.Exception.Message
  exit 1
}
