#!/usr/bin/env python3
"""Every JSON file of the add-on that is not a model: manifests, entities, items, recipes, texts."""
import json, os, subprocess, uuid
from plates import ROOT, RP, write_json
BP = os.path.join(ROOT, 'behavior_pack')
VERSION, ENGINE = [2, 0, 0], [1, 26, 70]
uid = lambda k: str(uuid.uuid5(uuid.NAMESPACE_URL, 'bass-fishing-addon/' + k))
bp = lambda path, data: write_json(path, data, BP)

# ---------------------------------------------------------------- manifests
head = lambda k, name, text: {'name': name, 'description': text, 'uuid': uid(k), 'version': VERSION, 'min_engine_version': ENGINE}
bp('manifest.json', {'format_version': 2, 'header': head('bp', 'Bass Fishing 2.0 (Behavior)', 'ตกปลาแบส เทราต์ peacock bass dorado mahseer arowana barramundi carp และ bluegill ด้วยเหยื่อปลอมและเหยื่อสด'),
    'modules': [{'type': 'data', 'uuid': uid('bp-data'), 'version': VERSION}, {'type': 'script', 'language': 'javascript', 'entry': 'scripts/main.js', 'uuid': uid('bp-script'), 'version': VERSION}],
    'dependencies': [{'uuid': uid('rp'), 'version': VERSION}, {'module_name': '@minecraft/server', 'version': '2.12.0'}, {'module_name': '@minecraft/server-ui', 'version': '2.4.0'}],
    'metadata': {'product_type': 'addon'}})
write_json('manifest.json', {'format_version': 2, 'header': head('rp', 'Bass Fishing 2.0 (Resources)', 'โมเดลและท่าทางของปลาทุกชนิด'),
    'modules': [{'type': 'resources', 'uuid': uid('rp-data'), 'version': VERSION}], 'dependencies': [{'uuid': uid('bp'), 'version': VERSION}], 'capabilities': ['pbr'], 'metadata': {'product_type': 'addon'}})

# ---------------------------------------------------------------- the fish
# The species and lures come straight from the script's own settings.
FISH, LURES = json.loads(subprocess.run(['node', '--input-type=module', '-'], text=True, capture_output=True, check=True,
    input=open(os.path.join(BP, 'scripts/config.js')).read() + '\nconsole.log(JSON.stringify([SPECIES, LURES]))').stdout)
KINDS = [l['key'] for l in LURES]
BIG, SMALL = ({k: f for k, f in FISH.items() if bool(f.get('small')) == s} for s in (False, True))          # the game fish, and those that swim in schools
eggs = lambda F: [''] if F.get('small') else [str(i) for i in range(1, len(F['sizes']) + 1)]
short = lambda i: i.split(':')[1]
event = lambda add=(), rem=(): {**({'add': {'component_groups': list(add)}} if add else {}), **({'remove': {'component_groups': list(rem)}} if rem else {})}
tag = lambda t, op='==': {'test': 'has_biome_tag', 'operator': op, 'value': t}
not_any = lambda *names: [tag(n, '!=') for n in names]
def water(weight, most, herd, top, biomes): return {'minecraft:spawns_on_surface': {}, 'minecraft:spawns_underwater': {}, 'minecraft:distance_filter': {'min': 12, 'max': 40}, 'minecraft:weight': {'default': weight},
    'minecraft:density_limit': {'surface': most}, 'minecraft:height_filter': {'min': 40, 'max': top}, 'minecraft:herd': {'min_size': 1, 'max_size': herd}, 'minecraft:biome_filter': biomes}
COLD = 'spawns_cold_variant_farm_animals'            # taiga, hills, snow, frozen rivers
RIVERS = {'any_of': [tag('river'), tag('swamp'), tag('mangrove_swamp')]}
LAND = [{'any_of': [tag('overworld'), tag('overworld_generation')]}, *not_any('ocean', 'river', 'swamp', 'mangrove_swamp', 'caves')]
# (weight, most in one area, herd) in ordinary country and in the cold; None: not there at all
# Bluegill come in groups, which scripts/bait.js puts out itself; peacock bass, dorado and mahseer likewise, by scripts/stock.js.
WHERE = {'lb': ((80, 9, 3), (8, 2, 1)), 'sb': ((12, 2, 1), (80, 7, 2)), 'rt': (None, (60, 8, 5)), 'bt': (None, (30, 6, 4)), 'pb': (None, None), 'gd': (None, None), 'gm': (None, None), 'ar': (None, None), 'bm': (None, None), 'cp': (None, None), 'bg': (None, None)}
EGG = {'lb': ('#4B5A3C', '#DDDCC4'), 'sb': ('#6B4E2C', '#D9C08C'), 'rt': ('#A79A62', '#D58F86'), 'bt': ('#8A6A34', '#E8C66A'), 'pb': ('#7E8A34', '#D8421E'), 'gd': ('#D9A21C', '#C24A12'), 'gm': ('#A8A294', '#F0B83C'), 'ar': ('#3A1E1A', '#D8A63A'), 'bm': ('#7C868A', '#E8ECEC'), 'cp': ('#6E4A1C', '#C98A34'), 'bg': ('#35504A', '#E39A3C')}
P = "query.property('bass:%s')"
CM, ST = P % 'cm', P % 'state'
AIRBORNE = f'({ST} == 5 || {ST} == 6)'
names = {1: 'stalk', 2: 'strike', 3: 'burst', 4: 'fight', 5: 'jump'}
def controller(who, names):
    def state(anims, me):
        go = [{'flop': f'!query.is_in_water && !{AIRBORNE}'}] if me != 'flop' else []
        go += [{n: f'{ST} == {i}'} for i, n in names.items() if n != me]
        if me != 'roam': go.append({'roam': f'{ST} == 0' + (' && query.is_in_water' if me == 'flop' else '')})
        return {'animations': anims, 'transitions': go, 'blend_transition': .08 if me == 'strike' else .22}
    states = {'roam': state([{'idle': '1 - variable.move'}, {'swim': 'variable.move'}], 'roam'), 'flop': state(['flop'], 'flop'), **{n: state([n], n) for n in names.values()}}
    write_json(f'animation_controllers/{who}.animation_controllers.json', {'format_version': '1.10.0', 'animation_controllers': {f'controller.animation.{who}.state': {'initial_state': 'roam', 'states': states}}})
