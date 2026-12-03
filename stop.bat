@echo off
chcp 65001 >nul
title PTIT EduCloud VOD - Dung He thong
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-all.ps1"
echo.
pause
