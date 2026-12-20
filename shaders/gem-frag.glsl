precision highp float;
varying vec2 vUv;
uniform vec4 uPlanes[57];
uniform mat3 uRot;
uniform float uAspect;
uniform float uTanHalf;
uniform float uYOffset;
uniform float uDist;
uniform float uDispersion;
uniform float uBound2;
uniform float uIor;
uniform float uDispersionBase;
uniform vec4 uAbsAlongA;
uniform vec4 uAbsAlongB;
uniform vec4 uAbsAcrossA;
uniform vec4 uAbsAcrossB;
uniform vec4 uSpecA;
uniform vec4 uSpecB;
uniform vec3 uTint;
uniform vec3 uBase;
uniform float uSharpScale;
uniform float uIntScale;
uniform float uEnvRotX;
uniform float uSparkle;
uniform float uStrip;
uniform float uSoft;
uniform float uShadow;
uniform vec2 uEnvSway;
uniform vec2 uHeadSway;
uniform vec3 uBgTop;
uniform vec3 uBgBottom;
uniform vec3 uFluor;
uniform float uGain;
uniform float uEdge;
uniform float uDesat;
uniform vec3 uHalo;
uniform float uInclStrength;
uniform float uScatterGain;
uniform vec3 uScatterTint;
uniform mat3 uSeedRot;
uniform vec3 uSeedOffset;
uniform float uSeedDensity;
uniform float uSeedIncl;
uniform vec3 uStoneTint;
uniform float uPedestal;
uniform vec4 uProngs[6];
uniform float uGirdleY;
uniform float uClawY;
uniform float uClawIn;
uniform float uPivotY;
uniform vec2 uShadowRadii;
uniform float uShadowMod;
uniform vec3 uCausticTint;
uniform float uCausticStrength;
uniform vec2 uPose;
uniform float uTime;
uniform float uMaterial;
uniform float uShape;
uniform float uCustom;
uniform float uCustomBaseMaterial;
uniform vec4 uCustomEffectsA;
uniform vec2 uCustomEffectsB;
uniform float uCustomPattern;
uniform vec3 uCustomTint;
uniform float uCustomTintAmt;
uniform float uCustomHue;
uniform sampler2D uEnvTex;

vec3 rotX(vec3 v, float a){ float c=cos(a), s=sin(a);
  return vec3(v.x, c*v.y - s*v.z, s*v.y + c*v.z); }
vec3 rotY(vec3 v, float a){ float c=cos(a), s=sin(a);
  return vec3(c*v.x + s*v.z, v.y, -s*v.x + c*v.z); }

// 環境光の強さ（色味は付けない）。表面反射ではuTintを掛け、石内部を通る光は
// この強さに光源の分光分布と石の吸収曲線を掛けて波長ごとに評価する。
// 照明プリセットの切替は、ここのパラメータ群をJS側で補間して滑らかに遷移させる。
// 光源配置全体も時間でわずかに揺らし、石が止まっていても閃光が明滅する。
// 通常の描画では正距円筒図テクスチャ（uEnvTex）へ1回だけ事前ベイクしておき、
// 各シェーダーからの大量インライン展開を避けてコンパイルと描画を軽くする
#ifdef ENV_BAKED
vec3 sampleEnvMap(vec3 d){
  float lon = atan(d.x, d.z);
  float lat = asin(clamp(d.y, -1.0, 1.0));
  vec2 uv = vec2(lon * 0.159154943 + 0.5, lat * 0.318309886 + 0.5);
#ifdef ENV_HDR_FLOAT
  return max(texture2D(uEnvTex, uv).rgb, vec3(0.0));
#else
  vec4 e = texture2D(uEnvTex, uv);
  return e.rgb * (e.a * 16.0);
#endif
}
// 解析点光源（見込み角 1.5°–2.2° 前後、pow() なしの軽量アンチエイリアス評価）。
// テクスチャへ焼かずシェーダーで直接計算することで、鋭いファイアと
// 滑らかなシンチレーションを両立する
vec3 pointSpot(vec3 d, vec3 dir, float halfRad, vec3 col, float inten){
  float dl = dot(d, dir);
  if(dl < 0.965) return vec3(0.0);
  // 照明プリセットの鋭さ（spot=1.0, daylight=0.30, sunset=0.55）で角幅を少し調整
  float w = mix(2.2, 1.0, clamp(uSharpScale, 0.0, 1.0));
  float rOut = halfRad * w;
  float rIn = rOut * 0.42;
  float cOut = cos(rOut);
  float cIn = cos(rIn);
  float core = smoothstep(cOut, cIn, dl);
  float h = clamp((dl - 0.972) * 35.7143, 0.0, 1.0);
  float halo = h * h * 0.065;
  // 立体角エネルギー正規化：点光源が広がるほどピークを抑えて暴発を防ぐ
  float norm = 1.0 / (w * w);
  return col * ((core * norm + halo) * inten * uSparkle);
}
vec3 samplePointLights(vec3 d){
  return pointSpot(d, vec3(0.1200, 0.9398, 0.3199), 0.020, vec3(1.00, 1.00, 1.00), 26.0)
       + pointSpot(d, vec3(-0.5498, 0.7796, 0.2999), 0.017, vec3(0.96, 0.98, 1.00), 21.0)
       + pointSpot(d, vec3(0.6259, 0.7269, -0.2827), 0.017, vec3(1.00, 0.99, 0.96), 21.0)
       + pointSpot(d, vec3(0.0502, 0.5517, -0.8325), 0.019, vec3(1.00, 1.00, 1.00), 19.0);
}
// カメラ追従の観察者頭影（半頂角約 15° のソフトコーン）
float headFactor(vec3 dWorld){
  vec3 headDir = normalize(vec3(0.045 + uHeadSway.x, 0.145 + uHeadSway.y, 0.988));
  float cone = smoothstep(0.945, 0.978, dot(dWorld, headDir)); // 19°〜12°
  return 1.0 - 0.85 * uShadow * cone;
}
vec3 envRaw(vec3 dWorld){
  float head = headFactor(dWorld);
  vec3 d = rotY(dWorld, uEnvSway.x);
  d = rotX(d, uEnvRotX + uEnvSway.y);
  return (sampleEnvMap(d) * head + samplePointLights(d)) * uIntScale;
}
vec3 envCheap(vec3 dWorld){
  vec3 d = rotY(dWorld, uEnvSway.x);
  d = rotX(d, uEnvRotX + uEnvSway.y);
  return sampleEnvMap(d) * uIntScale;
}
#else
// 環境光：宝石撮影のセットを模した構成。細長いストリップライト、明るいカード、
// 暗いカード、観察者の頭の影、少数の小さく強い閃光光源を方向の球面上に置く。
// 明るい領域と暗い領域の境目をはっきりさせることで、ファセットごとに明暗が
// 入れ替わる対比（シンチレーション）が強く出る。カードは中心方向cと長軸u・
// 短軸vの直交フレームで表し、方向dをその平面へ射影した矩形マスクで評価する
float rectMask(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft){
  float dc = dot(d, c);
  if(dc < 0.05) return 0.0;
  vec2 p = vec2(dot(d, u), dot(d, v)) / dc;
  float fx = 1.0 - smoothstep(halfSize.x - soft, halfSize.x + soft, abs(p.x));
  float fy = 1.0 - smoothstep(halfSize.y - soft, halfSize.y + soft, abs(p.y));
  return fx * fy; }
vec3 card(vec3 d, vec3 c, vec3 u, vec3 v, vec2 halfSize, float soft, vec3 col, float inten){
  return col * (rectMask(d, c, u, v, halfSize, soft * uSoft) * inten); }
// 閃光光源：小さく強い芯と、その周りの弱い裾。出口方向が合った瞬間だけ
// ファセットが白く閃き、少しずれると裾の光だけが残る
vec3 sparkle(vec3 d, vec3 dir, vec3 col, float inten){
  float dl = dot(d, dir);
  if(dl < 0.85) return vec3(0.0);
  float core = pow(dl, 1100.0 * uSharpScale);
  float halo = pow(dl, 55.0 + 125.0 * uSharpScale);
  return col * ((core + halo * 0.09) * inten * uSparkle); }
#ifdef SW_SIMPLE_ENV
vec3 envRaw(vec3 dWorld){
  vec3 headDir = normalize(vec3(0.0605 + uHeadSway.x, 0.2016 + uHeadSway.y, 0.9776));
  float head = 1.0 - 0.72 * uShadow
             * (1.0 - smoothstep(0.900, 0.955, dot(dWorld, headDir)));
  vec3 d = rotY(dWorld, uEnvSway.x);
  d = rotX(d, uEnvRotX + uEnvSway.y);
  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0));
  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),
            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);
  c += card(d, vec3(-0.4470, 0.7748, 0.4470), vec3(0.8918, 0.4252, 0.1547), vec3(-0.0702, 0.4678, -0.8810),
            vec2(0.32, 0.20), 0.06, vec3(1.00, 0.99, 0.96), 1.80);
  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),
            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.20 * uStrip);
  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),
            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.90 * uStrip);
  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),
            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.60 * uStrip);
  c += sparkle(d, normalize(vec3(-0.35, 0.85, 0.40)), vec3(1.0), 18.0);
  c += sparkle(d, normalize(vec3(0.45, 0.75, -0.50)), vec3(1.0), 15.0);
  return c * head * uIntScale;
}
#else
vec3 envRaw(vec3 dWorld){
  // 観察者の頭の影：視点の正面やや上を暗くし、明るいファセットと並ぶ
  // 暗いファセット（矢印模様のような対比）を作る。頭もわずかに揺れる
  vec3 headDir = normalize(vec3(0.0605 + uHeadSway.x, 0.2016 + uHeadSway.y, 0.9776));
  float head = 1.0 - 0.72 * uShadow
             * (1.0 - smoothstep(0.900, 0.955, dot(dWorld, headDir)));
  vec3 d = rotY(dWorld, uEnvSway.x);
  d = rotX(d, uEnvRotX + uEnvSway.y);
  // ごく弱い環境の階調：上は空の明るさ、下は台の反射
  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0))
         + vec3(0.045, 0.058, 0.090) * pow(max(d.y, 0.0), 1.5)
         + vec3(0.030, 0.026, 0.020) * exp(-abs(d.y) * 2.5)
         + vec3(0.020, 0.015, 0.010) * pow(max(-d.y, 0.0), 2.0);
  // 頭上の大きなソフトボックス（明るいカード）
  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),
            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);
  // 左上の窓光カード：境目の比較的はっきりした明るい面
  c += card(d, vec3(-0.4470, 0.7748, 0.4470), vec3(0.8918, 0.4252, 0.1547), vec3(-0.0702, 0.4678, -0.8810),
            vec2(0.32, 0.20), 0.06, vec3(1.00, 0.99, 0.96), 1.80);
  // 右上の弱い窓光と、背後上部の広いカード、正面の柔らかい回り込み光。
  // 暗いカードと頭の影で一部が落ちるため、正面にも明暗の階調が残る
  c += card(d, vec3(0.4658, 0.8073, 0.3623), vec3(0.8840, -0.4426, -0.1503), vec3(0.0390, 0.3903, -0.9199),
            vec2(0.34, 0.22), 0.10, vec3(1.00, 0.98, 0.94), 0.95);
  c += card(d, vec3(0.0000, 0.8619, -0.5070), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.5070, -0.8619),
            vec2(1.00, 0.50), 0.40, vec3(0.95, 0.97, 1.00), 0.85);
  c += card(d, vec3(0.0000, 0.5524, 0.8336), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.8336, -0.5524),
            vec2(1.10, 0.55), 0.45, vec3(0.97, 0.98, 1.00), 0.38);
  // 左右の縦ストリップライト：ガードルとクラウンの稜に細長いハイライトを作る
  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),
            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.20 * uStrip);
  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),
            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.90 * uStrip);
  // 背後の横ストリップライト：内部反射で戻る光の主役
  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),
            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.60 * uStrip);
  // 背後左右の弱いカード：パビリオン側の階調を絶やさない
  c += card(d, vec3(-0.7547, 0.0503, -0.6541), vec3(0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, -0.7557),
            vec2(0.75, 0.55), 0.40, vec3(0.90, 0.95, 1.00), 0.65);
  c += card(d, vec3(0.7547, 0.0503, -0.6541), vec3(-0.0380, 0.9987, 0.0330), vec3(0.6549, 0.0, 0.7557),
            vec2(0.75, 0.55), 0.40, vec3(1.00, 0.94, 0.88), 0.58);
  // 正面下からの弱い照り返し
  c += card(d, vec3(0.0000, -0.3624, 0.9320), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.9320, 0.3624),
            vec2(0.95, 0.38), 0.35, vec3(0.92, 0.96, 1.00), 0.50);
  // 暗いカード：正面左右の縦帯、床、背後上部。明るい領域との境目で
  // ファセットが暗く落ち、閃光との対比が生まれる
  float dark = 1.0;
  dark *= 1.0 - 0.62 * uShadow * rectMask(d, vec3(-0.3813, 0.0502, 0.9231),
            vec3(0.0618, 0.9977, -0.0287), vec3(-0.9224, 0.0461, -0.3835), vec2(0.78, 0.13), 0.075 * uSoft);
  dark *= 1.0 - 0.62 * uShadow * rectMask(d, vec3(0.3813, 0.0502, 0.9231),
            vec3(-0.0618, 0.9977, -0.0287), vec3(-0.9224, -0.0461, 0.3835), vec2(0.78, 0.13), 0.075 * uSoft);
  dark *= 1.0 - 0.40 * uShadow * rectMask(d, vec3(0.0000, -0.9986, -0.0526),
            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.0526, 0.9986), vec2(1.00, 0.55), 0.30 * uSoft);
  dark *= 1.0 - 0.40 * uShadow * rectMask(d, vec3(0.0000, 0.3489, -0.9371),
            vec3(1.0, 0.0, 0.0), vec3(0.0, -0.9371, -0.3489), vec2(0.55, 0.30), 0.16 * uSoft);
  c *= dark;
  // 少数の閃光光源：暗いカードの手前に置かれた小さな強い光
  c += sparkle(d, vec3(0.1200, 0.9398, 0.3199), vec3(1.00, 1.00, 1.00), 24.0);
  c += sparkle(d, vec3(-0.5498, 0.7796, 0.2999), vec3(0.96, 0.98, 1.00), 18.0);
  c += sparkle(d, vec3(0.6259, 0.7269, -0.2827), vec3(1.00, 0.99, 0.96), 18.0);
  c += sparkle(d, vec3(-0.2804, 0.8812, -0.3805), vec3(0.97, 0.98, 1.00), 16.0);
  c += sparkle(d, vec3(0.8812, 0.3805, 0.2804), vec3(1.00, 0.97, 0.92), 13.0);
  c += sparkle(d, vec3(-0.9370, 0.3123, -0.1562), vec3(0.94, 0.97, 1.00), 13.0);
  c += sparkle(d, vec3(0.0502, 0.5517, -0.8325), vec3(1.00, 1.00, 1.00), 15.0);
  c += sparkle(d, vec3(0.4519, 0.1807, 0.8736), vec3(1.00, 0.98, 0.94), 10.0);
  return c * head * uIntScale;
}
#endif

