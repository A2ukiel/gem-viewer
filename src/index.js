/*
 * GemRenderer ES Module エントリポイント
 * ビルド不要で GitHub Pages 上から直接 import できる構成。
 */
import {
  buildRound,
  buildEmerald,
  buildPrincess,
  buildOval,
  buildAsscher,
  buildCushion,
  buildPear,
  CUTS,
  CABOCHON,
  SPHERE,
  planeDataOf,
  registerCut
} from './cuts.js?v=20261221-v17';
import { STONES, MATERIAL_TYPES, registerMaterialType, registerStone } from './stones.js?v=20261221-v17';
import { PRESETS, BACKGROUNDS } from './lighting.js?v=20261221-v17';
import { INCLUSION_RECIPES, registerInclusionRecipe } from './inclusions.js?v=20261221-v17';
import { CUSTOM_EFFECTS, CUSTOM_PATTERNS, CUSTOM_CORES, CUSTOM_TINTS } from './custom.js?v=20261221-v17';
import { loadShaders, getCachedShaders } from './shader-loader.js?v=20261221-v17';
import { createEngine } from './engine.js?v=20261221-v17';

export function create(canvas, opts) {
  const shaders = getCachedShaders();
  if (!shaders) {
    throw new Error('シェーダーが未読み込みです。先に loadShaders() または createAsync() を呼んでください。');
  }
  return createEngine(canvas, opts, shaders);
}

export async function createAsync(canvas, opts = {}) {
  const shaders = await loadShaders({
    baseUrl: opts.shaderBaseUrl,
    version: opts.shaderVersion,
    onProgress: opts.onShaderProgress
  });
  return createEngine(canvas, opts, shaders);
}

export const GemRenderer = {
  version: '2.0.0-esm',
  loadShaders,
  create,
  createAsync,
  materialTypes: MATERIAL_TYPES,
  registerMaterialType,
  cuts: CUTS,
  registerCut,
  buildCutPlanes: {
    round: buildRound,
    emerald: buildEmerald,
    princess: buildPrincess,
    oval: buildOval,
    asscher: buildAsscher,
    cushion: buildCushion,
    pear: buildPear
  },
  cabochon: CABOCHON,
  sphere: SPHERE,
  planeDataOf,
  stones: STONES,
  registerStone,
  customEffects: CUSTOM_EFFECTS,
  customPatterns: CUSTOM_PATTERNS,
  customCores: CUSTOM_CORES,
  customTints: CUSTOM_TINTS,
  lightingPresets: PRESETS,
  backgrounds: BACKGROUNDS,
  inclusionRecipes: INCLUSION_RECIPES,
  registerInclusionRecipe
};

export {
  loadShaders,
  createEngine,
  CUTS,
  STONES,
  PRESETS,
  BACKGROUNDS,
  MATERIAL_TYPES,
  INCLUSION_RECIPES,
  CUSTOM_EFFECTS,
  CUSTOM_PATTERNS,
  CUSTOM_CORES,
  CUSTOM_TINTS,
  registerCut,
  registerStone,
  registerMaterialType,
  registerInclusionRecipe
};

export default GemRenderer;
