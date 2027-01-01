# Kontrolled Windows one-click startup
# Starts local services in the background and opens the hosted builder.
# Docker Desktop and Node.js must already be installed. First-run secrets are generated automatically.

$ErrorActionPreference = "Stop"
$Platform = Split-Path -Parent $PSScriptRoot
$ComposeFile = Join-Path $Platform "docker-compose.yml"
$CompanionEntry = Join-Path $Platform "companion/index.js"
$LogDirectory = Join-Path $env:LOCALAPPDATA "Kontrolled\logs"
$LogPath = Join-Path $LogDirectory "launcher.log"
$CompanionStdout = Join-Path $LogDirectory "companion.log"
$CompanionStderr = Join-Path $LogDirectory "companion-error.log"
$DashboardUrl = "https://kontrolled-backend.onrender.com/automation.html"

New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null

function Write-Log([string]$Message) {
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
  Add-Content -Path $LogPath -Value $line -Encoding UTF8
}

function Wait-ForHttp([string]$Url, [int]$TimeoutSeconds = 120) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  do {
    try {
      Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3 | Out-Null
      Write-Log "Ready: $Url"
      return
    } catch { Start-Sleep -Seconds 2 }
  } while ((Get-Date) -lt $deadline)
  throw "Timed out waiting for $Url. Check the Kontrolled launcher logs."
}

try {
  Write-Log "Starting Kontrolled."
  if (-not (Test-Path $ComposeFile)) { throw "Kontrolled project files were not found. Reinstall the desktop shortcut from your project folder." }
  $EnvPath = Join-Path $Platform ".env"
  if (-not (Test-Path $EnvPath)) {
    $Initializer = Join-Path $PSScriptRoot "Initialize-Kontrolled.ps1"
    if (-not (Test-Path $Initializer)) { throw "First-run setup script is missing. Update or re-clone the Kontrolled project." }
    Write-Log "Creating first-run local configuration."
    & $Initializer
  }
  if (-not (Test-Path $EnvPath)) { throw "Local configuration was not created. Run the setup guide and retry." }
  if (-not (Test-Path $CompanionEntry)) { throw "The local Companion files are missing. Update or re-clone the Kontrolled project." }

  function Get-DockerCliPath {
    $desktopCandidates = @(
      (Join-Path $env:ProgramFiles "Docker\\Docker\\Docker Desktop.exe"),
      (Join-Path $env:LOCALAPPDATA "Programs\\DockerDesktop\\Docker Desktop.exe")
    )
    foreach ($desktop in $desktopCandidates) {
      if (Test-Path -LiteralPath $desktop -PathType Leaf) {
        $candidate = Join-Path (Split-Path -Parent $desktop) "resources\\bin\\docker.exe"
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
      }
    }
    $cliCandidates = @(
      (Join-Path $env:ProgramFiles "Docker\\Docker\\resources\\bin\\docker.exe"),
      (Join-Path $env:ProgramW6432 "Docker\\Docker\\resources\\bin\\docker.exe"),
      (Join-Path $env:LOCALAPPDATA "Programs\\DockerDesktop\\resources\\bin\\docker.exe")
    )
    foreach ($candidate in $cliCandidates) {
      if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) { return $candidate }
    }
    # Never fall back to the Windows System32 docker shim.
    return $null
  }
  $DockerCliPath = Get-DockerCliPath
  if (-not $DockerCliPath) { throw "Docker Desktop's docker.exe was not found. Repair Docker Desktop, then retry." }
  Write-Log "Using Docker CLI: $DockerCliPath"
  $dockerVersionOutput = & $DockerCliPath --version 2>&1
  if ($LASTEXITCODE -ne 0 -or -not $dockerVersionOutput) { throw "Docker Desktop's CLI failed verification: $DockerCliPath" }
  $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCommand) { throw "Node.js is not installed or missing from PATH. Install Node.js 20.11 or newer once, then try again." }
  $nodeVersion = [version](node -p "process.versions.node")
  if ($nodeVersion -lt [version]"20.11.0") { throw "Kontrolled requires Node.js 20.11.0 or newer. Current version: $nodeVersion" }

  & $DockerCliPath info *> $null
  if ($LASTEXITCODE -ne 0) {
    $dockerDesktopCandidates = @(
      (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"),
      (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe")
    )
    $dockerDesktop = $dockerDesktopCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $dockerDesktop) { throw "Docker Desktop is installed but could not be located. Start Docker Desktop manually and retry." }
    Write-Log "Starting Docker Desktop minimized."
    Start-Process -FilePath $dockerDesktop -WindowStyle Minimized
    $dockerReady = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
      Start-Sleep -Seconds 2
      & $DockerCliPath info *> $null
      if ($LASTEXITCODE -eq 0) { $dockerReady = $true; break }
    }
    if (-not $dockerReady) { throw "Docker Desktop did not become ready within two minutes. Open Docker Desktop, resolve its startup message, and retry." }
  } else { Write-Log "Docker engine is already running." }

  Write-Log "Starting n8n in the background."
  Push-Location $Platform
  try {
    & $DockerCliPath compose -f $ComposeFile up -d
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose could not start n8n. Check Docker Desktop and the launcher log." }
  } finally { Pop-Location }
  Wait-ForHttp "http://127.0.0.1:5678/healthz" 180

  $runningCompanion = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($CompanionEntry) } | Select-Object -First 1
  if (-not $runningCompanion) {
    Write-Log "Starting the local Companion hidden in the background."
    Start-Process -FilePath $nodeCommand.Source -ArgumentList ('"{0}"' -f $CompanionEntry) -WorkingDirectory $Platform -WindowStyle Hidden -RedirectStandardOutput $CompanionStdout -RedirectStandardError $CompanionStderr | Out-Null
  } else { Write-Log "A Companion process is already running." }

  Wait-ForHttp "http://127.0.0.1:4317/health" 45
  Write-Log "Kontrolled services are ready. Opening the Automation Builder."
  Start-Process $DashboardUrl
  Write-Log "Kontrolled startup completed."
}
catch {
  $message = $_.Exception.Message
  try { Write-Log ("ERROR: " + $message) } catch { }
  $details = $message + [Environment]::NewLine + [Environment]::NewLine + "Log file: " + $LogPath
  try {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show($details, "Kontrolled could not start", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
  } catch { }
  exit 1
}
