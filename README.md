# 宝石ビューア試作

カット形状を数式で生成し、石内部の屈折・内部全反射・分散・波長ごとの吸収を計算して宝石を描画するブラウザビューアです（WebGL / ビルド不要 / GitHub Pages 上で直接動作）。

現在のバージョン: `12月21日版17 ・ 環境シチュエーション6種追加`（`index.html` 右上のバッジと同じ）

> AI エージェントや開発者が更新する際は、必ず [AGENTS.md](AGENTS.md) のルール（バージョン一括更新・シェーダー性能ガードレール・検証手順）を参照してください。

## 主な機能

- **石**: 透明 11 種、不透明・半透明 12 種、ファンタジー内部コア 9 種（脈動コア／封炎石／流銀石／星空封入石／封雷石／霜華石／潮汐石／銀河渦石／竜眼石）、カスタム
- **カット**: ラウンド／エメラルド／プリンセス／オーバル／アッシャー／クッション／ペアシェイプ／カボション／球体（真珠は球体）
- **描画（v16 新光学・美観モード）**:
  - 凸多面体レイトレーシング、8 波長分光吸収、RGB 3 経路分散（高分散石は擬似 7 波長）、適応バウンス
  - `RGBA16F` 低 DR 環境マップ（[shaders/env.frag.glsl](shaders/env.frag.glsl)）＋ 4 灯の解析点光源 uniform 配列（`uSpotDir[4]` / `uSpotCol[4]`）＋ カメラ追従頭影
  - 露光先行 → 極小ブルーム ＋ フル解像度 `1px` 連続スターグレア（`starGlareCrisp`）→ `Khronos PBR Neutral (Kd=0.08)`（美観モード）／ `Kd=0.15`（忠実モード）
  - 特殊効果石の個別シェーダー強化（v14）: キャッツアイ（曲面異方性＋ミルク＆ハニー）、ムーンストーン（屈折下アデュラレッセンス）、ラブラドライト（滑らかな多層薄膜干渉）、スターサファイア（3軸60°異方性6条星）
- **環境シチュエーション（v17）**: `スタジオ` / `理想空間` / `作業所` / `ギャラリー` / `ベルベット` / `机の上` の 6 種。空間背景・光源配置・解析点光源・接地影／色反射・推奨照明を一括切替
- **モード**（下部ドック）: `鑑賞` / `比較`（2石を分割表示）/ `カスタム` / `研磨`（実験：原石→カット→研磨）
- **調整**: 照明プリセット（スポット／昼光／夕景）、環境シチュエーション 6 種、トーンマップ切替（美観／忠実）、個体シード、ファイア・影・光度・グレア・内包物の強さ、X/Y/Z 360° 回転
- **カスタム**: 設計画面で要素を選び「宝石を生成」を押す方式。選んだ要素だけの最小シェーダを組み立て、色味・色相・屈折率・分散は再コンパイルなしで即時反映
- **読込**: 進捗バー付き汎用ローディング、初期表示はダイヤモンド

## ディレクトリ構成

- `src/`: ES Modules
  - `index.js`（公開API）、`engine.js`（描画・プログラム管理）、`cuts.js`、`stones.js`、`custom.js`、`lighting.js`、`inclusions.js`、`individual.js`、`env-map.js`、`controls.js`、`shader-loader.js`、`loading.js`、`craft.js`、`utils.js`
- `shaders/`: GLSL
  - `gem-frag.glsl`（本体）、`custom-layers.glsl`、`fantasy-cores.glsl`（各 `-stub` は未使用時の空実装）、`env.frag.glsl`（6環境ベイク）、`post.frag.glsl`、`blur.frag.glsl`、`fullscreen.vert.glsl`、`post.vert.glsl`
- `assets/gem-renderer.js`: 旧単一ファイル版（互換用に保持）
- `AGENTS.md`: AI エージェント・開発者向け更新ルールと性能ガイド
- `TODO.md`: 実装履歴・未実装の改善策・ロードマップ

## ローカルで確認する

ES Modules と `fetch` でシェーダーを読み込むため、ローカルサーバーで開いてください。並列読み込み時の詰まりを防ぐため、Node.js の `HTTP/1.1` Keep-Alive サーバーを推奨します（`python3 -m http.server` はブラウザによって ES Modules の取得が止まることがあります）。

```sh
node -e "
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.cwd();
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.glsl':'text/plain; charset=utf-8', '.css':'text/css; charset=utf-8' };
const s = http.createServer((req, res) => {
  const p = (req.url || '/').split('?')[0];
  const fp = path.join(root, p === '/' ? 'index.html' : p);
  if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(fp).pipe(res);
});
s.keepAliveTimeout = 65000;
s.listen(8765, '127.0.0.1', () => console.log('READY http://127.0.0.1:8765/'));
"
```

その後 `http://127.0.0.1:8765/` を開きます。

### 操作

- 回転: ドラッグ／矢印・WASD（`Shift`+ドラッグ／`Q`・`E` でZ軸）、拡大: ホイール／`+` `-`
- `Space` 停止・再開、`R`（ダブルクリック）で視点リセット、`[` `]` で石種、`1`〜`8` でカット、`L` で照明、`N` で新個体、`M` で石メニュー

## ライブラリとして使う

```html
<canvas id="gem"></canvas>
<script type="module">
  import { GemRenderer } from './src/index.js';
  const viewer = await GemRenderer.createAsync(document.getElementById('gem'), {
    stone: 'diamond',
    cut: 'round',
    asyncInit: true
  });
  viewer.setStone('opal');
  viewer.setCut('cabochon');
  viewer.setBackground('atelier');
  viewer.setCustom({ base: 'diamond', shape: 'round', effects: ['opal'] });
</script>
```

利用できる石・カット・効果・環境は `GemRenderer.stones` / `cuts` / `customEffects` / `customPatterns` / `customCores` / `customTints` / `backgrounds` で取得できます。

## 公開時の注意（キャッシュ対策）

更新ごとに `index.html` の `.version` と `version` / `shaderVersion`、および `src/*.js` と `index.html` の全相対 import の `?v=YYYYMMDD-vXX` を同時に上げてください。詳細は [AGENTS.md](AGENTS.md) を参照してください。
