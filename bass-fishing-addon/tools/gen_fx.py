#!/usr/bin/env python3
"""Water splash and floating pellets, plus the fish-food icon (the other icons come from render_icons.js)."""
import math, os
import numpy as np
from plates import *

def dots():                                          # left: a droplet, right: a pellet
    y, x = np.mgrid[0:8, 0:8] - 3.5; d = np.hypot(x, y); img = np.zeros((8, 24, 4))
    img[:, :8] = rgba(np.where((x + y < -1.5)[..., None], (255, 255, 255), (196, 226, 236)), d < 3.2)
    img[:, 8:16] = rgba(np.where((x + y < -1)[..., None], (170, 118, 62), (124, 80, 40)), d < 3.4)
    img[:, 16:] = rgba(np.where((x + y < -1)[..., None], (150, 134, 98), (112, 98, 68)), d < 3.3)                    # mud
    return img.astype(np.uint8)
def ring_():                                        # a ripple seen from above: two thin bright rings
    y, x = np.mgrid[0:32, 0:32] - 15.5; d = np.hypot(x, y); img = np.zeros((32, 32, 4)); a = np.exp(-((d - 13.6)/1.15)**2) + .45*np.exp(-((d - 8.6)/1.0)**2); img[..., :3] = (236, 246, 250); img[..., 3] = np.clip(a, 0, 1)*225; return img.astype(np.uint8)
def worm_icon():
    yy, xx = np.mgrid[0:32, 0:32] + .5; img = np.zeros((32, 32, 4)); best = np.full((32, 32), 99.); at = np.zeros((32, 32))
    for u in np.linspace(0, 1, 160): cx, cy = 4.5 + 23*u, 16 + 7.2*math.sin(u*7.4 + .4); d = np.hypot(xx - cx, yy - cy); m = d < best; best[m] = d[m]; at[m] = u
    r = 2.9; img[best < r + 1] = (74, 34, 30, 255); m = best < r; col = np.array([206., 122, 108]) * (1 - .16*((at*15) % 1 < .3))[..., None]; col = np.where(((at > .24) & (at < .36))[..., None], (226, 158, 136), col); img[m] = np.dstack([col, np.full(m.shape, 255.)])[m]; return np.clip(img, 0, 255).astype(np.uint8)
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
            'minecraft:particle_appearance_billboard': {'size': ['variable.particle_random_1 * 0.03 + 0.025'] * 2, 'facing_camera_mode': 'lookat_xyz', 'uv': {'texture_width': 24, 'texture_height': 8, 'uv': [u, 0], 'uv_size': [8, 8]}},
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
for i in range(1, 4):
    write_png(f'textures/items/bass_arowana_egg_{i}.png', egg_icon(i, (64, 32, 28), (226, 180, 72), (178, 60, 28), (40, 22, 18)))
    write_png(f'textures/items/bass_barramundi_egg_{i}.png', egg_icon(i, (116, 126, 130), (232, 236, 236), (196, 178, 96), (56, 62, 66)))
    write_png(f'textures/items/bass_carp_egg_{i}.png', egg_icon(i, (104, 70, 28), (206, 150, 66), (62, 40, 18), (52, 34, 16)))
