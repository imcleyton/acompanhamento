@echo off
title Acompanhamento 2027
cd /d "%~dp0"

where node >nul 2>nul
if not errorlevel 1 goto temnode

set "NODEDIR=%USERPROFILE%\Downloads\node-v26.15.0-win-x64\node-v26.15.0-win-x64"
if not exist "%NODEDIR%\node.exe" goto semnode
set "PATH=%NODEDIR%;%PATH%"
goto temnode

:semnode
echo Node.js nao foi encontrado.
echo Instale o Node.js LTS em nodejs.org e abra este arquivo de novo.
pause
exit /b 1

:temnode
if exist node_modules\.bin\next.cmd if exist node_modules\@supabase\ssr\package.json goto iniciar
echo Instalando dependencias. Na primeira vez leva alguns minutos...
call npm install
if errorlevel 1 goto erroinstall
goto iniciar

:erroinstall
echo.
echo A instalacao falhou. Copie as mensagens acima e envie ao Claude.
pause
exit /b 1

:iniciar
echo.
echo Iniciando o app. O navegador abre sozinho em alguns segundos.
echo Para encerrar, feche esta janela ou tecle Ctrl+C.
start "" /min cmd /c "ping -n 12 127.0.0.1 >nul & start http://localhost:3000"
call npm run dev
pause
