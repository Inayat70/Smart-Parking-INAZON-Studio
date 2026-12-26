@echo off
setlocal
cd /d "%~dp0"

echo Checking required tools...
where cmake >nul 2>nul
if errorlevel 1 (
  echo ERROR: CMake was not found. Install CMake and add it to PATH.
  goto failed
)
where g++ >nul 2>nul
if errorlevel 1 (
  echo ERROR: g++ was not found. Install MinGW-w64 and add its bin folder to PATH.
  echo Example PATH entry: C:\mingw64\bin
  goto failed
)
where mingw32-make >nul 2>nul
if errorlevel 1 (
  echo ERROR: mingw32-make was not found. Install the MinGW-w64 make tool and add its bin folder to PATH.
  goto failed
)

rem Remove an old CMake cache created with a different generator (for example NMake).
if exist "backend\build\CMakeCache.txt" del /q "backend\build\CMakeCache.txt"
if exist "backend\build\CMakeFiles" rmdir /s /q "backend\build\CMakeFiles"

echo.
echo [1/2] Configuring C++ backend with MinGW Makefiles...
cmake -S backend -B backend/build -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_COMPILER=gcc -DCMAKE_CXX_COMPILER=g++
if errorlevel 1 goto failed

echo.
echo [2/2] Building C++ backend...
cmake --build backend/build --config Release
if errorlevel 1 goto failed

if not exist "backend\build\parking_server.exe" (
  echo ERROR: parking_server.exe was not found after building.
  goto failed
)

echo.
echo Starting C++ API at http://localhost:8080
echo Keep this window open while using the website.
echo.
"backend\build\parking_server.exe"
goto end

:failed
echo.
echo Backend could not be built or started. Check the messages above.
echo Make sure MinGW-w64, g++, mingw32-make, and CMake are installed and in PATH.
pause
exit /b 1

:end
endlocal
