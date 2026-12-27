#!/usr/bin/env python3
"""Every JSON file of the add-on that is not a model: manifests, entities, items, recipes, texts."""
import json, os, re, shutil, uuid
from plates import ROOT, RP, write_json
BP = os.path.join(ROOT, 'behavior_pack')
VERSION, ENGINE = [1, 1, 0], [1, 26, 70]
uid = lambda k: str(uuid.uuid5(uuid.NAMESPACE_URL, 'bass-fishing-addon/' + k))
bp = lambda path, data: write_json(path, data, BP)

# ---------------------------------------------------------------- manifests
head = lambda k, name, text: {'name': name, 'description': text, 'uuid': uid(k), 'version': VERSION, 'min_engine_version': ENGINE}
bp('manifest.json', {'format_version': 2, 'header': head('bp', 'Bass Fishing (Behavior)', 'ตกปลา largemouth bass ด้วยเหยื่อปลอม'),
    'modules': [{'type': 'data', 'uuid': uid('bp-data'), 'version': VERSION}, {'type': 'script', 'language': 'javascript', 'entry': 'scripts/main.js', 'uuid': uid('bp-script'), 'version': VERSION}],
    'dependencies': [{'uuid': uid('rp'), 'version': VERSION}, {'module_name': '@minecraft/server', 'version': '2.12.0'}, {'module_name': '@minecraft/server-ui', 'version': '2.4.0'}],
    'metadata': {'product_type': 'addon'}})
write_json('manifest.json', {'format_version': 2, 'header': head('rp', 'Bass Fishing (Resources)', 'โมเดลและท่าทางของปลา largemouth bass'),
    'modules': [{'type': 'resources', 'uuid': uid('rp-data'), 'version': VERSION}], 'dependencies': [{'uuid': uid('bp'), 'version': VERSION}], 'metadata': {'product_type': 'addon'}})

# ---------------------------------------------------------------- the fish
SIZES = [(float(a), int(b), n) for n, a, b in re.findall(r"name: '([^']+)', blocks: ([\d.]+), from: (\d+)", open(os.path.join(BP, 'scripts/config.js')).read())]; assert len(SIZES) == 4
swim = {'minecraft:behavior.panic': {'priority': 0, 'speed_multiplier': 2.2}, 'minecraft:behavior.random_swim': {'priority': 3, 'speed_multiplier': 1, 'xz_dist': 12, 'y_dist': 4, 'interval': 0},
        'minecraft:behavior.swim_idle': {'priority': 5, 'idle_time': 4.0, 'success_rate': .06}}
event = lambda add=(), rem=(): {**({'add': {'component_groups': list(add)}} if add else {}), **({'remove': {'component_groups': list(rem)}} if rem else {})}
bp('entities/largemouth_bass.json', {'format_version': '1.21.100', 'minecraft:entity': {
    'description': {'identifier': 'bass:largemouth', 'is_spawnable': True, 'is_summonable': True, 'spawn_category': 'water_creature', 'properties': {
        'bass:cm': {'type': 'float', 'range': [4.0, 100.0], 'default': 20.0, 'client_sync': True},
        'bass:state': {'type': 'int', 'range': [0, 6], 'default': 0, 'client_sync': True}}},
    'component_groups': {'bass:roam': swim, 'bass:wild': {'minecraft:despawn': {'despawn_from_distance': {'min_distance': 40, 'max_distance': 72}}}, 'bass:kept': {'minecraft:persistent': {}}},
    'components': {
        'minecraft:type_family': {'family': ['fish', 'bass', 'mob']}, 'minecraft:collision_box': {'width': .5, 'height': .45}, 'minecraft:health': {'value': 10, 'max': 10},
        'minecraft:breathable': {'total_supply': 32, 'suffocate_time': 0, 'breathes_water': True, 'breathes_air': False, 'generates_bubbles': False},
        'minecraft:interact': {'interactions': [{'interact_text': 'action.interact.bass_pickup', 'swing': True, 'cooldown': .3, 'on_interact': {'event': 'bass:handled', 'target': 'self', 'filters': {'all_of': [
            {'test': 'is_family', 'subject': 'other', 'operator': '==', 'value': 'player'}, {'test': 'in_water', 'subject': 'self', 'operator': '==', 'value': False}]}}}]},
        'minecraft:nameable': {}, 'minecraft:movement': {'value': .1}, 'minecraft:underwater_movement': {'value': .09}, 'minecraft:movement.sway': {'sway_amplitude': 0.0, 'max_turn': 12},
        'minecraft:navigation.generic': {'is_amphibious': False, 'can_path_over_water': False, 'can_swim': True, 'can_walk': False, 'can_breach': False, 'can_sink': False},
        'minecraft:physics': {}, 'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': True}, 'minecraft:jump.static': {},
        'minecraft:knockback_resistance': {'value': 1.0},
        'minecraft:conditional_bandwidth_optimization': {}, 'minecraft:loot': {'table': 'loot_tables/entities/largemouth_bass.json'}},
    'events': {'minecraft:entity_spawned': event(['bass:roam', 'bass:wild']), 'bass:take_over': event(rem=['bass:roam']), 'bass:let_go': event(['bass:roam']),
               'bass:handled': {},                                      # picked up by hand; scripts/stringer.js does the rest
               'bass:keep': event(['bass:kept'], ['bass:wild'])}}})
