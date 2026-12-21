/*
 * WebGL 描画エンジン＋インスタンス操作API
 * 各石種パラメータ・カット・照明・シェーダー・環境マップ・操作は
 * それぞれ独立したモジュールから受け取る。
 */
import { CUTS, planeDataOf } from './cuts.js?v=20261221-v17';
import { STONES, MATERIAL_TYPES, MATERIAL_CODE } from './stones.js?v=20261221-v17';
import { INCLUSION_RECIPES, TRANSPARENT_UNIFIED_INDEX, TRANSPARENT_UNIFIED_RECIPE } from './inclusions.js?v=20261221-v17';
import { SPECTRAL_RGB, PRESETS, BACKGROUNDS, cloneParams, lerpParams } from './lighting.js?v=20261221-v17';
import {
  CUSTOM_EFFECTS,
  CUSTOM_PATTERNS,
  CUSTOM_TINTS,
  customCatalogEntry,
  defaultCustomConfig,
  normalizeCustom,
  copyCustomConfig,
  buildCustomStone
} from './custom.js?v=20261221-v17';
import { makeIndividual, makeIndividualFromId } from './individual.js?v=20261221-v17';
import { clamp, numOr, findIndex } from './utils.js?v=20261221-v17';
import { buildGemFragmentSource } from './shader-loader.js?v=20261221-v17';
import { createEnvMap } from './env-map.js?v=20261221-v17';
import { attachControls } from './controls.js?v=20261221-v17';

const UNIFORM_NAMES = [
  'uPlanes[0]', 'uRot', 'uAspect', 'uTanHalf', 'uYOffset', 'uDist', 'uDispersion',
  'uBound2', 'uIor', 'uDispersionBase', 'uAbsAlongA', 'uAbsAlongB',
  'uAbsAcrossA', 'uAbsAcrossB', 'uSpecA', 'uSpecB', 'uTint', 'uBase',
  'uSharpScale', 'uIntScale', 'uEnvRotX', 'uSparkle', 'uStrip', 'uSoft',
  'uShadow', 'uEnvSway', 'uHeadSway', 'uHeadSize', 'uBgTop', 'uBgBottom',
  'uFluor', 'uGain', 'uEdge', 'uDesat', 'uHalo',
  'uInclStrength', 'uScatterGain', 'uScatterTint',
  'uSeedRot', 'uSeedOffset', 'uSeedDensity', 'uSeedIncl', 'uStoneTint',
  'uMaterial', 'uShape',
  'uCustom', 'uCustomBaseMaterial', 'uCustomEffectsA', 'uCustomEffectsB',
  'uCustomPattern', 'uCustomTint', 'uCustomTintAmt', 'uCustomHue', 'uEnvTex',
  'uHyperReal', 'uKickerDir', 'uInclType', 'uBgMode', 'uSpotDir[0]', 'uSpotCol[0]', 'uMaxBounces', 'uHighDisp', 'uPlaneCount',
  'uTime', 'uCoreStrength', 'uCoreColor', 'uRoughness'
];

const HOME = { yaw: 0.35, pitch: 1.22, roll: 0, dist: 3.7 };

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function shaderCodeOf(stone) {
  return stone.shaderCode !== undefined
    ? stone.shaderCode : (MATERIAL_CODE[stone.materialType] || 0);
}

