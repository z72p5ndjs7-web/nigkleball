#!/usr/bin/env python3
"""Checks what the game would only complain about silently: UVs, bone names, references and Molang."""
import glob, json, os, re, sys
from plates import ROOT, RP
from PIL import Image
BP = os.path.join(ROOT, 'behavior_pack'); bad = []; J = lambda p: json.load(open(p)); every = lambda *a: sorted(glob.glob(os.path.join(*a), recursive=True))
code_of = lambda f: open(os.path.join(BP, 'scripts', f)).read()
def need(ok, *msg):
    if not ok: bad.append(' '.join(map(str, msg)))

SKIN = {**{f'geometry.{k}{h}': k for k in ('largemouth_bass', 'smallmouth_bass', 'rainbow_trout', 'bluegill', 'golden_shiner', 'baitfish_minnow', 'brown_trout', 'peacock_bass', 'golden_dorado', 'golden_mahseer', 'asian_arowana', 'barramundi', 'common_carp') for h in ('', '_held')}, 'geometry.bass_rod': 'bass_rod', 'geometry.bass_net': 'bass_net', 'geometry.bass_well': 'bass_well', 'geometry.bass_nothing': None, **{f'geometry.{k}': k for k in ('bass_boat',)}, **{f'geometry.bass_lure_{k}': f'bass_lure_{k}' for k in ('popper', 'minnow', 'grub', 'spoon', 'fly', 'deep', 'jig', 'bug', 'big', 'crank', 'hook', 'sinker', 'float')}}
geos = {g['description']['identifier']: g for p in every(RP, 'models/**/*.json') for g in J(p)['minecraft:geometry']}; cubes = 0
for n, g in geos.items():
    if not SKIN[n]: continue
    d = g['description']; W, H = d['texture_width'], d['texture_height']; img = Image.open(f'{RP}/textures/entity/{SKIN[n]}.png'); need(img.size == (W, H), n, 'texture size', img.size); seen = set()
    alpha = img.convert('RGBA').split()[3]
    for b in g['bones']:
        need('parent' not in b or b['parent'] in seen, n, b['name'], 'parent comes later'); seen.add(b['name'])
        for c in b.get('cubes', []):
            cubes += 1
            for f in c['uv'].values():
                u, v, w, h = *f['uv'], *f['uv_size']; x0, x1, y0, y1 = min(u, u + w), max(u, u + w), min(v, v + h), max(v, v + h)
                need(x0 >= 0 and y0 >= 0 and x1 <= W and y1 <= H, n, b['name'], 'uv outside', f); need(alpha.crop((int(x0), int(y0), int(x1) + 1, int(y1) + 1)).getextrema()[1] > 0, n, b['name'], 'blank piece', f)
anims = {k: v for p in every(RP, 'animations/*.json') for k, v in J(p)['animations'].items()}
ctrl = {k: v for p in every(RP, 'animation_controllers/*.json') for k, v in J(p)['animation_controllers'].items()}; rend = {k: v for p in every(RP, 'render_controllers/*.json') for k, v in J(p)['render_controllers'].items()}
props = {p for f in every(BP, 'entities/*.json') for p in J(f)['minecraft:entity']['description'].get('properties', {})}

QUERIES = set('anim_time body_y_rotation ground_speed vertical_speed yaw_speed is_in_water main_hand_item_use_duration is_item_name_any life_time item_slot_to_bone_name property'.split())
MATHS = set('abs atan2 clamp cos lerp lerprotate max min mod sin'.split())
def molang(s, where, known):
    if not isinstance(s, str): return
    need(s.count('(') == s.count(')'), where, 'brackets', s)
    for q in re.findall(r'query\.(\w+)', s): need(q in QUERIES, where, 'query', q)
    for q in re.findall(r'math\.(\w+)', s): need(q in MATHS, where, 'math', q)
    for q in re.findall(r"property\('([^']+)'\)", s): need(q in props, where, 'property', q)
    for q in re.findall(r'variable\.(\w+)', s): need(q in known or q.startswith('particle_random'), where, 'variable never set', q)
def walk(o, f):
    if isinstance(o, dict): [walk(v, f) for v in o.values()]
    elif isinstance(o, list): [walk(v, f) for v in o]
    else: f(o)