controller('largemouth_bass', names); controller('bluegill', names); controller('peacock_bass', names); controller('barramundi', names); controller('common_carp', {**names, 7: 'graze'})
SMOOTH = ('rt', 'bt', 'gd', 'gm', 'ar')               # always on the move: long easy turns, and leaps for the fun of it
for k in ('rainbow_trout', 'brown_trout', 'golden_dorado', 'golden_mahseer', 'asian_arowana'): controller(k, {**names, 6: 'leap'})

PICKUP = {'interactions': [{'interact_text': 'action.interact.bass_pickup', 'swing': True, 'cooldown': .3, 'on_interact': {'event': 'bass:handled', 'target': 'self', 'filters': {'all_of': [
    {'test': 'is_family', 'subject': 'other', 'operator': '==', 'value': 'player'}, {'test': 'in_water', 'subject': 'self', 'operator': '==', 'value': False}]}}}]}
for K, F in BIG.items():
    model, moves, S = F['model'], F['moves'], F['sizes']
    bp(f'entities/{model}.json', {'format_version': '1.21.100', 'minecraft:entity': {
        'description': {'identifier': F['type'], 'is_spawnable': True, 'is_summonable': True, 'spawn_category': 'water_creature', 'properties': {
            'bass:cm': {'type': 'float', 'range': [4.0, 100.0], 'default': 20.0, 'client_sync': True},
            'bass:state': {'type': 'int', 'range': [0, 7 if K == 'cp' else 6], 'default': 0, 'client_sync': True}}},
        # Swimming about is up to scripts/roam.js. Fish saved before version 1.2 still carry the group bass:roam.
        'component_groups': {**({'bass:roam': {}} if K == 'lb' else {}), 'bass:wild': {'minecraft:despawn': {'despawn_from_distance': {'min_distance': 40, 'max_distance': 72}}}, 'bass:kept': {'minecraft:persistent': {}}},
        'components': {
            'minecraft:type_family': {'family': ['fish', 'bass_fish', 'mob']}, 'minecraft:collision_box': {'width': .5, 'height': .45}, 'minecraft:health': {'value': 10, 'max': 10},
            'minecraft:breathable': {'total_supply': 32, 'suffocate_time': 0, 'breathes_water': True, 'breathes_air': False, 'generates_bubbles': False},
            'minecraft:interact': PICKUP,
            'minecraft:nameable': {}, 'minecraft:movement': {'value': .1}, 'minecraft:underwater_movement': {'value': .09}, 'minecraft:movement.sway': {'sway_amplitude': 0.0, 'max_turn': 12},
            'minecraft:navigation.generic': {'is_amphibious': False, 'can_path_over_water': False, 'can_swim': True, 'can_walk': False, 'can_breach': False, 'can_sink': False},
            'minecraft:physics': {}, 'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': True}, 'minecraft:jump.static': {},
            'minecraft:knockback_resistance': {'value': 1.0},
            'minecraft:conditional_bandwidth_optimization': {}, 'minecraft:loot': {'table': 'loot_tables/entities/largemouth_bass.json'}},
        'events': {'minecraft:entity_spawned': event(['bass:wild']),
                   'bass:handled': {},                                  # picked up by hand; scripts/stringer.js does the rest
                   'bass:keep': event(['bass:kept'], ['bass:wild'])}}})
    normal, cold = WHERE[K]; rules = []
    if normal: w, most, herd = normal; rules += [water(w, most, herd, 120, [RIVERS, *not_any(COLD)]), water(w * .75, most, min(2, herd), 160, LAND + not_any(COLD))]
    if cold: w, most, herd = cold; rules.append(water(w, most, herd, 200, [tag(COLD), *not_any('ocean', 'caves')]))
    if rules: bp(f'spawn_rules/{model}.json', {'format_version': '1.8.0', 'minecraft:spawn_rules': {'description': {'identifier': F['type'], 'population_control': 'water_animal'}, 'conditions': rules}})
    size = str(S[-1]['blocks'])
    for i in range(len(S) - 1, 0, -1): size = f"({CM} < {S[i]['from']} ? {S[i-1]['blocks']} : {size})"
    acts = ['idle', 'swim', 'turn', 'flop', *names.values()] + (['leap'] if K in SMOOTH else []) + (['graze'] if K == 'cp' else [])
    write_json(f'entity/{model}.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': F['type'], 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': f'textures/entity/{model}'}, 'geometry': {'default': f'geometry.{model}'},
        'animations': {**{k: f'animation.{moves}.{k}' for k in acts}, 'tilt': f'animation.{moves}.tilt', 'state': f'controller.animation.{moves}.state'},
        'scripts': {'scale': f'{size} / 3.0',
            'initialize': ['variable.turn = 0;', 'variable.pitch = 0;', 'variable.move = 0;'],
            'pre_animation': ['variable.turn = math.lerp(variable.turn, math.clamp(query.yaw_speed / -110, -1, 1), ' + ('0.07);' if K in SMOOTH else '0.10);'),
                'variable.pitch = math.lerp(variable.pitch, math.clamp(math.atan2(query.vertical_speed, math.max(query.ground_speed, 0.6)) * -0.8, -55, 55), 0.12);',
                'variable.move = math.lerp(variable.move, math.clamp(query.ground_speed / 0.7, 0, 1), 0.10);'],
            'animate': ['state', {'turn': 'query.is_in_water'}, {'tilt': f'query.is_in_water || {AIRBORNE}'}]},
        'render_controllers': ['controller.render.bass'], 'spawn_egg': {'base_color': EGG[K][0], 'overlay_color': EGG[K][1]}}}})
