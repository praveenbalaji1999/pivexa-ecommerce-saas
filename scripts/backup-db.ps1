# PIVEXA TECHNOLOGIES — PostgreSQL Local/Production Backup Script
param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$OutputDir = ".\backups"
)

if (-not $DatabaseUrl) {
  Write-Error "DATABASE_URL is required."
  exit 1
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $OutputDir "pivexa_backup_$timestamp.dump"

Write-Output "Creating PostgreSQL custom-format backup: $outFile"
pg_dump $DatabaseUrl --format=custom --file=$outFile

if ($LASTEXITCODE -ne 0) {
  Write-Error "pg_dump failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

Write-Output "Backup completed successfully: $outFile"
