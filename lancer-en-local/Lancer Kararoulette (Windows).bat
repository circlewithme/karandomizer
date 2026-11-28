@echo off
title Kararoulette (local)
REM Lance Kararoulette sur cet ordinateur : double-cliquez sur ce fichier.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0lancer-en-local\serveur.ps1"
if errorlevel 1 pause