bp('loot_tables/entities/largemouth_bass.json', {'pools': [{'rolls': 1, 'entries': [{'type': 'item', 'name': 'minecraft:cod', 'weight': 1}]}]})
write_json('render_controllers/bass.render_controllers.json', {'format_version': '1.8.0', 'render_controllers': {
    'controller.render.bass': {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default']},
    'controller.render.bass_lit': {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default'], 'ignore_lighting': True},
    # fish further back in the live well take on the colour of the water
    'controller.render.bass_deep': {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default'], 'ignore_lighting': True,
        'overlay_color': {'r': '0.16', 'g': '0.5', 'b': '0.6', 'a': 'math.clamp((3 - variable.z) * 0.035, 0, 0.45)'}},
    'controller.render.bass_lure': {'arrays': {'geometries': {'Array.shape': [f'Geometry.{k}' for k in KINDS]}, 'textures': {'Array.skin': [f'Texture.{k}' for k in KINDS]}},
        'geometry': f"Array.shape[{P % 'kind'}]", 'materials': [{'*': 'Material.default'}], 'textures': [f"Array.skin[{P % 'kind'}]"]},
    # hooks: only the bait that is on them shows
    'controller.render.bass_rig': {'arrays': {'geometries': {'Array.shape': [f'Geometry.{k}' for k in KINDS]}, 'textures': {'Array.skin': [f'Texture.{k}' for k in KINDS]}},
        'geometry': f"Array.shape[{P % 'kind'}]", 'materials': [{'*': 'Material.default'}], 'textures': [f"Array.skin[{P % 'kind'}]"],
        'part_visibility': [{'*': True}, {'bread': f"{P % 'bait'} == 1"}, {'worm*': f"{P % 'bait'} == 2"}]}}})
RIGS = [l['key'] for l in LURES if l.get('rig')]; FIRST = KINDS.index(RIGS[0])          # they come last in the list

# ---------------------------------------------------------------- the lure in the water, and its line
rng = lambda lo, hi, d=0.0: {'type': 'float', 'range': [lo, hi], 'default': d, 'client_sync': True}
bp('entities/lure.json', {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': 'bass:lure', 'is_spawnable': False, 'is_summonable': True, 'properties': {
        'bass:kind': {'type': 'int', 'range': [0, len(KINDS) - 1], 'default': 0, 'client_sync': True}, 'bass:bait': {'type': 'int', 'range': [0, 2], 'default': 0, 'client_sync': True}, 'bass:hang': rng(0.0, 24.0), 'bass:go': rng(0.0, 1.0), 'bass:yaw': rng(-180.0, 180.0),
        'bass:ll': rng(0.0, 64.0, 1.0), 'bass:lp': rng(-90.0, 90.0), 'bass:ly': rng(-180.0, 180.0)}},
    'components': {'minecraft:type_family': {'family': ['lure', 'inanimate']}, 'minecraft:collision_box': {'width': .2, 'height': .2}, 'minecraft:health': {'value': 1, 'max': 1},
        'minecraft:physics': {'has_gravity': False, 'has_collision': True}, 'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False},
        'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:breathable': {'breathes_water': True, 'breathes_air': True}, 'minecraft:fire_immune': {}}}})
write_json('entity/lure.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
    'identifier': 'bass:lure', 'materials': {'default': 'entity_alphatest'}, 'textures': {k: f'textures/entity/bass_lure_{k}' for k in KINDS}, 'geometry': {k: f'geometry.bass_lure_{k}' for k in KINDS},
    'animations': {**{k: f'animation.bass_lure.{k}' for k in KINDS}, 'line': 'animation.bass_lure.line', 'heading': 'animation.bass_lure.heading'},
    'scripts': {'initialize': ['variable.go = 0;', f"variable.hang = {P % 'hang'};", f"variable.ll = {P % 'll'};", f"variable.lp = {P % 'lp'};", f"variable.ly = {P % 'ly'};"],
        'pre_animation': [f"variable.go = math.lerp(variable.go, {P % 'go'}, 0.15);", f"variable.hang = math.lerp(variable.hang, {P % 'hang'}, 0.35);", f"variable.ll = math.lerp(variable.ll, {P % 'll'}, 0.35);",
            f"variable.lp = math.lerp(variable.lp, {P % 'lp'}, 0.35);", f"variable.ly = math.lerprotate(variable.ly, {P % 'ly'}, 0.35);"],
        'animate': ['line', 'heading'] + [{k: f"{P % 'kind'} == {i}"} for i, k in enumerate(KINDS)]},
    'render_controllers': [{'controller.render.bass_lure': f"{P % 'kind'} < {FIRST}"}, {'controller.render.bass_rig': f"{P % 'kind'} >= {FIRST}"}]}}})

# ---------------------------------------------------------------- live bait on the hook: a small fish that goes where scripts/rig.js puts it
for food, K in (('minnow', 'minnow'), ('shiner', 'shiner'), ('bluegill', 'bg')):
    F = FISH[K]; bp(f'entities/bait_{food}.json', {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': f'bass:bait_{food}', 'is_spawnable': False, 'is_summonable': True, 'properties': {'bass:size': rng(.05, 1.0, .15)}},
        'components': {'minecraft:type_family': {'family': ['bass_hooked', 'inanimate']}, 'minecraft:collision_box': {'width': .1, 'height': .1}, 'minecraft:physics': {'has_gravity': False, 'has_collision': False}, 'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False},
            'minecraft:health': {'value': 1, 'max': 1}, 'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:breathable': {'breathes_water': True, 'breathes_air': True}, 'minecraft:fire_immune': {}}}})
    write_json(f'entity/bait_{food}.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': f'bass:bait_{food}', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': f"textures/entity/{F['model']}"},
        'geometry': {'default': f"geometry.{F['model']}"}, 'animations': {'swim': f"animation.{F['moves']}.swim"}, 'scripts': {'scale': f"{P % 'size'} / 3.0", 'animate': ['swim']}, 'render_controllers': ['controller.render.bass']}}})

