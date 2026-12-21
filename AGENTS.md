# AI エージェント向け作業ガイド（gem-viewer）

このリポジトリは **ビルド不要の WebGL ES Modules + GLSL 宝石ビューア**（GitHub Pages 公開）です。
作業する際は、以下のルールと制約を必ず守ってください。

---

## 1. 最重要：更新時のバージョン・キャッシュ対策ルール

GitHub Pages およびスマホブラウザの古いモジュール混在（起動停止）を防ぐため、**コードを変更したリリースごとに以下のすべてを同時に同じバージョン文字列へ更新してください**。

現在の形式: `YYYYMMDD-vXX`（例: `20261221-v17`）

1. [index.html](index.html)
   - `<div class="version">...</div>` の表示テキスト（例: `12月21日版17 ・ 短い更新内容`）
   - `GemRenderer.createAsync(...)` などの `version: 'YYYYMMDD-vXX'`
   - `shaderVersion: 'YYYYMMDD-vXX'`
   - すべての `<script type="module">` 内 `./src/*.js?v=YYYYMMDD-vXX`
2. [src/](src/) 内のすべての `.js` ファイル
   - すべての相対 `import ... from './*.js?v=YYYYMMDD-vXX'`

### 一括確認コマンド
```sh
grep -rn "20261221-v17" index.html src/
# 更新後に旧バージョン文字列が残っていないことを確認
```

---

## 2. Git・ファイル保護ルール

- **勝手に `git push` しない**（ユーザーから明示的な指示があった場合のみプッシュする）。
- `assets/gem-renderer.js`（旧単一ファイル版）は互換性維持のため **削除・改変しない**。
- `research_documents/` は未追跡の調査資料フォルダとして **コミットしない**（指示がない限り触らない）。
- 既存の改行コード（LF）を維持する。

---

## 3. シェーダー構成とパフォーマンスの鉄則

このプロジェクトで過去に最も深刻な障害が起きたのは **「光学シェーダー (`shaders/gem-frag.glsl`) のコンパイル肥大化」** です。

### やってはいけないこと
- `gem-frag.glsl` に **石種・環境シチュエーションごとの大きな `if / else if` 分岐を増やさない**（`traceChannel()` や `envRaw()` から呼ばれる関数は多バウンス×RGBでインライン展開され、コンパイル時間が数倍〜数十倍に悪化する）。
  - 実例（v11）: 透明11種の統合レシピ（`canUnifyTransparent()`）はダイヤ1石で2分以上かかったため無効化済み。現在は**石種ごとの個別コンパイル**を維持している。
  - 実例（v17）: `samplePointLights()` に6環境×4灯（24回）の分岐を書いた結果コンパイルが大幅に悪化した。**`uSpotDir[4]` / `uSpotCol[4]` の uniform 配列化で4回固定**にして解消済み。

### 推奨パターン
- **環境マップ・光源配置**: [shaders/env.frag.glsl](shaders/env.frag.glsl)（1回だけコンパイルされるオフスクリーンベイク）に書く。
- **点光源パラメータ**: [src/lighting.js](src/lighting.js) の `spots` 配列で定義し、`uSpotDir[4]` / `uSpotCol[4]` の uniform 経由で渡す（環境を増やしてもコンパイル時間増はゼロ）。
- **追加データや分岐が必要な場合**: `#define` ストリップ（例: `SW_TRACE_ONLY` / `SW_FACETED_ENTRY` / `SW_POLISHED_ONLY` / `SHADE_N`）を使い、未使用コードが対象石のシェーダーに残らないようにする。
- **毎フレームのGC回避**: `src/engine.js` の `uploadEnv()` 等で新しい配列を毎回生成せず、`Float32Array` 再利用バッファを使う。

---

## 4. アーキテクチャ早見表

| 層 | 主なファイル | 役割 |
|---|---|---|
| エントリ・UI | `index.html` | 鑑賞／比較／カスタム／原石研磨の4モードUI、進捗付きローダー |
| 公開API | `src/index.js` | `GemRenderer.createAsync`, `stones`, `cuts`, `backgrounds` 等 |
| 描画エンジン | `src/engine.js` | WebGL2/1初期化、プログラム管理、FBO・分離ブルーム・トーンマップ制御 |
| データ定義 | `src/stones.js`, `src/cuts.js`, `src/lighting.js`, `src/custom.js`, `src/inclusions.js` | 石種、カット平面生成、照明・環境シチュエーション6種、カスタム要素 |
| 研磨モード | `src/craft.js` | 原石→カット→研磨（実験モード） |
| 光学シェーダー | `shaders/gem-frag.glsl` | 凸多面体レイトレ、8波長分光吸収、疑似7波長分散、特殊効果石 `SHADE_1..12` |
| 環境ベイク | `shaders/env.frag.glsl` | 6シチュエーション別の面光源・窓・黒カード（`RGBA16F` 優先） |
| ポストプロセス | `shaders/post.frag.glsl`, `shaders/blur.frag.glsl` | FXAA、極小ブルーム、`1px` 連続 `starGlareCrisp`、`Khronos PBR Neutral` |
| 拡張・コア | `shaders/fantasy-cores.glsl`, `shaders/custom-layers.glsl` | ファンタジー内部コア9種、カスタム光学層（各 `-stub` は未使用時用） |

### 描画モードの重要仕様
- **美観モード** (`state.tonemap !== 'neutral'`, 旧称 AgX):
  - `post.frag.glsl`: 露光先行 (`uExposure = 1.90`) → 極小ブルーム (`0.22`) ＋ フル解像度 `uTex` 連続 `1px` `starGlareCrisp` → `Khronos PBR Neutral (Kd = 0.08)`
  - `gem-frag.glsl`: 透明・ファンタジー石 (`mat < 0.5`) は黒アンカー補正 (`b=0.10, p=2.00`)、不透明・半透明石 (`mat >= 0.5`) は白濁・潰れ防止のため `col *= 0.44`、背景は `col *= 0.28`
- **忠実モード** (`state.tonemap === 'neutral'`):
  - 物理寄り。スターグレアなし、`uExposure = 0.62`, `Khronos PBR Neutral (Kd = 0.15)`

---

## 5. ローカル確認・検証手順

### 構文チェック
```sh
for f in src/*.js; do node --check "$f" || exit 1; done
```

### ローカルプレビューサーバー（重要）
`python3 -m http.server` は並列 ES Modules 取得時にブラウザで読み込みが止まる（HTTP/1.0, 小 backlog）ことがあるため、**Node.js の `HTTP/1.1` Keep-Alive サーバー（`Cache-Control: no-store`）** を使ってください。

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

### シェーダー変更時の最低確認
1. WebGL2 + Headless Chrome（SwiftShader）で対象石・背景のシェーダーコンパイルとリンクにエラーがないこと。
2. コンパイル時間・描画時間が極端に悪化していないこと。
3. 透明石（例: `diamond`, `ruby`）と不透明・半透明石（例: `opal`, `pearl`, `moonstone`）の両方で白靄・黒潰れが出ていないこと。
4. 完了したら不要な一時ファイル（`_tmp_*.html` 等）を残さず削除すること。