// 軽量版の環境光：金具の反射と割れ面の反射用。envRawを何か所にも
// 展開するとシェーダーが肥大化してコンパイルと描画が重くなるため、
// 主要なカードと閃光だけを拾う。金具やフェザーの閃きにはこれで足りる
vec3 envCheap(vec3 dWorld){
  vec3 d = rotY(dWorld, uEnvSway.x);
  d = rotX(d, uEnvRotX + uEnvSway.y);
  vec3 c = uBase * (0.8 + 0.7 * max(d.y, 0.0))
         + vec3(0.045, 0.058, 0.090) * pow(max(d.y, 0.0), 1.5);
  c += card(d, vec3(0.0000, 0.9567, 0.2912), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.2912, -0.9567),
            vec2(1.15, 0.62), 0.35, vec3(0.96, 0.98, 1.00), 1.25);
  c += card(d, vec3(-0.8220, 0.3583, 0.4426), vec3(0.3690, 0.9271, -0.0652), vec3(-0.4337, 0.1098, -0.8943),
            vec2(1.25, 0.13), 0.05, vec3(0.94, 0.97, 1.02), 3.20 * uStrip);
  c += card(d, vec3(0.8220, 0.3583, 0.4426), vec3(-0.3690, 0.9271, -0.0652), vec3(-0.4337, -0.1098, 0.8943),
            vec2(1.25, 0.13), 0.05, vec3(1.02, 0.98, 0.92), 2.90 * uStrip);
  c += card(d, vec3(0.0000, 0.7170, -0.6971), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.6971, -0.7170),
            vec2(1.10, 0.16), 0.06, vec3(0.97, 0.98, 1.00), 2.60 * uStrip);
  c += sparkle(d, vec3(0.1200, 0.9398, 0.3199), vec3(1.00, 1.00, 1.00), 24.0);
  c += sparkle(d, vec3(-0.5498, 0.7796, 0.2999), vec3(0.96, 0.98, 1.00), 18.0);
  c += sparkle(d, vec3(0.0502, 0.5517, -0.8325), vec3(1.00, 1.00, 1.00), 15.0);
  return c * uIntScale;
}
#endif

float fresnel(float cosI, float n1, float n2){
  float f0 = (n1 - n2) / (n1 + n2); f0 *= f0;
  return f0 + (1.0 - f0) * pow(1.0 - cosI, 5.0); }

// 凸多面体への入射：平面群との交差で入口ファセットと隣接法線（マイクロベベル用）を求める
float gEdge = 0.0;
vec3 gSecondN = vec3(0.0, 1.0, 0.0);
#ifdef SW_POLISHED_ENTRY
vec4 entryHit(vec3 ro, vec3 rd){ return vec4(-1.0); }
#else
vec4 entryHit(vec3 ro, vec3 rd){
  float tEnter = -1e9; float tSecond = -1e9; float tExit = 1e9;
  vec3 nEnter = vec3(0.0, 1.0, 0.0); vec3 nSecond = vec3(0.0, 1.0, 0.0);
  for(int i = 0; i < 57; i++){
    vec4 pl = uPlanes[i];
    float dn = dot(pl.xyz, rd);
    float dist = pl.w - dot(pl.xyz, ro);
    if(abs(dn) < 1e-9){ if(dist < 0.0) return vec4(-1.0); continue; }
    float t = dist / dn;
    if(dn < 0.0){
      if(t > tEnter){
        tSecond = tEnter; nSecond = nEnter;
        tEnter = t; nEnter = pl.xyz;
      } else if(t > tSecond){
        tSecond = t; nSecond = pl.xyz;
      }
    } else if(t < tExit){ tExit = t; }
  }
  if(tEnter > tExit || tExit < 0.0) return vec4(-1.0);
  // 面の中央は完全フラットに保ち、ごく細い稜線のみマイクロベベルを掛ける
  gEdge = 1.0 - smoothstep(0.0, 0.005, tEnter - tSecond);
  gSecondN = nSecond;
  return vec4(tEnter, nEnter);
}

// 石の内部から最初に当たるファセット。戻り値 x=距離, yzw=法線
vec4 exitHit(vec3 ro, vec3 rd){
  float tBest = 1e9; vec3 nBest = vec3(0.0, 1.0, 0.0);
  for(int i = 0; i < 57; i++){
    vec4 pl = uPlanes[i];
    float dn = dot(pl.xyz, rd);
    if(dn > 1e-9){
      float t = (pl.w - dot(pl.xyz, ro)) / dn;
      if(t > 1e-5 && t < tBest){ tBest = t; nBest = pl.xyz; }
    }
  }
  if(tBest > 1e8) return vec4(-1.0);
  return vec4(tBest, nBest);
}
#endif

// 波長ごとのRGB応答（CIE等色関数をsRGBへ変換し、等エネルギー光で白になるよう
// 行ごとに正規化したもの）。425/465/505/545nmがA、585/625/660/695nmがB
#ifdef SW_OPAQUE_ONLY
vec3 spectralColor(float pathAlong, float pathAcross, int chan){ return vec3(0.0); }
#else
const vec4 KR_A = vec4(0.0386, -0.0205, -0.1919, -0.0966);
const vec4 KR_B = vec4(0.5839, 0.5471, 0.1250, 0.0144);
const vec4 KG_A = vec4(-0.0468, -0.0128, 0.3096, 0.6012);
const vec4 KG_B = vec4(0.2192, -0.0498, -0.0185, -0.0021);
const vec4 KB_A = vec4(0.3836, 0.7166, 0.0373, -0.0752);
const vec4 KB_B = vec4(-0.0497, -0.0109, -0.0015, -0.0002);

// 経路確定後の波長評価。幾何経路は分散のためにRGB3本だけ追い、各経路が担当する
// 波長帯（青:425-505 / 緑:545-585 / 赤:625-695nm）について、光源の分光分布 ×
// exp(-吸収係数×経路長) を波長ごとに掛けてRGBへ戻す。経路長は多色性のために
// 光軸方向成分と直交成分に分けて蓄積してあるので、吸収は方向ごとに効く。
// アレキサンドライトのように青緑と赤に透過の窓を持つ石では、光源の分光が
// 変わるだけでどちらの窓が勝つかが入れ替わり、変色が自然に出る
vec3 spectralColor(float pathAlong, float pathAcross, int chan){
  vec4 tA = vec4(0.0);
  vec4 tB = vec4(0.0);
  if(chan == 2){ // 青の経路：425/465/505nm
    tA = exp(-(uAbsAlongA * pathAlong + uAbsAcrossA * pathAcross)) * uSpecA
       * vec4(1.0, 1.0, 1.0, 0.0);
  } else if(chan == 1){ // 緑の経路：545/585nm
    tA = exp(-(uAbsAlongA * pathAlong + uAbsAcrossA * pathAcross)) * uSpecA
       * vec4(0.0, 0.0, 0.0, 1.0);
    tB = exp(-(uAbsAlongB * pathAlong + uAbsAcrossB * pathAcross)) * uSpecB
       * vec4(1.0, 0.0, 0.0, 0.0);
  } else { // 赤の経路：625/660/695nm
    tB = exp(-(uAbsAlongB * pathAlong + uAbsAcrossB * pathAcross)) * uSpecB
       * vec4(0.0, 1.0, 1.0, 1.0);
  }
  return vec3(dot(tA, KR_A) + dot(tB, KR_B),
              dot(tA, KG_A) + dot(tB, KG_B),
              dot(tA, KB_A) + dot(tB, KB_B));
}
#endif

// ---------- インクルージョンと色ムラ（石内部の3D場） ----------
// 表面テクスチャではなく、光線が石の中を進む区間を6点でサンプルし、
// 散乱・吸収と色素濃度を経路に沿って積分する。色素濃度は経路長に掛かる
// ので、色ムラは波長評価の吸収と自然に両立する。場の評価は緑の経路でのみ
// 行い、積分結果を赤・青の経路が共有する（分散による経路のずれは小さく、
// 色ごとのノイズも出ないため、性能と見た目の両方に効く）
float gTauExt[5];
float gTauScat[5];
float gPathAlong[5];
float gPathAcross[5];

float hash13(vec3 p){
  p = fract(p * 0.3183099 + vec3(0.10, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 p){
  vec3 i = floor(p); vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x),
                 mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
                 mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z); }