# ---------------------------------------------------------------- small fish that swim in schools
for K, F in SMALL.items():
    bp(f"entities/{F['model']}.json", {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': F['type'], 'is_spawnable': False, 'is_summonable': True, 'properties': {
            'bass:cm': {'type': 'float', 'range': [4.0, 100.0], 'default': 8.0, 'client_sync': False}, 'bass:state': {'type': 'int', 'range': [0, 6], 'default': 0, 'client_sync': True}}},
        'component_groups': {'bass:wild': {'minecraft:despawn': {'despawn_from_distance': {'min_distance': 40, 'max_distance': 64}}}, 'bass:kept': {'minecraft:persistent': {}}},
        'components': {'minecraft:type_family': {'family': ['fish', 'bass_bait', 'mob']}, 'minecraft:collision_box': {'width': .25, 'height': .22}, 'minecraft:health': {'value': 1, 'max': 1}, 'minecraft:nameable': {}, 'minecraft:interact': PICKUP,
            'minecraft:breathable': {'total_supply': 32, 'suffocate_time': 0, 'breathes_water': True, 'breathes_air': False, 'generates_bubbles': False}, 'minecraft:physics': {}, 'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': True},
            'minecraft:movement': {'value': .1}, 'minecraft:underwater_movement': {'value': .09}, 'minecraft:navigation.generic': {'can_swim': True, 'can_walk': False, 'can_sink': False}, 'minecraft:movement.sway': {'sway_amplitude': 0.0}, 'minecraft:jump.static': {},
            'minecraft:conditional_bandwidth_optimization': {}, 'minecraft:loot': {'table': 'loot_tables/empty.json'}},
        'events': {'minecraft:entity_spawned': event(['bass:wild']), 'bass:handled': {}, 'bass:keep': event(['bass:kept'], ['bass:wild'])}}})
    write_json(f"entity/{F['model']}.entity.json", {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': F['type'], 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': f"textures/entity/{F['model']}"},
        'geometry': {'default': f"geometry.{F['model']}"}, 'animations': {k: f'animation.baitfish.{k}' for k in ('idle', 'swim', 'dart', 'flop')},
        'scripts': {'scale': f"{F['sizes'][0]['blocks']} / 3.0", 'initialize': ['variable.move = 0;', 'variable.rush = 0;', 'variable.dry = 0;'],
            'pre_animation': [f'variable.dry = math.lerp(variable.dry, query.is_in_water || {AIRBORNE} ? 0 : 1, 0.3);', 'variable.move = math.lerp(variable.move, math.clamp(query.ground_speed / 0.7, 0, 1), 0.12);', 'variable.rush = math.lerp(variable.rush, math.clamp((query.ground_speed - 1.8) / 1.5, 0, 1), 0.25);'],
            'animate': [{'idle': '(1 - variable.move) * (1 - variable.dry)'}, {'swim': 'variable.move * (1 - variable.rush) * (1 - variable.dry)'}, {'dart': 'variable.rush * (1 - variable.dry)'}, {'flop': 'variable.dry'}]},
        'render_controllers': ['controller.render.bass']}}})

# ---------------------------------------------------------------- the bass boat, its helm (what you tap to drive) and the unseen deck
STILL = {'minecraft:physics': {'has_gravity': False, 'has_collision': False}, 'minecraft:pushable': {'is_pushable': False, 'is_pushable_by_piston': False}, 'minecraft:health': {'value': 20, 'max': 20},
    'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:breathable': {'breathes_water': True, 'breathes_air': True}, 'minecraft:fire_immune': {}, 'minecraft:persistent': {}, 'minecraft:knockback_resistance': {'value': 1.0}}
seat = lambda right, up, ahead: {'position': [-right, up, ahead]}
bp('entities/boat.json', {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': 'bass:boat', 'is_spawnable': False, 'is_summonable': True, 'properties': {
        'bass:go': {'type': 'int', 'range': [0, 2], 'default': 0, 'client_sync': True}, 'bass:steer': rng(-1.0, 1.0)}},
    'components': {'minecraft:type_family': {'family': ['bass_boat', 'inanimate']}, 'minecraft:collision_box': {'width': .2, 'height': .2}, **STILL,
        # the helm and the driver share a place, then come three guests. A rider's feet hang .40 below the seat's position.
        'minecraft:rideable': {'seat_count': 5, 'family_types': ['player', 'bass_helm'], 'interact_text': '', 'pull_in_entities': False, 'dismount_mode': 'on_top_center',
            'seats': [seat(.6, .38, -.81), seat(.6, .38, -.81), seat(-.6, .38, -.81), seat(0, .71, 1.62), seat(0, .71, -2.15)]}}}})
bp('entities/helm.json', {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': 'bass:helm', 'is_spawnable': False, 'is_summonable': True},
    'components': {'minecraft:type_family': {'family': ['bass_helm', 'inanimate']}, 'minecraft:collision_box': {'width': .9, 'height': .75}, **STILL,
        'minecraft:interact': {'interactions': [{'interact_text': 'action.interact.bass_drive', 'swing': False, 'cooldown': .3, 'on_interact': {'filters': {'test': 'is_family', 'subject': 'other', 'value': 'player'}, 'event': 'bass:taken', 'target': 'self'}}]}},
    'events': {'bass:taken': {}}}})
