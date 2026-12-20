precision highp float;
varying vec2 vUv;
uniform vec3 uBase;
uniform float uStrip;
uniform float uSoft;
uniform float uShadow;

// ハイブリッド照明の環境マップ：低DR（0.02〜8.0）のソフトボックス・白レフ・
// 黒カード・背景階調のみを格納する。鋭い閃光点光源とカメラ追従の頭影は
// 宝石シェーダー内で解析評価する。
float rectMask(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft){
  float dc = dot(d, c);
  if(dc < 0.05) return 0.0;
  vec2 p = vec2(dot(d, u), dot(d, v)) / dc;
  float fx = 1.0 - smoothstep(halfSize.x - soft, halfSize.x + soft, abs(p.x));
  float fy = 1.0 - smoothstep(halfSize.y - soft, halfSize.y + soft, abs(p.y));
  return fx * fy;
}
vec3 card(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft, vec3 col, float inten){
  return col * (rectMask(d, c, u, v, halfSize, soft * uSoft) * inten);
}

void main(){
  float lon = (vUv.x - 0.5) * 6.283185307;
  float lat = (vUv.y - 0.5) * 3.141592653;
  float cl = cos(lat);
  vec3 d = vec3(cl * sin(lon), sin(lat), cl * cos(lon));

  // ごく弱い環境の階調：上は空の明るさ、下は台の反射
  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0))
         + vec3(0.045, 0.058, 0.090) * pow(max(d.y, 0.0), 1.5)
         + vec3(0.030, 0.026, 0.020) * exp(-abs(d.y) * 2.5)
         + vec3(0.018, 0.014, 0.010) * pow(max(-d.y, 0.0), 2.0);
  // 頭上の大きなソフトボックス（ASET赤帯〜上方の主ブライトネス源）
  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),
            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);
  // 左上の窓光カード（キー）
  c += card(d, vec3(-0.4470, 0.7748, 0.4470), vec3(0.8918, 0.4252, 0.1547), vec3(-0.0702, 0.4678, -0.8810),
            vec2(0.32, 0.20), 0.06, vec3(1.00, 0.99, 0.96), 1.85);
  // 右上の弱い窓光（フィル：キーより約1段下）
  c += card(d, vec3(0.4658, 0.8073, 0.3623), vec3(0.8840, -0.4426, -0.1503), vec3(0.0390, 0.3903, -0.9199),
            vec2(0.34, 0.22), 0.10, vec3(1.00, 0.98, 0.94), 0.95);
  c += card(d, vec3(0.0000, 0.8619, -0.5070), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.5070, -0.8619),
            vec2(1.00, 0.50), 0.40, vec3(0.95, 0.97, 1.00), 0.85);
  c += card(d, vec3(0.0000, 0.5524, 0.8336), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.8336, -0.5524),
            vec2(1.10, 0.55), 0.45, vec3(0.97, 0.98, 1.00), 0.40);
  // 左右の縦ストリップライト
  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),
            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.10 * uStrip);
  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),
            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.80 * uStrip);
  // 背後の横ストリップライト
  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),
            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.50 * uStrip);
  // 背後左右の弱いカード
  c += card(d, vec3(-0.7547, 0.0503, -0.6541), vec3(0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, -0.7557),
            vec2(0.75, 0.55), 0.40, vec3(0.90, 0.95, 1.00), 0.65);
  c += card(d, vec3(0.7547, 0.0503, -0.6541), vec3(-0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, 0.7557),
            vec2(0.75, 0.55), 0.40, vec3(1.00, 0.94, 0.88), 0.58);
  // 正面下からの弱い照り返し
  c += card(d, vec3(0.0000, -0.3624, 0.9320), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.9320, 0.3624),
            vec2(0.95, 0.38), 0.35, vec3(0.92, 0.96, 1.00), 0.48);
  // 黒カード（ネガティブフィル）：ファセット境界とコントラストを定義
  float dark = 1.0;
  dark *= 1.0 - 0.68 * uShadow * rectMask(d, vec3(-0.3813, 0.0502, 0.9231),
            vec3(0.0618, 0.9977, -0.0287), vec3(-0.9224, 0.0461, -0.3835), vec2(0.78, 0.13), 0.075 * uSoft);
  dark *= 1.0 - 0.68 * uShadow * rectMask(d, vec3(0.3813, 0.0502, 0.9231),
            vec3(-0.0618, 0.9977, -0.0287), vec3(-0.9224, -0.0461, 0.3835), vec2(0.78, 0.13), 0.075 * uSoft);
  dark *= 1.0 - 0.45 * uShadow * rectMask(d, vec3(0.0000, -0.9986, -0.0526),
            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.0526, 0.9986), vec2(1.00, 0.55), 0.30 * uSoft);
  dark *= 1.0 - 0.45 * uShadow * rectMask(d, vec3(0.0000, 0.3489, -0.9371),
            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.9371, -0.3489), vec2(0.55, 0.30), 0.16 * uSoft);
  c *= max(dark, 0.0);

#ifdef ENV_HDR_FLOAT
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
#else
  // WebGL1 / 非float環境の低レンジ RGBM（MaxRange = 16.0）
  vec3 rgb = max(c, vec3(0.0)) / 16.0;
  float m = clamp(max(max(rgb.r, rgb.g), rgb.b), 0.0, 1.0);
  m = ceil(m * 255.0) / 255.0;
  gl_FragColor = vec4(m > 0.0 ? rgb / m : vec3(0.0), m);
#endif
}
