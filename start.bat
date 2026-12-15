@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==========================================
echo   SilsilahKu - One-Click Launcher
echo ==========================================

:: 1. Ensure .env files exist
if not exist "backend\.env" (
  if exist "backend\.env.example" copy /y "backend\.env.example" "backend\.env" >nul
)
if not exist "frontend\.env" (
  if exist "frontend\.env.example" copy /y "frontend\.env.example" "frontend\.env" >nul
)

:: 2. Install dependencies if missing
if not exist "backend\node_modules" (
  echo [1/5] Installing backend dependencies...
  call npm install --prefix backend
  if errorlevel 1 goto :error
)
if not exist "frontend\node_modules" (
  echo [1/5] Installing frontend dependencies...
  call npm install --prefix frontend
  if errorlevel 1 goto :error
)

:: 3. Start PostgreSQL container
echo [2/5] Starting PostgreSQL ^(Docker^)...
docker compose up -d
if errorlevel 1 goto :error

echo Waiting for PostgreSQL to be ready...
set /a tries=0
:wait_pg
docker compose exec -T postgres pg_isready -U silsilahku -d silsilahku >nul 2>&1
if not errorlevel 1 goto :pg_ready
set /a tries+=1
if %tries% geq 30 (
  echo PostgreSQL failed to become ready in time.
  goto :error
)
timeout /t 1 /nobreak >nul
goto :wait_pg

:pg_ready
:: 4. Run Prisma migrations and seed only if DB is empty
echo [3/5] Checking database migrations...
pushd backend
if not exist "node_modules\.prisma\client" (
  call npx prisma generate
  if errorlevel 1 (
    popd
    goto :error
  )
)
call npx prisma migrate deploy
if errorlevel 1 (
  popd
  goto :error
)

node -e "const { PrismaClient } = require('@prisma/client'); const p = new PrismaClient(); p.tree.count().then(c => process.exit(c === 0 ? 10 : 0)).catch(() => process.exit(1));" >nul 2>&1
if %errorlevel%==10 (
  echo Seeding initial 3-generation family tree...
  call npm run prisma:seed
  if errorlevel 1 (
    popd
    goto :error
  )
)
popd

:: 5. Start Backend & Frontend in dedicated windows
echo [4/5] Starting Backend API ^(http://localhost:3000/api^)...
start "SilsilahKu Backend" /D "%~dp0backend" cmd /k "npm run start:dev"

echo [5/5] Starting Frontend UI ^(http://localhost:5173^)...
start "SilsilahKu Frontend" /D "%~dp0frontend" cmd /k "npm run dev"

echo Waiting for Backend and Frontend to be ready...
powershell -NoProfile -Command "$deadline = (Get-Date).AddSeconds(45); while ((Get-Date) -lt $deadline) { try { $b = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:3000/api/trees' -TimeoutSec 2; $f = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:5173' -TimeoutSec 2; if ($b.StatusCode -eq 200 -and $f.StatusCode -eq 200) { break } } catch {}; Start-Sleep -Milliseconds 700 }"

echo Opening http://localhost:5173 ...
start "" "http://localhost:5173"
echo.
echo SilsilahKu is running! Close the Backend/Frontend windows to stop.
exit /b 0

:error
echo.
echo [ERROR] Failed to start SilsilahKu. Check Docker Desktop and logs above.
pause
exit /b 1