GO = P % 'go'
write_json('entity/boat.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'bass:boat', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/bass_boat'},
    'geometry': {'default': 'geometry.bass_boat'}, 'animations': {k: f'animation.bass_boat.{k}' for k in ('drift', 'cruise', 'fast')},
    'scripts': {'initialize': ['variable.steer = 0;', 'variable.plane = 0;', 'variable.under = 0;'],
        'pre_animation': [f"variable.steer = math.lerp(variable.steer, {P % 'steer'}, 0.12);", f'variable.plane = math.lerp(variable.plane, {GO} == 2 ? 1 : 0, 0.04);', f'variable.under = math.lerp(variable.under, {GO} > 0 ? 1 : 0, 0.08);'],
        'animate': [{'drift': '1 - variable.under'}, {'cruise': 'variable.under * (1 - variable.plane)'}, {'fast': 'variable.under * variable.plane'}]},
    'render_controllers': ['controller.render.bass']}}})
nothing = {'description': {'identifier': 'geometry.bass_nothing', 'texture_width': 16, 'texture_height': 16, 'visible_bounds_width': 1, 'visible_bounds_height': 1, 'visible_bounds_offset': [0, 0, 0]}, 'bones': [{'name': 'root', 'pivot': [0, 0, 0], 'cubes': [{'origin': [0, 0, 0], 'size': [0, 0, 0], 'uv': [0, 0]}]}]}
write_json('models/entity/bass_nothing.geo.json', {'format_version': '1.12.0', 'minecraft:geometry': [nothing]})
write_json('entity/helm.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'bass:helm', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/bass_boat'},
    'geometry': {'default': 'geometry.bass_nothing'}, 'render_controllers': ['controller.render.bass']}}})

# ---------------------------------------------------------------- the live well: its lid on the deck, the tank the camera looks into, and the fish shown in it
SHOW = {k: v for k, v in STILL.items() if k != 'minecraft:persistent'}
bp('entities/hatch.json', {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': 'bass:hatch', 'is_spawnable': False, 'is_summonable': True},
    'components': {'minecraft:type_family': {'family': ['bass_helm', 'inanimate']}, 'minecraft:collision_box': {'width': .75, 'height': .22}, **SHOW,
        'minecraft:interact': {'interactions': [{'interact_text': 'action.interact.bass_well', 'swing': True, 'cooldown': .3, 'on_interact': {'filters': {'test': 'is_family', 'subject': 'other', 'value': 'player'}, 'event': 'bass:taken', 'target': 'self'}}]}},
    'events': {'bass:taken': {}}}})
write_json('entity/hatch.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'bass:hatch', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/bass_boat'},
    'geometry': {'default': 'geometry.bass_nothing'}, 'render_controllers': ['controller.render.bass']}}})
def show(ident, props): bp(f"entities/{ident.split(':')[1]}.json", {'format_version': '1.21.100', 'minecraft:entity': {'description': {'identifier': ident, 'is_spawnable': False, 'is_summonable': True, **({'properties': props} if props else {})},
    'components': {'minecraft:type_family': {'family': ['bass_show', 'inanimate']}, 'minecraft:collision_box': {'width': .1, 'height': .1}, **SHOW}}})
show('bass:well', None)
write_json('entity/well.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'bass:well', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/entity/bass_well'},
    'geometry': {'default': 'geometry.bass_well'}, 'animations': {'fizz': 'animation.bass_well.fizz'}, 'scripts': {'animate': ['fizz']}, 'render_controllers': ['controller.render.bass_lit']}}})
for K, F in FISH.items():
    show(f"bass:well_{F['model']}", {**{f'bass:{k}': rng(-40.0, 40.0) for k in 'xyz'}, 'bass:sway': rng(0.0, 30.0), 'bass:front': rng(0.0, 1.0), 'bass:size': rng(.05, 2.0, .2), 'bass:seed': rng(0.0, 100.0)})
    ease = lambda v, p, k: f"variable.{v} = math.lerp(variable.{v}, {P % p}, {k});"
    write_json(f"entity/well_{F['model']}.entity.json", {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': f"bass:well_{F['model']}", 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': f"textures/entity/{F['model']}"},
        'geometry': {'default': f"geometry.{F['model']}"}, 'animations': {'idle': f"animation.{F['moves']}.idle", 'swim': f"animation.{F['moves']}.swim", 'place': 'animation.bass_well.fish'},
        'scripts': {'scale': f"{P % 'size'} / 3.0", 'initialize': [*(f"variable.{k} = {P % k};" for k in 'xyz'), f"variable.sway = {P % 'sway'};", f"variable.away = 1 - {P % 'front'};", 'variable.t = 0;', 'variable.face = 1;', 'variable.flip = 0;', 'variable.size = 0.1;'],
            'pre_animation': [*(ease(k, k, .07) for k in 'xyz'), ease('sway', 'sway', .05), f"variable.away = math.lerp(variable.away, 1 - {P % 'front'}, 0.07);", f"variable.size = {P % 'size'} / 3.0;", f"variable.flip = math.mod({P % 'seed'}, 2) >= 1 ? 1 : 0;",
                f"variable.t = query.life_time * (14 + math.mod({P % 'seed'}, 4) * 2) + {P % 'seed'} * 97;", 'variable.face = math.lerp(1, math.clamp(math.cos(variable.t) * 3, -1, 1), variable.away);'],
            'animate': ['place', {'swim': 'variable.away * 0.7'}, {'idle': '1 - variable.away * 0.7'}]},
        'render_controllers': ['controller.render.bass_deep']}}})

