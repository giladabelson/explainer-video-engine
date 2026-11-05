#!/usr/bin/env bash
# processes names in queue.txt one by one; marks done in done.txt
cd "$(dirname "$0")"
while true; do
  n=$(grep -vxF -f <(cat done.txt 2>/dev/null; echo __none__) queue.txt | head -1)
  [ -z "$n" ] && break
  echo "=== $n $(date +%T)" >> queue.log
  bash eng/make.sh "$n" >> "logs_$n.txt" 2>&1; echo "exit $? $n $(date +%T)" >> queue.log
  echo "$n" >> done.txt
done
echo "queue empty $(date +%T)" >> queue.log