bp('loot_tables/entities/largemouth_bass.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:cod', 'weight': 1}]}]})
tag = lambda t, op='==': {'test': 'has_biome_tag', 'operator': op, 'value': t}
water = lambda weight, herd, top, biomes: {'minecraft:spawns_on_surface': {}, 'minecraft:spawns_underwater': {}, 'minecraft:distance_filter': {'min': 12, 'max': 40}, 'minecraft:weight': {'default': weight},
    'minecraft:density_limit': {'surface': 10}, 'minecraft:height_filter': {'min': 40, 'max': top}, 'minecraft:herd': herd, 'minecraft:biome_filter': biomes}
bp('spawn_rules/largemouth_bass.json', {'format_version': '1.8.0', 'minecraft:spawn_rules': {'description': {'identifier': 'bass:largemouth', 'population_control': 'water_animal'}, 'conditions': [
    water(80, {'min_size': 1, 'max_size': 3}, 120, [{'any_of': [tag('river'), tag('swamp'), tag('mangrove_swamp')]}, tag('frozen', '!=')]),
    water(60, {'min_size': 1, 'max_size': 2}, 160, [{'any_of': [tag(b) for b in ('overworld', 'plains', 'forest', 'taiga', 'jungle', 'savanna', 'birch', 'flower_forest', 'extreme_hills', 'meadow', 'cherry_grove', 'desert')]}] + [tag(b, '!=') for b in ('ocean', 'river', 'swamp', 'mangrove_swamp', 'frozen')])]}})

P = "query.property('bass:%s')"
CM, ST = P % 'cm', P % 'state'
fishy = {k: 'animation.largemouth_bass.' + k for k in ('idle', 'swim', 'burst', 'turn', 'stalk', 'strike', 'fight', 'jump', 'flop')}
write_json('entity/largemouth_bass.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
    'identifier': 'bass:largemouth', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/largemouth_bass'}, 'geometry': {'default': 'geometry.largemouth_bass'},
    'animations': {**fishy, 'tilt': 'animation.largemouth_bass.tilt', 'state': 'controller.animation.largemouth_bass.state'},
    'scripts': {'scale': f'({CM} < {SIZES[1][1]} ? {SIZES[0][0]} : ({CM} < {SIZES[2][1]} ? {SIZES[1][0]} : ({CM} < {SIZES[3][1]} ? {SIZES[2][0]} : {SIZES[3][0]}))) / 3.0',
        'initialize': ['variable.turn = 0;', 'variable.pitch = 0;', 'variable.move = 0;'],
        'pre_animation': ['variable.turn = math.lerp(variable.turn, math.clamp(query.yaw_speed / -110, -1, 1), 0.10);',
            'variable.pitch = math.lerp(variable.pitch, math.clamp(math.atan2(query.vertical_speed, math.max(query.ground_speed, 0.6)) * -0.8, -55, 55), 0.12);',
            'variable.move = math.lerp(variable.move, math.clamp(query.ground_speed / 0.7, 0, 1), 0.10);'],
        'animate': ['state', {'turn': 'query.is_in_water'}, {'tilt': f'query.is_in_water || {ST} == 5'}]},
    'render_controllers': ['controller.render.bass'], 'spawn_egg': {'base_color': '#4B5A3C', 'overlay_color': '#DDDCC4'}}}})