# low: over the cockpit floor; otherwise level with the fishing decks
bp('blocks/deck.json', {'format_version': '1.21.100', 'minecraft:block': {'description': {'identifier': 'bass:deck', 'menu_category': {'category': 'none'}, 'states': {'bass:low': [False, True]}},
    'components': {'minecraft:collision_box': {'origin': [-8, 0, -8], 'size': [16, 6.8, 16]}, 'minecraft:selection_box': False, 'minecraft:light_dampening': 0, 'minecraft:destructible_by_mining': False, 'minecraft:destructible_by_explosion': False,
        'minecraft:geometry': 'geometry.bass_nothing', 'minecraft:material_instances': {'*': {'texture': 'bass_nothing', 'render_method': 'alpha_test', 'ambient_occlusion': False, 'face_dimming': False}},
        'minecraft:tick': {'interval_range': [60, 80], 'looping': True}, 'minecraft:loot': 'loot_tables/empty.json', 'bass:deck': {}},
    'permutations': [{'condition': "query.block_state('bass:low') == true", 'components': {'minecraft:collision_box': {'origin': [-8, 0, -8], 'size': [16, 1, 16]}}}]}})
bp('loot_tables/empty.json', {})
write_json('textures/terrain_texture.json', {'resource_pack_name': 'bass', 'texture_name': 'atlas.terrain', 'padding': 8, 'num_mip_levels': 4, 'texture_data': {'bass_nothing': {'textures': 'textures/blocks/bass_nothing'}}})
write_json('blocks.json', {'format_version': '1.21.40', 'bass:deck': {'sound': 'wood'}})

# ---------------------------------------------------------------- items
def item(name, comps, category='equipment', group=None):
    bp(f'items/{name}.json', {'format_version': '1.21.100', 'minecraft:item': {'description': {'identifier': 'bass:' + name, 'menu_category': {'category': category, **({'group': group} if group else {})}},
        'components': {'minecraft:display_name': {'value': f'item.bass:{name}'}, **comps}}})
item('rod', {'minecraft:icon': 'bass_rod', 'minecraft:max_stack_size': 1, 'minecraft:hand_equipped': True, 'minecraft:interact_button': 'เหวี่ยง / กรอ',
    'minecraft:use_modifiers': {'use_duration': 3600, 'movement_modifier': .8}})
for k in KINDS: item(f'lure_{k}', {'minecraft:icon': f'bass_lure_{k}', 'minecraft:max_stack_size': 16})
for k, F in SMALL.items(): item(f'{k}_school_egg', {'minecraft:icon': f'bass_{k}_school_egg', 'minecraft:max_stack_size': 64, 'minecraft:interact_button': 'ปล่อยฝูงปลา'}, 'nature')
item('worm', {'minecraft:icon': 'bass_worm', 'minecraft:max_stack_size': 64}, 'nature')
item('feed', {'minecraft:icon': 'bass_feed', 'minecraft:max_stack_size': 64, 'minecraft:interact_button': 'โปรยอาหาร'}, 'nature')
item('boat_item', {'minecraft:icon': 'bass_boat', 'minecraft:max_stack_size': 1, 'minecraft:interact_button': 'วางเรือ / เปลี่ยนความเร็ว'})
item('net', {'minecraft:icon': 'bass_net', 'minecraft:max_stack_size': 1, 'minecraft:hand_equipped': True, 'minecraft:interact_button': 'ตักปลา', 'minecraft:use_modifiers': {'use_duration': 3600, 'movement_modifier': .9}})
HANDS = {}                                           # length of the fish in each held-fish item
for K, F in FISH.items():
    long = [z['blocks'] for z in F['sizes']]; HANDS[K] = long + [long[-1]] * (2 if K == 'lb' else 0)     # largemouth 5 and 6 only hold fish caught before version 1.1
    for i in eggs(F): item(short(F['egg']) + i, {'minecraft:icon': 'bass_' + short(F['egg']) + i, 'minecraft:max_stack_size': 64, 'minecraft:interact_button': 'วางปลา'}, 'nature')
    for i in range(1, len(HANDS[K]) + 1): item(short(F['catch']) + str(i), {'minecraft:icon': 'bass_' + short(F['catch'])[:-1], 'minecraft:max_stack_size': 1, 'minecraft:interact_button': 'เมนูปลา'}, 'none')
CRADLED = {K: [i + 1 for i, z in enumerate(F['sizes']) if (F['sizes'][i+1]['from'] if i + 1 < len(F['sizes']) else 999) > 45 and F['promise'][2][1] >= 45] for K, F in FISH.items()}      # sizes that may take two hands (TWO_HANDS in config.js)
for K, F in FISH.items():
    for i in CRADLED[K]: item(f"{short(F['catch'])}{i}_two", {'minecraft:icon': 'bass_' + short(F['catch'])[:-1], 'minecraft:max_stack_size': 1, 'minecraft:interact_button': 'เมนูปลา'}, 'none')
def attachable(name, tex, geo, anims, pre, animate):
    write_json(f'attachables/{name}.json', {'format_version': '1.20.30', 'minecraft:attachable': {'description': {'identifier': 'bass:' + name, 'materials': {'default': 'entity_alphatest', 'enchanted': 'entity_alphatest_glint'},
        'textures': {'default': tex, 'enchanted': 'textures/misc/enchanted_item_glint'}, 'geometry': {'default': geo}, 'animations': anims, 'scripts': {'pre_animation': pre, 'animate': animate}, 'render_controllers': ['controller.render.bass']}}})
views = [{'hold_first_person': 'context.is_first_person == 1.0'}, {'hold_third_person': 'context.is_first_person == 0.0'}]
hold = lambda k: {v: f'animation.{k}.{v}' for v in ('hold_first_person', 'hold_third_person')}
attachable('rod', 'textures/entity/bass_rod', 'geometry.bass_rod', {**hold('bass_rod'), 'reel': 'animation.bass_rod.reel'},
    ['variable.pull = math.lerp(variable.pull ?? 0, query.main_hand_item_use_duration > 0 ? 1 : 0, 0.12);'], views + [{'reel': 'variable.pull'}])
