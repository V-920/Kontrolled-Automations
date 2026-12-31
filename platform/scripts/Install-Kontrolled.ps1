# Kontrolled Windows prerequisite installer.
# Downloads vendor installers directly, verifies their publisher/signature, and validates
# installed prerequisites before creating the Kontrolled desktop shortcut.
$ErrorActionPreference = "Stop"
$MinimumNodeVersion = [version]"20.11.0"
$WorkDirectory = Join-Path $env:TEMP ("Kontrolled-Setup-" + [guid]::NewGuid().ToString("N"))
$LogDirectory = Join-Path $env:LOCALAPPDATA "Kontrolled\logs"
$LogPath = Join-Path $LogDirectory "installer.log"

function Write-SetupLog([string]$Message) {
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
  Add-Content -LiteralPath $LogPath -Value $line -Encoding UTF8
  Write-Host $Message
}
function Refresh-ProcessPath {
  $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = (@($machinePath, $userPath) -join ";")
}
function Get-NodeExecutableCandidates {
  Refresh-ProcessPath
  $candidates = @()
  # Include every PATH match rather than only the first one: stale shims or
  # broken copies must not hide a working MSI installation later in the list.
  $commands = @(Get-Command node -CommandType Application -All -ErrorAction SilentlyContinue)
  foreach ($command in $commands) {
    if ($command.Source) { $candidates += $command.Source }
    elseif ($command.Path) { $candidates += $command.Path }
  }
  # The MSI can install Node successfully before the current PowerShell process
  # sees the updated PATH. Check both native and 64-bit Program Files locations.
  if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles "nodejs\node.exe") }
  if ($env:ProgramW6432) { $candidates += (Join-Path $env:ProgramW6432 "nodejs\node.exe") }
  return @($candidates | Where-Object { $_ } | Select-Object -Unique)
}
function Get-NodeVersion {
  $script:DetectedNodeExecutablePath = $null
  foreach ($candidate in (Get-NodeExecutableCandidates)) {
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
      Write-SetupLog "Node.js candidate does not exist: $candidate"
      continue
    }
    try {
      # Capture output and exit status directly. Avoid a pipeline here because
      # native-command status handling differs between Windows PowerShell hosts.
      $output = @(& $candidate --version 2>&1)
      $exitCode = $LASTEXITCODE
      $raw = ($output | ForEach-Object { [string]$_ }) -join ""
      if ($exitCode -ne 0 -or $raw -notmatch "^v?(\d+\.\d+\.\d+(?:\.\d+)?)$") {
        Write-SetupLog "Node.js candidate failed verification: $candidate (exit $exitCode; output '$raw')"
        continue
      }
      $version = [version]$Matches[1]
      $script:DetectedNodeExecutablePath = $candidate
      Write-SetupLog "Verified Node.js executable: $candidate (v$version)"
      return $version
    } catch {
      Write-SetupLog "Node.js candidate could not be executed: $candidate ($($_.Exception.Message))"
    }
  }
  Write-SetupLog "No working Node.js executable was detected. Checked: $((Get-NodeExecutableCandidates) -join '; ')"
  return $null
}
function Get-NodeExecutablePath {
  if (-not $script:DetectedNodeExecutablePath) {
    $null = Get-NodeVersion
  }
  return $script:DetectedNodeExecutablePath
}
function Get-DockerDesktopPath {
  $candidates = @(
    (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"),
    (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe")
  )
  $uninstallKeys = @(
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Docker Desktop",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Docker Desktop",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Docker Desktop"
  )
  foreach ($key in $uninstallKeys) {
    if (Test-Path $key) {
      $entry = Get-ItemProperty -LiteralPath $key -ErrorAction SilentlyContinue
      if ($entry.InstallLocation) {
        $candidates += (Join-Path $entry.InstallLocation "Docker Desktop.exe")
      }
    }
  }
  return ($candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1)
}
function Get-DockerCliPath([string]$DesktopPath) {
  $candidates = @()
  if ($DesktopPath) {
    $installDirectory = Split-Path -Parent $DesktopPath
    $candidates += (Join-Path $installDirectory "resources\bin\docker.exe")
  }
  $candidates += @(
    (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\resources\bin\docker.exe"),
    (Join-Path $env:ProgramFiles "Docker\Docker\resources\bin\docker.exe")
  )
  $bundledCli = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
  if ($bundledCli) { return $bundledCli }
  $command = Get-Command docker -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($command -and $command.Source) { return $command.Source }
  return $null
}
function Assert-AuthenticodePublisher([string]$Path, [string]$PublisherPattern) {
  $signature = Get-AuthenticodeSignature -LiteralPath $Path
  if ($signature.Status -ne "Valid" -or -not $signature.SignerCertificate) {
    throw "The downloaded installer does not have a valid Windows code-signing signature: $Path"
  }
  $subject = $signature.SignerCertificate.Subject
  if ($subject -notmatch $PublisherPattern) {
    throw "Unexpected installer publisher '$subject'. Expected a publisher matching '$PublisherPattern'. The installer will not run."
  }
  Write-SetupLog "Verified Authenticode signature: $subject"
}
function Get-LatestNodeLts {
  $index = Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json" -TimeoutSec 30
  $release = $index | Where-Object { $_.lts -and $_.files -contains "win-x64-msi" } | Select-Object -First 1
  if (-not $release) { throw "Could not identify the current official Node.js LTS Windows installer." }
  return [string]$release.version
}
function Install-NodeLts {
  $version = Get-LatestNodeLts
  $versionNumber = [version]($version.TrimStart("v"))
  if ($versionNumber -lt $MinimumNodeVersion) { throw "The latest Node.js LTS ($version) is older than Kontrolled's minimum supported version." }
  $fileName = "node-$version-x64.msi"
  $baseUrl = "https://nodejs.org/dist/$version/"
  $msiPath = Join-Path $WorkDirectory $fileName
  $sumsPath = Join-Path $WorkDirectory "SHASUMS256.txt"
  Invoke-WebRequest -Uri ($baseUrl + $fileName) -OutFile $msiPath -TimeoutSec 120
  Invoke-WebRequest -Uri ($baseUrl + "SHASUMS256.txt") -OutFile $sumsPath -TimeoutSec 30
  $sumLine = Get-Content -LiteralPath $sumsPath | Where-Object { $_ -match ("^([a-fA-F0-9]{64})\s+\*?" + [regex]::Escape($fileName) + "$") } | Select-Object -First 1
  if (-not $sumLine) { throw "The official Node.js checksum manifest did not contain $fileName." }
  $expectedHash = ([regex]::Match($sumLine, "^[a-fA-F0-9]{64}")).Value.ToLowerInvariant()
  $actualHash = (Get-FileHash -LiteralPath $msiPath -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actualHash -ne $expectedHash) { throw "Node.js installer SHA-256 verification failed. The installer will not run." }
  Assert-AuthenticodePublisher -Path $msiPath -PublisherPattern "OpenJS Foundation"
  Write-SetupLog "Installing official Node.js LTS $version. Windows may request permission."
  $arguments = '/i "{0}" /passive /norestart' -f $msiPath
  $process = Start-Process -FilePath "msiexec.exe" -Wait -PassThru -ArgumentList $arguments
  if ($process.ExitCode -notin @(0, 3010)) { throw "Node.js installer exited with code $($process.ExitCode)." }
  if ($process.ExitCode -eq 3010) { Write-SetupLog "Node.js installation requests a Windows restart before all changes take effect." }
  Refresh-ProcessPath
}
function Install-DockerDesktop {
  $dockerPath = Join-Path $WorkDirectory "Docker-Desktop-Installer.exe"
  $dockerUrl = "https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe"
  Invoke-WebRequest -Uri $dockerUrl -OutFile $dockerPath -TimeoutSec 300
  Assert-AuthenticodePublisher -Path $dockerPath -PublisherPattern "Docker, Inc\.|Docker Inc"
  Write-SetupLog "Starting the official Docker Desktop per-user installer."
  $process = Start-Process -FilePath $dockerPath -Wait -PassThru -ArgumentList @("install", "--user")
  if ($process.ExitCode -notin @(0, 3010)) { throw "Docker Desktop installer exited with code $($process.ExitCode). Review its message and retry if needed." }
  if ($process.ExitCode -eq 3010) { Write-SetupLog "Docker Desktop installation requests a Windows restart." }
}
try {
  New-Item -ItemType Directory -Path $WorkDirectory -Force | Out-Null
  New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null
  Write-SetupLog "Kontrolled Windows setup started."
  Write-SetupLog "PowerShell: $($PSVersionTable.PSVersion); process architecture: $([IntPtr]::Size * 8)-bit; ProgramFiles: $env:ProgramFiles; ProgramW6432: $env:ProgramW6432"
  if (-not [Environment]::Is64BitOperatingSystem) { throw "This installer currently supports 64-bit Windows (x64) only." }

  $nodeVersion = Get-NodeVersion
  $needsNode = (-not $nodeVersion) -or ($nodeVersion -lt $MinimumNodeVersion)
  if ($nodeVersion) { Write-SetupLog "Detected Node.js v$nodeVersion at $script:DetectedNodeExecutablePath." } else { Write-SetupLog "Node.js detection returned no usable version." }
  $dockerDesktopPath = Get-DockerDesktopPath
  $needsDocker = -not [bool]$dockerDesktopPath

  Write-Host ""
  Write-Host "Kontrolled will check/install:"
  if ($needsNode) { Write-Host "- Node.js LTS from nodejs.org (current version: $nodeVersion)" } else { Write-Host "- Node.js $nodeVersion (already installed; no change)" }
  if ($needsDocker) { Write-Host "- Docker Desktop from docker.com (Desktop application not detected)" } else { Write-Host "- Docker Desktop at $dockerDesktopPath (already installed; no reinstall)" }
  Write-Host "- A Kontrolled desktop shortcut"
  Write-Host ""
  if ($needsNode -or $needsDocker) {
    Write-Host "Vendor installers are downloaded from official domains and checked for valid publisher signatures. Node.js is also checked against the vendor SHA-256 manifest."
    Write-Host "Docker's first launch may require WSL 2 setup, Windows permission approval, and a restart."
    $confirmation = Read-Host "Install missing prerequisites? Type YES to proceed"
    if ($confirmation -cne "YES") {
      Write-SetupLog "Prerequisite installation cancelled by user."
      exit 0
    }
  } else {
    Write-SetupLog "Node.js and Docker Desktop are already installed. Skipping all prerequisite downloads and installations."
    Write-Host "Node.js and Docker Desktop are already installed. No prerequisite installation is needed."
  }

  if ($needsNode) {
    Install-NodeLts
    $nodeVersion = Get-NodeVersion
    if (-not $nodeVersion -or $nodeVersion -lt $MinimumNodeVersion) {
      throw "Node.js installation completed but verification failed. Detected version: $nodeVersion. Restart Windows if the installer requested it, then rerun setup."
    }
    Write-SetupLog "Installed Node.js version verified: $nodeVersion"
  } else {
    Write-SetupLog "Compatible Node.js already installed; skipping."
  }
  $nodeExecutablePath = Get-NodeExecutablePath
  if (-not $nodeExecutablePath) { throw "Node.js was not found after prerequisite checks." }

  if ($needsDocker) {
    Install-DockerDesktop
    $dockerDesktopPath = Get-DockerDesktopPath
    if (-not $dockerDesktopPath) {
      Write-SetupLog "Docker Desktop is not yet visible at its expected install location."
      Write-Host "Docker Desktop may need a Windows restart to finish installation. Restart Windows, then run Install-Kontrolled.cmd again."
      exit 0
    }
  } else {
    Write-SetupLog "Docker Desktop application already detected; skipping."
  }

  Assert-AuthenticodePublisher -Path $dockerDesktopPath -PublisherPattern "Docker,? Inc"
  $dockerCliPath = Get-DockerCliPath -DesktopPath $dockerDesktopPath
  if (-not $dockerCliPath) {
    throw "Docker Desktop is present, but docker.exe was not found. Open Docker Desktop once or repair its installation, then rerun setup."
  }
  Assert-AuthenticodePublisher -Path $dockerCliPath -PublisherPattern "Docker,? Inc"
  $dockerVersionOutput = & $dockerCliPath --version 2>&1
  if ($LASTEXITCODE -ne 0 -or -not $dockerVersionOutput) {
    throw "Docker Desktop is present, but its CLI verification failed. Open Docker Desktop or repair the installation, then rerun setup."
  }
  Write-SetupLog ("Verified Docker CLI: " + ($dockerVersionOutput -join " "))

  $shortcutInstaller = Join-Path $PSScriptRoot "Install-Kontrolled-Shortcut.ps1"
  if (-not (Test-Path -LiteralPath $shortcutInstaller -PathType Leaf)) {
    throw "Shortcut installer not found. Keep this script inside platform\scripts in the extracted Kontrolled project."
  }
  & $shortcutInstaller
  $desktopShortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "Kontrolled.lnk"
  if (-not (Test-Path -LiteralPath $desktopShortcut -PathType Leaf)) {
    throw "Shortcut creation did not produce the expected file: $desktopShortcut"
  }

  Write-SetupLog "Prerequisite and shortcut verification completed."
  Write-SetupLog "Starting Kontrolled services and opening the Automation Builder."
  $launcher = Join-Path $PSScriptRoot "Start-Kontrolled.ps1"
  if (-not (Test-Path -LiteralPath $launcher -PathType Leaf)) {
    throw "Kontrolled launcher not found: $launcher"
  }
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $launcher
  if ($LASTEXITCODE -ne 0) {
    throw "Kontrolled could not start. Open the Kontrolled desktop shortcut after resolving the launcher error."
  }
  Write-SetupLog "Kontrolled startup completed."
  Write-SetupLog "Installer log: $LogPath"
}
catch {
  try {
    if (-not (Test-Path -LiteralPath $LogDirectory)) { New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null }
    Write-SetupLog ("SETUP ERROR: " + $_.Exception.Message)
  } catch { Write-Host ("SETUP ERROR: " + $_.Exception.Message) -ForegroundColor Red }
  Write-Host "Setup stopped. Existing .env files and workflow data are not intentionally modified." -ForegroundColor Yellow
  Write-Host "Log: $LogPath"
  exit 1
}
finally {
  if (Test-Path -LiteralPath $WorkDirectory) {
    Remove-Item -LiteralPath $WorkDirectory -Recurse -Force -ErrorAction SilentlyContinue
  }
}
