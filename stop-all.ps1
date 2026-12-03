# ==============================================================================
# DUNG TOAN BO HE THONG PTIT EDUCLOUD VOD
# ==============================================================================
$RootDir = $PSScriptRoot

Write-Host "Dang dung cac cong dich vu Node.js (4001, 4002, 5173)..." -ForegroundColor Yellow
foreach ($port in @(4001, 4002, 5173)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
        }
    }
}

& (Join-Path $RootDir "infra\scripts\stop-infra-windows.ps1")
Write-Host "Da tat toan bo he thong PTIT EduCloud VOD." -ForegroundColor Green
