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

#if defined(FANTASY_STAR) || defined(FANTASY_THUNDER) || defined(FANTASY_FROST) || defined(FANTASY_TIDE) || defined(FANTASY_GALAXY) || defined(FANTASY_DRAGON)
vec3 fcHash33(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx); }
#endif


#if defined(FANTASY_THUNDER) || defined(FANTASY_FROST)
// 光線区間 p1..p1+d1 と稲妻の線分 p2..p2+d2 の最接近距離の2乗。
// 解析的に解くので、星屑と同じく格子境界で途切れない。
float fcSegSegDist2(vec3 p1, vec3 d1, vec3 p2, vec3 d2){
  vec3 r = p1 - p2;
  float a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  float c = dot(d1, r), b = dot(d1, d2);
  float denom = a * e - b * b;
  float s = denom > 1e-8 ? clamp((b * f - c * e) / denom, 0.0, 1.0) : 0.0;
  float t = e > 1e-8 ? (b * s + f) / e : 0.0;
  if(t < 0.0){ t = 0.0; s = clamp(-c / max(a, 1e-8), 0.0, 1.0); }
  else if(t > 1.0){ t = 1.0; s = clamp((b - c) / max(a, 1e-8), 0.0, 1.0); }
  vec3 diff = (p1 + d1 * s) - (p2 + d2 * t);
  return dot(diff, diff);
}
#ifdef FANTASY_THUNDER
// 稲妻の主経路点（idx 0..6、上から下へジグザグ）。strikeId ごとに変わる。
vec3 fcBoltMain(float strikeId, int idx){
  float u = float(idx) / 6.0;
  vec3 h = fcHash33(vec3(strikeId * 3.17 + float(idx) * 1.71, 8.3, 2.9));
  float sway = sin(u * 3.14159);  // 両端は中心寄り、中ほどで大きく振れる
  return vec3((h.x - 0.5) * 0.62 * sway + (h.z - 0.5) * 0.18,
              mix(0.44, -0.44, u),
              (h.y - 0.5) * 0.62 * sway + (h.x - 0.5) * 0.18);
}
// 枝の点（br 0..3、step 0=中間点 1=先端）。主経路の途中から分岐する。
vec3 fcBoltBranch(float strikeId, int br, int step){
  vec3 base = fcBoltMain(strikeId, br + 1);
  vec3 h = fcHash33(vec3(5.1, strikeId * 2.63 + float(br) * 2.39, 6.7));
  float ang = h.x * 6.28318;
  float len = (0.16 + 0.20 * h.y) * (step == 0 ? 0.55 : 1.0);
  vec3 dir = normalize(vec3(cos(ang), -0.55 - 0.5 * h.z, sin(ang)));
  vec3 kink = step == 0 ? vec3(0.0)
    : vec3((h.y - 0.5) * 0.10, -0.03, (h.z - 0.5) * 0.10);
  return base + dir * len + kink;
}
#endif

