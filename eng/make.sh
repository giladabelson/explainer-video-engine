#!/usr/bin/env bash
# make.sh - full pipeline for one video. Run from /home/claude/g2/video:
#   bash eng/make.sh <name> [poster_s]          full build: tts -> audio -> render -> post -> mux -> poster -> qa
#   bash eng/make.sh <name> --stills 1,8,15     tts + PNG stills only (check before the long render)
# env: WORKERS (default 2), SKIP_RENDER=1 (reuse build/frames), NO_VO=1 (silent mode, see tts.py)
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="${1:?usage: bash eng/make.sh <name> [poster_s | --stills t1,t2]}"
VD="videos/$NAME"; B="$VD/build"; O="$VD/out"
mkdir -p "$B" "$O"
[ -f "$VD/script.json" ] && [ -f "$VD/scene.js" ] || { echo "need $VD/script.json and $VD/scene.js"; exit 1; }

echo "== tts"; python3 eng/tts.py "$VD"
if [ "${2:-}" = "--stills" ]; then
  node eng/render.js "$NAME" --stills "${3:?times}"; exit 0
fi
POSTER="${2:-}"
echo "== audio"; python3 eng/audio.py "$VD"
if [ "${SKIP_RENDER:-0}" != "1" ]; then
  echo "== render"; node eng/render.js "$NAME" --workers "${WORKERS:-2}"
fi
DUR=$(python3 -c "import json;print(json.load(open('$VD/timing.json'))['duration'])")

# post-pass: glow computed in gbrp (screen blend of blurred highlights), vignette, light grain
POST_DEFAULT="format=gbrp,split=2[a][b];[b]curves=all='0/0 0.45/0 1/1',gblur=sigma=22[g];[a][g]blend=all_mode=screen:all_opacity=0.55,vignette=angle=PI/4.6,noise=c0s=5:c1s=5:c2s=5:allf=t,format=yuv420p"
# a video's theme.json may pick "post": "clean" (UI screenshots, sharp text: no glow, light vignette, no grain:
# temporal grain makes small text shimmer) and "encode": {"crf": 18, "maxrate": "6M", "preset": "slow"}
POST="$POST_DEFAULT"
if [ -f "$VD/theme.json" ] && [ "$(python3 -c "import json;print(json.load(open('$VD/theme.json')).get('post','default'))")" = "clean" ]; then
  POST="vignette=angle=PI/9,format=yuv420p"
fi
ENC="-preset veryfast -crf 23 -maxrate 3.2M -bufsize 6M"
if [ -f "$VD/theme.json" ]; then
  ENC=$(python3 -c "import json;e=json.load(open('$VD/theme.json')).get('encode');print(f\"-preset {e.get('preset','medium')} -crf {e.get('crf',23)} -maxrate {e.get('maxrate','3.2M')} -bufsize {e.get('bufsize','8M')}\" + (f\" -tune {e['tune']}\" if e.get('tune') else '') + (f\" -x264-params {e['x264']}\" if e.get('x264') else '') if e else '$ENC')")
fi
echo "== post + mux"
ffmpeg -v error -stats -y -framerate 30 -i "$B/frames/f_%05d.jpg" -i "$B/mix.wav" \
  -filter_complex "[0:v]$POST[v]" -map "[v]" -map 1:a \
  -c:v libx264 $ENC -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 160k -t "$DUR" -movflags +faststart "$O/$NAME.mp4"

[ -z "$POSTER" ] && POSTER=$(python3 -c "import json;t=json.load(open('$VD/timing.json'));b=[x for x in t['beats'] if x['kind'] in('result','picture')] or t['beats'];print(round(b[0]['start']+b[0]['dur']*0.6,2))")
ffmpeg -v error -y -ss "$POSTER" -i "$O/$NAME.mp4" -frames:v 1 -q:v 3 "$O/$NAME.jpg"
echo "== qa"; python3 eng/qa.py "$VD"
echo "done: $O/$NAME.mp4"
