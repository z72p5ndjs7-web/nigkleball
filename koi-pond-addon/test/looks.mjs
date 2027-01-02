// Every marking a koi can get must lead to the picture made of its own layers. usage: node test/looks.mjs
import fs from 'fs';
import { KINDS, NAMES, bagId, deal, skinOf } from '../behavior_pack/scripts/looks.js';
const at = f => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')), rc = at('resource_pack/render_controllers/koi.render_controllers.json').render_controllers['controller.render.koi'], skins = rc.arrays.textures['Array.skin'].map(s => s.slice(8));
const files = at('resource_pack/entity/koi.entity.json')['minecraft:client_entity'].description.textures, GROUND = ['white', 'yamabuki', 'kin', 'orenji', 'platinum', 'matsuba'], seen = new Set(); let bad = 0;
const name = (kind, [g, h, s]) => kind === 'ogon' ? GROUND[g] : kind === 'showa' ? `showa_${h - 12}_${s}` : kind === 'tancho' ? `tancho_${h - 22}` : `kohaku_${h}`;
for (const kind of NAMES) for (let i = 0; i < 20000; i++) { const look = deal(kind), skin = skins[skinOf(look)], want = name(kind, look); seen.add(skin); if (skin !== want || files[skin] !== 'textures/entity/koi/' + want) { if (!bad++) console.log('FAIL', kind, look, 'shows', skin, 'not', want); } }
if (seen.size !== skins.length) { bad++; console.log('FAIL pictures nobody wears', skins.filter(s => !seen.has(s))); }
// and the bag it is carried in must show the same picture, the same way round, and have an item and an icon of its own
const icons = at('resource_pack/textures/item_texture.json').texture_data, ids = new Map(), RP = new URL('../resource_pack/', import.meta.url);
for (const kind of NAMES) for (let i = 0; i < 20000; i++) { const look = deal(kind); for (const len of [.2, .449, .45, .79, .8, 1.2]) ids.set(bagId(look, len), [name(kind, look), look[3]]); }
for (const [id, [skin, turned]] of ids) {
  const file = id.slice(4), held = at(`resource_pack/attachables/${file}.json`)['minecraft:attachable'].description, item = at(`behavior_pack/items/${file}.json`)['minecraft:item'], icon = icons[item.components['minecraft:icon']];
  if (held.identifier !== id || item.description.identifier !== id || held.textures.default !== 'textures/entity/koi/' + skin || held.geometry.default.endsWith('_turned') !== turned || !icon || !fs.existsSync(new URL(icon.textures + '.png', RP))) { if (!bad++) console.log('FAIL', id, 'should show', skin, turned); }
}
const made = fs.readdirSync(new URL('attachables', RP)).length; if (made !== ids.size) { bad++; console.log('FAIL', made, 'held models for', ids.size, 'bags'); }
console.log(bad ? '' : `pass ${skins.length} pictures, each worn by the right koi, in ${ids.size} bags`); process.exit(bad ? 1 : 0);
