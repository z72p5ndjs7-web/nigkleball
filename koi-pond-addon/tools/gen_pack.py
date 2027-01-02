#!/usr/bin/env python3
"""Writes everything of the two packs that is not the koi model itself: entities, items, recipes, particles, names and manifests."""
import json, math, multiprocessing, os, uuid
from PIL import Image, ImageDraw
from gen_bag import SIZES
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); BP, RP = (os.path.join(ROOT, k) for k in ('behavior_pack', 'resource_pack'))
VERSION, ENGINE = [1, 6, 0], [1, 26, 70]
def put(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f: f.write(data if isinstance(data, str) else json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
uid = lambda k: str(uuid.uuid5(uuid.NAMESPACE_URL, 'koi-pond-addon/' + k))
head = lambda k, name, text: {'name': name, 'description': text, 'uuid': uid(k), 'version': VERSION, 'min_engine_version': ENGINE}
put(f'{BP}/manifest.json', {'format_version': 2, 'header': head('bp', 'Koi Pond (Behavior)', 'เลี้ยงปลาคราฟ Kohaku Showa Tancho Ogon ว่ายเป็นฝูง ให้อาหารแล้วโต'),
    'modules': [{'type': 'data', 'uuid': uid('bp-data'), 'version': VERSION}, {'type': 'script', 'language': 'javascript', 'entry': 'scripts/main.js', 'uuid': uid('bp-script'), 'version': VERSION}],
    'dependencies': [{'uuid': uid('rp'), 'version': VERSION}, {'module_name': '@minecraft/server', 'version': '2.12.0'}], 'metadata': {'product_type': 'addon'}})
put(f'{RP}/manifest.json', {'format_version': 2, 'header': head('rp', 'Koi Pond (Resources)', 'โมเดล ลาย และท่าทางของปลาคราฟ'),
    'modules': [{'type': 'resources', 'uuid': uid('rp-data'), 'version': VERSION}], 'dependencies': [{'uuid': uid('bp'), 'version': VERSION}],
    'capabilities': ['pbr'], 'metadata': {'product_type': 'addon'}})

# ------------------------------------------------------------------ the pictures, in the order scripts/looks.js counts them
GROUND = ['white', 'yamabuki', 'kin', 'orenji', 'platinum', 'matsuba']
HI = [f'kohaku_{i}' for i in range(12)] + [f'showa_hi_{i}' for i in range(10)] + [f'tancho_{i}' for i in range(8)]; SUMI = [f'showa_sumi_{i}' for i in range(12)]
# One finished picture for every marking. Drawing the layers over each other in the game does not work: it shows only the lowest.
SKINS = {**{k: [f'ground_{k}'] for k in GROUND[1:]}, **{k: ['ground_white', k] for k in HI[:12] + HI[22:]}, **{f'showa_{i}_{j}': ['ground_white', hi, sumi] for i, hi in enumerate(HI[12:22]) for j, sumi in enumerate(SUMI)}}
def paint(name):
    layers = [Image.open(f'{ROOT}/art/koi/{n}.png').convert('RGBA') for n in SKINS[name]]; img = layers[0]
    for top in layers[1:] + [Image.open(f'{ROOT}/art/koi/bag.png')]: img.alpha_composite(top)          # the clear bag is in the rows the koi leaves free
    img.save(f'{RP}/textures/entity/koi/{name}.png')
os.makedirs(f'{RP}/textures/entity/koi', exist_ok=True)
for f in os.listdir(f'{RP}/textures/entity/koi'):
    if f[:-4] not in SKINS: os.remove(f'{RP}/textures/entity/koi/{f}')
with multiprocessing.get_context('fork').Pool() as pool: pool.map(paint, SKINS)
P = lambda k: f"query.property('koi:{k}')"

# ------------------------------------------------------------------ the koi
number = lambda kind, lo, hi, first, shown=True: {'type': kind, 'range': [lo, hi], 'default': first, 'client_sync': shown}
still = {'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': True}, 'minecraft:knockback_resistance': {'value': 1.0}}
put(f'{BP}/entities/koi.json', {'format_version': '1.21.100', 'minecraft:entity': {
    'description': {'identifier': 'koi:koi', 'is_spawnable': True, 'is_summonable': True, 'spawn_category': 'water_creature', 'properties': {
        'koi:size': number('float', .2, 1.2, .2), 'koi:act': number('int', 0, 3, 0), 'koi:skin': number('int', 0, len(SKINS) - 1, 0), 'koi:side': number('int', 0, 1, 0),
        # what the marking is made of, for the script alone
        'koi:ground': number('int', 0, len(GROUND) - 1, 0, False), 'koi:hi': number('int', -1, len(HI) - 1, -1, False), 'koi:sumi': number('int', -1, len(SUMI) - 1, -1, False), 'koi:turned': {'type': 'bool', 'default': False, 'client_sync': False}}},
    'components': {'minecraft:type_family': {'family': ['fish', 'koi', 'mob']}, 'minecraft:collision_box': {'width': .5, 'height': .45}, 'minecraft:health': {'value': 10, 'max': 10}, 'minecraft:persistent': {},
        # they can lie on land for as long as you like; and to the game fry right under the surface are out of the water
        'minecraft:breathable': {'total_supply': 60, 'suffocate_time': 0, 'breathes_water': True, 'breathes_air': True, 'generates_bubbles': False}, 'minecraft:nameable': {},
        'minecraft:interact': {'interactions': [{'interact_text': 'action.interact.koi_pickup', 'swing': True, 'cooldown': .3, 'on_interact': {'event': 'koi:handled', 'target': 'self', 'filters': {'all_of': [{'test': 'is_family', 'subject': 'other', 'operator': '==', 'value': 'player'},
            {'any_of': [{'test': 'int_property', 'subject': 'self', 'domain': 'koi:act', 'operator': '==', 'value': 3}, {'test': 'has_equipment', 'subject': 'other', 'domain': 'hand', 'operator': '==', 'value': 'koi:clear_bag'}]}]}}}]},
        # a tap by mistake does not hurt them; hitting while sneaking does
        'minecraft:damage_sensor': {'triggers': [{'on_damage': {'filters': {'all_of': [{'test': 'is_family', 'subject': 'other', 'operator': '==', 'value': 'player'}, {'test': 'is_sneaking', 'subject': 'other', 'operator': '==', 'value': False}]}}, 'deals_damage': 'no'}]},
        'minecraft:movement': {'value': .1}, 'minecraft:underwater_movement': {'value': .09}, 'minecraft:movement.sway': {'sway_amplitude': 0.0, 'max_turn': 12}, 'minecraft:navigation.generic': {'is_amphibious': False, 'can_path_over_water': False, 'can_swim': True, 'can_walk': False, 'can_breach': False, 'can_sink': False},
        'minecraft:physics': {}, 'minecraft:jump.static': {}, 'minecraft:conditional_bandwidth_optimization': {}, **still}, 'events': {'koi:handled': {}}}})
A = lambda n: f'animation.koi.{n}'
put(f'{RP}/entity/koi.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'koi:koi', 'materials': {'default': 'entity_alphatest'},
    'textures': {k: f'textures/entity/koi/{k}' for k in SKINS}, 'geometry': {'default': 'geometry.koi', 'turned': 'geometry.koi_turned'},
    'animations': {**{n: A(n) for n in ('idle', 'swim', 'burst', 'turn', 'feed', 'graze', 'flop', 'young', 'tilt')}, 'state': 'controller.animation.koi.state'},
    'scripts': {'scale': f"{P('size')} / 3.0", 'initialize': ['variable.turn = 0;', 'variable.pitch = 0;', 'variable.move = 0;', 'variable.rush = 0;', 'variable.young = 1;', 'variable.beat = 1;', 'variable.flick = 1;'],
        'pre_animation': ['variable.turn = math.lerp(variable.turn, math.clamp(query.yaw_speed / -110, -1, 1), 0.10);', 'variable.pitch = math.lerp(variable.pitch, math.clamp(math.atan2(query.vertical_speed, math.max(query.ground_speed, 0.6)) * -0.8, -55, 55), 0.12);',
            'variable.move = math.lerp(variable.move, math.clamp(query.ground_speed / 0.4, 0, 1), 0.08);', 'variable.rush = math.lerp(variable.rush, math.clamp((query.ground_speed - 1.2) / 0.5, 0, 1), 0.08);', f"variable.young = math.clamp(1 - ({P('size')} - 0.2) / 0.7, 0, 1);",
            # how fast the tail goes: about 2.8 strokes a second for fry, 0.7 for the largest. Short fish need more strokes for the same way
            f"variable.beat = math.pow(0.95 / {P('size')}, 0.75);", f"variable.flick = math.pow(0.95 / {P('size')}, 0.45);"],
        'animate': ['state', 'young', {'turn': f"{P('act')} != 3"}, {'tilt': f"{P('act')} == 0"}]},
    'render_controllers': ['controller.render.koi'], 'spawn_egg': {'base_color': '#F4EFE6', 'overlay_color': '#E93A12'}}}})
