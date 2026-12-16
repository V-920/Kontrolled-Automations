# Kontrolled Windows one-click startup
# Requires Docker Desktop, Node.js/npm and a configured platform/.env.
$ErrorActionPreference = "Stop"
$Platform = Split-Path -Parent $PSScriptRoot
$RepoRoot = Split-Path -Parent $Platform
$ComposeFile = Join-Path $Platform "docker-compose.yml"
function Wait-ForHttp([string]$Url,[int]$TimeoutSeconds=120) {
  $deadline=(Get-Date).AddSeconds($TimeoutSeconds)
  do { try { Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3 | Out-Null; return } catch { Start-Sleep -Seconds 2 } } while ((Get-Date)-lt $deadline)
  throw "Timed out waiting for $Url. Check service logs."
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker CLI not found. Install Docker Desktop first." }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is not installed or is missing from PATH. Install Node.js 20 or newer." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm is not installed or is missing from PATH. Repair your Node.js installation." }
$nodeVersion = [version](node -p "process.versions.node")
if ($nodeVersion -lt [version]"20.11.0") { throw "Kontrolled requires Node.js 20.11.0 or newer. Current version: $nodeVersion" }
if (-not (Test-Path $ComposeFile)) { throw "Docker Compose file not found: $ComposeFile" }
docker info *> $null
if ($LASTEXITCODE -ne 0) {
  $exe=Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
  if (-not (Test-Path $exe)) { throw "Docker Desktop is installed but could not be located. Start it manually." }
  Start-Process $exe
  $ready=$false
  for($i=0;$i -lt 60;$i++){Start-Sleep 2;docker info *> $null;if($LASTEXITCODE -eq 0){$ready=$true;break}}
  if(-not $ready){throw "Docker did not become ready. Resolve the Docker Desktop startup issue."}
}
if(-not (Test-Path (Join-Path $Platform ".env"))){throw "platform/.env is missing. Copy .env.example to .env and configure its required secrets."}
Write-Host "Checking local Companion dependencies..."
Push-Location $Platform
try { npm --version | Out-Null; if ($LASTEXITCODE -ne 0) { throw "npm check failed." } } finally { Pop-Location }
Write-Host "Starting local n8n..."
Push-Location $Platform
try { docker compose -f $ComposeFile up -d;if($LASTEXITCODE -ne 0){throw "Docker Compose failed to start n8n."} } finally { Pop-Location }
Wait-ForHttp "http://127.0.0.1:5678/healthz" 180
$running=Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { $_.CommandLine -match 'companion[/\\]index.js' }
if(-not $running){Write-Host "Starting Companion...";Start-Process -FilePath "cmd.exe" -ArgumentList "/c","cd /d `"$Platform`" && npm run companion" -WorkingDirectory $Platform -WindowStyle Minimized}
Wait-ForHttp "http://127.0.0.1:4317/health" 45
Start-Process "https://kontrolled-backend.onrender.com/automation.html"
Write-Host "Kontrolled is ready. n8n: http://127.0.0.1:5678"
