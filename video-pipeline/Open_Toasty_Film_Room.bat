@echo off
title Toasty FC Film Room
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo First-time setup: creating Python virtual environment...
    python -m venv .venv
    .venv\Scripts\pip.exe install -e ".[dev]"
)

echo Starting Toasty FC Film Room at http://127.0.0.1:8765 ...
start "" "http://127.0.0.1:8765"
.venv\Scripts\toasty-film.exe review
pause
