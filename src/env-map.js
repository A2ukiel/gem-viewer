/*
 * オフスクリーン環境マップ（正距円筒図）
 * WebGL2 では RGBA16F（バイリニア誤差 0%）に低 DR の面光源・黒カードのみを焼く。
 * 鋭い閃光点光源とカメラ追従の頭影は宝石シェーダー内で解析評価するハイブリッド構成。
 * RGBA16F 出力非対応環境では低レンジ RGBM（MaxRange = 16.0）へフォールバックする。
 */
export function createEnvMap(gl, buf, compile, postVertSrc, envFragSrc, opts = {}) {
  const { isWebGL2 = false, hdrFloatOK = false, softwareGL = false } = opts;
  const width = softwareGL ? 512 : 1024;
  const height = softwareGL ? 256 : 512;
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  let ok = false;
  let lastSig = '';
  let program = null;
  let aPos = -1;
  let uniforms = null;
  const useFloat = !!(isWebGL2 && hdrFloatOK);
  const envDefines = useFloat ? '#define ENV_HDR_FLOAT\n' : '#define ENV_RGBM\n';
  const fragSrc = envFragSrc.replace('precision highp float;', 'precision highp float;\n' + envDefines);

  try {
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, postVertSrc));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'env shader link failed');
    }
    aPos = gl.getAttribLocation(program, 'aPos');
    uniforms = {
      uBase: gl.getUniformLocation(program, 'uBase'),
      uStrip: gl.getUniformLocation(program, 'uStrip'),
      uSoft: gl.getUniformLocation(program, 'uSoft'),
      uShadow: gl.getUniformLocation(program, 'uShadow'),
      uEnvScene: gl.getUniformLocation(program, 'uEnvScene')
    };
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (useFloat) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
  } catch (err) {
    console.warn('環境マップの事前ベイクを無効化します:', err);
    ok = false;
  }

  function bakeIfNeeded(envParams, canvasWidth, canvasHeight) {
    if (!ok) return;
    const scene = envParams.bgMode || 0;
    const sig = envParams.base.map((v) => v.toFixed(4)).join(',')
      + '|' + envParams.strip.toFixed(4)
      + '|' + envParams.soft.toFixed(4)
      + '|' + envParams.shadow.toFixed(4)
      + '|' + scene;
    if (sig === lastSig) return;
    lastSig = sig;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(uniforms.uBase, envParams.base);
    gl.uniform1f(uniforms.uStrip, envParams.strip);
    gl.uniform1f(uniforms.uSoft, envParams.soft);
    gl.uniform1f(uniforms.uShadow, envParams.shadow);
    gl.uniform1f(uniforms.uEnvScene, scene);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvasWidth, canvasHeight);
  }

  function bind(uniformLocation) {
    if (!ok || uniformLocation === null || uniformLocation === undefined) return;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniformLocation, 1);
    gl.activeTexture(gl.TEXTURE0);
  }

  function dispose() {
    if (texture) gl.deleteTexture(texture);
    if (framebuffer) gl.deleteFramebuffer(framebuffer);
    if (program) gl.deleteProgram(program);
  }

  return {
    get ok() { return ok; },
    get isFloat() { return ok && useFloat; },
    get width() { return width; },
    get height() { return height; },
    bakeIfNeeded,
    bind,
    dispose
  };
}