// 第2オクターブは弱く低めにし、画素単位の粒状感（砂っぽさ）を出さない
float fbm(vec3 p){ return 0.78 * vnoise(p) + 0.22 * vnoise(p * 1.93 + vec3(5.2, 1.3, 2.8)); }
float ridged(vec3 p){ return 1.0 - abs(2.0 * vnoise(p) - 1.0); }

// ルチル針のシルク：底面内で60度ずつ向きの違う3方向に伸びる細い筋
float silk(vec3 p, float freq){
  float s = pow(ridged(vec3(p.x * 0.7, p.z * freq, p.y * freq * 1.35)), 3.0);
  vec2 u1 = vec2(0.5, 0.8660); vec2 v1 = vec2(-0.8660, 0.5);
  s = max(s, pow(ridged(vec3(dot(p.xz, u1) * 0.7 + 13.1, dot(p.xz, v1) * freq, p.y * freq * 1.35 + 7.7)), 3.0));
  vec2 u2 = vec2(-0.5, 0.8660); vec2 v2 = vec2(-0.8660, -0.5);
  s = max(s, pow(ridged(vec3(dot(p.xz, u2) * 0.7 + 27.3, dot(p.xz, v2) * freq, p.y * freq * 1.35 + 3.9)), 3.0));
  return s; }
// 光軸方向に伸びるチューブ状内包物
float tubes(vec3 p, float freq){
  return pow(ridged(vec3(p.x * freq, p.z * freq, p.y * 0.65)), 4.0); }
// 小さな結晶・ピンポイント：連続なノイズの高い所だけを、まばらで柔らかい
// 点の集まりにする。格子セルごとの点は境界で途切れて砂粒に見えるため使わない
float specks(vec3 p, float scale, float lo, float hi){
  float s = smoothstep(lo, hi, vnoise(p * scale));
  return s * s; }
// リリーパッド：円盤状の割れに同心円の縞と縁の明るさ
float lilypad(vec3 p, vec3 c, vec3 n, float r){
  vec3 q = p - c;
  float ax = dot(q, n);
  float rr = length(q - n * ax);
  float body = smoothstep(r, r * 0.45, rr) * (0.78 + 0.22 * sin(rr * 20.0));
  float rim = exp(-abs(rr - r) * 16.0);
  return exp(-abs(ax) * 15.0) * (body * 0.70 + rim * 0.60); }
// 雲状・ベール状の内包物
float cloud(vec3 p, float scale, float seed, float lo, float hi){
  return smoothstep(lo, hi, fbm(p * scale + seed)); }
float veil(vec3 p, float seed){
  return smoothstep(0.52, 0.84, fbm(p * vec3(1.25, 2.7, 1.25) + seed)); }

// 石種ごとの内包物と色ムラ。戻り値は (吸収係数, 散乱係数, 色素濃度)。
// 本体は石種ごとにコンパイル時に差し替える（全石種分を1つのシェーダーに
// 入れると、ソフトウェア描画や低性能GPUで全分岐を評価して極端に遅くなるため）
// 個体差は場そのものを回してずらすことで出す。石種ごとの配合はそのままに、
// 内包物の配置と向き、色ムラのパターンが個体ごとに変わる。行列1回分だけなので
// 計算コストはほぼ増えない
#ifdef SW_OPAQUE_ONLY
vec3 inclField(vec3 pStone){ return vec3(0.0, 0.0, 1.0); }
#else
vec3 inclField(vec3 pStone){
  vec3 p = uSeedRot * pStone + uSeedOffset;
__INCL_BODY__
}
#endif

// ---------- 割れ面（フェザー）の鏡面反射 ----------
// 割れは薄い空気の層なので、石の中から当たると角度によって全反射し、
// 鏡のように白く光る。曇りとして積分するだけではこの閃きが出ないため、
// 内部区間が割れ面（個体の場の座標で定義した平面）を横切るかを解析的に調べ、
// 横切った点で反射した光線をもう1本だけ出口まで追って環境光を拾う。
// 評価は緑の経路で1画素に最大1回だけに限る
float gCrackAmt = 0.0;
float gCrackScore = 0.0;
float gCrackT = 0.0;
vec3 gCrackNSeed = vec3(0.0, 1.0, 0.0);
vec3 gCrackHitSeed = vec3(0.0);
void testCrack(vec3 a, vec3 b, vec3 nSeed, float off, vec3 center, float radius, float strength){
  float da = dot(nSeed, a) - off;
  float db = dot(nSeed, b) - off;
  if(da * db >= 0.0) return;
  float t = da / (da - db);
  vec3 hit = mix(a, b, t);
  float r = length(hit - center);
  if(r > radius * 1.30) return;
  float edge = radius * (0.72 + 0.55 * vnoise(hit * 2.3 + off * 7.0));
  float mask = smoothstep(edge, edge * 0.40, r);
  if(mask < 0.02) return;
  mask *= 0.55 + 0.45 * vnoise(hit * 3.2 + off * 13.0);
  float amt = mask * strength;
  float score = amt * (1.15 - t);
  if(score > gCrackScore){
    gCrackScore = score; gCrackAmt = amt; gCrackT = t;
    gCrackNSeed = nSeed; gCrackHitSeed = hit;
  }
}
// 石種ごとの割れ面。レシピごとにコンパイル時に差し替える
#ifdef SW_OPAQUE_ONLY
void crackPlanes(vec3 aSeed, vec3 bSeed){}
#else
void crackPlanes(vec3 aSeed, vec3 bSeed){
__CRACK_BODY__
}
#endif
// 屈折率の高い側から空気層へ当たる場合のフレネル反射率（全反射を含む厳密式）。
// 通常のSchlick近似では臨界角を超えても反射率が上がらず、鏡面にならない
float fresnelDense(float cosI, float n){
  float sin2T = n * n * (1.0 - cosI * cosI);
  if(sin2T >= 1.0) return 1.0;
  float cosT = sqrt(1.0 - sin2T);
  float rs = (n * cosI - cosT) / (n * cosI + cosT);
  float rp = (n * cosT - cosI) / (n * cosT + cosI);
  return 0.5 * (rs * rs + rp * rp); }

// 1色分の光線追跡：表面反射＋屈折入射＋内部全反射の繰り返し＋出口屈折。
// 戻り値はRGBで、表面反射は光源の色味そのまま、内部を通った光は波長評価で色が付く
#ifdef SW_POLISHED_ONLY
vec3 traceChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){ return vec3(0.0); }
#else
// 極低ラフネスGGX法線分布（マイクロベベル1次表面反射用）
float ggxD(float ndh, float alpha){
  float a2 = alpha * alpha;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265 * denom * denom + 1e-6);
}
vec3 microBevelSpec(vec3 nW, vec3 vW, float edge, float F){
  float alpha = mix(0.006, 0.042, edge);
  vec3 l0 = rotX(rotY(vec3(0.1200, 0.9398, 0.3199), -uEnvSway.x), -(uEnvRotX + uEnvSway.y));
  vec3 l1 = rotX(rotY(vec3(-0.5498, 0.7796, 0.2999), -uEnvSway.x), -(uEnvRotX + uEnvSway.y));
  vec3 l2 = rotX(rotY(vec3(0.6259, 0.7269, -0.2827), -uEnvSway.x), -(uEnvRotX + uEnvSway.y));
  float ndv = max(dot(nW, vW), 0.001);
  vec3 acc = vec3(0.0);
  vec3 h0 = normalize(l0 + vW);
  acc += vec3(1.00, 1.00, 1.00) * ggxD(max(dot(nW, h0), 0.0), alpha) * max(dot(nW, l0), 0.0) * 0.015;
  vec3 h1 = normalize(l1 + vW);
  acc += vec3(0.96, 0.98, 1.00) * ggxD(max(dot(nW, h1), 0.0), alpha) * max(dot(nW, l1), 0.0) * 0.013;
  vec3 h2 = normalize(l2 + vW);
  acc += vec3(1.00, 0.99, 0.96) * ggxD(max(dot(nW, h2), 0.0), alpha) * max(dot(nW, l2), 0.0) * 0.013;
  // 平坦面では控えめにし、稜線（マイクロベベル）に沿って繊細な光の筋が走るようにする
  float edgeMask = 0.15 + edge * 1.25;
  return min(acc, vec3(20.0)) * (F * uSparkle * uIntScale * edgeMask * (0.35 + 0.65 * ndv));
}

