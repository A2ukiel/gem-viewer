/*
 * 照明環境プリセット・分光分布・補間
 */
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

/* 環境シチュエーションプリセット。
   mode は env.frag.glsl の光源配置および gem-frag.glsl の空間背景番号。
   defaultLighting は切替時に連動させる推奨照明（分光分布）。後からユーザーが変更可能。
   spots は解析点光源4灯 [dx, dy, dz, halfRad, r, g, b, intensity]（uniform 配列で
   gem-frag.glsl へ渡すため、環境を増やしても光学シェーダのコンパイル時間は増えない）。
   studio = 撮影テント / ideal = 理想空間 / atelier = 作業所
   gallery = ギャラリー / velvet = ベルベット / desk = 机の上 */
function normSpot(dx, dy, dz, halfRad, r, g, b, inten) {
  var len = Math.hypot(dx, dy, dz) || 1;
  return { dir: [dx / len, dy / len, dz / len, halfRad], col: [r, g, b, inten] };
}
var BACKGROUNDS = [
  { key: 'studio', label: 'スタジオ', mode: 0, darkText: false,
    defaultLighting: 'spot',
    bgTop: null, bgBottom: null, haloScale: 1.0, envBaseAdd: [0, 0, 0],
    spots: [
      normSpot(0.1200, 0.9398, 0.3199, 0.020, 1.00, 1.00, 1.00, 26.0),
      normSpot(-0.5498, 0.7796, 0.2999, 0.017, 0.96, 0.98, 1.00, 21.0),
      normSpot(0.6259, 0.7269, -0.2827, 0.017, 1.00, 0.99, 0.96, 21.0),
      normSpot(0.0502, 0.5517, -0.8325, 0.019, 1.00, 1.00, 1.00, 19.0)
    ] },
  { key: 'ideal', label: '理想空間', mode: 1, darkText: false,
    defaultLighting: 'spot',
    bgTop: [0.022, 0.036, 0.088], bgBottom: [0.005, 0.008, 0.020],
    haloScale: 1.15, envBaseAdd: [-0.010, -0.010, -0.006],
    spots: [
      normSpot(0.0000, 0.9063, 0.4226, 0.015, 1.00, 1.00, 1.00, 34.0),
      normSpot(-0.6634, 0.6428, 0.3830, 0.014, 0.94, 0.97, 1.00, 28.0),
      normSpot(0.6634, 0.6428, 0.3830, 0.014, 1.00, 0.98, 0.95, 28.0),
      normSpot(0.0000, 0.5736, -0.8192, 0.016, 0.96, 0.98, 1.00, 26.0)
    ] },
  { key: 'atelier', label: '作業所', mode: 2, darkText: false,
    defaultLighting: 'spot',
    bgTop: [0.092, 0.072, 0.056], bgBottom: [0.034, 0.024, 0.018],
    haloScale: 0.45, envBaseAdd: [0.008, 0.002, -0.008],
    spots: [
      normSpot(0.46, 0.80, 0.38, 0.018, 1.00, 0.84, 0.60, 30.0),
      normSpot(0.32, 0.72, 0.62, 0.022, 1.00, 0.88, 0.68, 18.0),
      normSpot(-0.74, 0.46, 0.49, 0.020, 0.86, 0.94, 1.00, 19.0),
      normSpot(-0.18, 0.40, -0.90, 0.020, 1.00, 0.86, 0.68, 12.0)
    ] },
  { key: 'gallery', label: 'ギャラリー', mode: 3, darkText: true,
    defaultLighting: 'daylight',
    bgTop: [0.76, 0.77, 0.80], bgBottom: [0.54, 0.56, 0.60],
    haloScale: 0.16, envBaseAdd: [0.095, 0.098, 0.105],
    spots: [
      normSpot(-0.32, 0.90, 0.30, 0.026, 1.00, 0.99, 0.98, 18.0),
      normSpot(0.32, 0.90, 0.30, 0.026, 1.00, 0.99, 0.98, 18.0),
      normSpot(-0.52, 0.68, -0.52, 0.026, 0.97, 0.99, 1.00, 14.0),
      normSpot(0.52, 0.68, -0.52, 0.026, 1.00, 0.98, 0.96, 14.0)
    ] },
  { key: 'velvet', label: 'ベルベット', mode: 4, darkText: false,
    defaultLighting: 'spot',
    bgTop: [0.020, 0.016, 0.028], bgBottom: [0.004, 0.004, 0.009],
    haloScale: 0.65, envBaseAdd: [-0.008, -0.008, -0.008],
    spots: [
      normSpot(-0.36, 0.86, 0.36, 0.015, 1.00, 1.00, 1.00, 32.0),
      normSpot(0.08, 0.91, 0.41, 0.016, 0.98, 0.99, 1.00, 28.0),
      normSpot(0.46, 0.82, -0.34, 0.015, 1.00, 0.98, 0.95, 26.0),
      normSpot(-0.42, 0.72, -0.55, 0.017, 0.95, 0.97, 1.00, 22.0)
    ] },
  { key: 'desk', label: '机の上', mode: 5, darkText: true,
    defaultLighting: 'daylight',
    bgTop: [0.70, 0.75, 0.80], bgBottom: [0.46, 0.41, 0.35],
    haloScale: 0.20, envBaseAdd: [0.048, 0.044, 0.036],
    spots: [
      normSpot(0.72, 0.50, 0.48, 0.024, 1.00, 0.97, 0.92, 24.0),
      normSpot(0.56, 0.74, 0.38, 0.022, 1.00, 0.98, 0.94, 20.0),
      normSpot(-0.50, 0.62, -0.60, 0.026, 0.88, 0.94, 1.00, 12.0),
      normSpot(0.18, 0.86, -0.47, 0.024, 0.98, 0.98, 1.00, 14.0)
    ] }
];

export {
  SPECTRAL_RGB,
  makePreset,
  PRESETS,
  BACKGROUNDS,
  cloneParams,
  lerpParams
};
