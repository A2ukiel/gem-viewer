/*
 * 個体差：シードから内包物場の向き・ずれ、色の濃さ、内包物の量を決める。
 * 開くたびに違う個体になり、「新しい個体」でも入れ替わる。
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeIndividualFromId(id) {
  const rng = mulberry32(id * 2654435761);
  const yaw = rng() * Math.PI * 2;
  const tilt = (rng() - 0.5) * 0.55;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(tilt), sx = Math.sin(tilt);
  return {
    id,
    rotMat: new Float32Array([
      cy, sx * sy, -cx * sy,
      0, cx, sx,
      sy, -sx * cy, cx * cy
    ]),
    offset: [(rng() - 0.5) * 0.55, (rng() - 0.5) * 0.40, (rng() - 0.5) * 0.55],
    density: 0.88 + rng() * 0.24,
    inclScale: 0.78 + rng() * 0.50
  };
}

// 開くたび・「新しい個体」のたびに、直前と違う個体No.を引く
export function makeIndividual(prevId) {
  let id = Math.floor(Math.random() * 9000) + 1000;
  if (id === prevId) id = id >= 9999 ? 1000 : id + 1;
  return makeIndividualFromId(id);
}
