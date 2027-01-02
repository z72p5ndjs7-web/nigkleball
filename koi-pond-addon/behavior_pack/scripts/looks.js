// What koi can wear, and which finished picture shows it. Nothing in this file knows about the game, so that test/looks.mjs can check it.
// A look is [ground, red, black, turned]. The numbers count through GROUND, HI and SUMI in tools/gen_pack.py; -1 is none.
// `hi` is the first red picture and how many there are.
export const KINDS = { kohaku: { ground: [0, 1], hi: [0, 12], turns: true }, showa: { ground: [0, 1], hi: [12, 10], sumi: 12, turns: true }, tancho: { ground: [0, 1], hi: [22, 8] }, ogon: { ground: [1, 5] } }, NAMES = Object.keys(KINDS);
const any = (n, random) => Math.floor(random() * n);
/** A marking for a new fish. */
export const deal = (kind, random = Math.random) => { const K = KINDS[kind]; return [K.ground[0] + any(K.ground[1], random), K.hi ? K.hi[0] + any(K.hi[1], random) : -1, K.sumi ? any(K.sumi, random) : -1, !!K.turns && random() < .5]; };
/** The number of its picture: five plain ones, twelve kohaku, eight tancho, then every red with every black. tools/gen_pack.py lists them in this order. */
export const skinOf = ([ground, hi, sumi]) => sumi >= 0 ? 25 + (hi - 12) * 12 + sumi : hi >= 22 ? hi - 5 : hi >= 0 ? 5 + hi : Math.max(0, ground - 1);
/** The item that holds a koi with this look and length in a clear bag. There is one for every picture, either way round, in three sizes, as a held model cannot be told what to show. */
export const bagId = (look, len) => `koi:bagged_${skinOf(look)}${look[3] ? 'b' : 'a'}${len < .45 ? 1 : len < .8 ? 2 : 3}`;
