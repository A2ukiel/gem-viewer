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

/* 背景プリセット。mode はシェーダーの background() 演出番号。
   studio は照明プリセットの bgTop / bgBottom に連動し、
   他は独自の背景色と環境光の軽連動（envBoost / bgEnvMix）を持つ。 */
var BACKGROUNDS = [
  { key: 'studio', label: 'スタジオ', mode: 0, darkText: false,
    bgTop: null, bgBottom: null, haloScale: 1.0, envBaseAdd: [0, 0, 0] },
  { key: 'velvet', label: 'ベルベット', mode: 1, darkText: false,
    bgTop: [0.020, 0.018, 0.028], bgBottom: [0.005, 0.005, 0.009],
    haloScale: 0.55, envBaseAdd: [-0.006, -0.006, -0.008] },
  { key: 'gallery', label: 'ギャラリー', mode: 2, darkText: true,
    bgTop: [0.68, 0.70, 0.74], bgBottom: [0.46, 0.49, 0.54],
    haloScale: 0.18, envBaseAdd: [0.10, 0.105, 0.115] },
  { key: 'midnight', label: '深紺', mode: 3, darkText: false,
    bgTop: [0.032, 0.068, 0.165], bgBottom: [0.007, 0.012, 0.038],
    haloScale: 1.10, envBaseAdd: [0.0, 0.008, 0.024] },
  { key: 'marble', label: '大理石', mode: 4, darkText: false,
    bgTop: [0.13, 0.135, 0.15], bgBottom: [0.055, 0.058, 0.068],
    haloScale: 0.42, envBaseAdd: [0.016, 0.016, 0.020] }
];

export {
  SPECTRAL_RGB,
  makePreset,
  PRESETS,
  BACKGROUNDS,
  cloneParams,
  lerpParams
};