attachable('net', 'textures/entity/bass_net', 'geometry.bass_net', {**hold('bass_net'), 'scoop': 'animation.bass_net.scoop'},
    ['variable.dip = math.lerp(variable.dip ?? 0, query.main_hand_item_use_duration > 0 ? 1 : 0, 0.22);'], views + ['scoop'])
for K, F in FISH.items():
    for i, blocks in enumerate(HANDS[K], 1):
        attachable(short(F['catch']) + str(i), f"textures/entity/{F['model']}", f"geometry.{F['model']}_held", {**hold('baitfish' if F.get('small') else F['moves']), 'held': f"animation.{F['moves']}.held"}, [f"variable.length = {blocks*16/.9375:.2f};"], views + ['held'])
        if i in CRADLED[K]:
            attachable(f"{short(F['catch'])}{i}_two", f"textures/entity/{F['model']}", f"geometry.{F['model']}_held", {**{f'hold_{v}': f"animation.{F['moves']}.cradle_{v}" for v in ('first_person', 'third_person')}, 'held': f"animation.{F['moves']}.cradled"},
                [f"variable.length = {blocks*16/.9375:.2f};"], views + ['held'])
ICONS = ['bass_boat', 'bass_rod', 'bass_net', 'bass_feed', 'bass_worm'] + [f'bass_lure_{k}' for k in KINDS] + ['bass_' + short(F['catch'])[:-1] for F in FISH.values()] + [f"bass_{short(F['egg'])}{i}" for F in FISH.values() for i in eggs(F)] + [f'bass_{k}_school_egg' for k in SMALL]
write_json('textures/item_texture.json', {'resource_pack_name': 'bass', 'texture_name': 'atlas.items', 'texture_data': {k: {'textures': f'textures/items/{k}'} for k in ICONS}})

# ---------------------------------------------------------------- recipes
I = lambda n: {'item': 'minecraft:' + n}
def recipe(name, unlock, count=1, **body):
    kind = 'shaped' if 'pattern' in body else 'shapeless'
    bp(f'recipes/{name}.json', {'format_version': '1.20.10', f'minecraft:recipe_{kind}': {'description': {'identifier': f'bass:{name}'}, 'tags': ['crafting_table'], 'unlock': [I(unlock)], **body, 'result': {'item': 'bass:' + name.split('.')[0], 'count': count}}})
recipe('rod', 'stick', pattern=['  S', ' ST', 'SIT'], key={'S': I('stick'), 'T': I('string'), 'I': I('iron_ingot')})
recipe('net', 'stick', pattern=[' TT', ' TT', 'S  '], key={'S': I('stick'), 'T': I('string')})
recipe('boat_item', 'iron_ingot', pattern=['  E', 'IBI', 'III'], key={'E': I('redstone_block'), 'I': I('iron_ingot'), 'B': {'tag': 'minecraft:boats'}})
recipe('lure_popper', 'iron_nugget', ingredients=[I('iron_nugget'), I('iron_nugget'), I('yellow_dye'), {'tag': 'minecraft:planks'}])
recipe('lure_minnow', 'iron_nugget', ingredients=[I('iron_nugget'), I('iron_nugget'), I('lapis_lazuli'), {'tag': 'minecraft:planks'}])
recipe('lure_grub', 'iron_nugget', ingredients=[I('iron_nugget'), I('string'), I('cyan_dye'), I('dried_kelp')])
recipe('lure_spoon', 'gold_nugget', ingredients=[I('iron_nugget'), I('gold_nugget'), I('gold_nugget'), I('gold_nugget')])
recipe('lure_fly', 'feather', ingredients=[I('iron_nugget'), I('feather'), I('string'), I('brown_dye')])
recipe('lure_deep', 'iron_nugget', ingredients=[I('iron_nugget'), I('iron_nugget'), I('blue_dye'), I('glass_pane'), {'tag': 'minecraft:planks'}])
recipe('lure_big', 'iron_nugget', ingredients=[I('iron_nugget'), I('iron_nugget'), I('red_dye'), {'tag': 'minecraft:planks'}])
recipe('lure_crank', 'iron_nugget', ingredients=[I('iron_nugget'), I('iron_nugget'), I('orange_dye'), I('glass_pane'), {'tag': 'minecraft:planks'}])
recipe('lure_jig', 'iron_nugget', 2, ingredients=[I('iron_nugget'), I('feather'), I('orange_dye')])
recipe('lure_bug', 'feather', 2, ingredients=[I('iron_nugget'), I('feather'), I('yellow_dye')])
recipe('lure_hook', 'iron_nugget', 3, ingredients=[I('iron_nugget'), I('string')])
recipe('lure_sinker', 'iron_nugget', 2, ingredients=[I('iron_nugget'), I('iron_nugget'), I('iron_nugget'), I('string')])
recipe('lure_float', 'iron_nugget', 2, ingredients=[I('iron_nugget'), I('string'), I('red_dye'), {'tag': 'minecraft:planks'}])
recipe('worm', 'dirt', 4, ingredients=[I('dirt'), I('dirt'), I('bone_meal')])
recipe('feed', 'wheat_seeds', 6, ingredients=[I('cod'), I('wheat_seeds'), I('wheat_seeds')])
recipe('feed.salmon', 'wheat_seeds', 6, ingredients=[I('salmon'), I('wheat_seeds'), I('wheat_seeds')])
recipe('feed.plain', 'wheat_seeds', 3, ingredients=[I('bone_meal'), I('wheat_seeds'), I('wheat_seeds'), I('wheat_seeds')])

