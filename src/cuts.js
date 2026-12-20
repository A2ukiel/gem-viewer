/*
 * カット平面生成・形状定義
 */
import { DEG as D } from './utils.js';

/* ================= 1. カット平面生成 ================= */
/* ---------- カット形状：ファセット平面群 [nx,ny,nz,d]（dot(n,x)=d）として生成する ----------
   光学計算は平面群だけを見るので、カットごとに平面一覧を差し替えればよい。
   どのカットも57面で、平面の交わりが閉じた凸多面体になることを検証済み。 */
var MAX_PLANES = 57;
function pt(r, angDeg, y) { var a = angDeg * D; return [r * Math.sin(a), y, r * Math.cos(a)]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

// ファセット（頂点列）の集まりを平面群に変換する。法線はNewell法、外向きに揃える
function facetsToPlanes(facets) {
  return facets.map(function (v) {
    var n = [0, 0, 0];
    for (var m = 0; m < v.length; m++) {
      var a = v[m], b = v[(m + 1) % v.length];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]);
      n[1] += (a[2] - b[2]) * (a[0] + b[0]);
      n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    var len = Math.hypot(n[0], n[1], n[2]);
    n = [n[0] / len, n[1] / len, n[2] / len];
    var d = dot(n, v[0]);
    if (d < 0) { n = [-n[0], -n[1], -n[2]]; d = -d; } // 原点（石の中心）から外向き
    return [n[0], n[1], n[2], d];
  });
}

/* ラウンドブリリアント：テーブル径約58%、クラウン角34.5°、パビリオン角40.8°相当 */
function buildRound() {
  var crownH = 0.286, pavDepth = 0.864, yOff = 0.289; // ガードル半径=1、重心が原点付近
  var T = [], S = [], G = [], Q = [], i, k;
  for (i = 0; i < 8; i++) {
    T.push(pt(0.584, i * 45, crownH + yOff));        // テーブル角（主方向）
    S.push(pt(0.78, 22.5 + i * 45, 0.192 + yOff));   // スターファセット頂点
    Q.push(pt(0.62, 22.5 + i * 45, -0.369 + yOff));  // パビリオン側面点
  }
  for (k = 0; k < 16; k++) G.push(pt(1.0, k * 22.5, yOff)); // ガードル16点
  var C = [0, -pavDepth + yOff, 0];                  // キューレット（点）
  var facets = [T.slice()];                          // テーブル
  for (i = 0; i < 8; i++) {
    var j = (i + 1) % 8, p = (i + 7) % 8;
    facets.push([T[i], T[j], S[i]]);                                   // スター
    facets.push([T[i], S[i], G[2 * i], S[p]]);                         // ベゼル（カイト）
    facets.push([S[i], G[2 * i], G[2 * i + 1]]);                       // アッパーガードル
    facets.push([S[i], G[2 * i + 1], G[(2 * i + 2) % 16]]);            // アッパーガードル
    facets.push([G[2 * i], Q[i], C, Q[p]]);                            // パビリオンメイン
    facets.push([G[2 * i], Q[i], G[2 * i + 1]]);                       // ローワーガードル
    facets.push([G[2 * i + 1], Q[i], G[(2 * i + 2) % 16]]);            // ローワーガードル
  }
  return facetsToPlanes(facets);
}

/* エメラルドカット：角を落とした長方形（長短比1.35）、大きなテーブル、
   クラウン3段・パビリオン4段のステップファセット、底はキール（稜線）。
   8方向（長辺・短辺・角）ごとに、断面プロファイル（高さと内側への入り込み）から
   段ごとの平面を直接作る。段が進むほど面が寝る（凸）プロファイルにしてある。 */
