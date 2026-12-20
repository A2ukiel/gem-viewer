/*
 * シェーダーローダ（shaders/*.glsl を並列 fetch してキャッシュする）
 * import.meta.url 基準で解決するため、呼び出し元HTMLの階層に依存しない。
 */
export const SHADER_FILES = {
  vert: 'fullscreen.vert.glsl',
  postVert: 'post.vert.glsl',
  postFrag: 'post.frag.glsl',
  blurFrag: 'blur.frag.glsl',
  envFrag: 'env.frag.glsl',
  gemFrag: 'gem-frag.glsl',
  customLayers: 'custom-layers.glsl',
  customLayersStub: 'custom-layers-stub.glsl',
  fantasyCores: 'fantasy-cores.glsl',
  fantasyCoresStub: 'fantasy-cores-stub.glsl'
};

let cachedShaders = null;
let inflightPromise = null;

export function getCachedShaders() {
  return cachedShaders;
}

export function loadShaders(opts = {}) {
  if (cachedShaders && !opts.force) {
    return Promise.resolve(cachedShaders);
  }
  if (inflightPromise && !opts.force) {
    return inflightPromise;
  }
  const baseUrl = opts.baseUrl
    ? new URL(opts.baseUrl, window.location.href)
    : new URL('../shaders/', import.meta.url);
  const query = opts.version ? `?v=${encodeURIComponent(opts.version)}` : '';

  const entries = Object.entries(SHADER_FILES);
  const total = entries.length;
  let loaded = 0;
  const report = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  if (report) report({ loaded: 0, total, pct: 0, filename: '' });
  inflightPromise = Promise.all(
    entries.map(async ([key, filename]) => {
      const url = new URL(filename, baseUrl).href + query;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`シェーダーの読み込みに失敗しました: ${filename} (${res.status})`);
      }
      const text = await res.text();
      loaded++;
      if (report) report({ loaded, total, pct: Math.round((loaded / total) * 100), filename });
      return [key, text];
    })
  ).then((pairs) => {
    const out = Object.fromEntries(pairs);
    cachedShaders = out;
    inflightPromise = null;
    return out;
  }).catch((err) => {
    inflightPromise = null;
    throw err;
  });

  return inflightPromise;
}

export function buildGemFragmentSource({
  shaders,
  recipe,
  isCustomStone,
  hasFantasyCore,
  softwareGL,
  defines
}) {
  let fragSrc = shaders.gemFrag
    .replace('__INCL_BODY__', recipe.inclBody)
    .replace('__CRACK_BODY__', recipe.crackBody)
    .replace(
      '__CUSTOM_LAYERS__',
      isCustomStone ? shaders.customLayers : shaders.customLayersStub
    )
    .replace(
      '__FANTASY_CORES__',
      hasFantasyCore ? shaders.fantasyCores : shaders.fantasyCoresStub
    )
    .replace(
      'precision highp float;',
      (softwareGL ? 'precision mediump float;' : 'precision highp float;')
        + '\n' + defines
    );

  if (softwareGL && isCustomStone) {
    // コメントと空行・行頭空白を落としてコンパイル入力を縮める
    fragSrc = fragSrc
      .split('\n')
      .map((line) => {
        const c = line.indexOf('//');
        return (c >= 0 ? line.slice(0, c) : line).trim();
      })
      .filter((line) => line.length > 0)
      .join('\n');
  }
  return fragSrc;
}
