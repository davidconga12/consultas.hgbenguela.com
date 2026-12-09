@echo off
rem Liga o Vez neste computador: API (9002), tempo real (8082) e paginas (5180)
set "PATH=%LOCALAPPDATA%\dev-tools\php;%LOCALAPPDATA%\dev-tools\node;%PATH%"
start "Vez - API" /min /d "%~dp0backend" cmd /k php artisan serve --host=127.0.0.1 --port=9002
start "Vez - tempo real" /min /d "%~dp0backend" cmd /k php artisan reverb:start --host=127.0.0.1 --port=8082
start "Vez - paginas" /min /d "%~dp0frontend" cmd /k npx vite --port 5180 --strictPort
timeout /t 6 >nul
start http://localhost:5180
