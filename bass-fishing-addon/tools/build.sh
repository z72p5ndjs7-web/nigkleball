#!/bin/sh
# Regenerates every file, checks them, and packs dist/BassFishing.mcaddon. Needs Node, and Python with numpy and Pillow.
# Icons are only redrawn by tools/render_icons.js, which needs Playwright.
set -e
cd "$(dirname "$0")"
python3 gen_fish.py largemouth_bass; python3 gen_fish.py smallmouth_bass; python3 gen_fish.py rainbow_trout; python3 gen_fish.py bluegill
for k in brown_trout peacock_bass golden_dorado golden_mahseer; do python3 gen_fish.py $k; done      # models only so far, see preview.html
for f in gen_bait gen_boat gen_well gen_tackle gen_fx gen_pack check; do python3 $f.py; done
cd .. && mkdir -p dist && python3 - <<'PY'
import os, zipfile
with zipfile.ZipFile('dist/BassFishing.mcaddon', 'w', zipfile.ZIP_DEFLATED) as z:
    for src, name in (('behavior_pack', 'BassFishing_BP'), ('resource_pack', 'BassFishing_RP')):
        for d, dirs, files in os.walk(src):
            dirs.sort()
            for f in sorted(files): z.write(os.path.join(d, f), os.path.join(name, os.path.relpath(os.path.join(d, f), src)))
print('dist/BassFishing.mcaddon', os.path.getsize('dist/BassFishing.mcaddon') // 1024, 'KB')
PY