export function createEngine(canvas, opts, shaders) {
  const options = opts || {};
  const ctxOpts = { antialias: false, alpha: false };
  const gl2 = options.webgl1Only ? null : canvas.getContext('webgl2', ctxOpts);
  const isWebGL2 = !!gl2;
  const gl = gl2 || canvas.getContext('webgl', ctxOpts) || canvas.getContext('experimental-webgl');
  if (!gl) {
    if (options.onError) options.onError(new Error('WebGLが使えません'));
    return null;
  }
  const hdrFloatExt = isWebGL2
    ? (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
    : null;
  const hdrFloatOK = !!(isWebGL2 && hdrFloatExt);

  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  let softwareGL = /swiftshader|llvmpipe|software/i.test(rendererName);
  const parallelCompile = gl.getExtension('KHR_parallel_shader_compile');

  function compile(type, src, async) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!async && !gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(sh));
      throw new Error('shader compile failed');
    }
    return sh;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const envMap = createEnvMap(gl, buf, compile, shaders.postVert, shaders.envFrag, {
    isWebGL2,
    hdrFloatOK,
    softwareGL
  });

  const gemPrograms = {};
  let prog = null, U = null, aPos = -1, currentProgramKey = '';
  let pendingProgram = null;
  let precompileProgram = null;
  let precompileAt = 0;
  let precompileQueue = [];
  let dirty = true;
  let destroyed = false;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const initialCustom = normalizeCustom(options.custom || {}, defaultCustomConfig());
  if (
    options.custom === undefined &&
    options.cut !== undefined &&
    STONES[findIndex(STONES, options.stone, 0, '石種')].key === 'custom'
  ) {
    initialCustom.shape = CUTS[findIndex(CUTS, options.cut, 0, 'カット')].key;
  }

  const state = {
    yaw: HOME.yaw,
    pitch: HOME.pitch,
    roll: HOME.roll,
    dist: HOME.dist,
    velYaw: 0,
    velPitch: 0,
    velRoll: 0,
    playing: options.playing !== undefined ? !!options.playing : (!reduceMotion && !softwareGL),
    speed: numOr(options.speed, 0.33), // Y軸回転速度（rad/s）
    shadowStrength: clamp(numOr(options.shadowStrength, 1.3), 0, 2), // 影の強さ（プリセット値への倍率）
    shadowSize: clamp(numOr(options.shadowSize, 18), 5, 40), // 頭影コーンの半頂角（度）
    lightIntensity: clamp(numOr(options.lightIntensity, 2.0), 0, 4), // 閃光光源の光度（プリセット値への倍率）
    glareStrength: clamp(numOr(options.glareStrength, 1.5), 0, 4), // ブルーム＋スターグレアの強さ（倍率）
    dispersion: numOr(options.dispersion, numOr(options.fire, 2.6)),
    inclusion: numOr(options.inclusion, 1.0),
    preset: findIndex(PRESETS, options.lighting, 0, '照明'),
    background: findIndex(BACKGROUNDS, options.background, 0, '背景'),
    stone: findIndex(STONES, options.stone, 0, '石種'),
    cut: findIndex(CUTS, options.cut, 0, 'カット'),
    compareActive: false,
    compareStone: findIndex(STONES, options.compareStone, 1, '石種'),
    compareCut: findIndex(CUTS, options.compareCut, 0, 'カット'),
    custom: initialCustom,
    customStone: buildCustomStone(initialCustom),
    tonemap: options.tonemap === 'neutral' ? 'neutral' : 'agx',
    roughness: 0,
    craftCut: null,
    dragging: false,
    pedestal: false,
    individual: options.individualId ? makeIndividualFromId(options.individualId) : makeIndividual(0)
  };
  if (STONES[state.stone].key === 'custom') {
    state.cut = findIndex(CUTS, state.custom.shape, state.cut, 'カット');
  }

  let envParams = cloneParams(PRESETS[state.preset]);
  let envAnim = null;
  let envTime = 0;

  function effectiveStone() {
    const stone = STONES[state.stone];
    return stone.key === 'custom' ? state.customStone : stone;
  }

  function effectiveCutFor(stone, cutIndex) {
    if (stone.key === 'custom') {
      for (let ci = 0; ci < CUTS.length; ci++) {
        if (CUTS[ci].key === state.custom.shape) return CUTS[ci];
      }
    }
    const material = MATERIAL_TYPES[stone.materialType || 'faceted-transparent'];
    if (material && (material.geometry === 'cabochon' || material.geometry === 'sphere')) {
      for (let i = 0; i < CUTS.length; i++) {
        if (CUTS[i].key === material.geometry) return CUTS[i];
      }
    }
    return CUTS[cutIndex];
  }

  function effectiveCut() {
    if (state.craftCut) return state.craftCut;
    return effectiveCutFor(effectiveStone(), state.cut);
  }

  function compareStoneObj() {
    const st = STONES[state.compareStone] || STONES[0];
    return st.key === 'custom' ? state.customStone : st;
  }

  function compareCutObj() {
    return effectiveCutFor(compareStoneObj(), state.compareCut);
  }

  function computeMaxBounces(stone, cut) {
    if (softwareGL) return 5;
    if (cut.key === 'emerald' || cut.key === 'asscher') return 6;
    if (stone.ior >= 2.0) return 6;
    return 5;
  }

  function isHighDispersion(stone) {
    return !softwareGL && stone.dispersion >= 0.025;
  }

  function ensureProgramReady(gp) {
    if (gp.ready) return;
    gp.shaders.forEach((sh) => {
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(sh));
        throw new Error('shader compile failed');
      }
    });
    if (!gl.getProgramParameter(gp.prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(gp.prog));
      throw new Error('shader link failed');
    }
    const u = {};
    UNIFORM_NAMES.forEach((name) => {
      u[name] = gl.getUniformLocation(gp.prog, name);
    });
    gp.U = u;
    gp.aPos = gl.getAttribLocation(gp.prog, 'aPos');
    gp.ready = true;
  }

  function activateProgram(gp) {
    dirty = true;
    ensureProgramReady(gp);
    prog = gp.prog;
    U = gp.U;
    aPos = gp.aPos;
    currentProgramKey = gp.key || '';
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

  function canUnifyTransparent(stone) {
    // 11種統合レシピ（inclField/crackPlanesの11分岐）は実機GPU/ANGLE/SwiftShaderで
    // コンパイル時間が数倍〜極端に増大するため、石種ごとに個別コンパイルする
    return false;
  }

  function programKeyFor(stone) {
    const isCustomStone = stone.materialType === 'custom';
    const customCfg = isCustomStone && stone.custom ? stone.custom : defaultCustomConfig();
    if (!isCustomStone) {
      if (stone.fantasyCore) {
        return 'fantasy-' + stone.fantasyCore;
      }
      if (canUnifyTransparent(stone)) {
        return 'transparent-unified';
      }
      if (stone.materialType === 'faceted-transparent' || INCLUSION_RECIPES[stone.inclusion || stone.key]) {
        return stone.key;
      }
      return 'polished-' + shaderCodeOf(stone);
    }
    const shapePolished = customCfg.shape === 'cabochon' || customCfg.shape === 'sphere';
    const cat = stone.baseShaderCode > 0
      ? (shapePolished ? 'Cp' : 'Cf') : (shapePolished ? 'B' : 'A');
    const coreTag = stone.fantasyCore ? ('-fc_' + stone.fantasyCore) : '';
    return 'custom-' + cat + '-' + customCfg.pattern + '-'
      + stone.baseShaderCode + '-' + customCfg.effects.slice().sort().join('.') + coreTag;
  }

  function pollPendingProgram() {
    if (!pendingProgram || !pendingProgram.gp) return;
    const gp = pendingProgram.gp;
    if (
      parallelCompile &&
      !gp.ready &&
      !gl.getProgramParameter(gp.prog, parallelCompile.COMPLETION_STATUS_KHR)
    ) {
      return;
    }
    const pending = pendingProgram;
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

  function pollPrecompile() {
    if (!parallelCompile || destroyed) return;
    if (precompileProgram) {
      const gp = precompileProgram;
      if (
        !gp.ready &&
        gl.getProgramParameter(gp.prog, parallelCompile.COMPLETION_STATUS_KHR)
      ) {
        precompileProgram = null;
        try { ensureProgramReady(gp); } catch (err) { console.error(err); }
      }
      return;
    }
    if (precompileAt && performance.now() >= precompileAt && prog && !pendingProgram) {
      const stone = precompileQueue.shift();
      if (!stone) { precompileAt = 0; return; }
      precompileAt = performance.now() + 400;
      useGemProgram(stone, null, true);
    }
  }

  function useGemProgram(stone, apply, precompileOnly) {
    const material = MATERIAL_TYPES[stone.materialType || 'faceted-transparent'];
    if (!material || material.status !== 'implemented') {
      throw new Error('未実装の材質タイプです: ' + (stone.materialType || '(なし)'));
    }
    let recipe = INCLUSION_RECIPES[stone.inclusion || stone.key];
    if (!recipe) {
      if (stone.materialType === 'faceted-transparent' || stone.materialType === 'custom') {
        throw new Error('内包物レシピがありません: ' + (stone.inclusion || stone.key));
      }
      recipe = { inclBody: 'return vec3(0.0, 0.0, 1.0);', crackBody: '' };
    }
    const isCustomStone = stone.materialType === 'custom';
    const unifyTransparent = !isCustomStone && canUnifyTransparent(stone);
    const customCfg = isCustomStone && stone.custom ? stone.custom : defaultCustomConfig();
    if (unifyTransparent) recipe = TRANSPARENT_UNIFIED_RECIPE;

    let customCat = '';
    if (isCustomStone) {
      const shapePolished = customCfg.shape === 'cabochon' || customCfg.shape === 'sphere';
      customCat = stone.baseShaderCode > 0
        ? (shapePolished ? 'Cp' : 'Cf') : (shapePolished ? 'B' : 'A');
    }
    const programKey = programKeyFor(stone);

    function buildProgram(syncCompile) {
      const p = gl.createProgram();
      const asyncCompile = !!parallelCompile && !syncCompile;
      const vertShader = compile(gl.VERTEX_SHADER, shaders.vert, asyncCompile);
      gl.attachShader(p, vertShader);

      let defines = '';
      if (envMap.ok) {
        defines += '#define ENV_BAKED\n';
        if (envMap.isFloat) defines += '#define ENV_HDR_FLOAT\n';
      }
      if (hdrOutEnabled) defines += '#define HDR_OUT\n';
      if (stone.fantasyCore) {
        defines += `#define FANTASY_${stone.fantasyCore.toUpperCase()}\n`;
      }
      if (isCustomStone) {
        // 選んだベース・形状・模様・効果だけをコンパイルしてカスタムの生成を軽量化する。
        // 実機GPUではフル品質の環境マップ／マイクロベベルを維持する
        if (softwareGL) defines += '#define SW_SIMPLE_ENV\n';
        if (customCat === 'A') {
          defines += '#define SW_TRACE_ONLY\n#define SW_FACETED_ENTRY\n';
        } else if (customCat === 'B') {
          defines += '#define SW_POLISHED_ONLY\n#define SW_POLISHED_ENTRY\n';
        } else {
          defines += '#define SW_POLISHED_ONLY\n#define SW_OPAQUE_ONLY\n'
            + (customCat === 'Cp' ? '#define SW_POLISHED_ENTRY\n' : '#define SW_FACETED_ENTRY\n');
        }
        if (stone.baseShaderCode > 0) defines += `#define SHADE_${stone.baseShaderCode}\n`;
        const patCode = customCatalogEntry(CUSTOM_PATTERNS, customCfg.pattern, '模様').code;
        if (patCode > 0) defines += `#define PATTERN_${patCode}\n`;
        customCfg.effects.forEach((k) => { defines += `#define EFFECT_${k.toUpperCase()}\n`; });
      } else if (stone.materialType === 'faceted-transparent') {
        // 透明ファセット石はカボション／球体・不透明シェーダー（opalPlay・cabChannel等）を除外して軽量化
        defines += '#define SW_TRACE_ONLY\n#define SW_FACETED_ENTRY\n';
      } else {
        defines += '#define SW_POLISHED_ONLY\n#define SW_OPAQUE_ONLY\n#define SW_POLISHED_ENTRY\n';
        const ownCode = shaderCodeOf(stone);
        if (ownCode > 0) defines += `#define SHADE_${ownCode}\n`;
      }
      if (softwareGL && isCustomStone) {
        defines = '#pragma optimize(off)\n' + defines;
      }

      const fragSrc = buildGemFragmentSource({
        shaders,
        recipe,
        isCustomStone,
        hasFantasyCore: !!stone.fantasyCore,
        softwareGL,
        defines
      });
      const fragShader = compile(gl.FRAGMENT_SHADER, fragSrc, asyncCompile);
      gl.attachShader(p, fragShader);
      gl.linkProgram(p);
      const built = { key: programKey, prog: p, U: null, aPos: -1, ready: false, shaders: [vertShader, fragShader] };
      gemPrograms[programKey] = built;
      return built;
    }

    let gp = gemPrograms[programKey];
    if (precompileOnly) {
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
    if (!prog && !pendingProgram) {
      if (options.asyncInit && parallelCompile) {
        if (!gp) gp = buildProgram(false);
        pendingProgram = { key: programKey, gp, apply: apply || null };
        notifyProgramChange(true, programKey);
        pollPendingProgram();
        return !pendingProgram;
      }
      if (!gp) gp = buildProgram(true);
      activateProgram(gp);
      if (apply) apply();
      return true;
    }
    if (parallelCompile && (isCustomStone || !softwareGL)) {
      if (!gp) gp = buildProgram(false);
      cancelPendingProgram();
      pendingProgram = { key: programKey, gp, apply: apply || null };
      notifyProgramChange(true, programKey);
      pollPendingProgram();
      return !pendingProgram;
    }
    if (isCustomStone && !parallelCompile) {
      cancelPendingProgram();
      const pending = { key: programKey, gp: gp || null, apply: apply || null, timer: 0 };
      pendingProgram = pending;
      notifyProgramChange(true, programKey);
      pending.timer = setTimeout(() => {
        if (pendingProgram !== pending || destroyed) return;
        pendingProgram = null;
        try {
          const built = pending.gp || buildProgram(true);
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

  // 分離ブルーム用シェーダー（1/2 解像度・2パス）
  const blurProg = gl.createProgram();
  gl.attachShader(blurProg, compile(gl.VERTEX_SHADER, shaders.postVert));
  gl.attachShader(blurProg, compile(gl.FRAGMENT_SHADER, shaders.blurFrag));
  gl.linkProgram(blurProg);
  if (!gl.getProgramParameter(blurProg, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(blurProg));
    throw new Error('blur shader link failed');
  }
  const blurAPos = gl.getAttribLocation(blurProg, 'aPos');
  const blurUTex = gl.getUniformLocation(blurProg, 'uTex');
  const blurUDir = gl.getUniformLocation(blurProg, 'uDir');
  const blurUExtract = gl.getUniformLocation(blurProg, 'uExtract');
  const blurUThreshold = gl.getUniformLocation(blurProg, 'uThreshold');

  // ポストプロセス（FXAA + リニアHDRブルーム + AgX Punchy / Khronos PBR Neutral）
  const prog2 = gl.createProgram();
  gl.attachShader(prog2, compile(gl.VERTEX_SHADER, shaders.postVert));
  gl.attachShader(prog2, compile(gl.FRAGMENT_SHADER, shaders.postFrag));
  gl.linkProgram(prog2);
  if (!gl.getProgramParameter(prog2, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(prog2));
    throw new Error('post shader link failed');
  }
  const aPos2 = gl.getAttribLocation(prog2, 'aPos');
  const uTexLoc = gl.getUniformLocation(prog2, 'uTex');
  const uBloomTexLoc = gl.getUniformLocation(prog2, 'uBloomTex');
  const uTexelLoc = gl.getUniformLocation(prog2, 'uTexel');
  const uBloomStrengthLoc = gl.getUniformLocation(prog2, 'uBloomStrength');
  const uTonemapLoc = gl.getUniformLocation(prog2, 'uTonemap');
  const uExposureLoc = gl.getUniformLocation(prog2, 'uExposure');
  const uNeutralKdLoc = gl.getUniformLocation(prog2, 'uNeutralKd');
  const uGlareLoLoc = gl.getUniformLocation(prog2, 'uGlareLo');
  const uGlareHiLoc = gl.getUniformLocation(prog2, 'uGlareHi');

  let bloomTex = null, bloomFbo = null;
  let blurTexA = null, blurFboA = null, blurTexB = null, blurFboB = null;
  let bloomOK = false, blurOK = false, hdrOutEnabled = false;
  let bloomW = 0, bloomH = 0, blurW = 0, blurH = 0;

  function allocRenderTarget(tex, fbo, w, h, useFloat, unit) {
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (useFloat) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }

  function ensureBloom(w, h) {
    if (w === bloomW && h === bloomH && bloomFbo) return;
    bloomW = w;
    bloomH = h;
    blurW = Math.max(1, w >> 1);
    blurH = Math.max(1, h >> 1);
    if (!bloomTex) {
      bloomTex = gl.createTexture();
      bloomFbo = gl.createFramebuffer();
      blurTexA = gl.createTexture();
      blurFboA = gl.createFramebuffer();
      blurTexB = gl.createTexture();
      blurFboB = gl.createFramebuffer();
    }
    if (hdrFloatOK) {
      bloomOK = allocRenderTarget(bloomTex, bloomFbo, w, h, true, gl.TEXTURE0);
      hdrOutEnabled = bloomOK;
      if (bloomOK) {
        blurOK = allocRenderTarget(blurTexA, blurFboA, blurW, blurH, true, gl.TEXTURE2)
              && allocRenderTarget(blurTexB, blurFboB, blurW, blurH, true, gl.TEXTURE2);
      }
    }
    if (!bloomOK) {
      hdrOutEnabled = false;
      bloomOK = allocRenderTarget(bloomTex, bloomFbo, w, h, false, gl.TEXTURE0);
      blurOK = false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  function uploadCut(cut) {
    if (!prog) return;
    gl.useProgram(prog);
    gl.uniform1f(U.uShape, cut.shape === 'sphere' ? 2 : cut.shape === 'cabochon' ? 1 : 0);
    gl.uniform4fv(U['uPlanes[0]'], planeDataOf(cut));
    gl.uniform1f(U.uPlaneCount, cut.planes.length);
    gl.uniform1f(U.uBound2, cut.bound * cut.bound);
  }

  function effectiveEnvParams() {
    const bg = BACKGROUNDS[state.background] || BACKGROUNDS[0];
    const add = bg.envBaseAdd || [0, 0, 0];
    return {
      rotX: envParams.rotX,
      sharp: envParams.sharp,
      intensity: envParams.intensity,
      sparkle: envParams.sparkle * state.lightIntensity,
      strip: envParams.strip,
      soft: envParams.soft,
      shadow: envParams.shadow * state.shadowStrength,
      motion: envParams.motion,
      spectrum: envParams.spectrum,
      tint: envParams.tint,
      base: [
        Math.max(0.002, envParams.base[0] + add[0]),
        Math.max(0.002, envParams.base[1] + add[1]),
        Math.max(0.002, envParams.base[2] + add[2])
      ],
      bgTop: bg.bgTop || envParams.bgTop,
      bgBottom: bg.bgBottom || envParams.bgBottom,
      haloTint: envParams.haloTint,
      bgMode: bg.mode,
      haloScale: bg.haloScale === undefined ? 1.0 : bg.haloScale
    };
  }

  // 毎フレームの配列生成（GC負荷）を避けるための再利用バッファと石色キャッシュ
  const envSpecA = new Float32Array(4);
  const envSpecB = new Float32Array(4);
  const envHalo = new Float32Array(3);
  const envSpotDir = new Float32Array(16);
  const envSpotCol = new Float32Array(16);
  const stoneTintCache = { stone: null, spectrum: null, density: -1, out: new Float32Array(3) };

  function uploadEnv(stoneOpt) {
    if (!prog) return;
    gl.useProgram(prog);
    const ep = effectiveEnvParams();
    for (let i = 0; i < 4; i++) { envSpecA[i] = ep.spectrum[i]; envSpecB[i] = ep.spectrum[i + 4]; }
    gl.uniform4fv(U.uSpecA, envSpecA);
    gl.uniform4fv(U.uSpecB, envSpecB);
    gl.uniform3fv(U.uTint, ep.tint);
    gl.uniform3fv(U.uBase, ep.base);
    gl.uniform1f(U.uSharpScale, ep.sharp);
    gl.uniform1f(U.uIntScale, ep.intensity);
    gl.uniform1f(U.uEnvRotX, ep.rotX);
    gl.uniform1f(U.uSparkle, ep.sparkle);
    gl.uniform1f(U.uStrip, ep.strip);
    gl.uniform1f(U.uSoft, ep.soft);
    gl.uniform1f(U.uShadow, ep.shadow);
    gl.uniform1f(U.uHeadSize, state.shadowSize * Math.PI / 180);
    const m = ep.motion;
    gl.uniform2f(U.uEnvSway, Math.sin(envTime * 0.13) * m, Math.sin(envTime * 0.091 + 1.7) * m * 0.55);
    gl.uniform2f(U.uHeadSway, Math.sin(envTime * 0.07 + 0.6) * m * 0.9, Math.cos(envTime * 0.057) * m * 0.5);
    gl.uniform3fv(U.uBgTop, ep.bgTop);
    gl.uniform3fv(U.uBgBottom, ep.bgBottom);
    gl.uniform1f(U.uBgMode, ep.bgMode);
    const bgDef = BACKGROUNDS[state.background] || BACKGROUNDS[0];
    const spots = bgDef.spots;
    if (spots && U['uSpotDir[0]'] && U['uSpotCol[0]']) {
      for (let i = 0; i < 4; i++) {
        const s = spots[i];
        const o = i * 4;
        envSpotDir[o] = s.dir[0]; envSpotDir[o + 1] = s.dir[1]; envSpotDir[o + 2] = s.dir[2]; envSpotDir[o + 3] = s.dir[3];
        envSpotCol[o] = s.col[0]; envSpotCol[o + 1] = s.col[1]; envSpotCol[o + 2] = s.col[2]; envSpotCol[o + 3] = s.col[3];
      }
      gl.uniform4fv(U['uSpotDir[0]'], envSpotDir);
      gl.uniform4fv(U['uSpotCol[0]'], envSpotCol);
    }
    const stone = stoneOpt || effectiveStone();
    const halo = stone.halo;
    envHalo[0] = halo[0] * ep.haloTint[0] * 1.18 * ep.haloScale;
    envHalo[1] = halo[1] * ep.haloTint[1] * 1.18 * ep.haloScale;
    envHalo[2] = halo[2] * ep.haloTint[2] * 1.18 * ep.haloScale;
    gl.uniform3fv(U.uHalo, envHalo);
    // 石色は石・分光・個体濃度が変わったときだけ再計算する
    const density = state.individual.density;
    const tc = stoneTintCache;
    if (tc.stone !== stone || tc.spectrum !== envParams.spectrum || tc.density !== density) {
      const tint = [0, 0, 0];
      for (let i = 0; i < 8; i++) {
        const absAvg = (stone.absAlong[i] + stone.absAcross[i]) * 0.5;
        const trans = envParams.spectrum[i] * Math.exp(-absAvg * 1.05 * density);
        for (let ch = 0; ch < 3; ch++) tint[ch] += trans * SPECTRAL_RGB[ch][i];
      }
      const lum = Math.max(0.2126 * tint[0] + 0.7152 * tint[1] + 0.0722 * tint[2], 1e-4);
      const tintScale = Math.min(0.78 / lum, 2.4);
      for (let ch = 0; ch < 3; ch++) tc.out[ch] = Math.max(0, tint[ch] * tintScale);
      tc.stone = stone; tc.spectrum = envParams.spectrum; tc.density = density;
    }
    gl.uniform3fv(U.uStoneTint, tc.out);
  }

  function uploadStone(stoneOpt, cutOpt) {
    if (!prog) return;
    gl.useProgram(prog);
    const stone = stoneOpt || effectiveStone();
    const cut = cutOpt || effectiveCutFor(stone, state.cut);
    const isCustom = stone.key === 'custom';
    gl.uniform1f(U.uMaxBounces, computeMaxBounces(stone, cut));
    gl.uniform1f(U.uHighDisp, isHighDispersion(stone) ? 1.0 : 0.0);
    gl.uniform1f(U.uMaterial, shaderCodeOf(stone));
    const inclIdx = TRANSPARENT_UNIFIED_INDEX[stone.inclusion || stone.key];
    gl.uniform1f(U.uInclType, inclIdx !== undefined ? inclIdx : 0);
    gl.uniform1f(U.uCustom, isCustom ? 1 : 0);
    gl.uniform1f(U.uCustomBaseMaterial, isCustom ? stone.baseShaderCode : 0);
    const eff = isCustom ? state.custom.effects : [];
    gl.uniform4f(
      U.uCustomEffectsA,
      eff.indexOf('opal') >= 0 ? 1 : 0,
      eff.indexOf('band') >= 0 ? 1 : 0,
      eff.indexOf('schiller') >= 0 ? 1 : 0,
      eff.indexOf('flash') >= 0 ? 1 : 0
    );
    gl.uniform2f(U.uCustomEffectsB, eff.indexOf('star') >= 0 ? 1 : 0, eff.indexOf('pearl') >= 0 ? 1 : 0);
    gl.uniform1f(U.uCustomPattern, isCustom ? customCatalogEntry(CUSTOM_PATTERNS, state.custom.pattern, '模様').code : 0);
    const tintDef = isCustom ? customCatalogEntry(CUSTOM_TINTS, state.custom.tint, '色味') : CUSTOM_TINTS[0];
    gl.uniform3fv(U.uCustomTint, tintDef.rgb);
    gl.uniform1f(U.uCustomTintAmt, isCustom && stone.baseShaderCode > 0 ? tintDef.amt : 0);
    gl.uniform1f(U.uCustomHue, isCustom ? (state.custom.hue || 0) * Math.PI / 180 : 0);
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
    const coreBase = stone.coreStrength || 0;
    const coreGain = coreBase > 0 ? coreBase * clamp(state.dispersion / 2.2, 0.2, 1.55) : 0;
    gl.uniform1f(U.uCoreStrength, coreGain);
    gl.uniform3fv(U.uCoreColor, stone.coreColor || [1.0, 1.0, 1.0]);
    gl.uniform1f(U.uRoughness, state.roughness);
  }

  let aspect = 1, tanHalf = 0.4, yOffset = 0.04;
  let lastResizeW = 0, lastResizeH = 0;
  let renderScale = softwareGL ? 0.26 : 1.0;
  let minRenderScale = softwareGL ? 0.20 : 0.55;
  let softwareScaleCustom = false;

  function resize() {
    dirty = true; // キャンバスのサイズ変更で内容が消えるため再描画する
    const w = options.fitWindow ? window.innerWidth : (canvas.clientWidth || window.innerWidth);
    const h = options.fitWindow ? window.innerHeight : (canvas.clientHeight || window.innerHeight);
    lastResizeW = w;
    lastResizeH = h;
    aspect = w / h;
    const baseDpr = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.6 : 1.75, Math.sqrt(1350000 / (w * h)));
    if (!softwareGL) minRenderScale = clamp(0.72 / baseDpr, 0.55, 0.85);
    renderScale = clamp(renderScale, minRenderScale, 1);
    const dpr = baseDpr * renderScale;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    ensureBloom(canvas.width, canvas.height);
    let rTarget = Math.min(0.66, (aspect < 0.8 ? 0.76 : 0.78) * aspect);
    tanHalf = (1 / HOME.dist) / rTarget;
    yOffset = aspect < 0.8 ? 0.24 : 0.08;
  }

  function applySoftwareScale(isCustom) {
    if (!softwareGL || isCustom === softwareScaleCustom) return;
    softwareScaleCustom = isCustom;
    minRenderScale = isCustom ? 0.14 : 0.20;
    renderScale = isCustom ? 0.18 : 0.26;
    resize();
    dirty = true;
  }

  let adaptHoldUntil = performance.now() + 1200;
  function holdAdaptation(ms) {
    adaptHoldUntil = Math.max(adaptHoldUntil, performance.now() + ms);
  }
  function onResize() {
    holdAdaptation(600);
    scaleCeiling = 0;
    resize();
  }
  window.addEventListener('resize', onResize);
  resize();

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (canvas.clientWidth !== lastResizeW || canvas.clientHeight !== lastResizeH) onResize();
    });
    resizeObserver.observe(canvas);
  }

  function getState() {
    const stone = effectiveStone();
    const cut = effectiveCut();
    return {
      stone: STONES[state.stone].key,
      stoneIndex: state.stone,
      isCustom: STONES[state.stone].key === 'custom',
      custom: copyCustomConfig(state.custom),
      baseStone: stone.key === 'custom' ? stone.baseKey : stone.key,
      cut: cut.key,
      cutIndex: state.craftCut ? state.cut : CUTS.indexOf(cut),
      shape: cut.shape,
      roughness: state.roughness,
      materialType: stone.materialType || 'faceted-transparent',
      baseMaterialType: stone.key === 'custom' ? stone.baseMaterialType : (stone.materialType || 'faceted-transparent'),
      lighting: PRESETS[state.preset].key,
      lightingIndex: state.preset,
      background: BACKGROUNDS[state.background].key,
      backgroundIndex: state.background,
      compare: {
        active: state.compareActive,
        stone: compareStoneObj().key,
        stoneIndex: state.compareStone,
        cut: compareCutObj().key,
        cutIndex: CUTS.indexOf(compareCutObj())
      },
      tonemap: state.tonemap,
      isWebGL2,
      hdr: hdrOutEnabled,
      fire: state.dispersion,
      dispersion: state.dispersion,
      speed: state.speed,
      rotationSpeed: state.speed,
      shadowStrength: state.shadowStrength,
      shadowSize: state.shadowSize,
      lightIntensity: state.lightIntensity,
      glareStrength: state.glareStrength,
      inclusion: state.inclusion,
      pedestal: state.pedestal,
      playing: state.playing,
      compiling: !!pendingProgram,
      customProgramReady: (() => {
        const key = programKeyFor(state.customStone);
        return !!(gemPrograms[key] && gemPrograms[key].ready);
      })(),
      individualId: state.individual.id,
      yaw: state.yaw,
      pitch: state.pitch,
      roll: state.roll,
      dist: state.dist,
      renderScale
    };
  }

  function notifyStateChange() {
    if (typeof options.onStateChange === 'function') options.onStateChange(getState());
  }

  function resetViewState() {
    dirty = true;
    state.yaw = HOME.yaw;
    state.pitch = HOME.pitch;
    state.roll = HOME.roll;
    state.dist = HOME.dist;
    state.velYaw = state.velPitch = state.velRoll = 0;
  }

  const controls = attachControls(canvas, state, {
    options,
    markDirty: () => { dirty = true; },
    resetViewState,
    notifyStateChange
  });

  function onVisibilityChange() {
    if (document.hidden) controls.clearInputs();
    else holdAdaptation(1000);
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  let frameEma = 0, adaptWindowMs = 0, goodWindows = 0, stallStreak = 0;
  let scaleCeiling = 0, scaleCeilingUntil = 0;
  function resetAdaptWindow() { frameEma = 0; adaptWindowMs = 0; goodWindows = 0; stallStreak = 0; }
  function changeRenderScale(next) {
    next = clamp(next, minRenderScale, 1);
    if (Math.abs(next - renderScale) < 0.001) return;
    renderScale = next;
    resize();
    holdAdaptation(700);
    resetAdaptWindow();
  }

  let last = performance.now();
  let rafId = 0;
  let lastDrawAt = 0;
  let dtAccum = 0;
  let hoverYaw = 0;
  let hoverPitch = 0;
  let kickerYaw = state.yaw;
  let kickerPitch = state.pitch;

  const rotMatBuf = new Float32Array(9);

  function frame(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);
    pollPendingProgram();
    pollPrecompile();
    if (!prog) { last = now; return; }
    const rawDt = now - last;
    dtAccum += Math.min(rawDt / 1000, 0.05);
    last = now;
    if (softwareGL && pendingProgram && pendingProgram.gp) return;

    const keys = controls.readKeyState();
    const hoverTarget = controls.readHoverTarget();
    const hoverMoving = Math.abs(hoverTarget.yaw - hoverYaw) > 0.0005
      || Math.abs(hoverTarget.pitch - hoverPitch) > 0.0005;
    const kickerLagging = state.tonemap !== 'neutral'
      && (Math.abs(wrapAngle(state.yaw + hoverYaw - kickerYaw)) > 0.002
          || Math.abs(wrapAngle(state.pitch + hoverPitch - kickerPitch)) > 0.002);
    if (keys.active || hoverMoving || kickerLagging) dirty = true;
    // 停止中で何も変化していないときは再描画しない（実機GPUでも省電力・発熱対策）。
    // 慣性回転・ホバー追従が残っている間だけ描き続ける
    const inertPending = Math.abs(state.velYaw) > 0.001
      || Math.abs(state.velPitch) > 0.001
      || Math.abs(state.velRoll) > 0.001;
    if (!state.playing && !state.dragging && !envAnim && !dirty && !inertPending) {
      dtAccum = 0;
      return;
    }
    const drawInterval = softwareGL && precompileProgram ? 450 : 90;
    if (softwareGL && now - lastDrawAt < drawInterval) return;
    dirty = false;
    lastDrawAt = now;
    const dt = dtAccum;
    dtAccum = 0;

    if (now < adaptHoldUntil) {
      resetAdaptWindow();
    } else if (rawDt > 250) {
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
            const cap = scaleCeiling > 0 ? scaleCeiling * 0.94 : 1;
            const target = Math.min(1, renderScale * 1.12, cap);
            if (target > renderScale * 1.01) changeRenderScale(target);
          }
        } else {
          goodWindows = 0;
        }
      }
    }

    if (keys.rotating) {
      const fine = keys.shiftHeld ? 0.38 : 1.0;
      state.yaw = wrapAngle(state.yaw + keys.yaw * 1.55 * fine * dt);
      state.pitch = wrapAngle(state.pitch + keys.pitch * 1.15 * fine * dt);
      state.roll = wrapAngle(state.roll + keys.roll * 1.45 * fine * dt);
      state.velYaw = state.velPitch = state.velRoll = 0;
    }
    if (keys.zoom !== 0) {
      const fineZ = keys.shiftHeld ? 0.45 : 1.0;
      state.dist = clamp(state.dist * Math.exp(keys.zoom * 0.95 * fineZ * dt), 2.9, 5.4);
    }
    const inertMoving = Math.abs(state.velYaw) > 0.001
      || Math.abs(state.velPitch) > 0.001
      || Math.abs(state.velRoll) > 0.001;
    // 再生中はY軸（yaw）方向へ一定速度で回転する
    if (state.playing && !state.dragging && !keys.rotating) {
      state.yaw = wrapAngle(state.yaw + dt * state.speed);
    }
    if (!state.dragging && !keys.rotating && inertMoving) {
      state.yaw = wrapAngle(state.yaw + state.velYaw * dt);
      state.pitch = wrapAngle(state.pitch + state.velPitch * dt);
      state.roll = wrapAngle(state.roll + state.velRoll * dt);
      const decay = Math.exp(-dt * 2.2);
      state.velYaw *= decay;
      state.velPitch *= decay;
      state.velRoll *= decay;
    }
    if (state.playing) envTime += dt;

    // マウスホバー時の微細チルトを表示回転だけに滑らかに反映（基準角度は汚さない）
    const hoverEase = 1 - Math.exp(-dt * 7.5);
    hoverYaw += (hoverTarget.yaw - hoverYaw) * hoverEase;
    hoverPitch += (hoverTarget.pitch - hoverPitch) * hoverEase;

    if (envAnim) {
      const t = Math.min(1, (now - envAnim.start) / 2800);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      envParams = lerpParams(envAnim.from, envAnim.to, e);
      if (t >= 1) envAnim = null;
    }

    envMap.bakeIfNeeded(effectiveEnvParams(), canvas.width, canvas.height);

    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const dispYaw = state.yaw + hoverYaw;
    const dispPitch = state.pitch + hoverPitch;
    const dispRoll = state.roll;
    // カメラ追従キッカーライト：石の回転にわずかに遅れて寄り、
    // 固定ハイライト感を避けつつどの角度でも数か所から閃光を保証する
    const kickerEase = 1 - Math.exp(-dt * 2.4);
    const dKYaw = wrapAngle(dispYaw - kickerYaw);
    const dKPitch = wrapAngle(dispPitch - kickerPitch);
    kickerYaw = wrapAngle(kickerYaw + dKYaw * kickerEase);
    kickerPitch = wrapAngle(kickerPitch + dKPitch * kickerEase);
    const kYawOff = dKYaw * 0.45 + 0.34;
    const kPitchOff = dKPitch * 0.35 + 0.56;
    const kcp = Math.cos(kPitchOff);
    const kx = kcp * Math.sin(kYawOff);
    const ky = Math.sin(kPitchOff);
    const kz = kcp * Math.cos(kYawOff);
    const kLen = Math.hypot(kx, ky, kz) || 1;
    const isNeutralMode = state.tonemap === 'neutral';

    // R = Rz(roll) * Rx(pitch) * Ry(yaw)（列優先）
    const cy = Math.cos(dispYaw), sy = Math.sin(dispYaw);
    const cx = Math.cos(dispPitch), sx = Math.sin(dispPitch);
    const cr = Math.cos(dispRoll), sr = Math.sin(dispRoll);
    const rotMat = rotMatBuf;
    rotMat[0] = cr * cy - sr * sx * sy; rotMat[1] = sr * cy + cr * sx * sy; rotMat[2] = -cx * sy;
    rotMat[3] = -sr * cx;               rotMat[4] = cr * cx;                rotMat[5] = sx;
    rotMat[6] = cr * sy + sr * sx * cy; rotMat[7] = sr * sy - cr * sx * cy; rotMat[8] = cx * cy;
    const kNx = kx / kLen, kNy = ky / kLen, kNz = kz / kLen;

    function drawSinglePass(stone, cut, vx, vy, vw, vh, sAspect, sTanHalf, sYOffset) {
      const key = programKeyFor(stone);
      let gp = gemPrograms[key];
      if (!gp || !gp.ready) return;
      if (currentProgramKey !== key) activateProgram(gp);
      gl.viewport(vx, vy, vw, vh);
      gl.uniformMatrix3fv(U.uRot, false, rotMat);
      gl.uniform1f(U.uAspect, sAspect);
      gl.uniform1f(U.uTanHalf, sTanHalf);
      gl.uniform1f(U.uYOffset, sYOffset);
      gl.uniform1f(U.uDist, state.dist);
      gl.uniform1f(U.uDispersion, state.dispersion);
      gl.uniform1f(U.uInclStrength, state.inclusion);
      gl.uniformMatrix3fv(U.uSeedRot, false, state.individual.rotMat);
      gl.uniform3fv(U.uSeedOffset, state.individual.offset);
      gl.uniform1f(U.uSeedDensity, state.individual.density);
      gl.uniform1f(U.uSeedIncl, state.individual.inclScale);
      gl.uniform1f(U.uHyperReal, isNeutralMode ? 0.0 : 1.0);
      gl.uniform3f(U.uKickerDir, kNx, kNy, kNz);
      gl.uniform1f(U.uTime, envTime);
      envMap.bind(U.uEnvTex);
      uploadEnv(stone);
      uploadCut(cut);
      uploadStone(stone, cut);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    const doCompare = state.compareActive
      && gemPrograms[programKeyFor(compareStoneObj())]
      && gemPrograms[programKeyFor(compareStoneObj())].ready;

    function runBlurAndPost() {
      const isBeauty = state.tonemap !== 'neutral';
      if (blurOK) {
        gl.useProgram(blurProg);
        gl.enableVertexAttribArray(blurAPos);
        gl.vertexAttribPointer(blurAPos, 2, gl.FLOAT, false, 0, 0);
        gl.viewport(0, 0, blurW, blurH);
        gl.bindFramebuffer(gl.FRAMEBUFFER, blurFboA);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, bloomTex);
        gl.uniform1i(blurUTex, 0);
        gl.uniform2f(blurUDir, 1 / blurW, 0);
        gl.uniform1f(blurUExtract, 1.0);
        gl.uniform1f(blurUThreshold, isBeauty ? 2.5 : 1.65);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, blurFboB);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, blurTexA);
        gl.uniform1i(blurUTex, 0);
        gl.uniform2f(blurUDir, 0, 1 / blurH);
        gl.uniform1f(blurUExtract, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog2);
      gl.enableVertexAttribArray(aPos2);
      gl.vertexAttribPointer(aPos2, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bloomTex);
      gl.uniform1i(uTexLoc, 0);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, blurOK ? blurTexB : bloomTex);
      gl.uniform1i(uBloomTexLoc, 2);
      gl.uniform2f(uTexelLoc, 1 / canvas.width, 1 / canvas.height);
      gl.uniform1f(uBloomStrengthLoc, blurOK ? 0.12 * state.glareStrength : 0.0);
      gl.uniform1f(uTonemapLoc, isBeauty ? 0.0 : 1.0);
      gl.uniform1f(uExposureLoc, isBeauty ? 1.90 : 0.62);
      gl.uniform1f(uNeutralKdLoc, isBeauty ? 0.08 : 0.15);
      gl.uniform1f(uGlareLoLoc, 3.0);
      gl.uniform1f(uGlareHiLoc, 6.5);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
    }

    function renderScene() {
      const W = canvas.width, H = canvas.height;
      if (!doCompare) {
        gl.viewport(0, 0, W, H);
        gl.uniformMatrix3fv(U.uRot, false, rotMat);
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
        gl.uniform1f(U.uHyperReal, isNeutralMode ? 0.0 : 1.0);
        gl.uniform3f(U.uKickerDir, kNx, kNy, kNz);
        gl.uniform1f(U.uTime, envTime);
        envMap.bind(U.uEnvTex);
        uploadEnv();
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return;
      }
      const stA = effectiveStone(), cutA = effectiveCut();
      const stB = compareStoneObj(), cutB = compareCutObj();
      gl.enable(gl.SCISSOR_TEST);
      if (W >= H) {
        // 横画面：左右2分割
        const halfW = Math.floor(W * 0.5);
        const sAspA = halfW / H;
        const sAspB = (W - halfW) / H;
        const sTanA = (1 / HOME.dist) / Math.min(0.64, 0.74 * sAspA);
        const sTanB = (1 / HOME.dist) / Math.min(0.64, 0.74 * sAspB);
        gl.scissor(0, 0, halfW, H);
        drawSinglePass(stA, cutA, 0, 0, halfW, H, sAspA, sTanA, 0.06);
        gl.scissor(halfW, 0, W - halfW, H);
        drawSinglePass(stB, cutB, halfW, 0, W - halfW, H, sAspB, sTanB, 0.06);
      } else {
        // 縦画面（スマホ）：上下2分割
        const halfH = Math.floor(H * 0.5);
        const sAspTop = W / (H - halfH);
        const sAspBot = W / halfH;
        const sTanTop = (1 / HOME.dist) / Math.min(0.62, 0.72 * sAspTop);
        const sTanBot = (1 / HOME.dist) / Math.min(0.62, 0.72 * sAspBot);
        gl.scissor(0, halfH, W, H - halfH);
        drawSinglePass(stA, cutA, 0, halfH, W, H - halfH, sAspTop, sTanTop, 0.04);
        gl.scissor(0, 0, W, halfH);
        drawSinglePass(stB, cutB, 0, 0, W, halfH, sAspBot, sTanBot, 0.16);
      }
      gl.disable(gl.SCISSOR_TEST);
      // 次のフレーム用にメイン（Slot A）の状態を復帰
      const keyA = programKeyFor(stA);
      if (currentProgramKey !== keyA && gemPrograms[keyA] && gemPrograms[keyA].ready) {
        activateProgram(gemPrograms[keyA]);
      }
      uploadCut(cutA);
      uploadStone(stA, cutA);
    }

    if (bloomOK && hdrOutEnabled) {
      // 1. 宝石本体をフル解像度 RGBA16F リニア HDR バッファへ描画
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbo);
      renderScene();

      // 2-3. 分離ブルーム＋極細スターグレア＋トーンマップ（美観=新光学上品 / 忠実=Neutral）
      runBlurAndPost();
    } else {
      renderScene();
    }
  }

  const api = {
    getState,
    isProgramReady(keyOrIndex, customPartial) {
      const idx = keyOrIndex === undefined ? state.stone : findIndex(STONES, keyOrIndex, state.stone, '石種');
      const st = STONES[idx];
      const target = st.key === 'custom'
        ? buildCustomStone(normalizeCustom(customPartial || {}, state.custom))
        : st;
      const key = programKeyFor(target);
      return !!(gemPrograms[key] && gemPrograms[key].ready);
    },
    setStone(keyOrIndex) {
      dirty = true;
      const i = findIndex(STONES, keyOrIndex, state.stone, '石種');
      holdAdaptation(1500);
      scaleCeiling = 0;
      state.stone = i;
      applySoftwareScale(STONES[i].key === 'custom');
      useGemProgram(effectiveStone(), () => {
        uploadCut(effectiveCut());
        uploadStone();
      });
      return effectiveStone();
    },
    setCut(keyOrIndex) {
      dirty = true;
      state.cut = findIndex(CUTS, keyOrIndex, state.cut, 'カット');
      if (STONES[state.stone].key === 'custom') {
        state.custom = normalizeCustom({ shape: CUTS[state.cut].key }, state.custom);
        state.customStone = buildCustomStone(state.custom);
        useGemProgram(effectiveStone(), () => {
          uploadCut(effectiveCut());
          uploadStone();
        });
        return effectiveCut();
      }
      if (!pendingProgram && prog) uploadCut(effectiveCut());
      return effectiveCut();
    },
    setCustom(partial) {
      dirty = true;
      holdAdaptation(1500);
      scaleCeiling = 0;
      state.custom = normalizeCustom(partial || {}, state.custom);
      state.customStone = buildCustomStone(state.custom);
      state.stone = findIndex(STONES, 'custom', state.stone, '石種');
      state.cut = findIndex(CUTS, state.custom.shape, state.cut, 'カット');
      applySoftwareScale(true);
      useGemProgram(effectiveStone(), () => {
        uploadCut(effectiveCut());
        uploadStone();
      });
      return copyCustomConfig(state.custom);
    },
    updateCustomParams(partial) {
      // 色味・色相・屈折率・分散などシェーダ構造を変えないパラメータを0msで即時反映
      const next = normalizeCustom(partial || {}, state.custom);
      const nextStone = buildCustomStone(next);
      state.custom = next;
      state.customStone = nextStone;
      if (STONES[state.stone].key === 'custom' && !pendingProgram && prog) {
        if (programKeyFor(nextStone) === currentProgramKey) {
          dirty = true;
          uploadStone();
        }
      }
      return copyCustomConfig(state.custom);
    },
    getCustomProgramKey(partial) {
      const cfg = normalizeCustom(partial || {}, state.custom);
      return programKeyFor(buildCustomStone(cfg));
    },
    precompileCustom(partial) {
      if (!parallelCompile || softwareGL) return false;
      const cfg = normalizeCustom(partial || {}, state.custom);
      const target = buildCustomStone(cfg);
      const key = programKeyFor(target);
      if (gemPrograms[key] && (gemPrograms[key].ready || gemPrograms[key].prog)) return true;
      if (precompileProgram || pendingProgram) return false;
      useGemProgram(target, null, true);
      return true;
    },
    getCustom() { return copyCustomConfig(state.custom); },
    setLighting(keyOrIndex, lightOpts) {
      dirty = true;
      state.preset = findIndex(PRESETS, keyOrIndex, state.preset, '照明');
      if ((lightOpts && lightOpts.immediate) || softwareGL) {
        envAnim = null;
        envParams = cloneParams(PRESETS[state.preset]);
      } else {
        envAnim = { from: cloneParams(envParams), to: PRESETS[state.preset], start: performance.now() };
      }
      return PRESETS[state.preset];
    },
    setBackground(keyOrIndex) {
      dirty = true;
      state.background = findIndex(BACKGROUNDS, keyOrIndex, state.background, '背景');
      return BACKGROUNDS[state.background];
    },
    setCompare(on) {
      dirty = true;
      state.compareActive = !!on;
      if (state.compareActive) {
        const stB = compareStoneObj();
        const keyB = programKeyFor(stB);
        if (!gemPrograms[keyB] || !gemPrograms[keyB].ready) {
          useGemProgram(stB, () => {
            const stA = effectiveStone();
            const keyA = programKeyFor(stA);
            if (gemPrograms[keyA] && gemPrograms[keyA].ready) {
              activateProgram(gemPrograms[keyA]);
              uploadCut(effectiveCut());
              uploadStone();
            }
          });
        }
      }
      return state.compareActive;
    },
    setCompareStone(keyOrIndex) {
      dirty = true;
      state.compareStone = findIndex(STONES, keyOrIndex, state.compareStone, '石種');
      const stB = compareStoneObj();
      const keyB = programKeyFor(stB);
      if (state.compareActive && (!gemPrograms[keyB] || !gemPrograms[keyB].ready)) {
        useGemProgram(stB, () => {
          const stA = effectiveStone();
          const keyA = programKeyFor(stA);
          if (gemPrograms[keyA] && gemPrograms[keyA].ready) {
            activateProgram(gemPrograms[keyA]);
            uploadCut(effectiveCut());
            uploadStone();
          }
        });
      }
      return stB;
    },
    setCompareCut(keyOrIndex) {
      dirty = true;
      state.compareCut = findIndex(CUTS, keyOrIndex, state.compareCut, 'カット');
      return compareCutObj();
    },
    setTonemap(mode) {
      dirty = true;
      state.tonemap = mode === 'neutral' ? 'neutral' : 'agx';
      return state.tonemap;
    },
    setFire(v) { dirty = true; state.dispersion = numOr(v, state.dispersion); return state.dispersion; },
    setInclusion(v) {
      dirty = true;
      scaleCeiling = 0;
      state.inclusion = numOr(v, state.inclusion);
      return state.inclusion;
    },
    setRotationSpeed(v) { state.speed = numOr(v, state.speed); return state.speed; },
    setShadowStrength(v) {
      dirty = true;
      state.shadowStrength = clamp(numOr(v, state.shadowStrength), 0, 2);
      return state.shadowStrength;
    },
    setShadowSize(v) {
      dirty = true;
      state.shadowSize = clamp(numOr(v, state.shadowSize), 5, 40);
      return state.shadowSize;
    },
    setLightIntensity(v) {
      dirty = true;
      state.lightIntensity = clamp(numOr(v, state.lightIntensity), 0, 4);
      return state.lightIntensity;
    },
    setGlareStrength(v) {
      dirty = true;
      state.glareStrength = clamp(numOr(v, state.glareStrength), 0, 4);
      return state.glareStrength;
    },
    setRoughness(v) {
      dirty = true;
      state.roughness = clamp(numOr(v, state.roughness), 0, 1);
      if (!pendingProgram && prog) gl.uniform1f(U.uRoughness, state.roughness);
      return state.roughness;
    },
    setCraftCut(cutObj) {
      dirty = true;
      state.craftCut = cutObj || null;
      if (!pendingProgram && prog) uploadCut(effectiveCut());
      return state.craftCut;
    },
    clearCraftCut() {
      dirty = true;
      state.craftCut = null;
      state.roughness = 0;
      if (!pendingProgram && prog) {
        gl.uniform1f(U.uRoughness, 0);
        uploadCut(effectiveCut());
      }
    },
    getViewNormal() {
      // rotMatBuf は石座標→世界座標の列優先回転行列。カメラ方向 (0,0,1) を石座標へ戻す
      return [rotMatBuf[2], rotMatBuf[5], rotMatBuf[8]];
    },
    setPedestal() {
      // 台座・影は削除済み（互換性のための no-op）
      return false;
    },
    setPlaying(on) { dirty = true; state.playing = !!on; return state.playing; },
    togglePlaying() { dirty = true; state.playing = !state.playing; return state.playing; },
    resetView() { resetViewState(); },
    setView(view) {
      if (!view) return getState();
      dirty = true;
      if (view.yaw !== undefined) state.yaw = wrapAngle(numOr(view.yaw, state.yaw));
      if (view.pitch !== undefined) state.pitch = wrapAngle(numOr(view.pitch, state.pitch));
      if (view.roll !== undefined) state.roll = wrapAngle(numOr(view.roll, state.roll));
      if (view.dist !== undefined) state.dist = clamp(numOr(view.dist, state.dist), 2.9, 5.4);
      state.velYaw = state.velPitch = state.velRoll = 0;
      return getState();
    },
    newIndividual() {
      dirty = true;
      state.individual = makeIndividual(state.individual.id);
      return state.individual.id;
    },
    setIndividual(id) {
      dirty = true;
      state.individual = makeIndividualFromId(id);
      return state.individual.id;
    },
    resize() { resize(); },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      cancelPendingProgram();
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controls.dispose();
      envMap.dispose();
      if (bloomTex) gl.deleteTexture(bloomTex);
      if (bloomFbo) gl.deleteFramebuffer(bloomFbo);
      if (blurTexA) gl.deleteTexture(blurTexA);
      if (blurFboA) gl.deleteFramebuffer(blurFboA);
      if (blurTexB) gl.deleteTexture(blurTexB);
      if (blurFboB) gl.deleteFramebuffer(blurFboB);
      if (blurProg) gl.deleteProgram(blurProg);
      if (prog2) gl.deleteProgram(prog2);
      Object.values(gemPrograms).forEach((gp) => {
        if (gp.prog) gl.deleteProgram(gp.prog);
        if (gp.shaders) gp.shaders.forEach((sh) => gl.deleteShader(sh));
      });
    }
  };
  api.setDispersion = api.setFire;
  api.setSpeed = api.setRotationSpeed;

  applySoftwareScale(STONES[state.stone].key === 'custom');
  const initialCompileStart = performance.now();
  useGemProgram(effectiveStone(), () => {
    uploadCut(effectiveCut());
    uploadStone();
  });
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
  if (
    options.precompileCustom &&
    parallelCompile &&
    STONES[state.stone].key !== 'custom' &&
    (!softwareGL || window.innerWidth <= 820)
  ) {
    const presetConfigs = softwareGL ? [
      { base: 'diamond', shape: 'round', effects: ['opal'], pattern: 'none' },
      { base: 'sapphire', shape: 'round', effects: ['band'], pattern: 'silk' },
      { base: 'pearl', shape: 'sphere', effects: ['pearl', 'star'], pattern: 'none' },
      { base: 'obsidian', shape: 'cabochon', effects: ['flash'], pattern: 'none' }
    ] : [null];
    precompileQueue = presetConfigs.map((cfg) =>
      buildCustomStone(cfg ? normalizeCustom(cfg, defaultCustomConfig()) : defaultCustomConfig())
    );
    precompileAt = performance.now() + 300;
  }

  rafId = requestAnimationFrame(frame);
  return api;
}
