precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uBloomTex;
uniform vec2 uTexel;
uniform float uBloomStrength;
uniform float uTonemap;   // 0.0 = 美観（新光学・上品）, 1.0 = 忠実（Khronos PBR Neutral）
uniform float uExposure;
uniform float uNeutralKd;
uniform float uGlareLo;
uniform float uGlareHi;

// 色相保持の負値ガマット圧縮（sRGB色域外）
vec3 gamutCompress(vec3 col){
  float mn = min(min(col.r, col.g), col.b);
  if(mn < 0.0){
    float l = max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
    col = mix(vec3(l), col, l / (l - mn));
  }
  return max(col, vec3(0.0));
}

// HDR輝度を圧縮してFXAAエッジ判定に使う（高輝度閃光周辺での暴れを防ぐ）
float fxaaLuma(vec3 c){
  float l = dot(max(c, vec3(0.0)), vec3(0.299, 0.587, 0.114));
  return l / (1.0 + l);
}

vec3 fxaa(vec2 uv){
  vec3 rgbNW = texture2D(uTex, uv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 rgbNE = texture2D(uTex, uv + vec2( 1.0, -1.0) * uTexel).rgb;
  vec3 rgbSW = texture2D(uTex, uv + vec2(-1.0,  1.0) * uTexel).rgb;
  vec3 rgbSE = texture2D(uTex, uv + vec2( 1.0,  1.0) * uTexel).rgb;
  vec3 rgbM  = texture2D(uTex, uv).rgb;
  float lumaNW = fxaaLuma(rgbNW);
  float lumaNE = fxaaLuma(rgbNE);
  float lumaSW = fxaaLuma(rgbSW);
  float lumaSE = fxaaLuma(rgbSE);
  float lumaM  = fxaaLuma(rgbM);
  float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
  float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
  if(lumaMax - lumaMin < max(0.048, lumaMax * 0.18)) return rgbM;
  vec2 dir = vec2(-((lumaNW + lumaNE) - (lumaSW + lumaSE)),
                    (lumaNW + lumaSW) - (lumaNE + lumaSE));
  float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-5.0), vec2(5.0)) * uTexel;
  vec3 rgbA = 0.5 * (texture2D(uTex, uv + dir * (1.0 / 3.0 - 0.5)).rgb
                    + texture2D(uTex, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(uTex, uv - dir * 0.5).rgb
                                  + texture2D(uTex, uv + dir * 0.5).rgb);
  float lumaB = fxaaLuma(rgbB);
  return (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
}

// AgX (Troy Sobotka / Blender 4.0) + Punchy Look 相当補正
vec3 agxDefaultContrastApprox(vec3 x){
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return + 15.5     * x4 * x2
         - 40.14    * x4 * x
         + 31.96    * x4
         - 6.868    * x2 * x
         + 0.4298   * x2
         + 0.1191   * x
         - 0.00232;
}

vec3 agxPunchy(vec3 col){
  const mat3 agxMat = mat3(
    0.842479062253094,  0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772,  0.0784336,
    0.0792237451477643, 0.0791661274605434, 0.879142973793104
  );
  const mat3 agxMatInv = mat3(
     1.19687900512017,   -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368,  1.15190312990417,   -0.0980434501171241,
    -0.0990297440797205, -0.0989611768448433,  1.15107367264116
  );
  col = agxMat * max(col, vec3(0.0));
  col = clamp(log2(max(col, vec3(1e-6))), -12.47393, 4.026069);
  col = (col + 12.47393) / 16.5;
  col = agxDefaultContrastApprox(col);
  // Punchy Look: コントラスト・彩度をしっかり引き締め、深い宝石色と暗部コントラストを両立する
  col = max(col, vec3(0.0));
  col = pow(col, vec3(1.42));
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(luma), col, 1.32), vec3(0.0));
  col = agxMatInv * col;
  return pow(clamp(col, 0.0, 1.0), vec3(2.2));
}

// Khronos PBR Neutral Tone Mapper（公式13行：色忠実モード）
vec3 pbrNeutral(vec3 color){
  const float startCompression = 0.8 - 0.04;
  float desaturation = uNeutralKd > 0.0 ? uNeutralKd : 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if(peak < startCompression) return max(color, vec3(0.0));
  float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return max(mix(color, newPeak * vec3(1.0), g), vec3(0.0));
}

