/*
 * カット平面生成・形状定義
 */
import { DEG as D } from './utils.js?v=20261220-v11';

/* ================= 1. カット平面生成 ================= */
/* ---------- カット形状：ファセット平面群 [nx,ny,nz,d]（dot(n,x)=d）として生成する ----------
   光学計算は平面群だけを見るので、カットごとに平面一覧を差し替えればよい。
   どのカットも57面で、平面の交わりが閉じた凸多面体になることを検証済み。 */
var MAX_PLANES = 80;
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

/* プリンセスカット（AGS型65面）：商業用プリンセスに単一の標準図はなく、
   「76面」は内訳の裏付けがない定型文として流通しているため、図と
   パラメータまで確認できるAGS評価モデルの標準形を採用する。
   クラウン21面（テーブル1・C1 4・C2 4・ベゼル4・スター8）＋
   ガードル4面＋パビリオン40面（P1 4・シェブロン4段×8・P2 4）＝65面。
   描画ではキューレットの小さな平らな底を足して66平面。
   テーブル66%、クラウン高12%、ガードル厚3%、全深さ約74.7%。
   クラウンは平面群で定義する。C1（ガードル沿いに角から角へ走る
   主面）は37°、C2（C1の上の三角形面でテーブルへ届く）は33°、
   ベゼル（対角、テーブル角から石の角へ走る菱形）は26.5°、
   スターは主方位から6°ずらして24°。
   パビリオンは頂点列で定義する。P1はガードル辺と辺中央の稜線
   （スパイン）第1頂点を結ぶ面（約59°）、シェブロンは四隅と
   スパイン頂点の連続を結ぶ三角形4段×8面。スパイン頂点の位置は
   AGSのUpper Pavilion Ratio（テーブル%より5〜10%小さい）と
   Lower Pavilion Ratio（約10%）に合わせ、V字の頂点が石幅の
   約61%の範囲に等間隔で並ぶよう中央寄りに置いてある、P2は
   四隅・両隣の辺の最終スパイン頂点・キューレットを結ぶ主面
   （約40.3°）。スパイン頂点は中心からの距離sとガードル下面からの
   深さtで、P2が平面になるよう最終頂点の位置を合わせてある。
   全66平面が実際に面として現れることを数値検証済み。 */
function buildPrincess() {
  var girdleTop = 0.290, girdleBottom = 0.236, tableY = 0.506, culetY = -0.838;
  function alphaAngles(alpha) {
    if (alpha === 0) return [0, 90, 180, 270];
    return [alpha, 90 - alpha, 90 + alpha, 180 - alpha,
            180 + alpha, 270 - alpha, 270 + alpha, 360 - alpha];
  }
  // [方位の組, A, ファセット角（度。90=垂直面）, 基準面のy]
  // 平面は u・(x,z) <= A - cot(角度)*t（tは基準面からの高さ）
  var tiers = [
    [alphaAngles(0),    0.900, 37,   girdleTop], // C1
    [alphaAngles(0),    0.927, 33,   girdleTop], // C2
    [[45, 135, 225, 315], 1.220, 26.5, girdleTop], // ベゼル
    [alphaAngles(6),    1.082, 24,   girdleTop], // スター
    [alphaAngles(0),    0.900, 90,   girdleTop]  // ガードル
  ];
  var planes = [[0, 1, 0, tableY]]; // テーブル
  tiers.forEach(function (tier) {
    var angles = tier[0], A = tier[1], deg = tier[2], y0 = tier[3];
    var theta = deg * D;
    var sinT = Math.sin(theta), cosT = Math.cos(theta);
    angles.forEach(function (az) {
      var phi = az * D;
      var nx = sinT * Math.sin(phi);
      var ny = cosT;
      var nz = sinT * Math.cos(phi);
      planes.push([nx, ny, nz, A * sinT + ny * y0]);
    });
  });
  // パビリオン：四隅（NE, SE, SW, NW）とスパイン頂点の三角形・四角形
  var corners = [
    [0.9, girdleBottom, 0.9], [0.9, girdleBottom, -0.9],
    [-0.9, girdleBottom, -0.9], [-0.9, girdleBottom, 0.9]
  ];
  var spineS = [0.56, 0.45, 0.33, 0.19, 0.05]; // 中心からの距離
  var spineT = [0.58, 0.70, 0.83, 0.96, 1.050]; // ガードル下面からの深さ
  var culetPoint = [0, girdleBottom - 1.08, 0];
  // [両隅の番号, スパイン方向（x, z）] 北・東・南・西
  var sides = [
    [[3, 0], [0, 1]], [[0, 1], [1, 0]],
    [[1, 2], [0, -1]], [[2, 3], [-1, 0]]
  ];
  var facets = [];
  var spinePts = sides.map(function (side) {
    var dir = side[1];
    return spineS.map(function (s, i) {
      return [dir[0] * s, girdleBottom - spineT[i], dir[1] * s];
    });
  });
  sides.forEach(function (side, si) {
    var cornerIdx = side[0], pts = spinePts[si];
    facets.push([corners[cornerIdx[0]], corners[cornerIdx[1]], pts[0]]); // P1
    cornerIdx.forEach(function (c) {
      for (var i = 0; i + 1 < pts.length; i++) {
        facets.push([corners[c], pts[i], pts[i + 1]]); // シェブロン4段
      }
    });
  });
  // P2：四隅ごとに、両隣の辺の最終スパイン頂点とキューレットを結ぶ
  [[0, 1], [1, 2], [2, 3], [3, 0]].forEach(function (pair, c) {
    facets.push([corners[c], spinePts[pair[0]][4], culetPoint, spinePts[pair[1]][4]]);
  });
  facetsToPlanes(facets).forEach(function (pl) { planes.push(pl); });
  planes.push([0, -1, 0, -culetY]); // キューレット（小さな平らな底）
  return planes; // 1 + (4+4+4+8) + 4 + (4 + 32 + 4) + 1 = 66平面（65面＋底）
}

