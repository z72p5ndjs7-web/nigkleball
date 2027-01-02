// Every marking a koi can get must lead to the picture made of its own layers. usage: node test/looks.mjs
import fs from 'fs';
import { KINDS, NAMES, deal, skinOf } from '../behavior_pack/scripts/looks.js';
const at = f => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')), rc = at('resource_pack/render_controllers/koi.render_controllers.json').render_controllers['controller.render.koi'], skins = rc.arrays.textures['Array.skin'].map(s => s.slice(8));
const files = at('resource_pack/entity/koi.entity.json')['minecraft:client_entity'].description.textures, GROUND = ['white', 'yamabuki', 'kin', 'orenji', 'platinum', 'matsuba'], seen = new Set(); let bad = 0;
const name = (kind, [g, h, s]) => kind === 'ogon' ? GROUND[g] : kind === 'showa' ? `showa_${h - 12}_${s}` : kind === 'tancho' ? `tancho_${h - 22}` : `kohaku_${h}`;
for (const kind of NAMES) for (let i = 0; i < 20000; i++) { const look = deal(kind), skin = skins[skinOf(look)], want = name(kind, look); seen.add(skin); if (skin !== want || files[skin] !== 'textures/entity/koi/' + want) { if (!bad++) console.log('FAIL', kind, look, 'shows', skin, 'not', want); } }
if (seen.size !== skins.length) { bad++; console.log('FAIL pictures nobody wears', skins.filter(s => !seen.has(s))); }
console.log(bad ? '' : `pass ${skins.length} pictures, each worn by the right koi`); process.exit(bad ? 1 : 0);
