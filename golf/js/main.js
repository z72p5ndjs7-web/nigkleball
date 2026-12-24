/* Decides what this device is, loads what that needs, and starts it. */
(function (root) {
  'use strict';
  const PB = root.PB, $ = id => document.getElementById(id);
  const THREE_JS = ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js', 'https://unpkg.com/three@0.160.0/build/three.min.js'];
  const onClaude = !!(root.claude && typeof root.claude.use === 'function');
  /* Where this page lives, for the QR code and the copy button. On claude.ai a page cannot see its own address,
     so the copy published there carries it in <html data-home>. */
  const home = onClaude ? document.documentElement.dataset.home || '' : location.href.split('#')[0];
  let link, screen, phone;

  const hash = () => location.hash.slice(1).toLowerCase(), code = () => (onClaude ? '' : (hash().match(/^([a-z2-9]{5})$/) || [])[1] || '');
  /** A phone is the club, anything bigger is the range, unless the link or the person says otherwise. */
  function pickRole(saved) {
    const h = hash(); if (code()) return 'paddle';                      // came by a screen's QR code
    if (saved === 'paddle' || saved === 'screen') return saved;
    if (h === 'screen') return h; if (h === 'paddle' || h === 'club') return 'paddle';
    return PB.device().phone ? 'paddle' : 'screen';
  }
  const pair = role => (onClaude ? '' : role === 'paddle' ? code() : PB.session.get('code') || '');
  const progress = (t, k) => { $('boot-t').textContent = t; $('boot-bar').style.width = k * 100 + '%'; }, settle = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]).catch(() => {});

  async function startScreen() {
    if (screen) { $('screen').hidden = false; $('boot').hidden = true; return screen.wake(); }
    progress('กำลังโหลดภาพ 3 มิติ', 0.2);
    if (!root.THREE && !(await PB.load(PB.THREE_JS || THREE_JS))) return fail('โหลดภาพ 3 มิติไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง');
    progress('กำลังปูสนาม', 0.7); if (document.fonts) await settle(document.fonts.load('700 40px "Chakra Petch"', '150'), 2500);
    link = link || PB.connect('screen', pair('screen'), PB.PEER_OPTIONS);
    if (link.kind === 'peer') { const keep = () => PB.session.set('code', link.code); link.listen('status', keep); keep(); }
    $('screen').hidden = false;
    try { screen = new PB.Screen(link, { home }); } catch (e) { $('screen').hidden = true; console.error(e); return fail('เครื่องนี้เปิดภาพ 3 มิติ (WebGL) ไม่ได้ ลองเบราว์เซอร์อื่น'); }
    $('boot').hidden = true;
  }
  function startPhone() {
    $('phone').hidden = false; $('boot').hidden = true; if (phone) return phone.wake();
    link = link || PB.connect('paddle', pair('paddle'), PB.PEER_OPTIONS); phone = new PB.Phone(link, { home });
  }
  function fail(t) { progress(t, 0); $('boot-again').hidden = false; $('boot').hidden = false; }
  function become(role) { PB.role = role; document.documentElement.dataset.role = role; PB.session.set('role', role); if (role === 'screen') startScreen(); else startPhone(); }

  function start(data) {
    become(pickRole((data && data.role) || PB.session.get('role')));
    $('boot-again').addEventListener('click', () => { $('boot-again').hidden = true; startScreen(); });
    for (const b of document.querySelectorAll('button[data-role]')) b.addEventListener('click', () => { $('screen').hidden = $('phone').hidden = true; $('boot').hidden = false; if (code()) location.hash = ''; if (link) link.switchTo(b.dataset.role); become(b.dataset.role); });
  }
  /** For the console and the tests. */
  PB.app = { get link() { return link; }, get screen() { return screen; }, get phone() { return phone; } };
  const hot = root.claude && root.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ role: PB.role }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})(window);
