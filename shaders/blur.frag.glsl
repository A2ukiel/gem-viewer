precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;      // 水平: (1/w, 0), 垂直: (0, 1/h)
uniform float uExtract; // 1.0 = 高輝度抽出＋水平ブラー, 0.0 = 垂直ブラー
uniform float uThreshold;

vec3 sampleSrc(vec2 uv){
  vec3 c = max(texture2D(uTex, uv).rgb, vec3(0.0));
  if(uExtract > 0.5){
    // リニアHDR空間でのソフトニー付き高輝度抽出
    float br = max(max(c.r, c.g), c.b);
    float knee = 0.55;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
    c *= contrib;
    // 暴発防止の上限クランプ（単一ピクセルの極端なスパークが画面全体を白くしないように）
    float mx = max(max(c.r, c.g), c.b);
    if(mx > 24.0) c *= 24.0 / mx;
  }
  return c;
}

void main(){
  // 5テクスチャフェッチで9タップ相当の滑らかな分離ガウシアン
  vec2 o1 = uDir * 1.3846153846;
  vec2 o2 = uDir * 3.2307692308;
  vec3 col = sampleSrc(vUv) * 0.2270270270
           + (sampleSrc(vUv + o1) + sampleSrc(vUv - o1)) * 0.3162162162
           + (sampleSrc(vUv + o2) + sampleSrc(vUv - o2)) * 0.0702702703;
  gl_FragColor = vec4(col, 1.0);
}
