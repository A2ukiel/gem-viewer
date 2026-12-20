/*
 * gem-renderer.js — 宝石描画ライブラリ
 *
 * カット形状をファセット平面群として生成し、画素ごとに石内部の光線を追って
 * 波長ごとの吸収（8波長）で色を決める WebGL 描画エンジン。
 * ビューアのUIとは分離してあり、任意の canvas へ組み込める。
 *
 * 最小の使用例:
 *   <canvas id="gem" style="width:100%;height:100%;display:block"></canvas>
 *   <script src="gem-renderer.js"></script>
 *   <script>
 *     var viewer = GemRenderer.create(document.getElementById('gem'), {
 *       stone: 'diamond', cut: 'round', lighting: 'sunset'
 *     });
 *     viewer.setStone('emerald');   // 石種（キーまたは番号）
 *     viewer.setStone('opal');      // オパール（遊色・カボション）
 *     viewer.setStone('cats-eye');  // クリソベリル・キャッツアイ（光の帯）
 *     viewer.setStone('moonstone'); // ムーンストーン（シラー）
 *     viewer.setStone('labradorite'); // ラブラドライト（面状閃光）
 *     viewer.setStone('star-sapphire'); // スターサファイア（6条の星）
 *     viewer.setStone('tiger-eye'); // タイガーアイ（縞と光の帯）
 *     viewer.setStone('turquoise'); // ターコイズ（マトリックス）
 *     viewer.setStone('lapis-lazuli'); // ラピスラズリ（パイライト粒）
 *     viewer.setStone('malachite'); // マラカイト（同心円状の縞）
 *     viewer.setStone('jade');      // 翡翠（半透明の緑）
 *     viewer.setStone('obsidian');  // 黒曜石（ガラス光沢）
 *     viewer.setStone('pearl');     // 真珠（球体・虹色干渉。爪台座なし）
 *     viewer.setStone('custom');    // カスタム（下記の組み合わせで描く）
 *     viewer.setCustom({ base: 'diamond', shape: 'round',
 *                        effects: ['opal'], pattern: 'none' });
 *     viewer.setCustom({ base: 'sapphire', shape: 'round',
 *                        effects: ['band'], pattern: 'silk' });
 *     viewer.setCut('princess');    // カット（'cabochon' で研磨ドーム）
 *     viewer.setLighting('daylight'); // 照明（数秒かけて遷移）
 *     viewer.setFire(2.6);          // ファイア（分散の倍率）
 *     viewer.setInclusion(1.0);     // 内包物と色ムラの強さ
 *     viewer.setSway(0.55);         // 揺れの速さ
 *     viewer.setPedestal(true);     // 台座・影・集光
 *     viewer.setPlaying(false);     // 一時停止
 *     viewer.resetView();           // 視点リセット
 *     viewer.newIndividual();       // 別の個体（内包物の配置などが変わる）
 *   </script>
 *
 * 層の構成:
 *   1. カット平面生成        buildRound / buildEmerald / buildPrincess, CUTS
 *   2. 石種パラメータ表      STONES（屈折率・分散・吸収曲線・材質タイプ等）
 *   3. 内包物レシピ          INCLUSION_RECIPES（石種キーごとに引く）
 *   4. 照明環境              PRESETS（分光分布・カード配置の性格）
 *   5. WebGL描画エンジン     create() の中（光線追跡・波長評価・台座・影・
 *                            集光・ブルーム・FXAA・解像度自動調整）
 *   6. 操作API               create() の戻り値
 *
 * 材質タイプ:
 *   石種定義の materialType で描画方式を振り分ける。実装済みは
 *   'faceted-transparent'（透明ファセット）、'play-of-color'（遊色）、
 *   'chatoyant'（シャトヤンシー）、'adularescent'（シラー）、
 *   'labradorescent'（ラブラドル閃光）、'asterism'（スター）、
 *   'opaque-pattern'（模様のある不透明石）、'translucent'（半透明）、
 *   'vitreous'（ガラス質）、'nacreous'（真珠層の干渉）。
 *   不透明・半透明の材質は形状が材質ごとに固定され、真珠（nacreous）
 *   だけが本来の球体（ビーズ）、他はカボション（楕円ドーム＋平面の底）
 *   で描かれる。ファセットカットを指定しても固定形状が優先され、指定は
 *   透明石へ戻したときに効く。真珠の球体には爪台座を付けず、床の影だけ
 *   を残す。研磨面の共通枠組み（地色と半透明の奥行き、視線と光源で
 *   変わる方向性効果、模様・内包物、表面光沢、台座・影、個体シード）は
 *   shadePolished に集約し、石種ごとの違いは
 *   shaderCode で選ぶ地色・模様・光学効果の分岐だけに閉じている。
 *   透明石に 'cabochon' カットを指定すると、研磨ドームを通る屈折で描く。
 *   カスタム（setStone('custom') / setCustom({...})）は既存23種とは別の枠で、
 *   ベース石（屈折率・分散・吸収曲線・地色の土台）、形状（ラウンド／
 *   エメラルド／プリンセス／カボション／球体）、光学効果（遊色パッチ・
 *   光の帯・シラー・閃光・スター・真珠干渉。複数同時可）、模様・内包物
 *   （雲・シルク・チューブ・マトリックス・縞・パイライト粒等）、色味
 *   プリセットと色相、屈折率・分散を組み合わせる。透明ベースでは
 *   ファセット形状でも効果を層として重ね、不透明ベースでも形状を
 *   自由に選べる。ファイアは効果の強さ、内包物は模様の量として効く。
 *   カスタムは実機GPUでは全分岐を含む単一プログラムで描くため、
 *   組み合わせの切り替えで再コンパイルは起きない。ソフトウェア
 *   描画では組み合わせごとに絞ったプログラムを使い、既定と
 *   プリセット分を初期表示後に非同期で事前コンパイルする。
 *   非同期コンパイルが使えない環境でも、選択時にUIを描いてから
 *   コンパイルするので操作への応答は止まらない。
 *   ファイア（setFire）は遊色／シラー／閃光／星／光の帯／干渉など
 *   方向性効果の強さ、内包物（setInclusion）はパッチ・繊維・模様の
 *   量として効く（石種定義の fireLabel / inclLabel がUI表示名）。
 */
