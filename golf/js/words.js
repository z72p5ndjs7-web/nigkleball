/* Turning a shot's numbers into words, the same way on both devices. */
(function (root) {
  'use strict';
  const PB = root.PB = root.PB || {};
  const n1 = v => (Math.round(Math.abs(v) * 10) / 10).toFixed(1);
  const either = (v, plus, minus, flat, dead = 0.5) => (Math.abs(v) < dead ? [flat, n1(v) + '°'] : [v > 0 ? plus : minus, n1(v) + '°']);
  /** Each gives [word, amount]. Angles are positive to the right; hand 1 is right-handed. */
  PB.say = {
    face: (v, hand) => either(v * hand, 'หน้าไม้เปิด', 'หน้าไม้ปิด', 'หน้าไม้ตรง'),
    path: (v, hand) => either(v * hand, 'ในออกนอก', 'นอกเข้าใน', 'วงตรงเป้า'),
    aoa: v => either(v, 'เสยขึ้น', 'กดลง', 'ขนานพื้น'),
    lean: v => either(v, 'ปลายไม้เชิด', 'โคนไม้เชิด', 'วางราบพอดี', 1),
    side: v => either(v, 'ออกขวา', 'ออกซ้าย', 'ตรงเป้า'),
    curve: v => either(v, 'หมุนขวา', 'หมุนซ้าย', 'ไม่เลี้ยว', 1)
  };
  PB.swingSize = back => (back < 25 ? 'สั้นมาก' : back < 75 ? 'ชิพ' : back < 150 ? 'ครึ่งวง' : back < 205 ? 'สามในสี่วง' : 'เต็มวง');
})(typeof window !== 'undefined' ? window : globalThis);
