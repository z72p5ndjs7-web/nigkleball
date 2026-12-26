#!/usr/bin/env python3
"""Water splash and floating pellets, plus the fish-food icon (the other icons come from render_icons.js)."""
import math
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
write_png('textures/particle/bass_dots.png', dots()); write_png('textures/items/bass_feed.png', feed_icon())
particle('splash', 0, 22, {'minecraft:emitter_shape_disc': {'radius': .22, 'direction': ['(variable.particle_random_2 - 0.5) * 1.2', 2, '(variable.particle_random_3 - 0.5) * 1.2']},
    'minecraft:particle_initial_speed': '1.4 + variable.particle_random_4 * 2.2', 'minecraft:particle_lifetime_expression': {'max_lifetime': '0.35 + variable.particle_random_1 * 0.4'},
    'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -9, 0], 'linear_drag_coefficient': .4}})
particle('pellets', 8, 9, {'minecraft:emitter_shape_disc': {'radius': .7, 'direction': 'outwards'}, 'minecraft:particle_initial_speed': .08,
    'minecraft:particle_lifetime_expression': {'max_lifetime': '1.2 + variable.particle_random_1 * 0.8'}, 'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -.12, 0], 'linear_drag_coefficient': .8}})
print('fx written')
