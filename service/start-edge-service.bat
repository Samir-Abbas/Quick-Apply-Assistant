@echo off
cd /d "%~dp0"
if not exist .env (
  echo Missing service\.env. Copy .env.example to .env and add your API key first.
  pause
  exit /b 1
)
node server.mjs
pause
