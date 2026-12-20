# 宝石ビューア試作

カット形状を数式で生成し、石内部の屈折・内部全反射・分散・波長ごとの吸収を計算して宝石を描画するブラウザビューアです。

- 透明系11種、不透明・半透明系12種の全23種
- ラウンド／エメラルド／プリンセス／カボションの4カット（真珠は球体）
- 照明プリセット、個体シード、内包物・光学効果の強さ調整、台座表示
- 描画処理は単一ファイルのライブラリ `assets/gem-renderer.js`（GemRenderer）に分離
- 「カスタム」枠では、ベース石・形状・光学効果・模様・色味・色相・屈折率・分散を組み合わせて石を作れる

## 使い方

`index.html` をブラウザで開いてください。ローカルサーバーで開く場合は次を実行します。

```sh
python3 -m http.server 8000
```

その後 `http://localhost:8000/` を開きます。

## ライブラリとして使う

```html
<canvas id="gem"></canvas>
<script src="assets/gem-renderer.js"></script>
<script>
  const viewer = GemRenderer.create(document.getElementById('gem'), {
    stone: 'diamond',
    cut: 'round'
  });
  viewer.setStone('opal');
  viewer.setCut('cabochon');
  viewer.setCustom({ base: 'diamond', shape: 'round', effects: ['play-of-color'] });
</script>
```

床の影と集光模様は、石を通った光線を床まで追跡したものではなく、向き・照明・石種に連動する手続き的な演出です。
