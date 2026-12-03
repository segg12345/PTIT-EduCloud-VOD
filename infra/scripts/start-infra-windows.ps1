# ==============================================================================
# KHOI CHAY HA TANG DAM MAY CUC BO TREN WINDOWS (MinIO Cluster + Backup + Nginx)
# ==============================================================================
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$BinDir  = Join-Path $RootDir ".bin"
$DataDir = Join-Path $RootDir ".data"
$LogDir  = Join-Path $RootDir ".logs"

New-Item -ItemType Directory -Force -Path $DataDir, $LogDir | Out-Null

$MinioExe = Join-Path $BinDir "minio.exe"
$McExe    = Join-Path $BinDir "mc.exe"
$NginxDir = Join-Path $BinDir "nginx"
$NginxExe = Join-Path $NginxDir "nginx.exe"

if (-not (Test-Path $MinioExe) -or -not (Test-Path $McExe) -or -not (Test-Path $NginxExe)) {
    & (Join-Path $PSScriptRoot "setup-windows-binaries.ps1")
}

function Test-TcpPort([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        $wait = $iar.AsyncWaitHandle.WaitOne(400, $false)
        if ($wait -and $client.Connected) { $client.Close(); return $true }
    } catch {}
    $client.Close()
    return $false
}

# 1. Khoi chay Cum MinIO Chinh (4 o dia ao -> Erasure Coding Reed-Solomon)
if (-not (Test-TcpPort 9000)) {
    Write-Host "[1/4] Khoi chay MinIO Primary Cluster (4-drive Erasure Coding) tai :9000 / Console :9001..." -ForegroundColor Cyan
    $Disk1 = Join-Path $DataDir "minio-primary\disk1"
    $Disk2 = Join-Path $DataDir "minio-primary\disk2"
    $Disk3 = Join-Path $DataDir "minio-primary\disk3"
    $Disk4 = Join-Path $DataDir "minio-primary\disk4"
    New-Item -ItemType Directory -Force -Path $Disk1, $Disk2, $Disk3, $Disk4 | Out-Null

    $env:MINIO_ROOT_USER = "minioadmin"
    $env:MINIO_ROOT_PASSWORD = "MinioCloud@2026!"
    $env:MINIO_API_CORS_ALLOW_ORIGIN = "*"
    $env:MINIO_BROWSER_REDIRECT_URL = "http://localhost:9001"

    Start-Process -FilePath $MinioExe `
        -ArgumentList @("server", $Disk1, $Disk2, $Disk3, $Disk4, "--address", "127.0.0.1:9000", "--console-address", "127.0.0.1:9001") `
        -RedirectStandardOutput (Join-Path $LogDir "minio-primary.out.log") `
        -RedirectStandardError  (Join-Path $LogDir "minio-primary.err.log") `
        -WindowStyle Hidden
} else {
    Write-Host "[1/4] MinIO Primary (:9000) dang chay." -ForegroundColor Green
}

# 2. Khoi chay MinIO Backup Replica (:9010 / Console :9011)
if (-not (Test-TcpPort 9010)) {
    Write-Host "[2/4] Khoi chay MinIO Backup Node (Disaster Recovery) tai :9010 / Console :9011..." -ForegroundColor Cyan
    $BackupDisk = Join-Path $DataDir "minio-backup"
    New-Item -ItemType Directory -Force -Path $BackupDisk | Out-Null

    $env:MINIO_ROOT_USER = "backupadmin"
    $env:MINIO_ROOT_PASSWORD = "BackupCloud@2026!"
    $env:MINIO_BROWSER_REDIRECT_URL = "http://localhost:9011"

    Start-Process -FilePath $MinioExe `
        -ArgumentList @("server", $BackupDisk, "--address", "127.0.0.1:9010", "--console-address", "127.0.0.1:9011") `
        -RedirectStandardOutput (Join-Path $LogDir "minio-backup.out.log") `
        -RedirectStandardError  (Join-Path $LogDir "minio-backup.err.log") `
        -WindowStyle Hidden
} else {
    Write-Host "[2/4] MinIO Backup (:9010) dang chay." -ForegroundColor Green
}

# Cho MinIO san sang
for ($i = 0; $i -lt 25; $i++) {
    if ((Test-TcpPort 9000) -and (Test-TcpPort 9010)) { break }
    Start-Sleep -Milliseconds 500
}

