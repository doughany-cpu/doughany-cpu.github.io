#!/usr/bin/env bash
# One-time setup: Python packages + two free, offline models (downloaded from GitHub releases).
#   Kokoro TTS v1.0 (narration voice)           ~350 MB
#   Depth Anything V2 Small, ONNX (depth maps)  ~100 MB
# Models go to $DFMW_MODELS (default ~/.cache/doughan-free-movie).
set -euo pipefail
MODELS="${DFMW_MODELS:-$HOME/.cache/doughan-free-movie}"
mkdir -p "$MODELS"

command -v ffmpeg >/dev/null || { echo "ffmpeg is required: install it (apt install ffmpeg / brew install ffmpeg)"; exit 1; }

python3 -m pip install --quiet numpy pillow scipy soundfile onnxruntime opencv-python-headless kokoro-onnx

fetch() {  # url dest
  if [ -s "$2" ]; then echo "have $(basename "$2")"; return; fi
  echo "downloading $(basename "$2") ..."
  curl -fL --retry 3 -o "$2.part" "$1" && mv "$2.part" "$2"
}
fetch https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx "$MODELS/kokoro-v1.0.onnx"
fetch https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin  "$MODELS/voices-v1.0.bin"
fetch https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits_dynamic.onnx "$MODELS/depth_anything_v2_vits.onnx"

python3 - <<'EOF'
import cv2, onnxruntime, soundfile, scipy, kokoro_onnx
print('setup ok: opencv', cv2.__version__, '| onnxruntime', onnxruntime.__version__)
EOF
