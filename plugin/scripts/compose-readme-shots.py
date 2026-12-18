# Composes the README screenshots (FR-22) from the fixture shots, one set per language:
#   node scripts/ui-stress-test.mjs --readme-shots=<dir>
#   README_SHOTS_DIR=<dir> node scripts/dock-ui-test.mjs
#   python3 scripts/compose-readme-shots.py <dir>   (needs Pillow)
# then copy <dir>/[0-9][0-9]-*.png to assets/screenshots/.
# Every file name carries -zh- or -en-; the Chinese READMEs use only -zh- shots and the English
# ones only -en- shots (checked by scripts/readme-shots-lang.mjs in npm run verify).
# 05-handoff-toast is not produced by either script; it is copied only when handoff-toast-*.png
# is present in <dir>.
import sys, os
from PIL import Image
R = sys.argv[1]
def stack(paths, out, gap=16, pad=16):
    ims=[Image.open(p).convert('RGB') for p in paths]
    bg=ims[0].getpixel((2,2))
    W=max(i.width for i in ims)+2*pad; H=sum(i.height for i in ims)+gap*(len(ims)-1)+2*pad
    c=Image.new('RGB',(W,H),bg); y=pad
    for i in ims: c.paste(i,(pad,y)); y+=i.height+gap
    c.save(out, optimize=True)
def copy(src, out, optional=False):
    if optional and not os.path.exists(src): return
    Image.open(src).save(out, optimize=True)
states=['1-ready','2-running','3-error','5-waiting','7-done','9-unavailable']
for L in ['zh','en']:
    for theme in ['light','dark']:
        # ui-stress-test.mjs
        copy(f'{R}/v3-overlay-{L}-{theme}.png', f'{R}/01-overlay-ledger-{L}-{theme}.png')
        copy(f'{R}/v3-search-{L}-{theme}.png', f'{R}/02-overlay-search-{L}-{theme}.png')
        copy(f'{R}/v3-relay-card-{L}-{theme}.png', f'{R}/03-overlay-relay-{L}-{theme}.png')
        copy(f'{R}/v3-fold-{L}-{theme}.png', f'{R}/04-overlay-fold-{L}-{theme}.png')
        copy(f'{R}/handoff-toast-{L}-{theme}.png', f'{R}/05-handoff-toast-{L}-{theme}.png', optional=True)
    # dock-ui-test.mjs
    for theme,n in [('light','06'),('dark','07')]:
        stack([f'{R}/dock-{L}-{theme}-{s}.png' for s in states], f'{R}/{n}-dock-states-{L}-{theme}.png', gap=4, pad=8)
    copy(f'{R}/settings-ledger-{L}-light.png', f'{R}/11-settings-ledger-{L}-light.png')
    copy(f'{R}/settings-ledger-{L}-dark.png', f'{R}/12-settings-ledger-{L}-dark.png')
    copy(f'{R}/settings-savebar-{L}-light.png', f'{R}/15-settings-savebar-{L}-light.png', optional=True)
    copy(f'{R}/settings-savebar-{L}-dark.png', f'{R}/16-settings-savebar-{L}-dark.png', optional=True)
for f in sorted(os.listdir(R)):
    if f[:2].isdigit(): print(f, Image.open(f'{R}/{f}').size, os.path.getsize(f'{R}/{f}')//1024,'KB')
