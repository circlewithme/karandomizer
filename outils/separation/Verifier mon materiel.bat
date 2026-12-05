@echo off
chcp 65001 >nul
title Verifier mon materiel - Kararoulette
cd /d "%~dp0"

set PY=python
where python >nul 2>nul || set PY=py

echo.
echo ===== Carte graphique vue par Windows =====
powershell -NoProfile -Command "Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name }" 2>nul
echo.
echo ===== Python =====
%PY% --version 2>&1
echo.
echo ===== Programmes installes =====
%PY% -m pip show audio-separator onnxruntime onnxruntime-directml onnxruntime-gpu 2>nul | findstr /B /C:"Name:" /C:"Version:"
echo.
echo ===== Moteurs de calcul que Python voit =====
%PY% -c "import onnxruntime as o; print('version', o.__version__); print('moteurs', o.get_available_providers())" 2>&1
echo.
echo ===== Ce que voit le programme de separation =====
%PY% -c "import sys; sys.argv=['audio-separator','--env_info']; from audio_separator.utils.cli import main; main()" 2>&1
echo.
echo Copiez tout ce texte (ou une capture) et envoyez-le.
echo.
pause
