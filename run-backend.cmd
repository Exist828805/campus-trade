@echo off
setlocal
cd /d "%~dp0backend"
if exist "%~dp0ai-config.cmd" call "%~dp0ai-config.cmd"
call mvn spring-boot:run
exit /b %errorlevel%