function buildEmerald() {
  var halfW = 0.74, halfL = 1.0, cornerCut = 0.30, yShift = 0.31;
  var dirs = []; // [方向x, 方向z, ガードルでの支持距離]
  dirs.push([1, 0, halfW], [-1, 0, halfW], [0, 1, halfL], [0, -1, halfL]);
  var diagSup = (halfW + halfL - cornerCut) / Math.SQRT2;
  [1, -1].forEach(function (sx) {
    [1, -1].forEach(function (sz) {
      dirs.push([sx / Math.SQRT2, sz / Math.SQRT2, diagSup]);
    });
  });
  var crown = [[0, 0], [0.07, 0.06], [0.15, 0.14], [0.24, 0.26]];   // [高さ, 入り込み]
  var pav = [[0, 0], [0.18, 0.12], [0.36, 0.26], [0.54, 0.42], [0.86, halfW]]; // [深さ, 入り込み]
  var planes = [[0, 1, 0, 0.24 + yShift]]; // テーブル
  function addSteps(profile, sign) { // sign=+1 クラウン / -1 パビリオン
    for (var s = 0; s + 1 < profile.length; s++) {
      var h0 = profile[s][0], in0 = profile[s][1];
      var dh = profile[s + 1][0] - h0, din = profile[s + 1][1] - in0;
      var theta = Math.atan2(dh, din); // ファセットの水平面に対する角度
      var sinT = Math.sin(theta), cosT = Math.cos(theta);
      dirs.forEach(function (dir) {
        var n = [dir[0] * sinT, sign * cosT, dir[1] * sinT];
        var d = sinT * (dir[2] - in0) + cosT * h0 + n[1] * yShift;
        planes.push([n[0], n[1], n[2], d]);
      });
    }
  }
  addSteps(crown, 1);
  addSteps(pav, -1);
  return planes;
}

/* プリンセスカット：四角い輪郭と尖った四隅、ブリリアント系の細かいファセット。
   辺方向と角方向で半径の違う八角形リングを重ね、帯を三角／四角ファセットでつなぐ。
   クラウンはテーブル＋2帯、パビリオンは2帯＋キューレットへの扇で、シェブロン状の明滅になる。 */
function buildPrincess() {
  var yOff = 0.31;
  function ring(rSide, rCorner, y) {
    var pts = [];
    for (var i = 0; i < 8; i++) pts.push(pt(i % 2 === 0 ? rSide : rCorner, i * 45, y + yOff));
    return pts;
  }
  var T = ring(0.54, 0.66, 0.30);        // テーブル（八角形）
  var M = ring(0.74, 0.95, 0.16);        // クラウン中段
  var G = ring(0.88, 0.88 * Math.SQRT2, 0); // ガードル（正方形、角は尖る）
  var P1 = ring(0.66, 0.88, -0.36);      // パビリオン中段
  var P2 = ring(0.42, 0.52, -0.64);      // パビリオン下段
  var C = [0, -0.92 + yOff, 0];          // キューレット
  var facets = [T.slice()];
  function band(A, B, split) { // リング間の帯。split=trueで三角2枚、falseで四角1枚
    for (var i = 0; i < 8; i++) {
      var j = (i + 1) % 8;
      if (split) {
        facets.push([A[i], A[j], B[j]]);
        facets.push([A[i], B[j], B[i]]);
      } else {
        facets.push([A[i], A[j], B[j], B[i]]);
      }
    }
  }
  band(T, M, true);
  band(M, G, false);
  band(G, P1, false);
  band(P1, P2, true);
  for (var i = 0; i < 8; i++) facets.push([P2[i], P2[(i + 1) % 8], C]);
  return facetsToPlanes(facets);
}

/* 台座の爪位置：[方向x, 方向z, ガードル半径]。ラウンドは6本爪、
   エメラルドとプリンセスは四隅に爪を掛ける。爪先の高さと入り込みは
   カットごとのクラウンの傾きに合わせる */
function ringProngs(count, phaseDeg, radius) {
  var out = [];
  for (var i = 0; i < count; i++) {
    var a = (phaseDeg + i * 360 / count) * D;
    out.push([Math.sin(a), Math.cos(a), radius]);
  }
  return out;
}
function cornerProngs(cx, cz) {
  var r = Math.hypot(cx, cz), out = [];
  [1, -1].forEach(function (sx) {
    [1, -1].forEach(function (sz) { out.push([sx * cx / r, sz * cz / r, r]); });
  });
  return out;
}
/* カボションの爪位置：ドーム最大半径の楕円（0.80×1.02）に沿って斜め4方向。
   爪はドームの側面に沿って上がり、爪先が縁に掛かる */
