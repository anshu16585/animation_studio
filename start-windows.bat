@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 22 or later is required. Install it from https://nodejs.org and try again. & pause & exit /b 1)
if not exist node_modules (
  echo Installing dependencies, this happens only once...
  call npm install || (pause & exit /b 1)
)
call npm start
pause