if (-not (Test-TcpPort 9000)) {
    Write-Host "Canh bao: Kiem tra log MinIO Primary:" -ForegroundColor Red
    Get-Content (Join-Path $LogDir "minio-primary.err.log") -Tail 20 -ErrorAction SilentlyContinue
    throw "MinIO Primary khong khoi dong duoc tren cong 9000!"
}

# 3. Khoi tao Buckets, Versioning va Policy bang mc.exe
Write-Host "[3/4] Cau hinh Buckets, Versioning va Access Policy qua MinIO Client (mc)..." -ForegroundColor Cyan
$McConfigDir = Join-Path $DataDir "mc-config"
New-Item -ItemType Directory -Force -Path $McConfigDir | Out-Null

& $McExe --config-dir $McConfigDir alias set primary http://127.0.0.1:9000 "minioadmin" "MinioCloud@2026!" | Out-Null
& $McExe --config-dir $McConfigDir alias set drbackup http://127.0.0.1:9010 "backupadmin" "BackupCloud@2026!" | Out-Null

& $McExe --config-dir $McConfigDir mb --ignore-existing primary/raw-videos | Out-Null
& $McExe --config-dir $McConfigDir mb --ignore-existing primary/hls-videos | Out-Null
& $McExe --config-dir $McConfigDir mb --ignore-existing primary/system-backups | Out-Null

& $McExe --config-dir $McConfigDir version enable primary/hls-videos | Out-Null
& $McExe --config-dir $McConfigDir version enable primary/system-backups | Out-Null

& $McExe --config-dir $McConfigDir anonymous set none primary/raw-videos | Out-Null
& $McExe --config-dir $McConfigDir anonymous set none primary/system-backups | Out-Null
& $McExe --config-dir $McConfigDir anonymous set download primary/hls-videos | Out-Null

& $McExe --config-dir $McConfigDir mb --ignore-existing drbackup/hls-videos | Out-Null
& $McExe --config-dir $McConfigDir mb --ignore-existing drbackup/system-backups | Out-Null
& $McExe --config-dir $McConfigDir anonymous set download drbackup/hls-videos | Out-Null

# 4. Khoi chay Nginx Edge Gateway (:8080 - Load Balancer + HLS Proxy Cache)
$CacheDir = (Join-Path $DataDir "nginx-cache") -replace '\\', '/'
$FrontendDist = (Join-Path $RootDir "frontend\dist") -replace '\\', '/'
New-Item -ItemType Directory -Force -Path (Join-Path $DataDir "nginx-cache") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $NginxDir "temp") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $NginxDir "logs") | Out-Null

$TemplateConf = Get-Content (Join-Path $RootDir "infra\nginx\nginx.win.template.conf") -Raw
$RenderedConf = $TemplateConf.Replace("__CACHE_DIR__", $CacheDir).Replace("__FRONTEND_DIST__", $FrontendDist)
Set-Content -Path (Join-Path $NginxDir "conf\nginx.conf") -Value $RenderedConf -Encoding ASCII

if (-not (Test-TcpPort 8080)) {
    Write-Host "[4/4] Khoi chay Nginx Edge Gateway (Load Balancer + HLS Cache) tai :8080..." -ForegroundColor Cyan
    Start-Process -FilePath $NginxExe -WorkingDirectory $NginxDir -WindowStyle Hidden
    Start-Sleep -Seconds 1
} else {
    Write-Host "[4/4] Reload cau hinh Nginx Edge Gateway (:8080)..." -ForegroundColor Cyan
    Start-Process -FilePath $NginxExe -WorkingDirectory $NginxDir -ArgumentList @("-s", "reload") -WindowStyle Hidden -Wait
}

Write-Host "`n================================================================" -ForegroundColor Green
Write-Host " HA TANG DAM MAY DA SAN SANG HOAT DONG!" -ForegroundColor Green
Write-Host " - Nginx Edge Gateway (LB + CDN Cache): http://localhost:8080" -ForegroundColor White
Write-Host " - MinIO Primary API / Console        : http://localhost:9000 | http://localhost:9001" -ForegroundColor White
Write-Host " - MinIO Backup DR API / Console      : http://localhost:9010 | http://localhost:9011" -ForegroundColor White
Write-Host "================================================================" -ForegroundColor Green
