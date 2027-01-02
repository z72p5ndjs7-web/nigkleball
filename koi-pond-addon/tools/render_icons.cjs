// Draws the item icons and the pack icon from the real models (needs Playwright; the path of three.js r128 as argv[2] when there is no network).
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'resource_pack/textures/items');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } if (f.endsWith('.js')) r.setHeader('content-type', 'text/javascript'); if (f.endsWith('.html')) r.setHeader('content-type', 'text/html'); r.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', e => console.log('page error', e.message));
  if (process.argv[2]) await p.route('**/three.min.js', r => r.fulfill({ path: process.argv[2], contentType: 'text/javascript' })); await p.route('**fonts.g**', r => r.abort());
  await p.goto(`http://localhost:${srv.address().port}/preview.html`); await p.waitForFunction('window.koi', null, { timeout: 60000 });
  await p.evaluate(() => {
    const T = koi.THREE, D = Math.PI / 180, R = new T.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true }); koi.still();
    /** One koi on a canvas of its own, `n` pixels wide, seen from above and a little to the side; `bg` fills behind it. */
    window.portrait = (w, n, { lean = 0, up = 55, grow = 1, bg } = {}) => {
      koi.size(grow); koi.wear({ ground: 'white', hi: -1, sumi: -1, turned: 0, ...w }); koi.pick('swim'); for (let i = 0; i < 12; i++) koi.pose(1 / 30);
      const f = 8, S = n * f, scene = new T.Scene(), h = koi.one.holder, home = h.parent, was = h.scale.x; R.setSize(S, S, false); R.setClearColor(bg || 0, bg ? 1 : 0); const L = new T.DirectionalLight(0xffffff, .3); L.position.set(-.3, 1, .4); scene.add(new T.AmbientLight(0xffffff, .85), L);
      const spin = new T.Group(); h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); h.scale.setScalar(1); spin.add(h); spin.rotation.set(up * D, 0, lean * D, 'ZXY'); h.rotation.y = -90 * D; scene.add(spin); scene.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(h), c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3()), k = Math.max(s.x, s.y) / 2 * (bg ? 1.06 : 1.01), cam = new T.OrthographicCamera(-k, k, k, -k, .1, 400); cam.position.set(c.x, c.y, c.z + 200); R.render(scene, cam); home.add(h); h.scale.setScalar(was);
      const A = document.createElement('canvas'); A.width = A.height = S; const a = A.getContext('2d'); a.drawImage(R.domElement, 0, 0); const src = a.getImageData(0, 0, S, S).data, O = document.createElement('canvas'); O.width = O.height = n; const o = O.getContext('2d'), im = o.createImageData(n, n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const t = [0, 0, 0, 0]; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const e = ((y * f + j) * S + x * f + i) * 4, v = src[e + 3]; for (let z = 0; z < 3; z++) t[z] += src[e + z] * v; t[3] += v; } const e = (y * n + x) * 4; if (t[3] / (f * f) > 80) { for (let z = 0; z < 3; z++) im.data[e + z] = t[z] / t[3]; im.data[e + 3] = 255; } }
      o.putImageData(im, 0, 0); return O;
    };
    // a tied bag of water, 32 by 32: how far it reaches to either side in each row
    const HALF = { 2: 3, 3: 4, 4: 4, 5: 3, 6: 2, 7: 2, 8: 4, 9: 7, 10: 9, 11: 11, 12: 12, 13: 13, 14: 14, 15: 14, 16: 15, 17: 15, 18: 15, 19: 15, 20: 15, 21: 15, 22: 15, 23: 15, 24: 14, 25: 14, 26: 13, 27: 12, 28: 11, 29: 9, 30: 6 };
    window.bag = (w, tie = ['#b92c13', '#e0492c'], grow = .55) => {
      const C = document.createElement('canvas'); C.width = C.height = 32; const g = C.getContext('2d'), dot = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
      for (const k in HALF) { const y = +k, r = HALF[k]; for (let x = 16 - r; x < 16 + r; x++) { const edge = x === 16 - r || x === 15 + r || !HALF[y + 1] || (HALF[y - 1] ?? 0) < Math.abs(x + .5 - 16) || (HALF[y + 1] ?? 0) < Math.abs(x + .5 - 16); dot(x, y, y > 4 && y < 8 ? (y === 6 ? tie[0] : tie[1]) : edge ? (y < 13 || !w ? '#9fc6cf' : '#4f97ac') : y < 13 || !w ? '#e3f3f5' : y === 13 ? '#c9f0f2' : y > 25 ? '#6fb9cb' : '#86cbd8'); } }
      if (w) g.drawImage(portrait(w, 27, { lean: 12, up: 62, grow }), 3, 7); else for (const [x, y] of [[13, 9], [12, 10], [11, 11], [18, 9], [19, 10], [21, 11], [25, 20], [25, 21], [24, 22], [8, 26], [9, 27]]) dot(x, y, '#b9d9df');
      for (const [x, y] of [[4, 17], [4, 18], [5, 16], [6, 15], [27, 25], [26, 26]]) dot(x, y, '#ffffff'); return C;
    };
    // every marking in its bag, 16 in a row, in the order of SIDES in tools/gen_pack.py
    window.sheet = tie => {
      const K = koi.KINDS, all = [...K.ogon.ground.map(ground => ({ kind: 'ogon', ground })), ...['kohaku', 'tancho'].flatMap(kind => K[kind].hi.map((_, hi) => ({ kind, hi }))), ...Array.from({ length: K.showa.hi * K.showa.sumi }, (_, i) => ({ kind: 'showa', hi: Math.floor(i / K.showa.sumi), sumi: i % K.showa.sumi }))];
      const L = [...all, ...all.filter(w => K[w.kind].turn).map(w => ({ ...w, turned: 1 }))], C = document.createElement('canvas'); C.width = 512; C.height = Math.ceil(L.length / 16) * 32; const g = C.getContext('2d'); L.forEach((w, i) => g.drawImage(bag(w, tie, 1), i % 16 * 32, Math.floor(i / 16) * 32)); return C;
    };
    window.food = (P = ['#c4803c', '#a8642c', '#8d4f22'], top = '#d99a55', low = '#6d3b18', B = ['#5d8298', '#466a80', '#243a49', '#335163', '#16232e']) => {
      const C = document.createElement('canvas'); C.width = C.height = 32; const g = C.getContext('2d'), any = (() => { let s = 11; return a => a[(s = s * 16807 % 2147483647) % a.length]; })(), dot = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
      for (let y = 15; y < 30; y++) { const r = y < 18 ? 14 : y < 22 ? 13 : y < 25 ? 12 : y < 27 ? 10 : 8; for (let x = 16 - r; x < 16 + r; x++) dot(x, y, x === 16 - r || x === 15 + r || y === 29 ? B[4] : y < 17 ? B[0] : x < 16 - r + 4 ? B[1] : x > 12 + r ? B[2] : y === 20 || y === 21 ? '#e9e2d2' : B[3]); }
      for (const [x, y] of [[4, 12], [8, 12], [12, 12], [16, 12], [20, 12], [24, 12], [6, 9], [10, 9], [14, 9], [18, 9], [22, 9], [9, 6], [13, 6], [17, 6], [20, 6], [12, 3], [16, 3]]) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (!((i === 0 || i === 3) && (j === 0 || j === 3))) dot(x + i, y + j, j === 0 ? top : i === 3 || j === 3 ? low : any(P)); return C;
    };
  });
  const save = async (file, js) => { const d = await p.evaluate(`(${js}).toDataURL().split(',')[1]`); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(d, 'base64')); };
  for (const [k, w] of Object.entries({ kohaku: { kind: 'kohaku', hi: 2 }, showa: { kind: 'showa', hi: 0, sumi: 3 }, tancho: { kind: 'tancho', hi: 1 }, ogon: { kind: 'ogon', ground: 'yamabuki' } })) {
    await save(`${OUT}/koi_${k}_bag.png`, `bag(${JSON.stringify(w)})`); await save(`${OUT}/koi_${k}_catch.png`, `bag(${JSON.stringify(w)}, ['#1f4f9c', '#3b78cf'], 1)`);
  }
  const TIE = "['#1f4f9c', '#3b78cf']"; await save(`${ROOT}/art/bags.png`, `sheet(${TIE})`); await save(`${OUT}/koi_clear_bag.png`, `bag(null, ${TIE})`);
  await save(`${OUT}/koi_food.png`, 'food()');
  await save(`${OUT}/koi_light_food.png`, "food(['#7aa44a', '#608c3a', '#4c742e'], '#9cc268', '#34541f', ['#a86a4c', '#8c5238', '#4d2618', '#6e3a26', '#2a130c'])");
  for (const d of ['resource_pack', 'behavior_pack']) await save(path.join(ROOT, d, 'pack_icon.png'), `portrait({ kind: 'showa', hi: 0, sumi: 3 }, 256, { lean: 24, up: 70, bg: 0x2f6f66 })`);
  await b.close(); srv.close();
})();
