/*
 * 実験モード：原石 → カット → 研磨
 * 既存の凸多面体レイトレーサー（uPlanes[80]）をそのまま使い、
 * 原石形状の生成と平面の削り込み（カット）を行う。
 */
import { MAX_PLANES, buildRound, buildEmerald, buildPrincess } from './cuts.js?v=20261220-v13';

function norm3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function makePlane(dir, d) {
  const n = norm3(dir);
  return [n[0], n[1], n[2], d];
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 八面体原石（ダイヤモンド結晶風：8面＋自然な稜線の丸め6面＝14面）
export function buildRoughOcta() {
  const planes = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        planes.push(makePlane([sx, sy * 1.04, sz], 0.68));
      }
    }
  }
  const bevelDirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  bevelDirs.forEach((d) => planes.push(makePlane(d, 0.96)));
  return planes;
}

// 六角柱原石（エメラルド／サファイア結晶風：側面6＋上下錐面6×2＝18面、軽く欠けを加える）
export function buildRoughHex() {
  const planes = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * 60) * Math.PI / 180;
    const dx = Math.sin(a), dz = Math.cos(a);
    planes.push(makePlane([dx, 0, dz], 0.72 + (i % 2 === 0 ? 0.03 : -0.02)));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 + 15) * Math.PI / 180;
    const dx = Math.sin(a), dz = Math.cos(a);
    planes.push(makePlane([dx * 0.72, 0.69, dz * 0.72], 0.80));
    planes.push(makePlane([dx * 0.70, -0.71, dz * 0.70], 0.84));
  }
  planes.push(makePlane([0.08, 1.0, -0.04], 0.88));
  planes.push(makePlane([-0.06, -1.0, 0.05], 0.90));
  return planes;
}

// 塊状原石（不規則な丸みのある結晶：22面）
export function buildRoughChunk(seed = 42) {
  const rng = mulberry32(seed);
  const planes = [];
  const N = 22;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    const jx = (rng() - 0.5) * 0.14;
    const jy = (rng() - 0.5) * 0.14;
    const jz = (rng() - 0.5) * 0.14;
    const dir = [Math.cos(th) * r + jx, y + jy, Math.sin(th) * r + jz];
    const d = 0.74 + rng() * 0.22;
    planes.push(makePlane(dir, d));
  }
  return planes;
}

export const ROUGH_SHAPES = [
  { key: 'octa', label: '八面体', build: buildRoughOcta, bound: 1.25 },
  { key: 'hex', label: '六角柱', build: buildRoughHex, bound: 1.28 },
  { key: 'chunk', label: '塊状', build: () => buildRoughChunk(42), bound: 1.24 }
];

export const POLISH_STAGES = [
  { key: 'rough', label: '原石', roughness: 0.95 },
  { key: 'coarse', label: '荒削り', roughness: 0.62 },
  { key: 'fine', label: '中磨き', roughness: 0.26 },
  { key: 'mirror', label: '鏡面', roughness: 0.0 }
];

export const CRAFT_PRESETS = {
  round: { label: 'ラウンド仕上げ', build: buildRound, bound: 1.05 },
  emerald: { label: 'エメラルド仕上げ', build: buildEmerald, bound: 1.16 },
  princess: { label: 'プリンセス仕上げ', build: buildPrincess, bound: 1.32 }
};

export function createCraftSession(initialKey = 'octa') {
  let roughKey = initialKey;
  let planes = [];
  let history = [];
  let bound = 1.25;

  function reset(shapeKey = roughKey) {
    const def = ROUGH_SHAPES.find((s) => s.key === shapeKey) || ROUGH_SHAPES[0];
    roughKey = def.key;
    planes = def.build().map((p) => p.slice());
    history = [];
    bound = def.bound;
    return getState();
  }

  function pushUndo() {
    history.push(planes.map((p) => p.slice()));
    if (history.length > 24) history.shift();
  }

  function addPlaneIfRoom(dir, depth) {
    if (planes.length >= MAX_PLANES) return false;
    const n = norm3(dir);
    // すでにほぼ同じ法線がある場合は、より深く削る方だけ上書きして面数を節約する
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i];
      const dp = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
      if (dp > 0.996) {
        if (depth < p[3]) {
          planes[i] = [n[0], n[1], n[2], Math.max(0.24, depth)];
          return true;
        }
        return false;
      }
    }
    planes.push([n[0], n[1], n[2], Math.max(0.24, depth)]);
    return true;
  }

  function sliceDirection(dir, depthFactor = 0.52) {
    if (planes.length >= MAX_PLANES) return { ok: false, reason: 'max-planes' };
    const n = norm3(dir);
    // 現在の平面群で、この方向の支持距離（最も外側の見込み距離）を推定してそこから削る
    let curDist = 0.85;
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i];
      const dp = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
      if (dp > 0.5) curDist = Math.min(curDist, p[3] / dp);
    }
    const targetD = Math.max(0.26, curDist * (1 - 0.14 - depthFactor * 0.24));
    pushUndo();
    const added = addPlaneIfRoom(n, targetD);
    if (!added) { history.pop(); return { ok: false, reason: 'no-change' }; }
    return { ok: true, state: getState() };
  }

  function sliceRing(count, elevDeg, dist) {
    pushUndo();
    const elev = elevDeg * Math.PI / 180;
    const cy = Math.sin(elev), cr = Math.cos(elev);
    let changed = 0;
    for (let i = 0; i < count; i++) {
      const a = (i * 360 / count) * Math.PI / 180;
      const dir = [Math.sin(a) * cr, cy, Math.cos(a) * cr];
      if (addPlaneIfRoom(dir, dist)) changed++;
    }
    if (!changed) { history.pop(); return { ok: false, reason: 'max-planes' }; }
    return { ok: true, state: getState() };
  }

  function sliceTable() {
    pushUndo();
    const added = addPlaneIfRoom([0, 1, 0], 0.57);
    if (!added) { history.pop(); return { ok: false, reason: 'no-change' }; }
    return { ok: true, state: getState() };
  }

  function applyPreset(presetKey) {
    const def = CRAFT_PRESETS[presetKey] || CRAFT_PRESETS.round;
    pushUndo();
    planes = def.build().slice(0, MAX_PLANES).map((p) => p.slice());
    bound = def.bound;
    return { ok: true, state: getState() };
  }

  function undo() {
    if (!history.length) return false;
    planes = history.pop();
    return true;
  }

  function getCutObject() {
    return {
      key: 'craft-' + roughKey,
      name: '研磨ワーク',
      shape: 'faceted',
      bound,
      planes
    };
  }

  function getState() {
    return {
      roughKey,
      planeCount: planes.length,
      maxPlanes: MAX_PLANES,
      canUndo: history.length > 0,
      bound
    };
  }

  reset(initialKey);

  return {
    reset,
    sliceDirection,
    sliceRing,
    sliceTable,
    applyPreset,
    undo,
    getCutObject,
    getState
  };
}