put(f'{RP}/render_controllers/koi.render_controllers.json', {'format_version': '1.8.0', 'render_controllers': {
    'controller.render.koi': {'arrays': {'textures': {'Array.skin': [f'Texture.{k}' for k in SKINS]}, 'geometries': {'Array.shape': ['Geometry.default', 'Geometry.turned']}}, 'geometry': f"Array.shape[{P('side')}]", 'materials': [{'*': 'Material.default'}], 'textures': [f"Array.skin[{P('skin')}]"]},
    'controller.render.koi_held': {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default']},
    'controller.render.koi_bag': {'arrays': {'textures': {'Array.skin': [f'Texture.{k}' for k in SKINS]}, 'geometries': {'Array.shape': [f'Geometry.{k}' for k in ('default', 'turned', 'long', 'long_turned')]}}, 'geometry': f"Array.shape[{P('shape')}]", 'materials': [{'*': 'Material.default'}], 'textures': [f"Array.skin[{P('skin')}]"]},
    'controller.render.koi_pellets': {'arrays': {'textures': {'Array.look': ['Texture.default', 'Texture.light']}}, 'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': [f"Array.look[{P('look')}]"], 'part_visibility': [{f'p{i}': f"math.mod(math.floor({P('left')} / {2 ** i}), 2) > 0"} for i in range(10)]}}})
# the script says who is out of the water (3). query.is_in_water will not do: it is false for fry that feed right under the surface
ways = [(n, f"{P('act')} == {i}") for i, n in enumerate(('roam', 'feed', 'graze', 'flop'))]
put(f'{RP}/animation_controllers/koi.animation_controllers.json', {'format_version': '1.10.0', 'animation_controllers': {'controller.animation.koi.state': {'initial_state': 'roam', 'states': {
    n: {'animations': [{'idle': '1 - variable.move'}, {'swim': 'variable.move * (1 - variable.rush)'}, {'burst': 'variable.move * variable.rush'}] if n == 'roam' else [n], 'transitions': [{m: q} for m, q in ways if m != n], 'blend_transition': .35} for n, _ in ways}}}})

# ------------------------------------------------------------------ a clear bag with its koi, set down on the ground
# The bag is as large as in the hand, where everything is drawn at 15/16, or a little larger where the koi needs it; the koi in it has its true size
LONG_BAG = round(SIZES[2][1] * .9375, 4); SCALE = f"({P('size')} >= 0.8 ? {LONG_BAG} : math.max({SIZES[0][1] * .9375:.4f}, {P('size')} / 2.7))"
def reach(w, h): return {'minecraft:custom_hit_test': {'hitboxes': [{'pivot': [0, round(h / 2, 2), 0], 'width': w, 'height': h}]}}
put(f'{BP}/entities/full_bag.json', {'format_version': '1.21.100', 'minecraft:entity': {
    'description': {'identifier': 'koi:full_bag', 'is_spawnable': False, 'is_summonable': True, 'properties': {'koi:size': number('float', .2, 1.2, .2), 'koi:skin': number('int', 0, len(SKINS) - 1, 0), 'koi:shape': number('int', 0, 3, 0)}},
    'component_groups': {'koi:long': reach(1.5, .6)},
    'components': {'minecraft:type_family': {'family': ['koi_bag', 'inanimate']}, 'minecraft:collision_box': {'width': .5, 'height': .5}, **reach(.8, .8), 'minecraft:health': {'value': 1, 'max': 1}, 'minecraft:persistent': {}, 'minecraft:fire_immune': {},
        'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:breathable': {'breathes_water': True, 'breathes_air': True, 'breathes_lava': True, 'breathes_solids': True},
        'minecraft:interact': {'interactions': [{'interact_text': 'action.interact.koi_lift', 'swing': True, 'cooldown': .3, 'on_interact': {'event': 'koi:handled', 'target': 'self', 'filters': {'test': 'is_family', 'subject': 'other', 'operator': '==', 'value': 'player'}}}]},
        'minecraft:physics': {}, 'minecraft:conditional_bandwidth_optimization': {}, **still}, 'events': {'koi:handled': {}, 'koi:is_long': {'add': {'component_groups': ['koi:long']}}}}})
put(f'{RP}/entity/koi_full_bag.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'koi:full_bag', 'materials': {'default': 'entity_alphatest'}, 'textures': {k: f'textures/entity/koi/{k}' for k in SKINS},
    'geometry': {k or 'default': 'geometry.koi_bag_standing' + ('_' + k if k else '') for k in ('', 'turned', 'long', 'long_turned')}, 'animations': {'swim': A('bagged'), 'young': A('bagged_young')},
    'scripts': {'scale': SCALE, 'initialize': ['variable.fit = 1;', 'variable.young = 0;'], 'pre_animation': [f"variable.fit = {P('size')} / 3.0 / {SCALE};", f"variable.young = math.clamp(1 - ({P('size')} - 0.2) / 0.7, 0, 1);"], 'animate': ['swim', 'young']}, 'render_controllers': ['controller.render.koi_bag']}}})

