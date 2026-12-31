// Renders the inventory icons and the pack icon from the real models (needs Playwright; three.js r128 as argv[2]).
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8141, OUT = path.join(ROOT, 'resource_pack/textures/items');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split('?')[0]); fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (r.statusCode = 404, r.end()); }).listen(PORT);
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('page error', e.message));
  if (process.argv[2]) await p.route('**/three.min.js', r => r.fulfill({ path: process.argv[2], contentType: 'text/javascript' }));
  await p.route('**fonts.g**', r => r.abort());
  await p.goto(`http://localhost:${PORT}/preview.html`); await p.waitForFunction('window.bass', null, { timeout: 7000 });
  await p.evaluate(() => {
    const B = bass, T = B.THREE; B.stop(); const R = new T.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true }), D = Math.PI / 180;
    // frame one rig, seen side on, tilted `lean` degrees; shrink to `n` pixels with hard edges
    window.icon = (rig, anim, n, lean, yaw, pitch, bg) => {
      const S = n * 8, scene = new T.Scene(), spin = new T.Group(); R.setSize(S, S, false); R.setClearColor(bg || 0, bg ? 1 : 0);
      const L = new T.DirectionalLight(0xffffff, .5); L.position.set(-.4, 1, .6); scene.add(new T.AmbientLight(0xffffff, .72), L);
      const r = B.rigs[rig]; r.play.clear(); B.animate(r, anim ? { [anim]: 1 } : {}, 1, .01); if (rig === 'rod') r.bones.blank1.o.scale.set(2.3, 2.3, .62);          // a real blank is under a pixel wide
      const h = r.holder, up = h.parent, off = [...['leader', 'line', 'bread', 'worm'].map(k => r.bones[k]?.o), ...h.children.filter(o => o.isMesh)].filter(o => o?.visible); for (const o of off) o.visible = false; h.position.set(0, 0, 0); h.scale.setScalar(1); h.visible = true; spin.add(h); scene.add(spin);
      const turn = new T.Group(); turn.add(spin); scene.add(turn); spin.rotation.set(0, yaw * D, 0); turn.rotation.set(pitch * D, 0, lean * D, 'ZXY'); scene.updateMatrixWorld(true);
      const box = new T.Box3(), q = new T.Box3(); h.traverseVisible(o => { if (o.isMesh) box.union(q.setFromObject(o)); });
      const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3()), k = Math.max(s.x, s.y) / 2 * (bg ? 1.12 : 1.02), cam = new T.OrthographicCamera(-k, k, k, -k, .1, 400);
      cam.position.set(c.x, c.y, c.z + 200); R.render(scene, cam); up.add(h); for (const o of off) o.visible = true;
      const A = document.createElement('canvas'); A.width = A.height = S; const a = A.getContext('2d'); a.drawImage(R.domElement, 0, 0); const src = a.getImageData(0, 0, S, S).data;
      const O = document.createElement('canvas'); O.width = O.height = n; const o = O.getContext('2d'), im = o.createImageData(n, n), f = S / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let t = [0, 0, 0, 0]; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const e = ((y * f + j) * S + x * f + i) * 4, w = src[e + 3]; t[0] += src[e] * w; t[1] += src[e + 1] * w; t[2] += src[e + 2] * w; t[3] += w; }
        const e = (y * n + x) * 4; if (t[3] / (f * f) > 70) { for (let z = 0; z < 3; z++) im.data[e + z] = t[z] / t[3]; im.data[e + 3] = 255; } }
      o.putImageData(im, 0, 0); return O.toDataURL().split(',')[1];
    };
  });
  const save = async (file, ...a) => { const d = await p.evaluate(a => icon(...a), a); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(d, 'base64')); };
  await save(OUT + '/bass_rod.png', 'rod', null, 32, 45, -90, 0);
  await save(OUT + '/bass_boat.png', 'boat', null, 32, 0, -58, 24);
  await save(OUT + '/bass_net.png', 'net', null, 32, 40, -90, 28);
  for (const [f, k, a] of [['bass_catch', 'largemouth_bass', 'largemouth_bass'], ['bass_smallmouth_catch', 'smallmouth_bass', 'largemouth_bass'], ['bass_trout_catch', 'rainbow_trout', 'rainbow_trout'], ['bass_bluegill_catch', 'bluegill', 'bluegill'], ['bass_brown_catch', 'brown_trout', 'brown_trout'], ['bass_peacock_catch', 'peacock_bass', 'peacock_bass'], ['bass_dorado_catch', 'golden_dorado', 'golden_dorado'], ['bass_mahseer_catch', 'golden_mahseer', 'golden_mahseer'], ['bass_arowana_catch', 'asian_arowana', 'asian_arowana'], ['bass_barramundi_catch', 'barramundi', 'barramundi'], ['bass_carp_catch', 'common_carp', 'common_carp'], ['bass_shiner_catch', 'shiner', 'baitfish'], ['bass_minnow_catch', 'bminnow', 'baitfish']]) await save(`${OUT}/${f}.png`, k, `animation.${a}.swim`, 32, 28, -90, 0);
  for (const k of ['popper', 'minnow', 'grub', 'spoon', 'fly', 'deep', 'jig', 'bug', 'big', 'crank']) await save(`${OUT}/bass_lure_${k}.png`, k, null, 32, 24, -90, 0);
  for (const k of ['hook', 'sinker', 'float']) await save(`${OUT}/bass_lure_${k}.png`, k, k, 32, k === 'float' ? 24 : 0, -90, 0);
  for (const d of ['resource_pack', 'behavior_pack']) await save(path.join(ROOT, d, 'pack_icon.png'), 'fish', 'animation.largemouth_bass.swim', 256, 18, -68, 8, 0x2f8079);
  console.log('icons rendered'); await b.close(); srv.close();
})().catch(e => { console.log(e.message); process.exit(1); });
