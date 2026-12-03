# ==============================================================================
# KICH BAN SAO LUU TU DONG DU LIEU & VIDEO HLS (CLI / Task Scheduler - Cau 2)
# ==============================================================================
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$McExe   = Join-Path $RootDir ".bin\mc.exe"
$McCfg   = Join-Path $RootDir ".data\mc-config"

Write-Host "=== [1/2] Dong bo Bucket HLS & System Backups tu MinIO Chinh (:9000) -> MinIO DR (:9010) ===" -ForegroundColor Cyan
& $McExe --config-dir $McCfg mirror --overwrite primary/hls-videos drbackup/hls-videos
& $McExe --config-dir $McCfg mirror --overwrite primary/system-backups drbackup/system-backups

Write-Host "`n=== [2/2] Kiem tra dung luong tren Cum Sao luu DR ===" -ForegroundColor Cyan
& $McExe --config-dir $McCfg du drbackup/hls-videos
& $McExe --config-dir $McCfg du drbackup/system-backups

Write-Host "`n[HOAN TAT] Du lieu da duoc nhan ban an toan sang Node MinIO Backup DR!" -ForegroundColor Green