# ------------------------------------------------------------------ a handful of pellets on the water. SPREAD in scripts/main.js places the same ten
at = [(math.cos(i * 2.4) * .32 * math.sqrt(i) * 16, math.sin(i * 2.4) * .32 * math.sqrt(i) * -16) for i in range(10)]
put(f'{BP}/entities/pellets.json', {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': 'koi:pellets', 'is_spawnable': False, 'is_summonable': True, 'properties': {'koi:left': number('int', 0, 1023, 0), 'koi:look': number('int', 0, 1, 0)}},
    'components': {'minecraft:type_family': {'family': ['koi_pellets', 'inanimate']}, 'minecraft:collision_box': {'width': .1, 'height': .05}, 'minecraft:physics': {'has_gravity': False, 'has_collision': False}, 'minecraft:health': {'value': 1, 'max': 1}, 'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]},
        'minecraft:breathable': {'breathes_water': True, 'breathes_air': True}, 'minecraft:fire_immune': {}, **still}}})
face = lambda u: {'uv': [u, 0], 'uv_size': [1, 1]}
put(f'{RP}/models/entity/koi_pellets.geo.json', {'format_version': '1.12.0', 'minecraft:geometry': [{'description': {'identifier': 'geometry.koi_pellets', 'texture_width': 4, 'texture_height': 1, 'visible_bounds_width': 3, 'visible_bounds_height': 1, 'visible_bounds_offset': [0, 0, 0]},
    'bones': [{'name': 'root', 'pivot': [0, 0, 0]}] + [{'name': f'p{i}', 'parent': 'root', 'pivot': [round(x, 3), 0, round(z, 3)], 'cubes': [{'origin': [round(x - .35, 3), -.25, round(z - .35, 3)], 'size': [.7, .7, .7], 'uv': {k: face(i % 3 if k == 'up' else (i + 1) % 3) for k in ('north', 'south', 'east', 'west', 'up', 'down')}}]} for i, (x, z) in enumerate(at)]}]})
