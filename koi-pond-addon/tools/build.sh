#!/bin/sh
# Regenerates every file, checks them, and packs dist/KoiPond.mcaddon. Needs Python with numpy and Pillow, and Node for the test.
# Icons are only redrawn by tools/render_icons.cjs, which needs Playwright.
set -e
cd "$(dirname "$0")"
for f in gen_koi gen_bag gen_pack check; do python3 $f.py; done
cd .. && node test/looks.mjs && node test/school.mjs && mkdir -p dist && python3 - <<'PY'
import os, zipfile
with zipfile.ZipFile('dist/KoiPond.mcaddon', 'w', zipfile.ZIP_DEFLATED) as z:
    for src, name in (('behavior_pack', 'KoiPond_BP'), ('resource_pack', 'KoiPond_RP')):
        for d, dirs, files in os.walk(src):
            dirs.sort()
            for f in sorted(files): z.write(os.path.join(d, f), os.path.join(name, os.path.relpath(os.path.join(d, f), src)))
print('dist/KoiPond.mcaddon', os.path.getsize('dist/KoiPond.mcaddon') // 1024, 'KB')
PY
