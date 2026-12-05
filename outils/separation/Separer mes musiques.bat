@echo off
chcp 65001 >nul
title Separer mes musiques - Kararoulette
cd /d "%~dp0"

set PY=python
where python >nul 2>nul || set PY=py

echo.
%PY% "%~dp0separer-les-musiques.py" %*
echo.
pause
