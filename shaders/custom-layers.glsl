// ---------- カスタム枠：模様と光学効果の層 ----------
// ベース石の地（透明なら屈折、不透明なら shadePolished の地色）の上に、
// 模様と光学効果を層として重ねる。既存石では uCustom=0 で何もしない。
// 効果の位置は視線と光源の二等分方向で決まるので、揺れや照明の切替で
// 帯・星・閃光が実際に移る。ファイア（uDispersion）が効果の強さ、
// 内包物（uInclStrength）が模様・パッチの量として効く
vec3 hueShift(vec3 col, float ang){
  if(abs(ang) < 0.001) return col;
  float c = cos(ang); float s = sin(ang);
  mat3 m = mat3(
    0.299 + 0.701 * c + 0.168 * s, 0.587 - 0.587 * c + 0.330 * s, 0.114 - 0.114 * c - 0.500 * s,
    0.299 - 0.299 * c - 0.328 * s, 0.587 + 0.413 * c + 0.035 * s, 0.114 - 0.114 * c + 0.292 * s,
    0.299 - 0.300 * c + 1.250 * s, 0.587 - 0.588 * c - 1.050 * s, 0.114 + 0.886 * c - 0.203 * s);
  return max(m * col, vec3(0.0)); }
vec3 applyCustomLayers(vec3 col, vec3 ro, vec3 rd, vec3 rdW, vec4 entry,
                       float chord, mat3 invRot){
  if(uCustom < 0.5) return col;
  vec3 p = ro + rd * entry.x;
  vec3 n = normalize(entry.yzw);
  vec3 nW = normalize(uRot * n);
  vec3 V = -rdW;
  float ndv = max(dot(nW, V), 0.0);
  vec3 L1 = envToWorld(normalize(vec3(-0.4470, 0.7748, 0.4470)));
  vec3 L2 = envToWorld(normalize(vec3(0.8220, 0.3583, 0.4426)));
  float diff = pow(clamp(dot(nW, L1) * 0.5 + 0.5, 0.0, 1.0), 1.6);
  float bodyLight = (0.22 + 0.55 * diff) * uIntScale;
  vec3 tintMix = mix(vec3(1.0), uTint, 0.55);
  bool isBase = uShape > 0.5 && uShape < 1.5 && n.y < -0.85;
  float layerScale = isBase ? 0.15 : 1.0;
  vec3 q = uSeedRot * p + uSeedOffset;
  vec3 qp = uSeedRot * (p + rd * 0.16) + uSeedOffset; // 少し奥の層として評価
  vec3 Vst = invRot * V;
  vec3 Hst = normalize(invRot * L1 + Vst);
  vec3 Hseed = uSeedRot * Hst;
  float eff = clamp(uDispersion / 2.6, 0.0, 1.6) * layerScale;
  float inclF = clamp(uInclStrength, 0.0, 2.0);
  float pat = clamp(inclF / 1.2, 0.0, 1.5) * layerScale;
  // ファセットでは法線が面ごとに跳ぶので、帯や星の位置は表面の位置で決める
  vec2 surfXZ = uShape < 0.5 ? p.xz * 0.92 : n.xz;
  // 色味と色相はベースの地だけに掛ける（効果の色はそのまま残す）
  if(uCustomTintAmt > 0.001){
    float lum = dot(col, vec3(0.3333));
    vec3 tinted = lum * uCustomTint * 1.55;
    col = mix(col, tinted, clamp(uCustomTintAmt, 0.0, 1.0));
  }
  col = hueShift(col, uCustomHue);
  // ----- 模様・内包物の層 -----
  if(pat > 0.001 && uCustomPattern > 0.5){
    if(false){}
#if defined(PATTERN_1)
    else if(uCustomPattern < 1.5){ // 雲
      float c = cloud(q, 1.7, 1.7, 0.48, 0.82);
      float c2 = cloud(q, 2.9, 9.3, 0.56, 0.88);
      col += vec3(0.16, 0.18, 0.20) * (c * 0.8 + c2 * 0.5) * pat
           * (0.35 + 0.65 * ndv) * bodyLight * tintMix;
    }
#endif
#if defined(PATTERN_2)
    else if(uCustomPattern < 2.5){ // シルク（ルチル針）
      float sAmt = silk(q, 5.0);
      col += vec3(0.30, 0.29, 0.26) * sAmt * pat * (0.30 + 0.70 * ndv) * tintMix;
    }
#endif
#if defined(PATTERN_3)
    else if(uCustomPattern < 3.5){ // チューブ
      float tAmt = tubes(q, 5.2);
      col += vec3(0.24, 0.27, 0.28) * tAmt * pat * (0.30 + 0.70 * ndv) * tintMix;
    }
#endif
#if defined(PATTERN_4)
    else if(uCustomPattern < 4.5){ // マトリックス（母岩の脈）
      float mx = clamp(veinLine(q, 2.3, 0.85)
                     + 0.65 * veinLine(q + 5.7, 4.6, 0.55), 0.0, 1.0);
      vec3 mxCol = mix(vec3(0.10, 0.065, 0.03), vec3(0.22, 0.15, 0.075),
                       fbm(q * 3.0 + 7.7)) * (0.35 + bodyLight);
      col = mix(col, mxCol, clamp(mx * 1.05 * pat, 0.0, 0.92));
    }
#endif
#if defined(PATTERN_5)
    else if(uCustomPattern < 5.5){ // 縞（地の色を保った濃淡の帯）
      float warp = (fbm(q * 1.9 + 2.2) - 0.5) * 4.2;
      float bands = 0.5 + 0.5 * sin(q.z * 10.0 + q.x * 1.4 + warp);
      float bandF = mix(0.42, 1.28, smoothstep(0.12, 0.88, bands));
      col *= mix(1.0, bandF, clamp(0.62 * pat, 0.0, 0.92));
    }
#endif
#if defined(PATTERN_6)
    else if(uCustomPattern < 6.5){ // パイライト粒
      float py = clamp(specks(q, 6.5, 0.74, 0.94)
                     + 0.8 * specks(q + 3.9, 12.0, 0.78, 0.96), 0.0, 1.0);
      float glint = 0.45 + 0.85 * vnoise(q * 16.0 + 4.2)
                  * pow(max(dot(reflect(-L1, nW), V), 0.0), 3.0);
      col = mix(col, vec3(0.85, 0.62, 0.18) * glint * uIntScale * tintMix,
                clamp(py * 1.3 * pat, 0.0, 0.95));
    }
#endif
#if defined(PATTERN_7)
    else if(uCustomPattern >= 6.5){ // ピンポイント
      float sp = specks(q, 3.1, 0.66, 0.92);
      col = mix(col, vec3(0.30, 0.28, 0.25) * (0.4 + bodyLight),
                clamp(sp * 0.85 * pat, 0.0, 0.85));
      col += vec3(0.10) * sp * pat * ndv;
    }
#endif
  }
  // ----- 光学効果の層（複数同時可） -----
  if(eff > 0.001){
#if defined(EFFECT_PEARL)
    if(uCustomEffectsB.y > 0.5){ // 真珠干渉（オリエント）
      float mottle = fbm(q * 1.5 + 6.8);
      float orientT = ndv * 0.85 + mottle * 0.30 + Hst.x * 0.10;
      vec3 irid = mix(vec3(0.66, 0.63, 0.62), pastel(orientT), 0.45);
      float iridAmt = clamp((0.20 + 0.50 * pow(1.0 - ndv, 1.5)) * eff, 0.0, 0.72);
      col = mix(col, irid * (0.30 + 0.75 * bodyLight) * tintMix, iridAmt * 0.75);
      float sheen = pow(max(dot(reflect(-L1, nW), V), 0.0), 5.0);
      col += vec3(1.00, 0.94, 0.90) * sheen * 0.10 * eff * uIntScale * tintMix;
    }
#endif
#if defined(EFFECT_SCHILLER)
    if(uCustomEffectsA.z > 0.5){ // シラー（ムーンストーン）
      vec2 sc = vec2(Hst.x * 0.58, Hst.z * 0.46);
      float sd = length((surfXZ - sc) * vec2(1.18, 0.86));
      float schiller = exp(-sd * sd * 3.1) * (0.35 + 0.65 * ndv);
      vec3 schCol = mix(vec3(0.16, 0.38, 0.95), vec3(0.62, 0.78, 1.00), schiller);
      col += schCol * schiller * 0.55 * eff * uIntScale * tintMix;
    }
#endif
#if defined(EFFECT_FLASH)
    if(uCustomEffectsA.w > 0.5){ // 閃光（ラブラドライト）
      vec3 ch; vec3 ch2; float edge;
      vec3 qw = qp * 4.3 + 0.85 * (vec3(fbm(qp * 2.4), fbm(qp * 2.4 + 19.1),
                                       fbm(qp * 2.4 + 37.7)) - 0.5);
      opalPatch(qw, ch, ch2, edge);
      vec3 m = normalize(vec3((ch.x - 0.5) * 1.5, 0.55 + 0.65 * ch2.x,
                              (ch.y - 0.5) * 1.5));
      float align = clamp(dot(Hseed, m), 0.0, 1.0);
      vec3 flashCol = mix(vec3(0.05, 0.25, 0.95), vec3(0.02, 0.75, 0.62),
                          smoothstep(0.25, 0.62, ch2.y));
      flashCol = mix(flashCol, vec3(0.95, 0.62, 0.12),
                     smoothstep(0.72, 0.92, ch2.y));
      float flash = pow(align, 4.0) * smoothstep(0.0, 0.34, edge)
                  * (0.55 + 0.45 * fbm(qp * 5.0 + ch.x * 17.0))
                  * (0.30 + 0.70 * ch2.z) * (0.35 + 0.65 * ndv);
      float flashAlpha = clamp(flash * 0.95 * eff, 0.0, 0.82);
      col = mix(col, flashCol * (0.38 + 0.55 * flash) * uIntScale * tintMix,
                flashAlpha);
      col += flashCol * flashAlpha * 0.10 * uIntScale;
    }
#endif
#if defined(EFFECT_OPAL)
    if(uCustomEffectsA.x > 0.5){ // 遊色パッチ（オパール）
      vec3 H1 = uSeedRot * normalize(invRot * L1 + Vst);
      float hasThr = mix(0.72, 0.28, clamp(inclF / 2.0, 0.0, 1.0));
      vec4 play1 = opalPlay(qp, 11.5, H1, hasThr, 1.0);
      vec4 play3 = opalPlay(qp + vec3(7.3, 2.1, 4.9), 21.0, H1, hasThr + 0.12, 0.55);
      float playAmt = play1.a + play3.a;
      vec3 playCol = (play1.rgb * play1.a
                    + play3.rgb * play3.a) / max(playAmt, 0.001);
      float playAlpha = clamp(playAmt * 1.45 * eff
                      * (0.22 + 0.78 * ndv * ndv), 0.0, 0.88);
      float playBright = (0.42 + 0.80 * clamp(playAmt, 0.0, 1.2)) * uIntScale;
      col = mix(col, playCol * playBright * tintMix, playAlpha);
      col += playCol * playAlpha * 0.12 * uIntScale * tintMix;
    }
#endif
#if defined(EFFECT_BAND)
    if(uCustomEffectsA.y > 0.5){ // 光の帯（キャッツアイ）
      float center = clamp(Hst.x * 0.62, -0.58, 0.58);
      float s = surfXZ.x - center;
      float sigma = mix(0.052, 0.030, clamp(inclF / 1.6, 0.0, 1.0));
      float bandCore = exp(-s * s / (2.0 * sigma * sigma));
      float bandHalo = exp(-s * s / (2.0 * 0.17 * 0.17));
      float bandScale = eff * uIntScale * (0.45 + 0.55 * ndv);
      col += vec3(1.00, 0.97, 0.88) * tintMix
           * (bandCore * 0.62 + bandHalo * 0.14) * bandScale;
    }
#endif
#if defined(EFFECT_STAR)
    if(uCustomEffectsB.x > 0.5){ // スター（アステリズム）
      vec2 sc = vec2(Hst.x * 0.52, Hst.z * 0.42);
      vec2 dv = surfXZ - sc;
      float r = length(dv * vec2(1.0, 0.84));
      float ang = atan(dv.y, dv.x);
      float ray = pow(abs(cos(3.0 * ang + 0.52)), 34.0);
      float star = ray * exp(-r * 2.1) * smoothstep(1.05, 0.20, r);
      float centerGlow = exp(-r * r * 34.0);
      float sheen = exp(-r * r * 2.4);
      float starScale = eff * uIntScale * (0.40 + 0.60 * ndv);
      col += vec3(0.55, 0.65, 0.95) * sheen * 0.07 * starScale;
      col += vec3(0.88, 0.92, 1.00) * tintMix
           * (star * 0.78 + centerGlow * 0.58) * starScale;
    }
#endif
  }
  return col;
}
