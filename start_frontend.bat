@echo off
setlocal
cd /d "%~dp0frontend"

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js was not found. Install the LTS version of Node.js.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing frontend packages for the first run...
  call npm install
  if errorlevel 1 (
    echo ERROR: npm install failed.
    pause
    exit /b 1
  )
)

echo Starting React + Vite at http://localhost:5173
echo Keep this window open while using the website.
echo.
call npm run dev
endlocal
