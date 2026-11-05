#!/usr/bin/env bash
# One-time setup in a fresh container. Run from the repo root: bash setup.sh
set -e
cd "$(dirname "$0")/eng"
npm install --silent
pip install -q kokoro-onnx soundfile --break-system-packages
mkdir -p models
B=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -s models/kokoro-v1.0.onnx ] || curl -sSL -o models/kokoro-v1.0.onnx $B/kokoro-v1.0.onnx
[ -s models/voices-v1.0.bin ] || curl -sSL -o models/voices-v1.0.bin $B/voices-v1.0.bin
ls -la models
echo "setup done. Chrome: /usr/bin/google-chrome (override with CHROME=)"
