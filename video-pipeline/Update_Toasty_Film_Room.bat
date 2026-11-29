@echo off
title Update Toasty FC Film Room
cd /d "%~dp0.."

echo Pulling latest updates from GitHub (main)...
git checkout -- video-pipeline/.env.example 2>nul
git pull origin main

cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    python -m venv .venv
)
echo Updating dependencies...
.venv\Scripts\pip.exe install -q -e ".[dev]"

echo.
echo Update complete! You can now double-click Open_Toasty_Film_Room.bat.
pause