#ifdef FANTASY_FROST
// 霜華の結晶枝の点。核 center から、傾いた平面 (bu,bv) 上で角度 ang・
// 半径 rad の位置。わずかなうねりで手描きの結晶らしくする。
vec3 fcFrostPoint(vec3 center, vec3 bu, vec3 bv, float ang, float rad, float seed){
  vec3 h = fcHash33(vec3(seed * 1.31, ang * 2.17, rad * 5.3));
  float wob = (h.x - 0.5) * 0.05 * rad;
  return center + (bu * cos(ang + wob) + bv * sin(ang + wob)) * rad
       + vec3(0.0, (h.y - 0.5) * 0.045 * rad, 0.0);
}
// 結晶枝1本の寄与。birth は成長フロントに対する出現位置（0..1）、
// front が birth を越えると枝先が伸びながら現れる。
float fcFrostSeg(vec3 pos, vec3 rayEnd, vec3 d, vec3 a, vec3 b,
                 float birth, float front, float radius, float seed){
  float local = clamp((front - birth) / 0.16, 0.0, 1.0);
  if(local <= 0.001) return 0.0;
  vec3 tip = mix(a, b, local);
  float dist2 = fcSegSegDist2(pos, rayEnd, a, tip - a);
  float core = exp(-dist2 / (radius * radius));
  float halo = exp(-dist2 / (radius * radius * 16.0)) * 0.16;
  // 結晶面のきらめき: 枝を横から見る角度で強く、枝ごとに位相が違う
  vec3 dir = normalize(b - a + vec3(1e-5));
  float side = 1.0 - abs(dot(dir, d));
  float glint = pow(side, 6.0) * (0.55 + 0.45 * sin(uTime * 0.7 + seed * 17.0));
  return (core * (0.55 + 0.85 * glint) + halo) * smoothstep(0.0, 0.25, local);
}
#endif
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
    float rank = h2.y * h2.y * h2.y;                   // 0..1、明るい星は少数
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
#elif defined(FANTASY_THUNDER)
  // 封雷：出来事型。普段は帯電した雲が微かに光るだけで静かで、
  // 数秒に1回、枝分かれした稲妻が一瞬走る。閃光は短い二重閃光＋
  // 残光で、頻度と明るさに上限を付けておもちゃ感を避ける。
  // 稲妻は主経路6線分＋枝4本×2線分の解析的線分群で、光線区間との
  // 最接近距離で評価する。経路は閃光ごとにハッシュで変わる。
  vec3 acc = vec3(0.0);
  float maxSeg = min(segLen, 1.65);
  // --- 閃光のスケジュール: 5.2秒の枠の中で、開始位置は枠ごとにずらす ---
  float slotLen = 5.2;
  float slot = floor(t / slotLen);
  float slotPh = fract(t / slotLen);
  vec3 sh = fcHash33(vec3(slot * 1.93, 3.7, 9.4));
  float strikeAt = 0.12 + 0.62 * sh.x;          // 枠内の閃光位置
  float dt = (slotPh - strikeAt) * slotLen;     // 閃光からの経過秒（負なら前）
  // 前の枠の残光も拾う（枠境界で途切れないように）
  float slotPrev = slot - 1.0;
  vec3 shPrev = fcHash33(vec3(slotPrev * 1.93, 3.7, 9.4));
  float dtPrev = (slotPh + 1.0 - (0.12 + 0.62 * shPrev.x)) * slotLen;
  float strikeId = slot;
  if(dt < 0.0 && dtPrev < 0.9){ dt = dtPrev; strikeId = slotPrev; sh = shPrev; }
  // 二重閃光: 主閃光＋0.09秒後の弱い再閃光、その後は残光が減衰
  float flash = 0.0;
  if(dt >= 0.0){
    flash = exp(-dt * 26.0)
          + 0.55 * exp(-abs(dt - 0.09) * 30.0) * step(0.04, dt)
          + 0.16 * exp(-dt * 4.5);
  }
  float strikeAmp = 0.75 + 0.45 * sh.y;         // 閃光ごとの強さのばらつき
  // --- 帯電した雲（静かなときの微光＋閃光で照らされる） ---
  float stepLen = maxSeg / 5.0;
  float charge = 0.75 + 0.25 * sin(t * 0.45);   // ゆっくりした帯電のうねり
  for(int i = 0; i < 5; i++){
    float s = (float(i) + 0.5) * stepLen;
    vec3 sp = pos + d * s;
    float env = 1.0 - smoothstep(0.55, 1.0,
        length(vec3(sp.x / 0.84, sp.y / 0.50, sp.z / 0.84)));
    if(env <= 0.003) continue;
    float n1 = fbm(sp * 1.7 + vec3(t * 0.020, 0.0, t * 0.014));
    float n2 = fbm(sp * 3.4 - vec3(1.9, t * 0.012, 4.2));
    float dens = smoothstep(0.38, 0.85, n1 * 0.72 + n2 * 0.40) * env;
    vec3 cloudCol = mix(vec3(0.05, 0.07, 0.22), vec3(0.16, 0.12, 0.38),
                        smoothstep(0.35, 0.85, n2));
    cloudCol *= mix(vec3(1.0), uCoreColor * 1.3, 0.20);
    // 静かな微光は控えめに。閃光の瞬間だけ雲全体が青紫に照らされる
    acc += cloudCol * dens * stepLen * (0.55 * charge + 2.6 * flash * strikeAmp);
    acc += vec3(0.010, 0.014, 0.045) * env * stepLen * charge;
  }
  // --- 稲妻本体（閃光と残光の間だけ評価） ---
  if(flash > 0.004){
    vec3 rayEnd = d * maxSeg;
    float bolt = 0.0;
    // 主経路 6線分
    vec3 prev = fcBoltMain(strikeId, 0);
    for(int i = 1; i <= 6; i++){
      vec3 cur = fcBoltMain(strikeId, i);
      float dist2 = fcSegSegDist2(pos, rayEnd, prev, cur - prev);
      float core = exp(-dist2 / 0.000036);            // 芯の半径 約0.006
      float halo = exp(-dist2 / 0.0016) * 0.20;       // 青紫ハロー 約0.04
      bolt += core + halo;
      prev = cur;
    }
    // 枝 4本 × 2線分（主経路より細く暗い）
    for(int br = 0; br < 4; br++){
      vec3 b0 = fcBoltMain(strikeId, br + 1);
      vec3 b1 = fcBoltBranch(strikeId, br, 0);
      vec3 b2 = fcBoltBranch(strikeId, br, 1);
      float dA = fcSegSegDist2(pos, rayEnd, b0, b1 - b0);
      float dB = fcSegSegDist2(pos, rayEnd, b1, b2 - b1);
      bolt += 0.55 * (exp(-dA / 0.000016) + exp(-dB / 0.000016));
      bolt += 0.10 * (exp(-dA / 0.0012) + exp(-dB / 0.0012));
    }
    // 芯は白〜青白、ハロー側は青紫。明るさに上限を付ける
    vec3 boltCol = mix(vec3(0.45, 0.52, 1.15), vec3(0.92, 0.96, 1.08),
                       clamp(bolt, 0.0, 1.0));
    boltCol *= mix(vec3(1.0), uCoreColor * 1.25, 0.15);
    acc += boltCol * min(bolt, 1.6) * flash * strikeAmp * 2.4;
  }
  float bounceAtt = bounce == 0 ? 1.0 : 0.42;
  return vec4(acc * uCoreStrength * bounceAtt, 0.0);
