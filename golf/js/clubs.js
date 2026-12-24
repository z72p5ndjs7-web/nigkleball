/* The bag, and every setting the player can change.

   `mph`, `smash`, `aoa`, `launch` and `spin` describe a well struck full shot with that club. From driver to
   pitching wedge they are the published TrackMan averages of the PGA Tour; the clubs in between and below
   are filled in along the same curve. A swing on the phone is scaled against them. */
(function (root) {
  'use strict';
  const PB = root.PB = root.PB || {};

  //          id    name             short  kind      loft  lie  length  mph    smash launch spin   aoa
  const BAG = [
    ['1w', 'ไดรเวอร์',        'DR', 'wood',   10.5, 57, 1.14, 113,   1.480, 10.9, 2686, -1.3],
    ['3w', 'หัวไม้ 3',         '3W', 'wood',   15,   57, 1.09, 107,   1.477,  9.2, 3655, -2.9],
    ['5w', 'หัวไม้ 5',         '5W', 'wood',   18,   58, 1.07, 103,   1.476,  9.4, 4350, -3.3],
    ['7w', 'หัวไม้ 7',         '7W', 'wood',   21,   58, 1.05, 101,   1.455, 10.8, 4700, -3.3],
    ['3h', 'ไฮบริด 3',        '3H', 'hybrid', 19,   59, 1.03, 100,   1.460, 10.2, 4437, -3.3],
    ['4h', 'ไฮบริด 4',        '4H', 'hybrid', 22,   59, 1.01,  97.5, 1.445, 11.3, 4650, -3.4],
    ['5h', 'ไฮบริด 5',        '5H', 'hybrid', 25,   60, 0.99,  95,   1.425, 12.6, 5050, -3.6],
    ['3i', 'เหล็ก 3',          '3',  'iron',   20,   60, 0.99,  98,   1.449, 10.4, 4630, -3.1],
    ['4i', 'เหล็ก 4',          '4',  'iron',   23,   60, 0.98,  96,   1.427, 11.0, 4836, -3.4],
    ['5i', 'เหล็ก 5',          '5',  'iron',   26,   61, 0.965, 94,   1.404, 12.1, 5361, -3.7],
    ['6i', 'เหล็ก 6',          '6',  'iron',   29,   61, 0.95,  92,   1.380, 14.1, 6231, -4.1],
    ['7i', 'เหล็ก 7',          '7',  'iron',   33,   62, 0.94,  90,   1.333, 16.3, 7097, -4.3],
    ['8i', 'เหล็ก 8',          '8',  'iron',   37,   62, 0.925, 87,   1.322, 18.1, 7998, -4.5],
    ['9i', 'เหล็ก 9',          '9',  'iron',   41,   63, 0.91,  85,   1.282, 20.4, 8647, -4.7],
    ['pw', 'พิตชิ่งเวดจ์',      'PW', 'wedge',  46,   63, 0.90,  83,   1.229, 24.2, 9304, -5.0],
    ['gw', 'แก๊ปเวดจ์',        'GW', 'wedge',  50,   64, 0.895, 81,   1.180, 26.8, 9700, -5.0],
    ['sw', 'แซนด์เวดจ์',       'SW', 'wedge',  56,   64, 0.89,  79,   1.110, 30.5, 10100, -5.0],
    ['lw', 'ล็อบเวดจ์',        'LW', 'wedge',  60,   64, 0.885, 77,   1.040, 33.5, 10300, -5.0],
    ['pt', 'พัตเตอร์',         'PT', 'putter',  3,   70, 0.87,  20,   1.600,  1.0,    60,  0.5]
  ];
  PB.CLUBS = BAG.map(([id, name, short, kind, loft, lie, length, mph, smash, launch, spin, aoa]) => ({ id, name, short, kind, loft, lie, length, mph, smash, launch, spin, aoa }));
  PB.clubOf = id => PB.CLUBS.find(c => c.id === id) || PB.CLUBS.find(c => c.id === '7i');
  PB.KINDS = [['wood', 'หัวไม้'], ['hybrid', 'ไฮบริด'], ['iron', 'เหล็ก'], ['wedge', 'เวดจ์'], ['putter', 'พัตเตอร์']];

  /* What the player may choose. ui.js draws these rows and keeps anything else out. */
  PB.PICS = {};
  PB.DEFAULTS = { club: '7i', hand: 1, tracer: true, follow: true, assist: 0.5, gain: 1, unit: 'yd', sound: true };
  PB.CHOICES = {
    club: { label: 'ไม้', list: PB.CLUBS.map(c => [c.id, c.short]) },
    hand: { label: 'ถนัดมือ', list: [[1, 'ขวา'], [-1, 'ซ้าย']] },
    tracer: { label: 'แถบสีตามลูก', list: [[true, 'เปิด'], [false, 'ปิด']] },
    follow: { label: 'กล้องตามลูก', list: [[true, 'เปิด'], [false, 'ปิด']] },
    assist: { label: 'ช่วยให้ลูกตรง', list: [[0.2, 'มาก'], [0.5, 'กลาง'], [1, 'ปิด']], hint: {
      0.2: 'หน้าไม้เบี้ยวมีผลกับลูกแค่ 20% เหมาะกับช่วงเริ่ม',
      0.5: 'หน้าไม้เบี้ยวมีผลกับลูกครึ่งหนึ่ง',
      1: 'ลูกไปตามองศาที่วัดได้เต็ม ๆ' } },
    gain: { label: 'แรงเหวี่ยง', list: [[1.35, 'เบา'], [1, 'ปกติ'], [0.78, 'เต็มแรง']], hint: {
      1.35: 'เหวี่ยงเบา ๆ ในห้องก็ได้ระยะเต็ม', 1: 'เหวี่ยงสบาย ๆ ได้ระยะเต็ม', 0.78: 'ต้องเหวี่ยงเต็มแรงถึงจะได้ระยะเต็ม' } },
    unit: { label: 'หน่วย', list: [['yd', 'หลา, mph'], ['m', 'เมตร, กม./ชม.']] },
    sound: { label: 'เสียง', list: [[true, 'เปิด'], [false, 'ปิด']] }
  };

  const YD = 0.9144, MPH = 0.44704;
  PB.UNITS = {
    yd: { dist: 1 / YD, speed: 1 / MPH, d: 'หลา', s: 'mph', high: 3 / YD, h: 'ฟุต' },
    m: { dist: 1, speed: 3.6, d: 'เมตร', s: 'กม./ชม.', high: 1, h: 'เมตร' }
  };
  Object.assign(PB, { YD, MPH });
})(typeof window !== 'undefined' ? window : globalThis);