write_png('textures/items/bass_mahseer_egg_4.png', egg_icon(4, (168, 164, 150), (252, 206, 92), (222, 140, 30), (78, 74, 64)))
def school_icon(*colours):                        # three small eggs huddled together: one of these lets a whole school go
    one = egg_icon(1, *colours); out = np.zeros_like(one)
    small = one[np.ix_((np.arange(24) * 4 // 3), (np.arange(24) * 4 // 3))]
    for x, y in ((0, 0), (8, 0), (4, 8)):
        part = out[y:y + 24, x:x + 24]; part[small[..., 3] > 0] = small[small[..., 3] > 0]
    return out
write_png('textures/items/bass_shiner_school_egg.png', school_icon((150, 124, 58), (246, 232, 170), (226, 166, 70), (74, 58, 26))); write_png('textures/items/bass_minnow_school_egg.png', school_icon((110, 118, 70), (238, 240, 236), (34, 40, 48), (52, 56, 40)))
write_png('textures/items/bass_shiner_egg.png', egg_icon(1, (150, 124, 58), (246, 232, 170), (226, 166, 70), (74, 58, 26))); write_png('textures/items/bass_minnow_egg.png', egg_icon(1, (110, 118, 70), (238, 240, 236), (34, 40, 48), (52, 56, 40)))
write_png('textures/particle/bass_dots.png', dots()); write_png('textures/items/bass_feed.png', feed_icon()); write_png('textures/particle/bass_ring.png', ring_()); write_png('textures/items/bass_worm.png', worm_icon())
particle('splash', 0, '6 + (variable.size ?? 0.5) * 44', {'minecraft:emitter_shape_disc': {'radius': '0.06 + (variable.size ?? 0.5) * 0.4', 'direction': ['(variable.particle_random_2 - 0.5) * 1.5', 2, '(variable.particle_random_3 - 0.5) * 1.5']},
    'minecraft:particle_initial_speed': '(0.55 + (variable.size ?? 0.5)) * (1.1 + variable.particle_random_4 * 2.6)', 'minecraft:particle_lifetime_expression': {'max_lifetime': '0.3 + (variable.size ?? 0.5) * 0.35 + variable.particle_random_1 * 0.4'},
    'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -9, 0], 'linear_drag_coefficient': .4}})
particle('pellets', 8, 9, {'minecraft:emitter_shape_disc': {'radius': .7, 'direction': 'outwards'}, 'minecraft:particle_initial_speed': .08,
    'minecraft:particle_lifetime_expression': {'max_lifetime': '1.2 + variable.particle_random_1 * 0.8'}, 'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -.12, 0], 'linear_drag_coefficient': .8}})
os.makedirs(os.path.join(RP, 'textures/blocks'), exist_ok=True); write_png('textures/blocks/bass_nothing.png', np.zeros((16, 16, 4), np.uint8))
particle('wake', 0, 7, {'minecraft:emitter_shape_disc': {'radius': .25, 'direction': ['(variable.particle_random_2 - 0.5) * 1.6', .9, '(variable.particle_random_3 - 0.5) * 1.6']},
    'minecraft:particle_initial_speed': '0.9 + variable.particle_random_4 * 1.6', 'minecraft:particle_lifetime_expression': {'max_lifetime': '0.4 + variable.particle_random_1 * 0.6'},
    'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -6, 0], 'linear_drag_coefficient': .8}})
particle('silt', 16, 9, {'minecraft:emitter_shape_disc': {'radius': .10, 'direction': ['(variable.particle_random_2 - 0.5) * 2', 1.1, '(variable.particle_random_3 - 0.5) * 2']},
    'minecraft:particle_initial_speed': '0.25 + variable.particle_random_4 * 0.5', 'minecraft:particle_lifetime_expression': {'max_lifetime': '0.8 + variable.particle_random_1 * 0.9'},
    'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -.35, 0], 'linear_drag_coefficient': 2.2}})
# a ring lying on the water that spreads and fades
write_json('particles/ring.json', {'format_version': '1.10.0', 'particle_effect': {'description': {'identifier': 'bass:ring', 'basic_render_parameters': {'material': 'particles_blend', 'texture': 'textures/particle/bass_ring'}},
    'components': {'minecraft:emitter_rate_instant': {'num_particles': 2}, 'minecraft:emitter_lifetime_once': {'active_time': 1}, 'minecraft:emitter_shape_point': {'direction': [0, 0, 0]}, 'minecraft:particle_initial_speed': 0,
        'minecraft:particle_lifetime_expression': {'max_lifetime': '0.9 + (variable.size ?? 0.5) * 0.7 + variable.particle_random_1 * 0.4'},
        'minecraft:particle_appearance_billboard': {'size': ['0.05 + (variable.size ?? 0.5) * (0.35 + 0.35 * variable.particle_random_2) * math.sqrt(variable.particle_age / variable.particle_lifetime) * 2'] * 2, 'facing_camera_mode': 'emitter_transform_xz', 'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
        'minecraft:particle_appearance_tinting': {'color': [1, 1, 1, '0.75 * (1 - variable.particle_age / variable.particle_lifetime)']}, 'minecraft:particle_appearance_lighting': {}}}})
print('fx written')
