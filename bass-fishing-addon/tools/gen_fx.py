#!/usr/bin/env python3
"""Water splash and floating pellets, plus the fish-food icon (the other icons come from render_icons.js)."""
import math, os
import numpy as np
from plates import *

def dots():                                          # left: a droplet, right: a pellet
    y, x = np.mgrid[0:8, 0:8] - 3.5; d = np.hypot(x, y); img = np.zeros((8, 16, 4))
    img[:, :8] = rgba(np.where((x + y < -1.5)[..., None], (255, 255, 255), (196, 226, 236)), d < 3.2)
    img[:, 8:] = rgba(np.where((x + y < -1)[..., None], (170, 118, 62), (124, 80, 40)), d < 3.4)
    return img.astype(np.uint8)
def feed_icon():
    img = np.zeros((32, 32, 4)); yy, xx = np.mgrid[0:32, 0:32] + .5; rnd = np.random.default_rng(4)
    for k in range(30):
        a, r = rnd.uniform(0, 6.283), 11 * math.sqrt(rnd.uniform()); cx, cy = 16 + r*math.cos(a), 19 + r*.62*math.sin(a) - (6 if k > 20 else 0)*(1 - r/14)
        d = np.hypot(xx - cx, yy - cy); c = np.array([(150, 100, 52), (124, 80, 40), (172, 126, 70)][k % 3])
        img[d < 3.3] = (52, 32, 18, 255); m = d < 2.5; img[m] = (*c, 255); img[(d < 2.5) & ((xx - cx) + (yy - cy) < -1.6)] = (*np.minimum(c + 46, 255), 255)
    return img.astype(np.uint8)
def particle(name, u, count, comps):
    write_json(f'particles/{name}.json', {'format_version': '1.10.0', 'particle_effect': {
        'description': {'identifier': f'bass:{name}', 'basic_render_parameters': {'material': 'particles_alpha', 'texture': 'textures/particle/bass_dots'}},
        'components': {'minecraft:emitter_rate_instant': {'num_particles': count}, 'minecraft:emitter_lifetime_once': {'active_time': 1}, **comps,
            'minecraft:particle_appearance_billboard': {'size': ['variable.particle_random_1 * 0.03 + 0.025'] * 2, 'facing_camera_mode': 'lookat_xyz', 'uv': {'texture_width': 16, 'texture_height': 8, 'uv': [u, 0], 'uv_size': [8, 8]}},
            'minecraft:particle_appearance_lighting': {}}}})
def egg_icon(size, back=(92, 108, 70), belly=(222, 220, 196), band=(40, 46, 34), rim=(46, 52, 38), spots=False):                                  # an egg in the fish's colours; bigger fish, bigger egg, more pips
    img = np.zeros((32, 32, 4)); y, x = np.mgrid[0:32, 0:32] + .5; h = [9.5, 11.2, 12.9, 14.6][size - 1]; w = h * .78; v = (y - 16.5) / h; u = (x - 16) / (w * (1 + .16*v)); d = np.hypot(u, v)
    k = noise(x*.55, y*.55); col = np.where((v < .02 - (k - .5)*.22)[..., None], back, belly); col = np.where((np.abs(v - .02 + (k - .5)*.22) < .15)[..., None], band, col)
    if spots: col = np.where((v < -.1)[..., None] & (noise(x*1.1 + 3, y*1.1) > .66)[..., None], (52, 50, 36), col)
    col = col * (1.10 - .30*np.clip(u*.7 + v*.5, -.3, 1))[..., None]; col = np.where((d > .86)[..., None], np.array(rim), col); img[:] = rgba(col, d < 1)
    for i in range(size): cx = 16 + (i - (size - 1)/2)*4; img[(np.abs(x - cx) < 1.4) & (np.abs(y - 16.5 - h*.52) < 1.4)] = (214, 62, 40, 255)
    return np.clip(img, 0, 255).astype(np.uint8)
for i in range(1, 5): write_png(f'textures/items/bass_egg_{i}.png', egg_icon(i))
for i in range(1, 4):
    write_png(f'textures/items/bass_smallmouth_egg_{i}.png', egg_icon(i, (120, 92, 52), (226, 204, 158), (62, 46, 28), (58, 44, 28)))
    write_png(f'textures/items/bass_trout_egg_{i}.png', egg_icon(i, (178, 166, 104), (236, 232, 222), (218, 140, 134), (84, 76, 48), True))
    write_png(f'textures/items/bass_brown_egg_{i}.png', egg_icon(i, (142, 104, 46), (240, 214, 140), (200, 70, 40), (66, 46, 24), True))
    write_png(f'textures/items/bass_peacock_egg_{i}.png', egg_icon(i, (134, 146, 56), (246, 160, 52), (30, 32, 22), (52, 56, 26)))
    write_png(f'textures/items/bass_dorado_egg_{i}.png', egg_icon(i, (214, 160, 32), (255, 214, 96), (196, 76, 20), (96, 66, 14), True))
    write_png(f'textures/items/bass_mahseer_egg_{i}.png', egg_icon(i, (168, 164, 150), (252, 206, 92), (222, 140, 30), (78, 74, 64)))
    write_png(f'textures/items/bass_bluegill_egg_{i}.png', egg_icon(i, (62, 104, 98), (236, 178, 86), (26, 38, 38), (30, 44, 42)))
write_png('textures/items/bass_mahseer_egg_4.png', egg_icon(4, (168, 164, 150), (252, 206, 92), (222, 140, 30), (78, 74, 64)))
write_png('textures/items/bass_shiner_egg.png', egg_icon(1, (150, 124, 58), (246, 232, 170), (226, 166, 70), (74, 58, 26))); write_png('textures/items/bass_minnow_egg.png', egg_icon(1, (110, 118, 70), (238, 240, 236), (34, 40, 48), (52, 56, 40)))
write_png('textures/particle/bass_dots.png', dots()); write_png('textures/items/bass_feed.png', feed_icon())
particle('splash', 0, 22, {'minecraft:emitter_shape_disc': {'radius': .22, 'direction': ['(variable.particle_random_2 - 0.5) * 1.2', 2, '(variable.particle_random_3 - 0.5) * 1.2']},
    'minecraft:particle_initial_speed': '1.4 + variable.particle_random_4 * 2.2', 'minecraft:particle_lifetime_expression': {'max_lifetime': '0.35 + variable.particle_random_1 * 0.4'},
    'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -9, 0], 'linear_drag_coefficient': .4}})
particle('pellets', 8, 9, {'minecraft:emitter_shape_disc': {'radius': .7, 'direction': 'outwards'}, 'minecraft:particle_initial_speed': .08,
    'minecraft:particle_lifetime_expression': {'max_lifetime': '1.2 + variable.particle_random_1 * 0.8'}, 'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -.12, 0], 'linear_drag_coefficient': .8}})
os.makedirs(os.path.join(RP, 'textures/blocks'), exist_ok=True); write_png('textures/blocks/bass_nothing.png', np.zeros((16, 16, 4), np.uint8))
particle('wake', 0, 7, {'minecraft:emitter_shape_disc': {'radius': .25, 'direction': ['(variable.particle_random_2 - 0.5) * 1.6', .9, '(variable.particle_random_3 - 0.5) * 1.6']},
    'minecraft:particle_initial_speed': '0.9 + variable.particle_random_4 * 1.6', 'minecraft:particle_lifetime_expression': {'max_lifetime': '0.4 + variable.particle_random_1 * 0.6'},
    'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -6, 0], 'linear_drag_coefficient': .8}})
print('fx written')
