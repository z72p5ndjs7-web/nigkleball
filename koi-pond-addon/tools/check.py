#!/usr/bin/env python3
"""Checks what the game would only complain about silently: UVs, bones, references between files, and Molang."""
import glob, json, os, re, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); BP, RP = (os.path.join(ROOT, k) for k in ('behavior_pack', 'resource_pack')); bad = []
J = lambda p: json.load(open(p)); every = lambda *a: sorted(glob.glob(os.path.join(*a), recursive=True))
def need(ok, *msg):
    if not ok: bad.append(' '.join(map(str, msg)))
geos = {g['description']['identifier']: g for p in every(RP, 'models/**/*.json') for g in J(p)['minecraft:geometry']}; anims = {k: v for p in every(RP, 'animations/*.json') for k, v in J(p)['animations'].items()}
ctrl = {k: v for p in every(RP, 'animation_controllers/*.json') for k, v in J(p)['animation_controllers'].items()}; rend = {k: v for p in every(RP, 'render_controllers/*.json') for k, v in J(p)['render_controllers'].items()}
props = {p: v for f in every(BP, 'entities/*.json') for p, v in J(f)['minecraft:entity']['description'].get('properties', {}).items()}; cubes = 0
QUERIES = set('anim_time delta_time ground_speed vertical_speed yaw_speed is_in_water property item_slot_to_bone_name'.split()); MATHS = set('abs atan2 clamp cos floor lerp max min mod pow sin sqrt'.split())
def molang(s, where, known):
    if not isinstance(s, str): return
    need(s.count('(') == s.count(')'), where, 'brackets', s)
    for q in re.findall(r'query\.(\w+)', s): need(q in QUERIES, where, 'query', q)
    for q in re.findall(r'math\.(\w+)', s): need(q in MATHS, where, 'math', q)
    for q in re.findall(r"property\('([^']+)'\)", s): need(q in props and props[q].get('client_sync'), where, 'property', q)
    for q in re.findall(r'variable\.(\w+)', s): need(q in known or q.startswith('particle_') or q == 'size' and 'particle' in where, where, 'variable never set', q)
def walk(o, f):
    if isinstance(o, dict): [walk(v, f) for v in o.values()]
    elif isinstance(o, list): [walk(v, f) for v in o]
    else: f(o)
