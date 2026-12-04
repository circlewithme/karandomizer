@echo off
chcp 65001 >nul
title Telecharger mes musiques - Kararoulette
cd /d "%~dp0"

set PY=python
where python >nul 2>nul || set PY=py

echo.
%PY% "%~dp0telecharger-liste.py" %*
echo.
pause
