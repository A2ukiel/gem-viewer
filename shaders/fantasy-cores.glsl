// ファンタジー内部コア（通常宝石にはスタブが入り、このファイルは一切コンパイルされない）
// uTime: アニメーション時間 / uCoreStrength: 強さ / uCoreColor: コア色味

#ifdef FANTASY_METAL
float fcSmin(float a, float b, float k){
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float fcMetalSdf(vec3 p, float t){
  // 中央で呼吸するようにうねる主液滴＋軌道を周回して融合・分離する2つの小滴
  float wobble = 0.038 * sin(p.x * 8.5 + t * 2.1)
               * cos(p.y * 8.0 - t * 1.6)
               * sin(p.z * 7.5 + t * 1.3);
  vec3 c0 = vec3(0.04 * sin(t * 0.9), 0.03 * cos(t * 1.15) - 0.02, 0.04 * cos(t * 0.7));
  float d0 = length(p - c0) - (0.31 + wobble);
  vec3 c1 = vec3(0.32 * cos(t * 1.1), 0.16 * sin(t * 1.4), 0.28 * sin(t * 1.1));
  float d1 = length(p - c1) - 0.145;
  vec3 c2 = vec3(-0.30 * cos(t * 0.85 + 1.8), -0.17 * cos(t * 1.25), 0.26 * sin(t * 0.85 + 1.8));
  float d2 = length(p - c2) - 0.125;
  return fcSmin(fcSmin(d0, d1, 0.17), d2, 0.16);
}
vec3 fcMetalNormal(vec3 p, float t){
  vec2 e = vec2(0.008, -0.008);
  return normalize(
    e.xyy * fcMetalSdf(p + e.xyy, t) +
    e.yyx * fcMetalSdf(p + e.yyx, t) +
    e.yxy * fcMetalSdf(p + e.yxy, t) +
    e.xxx * fcMetalSdf(p + e.xxx, t)
  );
}
#endif

vec4 evalFantasyCore(vec3 pos, vec3 d, float segLen, float ior, int bounce){
  if(uCoreStrength <= 0.001 || bounce > 1) return vec4(0.0);
  float t = uTime;
#ifdef FANTASY_PULSE
  // 脈動発光コア：二重鼓動する中心核＋外側へ広がるエネルギー波動リング
  float ph = t * 2.15;
  float beat = pow(0.5 + 0.5 * sin(ph), 2.0)
             + 0.55 * pow(0.5 + 0.5 * sin(ph - 0.85), 6.0);
  float waveR = fract(t * 0.34) * 0.62;
  float waveFade = (1.0 - waveR / 0.62);
  vec3 acc = vec3(0.0);
  float stepLen = min(segLen, 1.35) * 0.20;
  for(int i = 0; i < 5; i++){
    float s = (float(i) + 0.5) * stepLen;
    vec3 sp = pos + d * s;
    float r = length(sp);
    float core = exp(-r * r * (22.0 - 4.0 * min(beat, 1.2)));
    float aura = exp(-r * 6.4) * (0.20 + 0.34 * beat);
    float ring = exp(-abs(r - waveR) * 24.0) * waveFade * 1.15;
    float tex = 0.80 + 0.40 * vnoise(sp * 4.5 + vec3(0.0, t * 0.55, 0.0));
    vec3 cHot = mix(uCoreColor, vec3(0.95, 1.00, 1.00), clamp(core * 0.72, 0.0, 1.0));
    acc += (cHot * (core * (1.80 + 2.20 * beat) + aura) + uCoreColor * ring) * tex * stepLen;
  }
  float bounceAtt = bounce == 0 ? 1.0 : 0.34;
  return vec4(acc * uCoreStrength * bounceAtt * 1.35, 0.0);
#elif defined(FANTASY_FLAME)
  // 炎の封入：上方向へゆらめくノイズを黒体色ランプで評価（全反射で炎がファセットに分裂）
  float maxSeg = min(segLen, 1.35);
  float stepLen = maxSeg / 6.0;
  vec3 acc = vec3(0.0);
  for(int i = 0; i < 6; i++){
    float s = (float(i) + 0.5) * stepLen;
    vec3 sp = pos + d * s;
    // 下が広く上がすぼまる雫型の炎エンベロープ
    float h = clamp((sp.y + 0.38) / 0.82, 0.0, 1.25);
    vec3 np = sp * 2.9 - vec3(0.0, t * 2.45, 0.0);
    float n1 = fbm(np);
    float n2 = fbm(np * 2.1 + vec3(3.1, -t * 1.4, 1.7));
    float sway = (n1 - 0.5) * 0.24 * (0.25 + h);
    float rad = length(vec2(sp.x + sway, sp.z * 1.08 + (n2 - 0.5) * 0.14 * h));
    float envR = mix(0.38, 0.06, smoothstep(0.0, 1.0, h)) * (0.72 + 0.65 * n1);
    float dens = smoothstep(envR + 0.11, envR * 0.22, rad)
               * smoothstep(-0.08, 0.16, h)
               * smoothstep(1.22, 0.58, h);
    float heat = clamp(dens * (0.75 + 0.70 * n2) * mix(1.35, 0.45, h), 0.0, 1.5);
    if(heat > 0.01){
      vec3 ember = vec3(0.45, 0.015, 0.002);
      vec3 orange = mix(vec3(1.10, 0.14, 0.005), vec3(1.25, 0.38, 0.015), smoothstep(0.18, 0.72, heat));
      vec3 hot = mix(orange, vec3(1.30, 0.72, 0.14), smoothstep(0.75, 1.35, heat));
      vec3 fireCol = mix(ember, hot, smoothstep(0.03, 0.38, heat));
      // カスタムで色相・色味が選ばれた場合は uCoreColor で軽くシフト
      fireCol *= mix(vec3(1.0), uCoreColor * 1.25, 0.18);
      acc += fireCol * heat * heat * stepLen * 2.55;
    }
  }
  float bounceAtt = bounce == 0 ? 1.0 : 0.42;
  return vec4(acc * uCoreStrength * bounceAtt, 0.0);
#elif defined(FANTASY_METAL)
  // 液体金属：バウンディングチェックを通った光線だけ軽量14ステップでSDF交差
  if(bounce > 0) return vec4(0.0);
  float tca = -dot(pos, d);
  float b2 = dot(pos, pos) - tca * tca;
  if(b2 > 0.46) return vec4(0.0);
  float maxT = min(segLen, 1.65);
  float tm = 0.02;
  bool hit = false;
  for(int i = 0; i < 14; i++){
    float dist = fcMetalSdf(pos + d * tm, t);
    if(dist < 0.010){ hit = true; break; }
    tm += max(dist * 0.92, 0.015);
    if(tm > maxT) break;
  }
  if(!hit) return vec4(0.0);
  vec3 hp = pos + d * tm;
  vec3 nm = fcMetalNormal(hp, t);
  if(dot(nm, d) > 0.0) nm = -nm;
  float ndv = max(-dot(d, nm), 0.0);
  float fres = 0.70 + 0.30 * pow(1.0 - ndv, 3.0);
  vec3 reflDir = reflect(d, nm);
  vec3 env = envRaw(uRot * reflDir);
  // 銀〜水銀ベースの滑らかな金属光沢＋縁にわずかな溶融ハイライト
  vec3 mTint = mix(vec3(0.86, 0.90, 0.97), uCoreColor, 0.35);
  vec3 rimGlow = mTint * pow(1.0 - ndv, 2.5) * 0.55 * uIntScale;
  vec3 metalCol = (env * mTint * 1.15 * fres + rimGlow) * clamp(uCoreStrength, 0.4, 1.6);
  return vec4(metalCol, clamp(0.88 * uCoreStrength, 0.0, 0.98));
#else
  return vec4(0.0);
#endif
}
