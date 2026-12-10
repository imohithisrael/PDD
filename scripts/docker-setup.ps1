# GutGenome: one-step Docker setup for Windows.
# Run from the project folder:
#   powershell -ExecutionPolicy Bypass -File scripts\docker-setup.ps1
# Needs Docker Desktop to be running.

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

function New-Secret {
  $bytes = New-Object byte[] 48
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return ([Convert]::ToBase64String($bytes)) -replace '[+/=]', ''
}

docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host 'Docker is not running. Start Docker Desktop, wait for it to say "Running", then run this again.' -ForegroundColor Red; exit 1 }

if (Test-Path .env) {
  Write-Host '.env already exists, keeping it.'
  # Older .env files from before the database password was added.
  if (-not (Select-String -Path .env -Pattern '^MONGO_ROOT_PASSWORD=' -Quiet)) {
    Add-Content -Encoding ascii .env "MONGO_ROOT_PASSWORD=$(New-Secret)"
    Write-Host 'Added a database password to .env.'
  }
  # Older .env files from before the demo account was made automatically.
  if (-not (Select-String -Path .env -Pattern '^DEMO_PASSWORD=.{8,}' -Quiet)) {
    Add-Content -Encoding ascii .env "DEMO_PASSWORD=Demo-$((New-Secret).Substring(0, 10))"
    Add-Content -Encoding ascii .env 'DEMO_AUTO_SEED=true'
    Write-Host 'Added a demo account password to .env.'
  }
} else {
  $lines = @(
    "JWT_ACCESS_SECRET=$(New-Secret)",
    "AI_SERVICE_KEY=$(New-Secret)",
    "MONGO_ROOT_PASSWORD=$(New-Secret)",
    'CLIENT_ORIGIN=http://localhost:8080',
    'COOKIE_SECURE=false',
    'DEMO_EMAIL=demo@gutgenome.local',
    'VITE_DEMO_EMAIL=demo@gutgenome.local',
    "DEMO_PASSWORD=Demo-$((New-Secret).Substring(0, 10))",
    'DEMO_AUTO_SEED=true'
  )
  # ASCII keeps PowerShell from adding a byte-order mark, which would break the first line.
  $lines | Set-Content -Encoding ascii .env
  Write-Host 'Created .env with new random secrets.'
}

Write-Host 'Building and starting GutGenome. The first build takes several minutes...'
docker compose up --build -d --wait
if ($LASTEXITCODE -ne 0) { Write-Host 'Something failed to start. Run "docker compose logs" to see why.' -ForegroundColor Red; exit 1 }

# The API builds the synthetic demo account by itself on start-up (DEMO_AUTO_SEED=true).
$demoEmail = ((Select-String -Path .env -Pattern '^DEMO_EMAIL=(.*)$').Matches.Groups[1].Value)
if (-not $demoEmail) { $demoEmail = 'demo@gutgenome.local' }
$demoPassword = ((Select-String -Path .env -Pattern '^DEMO_PASSWORD=(.*)$').Matches.Groups[1].Value)

Write-Host ''
Write-Host 'GutGenome is running at http://localhost:8080' -ForegroundColor Green
Write-Host "Demo login: $demoEmail  /  $demoPassword   (also stored in .env)"
Write-Host 'Visitors can also press "Try the demo" on the home page for a private copy that deletes itself after a day.'
Write-Host 'Stop it with:  docker compose down      (your data stays in a Docker volume)'
Start-Process 'http://localhost:8080'
