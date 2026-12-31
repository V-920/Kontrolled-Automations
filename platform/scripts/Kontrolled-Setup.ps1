# Self-contained Kontrolled setup entry point.
# This script is packaged as Kontrolled-Setup.exe by the Windows release workflow.
$ErrorActionPreference = "Stop"
$Repository = "V-920/Kontrolled-Automations"
$ArchiveUrl = "https://github.com/$Repository/archive/refs/heads/main.zip"
$InstallRoot = Join-Path $env:LOCALAPPDATA "Kontrolled"
$AppRoot = Join-Path $InstallRoot "app"
$StageRoot = Join-Path $env:TEMP ("Kontrolled-Setup-" + [guid]::NewGuid().ToString("N"))
$ArchivePath = Join-Path $StageRoot "kontrolled.zip"
$LogDirectory = Join-Path $InstallRoot "logs"
$LogPath = Join-Path $LogDirectory "bootstrap.log"

function Write-BootstrapLog([string]$Message) {
  New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
  Add-Content -LiteralPath $LogPath -Value $line -Encoding UTF8
  Write-Host $Message
}

try {
  if (-not [Environment]::Is64BitOperatingSystem) {
    throw "Kontrolled setup currently supports 64-bit Windows (x64) only."
  }
  New-Item -ItemType Directory -Path $StageRoot -Force | Out-Null

  $existingInstaller = Join-Path $AppRoot "platform\scripts\Install-Kontrolled.ps1"
  $hasExistingInstall = Test-Path -LiteralPath $existingInstaller -PathType Leaf
  if ($hasExistingInstall) {
    Write-BootstrapLog "Existing Kontrolled installation detected. Checking GitHub for the latest app files."
  } else {
    Write-BootstrapLog "First run: downloading the public Kontrolled project files from GitHub."
  }
  try {
    Invoke-WebRequest -Uri $ArchiveUrl -OutFile $ArchivePath -TimeoutSec 180 -UseBasicParsing
    Expand-Archive -LiteralPath $ArchivePath -DestinationPath $StageRoot -Force
    $ExtractedRoot = Get-ChildItem -LiteralPath $StageRoot -Directory |
      Where-Object { $_.Name -like "Kontrolled-Automations-*" } |
      Select-Object -First 1
    if (-not $ExtractedRoot) { throw "The Kontrolled project archive did not contain the expected project folder." }
  } catch {
    if ($hasExistingInstall) {
      Write-BootstrapLog ("Update unavailable; starting the existing Kontrolled version instead. Reason: " + $_.Exception.Message)
      & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $existingInstaller
      if ($LASTEXITCODE -ne 0) { throw "The update failed and the existing Kontrolled version could not start. Review $LogPath." }
      Write-BootstrapLog "Existing Kontrolled version launched without updating."
      exit 0
    }
    throw
  }

  $installer = Join-Path $ExtractedRoot.FullName "platform\scripts\Install-Kontrolled.ps1"
  $logo = Join-Path $ExtractedRoot.FullName "kontrolled-k-mark.png"
  if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) { throw "The prerequisite installer is missing from the downloaded project." }
  if (-not (Test-Path -LiteralPath $logo -PathType Leaf)) { throw "The Kontrolled K logo is missing from the downloaded project." }

  # Preserve an existing local configuration while refreshing the application files.
  $existingEnv = Join-Path $AppRoot "platform\.env"
  $savedEnv = Join-Path $StageRoot "kontrolled-existing.env"
  if (Test-Path -LiteralPath $existingEnv -PathType Leaf) {
    Copy-Item -LiteralPath $existingEnv -Destination $savedEnv -Force
    Write-BootstrapLog "Preserving the existing local .env configuration."
  }

  $backupRoot = Join-Path $InstallRoot "app-previous"
  if (Test-Path -LiteralPath $AppRoot) {
    # The Companion runs from this folder. Stop only that matching process so
    # Windows can replace the app files; n8n data remains in its Docker volume.
    $companionEntry = Join-Path $AppRoot "platform\companion\index.js"
    $runningCompanion = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" |
      Where-Object { $_.CommandLine -and $_.CommandLine.Contains($companionEntry) }
    foreach ($process in $runningCompanion) {
      Write-BootstrapLog "Stopping the existing local Companion before updating app files."
      Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
    }
    if (Test-Path -LiteralPath $backupRoot) { Remove-Item -LiteralPath $backupRoot -Recurse -Force }
    Move-Item -LiteralPath $AppRoot -Destination $backupRoot
  }
  try {
    Move-Item -LiteralPath $ExtractedRoot.FullName -Destination $AppRoot
  } catch {
    if ((-not (Test-Path -LiteralPath $AppRoot)) -and (Test-Path -LiteralPath $backupRoot)) {
      Move-Item -LiteralPath $backupRoot -Destination $AppRoot
    }
    throw
  }
  if (Test-Path -LiteralPath $savedEnv -PathType Leaf) {
    $envDirectory = Join-Path $AppRoot "platform"
    New-Item -ItemType Directory -Path $envDirectory -Force | Out-Null
    Copy-Item -LiteralPath $savedEnv -Destination (Join-Path $envDirectory ".env") -Force
  }

  if ($hasExistingInstall) { Write-BootstrapLog "Kontrolled app files updated to the latest main branch." } else { Write-BootstrapLog "Project files installed to $AppRoot." }
  $installer = Join-Path $AppRoot "platform\scripts\Install-Kontrolled.ps1"
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installer
  if ($LASTEXITCODE -ne 0) { throw "Kontrolled prerequisite setup failed. Review $LogPath and installer.log, then rerun this setup file." }
  Write-BootstrapLog "Kontrolled setup completed. The desktop shortcut points to the installed application folder."
}
catch {
  $message = $_.Exception.Message
  try {
    Write-BootstrapLog ("SETUP ERROR: " + $message)
    $backupRoot = Join-Path $InstallRoot "app-previous"
    if ((-not (Test-Path -LiteralPath $AppRoot)) -and (Test-Path -LiteralPath $backupRoot)) {
      Move-Item -LiteralPath $backupRoot -Destination $AppRoot
      Write-BootstrapLog "Restored the previous Kontrolled app files after the update failed."
    }
  } catch { Write-Host ("SETUP ERROR: " + $message) -ForegroundColor Red }
  Write-Host "Setup stopped. Logs: $LogPath" -ForegroundColor Yellow
  exit 1
}
finally {
  if (Test-Path -LiteralPath $StageRoot) {
    Remove-Item -LiteralPath $StageRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
