@echo off
cd /d "%~dp0"
where node >/dev/null 2>/dev/null || (echo Instale o Node.js primeiro: https://nodejs.org & pause & exit /b)
echo Instalando...
call npm install --omit=dev
echo.
echo Pronto! Agora rode "1 - Fazer login.bat".
pause