put(f'{RP}/animations/koi_pellets.animation.json', {'format_version': '1.8.0', 'animations': {'animation.koi_pellets.float': {'loop': True, 'bones': {f'p{i}': {'position': [0, f'math.sin(query.anim_time * {100 + i * 7} + {i * 77}) * 0.22', 0]} for i in range(10)}}}})
put(f'{RP}/entity/koi_pellets.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'koi:pellets', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/koi_pellets', 'light': 'textures/entity/koi_pellets_light'}, 'geometry': {'default': 'geometry.koi_pellets'},
    'animations': {'float': 'animation.koi_pellets.float'}, 'scripts': {'animate': ['float']}, 'render_controllers': ['controller.render.koi_pellets']}}})
for name, tones in (('', [(168, 100, 44), (141, 79, 34), (187, 122, 58), (120, 66, 28)]), ('_light', [(96, 140, 58), (76, 116, 46), (122, 164, 74), (58, 92, 36)])):        # brown makes them grow, green does not
    img = Image.new('RGBA', (4, 1)); [img.putpixel((i, 0), (*c, 255)) for i, c in enumerate(tones)]; img.save(f'{RP}/textures/entity/koi_pellets{name}.png')

# ------------------------------------------------------------------ particles: a ring where a mouth breaks the surface, and mud blown off the bottom
os.makedirs(f'{RP}/textures/particle', exist_ok=True)
img = Image.new('RGBA', (32, 32)); px = img.load()
for x in range(32):
    for y in range(32): d = math.hypot(x - 15.5, y - 15.5); px[x, y] = (236, 255, 251, 230 if 13.6 < d < 15.4 else 0)