vec3 linearToSrgb(vec3 c){
  c = clamp(c, 0.0, 1.0);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

// 高閾値の極薄スターグレア（クロスフィルター）：1/2解像度のHDRブルームから
// 斜め±45°方向へ滑らかに伸ばし、閃光の瞬間だけ上品な光筋を添える
vec3 glareTap(vec2 uv){
  vec3 c = max(texture2D(uBloomTex, uv).rgb, vec3(0.0));
  float mx = max(max(c.r, c.g), c.b);
  float w = smoothstep(uGlareLo, uGlareHi, mx);
  return c * w;
}
vec3 starGlare(vec2 uv){
  vec2 d1 = vec2(1.0, 1.0) * uTexel * 11.0;
  vec2 d2 = vec2(1.0, -1.0) * uTexel * 11.0;
  vec3 g = (glareTap(uv + d1) + glareTap(uv - d1)
          + glareTap(uv + d2) + glareTap(uv - d2)) * 0.55;
  g += (glareTap(uv + d1 * 2.15) + glareTap(uv - d1 * 2.15)
      + glareTap(uv + d2 * 2.15) + glareTap(uv - d2 * 2.15)) * 0.28;
  g += (glareTap(uv + d1 * 3.45) + glareTap(uv - d1 * 3.45)
      + glareTap(uv + d2 * 3.45) + glareTap(uv - d2 * 3.45)) * 0.14;
  return g * 0.16;
}

// 極細スターグレア（新光学モード用）：ぼかし済みuBloomTexではなく
// フル解像度HDR（uTex）から高閾値の閃光点だけを拾い、1px幅の鋭い±45°光芒を描く
vec3 glareTapFull(vec2 uv){
  vec3 c = min(max(texture2D(uTex, uv).rgb, vec3(0.0)), vec3(14.0));
  float mx = max(max(c.r, c.g), c.b);
  float w = smoothstep(uGlareLo, uGlareHi, mx);
  return c * w;
}
vec3 starGlareCrisp(vec2 uv){
  vec2 d1 = vec2(1.0, 1.0) * uTexel * 0.72;
  vec2 d2 = vec2(1.0, -1.0) * uTexel * 0.72;
  vec3 g = vec3(0.0);
  // 1px以下ピッチで連続サンプリングし、途切れのない極細の±45°光芒を描く
  for(int i = 1; i <= 10; i++){
    float fi = float(i);
    float fall = exp(-fi * 0.26);
    g += (glareTapFull(uv + d1 * fi) + glareTapFull(uv - d1 * fi)
        + glareTapFull(uv + d2 * fi) + glareTapFull(uv - d2 * fi)) * fall;
  }
  return g * 0.038;
}

void main(){
  vec3 hdr = fxaa(vUv);
  if(uTonemap < 0.5){
    // 美観モード（全宝石共通・新光学・上品）：
    // 先に露出を適用してから極小ブルームと1px光芒を加算し、uExposureによる靄の増幅を防ぐ。
    // 色相シフトゼロの Khronos PBR Neutral (Kd=0.08) でファイアの彩度を保つ
    hdr = gamutCompress(hdr * uExposure);
    if(uBloomStrength > 0.001){
      vec3 bloom = max(texture2D(uBloomTex, vUv).rgb, vec3(0.0));
      hdr += bloom * (uBloomStrength * 0.22);
      hdr += starGlareCrisp(vUv) * (uBloomStrength * 2.2);
    }
    vec3 mapped = pbrNeutral(gamutCompress(hdr));
    gl_FragColor = vec4(linearToSrgb(mapped), 1.0);
    return;
  }
  // 忠実モード：スターグレアを切り、丸いブルームのみ控えめに添える
  if(uBloomStrength > 0.001){
    vec3 bloom = max(texture2D(uBloomTex, vUv).rgb, vec3(0.0));
    hdr += bloom * (uBloomStrength * 0.45);
  }
  hdr = gamutCompress(hdr * uExposure);
  gl_FragColor = vec4(linearToSrgb(pbrNeutral(hdr)), 1.0);
}