/* アフィン変換（各軸スケーリング）で凸性・面数を保ったまま平面群を変形する */
function scalePlanes(planes, sx, sy, sz) {
  return planes.map(function (p) {
    var n = [p[0] / sx, p[1] / sy, p[2] / sz];
    var len = Math.hypot(n[0], n[1], n[2]);
    return [n[0] / len, n[1] / len, n[2] / len, p[3] / len];
  });
}

/* オーバルブリリアント（57面）：ラウンドブリリアントの楕円変形 */
function buildOval() {
  return scalePlanes(buildRound(), 0.74, 1.0, 1.04);
}

/* アッシャーカット（57面）：正方形のロイヤル風ステップカット（合わせ鏡） */
function buildAsscher() {
  var halfW = 0.88, cornerCut = 0.44, yShift = 0.30;
  var dirs = [[1, 0, halfW], [-1, 0, halfW], [0, 1, halfW], [0, -1, halfW]];
  var diagSup = (halfW * 2 - cornerCut) / Math.SQRT2;
  [1, -1].forEach(function (sx) {
    [1, -1].forEach(function (sz) { dirs.push([sx / Math.SQRT2, sz / Math.SQRT2, diagSup]); });
  });
  var crown = [[0, 0], [0.08, 0.07], [0.17, 0.17], [0.27, 0.31]];
  var pav = [[0, 0], [0.22, 0.14], [0.44, 0.30], [0.66, 0.49], [0.96, 0.88]];
  var planes = [[0, 1, 0, 0.27 + yShift]];
  function addSteps(prof, sign) {
    for (var s = 0; s + 1 < prof.length; s++) {
      var h0 = prof[s][0], in0 = prof[s][1];
      var th = Math.atan2(prof[s + 1][0] - h0, prof[s + 1][1] - in0);
      var sinT = Math.sin(th), cosT = Math.cos(th);
      dirs.forEach(function (dir) {
        var n = [dir[0] * sinT, sign * cosT, dir[1] * sinT];
        planes.push([n[0], n[1], n[2], sinT * (dir[2] - in0) + cosT * h0 + n[1] * yShift]);
      });
    }
  }
  addSteps(crown, 1);
  addSteps(pav, -1);
  return planes;
}

