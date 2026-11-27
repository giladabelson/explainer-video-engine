#!/usr/bin/env bash
# processes names in queue.txt one by one; marks done in done.txt, failures in failed.txt
cd "$(dirname "$0")"
while true; do
  n=$(grep -v '^[[:space:]]*$' queue.txt | grep -vxF -f <(cat done.txt failed.txt 2>/dev/null; echo __none__) | head -1)
  [ -z "$n" ] && break
  echo "=== $n $(date +%T)" >> queue.log
  if bash eng/make.sh "$n" >> "logs_$n.txt" 2>&1; then
    echo "ok $n $(date +%T)" >> queue.log; echo "$n" >> done.txt
  else
    echo "FAILED $n $(date +%T) (see logs_$n.txt)" >> queue.log; echo "$n" >> failed.txt
  fi
done
echo "queue empty $(date +%T)" >> queue.log
