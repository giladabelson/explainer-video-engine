#!/usr/bin/env bash
# make.sh - full pipeline for one video. Run from the repo root (the folder that holds eng/ and videos/):
#   bash eng/make.sh <name> [poster_s]          full build: tts -> audio -> render -> post -> mux -> poster -> qa
#   bash eng/make.sh <name> --stills 1,8,15     tts + PNG stills only
#   bash eng/make.sh <name> --review            tts + auto stills (beat starts and middles) + brightness + one contact sheet + verdict
# env: WORKERS (default 2), SKIP_RENDER=1 (reuse build/frames), AA (MSAA 1/0, default 1), CRF (default 23)
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="${1:?usage: bash eng/make.sh <name> [poster_s | --stills t1,t2 | --review]}"
VD="videos/$NAME"; B="$VD/build"; O="$VD/out"
mkdir -p "$B" "$O"
[ -f "$VD/script.json" ] && [ -f "$VD/scene.js" ] || { echo "need $VD/script.json and $VD/scene.js"; exit 1; }

echo "== tts"; python3 eng/tts.py "$VD"
if [ "${2:-}" = "--stills" ]; then
  node eng/render.js "$NAME" --stills "${3:?times}"; exit 0
fi
if [ "${2:-}" = "--review" ]; then
  TIMES=$(python3 -c "
import json;t=json.load(open('$VD/timing.json'));ts=[]
for b in t['beats']: ts += [round(b['start']+min(1.2,b['dur']*0.3),2), round(b['start']+b['dur']*0.7,2)]
print(','.join(str(x) for x in ts))")
  rm -rf "$B/stills"; node eng/render.js "$NAME" --stills "$TIMES" > "$B/review.log" 2>&1 || { cat "$B/review.log"; echo "REVIEW FAIL: render error"; exit 1; }
  grep -q "^console:" "$B/review.log" && { sed -n '/^console:/,$p' "$B/review.log"; }
  python3 eng/review.py "$VD"; exit $?
fi
POSTER="${2:-}"
echo "== audio"; python3 eng/audio.py "$VD"
if [ "${SKIP_RENDER:-0}" != "1" ]; then
  echo "== render"; node eng/render.js "$NAME" --workers "${WORKERS:-2}" --aa "${AA:-1}"
fi
DUR=$(python3 -c "import json;print(json.load(open('$VD/timing.json'))['duration'])")
NF=$(ls "$B/frames" | wc -l); NEED=$(python3 -c "import math;print(math.ceil($DUR*30))")
[ "$NF" -ge "$NEED" ] || { echo "frames incomplete: $NF of $NEED (rerun to resume)"; exit 3; }

# post: soft glow, vignette, very light grain (v2: grain 2, was 5, so text edges do not shimmer)
POST="format=gbrp,split=2[a][b];[b]scale=480:270,curves=all='0/0 0.45/0 1/1',gblur=sigma=5.5,scale=1920:1080[g];[a][g]blend=all_mode=screen:all_opacity=0.55,vignette=angle=PI/4.6,noise=c0s=2:allf=t,format=yuv420p"
CRF=${CRF:-23}
while :; do
  echo "== post + mux (crf $CRF)"
  ffmpeg -v error -stats -y -framerate 30 -i "$B/frames/f_%05d.jpg" -i "$B/mix.wav" \
    -filter_complex "[0:v]$POST[v]" -map "[v]" -map 1:a \
    -c:v libx264 -preset veryfast -tune film -crf $CRF -pix_fmt yuv420p -r 30 \
    -c:a aac -b:a 160k -t "$DUR" -movflags +faststart "$O/$NAME.mp4"
  SZ=$(stat -c %s "$O/$NAME.mp4")
  [ "$SZ" -lt 14500000 ] && break
  CRF=$((CRF+2)); [ $CRF -gt 33 ] && break
done
[ -z "$POSTER" ] && POSTER=$(python3 -c "import json;t=json.load(open('$VD/timing.json'));b=[x for x in t['beats'] if x['kind'] in('result','picture')] or t['beats'];print(round(b[0]['start']+b[0]['dur']*0.6,2))")
ffmpeg -v error -y -ss "$POSTER" -i "$O/$NAME.mp4" -frames:v 1 -q:v 3 "$O/$NAME.jpg"
echo "== qa"; python3 eng/qa.py "$VD" || true
echo "done: $O/$NAME.mp4"
