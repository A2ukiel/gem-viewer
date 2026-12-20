/*
 * 石種ごとの内包物レシピと割れ面（フェザー）定義
 */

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

/* 内包物レシピ表：inclBody が inclField の本体（吸収・散乱・色素濃度）、
   crackBody が crackPlanes の本体（割れ面の鏡面反射）。
   石種定義の inclusion キーで引くので、石種とレシピは独立に増やせる */
var INCLUSION_RECIPES = {};
var TRANSPARENT_KEYS = [
  'diamond', 'ruby', 'sapphire', 'emerald', 'amethyst', 'aquamarine',
  'blue-topaz', 'garnet', 'peridot', 'alexandrite', 'sphene'
];
var TRANSPARENT_UNIFIED_INDEX = {};
TRANSPARENT_KEYS.forEach(function (key, i) {
  INCLUSION_RECIPES[key] = { inclBody: INCL_BODIES[i], crackBody: CRACK_BODIES[i] };
  TRANSPARENT_UNIFIED_INDEX[key] = i;
});
// 透明ファセット11種を uInclType（0..10）で1本にまとめたレシピ。
// 2石目〜11石目への切り替え時の再コンパイル待ちをゼロにする。
var TRANSPARENT_UNIFIED_RECIPE = {
  inclBody: TRANSPARENT_KEYS.map(function (key, i) {
    var head = i === 0 ? 'if(uInclType < 0.5){'
      : (i === TRANSPARENT_KEYS.length - 1 ? 'else {' : 'else if(uInclType < ' + (i + 0.5).toFixed(1) + '){');
    return head + '\n' + INCL_BODIES[i] + '\n}';
  }).join('\n'),
  crackBody: TRANSPARENT_KEYS.map(function (key, i) {
    var head = i === 0 ? 'if(uInclType < 0.5){'
      : (i === TRANSPARENT_KEYS.length - 1 ? 'else {' : 'else if(uInclType < ' + (i + 0.5).toFixed(1) + '){');
    return head + '\n' + CRACK_BODIES[i] + '\n}';
  }).join('\n')
};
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

export {
  INCL_BODIES,
  CRACK_BODIES,
  INCLUSION_RECIPES,
  TRANSPARENT_UNIFIED_INDEX,
  TRANSPARENT_UNIFIED_RECIPE,
  CUSTOM_UNIFIED_RECIPE,
  registerInclusionRecipe
};
