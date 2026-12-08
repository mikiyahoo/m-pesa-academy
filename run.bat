@echo off
rem Starts M-PESA Academy locally: the main app (http://localhost:5173) and Academy Lite (http://localhost:5180).
rem Double-click it, or run "run.bat" from this folder. Close the two server windows to stop.
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

rem First run (or after a fresh clone): install the packages. Academy Lite uses the same ones.
if not exist "node_modules" (
  echo Installing packages, this takes a minute the first time...
  call npm install
  if errorlevel 1 (
    echo npm install failed. See the messages above.
    pause
    exit /b 1
  )
)

echo Starting M-PESA Academy on http://localhost:5173
start "M-PESA Academy" cmd /k npm run dev

echo Starting Academy Lite on http://localhost:5180
start "Academy Lite" cmd /k npm --prefix academy-lite run dev

rem Give the servers a few seconds, then open both in the browser.
timeout /t 5 /nobreak >nul
start "" http://localhost:5173
start "" http://localhost:5180

endlocal
