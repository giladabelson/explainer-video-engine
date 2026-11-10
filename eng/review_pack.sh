#!/usr/bin/env bash
# Review pack for agent panels: contact sheets + full frames + an on-screen-text timeline.
# usage: bash eng/review_pack.sh <video.mp4> <outdir> [step_s=0.5]
set -euo pipefail
V=$1; O=$2; STEP=${3:-0.5}
rm -rf "$O"; mkdir -p "$O/f"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
FPS=$(python3 -c "print(1/$STEP)")
# timestamped frames (960 px wide) for sheets
ffmpeg -v error -i "$V" -vf "fps=$FPS,scale=960:-2,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf:text='%{pts\:hms}':x=12:y=12:fontsize=26:fontcolor=yellow:box=1:boxcolor=black@0.7" "$O/f/s_%04d.jpg"
# 4x3 contact sheets
ffmpeg -v error -pattern_type glob -i "$O/f/s_*.jpg" -vf "tile=4x3:padding=6:color=black" -q:v 3 "$O/sheet_%02d.jpg"
rm -rf "$O/f"
# full-res frames every 1.5 s for detail checks
mkdir -p "$O/full"
python3 - "$DUR" "$O" "$V" <<'PY'
import sys, subprocess
d, o, v = float(sys.argv[1]), sys.argv[2], sys.argv[3]
t = 0.25
while t < d:
    subprocess.run(['ffmpeg','-v','error','-ss',f'{t:.2f}','-i',v,'-frames:v','1','-q:v','2',f'{o}/full/t_{t:05.2f}.jpg'], check=True); t += 1.5
PY
echo "duration $DUR s; $(ls $O/sheet_*.jpg | wc -l) sheets; $(ls $O/full | wc -l) full frames in $O"