import numpy as np
solid = {}
def drawn(tex, geo, who):
    """Every piece of the model must find something to show in the picture: a picture without the bag in it once made the bag invisible."""
    if (tex, geo) in solid: return
    if tex not in solid: a = np.array(Image.open(f'{RP}/{tex}.png').convert('RGBA'))[..., 3] > 127; solid[tex] = np.pad(a, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    S = solid[tex]; solid[tex, geo] = True; empty = total = 0
    for c in (c for b in geos[geo]['bones'] for c in b.get('cubes', ())):
        n = 0
        for f in c['uv'].values():
            (u, v), (w, h) = f['uv'], f['uv_size']; x0, x1, y0, y1 = (int(round(k)) for k in (min(u, u + w), max(u, u + w), min(v, v + h), max(v, v + h))); n += S[y1, x1] - S[y0, x1] - S[y1, x0] + S[y0, x0]
        total += 1; empty += n == 0
    need(not empty, who, f'{empty} of {total} pieces of {geo} are blank in {tex}')
name = lambda k: k if isinstance(k, str) else next(iter(k)); used = set()
for p in every(RP, 'entity/*.json'):
    D = J(p)['minecraft:client_entity']['description']; who = os.path.basename(p); S = D['scripts']; known = set(re.findall(r'variable\.(\w+) *=[^=]', json.dumps(S))); short = D['animations']; play = set()
    need(any(J(f)['minecraft:entity']['description']['identifier'] == D['identifier'] for f in every(BP, 'entities/*.json')), who, 'no such entity'); walk([S, D['render_controllers']], lambda s: molang(s, who, known))
    for k in D['render_controllers']:
        R = rend.get(name(k)); need(R, who, name(k)); text = json.dumps(R); walk(R, lambda s: molang(s, name(k), known))
        for t in re.findall(r'Texture\.(\w+)', text): need(t in D['textures'], name(k), 'texture', t)
        for g in re.findall(r'Geometry\.(\w+)', text): need(g in D['geometry'], name(k), 'shape', g)
        for arr, prop in re.findall(r"(Array\.\w+)\[query\.property\('([^']+)'\)\]", text):            # every value of the property must have an entry
            n = len(next(v for kind in R['arrays'].values() for a, v in kind.items() if a == arr)); v = props[prop]; need(n == (2 if v['type'] == 'bool' else v['range'][1] + 1), name(k), arr, 'holds', n, 'but', prop, 'goes to', v.get('range'))
    for t in D['textures'].values():
        need(os.path.exists(f'{RP}/{t}.png'), who, t); img = Image.open(f'{RP}/{t}.png')
        for k in D['geometry'].values(): drawn(t, k, who)
        for k in D['geometry'].values(): d = geos[k]['description']; need(img.size == (d['texture_width'], d['texture_height']), t, img.size, 'is not the size', k, 'expects')
    for n in S['animate']:
        full = short[name(n)]
        if full in ctrl:
            for st, s in ctrl[full]['states'].items():
                for a in s['animations']: need(name(a) in short, who, st, a); play.add(short[name(a)])
                for t in s['transitions']: need(name(t) in ctrl[full]['states'], who, st, t)
                walk(s, lambda x: molang(x, who, known))
        else: play.add(full)
    for a in play:
        need(a in anims, who, a); used.add(a); walk(anims[a], lambda s: molang(s, a, known))
        for k in D['geometry'].values(): miss = set(anims[a]['bones']) - {b['name'] for b in geos[k]['bones']}; need(not miss, a, 'no bone', miss, 'in', k)
# held models: a bone called like one of the player's would be pinned to the player instead of the hand
PLAYER = set('root waist body head hat helmet cape jacket cloak rightarm leftarm rightsleeve leftsleeve rightleg leftleg rightpants leftpants rightboot leftboot rightitem leftitem'.split()); held = set()
for p in every(RP, 'attachables/*.json'):
    D = J(p)['minecraft:attachable']['description']; who = os.path.basename(p); S = D['scripts']; known = set(re.findall(r'variable\.(\w+) *=[^=]', json.dumps(S))); held.add(D['identifier']); walk(S, lambda s: molang(s, who, known))
    for k in D['render_controllers']: need(k in rend, who, k)
    for k, t in D['textures'].items(): need(k == 'enchanted' or os.path.exists(f'{RP}/{t}.png'), who, t)
    for k in D['geometry'].values(): drawn(D['textures']['default'], k, who)
    for n in S['animate']: need(name(n) in D['animations'], who, name(n))
    for a in D['animations'].values():
        need(a in anims, who, a); fresh = a not in used; used.add(a)
        for k in D['geometry'].values():
            need(k in geos, who, k); bones = {b['name'] for b in geos[k]['bones']} if k in geos else set(); need(not {b for b in bones if b.lower() in PLAYER}, who, k, 'has bones named like the player\'s'); need(a not in anims or not set(anims[a]['bones']) - bones, a, 'bones missing in', k)
        if fresh and a in anims: walk(anims[a], lambda s: molang(s, a, known))
bags = {J(p)['minecraft:item']['description']['identifier'] for p in every(BP, 'items/bagged_*.json')}; need(bags == held, 'bags and held models differ:', sorted(bags ^ held)[:5])
# movements the script has a player make
for a in re.findall(r"playAnimation\('([\w.]+)'", ''.join(open(p).read() for p in every(BP, 'scripts/*.js'))): need(a in anims, 'script', a); used.add(a); need(a not in anims or {b.lower() for b in anims[a]['bones']} <= PLAYER, a, 'moves something a player does not have'); walk(anims.get(a, {}), lambda s: molang(s, a, {'is_first_person'}))
for n, g in geos.items():
    W, H, seen = g['description']['texture_width'], g['description']['texture_height'], set()
    for b in g['bones']:
        need('parent' not in b or b['parent'] in seen, n, b['name'], 'parent comes later'); seen.add(b['name'])
        for c in b.get('cubes', []):
            cubes += 1
            for f in c['uv'].values(): u, v, w, h = *f['uv'], *f['uv_size']; need(min(u, u + w) >= 0 and min(v, v + h) >= 0 and max(u, u + w) <= W and max(v, v + h) <= H, n, b['name'], 'uv outside', f)
need('pbr' in J(f'{RP}/manifest.json').get('capabilities', []), 'without "pbr" in the manifest the game will not run the pack under Vibrant Visuals')
need(used == set(anims), 'unused animations', set(anims) - used)
ids = {J(p)['minecraft:item']['description']['identifier']: J(p)['minecraft:item']['components'] for p in every(BP, 'items/*.json')}; tex = J(f'{RP}/textures/item_texture.json')['texture_data']; lang = open(f'{RP}/texts/en_US.lang').read()
for i, c in ids.items(): need(c['minecraft:icon'] in tex, i, 'icon'); need(f"\n{c['minecraft:display_name']['value']}=" in '\n' + lang, i, 'name')
for t in tex.values(): need(os.path.exists(f"{RP}/{t['textures']}.png"), t)
for p in every(BP, 'recipes/*.json'): need(J(p)['minecraft:recipe_shapeless']['result']['item'] in ids, p, 'result')
code = ''.join(open(p).read() for p in every(BP, 'scripts/*.js')); fx = {}
for p in every(RP, 'particles/*.json'): E = J(p)['particle_effect']; fx[E['description']['identifier']] = E; walk(E, lambda s: molang(s, 'particle ' + p, set())); need(os.path.exists(f"{RP}/{E['description']['basic_render_parameters']['texture']}.png"), p, 'texture')
for q in set(re.findall(r"spawnParticle\('(koi:\w+)'", code)): need(q in fx, 'particle', q)
for q in set(re.findall(r"(?:get|set)Property\('([^']+)'", code)): need(q in props, 'script property', q)
print(f'{len(geos)} models, {cubes} pieces, {len(anims)} animations, {len(ids)} items'); print('\n'.join(bad) if bad else 'all good'); sys.exit(bool(bad))
