@echo off
chcp 65001 >nul
title Installer la separation - Kararoulette
cd /d "%~dp0"

set PY=python
where python >nul 2>nul || set PY=py

echo.
echo Installation du programme de separation (une seule fois, plusieurs Go).
echo Laissez la fenetre ouverte, cela peut prendre 10 a 20 minutes.
echo.
%PY% -m pip install --upgrade "audio-separator[dml]"
if errorlevel 1 (
  echo.
  echo Echec avec DirectML. On essaie la version pour processeur (plus lente).
  echo.
  %PY% -m pip install --upgrade "audio-separator[cpu]"
)
echo.
echo Voici ce que le programme a trouve comme materiel :
echo.
%PY% -m audio_separator --env_info
echo.
pause
