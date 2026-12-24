/* Small things both devices use: remembered settings, choice buttons, swipes, a nudge in the hand. */
(function (root) {
  'use strict';
  const PB = root.PB = root.PB || {};
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SVG = 'http://www.w3.org/2000/svg';
  /** One of the drawings kept at the top of the page. */
  PB.icon = name => { const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#' + name); s.append(u); return s; };

  const KEY = (PB.APP || 'pb') + '.';        // the games share one address, so each keeps its own drawer
  /** Remembered on this device only; the game works the same without it. */
  PB.store = {
    get(k, or) { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v == null ? or : v; } catch { return or; } },
    set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* private window */ } }
  };
  /** Remembered until this tab is closed. */
  PB.session = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(KEY + k)); } catch { return null; } },
    set(k, v) { try { if (v == null) sessionStorage.removeItem(KEY + k); else sessionStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* private window */ } }
  };

  PB.DEFAULTS = { paddle: 'all', speed: 1.25, level: 'easy', to: 11, hand: 1, gain: 1, drill: 'mix', sound: true };
  PB.PICS = { all: 'i-paddle', spin: 'i-spin', power: 'i-power' };
  PB.CHOICES = {
    paddle: { label: 'ไม้', list: [['all', 'ปกติ'], ['spin', 'ปั่น'], ['power', 'แรง']], pics: PB.PICS, hint: {
      all: 'ลูกตรง คุมง่าย คู่แข่งเห็นวงบอกจังหวะเร็วและชัดที่สุด',
      spin: 'บิดหน้าไม้ตอนตี ลูกจะโค้งไปตามมุมที่บิด วงบอกจังหวะขึ้นช้าและหมดไว',
      power: 'ลูกพุ่งเร็ว ต่ำ และตรง วงบอกจังหวะขึ้นช้ากว่าไม้ปกตินิดเดียว' } },
    speed: { label: 'ความเร็วลูก', list: [[0.8, 'ช้า'], [1, 'ปกติ'], [1.25, 'ไว'], [1.55, 'ไวมาก']] },
    level: { label: 'ระดับ', list: [['easy', 'ง่าย'], ['mid', 'กลาง'], ['hard', 'ยาก']] },
    help: { key: 'level', label: 'ตัวช่วยตี', list: [['easy', 'มาก'], ['mid', 'กลาง'], ['hard', 'น้อย']] },      // the same thing when the opponent is a friend
    to: { label: 'เล่นถึง', list: [[5, '5 แต้ม'], [11, '11 แต้ม'], [15, '15 แต้ม']] },
    hand: { label: 'มือที่ถือไม้', list: [[1, 'ขวา'], [-1, 'ซ้าย']] },
    gain: { label: 'แรงเหวี่ยง', list: [[1.35, 'เบา'], [1, 'ปกติ'], [0.78, 'เต็มแรง']] },
    drill: { label: 'ลูกจากเครื่องยิง', list: [['mix', 'ผสม'], ['deep', 'ลึก'], ['dink', 'หยอดหน้าเน็ต'], ['high', 'โด่ง']] },
    sound: { label: 'เสียง', list: [[true, 'เปิด'], [false, 'ปิด']] }
  };
  /** Keep only values that are really on the list: settings also arrive from the other device. */
  PB.tidy = s => { const o = {}; for (const k in PB.DEFAULTS) o[k] = PB.CHOICES[k].list.some(c => c[0] === (s || {})[k]) ? s[k] : PB.DEFAULTS[k]; return o; };

  /** Rows of radio buttons. Returns a function that shows the given settings. */
  PB.choices = function (host, id, names, pick) {
    const all = [], hints = [];
    for (const n of names) {
      const c = PB.CHOICES[n], key = c.key || n, set = el('fieldset', 'seg ' + n), row = el('div');
      set.append(el('legend', '', c.label), row);
      c.list.forEach(([v, text], i) => {
        const lab = el('label'), inp = el('input'), face = el('span'); inp.type = 'radio'; inp.name = id + '-' + n; inp.id = `${id}-${n}-${i}`;
        if (c.pics) face.append(PB.icon(c.pics[v]));
        face.append(text); inp.addEventListener('change', () => pick(key, v)); lab.append(inp, face); row.append(lab); all.push([inp, key, v]);
      });
      if (c.hint) { const p = el('p', 'hint'); set.append(p); hints.push([p, key, c.hint]); }
      host.append(set);
    }
    return s => { for (const [inp, k, v] of all) inp.checked = s[k] === v; for (const [p, k, h] of hints) p.textContent = h[s[k]] || ''; };
  };

  /** A finger instead of a paddle: swipe up to swing, tap for everything else. */
  PB.swipes = function (area, { swing, tap, active = () => true }) {
    let pts = null, done = false;
    area.addEventListener('pointerdown', e => { if (!active(e)) return; pts = [[performance.now(), e.clientX, e.clientY]]; done = false; });
    area.addEventListener('pointermove', e => {
      if (!pts || done) return;
      const t = performance.now(), H = Math.min(root.innerHeight, 900);
      pts.push([t, e.clientX, e.clientY]); while (pts.length > 2 && t - pts[0][0] > 130) pts.shift();
      const [t0, x0, y0] = pts[0], dx = e.clientX - x0, dy = e.clientY - y0, d = Math.hypot(dx, dy), v = d / Math.max(12, t - t0) * 1000 / H;
      if (d < H * 0.09 || v < 0.8 || dy > d * 0.5) return;
      done = true;
      const up = -dy / d, dir = [dx / d * 0.9, Math.max(0.16, up * 0.36), -Math.max(0.3, up)], n = Math.hypot(...dir);
      swing({ t: t / 1000 - 0.02, s: Math.min(14, 1.4 + 1.9 * v), v: dir.map(c => c / n), n: null, y: null, fwd: 0.8 });
    });
    const end = e => { if (pts && !done && e.type === 'pointerup' && performance.now() - pts[0][0] < 600) tap(); pts = null; };
    area.addEventListener('pointerup', end); area.addEventListener('pointercancel', end);
  };

  /** Android vibrates. Web pages on iPhone cannot, but flipping a native switch gives a small tick on some versions. */
  PB.buzz = function (pattern) {
    if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* not allowed here */ } return; }
    const lab = el('label'), sw = el('input'); sw.type = 'checkbox'; sw.setAttribute('switch', ''); lab.style.display = 'none'; lab.append(sw);
    document.head.append(lab); lab.click(); lab.remove();
  };

  PB.copy = async function (text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* older way below */ }
    const t = el('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* shown as text anyway */ }
    t.remove(); return ok;
  };
  PB.el = el;
})(typeof window !== 'undefined' ? window : globalThis);
