#!/usr/bin/env python3
"""The live well as it looks with the lid open: a lit tank behind a window in a black hull, and how fish swim in it.

The tank is an entity of its own that a camera looks into; scripts/livewell.js puts it up and takes it away.
Origin: the middle of the tank. The camera is on the +Z side. 16 units = 1 block."""
import math
from plates import *

W, H, BACK, GLASS = 30, 14, -14, 10                                       # half width, half height, back wall, window
M = Model(512, 256, 1.5); M.bone('root', None, [0, 0, 0]); BUBBLES = 7
for i in range(BUBBLES): M.bone(f'bubble{i}', 'root', [0, 0, 0])
def water(top, low, u):                                                   # lighter towards the surface, with slanting rays
    def f(P):
        k = np.clip((H - P[...,1])/(2*H) + (noise(P[...,0]*1.4 + P[...,2]*1.3, P[...,1]*1.4) - .5)*.14, 0, 1); a = P[...,u] + P[...,1]*.35
        ray = np.maximum(0, np.sin(a*.42) + np.sin(a*.17 + 2))*.10*(1 - k); return rgba(mix(mix(solid(k.shape, top), low, k), (233, 255, 255), ray), k >= 0)
    return f
plain = lambda rgb, grain=.1: lambda P: rgba(solid(P.shape[:2], rgb)*(1 + (noise(P[...,0]*1.1 + P[...,1]*1.3, P[...,2]*1.1 + P[...,1]) - .5)*grain)[..., None], P[...,0] > -999)
mid, deep = (BACK + GLASS)/2, GLASS - BACK
M.plate('root', [0, 0, BACK], [0,1,0], [0,0,1], 2*W, 2*H, water((120, 206, 214), (28, 92, 118), 0))
for s in (-1, 1): M.plate('root', [s*W, 0, mid], [0,1,0], [-s,0,0], deep, 2*H, water((94, 184, 200), (22, 76, 100), 2))
M.plate('root', [0, H, mid], [0,0,1], [0,-1,0], 2*W, deep, plain((84, 160, 176))); M.plate('root', [0, -H, mid], [0,0,1], [0,1,0], 2*W, deep, plain((22, 74, 94), .3))
M.box('root', [-22, -10, BACK + 1], 5, 2, 2, plain((35, 48, 58))); M.box('root', [0, H - .6, BACK + 1], 50, .7, .7, plain((244, 255, 255), 0))          # inlet and lamp
# the hull round the window, wide enough to fill any screen
def hull(P): k = noise(P[...,0]*.5, P[...,1]*.5); return rgba(solid(k.shape, (27, 30, 34))*(1 + (k - .5)*.35)[..., None], k > -1)
w, h, far, tall = W - 2, H - 1.5, 130, 90
for s in (-1, 1):
    M.plate('root', [0, s*(tall + h)/2, GLASS + .05], [0,1,0], [0,0,1], 2*far, tall - h, hull, px=.5)
    M.plate('root', [s*(far + w)/2, 0, GLASS], [0,1,0], [0,0,1], far - w, 2*h + 2, hull, px=.5)
    M.plate('root', [0, s*(h - .3), GLASS + .15], [0,1,0], [0,0,1], 2*w + 1.2, .9, plain((141, 151, 156), .2)); M.plate('root', [s*(w - .3), 0, GLASS + .16], [0,1,0], [0,0,1], .9, 2*h, plain((141, 151, 156), .2))
    for t in (-1, 1): M.plate('root', [s*(w - 1), t*(h - 1), GLASS + .1], [0,1,0], [0,0,1], 2, 2, hull, px=1)                      # clipped corners
def bubble(P): r = np.hypot(P[...,0], P[...,1]); return rgba(mix(solid(r.shape, (190, 236, 240)), (255, 255, 255), step(.1, -.3, P[...,1] + P[...,0])), r < .52)
for i in range(BUBBLES): M.plate(f'bubble{i}', [0, 0, 0], [0,1,0], [0,0,1], 1.1, 1.1, bubble, px=6)

if __name__ == '__main__':
    img, used = M.atlas.pack(); write_geo('models/entity/bass_well.geo.json', M.geometry('geometry.bass_well', bounds=(18, 14, [0, 0, 0]))); write_png('textures/entity/bass_well.png', img)
    q = 'query.anim_time'; rise = lambda i: f'math.mod({q} * {5.4 + i*.37:.2f} + {i*4.1:.1f}, 21)'
    fizz = {f'bubble{i}': {'position': [f'{19.5 - i%3*.9:g} - {rise(i)} * .22 + math.sin({q} * {150 + i*17} + {i*50}) * .5', f'-9 + {rise(i)}', BACK + 2 + i%2*2]} for i in range(BUBBLES)}
    # `s` turns units of the tank into units of the fish, which is drawn small. A fish looks where it is going: in the
    # game's animations +x is to the left of a model that faces us with its back, and turning by -90 faces it that way.
    s = 'variable.size'; away = 'variable.away'; t = 'variable.t'
    fish = {'root': {'position': [f'(variable.x + math.sin({t}) * variable.sway * {away}) / {s}', f'(variable.y + math.sin({t} * 1.9) * .7) / {s} - 8', f'(variable.z + math.cos({t} * .7) * 1.2 * {away}) / {s}'],
        'rotation': [0, f"variable.flip * 180 + (variable.flip * 2 - 1) * 90 * variable.face + (1 - {away}) * math.sin({q} * 26) * 12", 0]}}
    write_json('animations/bass_well.animation.json', {'format_version': '1.8.0', 'animations': {'animation.bass_well.fizz': {'loop': True, 'bones': fizz}, 'animation.bass_well.fish': {'loop': True, 'bones': fish}}})
    print('live well pieces', M.pieces(), 'texture rows', used, '/', M.tex[1])
