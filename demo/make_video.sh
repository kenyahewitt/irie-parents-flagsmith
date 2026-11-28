#!/usr/bin/env bash
# Builds demo/demo.mp4 (1920x1080, 30 fps, silent AAC track for upload compatibility) from demo/slides.
set -euo pipefail
cd "$(dirname "$0")"
ffmpeg -y -loglevel error -f concat -safe 0 -i slides/list.txt -f lavfi -i anullsrc=r=48000:cl=stereo \
  -vf "fps=30,format=yuv420p" -c:v libx264 -preset medium -crf 20 -c:a aac -t "$(cat slides/total_seconds)" -movflags +faststart demo.mp4
ffprobe -v error -show_entries format=duration -of default=nk=1:nw=1 demo.mp4