names = {1: 'stalk', 2: 'strike', 3: 'burst', 4: 'fight', 5: 'jump'}
BEACHED = f'!query.is_in_water && {ST} != 5'
def state(anims, me):
    go = [{'flop': BEACHED}] if me != 'flop' else []
    go += [{n: f'{ST} == {i}'} for i, n in names.items() if n != me]
    if me != 'roam': go.append({'roam': f'{ST} == 0' + (' && query.is_in_water' if me == 'flop' else '')})
    return {'animations': anims, 'transitions': go, 'blend_transition': .08 if me == 'strike' else .22}
if True:
    states = {'roam': state([{'idle': '1 - variable.move'}, {'swim': 'variable.move'}], 'roam'), 'flop': state(['flop'], 'flop')}
    states.update({n: state([n], n) for n in names.values()})
    write_json('animation_controllers/largemouth_bass.animation_controllers.json', {'format_version': '1.10.0', 'animation_controllers': {'controller.animation.largemouth_bass.state': {'initial_state': 'roam', 'states': states}}})
write_json('render_controllers/bass.render_controllers.json', {'format_version': '1.8.0', 'render_controllers': {
    'controller.render.bass': {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default']},
    'controller.render.bass_lure': {'arrays': {'geometries': {'Array.shape': ['Geometry.popper', 'Geometry.minnow', 'Geometry.grub']}, 'textures': {'Array.skin': ['Texture.popper', 'Texture.minnow', 'Texture.grub']}},
        'geometry': f"Array.shape[{P % 'kind'}]", 'materials': [{'*': 'Material.default'}], 'textures': [f"Array.skin[{P % 'kind'}]"]}}})

# ---------------------------------------------------------------- the lure in the water, and its line
rng = lambda lo, hi, d=0.0: {'type': 'float', 'range': [lo, hi], 'default': d, 'client_sync': True}
bp('entities/lure.json', {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': 'bass:lure', 'is_spawnable': False, 'is_summonable': True, 'properties': {
        'bass:kind': {'type': 'int', 'range': [0, 2], 'default': 0, 'client_sync': True}, 'bass:go': rng(0.0, 1.0), 'bass:yaw': rng(-180.0, 180.0),
        'bass:ll': rng(0.0, 64.0, 1.0), 'bass:lp': rng(-90.0, 90.0), 'bass:ly': rng(-180.0, 180.0)}},
    'components': {'minecraft:type_family': {'family': ['lure', 'inanimate']}, 'minecraft:collision_box': {'width': .2, 'height': .2}, 'minecraft:health': {'value': 1, 'max': 1},
        'minecraft:physics': {'has_gravity': False, 'has_collision': True}, 'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False},
        'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:breathable': {'breathes_water': True, 'breathes_air': True}, 'minecraft:fire_immune': {}}}})
KINDS = ['popper', 'minnow', 'grub']
write_json('entity/lure.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
    'identifier': 'bass:lure', 'materials': {'default': 'entity_alphatest'}, 'textures': {k: f'textures/entity/bass_lure_{k}' for k in KINDS}, 'geometry': {k: f'geometry.bass_lure_{k}' for k in KINDS},
    'animations': {**{k: f'animation.bass_lure.{k}' for k in KINDS}, 'line': 'animation.bass_lure.line', 'heading': 'animation.bass_lure.heading'},
    'scripts': {'initialize': ['variable.go = 0;', f"variable.ll = {P % 'll'};", f"variable.lp = {P % 'lp'};", f"variable.ly = {P % 'ly'};"],
        'pre_animation': [f"variable.go = math.lerp(variable.go, {P % 'go'}, 0.15);", f"variable.ll = math.lerp(variable.ll, {P % 'll'}, 0.35);",
            f"variable.lp = math.lerp(variable.lp, {P % 'lp'}, 0.35);", f"variable.ly = math.lerprotate(variable.ly, {P % 'ly'}, 0.35);"],
        'animate': ['line', 'heading'] + [{k: f"{P % 'kind'} == {i}"} for i, k in enumerate(KINDS)]},
    'render_controllers': ['controller.render.bass_lure']}}})

