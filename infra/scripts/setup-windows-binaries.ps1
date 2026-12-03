# ==============================================================================
# Script tai tu dong MinIO Server (ban Full Web Console), MinIO Client (mc) va Nginx
# Chay khong can Docker - Phuc vu che do Dual-Mode tren Windows
# ==============================================================================
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$BinDir = Join-Path $RootDir ".bin"
New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

$MinioExe = Join-Path $BinDir "minio.exe"
$McExe = Join-Path $BinDir "mc.exe"
$NginxDir = Join-Path $BinDir "nginx"
$NginxExe = Join-Path $NginxDir "nginx.exe"

# Pin ban RELEASE.2025-04-22T22-12-26Z (Ban chinh thuc day du giao dien Admin Web Console nhat)
$MinioUrl = "https://github.com/minio/minio/releases/download/RELEASE.2025-04-22T22-12-26Z/minio.windows-amd64.RELEASE.2025-04-22T22-12-26Z.exe"
$McUrl    = "https://github.com/minio/mc/releases/download/RELEASE.2025-08-13T08-35-41Z/mc.windows-amd64.RELEASE.2025-08-13T08-35-41Z.exe"
$NginxUrl = "https://nginx.org/download/nginx-1.26.3.zip"

if (-not (Test-Path $MinioExe)) {
    Write-Host "[1/3] Dang tai MinIO Server (RELEASE.2025-04-22 Full Console)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $MinioUrl -OutFile $MinioExe
    Write-Host "  -> Da tai xong minio.exe" -ForegroundColor Green
} else {
    Write-Host "[1/3] minio.exe da san sang." -ForegroundColor Green
}

if (-not (Test-Path $McExe)) {
    Write-Host "[2/3] Dang tai MinIO Client (mc.exe)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $McUrl -OutFile $McExe
    Write-Host "  -> Da tai xong mc.exe" -ForegroundColor Green
} else {
    Write-Host "[2/3] mc.exe da san sang." -ForegroundColor Green
}

if (-not (Test-Path $NginxExe)) {
    Write-Host "[3/3] Dang tai Nginx Edge Gateway (nginx-1.26.3)..." -ForegroundColor Cyan
    $ZipPath = Join-Path $BinDir "nginx.zip"
    Invoke-WebRequest -Uri $NginxUrl -OutFile $ZipPath
    Expand-Archive -Path $ZipPath -DestinationPath $BinDir -Force
    if (Test-Path $NginxDir) { Remove-Item -Recurse -Force $NginxDir }
    Rename-Item -Path (Join-Path $BinDir "nginx-1.26.3") -NewName "nginx"
    Remove-Item -Force $ZipPath
    Write-Host "  -> Da giai nen xong nginx.exe" -ForegroundColor Green
} else {
    Write-Host "[3/3] nginx.exe da san sang." -ForegroundColor Green
}

Write-Host "`n=== Kiem tra phien ban Ha tang ===" -ForegroundColor Yellow
& $MinioExe --version
& $McExe --version
& $NginxExe -v