vec3 traceChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){
  vec3 n = entry.yzw;
  vec3 p = ro + rd * entry.x;
  float F = fresnel(max(-dot(rd, n), 0.0), 1.0, ior);
  // 1次表面反射のみマイクロベベル法線補間＋極低ラフネスGGXを適用する
  vec3 total = vec3(0.0);
  if(chan == 1){
    vec3 nSpec = normalize(mix(n, gSecondN, 0.48 * gEdge));
    vec3 nSpecW = normalize(uRot * nSpec);
    vec3 vW = normalize(-(uRot * rd));
    total = (envRaw(uRot * reflect(rd, nSpec)) * F + microBevelSpec(nSpecW, vW, gEdge, F)) * uTint;
  }
  vec3 d = refract(rd, n, 1.0 / ior);
  float weight = 1.0 - F;
  vec3 pos = p;
  float path = 0.0;
  float pathAlong = 0.0;  // 経路長の光軸方向成分（多色性用、色素濃度で重み付け）
  float pathAcross = 0.0; // 経路長の直交成分
  float tauExt = 0.0;     // 内包物による吸収・散乱の光学的深さ
  float tauScat = 0.0;    // うち散乱して柔らかく戻る分
  bool crackDone = false; // 割れ面の反射は1画素に最大1回だけ評価する
  for(int b = 0; b < 5; b++){
    vec4 ex = exitHit(pos, d);
    if(ex.x < 0.0) break;
    vec3 n2 = ex.yzw;
    vec3 p2 = pos + d * ex.x;
    path += ex.x;
    float axis = abs(d.y); axis *= axis;
    if(chan == 1){
      // 緑の経路で内部区間を6点サンプルし、色素濃度と内包物を積分する。
      // サンプル数を増やすことで、経路が少しずれたときの積分の
      // ばらつき（粒状感）を抑える。
      // 強さ0では場を評価せず、従来のクリーンな石とまったく同じになる
      if(uInclStrength > 0.001){
        float sub = ex.x * 0.1666667;
        for(int si = 0; si < 6; si++){
          vec3 sp = pos + d * (ex.x * (float(si) + 0.5) * 0.1666667);
          vec3 f = inclField(sp);
          float conc = (1.0 + (f.z - 1.0) * uInclStrength) * uSeedDensity;
          pathAlong += sub * axis * conc;
          pathAcross += sub * (1.0 - axis) * conc;
          tauExt += f.x * sub * uInclStrength * uSeedIncl;
          tauScat += f.y * sub * uInclStrength * uSeedIncl;
        }
      } else {
        // クリーンな石でも個体ごとの色の濃さだけは残る
        pathAlong += ex.x * axis * uSeedDensity;
        pathAcross += ex.x * (1.0 - axis) * uSeedDensity;
      }
      // 赤・青の経路が同じ積分結果を共有できるよう記録する
      for(int r = 0; r < 5; r++){
        if(r >= b){
          gTauExt[r] = tauExt; gTauScat[r] = tauScat;
          gPathAlong[r] = pathAlong; gPathAcross[r] = pathAcross;
        }
      }
      // 割れ面の鏡面反射：内部区間がフェザーを横切ったら、そこで反射した
      // 光線を出口まで追い、出口方向の環境光を石の色味で拾う。臨界角を
      // 超えると全反射して鏡のように白く閃き、浅い角度ではほぼ消える。
      // 表面反射と同じく波長帯に分かれないので緑の経路でのみ加える
      if(!crackDone && uInclStrength > 0.001){
        gCrackAmt = 0.0; gCrackScore = 0.0;
        crackPlanes(uSeedRot * pos + uSeedOffset, uSeedRot * p2 + uSeedOffset);
        float crackAmt = gCrackAmt * clamp(uInclStrength, 0.0, 1.25)
                       * clamp(uSeedIncl, 0.6, 1.3);
        if(crackAmt > 0.035){
          crackDone = true;
          vec3 nCrack = normalize(vec3(dot(uSeedRot[0], gCrackNSeed),
                                       dot(uSeedRot[1], gCrackNSeed),
                                       dot(uSeedRot[2], gCrackNSeed)));
          // 割れ面の凹凸で法線をわずかに散らし、一様な鏡面にしない。
          // 摂動は連続なノイズで与える（ハッシュだと画素ごとに法線が
          // 跳んで、反射が砂粒のようにちらつく）
          nCrack = normalize(nCrack + 0.09 * (vec3(
            vnoise(gCrackHitSeed * 2.6), vnoise(gCrackHitSeed * 2.6 + 19.7),
            vnoise(gCrackHitSeed * 2.6 + 41.3)) - 0.5));
          if(dot(d, nCrack) > 0.0) nCrack = -nCrack;
          float fCrack = fresnelDense(max(-dot(d, nCrack), 0.0), ior);
          vec3 dRefl = reflect(d, nCrack);
          vec3 crackPos = mix(pos, p2, gCrackT);
          vec4 exR = exitHit(crackPos + dRefl * 0.003, dRefl);
          if(exR.x > 0.0){
            vec3 outRefl = refract(dRefl, -exR.yzw, ior);
            if(dot(outRefl, outRefl) > 0.5){
              float fExit = fresnel(max(dot(dRefl, exR.yzw), 0.0), ior, 1.0);
              vec3 eRefl = envCheap(uRot * outRefl) * uTint * 1.15;
              float attCrack = exp(-(tauExt / (1.0 + tauExt * 0.32)) * (0.45 + 0.55 * gCrackT));
              total += weight * crackAmt * fCrack * (1.0 - fExit)
                     * attCrack * eRefl * uStoneTint;
            }
          }
        }
      }
    } else {
      tauExt = gTauExt[b]; tauScat = gTauScat[b];
      pathAlong = gPathAlong[b]; pathAcross = gPathAcross[b];
    }
    vec3 outDir = refract(d, -n2, ior);
    float F2;
    if(dot(outDir, outDir) < 0.5){
      F2 = 1.0; // 全反射：光は石の中に留まる
    } else {
      F2 = fresnel(max(dot(d, n2), 0.0), ior, 1.0);
      float e = dot(envRaw(uRot * outDir), vec3(0.3333)); // 出口方向の光の強さ
      // 内包物による減衰と、散乱して柔らかく戻る光。散乱光は短い経路分の
      // 吸収だけ受けるので石の色を帯びたミルキーな光になり、表面反射には
      // 掛からないため閃光とファイアは潰れない
      // 光学的深さには上限を付け、濃い個体や内包物×2でも曇りが
      // 飽和して画素ごとの明暗差（砂っぽさ）にならないようにする
      float att = exp(-tauExt / (1.0 + tauExt * 0.32));
      float scatAmt = 1.0 - exp(-tauScat / (1.0 + tauScat * 0.50));
      vec3 spec = spectralColor(pathAlong, pathAcross, chan);
      vec3 specShort = spectralColor(pathAlong * 0.30, pathAcross * 0.30, chan);
      total += weight * (1.0 - F2) * (e * spec * att
             + uScatterGain * scatAmt * (0.20 + 0.45 * min(e, 1.6)) * specShort * uScatterTint);
      // 蛍光を持つ石だけ、内部を通った光の一部が発光して戻る（これも1経路のみ）
      if(chan == 1 && dot(uFluor, uFluor) > 0.0)
        total += weight * (1.0 - F2) * uFluor * (1.0 - exp(-path * 0.7)) * (0.4 + 0.6 * min(e, 1.0));
    }
    weight *= F2;
    if(weight < 0.01) break;
    d = reflect(d, n2);
    pos = p2;
  }
  return total;
}
#endif

vec3 background(vec2 uv, vec3 rd){
  vec3 c = mix(uBgBottom, uBgTop, smoothstep(-1.0, 1.0, uv.y));
  // 石の背後の柔らかい光の輪と、下の台座の反射光
  float halo = exp(-dot(uv - vec2(0.0, uYOffset), uv - vec2(0.0, uYOffset)) * 2.6);
  vec3 haloCol = uHalo;
  c += haloCol * halo;
  vec2 fp = (uv - vec2(0.0, uYOffset - 0.78)) * vec2(1.0, 3.2);
  c += haloCol * 0.55 * exp(-dot(fp, fp) * 3.0);
  float vig = 1.0 - 0.42 * dot(uv * vec2(0.72, 1.0), uv * vec2(0.72, 1.0));
  return c * max(vig, 0.25);
}

// ---------- 台座と影・集光 ----------
// 爪とバスケットは石の座標で定義して石と一緒に傾き、カットの輪郭に合わせて
// 爪の位置が変わる。支柱とベースと床は世界座標に置く。形状はカプセルと
// 楕円体の解析的交差だけで作り、球面追跡のような重い処理は使わない
const float GROUND_Y = -1.62;
float raySphere(vec3 ro, vec3 rd, vec3 c, float r, out vec3 n){
  vec3 oc = ro - c;
  float b = dot(oc, rd);
  float h = b * b - dot(oc, oc) + r * r;
  if(h < 0.0) return -1.0;
  float t = -b - sqrt(h);
  if(t < 0.0) return -1.0;
  n = (oc + rd * t) / r;
  return t; }
float rayCapsule(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, out vec3 n){
  vec3 ba = b - a;
  vec3 oa = ro - a;
  float baba = dot(ba, ba);
  float bard = dot(ba, rd);
  float baoa = dot(ba, oa);
  float a2 = baba - bard * bard;
  float best = -1.0;
  if(a2 > 1e-6){
    float b2 = baba * dot(rd, oa) - baoa * bard;
    float c2 = baba * dot(oa, oa) - baoa * baoa - r * r * baba;
    float h = b2 * b2 - a2 * c2;
    if(h >= 0.0){
      float t = (-b2 - sqrt(h)) / a2;
      float y = baoa + t * bard;
      if(t > 0.0 && y > 0.0 && y < baba){
        n = (oa + rd * t - ba * (y / baba)) / r;
        best = t;
      }
    }
  }
  vec3 nCap;
  float tCap = raySphere(ro, rd, a, r, nCap);
  if(tCap > 0.0 && (best < 0.0 || tCap < best)){ best = tCap; n = nCap; }
  tCap = raySphere(ro, rd, b, r, nCap);
  if(tCap > 0.0 && (best < 0.0 || tCap < best)){ best = tCap; n = nCap; }
  return best; }
float rayEllipsoid(vec3 ro, vec3 rd, vec3 c, vec3 radii, out vec3 n){
  vec3 oc = (ro - c) / radii;
  vec3 rds = rd / radii;
  float A = dot(rds, rds);
  float B = dot(oc, rds);
  float h = B * B - A * (dot(oc, oc) - 1.0);
  if(h < 0.0) return -1.0;
  float t = (-B - sqrt(h)) / A;
  if(t < 0.0) return -1.0;
  vec3 p = ro + rd * t;
  n = normalize((p - c) / (radii * radii));
  return t; }
float gMetalT = 1e9;
vec3 gMetalN = vec3(0.0, 1.0, 0.0);
float gMetalKind = 1.0; // 1=金具, 2=暗いベース, 3=ベースの縁
void considerMetal(float t, vec3 nW, float kind){
  if(t > 0.0 && t < gMetalT){ gMetalT = t; gMetalN = nW; gMetalKind = kind; } }
vec3 shadeMetal(vec3 rdW, vec3 nW, float kind){
  vec3 refl = envCheap(reflect(rdW, nW)) * uTint;
  float fres = pow(1.0 - max(dot(-rdW, nW), 0.0), 3.0);
  float key = max(dot(nW, normalize(vec3(-0.42, 0.78, 0.46))), 0.0);
  if(kind > 1.5 && kind < 2.5){
    return refl * vec3(0.10, 0.11, 0.14)
         + vec3(0.034, 0.038, 0.050) * (0.35 + 0.65 * max(nW.y, 0.0)) * uIntScale
         + fres * vec3(0.05, 0.06, 0.08);
  }
  vec3 gold = vec3(1.00, 0.72, 0.38) * (kind > 2.5 ? 0.70 : 1.0);
  return refl * gold * 1.05
       + gold * (0.10 + 0.32 * key) * uTint * uIntScale
       + fres * gold * 0.16 * uTint;
}
// 集光模様：リッジノイズの細い筋を2層重ね、石を通った色の光の網にする。
// 石の向きと個体で模様がずれ、止まっている間は時間でも進まない
float causticPattern(vec2 q, float t){
  float a = pow(ridged(vec3(q * 1.55, t)), 5.0);
  float b = pow(ridged(vec3(q * 3.10 + 7.3, t * 1.3 + 2.0)), 7.0);
  return a * 0.80 + b * 0.70; }
vec3 shadeGround(vec3 roW, vec3 rdW, float tGround, vec2 uvA){
  vec3 p = roW + rdW * tGround;
  vec3 ground = mix(uBgBottom * 2.8, uBgTop * 0.72,
                    exp(-length(p.xz - vec2(0.0, -0.30)) * 0.55));
  vec2 pool = p.xz - vec2(0.0, -0.25);
  ground += uTint * 0.078 * uIntScale * exp(-dot(pool, pool) * 0.40);
  vec2 smear = (p.xz - vec2(0.0, 0.05)) * vec2(1.0, 1.7);
  ground += uHalo * 0.32 * exp(-dot(smear, smear) * 1.35);
  // 石の影：光源と反対側へ寄った柔らかい楕円。非円形カットでは向きで形が変わる
  vec2 radii = uShadowRadii * 1.12;
  radii.x *= 1.0 + uShadowMod * 0.10 * cos(uPose.x * 2.0);
  radii.y *= 1.0 - uShadowMod * 0.08 * cos(uPose.x * 2.0);
  vec2 shadowC = vec2(0.80 + 0.10 * sin(uPose.x) + uEnvSway.x * 1.6,
                      0.02 + 0.05 * cos(uPose.y * 2.0));
  float dShadow = length((p.xz - shadowC) / radii);
  float shadow = 1.0 - 0.62 * uShadow * smoothstep(1.18, 0.52, dShadow);
  // 真珠の球体（uShape=2）は台座が無いので、ベースの影も落とさない
  if(uShape < 1.5){
    vec2 dBase = (p.xz - vec2(0.0, -0.36)) / vec2(1.02, 0.72);
    shadow *= 1.0 - 0.38 * smoothstep(1.12, 0.58, length(dBase));
  }
  ground *= shadow;
  // 集光：影の中に石の色の光の網が落ちる。影で暗くした後に加える
  vec2 causticC = vec2(0.64 - 0.09 * sin(uPose.x), 0.22);
  float dCaustic = length((p.xz - causticC) / vec2(1.00, 0.62));
  float mask = smoothstep(1.25, 0.30, dCaustic);
  if(mask > 0.01 && uCausticStrength > 0.01){
    vec2 q = p.xz * 3.0 + vec2(uPose.x * 1.25, uPose.y * 0.85)
           + uSeedOffset.xz * 1.6;
    float pat = causticPattern(q, uTime * 0.045 + uPose.x * 0.85);
    ground += (uCausticTint * pat + vec3(1.0) * pat * pat * 0.30)
            * mask * uCausticStrength * 0.72;
  }
  float fog = 1.0 - exp(-max(tGround - 4.6, 0.0) * 0.34);
  return mix(ground, background(uvA, rdW), fog);
}

