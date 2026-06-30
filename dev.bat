@echo off
chcp 65001 >nul 2>&1
cd /d "%~dp0"

if not exist ".env" (
  echo [ERROR] .env 파일이 없습니다.
  echo         copy .env.sample .env 후 API 키를 입력하세요.
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js가 설치되어 있지 않습니다.
  exit /b 1
)

if not exist "node_modules" (
  echo npm install 실행 중...
  call npm.cmd install
  if errorlevel 1 exit /b 1
)

for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000" ^| findstr "LISTENING"') do (
  echo [INFO] 포트 3000 사용 중 ^(PID %%p^) — 이전 서버를 종료합니다.
  taskkill /PID %%p /F >nul 2>&1
)

echo.
echo ========================================
echo  방산 리서치 아카이브 — 로컬 개발
echo ========================================
echo   http://localhost:3000
echo   .env 파일이 자동 로드됩니다.
echo   종료: Ctrl+C
echo.

node scripts\local-dev.js
