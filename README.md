# 宝石ビューア試作

カット形状を数式で生成し、石内部の屈折・内部全反射・分散・波長ごとの吸収を計算して宝石を描画するブラウザビューアです。

- 透明系11種、不透明・半透明系12種の全23種
- ラウンド／エメラルド／プリンセス／カボションの4カット（真珠は球体）
- 照明プリセット、トーンマップ切替（AgX / 忠実）、個体シード、内包物・光学効果の強さ調整、X/Y/Z 360° 回転
- 下部ドックによるモード切替（`鑑賞` / `カスタム`）と開閉式の詳細設定シートで表示領域を確保
- 描画処理は ES Modules（`src/`）と GLSL シェーダー（`shaders/`）に分割（ビルド不要で GitHub Pages 上で直接動作）
- 旧単一ファイル版ライブラリ `assets/gem-renderer.js` も互換用に保持
- 「カスタム」は設計画面で要素を選んで「宝石を生成」を押す方式（選択された要素だけの最小シェーダを生成し、色味・色相・屈折率・分散は再コンパイル不要で即時反映）

## ディレクトリ構成

- `src/`: 描画エンジン・石種定義・カット生成・照明・操作・ローディング制御の ES Modules
  - `index.js`（公開API）、`engine.js`、`cuts.js`、`stones.js`、`custom.js`、`lighting.js`、`inclusions.js`、`individual.js`、`env-map.js`、`controls.js`、`shader-loader.js`、`loading.js`、`utils.js`
- `shaders/`: 分離された GLSL シェーダー（`gem-frag.glsl`, `custom-layers.glsl`, `env.frag.glsl`, `post.frag.glsl` など）

## 使い方

ES Modules と `fetch` でシェーダーを読み込むため、ローカルサーバーで開いてください。

```sh
python3 -m http.server 8000
```

その後 `http://localhost:8000/` を開きます。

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
  viewer.setCustom({ base: 'diamond', shape: 'round', effects: ['play-of-color'] });
</script>
```

- X/Y/Z 軸 360° 回転は角度スライダーのほか、ドラッグ（`Shift`+ドラッグでZ軸）・矢印 / WASD / Q・E キーでも操作できます。
