@echo off
REM Downloads Whisper Base English into public\models. Safe to run again.
setlocal enabledelayedexpansion
cd /d "%~dp0"
set "BASE=https://huggingface.co/onnx-community/whisper-base.en/resolve/main"
set "DEST=public\models\onnx-community\whisper-base.en"

for %%F in (
  config.json generation_config.json preprocessor_config.json
  tokenizer.json tokenizer_config.json
  onnx/encoder_model_quantized.onnx onnx/decoder_model_merged_quantized.onnx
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
