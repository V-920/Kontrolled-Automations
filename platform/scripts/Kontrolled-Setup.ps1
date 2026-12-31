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

  # If Kontrolled is already installed, reuse its local files. The prerequisite
  # checker will skip installed apps and the launcher will start the existing setup.
  $existingInstaller = Join-Path $AppRoot "platform\scripts\Install-Kontrolled.ps1"
  if (Test-Path -LiteralPath $existingInstaller -PathType Leaf) {
    Write-BootstrapLog "Existing Kontrolled installation detected. Reusing local app files; no project archive download needed."
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $existingInstaller
    if ($LASTEXITCODE -ne 0) { throw "Kontrolled could not start from the existing installation. Review $LogPath and installer.log." }
    Write-BootstrapLog "Existing Kontrolled installation launched."
    exit 0
  }

  Write-BootstrapLog "First run: downloading the public Kontrolled project files from GitHub."
  Invoke-WebRequest -Uri $ArchiveUrl -OutFile $ArchivePath -TimeoutSec 180 -UseBasicParsing
  Expand-Archive -LiteralPath $ArchivePath -DestinationPath $StageRoot -Force
  $ExtractedRoot = Get-ChildItem -LiteralPath $StageRoot -Directory |
    Where-Object { $_.Name -like "Kontrolled-Automations-*" } |
    Select-Object -First 1
  if (-not $ExtractedRoot) { throw "The Kontrolled project archive did not contain the expected project folder." }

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

  if (Test-Path -LiteralPath $AppRoot) {
    $backupRoot = Join-Path $InstallRoot "app-previous"
    if (Test-Path -LiteralPath $backupRoot) { Remove-Item -LiteralPath $backupRoot -Recurse -Force }
    Move-Item -LiteralPath $AppRoot -Destination $backupRoot
  }
  Move-Item -LiteralPath $ExtractedRoot.FullName -Destination $AppRoot
  if (Test-Path -LiteralPath $savedEnv -PathType Leaf) {
    $envDirectory = Join-Path $AppRoot "platform"
    New-Item -ItemType Directory -Path $envDirectory -Force | Out-Null
    Copy-Item -LiteralPath $savedEnv -Destination (Join-Path $envDirectory ".env") -Force
  }

  Write-BootstrapLog "Project files installed to $AppRoot."
  $installer = Join-Path $AppRoot "platform\scripts\Install-Kontrolled.ps1"
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installer
  if ($LASTEXITCODE -ne 0) { throw "Kontrolled prerequisite setup failed. Review $LogPath and installer.log, then rerun this setup file." }
  Write-BootstrapLog "Kontrolled setup completed. The desktop shortcut points to the installed application folder."
}
catch {
  $message = $_.Exception.Message
  try { Write-BootstrapLog ("SETUP ERROR: " + $message) } catch { Write-Host ("SETUP ERROR: " + $message) -ForegroundColor Red }
  Write-Host "Setup stopped. Logs: $LogPath" -ForegroundColor Yellow
  exit 1
}
finally {
  if (Test-Path -LiteralPath $StageRoot) {
    Remove-Item -LiteralPath $StageRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