# ---------------------------------------------------------------- items
def item(name, comps, category='equipment', group=None):
    bp(f'items/{name}.json', {'format_version': '1.21.100', 'minecraft:item': {'description': {'identifier': 'bass:' + name, 'menu_category': {'category': category, **({'group': group} if group else {})}},
        'components': {'minecraft:display_name': {'value': f'item.bass:{name}'}, **comps}}})
item('rod', {'minecraft:icon': 'bass_rod', 'minecraft:max_stack_size': 1, 'minecraft:hand_equipped': True, 'minecraft:interact_button': 'เหวี่ยง / กรอ',
    'minecraft:use_modifiers': {'use_duration': 3600, 'movement_modifier': .8}})
for k in KINDS: item(f'lure_{k}', {'minecraft:icon': f'bass_lure_{k}', 'minecraft:max_stack_size': 16})
item('feed', {'minecraft:icon': 'bass_feed', 'minecraft:max_stack_size': 64, 'minecraft:interact_button': 'โปรยอาหาร'}, 'nature')
item('net', {'minecraft:icon': 'bass_net', 'minecraft:max_stack_size': 1, 'minecraft:hand_equipped': True, 'minecraft:interact_button': 'ตักปลา', 'minecraft:use_modifiers': {'use_duration': 3600, 'movement_modifier': .9}})
for i, (blocks, _, name) in enumerate(SIZES, 1):
    item(f'egg_{i}', {'minecraft:icon': f'bass_egg_{i}', 'minecraft:max_stack_size': 64, 'minecraft:interact_button': 'วางปลา'}, 'nature')
HANDS = [s[0] for s in SIZES] + [SIZES[-1][0]] * 2     # length of the fish in each catch item; 5 and 6 only hold fish caught before version 1.1
for i in range(1, len(HANDS) + 1):
    item(f'catch_{i}', {'minecraft:icon': 'bass_catch', 'minecraft:max_stack_size': 1, 'minecraft:interact_button': 'เมนูปลา'}, 'none')
player_only = "query.is_owner_identifier_any('minecraft:player')"
def attachable(name, tex, geo, anims, pre, animate):
    write_json(f'attachables/{name}.json', {'format_version': '1.20.30', 'minecraft:attachable': {'description': {'identifier': 'bass:' + name, 'materials': {'default': 'entity_alphatest', 'enchanted': 'entity_alphatest_glint'},
        'textures': {'default': tex, 'enchanted': 'textures/misc/enchanted_item_glint'}, 'geometry': {'default': geo}, 'animations': anims, 'scripts': {'pre_animation': pre, 'animate': animate}, 'render_controllers': ['controller.render.bass']}}})
views = [{'hold_first_person': 'context.is_first_person == 1.0'}, {'hold_third_person': 'context.is_first_person == 0.0'}]
hold = lambda k: {v: f'animation.{k}.{v}' for v in ('hold_first_person', 'hold_third_person')}
attachable('rod', 'textures/entity/bass_rod', 'geometry.bass_rod', {**hold('bass_rod'), 'reel': 'animation.bass_rod.reel'},
    ['variable.pull = math.lerp(variable.pull ?? 0, query.main_hand_item_use_duration > 0 ? 1 : 0, 0.12);'], views + [{'reel': 'variable.pull'}])
attachable('net', 'textures/entity/bass_net', 'geometry.bass_net', {**hold('bass_net'), 'scoop': 'animation.bass_net.scoop'},
    ['variable.dip = math.lerp(variable.dip ?? 0, query.main_hand_item_use_duration > 0 ? 1 : 0, 0.22);'], views + ['scoop'])