img.save(f'{RP}/textures/particle/koi_ring.png')
img = Image.new('RGBA', (8, 8)); ImageDraw.Draw(img).rectangle([1, 1, 6, 6], fill=(109, 124, 100, 255)); ImageDraw.Draw(img).rectangle([1, 5, 6, 6], fill=(86, 101, 82, 255)); img.save(f'{RP}/textures/particle/koi_silt.png')
def particle(name, texture, size, material, parts): put(f'{RP}/particles/{name}.json', {'format_version': '1.10.0', 'particle_effect': {'description': {'identifier': f'koi:{name}', 'basic_render_parameters': {'material': material, 'texture': f'textures/particle/{texture}'}}, 'components': {'minecraft:emitter_lifetime_once': {'active_time': 1}, 'minecraft:particle_appearance_lighting': {}, **parts}}})
grow = '0.03 + (variable.size ?? 0.5) * (0.5 + 0.4 * variable.particle_random_2) * math.sqrt(variable.particle_age / variable.particle_lifetime) * 2'
particle('ring', 'koi_ring', 32, 'particles_blend', {'minecraft:emitter_rate_instant': {'num_particles': 2}, 'minecraft:emitter_shape_point': {'direction': [0, 0, 0]}, 'minecraft:particle_initial_speed': 0, 'minecraft:particle_lifetime_expression': {'max_lifetime': '0.8 + (variable.size ?? 0.5) * 0.7 + variable.particle_random_1 * 0.4'},
    'minecraft:particle_appearance_billboard': {'size': [grow, grow], 'facing_camera_mode': 'emitter_transform_xz', 'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}}, 'minecraft:particle_appearance_tinting': {'color': [1, 1, 1, '0.7 * (1 - variable.particle_age / variable.particle_lifetime)']}})
dot = 'variable.particle_random_1 * 0.03 + 0.025'
particle('silt', 'koi_silt', 8, 'particles_alpha', {'minecraft:emitter_rate_instant': {'num_particles': 9}, 'minecraft:emitter_shape_disc': {'radius': .1, 'direction': ['(variable.particle_random_2 - 0.5) * 2', 1.1, '(variable.particle_random_3 - 0.5) * 2']}, 'minecraft:particle_initial_speed': '0.25 + variable.particle_random_4 * 0.5',
    'minecraft:particle_lifetime_expression': {'max_lifetime': '0.8 + variable.particle_random_1 * 0.9'}, 'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -.35, 0], 'linear_drag_coefficient': 2.2}, 'minecraft:particle_appearance_billboard': {'size': [dot, dot], 'facing_camera_mode': 'lookat_xyz', 'uv': {'texture_width': 8, 'texture_height': 8, 'uv': [0, 0], 'uv_size': [8, 8]}}})

# ------------------------------------------------------------------ items and recipes
FISH = 'minecraft:tropical_fish'; BAGS = {'kohaku': ['white_dye', 'red_dye'], 'showa': ['black_dye', 'red_dye', 'white_dye'], 'tancho': ['white_dye', 'white_dye', 'red_dye'], 'ogon': ['yellow_dye', 'gold_nugget']}
def item(name, button, stack=64, menu='nature', called=None, icon=None): put(f'{BP}/items/{name}.json', {'format_version': '1.21.100', 'minecraft:item': {'description': {'identifier': f'koi:{name}', 'menu_category': {'category': menu}}, 'components': {'minecraft:display_name': {'value': f'item.koi:{called or name}'}, 'minecraft:icon': f'koi_{icon or name}', 'minecraft:max_stack_size': stack, 'minecraft:interact_button': button}}})
def recipe(name, parts, n): put(f'{BP}/recipes/{name}.json', {'format_version': '1.20.10', 'minecraft:recipe_shapeless': {'description': {'identifier': f'koi:{name}'}, 'tags': ['crafting_table'], 'unlock': [{'item': parts[0]}], 'ingredients': [{'item': p} for p in parts], 'result': {'item': f'koi:{name}', 'count': n}}})
item('food', 'โปรยอาหาร'); recipe('food', ['minecraft:wheat', 'minecraft:wheat_seeds', 'minecraft:wheat_seeds'], 8)
item('light_food', 'โปรยอาหาร'); recipe('light_food', ['minecraft:dried_kelp', 'minecraft:wheat_seeds', 'minecraft:wheat_seeds'], 8)
for k, dyes in BAGS.items(): item(f'{k}_bag', 'ปล่อยปลา'); recipe(f'{k}_bag', [FISH] + [f'minecraft:{d}' for d in dyes], 1)
item('clear_bag', 'ใส่ถุง'); recipe('clear_bag', ['minecraft:glass_pane', 'minecraft:string'], 4)
for k in BAGS: item(f'{k}_catch', 'ปล่อยปลา', 1, 'none')        # a koi taken with the net before 1.5.0; main.js moves it into one of the bags below
# A koi in a clear bag. A held model cannot be told which marking and size to show, so there is an item for each: koi:bagged_<picture><a, or b the other way round><size>. bagId in scripts/looks.js picks one, main.js writes the rest into it.
KIND = lambda i: 'ogon' if i < 5 else 'kohaku' if i < 17 else 'tancho' if i < 25 else 'showa'; NAMES = list(SKINS); SIDES = [(i, 'a') for i in range(len(SKINS))] + [(i, 'b') for i in range(len(SKINS)) if KIND(i) in ('kohaku', 'showa')]
sheet = Image.open(f'{ROOT}/art/bags.png'); os.makedirs(f'{RP}/textures/items/bagged', exist_ok=True)               # drawn by render_icons.cjs in the order of SIDES, 16 in a row
for n, (i, side) in enumerate(SIDES):
    sheet.crop((n % 16 * 32, n // 16 * 32, n % 16 * 32 + 32, n // 16 * 32 + 32)).save(f'{RP}/textures/items/bagged/{i}{side}.png')
    for size, (long, bag, fit) in enumerate(SIZES, 1):
        name = f'bagged_{i}{side}{size}'; item(name, 'วาง/ปล่อย', 1, 'none', f'{KIND(i)}_catch', f'bagged_{i}{side}'); young = {1: 1, 2: .4, 3: 0}[size]
        put(f'{RP}/attachables/{name}.json', {'format_version': '1.20.30', 'minecraft:attachable': {'description': {'identifier': f'koi:{name}', 'materials': {'default': 'entity_alphatest', 'enchanted': 'entity_alphatest_glint'}, 'textures': {'default': f'textures/entity/koi/{NAMES[i]}', 'enchanted': 'textures/misc/enchanted_item_glint'},
            'geometry': {'default': f'geometry.koi_bagged{long}' + ('_turned' if side == 'b' else '')}, 'animations': {k: A(f'bagged{v}') for k, v in (('swim', ''), ('young', '_young'), ('first', f'{long}_first_person'), ('third', f'{long}_third_person'))},
            'scripts': {'pre_animation': [f'variable.bag = {bag};', f'variable.fit = {fit};', f'variable.young = {young};'], 'animate': ['swim', 'young', {'first': 'context.is_first_person == 1.0'}, {'third': 'context.is_first_person == 0.0'}]}, 'render_controllers': ['controller.render.koi_held']}}})
put(f'{RP}/textures/item_texture.json', {'resource_pack_name': 'koi', 'texture_name': 'atlas.items', 'texture_data': {f'koi_{k}': {'textures': f'textures/items/koi_{k}'} for k in ['food', 'light_food', 'clear_bag'] + [f'{b}_{form}' for form in ('bag', 'catch') for b in BAGS]} | {f'koi_bagged_{i}{s}': {'textures': f'textures/items/bagged/{i}{s}'} for i, s in SIDES}})
words = {'pack.name': 'Koi Pond', 'entity.koi:koi.name': 'ปลาคราฟ', 'entity.koi:pellets.name': 'อาหารปลาคราฟ', 'item.spawn_egg.entity.koi:koi.name': 'ไข่เกิดปลาคราฟ (สุ่มสายพันธุ์)', 'item.koi:food': 'อาหารปลาคราฟ สูตรเร่งโต', 'item.koi:light_food': 'อาหารปลาคราฟ สูตรไม่โต', 'item.koi:clear_bag': 'ถุงใสใส่ปลา', 'action.interact.koi_pickup': 'จับปลาใส่ถุง', 'action.interact.koi_lift': 'ยกถุงปลา', 'entity.koi:full_bag.name': 'ปลาคราฟในถุงใส', **{f'item.koi:{k}_bag': f'ลูกปลาคราฟ {k.capitalize()} (สุ่มลาย)' for k in BAGS}, **{f'item.koi:{k}_catch': f'ปลาคราฟ {k.capitalize()} (ในถุงใส)' for k in BAGS}}
for d in (BP, RP): put(f'{d}/texts/en_US.lang', ''.join(f'{k}={v}\n' for k, v in words.items())); put(f'{d}/texts/languages.json', ['en_US'])
print('packs written')
