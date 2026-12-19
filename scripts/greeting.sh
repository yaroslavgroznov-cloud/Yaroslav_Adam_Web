#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
dir=$(mktemp -d)
trap 'rm -f "$dir/render"; rmdir "$dir"' EXIT
g++ -std=c++17 -O3 scripts/greeting.cpp -o "$dir/render"
ffmpeg -v error -i public/img/adam-800.jpg -f rawvideo -pix_fmt rgb24 - | "$dir/render" |
  ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s 800x1000 -r 30 -i - -an -c:v libx264 -crf 15 -preset medium -pix_fmt yuv420p -movflags +faststart public/img/adam-greeting-v1.mp4
