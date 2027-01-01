# PIVEXA TECHNOLOGIES — PostgreSQL Restore & Verification Drill Script
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$TargetDatabaseUrl = $env:RESTORE_DATABASE_URL
)

if (-not (Test-Path $BackupFile)) {
  Write-Error "Backup file not found: $BackupFile"
  exit 1
}

if (-not $TargetDatabaseUrl) {
  Write-Error "Specify -TargetDatabaseUrl or set RESTORE_DATABASE_URL (use a staging/verification DB, never overwrite prod blindly)."
  exit 1
}

Write-Output "Restoring $BackupFile into verification target..."
pg_restore --clean --if-exists --no-owner --dbname="$TargetDatabaseUrl" "$BackupFile"

if ($LASTEXITCODE -ne 0) {
  Write-Error "pg_restore failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

Write-Output "Verifying restored table count..."
psql "$TargetDatabaseUrl" -c "SELECT count(*) AS restored_tables FROM information_schema.tables WHERE table_schema = 'public';"
Write-Output "Restore drill completed successfully."