for i, blocks in enumerate(HANDS, 1):
    attachable(f'catch_{i}', 'textures/entity/largemouth_bass', 'geometry.largemouth_bass_held', {**hold('largemouth_bass'), 'held': 'animation.largemouth_bass.held'}, [f'variable.length = {blocks*16/.9375:.2f};'], views + ['held'])
write_json('textures/item_texture.json', {'resource_pack_name': 'bass', 'texture_name': 'atlas.items', 'texture_data': {k: {'textures': f'textures/items/{k}'} for k in ['bass_rod', 'bass_net', 'bass_feed', 'bass_catch'] + [f'bass_egg_{i}' for i in range(1, 5)] + [f'bass_lure_{k}' for k in KINDS]}})

# ---------------------------------------------------------------- recipes
I = lambda n: {'item': 'minecraft:' + n}
def recipe(name, unlock, count=1, **body):
    kind = 'shaped' if 'pattern' in body else 'shapeless'
    bp(f'recipes/{name}.json', {'format_version': '1.20.10', f'minecraft:recipe_{kind}': {'description': {'identifier': f'bass:{name}'}, 'tags': ['crafting_table'], 'unlock': [I(unlock)], **body, 'result': {'item': 'bass:' + name.split('.')[0], 'count': count}}})
recipe('rod', 'stick', pattern=['  S', ' ST', 'SIT'], key={'S': I('stick'), 'T': I('string'), 'I': I('iron_ingot')})
recipe('net', 'stick', pattern=[' TT', ' TT', 'S  '], key={'S': I('stick'), 'T': I('string')})
recipe('lure_popper', 'iron_nugget', ingredients=[I('iron_nugget'), I('feather'), I('red_dye'), {'tag': 'minecraft:planks'}])
recipe('lure_minnow', 'iron_nugget', ingredients=[I('iron_nugget'), I('iron_nugget'), I('lapis_lazuli'), {'tag': 'minecraft:planks'}])
recipe('lure_grub', 'iron_nugget', ingredients=[I('iron_nugget'), I('string'), I('green_dye'), I('dried_kelp')])
recipe('feed', 'wheat_seeds', 6, ingredients=[I('cod'), I('wheat_seeds'), I('wheat_seeds')])
recipe('feed.salmon', 'wheat_seeds', 6, ingredients=[I('salmon'), I('wheat_seeds'), I('wheat_seeds')])
recipe('feed.plain', 'wheat_seeds', 3, ingredients=[I('bone_meal'), I('wheat_seeds'), I('wheat_seeds'), I('wheat_seeds')])

# ---------------------------------------------------------------- texts
lang = {'entity.bass:largemouth.name': 'Largemouth Bass', 'item.spawn_egg.entity.bass:largemouth.name': 'ไข่เกิด Largemouth Bass (สุ่มขนาด)', **{f'item.bass:egg_{i}': f'ไข่เกิด Largemouth Bass ตัว{n} ({b:g} บล็อก)' for i, (b, _, n) in enumerate(SIZES, 1)}, 'entity.bass:lure.name': 'เหยื่อปลอม', 'action.interact.bass_pickup': 'หยิบปลา',
    'item.bass:rod': 'คันเบ็ดตีเหยื่อปลอม', 'item.bass:lure_popper': 'เหยื่อ Popper', 'item.bass:lure_minnow': 'เหยื่อ Minnow', 'item.bass:lure_grub': 'เหยื่อ Grub',
    'item.bass:net': 'กระชอนตักปลา', 'item.bass:feed': 'อาหารปลา', **{f'item.bass:catch_{i}': 'Largemouth Bass' for i in range(1, 7)}}
for base in (RP, BP):
    os.makedirs(os.path.join(base, 'texts'), exist_ok=True)
    with open(os.path.join(base, 'texts/en_US.lang'), 'w') as f: f.write(''.join(f'{k}={v}\n' for k, v in lang.items()))
    write_json('texts/languages.json', ['en_US'], base)
print('pack written')
