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

// エフェクト中心の高さ。全カットでガードルy≒0.29〜0.31、テーブルy≒0.51〜0.58
// に対し、幾何中心y=0はガードルの約0.29下（全深さの約25%下）で、上面から
// 見ると下側に沈んで見える。視覚的な中心としてガードルの少し下へ寄せる。
// プリンセスのようにキューレットが深いカットでもガードル位置は共通なので、
// 定数オフセットで全カットに同じ見え方になる。
const float FC_CENTER_Y = 0.16;

#ifdef FANTASY_STAR
vec3 fcHash33(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx); }
#endif

vec4 evalFantasyCore(vec3 pos, vec3 d, float segLen, float ior, int bounce){
  if(uCoreStrength <= 0.001 || bounce > 1) return vec4(0.0);
  pos.y -= FC_CENTER_Y;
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
#elif defined(FANTASY_STAR)
  // 星空封入：石全体に広がる環境型。星屑は解析的な点群（光線区間と
  // 星の最接近距離で評価するので格子境界で途切れない）、星雲はfbmの
  // 体積サンプリング、たまに流れ星が横切る。
  // 星は「白い斑点」にならないよう小さく鋭くし、色温度のばらつきと
  // 芯＋淡いハローの二段構成で点ではなく光って見せる。
  vec3 acc = vec3(0.0);
  float maxSeg = min(segLen, 1.65);
  // --- 星屑（110個）: 楕円体の中にハッシュで配置 ---
  // 全反射側（bounce 1）は星の数を絞って負荷を抑える
  int starCount = bounce == 0 ? 110 : 40;
  for(int i = 0; i < 110; i++){
    if(i >= starCount) break;
    vec3 h1 = fcHash33(vec3(float(i) * 1.37, 4.2, 9.1));
    vec3 h2 = fcHash33(vec3(7.7, float(i) * 2.11, 1.3));
    float u = h1.x * 2.0 - 1.0;
    float th = h1.y * 6.28318;
    float rad = pow(h1.z, 0.42);
    float rr = sqrt(max(1.0 - u * u, 0.0)) * rad;
    vec3 sp = vec3(rr * cos(th) * 0.80, u * rad * 0.44, rr * sin(th) * 0.80);
    // 光線区間への最接近
    float sStar = clamp(dot(sp - pos, d), 0.0, maxSeg);
    vec3 diff = pos + d * sStar - sp;
    float dist2 = dot(diff, diff);
    // 明るさの階層: 大半はごく小さく暗い点、少数だけ明るい
    float rank = pow(h2.y, 3.0);                    // 0..1、明るい星は少数
    float size = 0.0032 + 0.0048 * rank;             // 芯の半径（従来の約1/3）
    if(dist2 > size * size * 90.0) continue;         // ハローの届く範囲外は捨てる
    float core = exp(-dist2 / (size * size));
    float halo = exp(-dist2 / (size * size * 14.0)) * (0.05 + 0.16 * rank);
    // ゆっくりした明滅（星ごとに位相と周期をずらす）
    float twinkle = 0.80 + 0.20 * sin(t * (0.35 + h2.x * 0.55) + h2.z * 39.0);
    float bright = (0.16 + 3.4 * rank) * twinkle;
    // 色温度のばらつき: 青白〜白〜金、まれに青緑。白へは寄せない
    vec3 scol = mix(vec3(0.52, 0.68, 1.18), vec3(0.86, 0.90, 1.05),
                    smoothstep(0.15, 0.55, h2.z));
    scol = mix(scol, vec3(1.18, 0.82, 0.44), smoothstep(0.72, 0.90, h2.z));
    scol = mix(scol, vec3(0.45, 0.95, 0.85), step(0.965, h2.z) * 0.8);
    // 芯の中心だけわずかに白熱させる（斑点化しない範囲で）
    vec3 ccol = mix(scol, vec3(1.0), core * 0.35 * rank);
    acc += (ccol * core + scol * halo) * bright * 0.85;
  }
  // --- 星雲＋流れ星: 6点の体積サンプリング ---
  float stepLen = maxSeg / 6.0;
  // 流れ星: 7秒周期のうち1.1秒だけ、石の上部を斜めに横切る
  float shootPh = fract(t / 7.0 + 0.37);
  float shootOn = smoothstep(0.0, 0.02, shootPh) * smoothstep(0.16, 0.10, shootPh);
  float shootU = clamp(shootPh / 0.16, 0.0, 1.0);
  vec3 shootHead = mix(vec3(-0.72, 0.34, -0.18), vec3(0.66, -0.02, 0.22), shootU);
  vec3 shootTail = shootHead - vec3(0.34, -0.09, 0.10);
  for(int i = 0; i < 6; i++){
    float s = (float(i) + 0.5) * stepLen;
    vec3 sp = pos + d * s;
    // 楕円体エンベロープ（縁で星雲が消える）
    float env = 1.0 - smoothstep(0.55, 1.0,
        length(vec3(sp.x / 0.86, sp.y / 0.52, sp.z / 0.86)));
    if(env > 0.003){
      float n1 = fbm(sp * 1.55 + vec3(t * 0.016, 0.0, t * 0.011));
      float n2 = fbm(sp * 3.1 - vec3(2.7, t * 0.010, 1.9));
      // 星雲の存在感を強め、暗い塵の帯で奥行きを作る
      float dens = smoothstep(0.34, 0.82, n1 * 0.74 + n2 * 0.40) * env;
      float dust = smoothstep(0.55, 0.85, fbm(sp * 2.2 + vec3(5.3, 1.7, 8.1)));
      vec3 nebCol = mix(vec3(0.07, 0.13, 0.55), vec3(0.42, 0.16, 0.62),
                        smoothstep(0.32, 0.85, n2));
      nebCol = mix(nebCol, vec3(0.06, 0.42, 0.52), smoothstep(0.58, 0.95, n1) * 0.60);
      nebCol *= mix(vec3(1.0), uCoreColor * 1.3, 0.22);
      // 深い紺の背景光の上に星雲を重ね、星が浮く暗い奥行きにする
      acc += vec3(0.015, 0.025, 0.085) * env * stepLen;
      acc += nebCol * dens * (1.0 - 0.55 * dust) * stepLen * 1.30;
    }
    if(shootOn > 0.003){
      // 流れ星の軌跡（線分）までの距離
      vec3 pa = sp - shootTail;
      vec3 ba = shootHead - shootTail;
      float hh = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
      float dTrail = length(pa - ba * hh);
      float trail = exp(-dTrail * dTrail / 0.0009) * (0.25 + 0.75 * hh);
      acc += vec3(0.88, 0.93, 1.00) * trail * shootOn * stepLen * 2.6;
    }
  }
  float bounceAtt = bounce == 0 ? 1.0 : 0.38;
  return vec4(acc * uCoreStrength * bounceAtt, 0.0);
#else
  return vec4(0.0);
#endif
}