(function (root) {
  'use strict';

  /* ================= 1. カット平面生成 ================= */
  /* ---------- カット形状：ファセット平面群 [nx,ny,nz,d]（dot(n,x)=d）として生成する ----------
     光学計算は平面群だけを見るので、カットごとに平面一覧を差し替えればよい。
     どのカットも57面で、平面の交わりが閉じた凸多面体になることを検証済み。 */
  var MAX_PLANES = 57;
  var D = Math.PI / 180;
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

  /* ================= 2. 内包物レシピと描画シェーダー ================= */
  /* ---------- シェーダー：画素ごとに石内部の光線を追う ---------- */
  var VERT = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main(){ vUv = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var FRAG = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform vec4 uPlanes[57];',          // xyz=外向き法線, w=平面の距離 d (dot(n,x)=d)
    'uniform mat3 uRot;',                 // 石の座標 -> 世界座標
    'uniform float uAspect;',
    'uniform float uTanHalf;',
    'uniform float uYOffset;',
    'uniform float uDist;',
    'uniform float uDispersion;',         // 分散の倍率（表示調整用）
    'uniform float uBound2;',             // カットごとの包絡球半径の2乗（早期棄却用）
    'uniform float uIor;',                // 石種の屈折率
    'uniform float uDispersionBase;',     // 石種本来の分散
    // 波長評価：425/465/505/545nmをA、585/625/660/695nmをBに詰める
    'uniform vec4 uAbsAlongA;',           // 光軸方向の吸収係数（波長ごと）
    'uniform vec4 uAbsAlongB;',
    'uniform vec4 uAbsAcrossA;',          // 光軸に直交する方向の吸収係数（波長ごと）
    'uniform vec4 uAbsAcrossB;',
    'uniform vec4 uSpecA;',               // 光源の分光分布（波長ごと、正規化済み）
    'uniform vec4 uSpecB;',
    'uniform vec3 uTint;',                // 分光分布から求めた光源の色味（表面反射用）
    'uniform vec3 uBase;',                // 環境光の基礎色
    'uniform float uSharpScale;',         // 閃光光源の鋭さ
    'uniform float uIntScale;',           // 環境光の強さ
    'uniform float uEnvRotX;',            // 光源配置の傾き
    'uniform float uSparkle;',            // 閃光光源の強さ
    'uniform float uStrip;',              // ストリップライトの強さ
    'uniform float uSoft;',               // カードの縁の柔らかさ
    'uniform float uShadow;',             // 暗いカードと頭の影の強さ
    'uniform vec2 uEnvSway;',             // 光源配置のわずかな揺れ（方位・傾き）
    'uniform vec2 uHeadSway;',            // 観察者の頭の影のわずかな揺れ
    'uniform vec3 uBgTop;',               // 背景の上側の色
    'uniform vec3 uBgBottom;',            // 背景の下側の色
    'uniform vec3 uFluor;',               // 蛍光の色と強さ
    'uniform float uGain;',               // 吸収で沈む石の明るさ補正
    'uniform float uEdge;',               // 稜線の締め具合
    'uniform float uDesat;',              // 彩度をわずかに抑える量
    'uniform vec3 uHalo;',                // 石の背後の光の色
    'uniform float uInclStrength;',       // 内包物と色ムラの強さ（0でクリーンな石）
    'uniform float uScatterGain;',        // 散乱光の強さ
    'uniform vec3 uScatterTint;',         // 散乱光の色味
    'uniform mat3 uSeedRot;',             // 個体差：内包物場の向き（石座標->個体の場の座標）
    'uniform vec3 uSeedOffset;',          // 個体差：内包物場のずれ
    'uniform float uSeedDensity;',        // 個体差：色の濃さ
    'uniform float uSeedIncl;',           // 個体差：内包物の量
    'uniform vec3 uStoneTint;',           // 石を通った光の代表色（割れ面の反射用）
    'uniform float uPedestal;',           // 台座と影・集光のオン／オフ
    'uniform vec4 uProngs[6];',           // 爪の位置 xy=石座標での方向, z=ガードル半径, w=有効
    'uniform float uGirdleY;',            // ガードルの高さ（石座標）
    'uniform float uClawY;',              // 爪先の高さ
    'uniform float uClawIn;',             // 爪先の内側への入り込み
    'uniform float uPivotY;',             // 台座の支点の高さ（キューレットの下）
    'uniform vec2 uShadowRadii;',         // 影の楕円の半径
    'uniform float uShadowMod;',          // 向きで影の形が変わる度合い（非円形カット）
    'uniform vec3 uCausticTint;',         // 集光模様の色
    'uniform float uCausticStrength;',    // 集光模様の強さ
    'uniform vec2 uPose;',                // 石の向き（ヨー・ピッチ）。影と集光のずれ用
    'uniform float uTime;',               // 集光のゆらぎ用（止まっている間は進まない)
    'uniform float uMaterial;',           // 材質コード（石種定義の shaderCode。0=透明、1以降=不透明・半透明系、20=カスタム）
    'uniform float uShape;',              // 形状 0=ファセット平面群 1=カボション（楕円ドーム） 2=球体
    'uniform float uCustom;',             // カスタム枠かどうか（0=既存石、1=カスタム）
    'uniform float uCustomBaseMaterial;', // カスタムのベース石の材質コード（地の描き方）
    'uniform vec4 uCustomEffectsA;',      // 光学効果のON/OFF（遊色, 光の帯, シラー, 閃光）
    'uniform vec2 uCustomEffectsB;',      // 光学効果のON/OFF（スター, 真珠干渉）
    'uniform float uCustomPattern;',      // 模様コード（0=なし,1=雲,2=シルク,3=チューブ,4=マトリックス,5=縞,6=パイライト,7=ピンポイント）
    'uniform vec3 uCustomTint;',          // 色味プリセットの色（不透明ベースの地へ掛ける）
    'uniform float uCustomTintAmt;',      // 色味プリセットの強さ（透明ベースは吸収曲線側で効く）
    'uniform float uCustomHue;',          // 色相の回転量（ラジアン）
    'uniform sampler2D uEnvTex;',         // 事前ベイクした環境マップ（正距円筒図・HDR）
    '',
    'vec3 rotX(vec3 v, float a){ float c=cos(a), s=sin(a);',
    '  return vec3(v.x, c*v.y - s*v.z, s*v.y + c*v.z); }',
    'vec3 rotY(vec3 v, float a){ float c=cos(a), s=sin(a);',
    '  return vec3(c*v.x + s*v.z, v.y, -s*v.x + c*v.z); }',
    '',
    '// 環境光の強さ（色味は付けない）。表面反射ではuTintを掛け、石内部を通る光は',
    '// この強さに光源の分光分布と石の吸収曲線を掛けて波長ごとに評価する。',
    '// 照明プリセットの切替は、ここのパラメータ群をJS側で補間して滑らかに遷移させる。',
    '// 光源配置全体も時間でわずかに揺らし、石が止まっていても閃光が明滅する。',
    '// 通常の描画では正距円筒図テクスチャ（uEnvTex）へ1回だけ事前ベイクしておき、',
    '// 各シェーダーからの大量インライン展開を避けてコンパイルと描画を軽くする',
    '#ifdef ENV_BAKED',
    'vec3 sampleEnvMap(vec3 d){',
    '  float lon = atan(d.x, d.z);',
    '  float lat = asin(clamp(d.y, -1.0, 1.0));',
    '  vec2 uv = vec2(lon * 0.159154943 + 0.5, lat * 0.318309886 + 0.5);',
    '  vec3 enc = texture2D(uEnvTex, uv).rgb;',
    '  return enc * enc * enc * 40.0; }',
    'vec3 envRaw(vec3 dWorld){',
    '  vec3 headDir = normalize(vec3(0.0605 + uHeadSway.x, 0.2016 + uHeadSway.y, 0.9776));',
    '  float head = 1.0 - 0.72 * uShadow',
    '             * (1.0 - smoothstep(0.900, 0.955, dot(dWorld, headDir)));',
    '  vec3 d = rotY(dWorld, uEnvSway.x);',
    '  d = rotX(d, uEnvRotX + uEnvSway.y);',
    '  return sampleEnvMap(d) * head * uIntScale; }',
    'vec3 envCheap(vec3 dWorld){',
    '  vec3 d = rotY(dWorld, uEnvSway.x);',
    '  d = rotX(d, uEnvRotX + uEnvSway.y);',
    '  return sampleEnvMap(d) * uIntScale; }',
    '#else',
    '// 環境光：宝石撮影のセットを模した構成。細長いストリップライト、明るいカード、',
    '// 暗いカード、観察者の頭の影、少数の小さく強い閃光光源を方向の球面上に置く。',
    '// 明るい領域と暗い領域の境目をはっきりさせることで、ファセットごとに明暗が',
    '// 入れ替わる対比（シンチレーション）が強く出る。カードは中心方向cと長軸u・',
    '// 短軸vの直交フレームで表し、方向dをその平面へ射影した矩形マスクで評価する',
    'float rectMask(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft){',
    '  float dc = dot(d, c);',
    '  if(dc < 0.05) return 0.0;',
    '  vec2 p = vec2(dot(d, u), dot(d, v)) / dc;',
    '  float fx = 1.0 - smoothstep(halfSize.x - soft, halfSize.x + soft, abs(p.x));',
    '  float fy = 1.0 - smoothstep(halfSize.y - soft, halfSize.y + soft, abs(p.y));',
    '  return fx * fy; }',
    'vec3 card(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft, vec3 col, float inten){',
    '  return col * (rectMask(d, c, u, v, halfSize, soft * uSoft) * inten); }',
    '// 閃光光源：小さく強い芯と、その周りの弱い裾。出口方向が合った瞬間だけ',
    '// ファセットが白く閃き、少しずれると裾の光だけが残る',
    'vec3 sparkle(vec3 d, vec3 dir, vec3 col, float inten){',
    '  float dl = dot(d, dir);',
    '  if(dl < 0.85) return vec3(0.0);',
    '  float core = pow(dl, 1100.0 * uSharpScale);',
    '  float halo = pow(dl, 55.0 + 125.0 * uSharpScale);',
    '  return col * ((core + halo * 0.09) * inten * uSparkle); }',
    '#ifdef SW_SIMPLE_ENV',
    // ソフトウェア描画カスタム用の簡略環境光：カードを主だったものだけに
    // 絞り、コンパイルと描画を軽くする（明暗の対比と閃光は残す）
    'vec3 envRaw(vec3 dWorld){',
    '  vec3 headDir = normalize(vec3(0.0605 + uHeadSway.x, 0.2016 + uHeadSway.y, 0.9776));',
    '  float head = 1.0 - 0.72 * uShadow',
    '             * (1.0 - smoothstep(0.900, 0.955, dot(dWorld, headDir)));',
    '  vec3 d = rotY(dWorld, uEnvSway.x);',
    '  d = rotX(d, uEnvRotX + uEnvSway.y);',
    '  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0));',
    '  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),',
    '            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);',
    '  c += card(d, vec3(-0.4470, 0.7748, 0.4470), vec3(0.8918, 0.4252, 0.1547), vec3(-0.0702, 0.4678, -0.8810),',
    '            vec2(0.32, 0.20), 0.06, vec3(1.00, 0.99, 0.96), 1.80);',
    '  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.20 * uStrip);',
    '  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.90 * uStrip);',
    '  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),',
    '            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.60 * uStrip);',
    '  c += sparkle(d, normalize(vec3(-0.35, 0.85, 0.40)), vec3(1.0), 18.0);',
    '  c += sparkle(d, normalize(vec3(0.45, 0.75, -0.50)), vec3(1.0), 15.0);',
    '  return c * head * uIntScale;',
    '}',
    '#else',
    'vec3 envRaw(vec3 dWorld){',
    '  // 観察者の頭の影：視点の正面やや上を暗くし、明るいファセットと並ぶ',
    '  // 暗いファセット（矢印模様のような対比）を作る。頭もわずかに揺れる',
    '  vec3 headDir = normalize(vec3(0.0605 + uHeadSway.x, 0.2016 + uHeadSway.y, 0.9776));',
    '  float head = 1.0 - 0.72 * uShadow',
    '             * (1.0 - smoothstep(0.900, 0.955, dot(dWorld, headDir)));',
    '  vec3 d = rotY(dWorld, uEnvSway.x);',
    '  d = rotX(d, uEnvRotX + uEnvSway.y);',
    '  // ごく弱い環境の階調：上は空の明るさ、下は台の反射',
    '  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0))',
    '         + vec3(0.045, 0.058, 0.090) * pow(max(d.y, 0.0), 1.5)',
    '         + vec3(0.030, 0.026, 0.020) * exp(-abs(d.y) * 2.5)',
    '         + vec3(0.020, 0.015, 0.010) * pow(max(-d.y, 0.0), 2.0);',
    '  // 頭上の大きなソフトボックス（明るいカード）',
    '  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),',
    '            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);',
    '  // 左上の窓光カード：境目の比較的はっきりした明るい面',
    '  c += card(d, vec3(-0.4470, 0.7748, 0.4470), vec3(0.8918, 0.4252, 0.1547), vec3(-0.0702, 0.4678, -0.8810),',
    '            vec2(0.32, 0.20), 0.06, vec3(1.00, 0.99, 0.96), 1.80);',
    '  // 右上の弱い窓光と、背後上部の広いカード、正面の柔らかい回り込み光。',
    '  // 暗いカードと頭の影で一部が落ちるため、正面にも明暗の階調が残る',
    '  c += card(d, vec3(0.4658, 0.8073, 0.3623), vec3(0.8840, -0.4426, -0.1503), vec3(0.0390, 0.3903, -0.9199),',
    '            vec2(0.34, 0.22), 0.10, vec3(1.00, 0.98, 0.94), 0.95);',
    '  c += card(d, vec3(0.0000, 0.8619, -0.5070), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.5070, -0.8619),',
    '            vec2(1.00, 0.50), 0.40, vec3(0.95, 0.97, 1.00), 0.85);',
    '  c += card(d, vec3(0.0000, 0.5524, 0.8336), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.8336, -0.5524),',
    '            vec2(1.10, 0.55), 0.45, vec3(0.97, 0.98, 1.00), 0.38);',
    '  // 左右の縦ストリップライト：ガードルとクラウンの稜に細長いハイライトを作る',
    '  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.20 * uStrip);',
    '  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.90 * uStrip);',
    '  // 背後の横ストリップライト：内部反射で戻る光の主役',
    '  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),',
    '            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.60 * uStrip);',
    '  // 背後左右の弱いカード：パビリオン側の階調を絶やさない',
    '  c += card(d, vec3(-0.7547, 0.0503, -0.6541), vec3(0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, -0.7557),',
    '            vec2(0.75, 0.55), 0.40, vec3(0.90, 0.95, 1.00), 0.65);',
    '  c += card(d, vec3(0.7547, 0.0503, -0.6541), vec3(-0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, 0.7557),',
    '            vec2(0.75, 0.55), 0.40, vec3(1.00, 0.94, 0.88), 0.58);',
    '  // 正面下からの弱い照り返し',
    '  c += card(d, vec3(0.0000, -0.3624, 0.9320), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.9320, 0.3624),',
    '            vec2(0.95, 0.38), 0.35, vec3(0.92, 0.96, 1.00), 0.50);',
    '  // 暗いカード：正面左右の縦帯、床、背後上部。明るい領域との境目で',
    '  // ファセットが暗く落ち、閃光との対比が生まれる',
    '  float dark = 1.0;',
    '  dark *= 1.0 - 0.62 * uShadow * rectMask(d, vec3(-0.3813, 0.0502, 0.9231),',
    '            vec3(0.0618, 0.9977, -0.0287), vec3(-0.9224, 0.0461, -0.3835), vec2(0.78, 0.13), 0.075 * uSoft);',
    '  dark *= 1.0 - 0.62 * uShadow * rectMask(d, vec3(0.3813, 0.0502, 0.9231),',
    '            vec3(-0.0618, 0.9977, -0.0287), vec3(-0.9224, -0.0461, 0.3835), vec2(0.78, 0.13), 0.075 * uSoft);',
    '  dark *= 1.0 - 0.40 * uShadow * rectMask(d, vec3(0.0000, -0.9986, -0.0526),',
    '            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.0526, 0.9986), vec2(1.00, 0.55), 0.30 * uSoft);',
    '  dark *= 1.0 - 0.40 * uShadow * rectMask(d, vec3(0.0000, 0.3489, -0.9371),',
    '            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.9371, -0.3489), vec2(0.55, 0.30), 0.16 * uSoft);',
    '  c *= dark;',
    '  // 少数の閃光光源：暗いカードの手前に置かれた小さな強い光',
    '  c += sparkle(d, vec3(0.1200, 0.9398, 0.3199), vec3(1.00, 1.00, 1.00), 24.0);',
    '  c += sparkle(d, vec3(-0.5498, 0.7796, 0.2999), vec3(0.96, 0.98, 1.00), 18.0);',
    '  c += sparkle(d, vec3(0.6259, 0.7269, -0.2827), vec3(1.00, 0.99, 0.96), 18.0);',
    '  c += sparkle(d, vec3(-0.2804, 0.8812, -0.3805), vec3(0.97, 0.98, 1.00), 16.0);',
    '  c += sparkle(d, vec3(0.8812, 0.3805, 0.2804), vec3(1.00, 0.97, 0.92), 13.0);',
    '  c += sparkle(d, vec3(-0.9370, 0.3123, -0.1562), vec3(0.94, 0.97, 1.00), 13.0);',
    '  c += sparkle(d, vec3(0.0502, 0.5517, -0.8325), vec3(1.00, 1.00, 1.00), 15.0);',
    '  c += sparkle(d, vec3(0.4519, 0.1807, 0.8736), vec3(1.00, 0.98, 0.94), 10.0);',
    '  return c * head * uIntScale;',
    '}',
    '#endif',
    '',
    '// 軽量版の環境光：金具の反射と割れ面の反射用。envRawを何か所にも',
    '// 展開するとシェーダーが肥大化してコンパイルと描画が重くなるため、',
    '// 主要なカードと閃光だけを拾う。金具やフェザーの閃きにはこれで足りる',
    'vec3 envCheap(vec3 dWorld){',
    '  vec3 d = rotY(dWorld, uEnvSway.x);',
    '  d = rotX(d, uEnvRotX + uEnvSway.y);',
    '  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0))',
    '         + vec3(0.045, 0.058, 0.090) * pow(max(d.y, 0.0), 1.5);',
    '  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),',
    '            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);',
    '  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.20 * uStrip);',
    '  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.90 * uStrip);',
    '  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),',
    '            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.60 * uStrip);',
    '  c += sparkle(d, vec3(0.1200, 0.9398, 0.3199), vec3(1.00, 1.00, 1.00), 24.0);',
    '  c += sparkle(d, vec3(-0.5498, 0.7796, 0.2999), vec3(0.96, 0.98, 1.00), 18.0);',
    '  c += sparkle(d, vec3(0.0502, 0.5517, -0.8325), vec3(1.00, 1.00, 1.00), 15.0);',
    '  return c * uIntScale;',
    '}',
    '#endif',
    '',
    'float fresnel(float cosI, float n1, float n2){',
    '  float f0 = (n1 - n2) / (n1 + n2); f0 *= f0;',
    '  return f0 + (1.0 - f0) * pow(1.0 - cosI, 5.0); }',
    '',
    '// 凸多面体への入射：平面群との交差で入口ファセットを求める。戻り値 x=距離, yzw=法線',
    'float gEdge = 0.0;',
    '#ifdef SW_POLISHED_ENTRY',
    'vec4 entryHit(vec3 ro, vec3 rd){ return vec4(-1.0); }',
    '#else',
    'vec4 entryHit(vec3 ro, vec3 rd){',
    '  float tEnter = -1e9; float tSecond = -1e9; float tExit = 1e9; vec3 nEnter = vec3(0.0, 1.0, 0.0);',
    '  for(int i = 0; i < 57; i++){',
    '    vec4 pl = uPlanes[i];',
    '    float dn = dot(pl.xyz, rd);',
    '    float dist = pl.w - dot(pl.xyz, ro);',
    '    if(abs(dn) < 1e-9){ if(dist < 0.0) return vec4(-1.0); continue; }',
    '    float t = dist / dn;',
    '    if(dn < 0.0){',
    '      if(t > tEnter){ tSecond = tEnter; tEnter = t; nEnter = pl.xyz; }',
    '      else if(t > tSecond){ tSecond = t; }',
    '    } else if(t < tExit){ tExit = t; }',
    '  }',
    '  if(tEnter > tExit || tExit < 0.0) return vec4(-1.0);',
    '  gEdge = 1.0 - smoothstep(0.0, 0.006, tEnter - tSecond);',
    '  return vec4(tEnter, nEnter);',
    '}',
    '',
    '// 石の内部から最初に当たるファセット。戻り値 x=距離, yzw=法線',
    'vec4 exitHit(vec3 ro, vec3 rd){',
    '  float tBest = 1e9; vec3 nBest = vec3(0.0, 1.0, 0.0);',
    '  for(int i = 0; i < 57; i++){',
    '    vec4 pl = uPlanes[i];',
    '    float dn = dot(pl.xyz, rd);',
    '    if(dn > 1e-9){',
    '      float t = (pl.w - dot(pl.xyz, ro)) / dn;',
    '      if(t > 1e-5 && t < tBest){ tBest = t; nBest = pl.xyz; }',
    '    }',
    '  }',
    '  if(tBest > 1e8) return vec4(-1.0);',
    '  return vec4(tBest, nBest);',
    '}',
    '#endif',
    '',
    '// 波長ごとのRGB応答（CIE等色関数をsRGBへ変換し、等エネルギー光で白になるよう',
    '// 行ごとに正規化したもの）。425/465/505/545nmがA、585/625/660/695nmがB',
    '#ifdef SW_OPAQUE_ONLY',
    'vec3 spectralColor(float pathAlong, float pathAcross, int chan){ return vec3(0.0); }',
    '#else',
    'const vec4 KR_A = vec4(0.0386, -0.0205, -0.1919, -0.0966);',
    'const vec4 KR_B = vec4(0.5839, 0.5471, 0.1250, 0.0144);',
    'const vec4 KG_A = vec4(-0.0468, -0.0128, 0.3096, 0.6012);',
    'const vec4 KG_B = vec4(0.2192, -0.0498, -0.0185, -0.0021);',
    'const vec4 KB_A = vec4(0.3836, 0.7166, 0.0373, -0.0752);',
    'const vec4 KB_B = vec4(-0.0497, -0.0109, -0.0015, -0.0002);',
    '',
    '// 経路確定後の波長評価。幾何経路は分散のためにRGB3本だけ追い、各経路が担当する',
    '// 波長帯（青:425-505 / 緑:545-585 / 赤:625-695nm）について、光源の分光分布 ×',
    '// exp(-吸収係数×経路長) を波長ごとに掛けてRGBへ戻す。経路長は多色性のために',
    '// 光軸方向成分と直交成分に分けて蓄積してあるので、吸収は方向ごとに効く。',
    '// アレキサンドライトのように青緑と赤に透過の窓を持つ石では、光源の分光が',
    '// 変わるだけでどちらの窓が勝つかが入れ替わり、変色が自然に出る',
    'vec3 spectralColor(float pathAlong, float pathAcross, int chan){',
    '  vec4 tA = vec4(0.0);',
    '  vec4 tB = vec4(0.0);',
    '  if(chan == 2){ // 青の経路：425/465/505nm',
    '    tA = exp(-(uAbsAlongA * pathAlong + uAbsAcrossA * pathAcross)) * uSpecA',
    '       * vec4(1.0, 1.0, 1.0, 0.0);',
    '  } else if(chan == 1){ // 緑の経路：545/585nm',
    '    tA = exp(-(uAbsAlongA * pathAlong + uAbsAcrossA * pathAcross)) * uSpecA',
    '       * vec4(0.0, 0.0, 0.0, 1.0);',
    '    tB = exp(-(uAbsAlongB * pathAlong + uAbsAcrossB * pathAcross)) * uSpecB',
    '       * vec4(1.0, 0.0, 0.0, 0.0);',
    '  } else { // 赤の経路：625/660/695nm',
    '    tB = exp(-(uAbsAlongB * pathAlong + uAbsAcrossB * pathAcross)) * uSpecB',
    '       * vec4(0.0, 1.0, 1.0, 1.0);',
    '  }',
    '  return vec3(dot(tA, KR_A) + dot(tB, KR_B),',
    '              dot(tA, KG_A) + dot(tB, KG_B),',
    '              dot(tA, KB_A) + dot(tB, KB_B));',
    '}',
    '#endif',
    '',
    '// ---------- インクルージョンと色ムラ（石内部の3D場） ----------',
    '// 表面テクスチャではなく、光線が石の中を進む区間を6点でサンプルし、',
    '// 散乱・吸収と色素濃度を経路に沿って積分する。色素濃度は経路長に掛かる',
    '// ので、色ムラは波長評価の吸収と自然に両立する。場の評価は緑の経路でのみ',
    '// 行い、積分結果を赤・青の経路が共有する（分散による経路のずれは小さく、',
    '// 色ごとのノイズも出ないため、性能と見た目の両方に効く）',
    'float gTauExt[5];',
    'float gTauScat[5];',
    'float gPathAlong[5];',
    'float gPathAcross[5];',
    '',
    'float hash13(vec3 p){',
    '  p = fract(p * 0.3183099 + vec3(0.10, 0.17, 0.13));',
    '  p *= 17.0;',
    '  return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float vnoise(vec3 p){',
    '  vec3 i = floor(p); vec3 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x),',
    '                 mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),',
    '                 mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    '// 第2オクターブは弱く低めにし、画素単位の粒状感（砂っぽさ）を出さない',
    'float fbm(vec3 p){ return 0.78 * vnoise(p) + 0.22 * vnoise(p * 1.93 + vec3(5.2, 1.3, 2.8)); }',
    'float ridged(vec3 p){ return 1.0 - abs(2.0 * vnoise(p) - 1.0); }',
    '',
    '// ルチル針のシルク：底面内で60度ずつ向きの違う3方向に伸びる細い筋',
    'float silk(vec3 p, float freq){',
    '  float s = pow(ridged(vec3(p.x * 0.7, p.z * freq, p.y * freq * 1.35)), 3.0);',
    '  vec2 u1 = vec2(0.5, 0.8660); vec2 v1 = vec2(-0.8660, 0.5);',
    '  s = max(s, pow(ridged(vec3(dot(p.xz, u1) * 0.7 + 13.1, dot(p.xz, v1) * freq, p.y * freq * 1.35 + 7.7)), 3.0));',
    '  vec2 u2 = vec2(-0.5, 0.8660); vec2 v2 = vec2(-0.8660, -0.5);',
    '  s = max(s, pow(ridged(vec3(dot(p.xz, u2) * 0.7 + 27.3, dot(p.xz, v2) * freq, p.y * freq * 1.35 + 3.9)), 3.0));',
    '  return s; }',
    '// 光軸方向に伸びるチューブ状内包物',
    'float tubes(vec3 p, float freq){',
    '  return pow(ridged(vec3(p.x * freq, p.z * freq, p.y * 0.65)), 4.0); }',
    '// 小さな結晶・ピンポイント：連続なノイズの高い所だけを、まばらで柔らかい',
    '// 点の集まりにする。格子セルごとの点は境界で途切れて砂粒に見えるため使わない',
    'float specks(vec3 p, float scale, float lo, float hi){',
    '  float s = smoothstep(lo, hi, vnoise(p * scale));',
    '  return s * s; }',
    '// リリーパッド：円盤状の割れに同心円の縞と縁の明るさ',
    'float lilypad(vec3 p, vec3 c, vec3 n, float r){',
    '  vec3 q = p - c;',
    '  float ax = dot(q, n);',
    '  float rr = length(q - n * ax);',
    '  float body = smoothstep(r, r * 0.45, rr) * (0.78 + 0.22 * sin(rr * 20.0));',
    '  float rim = exp(-abs(rr - r) * 16.0);',
    '  return exp(-abs(ax) * 15.0) * (body * 0.70 + rim * 0.60); }',
    '// 雲状・ベール状の内包物',
    'float cloud(vec3 p, float scale, float seed, float lo, float hi){',
    '  return smoothstep(lo, hi, fbm(p * scale + seed)); }',
    'float veil(vec3 p, float seed){',
    '  return smoothstep(0.52, 0.84, fbm(p * vec3(1.25, 2.7, 1.25) + seed)); }',
    '',
    '// 石種ごとの内包物と色ムラ。戻り値は (吸収係数, 散乱係数, 色素濃度)。',
    '// 本体は石種ごとにコンパイル時に差し替える（全石種分を1つのシェーダーに',
    '// 入れると、ソフトウェア描画や低性能GPUで全分岐を評価して極端に遅くなるため）',
    '// 個体差は場そのものを回してずらすことで出す。石種ごとの配合はそのままに、',
    '// 内包物の配置と向き、色ムラのパターンが個体ごとに変わる。行列1回分だけなので',
    '// 計算コストはほぼ増えない',
    '#ifdef SW_OPAQUE_ONLY',
    'vec3 inclField(vec3 pStone){ return vec3(0.0, 0.0, 1.0); }',
    '#else',
    'vec3 inclField(vec3 pStone){',
    '  vec3 p = uSeedRot * pStone + uSeedOffset;',
    '__INCL_BODY__',
    '}',
    '#endif',
    '',
    '// ---------- 割れ面（フェザー）の鏡面反射 ----------',
    '// 割れは薄い空気の層なので、石の中から当たると角度によって全反射し、',
    '// 鏡のように白く光る。曇りとして積分するだけではこの閃きが出ないため、',
    '// 内部区間が割れ面（個体の場の座標で定義した平面）を横切るかを解析的に調べ、',
    '// 横切った点で反射した光線をもう1本だけ出口まで追って環境光を拾う。',
    '// 評価は緑の経路で1画素に最大1回だけに限る',
    'float gCrackAmt = 0.0;',
    'float gCrackScore = 0.0;',
    'float gCrackT = 0.0;',
    'vec3 gCrackNSeed = vec3(0.0, 1.0, 0.0);',
    'vec3 gCrackHitSeed = vec3(0.0);',
    'void testCrack(vec3 a, vec3 b, vec3 nSeed, float off, vec3 center, float radius, float strength){',
    '  float da = dot(nSeed, a) - off;',
    '  float db = dot(nSeed, b) - off;',
    '  if(da * db >= 0.0) return;',
    '  float t = da / (da - db);',
    '  vec3 hit = mix(a, b, t);',
    '  float r = length(hit - center);',
    '  if(r > radius * 1.30) return;',
    '  float edge = radius * (0.72 + 0.55 * vnoise(hit * 2.3 + off * 7.0));',
    '  float mask = smoothstep(edge, edge * 0.40, r);',
    '  if(mask < 0.02) return;',
    '  mask *= 0.55 + 0.45 * vnoise(hit * 3.2 + off * 13.0);',
    '  float amt = mask * strength;',
    '  float score = amt * (1.15 - t);',
    '  if(score > gCrackScore){',
    '    gCrackScore = score; gCrackAmt = amt; gCrackT = t;',
    '    gCrackNSeed = nSeed; gCrackHitSeed = hit;',
    '  }',
    '}',
    '// 石種ごとの割れ面。レシピごとにコンパイル時に差し替える',
    '#ifdef SW_OPAQUE_ONLY',
    'void crackPlanes(vec3 aSeed, vec3 bSeed){}',
    '#else',
    'void crackPlanes(vec3 aSeed, vec3 bSeed){',
    '__CRACK_BODY__',
    '}',
    '#endif',
    '// 屈折率の高い側から空気層へ当たる場合のフレネル反射率（全反射を含む厳密式）。',
    '// 通常のSchlick近似では臨界角を超えても反射率が上がらず、鏡面にならない',
    'float fresnelDense(float cosI, float n){',
    '  float sin2T = n * n * (1.0 - cosI * cosI);',
    '  if(sin2T >= 1.0) return 1.0;',
    '  float cosT = sqrt(1.0 - sin2T);',
    '  float rs = (n * cosI - cosT) / (n * cosI + cosT);',
    '  float rp = (n * cosT - cosI) / (n * cosT + cosI);',
    '  return 0.5 * (rs * rs + rp * rp); }',
    '',
    '// 1色分の光線追跡：表面反射＋屈折入射＋内部全反射の繰り返し＋出口屈折。',
    '// 戻り値はRGBで、表面反射は光源の色味そのまま、内部を通った光は波長評価で色が付く',
    '#ifdef SW_POLISHED_ONLY',
    'vec3 traceChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){ return vec3(0.0); }',
    '#else',
    'vec3 traceChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){',
    '  vec3 n = entry.yzw;',
    '  vec3 p = ro + rd * entry.x;',
    '  float F = fresnel(max(-dot(rd, n), 0.0), 1.0, ior);',
    '  // 表面反射は波長帯に分かれないので、3経路のうち中央の1本でのみ加える',
    '  vec3 total = chan == 1 ? envRaw(uRot * reflect(rd, n)) * uTint * F : vec3(0.0);',
    '  vec3 d = refract(rd, n, 1.0 / ior);',
    '  float weight = 1.0 - F;',
    '  vec3 pos = p;',
    '  float path = 0.0;',
    '  float pathAlong = 0.0;  // 経路長の光軸方向成分（多色性用、色素濃度で重み付け）',
    '  float pathAcross = 0.0; // 経路長の直交成分',
    '  float tauExt = 0.0;     // 内包物による吸収・散乱の光学的深さ',
    '  float tauScat = 0.0;    // うち散乱して柔らかく戻る分',
    '  bool crackDone = false; // 割れ面の反射は1画素に最大1回だけ評価する',
    '  for(int b = 0; b < 5; b++){',
    '    vec4 ex = exitHit(pos, d);',
    '    if(ex.x < 0.0) break;',
    '    vec3 n2 = ex.yzw;',
    '    vec3 p2 = pos + d * ex.x;',
    '    path += ex.x;',
    '    float axis = abs(d.y); axis *= axis;',
    '    if(chan == 1){',
    '      // 緑の経路で内部区間を6点サンプルし、色素濃度と内包物を積分する。',
    '      // サンプル数を増やすことで、経路が少しずれたときの積分の',
    '      // ばらつき（粒状感）を抑える。',
    '      // 強さ0では場を評価せず、従来のクリーンな石とまったく同じになる',
    '      if(uInclStrength > 0.001){',
    '        float sub = ex.x * 0.1666667;',
    '        for(int si = 0; si < 6; si++){',
    '          vec3 sp = pos + d * (ex.x * (float(si) + 0.5) * 0.1666667);',
    '          vec3 f = inclField(sp);',
    '          float conc = (1.0 + (f.z - 1.0) * uInclStrength) * uSeedDensity;',
    '          pathAlong += sub * axis * conc;',
    '          pathAcross += sub * (1.0 - axis) * conc;',
    '          tauExt += f.x * sub * uInclStrength * uSeedIncl;',
    '          tauScat += f.y * sub * uInclStrength * uSeedIncl;',
    '        }',
    '      } else {',
    '        // クリーンな石でも個体ごとの色の濃さだけは残る',
    '        pathAlong += ex.x * axis * uSeedDensity;',
    '        pathAcross += ex.x * (1.0 - axis) * uSeedDensity;',
    '      }',
    '      // 赤・青の経路が同じ積分結果を共有できるよう記録する',
    '      for(int r = 0; r < 5; r++){',
    '        if(r >= b){',
    '          gTauExt[r] = tauExt; gTauScat[r] = tauScat;',
    '          gPathAlong[r] = pathAlong; gPathAcross[r] = pathAcross;',
    '        }',
    '      }',
    '      // 割れ面の鏡面反射：内部区間がフェザーを横切ったら、そこで反射した',
    '      // 光線を出口まで追い、出口方向の環境光を石の色味で拾う。臨界角を',
    '      // 超えると全反射して鏡のように白く閃き、浅い角度ではほぼ消える。',
    '      // 表面反射と同じく波長帯に分かれないので緑の経路でのみ加える',
    '      if(!crackDone && uInclStrength > 0.001){',
    '        gCrackAmt = 0.0; gCrackScore = 0.0;',
    '        crackPlanes(uSeedRot * pos + uSeedOffset, uSeedRot * p2 + uSeedOffset);',
    '        float crackAmt = gCrackAmt * clamp(uInclStrength, 0.0, 1.25)',
    '                       * clamp(uSeedIncl, 0.6, 1.3);',
    '        if(crackAmt > 0.035){',
    '          crackDone = true;',
    '          vec3 nCrack = normalize(vec3(dot(uSeedRot[0], gCrackNSeed),',
    '                                       dot(uSeedRot[1], gCrackNSeed),',
    '                                       dot(uSeedRot[2], gCrackNSeed)));',
    '          // 割れ面の凹凸で法線をわずかに散らし、一様な鏡面にしない。',
    '          // 摂動は連続なノイズで与える（ハッシュだと画素ごとに法線が',
    '          // 跳んで、反射が砂粒のようにちらつく）',
    '          nCrack = normalize(nCrack + 0.09 * (vec3(',
    '            vnoise(gCrackHitSeed * 2.6), vnoise(gCrackHitSeed * 2.6 + 19.7),',
    '            vnoise(gCrackHitSeed * 2.6 + 41.3)) - 0.5));',
    '          if(dot(d, nCrack) > 0.0) nCrack = -nCrack;',
    '          float fCrack = fresnelDense(max(-dot(d, nCrack), 0.0), ior);',
    '          vec3 dRefl = reflect(d, nCrack);',
    '          vec3 crackPos = mix(pos, p2, gCrackT);',
    '          vec4 exR = exitHit(crackPos + dRefl * 0.003, dRefl);',
    '          if(exR.x > 0.0){',
    '            vec3 outRefl = refract(dRefl, -exR.yzw, ior);',
    '            if(dot(outRefl, outRefl) > 0.5){',
    '              float fExit = fresnel(max(dot(dRefl, exR.yzw), 0.0), ior, 1.0);',
    '              vec3 eRefl = envCheap(uRot * outRefl) * uTint * 1.15;',
    '              float attCrack = exp(-(tauExt / (1.0 + tauExt * 0.32)) * (0.45 + 0.55 * gCrackT));',
    '              total += weight * crackAmt * fCrack * (1.0 - fExit)',
    '                     * attCrack * eRefl * uStoneTint;',
    '            }',
    '          }',
    '        }',
    '      }',
    '    } else {',
    '      tauExt = gTauExt[b]; tauScat = gTauScat[b];',
    '      pathAlong = gPathAlong[b]; pathAcross = gPathAcross[b];',
    '    }',
    '    vec3 outDir = refract(d, -n2, ior);',
    '    float F2;',
    '    if(dot(outDir, outDir) < 0.5){',
    '      F2 = 1.0; // 全反射：光は石の中に留まる',
    '    } else {',
    '      F2 = fresnel(max(dot(d, n2), 0.0), ior, 1.0);',
    '      float e = dot(envRaw(uRot * outDir), vec3(0.3333)); // 出口方向の光の強さ',
    '      // 内包物による減衰と、散乱して柔らかく戻る光。散乱光は短い経路分の',
    '      // 吸収だけ受けるので石の色を帯びたミルキーな光になり、表面反射には',
    '      // 掛からないため閃光とファイアは潰れない',
    '      // 光学的深さには上限を付け、濃い個体や内包物×2でも曇りが',
    '      // 飽和して画素ごとの明暗差（砂っぽさ）にならないようにする',
    '      float att = exp(-tauExt / (1.0 + tauExt * 0.32));',
    '      float scatAmt = 1.0 - exp(-tauScat / (1.0 + tauScat * 0.50));',
    '      vec3 spec = spectralColor(pathAlong, pathAcross, chan);',
    '      vec3 specShort = spectralColor(pathAlong * 0.30, pathAcross * 0.30, chan);',
    '      total += weight * (1.0 - F2) * (e * spec * att',
    '             + uScatterGain * scatAmt * (0.20 + 0.45 * min(e, 1.6)) * specShort * uScatterTint);',
    '      // 蛍光を持つ石だけ、内部を通った光の一部が発光して戻る（これも1経路のみ）',
    '      if(chan == 1 && dot(uFluor, uFluor) > 0.0)',
    '        total += weight * (1.0 - F2) * uFluor * (1.0 - exp(-path * 0.7)) * (0.4 + 0.6 * min(e, 1.0));',
    '    }',
    '    weight *= F2;',
    '    if(weight < 0.01) break;',
    '    d = reflect(d, n2);',
    '    pos = p2;',
    '  }',
    '  return total;',
    '}',
    '#endif',
    '',
    'vec3 background(vec2 uv, vec3 rd){',
    '  vec3 c = mix(uBgBottom, uBgTop, smoothstep(-1.0, 1.0, uv.y));',
    '  // 石の背後の柔らかい光の輪と、下の台座の反射光',
    '  float halo = exp(-dot(uv - vec2(0.0, uYOffset), uv - vec2(0.0, uYOffset)) * 2.6);',
    '  vec3 haloCol = uHalo;',
    '  c += haloCol * halo;',
    '  vec2 fp = (uv - vec2(0.0, uYOffset - 0.78)) * vec2(1.0, 3.2);',
    '  c += haloCol * 0.55 * exp(-dot(fp, fp) * 3.0);',
    '  float vig = 1.0 - 0.42 * dot(uv * vec2(0.72, 1.0), uv * vec2(0.72, 1.0));',
    '  return c * max(vig, 0.25);',
    '}',
    '',
    '// ---------- 台座と影・集光 ----------',
    '// 爪とバスケットは石の座標で定義して石と一緒に傾き、カットの輪郭に合わせて',
    '// 爪の位置が変わる。支柱とベースと床は世界座標に置く。形状はカプセルと',
    '// 楕円体の解析的交差だけで作り、球面追跡のような重い処理は使わない',
    'const float GROUND_Y = -1.62;',
    'float raySphere(vec3 ro, vec3 rd, vec3 c, float r, out vec3 n){',
    '  vec3 oc = ro - c;',
    '  float b = dot(oc, rd);',
    '  float h = b * b - dot(oc, oc) + r * r;',
    '  if(h < 0.0) return -1.0;',
    '  float t = -b - sqrt(h);',
    '  if(t < 0.0) return -1.0;',
    '  n = (oc + rd * t) / r;',
    '  return t; }',
    'float rayCapsule(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, out vec3 n){',
    '  vec3 ba = b - a;',
    '  vec3 oa = ro - a;',
    '  float baba = dot(ba, ba);',
    '  float bard = dot(ba, rd);',
    '  float baoa = dot(ba, oa);',
    '  float a2 = baba - bard * bard;',
    '  float best = -1.0;',
    '  if(a2 > 1e-6){',
    '    float b2 = baba * dot(rd, oa) - baoa * bard;',
    '    float c2 = baba * dot(oa, oa) - baoa * baoa - r * r * baba;',
    '    float h = b2 * b2 - a2 * c2;',
    '    if(h >= 0.0){',
    '      float t = (-b2 - sqrt(h)) / a2;',
    '      float y = baoa + t * bard;',
    '      if(t > 0.0 && y > 0.0 && y < baba){',
    '        n = (oa + rd * t - ba * (y / baba)) / r;',
    '        best = t;',
    '      }',
    '    }',
    '  }',
    '  vec3 nCap;',
    '  float tCap = raySphere(ro, rd, a, r, nCap);',
    '  if(tCap > 0.0 && (best < 0.0 || tCap < best)){ best = tCap; n = nCap; }',
    '  tCap = raySphere(ro, rd, b, r, nCap);',
    '  if(tCap > 0.0 && (best < 0.0 || tCap < best)){ best = tCap; n = nCap; }',
    '  return best; }',
    'float rayEllipsoid(vec3 ro, vec3 rd, vec3 c, vec3 radii, out vec3 n){',
    '  vec3 oc = (ro - c) / radii;',
    '  vec3 rds = rd / radii;',
    '  float A = dot(rds, rds);',
    '  float B = dot(oc, rds);',
    '  float h = B * B - A * (dot(oc, oc) - 1.0);',
    '  if(h < 0.0) return -1.0;',
    '  float t = (-B - sqrt(h)) / A;',
    '  if(t < 0.0) return -1.0;',
    '  vec3 p = ro + rd * t;',
    '  n = normalize((p - c) / (radii * radii));',
    '  return t; }',
    'float gMetalT = 1e9;',
    'vec3 gMetalN = vec3(0.0, 1.0, 0.0);',
    'float gMetalKind = 1.0; // 1=金具, 2=暗いベース, 3=ベースの縁',
    'void considerMetal(float t, vec3 nW, float kind){',
    '  if(t > 0.0 && t < gMetalT){ gMetalT = t; gMetalN = nW; gMetalKind = kind; } }',
    'vec3 shadeMetal(vec3 rdW, vec3 nW, float kind){',
    '  vec3 refl = envCheap(reflect(rdW, nW)) * uTint;',
    '  float fres = pow(1.0 - max(dot(-rdW, nW), 0.0), 3.0);',
    '  float key = max(dot(nW, normalize(vec3(-0.42, 0.78, 0.46))), 0.0);',
    '  if(kind > 1.5 && kind < 2.5){',
    '    return refl * vec3(0.10, 0.11, 0.14)',
    '         + vec3(0.034, 0.038, 0.050) * (0.35 + 0.65 * max(nW.y, 0.0)) * uIntScale',
    '         + fres * vec3(0.05, 0.06, 0.08);',
    '  }',
    '  vec3 gold = vec3(1.00, 0.72, 0.38) * (kind > 2.5 ? 0.70 : 1.0);',
    '  return refl * gold * 1.05',
    '       + gold * (0.10 + 0.32 * key) * uTint * uIntScale',
    '       + fres * gold * 0.16 * uTint;',
    '}',
    '// 集光模様：リッジノイズの細い筋を2層重ね、石を通った色の光の網にする。',
    '// 石の向きと個体で模様がずれ、止まっている間は時間でも進まない',
    'float causticPattern(vec2 q, float t){',
    '  float a = pow(ridged(vec3(q * 1.55, t)), 5.0);',
    '  float b = pow(ridged(vec3(q * 3.10 + 7.3, t * 1.3 + 2.0)), 7.0);',
    '  return a * 0.80 + b * 0.70; }',
    'vec3 shadeGround(vec3 roW, vec3 rdW, float tGround, vec2 uvA){',
    '  vec3 p = roW + rdW * tGround;',
    '  vec3 ground = mix(uBgBottom * 2.8, uBgTop * 0.72,',
    '                    exp(-length(p.xz - vec2(0.0, -0.30)) * 0.55));',
    '  vec2 pool = p.xz - vec2(0.0, -0.25);',
    '  ground += uTint * 0.078 * uIntScale * exp(-dot(pool, pool) * 0.40);',
    '  vec2 smear = (p.xz - vec2(0.0, 0.05)) * vec2(1.0, 1.7);',
    '  ground += uHalo * 0.32 * exp(-dot(smear, smear) * 1.35);',
    '  // 石の影：光源と反対側へ寄った柔らかい楕円。非円形カットでは向きで形が変わる',
    '  vec2 radii = uShadowRadii * 1.12;',
    '  radii.x *= 1.0 + uShadowMod * 0.10 * cos(uPose.x * 2.0);',
    '  radii.y *= 1.0 - uShadowMod * 0.08 * cos(uPose.x * 2.0);',
    '  vec2 shadowC = vec2(0.80 + 0.10 * sin(uPose.x) + uEnvSway.x * 1.6,',
    '                      0.02 + 0.05 * cos(uPose.y * 2.0));',
    '  float dShadow = length((p.xz - shadowC) / radii);',
    '  float shadow = 1.0 - 0.62 * uShadow * smoothstep(1.18, 0.52, dShadow);',
    '  // 真珠の球体（uShape=2）は台座が無いので、ベースの影も落とさない',
    '  if(uShape < 1.5){',
    '    vec2 dBase = (p.xz - vec2(0.0, -0.36)) / vec2(1.02, 0.72);',
    '    shadow *= 1.0 - 0.38 * smoothstep(1.12, 0.58, length(dBase));',
    '  }',
    '  ground *= shadow;',
    '  // 集光：影の中に石の色の光の網が落ちる。影で暗くした後に加える',
    '  vec2 causticC = vec2(0.64 - 0.09 * sin(uPose.x), 0.22);',
    '  float dCaustic = length((p.xz - causticC) / vec2(1.00, 0.62));',
    '  float mask = smoothstep(1.25, 0.30, dCaustic);',
    '  if(mask > 0.01 && uCausticStrength > 0.01){',
    '    vec2 q = p.xz * 3.0 + vec2(uPose.x * 1.25, uPose.y * 0.85)',
    '           + uSeedOffset.xz * 1.6;',
    '    float pat = causticPattern(q, uTime * 0.045 + uPose.x * 0.85);',
    '    ground += (uCausticTint * pat + vec3(1.0) * pat * pat * 0.30)',
    '            * mask * uCausticStrength * 0.72;',
    '  }',
    '  float fog = 1.0 - exp(-max(tGround - 4.6, 0.0) * 0.34);',
    '  return mix(ground, background(uvA, rdW), fog);',
    '}',
    '',
    '// ---------- カボション・球体（真珠）と不透明・半透明材質 ----------',
    '// カボションは楕円体（中心CAB_C・半径CAB_R）の上部を平面CAB_BASEで',
    '// 切ったドーム、真珠は中心が原点の球体（半径SPHERE_R）。',
    '// オパールの遊色とキャッツアイの帯は、表面に色を貼るのではなく、',
    '// 視線と光源方向（照明プリセットのカード位置・揺れ・傾きを含む）から',
    '// 毎画素計算するので、石の揺れや照明の切替で色と帯が実際に移る',
    '#ifdef SW_FACETED_ENTRY',
    'const vec3 CAB_C = vec3(0.0, -0.10, 0.0);',
    'const vec3 CAB_R = vec3(0.80, 0.68, 1.02);',
    'const float CAB_BASE = -0.34;',
    'const float SPHERE_R = 0.88;',
    'vec4 cabEntry(vec3 ro, vec3 rd, out float chord){ chord = 0.0; return vec4(-1.0); }',
    'float cabExit(vec3 ro, vec3 rd, out vec3 n){ n = vec3(0.0, 1.0, 0.0); return -1.0; }',
    'vec4 sphereEntry(vec3 ro, vec3 rd, out float chord){ chord = 0.0; return vec4(-1.0); }',
    '#else',
    'const vec3 CAB_C = vec3(0.0, -0.10, 0.0);',
    'const vec3 CAB_R = vec3(0.80, 0.68, 1.02);',
    'const float CAB_BASE = -0.34;',
    '// ドームへの入射。戻り値 x=距離, yzw=法線。chord は楕円体の弦の長さ（厚み）',
    'vec4 cabEntry(vec3 ro, vec3 rd, out float chord){',
    '  chord = 0.0;',
    '  vec3 oc = (ro - CAB_C) / CAB_R;',
    '  vec3 rds = rd / CAB_R;',
    '  float A = dot(rds, rds);',
    '  float B = dot(oc, rds);',
    '  float h = B * B - A * (dot(oc, oc) - 1.0);',
    '  if(h < 0.0) return vec4(-1.0);',
    '  float sq = sqrt(h);',
    '  float t0 = (-B - sq) / A;',
    '  float t1 = (-B + sq) / A;',
    '  if(t1 < 0.0) return vec4(-1.0);',
    '  chord = t1 - max(t0, 0.0);',
    '  float bestT = 1e9;',
    '  vec3 bestN = vec3(0.0, 1.0, 0.0);',
    '  if(t0 > 0.0){',
    '    vec3 p0 = ro + rd * t0;',
    '    if(p0.y >= CAB_BASE){',
    '      bestT = t0;',
    '      bestN = normalize((p0 - CAB_C) / (CAB_R * CAB_R));',
    '    }',
    '  }',
    '  // 底面（平面の円盤）を下から見る場合',
    '  if(rd.y > 1e-6){',
    '    float tb = (CAB_BASE - ro.y) / rd.y;',
    '    if(tb > 0.0 && tb < bestT && tb >= t0 && tb <= t1){',
    '      vec3 pb = ro + rd * tb;',
    '      float sy = (CAB_BASE - CAB_C.y) / CAB_R.y;',
    '      float sc = sqrt(max(0.0, 1.0 - sy * sy));',
    '      vec2 q = vec2(pb.x / (CAB_R.x * sc), pb.z / (CAB_R.z * sc));',
    '      if(dot(q, q) <= 1.0){ bestT = tb; bestN = vec3(0.0, -1.0, 0.0); }',
    '    }',
    '  }',
    '  if(bestT > 1e8) return vec4(-1.0);',
    '  return vec4(bestT, bestN);',
    '}',
    '// 石の内部からドーム／底面を出る点（透明カボションの屈折用）',
    'float cabExit(vec3 ro, vec3 rd, out vec3 n){',
    '  vec3 oc = (ro - CAB_C) / CAB_R;',
    '  vec3 rds = rd / CAB_R;',
    '  float A = dot(rds, rds);',
    '  float B = dot(oc, rds);',
    '  float h = B * B - A * (dot(oc, oc) - 1.0);',
    '  if(h < 0.0){ n = vec3(0.0, 1.0, 0.0); return -1.0; }',
    '  float t = (-B + sqrt(h)) / A;',
    '  vec3 p = ro + rd * t;',
    '  if(p.y < CAB_BASE && rd.y < -1e-6){',
    '    float tb = (CAB_BASE - ro.y) / rd.y;',
    '    if(tb > 0.0){ n = vec3(0.0, -1.0, 0.0); return tb; }',
    '  }',
    '  n = normalize((p - CAB_C) / (CAB_R * CAB_R));',
    '  return t;',
    '}',
    '// 真珠の球体への入射。戻り値 x=距離, yzw=法線。chord は球の弦の長さ',
    'const float SPHERE_R = 0.88;',
    'vec4 sphereEntry(vec3 ro, vec3 rd, out float chord){',
    '  chord = 0.0;',
    '  float b = dot(ro, rd);',
    '  float h = b * b - dot(ro, ro) + SPHERE_R * SPHERE_R;',
    '  if(h < 0.0) return vec4(-1.0);',
    '  float sq = sqrt(h);',
    '  float t = -b - sq;',
    '  if(t < 0.0) return vec4(-1.0);',
    '  chord = 2.0 * sq;',
    '  vec3 p = ro + rd * t;',
    '  return vec4(t, p / SPHERE_R);',
    '}',
    '#endif',
    '// 照明環境の座標で定義した光源方向を世界座標へ戻す（envRaw の逆変換）。',
    '// 照明プリセットの傾きと光源の揺れが、遊色と帯の位置にも効く',
    'vec3 envToWorld(vec3 d){',
    '  d = rotX(d, -(uEnvRotX + uEnvSway.y));',
    '  d = rotY(d, -uEnvSway.x);',
    '  return normalize(d);',
    '}',
    'vec3 hash33(vec3 p){',
    '  p = fract(p * vec3(0.1031, 0.1030, 0.0973));',
    '  p += dot(p, p.yxz + 33.33);',
    '  return fract((p.xxy + p.yxx) * p.zyx); }',
    '// 波長(nm)からRGBへの近似。遊色の干渉色を単色光らしく飽和させる',
    'vec3 wavelengthRGB(float w){',
    '  float d1 = (w - 612.0) / 58.0;',
    '  float d2 = (w - 690.0) / 34.0;',
    '  float d3 = (w - 442.0) / 26.0;',
    '  float d4 = (w - 535.0) / 52.0;',
    '  float d5 = (w - 585.0) / 30.0;',
    '  float d6 = (w - 462.0) / 42.0;',
    '  float d7 = (w - 415.0) / 24.0;',
    '  vec3 c = vec3(exp(-d1 * d1) + 0.55 * exp(-d2 * d2) + 0.35 * exp(-d3 * d3),',
    '                exp(-d4 * d4) + 0.35 * exp(-d5 * d5),',
    '                exp(-d6 * d6) + 0.45 * exp(-d7 * d7));',
    '  return c / max(max(c.r, c.g), max(c.b, 0.001));',
    '}',
    '// 遊色パッチの領域分割（ジッタ付きボロノイ）。セルごとにシリカ球の',
    '// 格子面の向きと周期が違う個体として扱う。edge はセル境界までの距離で、',
    '// パッチの縁を柔らかく落とすのに使う',
    'void opalPatch(vec3 q, out vec3 ch, out vec3 ch2, out float edge){',
    '  vec3 ip = floor(q);',
    '  vec3 fp = fract(q);',
    '  float f1 = 8.0;',
    '  float f2 = 8.0;',
    '  vec3 id = vec3(0.0);',
    '  for(int i = -1; i <= 1; i++)',
    '  for(int j = -1; j <= 1; j++)',
    '  for(int k = -1; k <= 1; k++){',
    '    vec3 g = vec3(float(i), float(j), float(k));',
    '    vec3 r = g + hash33(ip + g) - fp;',
    '    float d = dot(r, r);',
    '    if(d < f1){ f2 = f1; f1 = d; id = ip + g; }',
    '    else if(d < f2){ f2 = d; }',
    '  }',
    '  ch = hash33(id + 17.31);',
    '  ch2 = hash33(id + 43.73);',
    '  edge = sqrt(f2) - sqrt(f1);',
    '}',
    '// 1つの光源に対する遊色。格子面の法線 m と、光源と視線の二等分方向 H が',
    '// 合う粒だけが光り、角度が開くほど干渉波長が短い側へ移る',
    '// （ブラッグ反射の青方偏移）。',
    '// 実物の遊色は大きな滑らかな色面ではなく、小さな色の粒やモザイク状の',
    '// パッチが偏って集まり、全体として大きな閃光に見える。そこで階層構造',
    '// にする：大きな集まり（クラスタ）が「どこに色が出るか」「どの色の',
    '// 系統か」「どの角度で光るか」を決め、その中で小さな粒（ボロノイセル）',
    '// が個々に強弱と色のずれを持って光る。粒の大きさは場所ごとに変え、',
    '// 細かい粒の領域と少し大きな粒の領域を混ぜて、均一なノイズにしない',
    'vec4 opalPlay(vec3 q, float scale, vec3 Hseed, float hasThr, float strength){',
    '  vec3 ch;',
    '  vec3 ch2;',
    '  float edge;',
    '  // 集まりの場：色の出る領域と出ない領域の偏りを作る',
    '  float cluster = fbm(q * 1.45 + vec3(3.1, 7.7, 1.9));',
    '  float cluster2 = fbm(q * 3.05 + vec3(11.3, 2.9, 6.1));',
    '  float presence = cluster * 0.68 + cluster2 * 0.32;',
    '  // 粒の大きさは領域ごとにばらつかせる（細粒の場所と粗めの場所）',
    '  float sizeField = fbm(q * 2.0 + vec3(8.4, 4.2, 9.6));',
    '  float sc = scale * mix(0.62, 1.50, sizeField);',
    '  // 粒の境界を歪ませ、直線的なモザイク模様にしない。歪みの周波数は',
    '  // 粒より低くして、数粒単位で形がうねる程度に留める',
    '  vec3 qw = q * sc + 0.75 * (vec3(fbm(q * sc * 0.55),',
    '                                  fbm(q * sc * 0.55 + 19.1),',
    '                                  fbm(q * sc * 0.55 + 37.7)) - 0.5);',
    '  opalPatch(qw, ch, ch2, edge);',
    '  // 濃淡は粒より大きな尺度で付け、粒ごとに明るさが少しずつ違う程度に',
    '  // する（粒の内部で細かくざらつかせるとノイズに見えるため）',
    '  float mottle = fbm(q * 3.4 + ch.x * 23.0);',
    '  float mask = smoothstep(0.0, 0.38, edge);',
    '  mask *= 0.45 + 0.55 * smoothstep(0.25, 0.75, mottle);',
    '  // 色が出るかどうかは集まりの場で主に決め、粒ごとの抽選は弱く混ぜる。',
    '  // 集まりの外では色が出ず、乳白色の地が大きく残る',
    '  float has = smoothstep(hasThr - 0.08, hasThr + 0.24,',
    '                         presence + (ch.z - 0.5) * 0.16);',
    '  // 格子面の向きは集まりで揃え気味にし、粒ごとのずれを混ぜる。',
    '  // 集まり全体が角度で現れて消えつつ、粒ごとに点滅の差が出る',
    '  vec3 mc = normalize(vec3(',
    '      (fbm(q * 1.30 + vec3(5.9, 1.2, 8.8)) - 0.5) * 1.7,',
    '      0.72 + 0.50 * fbm(q * 1.30 + vec3(2.2, 9.4, 4.6)),',
    '      (fbm(q * 1.30 + vec3(9.1, 6.3, 0.7)) - 0.5) * 1.7));',
    '  vec3 mg = normalize(vec3((ch.x - 0.5) * 1.55,',
    '                           0.62 + 0.55 * ch2.x,',
    '                           (ch.y - 0.5) * 1.55));',
    '  vec3 m = normalize(mix(mc, mg, 0.42));',
    '  float align = clamp(dot(Hseed, m), 0.0, 1.0);',
    '  // 色の系統も集まりで決め、粒はその周辺でずれる。青緑を基調にし、',
    '  // 赤は一部の集まりだけに寄せる（虹色の粒が均一に散らばると',
    '  // 樹脂細工らしく見えるため）',
    '  float clusterLambda = mix(455.0, 710.0,',
    '      pow(fbm(q * 1.50 + vec3(7.7, 3.3, 5.5)), 1.35));',
    '  float grainLambda = mix(450.0, 725.0, pow(ch2.y, 1.7));',
    '  float lambdaMax = mix(clusterLambda, grainLambda, 0.30);',
    '  float lambda = lambdaMax * pow(max(align, 0.001), 0.65)',
    '               * mix(0.96, 1.04, mottle);',
    '  // 角度選択性：粒ごとに光る角度の幅が違い、狭いものは揺れで',
    '  // ふっと現れて消え、広いものはゆっくり色を変えながら残る',
    '  float width = mix(3.5, 7.0, fract(ch.x * 7.31 + ch.y * 3.17));',
    '  float inten = pow(align, width) * mask * has',
    '              * (0.55 + 0.85 * ch2.z) * 1.75;',
    '  vec3 pc = wavelengthRGB(lambda);',
    '  pc = mix(vec3(dot(pc, vec3(0.3333))), pc, 0.84);',
    '  return vec4(pc, inten * strength);',
    '}',
    '// 透明カボションの1色分の屈折。ドームを通る経路長で波長評価し、',
    '// 内包物場も経路に沿って積分する（ファセット石と同じ石種パラメータを使う）',
    '#if defined(SW_TRACE_ONLY) || defined(SW_OPAQUE_ONLY)',
    'vec3 cabChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){ return vec3(0.0); }',
    '#else',
    'vec3 cabChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){',
    '  vec3 n = normalize(entry.yzw);',
    '  vec3 p = ro + rd * entry.x;',
    '  vec3 d = refract(rd, n, 1.0 / ior);',
    '  vec3 n2;',
    '  float t;',
    '  if(uShape > 1.5){', // 球体（カスタムの透明ベース等）：弦を進んで反対側から出る
    '    t = -2.0 * dot(p, d);',
    '    if(t < 0.001) return vec3(0.0);',
    '    n2 = normalize(p + d * t);',
    '  } else {',
    '    t = cabExit(p + d * 0.001, d, n2);',
    '  }',
    '  if(t < 0.0) return vec3(0.0);',
    '  float axis = abs(d.y);',
    '  axis *= axis;',
    '  float pathAlong = t * axis * uSeedDensity;',
    '  float pathAcross = t * (1.0 - axis) * uSeedDensity;',
    '  float tauExt = 0.0;',
    '  float tauScat = 0.0;',
    '  if(uInclStrength > 0.001){',
    '    pathAlong = 0.0;',
    '    pathAcross = 0.0;',
    '    for(int si = 0; si < 4; si++){',
    '      vec3 sp = p + d * (t * (float(si) + 0.5) * 0.25);',
    '      vec3 f = inclField(sp);',
    '      float conc = (1.0 + (f.z - 1.0) * uInclStrength) * uSeedDensity;',
    '      pathAlong += t * 0.25 * axis * conc;',
    '      pathAcross += t * 0.25 * (1.0 - axis) * conc;',
    '      tauExt += f.x * t * 0.25 * uInclStrength * uSeedIncl;',
    '      tauScat += f.y * t * 0.25 * uInclStrength * uSeedIncl;',
    '    }',
    '  }',
    '  vec3 outDir = refract(d, -n2, ior);',
    '  float wgt = 1.0;',
    '  if(dot(outDir, outDir) < 0.5){ outDir = reflect(d, n2); wgt = 0.55; }',
    '  float e = dot(envRaw(uRot * outDir), vec3(0.3333));',
    '  float att = exp(-tauExt / (1.0 + tauExt * 0.32));',
    '  float scatAmt = 1.0 - exp(-tauScat / (1.0 + tauScat * 0.50));',
    '  vec3 spec = spectralColor(pathAlong, pathAcross, chan);',
    '  vec3 specShort = spectralColor(pathAlong * 0.30, pathAcross * 0.30, chan);',
    '  return wgt * (e * spec * att',
    '       + uScatterGain * scatAmt * (0.20 + 0.45 * min(e, 1.6)) * specShort * uScatterTint);',
    '}',
    '#endif',
    '// 模様のある不透明石の共通部品：歪ませたリッジノイズによる脈・マトリックスと、',
    '// 干渉色のパステルパレット。個体シードで場が回るため模様の出方は個体ごとに違う',
    'float veinLine(vec3 q, float scale, float warp){',
    '  vec3 w = q + warp * (vec3(fbm(q * 1.7), fbm(q * 1.7 + 13.1),',
    '                            fbm(q * 1.7 + 27.7)) - 0.5);',
    '  return pow(ridged(w * scale), 9.0); }',
    'vec3 pastel(float t){',
    '  return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.00, 0.33, 0.67))); }',
    '#ifdef SW_TRACE_ONLY',
    'vec3 shadePolished(vec3 ro, vec3 rd, vec3 rdW, vec4 entry, float chord, mat3 invRot){ return vec3(0.0); }',
    '#else',
    'vec3 shadePolished(vec3 ro, vec3 rd, vec3 rdW, vec4 entry, float chord, mat3 invRot){',
    '  vec3 p = ro + rd * entry.x;',
    '  vec3 n = normalize(entry.yzw);',
    '  vec3 nW = normalize(uRot * n);',
    '  vec3 V = -rdW;',
    '  float ndv = max(dot(nW, V), 0.0);',
    '  float F = fresnel(ndv, 1.0, uIor);',
    '  vec3 refl = envRaw(reflect(rdW, nW)) * uTint;',
    '  float fireF = clamp(uDispersion / 2.6, 0.0, 1.6);',
    '  float inclF = clamp(uInclStrength, 0.0, 2.0);',
    '  if((uCustom > 0.5 ? uCustomBaseMaterial : uMaterial) < 0.5){',
    '    // 透明石のカボション／球体：分散つき屈折＋表面反射',
    '    float spread = uDispersionBase * uDispersion;',
    '    vec3 col = cabChannel(ro, rd, entry, uIor, 1)',
    '             + cabChannel(ro, rd, entry, uIor - 0.227 * spread, 0)',
    '             + cabChannel(ro, rd, entry, uIor + 0.409 * spread, 2);',
    '    return col * (1.0 - F) + refl * F;',
    '  }',
    '  // 不透明・半透明材質の共通照明：環境カードの照り返しと主光源3つの',
    '  // 回り込み拡散。照明プリセットの色味・強さ・傾きがそのまま効く',
    '  vec3 L1 = envToWorld(normalize(vec3(-0.4470, 0.7748, 0.4470)));',
    '  vec3 L2 = envToWorld(normalize(vec3(0.8220, 0.3583, 0.4426)));',
    '  vec3 L3 = envToWorld(normalize(vec3(0.1200, 0.9398, 0.3199)));',
    '  float diff = 0.55 * pow(clamp(dot(nW, L1) * 0.5 + 0.5, 0.0, 1.0), 1.6)',
    '             + 0.30 * pow(clamp(dot(nW, L2) * 0.5 + 0.5, 0.0, 1.0), 1.6)',
    '             + 0.35 * pow(clamp(dot(nW, L3) * 0.5 + 0.5, 0.0, 1.0), 2.0);',
    '  float lumIrr = dot(envCheap(nW), vec3(0.3333));',
    '  vec3 tintMix = mix(vec3(1.0), uTint, 0.55);',
    '  float bodyLight = (0.20 + 0.32 * diff + 0.13 * lumIrr) * uIntScale;',
    '  bool isBase = uShape > 0.5 && uShape < 1.5 && n.y < -0.85; // 底面はカボションだけ（球体・ファセットには無い）',
    '  vec3 q = uSeedRot * p + uSeedOffset;',
    '  // 方向性効果の共通入力：視線と主光源の二等分方向（石座標と個体の場の座標）。',
    '  // シラー・閃光・星・光の帯はすべてこの方向で位置と強さが決まるので、',
    '  // 石の揺れでも照明の移動でも効果が実際に移る',
    '  vec3 Vst = invRot * V;',
    '  vec3 Hst = normalize(invRot * L1 + Vst);',
    '  vec3 Hseed = uSeedRot * Hst;',
    '  float effect = clamp(fireF, 0.0, 1.6);',
    '  float patMix = 0.15 + 0.85 * clamp(inclF, 0.0, 1.4) / 1.4;',
    '  float depthF = clamp(chord / 1.35, 0.0, 1.0);',
    '  float glossScale = 1.0;',
    '  float reflScale = 1.15;',
    '  vec3 col = vec3(0.0);',
    '  float mat = uCustom > 0.5 ? uCustomBaseMaterial : uMaterial;',
    // カスタムではベース石の分岐だけをコンパイルする（SHADE_<材質コード>）。
    // 既存石では全分岐を入れる。else-if 連鎖のままにしてあるのは
    // プリプロセッサで不要な分岐を落とせるようにするため
    '  if(false){}',
    '#if defined(SHADE_1)',
    '  else if(mat < 1.5){',
    '    // オパール：青灰色寄りの乳白色の地（ポッチの灰青い領域を含む）に',
    '    // 遊色パッチ。パッチは表面の少し下にあるものとして視線方向へ',
    '    // ずらして評価し、傾けたときに表面に対して奥行きを持ってずれる',
    '    vec3 qp = uSeedRot * (p + rd * 0.16) + uSeedOffset;',
    '    float bodyNoise = fbm(q * 1.35 + 4.7);',
    '    float potch = smoothstep(0.55, 0.85, fbm(q * 0.9 + 11.3));',
    '    // 地色は白一色にせず、青灰色の曇りの層を重ねる',
    '    vec3 body = mix(vec3(0.55, 0.60, 0.62), vec3(0.38, 0.45, 0.51), bodyNoise);',
    '    body *= 0.86 + 0.28 * fbm(q * 2.7 + 9.1);',
    '    body = mix(body, vec3(0.28, 0.34, 0.40), potch * 0.55);',
    '    // 半透明の奥行き：光が長く通る中心ほど明るく透け、縁ほど',
    '    // 青灰色に沈む（弦の長さを厚みの近似に使う）',
    '    float depth = clamp(chord / 1.45, 0.0, 1.0);',
    '    float depthGlow = depth * depth * (3.0 - 2.0 * depth);',
    '    body = mix(body * vec3(0.62, 0.68, 0.76),',
    '               body * 1.10 + vec3(0.030, 0.035, 0.040), depthGlow);',
    '    body *= 1.08 - 0.12 * uSeedDensity;',
    '    col = body * bodyLight * tintMix;',
    '    col += body * depthGlow * 0.06 * bodyLight * tintMix;',
    '    vec3 Vstone = invRot * V;',
    '    vec3 H1 = uSeedRot * normalize(invRot * L1 + Vstone);',
    '    vec3 H2 = uSeedRot * normalize(invRot * L2 + Vstone);',
    '    // 遊色の出る面積を抑え、光らない領域を多く残す。パッチの量',
    '    // スライダーで増減できる幅は残す',
    '    float hasThr = mix(0.70, 0.30, clamp(inclF / 2.0, 0.0, 1.0));',
    '    // 小さな粒が集まって大きな閃光になる階層構造。主層は細粒の',
    '    // モザイク、副層はさらに細かいピンファイアをまばらに重ねる',
    '    vec4 play1 = opalPlay(qp, 11.5, H1, hasThr, 1.0);',
    '    vec4 play2 = opalPlay(qp, 11.5, H2, hasThr, 0.35);',
    '    vec4 play3 = opalPlay(qp + vec3(7.3, 2.1, 4.9), 21.0, H1, hasThr + 0.12, 0.55);',
    '    float playAmt = play1.a + play2.a + play3.a;',
    '    vec3 playCol = (play1.rgb * play1.a + play2.rgb * play2.a',
    '                  + play3.rgb * play3.a) / max(playAmt, 0.001);',
    '    // 遊色は地へ加算せず置き換えて合成する。縁とポッチでは遊色を',
    '    // 弱め、色の出ない部分を残す',
    '    float playAlpha = clamp(playAmt * (0.58 + 0.72 * fireF)',
    '                    * (0.30 + 0.70 * clamp(inclF, 0.0, 1.4) / 1.4)',
    '                    * (0.22 + 0.78 * ndv * ndv)',
    '                    * (1.0 - 0.65 * potch), 0.0, 0.88);',
    '    if(isBase) playAlpha *= 0.12;',
    '    float playBright = (0.30 + 0.66 * clamp(playAmt, 0.0, 1.2)) * uIntScale;',
    '    col = mix(col, playCol * playBright * tintMix, playAlpha);',
    '    col += playCol * playAlpha * 0.10 * uIntScale * tintMix;',
    '    // 縁の透け感：青灰色の乳白色の光が回り込む',
    '    float rim = 1.0 - ndv;',
    '    col += vec3(0.05, 0.06, 0.075) * rim * rim * bodyLight;',
    '  }',
    '#endif',
    '#if defined(SHADE_2)',
    '  else if(mat < 2.5){',
    '    // クリソベリル・キャッツアイ：蜂蜜色〜黄緑の地に、繊維（短軸方向に',
    '    // 平行な針状内包物）に直交する一本の光の帯。帯の位置は主光源と視線の',
    '    // 二等分方向で決まるので、石の揺れでも光の移動でも帯が横へ移る',
    '    float zone = fbm(q * 1.5 + 8.2);',
    '    vec3 honey = mix(vec3(0.50, 0.37, 0.10), vec3(0.66, 0.52, 0.16), zone);',
    '    honey = mix(honey, vec3(0.42, 0.48, 0.14),',
    '                smoothstep(0.55, 0.85, fbm(q * 1.1 + 2.9)) * 0.55);',
    '    float depth = clamp(chord / 1.25, 0.0, 1.0);',
    '    honey *= mix(1.12, 0.82, depth) * (1.06 - 0.10 * uSeedDensity);',
    '    // 繊維の細い筋（繊維方向＝短軸xに沿って伸び、z方向に繰り返す）',
    '    float fiber = sin(p.z * 78.0 + (fbm(q * 2.2) - 0.5) * 6.0',
    '                      + uSeedOffset.z * 20.0);',
    '    honey *= 1.0 + 0.030 * fiber * clamp(inclF, 0.0, 1.5);',
    '    col = honey * bodyLight * tintMix;',
    '    vec3 Hstone = normalize(invRot * L1 + invRot * V);',
    '    float center = clamp(Hstone.x * 0.62, -0.58, 0.58);',
    '    float s = n.x - center;',
    '    float sigma = mix(0.085, 0.045, clamp(inclF / 1.6, 0.0, 1.0));',
    '    float bandCore = exp(-s * s / (2.0 * sigma * sigma));',
    '    float bandHalo = exp(-s * s / (2.0 * 0.17 * 0.17));',
    '    // ミルク＆ハニー：帯の光源側が乳白色に、反対側が蜂蜜色に沈む',
    '    float milk = smoothstep(-0.32, 0.32, s * sign((invRot * L1).x));',
    '    col *= mix(0.84, 1.12, milk);',
    '    float bandScale = (0.25 + 0.75 * clamp(inclF, 0.0, 1.3) / 1.3)',
    '                    * (0.55 + 0.55 * fireF) * uIntScale * (0.45 + 0.55 * ndv);',
    '    if(isBase) bandScale *= 0.10;',
    '    col += vec3(1.00, 0.97, 0.88) * tintMix',
    '         * (bandCore * 1.35 + bandHalo * 0.30) * bandScale;',
    '    float rim = 1.0 - ndv;',
    '    col += honey * rim * rim * 0.30 * bodyLight;',
    '  }',
    '#endif',
    '#if defined(SHADE_3)',
    '  else if(mat < 3.5){',
    '    // ムーンストーン：乳白色の地の内部から青白いシラーが浮かぶ。',
    '    // シラーの中心は二等分方向で移り、縁では消えて地の曇りだけが残る',
    '    float mottle = fbm(q * 1.6 + 3.3);',
    '    vec3 body = mix(vec3(0.34, 0.39, 0.47), vec3(0.55, 0.59, 0.64), mottle);',
    '    body *= 0.92 + 0.16 * fbm(q * 3.1 + 8.0);',
    '    body = mix(body, body * vec3(0.82, 0.88, 1.00), (1.0 - depthF) * 0.55);',
    '    float speck = specks(q, 4.2, 0.72, 0.94);',
    '    body *= 1.0 - 0.10 * speck * patMix;',
    '    col = body * bodyLight * 1.05 * tintMix;',
    '    vec2 sc = vec2(Hst.x * 0.58, Hst.z * 0.46);',
    '    float sd = length((n.xz - sc) * vec2(1.18, 0.86));',
    '    float schiller = exp(-sd * sd * 3.1) * (0.35 + 0.65 * ndv);',
    '    vec3 schCol = mix(vec3(0.16, 0.38, 0.95), vec3(0.62, 0.78, 1.00), schiller);',
    '    col += schCol * schiller * 0.46 * effect * uIntScale * tintMix;',
    '    col += vec3(0.05, 0.08, 0.14) * pow(1.0 - ndv, 2.0) * bodyLight;',
    '    glossScale = 0.65;',
    '  }',
    '#endif',
    '#if defined(SHADE_4)',
    '  else if(mat < 4.5){',
    '    // ラブラドライト：暗い灰青の地に、結晶のドメインごとに向きの違う',
    '    // 青・緑・金の閃光が面で現れては消える（ラブラドレッセンス）',
    '    float mottle = fbm(q * 1.9 + 6.1);',
    '    vec3 body = mix(vec3(0.055, 0.070, 0.095), vec3(0.14, 0.17, 0.20), mottle);',
    '    body *= 0.85 + 0.35 * fbm(q * 4.0 + 1.7);',
    '    body += vec3(0.05) * specks(q, 6.0, 0.80, 0.96) * patMix;',
    '    col = body * bodyLight * 1.35 * tintMix;',
    '    vec3 ch; vec3 ch2; float edge;',
    '    vec3 qw = q * 4.3 + 0.85 * (vec3(fbm(q * 2.4), fbm(q * 2.4 + 19.1),',
    '                                     fbm(q * 2.4 + 37.7)) - 0.5);',
    '    opalPatch(qw, ch, ch2, edge);',
    '    vec3 m = normalize(vec3((ch.x - 0.5) * 1.5, 0.55 + 0.65 * ch2.x,',
    '                            (ch.y - 0.5) * 1.5));',
    '    float align = clamp(dot(Hseed, m), 0.0, 1.0);',
    '    vec3 flashCol = mix(vec3(0.05, 0.25, 0.95), vec3(0.02, 0.75, 0.62),',
    '                        smoothstep(0.25, 0.62, ch2.y));',
    '    flashCol = mix(flashCol, vec3(0.95, 0.62, 0.12),',
    '                   smoothstep(0.72, 0.92, ch2.y));',
    '    float flash = pow(align, 4.0) * smoothstep(0.0, 0.34, edge)',
    '                * (0.55 + 0.45 * fbm(q * 5.0 + ch.x * 17.0))',
    '                * (0.30 + 0.70 * ch2.z) * (0.35 + 0.65 * ndv);',
    '    float flashAlpha = clamp(flash * 0.95 * effect * patMix, 0.0, 0.82);',
    '    if(isBase) flashAlpha *= 0.10;',
    '    col = mix(col, flashCol * (0.38 + 0.55 * flash) * uIntScale * tintMix,',
    '              flashAlpha);',
    '    col += flashCol * flashAlpha * 0.10 * uIntScale;',
    '  }',
    '#endif',
    '#if defined(SHADE_5)',
    '  else if(mat < 5.5){',
    '    // スターサファイア：深い青の地に、シルクの反射で6条の光の帯が交差する。',
    '    // 星の中心は光源と視線で移り、帯は中心から放射状に伸びて先で消える',
    '    float zone = fbm(q * 1.5 + 4.4);',
    '    vec3 body = mix(vec3(0.012, 0.035, 0.20), vec3(0.035, 0.10, 0.42), zone);',
    '    body *= mix(1.10, 0.80, depthF) * (1.05 - 0.10 * uSeedDensity);',
    '    float silkAmt = 0.5 + 0.5 * sin(p.z * 64.0 + (fbm(q * 2.0) - 0.5) * 7.0);',
    '    body *= 1.0 + 0.05 * silkAmt * patMix;',
    '    col = body * bodyLight * 1.45 * tintMix;',
    '    vec2 sc = vec2(Hst.x * 0.52, Hst.z * 0.42);',
    '    vec2 dv = n.xz - sc;',
    '    float r = length(dv * vec2(1.0, 0.84));',
    '    float ang = atan(dv.y, dv.x);',
    '    float ray = pow(abs(cos(3.0 * ang + 0.52)), 34.0);',
    '    float star = ray * exp(-r * 2.1) * smoothstep(1.05, 0.20, r);',
    '    float centerGlow = exp(-r * r * 34.0);',
    '    float sheen = exp(-r * r * 2.4);',
    '    float starScale = effect * (0.30 + 0.70 * patMix) * uIntScale',
    '                    * (0.40 + 0.60 * ndv);',
    '    if(isBase) starScale *= 0.08;',
    '    col += vec3(0.55, 0.65, 0.95) * sheen * 0.06 * starScale;',
    '    col += vec3(0.88, 0.92, 1.00) * tintMix',
    '         * (star * 0.72 + centerGlow * 0.55) * starScale;',
    '  }',
    '#endif',
    '#if defined(SHADE_6)',
    '  else if(mat < 6.5){',
    '    // タイガーアイ：金褐色の縞の上を、繊維に直交する光の帯が横へ移る。',
    '    // 縞は個体の場でうねり、帯の中心も縞に合わせてわずかに波打つ',
    '    float warp = (fbm(q * 1.8 + 2.2) - 0.5) * 5.0;',
    '    float bandCoord = 0.5 + 0.5 * sin(q.z * 11.0 + warp + q.x * 1.2);',
    '    vec3 striped = mix(vec3(0.09, 0.045, 0.01), vec3(0.44, 0.26, 0.045),',
    '                       smoothstep(0.15, 0.62, bandCoord));',
    '    striped = mix(striped, vec3(0.70, 0.46, 0.11),',
    '                  smoothstep(0.68, 0.95, bandCoord));',
    '    vec3 body = mix(vec3(0.46, 0.30, 0.08), striped, patMix);',
    '    float fiber = sin(p.z * 92.0 + warp * 3.0 + uSeedOffset.z * 20.0);',
    '    body *= (1.0 + 0.035 * fiber) * mix(1.08, 0.86, depthF);',
    '    col = body * bodyLight * 1.25 * tintMix;',
    '    float center = clamp(Hst.x * 0.60, -0.58, 0.58)',
    '                 + 0.07 * sin(p.z * 6.5 + warp);',
    '    float s = n.x - center;',
    '    float bandCore = exp(-s * s / (2.0 * 0.048 * 0.048));',
    '    float bandHalo = exp(-s * s / (2.0 * 0.19 * 0.19));',
    '    float bandScale = effect * (0.35 + 0.65 * patMix) * uIntScale',
    '                    * (0.45 + 0.55 * ndv);',
    '    if(isBase) bandScale *= 0.10;',
    '    col += vec3(1.00, 0.88, 0.62) * tintMix',
    '         * (bandCore * 0.68 + bandHalo * 0.18) * bandScale;',
    '  }',
    '#endif',
    '#if defined(SHADE_7)',
    '  else if(mat < 7.5){',
    '    // ターコイズ：青緑の地に茶色のマトリックス（母岩の脈）が走る。',
    '    // 光沢は控えめなワックス光沢で、方向性効果は持たない',
    '    float mottle = fbm(q * 2.0 + 5.5);',
    '    vec3 body = mix(vec3(0.04, 0.48, 0.46), vec3(0.10, 0.62, 0.66), mottle);',
    '    body = mix(body, vec3(0.16, 0.55, 0.42),',
    '               smoothstep(0.55, 0.85, fbm(q * 1.2 + 9.9)) * 0.45);',
    '    body *= (0.90 + 0.20 * fbm(q * 4.5 + 2.8)) * (1.05 - 0.10 * uSeedDensity);',
    '    float matrix = clamp(veinLine(q, 2.3, 0.85)',
    '                       + 0.65 * veinLine(q + 5.7, 4.6, 0.55), 0.0, 1.0);',
    '    vec3 matrixCol = mix(vec3(0.13, 0.08, 0.035), vec3(0.26, 0.17, 0.08),',
    '                         fbm(q * 3.0 + 7.7));',
    '    body = mix(body, matrixCol, clamp(matrix * 1.05, 0.0, 1.0) * patMix);',
    '    col = body * bodyLight * 1.30 * tintMix;',
    '    glossScale = 0.40 * effect;',
    '    reflScale = 0.70;',
    '  }',
    '#endif',
    '#if defined(SHADE_8)',
    '  else if(mat < 8.5){',
    '    // ラピスラズリ：深い青の地に白い方解石の斑と金色のパイライト粒。',
    '    // パイライトは金属粒として、光の向きで粒ごとに明るさが変わる',
    '    float mottle = fbm(q * 1.8 + 1.1);',
    '    vec3 body = mix(vec3(0.010, 0.035, 0.30), vec3(0.030, 0.10, 0.55), mottle);',
    '    body *= 0.85 + 0.35 * fbm(q * 3.6 + 6.6);',
    '    float calcite = smoothstep(0.60, 0.80, fbm(q * 2.1 + 12.4));',
    '    body = mix(body, vec3(0.62, 0.64, 0.66), calcite * 0.55 * patMix);',
    '    col = body * bodyLight * 1.50 * tintMix;',
    '    float pyrite = clamp(specks(q, 6.5, 0.76, 0.94)',
    '                       + 0.8 * specks(q + 3.9, 12.0, 0.80, 0.96), 0.0, 1.0);',
    '    float pyGlint = 0.45 + 0.85 * vnoise(q * 16.0 + 4.2)',
    '                  * pow(max(dot(reflect(-L1, nW), V), 0.0), 3.0);',
    '    col = mix(col, vec3(0.85, 0.62, 0.18) * pyGlint * uIntScale * tintMix,',
    '              clamp(pyrite * 1.3, 0.0, 1.0) * patMix * (0.35 + 0.65 * effect));',
    '    glossScale = 0.55;',
    '  }',
    '#endif',
    '#if defined(SHADE_9)',
    '  else if(mat < 9.5){',
    '    // マラカイト：緑の濃淡が同心円状・波状の縞になる。縞の中心は',
    '    // 個体の場でずれるので、個体ごとに模様の出方が変わる',
    '    vec2 bc = vec2(0.30, -0.38);',
    '    float coord = length((q.xz - bc) * vec2(1.0, 0.82))',
    '                + (fbm(q * 2.1 + 3.8) - 0.5) * 0.42 + q.y * 0.22;',
    '    float bands = 0.5 + 0.5 * sin(coord * 21.0);',
    '    vec3 striped = mix(vec3(0.008, 0.20, 0.09), vec3(0.02, 0.48, 0.24),',
    '                       smoothstep(0.10, 0.62, bands));',
    '    striped = mix(striped, vec3(0.20, 0.68, 0.38),',
    '                  smoothstep(0.72, 0.97, bands));',
    '    striped *= 1.0 - 0.45 * pow(bands, 14.0);',
    '    vec3 body = mix(vec3(0.03, 0.42, 0.22), striped, patMix);',
    '    body *= 0.92 + 0.16 * fbm(q * 4.2 + 8.8);',
    '    col = body * bodyLight * 1.35 * tintMix;',
    '    glossScale = 0.70 * (0.4 + 0.6 * effect);',
    '  }',
    '#endif',
    '#if defined(SHADE_10)',
    '  else if(mat < 10.5){',
    '    // 翡翠（ジェダイト）：緑の濃淡と白い雲状の斑、半透明の奥行き。',
    '    // 厚い中心ほど光が透けて明るく、縁では緑の光が回り込む',
    '    float mottle = fbm(q * 1.45 + 7.2);',
    '    vec3 body = mix(vec3(0.26, 0.52, 0.38), vec3(0.015, 0.34, 0.19),',
    '                    smoothstep(0.20, 0.72, mottle));',
    '    float cloudAmt = smoothstep(0.58, 0.84, fbm(q * 2.3 + 2.6));',
    '    body = mix(body, vec3(0.55, 0.66, 0.54), cloudAmt * 0.38 * patMix);',
    '    float vein = veinLine(q + 9.1, 3.0, 0.6);',
    '    body = mix(body, vec3(0.02, 0.32, 0.18), vein * 0.35 * patMix);',
    '    body *= (0.90 + 0.20 * fbm(q * 3.8 + 5.1)) * (1.06 - 0.12 * uSeedDensity);',
    '    col = body * bodyLight * 1.22 * tintMix;',
    '    float glow = depthF * depthF * effect;',
    '    col += vec3(0.05, 0.28, 0.14) * glow * 0.30 * bodyLight;',
    '    col += vec3(0.04, 0.20, 0.10) * pow(1.0 - ndv, 2.0) * effect * bodyLight;',
    '    glossScale = 0.75;',
    '  }',
    '#endif',
    '#if defined(SHADE_11)',
    '  else if(mat < 11.5){',
    '    // 黒曜石：黒いガラス。地はほぼ黒で、環境の照り返しと鋭いハイライト、',
    '    // ごく弱い流紋状の縞だけが見える',
    '    float flow = 0.5 + 0.5 * sin(q.x * 2.6 + q.z * 7.5',
    '                               + (fbm(q * 1.6 + 4.9) - 0.5) * 6.0);',
    '    vec3 body = mix(vec3(0.006, 0.006, 0.010), vec3(0.040, 0.036, 0.042),',
    '                    flow * patMix);',
    '    col = body * bodyLight * 1.60 * tintMix;',
    '    float sheen = pow(max(dot(reflect(-L1, nW), V), 0.0), 16.0);',
    '    col += vec3(0.55, 0.58, 0.65) * sheen * 0.10 * effect * uIntScale;',
    '    glossScale = 1.70 * (0.35 + 0.65 * effect);',
    '    reflScale = 2.30 * (0.35 + 0.65 * effect);',
    '  }',
    '#endif',
    '#if defined(SHADE_12)',
    '  else if(mat >= 11.5){',
    '    // 真珠：球体のクリーム色の地に、真珠層の干渉による柔らかい虹色',
    '    // （オリエント）。干渉色は視線角度と場所で移り、光沢は鋭くなく',
    '    // 面で柔らかく光る。下半球も同じ照明で回り込み、底面の暗転は無い',
    '    float mottle = fbm(q * 1.5 + 6.8);',
    '    vec3 body = mix(vec3(0.58, 0.53, 0.48), vec3(0.68, 0.60, 0.56), mottle);',
    '    body *= 0.96 + 0.08 * fbm(q * 3.4 + 1.9);',
    '    float orientT = ndv * 0.85 + mottle * 0.30 * patMix + Hst.x * 0.10;',
    '    vec3 irid = mix(vec3(0.66, 0.63, 0.62), pastel(orientT), 0.45);',
    '    float iridAmt = clamp((0.22 + 0.48 * pow(1.0 - ndv, 1.5)) * effect,',
    '                          0.0, 0.70);',
    '    body = mix(body, irid, iridAmt);',
    '    col = body * bodyLight * 1.18 * tintMix;',
    '    float sheen = pow(max(dot(reflect(-L1, nW), V), 0.0), 5.0);',
    '    col += vec3(1.00, 0.94, 0.90) * sheen * 0.10 * uIntScale * tintMix;',
    '    col += vec3(0.10, 0.06, 0.09) * pow(1.0 - ndv, 2.0) * effect * bodyLight;',
    '    glossScale = 0.45;',
    '    reflScale = 0.70;',
    '  }',
    '#endif',
    '  else { col = vec3(0.0); }',
    '  if(isBase) col *= 0.55;',
    '  col *= mix(0.78, 1.0, smoothstep(0.0, 0.45, ndv));',
    '  // 研磨面の光沢：フレネル反射と主光源の小さな閃き',
    '  float glint = pow(max(dot(reflect(-L1, nW), V), 0.0), 220.0)',
    '              * 0.35 * uSparkle * uIntScale * glossScale;',
    '  return col * (1.0 - F * 0.55) + refl * (F * reflScale) + glint * uTint;',
    '}',
    '#endif',
    '',

    '__CUSTOM_LAYERS__',
    'void main(){',
    '  vec2 uv = vUv;',
    '  uv.x *= uAspect;',
    '  vec3 rdW = normalize(vec3(uv.x * uTanHalf, (uv.y - uYOffset) * uTanHalf, -1.0));',
    '  vec3 roW = vec3(0.0, 0.0, uDist);',
    '  // 石の座標系へ移して追跡する',
    '  mat3 invRot = mat3(uRot[0][0], uRot[1][0], uRot[2][0], uRot[0][1], uRot[1][1], uRot[2][1], uRot[0][2], uRot[1][2], uRot[2][2]);',
    '  vec3 ro = invRot * roW;',
    '  vec3 rd = invRot * rdW;',
    '  float tca = -dot(ro, rd);',
    '  float d2 = dot(ro, ro) - tca * tca;',
    '  float cabChord = 0.0;',
    '  vec4 entry = vec4(-1.0);',
    '  if(d2 <= uBound2){',
    '    if(uShape > 1.5) entry = sphereEntry(ro, rd, cabChord);',
    '    else if(uShape > 0.5) entry = cabEntry(ro, rd, cabChord);',
    '    else entry = entryHit(ro, rd);',
    '  }',
    '  vec3 col;',
    '  float tGem = entry.x < 0.0 ? 1e9 : entry.x;',
    '  float tGround = 1e9;',
    '  gMetalT = 1e9; gMetalKind = 1.0;',
    '  if(uPedestal > 0.5){',
    '    if(rdW.y < -0.0015){',
    '      float tg = (GROUND_Y - roW.y) / rdW.y;',
    '      if(tg > 0.0) tGround = tg;',
    '    }',
    '    // 爪とバスケット：石の座標で置くので石と一緒に傾き、爪先はクラウンの',
    '    // 上に掛かって石より手前に出る。包絡球の外と、爪が届かない石の内側の',
    '    // 画素では評価しない（裏側から見る傾きのときだけ全面で評価する）',
    '    bool needProngs = uShape < 1.5 && d2 < 1.95',
    '      && (entry.x < 0.0 || uPose.y < 0.35',
    '      || uShape > 0.5 || length((ro + rd * entry.x).xz) > 0.80);',
    '    if(needProngs){',
    '      for(int i = 0; i < 6; i++){',
    '        vec4 pr = uProngs[i];',
    '        if(pr.w < 0.5) continue;',
    '        vec2 dir = pr.xy;',
    '        float R = pr.z;',
    '        vec3 A = vec3(dir.x * (R + 0.075), -0.24, dir.y * (R + 0.075));',
    '        vec3 B = vec3(dir.x * (R + 0.055), uGirdleY, dir.y * (R + 0.055));',
    '        vec3 C = vec3(dir.x * (R - uClawIn), uClawY, dir.y * (R - uClawIn));',
    '        vec3 nn; float tt;',
    '        tt = rayCapsule(ro, rd, A, B, 0.041, nn);',
    '        considerMetal(tt, uRot * nn, 1.0);',
    '        tt = rayCapsule(ro, rd, B, C, 0.038, nn);',
    '        considerMetal(tt, uRot * nn, 1.0);',
    '        tt = rayCapsule(ro, rd, A, vec3(0.0, uPivotY, 0.0), 0.029, nn);',
    '        considerMetal(tt, uRot * nn, 1.0);',
    '      }',
    '    }',
    '    // 支柱はベースから石の支点まで。支点は石の軸上にあるので、',
    '    // 傾きに合わせて支柱もわずかに倒れる。真珠の球体（uShape=2）は',
    '    // 爪台座を外し、支柱・ベースも描かず床と影だけを残す',
    '    if(uShape < 1.5){',
    '    vec3 pivotW = uRot * vec3(0.0, uPivotY, 0.0);',
    '    vec3 nn; float tt;',
    '    tt = rayCapsule(roW, rdW, vec3(0.0, GROUND_Y + 0.04, -0.52), pivotW, 0.047, nn);',
    '    considerMetal(tt, nn, 1.0);',
    '    tt = raySphere(roW, rdW, pivotW, 0.090, nn);',
    '    considerMetal(tt, nn, 1.0);',
    '    tt = rayEllipsoid(roW, rdW, vec3(0.0, GROUND_Y + 0.10, -0.36),',
    '                      vec3(0.84, 0.12, 0.57), nn);',
    '    considerMetal(tt, nn, 2.0);',
    '    tt = rayEllipsoid(roW, rdW, vec3(0.0, GROUND_Y + 0.035, -0.36),',
    '                      vec3(0.92, 0.070, 0.64), nn);',
    '    considerMetal(tt, nn, 3.0);',
    '    }',
    '  }',
    '  if(gMetalT < tGem && gMetalT < tGround){',
    '    col = shadeMetal(rdW, gMetalN, gMetalKind);',
    '  } else if(entry.x >= 0.0){',
    '    if(uCustom > 0.5 && uCustomBaseMaterial > 0.5){',
    '      // カスタム・不透明ベース：形状によらずベースの地色で描き、層を重ねる',
    '      float chord = uShape > 0.5 ? cabChord : 1.10;',
    '      col = shadePolished(ro, rd, rdW, entry, chord, invRot);',
    '      if(uShape < 0.5) col *= 1.0 - uEdge * gEdge;',
    '      col = applyCustomLayers(col, ro, rd, rdW, entry, chord, invRot);',
    '    } else if(uShape > 0.5){',
    '      col = shadePolished(ro, rd, rdW, entry, cabChord, invRot);',
    '      col = applyCustomLayers(col, ro, rd, rdW, entry, cabChord, invRot);',
    '    } else {',
    '    // 赤・緑・青で屈折率を変える＝分散（ファイア）。石種本来の分散に、',
    '    // 表示用の倍率を掛ける。赤と青への振り分けは従来の見え方に合わせた比率。',
    '    float spread = uDispersionBase * uDispersion;',
    '    float nR = uIor - 0.227 * spread;',
    '    float nG = uIor;',
    '    float nB = uIor + 0.409 * spread;',
    '    // 各経路が担当波長帯のRGBを返すので、3本分を足し合わせる。',
    '    // 内包物の積分は緑の経路で行うため、緑を先に追跡する',
    '    for(int gi = 0; gi < 5; gi++){',
    '      gTauExt[gi] = 0.0; gTauScat[gi] = 0.0;',
    '      gPathAlong[gi] = 0.0; gPathAcross[gi] = 0.0;',
    '    }',
    '    col = traceChannel(ro, rd, entry, nG, 1)',
    '        + traceChannel(ro, rd, entry, nR, 0)',
    '        + traceChannel(ro, rd, entry, nB, 2);',
    '    col *= 1.0 - uEdge * gEdge; // 稜線をわずかに締めて面の区切りを見せる',
    '    col = applyCustomLayers(col, ro, rd, rdW, entry, 1.10, invRot);',
    '    }',
    '    col *= uGain; // 吸収で沈む分を持ち上げ、黒潰れを避ける',
    '    float bgAmt = (uCustom > 0.5 ? uCustomBaseMaterial : uMaterial) > 0.5 ? 0.02 : 0.06;',
    '    col += background(vUv * vec2(uAspect, 1.0), rdW) * bgAmt;',
    '  } else if(tGround < 1e8){',
    '    col = shadeGround(roW, rdW, tGround, vUv * vec2(uAspect, 1.0));',
    '  } else {',
    '    col = background(vUv * vec2(uAspect, 1.0), rdW);',
    '  }',
    '  float lum = dot(col, vec3(0.333));',
    '  col = mix(col, vec3(lum), uDesat);',
    '  col = max(col, vec3(0.0)); // 波長評価の負の応答で色が破綻しないように',
    '  // トーンマップとガンマ。フィルミックな曲線で、暗いファセットは暗いまま、',
    '  // 中間の階調を持ち上げ、閃光の白はなだらかに丸めて白飛びの面積を抑える',
    '  vec3 x = col * 1.35;',
    '  col = clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);',
    '  col = pow(col, vec3(0.80));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* カスタム枠の層（模様・光学効果）の本体。既存石のプログラムには
     空のスタブを入れ、カスタムを選んだときだけ本物をコンパイルする
     （遊色のボロノイ評価などを全石種のシェーダーに含めると、初期表示の
     コンパイルが重くなるため） */
  var CUSTOM_LAYERS_GLSL = [
    '// ---------- カスタム枠：模様と光学効果の層 ----------',
    '// ベース石の地（透明なら屈折、不透明なら shadePolished の地色）の上に、',
    '// 模様と光学効果を層として重ねる。既存石では uCustom=0 で何もしない。',
    '// 効果の位置は視線と光源の二等分方向で決まるので、揺れや照明の切替で',
    '// 帯・星・閃光が実際に移る。ファイア（uDispersion）が効果の強さ、',
    '// 内包物（uInclStrength）が模様・パッチの量として効く',
    'vec3 hueShift(vec3 col, float ang){',
    '  if(abs(ang) < 0.001) return col;',
    '  float c = cos(ang); float s = sin(ang);',
    '  mat3 m = mat3(',
    '    0.299 + 0.701 * c + 0.168 * s, 0.587 - 0.587 * c + 0.330 * s, 0.114 - 0.114 * c - 0.500 * s,',
    '    0.299 - 0.299 * c - 0.328 * s, 0.587 + 0.413 * c + 0.035 * s, 0.114 - 0.114 * c + 0.292 * s,',
    '    0.299 - 0.300 * c + 1.250 * s, 0.587 - 0.588 * c - 1.050 * s, 0.114 + 0.886 * c - 0.203 * s);',
    '  return max(m * col, vec3(0.0)); }',
    'vec3 applyCustomLayers(vec3 col, vec3 ro, vec3 rd, vec3 rdW, vec4 entry,',
    '                       float chord, mat3 invRot){',
    '  if(uCustom < 0.5) return col;',
    '  vec3 p = ro + rd * entry.x;',
    '  vec3 n = normalize(entry.yzw);',
    '  vec3 nW = normalize(uRot * n);',
    '  vec3 V = -rdW;',
    '  float ndv = max(dot(nW, V), 0.0);',
    '  vec3 L1 = envToWorld(normalize(vec3(-0.4470, 0.7748, 0.4470)));',
    '  vec3 L2 = envToWorld(normalize(vec3(0.8220, 0.3583, 0.4426)));',
    '  float diff = pow(clamp(dot(nW, L1) * 0.5 + 0.5, 0.0, 1.0), 1.6);',
    '  float bodyLight = (0.22 + 0.55 * diff) * uIntScale;',
    '  vec3 tintMix = mix(vec3(1.0), uTint, 0.55);',
    '  bool isBase = uShape > 0.5 && uShape < 1.5 && n.y < -0.85;',
    '  float layerScale = isBase ? 0.15 : 1.0;',
    '  vec3 q = uSeedRot * p + uSeedOffset;',
    '  vec3 qp = uSeedRot * (p + rd * 0.16) + uSeedOffset; // 少し奥の層として評価',
    '  vec3 Vst = invRot * V;',
    '  vec3 Hst = normalize(invRot * L1 + Vst);',
    '  vec3 Hseed = uSeedRot * Hst;',
    '  float eff = clamp(uDispersion / 2.6, 0.0, 1.6) * layerScale;',
    '  float inclF = clamp(uInclStrength, 0.0, 2.0);',
    '  float pat = clamp(inclF / 1.2, 0.0, 1.5) * layerScale;',
    '  // ファセットでは法線が面ごとに跳ぶので、帯や星の位置は表面の位置で決める',
    '  vec2 surfXZ = uShape < 0.5 ? p.xz * 0.92 : n.xz;',
    '  // 色味と色相はベースの地だけに掛ける（効果の色はそのまま残す）',
    '  if(uCustomTintAmt > 0.001){',
    '    float lum = dot(col, vec3(0.3333));',
    '    vec3 tinted = lum * uCustomTint * 1.55;',
    '    col = mix(col, tinted, clamp(uCustomTintAmt, 0.0, 1.0));',
    '  }',
    '  col = hueShift(col, uCustomHue);',
    '  // ----- 模様・内包物の層 -----',
    '  if(pat > 0.001 && uCustomPattern > 0.5){',
    '    if(false){}',
    '#if defined(PATTERN_1)',
    '    else if(uCustomPattern < 1.5){ // 雲',
    '      float c = cloud(q, 1.7, 1.7, 0.48, 0.82);',
    '      float c2 = cloud(q, 2.9, 9.3, 0.56, 0.88);',
    '      col += vec3(0.16, 0.18, 0.20) * (c * 0.8 + c2 * 0.5) * pat',
    '           * (0.35 + 0.65 * ndv) * bodyLight * tintMix;',
    '    }',
    '#endif',
    '#if defined(PATTERN_2)',
    '    else if(uCustomPattern < 2.5){ // シルク（ルチル針）',
    '      float sAmt = silk(q, 5.0);',
    '      col += vec3(0.30, 0.29, 0.26) * sAmt * pat * (0.30 + 0.70 * ndv) * tintMix;',
    '    }',
    '#endif',
    '#if defined(PATTERN_3)',
    '    else if(uCustomPattern < 3.5){ // チューブ',
    '      float tAmt = tubes(q, 5.2);',
    '      col += vec3(0.24, 0.27, 0.28) * tAmt * pat * (0.30 + 0.70 * ndv) * tintMix;',
    '    }',
    '#endif',
    '#if defined(PATTERN_4)',
    '    else if(uCustomPattern < 4.5){ // マトリックス（母岩の脈）',
    '      float mx = clamp(veinLine(q, 2.3, 0.85)',
    '                     + 0.65 * veinLine(q + 5.7, 4.6, 0.55), 0.0, 1.0);',
    '      vec3 mxCol = mix(vec3(0.10, 0.065, 0.03), vec3(0.22, 0.15, 0.075),',
    '                       fbm(q * 3.0 + 7.7)) * (0.35 + bodyLight);',
    '      col = mix(col, mxCol, clamp(mx * 1.05 * pat, 0.0, 0.92));',
    '    }',
    '#endif',
    '#if defined(PATTERN_5)',
    '    else if(uCustomPattern < 5.5){ // 縞（地の色を保った濃淡の帯）',
    '      float warp = (fbm(q * 1.9 + 2.2) - 0.5) * 4.2;',
    '      float bands = 0.5 + 0.5 * sin(q.z * 10.0 + q.x * 1.4 + warp);',
    '      float bandF = mix(0.42, 1.28, smoothstep(0.12, 0.88, bands));',
    '      col *= mix(1.0, bandF, clamp(0.62 * pat, 0.0, 0.92));',
    '    }',
    '#endif',
    '#if defined(PATTERN_6)',
    '    else if(uCustomPattern < 6.5){ // パイライト粒',
    '      float py = clamp(specks(q, 6.5, 0.74, 0.94)',
    '                     + 0.8 * specks(q + 3.9, 12.0, 0.78, 0.96), 0.0, 1.0);',
    '      float glint = 0.45 + 0.85 * vnoise(q * 16.0 + 4.2)',
    '                  * pow(max(dot(reflect(-L1, nW), V), 0.0), 3.0);',
    '      col = mix(col, vec3(0.85, 0.62, 0.18) * glint * uIntScale * tintMix,',
    '                clamp(py * 1.3 * pat, 0.0, 0.95));',
    '    }',
    '#endif',
    '#if defined(PATTERN_7)',
    '    else if(uCustomPattern >= 6.5){ // ピンポイント',
    '      float sp = specks(q, 3.1, 0.66, 0.92);',
    '      col = mix(col, vec3(0.30, 0.28, 0.25) * (0.4 + bodyLight),',
    '                clamp(sp * 0.85 * pat, 0.0, 0.85));',
    '      col += vec3(0.10) * sp * pat * ndv;',
    '    }',
    '#endif',
    '  }',
    '  // ----- 光学効果の層（複数同時可） -----',
    '  if(eff > 0.001){',
    '#if defined(EFFECT_PEARL)',
    '    if(uCustomEffectsB.y > 0.5){ // 真珠干渉（オリエント）',
    '      float mottle = fbm(q * 1.5 + 6.8);',
    '      float orientT = ndv * 0.85 + mottle * 0.30 + Hst.x * 0.10;',
    '      vec3 irid = mix(vec3(0.66, 0.63, 0.62), pastel(orientT), 0.45);',
    '      float iridAmt = clamp((0.20 + 0.50 * pow(1.0 - ndv, 1.5)) * eff, 0.0, 0.72);',
    '      col = mix(col, irid * (0.30 + 0.75 * bodyLight) * tintMix, iridAmt * 0.75);',
    '      float sheen = pow(max(dot(reflect(-L1, nW), V), 0.0), 5.0);',
    '      col += vec3(1.00, 0.94, 0.90) * sheen * 0.10 * eff * uIntScale * tintMix;',
    '    }',
    '#endif',
    '#if defined(EFFECT_SCHILLER)',
    '    if(uCustomEffectsA.z > 0.5){ // シラー（ムーンストーン）',
    '      vec2 sc = vec2(Hst.x * 0.58, Hst.z * 0.46);',
    '      float sd = length((surfXZ - sc) * vec2(1.18, 0.86));',
    '      float schiller = exp(-sd * sd * 3.1) * (0.35 + 0.65 * ndv);',
    '      vec3 schCol = mix(vec3(0.16, 0.38, 0.95), vec3(0.62, 0.78, 1.00), schiller);',
    '      col += schCol * schiller * 0.55 * eff * uIntScale * tintMix;',
    '    }',
    '#endif',
    '#if defined(EFFECT_FLASH)',
    '    if(uCustomEffectsA.w > 0.5){ // 閃光（ラブラドライト）',
    '      vec3 ch; vec3 ch2; float edge;',
    '      vec3 qw = qp * 4.3 + 0.85 * (vec3(fbm(qp * 2.4), fbm(qp * 2.4 + 19.1),',
    '                                       fbm(qp * 2.4 + 37.7)) - 0.5);',
    '      opalPatch(qw, ch, ch2, edge);',
    '      vec3 m = normalize(vec3((ch.x - 0.5) * 1.5, 0.55 + 0.65 * ch2.x,',
    '                              (ch.y - 0.5) * 1.5));',
    '      float align = clamp(dot(Hseed, m), 0.0, 1.0);',
    '      vec3 flashCol = mix(vec3(0.05, 0.25, 0.95), vec3(0.02, 0.75, 0.62),',
    '                          smoothstep(0.25, 0.62, ch2.y));',
    '      flashCol = mix(flashCol, vec3(0.95, 0.62, 0.12),',
    '                     smoothstep(0.72, 0.92, ch2.y));',
    '      float flash = pow(align, 4.0) * smoothstep(0.0, 0.34, edge)',
    '                  * (0.55 + 0.45 * fbm(qp * 5.0 + ch.x * 17.0))',
    '                  * (0.30 + 0.70 * ch2.z) * (0.35 + 0.65 * ndv);',
    '      float flashAlpha = clamp(flash * 0.95 * eff, 0.0, 0.82);',
    '      col = mix(col, flashCol * (0.38 + 0.55 * flash) * uIntScale * tintMix,',
    '                flashAlpha);',
    '      col += flashCol * flashAlpha * 0.10 * uIntScale;',
    '    }',
    '#endif',
    '#if defined(EFFECT_OPAL)',
    '    if(uCustomEffectsA.x > 0.5){ // 遊色パッチ（オパール）',
    '      vec3 H1 = uSeedRot * normalize(invRot * L1 + Vst);',
    '      float hasThr = mix(0.72, 0.28, clamp(inclF / 2.0, 0.0, 1.0));',
    '      vec4 play1 = opalPlay(qp, 11.5, H1, hasThr, 1.0);',
    '      vec4 play3 = opalPlay(qp + vec3(7.3, 2.1, 4.9), 21.0, H1, hasThr + 0.12, 0.55);',
    '      float playAmt = play1.a + play3.a;',
    '      vec3 playCol = (play1.rgb * play1.a',
    '                    + play3.rgb * play3.a) / max(playAmt, 0.001);',
    '      float playAlpha = clamp(playAmt * 1.45 * eff',
    '                      * (0.22 + 0.78 * ndv * ndv), 0.0, 0.88);',
    '      float playBright = (0.42 + 0.80 * clamp(playAmt, 0.0, 1.2)) * uIntScale;',
    '      col = mix(col, playCol * playBright * tintMix, playAlpha);',
    '      col += playCol * playAlpha * 0.12 * uIntScale * tintMix;',
    '    }',
    '#endif',
    '#if defined(EFFECT_BAND)',
    '    if(uCustomEffectsA.y > 0.5){ // 光の帯（キャッツアイ）',
    '      float center = clamp(Hst.x * 0.62, -0.58, 0.58);',
    '      float s = surfXZ.x - center;',
    '      float sigma = mix(0.052, 0.030, clamp(inclF / 1.6, 0.0, 1.0));',
    '      float bandCore = exp(-s * s / (2.0 * sigma * sigma));',
    '      float bandHalo = exp(-s * s / (2.0 * 0.17 * 0.17));',
    '      float bandScale = eff * uIntScale * (0.45 + 0.55 * ndv);',
    '      col += vec3(1.00, 0.97, 0.88) * tintMix',
    '           * (bandCore * 0.62 + bandHalo * 0.14) * bandScale;',
    '    }',
    '#endif',
    '#if defined(EFFECT_STAR)',
    '    if(uCustomEffectsB.x > 0.5){ // スター（アステリズム）',
    '      vec2 sc = vec2(Hst.x * 0.52, Hst.z * 0.42);',
    '      vec2 dv = surfXZ - sc;',
    '      float r = length(dv * vec2(1.0, 0.84));',
    '      float ang = atan(dv.y, dv.x);',
    '      float ray = pow(abs(cos(3.0 * ang + 0.52)), 34.0);',
    '      float star = ray * exp(-r * 2.1) * smoothstep(1.05, 0.20, r);',
    '      float centerGlow = exp(-r * r * 34.0);',
    '      float sheen = exp(-r * r * 2.4);',
    '      float starScale = eff * uIntScale * (0.40 + 0.60 * ndv);',
    '      col += vec3(0.55, 0.65, 0.95) * sheen * 0.07 * starScale;',
    '      col += vec3(0.88, 0.92, 1.00) * tintMix',
    '           * (star * 0.78 + centerGlow * 0.58) * starScale;',
    '    }',
    '#endif',
    '  }',
    '  return col;',
    '}'
  ].join('\n');
  var CUSTOM_LAYERS_STUB = [
    'vec3 applyCustomLayers(vec3 col, vec3 ro, vec3 rd, vec3 rdW, vec4 entry,',
    '                       float chord, mat3 invRot){ return col; }'
  ].join('\n');


  /* 石種ごとの内包物と色ムラの本体。石種キーごとに INCLUSION_RECIPES へ登録する。
     構造は実物の特徴に合わせ、サンプル間隔より細かい模様は作らない
     （回転時のちらつきや砂嵐のような見た目を避けるため）。
     戻り値は (吸収係数, 散乱係数, 色素濃度) */
  var INCL_BODIES = [
    // ダイヤモンド：大きく滑らかな雲と、まばらで柔らかいピンポイント、
    // 薄いフェザーの曇り（細かい模様は砂粒に見えるため作らない）
    // （フェザーの鏡面反射は crackPlanes 側で別に評価する）
    `float c = cloud(p, 1.35, 3.1, 0.52, 0.84);
     float sp = specks(p, 3.1, 0.68, 0.92);
     float fe = exp(-abs(dot(normalize(vec3(0.62, 0.55, 0.56)), p) - 0.16) * 11.0)
              * smoothstep(0.80, 0.25, length(p - vec3(0.22, 0.12, 0.10)))
              + exp(-abs(dot(normalize(vec3(-0.48, 0.72, -0.50)), p) + 0.10) * 11.0)
              * smoothstep(0.70, 0.20, length(p - vec3(-0.28, -0.05, -0.18)));
     return vec3(0.16 * c + 0.85 * sp + 0.20 * fe, 0.15 * c + 0.26 * sp + 0.26 * fe,
                 1.0 + 0.08 * (fbm(p * 1.2 + 8.0) - 0.5));`,
    // ルビー：ルチル針のシルクと色の濃淡
    `float s = silk(p, 4.6);
     float w = veil(p, 6.4);
     float n = fbm(p * 1.8 + 7.0);
     float conc = 0.72 + 0.62 * smoothstep(0.32, 0.74, n)
                + 0.08 * sin(p.y * 8.0 + n * 5.0);
     return vec3(0.08 * s + 0.05 * w, 0.72 * s + 0.18 * w, conc);`,
    // サファイア：成長方向に直交する色帯と細いシルク
    `float n = fbm(p * 1.7 + 2.0);
     float band = 0.5 + 0.5 * sin(p.y * 8.5 + (n - 0.5) * 4.8);
     float conc = 0.55 + 0.85 * smoothstep(0.22, 0.78, band) + 0.25 * (n - 0.5);
     float s = silk(p, 5.2);
     return vec3(0.04 * s, 0.30 * s, conc);`,
    // エメラルド：ジャルダン（雲と細かい割れ）
    `float c = cloud(p, 1.7, 1.7, 0.48, 0.82);
     float c2 = cloud(p, 2.9, 9.3, 0.56, 0.88);
     float sheets = exp(-abs(dot(normalize(vec3(0.55, 0.75, 0.36)), p) - 0.12) * 11.0)
                  + exp(-abs(dot(normalize(vec3(-0.72, 0.45, 0.53)), p) + 0.18) * 11.0)
                  + exp(-abs(dot(normalize(vec3(0.20, -0.85, 0.49)), p) - 0.05) * 11.0)
                  + exp(-abs(dot(normalize(vec3(-0.35, 0.25, -0.90)), p) - 0.22) * 11.0);
     float cr = sheets * smoothstep(0.40, 0.72, fbm(p * 1.9 + 4.0));
     float conc = 0.74 + 0.58 * smoothstep(0.30, 0.74, fbm(p * 1.6 + 4.0));
     return vec3(0.42 * c + 0.16 * c2 + 0.52 * cr,
                 0.58 * c + 0.22 * c2 + 0.66 * cr, conc);`,
    // アメジスト：紫とほぼ無色のゾーニング
    `float coord = p.y * 0.85 + length(p.xz) * 0.60
                 + (fbm(p * 1.9 + 5.0) - 0.5) * 0.55;
     float band = 0.5 + 0.5 * sin(coord * 7.0);
     float conc = (0.30 + 1.25 * smoothstep(0.28, 0.82, band))
                * (0.78 + 0.38 * smoothstep(-0.55, 0.55, p.y));
     float w = veil(p, 14.0);
     return vec3(0.08 * w, 0.16 * w, conc);`,
    // アクアマリン：控えめなチューブと淡い濃淡
    `float t = tubes(p, 5.2);
     float conc = 0.82 + 0.36 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 6.0));
     return vec3(0.12 * t, 0.42 * t, conc);`,
    // ブルートパーズ：薄いベールと淡い濃淡
    `float w = veil(p, 18.0);
     float sp = specks(p, 2.9, 0.70, 0.93);
     float conc = 0.86 + 0.30 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 15.0));
     return vec3(0.10 * w + 0.55 * sp, 0.19 * w + 0.22 * sp, conc);`,
    // ガーネット：小さな結晶内包物
    `float sp = specks(p, 2.7, 0.64, 0.90);
     float c = cloud(p, 1.6, 22.0, 0.54, 0.86);
     float conc = 0.80 + 0.42 * smoothstep(0.32, 0.72, fbm(p * 1.4 + 19.0));
     return vec3(1.05 * sp + 0.17 * c, 0.22 * sp + 0.11 * c, conc);`,
    // ペリドット：リリーパッド状の割れ
    `float lp = lilypad(p, vec3(0.30, 0.08, 0.18), normalize(vec3(0.45, 0.82, 0.35)), 0.34)
              + lilypad(p, vec3(-0.38, -0.14, -0.10), normalize(vec3(-0.62, 0.55, 0.56)), 0.28)
              + lilypad(p, vec3(-0.05, 0.30, -0.42), normalize(vec3(0.15, 0.35, -0.92)), 0.30)
              + lilypad(p, vec3(0.12, -0.34, 0.38), normalize(vec3(-0.30, -0.78, 0.55)), 0.24);
     float sp = specks(p, 3.0, 0.70, 0.93);
     float conc = 0.82 + 0.36 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 25.0));
     return vec3(0.38 * lp + 0.65 * sp, 0.72 * lp + 0.20 * sp, conc);`,
    // アレキサンドライト：細い針状内包物と色ムラ
    `float s = silk(p, 5.6);
     float n = fbm(p * 1.7 + 28.0);
     float conc = 0.74 + 0.56 * smoothstep(0.30, 0.74, n)
                + 0.06 * sin(p.y * 8.0 + n * 4.0);
     return vec3(0.06 * s, 0.36 * s, conc);`,
    // スフェーン：双晶の薄層と黄緑〜茶色の色ムラ
    `float lam = pow(0.5 + 0.5 * sin(dot(p, vec3(0.62, 0.74, 0.26)) * 9.0
                                   + fbm(p * 1.6 + 33.0) * 2.0), 3.0);
     float conc = 0.68 + 0.72 * smoothstep(0.28, 0.74, fbm(p * 1.5 + 9.0));
     return vec3(0.28 * lam, 0.24 * lam, conc);`
  ];

  /* 石種ごとの割れ面（フェザー）。個体の場の座標で平面を定義するので、
     個体が変わると割れの位置と向きも一緒に変わる。引数は
     testCrack(区間始点, 区間終点, 法線, 平面のオフセット, 中心, 半径, 強さ)。
     エメラルドはジャルダンの平面割れ、ペリドットはリリーパッドの円盤、
     スフェーンは双晶面に沿った薄層として置く */
  var CRACK_BODIES = [
    // ダイヤモンド：2枚のフェザー
    `testCrack(aSeed, bSeed, normalize(vec3(0.62, 0.55, 0.56)), 0.16,
               vec3(0.22, 0.12, 0.10), 0.58, 0.55);
     testCrack(aSeed, bSeed, normalize(vec3(-0.48, 0.72, -0.50)), -0.10,
               vec3(-0.28, -0.05, -0.18), 0.50, 0.48);
     testCrack(aSeed, bSeed, normalize(vec3(0.15, -0.68, 0.72)), -0.22,
               vec3(0.05, -0.30, 0.25), 0.42, 0.40);`,
    // ルビー：控えめなフェザー1枚
    `testCrack(aSeed, bSeed, normalize(vec3(0.55, 0.62, -0.56)), 0.05,
               vec3(0.15, 0.05, -0.15), 0.55, 0.34);`,
    // サファイア：控えめなフェザー1枚
    `testCrack(aSeed, bSeed, normalize(vec3(-0.60, 0.55, 0.58)), -0.02,
               vec3(-0.18, 0.02, 0.16), 0.55, 0.32);`,
    // エメラルド：ジャルダンの平面割れ4枚（内包物場のシートと同位置）
    `testCrack(aSeed, bSeed, normalize(vec3(0.55, 0.75, 0.36)), 0.12,
               vec3(0.0), 0.95, 0.52);
     testCrack(aSeed, bSeed, normalize(vec3(-0.72, 0.45, 0.53)), -0.18,
               vec3(0.0), 0.95, 0.52);
     testCrack(aSeed, bSeed, normalize(vec3(0.20, -0.85, 0.49)), 0.05,
               vec3(0.0), 0.95, 0.48);
     testCrack(aSeed, bSeed, normalize(vec3(-0.35, 0.25, -0.90)), 0.22,
               vec3(0.0), 0.95, 0.48);`,
    // アメジスト：ベール状の割れ
    `testCrack(aSeed, bSeed, normalize(vec3(0.40, 0.78, 0.48)), 0.08,
               vec3(0.10, 0.10, 0.12), 0.62, 0.30);
     testCrack(aSeed, bSeed, normalize(vec3(-0.66, 0.40, -0.63)), -0.14,
               vec3(-0.20, -0.08, -0.18), 0.50, 0.26);`,
    // アクアマリン：薄いフェザー
    `testCrack(aSeed, bSeed, normalize(vec3(0.58, 0.60, 0.55)), 0.02,
               vec3(0.16, 0.04, 0.15), 0.52, 0.28);`,
    // ブルートパーズ：薄いフェザー
    `testCrack(aSeed, bSeed, normalize(vec3(-0.52, 0.66, 0.54)), -0.04,
               vec3(-0.14, 0.06, 0.14), 0.52, 0.28);`,
    // ガーネット：結晶内包物に伴う小さな割れ
    `testCrack(aSeed, bSeed, normalize(vec3(0.64, 0.48, -0.60)), 0.10,
               vec3(0.20, 0.08, -0.18), 0.48, 0.34);`,
    // ペリドット：リリーパッドの円盤4枚（内包物場と同位置）
    `testCrack(aSeed, bSeed, normalize(vec3(0.45, 0.82, 0.35)), 0.264,
               vec3(0.30, 0.08, 0.18), 0.36, 0.50);
     testCrack(aSeed, bSeed, normalize(vec3(-0.62, 0.55, 0.56)), 0.102,
               vec3(-0.38, -0.14, -0.10), 0.30, 0.46);
     testCrack(aSeed, bSeed, normalize(vec3(0.15, 0.35, -0.92)), 0.484,
               vec3(-0.05, 0.30, -0.42), 0.32, 0.46);
     testCrack(aSeed, bSeed, normalize(vec3(-0.30, -0.78, 0.55)), 0.438,
               vec3(0.12, -0.34, 0.38), 0.26, 0.42);`,
    // アレキサンドライト：細いフェザー
    `testCrack(aSeed, bSeed, normalize(vec3(0.50, 0.70, -0.51)), 0.06,
               vec3(0.14, 0.08, -0.14), 0.52, 0.32);`,
    // スフェーン：双晶面に沿った薄層
    `testCrack(aSeed, bSeed, normalize(vec3(0.62, 0.74, 0.26)), -0.28,
               vec3(0.0), 0.85, 0.30);
     testCrack(aSeed, bSeed, normalize(vec3(0.62, 0.74, 0.26)), 0.02,
               vec3(0.0), 0.85, 0.34);
     testCrack(aSeed, bSeed, normalize(vec3(0.62, 0.74, 0.26)), 0.32,
               vec3(0.0), 0.85, 0.30);`
  ];

  /* 環境マップ事前ベイク用シェーダー：正距円筒図（RGBA8）に cube-root 圧縮で
     HDR 照明（0〜40）を焼き込む。デコードは t*t*t*40.0。
     uEnvSway / uEnvRotX / uHeadSway / uIntScale はサンプリング側で適用する */
  var ENV_FRAG = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform vec3 uBase;',
    'uniform float uSharpScale;',
    'uniform float uSparkle;',
    'uniform float uStrip;',
    'uniform float uSoft;',
    'uniform float uShadow;',
    'float rectMask(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft){',
    '  float dc = dot(d, c);',
    '  if(dc < 0.05) return 0.0;',
    '  vec2 p = vec2(dot(d, u), dot(d, v)) / dc;',
    '  float fx = 1.0 - smoothstep(halfSize.x - soft, halfSize.x + soft, abs(p.x));',
    '  float fy = 1.0 - smoothstep(halfSize.y - soft, halfSize.y + soft, abs(p.y));',
    '  return fx * fy; }',
    'vec3 card(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft, vec3 col, float inten){',
    '  return col * (rectMask(d, c, u, v, halfSize, soft * uSoft) * inten); }',
    'vec3 sparkle(vec3 d, vec3 dir, vec3 col, float inten){',
    '  float dl = dot(d, dir);',
    '  if(dl < 0.85) return vec3(0.0);',
    '  float core = pow(dl, 1100.0 * uSharpScale);',
    '  float halo = pow(dl, 55.0 + 125.0 * uSharpScale);',
    '  return col * ((core + halo * 0.09) * inten * uSparkle); }',
    'void main(){',
    '  float lon = (vUv.x - 0.5) * 6.283185307;',
    '  float lat = (vUv.y - 0.5) * 3.141592653;',
    '  float cl = cos(lat);',
    '  vec3 d = vec3(cl * sin(lon), sin(lat), cl * cos(lon));',
    '  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0))',
    '         + vec3(0.045, 0.058, 0.090) * pow(max(d.y, 0.0), 1.5)',
    '         + vec3(0.030, 0.026, 0.020) * exp(-abs(d.y) * 2.5)',
    '         + vec3(0.020, 0.015, 0.010) * pow(max(-d.y, 0.0), 2.0);',
    '  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),',
    '            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);',
    '  c += card(d, vec3(-0.4470, 0.7748, 0.4470), vec3(0.8918, 0.4252, 0.1547), vec3(-0.0702, 0.4678, -0.8810),',
    '            vec2(0.32, 0.20), 0.06, vec3(1.00, 0.99, 0.96), 1.80);',
    '  c += card(d, vec3(0.4658, 0.8073, 0.3623), vec3(0.8840, -0.4426, -0.1503), vec3(0.0390, 0.3903, -0.9199),',
    '            vec2(0.34, 0.22), 0.10, vec3(1.00, 0.98, 0.94), 0.95);',
    '  c += card(d, vec3(0.0000, 0.8619, -0.5070), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.5070, -0.8619),',
    '            vec2(1.00, 0.50), 0.40, vec3(0.95, 0.97, 1.00), 0.85);',
    '  c += card(d, vec3(0.0000, 0.5524, 0.8336), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.8336, -0.5524),',
    '            vec2(1.10, 0.55), 0.45, vec3(0.97, 0.98, 1.00), 0.38);',
    '  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.20 * uStrip);',
    '  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),',
    '            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.90 * uStrip);',
    '  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),',
    '            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.60 * uStrip);',
    '  c += card(d, vec3(-0.7547, 0.0503, -0.6541), vec3(0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, -0.7557),',
    '            vec2(0.75, 0.55), 0.40, vec3(0.90, 0.95, 1.00), 0.65);',
    '  c += card(d, vec3(0.7547, 0.0503, -0.6541), vec3(-0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, 0.7557),',
    '            vec2(0.75, 0.55), 0.40, vec3(1.00, 0.94, 0.88), 0.58);',
    '  c += card(d, vec3(0.0000, -0.3624, 0.9320), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.9320, 0.3624),',
    '            vec2(0.95, 0.38), 0.35, vec3(0.92, 0.96, 1.00), 0.50);',
    '  float dark = 1.0;',
    '  dark *= 1.0 - 0.62 * uShadow * rectMask(d, vec3(-0.3813, 0.0502, 0.9231),',
    '            vec3(0.0618, 0.9977, -0.0287), vec3(-0.9224, 0.0461, -0.3835), vec2(0.78, 0.13), 0.075 * uSoft);',
    '  dark *= 1.0 - 0.62 * uShadow * rectMask(d, vec3(0.3813, 0.0502, 0.9231),',
    '            vec3(-0.0618, 0.9977, -0.0287), vec3(-0.9224, -0.0461, 0.3835), vec2(0.78, 0.13), 0.075 * uSoft);',
    '  dark *= 1.0 - 0.40 * uShadow * rectMask(d, vec3(0.0000, -0.9986, -0.0526),',
    '            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.0526, 0.9986), vec2(1.00, 0.55), 0.30 * uSoft);',
    '  dark *= 1.0 - 0.40 * uShadow * rectMask(d, vec3(0.0000, 0.3489, -0.9371),',
    '            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.9371, -0.3489), vec2(0.55, 0.30), 0.16 * uSoft);',
    '  c *= dark;',
    '  c += sparkle(d, vec3(0.1200, 0.9398, 0.3199), vec3(1.00, 1.00, 1.00), 24.0);',
    '  c += sparkle(d, vec3(-0.5498, 0.7796, 0.2999), vec3(0.96, 0.98, 1.00), 18.0);',
    '  c += sparkle(d, vec3(0.6259, 0.7269, -0.2827), vec3(1.00, 0.99, 0.96), 18.0);',
    '  c += sparkle(d, vec3(-0.2804, 0.8812, -0.3805), vec3(0.97, 0.98, 1.00), 16.0);',
    '  c += sparkle(d, vec3(0.8812, 0.3805, 0.2804), vec3(1.00, 0.97, 0.92), 13.0);',
    '  c += sparkle(d, vec3(-0.9370, 0.3123, -0.1562), vec3(0.94, 0.97, 1.00), 13.0);',
    '  c += sparkle(d, vec3(0.0502, 0.5517, -0.8325), vec3(1.00, 1.00, 1.00), 15.0);',
    '  c += sparkle(d, vec3(0.4519, 0.1807, 0.8736), vec3(1.00, 0.98, 0.94), 10.0);',
    '  vec3 enc = pow(clamp(c / 40.0, 1e-6, 1.0), vec3(0.3333333));',
    '  gl_FragColor = vec4(enc, 1.0);',
    '}'
  ].join('\n');

  /* ブルーム用コンポジット：石を一度テクスチャへ描き、閾値を超えた閃光の芯
     だけを弱くにじませて重ねる。全面が発光する安っぽい表現にはしない */
  var VERT2 = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');
  var FRAG2 = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform sampler2D uTex;',
    'uniform vec2 uStep;', // にじませる半径（UV単位）
    'uniform vec2 uTexel;', // 1画素分のUV
    '// FXAA：描画先テクスチャにはMSAAが効かないため、コンポジット段で',
    '// ファセットの稜線など輝度差の大きい境界だけを滑らかにする。',
    '// 平坦な面の内部や内包物の細部は早期棄却でそのまま残す',
    'vec3 fxaa(vec2 uv){',
    '  vec3 rgbNW = texture2D(uTex, uv + vec2(-1.0, -1.0) * uTexel).rgb;',
    '  vec3 rgbNE = texture2D(uTex, uv + vec2( 1.0, -1.0) * uTexel).rgb;',
    '  vec3 rgbSW = texture2D(uTex, uv + vec2(-1.0,  1.0) * uTexel).rgb;',
    '  vec3 rgbSE = texture2D(uTex, uv + vec2( 1.0,  1.0) * uTexel).rgb;',
    '  vec3 rgbM  = texture2D(uTex, uv).rgb;',
    '  vec3 lumaW = vec3(0.299, 0.587, 0.114);',
    '  float lumaNW = dot(rgbNW, lumaW);',
    '  float lumaNE = dot(rgbNE, lumaW);',
    '  float lumaSW = dot(rgbSW, lumaW);',
    '  float lumaSE = dot(rgbSE, lumaW);',
    '  float lumaM  = dot(rgbM, lumaW);',
    '  float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));',
    '  float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));',
    '  if(lumaMax - lumaMin < max(0.0312, lumaMax * 0.125)) return rgbM;',
    '  vec2 dir = vec2(-((lumaNW + lumaNE) - (lumaSW + lumaSE)),',
    '                    (lumaNW + lumaSW) - (lumaNE + lumaSE));',
    '  float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);',
    '  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);',
    '  dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexel;',
    '  vec3 rgbA = 0.5 * (texture2D(uTex, uv + dir * (1.0 / 3.0 - 0.5)).rgb',
    '                    + texture2D(uTex, uv + dir * (2.0 / 3.0 - 0.5)).rgb);',
    '  vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(uTex, uv - dir * 0.5).rgb',
    '                                  + texture2D(uTex, uv + dir * 0.5).rgb);',
    '  float lumaB = dot(rgbB, lumaW);',
    '  return (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;',
    '}',
    'vec3 bright(vec2 uv){',
    '  vec3 c = texture2D(uTex, uv).rgb;',
    '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '  return c * smoothstep(0.66, 0.94, l); }',
    'void main(){',
    '  vec3 col = fxaa(vUv);',
    '  vec3 bloom = bright(vUv) * 0.16;',
    '  bloom += (bright(vUv + vec2(uStep.x, 0.0)) + bright(vUv - vec2(uStep.x, 0.0))',
    '          + bright(vUv + vec2(0.0, uStep.y)) + bright(vUv - vec2(0.0, uStep.y))) * 0.09;',
    '  bloom += (bright(vUv + uStep) + bright(vUv - uStep)',
    '          + bright(vUv + vec2(uStep.x, -uStep.y)) + bright(vUv + vec2(-uStep.x, uStep.y))) * 0.06;',
    '  vec2 s2 = uStep * 2.3;',
    '  bloom += (bright(vUv + vec2(s2.x, 0.0)) + bright(vUv - vec2(s2.x, 0.0))',
    '          + bright(vUv + vec2(0.0, s2.y)) + bright(vUv - vec2(0.0, s2.y))) * 0.05;',
    '  bloom += (bright(vUv + s2) + bright(vUv - s2)',
    '          + bright(vUv + vec2(s2.x, -s2.y)) + bright(vUv + vec2(-s2.x, s2.y))) * 0.035;',
    '  gl_FragColor = vec4(col + bloom * 0.30, 1.0);',
    '}'
  ].join('\n');

  /* ================= 3. 照明環境 ================= */
  /* 照明プリセット。shape は425/465/505/545/585/625/660/695nmにおける光源の
     分光分布の形で、黒体放射の近似（スポット約5200K、昼光約6500K、夕景約2900K）。
     正規化した分光分布と、表面反射に使う色味 tint は波長ごとのRGB応答から求めるので、
     石の表面で反射する光と内部を通って出る光の色味が一致する。
     切替時は分光・色味・強さ・光源の傾き・背景色を数秒かけて補間し、
     アレキサンドライトの色もその途中で連続的に移り変わる。 */
  var SPECTRAL_RGB = [
    [0.0386, -0.0205, -0.1919, -0.0966, 0.5839, 0.5471, 0.1250, 0.0144],
    [-0.0468, -0.0128, 0.3096, 0.6012, 0.2192, -0.0498, -0.0185, -0.0021],
    [0.3836, 0.7166, 0.0373, -0.0752, -0.0497, -0.0109, -0.0015, -0.0002]
  ];
  function makePreset(p) {
    var w = [0, 0, 0], i, ch;
    for (ch = 0; ch < 3; ch++)
      for (i = 0; i < 8; i++) w[ch] += p.shape[i] * SPECTRAL_RGB[ch][i];
    var k = 3 / (w[0] + w[1] + w[2]); // 平均の明るさが1になるよう正規化
    p.spectrum = p.shape.map(function (v) { return v * k; });
    p.tint = w.map(function (v) { return v * k; });
    return p;
  }
  /* プリセットごとの撮影環境の性格。スポットはカードの縁が鋭く暗い領域も
     強く、閃光が最も派手。昼光は縁が柔らかく影も弱く、全体に穏やか。
     夕景は光源配置全体が低く傾き、暖色の分光と中間の鋭さになる。
     motion は光源配置の揺れ幅（ラジアン） */
  var PRESETS = [
    makePreset({ key: 'spot', label: 'スポット', rotX: 0, sharp: 1.0, intensity: 1.12,
      sparkle: 1.15, strip: 1.10, soft: 0.85, shadow: 1.0, motion: 0.040,
      base: [0.020, 0.026, 0.045],
      shape: [0.823, 0.920, 0.977, 1.000, 0.996, 0.971, 0.938, 0.898],
      bgTop: [0.050, 0.064, 0.105], bgBottom: [0.012, 0.015, 0.026],
      haloTint: [1.0, 1.0, 1.0] }),
    makePreset({ key: 'daylight', label: '昼光', rotX: 0.16, sharp: 0.30, intensity: 0.85,
      sparkle: 0.42, strip: 0.62, soft: 2.3, shadow: 0.52, motion: 0.020,
      base: [0.030, 0.042, 0.062],
      shape: [0.999, 1.000, 0.969, 0.917, 0.855, 0.787, 0.728, 0.670],
      bgTop: [0.105, 0.133, 0.190], bgBottom: [0.028, 0.040, 0.064],
      haloTint: [0.92, 1.0, 1.08] }),
    makePreset({ key: 'sunset', label: '夕景', rotX: -0.42, sharp: 0.55, intensity: 1.00,
      sparkle: 0.85, strip: 0.90, soft: 1.35, shadow: 0.82, motion: 0.030,
      base: [0.026, 0.014, 0.010],
      shape: [0.125, 0.218, 0.336, 0.472, 0.618, 0.764, 0.887, 1.000],
      bgTop: [0.098, 0.053, 0.036], bgBottom: [0.020, 0.011, 0.011],
      haloTint: [1.45, 0.65, 0.42] })
  ];
  var ENV_SCALAR_FIELDS = ['rotX', 'sharp', 'intensity', 'sparkle', 'strip', 'soft', 'shadow', 'motion'];
  var ENV_ARRAY_FIELDS = ['spectrum', 'tint', 'base', 'bgTop', 'bgBottom', 'haloTint'];
  function cloneParams(p) {
    var out = {};
    ENV_SCALAR_FIELDS.forEach(function (f) { out[f] = p[f]; });
    ENV_ARRAY_FIELDS.forEach(function (f) { out[f] = p[f].slice(); });
    return out;
  }
  function lerpParams(a, b, t) {
    var out = {};
    ENV_SCALAR_FIELDS.forEach(function (f) { out[f] = a[f] + (b[f] - a[f]) * t; });
    ENV_ARRAY_FIELDS.forEach(function (f) {
      out[f] = a[f].map(function (v, i) { return v + (b[f][i] - v) * t; });
    });
    return out;
  }

  /* ================= 4. 石種パラメータ表 ================= */
  /* 石種パラメータ表。absAlong / absAcross は425〜695nmの8波長における吸収係数で、
     光軸方向と直交方向で変えることで多色性を表す。経路が長いほど
     exp(-係数×距離) でその波長が弱まり、色が深くなる。
     アレキサンドライトも照明ごとの差し替えはせず、単一の吸収曲線と光源の
     分光分布の掛け合わせだけで変色する。
     scatter は内包物の散乱光の [強さ, 色味R, G, B]。内包物レシピは inclusion
     キーで INCLUSION_RECIPES を引く。materialType は材質タイプで、
     透明ファセットと、不透明・半透明のカボション系（遊色、シャトヤンシー、
     シラー、ラブラドル閃光、アステリズム、模様のある不透明石、半透明、
     ガラス質、真珠層）が実装済み。不透明・半透明系は形状が固定され
     （真珠だけ球体、他はカボション）、吸収曲線は代表色と集光の色決めに
     だけ使う。shaderCode が
     シェーダー側の地色・模様・光学効果の分岐を選ぶ。
     causticScale は床の集光模様の強さで、不透明な石ではほぼ消える。 */
  var STONES = [
    { key: 'diamond', materialType: 'faceted-transparent', inclusion: 'diamond', title: 'ダイヤモンド', short: 'ダイヤモンド', menuLabel: 'ダイヤ\u200bモンド',
      accent: '#cfe0f2', accentBg: 'rgba(150,180,215,.26)', dot: '#e8f1fb',
      ior: 2.417, dispersion: 0.044,
      absAlong: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
      absAcross: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
      fluor: [0, 0, 0], gain: 1.00, edge: 0.30, desat: 0.03,
      halo: [0.10, 0.12, 0.17],
      scatter: [0.32, 1.00, 1.00, 1.00],
      specMain: '屈折率 2.417 ／ 分散 0.044 ／ 炭素結晶',
      specNote: '高い屈折率と強いファイア・ごく控えめな雲とピンポイント' },
    { key: 'ruby', materialType: 'faceted-transparent', inclusion: 'ruby', title: 'ルビー', short: 'ルビー',
      accent: '#e58a96', accentBg: 'rgba(176,32,54,.30)', dot: '#d7263d',
      ior: 1.766, dispersion: 0.018,
      absAlong: [1.50, 1.15, 1.45, 1.95, 1.60, 0.42, 0.10, 0.05],
      absAcross: [1.90, 1.55, 1.05, 1.45, 1.30, 0.34, 0.08, 0.05],
      fluor: [0.05, 0, 0], gain: 1.55, edge: 0.22, desat: 0.02,
      halo: [0.17, 0.045, 0.065],
      scatter: [0.55, 1.00, 0.62, 0.66],
      specMain: '屈折率 1.762–1.770 ／ 分散 0.018 ／ コランダム',
      specNote: 'クロムの吸収・ルチル針のシルクと色の濃淡・弱い赤色蛍光' },
    { key: 'sapphire', materialType: 'faceted-transparent', inclusion: 'sapphire', title: 'サファイア', short: 'サファイア',
      accent: '#8fb2ff', accentBg: 'rgba(35,80,190,.32)', dot: '#2456c8',
      ior: 1.766, dispersion: 0.018,
      absAlong: [0.30, 0.10, 0.75, 1.15, 1.45, 1.65, 1.70, 1.60],
      absAcross: [0.42, 0.20, 0.50, 0.85, 1.15, 1.35, 1.50, 1.40],
      fluor: [0, 0, 0], gain: 1.25, edge: 0.22, desat: 0.01,
      halo: [0.035, 0.07, 0.18],
      scatter: [0.40, 0.85, 0.90, 1.00],
      specMain: '屈折率 1.762–1.770 ／ 分散 0.018 ／ コランダム',
      specNote: '鉄とチタンの吸収・成長方向の色帯と細いシルク' },
    { key: 'emerald', materialType: 'faceted-transparent', inclusion: 'emerald', title: 'エメラルド', short: 'エメラルド',
      accent: '#6fe0ae', accentBg: 'rgba(0,140,85,.30)', dot: '#00a86b',
      ior: 1.577, dispersion: 0.014,
      absAlong: [0.90, 0.70, 0.26, 0.36, 0.90, 1.05, 1.00, 0.85],
      absAcross: [1.20, 1.00, 0.34, 0.32, 0.66, 0.85, 0.80, 0.65],
      fluor: [0, 0, 0], gain: 1.30, edge: 0.19, desat: 0.01,
      halo: [0.025, 0.14, 0.075],
      scatter: [0.52, 0.78, 1.00, 0.86],
      specMain: '屈折率 約1.577 ／ 分散 0.014 ／ ベリル',
      specNote: 'クロム／バナジウムの吸収・ジャルダン（雲状内包物と割れ）' },
    { key: 'amethyst', materialType: 'faceted-transparent', inclusion: 'amethyst', title: 'アメジスト', short: 'アメジスト',
      accent: '#c4a1f2', accentBg: 'rgba(125,70,190,.32)', dot: '#8b5cc7',
      ior: 1.544, dispersion: 0.013,
      absAlong: [0.44, 0.38, 0.92, 1.30, 1.12, 0.62, 0.43, 0.38],
      absAcross: [0.52, 0.47, 0.78, 1.10, 0.98, 0.54, 0.37, 0.34],
      fluor: [0, 0, 0], gain: 1.35, edge: 0.18, desat: 0.01,
      halo: [0.09, 0.045, 0.16],
      scatter: [0.40, 0.92, 0.85, 1.00],
      specMain: '屈折率 約1.544 ／ 分散 0.013 ／ 石英',
      specNote: '鉄に由来する紫・紫と無色のゾーニング' },
    { key: 'aquamarine', materialType: 'faceted-transparent', inclusion: 'aquamarine', title: 'アクアマリン', short: 'アクアマリン', menuLabel: 'アクア\u200bマリン',
      accent: '#8fe3f2', accentBg: 'rgba(35,150,180,.28)', dot: '#57c7dd',
      ior: 1.577, dispersion: 0.014,
      absAlong: [0.10, 0.05, 0.10, 0.22, 0.45, 0.65, 0.70, 0.62],
      absAcross: [0.15, 0.12, 0.15, 0.18, 0.27, 0.38, 0.42, 0.40],
      fluor: [0, 0, 0], gain: 1.05, edge: 0.18, desat: 0.01,
      halo: [0.03, 0.11, 0.14],
      scatter: [0.45, 0.85, 0.97, 1.00],
      specMain: '屈折率 約1.577 ／ 分散 0.014 ／ ベリル',
      specNote: '鉄による淡い青・控えめなチューブ状内包物' },
    { key: 'blue-topaz', materialType: 'faceted-transparent', inclusion: 'blue-topaz', title: 'ブルートパーズ', short: 'ブルートパーズ', menuLabel: 'ブルート\u200bパーズ',
      accent: '#7cc7ff', accentBg: 'rgba(20,120,210,.30)', dot: '#1e9be0',
      ior: 1.620, dispersion: 0.014,
      absAlong: [0.16, 0.05, 0.13, 0.30, 0.50, 0.72, 0.76, 0.70],
      absAcross: [0.21, 0.10, 0.18, 0.26, 0.41, 0.59, 0.64, 0.60],
      fluor: [0, 0, 0], gain: 1.10, edge: 0.19, desat: 0.01,
      halo: [0.025, 0.09, 0.18],
      scatter: [0.40, 0.85, 0.93, 1.00],
      specMain: '屈折率 約1.620 ／ 分散 0.014 ／ トパーズ',
      specNote: '澄んだ青・薄いベール状内包物と淡い濃淡' },
    { key: 'garnet', materialType: 'faceted-transparent', inclusion: 'garnet', title: 'ガーネット', short: 'ガーネット',
      accent: '#e08a90', accentBg: 'rgba(150,25,35,.34)', dot: '#8f1d2c',
      ior: 1.790, dispersion: 0.027,
      absAlong: [1.80, 1.60, 1.60, 1.70, 1.20, 0.55, 0.22, 0.18],
      absAcross: [1.80, 1.60, 1.60, 1.70, 1.20, 0.55, 0.22, 0.18],
      fluor: [0, 0, 0], gain: 1.65, edge: 0.23, desat: 0.00,
      halo: [0.16, 0.03, 0.035],
      scatter: [0.38, 1.00, 0.72, 0.48],
      specMain: '屈折率 約1.790 ／ 分散 0.027 ／ アルマンディン',
      specNote: '鉄による深紅・小さな結晶内包物' },
    { key: 'peridot', materialType: 'faceted-transparent', inclusion: 'peridot', title: 'ペリドット', short: 'ペリドット',
      accent: '#c4e37a', accentBg: 'rgba(125,170,35,.30)', dot: '#9acd32',
      ior: 1.654, dispersion: 0.020,
      absAlong: [1.60, 1.20, 0.48, 0.28, 0.28, 0.56, 0.82, 0.86],
      absAcross: [1.42, 1.02, 0.37, 0.21, 0.37, 0.69, 0.95, 0.99],
      fluor: [0, 0, 0], gain: 1.25, edge: 0.20, desat: 0.01,
      halo: [0.09, 0.13, 0.025],
      scatter: [0.55, 0.92, 1.00, 0.80],
      specMain: '屈折率 約1.654 ／ 分散 0.020 ／ オリビン',
      specNote: '鉄による黄緑・リリーパッド状の割れ' },
    { key: 'alexandrite', materialType: 'faceted-transparent', inclusion: 'alexandrite', title: 'アレキサンドライト', short: 'アレキ', menuLabel: 'アレキサン\u200bドライト',
      accent: '#7fd8ba', accentBg: 'rgba(20,150,110,.28)',
      dotGradient: 'linear-gradient(135deg, #1fae7a 0 50%, #c22a52 50% 100%)',
      ior: 1.746, dispersion: 0.015,
      // 青緑（465-505nm）と赤（660-695nm）に透過の窓を持ち、黄色付近（585nm）を
      // 強く吸収する単一の曲線。昼光では青緑の窓、暖色光では赤の窓が勝つ
      absAlong: [1.20, 0.62, 0.18, 1.02, 2.60, 0.62, 0.12, 0.05],
      absAcross: [1.50, 0.82, 0.30, 1.28, 2.60, 0.42, 0.05, 0.02],
      fluor: [0.018, 0, 0.006], gain: 1.35, edge: 0.21, desat: 0.00,
      halo: [0.045, 0.11, 0.075],
      scatter: [0.42, 0.96, 0.92, 0.96],
      specMain: '屈折率 約1.746 ／ 分散 0.015 ／ クリソベリル',
      specNote: '昼光で緑、暖色光で赤〜紫赤・細い針状内包物' },
    { key: 'sphene', materialType: 'faceted-transparent', inclusion: 'sphene', title: 'スフェーン', short: 'スフェーン',
      accent: '#d3dd7e', accentBg: 'rgba(140,160,40,.30)',
      dotGradient: 'linear-gradient(135deg, #d9c84a 0%, #7fa832 55%, #8a6a2a 100%)',
      ior: 1.95, dispersion: 0.051,
      // 青紫（425-465nm）を強く吸収し、黄緑（505-585nm）を通す曲線。
      // 光軸方向は赤（625-695nm）も抑えて緑に寄り、直交方向は黄色
      // （585nm）を通して黄〜茶色に寄るので、経路の向きと長さで
      // 緑・黄緑・黄色・茶色が入れ替わる多色性になる。
      // 分散0.051はダイヤモンド（0.044）より強く、虹色のファイアが派手に出る
      absAlong: [1.50, 1.20, 0.38, 0.16, 0.32, 0.80, 0.95, 1.00],
      absAcross: [1.85, 1.55, 0.58, 0.34, 0.22, 0.38, 0.46, 0.55],
      fluor: [0, 0, 0], gain: 1.20, edge: 0.26, desat: 0.00,
      halo: [0.11, 0.13, 0.03],
      scatter: [0.42, 0.98, 1.00, 0.78],
      specMain: '屈折率 約1.95 ／ 分散 0.051 ／ チタナイト',
      specNote: 'ダイヤモンドを超える分散・双晶の薄層と色ムラ' },
    { key: 'opal', materialType: 'play-of-color', title: 'オパール', short: 'オパール',
      accent: '#bfe3d8', accentBg: 'rgba(90,170,160,.30)',
      dotGradient: 'linear-gradient(135deg, #f4f1e6 0%, #a8d8c8 30%, #7fb2e0 55%, #e88a6a 80%, #f2d492 100%)',
      ior: 1.45, dispersion: 0.010,
      absAlong: [0.22, 0.16, 0.12, 0.10, 0.10, 0.12, 0.14, 0.16],
      absAcross: [0.22, 0.16, 0.12, 0.10, 0.10, 0.12, 0.14, 0.16],
      fluor: [0, 0, 0], gain: 1.00, edge: 0.00, desat: 0.00,
      halo: [0.085, 0.10, 0.12],
      scatter: [0.60, 0.95, 1.00, 1.00], causticScale: 0.06,
      formNote: '遊色',
      specMain: '屈折率 約1.45 ／ 遊色 ／ 含水シリカ',
      specNote: '乳白色の地に、角度と光で移る赤・緑・青・橙の遊色' },
    { key: 'cats-eye', materialType: 'chatoyant', title: 'クリソベリル・キャッツアイ',
      short: 'キャッツアイ', menuLabel: 'キャッツ\u200bアイ',
      accent: '#e3c878', accentBg: 'rgba(180,140,40,.32)',
      dotGradient: 'linear-gradient(90deg, #7a5c1a 0%, #c9a83e 42%, #fff3c4 50%, #c9a83e 58%, #7a5c1a 100%)',
      ior: 1.75, dispersion: 0.015,
      absAlong: [1.10, 0.80, 0.45, 0.28, 0.30, 0.48, 0.62, 0.70],
      absAcross: [1.10, 0.80, 0.45, 0.28, 0.30, 0.48, 0.62, 0.70],
      fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
      halo: [0.14, 0.11, 0.03],
      scatter: [0.55, 1.00, 0.92, 0.70], causticScale: 0.08,
      formNote: 'シャトヤンシー',
      specMain: '屈折率 約1.75 ／ シャトヤンシー ／ クリソベリル',
      specNote: '蜂蜜色の地に一本の光の帯・揺れと光で帯が移動' },
    { key: 'moonstone', materialType: 'adularescent', shaderCode: 3, group: 'opaque',
      title: 'ムーンストーン', short: 'ムーンストーン', menuLabel: 'ムーン\u200bストーン',
      accent: '#bcd4f2', accentBg: 'rgba(110,150,210,.30)',
      dotGradient: 'radial-gradient(circle at 38% 34%, #ffffff 0%, #bcd8ff 42%, #7e93b8 100%)',
      ior: 1.52, dispersion: 0.012,
      absAlong: [0.30, 0.20, 0.14, 0.12, 0.14, 0.18, 0.22, 0.26],
      absAcross: [0.30, 0.20, 0.14, 0.12, 0.14, 0.18, 0.22, 0.26],
      fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
      halo: [0.07, 0.09, 0.15],
      scatter: [0.60, 0.90, 0.95, 1.00], causticScale: 0.10,
      formNote: 'シラー', fireLabel: 'シラー', inclLabel: '曇り',
      specMain: '屈折率 約1.52 ／ シラー ／ 長石',
      specNote: '乳白色の地の内部から青白い光が浮かび、傾きで移る' },
    { key: 'labradorite', materialType: 'labradorescent', shaderCode: 4, group: 'opaque',
      title: 'ラブラドライト', short: 'ラブラドライト', menuLabel: 'ラブラ\u200bドライト',
      accent: '#7fd8c8', accentBg: 'rgba(30,140,150,.32)',
      dotGradient: 'linear-gradient(135deg, #2a3444 0%, #1450c8 38%, #0aa88a 68%, #d8a028 100%)',
      ior: 1.56, dispersion: 0.012,
      absAlong: [0.55, 0.42, 0.34, 0.36, 0.44, 0.52, 0.58, 0.62],
      absAcross: [0.55, 0.42, 0.34, 0.36, 0.44, 0.52, 0.58, 0.62],
      fluor: [0, 0, 0], gain: 1.10, edge: 0.00, desat: 0.00,
      halo: [0.03, 0.09, 0.12],
      scatter: [0.45, 0.85, 0.95, 1.00], causticScale: 0.05,
      formNote: 'ラブラドル閃光', fireLabel: '閃光', inclLabel: 'ドメイン',
      specMain: '屈折率 約1.56 ／ ラブラドレッセンス ／ 長石',
      specNote: '暗い地に青・緑・金の閃光が面で現れては消える' },
    { key: 'star-sapphire', materialType: 'asterism', shaderCode: 5, group: 'opaque',
      title: 'スターサファイア', short: 'スターサファイア', menuLabel: 'スター\u200bサファイア',
      accent: '#93aef2', accentBg: 'rgba(40,70,190,.34)',
      dotGradient: 'radial-gradient(circle at 50% 42%, #e8eeff 0%, #3a5fd0 34%, #10205e 100%)',
      ior: 1.766, dispersion: 0.018,
      absAlong: [0.34, 0.14, 0.78, 1.18, 1.48, 1.68, 1.72, 1.62],
      absAcross: [0.46, 0.24, 0.54, 0.88, 1.18, 1.38, 1.52, 1.42],
      fluor: [0, 0, 0], gain: 1.12, edge: 0.00, desat: 0.00,
      halo: [0.035, 0.07, 0.18],
      scatter: [0.50, 0.85, 0.90, 1.00], causticScale: 0.06,
      formNote: 'アステリズム', fireLabel: '星', inclLabel: 'シルク',
      specMain: '屈折率 約1.766 ／ アステリズム ／ コランダム',
      specNote: '深い青の地に6条の光の帯が交差し、光と揺れで星が移る' },
    { key: 'tiger-eye', materialType: 'chatoyant', shaderCode: 6, group: 'opaque',
      title: 'タイガーアイ', short: 'タイガーアイ', menuLabel: 'タイガー\u200bアイ',
      accent: '#e0b96a', accentBg: 'rgba(170,115,30,.34)',
      dotGradient: 'repeating-linear-gradient(90deg, #4a2c08 0 18%, #c89030 18% 38%, #7a4c10 38% 55%, #e8b84a 55% 72%, #4a2c08 72% 100%)',
      ior: 1.54, dispersion: 0.013,
      absAlong: [1.30, 1.00, 0.62, 0.42, 0.40, 0.55, 0.72, 0.82],
      absAcross: [1.30, 1.00, 0.62, 0.42, 0.40, 0.55, 0.72, 0.82],
      fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
      halo: [0.15, 0.10, 0.03],
      scatter: [0.50, 1.00, 0.88, 0.62], causticScale: 0.05,
      formNote: 'シャトヤンシー', fireLabel: '帯の強さ', inclLabel: '縞',
      specMain: '屈折率 約1.54 ／ シャトヤンシー ／ 石英',
      specNote: '金褐色の縞の上を一本の光の帯が横へ移る' },
    { key: 'turquoise', materialType: 'opaque-pattern', shaderCode: 7, group: 'opaque',
      title: 'ターコイズ', short: 'ターコイズ',
      accent: '#6fe0d4', accentBg: 'rgba(20,150,150,.32)',
      dotGradient: 'linear-gradient(135deg, #35c8bc 0%, #1a9a94 55%, #6a4c28 82%, #2ab8a8 100%)',
      ior: 1.62, dispersion: 0.012,
      absAlong: [0.85, 0.42, 0.20, 0.24, 0.55, 0.90, 1.05, 1.10],
      absAcross: [0.85, 0.42, 0.20, 0.24, 0.55, 0.90, 1.05, 1.10],
      fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
      halo: [0.03, 0.13, 0.12],
      scatter: [0.50, 0.85, 1.00, 0.95], causticScale: 0.04,
      formNote: 'マトリックス', fireLabel: '光沢', inclLabel: 'マトリックス',
      specMain: '屈折率 約1.62 ／ 不透明 ／ 含水リン酸塩',
      specNote: '青緑の地に茶色のマトリックス（母岩の脈）が走る' },
    { key: 'lapis-lazuli', materialType: 'opaque-pattern', shaderCode: 8, group: 'opaque',
      title: 'ラピスラズリ', short: 'ラピスラズリ', menuLabel: 'ラピス\u200bラズリ',
      accent: '#8aa8f2', accentBg: 'rgba(30,55,180,.36)',
      dotGradient: 'radial-gradient(circle at 68% 30%, #e8c85a 0 6%, transparent 7%), linear-gradient(135deg, #1a3aa8 0%, #0e1e6e 100%)',
      ior: 1.50, dispersion: 0.012,
      absAlong: [0.55, 0.22, 0.45, 0.95, 1.45, 1.70, 1.75, 1.65],
      absAcross: [0.55, 0.22, 0.45, 0.95, 1.45, 1.70, 1.75, 1.65],
      fluor: [0, 0, 0], gain: 1.12, edge: 0.00, desat: 0.00,
      halo: [0.03, 0.05, 0.17],
      scatter: [0.45, 0.85, 0.90, 1.00], causticScale: 0.04,
      formNote: 'パイライト粒', fireLabel: '粒の輝き', inclLabel: '斑と粒',
      specMain: '屈折率 約1.50 ／ 不透明 ／ ラズライト主体の岩石',
      specNote: '深い青に金色のパイライト粒と白い方解石の斑' },
    { key: 'malachite', materialType: 'opaque-pattern', shaderCode: 9, group: 'opaque',
      title: 'マラカイト', short: 'マラカイト',
      accent: '#6fe0a0', accentBg: 'rgba(15,140,75,.34)',
      dotGradient: 'repeating-radial-gradient(circle at 42% 40%, #0a5a30 0 14%, #1fae62 14% 28%, #063d20 28% 42%, #35c878 42% 56%)',
      ior: 1.66, dispersion: 0.014,
      absAlong: [1.10, 0.72, 0.30, 0.34, 0.80, 1.15, 1.25, 1.20],
      absAcross: [1.10, 0.72, 0.30, 0.34, 0.80, 1.15, 1.25, 1.20],
      fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
      halo: [0.02, 0.14, 0.07],
      scatter: [0.48, 0.82, 1.00, 0.86], causticScale: 0.04,
      formNote: '縞模様', fireLabel: '光沢', inclLabel: '縞',
      specMain: '屈折率 約1.66 ／ 不透明 ／ 銅の炭酸塩',
      specNote: '緑の濃淡が同心円状・波状の縞を描く' },
    { key: 'jade', materialType: 'translucent', shaderCode: 10, group: 'opaque',
      title: '翡翠', short: '翡翠',
      accent: '#7fe0b0', accentBg: 'rgba(25,150,95,.32)',
      dotGradient: 'linear-gradient(135deg, #a8d8b8 0%, #2a9a62 52%, #0e5a38 100%)',
      ior: 1.66, dispersion: 0.013,
      absAlong: [0.80, 0.52, 0.24, 0.30, 0.68, 0.95, 1.02, 0.95],
      absAcross: [0.80, 0.52, 0.24, 0.30, 0.68, 0.95, 1.02, 0.95],
      fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
      halo: [0.03, 0.13, 0.07],
      scatter: [0.58, 0.85, 1.00, 0.88], causticScale: 0.10,
      formNote: '半透明', fireLabel: '透け感', inclLabel: '濃淡',
      specMain: '屈折率 約1.66 ／ 半透明 ／ ジェダイト',
      specNote: '緑の濃淡と白い雲状の斑・厚い所ほど光が透ける' },
    { key: 'obsidian', materialType: 'vitreous', shaderCode: 11, group: 'opaque',
      title: '黒曜石', short: '黒曜石',
      accent: '#b8c0cc', accentBg: 'rgba(90,100,115,.36)',
      dotGradient: 'linear-gradient(135deg, #565e6a 0%, #101216 42%, #000000 100%)',
      ior: 1.49, dispersion: 0.012,
      absAlong: [1.80, 1.75, 1.70, 1.70, 1.72, 1.75, 1.78, 1.80],
      absAcross: [1.80, 1.75, 1.70, 1.70, 1.72, 1.75, 1.78, 1.80],
      fluor: [0, 0, 0], gain: 1.00, edge: 0.00, desat: 0.00,
      halo: [0.05, 0.055, 0.07],
      scatter: [0.30, 0.95, 0.97, 1.00], causticScale: 0.03,
      formNote: 'ガラス光沢', fireLabel: '反射', inclLabel: '流紋',
      specMain: '屈折率 約1.49 ／ ガラス質 ／ 火山ガラス',
      specNote: '黒いガラス光沢と弱い流紋状の縞・環境の照り返し' },
    { key: 'pearl', materialType: 'nacreous', shaderCode: 12, group: 'opaque',
      title: '真珠', short: '真珠',
      accent: '#f0d8e2', accentBg: 'rgba(190,140,165,.30)',
      dotGradient: 'radial-gradient(circle at 36% 32%, #ffffff 0%, #f2e2da 38%, #d8c8e2 72%, #a8c8d8 100%)',
      ior: 1.53, dispersion: 0.012,
      absAlong: [0.20, 0.15, 0.11, 0.10, 0.11, 0.14, 0.17, 0.20],
      absAcross: [0.20, 0.15, 0.11, 0.10, 0.11, 0.14, 0.17, 0.20],
      fluor: [0, 0, 0], gain: 1.02, edge: 0.00, desat: 0.00,
      halo: [0.11, 0.09, 0.11],
      scatter: [0.62, 1.00, 0.96, 0.94], causticScale: 0.02,
      formNote: '真珠光沢', fireLabel: '干渉', inclLabel: '色ムラ',
      specMain: '屈折率 約1.53 ／ 真珠層の干渉 ／ アラゴナイト',
      specNote: '柔らかい虹色のオリエントと面で光る真珠光沢' },
    // カスタム枠：既存23種とは別の組み合わせ専用の枠。ここにある値は
    // 既定の組み合わせ（ダイヤモンド＋ラウンド＋遊色）の表示用で、実際の
    // 描画パラメータはインスタンスごとの設定から組み立て直す
    { key: 'custom', materialType: 'custom', shaderCode: 20, group: 'custom',
      title: 'カスタム', short: 'カスタム',
      accent: '#d8c8f2', accentBg: 'rgba(150,120,210,.30)',
      dotGradient: 'linear-gradient(135deg, #e88a6a 0%, #f2d492 22%, #7fe0b0 45%, #57c7dd 68%, #b48ae0 100%)',
      ior: 2.417, dispersion: 0.044,
      absAlong: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
      absAcross: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
      fluor: [0, 0, 0], gain: 1.00, edge: 0.30, desat: 0.03,
      halo: [0.10, 0.12, 0.17],
      scatter: [0.32, 1.00, 1.00, 1.00], causticScale: 1.0,
      formNote: '組み合わせ', fireLabel: '効果の強さ', inclLabel: '模様の量',
      specMain: 'ベース・形状・効果・模様を組み合わせ',
      specNote: 'パラメータを切り替えて様々な石を作れる枠' }

  ];
  /* 石種の分類と材質コードの既定値。group はUIの「透明系／不透明・半透明系」
     の振り分け、shaderCode はシェーダーの uMaterial（0=透明ファセット、
     1=遊色、2=キャッツアイ、3以降=不透明・半透明系の各効果） */
  var MATERIAL_CODE = {
    'faceted-transparent': 0, 'play-of-color': 1, 'chatoyant': 2,
    'adularescent': 3, 'labradorescent': 4, 'asterism': 5,
    'opaque-pattern': 7, 'translucent': 10, 'vitreous': 11, 'nacreous': 12,
    'custom': 20
  };
  STONES.forEach(function (stone) {
    stone.materialType = stone.materialType || 'faceted-transparent';
    if (stone.shaderCode === undefined) {
      stone.shaderCode = MATERIAL_CODE[stone.materialType] || 0;
    }
    stone.group = stone.group
      || (stone.materialType === 'faceted-transparent' ? 'transparent' : 'opaque');
  });

  /* ---------- カスタム枠のカタログと設定 ---------- */
  var CUSTOM_EFFECTS = [
    { key: 'opal', label: '遊色パッチ' },
    { key: 'band', label: '光の帯' },
    { key: 'schiller', label: 'シラー' },
    { key: 'flash', label: '閃光' },
    { key: 'star', label: 'スター' },
    { key: 'pearl', label: '真珠干渉' }
  ];
  var CUSTOM_PATTERNS = [
    { key: 'none', label: 'なし', code: 0 },
    { key: 'cloud', label: '雲', code: 1 },
    { key: 'silk', label: 'シルク', code: 2 },
    { key: 'tubes', label: 'チューブ', code: 3 },
    { key: 'matrix', label: 'マトリックス', code: 4 },
    { key: 'stripes', label: '縞', code: 5 },
    { key: 'pyrite', label: 'パイライト粒', code: 6 },
    { key: 'specks', label: 'ピンポイント', code: 7 }
  ];
  // 色味プリセット：透明ベースでは吸収曲線（abs）を寄せ、不透明ベースでは
  // 地の色へ rgb を掛ける。どちらでも「その色味の石」として見えるようにする
  var CUSTOM_TINTS = [
    { key: 'none', label: 'ベースのまま', rgb: [1, 1, 1], amt: 0, abs: null },
    { key: 'clear', label: '無色', rgb: [1.05, 1.05, 1.08], amt: 0.55,
      abs: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03] },
    { key: 'red', label: '赤', rgb: [1.25, 0.28, 0.34], amt: 0.72,
      abs: [1.50, 1.15, 1.45, 1.95, 1.60, 0.42, 0.10, 0.05] },
    { key: 'blue', label: '青', rgb: [0.30, 0.52, 1.30], amt: 0.72,
      abs: [0.30, 0.10, 0.75, 1.15, 1.45, 1.65, 1.70, 1.60] },
    { key: 'green', label: '緑', rgb: [0.30, 1.15, 0.55], amt: 0.72,
      abs: [0.90, 0.70, 0.26, 0.36, 0.90, 1.05, 1.00, 0.85] },
    { key: 'purple', label: '紫', rgb: [0.72, 0.38, 1.20], amt: 0.72,
      abs: [0.44, 0.38, 0.92, 1.30, 1.12, 0.62, 0.43, 0.38] },
    { key: 'yellow', label: '黄', rgb: [1.25, 1.02, 0.30], amt: 0.68,
      abs: [1.40, 1.00, 0.45, 0.18, 0.15, 0.25, 0.40, 0.50] },
    { key: 'pink', label: '桃', rgb: [1.25, 0.58, 0.72], amt: 0.68,
      abs: [0.50, 0.35, 0.70, 1.00, 0.75, 0.25, 0.12, 0.10] },
    { key: 'black', label: '黒', rgb: [0.16, 0.16, 0.19], amt: 0.85,
      abs: [1.80, 1.75, 1.70, 1.70, 1.72, 1.75, 1.78, 1.80] }
  ];
  function customCatalogEntry(list, key, what) {
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    throw new Error('未知の' + what + 'です: ' + key);
  }
  function baseStoneOf(key) {
    for (var i = 0; i < STONES.length; i++) {
      if (STONES[i].key === key && key !== 'custom') return STONES[i];
    }
    throw new Error('未知のベース石です: ' + key);
  }
  function defaultCustomConfig() {
    var base = baseStoneOf('diamond');
    return { base: 'diamond', shape: 'round', effects: ['opal'],
             pattern: 'none', tint: 'none', hue: 0,
             ior: base.ior, dispersion: base.dispersion };
  }
  // 設定の正規化。partial の指定だけを prev へ重ねる。ベース石を変えて
  // 屈折率・分散の指定が無ければ、新しいベースの値へ戻す
  function normalizeCustom(partial, prev) {
    var input = partial || {};
    var cfg = {
      base: prev.base, shape: prev.shape, effects: prev.effects.slice(),
      pattern: prev.pattern, tint: prev.tint, hue: prev.hue,
      ior: prev.ior, dispersion: prev.dispersion
    };
    var baseKey = input.base !== undefined ? input.base
      : input.baseStone !== undefined ? input.baseStone
      : input.stone !== undefined ? input.stone : undefined;
    if (baseKey !== undefined) cfg.base = baseStoneOf(baseKey).key;
    var shapeKey = input.shape !== undefined ? input.shape
      : input.cut !== undefined ? input.cut : undefined;
    if (shapeKey !== undefined) {
      var found = false;
      CUTS.forEach(function (c) { if (c.key === shapeKey) found = true; });
      if (!found) throw new Error('未知の形状です: ' + shapeKey);
      cfg.shape = shapeKey;
    }
    var effectsIn = input.effects !== undefined ? input.effects
      : input.effect !== undefined ? input.effect : undefined;
    if (effectsIn !== undefined) {
      var list = [];
      if (typeof effectsIn === 'string') list = effectsIn === 'none' ? [] : [effectsIn];
      else if (Array.isArray(effectsIn)) list = effectsIn.slice();
      else if (effectsIn && typeof effectsIn === 'object') {
        Object.keys(effectsIn).forEach(function (k) { if (effectsIn[k]) list.push(k); });
      }
      cfg.effects = [];
      list.forEach(function (k) {
        if (k === 'none') return;
        customCatalogEntry(CUSTOM_EFFECTS, k, '光学効果');
        if (cfg.effects.indexOf(k) < 0) cfg.effects.push(k);
      });
    }
    if (input.pattern !== undefined) {
      cfg.pattern = customCatalogEntry(CUSTOM_PATTERNS, input.pattern, '模様').key;
    }
    var tintKey = input.tint !== undefined ? input.tint
      : input.colorPreset !== undefined ? input.colorPreset : undefined;
    if (tintKey !== undefined) {
      cfg.tint = customCatalogEntry(CUSTOM_TINTS, tintKey, '色味').key;
    }
    var hueIn = input.hue !== undefined ? input.hue : input.hueShift;
    if (hueIn !== undefined) {
      var hue = numOr(hueIn, cfg.hue);
      cfg.hue = ((hue + 180) % 360 + 360) % 360 - 180;
    }
    var base = baseStoneOf(cfg.base);
    if (input.ior !== undefined) cfg.ior = Math.min(3.0, Math.max(1.0, numOr(input.ior, cfg.ior)));
    else if (baseKey !== undefined) cfg.ior = base.ior;
    if (input.dispersion !== undefined) {
      cfg.dispersion = Math.min(0.12, Math.max(0, numOr(input.dispersion, cfg.dispersion)));
    } else if (baseKey !== undefined) cfg.dispersion = base.dispersion;
    return cfg;
  }
  function copyCustomConfig(cfg) {
    return { base: cfg.base, shape: cfg.shape, effects: cfg.effects.slice(),
             pattern: cfg.pattern, tint: cfg.tint, hue: cfg.hue,
             ior: cfg.ior, dispersion: cfg.dispersion };
  }
  // 設定から描画用の石定義を組み立てる。ベース石の土台（吸収曲線・蛍光・
  // 散乱・ハロー等）を引き継ぎ、屈折率・分散・色味・模様レシピを上書きする
  function buildCustomStone(cfg) {
    var base = baseStoneOf(cfg.base);
    var tint = customCatalogEntry(CUSTOM_TINTS, cfg.tint, '色味');
    var transparent = base.materialType === 'faceted-transparent';
    function blendAbs(abs) {
      if (!tint.abs || !transparent) return abs.slice();
      return abs.map(function (v, i) { return v * 0.12 + tint.abs[i] * 0.88; });
    }
    var faceted = cfg.shape !== 'cabochon' && cfg.shape !== 'sphere';
    return {
      key: 'custom', materialType: 'custom', shaderCode: 20, group: 'custom',
      baseKey: base.key, baseMaterialType: base.materialType,
      baseShaderCode: base.shaderCode, custom: copyCustomConfig(cfg),
      title: 'カスタム', short: 'カスタム',
      accent: base.accent, accentBg: base.accentBg,
      dot: base.dot, dotGradient: base.dotGradient,
      inclusion: 'custom-' + cfg.pattern,
      ior: cfg.ior, dispersion: cfg.dispersion,
      absAlong: blendAbs(base.absAlong), absAcross: blendAbs(base.absAcross),
      fluor: base.fluor.slice(),
      gain: base.gain, edge: faceted ? Math.max(base.edge, 0.20) : 0,
      desat: base.desat, halo: base.halo.slice(), scatter: base.scatter.slice(),
      causticScale: transparent
        ? (base.causticScale === undefined ? 1.0 : base.causticScale)
        : (base.causticScale === undefined ? 0.08 : base.causticScale),
      formNote: '組み合わせ', fireLabel: '効果の強さ', inclLabel: '模様の量',
      specMain: 'ベース ' + base.title + ' ／ 屈折率 ' + cfg.ior.toFixed(3)
        + ' ／ 分散 ' + cfg.dispersion.toFixed(3),
      specNote: 'カスタムの組み合わせ'
    };
  }

  /* ================= 5. 個体差 ================= */
  /* 個体差：シードから内包物場の向き・ずれ、色の濃さ、内包物の量を決める。
     開くたびに違う個体になり、「新しい個体」でも入れ替わる。石種の性格
     （内包物の配合や吸収曲線）は変えないので、同じ石種の別個体として見える */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeIndividualFromId(id) {
    var rng = mulberry32(id * 2654435761);
    var yaw = rng() * Math.PI * 2;
    var tilt = (rng() - 0.5) * 0.55;
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cx = Math.cos(tilt), sx = Math.sin(tilt);
    return {
      id: id,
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
  function makeIndividual(prevId) {
    var id = Math.floor(Math.random() * 9000) + 1000;
    if (id === prevId) id = id >= 9999 ? 1000 : id + 1;
    return makeIndividualFromId(id);
  }

  /* ---------- 材質タイプ ----------
     status が 'planned' の材質は予約だけで、石種に指定して描画しようと
     するとエラーになる。geometry はその材質が要求する形状で、
     'cabochon' / 'sphere' の材質（不透明・半透明の全材質）はカット指定に
     よらず固定形状で描かれる（真珠だけ球体）。描画の分岐は石種定義の
     shaderCode が決める */
  var MATERIAL_TYPES = {
    'faceted-transparent': { key: 'faceted-transparent', label: '透明ファセット',
      status: 'implemented', geometry: 'faceted', shading: 'spectral-raytrace' },
    'play-of-color': { key: 'play-of-color', label: '遊色（オパール等）',
      status: 'implemented', geometry: 'cabochon', shading: 'play-of-color' },
    'chatoyant': { key: 'chatoyant', label: 'シャトヤンシー（キャッツアイ等）',
      status: 'implemented', geometry: 'cabochon', shading: 'chatoyant' },
    'adularescent': { key: 'adularescent', label: 'シラー（ムーンストーン等）',
      status: 'implemented', geometry: 'cabochon', shading: 'adularescence' },
    'labradorescent': { key: 'labradorescent', label: 'ラブラドル閃光',
      status: 'implemented', geometry: 'cabochon', shading: 'labradorescence' },
    'asterism': { key: 'asterism', label: 'アステリズム（スター等）',
      status: 'implemented', geometry: 'cabochon', shading: 'asterism' },
    'opaque-pattern': { key: 'opaque-pattern', label: '模様のある不透明石',
      status: 'implemented', geometry: 'cabochon', shading: 'patterned-opaque' },
    'translucent': { key: 'translucent', label: '半透明（翡翠等）',
      status: 'implemented', geometry: 'cabochon', shading: 'subsurface' },
    'vitreous': { key: 'vitreous', label: 'ガラス質（黒曜石等）',
      status: 'implemented', geometry: 'cabochon', shading: 'vitreous' },
    'nacreous': { key: 'nacreous', label: '真珠層の干渉（真珠等）',
      status: 'implemented', geometry: 'sphere', shading: 'nacreous' },
    'custom': { key: 'custom', label: 'カスタム（ベース＋模様＋効果の層）',
      status: 'implemented', geometry: 'custom', shading: 'layered-custom' }
  };
  function registerMaterialType(def) {
    if (!def || !def.key) throw new Error('材質タイプには key が必要です');
    MATERIAL_TYPES[def.key] = def;
    return def;
  }

  /* 内包物レシピ表：inclBody が inclField の本体（吸収・散乱・色素濃度）、
     crackBody が crackPlanes の本体（割れ面の鏡面反射）。
     石種定義の inclusion キーで引くので、石種とレシピは独立に増やせる */
  var INCLUSION_RECIPES = {};
  ['diamond', 'ruby', 'sapphire', 'emerald', 'amethyst', 'aquamarine',
   'blue-topaz', 'garnet', 'peridot', 'alexandrite', 'sphene'
  ].forEach(function (key, i) {
    INCLUSION_RECIPES[key] = { inclBody: INCL_BODIES[i], crackBody: CRACK_BODIES[i] };
  });
  function registerInclusionRecipe(key, recipe) {
    if (!key || !recipe || !recipe.inclBody || !recipe.crackBody) {
      throw new Error('内包物レシピには inclBody と crackBody が必要です');
    }
    INCLUSION_RECIPES[key] = recipe;
    return recipe;
  }
  // カスタムの模様レシピ：透明ベースでは内部の場として積分され、不透明
  // ベースではシェーダーの模様層が同じ模様を表面へ重ねる。既存石の
  // 内包物（エメラルドの雲、ルビーのシルク、アクアマリンのチューブ等）
  // の配合を流用している
  INCLUSION_RECIPES['custom-none'] = {
    inclBody: 'return vec3(0.0, 0.0, 1.0);', crackBody: '' };
  INCLUSION_RECIPES['custom-cloud'] = {
    inclBody: `float c = cloud(p, 1.7, 1.7, 0.48, 0.82);
     float c2 = cloud(p, 2.9, 9.3, 0.56, 0.88);
     float conc = 0.82 + 0.36 * smoothstep(0.30, 0.74, fbm(p * 1.5 + 4.0));
     return vec3(0.40 * c + 0.15 * c2, 0.56 * c + 0.20 * c2, conc);`,
    crackBody: `testCrack(aSeed, bSeed, normalize(vec3(0.55, 0.75, 0.36)), 0.12,
               vec3(0.0), 0.95, 0.40);` };
  INCLUSION_RECIPES['custom-silk'] = {
    inclBody: `float s = silk(p, 5.0);
     float w = veil(p, 6.4);
     return vec3(0.07 * s + 0.04 * w, 0.68 * s + 0.16 * w,
                 0.86 + 0.28 * smoothstep(0.32, 0.74, fbm(p * 1.8 + 7.0)));`,
    crackBody: '' };
  INCLUSION_RECIPES['custom-tubes'] = {
    inclBody: `float t = tubes(p, 5.2);
     return vec3(0.14 * t, 0.50 * t,
                 0.84 + 0.32 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 6.0)));`,
    crackBody: '' };
  INCLUSION_RECIPES['custom-matrix'] = {
    inclBody: `float mx = pow(ridged(p * 2.3 + (fbm(p * 1.7) - 0.5)), 7.0);
     return vec3(0.85 * mx, 0.18 * mx,
                 0.88 + 0.24 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 11.0)));`,
    crackBody: '' };
  INCLUSION_RECIPES['custom-stripes'] = {
    inclBody: `float warp = (fbm(p * 1.9 + 2.2) - 0.5) * 4.2;
     float bands = 0.5 + 0.5 * sin(p.z * 10.0 + p.x * 1.4 + warp);
     float conc = 0.45 + 0.95 * smoothstep(0.15, 0.85, bands);
     return vec3(0.05 * bands, 0.10 * bands, conc);`,
    crackBody: '' };
  INCLUSION_RECIPES['custom-pyrite'] = {
    inclBody: `float sp = specks(p, 6.5, 0.74, 0.94);
     return vec3(0.90 * sp, 0.30 * sp,
                 0.88 + 0.24 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 13.0)));`,
    crackBody: '' };
  INCLUSION_RECIPES['custom-specks'] = {
    inclBody: `float sp = specks(p, 3.1, 0.66, 0.92);
     float c = cloud(p, 1.5, 3.1, 0.54, 0.86);
     return vec3(0.85 * sp + 0.14 * c, 0.26 * sp + 0.14 * c,
                 0.88 + 0.24 * smoothstep(0.32, 0.72, fbm(p * 1.4 + 8.0)));`,
    crackBody: '' };
  // カスタム描画用レシピ：模様ごとの配合（上の custom-* と同じ内容）を
  // uCustomPattern の uniform 分岐で1本にまとめたもの。カスタムは
  // 実機GPUではベース石・模様・効果の組み合わせによらず単一プログラムで描くので、
  // 組み合わせを切り替えても再コンパイルが起きず、uniform の差し替え
  // だけで即座に応答する（組み合わせごとにコンパイルしていた頃は、
  // ソフトウェア描画環境で切り替えが長時間メインスレッドを塞いだ）
  var CUSTOM_UNIFIED_RECIPE = {
    inclBody: `
     if(uCustomPattern < 0.5){ return vec3(0.0, 0.0, 1.0); }
     else if(uCustomPattern < 1.5){
       float c = cloud(p, 1.7, 1.7, 0.48, 0.82);
       float c2 = cloud(p, 2.9, 9.3, 0.56, 0.88);
       float conc = 0.82 + 0.36 * smoothstep(0.30, 0.74, fbm(p * 1.5 + 4.0));
       return vec3(0.40 * c + 0.15 * c2, 0.56 * c + 0.20 * c2, conc); }
     else if(uCustomPattern < 2.5){
       float s = silk(p, 5.0);
       float w = veil(p, 6.4);
       return vec3(0.07 * s + 0.04 * w, 0.68 * s + 0.16 * w,
                   0.86 + 0.28 * smoothstep(0.32, 0.74, fbm(p * 1.8 + 7.0))); }
     else if(uCustomPattern < 3.5){
       float t = tubes(p, 5.2);
       return vec3(0.14 * t, 0.50 * t,
                   0.84 + 0.32 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 6.0))); }
     else if(uCustomPattern < 4.5){
       float mx = pow(ridged(p * 2.3 + (fbm(p * 1.7) - 0.5)), 7.0);
       return vec3(0.85 * mx, 0.18 * mx,
                   0.88 + 0.24 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 11.0))); }
     else if(uCustomPattern < 5.5){
       float warp = (fbm(p * 1.9 + 2.2) - 0.5) * 4.2;
       float bands = 0.5 + 0.5 * sin(p.z * 10.0 + p.x * 1.4 + warp);
       float conc = 0.45 + 0.95 * smoothstep(0.15, 0.85, bands);
       return vec3(0.05 * bands, 0.10 * bands, conc); }
     else if(uCustomPattern < 6.5){
       float sp = specks(p, 6.5, 0.74, 0.94);
       return vec3(0.90 * sp, 0.30 * sp,
                   0.88 + 0.24 * smoothstep(0.32, 0.72, fbm(p * 1.5 + 13.0))); }
     else {
       float sp = specks(p, 3.1, 0.66, 0.92);
       float c = cloud(p, 1.5, 3.1, 0.54, 0.86);
       return vec3(0.85 * sp + 0.14 * c, 0.26 * sp + 0.14 * c,
                   0.88 + 0.24 * smoothstep(0.32, 0.72, fbm(p * 1.4 + 8.0))); }`,
    crackBody: `if(uCustomPattern > 0.5 && uCustomPattern < 1.5){
       testCrack(aSeed, bSeed, normalize(vec3(0.55, 0.75, 0.36)), 0.12,
                 vec3(0.0), 0.95, 0.40); }` };

  function registerStone(def) {
    if (!def || !def.key) throw new Error('石種定義には key が必要です');
    def.materialType = def.materialType || 'faceted-transparent';
    if (!MATERIAL_TYPES[def.materialType]) {
      throw new Error('未知の材質タイプです: ' + def.materialType);
    }
    if (def.materialType === 'faceted-transparent') {
      if (!def.absAlong || def.absAlong.length !== 8 ||
          !def.absAcross || def.absAcross.length !== 8) {
        throw new Error('透明ファセットの石種には8波長の吸収曲線が必要です');
      }
      if (!INCLUSION_RECIPES[def.inclusion || def.key]) {
        throw new Error('内包物レシピがありません: ' + (def.inclusion || def.key));
      }
    }
    // 不透明・半透明系の材質は吸収曲線や内包物レシピなしでも登録できる。
    // 描画側が参照する項目には既定値を補う
    if (def.shaderCode === undefined) {
      def.shaderCode = MATERIAL_CODE[def.materialType] || 0;
    }
    def.group = def.group
      || (def.materialType === 'faceted-transparent' ? 'transparent' : 'opaque');
    def.ior = def.ior || 1.50;
    def.dispersion = def.dispersion || 0.010;
    def.absAlong = def.absAlong || [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2];
    def.absAcross = def.absAcross || def.absAlong.slice();
    def.fluor = def.fluor || [0, 0, 0];
    def.gain = def.gain === undefined ? 1.0 : def.gain;
    def.edge = def.edge || 0;
    def.desat = def.desat || 0;
    def.halo = def.halo || [0.08, 0.08, 0.10];
    def.scatter = def.scatter || [0.45, 1.0, 1.0, 1.0];
    if (def.causticScale === undefined) {
      def.causticScale = def.materialType === 'faceted-transparent' ? 1.0 : 0.08;
    }
    for (var i = 0; i < STONES.length; i++) {
      if (STONES[i].key === def.key) { STONES[i] = def; return def; }
    }
    STONES.push(def);
    return def;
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

  function numOr(v, fallback) {
    var n = parseFloat(v);
    return isFinite(n) ? n : fallback;
  }
  // キー文字列でも番号でも指定できるようにする。未指定なら既定値
  function findIndex(list, keyOrIndex, fallback, what) {
    if (keyOrIndex === undefined || keyOrIndex === null) return fallback;
    if (typeof keyOrIndex === 'number') {
      if (keyOrIndex >= 0 && keyOrIndex < list.length) return keyOrIndex;
      throw new Error(what + 'の番号が範囲外です: ' + keyOrIndex);
    }
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === keyOrIndex) return i;
    }
    throw new Error('未知の' + what + 'です: ' + keyOrIndex);
  }


  /* ---------- WebGL描画エンジン＋操作API ----------
     canvas 1枚につき1インスタンス。状態（石種・カット・照明・個体・
     視点・解像度調整）はインスタンスごとに独立している。
     options: stone / cut / lighting（キーまたは番号）、custom（カスタム設定）、
     fire（分散倍率。カスタムでは効果の強さ）、
     inclusion、sway（揺れの速さ）、pedestal、playing、individualId、
     interactive（ドラッグ・ピンチ・ホイール・ダブルクリック。既定true）、
     keyboard（キーボード操作：矢印／WASD・+/-・Space・R。既定はinteractiveに準拠）、
     keyboardTarget（キー入力を受け取る対象。fitWindow時はwindow、通常はcanvas）、
     asyncInit（初回石を非同期コンパイルしメインスレッドの停止を防ぐ。既定false）、
     precompileCustom（カスタム枠をバックグラウンドで事前コンパイルする。既定false）、
     fitWindow（全画面表示でウィンドウサイズ基準にする）、onStateChange、onError。
     WebGLが使えない場合は null を返す */
  function create(canvas, opts) {
    var options = opts || {};
    /* ---------- WebGL 初期化 ---------- */
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false }) ||
             canvas.getContext('experimental-webgl');
    if (!gl) {
      if (options.onError) options.onError(new Error('WebGLが使えません'));
      return null;
    }
    var dbg = gl.getExtension('WEBGL_debug_renderer_info');
    var rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    var softwareGL = /swiftshader|llvmpipe|software/i.test(rendererName);

    // KHR_parallel_shader_compile が使える環境では、カスタムへの
    // 切り替えでシェーダーのコンパイルが終わるまでメインスレッドを
    // 塞がない。完了までは前の石を表示し続け、終わったら差し替える。
    // ソフトウェア描画でも有効にする：コンパイルはワーカースレッドで
    // 進み、描画とCPUを取り合ってフレームは遅くなっても、クリックや
    // パネル操作への応答は止まらない（同期コンパイルだと切り替え
    // 操作そのものが数十秒返らなくなる環境があった）。
    // 既存石の切り替えは従来どおりソフトウェア描画では同期コンパイル
    // し、クリック直後の表示が選んだ石と食い違わないようにする
    var parallelCompile = gl.getExtension('KHR_parallel_shader_compile');
    function compile(type, src, async) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!async && !gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(sh));
        throw new Error('shader compile failed');
      }
      return sh;
    }
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    /* 環境マップ（正距円筒図・HDR）のオフスクリーン生成。
       全石種で共有し、envRaw() の大量展開を防ぐ。使えない環境では
       ENV_BAKED を立てず従来の手続き評価へフォールバックする */
    var ENV_W = softwareGL ? 256 : 512;
    var ENV_H = softwareGL ? 128 : 256;
    var envTex = gl.createTexture();
    var envFbo = gl.createFramebuffer();
    var envOK = false;
    var envBakeSig = '';
    var envProg = null, envAPos = -1, envU = null;
    try {
      envProg = gl.createProgram();
      gl.attachShader(envProg, compile(gl.VERTEX_SHADER, VERT2));
      gl.attachShader(envProg, compile(gl.FRAGMENT_SHADER, ENV_FRAG));
      gl.linkProgram(envProg);
      if (!gl.getProgramParameter(envProg, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(envProg) || 'env shader link failed');
      }
      envAPos = gl.getAttribLocation(envProg, 'aPos');
      envU = {
        uBase: gl.getUniformLocation(envProg, 'uBase'),
        uSharpScale: gl.getUniformLocation(envProg, 'uSharpScale'),
        uSparkle: gl.getUniformLocation(envProg, 'uSparkle'),
        uStrip: gl.getUniformLocation(envProg, 'uStrip'),
        uSoft: gl.getUniformLocation(envProg, 'uSoft'),
        uShadow: gl.getUniformLocation(envProg, 'uShadow')
      };
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, envTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ENV_W, ENV_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, envFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, envTex, 0);
      envOK = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0);
    } catch (err) {
      console.warn('環境マップの事前ベイクを無効化します:', err);
      envOK = false;
    }
    function bakeEnvIfNeeded() {
      if (!envOK) return;
      var sig = envParams.base.map(function (v) { return v.toFixed(4); }).join(',')
        + '|' + envParams.sharp.toFixed(4)
        + '|' + envParams.sparkle.toFixed(4)
        + '|' + envParams.strip.toFixed(4)
        + '|' + envParams.soft.toFixed(4)
        + '|' + envParams.shadow.toFixed(4);
      if (sig === envBakeSig) return;
      envBakeSig = sig;
      gl.bindFramebuffer(gl.FRAMEBUFFER, envFbo);
      gl.viewport(0, 0, ENV_W, ENV_H);
      gl.useProgram(envProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(envAPos);
      gl.vertexAttribPointer(envAPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(envU.uBase, envParams.base);
      gl.uniform1f(envU.uSharpScale, envParams.sharp);
      gl.uniform1f(envU.uSparkle, envParams.sparkle);
      gl.uniform1f(envU.uStrip, envParams.strip);
      gl.uniform1f(envU.uSoft, envParams.soft);
      gl.uniform1f(envU.uShadow, envParams.shadow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    var UNIFORM_NAMES = [
      'uPlanes[0]', 'uRot', 'uAspect', 'uTanHalf', 'uYOffset', 'uDist', 'uDispersion',
      'uBound2', 'uIor', 'uDispersionBase', 'uAbsAlongA', 'uAbsAlongB',
      'uAbsAcrossA', 'uAbsAcrossB', 'uSpecA', 'uSpecB', 'uTint', 'uBase',
      'uSharpScale', 'uIntScale', 'uEnvRotX', 'uSparkle', 'uStrip', 'uSoft',
      'uShadow', 'uEnvSway', 'uHeadSway', 'uBgTop', 'uBgBottom',
      'uFluor', 'uGain', 'uEdge', 'uDesat', 'uHalo',
      'uInclStrength', 'uScatterGain', 'uScatterTint',
      'uSeedRot', 'uSeedOffset', 'uSeedDensity', 'uSeedIncl', 'uStoneTint',
      'uPedestal', 'uProngs[0]', 'uGirdleY', 'uClawY', 'uClawIn', 'uPivotY',
      'uShadowRadii', 'uShadowMod', 'uCausticTint', 'uCausticStrength',
      'uPose', 'uTime', 'uMaterial', 'uShape',
      'uCustom', 'uCustomBaseMaterial', 'uCustomEffectsA', 'uCustomEffectsB',
      'uCustomPattern', 'uCustomTint', 'uCustomTintAmt', 'uCustomHue', 'uEnvTex'
    ];
    var gemPrograms = {};
    var prog = null, U = null, aPos = -1;
    var pendingProgram = null; // { key, gp, apply } コンパイル完了待ち
    var precompileProgram = null; // 事前コンパイル中のプログラム（表示は切り替えない）
    var precompileAt = 0; // 次の事前コンパイルを始める時刻
    var precompileQueue = []; // 事前コンパイル待ちのカスタム石定義
    var dirty = true; // 次フレームで描き直す必要があるか（ソフトウェア描画の静止用）
    function ensureProgramReady(gp) {
      if (!gp.ready) {
        gp.shaders.forEach(function (sh) {
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(sh));
            throw new Error('shader compile failed');
          }
        });
        if (!gl.getProgramParameter(gp.prog, gl.LINK_STATUS)) {
          console.error(gl.getProgramInfoLog(gp.prog));
          throw new Error('shader link failed');
        }
        var u = {};
        UNIFORM_NAMES.forEach(function (name) {
          u[name] = gl.getUniformLocation(gp.prog, name);
        });
        gp.U = u;
        gp.aPos = gl.getAttribLocation(gp.prog, 'aPos');
        gp.ready = true;
      }
    }
    function activateProgram(gp) {
      dirty = true;
      ensureProgramReady(gp);
      prog = gp.prog; U = gp.U; aPos = gp.aPos;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    }
    function cancelPendingProgram() {
      if (pendingProgram && pendingProgram.timer) {
        clearTimeout(pendingProgram.timer);
      }
      pendingProgram = null;
    }
    function notifyProgramChange(compiling, key) {
      if (typeof options.onProgramChange === 'function') {
        options.onProgramChange({
          compiling: !!compiling,
          key: key || '',
          stone: effectiveStone()
        });
      }
    }
    function shaderCodeOf(stone) {
      return stone.shaderCode !== undefined
        ? stone.shaderCode : (MATERIAL_CODE[stone.materialType] || 0);
    }
    function programKeyFor(stone) {
      var isCustomStone = stone.materialType === 'custom';
      var unifiedCustom = isCustomStone && !softwareGL;
      var customCfg = isCustomStone && stone.custom
        ? stone.custom : defaultCustomConfig();
      if (!isCustomStone) {
        if (stone.materialType === 'faceted-transparent'
            || INCLUSION_RECIPES[stone.inclusion || stone.key]) {
          return stone.key;
        }
        return 'polished-' + shaderCodeOf(stone);
      }
      if (unifiedCustom) return 'custom-unified';
      var shapePolished = customCfg.shape === 'cabochon'
        || customCfg.shape === 'sphere';
      var swCategory = stone.baseShaderCode > 0
        ? (shapePolished ? 'Cp' : 'Cf') : (shapePolished ? 'B' : 'A');
      return 'custom-' + swCategory + '-' + customCfg.pattern + '-'
        + stone.baseShaderCode
        + '-' + customCfg.effects.slice().sort().join('.');
    }
    function pollPendingProgram() {
      if (!pendingProgram || !pendingProgram.gp) return;
      var gp = pendingProgram.gp;
      if (parallelCompile && !gp.ready
          && !gl.getProgramParameter(gp.prog,
               parallelCompile.COMPLETION_STATUS_KHR)) return;
      var pending = pendingProgram;
      pendingProgram = null;
      if (precompileProgram === gp) precompileProgram = null;
      try {
        activateProgram(gp);
      } catch (err) {
        console.error(err);
        if (options.onError) options.onError(err);
        notifyProgramChange(false, pending.key);
        return;
      }
      if (pending.apply) pending.apply();
      notifyProgramChange(false, pending.key);
    }
    // カスタムのプログラムは、初期表示の後にバックグラウンドで
    // 事前コンパイルしておく。実機GPUでは統一プログラム1本、
    // ソフトウェア描画では既定とプリセットの組み合わせを1本ずつ
    // 順にコンパイルする（全分岐入りはソフトウェア描画で全分岐を
    // 評価して極端に重くなるため、組み合わせごとに絞る）。
    // カスタムやプリセットを選んだときにコンパイル待ちが無くなる。
    // 非同期コンパイルが使えない環境ではメインスレッドを塞いでしまう
    // ため事前コンパイルは行わず、選択時にUIを描いてから
    // コンパイルする（useGemProgram の遅延経路）
    function pollPrecompile() {
      if (!parallelCompile || destroyed) return;
      if (precompileProgram) {
        var gp = precompileProgram;
        if (!gp.ready && gl.getProgramParameter(gp.prog,
              parallelCompile.COMPLETION_STATUS_KHR)) {
          precompileProgram = null;
          try { ensureProgramReady(gp); } catch (err) { console.error(err); }
        }
        return;
      }
      if (precompileAt && performance.now() >= precompileAt && prog
          && !pendingProgram) {
        var stone = precompileQueue.shift();
        if (!stone) { precompileAt = 0; return; }
        // 次は少し間を空けてから。コンパイル中は precompileProgram
        // の完了待ちが優先される
        precompileAt = performance.now() + 400;
        useGemProgram(stone, null, true);
      }
    }
    // 材質タイプごとの描画方式への振り分け。透明ファセットは平面群の
    // 光線追跡＋波長評価、不透明・半透明は研磨面（カボション／真珠の
    // 球体）専用シェーディングで、同じシェーダー内の uMaterial / uShape
    // で分岐する。
    // 内包物レシピだけが違うプログラムを石種ごとに作ってキャッシュする
    function useGemProgram(stone, apply, precompileOnly) {
      var material = MATERIAL_TYPES[stone.materialType || 'faceted-transparent'];
      if (!material || material.status !== 'implemented') {
        throw new Error('未実装の材質タイプです: ' + (stone.materialType || '(なし)'));
      }
      var recipe = INCLUSION_RECIPES[stone.inclusion || stone.key];
      if (!recipe) {
        if (stone.materialType === 'faceted-transparent'
            || stone.materialType === 'custom') {
          throw new Error('内包物レシピがありません: ' + (stone.inclusion || stone.key));
        }
        // 不透明・半透明系の材質は内包物場を使わないので空のレシピでよい
        recipe = { inclBody: 'return vec3(0.0, 0.0, 1.0);', crackBody: '' };
      }
      // 不透明・半透明系は内包物レシピが空でシェーダーが同一なので、
      // 石種ごとにコンパイルし直さず1つのプログラムを共有する
      // （分岐は uMaterial の値だけで切り替わる）
      // カスタムは実機GPUではベース石・模様・効果の全分岐を含む
      // 単一の統一プログラムで描く。組み合わせの切り替えは uniform
      // （uCustomBaseMaterial / uCustomPattern / uCustomEffects*）の
      // 差し替えだけになり、再コンパイルが一切起きない。
      // ソフトウェア描画では全分岐入りシェーダーが全分岐を評価して
      // 極端に重くなるため、選択中の組み合わせだけに絞った
      // プログラムを組み合わせごとにキャッシュし、既定とプリセット
      // 分を非同期で事前コンパイルしておく
      var isCustomStone = stone.materialType === 'custom';
      var unifiedCustom = isCustomStone && !softwareGL;
      var customCfg = isCustomStone && stone.custom
        ? stone.custom : defaultCustomConfig();
      if (unifiedCustom) recipe = CUSTOM_UNIFIED_RECIPE;
      // ソフトウェア描画では描画経路ごとにシェーダーを絞る：
      // A=透明ベース+ファセット（光線追跡のみ）、
      // B=透明ベース+カボション/球体（研磨面の屈折のみ）、
      // C=不透明ベース（地色+層のみ。入口形状でさらに分ける）
      var swCategory = '';
      if (isCustomStone && !unifiedCustom) {
        var shapePolished = customCfg.shape === 'cabochon'
          || customCfg.shape === 'sphere';
        swCategory = stone.baseShaderCode > 0
          ? (shapePolished ? 'Cp' : 'Cf') : (shapePolished ? 'B' : 'A');
      }
      var programKey = programKeyFor(stone);
      function buildProgram(syncCompile) {
        var p = gl.createProgram();
        var asyncCompile = !!parallelCompile && !syncCompile;
        var vertShader = compile(gl.VERTEX_SHADER, VERT, asyncCompile);
        gl.attachShader(p, vertShader);
        var defines = envOK ? '#define ENV_BAKED\n' : '';
        if (isCustomStone && !unifiedCustom) {
          defines += '#define SW_SIMPLE_ENV\n';
          if (swCategory === 'A') {
            defines += '#define SW_TRACE_ONLY\n#define SW_FACETED_ENTRY\n';
          } else if (swCategory === 'B') {
            defines += '#define SW_POLISHED_ONLY\n#define SW_POLISHED_ENTRY\n';
          } else {
            defines += '#define SW_POLISHED_ONLY\n#define SW_OPAQUE_ONLY\n'
              + (swCategory === 'Cp' ? '#define SW_POLISHED_ENTRY\n'
                                     : '#define SW_FACETED_ENTRY\n');
          }
          if (stone.baseShaderCode > 0) {
            defines += '#define SHADE_' + stone.baseShaderCode + '\n';
          }
          var patCode = customCatalogEntry(CUSTOM_PATTERNS,
            customCfg.pattern, '模様').code;
          if (patCode > 0) defines += '#define PATTERN_' + patCode + '\n';
          customCfg.effects.forEach(function (k) {
            defines += '#define EFFECT_' + k.toUpperCase() + '\n';
          });
        } else if (!isCustomStone && stone.materialType === 'faceted-transparent') {
          // 既存の透明ファセット石は SHADE_1..12（opalPlay等の不透明・半透明分岐）
          // を使わないため除外し、コンパイルと最適化を軽くする
        } else if (!isCustomStone) {
          // 既存の不透明・半透明石は固定形状（カボション/球体）かつ
          // 光線追跡・波長評価・内包物場を使わないため除外し、
          // さらに自分の材質分岐（SHADE_<コード>）だけを残して
          // 初回コンパイル負荷を最小化する
          defines += '#define SW_POLISHED_ONLY\n#define SW_OPAQUE_ONLY\n#define SW_POLISHED_ENTRY\n';
          var ownCode = shaderCodeOf(stone);
          if (ownCode > 0) defines += '#define SHADE_' + ownCode + '\n';
        } else {
          for (var dc = 1; dc <= 12; dc++) defines += '#define SHADE_' + dc + '\n';
          if (unifiedCustom) {
            for (var pc = 1; pc <= 7; pc++) defines += '#define PATTERN_' + pc + '\n';
            CUSTOM_EFFECTS.forEach(function (ef) {
              defines += '#define EFFECT_' + ef.key.toUpperCase() + '\n';
            });
          }
        }
        // ソフトウェア描画ではシェーダーコンパイル自体が数十秒級に
        // なるため、カスタムだけ最適化を切ってコンパイルを速くする
        // （描画は低解像度＋間引きで吸収する。既存石は従来どおり）
        if (softwareGL && isCustomStone) {
          defines = '#pragma optimize(off)\n' + defines;
        }
        var fragSrc = FRAG.replace('__INCL_BODY__', recipe.inclBody)
          .replace('__CRACK_BODY__', recipe.crackBody)
          .replace('__CUSTOM_LAYERS__',
            isCustomStone ? CUSTOM_LAYERS_GLSL : CUSTOM_LAYERS_STUB)
          .replace('precision highp float;',
                   (softwareGL ? 'precision mediump float;'
                               : 'precision highp float;')
                   + '\n' + defines);
        if (softwareGL && isCustomStone) {
          // コメントと空行・行頭空白を落としてコンパイル入力を縮める
          fragSrc = fragSrc.split('\n').map(function (line) {
            var c = line.indexOf('//');
            return (c >= 0 ? line.slice(0, c) : line).trim();
          }).filter(function (line) { return line.length > 0; }).join('\n');
        }
        var fragShader = compile(gl.FRAGMENT_SHADER, fragSrc, asyncCompile);
        gl.attachShader(p, fragShader);
        gl.linkProgram(p);
        var built = { prog: p, U: null, aPos: -1, ready: false,
                      shaders: [vertShader, fragShader] };
        gemPrograms[programKey] = built;
        return built;
      }
      var gp = gemPrograms[programKey];
      if (precompileOnly) {
        // 事前コンパイルは非同期コンパイルが使えるときだけ行う
        if (!parallelCompile) return false;
        if (!gp) gp = buildProgram(false);
        if (!gp.ready) precompileProgram = gp;
        return gp.ready;
      }
      if (gp && gp.ready) {
        cancelPendingProgram();
        activateProgram(gp);
        if (apply) apply();
        return true;
      }
      // 初回表示は既定では同期コンパイルして最初のフレームから石を描く。
      // options.asyncInit が true かつ非同期コンパイル対応環境では、
      // ローディング画面を固めないよう初回石もバックグラウンドでコンパイルする
      if (!prog && !pendingProgram) {
        if (options.asyncInit && parallelCompile) {
          if (!gp) gp = buildProgram(false);
          pendingProgram = { key: programKey, gp: gp, apply: apply || null };
          notifyProgramChange(true, programKey);
          pollPendingProgram();
          return !pendingProgram;
        }
        if (!gp) gp = buildProgram(true);
        activateProgram(gp);
        if (apply) apply();
        return true;
      }
      // カスタムへの切り替えは、ソフトウェア描画でも非同期コンパイル
      // で行い、操作への応答を止めない。既存石は実機GPUでは従来どおり
      // 非同期、ソフトウェア描画では同期（クリック直後の表示を
      // 選んだ石と一致させるため）
      if (parallelCompile && (isCustomStone || !softwareGL)) {
        if (!gp) gp = buildProgram(false);
        cancelPendingProgram();
        // コンパイル中は前のプログラムで描き続け、完了したら差し替える
        pendingProgram = { key: programKey, gp: gp, apply: apply || null };
        notifyProgramChange(true, programKey);
        pollPendingProgram();
        return !pendingProgram;
      }
      if (isCustomStone && !parallelCompile) {
        // 非同期コンパイルが使えない環境：クリック処理の中で
        // コンパイルせず、UI（カスタムパネルと「描画を準備中」表示）を
        // 先に描いてから同期コンパイルする。実機GPUでは統一
        // プログラムなのでこの待ちは初回選択時のみ、ソフトウェア
        // 描画では未コンパイルの組み合わせを選んだときだけ起きる。
        // コンパイル済みの組み合わせへの変更は即座に応答する
        cancelPendingProgram();
        var pending = { key: programKey, gp: gp || null,
                        apply: apply || null, timer: 0 };
        pendingProgram = pending;
        notifyProgramChange(true, programKey);
        pending.timer = setTimeout(function () {
          if (pendingProgram !== pending || destroyed) return;
          pendingProgram = null;
          try {
            var built = pending.gp || buildProgram(true);
            activateProgram(built);
          } catch (err) {
            console.error(err);
            if (options.onError) options.onError(err);
            notifyProgramChange(false, pending.key);
            return;
          }
          if (pending.apply) pending.apply();
          notifyProgramChange(false, pending.key);
        }, 30);
        return false;
      }
      cancelPendingProgram();
      if (!gp) gp = buildProgram(true);
      activateProgram(gp);
      if (apply) apply();
      return true;
    }

    var prog2 = gl.createProgram();
    gl.attachShader(prog2, compile(gl.VERTEX_SHADER, VERT2));
    gl.attachShader(prog2, compile(gl.FRAGMENT_SHADER, FRAG2));
    gl.linkProgram(prog2);
    if (!gl.getProgramParameter(prog2, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog2));
      throw new Error('post shader link failed');
    }
    var aPos2 = gl.getAttribLocation(prog2, 'aPos');
    var uTexLoc = gl.getUniformLocation(prog2, 'uTex');
    var uStepLoc = gl.getUniformLocation(prog2, 'uStep');
    var uTexelLoc = gl.getUniformLocation(prog2, 'uTexel');

    /* ブルーム用の描画先。使えない環境では直接描画に切り替える */
    var bloomTex = null, bloomFbo = null, bloomOK = false, bloomW = 0, bloomH = 0;
    function ensureBloom(w, h) {
      if (w === bloomW && h === bloomH && bloomFbo) return;
      bloomW = w; bloomH = h;
      if (!bloomTex) { bloomTex = gl.createTexture(); bloomFbo = gl.createFramebuffer(); }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bloomTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomTex, 0);
      bloomOK = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // 不透明・半透明の材質は形状が固定される（真珠だけ球体、他は
    // カボション）。カット指定は保持したまま、実際に描く形状だけを
    // 材質の固定形状へ寄せるので、別の石へ戻すと従来の形に戻る
    // 実際に描く石定義。カスタムでは設定から組み立てた定義を返す
    function effectiveStone() {
      var stone = STONES[state.stone];
      return stone.key === 'custom' ? state.customStone : stone;
    }
    function effectiveCut() {
      var stone = STONES[state.stone];
      if (stone.key === 'custom') {
        for (var ci = 0; ci < CUTS.length; ci++) {
          if (CUTS[ci].key === state.custom.shape) return CUTS[ci];
        }
      }
      var material = MATERIAL_TYPES[stone.materialType || 'faceted-transparent'];
      if (material && (material.geometry === 'cabochon'
                       || material.geometry === 'sphere')) {
        for (var i = 0; i < CUTS.length; i++) {
          if (CUTS[i].key === material.geometry) return CUTS[i];
        }
      }
      return CUTS[state.cut];
    }
    function uploadCut(cut) {
      if (!prog) return;
      gl.useProgram(prog);
      gl.uniform1f(U.uShape,
        cut.shape === 'sphere' ? 2 : cut.shape === 'cabochon' ? 1 : 0);
      gl.uniform4fv(U['uPlanes[0]'], planeDataOf(cut));
      gl.uniform1f(U.uBound2, cut.bound * cut.bound);
      var prongData = new Float32Array(6 * 4);
      cut.prongs.forEach(function (pr, i) {
        prongData.set([pr[0], pr[1], pr[2], 1], i * 4);
      });
      gl.uniform4fv(U['uProngs[0]'], prongData);
      gl.uniform1f(U.uGirdleY, cut.girdleY);
      gl.uniform1f(U.uClawY, cut.clawY);
      gl.uniform1f(U.uClawIn, cut.clawIn);
      gl.uniform1f(U.uPivotY, -0.74);
      gl.uniform2fv(U.uShadowRadii, cut.shadowRadii);
      gl.uniform1f(U.uShadowMod, cut.shadowMod);
    }


    /* ---------- 状態と操作 ---------- */
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var initialCustom = normalizeCustom(options.custom || {}, defaultCustomConfig());
    if (options.custom === undefined && options.cut !== undefined
        && STONES[findIndex(STONES, options.stone, 10, '石種')].key === 'custom') {
      initialCustom = normalizeCustom({ shape: CUTS[findIndex(CUTS, options.cut, 0, 'カット')].key },
                                      initialCustom);
    }
    var state = {
      custom: initialCustom,
      customStone: buildCustomStone(initialCustom),
      yaw: 0.35, pitch: 1.22, dist: 3.7,
      velYaw: 0, velPitch: 0,
      // ソフトウェア描画では1フレームが重く、揺れ続けると操作への
      // 応答まで止まるため、静止した状態から始める（「動かす」で再生可）
      playing: options.playing !== undefined ? !!options.playing
        : (!reduceMotion && !softwareGL),
      speed: numOr(options.speed, numOr(options.sway, 0.55)),
      dispersion: numOr(options.dispersion, numOr(options.fire, 2.6)),
      inclusion: numOr(options.inclusion, 1.0),
      preset: findIndex(PRESETS, options.lighting, 0, '照明'),
      stone: findIndex(STONES, options.stone, 10, '石種'),
      cut: findIndex(CUTS, options.cut, 0, 'カット'),
      dragging: false,
      pedestal: options.pedestal !== undefined ? !!options.pedestal : true,
      individual: options.individualId ? makeIndividualFromId(options.individualId)
                                       : makeIndividual(0)
    };

    if (STONES[state.stone].key === 'custom') {
      state.cut = findIndex(CUTS, state.custom.shape, state.cut, 'カット');
    }
    var HOME = { yaw: 0.35, pitch: 1.22, dist: 3.7 };

    /* 動き：回転し続けず、正面付近でゆっくり揺れて、ときどき大きく傾く。
       周期の違う揺れを重ねるので、普段は小さく、重なったときだけ大きく動く。
       位相0で正面に戻るよう定数項を引いてある */
    var motionPhase = 0;
    function swayYaw(p) {
      return 0.52 * (Math.sin(p * 0.45)
        + 0.42 * (Math.sin(p * 0.83 + 0.7) - Math.sin(0.7))
        + 0.22 * (Math.sin(p * 1.37 + 1.9) - Math.sin(1.9))) / 1.64
        + 0.30 * Math.pow(0.5 + 0.5 * Math.sin(p * 0.11 + 0.5), 8) * Math.sin(p * 0.45);
    }
    function swayPitch(p) {
      return 0.15 * (Math.sin(p * 0.33 + 0.9) - Math.sin(0.9))
        + 0.07 * (Math.sin(p * 0.71 + 2.1) - Math.sin(2.1))
        - 0.26 * Math.pow(0.5 + 0.5 * Math.sin(p * 0.16 - 1.2), 6);
    }

    var pointers = new Map();
    var pinchDist = 0;
    var keysDown = new Map();
    var shiftHeld = false;
    var interactiveEnabled = options.interactive !== false;
    var keyboardEnabled = options.keyboard !== undefined
      ? !!options.keyboard : interactiveEnabled;
    var keyboardTarget = options.keyboardTarget
      || (options.fitWindow ? window : canvas);
    var addedTabIndex = false;

    function notifyStateChange() {
      if (typeof options.onStateChange === 'function') {
        options.onStateChange(getState());
      }
    }
    function resetViewState() {
      dirty = true;
      state.yaw = HOME.yaw; state.pitch = HOME.pitch; state.dist = HOME.dist;
      state.velYaw = state.velPitch = 0;
      motionPhase = 0;
    }
    function clearInputs() {
      pointers.clear();
      state.dragging = false;
      pinchDist = 0;
      keysDown.clear();
      shiftHeld = false;
    }

    function onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (keyboardEnabled) {
        if (keyboardTarget === canvas && typeof canvas.focus === 'function') {
          canvas.focus({ preventScroll: true });
        } else if (document.activeElement && document.activeElement !== canvas
                   && document.activeElement !== document.body
                   && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      }
      dirty = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
      state.dragging = true;
      state.velYaw = state.velPitch = 0;
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    }
    function onPointerMove(e) {
      if (!pointers.has(e.pointerId)) return;
      dirty = true;
      var now = performance.now();
      var prev = pointers.get(e.pointerId);
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      var moveDt = clamp((now - prev.t) / 1000, 0.004, 0.05);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now });
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchDist > 0) state.dist = clamp(state.dist * pinchDist / d, 2.9, 5.4);
        pinchDist = d;
      } else {
        state.yaw += dx * 0.008;
        state.pitch = clamp(state.pitch + dy * 0.006, -0.55, 1.42);
        state.velYaw = clamp((dx * 0.008) / moveDt, -12, 12);
        state.velPitch = clamp((dy * 0.006) / moveDt, -10, 10);
      }
    }
    function endPointer(e) {
      var prev = pointers.get(e.pointerId);
      if (prev && performance.now() - prev.t > 80) {
        state.velYaw = state.velPitch = 0;
      }
      pointers.delete(e.pointerId);
      if (pointers.size === 0) state.dragging = false;
      pinchDist = 0;
    }
    function onDblClick() {
      resetViewState();
      notifyStateChange();
    }
    function onWheel(e) {
      dirty = true;
      e.preventDefault();
      var dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      else if (e.deltaMode === 2) dy *= 300;
      if (e.ctrlKey) dy *= 3.0;
      var factor = Math.exp(clamp(dy, -240, 240) * 0.00075);
      state.dist = clamp(state.dist * factor, 2.9, 5.4);
    }

    function isEditableElement(el) {
      if (!el || !el.tagName) return false;
      var tag = el.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    }
    function isInteractiveControl(el) {
      if (!el) return false;
      if (el.closest && el.closest('button, a, summary')) return true;
      var tag = el.tagName ? el.tagName.toUpperCase() : '';
      return tag === 'BUTTON' || tag === 'A';
    }
    function normalizeHoldKey(e) {
      var code = e.code || '';
      if (code === 'ArrowLeft' || code === 'KeyA') return 'left';
      if (code === 'ArrowRight' || code === 'KeyD') return 'right';
      if (code === 'ArrowUp' || code === 'KeyW') return 'up';
      if (code === 'ArrowDown' || code === 'KeyS') return 'down';
      if (e.key === '+' || e.key === '=' || code === 'NumpadAdd') return 'zoomIn';
      if (e.key === '-' || e.key === '_' || code === 'NumpadSubtract') return 'zoomOut';
      return '';
    }
    function hasHoldAction(action) {
      var found = false;
      keysDown.forEach(function (v) { if (v === action) found = true; });
      return found;
    }
    function onKeyDown(e) {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      var target = e.target || document.activeElement;
      if (isEditableElement(target)) return;
      shiftHeld = !!e.shiftKey;
      var hold = normalizeHoldKey(e);
      if (hold) {
        e.preventDefault();
        dirty = true;
        keysDown.set(e.code || e.key, hold);
        state.velYaw = state.velPitch = 0;
        return;
      }
      if (e.repeat) return;
      var code = e.code || '';
      if (code === 'Space' || e.key === ' ') {
        if (isInteractiveControl(target)) return;
        e.preventDefault();
        dirty = true;
        state.playing = !state.playing;
        notifyStateChange();
        return;
      }
      if (code === 'KeyR' || code === 'Digit0' || code === 'Numpad0') {
        e.preventDefault();
        resetViewState();
        notifyStateChange();
      }
    }
    function onKeyUp(e) {
      shiftHeld = !!e.shiftKey;
      keysDown.delete(e.code || e.key);
    }

    function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

    /* 解像度の自動調整を一時止める期限。起動直後、石種切替のシェーダー
       コンパイル、タブ復帰、ウィンドウリサイズでは一瞬だけフレームが
       遅れるが、それは描画負荷ではないので解像度を落とす理由にしない */
    var adaptHoldUntil = performance.now() + 1200;
    function holdAdaptation(ms) {
      adaptHoldUntil = Math.max(adaptHoldUntil, performance.now() + ms);
    }
    function onVisibilityChange() {
      if (document.hidden) clearInputs();
      else holdAdaptation(1000);
    }

    if (interactiveEnabled) {
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', endPointer);
      canvas.addEventListener('pointercancel', endPointer);
      canvas.addEventListener('lostpointercapture', endPointer);
      canvas.addEventListener('dblclick', onDblClick);
      canvas.addEventListener('wheel', onWheel, { passive: false });
    }
    if (keyboardEnabled) {
      if (!canvas.hasAttribute('tabindex')) {
        canvas.setAttribute('tabindex', '0');
        addedTabIndex = true;
      }
      keyboardTarget.addEventListener('keydown', onKeyDown);
      keyboardTarget.addEventListener('keyup', onKeyUp);
    }
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);

    var envParams = cloneParams(PRESETS[state.preset]);
    var envAnim = null; // {from, to, start} 照明の遷移中だけ持つ
    var envTime = 0;    // 光源の揺れ用。回転中だけ進み、一時停止で閃光も止まる
    function uploadEnv() {
      if (!prog) return;
      gl.useProgram(prog);
      gl.uniform4fv(U.uSpecA, envParams.spectrum.slice(0, 4));
      gl.uniform4fv(U.uSpecB, envParams.spectrum.slice(4, 8));
      gl.uniform3fv(U.uTint, envParams.tint);
      gl.uniform3fv(U.uBase, envParams.base);
      gl.uniform1f(U.uSharpScale, envParams.sharp);
      gl.uniform1f(U.uIntScale, envParams.intensity);
      gl.uniform1f(U.uEnvRotX, envParams.rotX);
      gl.uniform1f(U.uSparkle, envParams.sparkle);
      gl.uniform1f(U.uStrip, envParams.strip);
      gl.uniform1f(U.uSoft, envParams.soft);
      gl.uniform1f(U.uShadow, envParams.shadow);
      // 光源配置全体をゆっくりわずかに揺らす。方位と傾きで周期をずらし、
      // 頭の影は逆向きに小さく揺らして、閃光が生きて明滅するようにする
      var m = envParams.motion;
      gl.uniform2f(U.uEnvSway,
        Math.sin(envTime * 0.13) * m,
        Math.sin(envTime * 0.091 + 1.7) * m * 0.55);
      gl.uniform2f(U.uHeadSway,
        Math.sin(envTime * 0.07 + 0.6) * m * 0.9,
        Math.cos(envTime * 0.057) * m * 0.5);
      gl.uniform3fv(U.uBgTop, envParams.bgTop);
      gl.uniform3fv(U.uBgBottom, envParams.bgBottom);
      var halo = effectiveStone().halo;
      gl.uniform3fv(U.uHalo, [
        halo[0] * envParams.haloTint[0] * 1.18,
        halo[1] * envParams.haloTint[1] * 1.18,
        halo[2] * envParams.haloTint[2] * 1.18
      ]);
      // 集光模様の色は石の色を白へ寄せたもの。強さは照明の鋭さと影の強さに連動し、
      // スポットで最も派手に、昼光で穏やかになる
      var haloMax = Math.max(halo[0], halo[1], halo[2], 1e-4);
      gl.uniform3fv(U.uCausticTint, halo.map(function (v, i) {
        return Math.min(1.2, (0.28 + 0.72 * v / haloMax) * envParams.haloTint[i]);
      }));
      var causticScale = effectiveStone().causticScale;
      gl.uniform1f(U.uCausticStrength,
        envParams.intensity * (0.30 + 0.55 * envParams.strip)
        * (0.55 + 0.45 * envParams.shadow)
        * (causticScale === undefined ? 1.0 : causticScale));
      // 割れ面の反射に使う石の代表色：光源の分光に石の吸収（代表経路長）を
      // 掛けてRGBへ戻し、明るさをそろえる。照明の遷移にも追随する
      var stone = effectiveStone();
      var tint = [0, 0, 0];
      for (var i = 0; i < 8; i++) {
        var absAvg = (stone.absAlong[i] + stone.absAcross[i]) * 0.5;
        var trans = envParams.spectrum[i]
          * Math.exp(-absAvg * 1.05 * state.individual.density);
        for (var ch = 0; ch < 3; ch++) tint[ch] += trans * SPECTRAL_RGB[ch][i];
      }
      var lum = Math.max(0.2126 * tint[0] + 0.7152 * tint[1] + 0.0722 * tint[2], 1e-4);
      var tintScale = Math.min(0.78 / lum, 2.4);
      gl.uniform3fv(U.uStoneTint, tint.map(function (v) {
        return Math.max(0, v * tintScale);
      }));
    }

    function uploadStone() {
      if (!prog) return;
      gl.useProgram(prog);
      var stone = effectiveStone();
      var isCustom = stone.key === 'custom';
      gl.uniform1f(U.uMaterial,
        stone.shaderCode !== undefined ? stone.shaderCode
        : (MATERIAL_CODE[stone.materialType] || 0));
      gl.uniform1f(U.uCustom, isCustom ? 1 : 0);
      gl.uniform1f(U.uCustomBaseMaterial,
        isCustom ? stone.baseShaderCode : 0);
      var eff = isCustom ? state.custom.effects : [];
      gl.uniform4f(U.uCustomEffectsA,
        eff.indexOf('opal') >= 0 ? 1 : 0, eff.indexOf('band') >= 0 ? 1 : 0,
        eff.indexOf('schiller') >= 0 ? 1 : 0, eff.indexOf('flash') >= 0 ? 1 : 0);
      gl.uniform2f(U.uCustomEffectsB,
        eff.indexOf('star') >= 0 ? 1 : 0, eff.indexOf('pearl') >= 0 ? 1 : 0);
      gl.uniform1f(U.uCustomPattern, isCustom
        ? customCatalogEntry(CUSTOM_PATTERNS, state.custom.pattern, '模様').code : 0);
      var tintDef = isCustom
        ? customCatalogEntry(CUSTOM_TINTS, state.custom.tint, '色味')
        : CUSTOM_TINTS[0];
      gl.uniform3fv(U.uCustomTint, tintDef.rgb);
      // 透明ベースの色味は吸収曲線側で効かせ、二重に掛けない
      gl.uniform1f(U.uCustomTintAmt,
        isCustom && stone.baseMaterialType !== 'faceted-transparent'
          ? tintDef.amt : 0);
      gl.uniform1f(U.uCustomHue, isCustom ? state.custom.hue * Math.PI / 180 : 0);
      gl.uniform1f(U.uIor, stone.ior);
      gl.uniform1f(U.uDispersionBase, stone.dispersion);
      gl.uniform4fv(U.uAbsAlongA, stone.absAlong.slice(0, 4));
      gl.uniform4fv(U.uAbsAlongB, stone.absAlong.slice(4, 8));
      gl.uniform4fv(U.uAbsAcrossA, stone.absAcross.slice(0, 4));
      gl.uniform4fv(U.uAbsAcrossB, stone.absAcross.slice(4, 8));
      gl.uniform3fv(U.uFluor, stone.fluor);
      gl.uniform1f(U.uGain, stone.gain);
      gl.uniform1f(U.uEdge, stone.edge);
      gl.uniform1f(U.uDesat, stone.desat);
      gl.uniform1f(U.uScatterGain, stone.scatter[0]);
      gl.uniform3fv(U.uScatterTint, stone.scatter.slice(1, 4));
    }

    /* ---------- サイズと解像度の自動調整 ----------
       眺めるための画面なので、フレームレートより解像度を優先する。
       基準解像度は端末の画素密度に画素数の上限を掛けたもの。自動調整は
       持続的に重いときだけ段階的に下げ、余裕が続けば段階的に戻す。
       下限はCSS解像度の約0.72倍までで、それ以下には落とさない
       （拡大表示のぼけと稜線のギザギザを避けるため） */
    var aspect = 1, tanHalf = 0.4, yOffset = 0.04;
    var lastResizeW = 0, lastResizeH = 0;
    // ソフトウェア描画は1画素の計算が重く、フレームが数秒単位に
    // なることがある。既存石は従来の解像度のまま、カスタム表示中
    // だけ解像度を落として切り替えと描画の応答を優先する
    // （実機GPUの解像度には影響しない）
    var softwareScaleCustom = false;
    var renderScale = softwareGL ? 0.26 : 1.0;
    var minRenderScale = softwareGL ? 0.20 : 0.55;
    function applySoftwareScale(isCustom) {
      if (!softwareGL || softwareScaleCustom === isCustom) return;
      softwareScaleCustom = isCustom;
      renderScale = isCustom ? 0.15 : 0.26;
      minRenderScale = isCustom ? 0.11 : 0.20;
      scaleCeiling = 0;
      resize();
      holdAdaptation(700);
      resetAdaptWindow();
    }
    function resize() {
      dirty = true;
      // 既定は canvas の表示サイズ基準。全画面表示のビューアでは
      // fitWindow で従来どおりウィンドウサイズ基準にする
      var w = options.fitWindow ? window.innerWidth
                                : (canvas.clientWidth || window.innerWidth);
      var h = options.fitWindow ? window.innerHeight
                                : (canvas.clientHeight || window.innerHeight);
      lastResizeW = w; lastResizeH = h;
      aspect = w / h;
      var baseDpr = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.6 : 1.75,
        Math.sqrt(1350000 / (w * h)));
      if (!softwareGL) minRenderScale = clamp(0.72 / baseDpr, 0.55, 0.85);
      renderScale = clamp(renderScale, minRenderScale, 1);
      var dpr = baseDpr * renderScale;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      ensureBloom(canvas.width, canvas.height);
      var rTarget = Math.min(0.70, (aspect < 0.8 ? 0.78 : 0.84) * aspect); // 石の直径が画面に占める割合
      // 台座ありでは支柱・ベース・影が入る分、石を少し小さくして上へ寄せる
      if (state.pedestal) rTarget *= aspect < 0.8 ? 0.98 : 0.78;
      tanHalf = (1 / HOME.dist) / rTarget;
      yOffset = (aspect < 0.8 ? 0.28 : 0.05)
        + (state.pedestal ? (aspect < 0.8 ? 0.05 : 0.20) : 0); // スマホでは操作パネルの分だけ石を上げる
    }
    function onResize() {
      holdAdaptation(600); // 描画先の再確保による一瞬の遅れを数えない
      scaleCeiling = 0; // 基準解像度が変わるので上限の記憶も捨てる
      resize();
    }
    window.addEventListener('resize', onResize);
    resize();
    // 埋め込み先のレイアウト確定などで canvas の表示サイズだけが
    // 変わる場合（window の resize が来ない場合）にも追随する。
    // canvas には CSS で表示サイズを与えておくこと
    var resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(function () {
        if (canvas.clientWidth !== lastResizeW ||
            canvas.clientHeight !== lastResizeH) onResize();
      });
      resizeObserver.observe(canvas);
    }

    /* 自動調整の状態。1.2秒の窓ごとに平均フレーム時間を見て判断する。
       下げるのは平均36ms（約28fps）を超えたときだけ、上げるのは
       平均21ms未満が2窓続いたとき。60Hz画面ではフレーム時間は約16.7ms
       までしか短くならないので、回復条件はそれより緩くしてある。
       21〜36msの間はどちらにも動かさず、解像度の往復を防ぐ。
       下げたときは「その倍率では重かった」ことを90秒覚え、回復は
       その少し下で止める。境界付近の端末で上げ下げを繰り返さないため */
    var frameEma = 0, adaptWindowMs = 0, goodWindows = 0, stallStreak = 0;
    var scaleCeiling = 0, scaleCeilingUntil = 0; // 0は上限の記憶なし
    function resetAdaptWindow() {
      frameEma = 0; adaptWindowMs = 0; goodWindows = 0; stallStreak = 0;
    }
    function changeRenderScale(next) {
      next = clamp(next, minRenderScale, 1);
      if (Math.abs(next - renderScale) < 0.001) return;
      renderScale = next;
      resize();
      holdAdaptation(700); // 再確保直後のフレームを次の判断に混ぜない
      resetAdaptWindow();
    }

    /* ---------- 描画ループ ---------- */
    var last = performance.now();
    var rafId = 0;
    var destroyed = false;
    var lastDrawAt = 0; // ソフトウェア描画のフレーム間引き用
    var dtAccum = 0;
    function frame(now) {
      if (destroyed) return;
      rafId = requestAnimationFrame(frame);
      pollPendingProgram();
      pollPrecompile();
      if (!prog) { last = now; return; } // 初回コンパイル完了まで待つ
      var rawDt = now - last;
      dtAccum += Math.min(rawDt / 1000, 0.05);
      last = now;
      // ソフトウェア描画では描画回数を間引き、CPUを非同期コンパイル
      // とUI応答へ回す（1フレームの計算自体が重いため、毎回描くと
      // クリック処理がフレームの合間に入れなくなる）。切り替え先の
      // コンパイル待ち中は描画を止めて前の石を表示し続け、事前
      // コンパイル中はさらに強く間引く
      if (softwareGL && pendingProgram && pendingProgram.gp) return;
      // ソフトウェア描画で静止中は、変化があったときだけ描く。
      // 毎フレーム描き続けるとメインスレッドが塞がり、クリックや
      // パネル操作がフレームの合間に入れなくなる
      var keyYaw = (hasHoldAction('right') ? 1 : 0) - (hasHoldAction('left') ? 1 : 0);
      var keyPitch = (hasHoldAction('down') ? 1 : 0) - (hasHoldAction('up') ? 1 : 0);
      var keyZoom = (hasHoldAction('zoomOut') ? 1 : 0) - (hasHoldAction('zoomIn') ? 1 : 0);
      var keyRotating = keyYaw !== 0 || keyPitch !== 0;
      var keyActive = keyRotating || keyZoom !== 0;
      if (keyActive) dirty = true;
      if (softwareGL && !state.playing && !state.dragging
          && !envAnim && !dirty) return;
      var drawInterval = softwareGL && precompileProgram ? 450 : 90;
      if (softwareGL && now - lastDrawAt < drawInterval) return;
      dirty = false;
      lastDrawAt = now;
      var dt = dtAccum;
      dtAccum = 0;
      if (now < adaptHoldUntil) {
        resetAdaptWindow();
      } else if (rawDt > 250) {
        // 単発の停止（タブ復帰やGCなど）は無視する。極端に遅いフレームが
        // 連続するときだけ、本当に描画が追いついていないとみなして下げる
        if (++stallStreak >= 3) {
          stallStreak = 0;
          scaleCeiling = renderScale;
          scaleCeilingUntil = now + 90000;
          changeRenderScale(renderScale * 0.8);
        }
      } else if (rawDt > 0) {
        stallStreak = 0;
        frameEma = frameEma ? frameEma * 0.9 + rawDt * 0.1 : rawDt;
        adaptWindowMs += rawDt;
        if (adaptWindowMs >= 1200) {
          adaptWindowMs = 0;
          if (frameEma > 36 && renderScale > minRenderScale) {
            goodWindows = 0;
            scaleCeiling = renderScale;
            scaleCeilingUntil = now + 90000;
            changeRenderScale(renderScale * clamp(Math.sqrt(30 / frameEma), 0.78, 0.90));
          } else if (frameEma < 21 && renderScale < 1 && !softwareGL) {
            if (++goodWindows >= 2) {
              goodWindows = 0;
              if (now > scaleCeilingUntil) scaleCeiling = 0;
              var cap = scaleCeiling > 0 ? scaleCeiling * 0.94 : 1;
              var target = Math.min(1, renderScale * 1.12, cap);
              if (target > renderScale * 1.01) changeRenderScale(target);
            }
          } else {
            goodWindows = 0;
          }
        }
      }
      if (keyRotating) {
        var fine = shiftHeld ? 0.38 : 1.0;
        state.yaw += keyYaw * 1.55 * fine * dt;
        state.pitch = clamp(state.pitch + keyPitch * 1.15 * fine * dt, -0.55, 1.42);
        state.velYaw = state.velPitch = 0;
      }
      if (keyZoom !== 0) {
        var fineZ = shiftHeld ? 0.45 : 1.0;
        state.dist = clamp(state.dist * Math.exp(keyZoom * 0.95 * fineZ * dt), 2.9, 5.4);
      }
      if (state.playing && !state.dragging && !keyRotating) {
        motionPhase += dt * state.speed * 2.0;
      }
      if (!state.dragging && !keyRotating) {
        if (Math.abs(state.velYaw) > 0.001 || Math.abs(state.velPitch) > 0.001) {
          state.yaw += state.velYaw * dt;
          state.pitch = clamp(state.pitch + state.velPitch * dt, -0.55, 1.42);
          var decay = Math.exp(-dt * 2.2);
          state.velYaw *= decay; state.velPitch *= decay;
        } else if (state.playing && state.speed > 0.01) {
          // 正面付近の揺れへゆっくり戻る。ドラッグで回した角度からは
          // 最も近い正面へ戻るので、大きく回り直すことはない。
          // 揺れ速度0ではその場で止まり、眺めたい角度を保てる
          var targetYaw = HOME.yaw + swayYaw(motionPhase);
          var targetPitch = clamp(HOME.pitch + swayPitch(motionPhase), 0.80, 1.42);
          var dyaw = Math.atan2(Math.sin(targetYaw - state.yaw),
                                Math.cos(targetYaw - state.yaw));
          var ease = 1 - Math.exp(-dt * (0.55 + state.speed * 0.55));
          state.yaw += dyaw * ease;
          state.pitch += (targetPitch - state.pitch) * ease;
        }
      }
      if (state.playing) envTime += dt;
      gl.useProgram(prog);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      var cy = Math.cos(state.yaw), sy = Math.sin(state.yaw);
      var cx = Math.cos(state.pitch), sx = Math.sin(state.pitch);
      // R = Rx(pitch) * Ry(yaw)：石自身の軸で回し、傾きは固定する。列優先で渡す
      gl.uniformMatrix3fv(U.uRot, false, new Float32Array([
        cy, sx * sy, -cx * sy,
        0, cx, sx,
        sy, -sx * cy, cx * cy
      ]));
      gl.uniform1f(U.uAspect, aspect);
      gl.uniform1f(U.uTanHalf, tanHalf);
      gl.uniform1f(U.uYOffset, yOffset);
      gl.uniform1f(U.uDist, state.dist);
      gl.uniform1f(U.uDispersion, state.dispersion);
      gl.uniform1f(U.uInclStrength, state.inclusion);
      gl.uniformMatrix3fv(U.uSeedRot, false, state.individual.rotMat);
      gl.uniform3fv(U.uSeedOffset, state.individual.offset);
      gl.uniform1f(U.uSeedDensity, state.individual.density);
      gl.uniform1f(U.uSeedIncl, state.individual.inclScale);
      gl.uniform1f(U.uPedestal, state.pedestal ? 1 : 0);
      gl.uniform2f(U.uPose, state.yaw, state.pitch);
      gl.uniform1f(U.uTime, envTime);
      // 照明プリセットの遷移：2.8秒かけて分光・色味・強さ・方向を滑らかに移す
      if (envAnim) {
        var t = Math.min(1, (now - envAnim.start) / 2800);
        var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        envParams = lerpParams(envAnim.from, envAnim.to, e);
        if (t >= 1) envAnim = null;
      }
      bakeEnvIfNeeded();
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      if (envOK && U.uEnvTex !== null && U.uEnvTex !== undefined) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, envTex);
        gl.uniform1i(U.uEnvTex, 1);
        gl.activeTexture(gl.TEXTURE0);
      }
      uploadEnv();
      if (bloomOK) {
        // 石をテクスチャへ描き、閃光の芯だけを弱くにじませて画面へ重ねる
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbo);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(prog2);
        gl.enableVertexAttribArray(aPos2);
        gl.vertexAttribPointer(aPos2, 2, gl.FLOAT, false, 0, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, bloomTex);
        gl.uniform1i(uTexLoc, 0);
        gl.uniform2f(uTexelLoc, 1 / canvas.width, 1 / canvas.height);
        var bloomRadius = Math.max(2, canvas.height * 0.005);
        gl.uniform2f(uStepLoc, bloomRadius / canvas.width, bloomRadius / canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    /* ---------- 操作API ---------- */
    function getState() {
      var cut = effectiveCut();
      var stone = effectiveStone();
      return {
        stone: STONES[state.stone].key, stoneIndex: state.stone,
        isCustom: STONES[state.stone].key === 'custom',
        custom: copyCustomConfig(state.custom),
        baseStone: stone.key === 'custom' ? stone.baseKey : stone.key,
        cut: cut.key, cutIndex: CUTS.indexOf(cut), shape: cut.shape,
        materialType: stone.materialType || 'faceted-transparent',
        baseMaterialType: stone.key === 'custom'
          ? stone.baseMaterialType : (stone.materialType || 'faceted-transparent'),
        lighting: PRESETS[state.preset].key, lightingIndex: state.preset,
        fire: state.dispersion, dispersion: state.dispersion,
        sway: state.speed, speed: state.speed,
        inclusion: state.inclusion,
        pedestal: state.pedestal, playing: state.playing,
        compiling: !!pendingProgram,
        customProgramReady: !!(function () {
          var shapePolished = state.custom.shape === 'cabochon'
            || state.custom.shape === 'sphere';
          var cat = state.customStone.baseShaderCode > 0
            ? (shapePolished ? 'Cp' : 'Cf') : (shapePolished ? 'B' : 'A');
          var key = softwareGL
            ? 'custom-' + cat + '-' + state.custom.pattern + '-'
              + state.customStone.baseShaderCode + '-'
              + state.custom.effects.slice().sort().join('.')
            : 'custom-unified';
          return gemPrograms[key] && gemPrograms[key].ready;
        })(),
        individualId: state.individual.id,
        yaw: state.yaw, pitch: state.pitch, dist: state.dist,
        renderScale: renderScale
      };
    }
    var api = {
      getState: getState,
      isProgramReady: function (keyOrIndex, customPartial) {
        var idx = keyOrIndex === undefined ? state.stone
          : findIndex(STONES, keyOrIndex, state.stone, '石種');
        var st = STONES[idx];
        var target = st.key === 'custom'
          ? buildCustomStone(normalizeCustom(customPartial || {}, state.custom))
          : st;
        var key = programKeyFor(target);
        return !!(gemPrograms[key] && gemPrograms[key].ready);
      },
      setStone: function (keyOrIndex) {
        dirty = true;
        var i = findIndex(STONES, keyOrIndex, state.stone, '石種');
        holdAdaptation(1500); // 初回コンパイルの一瞬の遅れで解像度を落とさない
        scaleCeiling = 0; // 石種で負荷が変わるので上限の記憶を捨てる
        state.stone = i;
        applySoftwareScale(STONES[i].key === 'custom');
        useGemProgram(effectiveStone(), function () {
          uploadCut(effectiveCut());
          uploadStone();
        });
        return effectiveStone();
      },
      setCut: function (keyOrIndex) {
        dirty = true;
        state.cut = findIndex(CUTS, keyOrIndex, state.cut, 'カット');
        if (STONES[state.stone].key === 'custom') {
          state.custom = normalizeCustom({ shape: CUTS[state.cut].key }, state.custom);
          state.customStone = buildCustomStone(state.custom);
          // ソフトウェア描画では形状で描画経路のプログラムが変わるため、
          // 形状変更でもプログラムを選び直す（実機GPUでは同一プログラム）
          useGemProgram(effectiveStone(), function () {
            uploadCut(effectiveCut());
            uploadStone();
          });
          return effectiveCut();
        }
        // 不透明・半透明の石では指定を保持したまま固定形状で描く。
        // コンパイル待ちの間は、完了時の差し替えで最新の設定が入る
        if (!pendingProgram && prog) uploadCut(effectiveCut());
        return effectiveCut();
      },
      // カスタム設定を渡してカスタム枠へ切り替える。指定しなかった項目は
      // 現在の設定を保つ。例:
      //   setCustom({ base: 'diamond', shape: 'round', effects: ['opal'] })
      //   setCustom({ base: 'sapphire', effects: ['band'], pattern: 'silk' })
      setCustom: function (partial) {
        dirty = true;
        holdAdaptation(1500);
        scaleCeiling = 0;
        state.custom = normalizeCustom(partial || {}, state.custom);
        state.customStone = buildCustomStone(state.custom);
        state.stone = findIndex(STONES, 'custom', state.stone, '石種');
        state.cut = findIndex(CUTS, state.custom.shape, state.cut, 'カット');
        applySoftwareScale(true);
        useGemProgram(effectiveStone(), function () {
          uploadCut(effectiveCut());
          uploadStone();
        });
        return copyCustomConfig(state.custom);
      },
      getCustom: function () { return copyCustomConfig(state.custom); },
      setLighting: function (keyOrIndex, opts) {
        dirty = true;
        state.preset = findIndex(PRESETS, keyOrIndex, state.preset, '照明');
        // ソフトウェア描画では遷移アニメーションのフレームが重いため即時切替
        if ((opts && opts.immediate) || softwareGL) {
          envAnim = null;
          envParams = cloneParams(PRESETS[state.preset]);
        } else {
          // 瞬時に切り替えず、現在の照明から数秒かけて遷移させる
          envAnim = { from: cloneParams(envParams), to: PRESETS[state.preset],
                      start: performance.now() };
        }
        return PRESETS[state.preset];
      },
      setFire: function (v) { dirty = true; state.dispersion = numOr(v, state.dispersion); return state.dispersion; },
      setInclusion: function (v) {
        dirty = true;
        scaleCeiling = 0; // 内包物の量で負荷が変わるので上限の記憶を捨てる
        state.inclusion = numOr(v, state.inclusion);
        return state.inclusion;
      },
      setSway: function (v) { state.speed = numOr(v, state.speed); return state.speed; },
      setPedestal: function (on) {
        dirty = true;
        state.pedestal = !!on;
        holdAdaptation(500); // 構図の変更による一瞬の遅れを数えない
        resize();
        return state.pedestal;
      },
      setPlaying: function (on) { dirty = true; state.playing = !!on; return state.playing; },
      togglePlaying: function () { dirty = true; state.playing = !state.playing; return state.playing; },
      resetView: function () {
        resetViewState();
      },
      setView: function (view) {
        if (!view) return getState();
        dirty = true;
        if (view.yaw !== undefined) state.yaw = numOr(view.yaw, state.yaw);
        if (view.pitch !== undefined) state.pitch = clamp(numOr(view.pitch, state.pitch), -0.55, 1.42);
        if (view.dist !== undefined) state.dist = clamp(numOr(view.dist, state.dist), 2.9, 5.4);
        state.velYaw = state.velPitch = 0;
        return getState();
      },
      newIndividual: function () {
        dirty = true;
        state.individual = makeIndividual(state.individual.id);
        return state.individual.id;
      },
      setIndividual: function (id) {
        dirty = true;
        state.individual = makeIndividualFromId(id);
        return state.individual.id;
      },
      resize: function () { resize(); },
      destroy: function () {
        destroyed = true;
        cancelAnimationFrame(rafId);
        if (resizeObserver) resizeObserver.disconnect();
        window.removeEventListener('resize', onResize);
        window.removeEventListener('blur', clearInputs);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (interactiveEnabled) {
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
          canvas.removeEventListener('pointerup', endPointer);
          canvas.removeEventListener('pointercancel', endPointer);
          canvas.removeEventListener('lostpointercapture', endPointer);
          canvas.removeEventListener('dblclick', onDblClick);
          canvas.removeEventListener('wheel', onWheel);
        }
        if (keyboardEnabled) {
          keyboardTarget.removeEventListener('keydown', onKeyDown);
          keyboardTarget.removeEventListener('keyup', onKeyUp);
          if (addedTabIndex) canvas.removeAttribute('tabindex');
        }
        if (envTex) gl.deleteTexture(envTex);
        if (envFbo) gl.deleteFramebuffer(envFbo);
        if (envProg) gl.deleteProgram(envProg);
      }
    };
    api.setDispersion = api.setFire;
    api.setSpeed = api.setSway;

    applySoftwareScale(STONES[state.stone].key === 'custom');
    var initialCompileStart = performance.now();
    useGemProgram(effectiveStone(), function () {
      uploadCut(effectiveCut());
      uploadStone();
    });
    // レンダラー名がマスクされてソフトウェア描画と判定できない環境
    // でも、初回コンパイルが極端に遅ければ遅い環境として扱い、
    // 以降は低解像度・絞ったカスタムプログラム・描画間引きへ切り替える
    if (!softwareGL && performance.now() - initialCompileStart > 1500) {
      softwareGL = true;
      if (options.playing === undefined) state.playing = false;
      if (STONES[state.stone].key === 'custom') {
        softwareScaleCustom = false;
        applySoftwareScale(true);
      } else {
        renderScale = 0.26;
        minRenderScale = 0.20;
        resize();
      }
    }
    // 起動直後に全部入りのカスタムシェーダー（custom-unified）を
    // 自動コンパイルすると、ハードリロード直後に GPU プロセスが
    // 長時間占有されてブラウザが操作不能になるため、既定では無効。
    // 必要な組み込み先だけ options.precompileCustom: true で有効化できる
    if (options.precompileCustom && parallelCompile
        && STONES[state.stone].key !== 'custom'
        && (!softwareGL || window.innerWidth <= 820)) {
      var presetConfigs = softwareGL ? [
        { base: 'diamond', shape: 'round', effects: ['opal'], pattern: 'none' },
        { base: 'sapphire', shape: 'round', effects: ['band'], pattern: 'silk' },
        { base: 'pearl', shape: 'sphere', effects: ['pearl', 'star'], pattern: 'none' },
        { base: 'obsidian', shape: 'cabochon', effects: ['flash'], pattern: 'none' }
      ] : [null];
      precompileQueue = presetConfigs.map(function (cfg) {
        return buildCustomStone(cfg
          ? normalizeCustom(cfg, defaultCustomConfig())
          : defaultCustomConfig());
      });
      precompileAt = performance.now() + 300;
    }
    rafId = requestAnimationFrame(frame);
    return api;
  }

  var GemRenderer = {
    version: '1.4.1',
    create: create,
    materialTypes: MATERIAL_TYPES,
    registerMaterialType: registerMaterialType,
    cuts: CUTS,
    registerCut: registerCut,
    buildCutPlanes: { round: buildRound, emerald: buildEmerald, princess: buildPrincess },
    // カボション形状の定数（シェーダー側と対応）
    cabochon: { center: [0, -0.10, 0], radii: [0.80, 0.68, 1.02], baseY: -0.34 },
    // 球体形状の定数（真珠専用、シェーダー側と対応）
    sphere: { center: [0, 0, 0], radius: 0.88 },
    planeDataOf: planeDataOf,
    stones: STONES,
    registerStone: registerStone,
    lightingPresets: PRESETS,
    inclusionRecipes: INCLUSION_RECIPES,
    registerInclusionRecipe: registerInclusionRecipe,
    // カスタム枠のカタログと既定設定
    customEffects: CUSTOM_EFFECTS,
    customPatterns: CUSTOM_PATTERNS,
    customTints: CUSTOM_TINTS,
    defaultCustom: defaultCustomConfig
  };
  root.GemRenderer = GemRenderer;
  if (typeof module !== 'undefined' && module.exports) module.exports = GemRenderer;
})(typeof window !== 'undefined' ? window : this);