# ---------------------------------------------------------------- texts
lang = {'entity.bass:lure.name': 'เหยื่อปลอม', 'action.interact.bass_pickup': 'หยิบปลา', 'item.bass:rod': 'คันเบ็ดตีเหยื่อปลอม', 'item.bass:net': 'กระชอนตักปลา', 'item.bass:feed': 'อาหารปลา', 'item.bass:boat_item': 'Bass Boat สีดำ', 'entity.bass:boat.name': 'Bass Boat', 'entity.bass:helm.name': 'Bass Boat', 'action.interact.bass_drive': 'ขับเรือ', 'action.interact.bass_well': 'ช่องเก็บปลา', 'entity.bass:hatch.name': 'ช่องเก็บปลา', 'entity.bass:well.name': 'ช่องเก็บปลา', 'tile.bass:deck.name': 'Bass Boat',
    'item.bass:worm': 'หนอน', **{f'entity.bass:bait_{f}.name': 'ปลาเหยื่อ' for f in ('minnow', 'shiner', 'bluegill')}, **{f"item.{l['id']}": ('' if l.get('rig') else 'เหยื่อ ') + l['name'][2:-2] for l in LURES}, **{f'item.bass:{k}_school_egg': f"ไข่ฝูง {F['name']}" for k, F in SMALL.items()}}
for K, F in FISH.items():
    lang |= {f"entity.{F['type']}.name": F['name'], f"entity.bass:well_{F['model']}.name": F['name'], **{f"item.{F['catch']}{i}": F['name'] for i in [*range(1, len(HANDS[K]) + 1), *(f'{n}_two' for n in CRADLED[K])]}, **({f"item.{F['egg']}": f"ไข่เกิด {F['name']} (1 ตัว)"} if K in SMALL else
        {f"item.spawn_egg.entity.{F['type']}.name": f"ไข่เกิด {F['name']} (สุ่มขนาด)", **{f"item.{F['egg']}{i}": f"ไข่เกิด {F['name']} ตัว{z['name']} ({z['blocks']:g} บล็อก)" for i, z in enumerate(F['sizes'], 1)}})}
for base in (RP, BP):
    os.makedirs(os.path.join(base, 'texts'), exist_ok=True)
    with open(os.path.join(base, 'texts/en_US.lang'), 'w') as f: f.write(''.join(f'{k}={v}\n' for k, v in lang.items()))
    write_json('texts/languages.json', ['en_US'], base)

# ---------------------------------------------------------------- the buttons round the live well
# Forms whose title starts with "bass_well:" are laid out round the edges of the screen, with the tank in the open middle.
# Every other form is left exactly as the game has it. Always seven buttons, in this order; one called "off" is not shown.
MARK, FORM = 'bass_well:', 'form_buttons'
btn = lambda i, size: {f'button_{i}@server_form.bass_well_button': {'collection_index': i, 'size': size}}
corner = lambda i, size, at, offset: {f'corner_{i}': {'type': 'stack_panel', 'size': size, 'anchor_from': at, 'anchor_to': at, 'offset': offset, 'collection_name': FORM, 'controls': [btn(i, size)]}}
label = {'type': 'label', 'size': ['default', 'default'], 'layer': 6, 'shadow': True, 'color': [1.0, 1.0, 1.0]}
gap = lambda i: {f'gap_{i}': {'type': 'panel', 'size': [4, 0]}}
write_json('ui/server_form.json', {'namespace': 'server_form',
    'main_screen_content': {'size': ['100%', '100%'], 'modifications': [{'array_name': 'controls', 'operation': 'insert_back', 'value': [
        {'bass_well_factory': {'type': 'panel', 'size': ['100%', '100%'], 'factory': {'name': 'server_form_factory', 'control_ids': {'long_form': '@server_form.bass_well_form'}}}}]}]},
    'long_form': {'modifications': [{'array_name': 'bindings', 'operation': 'insert_back', 'value': [
        {'binding_name': '#title_text'}, {'binding_type': 'view', 'source_property_name': f"((#title_text - '{MARK}') = #title_text)", 'target_property_name': '#visible'}]}]},
    'bass_well_button@common_buttons.light_text_button': {'$pressed_button_name': 'button.form_button_click', '$button_text': '#form_button_text', '$button_text_binding_type': 'collection', '$button_text_grid_collection_name': FORM, '$button_text_max_size': ['100%', 20],
        'layer': 5, 'bindings': [{'binding_type': 'collection_details', 'binding_collection_name': FORM}, {'binding_name': '#form_button_text', 'binding_type': 'collection', 'binding_collection_name': FORM},
            {'binding_type': 'view', 'source_property_name': "(not (#form_button_text = 'off'))", 'target_property_name': '#visible'}]},
    'bass_well_form': {'type': 'panel', 'size': ['100%', '100%'], 'layer': 3, 'bindings': [{'binding_name': '#title_text'},
            {'binding_type': 'view', 'source_property_name': f"(not ((#title_text - '{MARK}') = #title_text))", 'target_property_name': '#visible'}],
        'controls': [{'heading': {**label, 'text': '#words', 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'offset': [10, 9], 'bindings': [{'binding_name': '#title_text'},
                {'binding_type': 'view', 'source_property_name': f"(#title_text - '{MARK}')", 'target_property_name': '#words'}]}},
            {'about': {**label, 'text': '#form_text', 'anchor_from': 'bottom_middle', 'anchor_to': 'bottom_middle', 'offset': [0, -38], 'text_alignment': 'center'}},
            corner(0, [26, 40], 'left_middle', [8, 0]), corner(1, [26, 40], 'right_middle', [-8, 0]), corner(6, [54, 22], 'top_right', [-8, 5]),
            {'row': {'type': 'stack_panel', 'orientation': 'horizontal', 'size': ['100%c', 26], 'anchor_from': 'bottom_middle', 'anchor_to': 'bottom_middle', 'offset': [0, -7], 'collection_name': FORM, 'controls': [
                btn(2, [74, 26]), gap(1), btn(3, [74, 26]), gap(2), btn(4, [74, 26]), gap(3), btn(5, [74, 26])]}}]}})
print('pack written')
