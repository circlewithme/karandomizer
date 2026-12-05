@echo off
chcp 65001 >nul
title Tout preparer - Kararoulette
cd /d "%~dp0"

set PY=python
where python >nul 2>nul || set PY=py

echo.
%PY% "%~dp0tout-preparer.py" %*
echo.
pause
