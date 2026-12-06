#!/usr/bin/env bash
# Synthesizes the soundtrack from cues.js and muxes it onto the silent render, normalized to
# -14 LUFS / -1 dBTP in two passes. Usage: finish.sh  (run after render.sh made the silent cut)
set -euo pipefail
cd "$(dirname "$0")"
python3 -I synth.py cues.js soundtrack.wav
stats=$(ffmpeg -hide_banner -nostats -i soundtrack.wav -af loudnorm=I=-14:TP=-1:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { python3 -c "import json,sys; print(json.loads(sys.argv[1])[sys.argv[2]])" "$stats" "$1"; }
ln="loudnorm=I=-14:TP=-1:LRA=11:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true"
ffmpeg -hide_banner -loglevel error -y -i t3projects-launch-silent.mp4 -i soundtrack.wav \
  -map 0:v -map 1:a -c:v copy -af "$ln" -ar 48000 -c:a aac -b:a 256k -shortest \
  -movflags +faststart t3projects-launch.mp4
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of compact t3projects-launch.mp4
ffmpeg -hide_banner -nostats -i t3projects-launch.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
