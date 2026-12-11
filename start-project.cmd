@echo off
setlocal
cd /d "%~dp0"
start "Campus Trade backend" cmd /k run-backend.cmd
start "Campus Trade frontend" cmd /k run-frontend.cmd
