# Kontrolled Windows prerequisite installer.
# Downloads vendor installers directly, verifies their publisher/signature, and creates
# the existing Kontrolled desktop shortcut. It does not change existing project data.
$ErrorActionPreference = "Stop"
$MinimumNodeVersion = [version]"20.11.0"
$WorkDirectory = Join-Path $env:TEMP ("Kontrolled-Setup-" + [guid]::NewGuid().ToString("N"))
$LogDirectory = Join-Path $env:LOCALAPPDATA "Kontrolled\logs"
$LogPath = Join-Path $LogDirectory "installer.log"
New-Item -ItemType Directory -Path $WorkDirectory -Force | Out-Null
New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null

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
function Get-NodeVersion {
  Refresh-ProcessPath
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return $null }
  try {
    $raw = (& $node.Source -p "process.versions.node" 2>$null | Select-Object -First 1)
    if ($LASTEXITCODE -ne 0) { return $null }
    return [version]$raw
  } catch { return $null }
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
  Assert-AuthenticodePublisher -Path $msiPath -PublisherPattern "OpenJS Foundation|Node\.js"
  Write-SetupLog "Installing official Node.js LTS $version. Windows may request permission."
  $arguments = '/i "{0}" /passive /norestart' -f $msiPath
  $process = Start-Process -FilePath "msiexec.exe" -Wait -PassThru -ArgumentList $arguments
  if ($process.ExitCode -notin @(0, 3010)) { throw "Node.js installer exited with code $($process.ExitCode). No Kontrolled files were changed." }
  if ($process.ExitCode -eq 3010) { Write-SetupLog "Node.js installation requests a Windows restart before all changes take effect." }
  Refresh-ProcessPath
}
function Install-DockerDesktop {
  $dockerPath = Join-Path $WorkDirectory "Docker-Desktop-Installer.exe"
  $dockerUrl = "https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe"
  Invoke-WebRequest -Uri $dockerUrl -OutFile $dockerPath -TimeoutSec 300
  Assert-AuthenticodePublisher -Path $dockerPath -PublisherPattern "Docker, Inc\.|Docker Inc"
  Write-SetupLog "Starting the official Docker Desktop per-user installer."
  Write-SetupLog "Docker's installer may show its own prompts. Review them before accepting."
  $process = Start-Process -FilePath $dockerPath -Wait -PassThru -ArgumentList @("install", "--user")
  if ($process.ExitCode -notin @(0, 3010)) { throw "Docker Desktop installer exited with code $($process.ExitCode). Review its message and retry if needed." }
  if ($process.ExitCode -eq 3010) { Write-SetupLog "Docker Desktop installation requests a Windows restart." }
}
try {
  Write-SetupLog "Kontrolled Windows setup started."
  if (-not [Environment]::Is64BitOperatingSystem) { throw "This installer currently supports 64-bit Windows (x64) only." }
  $nodeVersion = Get-NodeVersion
  $needsNode = (-not $nodeVersion) -or ($nodeVersion -lt $MinimumNodeVersion)
  $dockerCommand = Get-Command docker -ErrorAction SilentlyContinue
  $dockerDesktopPaths = @(
    (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"),
    (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe")
  )
  $dockerInstalled = [bool]$dockerCommand -or [bool]($dockerDesktopPaths | Where-Object { Test-Path $_ } | Select-Object -First 1)
  Write-Host ""
  Write-Host "Kontrolled will check/install:"
  if ($needsNode) { Write-Host "- Node.js LTS from nodejs.org (current version: $nodeVersion)" } else { Write-Host "- Node.js $nodeVersion (already installed; no change)" }
  if (-not $dockerInstalled) { Write-Host "- Docker Desktop from desktop.docker.com (not detected)" } else { Write-Host "- Docker Desktop (already detected; no reinstall)" }
  Write-Host "- A Kontrolled desktop shortcut"
  Write-Host ""
  Write-Host "Installers are downloaded from official vendor domains and checked for valid publisher signatures. Node.js is also checked against the vendor SHA-256 manifest."
  Write-Host "Docker's first launch may require WSL 2 setup, Windows permission approval, a restart, and acceptance of Docker's terms."
  $confirmation = Read-Host "Continue? Type YES to proceed"
  if ($confirmation -cne "YES") { Write-SetupLog "Setup cancelled by user."; exit 0 }
  if ($needsNode) { Install-NodeLts } else { Write-SetupLog "Compatible Node.js already installed; skipping." }
  if (-not $dockerInstalled) { Install-DockerDesktop } else { Write-SetupLog "Docker Desktop already detected; skipping." }
  $shortcutInstaller = Join-Path $PSScriptRoot "Install-Kontrolled-Shortcut.ps1"
  if (-not (Test-Path $shortcutInstaller)) { throw "Shortcut installer not found. Keep this script inside platform\scripts in the extracted Kontrolled project." }
  & $shortcutInstaller
  $dockerExe = $dockerDesktopPaths | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $dockerExe) { $dockerExe = Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker\Docker Desktop.exe" }
  if (Test-Path $dockerExe) {
    Write-SetupLog "Launching Docker Desktop. Complete any first-run setup prompts in its own window."
    Start-Process -FilePath $dockerExe
  }
  Write-SetupLog "Kontrolled setup finished. Open the desktop shortcut after Docker Desktop is ready."
  Write-SetupLog "Installer log: $LogPath"
  Write-Host ""
  Write-Host "If Windows asks for WSL setup or a restart, complete that first. Then open the Kontrolled desktop shortcut."
}
catch {
  Write-SetupLog ("SETUP ERROR: " + $_.Exception.Message)
  Write-Host "Setup stopped. No existing .env file or workflow data was overwritten." -ForegroundColor Yellow
  Write-Host "Log: $LogPath"
  exit 1
}
finally {
  if (Test-Path $WorkDirectory) { Remove-Item -LiteralPath $WorkDirectory -Recurse -Force -ErrorAction SilentlyContinue }
}
