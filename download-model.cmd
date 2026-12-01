@echo off
REM Downloads the Kokoro model into public\models. Safe to run again.
setlocal enabledelayedexpansion
cd /d "%~dp0"
set "BASE=https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main"
set "DEST=public\models\onnx-community\Kokoro-82M-v1.0-ONNX"

for %%F in (
  config.json tokenizer.json tokenizer_config.json onnx/model_quantized.onnx
  voices/af_heart.bin voices/af_bella.bin voices/af_nicole.bin
  voices/am_michael.bin voices/am_fenrir.bin voices/am_puck.bin
  voices/bf_emma.bin voices/bm_george.bin voices/bm_fable.bin
) do (
  REM URLs need "/" but Windows commands such as move need "\".
  set "REL=%%F"
  set "OUT=%DEST%\!REL:/=\!"
  if exist "!OUT!" (
    echo Already have %%F
  ) else (
    echo Downloading %%F
    curl.exe -L --fail --retry 3 --create-dirs -o "!OUT!.part" "%BASE%/%%F" || goto :failed
    move /y "!OUT!.part" "!OUT!" >nul || goto :failed
  )
)
echo.
echo All files are ready in %DEST%
pause
exit /b 0

:failed
echo.
echo Download failed. Read the message above, then run this file again.
pause
exit /b 1
