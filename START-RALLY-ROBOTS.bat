@echo off
cd /d "%~dp0"
if not exist server.js (echo Put this file in the rally-robots folder, next to server.js. & pause & exit /b 1)
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org & pause & exit /b 1)
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":3000 .*LISTENING"') do (
  tasklist /FI "PID eq %%P" | findstr /i "node.exe" >nul && (echo Closing old Node.js server, PID %%P & taskkill /PID %%P /F)
)
if not exist node_modules\qrcode (
  echo Installing dependencies. This needs internet the first time...
  call npm install || (echo Install failed. Read the error above. & pause & exit /b 1)
)
node server.js --open
echo Server stopped.
pause
