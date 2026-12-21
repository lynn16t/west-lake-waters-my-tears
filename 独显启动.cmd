@echo off
setlocal
cd /d "%~dp0"
node scripts/launch-discrete.mjs
if errorlevel 1 pause