#elif defined(FANTASY_FROST)
  // 霜華：成長と消滅のサイクル型。六角形の結晶枝が核からゆっくり
  // 育ち、全体が白く曇り、やがて溶けて澄んでいく。枝は解析的な
  // 線分群で、光線区間との最接近距離で評価する。細さと角度で光る
  // 結晶面のきらめきで、白い内包物ではなく氷らしく見せる。
  vec3 acc = vec3(0.0);
  float maxSeg = min(segLen, 1.65);
  vec3 rayEnd = d * maxSeg;
  // --- 成長サイクル: 36秒周期。開いた直後から育ちかけが見えるよう位相をずらす ---
  float cyc = fract(t / 36.0 + 0.12);
  float grow = smoothstep(0.02, 0.42, cyc);                    // 育つ
  float melt = smoothstep(0.60, 0.92, cyc);                    // 溶ける
  float front = grow * (1.0 - melt);                           // 成長フロント
  float cloudAmt = smoothstep(0.25, 0.55, cyc) * (1.0 - smoothstep(0.62, 0.95, cyc));
  // --- 結晶枝: 主核1つ＋副核2つ、各6方向の六角対称 ---
  float crystal = 0.0;
  int nucCount = bounce == 0 ? 3 : 1;   // 全反射側は主核だけ（負荷対策）
  for(int nuc = 0; nuc < 3; nuc++){
    if(nuc >= nucCount) break;
    vec3 center; vec3 bu; vec3 bv; float maxR; float seed0;
    if(nuc == 0){
      center = vec3(0.0, 0.0, 0.0);
      bu = normalize(vec3(1.0, 0.10, 0.16));
      bv = normalize(vec3(-0.16, 0.30, 1.0));
      maxR = 0.72; seed0 = 3.1;
    } else if(nuc == 1){
      center = vec3(0.42, -0.20, -0.30);
      bu = normalize(vec3(0.8, -0.25, -0.5));
      bv = normalize(vec3(0.45, 0.35, 0.82));
      maxR = 0.34; seed0 = 7.7;
    } else {
      center = vec3(-0.44, 0.16, 0.34);
      bu = normalize(vec3(-0.6, 0.30, 0.75));
      bv = normalize(vec3(0.85, -0.15, 0.5));
      maxR = 0.30; seed0 = 11.3;
    }
    float nucFront = clamp(front * 1.15 - float(nuc) * 0.10, 0.0, 1.0);
    if(nucFront <= 0.001) continue;
    for(int arm = 0; arm < 6; arm++){
      float ang = float(arm) * 1.04720 + seed0;
      // 主枝: 3区間。半径方向に伸び、先ほど細い
      vec3 prev = center;
      for(int k = 0; k < 3; k++){
        float r1 = maxR * (0.36 + 0.32 * float(k));
        vec3 cur = fcFrostPoint(center, bu, bv, ang, r1, seed0 + float(arm));
        float birth = float(k) * 0.30;
        crystal += fcFrostSeg(pos, rayEnd, d, prev, cur, birth, nucFront,
                              0.011 - 0.0025 * float(k), seed0 + float(arm * 3 + k));
        // 側枝: 主枝の節から±60°へ。六角形の霜らしい分岐
        if(k >= 1){
          for(int sd = 0; sd < 2; sd++){
            float sang = ang + (sd == 0 ? 1.04720 : -1.04720);
            float slen = maxR * (k == 1 ? 0.30 : 0.20);
            vec3 send = prev + (bu * cos(sang) + bv * sin(sang)) * slen;
            crystal += 0.8 * fcFrostSeg(pos, rayEnd, d, prev, send,
                              birth + 0.10, nucFront, 0.0065,
                              seed0 + float(arm * 7 + k * 2 + sd));
          }
        }
        prev = cur;
      }
    }
  }
  // --- 白い曇り（育ちきった頃に全体が曇り、溶けると澄む） ---
  float stepLen = maxSeg / 5.0;
  for(int i = 0; i < 5; i++){
    float s = (float(i) + 0.5) * stepLen;
    vec3 sp = pos + d * s;
    float env = 1.0 - smoothstep(0.55, 1.0,
        length(vec3(sp.x / 0.84, sp.y / 0.50, sp.z / 0.84)));
    if(env <= 0.003) continue;
    float n1 = fbm(sp * 2.0 + vec3(1.3, 4.1, 2.2));
    float dens = smoothstep(0.40, 0.85, n1) * env;
    vec3 mistCol = mix(vec3(0.30, 0.45, 0.62), vec3(0.62, 0.76, 0.90),
                       smoothstep(0.4, 0.9, n1));
    mistCol *= mix(vec3(1.0), uCoreColor * 1.25, 0.18);
    acc += mistCol * dens * stepLen * (0.10 + 0.55 * cloudAmt);
    // 澄んだときの淡い水色の奥行き
    acc += vec3(0.020, 0.045, 0.070) * env * stepLen * (1.0 - cloudAmt * 0.6);
  }
  // 結晶は白〜淡青。芯だけわずかに白く、明るさに上限を付ける
  vec3 iceCol = mix(vec3(0.55, 0.72, 0.98), vec3(0.94, 0.98, 1.02),
                    clamp(crystal, 0.0, 1.0));
  iceCol *= mix(vec3(1.0), uCoreColor * 1.2, 0.15);
  acc += iceCol * min(crystal, 1.5) * 1.00;
  float bounceAtt = bounce == 0 ? 1.0 : 0.40;
  // 遮蔽(alpha)は使わない: 結晶の周りに黒い縁取りが出るため。
  // 曇りは霧の体積サンプリング側で出す。
  return vec4(acc * uCoreStrength * bounceAtt, 0.0);
