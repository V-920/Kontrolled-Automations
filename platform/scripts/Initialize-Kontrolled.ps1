# Create a private first-run .env without overwriting existing user configuration.
$ErrorActionPreference = "Stop"

$Platform = Split-Path -Parent $PSScriptRoot
$EnvPath = Join-Path $Platform ".env"
$TemplatePath = Join-Path $Platform ".env.example"

if (Test-Path $EnvPath) {
  Write-Host "Kontrolled configuration already exists; leaving it unchanged."
  exit 0
}
if (-not (Test-Path $TemplatePath)) {
  throw "The .env.example template is missing. Update or re-clone the Kontrolled project."
}

function New-RandomHex([int]$ByteCount) {
  $bytes = New-Object byte[] $ByteCount
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return ([BitConverter]::ToString($bytes) -replace "-", "").ToLowerInvariant()
}

$accessToken = New-RandomHex 32
$companionToken = New-RandomHex 32
$encryptionKey = New-RandomHex 32

# Write only fresh local secrets and safe loopback defaults. Provider credentials,
# n8n API keys and factory webhook URLs are deliberately left for the owner.
$content = @"
# Generated locally by Kontrolled. Never commit or share this file.
NODE_ENV=development
HOST=127.0.0.1
PORT=3000
KONTROLLED_ACCESS_TOKEN=$accessToken
COMPANION_TOKEN=$companionToken
N8N_ENCRYPTION_KEY=$encryptionKey
LOCAL_N8N_URL=http://127.0.0.1:5678
LOCAL_N8N_API_KEY=
GENERATOR_WEBHOOK_URL=
GENERATOR_WEBHOOK_SECRET=
WEBSITE_GENERATOR_WEBHOOK_URL=
COMPANION_PORT=4317
KONTROLLED_APP_ORIGINS=
GENERIC_TIMEZONE=Asia/Kolkata
"@

Set-Content -LiteralPath $EnvPath -Value $content -Encoding UTF8
Write-Host "Created private first-run configuration at $EnvPath"
Write-Host "Unique local access tokens and an n8n encryption key were generated."
Write-Host "Add your n8n API key and factory webhook URLs after completing n8n setup."