function ovalProngs() {
  var out = [];
  [45, 135, 225, 315].forEach(function (deg) {
    var a = deg * D, dx = Math.sin(a), dz = Math.cos(a);
    var r = 1 / Math.sqrt((dx / 0.80) * (dx / 0.80) + (dz / 1.02) * (dz / 1.02));
    out.push([dx, dz, r]);
  });
  return out;
}
var CUTS = [
  { key: 'round', name: 'ラウンドブリリアント', shape: 'faceted', bound: 1.05, planes: buildRound(),
    prongs: ringProngs(6, 30, 1.0), girdleY: 0.289, clawY: 0.405, clawIn: 0.09,
    shadowRadii: [0.95, 0.62], shadowMod: 0 },
  { key: 'emerald', name: 'エメラルドカット', shape: 'faceted', bound: 1.16, planes: buildEmerald(),
    prongs: cornerProngs(0.59, 0.85), girdleY: 0.31, clawY: 0.435, clawIn: 0.075,
    shadowRadii: [1.05, 0.66], shadowMod: 1 },
  { key: 'princess', name: 'プリンセスカット', shape: 'faceted', bound: 1.26, planes: buildPrincess(),
    prongs: cornerProngs(0.88, 0.88), girdleY: 0.31, clawY: 0.47, clawIn: 0.10,
    shadowRadii: [1.00, 0.64], shadowMod: 1 },
  // カボション：平面群ではなく楕円ドーム（半径0.80×0.68×1.02、底は平面）。
  // 形状の定数はシェーダー側の CAB_R / CAB_C / CAB_BASE と対応する
  { key: 'cabochon', name: 'カボション', shape: 'cabochon', bound: 1.12, planes: [],
    prongs: ovalProngs(), girdleY: -0.28, clawY: 0.10, clawIn: 0.03,
    shadowRadii: [0.88, 0.62], shadowMod: 1 },
  // 球体：真珠専用の丸いビーズ（半径0.88、中心は原点）。平面群ではなく
  // 解析的な球で、半径はシェーダー側の SPHERE_R と対応する。球体に
  // 爪台座は合わないので爪は無く、床の影だけを丸く落とす
  { key: 'sphere', name: '球体', shape: 'sphere', bound: 0.92, planes: [],
    prongs: [], girdleY: 0, clawY: 0, clawIn: 0,
    shadowRadii: [0.90, 0.80], shadowMod: 0 }
];
function planeDataOf(cut) {
  var data = new Float32Array(MAX_PLANES * 4);
  cut.planes.forEach(function (pl, i) { data.set(pl, i * 4); });
  for (var i = cut.planes.length; i < MAX_PLANES; i++) data.set([0, 0, 0, 1e6], i * 4); // 余りは無限遠の平面
  return data;
}

function registerCut(def) {
  if (!def || !def.key) throw new Error('カット定義には key が必要です');
  def.shape = def.shape || 'faceted';
  if (def.shape === 'cabochon' || def.shape === 'sphere') def.planes = def.planes || [];
  if (!def.planes) throw new Error('ファセットカット定義には planes が必要です');
  if (def.planes.length > MAX_PLANES) {
    throw new Error('平面数は最大' + MAX_PLANES + '面までです');
  }
  def.prongs = def.prongs || [];
  def.bound = def.bound || 1.3;
  def.girdleY = def.girdleY || 0;
  def.clawY = def.clawY || 0.4;
  def.clawIn = def.clawIn || 0.09;
  def.shadowRadii = def.shadowRadii || [0.95, 0.62];
  def.shadowMod = def.shadowMod || 0;
  for (var i = 0; i < CUTS.length; i++) {
    if (CUTS[i].key === def.key) { CUTS[i] = def; return def; }
  }
  CUTS.push(def);
  return def;
}

export const CABOCHON = { center: [0, -0.10, 0], radii: [0.80, 0.68, 1.02], baseY: -0.34 };
export const SPHERE = { center: [0, 0, 0], radius: 0.88 };

export {
  MAX_PLANES,
  buildRound,
  buildEmerald,
  buildPrincess,
  CUTS,
  planeDataOf,
  registerCut
};
