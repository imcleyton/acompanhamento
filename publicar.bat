@echo off
title Publicar Acompanhamento
cd /d "%~dp0"

where git >nul 2>nul
if errorlevel 1 goto semgit

git status --short > "%TEMP%\acomp_status.txt"
for %%A in ("%TEMP%\acomp_status.txt") do if %%~zA==0 goto semmudanca

echo Arquivos que mudaram desde a ultima publicacao:
echo.
type "%TEMP%\acomp_status.txt"
echo.
set "MSG="
set /p "MSG=Descreva a mudanca em poucas palavras (Enter para usar Atualizacao): "
if not defined MSG set "MSG=Atualizacao"
set "MSG=%MSG:"=%"

git add -A
git commit -m "%MSG%"
if errorlevel 1 goto erro

echo.
echo Enviando para o GitHub...
git push
if errorlevel 1 goto erro

echo.
echo Pronto. A Vercel publica sozinha; em cerca de 1 minuto o site esta atualizado.
echo Acompanhe em vercel.com, aba Deployments (fica "Ready" quando terminar).
pause
exit /b 0

:semmudanca
echo Nada novo para publicar: nenhum arquivo mudou desde a ultima publicacao.
pause
exit /b 0

:semgit
echo O Git nao foi encontrado. Feche esta janela, abra o Windows de novo ou reinstale o Git.
pause
exit /b 1

:erro
echo.
echo Algo deu errado. Copie as mensagens acima e envie ao Claude.
pause
exit /b 1
