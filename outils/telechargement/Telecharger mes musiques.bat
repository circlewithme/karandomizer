@echo off
chcp 65001 >nul
title Telecharger mes musiques - Kararoulette
cd /d "%~dp0"
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0telecharger-liste.ps1" %*
echo.
pause
