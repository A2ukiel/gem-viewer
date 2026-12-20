# 宝石ビューア試作

カット形状を数式で生成し、石内部の屈折・内部全反射・分散・波長ごとの吸収を計算して宝石を描画するブラウザビューアです（WebGL / ビルド不要 / GitHub Pages 上で直接動作）。

現在のバージョン: 12月20日版11（`index.html` 右上のバッジと同じ）

## 主な機能

- **石**: 透明11種、不透明・半透明12種、ファンタジー内部コア9種（脈動コア／封炎石／流銀石／星空封入石／封雷石／霜華石／潮汐石／銀河渦石／竜眼石）、カスタム
- **カット**: ラウンド／エメラルド／プリンセス／オーバル／アッシャー／クッション／ペアシェイプ／カボション／球体（真珠は球体）
- **描画**: 凸多面体レイトレーシング、8波長分光吸収、RGB 3経路分散（高分散石は擬似7波長）、適応バウンス、`RGBA16F` 環境マップ＋解析点光源、マイクロベベル、分離ブルーム、AgX／Khronos PBR Neutral
- **モード**（下部ドック）: `鑑賞` / `比較`（2石を分割表示）/ `カスタム`
- **調整**: 照明プリセット、背景5種、トーンマップ切替（AgX＝美観／忠実）、個体シード、ファイア・内包物の強さ、X/Y/Z 360° 回転
- **カスタム**: 設計画面で要素（ベース石・形状・光学効果・内部コア・模様・色味）を選び「宝石を生成」を押す方式。選んだ要素だけの最小シェーダを組み立て、色味・色相・屈折率・分散は再コンパイルなしで即時反映
- **読込**: 進捗バー付きローディング、初期表示はダイヤモンド

## ディレクトリ構成

- `src/`: ES Modules
  - `index.js`（公開API）、`engine.js`（描画・プログラム管理）、`cuts.js`、`stones.js`、`custom.js`、`lighting.js`、`inclusions.js`、`individual.js`、`env-map.js`、`controls.js`、`shader-loader.js`、`loading.js`、`utils.js`
- `shaders/`: GLSL
  - `gem-frag.glsl`（本体）、`custom-layers.glsl`、`fantasy-cores.glsl`（各 `-stub` は未使用時の空実装）、`env.frag.glsl`、`post.frag.glsl`、`blur.frag.glsl`、`fullscreen.vert.glsl`、`post.vert.glsl`
- `assets/gem-renderer.js`: 旧単一ファイル版（互換用に保持）
- `TODO.md`: 未実装の改善策とロードマップ

## 使い方

ES Modules と `fetch` でシェーダーを読み込むため、ローカルサーバーで開いてください。

```sh
python3 -m http.server 8000
```

その後 `http://localhost:8000/` を開きます。

### 操作

- 回転: ドラッグ／矢印・WASD（`Shift`+ドラッグ／`Q`・`E` でZ軸）、拡大: ホイール／`+` `-`
- `Space` 停止・再開、`R`（ダブルクリック）で視点リセット、`[` `]` で石種、`1`〜`4` でカット、`L` で照明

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
  viewer.setCustom({ base: 'diamond', shape: 'round', effects: ['opal'] });
</script>
```

利用できる石・カット・効果は `GemRenderer.stones` / `cuts` / `customEffects` / `customPatterns` / `customCores` / `customTints` / `backgrounds` で取得できます。

## 公開時の注意（キャッシュ対策）

更新ごとに `index.html` の `.version` と `shaderVersion`、`src/*.js` と `index.html` の全相対 import の `?v=` を同時に上げてください。一部だけ古いと、スマホなどで古いモジュールが混ざり起動が止まる原因になります。