/* クッションカット（65面）：角を柔らかく膨らませたピロー型ブリリアント */
function buildCushion() {
  var yOff = 0.29, pExp = 3.2;
  var qExp = pExp / (pExp - 1);
  var r = 0.90;
  function supDist(dx, dz) {
    return r * Math.pow(Math.pow(Math.abs(dx), qExp) + Math.pow(Math.abs(dz), qExp), 1 / qExp);
  }
  var dirs16 = [], dirs8 = [];
  for (var i = 0; i < 16; i++) {
    var a = i * 22.5 * D, dx = Math.sin(a), dz = Math.cos(a);
    var d = [dx, dz, supDist(dx, dz)];
    dirs16.push(d);
    if (i % 2 === 0) dirs8.push(d);
  }
  var planes = [[0, 1, 0, 0.28 + yOff]]; // 1
  function addRing(list, sign, h0, in0, dh, din) {
    var th = Math.atan2(dh, din), sinT = Math.sin(th), cosT = Math.cos(th);
    list.forEach(function (dir) {
      var n = [dir[0] * sinT, sign * cosT, dir[1] * sinT];
      planes.push([n[0], n[1], n[2], sinT * (dir[2] - in0) + cosT * h0 + n[1] * yOff]);
    });
  }
  addRing(dirs16, 1, 0.00, 0.00, 0.14, 0.15);  // 16
  addRing(dirs8, 1, 0.14, 0.15, 0.14, 0.21);   // 8
  addRing(dirs16, -1, 0.00, 0.00, 0.25, 0.18); // 16
  addRing(dirs16, -1, 0.25, 0.18, 0.28, 0.26); // 16
  addRing(dirs8, -1, 0.53, 0.44, 0.30, 0.36);  // 8 -> 65
  return planes;
}

/* ペアシェイプ（57面）：ティアドロップ（雫型）ブリリアント */
function buildPear() {
  var crownH = 0.286, pavDepth = 0.864, yOff = 0.289;
  function pearPt(r, angDeg, y) {
    var a = angDeg * D;
    var x = r * Math.sin(a), z = r * Math.cos(a);
    var t = Math.max(0, z / Math.max(r, 1e-4));
    var taper = 1 - 0.28 * t * t;
    return [x * 0.78 * taper, y, z * 1.08 + 0.08 * t * t * r];
  }
  var T = [], S = [], G = [], Q = [], i, k;
  for (i = 0; i < 8; i++) {
    T.push(pearPt(0.584, i * 45, crownH + yOff));
    S.push(pearPt(0.78, 22.5 + i * 45, 0.192 + yOff));
    Q.push(pearPt(0.62, 22.5 + i * 45, -0.369 + yOff));
  }
  for (k = 0; k < 16; k++) G.push(pearPt(1.0, k * 22.5, yOff));
  var C = [0, -pavDepth + yOff, -0.04];
  var facets = [T.slice()];
  for (i = 0; i < 8; i++) {
    var j = (i + 1) % 8, p = (i + 7) % 8;
    facets.push([T[i], T[j], S[i]]);
    facets.push([T[i], S[i], G[2 * i], S[p]]);
    facets.push([S[i], G[2 * i], G[2 * i + 1]]);
    facets.push([S[i], G[2 * i + 1], G[(2 * i + 2) % 16]]);
    facets.push([G[2 * i], Q[i], C, Q[p]]);
    facets.push([G[2 * i], Q[i], G[2 * i + 1]]);
    facets.push([G[2 * i + 1], Q[i], G[(2 * i + 2) % 16]]);
  }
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
  { key: 'princess', name: 'プリンセスカット', shape: 'faceted', bound: 1.32, planes: buildPrincess(),
    prongs: cornerProngs(0.88, 0.88), girdleY: 0.29, clawY: 0.45, clawIn: 0.10,
    shadowRadii: [1.00, 0.64], shadowMod: 1 },
  { key: 'oval', name: 'オーバルブリリアント', shape: 'faceted', bound: 1.12, planes: buildOval(),
    prongs: cornerProngs(0.55, 0.80), girdleY: 0.289, clawY: 0.405, clawIn: 0.08,
    shadowRadii: [0.80, 0.66], shadowMod: 1 },
  { key: 'asscher', name: 'アッシャーカット', shape: 'faceted', bound: 1.10, planes: buildAsscher(),
    prongs: cornerProngs(0.68, 0.68), girdleY: 0.30, clawY: 0.44, clawIn: 0.08,
    shadowRadii: [0.95, 0.66], shadowMod: 1 },
  { key: 'cushion', name: 'クッションカット', shape: 'faceted', bound: 1.12, planes: buildCushion(),
    prongs: cornerProngs(0.68, 0.68), girdleY: 0.29, clawY: 0.42, clawIn: 0.08,
    shadowRadii: [0.95, 0.65], shadowMod: 1 },
  { key: 'pear', name: 'ペアシェイプ', shape: 'faceted', bound: 1.24, planes: buildPear(),
    prongs: cornerProngs(0.54, 0.78), girdleY: 0.289, clawY: 0.405, clawIn: 0.08,
    shadowRadii: [0.82, 0.70], shadowMod: 1 },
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
  buildOval,
  buildAsscher,
  buildCushion,
  buildPear,
  CUTS,
  planeDataOf,
  registerCut
};
