#!/usr/bin/env bash
# make.sh - full pipeline for one video. Run from the repo root:
#   bash eng/make.sh <name> [poster_s]          full build: tts -> audio -> render -> post -> mux -> poster -> qa
#   bash eng/make.sh <name> --stills 1,8,15     tts + PNG stills only (check before the long render)
#   bash eng/make.sh <name> --review            tts + scene lint + auto stills + brightness + contact sheet, ONE verdict line
#   bash eng/make.sh <name> --budget 600 [poster_s]   stop the render cleanly after 600 s: exit 3 = INCOMPLETE, rerun to continue
# env: WORKERS (default 2), SKIP_RENDER=1 (reuse build/frames), BUDGET=<s> (same as --budget)
# The render resumes: frames already in build/frames are kept while script, scene and engine are unchanged.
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
if [ "${2:-}" = "--review" ]; then   # tts + scene lint + stills at auto times + brightness table + contact sheet (~1 min)
  rm -f "$B/lint.json"
  node eng/render.js "$NAME" --lint || true
  node eng/render.js "$NAME" --stills auto > "$B/stills.log" 2>&1 || { tail -5 "$B/stills.log"; exit 1; }
  python3 eng/review.py "$VD"; exit $?
fi
POSTER="${2:-}"; BUDGET="${BUDGET:-}"
if [ "${2:-}" = "--budget" ]; then BUDGET="${3:?seconds}"; POSTER="${4:-}"; fi
echo "== audio"; python3 eng/audio.py "$VD"
if [ "${SKIP_RENDER:-0}" != "1" ]; then
  echo "== render"; RC=0
  node eng/render.js "$NAME" --workers "${WORKERS:-2}" ${BUDGET:+--budget "$BUDGET"} || RC=$?
  if [ "$RC" -eq 3 ]; then echo "INCOMPLETE: render budget used up, frames kept. Rerun the same command to continue (no post/mux yet)."; exit 3; fi
  [ "$RC" -eq 0 ] || exit "$RC"
fi
DUR=$(python3 -c "import json;print(json.load(open('$VD/timing.json'))['duration'])")
# frame count must match the audio (a stale or partial frames dir would silently give a short/frozen video)
NF=$(ls "$B/frames" | wc -l); WANT=$(python3 -c "import math;print(math.ceil($DUR*30))")
[ "$NF" -ge "$WANT" ] || { echo "ERROR: $NF frames in $B/frames but $WANT needed for ${DUR}s (re-run without SKIP_RENDER)"; exit 1; }

# post-pass: glow computed in gbrp (screen blend of blurred highlights), vignette, light grain
POST="format=gbrp,split=2[a][b];[b]curves=all='0/0 0.45/0 1/1',gblur=sigma=22[g];[a][g]blend=all_mode=screen:all_opacity=0.55,vignette=angle=PI/4.6,noise=c0s=5:c1s=5:c2s=5:allf=t,format=yuv420p"
echo "== post + mux"
# two halves encoded in parallel (one ffmpeg only uses ~1.5 of 2 cores), then concat + mux audio
NF=$(ls "$B/frames" | wc -l); H=$(( (NF + 1) / 2 )); rm -f "$B"/part*.mp4
ENC="-c:v libx264 -preset veryfast -crf 23 -maxrate 3.2M -bufsize 6M -pix_fmt yuv420p -r 30"
ffmpeg -v error -y -framerate 30 -start_number 0   -i "$B/frames/f_%05d.jpg" -frames:v $H -filter_complex "[0:v]$POST[v]" -map "[v]" $ENC "$B/part0.mp4" &
P1=$!
ffmpeg -v error -y -framerate 30 -start_number $H -i "$B/frames/f_%05d.jpg" -filter_complex "[0:v]$POST[v]" -map "[v]" $ENC "$B/part1.mp4"
wait $P1
printf "file 'part0.mp4'\nfile 'part1.mp4'\n" > "$B/parts.txt"
ffmpeg -v error -y -f concat -i "$B/parts.txt" -i "$B/mix.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -t "$DUR" -movflags +faststart "$O/$NAME.mp4"

# size guard: re-encode the video (audio copied) with rising crf until the file is < MAXMB (default 14.5 MB)
MAXB=$(python3 -c "print(int(${MAXMB:-14.5}*1e6))"); CRF=23
while [ "$(stat -c %s "$O/$NAME.mp4")" -gt "$MAXB" ] && [ "$CRF" -lt 40 ]; do
  CRF=$((CRF+3)); echo "== size $(stat -c %s "$O/$NAME.mp4") > $MAXB, re-encode crf $CRF"
  ffmpeg -v error -y -i "$O/$NAME.mp4" -c:v libx264 -preset veryfast -crf $CRF -maxrate 3.2M -bufsize 6M -pix_fmt yuv420p -c:a copy -movflags +faststart "$O/.re.mp4" && mv "$O/.re.mp4" "$O/$NAME.mp4"
done

[ -z "$POSTER" ] && POSTER=$(python3 -c "import json;t=json.load(open('$VD/timing.json'));b=[x for x in t['beats'] if x['kind'] in('result','picture')] or t['beats'];print(round(b[0]['start']+b[0]['dur']*0.6,2))")
ffmpeg -v error -y -ss "$POSTER" -i "$O/$NAME.mp4" -frames:v 1 -q:v 3 "$O/$NAME.jpg"
echo "== qa"; python3 eng/qa.py "$VD"
echo "done: $O/$NAME.mp4"
