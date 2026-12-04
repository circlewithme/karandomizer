@echo off
chcp 65001 >nul
title Refaire mes musiques - Kararoulette
cd /d "%~dp0"

set PY=python
where python >nul 2>nul || set PY=py

echo.
echo Reprise de toutes les chansons de la liste, meme si le fichier est deja la.
echo.
%PY% "%~dp0telecharger-liste.py" -Refaire %*
echo.
pause
