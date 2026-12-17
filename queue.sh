#!/usr/bin/env bash
# queue.sh: render every name listed in queue.txt (one per line) that has no out/<name>.mp4 yet. Re-reads the list after each video.
cd "$(dirname "$0")"
while :; do
  N=""
  while read -r n; do [ -z "$n" ] && continue; [ -f "videos/$n/out/$n.mp4" ] || { N="$n"; break; }; done < queue.txt
  [ -z "$N" ] && { echo "queue empty"; break; }
  echo "=== $(date +%T) render $N"
  bash eng/make.sh "$N" > "videos/$N/build/make.log" 2>&1; rc=$?
  echo "=== $(date +%T) done $N rc=$rc $(grep -o 'QA [A-Z]*.*' videos/$N/build/make.log | head -1)"
  [ $rc -ne 0 ] && [ ! -f "videos/$N/out/$N.mp4" ] && { echo "failed $N"; echo "$N" >> queue.failed; sed -i "/^$N\$/d" queue.txt; }
done
