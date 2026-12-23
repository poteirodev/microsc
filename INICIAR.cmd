@echo off
setlocal
cd /d "%~dp0"
title Micro SC - MySQL
where node >nul 2>&1
if errorlevel 1 goto falta
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24 ? 0 : 1)"
if errorlevel 1 goto falta
if not exist "node_modules\.bin\next.cmd" (
  call npm ci
  if errorlevel 1 goto error
)
if not exist ".env" (
  echo Para MySQL instalado manualmente, configura .env primero. Ver README.md.
  choice /M "Preparar MySQL local con Docker Desktop"
  if errorlevel 2 exit /b 0
  goto docker
)
findstr /B "MICRO_DOCKER=1" .env >nul
if errorlevel 1 goto base
:docker
call npm run db:docker
if errorlevel 1 goto error
:base
if exist "data\micro.sqlite" if not exist "data\mysql-ok" (
  echo Existe una base SQLite anterior. Para conservarla en MySQL, lee la seccion de importacion del README antes de inicializar.
  choice /M "Continuar sin importar"
  if errorlevel 2 exit /b 0
)
call npm run db:init
if errorlevel 1 goto error
if not exist data mkdir data
echo ok>data\mysql-ok
call npm run build
if errorlevel 1 goto error
echo Micro SC - Abri http://127.0.0.1:3000 cuando aparezca Ready.
echo Mantene abierta esta ventana.
call npm start
if errorlevel 1 goto error
exit /b
:falta
echo Se necesita Node.js 24 o superior. Descargalo de https://nodejs.org/
pause
exit /b 1
:error
echo No se pudo iniciar. Revisa el mensaje anterior y el README.md.
pause
exit /b 1
