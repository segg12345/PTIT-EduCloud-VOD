# ==============================================================================
# DUNG TOAN BO HA TANG DAM MAY CUC BO TREN WINDOWS
# ==============================================================================
$RootDir  = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$NginxDir = Join-Path $RootDir ".bin\nginx"
$NginxExe = Join-Path $NginxDir "nginx.exe"

Write-Host "Dang dung Nginx Edge Gateway..." -ForegroundColor Yellow
if (Test-Path $NginxExe) {
    Start-Process -FilePath $NginxExe -WorkingDirectory $NginxDir -ArgumentList @("-s", "stop") -WindowStyle Hidden -ErrorAction SilentlyContinue
}
Get-Process -Name "nginx" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

Write-Host "Dang dung cac tien trinh MinIO Cluster & Backup..." -ForegroundColor Yellow
Get-Process -Name "minio" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

Write-Host "Da dung xong ha tang MinIO va Nginx." -ForegroundColor Green
