#!/usr/bin/env bash
# Mux picture + mix into the deliverables. Run from the project folder.
#   <Title>_1080p.mp4        high quality master, -16 LUFS (YouTube)
#   <Title>_1080p_small.mp4  two-pass, sized to fit TARGET_MB (default 95 MB) for sharing/upload limits
set -euo pipefail
TITLE=$(python3 -c "import sys,os,importlib; sys.path.insert(0,'.'); T=importlib.import_module(os.environ.get('DFMW_TIMELINE','timeline')); print(getattr(T,'TITLE','Film').replace(' ','_'))")
TARGET_MB="${TARGET_MB:-95}"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 build/picture.mp4)
# video kbps = target size minus 160 kbps audio, with 5% headroom
VK=$(python3 -c "print(int(($TARGET_MB*8*1024*0.95)/$DUR - 160))")

ffmpeg -y -loglevel error -i build/picture.mp4 -i build/mix.wav -map 0:v -map 1:a \
  -c:v libx264 -preset slow -crf 20 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -tune film \
  -af "loudnorm=I=-16:TP=-1.5:LRA=11" -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest "${TITLE}_1080p.mp4"

# hqdn3d removes film grain first: grain is what makes these files hard to compress
ffmpeg -y -loglevel error -i build/picture.mp4 -vf hqdn3d=2:2:4:4 -c:v libx264 -preset slow -b:v ${VK}k \
  -pass 1 -passlogfile build/x264pass -an -f mp4 /dev/null
ffmpeg -y -loglevel error -i build/picture.mp4 -i "${TITLE}_1080p.mp4" -map 0:v -map 1:a -vf hqdn3d=2:2:4:4 \
  -c:v libx264 -preset slow -b:v ${VK}k -maxrate $((VK*2))k -bufsize $((VK*4))k -pass 2 -passlogfile build/x264pass \
  -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "${TITLE}_1080p_small.mp4"

for f in "${TITLE}_1080p.mp4" "${TITLE}_1080p_small.mp4"; do
  echo "$f  $(du -h "$f" | cut -f1)  $(ffprobe -v error -show_entries stream=width,height -of csv=p=0:s=x "$f" | head -1)"
done
ffmpeg -hide_banner -i "${TITLE}_1080p.mp4" -af ebur128 -f null - 2>&1 | grep -A3 Summary | grep "I:"