#elif defined(FANTASY_TIDE)
  // 潮汐：液体の環境型。石の中に小さな海があり、水面と波、泡、
  // 深いほど濃い青の水の深みがある。水位は潮の満ち引きでゆっくり
  // 上下する。水面は uRot から得た重力方向（ワールド上向きを石の
  // ローカル座標へ戻したもの）に対して水平を保つので、石を傾けても
  // 水面は水平のまま残る。遅れの完全な再現には前フレームの状態が
  // 要るため、うねり（スロッシング）の波で遅れて揺れる感じを近似する。
  vec3 acc = vec3(0.0);
  float maxSeg = min(segLen, 1.65);
  // ワールド上向き（重力と逆）を石ローカル座標で表す = uRot の第2行
  vec3 up = normalize(vec3(uRot[0][1], uRot[1][1], uRot[2][1]) + vec3(0.0, 1e-5, 0.0));
  vec3 t1 = normalize(cross(up, abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(up, t1);
  // 潮の満ち引き: 28秒周期で水位が上下。開いた直後は中水位から満ちていく
  float level = -0.03 + 0.17 * sin(t * 0.2244 - 0.6);
  // うねり: 傾けへの遅れを近似する、ゆっくり回る小さな傾き
  vec3 slosh = (t1 * sin(t * 0.9) + t2 * cos(t * 0.73)) * 0.035;
  // --- 水の体積＋水面: 7点サンプリング ---
  float stepLen = maxSeg / 7.0;
  float waterFrac = 0.0;
  vec3 waterCol = vec3(0.0);
  for(int i = 0; i < 7; i++){
    float s = (float(i) + 0.5) * stepLen;
    vec3 sp = pos + d * s;
    // 海の広がり（楕円体エンベロープ、縁で消える）
    float env = 1.0 - smoothstep(0.62, 1.0,
        length(vec3(sp.x / 0.84, sp.y / 0.52, sp.z / 0.84)));
    if(env <= 0.003) continue;
    float h = dot(sp, up);
    vec2 q = vec2(dot(sp, t1), dot(sp, t2));
    // 波面: 小さく穏やかな波＋うねりの傾き
    float wave = 0.016 * sin(q.x * 6.5 - t * 1.15)
               + 0.012 * sin(q.y * 8.0 + t * 0.85)
               + 0.008 * sin((q.x + q.y) * 11.0 - t * 1.6)
               + dot(sp, slosh);
    float depth = (level + wave) - h;   // 水面より下で正
    if(depth > -0.03){
      // 水中: 深いほど濃い青。光の減衰と、揺れる光の網（コースティクス風）
      float deep = clamp(depth * 2.6, 0.0, 1.0);
      vec3 shallow = vec3(0.10, 0.42, 0.52);
      vec3 deepCol = vec3(0.015, 0.10, 0.30);
      vec3 wcol = mix(shallow, deepCol, deep);
      float caust = fbm(vec3(q * 3.4, t * 0.10) + sp.y * 1.5);
      wcol += vec3(0.10, 0.22, 0.24) * smoothstep(0.55, 0.9, caust)
              * (1.0 - deep * 0.75);
      float cover = smoothstep(-0.03, 0.015, depth) * env;
      waterCol += wcol * cover;
      waterFrac += cover;
    }
    // 水面のきらめき: 波面の帯で、法線の揺らぎに応じた閃光
    float band = exp(-abs(depth) / 0.014) * env;
    if(band > 0.01){
      float spark = fbm(vec3(q * 9.0, t * 0.35));
      float glint = smoothstep(0.52, 0.92, spark);
      acc += vec3(0.55, 0.80, 0.95) * band * (0.10 + 0.85 * glint) * stepLen * 2.2;
    }
    // 水面より上の空気の澄み（淡い青の奥行き）
    acc += vec3(0.020, 0.050, 0.075) * env * stepLen
           * smoothstep(0.0, 0.25, -depth);
  }
  // --- 泡（36個）: 水中をゆっくり浮上し、水面で消える ---
  int bubCount = bounce == 0 ? 36 : 14;
  for(int i = 0; i < 36; i++){
    if(i >= bubCount) break;
    vec3 h1 = fcHash33(vec3(float(i) * 2.71, 6.3, 3.9));
    vec3 h2 = fcHash33(vec3(4.4, float(i) * 1.93, 8.8));
    float ang = h1.x * 6.28318;
    float rad = sqrt(h1.y) * 0.62;
    vec2 bq = vec2(cos(ang), sin(ang)) * rad;
    float rise = fract(t * (0.030 + 0.035 * h2.x) + h1.z);
    float bh = mix(-0.40, level - 0.04, rise);
    // 上昇につれてわずかに蛇行する
    bq += 0.02 * vec2(sin(t * 0.8 + h2.y * 20.0), cos(t * 0.7 + h2.z * 20.0));
    vec3 bc = t1 * bq.x + t2 * bq.y + up * bh;
    float sBub = clamp(dot(bc - pos, d), 0.0, maxSeg);
    vec3 diff = pos + d * sBub - bc;
    float dist2 = dot(diff, diff);
    float size = 0.0045 + 0.008 * h2.y * h2.y;
    if(dist2 > size * size * 25.0) continue;
    float fade = smoothstep(0.0, 0.12, rise) * (1.0 - smoothstep(0.88, 1.0, rise));
    float core = exp(-dist2 / (size * size));
    float halo = exp(-dist2 / (size * size * 6.0)) * 0.18;
    acc += vec3(0.62, 0.84, 1.00) * (core * 0.34 + halo) * fade;
  }
  float bounceAtt = bounce == 0 ? 1.0 : 0.40;
  // 水の遮蔽: サンプル中の水の割合に応じた alpha で、奥の光を青く沈める。
  // rgb は水の平均色＋きらめき・泡の加算分（alpha 倍で合成されるため
  // 加算分は alpha で割って戻す。alpha が小さいときは加算のみに寄せる）
  float wAlpha = clamp(waterFrac / 7.0 * 1.15, 0.0, 0.72) * bounceAtt;
  vec3 avgWater = waterFrac > 0.001 ? waterCol / waterFrac : vec3(0.0);
  avgWater *= mix(vec3(1.0), uCoreColor * 1.25, 0.18);
  vec3 rgb = avgWater + acc * bounceAtt / max(wAlpha, 0.35);
  return vec4(rgb * uCoreStrength, wAlpha * clamp(uCoreStrength, 0.0, 1.0));
#elif defined(FANTASY_GALAXY)
  // 銀河渦：構造物型。星空封入石（環境型）と違い、渦巻き銀河そのものが
  // 石の中にある。中心の暖かいバルジ、2本の渦巻き腕、腕に沿った星屑と
  // 星雲、腕の間の暗い塵の帯。銀河面は少し傾けてあり、石を回すと
  // 見える角度が変わって視差で奥行きが出る。回転は差動回転で、
  // 中心ほど速く外側ほど遅い（内側で約16秒、外縁で約40秒で1回転）。
  vec3 acc = vec3(0.0);
  float maxSeg = min(segLen, 1.65);
  // 銀河面の基底（法線を鉛直から約24°傾ける）
  vec3 gn = normalize(vec3(0.34, 1.0, 0.24));
  vec3 gu = normalize(cross(vec3(0.0, 0.0, 1.0), gn));
  vec3 gv = cross(gn, gu);
  // --- 星雲＋バルジ＋円盤: 7点の体積サンプリング ---
  float stepLen = maxSeg / 7.0;
  for(int i = 0; i < 7; i++){
    float s = (float(i) + 0.5) * stepLen;
    vec3 sp = pos + d * s;
    vec3 gp = vec3(dot(sp, gu), dot(sp, gn), dot(sp, gv)); // y=銀河面からの高さ
    float r = length(gp.xz);
    if(r > 0.92 || abs(gp.y) > 0.34) continue;
    float theta = atan(gp.z, gp.x);
    // 差動回転: 角速度は半径とともに落ちる
    float omega = 0.16 / (0.30 + r);
    // 渦巻き腕: 対数螺旋の位相。2本腕なので位相を2倍する
    float phase = 2.0 * (theta + 2.6 * log(max(r, 0.05) / 0.12) - omega * t);
    float arm = pow(0.5 + 0.5 * cos(phase), 3.6);
    // 塵の帯: 腕の内側（位相をずらした所）に暗い筋
    float dust = pow(0.5 + 0.5 * cos(phase - 1.15), 5.0);
    float diskEnv = exp(-r / 0.34) * exp(-abs(gp.y) / (0.028 + 0.05 * r));
    float bulge = exp(-r * r / 0.010) * exp(-gp.y * gp.y / 0.005);
    // 星雲のむら（銀河座標で回るので腕と一緒に流れる）
    float ca = cos(omega * t), sa = sin(omega * t);
    vec2 rp = mat2(ca, -sa, sa, ca) * gp.xz;
    float n1 = fbm(vec3(rp * 2.6, gp.y * 4.0) + vec3(1.7, 0.0, 4.2));
    float n2 = fbm(vec3(rp * 5.2, gp.y * 6.0) - vec3(3.1, 0.0, 1.3));
    float neb = smoothstep(0.36, 0.85, n1 * 0.72 + n2 * 0.42);
    // 色: 中心は暖かい白〜金、腕は青白〜紫
    vec3 armCol = mix(vec3(0.42, 0.52, 1.05), vec3(0.55, 0.34, 0.85),
                      smoothstep(0.3, 0.85, n2));
    armCol = mix(vec3(1.05, 0.78, 0.48), armCol, smoothstep(0.06, 0.34, r));
    armCol *= mix(vec3(1.0), uCoreColor * 1.25, 0.18);
    float dens = diskEnv * (0.07 + 1.15 * arm) * (0.35 + 0.85 * neb)
               * (1.0 - 0.62 * dust * smoothstep(0.10, 0.30, r));
    acc += armCol * dens * stepLen * 1.55;
    // バルジの暖かい光と、円盤全体の淡い下地
    acc += vec3(1.12, 0.82, 0.52) * bulge * stepLen * 2.3;
    acc += vec3(0.10, 0.13, 0.34) * diskEnv * stepLen * 0.35;
  }
  // --- 星屑（130個）: 腕に沿って配置し、差動回転で流れる ---
  int starCount = bounce == 0 ? 130 : 50;
  for(int i = 0; i < 130; i++){
    if(i >= starCount) break;
    vec3 h1 = fcHash33(vec3(float(i) * 1.53, 7.9, 2.6));
    vec3 h2 = fcHash33(vec3(3.3, float(i) * 2.29, 8.4));
    float r = 0.05 + 0.70 * pow(h1.x, 0.72);
    float armSide = step(0.5, h1.y) * 3.14159;
    // 腕の中心線からの散らばり（外側ほど広がる）
    float scatter = (h1.z + h2.x - 1.0) * (0.10 + 0.30 * r);
    float omega = 0.16 / (0.30 + r);
    float theta = armSide - 2.6 * log(r / 0.12) + scatter + omega * t;
    float thick = 0.012 + 0.035 * r;
    vec3 sp = gu * (r * cos(theta)) + gv * (r * sin(theta))
            + gn * ((h2.y - 0.5) * 2.0 * thick);
    float sStar = clamp(dot(sp - pos, d), 0.0, maxSeg);
    vec3 diff = pos + d * sStar - sp;
    float dist2 = dot(diff, diff);
    float rank = pow(h2.z, 3.0);
    float size = 0.0030 + 0.0046 * rank;
    if(dist2 > size * size * 90.0) continue;
    float core = exp(-dist2 / (size * size));
    float halo = exp(-dist2 / (size * size * 14.0)) * (0.05 + 0.16 * rank);
    float twinkle = 0.82 + 0.18 * sin(t * (0.4 + h2.x * 0.5) + h1.y * 41.0);
    float bright = (0.14 + 3.2 * rank) * twinkle
                 * (1.0 - 0.45 * smoothstep(0.55, 0.78, r));
    // 色: 内側は金、外側は青白。まれに青緑の若い星
    vec3 scol = mix(vec3(1.15, 0.84, 0.50), vec3(0.55, 0.68, 1.18),
                    smoothstep(0.08, 0.42, r));
    scol = mix(scol, vec3(0.45, 0.95, 0.85), step(0.96, h2.x) * 0.8);
    vec3 ccol = mix(scol, vec3(1.0), core * 0.35 * rank);
    acc += (ccol * core + scol * halo) * bright * 0.85;
  }
  float bounceAtt = bounce == 0 ? 1.0 : 0.38;
  return vec4(acc * uCoreStrength * bounceAtt, 0.0);
#elif defined(FANTASY_DRAGON)
  // 竜眼：奇妙・恐怖の方向。縦長の瞳を持つ眼球が石の中にあり、
  // 観察者を見つめ、ときどき視線を外し、瞬きする。眼球は解析的な
  // 球面交差で描く（液体金属と同じ方式）ので、虹彩・瞳孔・まぶた・
  // うるおいのハイライトまで球面上の模様として出せる。
  // 視線追従は uRot の行から観察者方向（ワールド+Zを石ローカルへ
  // 戻したもの）を得て、瞳の向きをそちらへ寄せる。遅れて追う感じと
  // 視線外しは、前フレーム状態を持てないため時間関数で近似する:
  // 小さな視線の揺れ（約1〜2秒周期）＋11秒周期で約2秒だけ大きく
  // 視線を外す。瞬きは5.3秒周期で約0.27秒、まぶたが上下から閉じる。
  float maxSeg = min(segLen, 1.65);
  vec3 center = vec3(0.0, -0.04, 0.0);
  float eyeR = 0.43 * (1.0 + 0.008 * sin(t * 0.9));
  vec3 oc = pos - center;
  float bq = dot(oc, d);
  float cq = dot(oc, oc) - eyeR * eyeR;
  float disc = bq * bq - cq;
  if(disc < 0.0){
    // 眼球を外れた光線には、琥珀色の淡い気配だけを残す
    float sNear = clamp(-bq, 0.0, maxSeg);
    vec3 diff = pos + d * sNear - center;
    float glow = exp(-max(dot(diff, diff) - eyeR * eyeR, 0.0) / 0.018);
    return vec4(vec3(0.45, 0.22, 0.04) * glow * 0.10 * uCoreStrength, 0.0);
  }
  float sHit = -bq - sqrt(disc);
  if(sHit < 0.0) sHit = -bq + sqrt(disc);
  if(sHit < 0.0 || sHit > maxSeg) return vec4(0.0);
  vec3 hp = pos + d * sHit;
  vec3 n = normalize(hp - center);
  // --- 視線の向き（石ローカル座標） ---
  vec3 row0 = vec3(uRot[0][0], uRot[1][0], uRot[2][0]);
  vec3 row1 = vec3(uRot[0][1], uRot[1][1], uRot[2][1]);
  vec3 row2 = vec3(uRot[0][2], uRot[1][2], uRot[2][2]);
  vec3 obs = normalize(row2 + vec3(0.0, 0.0, 1e-5));   // 観察者方向
  vec3 upW = normalize(row1 + vec3(0.0, 1e-5, 0.0));   // ワールド上向き
  vec3 right0 = normalize(cross(upW, obs));
  vec2 wander = vec2(0.10 * sin(t * 0.53) + 0.06 * sin(t * 1.31 + 1.7),
                     0.07 * sin(t * 0.71 + 0.6) + 0.04 * sin(t * 1.73));
  float awayPh = fract(t / 11.0);
  float away = smoothstep(0.58, 0.64, awayPh)
             * (1.0 - smoothstep(0.78, 0.85, awayPh));
  vec2 awayDir = vec2(cos(t * 0.23) * 0.62, sin(t * 0.19 + 1.2) * 0.38);
  vec2 gazeOff = wander + awayDir * away;
  vec3 gaze = normalize(obs + right0 * gazeOff.x + upW * gazeOff.y);
  vec3 upv = normalize(upW - gaze * dot(upW, gaze) + vec3(0.0, 1e-5, 0.0));
  vec3 right = normalize(cross(upv, gaze));
  // 眼球表面の座標（x=左右、y=上下、z=視線方向への出っ張り）
  float ex = dot(n, right);
  float ey = dot(n, upv);
  float ez = dot(n, gaze);
  // --- 虹彩と瞳孔 ---
  float irisR = 0.62;
  float rr = length(vec2(ex, ey)) / irisR;
  float ang = atan(ey, ex);
  float fiberN = vnoise(vec3(cos(ang) * 3.0, sin(ang) * 3.0, rr * 4.5));
  float fibers = 0.5 + 0.5 * sin(ang * 90.0 + fiberN * 16.0);
  vec3 irisCol = mix(vec3(1.18, 0.76, 0.22), vec3(0.88, 0.46, 0.07),
                     smoothstep(0.08, 0.55, rr));
  irisCol = mix(irisCol, vec3(0.30, 0.12, 0.015), smoothstep(0.55, 0.98, rr));
  irisCol *= 0.72 + 0.38 * fibers + 0.30 * fiberN;
  // 瞳孔の周りの明るい輪と、虹彩の外縁の暗い輪（limbal ring）
  irisCol += vec3(0.55, 0.32, 0.05) * exp(-pow((rr - 0.30) / 0.10, 2.0));
  irisCol *= 1.0 - 0.75 * smoothstep(0.88, 1.0, rr);
  irisCol *= mix(vec3(1.0), uCoreColor * 1.2, 0.20);
  // 縦長の瞳孔（レンズ型）。ゆっくり開閉する
  float dilate = 0.5 + 0.5 * sin(t * 0.37 + 0.8);
  float pupH = 0.43;
  float pupW = 0.040 + 0.026 * dilate;
  float pupShape = abs(ex) / max(pupW * sqrt(max(0.02, 1.0 - (ey / pupH) * (ey / pupH))), 1e-4);
  float pupil = (1.0 - smoothstep(0.82, 1.12, pupShape))
              * (1.0 - smoothstep(pupH * 0.92, pupH * 1.05, abs(ey)));
  // --- 白目（白くせず、煙った琥珀色＋血走った筋） ---
  float vein = pow(1.0 - abs(2.0 * vnoise(n * 6.5 + vec3(2.7)) - 1.0), 8.0);
  vec3 sclera = vec3(0.075, 0.050, 0.028) * (0.75 + 0.5 * vnoise(n * 3.5));
  sclera += vec3(0.16, 0.02, 0.01) * vein * smoothstep(0.55, 1.15, rr);
  float irisMask = (1.0 - smoothstep(0.97, 1.03, rr)) * smoothstep(-0.25, 0.05, ez);
  vec3 eyeCol = mix(sclera, irisCol, irisMask);
  eyeCol = mix(eyeCol, vec3(0.004, 0.002, 0.001), pupil * irisMask);
  // まぶたの影（開いていても上部に落ちる）
  eyeCol *= 1.0 - 0.38 * smoothstep(0.42, 0.80, ey) * smoothstep(-0.1, 0.3, ez);
  // --- 瞬き：まぶたが上下から閉じる ---
  float blinkPh = fract((t + 1.1) / 5.3);
  float closure = smoothstep(0.475, 0.498, blinkPh)
                * (1.0 - smoothstep(0.502, 0.525, blinkPh));
  float lidTop = mix(0.88, -0.16, closure);
  float lidBot = mix(-0.88, -0.24, closure);
  float front = smoothstep(-0.35, 0.0, ez);
  float lidMask = max(smoothstep(lidTop - 0.035, lidTop + 0.035, ey),
                      smoothstep(lidBot + 0.035, lidBot - 0.035, ey)) * front;
  float scaleN = vnoise(n * 15.0 + vec3(6.1));
  vec3 lidCol = vec3(0.045, 0.028, 0.014) * (0.65 + 0.75 * scaleN);
  lidCol += vec3(0.13, 0.07, 0.015) * pow(scaleN, 3.0);
  eyeCol = mix(eyeCol, lidCol, lidMask);
  // まぶたの縁の暗い線
  float lidEdge = exp(-pow((ey - lidTop) / 0.018, 2.0)) * front
                * step(0.02, closure);
  eyeCol *= 1.0 - 0.65 * lidEdge;
  // --- うるおいのハイライトと縁の琥珀色 ---
  vec3 lightW = normalize(vec3(-0.45, 0.75, 0.65));
  vec3 lightL = vec3(dot(row0, lightW), dot(row1, lightW), dot(row2, lightW));
  float ndv = max(dot(-d, n), 0.0);
  float spec = pow(max(dot(reflect(d, n), lightL), 0.0), 120.0) * 1.25
             + pow(max(dot(reflect(d, n), lightL), 0.0), 18.0) * 0.16;
  eyeCol += vec3(1.0, 0.96, 0.88) * spec * (1.0 - lidMask * 0.75);
  eyeCol += vec3(0.50, 0.24, 0.04) * pow(1.0 - ndv, 3.0) * 0.55;
  // 球面の陰影（下側を沈めて立体感を出す）
  eyeCol *= 0.55 + 0.55 * max(dot(n, lightL), 0.0);
  float bounceAtt = bounce == 0 ? 1.0 : 0.45;
  float alpha = 0.94 * bounceAtt * clamp(uCoreStrength, 0.0, 1.0);
  return vec4(eyeCol * uCoreStrength * (bounce == 0 ? 1.0 : 0.75), alpha);
#else
  return vec4(0.0);
#endif
}
