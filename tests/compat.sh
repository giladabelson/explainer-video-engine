#!/usr/bin/env bash
# Backward-compatibility check for engine changes.
#   bash tests/compat.sh baseline <dir>   record timing.json, mix.wav, stills and 6 s of frames from existing videos
#   bash tests/compat.sh check <dir>      rebuild the same artifacts and require byte-identical output
# Existing videos have no theme.json and no "voice": "none", so every new code path must stay inert for them.
set -euo pipefail
cd "$(dirname "$0")/.."
MODE="${1:?baseline|check}"; DIR="$(mkdir -p "${2:?dir}" && cd "$2" && pwd)"
OUT="$DIR/$MODE"; rm -rf "$OUT"; mkdir -p "$OUT"
VIDEOS="${VIDEOS:-rocket bh lensing}"
for v in $VIDEOS; do
  python3 eng/tts.py "videos/$v" ${FORCE_TTS:+--force} >/dev/null
  node eng/render.js "$v" --stills 3,20,45,70,95 --out "$OUT/$v-stills" >/dev/null
  python3 eng/audio.py "videos/$v" >/dev/null
  cp "videos/$v/timing.json" "$OUT/$v-timing.json"; cp "videos/$v/build/mix.wav" "$OUT/$v-mix.wav"
done
first=${VIDEOS%% *}
node eng/render.js "$first" --from 0 --to 6 --workers 2 >/dev/null
mkdir -p "$OUT/$first-frames"; cp videos/$first/build/frames/*.jpg "$OUT/$first-frames/"
(cd "$OUT" && find . -type f | sort | xargs sha256sum) > "$DIR/$MODE.sha256"
echo "$MODE: $(wc -l < "$DIR/$MODE.sha256") files hashed -> $DIR/$MODE.sha256"
if [ "$MODE" = check ]; then
  if diff <(sed 's#  \./#  #' "$DIR/baseline.sha256") <(sed 's#  \./#  #' "$DIR/check.sha256") >/dev/null; then
    echo "COMPAT PASS: every artifact is byte-identical to the baseline"
  else
    echo "COMPAT FAIL:"; diff "$DIR/baseline.sha256" "$DIR/check.sha256" | head -20; exit 1
  fi
fi
