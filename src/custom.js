/*
 * カスタム枠のカタログ・設定正規化・石定義ビルダー
 */
import { STONES, MATERIAL_TYPES, MATERIAL_CODE } from './stones.js?v=20261221-v14';
import { CUTS } from './cuts.js?v=20261221-v14';
import { numOr } from './utils.js?v=20261221-v14';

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
var CUSTOM_CORES = [
  { key: 'none', label: 'なし', color: [1.0, 1.0, 1.0] },
  { key: 'pulse', label: '脈動コア', color: [0.32, 0.88, 1.00] },
  { key: 'flame', label: '封炎', color: [1.00, 0.60, 0.18] },
  { key: 'metal', label: '液体金属', color: [0.88, 0.93, 1.00] },
  { key: 'star', label: '星空', color: [0.62, 0.72, 1.00] },
  { key: 'thunder', label: '封雷', color: [0.65, 0.72, 1.00] },
  { key: 'frost', label: '霜華', color: [0.75, 0.88, 1.00] },
  { key: 'tide', label: '潮汐', color: [0.35, 0.75, 0.95] },
  { key: 'galaxy', label: '銀河渦', color: [0.72, 0.70, 1.00] },
  { key: 'dragon', label: '竜眼', color: [1.00, 0.62, 0.15] }
];

function defaultCustomConfig() {
  var base = baseStoneOf('diamond');
  return { base: 'diamond', shape: 'round', effects: ['opal'],
           pattern: 'none', core: 'none', tint: 'none', hue: 0,
           ior: base.ior, dispersion: base.dispersion };
}
// 設定の正規化。partial の指定だけを prev へ重ねる。ベース石を変えて
// 屈折率・分散の指定が無ければ、新しいベースの値へ戻す
function normalizeCustom(partial, prev) {
  var input = partial || {};
  var cfg = {
    base: prev.base, shape: prev.shape, effects: prev.effects.slice(),
    pattern: prev.pattern, core: prev.core || 'none',
    tint: prev.tint, hue: prev.hue,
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
  if (input.core !== undefined) {
    cfg.core = customCatalogEntry(CUSTOM_CORES, input.core, '内部コア').key;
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
           pattern: cfg.pattern, core: cfg.core || 'none',
           tint: cfg.tint, hue: cfg.hue,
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
  var coreKey = cfg.core || 'none';
  var coreEntry = customCatalogEntry(CUSTOM_CORES, coreKey, '内部コア');
  return {
    key: 'custom', materialType: 'custom', shaderCode: 20, group: 'custom',
    baseKey: base.key, baseMaterialType: base.materialType,
    baseShaderCode: base.shaderCode, custom: copyCustomConfig(cfg),
    fantasyCore: coreKey === 'none' ? undefined : coreKey,
    coreColor: tint.rgb && cfg.tint !== 'none'
      ? tint.rgb.map(function (v, i) { return v * 0.65 + coreEntry.color[i] * 0.35; })
      : coreEntry.color.slice(),
    coreStrength: coreKey === 'none' ? 0 : 1.0,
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

export {
  CUSTOM_EFFECTS,
  CUSTOM_PATTERNS,
  CUSTOM_CORES,
  CUSTOM_TINTS,
  customCatalogEntry,
  baseStoneOf,
  defaultCustomConfig,
  normalizeCustom,
  copyCustomConfig,
  buildCustomStone
};
