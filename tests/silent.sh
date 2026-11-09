#!/usr/bin/env bash
# Silent-mode tests: lint (reading pace, dashes, durations), timing, local fonts, no subtitles,
# soft music at -16 LUFS, intentional holds exempt from freeze QA, and turning the voice back on.
set -euo pipefail
cd "$(dirname "$0")/.."
V=zz-silent-test; VD=videos/$V; rm -rf "$VD"; mkdir -p "$VD"; cp tests/fixtures/silent/* "$VD/"
trap 'rm -rf "$VD"' EXIT
ok() { echo "PASS $1"; }; bad() { echo "FAIL $1"; exit 1; }
py() { python3 -c "$1"; }
lint() { python3 eng/tts.py $VD --lint-only 2>&1 || true; }

python3 eng/tts.py $VD --lint-only | grep -q "lint ok (silent" && ok "lint: good script passes"
# too fast to read twice: 6 words on screen for 2 s (needs 0.4*6+1 = 3.4 s)
py "import json;s=json.load(open('$VD/script.json'));s['beats'][0]['sentences'][0]['end']=2.5;json.dump(s,open('$VD/bad.json','w'))"
cp $VD/script.json $VD/good.json; cp $VD/bad.json $VD/script.json
lint | grep -q "on screen 2.0s < 3.4s" && ok "lint: reading pace enforced" || bad "reading pace"
py "import json;s=json.load(open('$VD/good.json'));s['beats'][0]['sentences'][0]['show']='Every year — someone leaves.';json.dump(s,open('$VD/script.json','w'))"
lint | grep -q "em/en dash" && ok "lint: em dash rejected" || bad "dash"
py "import json;s=json.load(open('$VD/good.json'));del s['beats'][1]['duration'];json.dump(s,open('$VD/script.json','w'))"
lint | grep -q 'needs "duration"' && ok "lint: missing duration rejected" || bad "duration"
cp $VD/good.json $VD/script.json

python3 eng/tts.py $VD >/dev/null
py "
import json;t=json.load(open('$VD/timing.json'))
assert t['voice']=='none' and t['subtitles'] is False and t['duration']==8.5, t['duration']
assert t['beats'][1]['start']==4.0 and t['holds']==[[4.5,8.5]], t['holds']
assert t['sentences'][1]['show'].startswith('Labot')
assert not __import__('os').path.exists('$VD/build/narration.wav')
" && ok "timing: durations, holds, no narration"

node eng/render.js $V --stills 2,6 >/dev/null 2>$VD/err.txt || { cat $VD/err.txt; bad "render"; }
ok "render: theme fonts loaded (checkFonts would throw otherwise)"
py "
from PIL import Image, ImageStat
im=Image.open('$VD/build/stills/s_002.00.png').convert('RGB')
bg=im.getpixel((20,20)); assert bg==(15,17,23), bg  # theme background #0f1117
sub=im.crop((210,900,1710,1040)).convert('L'); assert ImageStat.Stat(sub).extrema[0][1]<40, 'subtitle area not empty'
" && ok "stills: theme background, no burned subtitles"

NO_VO=1 bash eng/make.sh $V 6 >$VD/make.txt 2>&1 || { tail -30 $VD/make.txt; bad "make"; }
py "
import json;q=json.load(open('$VD/out/qa.json'))
assert q['pass'], q['fails']; assert abs(q['lufs']+16)<=1 and q['freezes']==[], q
print('   qa:', {k:q[k] for k in ('duration','size_mb','brightness_mean','lufs','tail_db','freezes')})
" && ok "full build: qa passes, the 4 s still hold is exempt, LUFS -16"

# same video with the hold removed must FAIL the freeze check (proves the exemption is what passed it)
py "
import json;s=json.load(open('$VD/script.json'));del s['beats'][1]['stillOk'];json.dump(s,open('$VD/script.json','w'))"
python3 eng/tts.py $VD >/dev/null; python3 eng/qa.py $VD >/dev/null && bad "freeze not detected" || ok "qa: freeze without stillOk is caught"
cp $VD/good.json $VD/script.json

# voice later = a flag: switch "voice" off "none" and the same script goes through Kokoro
py "
import json;s=json.load(open('$VD/script.json'));s.pop('voice');json.dump(s,open('$VD/script.json','w'))"
python3 eng/tts.py $VD --force >/dev/null
py "
import json,os;t=json.load(open('$VD/timing.json'))
assert 'voice' not in t and os.path.exists('$VD/build/narration.wav')
assert t['beats'][1]['dur']>=4.5-0.01, t['beats'][1]['dur']
print('   vo timing:', [(b['id'],b['start'],b['dur']) for b in t['beats']])
" && ok "voice on: Kokoro narration built, beat durations kept as minimums"
echo "ALL SILENT-MODE TESTS PASSED"
