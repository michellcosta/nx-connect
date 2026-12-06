@echo off
cd /d "%~dp0"
echo ========================================================
echo       Gerando pacote .ipk do NX Connect para LG webOS
echo ========================================================
echo [1/2] Compilando e transpilando para Chromium 38 (webOS 3.x+)...
call npm run build
if errorlevel 1 (
  echo.
  echo A compilacao falhou. Veja a mensagem acima.
  pause
  exit /b 1
)
echo.
echo [2/2] Empacotando com ares-package...
npx -p @webosose/ares-cli ares-package ./nx-connect-webos -o . ^
  -e worker -e dist -e .git -e "*.py" -e __pycache__ -e "*.md" -e empacotar.sh ^
  -e src -e .gitignore
if errorlevel 1 (
  echo.
  echo A geracao do IPK falhou. Veja a mensagem acima.
  pause
  exit /b 1
)
echo.
echo Pacote gerado com sucesso na pasta raiz!
for /f "delims=" %%F in ('dir /b com.nxconnect.tv_*_all.ipk') do (
  for /f "tokens=2 delims=_" %%V in ("%%F") do move /y "%%F" "nxconnect.tv_%%V.ipk" >nul
)
dir /b nxconnect.tv_*.ipk
pause
