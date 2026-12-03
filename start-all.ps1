# ==============================================================================
# KHOI CHAY TOAN BO HE THONG PTIT EDUCLOUD VOD (1-CLICK LAUNCHER TREN WINDOWS)
# Bao gom:
#  - MinIO Primary 4-Drive Cluster (:9000 / Console :9001)
#  - MinIO Disaster Recovery Backup (:9010 / Console :9011)
#  - Backend API Replica #1 + FFmpeg HLS AES-128 Worker (:4001)
#  - Backend API Replica #2 (:4002)
#  - Nginx Edge Load Balancer + HLS CDN Proxy Cache (:8080)
#  - React Frontend Website (:5173 & qua Nginx :8080)
# ==============================================================================
$ErrorActionPreference = "Stop"

$RootDir = $PSScriptRoot
$LogDir  = Join-Path $RootDir ".logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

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

# 1. Khoi chay Ha tang MinIO Cluster + Backup + Nginx
& (Join-Path $RootDir "infra\scripts\start-infra-windows.ps1")

$BackendDir  = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"

# Dam bao backend da build dist/server.js
if (-not (Test-Path (Join-Path $BackendDir "dist\server.js"))) {
    Write-Host "[Backend] Dang bien dich TypeScript..." -ForegroundColor Cyan
    Push-Location $BackendDir
    npm run build
    Pop-Location
}

# 2. Khoi chay Backend API Replica #1 (:4001 + Embedded FFmpeg Worker)
if (-not (Test-TcpPort 4001)) {
    Write-Host "[Backend #1] Khoi chay api-node-1 (:4001) + FFmpeg HLS AES-128 Worker..." -ForegroundColor Cyan
    $env:PORT = "4001"
    $env:INSTANCE_ID = "api-node-1"
    $env:ENABLE_EMBEDDED_WORKER = "true"
    $env:CDN_BASE_URL = "/hls"
    Start-Process -FilePath "node" `
        -ArgumentList @("dist/server.js") `
        -WorkingDirectory $BackendDir `
        -RedirectStandardOutput (Join-Path $LogDir "api-node-1.out.log") `
        -RedirectStandardError  (Join-Path $LogDir "api-node-1.err.log") `
        -WindowStyle Hidden
} else {
    Write-Host "[Backend #1] api-node-1 (:4001) dang chay." -ForegroundColor Green
}

# 3. Khoi chay Backend API Replica #2 (:4002 - Phuc vu Nginx Load Balancing)
if (-not (Test-TcpPort 4002)) {
    Write-Host "[Backend #2] Khoi chay api-node-2 (:4002) phia sau Nginx Load Balancer..." -ForegroundColor Cyan
    $env:PORT = "4002"
    $env:INSTANCE_ID = "api-node-2"
    $env:ENABLE_EMBEDDED_WORKER = "false"
    $env:CDN_BASE_URL = "/hls"
    Start-Process -FilePath "node" `
        -ArgumentList @("dist/server.js") `
        -WorkingDirectory $BackendDir `
        -RedirectStandardOutput (Join-Path $LogDir "api-node-2.out.log") `
        -RedirectStandardError  (Join-Path $LogDir "api-node-2.err.log") `
        -WindowStyle Hidden
} else {
    Write-Host "[Backend #2] api-node-2 (:4002) dang chay." -ForegroundColor Green
}

# 4. Khoi chay React Vite Frontend (:5173)
if (-not (Test-TcpPort 5173)) {
    Write-Host "[Frontend] Khoi chay Website PTIT EduCloud VOD (:5173)..." -ForegroundColor Cyan
    $ViteBin = Join-Path $FrontendDir "node_modules\vite\bin\vite.js"
    Start-Process -FilePath "node" `
        -ArgumentList @($ViteBin, "--port", "5173", "--host") `
        -WorkingDirectory $FrontendDir `
        -RedirectStandardOutput (Join-Path $LogDir "frontend.out.log") `
        -RedirectStandardError  (Join-Path $LogDir "frontend.err.log") `
        -WindowStyle Hidden
} else {
    Write-Host "[Frontend] Website (:5173) dang chay." -ForegroundColor Green
}

# Cho tat ca dich vu san sang
for ($i = 0; $i -lt 20; $i++) {
    if ((Test-TcpPort 4001) -and (Test-TcpPort 4002) -and (Test-TcpPort 5173)) { break }
    Start-Sleep -Milliseconds 500
}

Write-Host "`n======================================================================" -ForegroundColor Green
Write-Host " HE THONG PTIT EDUCLOUD VOD DA KHOI DONG HOAN TAT!" -ForegroundColor Green
Write-Host " -> Website (Qua Nginx Gateway) : http://localhost:8080" -ForegroundColor Yellow
Write-Host " -> Website (Vite Dev Server)   : http://localhost:5173" -ForegroundColor White
Write-Host " -> MinIO Primary Web Console   : http://localhost:9001 (minioadmin / MinioCloud@2026!)" -ForegroundColor White
Write-Host " -> MinIO Backup DR Console     : http://localhost:9011 (backupadmin / BackupCloud@2026!)" -ForegroundColor White
Write-Host "======================================================================" -ForegroundColor Green
