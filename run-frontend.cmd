@echo off
setlocal
cd /d "%~dp0"

where node.exe >nul 2>&1
if errorlevel 1 (
    echo Node.js was not found. Install Node.js and add it to PATH.
    pause
    exit /b 1
)

node.exe "%~dp0serve-frontend.js" --open
if errorlevel 1 (
    echo The frontend server could not start.
    pause
    exit /b 1
)
