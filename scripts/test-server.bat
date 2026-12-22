@echo off
cd /d "%~dp0"
echo ========================================================
echo   Clinic Server Diagnostics
echo ========================================================
echo.

set PORT=4010
set NODE_ENV=production
set MONGODB_URI=mongodb://127.0.0.1:27017/clinic-dr-amr
set JWT_ACCESS_SECRET=clinic_dramr_access_secret_key_1234567890abcdef9876543210dramr
set JWT_REFRESH_SECRET=clinic_dramr_refresh_secret_key_1234567890abcdef9876543210dramr
set JWT_ACCESS_TTL=2592000
set JWT_REFRESH_TTL=5184000
set LOCAL_STORAGE_PATH=D:/ClinicDrAmrData/uploads
set STORAGE_DRIVER=local

echo [1] Checking Node version:
"%~dp0resources\bin\node.exe" -v
if %errorlevel% neq 0 (
    echo [ERROR] Failed to run resources\bin\node.exe!
    goto :keep_open
)
echo [OK] Node is working!
echo.

echo [2] Starting Backend Server directly:
"%~dp0resources\bin\node.exe" "%~dp0resources\server\server.js"

:keep_open
echo.
echo ========================================================
echo   [!] The window is locked and will NOT close.
echo   Read the error message printed above.
echo ========================================================
cmd /k
