@echo off
chcp 65001 >nul
title PTIT EduCloud VOD - Khoi dong He thong
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-all.ps1"
echo.
echo Dang mo trinh duyet tai http://localhost:8080 ...
start "" "http://localhost:8080"
pause