// ---------- カボション・球体（真珠）と不透明・半透明材質 ----------
// カボションは楕円体（中心CAB_C・半径CAB_R）の上部を平面CAB_BASEで
// 切ったドーム、真珠は中心が原点の球体（半径SPHERE_R）。
// オパールの遊色とキャッツアイの帯は、表面に色を貼るのではなく、
// 視線と光源方向（照明プリセットのカード位置・揺れ・傾きを含む）から
// 毎画素計算するので、石の揺れや照明の切替で色と帯が実際に移る
#ifdef SW_FACETED_ENTRY
const vec3 CAB_C = vec3(0.0, -0.10, 0.0);
const vec3 CAB_R = vec3(0.80, 0.68, 1.02);
const float CAB_BASE = -0.34;
const float SPHERE_R = 0.88;
vec4 cabEntry(vec3 ro, vec3 rd, out float chord){ chord = 0.0; return vec4(-1.0); }
float cabExit(vec3 ro, vec3 rd, out vec3 n){ n = vec3(0.0, 1.0, 0.0); return -1.0; }
vec4 sphereEntry(vec3 ro, vec3 rd, out float chord){ chord = 0.0; return vec4(-1.0); }
#else
const vec3 CAB_C = vec3(0.0, -0.10, 0.0);
const vec3 CAB_R = vec3(0.80, 0.68, 1.02);
const float CAB_BASE = -0.34;
// ドームへの入射。戻り値 x=距離, yzw=法線。chord は楕円体の弦の長さ（厚み）
vec4 cabEntry(vec3 ro, vec3 rd, out float chord){
  chord = 0.0;
  vec3 oc = (ro - CAB_C) / CAB_R;
  vec3 rds = rd / CAB_R;
  float A = dot(rds, rds);
  float B = dot(oc, rds);
  float h = B * B - A * (dot(oc, oc) - 1.0);
  if(h < 0.0) return vec4(-1.0);
  float sq = sqrt(h);
  float t0 = (-B - sq) / A;
  float t1 = (-B + sq) / A;
  if(t1 < 0.0) return vec4(-1.0);
  chord = t1 - max(t0, 0.0);
  float bestT = 1e9;
  vec3 bestN = vec3(0.0, 1.0, 0.0);
  if(t0 > 0.0){
    vec3 p0 = ro + rd * t0;
    if(p0.y >= CAB_BASE){
      bestT = t0;
      bestN = normalize((p0 - CAB_C) / (CAB_R * CAB_R));
    }
  }
  // 底面（平面の円盤）を下から見る場合
  if(rd.y > 1e-6){
    float tb = (CAB_BASE - ro.y) / rd.y;
    if(tb > 0.0 && tb < bestT && tb >= t0 && tb <= t1){
      vec3 pb = ro + rd * tb;
      float sy = (CAB_BASE - CAB_C.y) / CAB_R.y;
      float sc = sqrt(max(0.0, 1.0 - sy * sy));
      vec2 q = vec2(pb.x / (CAB_R.x * sc), pb.z / (CAB_R.z * sc));
      if(dot(q, q) <= 1.0){ bestT = tb; bestN = vec3(0.0, -1.0, 0.0); }
    }
  }
  if(bestT > 1e8) return vec4(-1.0);
  return vec4(bestT, bestN);
}
// 石の内部からドーム／底面を出る点（透明カボションの屈折用）
float cabExit(vec3 ro, vec3 rd, out vec3 n){
  vec3 oc = (ro - CAB_C) / CAB_R;
  vec3 rds = rd / CAB_R;
  float A = dot(rds, rds);
  float B = dot(oc, rds);
  float h = B * B - A * (dot(oc, oc) - 1.0);
  if(h < 0.0){ n = vec3(0.0, 1.0, 0.0); return -1.0; }
  float t = (-B + sqrt(h)) / A;
  vec3 p = ro + rd * t;
  if(p.y < CAB_BASE && rd.y < -1e-6){
    float tb = (CAB_BASE - ro.y) / rd.y;
    if(tb > 0.0){ n = vec3(0.0, -1.0, 0.0); return tb; }
  }
  n = normalize((p - CAB_C) / (CAB_R * CAB_R));
  return t;
}
// 真珠の球体への入射。戻り値 x=距離, yzw=法線。chord は球の弦の長さ
const float SPHERE_R = 0.88;
vec4 sphereEntry(vec3 ro, vec3 rd, out float chord){
  chord = 0.0;
  float b = dot(ro, rd);
  float h = b * b - dot(ro, ro) + SPHERE_R * SPHERE_R;
  if(h < 0.0) return vec4(-1.0);
  float sq = sqrt(h);
  float t = -b - sq;
  if(t < 0.0) return vec4(-1.0);
  chord = 2.0 * sq;
  vec3 p = ro + rd * t;
  return vec4(t, p / SPHERE_R);
}
#endif
// 照明環境の座標で定義した光源方向を世界座標へ戻す（envRaw の逆変換）。
// 照明プリセットの傾きと光源の揺れが、遊色と帯の位置にも効く
vec3 envToWorld(vec3 d){
  d = rotX(d, -(uEnvRotX + uEnvSway.y));
  d = rotY(d, -uEnvSway.x);
  return normalize(d);
}
vec3 hash33(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx); }
// 波長(nm)からRGBへの近似。遊色の干渉色を単色光らしく飽和させる
vec3 wavelengthRGB(float w){
  float d1 = (w - 612.0) / 58.0;
  float d2 = (w - 690.0) / 34.0;
  float d3 = (w - 442.0) / 26.0;
  float d4 = (w - 535.0) / 52.0;
  float d5 = (w - 585.0) / 30.0;
  float d6 = (w - 462.0) / 42.0;
  float d7 = (w - 415.0) / 24.0;
  vec3 c = vec3(exp(-d1 * d1) + 0.55 * exp(-d2 * d2) + 0.35 * exp(-d3 * d3),
                exp(-d4 * d4) + 0.35 * exp(-d5 * d5),
                exp(-d6 * d6) + 0.45 * exp(-d7 * d7));
  return c / max(max(c.r, c.g), max(c.b, 0.001));
}
// 遊色パッチの領域分割（ジッタ付きボロノイ）。セルごとにシリカ球の
// 格子面の向きと周期が違う個体として扱う。edge はセル境界までの距離で、
// パッチの縁を柔らかく落とすのに使う
void opalPatch(vec3 q, out vec3 ch, out vec3 ch2, out float edge){
  vec3 ip = floor(q);
  vec3 fp = fract(q);
  float f1 = 8.0;
  float f2 = 8.0;
  vec3 id = vec3(0.0);
  for(int i = -1; i <= 1; i++)
  for(int j = -1; j <= 1; j++)
  for(int k = -1; k <= 1; k++){
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 r = g + hash33(ip + g) - fp;
    float d = dot(r, r);
    if(d < f1){ f2 = f1; f1 = d; id = ip + g; }
    else if(d < f2){ f2 = d; }
  }
  ch = hash33(id + 17.31);
  ch2 = hash33(id + 43.73);
  edge = sqrt(f2) - sqrt(f1);
}
// 1つの光源に対する遊色。格子面の法線 m と、光源と視線の二等分方向 H が
// 合う粒だけが光り、角度が開くほど干渉波長が短い側へ移る
// （ブラッグ反射の青方偏移）。
// 実物の遊色は大きな滑らかな色面ではなく、小さな色の粒やモザイク状の
// パッチが偏って集まり、全体として大きな閃光に見える。そこで階層構造
// にする：大きな集まり（クラスタ）が「どこに色が出るか」「どの色の
// 系統か」「どの角度で光るか」を決め、その中で小さな粒（ボロノイセル）
// が個々に強弱と色のずれを持って光る。粒の大きさは場所ごとに変え、
// 細かい粒の領域と少し大きな粒の領域を混ぜて、均一なノイズにしない
vec4 opalPlay(vec3 q, float scale, vec3 Hseed, float hasThr, float strength){
  vec3 ch;
  vec3 ch2;
  float edge;
  // 集まりの場：色の出る領域と出ない領域の偏りを作る
  float cluster = fbm(q * 1.45 + vec3(3.1, 7.7, 1.9));
  float cluster2 = fbm(q * 3.05 + vec3(11.3, 2.9, 6.1));
  float presence = cluster * 0.68 + cluster2 * 0.32;
  // 粒の大きさは領域ごとにばらつかせる（細粒の場所と粗めの場所）
  float sizeField = fbm(q * 2.0 + vec3(8.4, 4.2, 9.6));
  float sc = scale * mix(0.62, 1.50, sizeField);
  // 粒の境界を歪ませ、直線的なモザイク模様にしない。歪みの周波数は
  // 粒より低くして、数粒単位で形がうねる程度に留める
  vec3 qw = q * sc + 0.75 * (vec3(fbm(q * sc * 0.55),
                                  fbm(q * sc * 0.55 + 19.1),
                                  fbm(q * sc * 0.55 + 37.7)) - 0.5);
  opalPatch(qw, ch, ch2, edge);
  // 濃淡は粒より大きな尺度で付け、粒ごとに明るさが少しずつ違う程度に
  // する（粒の内部で細かくざらつかせるとノイズに見えるため）
  float mottle = fbm(q * 3.4 + ch.x * 23.0);
  float mask = smoothstep(0.0, 0.38, edge);
  mask *= 0.45 + 0.55 * smoothstep(0.25, 0.75, mottle);
  // 色が出るかどうかは集まりの場で主に決め、粒ごとの抽選は弱く混ぜる。
  // 集まりの外では色が出ず、乳白色の地が大きく残る
  float has = smoothstep(hasThr - 0.08, hasThr + 0.24,
                         presence + (ch.z - 0.5) * 0.16);
  // 格子面の向きは集まりで揃え気味にし、粒ごとのずれを混ぜる。
  // 集まり全体が角度で現れて消えつつ、粒ごとに点滅の差が出る
  vec3 mc = normalize(vec3(
      (fbm(q * 1.30 + vec3(5.9, 1.2, 8.8)) - 0.5) * 1.7,
      0.72 + 0.50 * fbm(q * 1.30 + vec3(2.2, 9.4, 4.6)),
      (fbm(q * 1.30 + vec3(9.1, 6.3, 0.7)) - 0.5) * 1.7));
  vec3 mg = normalize(vec3((ch.x - 0.5) * 1.55,
                           0.62 + 0.55 * ch2.x,
                           (ch.y - 0.5) * 1.55));
  vec3 m = normalize(mix(mc, mg, 0.42));
  float align = clamp(dot(Hseed, m), 0.0, 1.0);
  // 色の系統も集まりで決め、粒はその周辺でずれる。青緑を基調にし、
  // 赤は一部の集まりだけに寄せる（虹色の粒が均一に散らばると
  // 樹脂細工らしく見えるため）
  float clusterLambda = mix(455.0, 710.0,
      pow(fbm(q * 1.50 + vec3(7.7, 3.3, 5.5)), 1.35));
  float grainLambda = mix(450.0, 725.0, pow(ch2.y, 1.7));
  float lambdaMax = mix(clusterLambda, grainLambda, 0.30);
  float lambda = lambdaMax * pow(max(align, 0.001), 0.65)
               * mix(0.96, 1.04, mottle);
  // 角度選択性：粒ごとに光る角度の幅が違い、狭いものは揺れで
  // ふっと現れて消え、広いものはゆっくり色を変えながら残る
  float width = mix(3.5, 7.0, fract(ch.x * 7.31 + ch.y * 3.17));
  float inten = pow(align, width) * mask * has
              * (0.55 + 0.85 * ch2.z) * 1.75;
  vec3 pc = wavelengthRGB(lambda);
  pc = mix(vec3(dot(pc, vec3(0.3333))), pc, 0.84);
  return vec4(pc, inten * strength);
}
// 透明カボションの1色分の屈折。ドームを通る経路長で波長評価し、
// 内包物場も経路に沿って積分する（ファセット石と同じ石種パラメータを使う）
#if defined(SW_TRACE_ONLY) || defined(SW_OPAQUE_ONLY)
vec3 cabChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){ return vec3(0.0); }
#else
vec3 cabChannel(vec3 ro, vec3 rd, vec4 entry, float ior, int chan){
  vec3 n = normalize(entry.yzw);
  vec3 p = ro + rd * entry.x;
  vec3 d = refract(rd, n, 1.0 / ior);
  vec3 n2;
  float t;
  if(uShape > 1.5){
    t = -2.0 * dot(p, d);
    if(t < 0.001) return vec3(0.0);
    n2 = normalize(p + d * t);
  } else {
    t = cabExit(p + d * 0.001, d, n2);
  }
  if(t < 0.0) return vec3(0.0);
  float axis = abs(d.y);
  axis *= axis;
  float pathAlong = t * axis * uSeedDensity;
  float pathAcross = t * (1.0 - axis) * uSeedDensity;
  float tauExt = 0.0;
  float tauScat = 0.0;
  if(uInclStrength > 0.001){
    pathAlong = 0.0;
    pathAcross = 0.0;
    for(int si = 0; si < 4; si++){
      vec3 sp = p + d * (t * (float(si) + 0.5) * 0.25);
      vec3 f = inclField(sp);
      float conc = (1.0 + (f.z - 1.0) * uInclStrength) * uSeedDensity;
      pathAlong += t * 0.25 * axis * conc;
      pathAcross += t * 0.25 * (1.0 - axis) * conc;
      tauExt += f.x * t * 0.25 * uInclStrength * uSeedIncl;
      tauScat += f.y * t * 0.25 * uInclStrength * uSeedIncl;
    }
  }
  vec3 outDir = refract(d, -n2, ior);
  float wgt = 1.0;
  if(dot(outDir, outDir) < 0.5){ outDir = reflect(d, n2); wgt = 0.55; }
  float e = dot(envRaw(uRot * outDir), vec3(0.3333));
  float att = exp(-tauExt / (1.0 + tauExt * 0.32));
  float scatAmt = 1.0 - exp(-tauScat / (1.0 + tauScat * 0.50));
  vec3 spec = spectralColor(pathAlong, pathAcross, chan);
  vec3 specShort = spectralColor(pathAlong * 0.30, pathAcross * 0.30, chan);
  return wgt * (e * spec * att
       + uScatterGain * scatAmt * (0.20 + 0.45 * min(e, 1.6)) * specShort * uScatterTint);
}
#endif
// 模様のある不透明石の共通部品：歪ませたリッジノイズによる脈・マトリックスと、
// 干渉色のパステルパレット。個体シードで場が回るため模様の出方は個体ごとに違う
float veinLine(vec3 q, float scale, float warp){
  vec3 w = q + warp * (vec3(fbm(q * 1.7), fbm(q * 1.7 + 13.1),
                            fbm(q * 1.7 + 27.7)) - 0.5);
  return pow(ridged(w * scale), 9.0); }
