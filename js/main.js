/* Decides what this device is, loads what that needs, and starts it. */
(function (root) {
  'use strict';
  const PB = root.PB, $ = id => document.getElementById(id);

  /* Where this page lives, for the QR code and the copy button. A page on claude.ai cannot see its own
     address, so it is written here; on any other host the address bar is used and this is ignored. */
  const HOME = '';

  const THREE_JS = ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js', 'https://unpkg.com/three@0.160.0/build/three.min.js'];
  const onClaude = !!(root.claude && typeof root.claude.use === 'function');
  const home = onClaude ? HOME : location.href.split('#')[0];

  let link, screen, paddle;

  /* What the link asks for, after the #: paddle, screen, friend (play a friend); away from claude.ai also
     a screen's code (be its paddle) or vs-code (play against that screen). */
  const hash = () => location.hash.slice(1).toLowerCase(), code = (h, re) => (onClaude ? '' : (h.match(re) || [])[1] || '');
  const paddleCode = () => code(hash(), /^([a-z2-9]{5})$/), friendCode = () => code(hash(), /^vs-([a-z2-9]{5})$/);

  /** A phone is a paddle, anything bigger is the screen, unless the link or the person says otherwise. */
  function pickRole(saved) {
    const h = hash();
    if (saved === 'paddle' || saved === 'screen') return saved;
    if (h === 'paddle' || h === 'screen') return h;
    return paddleCode() || PB.device().phone ? 'paddle' : 'screen';
  }
  const pairCode = role => (onClaude ? '' : role === 'paddle' ? paddleCode() : PB.session.get('code') || '');

  function progress(text, k) { $('boot-text').textContent = text; $('boot-bar').style.width = k * 100 + '%'; }
  const settle = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]).catch(() => {});
  const paint = () => new Promise(r => setTimeout(r, 30));

  async function startScreen(resume, first) {
    if (screen) { $('screen').hidden = false; $('boot').hidden = true; return screen.wake(); }
    progress('กำลังโหลดภาพ 3 มิติ', 0.15);
    if (!root.THREE && !(await PB.load(PB.THREE_JS || THREE_JS))) return fail('โหลดภาพ 3 มิติไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง');
    progress('กำลังโหลดตัวอักษร', 0.55);
    if (document.fonts) await settle(document.fonts.load('italic 800 40px Kanit', 'PICKLEBALL'), 2500);
    progress('กำลังปูสนาม', 0.8); await paint();
    link = link || PB.connect('screen', pairCode('screen'), PB.PEER_OPTIONS);
    if (link.kind === 'peer') { const keep = () => PB.session.set('code', link.code); link.listen('status', keep); keep(); }
    const friend = first && !resume && !PB.session.get('vs') && (friendCode() ? { code: friendCode() } : hash() === 'friend' ? {} : null);
    $('screen').hidden = false;                       // the canvas needs its size before the view is made
    try { screen = new PB.Screen(link, { home, resume, friend }); } catch (e) { $('screen').hidden = true; console.error(e); return fail('เครื่องนี้เปิดภาพ 3 มิติ (WebGL) ไม่ได้ ลองเบราว์เซอร์อื่น'); }
    progress('พร้อมแล้ว', 1); $('boot').hidden = true;
  }
  function startPaddle() {
    if (paddle) { $('paddle').hidden = false; $('boot').hidden = true; return paddle.wake(); }
    link = link || PB.connect('paddle', pairCode('paddle'), PB.PEER_OPTIONS);
    paddle = new PB.Paddle(link, { home });
    $('paddle').hidden = false; $('boot').hidden = true;
  }
  function fail(text) { progress(text, 0); $('boot-again').hidden = false; $('boot').hidden = false; }

  function become(role, resume, first) {
    PB.role = role; document.documentElement.dataset.role = role; PB.session.set('role', role);
    if (role === 'screen') startScreen(resume, first); else startPaddle();
  }

  function start(data) {
    data = data || {};
    become(pickRole(data.role || PB.session.get('role')), data.play, true);
    $('boot-again').addEventListener('click', () => { $('boot-again').hidden = true; startScreen(); });
    for (const b of document.querySelectorAll('button[data-role]')) b.addEventListener('click', () => {
      $('screen').hidden = $('paddle').hidden = true; $('boot').hidden = false;
      if (link) link.switchTo(b.dataset.role);
      become(b.dataset.role);
    });
  }

  /** For the console and the tests. */
  PB.app = { get link() { return link; }, get screen() { return screen; }, get paddle() { return paddle; } };

  // A new version of the page reloads it: carry the role and the score across.
  const hot = root.claude && root.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ role: PB.role, play: screen && PB.role === 'screen' ? screen.snapshot() : null }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})(window);