# Bones of a held model that share a name with one of the player's are moved to the player, not the hand.
PLAYER = set('root waist body head hat helmet cape jacket cloak rightarm leftarm rightsleeve leftsleeve rightleg leftleg rightpants leftpants rightboot leftboot rightitem leftitem'.split())
used = set()
for p in every(RP, 'entity/*.json') + every(RP, 'attachables/*.json'):
    D = J(p); D = (D.get('minecraft:client_entity') or D['minecraft:attachable'])['description']; who = os.path.basename(p); S = D.get('scripts', {}); known = set(re.findall(r'variable\.(\w+) *=[^=]', json.dumps(S)))
    for k in D['geometry'].values():
        need(k in geos, who, k)
        if 'attachables' in p: clash = {b['name'] for b in geos[k]['bones'] if b['name'].lower() in PLAYER}; need(not clash, who, 'bones named like the player\'s:', clash)
    for k in D['textures'].values(): need('misc/' in k or os.path.exists(f'{RP}/{k}.png'), who, k)
    for k in D['render_controllers']: k = k if isinstance(k, str) else next(iter(k)); need(k in rend, who, k)
    walk(S, lambda s: molang(s, who, known))
    names = [n if isinstance(n, str) else next(iter(n)) for n in S.get('animate', [])]; need(set(names) <= set(D.get('animations', {})), who, 'animate', names); short = D.get('animations', {}); play = set()
    for n in names:
        full = short[n]
        if full in ctrl:
            for st, s in ctrl[full]['states'].items():
                for a in s['animations']: play.add(short.get(a if isinstance(a, str) else next(iter(a)))); need(None not in play, who, st, a)
                for t in s['transitions']: need(next(iter(t)) in ctrl[full]['states'], who, st, t); walk(t, lambda s: molang(s, who, known))
        else: play.add(full)
    for a in play:
        need(a in anims, who, a); used.add(a)
        own = D['geometry'].get(a.split('.')[-1]) if a.startswith('animation.bass_lure.') else None         # every lure has its own motion
        for k in [own] if own else D['geometry'].values():
            miss = set(anims[a]['bones']) - {b['name'] for b in geos[k]['bones']}; need(not miss, who, a, 'no bone', miss, 'in', k)
        walk(anims[a], lambda s: molang(s, f'{who} {a}', known))
print('unused animations:', sorted(set(anims) - used - {'animation.largemouth_bass.player_lift'}) or 'none')

ui = J(f'{RP}/ui/server_form.json'); refs = set(re.findall(r'server_form\.(\w+)', json.dumps(ui))); need(all(any(k.split('@')[0] == r for k in ui) for r in refs), 'form pieces', refs)
need("'bass_well:'" in code_of('livewell.js') and 'bass_well:' in json.dumps(ui), 'the live well form and its script use different marks')
ids = {J(p)['minecraft:item']['description']['identifier']: J(p)['minecraft:item']['components'] for p in every(BP, 'items/*.json')}; tex = J(f'{RP}/textures/item_texture.json')['texture_data']; lang = open(f'{RP}/texts/en_US.lang').read()
for i, c in ids.items(): need(c['minecraft:icon'] in tex, i, 'icon'); need(f"\n{c['minecraft:display_name']['value']}=" in '\n' + lang, i, 'name')
for t in tex.values(): need(os.path.exists(f"{RP}/{t['textures']}.png"), t)
for p in every(BP, 'recipes/*.json'): need((json.dumps(J(p)).split('"result": {"item": "')[1].split('"')[0]) in ids, p, 'result')
code = ''.join(open(p).read() for p in every(BP, 'scripts/*.js')); fx = {J(p)['particle_effect']['description']['identifier'] for p in every(RP, 'particles/*.json')}
for q in set(re.findall(r"puff\([\w.]+, '(bass:\w+)'", code)): need(q in fx, 'particle', q)
for q in set(re.findall(r"(?:get|set)Property\('([^']+)'", code)): need(q in props, 'script property', q)
print(f'{len(geos)} models, {cubes} pieces, {len(anims)} animations, {len(ids)} items'); print('\n'.join(bad) if bad else 'all good'); sys.exit(bool(bad))