vec3 pastel(float t){
  return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.00, 0.33, 0.67))); }
#ifdef SW_TRACE_ONLY
vec3 shadePolished(vec3 ro, vec3 rd, vec3 rdW, vec4 entry, float chord, mat3 invRot){ return vec3(0.0); }
#else
vec3 shadePolished(vec3 ro, vec3 rd, vec3 rdW, vec4 entry, float chord, mat3 invRot){
  vec3 p = ro + rd * entry.x;
  vec3 n = normalize(entry.yzw);
  vec3 nW = normalize(uRot * n);
  vec3 V = -rdW;
  float ndv = max(dot(nW, V), 0.0);
  float F = fresnel(ndv, 1.0, uIor);
  vec3 refl = envRaw(reflect(rdW, nW)) * uTint;
  float fireF = clamp(uDispersion / 2.6, 0.0, 1.6);
  float inclF = clamp(uInclStrength, 0.0, 2.0);
  if((uCustom > 0.5 ? uCustomBaseMaterial : uMaterial) < 0.5){
    // 透明石のカボション／球体：分散つき屈折＋表面反射
    float spread = uDispersionBase * uDispersion;
    vec3 col = cabChannel(ro, rd, entry, uIor, 1)
             + cabChannel(ro, rd, entry, uIor - 0.227 * spread, 0)
             + cabChannel(ro, rd, entry, uIor + 0.409 * spread, 2);
    return col * (1.0 - F) + refl * F;
  }
  // 不透明・半透明材質の共通照明：環境カードの照り返しと主光源3つの
  // 回り込み拡散。照明プリセットの色味・強さ・傾きがそのまま効く
  vec3 L1 = envToWorld(normalize(vec3(-0.4470, 0.7748, 0.4470)));
  vec3 L2 = envToWorld(normalize(vec3(0.8220, 0.3583, 0.4426)));
  vec3 L3 = envToWorld(normalize(vec3(0.1200, 0.9398, 0.3199)));
  float diff = 0.55 * pow(clamp(dot(nW, L1) * 0.5 + 0.5, 0.0, 1.0), 1.6)
             + 0.30 * pow(clamp(dot(nW, L2) * 0.5 + 0.5, 0.0, 1.0), 1.6)
             + 0.35 * pow(clamp(dot(nW, L3) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  float lumIrr = dot(envCheap(nW), vec3(0.3333));
  vec3 tintMix = mix(vec3(1.0), uTint, 0.55);
  float bodyLight = (0.20 + 0.32 * diff + 0.13 * lumIrr) * uIntScale;
  bool isBase = uShape > 0.5 && uShape < 1.5 && n.y < -0.85; // 底面はカボションだけ（球体・ファセットには無い）
  vec3 q = uSeedRot * p + uSeedOffset;
  // 方向性効果の共通入力：視線と主光源の二等分方向（石座標と個体の場の座標）。
  // シラー・閃光・星・光の帯はすべてこの方向で位置と強さが決まるので、
  // 石の揺れでも照明の移動でも効果が実際に移る
  vec3 Vst = invRot * V;
  vec3 Hst = normalize(invRot * L1 + Vst);
  vec3 Hseed = uSeedRot * Hst;
  float effect = clamp(fireF, 0.0, 1.6);
  float patMix = 0.15 + 0.85 * clamp(inclF, 0.0, 1.4) / 1.4;
  float depthF = clamp(chord / 1.35, 0.0, 1.0);
  float glossScale = 1.0;
  float reflScale = 1.15;
  vec3 col = vec3(0.0);
  float mat = uCustom > 0.5 ? uCustomBaseMaterial : uMaterial;
  if(false){}
#if defined(SHADE_1)
  else if(mat < 1.5){
    // オパール：青灰色寄りの乳白色の地（ポッチの灰青い領域を含む）に
    // 遊色パッチ。パッチは表面の少し下にあるものとして視線方向へ
    // ずらして評価し、傾けたときに表面に対して奥行きを持ってずれる
    vec3 qp = uSeedRot * (p + rd * 0.16) + uSeedOffset;
    float bodyNoise = fbm(q * 1.35 + 4.7);
    float potch = smoothstep(0.55, 0.85, fbm(q * 0.9 + 11.3));
    // 地色は白一色にせず、青灰色の曇りの層を重ねる
    vec3 body = mix(vec3(0.55, 0.60, 0.62), vec3(0.38, 0.45, 0.51), bodyNoise);
    body *= 0.86 + 0.28 * fbm(q * 2.7 + 9.1);
    body = mix(body, vec3(0.28, 0.34, 0.40), potch * 0.55);
    // 半透明の奥行き：光が長く通る中心ほど明るく透け、縁ほど
    // 青灰色に沈む（弦の長さを厚みの近似に使う）
    float depth = clamp(chord / 1.45, 0.0, 1.0);
    float depthGlow = depth * depth * (3.0 - 2.0 * depth);
    body = mix(body * vec3(0.62, 0.68, 0.76),
               body * 1.10 + vec3(0.030, 0.035, 0.040), depthGlow);
    body *= 1.08 - 0.12 * uSeedDensity;
    col = body * bodyLight * tintMix;
    col += body * depthGlow * 0.06 * bodyLight * tintMix;
    vec3 Vstone = invRot * V;
    vec3 H1 = uSeedRot * normalize(invRot * L1 + Vstone);
    vec3 H2 = uSeedRot * normalize(invRot * L2 + Vstone);
    // 遊色の出る面積を抑え、光らない領域を多く残す。パッチの量
    // スライダーで増減できる幅は残す
    float hasThr = mix(0.70, 0.30, clamp(inclF / 2.0, 0.0, 1.0));
    // 小さな粒が集まって大きな閃光になる階層構造。主層は細粒の
    // モザイク、副層はさらに細かいピンファイアをまばらに重ねる
    vec4 play1 = opalPlay(qp, 11.5, H1, hasThr, 1.0);
    vec4 play2 = opalPlay(qp, 11.5, H2, hasThr, 0.35);
    vec4 play3 = opalPlay(qp + vec3(7.3, 2.1, 4.9), 21.0, H1, hasThr + 0.12, 0.55);
    float playAmt = play1.a + play2.a + play3.a;
    vec3 playCol = (play1.rgb * play1.a + play2.rgb * play2.a
                  + play3.rgb * play3.a) / max(playAmt, 0.001);
    // 遊色は地へ加算せず置き換えて合成する。縁とポッチでは遊色を
    // 弱め、色の出ない部分を残す
    float playAlpha = clamp(playAmt * (0.58 + 0.72 * fireF)
                    * (0.30 + 0.70 * clamp(inclF, 0.0, 1.4) / 1.4)
                    * (0.22 + 0.78 * ndv * ndv)
                    * (1.0 - 0.65 * potch), 0.0, 0.88);
    if(isBase) playAlpha *= 0.12;
    float playBright = (0.30 + 0.66 * clamp(playAmt, 0.0, 1.2)) * uIntScale;
    col = mix(col, playCol * playBright * tintMix, playAlpha);
    col += playCol * playAlpha * 0.10 * uIntScale * tintMix;
    // 縁の透け感：青灰色の乳白色の光が回り込む
    float rim = 1.0 - ndv;
    col += vec3(0.05, 0.06, 0.075) * rim * rim * bodyLight;
  }
#endif
#if defined(SHADE_2)
  else if(mat < 2.5){
    // クリソベリル・キャッツアイ：蜂蜜色〜黄緑の地に、繊維（短軸方向に
    // 平行な針状内包物）に直交する一本の光の帯。帯の位置は主光源と視線の
    // 二等分方向で決まるので、石の揺れでも光の移動でも帯が横へ移る
    float zone = fbm(q * 1.5 + 8.2);
    vec3 honey = mix(vec3(0.50, 0.37, 0.10), vec3(0.66, 0.52, 0.16), zone);
    honey = mix(honey, vec3(0.42, 0.48, 0.14),
                smoothstep(0.55, 0.85, fbm(q * 1.1 + 2.9)) * 0.55);
    float depth = clamp(chord / 1.25, 0.0, 1.0);
    honey *= mix(1.12, 0.82, depth) * (1.06 - 0.10 * uSeedDensity);
    // 繊維の細い筋（繊維方向＝短軸xに沿って伸び、z方向に繰り返す）
    float fiber = sin(p.z * 78.0 + (fbm(q * 2.2) - 0.5) * 6.0
                      + uSeedOffset.z * 20.0);
    honey *= 1.0 + 0.030 * fiber * clamp(inclF, 0.0, 1.5);
    col = honey * bodyLight * tintMix;
    vec3 Hstone = normalize(invRot * L1 + invRot * V);
    float center = clamp(Hstone.x * 0.62, -0.58, 0.58);
    float s = n.x - center;
    float sigma = mix(0.085, 0.045, clamp(inclF / 1.6, 0.0, 1.0));
    float bandCore = exp(-s * s / (2.0 * sigma * sigma));
    float bandHalo = exp(-s * s / (2.0 * 0.17 * 0.17));
    // ミルク＆ハニー：帯の光源側が乳白色に、反対側が蜂蜜色に沈む
    float milk = smoothstep(-0.32, 0.32, s * sign((invRot * L1).x));
    col *= mix(0.84, 1.12, milk);
    float bandScale = (0.25 + 0.75 * clamp(inclF, 0.0, 1.3) / 1.3)
                    * (0.55 + 0.55 * fireF) * uIntScale * (0.45 + 0.55 * ndv);
    if(isBase) bandScale *= 0.10;
    col += vec3(1.00, 0.97, 0.88) * tintMix
         * (bandCore * 1.35 + bandHalo * 0.30) * bandScale;
    float rim = 1.0 - ndv;
    col += honey * rim * rim * 0.30 * bodyLight;
  }
#endif
#if defined(SHADE_3)
  else if(mat < 3.5){
    // ムーンストーン：乳白色の地の内部から青白いシラーが浮かぶ。
    // シラーの中心は二等分方向で移り、縁では消えて地の曇りだけが残る
    float mottle = fbm(q * 1.6 + 3.3);
    vec3 body = mix(vec3(0.34, 0.39, 0.47), vec3(0.55, 0.59, 0.64), mottle);
    body *= 0.92 + 0.16 * fbm(q * 3.1 + 8.0);
    body = mix(body, body * vec3(0.82, 0.88, 1.00), (1.0 - depthF) * 0.55);
    float speck = specks(q, 4.2, 0.72, 0.94);
    body *= 1.0 - 0.10 * speck * patMix;
    col = body * bodyLight * 1.05 * tintMix;
    vec2 sc = vec2(Hst.x * 0.58, Hst.z * 0.46);
    float sd = length((n.xz - sc) * vec2(1.18, 0.86));
    float schiller = exp(-sd * sd * 3.1) * (0.35 + 0.65 * ndv);
    vec3 schCol = mix(vec3(0.16, 0.38, 0.95), vec3(0.62, 0.78, 1.00), schiller);
    col += schCol * schiller * 0.46 * effect * uIntScale * tintMix;
    col += vec3(0.05, 0.08, 0.14) * pow(1.0 - ndv, 2.0) * bodyLight;
    glossScale = 0.65;
  }
#endif
#if defined(SHADE_4)
  else if(mat < 4.5){
    // ラブラドライト：暗い灰青の地に、結晶のドメインごとに向きの違う
    // 青・緑・金の閃光が面で現れては消える（ラブラドレッセンス）
    float mottle = fbm(q * 1.9 + 6.1);
    vec3 body = mix(vec3(0.055, 0.070, 0.095), vec3(0.14, 0.17, 0.20), mottle);
    body *= 0.85 + 0.35 * fbm(q * 4.0 + 1.7);
    body += vec3(0.05) * specks(q, 6.0, 0.80, 0.96) * patMix;
    col = body * bodyLight * 1.35 * tintMix;
    vec3 ch; vec3 ch2; float edge;
    vec3 qw = q * 4.3 + 0.85 * (vec3(fbm(q * 2.4), fbm(q * 2.4 + 19.1),
                                     fbm(q * 2.4 + 37.7)) - 0.5);
    opalPatch(qw, ch, ch2, edge);
    vec3 m = normalize(vec3((ch.x - 0.5) * 1.5, 0.55 + 0.65 * ch2.x,
                            (ch.y - 0.5) * 1.5));
    float align = clamp(dot(Hseed, m), 0.0, 1.0);
    vec3 flashCol = mix(vec3(0.05, 0.25, 0.95), vec3(0.02, 0.75, 0.62),
                        smoothstep(0.25, 0.62, ch2.y));
    flashCol = mix(flashCol, vec3(0.95, 0.62, 0.12),
                   smoothstep(0.72, 0.92, ch2.y));
    float flash = pow(align, 4.0) * smoothstep(0.0, 0.34, edge)
                * (0.55 + 0.45 * fbm(q * 5.0 + ch.x * 17.0))
                * (0.30 + 0.70 * ch2.z) * (0.35 + 0.65 * ndv);
    float flashAlpha = clamp(flash * 0.95 * effect * patMix, 0.0, 0.82);
    if(isBase) flashAlpha *= 0.10;
    col = mix(col, flashCol * (0.38 + 0.55 * flash) * uIntScale * tintMix,
              flashAlpha);
    col += flashCol * flashAlpha * 0.10 * uIntScale;
  }
#endif
#if defined(SHADE_5)
  else if(mat < 5.5){
    // スターサファイア：深い青の地に、シルクの反射で6条の光の帯が交差する。
    // 星の中心は光源と視線で移り、帯は中心から放射状に伸びて先で消える
    float zone = fbm(q * 1.5 + 4.4);
    vec3 body = mix(vec3(0.012, 0.035, 0.20), vec3(0.035, 0.10, 0.42), zone);
    body *= mix(1.10, 0.80, depthF) * (1.05 - 0.10 * uSeedDensity);
    float silkAmt = 0.5 + 0.5 * sin(p.z * 64.0 + (fbm(q * 2.0) - 0.5) * 7.0);
    body *= 1.0 + 0.05 * silkAmt * patMix;
    col = body * bodyLight * 1.45 * tintMix;
    vec2 sc = vec2(Hst.x * 0.52, Hst.z * 0.42);
    vec2 dv = n.xz - sc;
    float r = length(dv * vec2(1.0, 0.84));
    float ang = atan(dv.y, dv.x);
    float ray = pow(abs(cos(3.0 * ang + 0.52)), 34.0);
    float star = ray * exp(-r * 2.1) * smoothstep(1.05, 0.20, r);
    float centerGlow = exp(-r * r * 34.0);
    float sheen = exp(-r * r * 2.4);
    float starScale = effect * (0.30 + 0.70 * patMix) * uIntScale
                    * (0.40 + 0.60 * ndv);
    if(isBase) starScale *= 0.08;
    col += vec3(0.55, 0.65, 0.95) * sheen * 0.06 * starScale;
    col += vec3(0.88, 0.92, 1.00) * tintMix
         * (star * 0.72 + centerGlow * 0.55) * starScale;
  }
#endif
#if defined(SHADE_6)
  else if(mat < 6.5){
    // タイガーアイ：金褐色の縞の上を、繊維に直交する光の帯が横へ移る。
    // 縞は個体の場でうねり、帯の中心も縞に合わせてわずかに波打つ
    float warp = (fbm(q * 1.8 + 2.2) - 0.5) * 5.0;
    float bandCoord = 0.5 + 0.5 * sin(q.z * 11.0 + warp + q.x * 1.2);
    vec3 striped = mix(vec3(0.09, 0.045, 0.01), vec3(0.44, 0.26, 0.045),
                       smoothstep(0.15, 0.62, bandCoord));
    striped = mix(striped, vec3(0.70, 0.46, 0.11),
                  smoothstep(0.68, 0.95, bandCoord));
    vec3 body = mix(vec3(0.46, 0.30, 0.08), striped, patMix);
    float fiber = sin(p.z * 92.0 + warp * 3.0 + uSeedOffset.z * 20.0);
    body *= (1.0 + 0.035 * fiber) * mix(1.08, 0.86, depthF);
    col = body * bodyLight * 1.25 * tintMix;
    float center = clamp(Hst.x * 0.60, -0.58, 0.58)
                 + 0.07 * sin(p.z * 6.5 + warp);
    float s = n.x - center;
    float bandCore = exp(-s * s / (2.0 * 0.048 * 0.048));
    float bandHalo = exp(-s * s / (2.0 * 0.19 * 0.19));
    float bandScale = effect * (0.35 + 0.65 * patMix) * uIntScale
                    * (0.45 + 0.55 * ndv);
    if(isBase) bandScale *= 0.10;
    col += vec3(1.00, 0.88, 0.62) * tintMix
         * (bandCore * 0.68 + bandHalo * 0.18) * bandScale;
  }
#endif
#if defined(SHADE_7)
  else if(mat < 7.5){
    // ターコイズ：青緑の地に茶色のマトリックス（母岩の脈）が走る。
    // 光沢は控えめなワックス光沢で、方向性効果は持たない
    float mottle = fbm(q * 2.0 + 5.5);
    vec3 body = mix(vec3(0.04, 0.48, 0.46), vec3(0.10, 0.62, 0.66), mottle);
    body = mix(body, vec3(0.16, 0.55, 0.42),
               smoothstep(0.55, 0.85, fbm(q * 1.2 + 9.9)) * 0.45);
    body *= (0.90 + 0.20 * fbm(q * 4.5 + 2.8)) * (1.05 - 0.10 * uSeedDensity);
    float matrix = clamp(veinLine(q, 2.3, 0.85)
                       + 0.65 * veinLine(q + 5.7, 4.6, 0.55), 0.0, 1.0);
    vec3 matrixCol = mix(vec3(0.13, 0.08, 0.035), vec3(0.26, 0.17, 0.08),
                         fbm(q * 3.0 + 7.7));
    body = mix(body, matrixCol, clamp(matrix * 1.05, 0.0, 1.0) * patMix);
    col = body * bodyLight * 1.30 * tintMix;
    glossScale = 0.40 * effect;
    reflScale = 0.70;
  }
#endif
#if defined(SHADE_8)
  else if(mat < 8.5){
    // ラピスラズリ：深い青の地に白い方解石の斑と金色のパイライト粒。
    // パイライトは金属粒として、光の向きで粒ごとに明るさが変わる
    float mottle = fbm(q * 1.8 + 1.1);
    vec3 body = mix(vec3(0.010, 0.035, 0.30), vec3(0.030, 0.10, 0.55), mottle);
    body *= 0.85 + 0.35 * fbm(q * 3.6 + 6.6);
    float calcite = smoothstep(0.60, 0.80, fbm(q * 2.1 + 12.4));
    body = mix(body, vec3(0.62, 0.64, 0.66), calcite * 0.55 * patMix);
    col = body * bodyLight * 1.50 * tintMix;
    float pyrite = clamp(specks(q, 6.5, 0.76, 0.94)
                       + 0.8 * specks(q + 3.9, 12.0, 0.80, 0.96), 0.0, 1.0);
    float pyGlint = 0.45 + 0.85 * vnoise(q * 16.0 + 4.2)
                  * pow(max(dot(reflect(-L1, nW), V), 0.0), 3.0);
    col = mix(col, vec3(0.85, 0.62, 0.18) * pyGlint * uIntScale * tintMix,
              clamp(pyrite * 1.3, 0.0, 1.0) * patMix * (0.35 + 0.65 * effect));
    glossScale = 0.55;
  }
#endif
#if defined(SHADE_9)
  else if(mat < 9.5){
    // マラカイト：緑の濃淡が同心円状・波状の縞になる。縞の中心は
    // 個体の場でずれるので、個体ごとに模様の出方が変わる
    vec2 bc = vec2(0.30, -0.38);
    float coord = length((q.xz - bc) * vec2(1.0, 0.82))
                + (fbm(q * 2.1 + 3.8) - 0.5) * 0.42 + q.y * 0.22;
    float bands = 0.5 + 0.5 * sin(coord * 21.0);
    vec3 striped = mix(vec3(0.008, 0.20, 0.09), vec3(0.02, 0.48, 0.24),
                       smoothstep(0.10, 0.62, bands));
    striped = mix(striped, vec3(0.20, 0.68, 0.38),
                  smoothstep(0.72, 0.97, bands));
    striped *= 1.0 - 0.45 * pow(bands, 14.0);
    vec3 body = mix(vec3(0.03, 0.42, 0.22), striped, patMix);
    body *= 0.92 + 0.16 * fbm(q * 4.2 + 8.8);
    col = body * bodyLight * 1.35 * tintMix;
    glossScale = 0.70 * (0.4 + 0.6 * effect);
  }
#endif
#if defined(SHADE_10)
  else if(mat < 10.5){
    // 翡翠（ジェダイト）：緑の濃淡と白い雲状の斑、半透明の奥行き。
    // 厚い中心ほど光が透けて明るく、縁では緑の光が回り込む
    float mottle = fbm(q * 1.45 + 7.2);
    vec3 body = mix(vec3(0.26, 0.52, 0.38), vec3(0.015, 0.34, 0.19),
                    smoothstep(0.20, 0.72, mottle));
    float cloudAmt = smoothstep(0.58, 0.84, fbm(q * 2.3 + 2.6));
    body = mix(body, vec3(0.55, 0.66, 0.54), cloudAmt * 0.38 * patMix);
    float vein = veinLine(q + 9.1, 3.0, 0.6);
    body = mix(body, vec3(0.02, 0.32, 0.18), vein * 0.35 * patMix);
    body *= (0.90 + 0.20 * fbm(q * 3.8 + 5.1)) * (1.06 - 0.12 * uSeedDensity);
    col = body * bodyLight * 1.22 * tintMix;
    float glow = depthF * depthF * effect;
    col += vec3(0.05, 0.28, 0.14) * glow * 0.30 * bodyLight;
    col += vec3(0.04, 0.20, 0.10) * pow(1.0 - ndv, 2.0) * effect * bodyLight;
    glossScale = 0.75;
  }
#endif
#if defined(SHADE_11)
  else if(mat < 11.5){
    // 黒曜石：黒いガラス。地はほぼ黒で、環境の照り返しと鋭いハイライト、
    // ごく弱い流紋状の縞だけが見える
    float flow = 0.5 + 0.5 * sin(q.x * 2.6 + q.z * 7.5
                               + (fbm(q * 1.6 + 4.9) - 0.5) * 6.0);
    vec3 body = mix(vec3(0.006, 0.006, 0.010), vec3(0.040, 0.036, 0.042),
                    flow * patMix);
    col = body * bodyLight * 1.60 * tintMix;
    float sheen = pow(max(dot(reflect(-L1, nW), V), 0.0), 16.0);
    col += vec3(0.55, 0.58, 0.65) * sheen * 0.10 * effect * uIntScale;
    glossScale = 1.70 * (0.35 + 0.65 * effect);
    reflScale = 2.30 * (0.35 + 0.65 * effect);
  }
#endif
#if defined(SHADE_12)
  else if(mat >= 11.5){
    // 真珠：球体のクリーム色の地に、真珠層の干渉による柔らかい虹色
    // （オリエント）。干渉色は視線角度と場所で移り、光沢は鋭くなく
    // 面で柔らかく光る。下半球も同じ照明で回り込み、底面の暗転は無い
    float mottle = fbm(q * 1.5 + 6.8);
    vec3 body = mix(vec3(0.58, 0.53, 0.48), vec3(0.68, 0.60, 0.56), mottle);
    body *= 0.96 + 0.08 * fbm(q * 3.4 + 1.9);
    float orientT = ndv * 0.85 + mottle * 0.30 * patMix + Hst.x * 0.10;
    vec3 irid = mix(vec3(0.66, 0.63, 0.62), pastel(orientT), 0.45);
    float iridAmt = clamp((0.22 + 0.48 * pow(1.0 - ndv, 1.5)) * effect,
                          0.0, 0.70);
    body = mix(body, irid, iridAmt);
    col = body * bodyLight * 1.18 * tintMix;
    float sheen = pow(max(dot(reflect(-L1, nW), V), 0.0), 5.0);
    col += vec3(1.00, 0.94, 0.90) * sheen * 0.10 * uIntScale * tintMix;
    col += vec3(0.10, 0.06, 0.09) * pow(1.0 - ndv, 2.0) * effect * bodyLight;
    glossScale = 0.45;
    reflScale = 0.70;
  }
#endif
  else { col = vec3(0.0); }
  if(isBase) col *= 0.55;
  col *= mix(0.78, 1.0, smoothstep(0.0, 0.45, ndv));
  // 研磨面の光沢：フレネル反射と主光源の小さな閃き
  float glint = pow(max(dot(reflect(-L1, nW), V), 0.0), 220.0)
              * 0.35 * uSparkle * uIntScale * glossScale;
  return col * (1.0 - F * 0.55) + refl * (F * reflScale) + glint * uTint;
}
#endif

__CUSTOM_LAYERS__
void main(){
  vec2 uv = vUv;
  uv.x *= uAspect;
  vec3 rdW = normalize(vec3(uv.x * uTanHalf, (uv.y - uYOffset) * uTanHalf, -1.0));
  vec3 roW = vec3(0.0, 0.0, uDist);
  // 石の座標系へ移して追跡する
  mat3 invRot = mat3(uRot[0][0], uRot[1][0], uRot[2][0], uRot[0][1], uRot[1][1], uRot[2][1], uRot[0][2], uRot[1][2], uRot[2][2]);
  vec3 ro = invRot * roW;
  vec3 rd = invRot * rdW;
  float tca = -dot(ro, rd);
  float d2 = dot(ro, ro) - tca * tca;
  float cabChord = 0.0;
  vec4 entry = vec4(-1.0);
  if(d2 <= uBound2){
    if(uShape > 1.5) entry = sphereEntry(ro, rd, cabChord);
    else if(uShape > 0.5) entry = cabEntry(ro, rd, cabChord);
    else entry = entryHit(ro, rd);
  }
  vec3 col;
  float tGem = entry.x < 0.0 ? 1e9 : entry.x;
  float tGround = 1e9;
  gMetalT = 1e9; gMetalKind = 1.0;
  if(uPedestal > 0.5){
    if(rdW.y < -0.0015){
      float tg = (GROUND_Y - roW.y) / rdW.y;
      if(tg > 0.0) tGround = tg;
    }
    // 爪とバスケット：石の座標で置くので石と一緒に傾き、爪先はクラウンの
    // 上に掛かって石より手前に出る。包絡球の外と、爪が届かない石の内側の
    // 画素では評価しない（裏側から見る傾きのときだけ全面で評価する）
    bool needProngs = uShape < 1.5 && d2 < 1.95
      && (entry.x < 0.0 || uPose.y < 0.35
      || uShape > 0.5 || length((ro + rd * entry.x).xz) > 0.80);
    if(needProngs){
      for(int i = 0; i < 6; i++){
        vec4 pr = uProngs[i];
        if(pr.w < 0.5) continue;
        vec2 dir = pr.xy;
        float R = pr.z;
        vec3 A = vec3(dir.x * (R + 0.075), -0.24, dir.y * (R + 0.075));
        vec3 B = vec3(dir.x * (R + 0.055), uGirdleY, dir.y * (R + 0.055));
        vec3 C = vec3(dir.x * (R - uClawIn), uClawY, dir.y * (R - uClawIn));
        vec3 nn; float tt;
        tt = rayCapsule(ro, rd, A, B, 0.041, nn);
        considerMetal(tt, uRot * nn, 1.0);
        tt = rayCapsule(ro, rd, B, C, 0.038, nn);
        considerMetal(tt, uRot * nn, 1.0);
        tt = rayCapsule(ro, rd, A, vec3(0.0, uPivotY, 0.0), 0.029, nn);
        considerMetal(tt, uRot * nn, 1.0);
      }
    }
    // 支柱はベースから石の支点まで。支点は石の軸上にあるので、
    // 傾きに合わせて支柱もわずかに倒れる。真珠の球体（uShape=2）は
    // 爪台座を外し、支柱・ベースも描かず床と影だけを残す
    if(uShape < 1.5){
    vec3 pivotW = uRot * vec3(0.0, uPivotY, 0.0);
    vec3 nn; float tt;
    tt = rayCapsule(roW, rdW, vec3(0.0, GROUND_Y + 0.04, -0.52), pivotW, 0.047, nn);
    considerMetal(tt, nn, 1.0);
    tt = raySphere(roW, rdW, pivotW, 0.090, nn);
    considerMetal(tt, nn, 1.0);
    tt = rayEllipsoid(roW, rdW, vec3(0.0, GROUND_Y + 0.10, -0.36),
                      vec3(0.84, 0.12, 0.57), nn);
    considerMetal(tt, nn, 2.0);
    tt = rayEllipsoid(roW, rdW, vec3(0.0, GROUND_Y + 0.035, -0.36),
                      vec3(0.92, 0.070, 0.64), nn);
    considerMetal(tt, nn, 3.0);
    }
  }
  if(gMetalT < tGem && gMetalT < tGround){
    col = shadeMetal(rdW, gMetalN, gMetalKind);
  } else if(entry.x >= 0.0){
    if(uCustom > 0.5 && uCustomBaseMaterial > 0.5){
      // カスタム・不透明ベース：形状によらずベースの地色で描き、層を重ねる
      float chord = uShape > 0.5 ? cabChord : 1.10;
      col = shadePolished(ro, rd, rdW, entry, chord, invRot);
      if(uShape < 0.5) col *= 1.0 - uEdge * gEdge;
      col = applyCustomLayers(col, ro, rd, rdW, entry, chord, invRot);
    } else if(uShape > 0.5){
      col = shadePolished(ro, rd, rdW, entry, cabChord, invRot);
      col = applyCustomLayers(col, ro, rd, rdW, entry, cabChord, invRot);
    } else {
    // 赤・緑・青で屈折率を変える＝分散（ファイア）。石種本来の分散に、
    // 表示用の倍率を掛ける。赤と青への振り分けは従来の見え方に合わせた比率。
    float spread = uDispersionBase * uDispersion;
    float nR = uIor - 0.227 * spread;
    float nG = uIor;
    float nB = uIor + 0.409 * spread;
    // 各経路が担当波長帯のRGBを返すので、3本分を足し合わせる。
    // 内包物の積分は緑の経路で行うため、緑を先に追跡する
    for(int gi = 0; gi < 5; gi++){
      gTauExt[gi] = 0.0; gTauScat[gi] = 0.0;
      gPathAlong[gi] = 0.0; gPathAcross[gi] = 0.0;
    }
    col = traceChannel(ro, rd, entry, nG, 1)
        + traceChannel(ro, rd, entry, nR, 0)
        + traceChannel(ro, rd, entry, nB, 2);
    // マイクロベベルがエッジのハイライトを描くため、暗め締めは控えめにする
    col *= 1.0 - (0.35 * uEdge) * gEdge;
    col = applyCustomLayers(col, ro, rd, rdW, entry, 1.10, invRot);
    }
    col *= uGain; // 吸収で沈む分を持ち上げ、黒潰れを避ける
    float bgAmt = (uCustom > 0.5 ? uCustomBaseMaterial : uMaterial) > 0.5 ? 0.02 : 0.06;
    col += background(vUv * vec2(uAspect, 1.0), rdW) * bgAmt;
  } else if(tGround < 1e8){
    col = shadeGround(roW, rdW, tGround, vUv * vec2(uAspect, 1.0));
  } else {
    col = background(vUv * vec2(uAspect, 1.0), rdW);
  }
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(lum), uDesat);
  // 色相保持ガマット圧縮：8波長分光→sRGB変換で生じる負のRGBを輝度方向へ引き戻す
  float mn = min(min(col.r, col.g), col.b);
  if(mn < 0.0){
    float l = max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
    col = mix(vec3(l), col, l / (l - mn));
  }
  col = max(col, vec3(0.0));
#ifdef HDR_OUT
  // リニアHDR値をそのままポストプロセス（分離ブルーム＋AgX/Neutralトーンマップ）へ渡す
  gl_FragColor = vec4(col, 1.0);
#else
  // ブルームFBO非対応環境向けフォールバック
  col = col / (1.0 + col);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
#endif
}
