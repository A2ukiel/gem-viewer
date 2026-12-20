/*
 * 石種パラメータ表・材質タイプ定義
 */
import { INCLUSION_RECIPES } from './inclusions.js?v=20261220-v12';

/* ================= 4. 石種パラメータ表 ================= */
/* 石種パラメータ表。absAlong / absAcross は425〜695nmの8波長における吸収係数で、
   光軸方向と直交方向で変えることで多色性を表す。経路が長いほど
   exp(-係数×距離) でその波長が弱まり、色が深くなる。
   アレキサンドライトも照明ごとの差し替えはせず、単一の吸収曲線と光源の
   分光分布の掛け合わせだけで変色する。
   scatter は内包物の散乱光の [強さ, 色味R, G, B]。内包物レシピは inclusion
   キーで INCLUSION_RECIPES を引く。materialType は材質タイプで、
   透明ファセットと、不透明・半透明のカボション系（遊色、シャトヤンシー、
   シラー、ラブラドル閃光、アステリズム、模様のある不透明石、半透明、
   ガラス質、真珠層）が実装済み。不透明・半透明系は形状が固定され
   （真珠だけ球体、他はカボション）、吸収曲線は代表色と集光の色決めに
   だけ使う。shaderCode が
   シェーダー側の地色・模様・光学効果の分岐を選ぶ。
   causticScale は床の集光模様の強さで、不透明な石ではほぼ消える。 */
var STONES = [
  { key: 'diamond', materialType: 'faceted-transparent', inclusion: 'diamond', title: 'ダイヤモンド', short: 'ダイヤモンド', menuLabel: 'ダイヤ\u200bモンド',
    accent: '#cfe0f2', accentBg: 'rgba(150,180,215,.26)', dot: '#e8f1fb',
    ior: 2.417, dispersion: 0.044,
    absAlong: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
    absAcross: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
    fluor: [0, 0, 0], gain: 1.00, edge: 0.30, desat: 0.03,
    halo: [0.10, 0.12, 0.17],
    scatter: [0.32, 1.00, 1.00, 1.00],
    specMain: '屈折率 2.417 ／ 分散 0.044 ／ 炭素結晶',
    specNote: '高い屈折率と強いファイア・ごく控えめな雲とピンポイント' },
  { key: 'ruby', materialType: 'faceted-transparent', inclusion: 'ruby', title: 'ルビー', short: 'ルビー',
    accent: '#e58a96', accentBg: 'rgba(176,32,54,.30)', dot: '#d7263d',
    ior: 1.766, dispersion: 0.018,
    absAlong: [1.50, 1.15, 1.45, 1.95, 1.60, 0.42, 0.10, 0.05],
    absAcross: [1.90, 1.55, 1.05, 1.45, 1.30, 0.34, 0.08, 0.05],
    fluor: [0.05, 0, 0], gain: 1.55, edge: 0.22, desat: 0.02,
    halo: [0.17, 0.045, 0.065],
    scatter: [0.55, 1.00, 0.62, 0.66],
    specMain: '屈折率 1.762–1.770 ／ 分散 0.018 ／ コランダム',
    specNote: 'クロムの吸収・ルチル針のシルクと色の濃淡・弱い赤色蛍光' },
  { key: 'sapphire', materialType: 'faceted-transparent', inclusion: 'sapphire', title: 'サファイア', short: 'サファイア',
    accent: '#8fb2ff', accentBg: 'rgba(35,80,190,.32)', dot: '#2456c8',
    ior: 1.766, dispersion: 0.018,
    absAlong: [0.30, 0.10, 0.75, 1.15, 1.45, 1.65, 1.70, 1.60],
    absAcross: [0.42, 0.20, 0.50, 0.85, 1.15, 1.35, 1.50, 1.40],
    fluor: [0, 0, 0], gain: 1.25, edge: 0.22, desat: 0.01,
    halo: [0.035, 0.07, 0.18],
    scatter: [0.40, 0.85, 0.90, 1.00],
    specMain: '屈折率 1.762–1.770 ／ 分散 0.018 ／ コランダム',
    specNote: '鉄とチタンの吸収・成長方向の色帯と細いシルク' },
  { key: 'emerald', materialType: 'faceted-transparent', inclusion: 'emerald', title: 'エメラルド', short: 'エメラルド',
    accent: '#6fe0ae', accentBg: 'rgba(0,140,85,.30)', dot: '#00a86b',
    ior: 1.577, dispersion: 0.014,
    absAlong: [0.90, 0.70, 0.26, 0.36, 0.90, 1.05, 1.00, 0.85],
    absAcross: [1.20, 1.00, 0.34, 0.32, 0.66, 0.85, 0.80, 0.65],
    fluor: [0, 0, 0], gain: 1.30, edge: 0.19, desat: 0.01,
    halo: [0.025, 0.14, 0.075],
    scatter: [0.52, 0.78, 1.00, 0.86],
    specMain: '屈折率 約1.577 ／ 分散 0.014 ／ ベリル',
    specNote: 'クロム／バナジウムの吸収・ジャルダン（雲状内包物と割れ）' },
  { key: 'amethyst', materialType: 'faceted-transparent', inclusion: 'amethyst', title: 'アメジスト', short: 'アメジスト',
    accent: '#c4a1f2', accentBg: 'rgba(125,70,190,.32)', dot: '#8b5cc7',
    ior: 1.544, dispersion: 0.013,
    absAlong: [0.44, 0.38, 0.92, 1.30, 1.12, 0.62, 0.43, 0.38],
    absAcross: [0.52, 0.47, 0.78, 1.10, 0.98, 0.54, 0.37, 0.34],
    fluor: [0, 0, 0], gain: 1.35, edge: 0.18, desat: 0.01,
    halo: [0.09, 0.045, 0.16],
    scatter: [0.40, 0.92, 0.85, 1.00],
    specMain: '屈折率 約1.544 ／ 分散 0.013 ／ 石英',
    specNote: '鉄に由来する紫・紫と無色のゾーニング' },
  { key: 'aquamarine', materialType: 'faceted-transparent', inclusion: 'aquamarine', title: 'アクアマリン', short: 'アクアマリン', menuLabel: 'アクア\u200bマリン',
    accent: '#8fe3f2', accentBg: 'rgba(35,150,180,.28)', dot: '#57c7dd',
    ior: 1.577, dispersion: 0.014,
    absAlong: [0.10, 0.05, 0.10, 0.22, 0.45, 0.65, 0.70, 0.62],
    absAcross: [0.15, 0.12, 0.15, 0.18, 0.27, 0.38, 0.42, 0.40],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.18, desat: 0.01,
    halo: [0.03, 0.11, 0.14],
    scatter: [0.45, 0.85, 0.97, 1.00],
    specMain: '屈折率 約1.577 ／ 分散 0.014 ／ ベリル',
    specNote: '鉄による淡い青・控えめなチューブ状内包物' },
  { key: 'blue-topaz', materialType: 'faceted-transparent', inclusion: 'blue-topaz', title: 'ブルートパーズ', short: 'ブルートパーズ', menuLabel: 'ブルート\u200bパーズ',
    accent: '#7cc7ff', accentBg: 'rgba(20,120,210,.30)', dot: '#1e9be0',
    ior: 1.620, dispersion: 0.014,
    absAlong: [0.16, 0.05, 0.13, 0.30, 0.50, 0.72, 0.76, 0.70],
    absAcross: [0.21, 0.10, 0.18, 0.26, 0.41, 0.59, 0.64, 0.60],
    fluor: [0, 0, 0], gain: 1.10, edge: 0.19, desat: 0.01,
    halo: [0.025, 0.09, 0.18],
    scatter: [0.40, 0.85, 0.93, 1.00],
    specMain: '屈折率 約1.620 ／ 分散 0.014 ／ トパーズ',
    specNote: '澄んだ青・薄いベール状内包物と淡い濃淡' },
  { key: 'garnet', materialType: 'faceted-transparent', inclusion: 'garnet', title: 'ガーネット', short: 'ガーネット',
    accent: '#e08a90', accentBg: 'rgba(150,25,35,.34)', dot: '#8f1d2c',
    ior: 1.790, dispersion: 0.027,
    absAlong: [1.80, 1.60, 1.60, 1.70, 1.20, 0.55, 0.22, 0.18],
    absAcross: [1.80, 1.60, 1.60, 1.70, 1.20, 0.55, 0.22, 0.18],
    fluor: [0, 0, 0], gain: 1.65, edge: 0.23, desat: 0.00,
    halo: [0.16, 0.03, 0.035],
    scatter: [0.38, 1.00, 0.72, 0.48],
    specMain: '屈折率 約1.790 ／ 分散 0.027 ／ アルマンディン',
    specNote: '鉄による深紅・小さな結晶内包物' },
  { key: 'peridot', materialType: 'faceted-transparent', inclusion: 'peridot', title: 'ペリドット', short: 'ペリドット',
    accent: '#c4e37a', accentBg: 'rgba(125,170,35,.30)', dot: '#9acd32',
    ior: 1.654, dispersion: 0.020,
    absAlong: [1.60, 1.20, 0.48, 0.28, 0.28, 0.56, 0.82, 0.86],
    absAcross: [1.42, 1.02, 0.37, 0.21, 0.37, 0.69, 0.95, 0.99],
    fluor: [0, 0, 0], gain: 1.25, edge: 0.20, desat: 0.01,
    halo: [0.09, 0.13, 0.025],
    scatter: [0.55, 0.92, 1.00, 0.80],
    specMain: '屈折率 約1.654 ／ 分散 0.020 ／ オリビン',
    specNote: '鉄による黄緑・リリーパッド状の割れ' },
  { key: 'alexandrite', materialType: 'faceted-transparent', inclusion: 'alexandrite', title: 'アレキサンドライト', short: 'アレキ', menuLabel: 'アレキサン\u200bドライト',
    accent: '#7fd8ba', accentBg: 'rgba(20,150,110,.28)',
    dotGradient: 'linear-gradient(135deg, #1fae7a 0 50%, #c22a52 50% 100%)',
    ior: 1.746, dispersion: 0.015,
    // 青緑（465-505nm）と赤（660-695nm）に透過の窓を持ち、黄色付近（585nm）を
    // 強く吸収する単一の曲線。昼光では青緑の窓、暖色光では赤の窓が勝つ
    absAlong: [1.20, 0.62, 0.18, 1.02, 2.60, 0.62, 0.12, 0.05],
    absAcross: [1.50, 0.82, 0.30, 1.28, 2.60, 0.42, 0.05, 0.02],
    fluor: [0.018, 0, 0.006], gain: 1.35, edge: 0.21, desat: 0.00,
    halo: [0.045, 0.11, 0.075],
    scatter: [0.42, 0.96, 0.92, 0.96],
    specMain: '屈折率 約1.746 ／ 分散 0.015 ／ クリソベリル',
    specNote: '昼光で緑、暖色光で赤〜紫赤・細い針状内包物' },
  { key: 'sphene', materialType: 'faceted-transparent', inclusion: 'sphene', title: 'スフェーン', short: 'スフェーン',
    accent: '#d3dd7e', accentBg: 'rgba(140,160,40,.30)',
    dotGradient: 'linear-gradient(135deg, #d9c84a 0%, #7fa832 55%, #8a6a2a 100%)',
    ior: 1.95, dispersion: 0.051,
    // 青紫（425-465nm）を強く吸収し、黄緑（505-585nm）を通す曲線。
    // 光軸方向は赤（625-695nm）も抑えて緑に寄り、直交方向は黄色
    // （585nm）を通して黄〜茶色に寄るので、経路の向きと長さで
    // 緑・黄緑・黄色・茶色が入れ替わる多色性になる。
    // 分散0.051はダイヤモンド（0.044）より強く、虹色のファイアが派手に出る
    absAlong: [1.50, 1.20, 0.38, 0.16, 0.32, 0.80, 0.95, 1.00],
    absAcross: [1.85, 1.55, 0.58, 0.34, 0.22, 0.38, 0.46, 0.55],
    fluor: [0, 0, 0], gain: 1.20, edge: 0.26, desat: 0.00,
    halo: [0.11, 0.13, 0.03],
    scatter: [0.42, 0.98, 1.00, 0.78],
    specMain: '屈折率 約1.95 ／ 分散 0.051 ／ チタナイト',
    specNote: 'ダイヤモンドを超える分散・双晶の薄層と色ムラ' },
  { key: 'opal', materialType: 'play-of-color', title: 'オパール', short: 'オパール',
    accent: '#bfe3d8', accentBg: 'rgba(90,170,160,.30)',
    dotGradient: 'linear-gradient(135deg, #f4f1e6 0%, #a8d8c8 30%, #7fb2e0 55%, #e88a6a 80%, #f2d492 100%)',
    ior: 1.45, dispersion: 0.010,
    absAlong: [0.22, 0.16, 0.12, 0.10, 0.10, 0.12, 0.14, 0.16],
    absAcross: [0.22, 0.16, 0.12, 0.10, 0.10, 0.12, 0.14, 0.16],
    fluor: [0, 0, 0], gain: 1.00, edge: 0.00, desat: 0.00,
    halo: [0.085, 0.10, 0.12],
    scatter: [0.60, 0.95, 1.00, 1.00], causticScale: 0.06,
    formNote: '遊色',
    specMain: '屈折率 約1.45 ／ 遊色 ／ 含水シリカ',
    specNote: '乳白色の地に、角度と光で移る赤・緑・青・橙の遊色' },
  { key: 'cats-eye', materialType: 'chatoyant', title: 'クリソベリル・キャッツアイ',
    short: 'キャッツアイ', menuLabel: 'キャッツ\u200bアイ',
    accent: '#e3c878', accentBg: 'rgba(180,140,40,.32)',
    dotGradient: 'linear-gradient(90deg, #7a5c1a 0%, #c9a83e 42%, #fff3c4 50%, #c9a83e 58%, #7a5c1a 100%)',
    ior: 1.75, dispersion: 0.015,
    absAlong: [1.10, 0.80, 0.45, 0.28, 0.30, 0.48, 0.62, 0.70],
    absAcross: [1.10, 0.80, 0.45, 0.28, 0.30, 0.48, 0.62, 0.70],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
    halo: [0.14, 0.11, 0.03],
    scatter: [0.55, 1.00, 0.92, 0.70], causticScale: 0.08,
    formNote: 'シャトヤンシー',
    specMain: '屈折率 約1.75 ／ シャトヤンシー ／ クリソベリル',
    specNote: '蜂蜜色の地に一本の光の帯・揺れと光で帯が移動' },
  { key: 'moonstone', materialType: 'adularescent', shaderCode: 3, group: 'opaque',
    title: 'ムーンストーン', short: 'ムーンストーン', menuLabel: 'ムーン\u200bストーン',
    accent: '#bcd4f2', accentBg: 'rgba(110,150,210,.30)',
    dotGradient: 'radial-gradient(circle at 38% 34%, #ffffff 0%, #bcd8ff 42%, #7e93b8 100%)',
    ior: 1.52, dispersion: 0.012,
    absAlong: [0.30, 0.20, 0.14, 0.12, 0.14, 0.18, 0.22, 0.26],
    absAcross: [0.30, 0.20, 0.14, 0.12, 0.14, 0.18, 0.22, 0.26],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
    halo: [0.07, 0.09, 0.15],
    scatter: [0.60, 0.90, 0.95, 1.00], causticScale: 0.10,
    formNote: 'シラー', fireLabel: 'シラー', inclLabel: '曇り',
    specMain: '屈折率 約1.52 ／ シラー ／ 長石',
    specNote: '乳白色の地の内部から青白い光が浮かび、傾きで移る' },
  { key: 'labradorite', materialType: 'labradorescent', shaderCode: 4, group: 'opaque',
    title: 'ラブラドライト', short: 'ラブラドライト', menuLabel: 'ラブラ\u200bドライト',
    accent: '#7fd8c8', accentBg: 'rgba(30,140,150,.32)',
    dotGradient: 'linear-gradient(135deg, #2a3444 0%, #1450c8 38%, #0aa88a 68%, #d8a028 100%)',
    ior: 1.56, dispersion: 0.012,
    absAlong: [0.55, 0.42, 0.34, 0.36, 0.44, 0.52, 0.58, 0.62],
    absAcross: [0.55, 0.42, 0.34, 0.36, 0.44, 0.52, 0.58, 0.62],
    fluor: [0, 0, 0], gain: 1.10, edge: 0.00, desat: 0.00,
    halo: [0.03, 0.09, 0.12],
    scatter: [0.45, 0.85, 0.95, 1.00], causticScale: 0.05,
    formNote: 'ラブラドル閃光', fireLabel: '閃光', inclLabel: 'ドメイン',
    specMain: '屈折率 約1.56 ／ ラブラドレッセンス ／ 長石',
    specNote: '暗い地に青・緑・金の閃光が面で現れては消える' },
  { key: 'star-sapphire', materialType: 'asterism', shaderCode: 5, group: 'opaque',
    title: 'スターサファイア', short: 'スターサファイア', menuLabel: 'スター\u200bサファイア',
    accent: '#93aef2', accentBg: 'rgba(40,70,190,.34)',
    dotGradient: 'radial-gradient(circle at 50% 42%, #e8eeff 0%, #3a5fd0 34%, #10205e 100%)',
    ior: 1.766, dispersion: 0.018,
    absAlong: [0.34, 0.14, 0.78, 1.18, 1.48, 1.68, 1.72, 1.62],
    absAcross: [0.46, 0.24, 0.54, 0.88, 1.18, 1.38, 1.52, 1.42],
    fluor: [0, 0, 0], gain: 1.12, edge: 0.00, desat: 0.00,
    halo: [0.035, 0.07, 0.18],
    scatter: [0.50, 0.85, 0.90, 1.00], causticScale: 0.06,
    formNote: 'アステリズム', fireLabel: '星', inclLabel: 'シルク',
    specMain: '屈折率 約1.766 ／ アステリズム ／ コランダム',
    specNote: '深い青の地に6条の光の帯が交差し、光と揺れで星が移る' },
  { key: 'tiger-eye', materialType: 'chatoyant', shaderCode: 6, group: 'opaque',
    title: 'タイガーアイ', short: 'タイガーアイ', menuLabel: 'タイガー\u200bアイ',
    accent: '#e0b96a', accentBg: 'rgba(170,115,30,.34)',
    dotGradient: 'repeating-linear-gradient(90deg, #4a2c08 0 18%, #c89030 18% 38%, #7a4c10 38% 55%, #e8b84a 55% 72%, #4a2c08 72% 100%)',
    ior: 1.54, dispersion: 0.013,
    absAlong: [1.30, 1.00, 0.62, 0.42, 0.40, 0.55, 0.72, 0.82],
    absAcross: [1.30, 1.00, 0.62, 0.42, 0.40, 0.55, 0.72, 0.82],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
    halo: [0.15, 0.10, 0.03],
    scatter: [0.50, 1.00, 0.88, 0.62], causticScale: 0.05,
    formNote: 'シャトヤンシー', fireLabel: '帯の強さ', inclLabel: '縞',
    specMain: '屈折率 約1.54 ／ シャトヤンシー ／ 石英',
    specNote: '金褐色の縞の上を一本の光の帯が横へ移る' },
  { key: 'turquoise', materialType: 'opaque-pattern', shaderCode: 7, group: 'opaque',
    title: 'ターコイズ', short: 'ターコイズ',
    accent: '#6fe0d4', accentBg: 'rgba(20,150,150,.32)',
    dotGradient: 'linear-gradient(135deg, #35c8bc 0%, #1a9a94 55%, #6a4c28 82%, #2ab8a8 100%)',
    ior: 1.62, dispersion: 0.012,
    absAlong: [0.85, 0.42, 0.20, 0.24, 0.55, 0.90, 1.05, 1.10],
    absAcross: [0.85, 0.42, 0.20, 0.24, 0.55, 0.90, 1.05, 1.10],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
    halo: [0.03, 0.13, 0.12],
    scatter: [0.50, 0.85, 1.00, 0.95], causticScale: 0.04,
    formNote: 'マトリックス', fireLabel: '光沢', inclLabel: 'マトリックス',
    specMain: '屈折率 約1.62 ／ 不透明 ／ 含水リン酸塩',
    specNote: '青緑の地に茶色のマトリックス（母岩の脈）が走る' },
  { key: 'lapis-lazuli', materialType: 'opaque-pattern', shaderCode: 8, group: 'opaque',
    title: 'ラピスラズリ', short: 'ラピスラズリ', menuLabel: 'ラピス\u200bラズリ',
    accent: '#8aa8f2', accentBg: 'rgba(30,55,180,.36)',
    dotGradient: 'radial-gradient(circle at 68% 30%, #e8c85a 0 6%, transparent 7%), linear-gradient(135deg, #1a3aa8 0%, #0e1e6e 100%)',
    ior: 1.50, dispersion: 0.012,
    absAlong: [0.55, 0.22, 0.45, 0.95, 1.45, 1.70, 1.75, 1.65],
    absAcross: [0.55, 0.22, 0.45, 0.95, 1.45, 1.70, 1.75, 1.65],
    fluor: [0, 0, 0], gain: 1.12, edge: 0.00, desat: 0.00,
    halo: [0.03, 0.05, 0.17],
    scatter: [0.45, 0.85, 0.90, 1.00], causticScale: 0.04,
    formNote: 'パイライト粒', fireLabel: '粒の輝き', inclLabel: '斑と粒',
    specMain: '屈折率 約1.50 ／ 不透明 ／ ラズライト主体の岩石',
    specNote: '深い青に金色のパイライト粒と白い方解石の斑' },
  { key: 'malachite', materialType: 'opaque-pattern', shaderCode: 9, group: 'opaque',
    title: 'マラカイト', short: 'マラカイト',
    accent: '#6fe0a0', accentBg: 'rgba(15,140,75,.34)',
    dotGradient: 'repeating-radial-gradient(circle at 42% 40%, #0a5a30 0 14%, #1fae62 14% 28%, #063d20 28% 42%, #35c878 42% 56%)',
    ior: 1.66, dispersion: 0.014,
    absAlong: [1.10, 0.72, 0.30, 0.34, 0.80, 1.15, 1.25, 1.20],
    absAcross: [1.10, 0.72, 0.30, 0.34, 0.80, 1.15, 1.25, 1.20],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
    halo: [0.02, 0.14, 0.07],
    scatter: [0.48, 0.82, 1.00, 0.86], causticScale: 0.04,
    formNote: '縞模様', fireLabel: '光沢', inclLabel: '縞',
    specMain: '屈折率 約1.66 ／ 不透明 ／ 銅の炭酸塩',
    specNote: '緑の濃淡が同心円状・波状の縞を描く' },
  { key: 'jade', materialType: 'translucent', shaderCode: 10, group: 'opaque',
    title: '翡翠', short: '翡翠',
    accent: '#7fe0b0', accentBg: 'rgba(25,150,95,.32)',
    dotGradient: 'linear-gradient(135deg, #a8d8b8 0%, #2a9a62 52%, #0e5a38 100%)',
    ior: 1.66, dispersion: 0.013,
    absAlong: [0.80, 0.52, 0.24, 0.30, 0.68, 0.95, 1.02, 0.95],
    absAcross: [0.80, 0.52, 0.24, 0.30, 0.68, 0.95, 1.02, 0.95],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.00, desat: 0.00,
    halo: [0.03, 0.13, 0.07],
    scatter: [0.58, 0.85, 1.00, 0.88], causticScale: 0.10,
    formNote: '半透明', fireLabel: '透け感', inclLabel: '濃淡',
    specMain: '屈折率 約1.66 ／ 半透明 ／ ジェダイト',
    specNote: '緑の濃淡と白い雲状の斑・厚い所ほど光が透ける' },
  { key: 'obsidian', materialType: 'vitreous', shaderCode: 11, group: 'opaque',
    title: '黒曜石', short: '黒曜石',
    accent: '#b8c0cc', accentBg: 'rgba(90,100,115,.36)',
    dotGradient: 'linear-gradient(135deg, #565e6a 0%, #101216 42%, #000000 100%)',
    ior: 1.49, dispersion: 0.012,
    absAlong: [1.80, 1.75, 1.70, 1.70, 1.72, 1.75, 1.78, 1.80],
    absAcross: [1.80, 1.75, 1.70, 1.70, 1.72, 1.75, 1.78, 1.80],
    fluor: [0, 0, 0], gain: 1.00, edge: 0.00, desat: 0.00,
    halo: [0.05, 0.055, 0.07],
    scatter: [0.30, 0.95, 0.97, 1.00], causticScale: 0.03,
    formNote: 'ガラス光沢', fireLabel: '反射', inclLabel: '流紋',
    specMain: '屈折率 約1.49 ／ ガラス質 ／ 火山ガラス',
    specNote: '黒いガラス光沢と弱い流紋状の縞・環境の照り返し' },
  { key: 'pearl', materialType: 'nacreous', shaderCode: 12, group: 'opaque',
    title: '真珠', short: '真珠',
    accent: '#f0d8e2', accentBg: 'rgba(190,140,165,.30)',
    dotGradient: 'radial-gradient(circle at 36% 32%, #ffffff 0%, #f2e2da 38%, #d8c8e2 72%, #a8c8d8 100%)',
    ior: 1.53, dispersion: 0.012,
    absAlong: [0.20, 0.15, 0.11, 0.10, 0.11, 0.14, 0.17, 0.20],
    absAcross: [0.20, 0.15, 0.11, 0.10, 0.11, 0.14, 0.17, 0.20],
    fluor: [0, 0, 0], gain: 1.02, edge: 0.00, desat: 0.00,
    halo: [0.11, 0.09, 0.11],
    scatter: [0.62, 1.00, 0.96, 0.94], causticScale: 0.02,
    formNote: '真珠光沢', fireLabel: '干渉', inclLabel: '色ムラ',
    specMain: '屈折率 約1.53 ／ 真珠層の干渉 ／ アラゴナイト',
    specNote: '柔らかい虹色のオリエントと面で光る真珠光沢' },
  // ファンタジー内部コア6種（通常石にはスタブが入り影響ゼロ）
  { key: 'core-pulse', materialType: 'faceted-transparent', inclusion: 'custom-none', group: 'fantasy',
    fantasyCore: 'pulse', coreColor: [0.32, 0.88, 1.00], coreStrength: 1.0,
    title: '脈動コア', short: '脈動コア',
    accent: '#7fe3ff', accentBg: 'rgba(30,170,220,.30)',
    dotGradient: 'radial-gradient(circle at 50% 45%, #e8ffff 0%, #34d8ff 36%, #2b3f96 76%, #0c1230 100%)',
    ior: 1.92, dispersion: 0.032,
    absAlong: [0.42, 0.32, 0.28, 0.68, 1.12, 1.38, 1.25, 0.96],
    absAcross: [0.46, 0.36, 0.32, 0.72, 1.16, 1.42, 1.28, 1.00],
    fluor: [0, 0, 0], gain: 1.18, edge: 0.24, desat: 0.0,
    halo: [0.05, 0.14, 0.20], scatter: [0.20, 0.80, 0.96, 1.00],
    fireLabel: 'コア強さ', inclLabel: '曇り',
    specMain: 'ファンタジー ／ 内部脈動発光 ／ 屈折率 1.92',
    specNote: '結晶の奥で鼓動するエネルギー核と波動リング' },
  { key: 'core-flame', materialType: 'faceted-transparent', inclusion: 'custom-none', group: 'fantasy',
    fantasyCore: 'flame', coreColor: [1.00, 0.60, 0.18], coreStrength: 1.0,
    title: '封炎石', short: '封炎石',
    accent: '#ff9c54', accentBg: 'rgba(215,85,20,.32)',
    dotGradient: 'radial-gradient(circle at 50% 62%, #fff6b8 0%, #ff8a1f 42%, #9a1808 78%, #220604 100%)',
    ior: 1.88, dispersion: 0.030,
    absAlong: [1.55, 1.38, 0.96, 0.62, 0.36, 0.18, 0.12, 0.12],
    absAcross: [1.55, 1.38, 0.96, 0.62, 0.36, 0.18, 0.12, 0.12],
    fluor: [0.05, 0.01, 0], gain: 1.15, edge: 0.24, desat: 0.0,
    halo: [0.22, 0.08, 0.02], scatter: [0.18, 1.00, 0.72, 0.42],
    fireLabel: '炎の強さ', inclLabel: '煙・曇り',
    specMain: 'ファンタジー ／ 炎の封入 ／ 屈折率 1.88',
    specNote: 'ファセットの全反射で揺らぐ炎が幾重にも分裂して光る' },
  { key: 'core-metal', materialType: 'faceted-transparent', inclusion: 'custom-none', group: 'fantasy',
    fantasyCore: 'metal', coreColor: [0.88, 0.93, 1.00], coreStrength: 1.0,
    title: '流銀石', short: '流銀石',
    accent: '#d0dcf0', accentBg: 'rgba(130,155,195,.32)',
    dotGradient: 'radial-gradient(circle at 38% 36%, #ffffff 0%, #b8c6de 40%, #5a6a84 74%, #1a2230 100%)',
    ior: 2.08, dispersion: 0.036,
    absAlong: [0.06, 0.05, 0.04, 0.04, 0.04, 0.05, 0.06, 0.07],
    absAcross: [0.06, 0.05, 0.04, 0.04, 0.04, 0.05, 0.06, 0.07],
    fluor: [0, 0, 0], gain: 1.04, edge: 0.26, desat: 0.01,
    halo: [0.09, 0.11, 0.15], scatter: [0.14, 0.95, 0.97, 1.00],
    fireLabel: '金属光沢', inclLabel: '曇り',
    specMain: 'ファンタジー ／ 液体金属内包 ／ 屈折率 2.08',
    specNote: '透明な結晶の中で融合・分離する水銀状の液体金属ドロップ' },
  { key: 'core-star', materialType: 'faceted-transparent', inclusion: 'custom-none', group: 'fantasy',
    fantasyCore: 'star', coreColor: [0.62, 0.72, 1.00], coreStrength: 1.0,
    title: '星空封入石', short: '星空封入石',
    accent: '#9db4ff', accentBg: 'rgba(70,90,200,.32)',
    dotGradient: 'radial-gradient(circle at 42% 38%, #ffffff 0%, #8fa8ff 18%, #2c2a72 52%, #070818 100%)',
    ior: 1.95, dispersion: 0.030,
    absAlong: [0.66, 0.50, 0.46, 0.88, 1.42, 1.74, 1.62, 1.24],
    absAcross: [0.70, 0.54, 0.50, 0.92, 1.46, 1.78, 1.66, 1.28],
    fluor: [0, 0, 0], gain: 1.08, edge: 0.16, desat: 0.0,
    halo: [0.08, 0.10, 0.22], scatter: [0.18, 0.72, 0.82, 1.00],
    fireLabel: '星の明るさ', inclLabel: '曇り',
    specMain: 'ファンタジー ／ 星空封入 ／ 屈折率 1.95',
    specNote: '深い紺の結晶の中に星屑と星雲が広がり、たまに流れ星が横切る' },
  { key: 'core-thunder', materialType: 'faceted-transparent', inclusion: 'custom-none', group: 'fantasy',
    fantasyCore: 'thunder', coreColor: [0.65, 0.72, 1.00], coreStrength: 1.0,
    title: '封雷石', short: '封雷石',
    accent: '#a8b8ff', accentBg: 'rgba(80,90,220,.34)',
    dotGradient: 'radial-gradient(circle at 50% 30%, #eef2ff 0%, #7d8ff2 20%, #23235c 55%, #05050f 100%)',
    ior: 1.98, dispersion: 0.032,
    absAlong: [1.15, 0.95, 0.85, 1.25, 1.85, 2.30, 2.10, 1.60],
    absAcross: [1.19, 0.99, 0.89, 1.29, 1.89, 2.34, 2.14, 1.64],
    fluor: [0, 0, 0], gain: 1.05, edge: 0.18, desat: 0.0,
    halo: [0.10, 0.12, 0.28], scatter: [0.16, 0.68, 0.78, 1.00],
    fireLabel: '稲妻の強さ', inclLabel: '曇り',
    specMain: 'ファンタジー ／ 稲妻の封入 ／ 屈折率 1.98',
    specNote: '暗い藍の結晶の中で帯電した雲が微かに光り、ときどき稲妻が走る' },
  { key: 'core-frost', materialType: 'faceted-transparent', inclusion: 'custom-none', group: 'fantasy',
    fantasyCore: 'frost', coreColor: [0.75, 0.88, 1.00], coreStrength: 1.0,
    title: '霜華石', short: '霜華石',
    accent: '#bfe0f2', accentBg: 'rgba(120,180,220,.32)',
    dotGradient: 'radial-gradient(circle at 50% 42%, #ffffff 0%, #cfe8f8 30%, #6fa8cc 62%, #1c3a58 100%)',
    ior: 1.86, dispersion: 0.026,
    absAlong: [0.18, 0.13, 0.11, 0.20, 0.38, 0.54, 0.49, 0.34],
    absAcross: [0.20, 0.15, 0.13, 0.22, 0.40, 0.56, 0.51, 0.36],
    fluor: [0, 0, 0], gain: 1.18, edge: 0.20, desat: 0.0,
    halo: [0.08, 0.13, 0.20], scatter: [0.20, 0.80, 0.92, 1.00],
    fireLabel: '結晶の明るさ', inclLabel: '曇り',
    specMain: 'ファンタジー ／ 霜の結晶の封入 ／ 屈折率 1.86',
    specNote: '淡い水色の結晶の中で霜の華がゆっくり育ち、白く曇っては溶けて澄む' },
  { key: 'core-tide', materialType: 'faceted-transparent', inclusion: 'custom-none', group: 'fantasy',
    fantasyCore: 'tide', coreColor: [0.35, 0.75, 0.95], coreStrength: 1.0,
    title: '潮汐石', short: '潮汐石',
    accent: '#7fd4e8', accentBg: 'rgba(50,150,190,.32)',
    dotGradient: 'radial-gradient(circle at 50% 34%, #eafcff 0%, #7fd4e8 26%, #1d6f9e 58%, #082f4d 100%)',
    ior: 1.82, dispersion: 0.024,
    absAlong: [0.30, 0.20, 0.15, 0.20, 0.42, 0.62, 0.58, 0.42],
    absAcross: [0.32, 0.22, 0.17, 0.22, 0.44, 0.64, 0.60, 0.44],
    fluor: [0, 0, 0], gain: 1.14, edge: 0.18, desat: 0.0,
    halo: [0.06, 0.14, 0.20], scatter: [0.18, 0.82, 0.94, 1.00],
    fireLabel: '潮の強さ', inclLabel: '曇り',
    specMain: 'ファンタジー ／ 小さな海の封入 ／ 屈折率 1.82',
    specNote: '淡い青の結晶の中に小さな海があり、潮の満ち引きで水位が上下する' },
  // カスタム枠：既存23種とは別の組み合わせ専用の枠。ここにある値は
  // 既定の組み合わせ（ダイヤモンド＋ラウンド＋遊色）の表示用で、実際の
  // 描画パラメータはインスタンスごとの設定から組み立て直す
  { key: 'custom', materialType: 'custom', shaderCode: 20, group: 'custom',
    title: 'カスタム', short: 'カスタム',
    accent: '#d8c8f2', accentBg: 'rgba(150,120,210,.30)',
    dotGradient: 'linear-gradient(135deg, #e88a6a 0%, #f2d492 22%, #7fe0b0 45%, #57c7dd 68%, #b48ae0 100%)',
    ior: 2.417, dispersion: 0.044,
    absAlong: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
    absAcross: [0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
    fluor: [0, 0, 0], gain: 1.00, edge: 0.30, desat: 0.03,
    halo: [0.10, 0.12, 0.17],
    scatter: [0.32, 1.00, 1.00, 1.00], causticScale: 1.0,
    formNote: '組み合わせ', fireLabel: '効果の強さ', inclLabel: '模様の量',
    specMain: 'ベース・形状・効果・模様を組み合わせ',
    specNote: 'パラメータを切り替えて様々な石を作れる枠' }

];
/* 石種の分類と材質コードの既定値。group はUIの「透明系／不透明・半透明系」
   の振り分け、shaderCode はシェーダーの uMaterial（0=透明ファセット、
   1=遊色、2=キャッツアイ、3以降=不透明・半透明系の各効果） */
var MATERIAL_CODE = {
  'faceted-transparent': 0, 'play-of-color': 1, 'chatoyant': 2,
  'adularescent': 3, 'labradorescent': 4, 'asterism': 5,
  'opaque-pattern': 7, 'translucent': 10, 'vitreous': 11, 'nacreous': 12,
  'custom': 20
};
STONES.forEach(function (stone) {
  stone.materialType = stone.materialType || 'faceted-transparent';
  if (stone.shaderCode === undefined) {
    stone.shaderCode = MATERIAL_CODE[stone.materialType] || 0;
  }
  stone.group = stone.group
    || (stone.materialType === 'faceted-transparent' ? 'transparent' : 'opaque');
});

var MATERIAL_TYPES = {
  'faceted-transparent': { key: 'faceted-transparent', label: '透明ファセット',
    status: 'implemented', geometry: 'faceted', shading: 'spectral-raytrace' },
  'play-of-color': { key: 'play-of-color', label: '遊色（オパール等）',
    status: 'implemented', geometry: 'cabochon', shading: 'play-of-color' },
  'chatoyant': { key: 'chatoyant', label: 'シャトヤンシー（キャッツアイ等）',
    status: 'implemented', geometry: 'cabochon', shading: 'chatoyant' },
  'adularescent': { key: 'adularescent', label: 'シラー（ムーンストーン等）',
    status: 'implemented', geometry: 'cabochon', shading: 'adularescence' },
  'labradorescent': { key: 'labradorescent', label: 'ラブラドル閃光',
    status: 'implemented', geometry: 'cabochon', shading: 'labradorescence' },
  'asterism': { key: 'asterism', label: 'アステリズム（スター等）',
    status: 'implemented', geometry: 'cabochon', shading: 'asterism' },
  'opaque-pattern': { key: 'opaque-pattern', label: '模様のある不透明石',
    status: 'implemented', geometry: 'cabochon', shading: 'patterned-opaque' },
  'translucent': { key: 'translucent', label: '半透明（翡翠等）',
    status: 'implemented', geometry: 'cabochon', shading: 'subsurface' },
  'vitreous': { key: 'vitreous', label: 'ガラス質（黒曜石等）',
    status: 'implemented', geometry: 'cabochon', shading: 'vitreous' },
  'nacreous': { key: 'nacreous', label: '真珠層の干渉（真珠等）',
    status: 'implemented', geometry: 'sphere', shading: 'nacreous' },
  'custom': { key: 'custom', label: 'カスタム（ベース＋模様＋効果の層）',
    status: 'implemented', geometry: 'custom', shading: 'layered-custom' }
};
function registerMaterialType(def) {
  if (!def || !def.key) throw new Error('材質タイプには key が必要です');
  MATERIAL_TYPES[def.key] = def;
  return def;
}

function registerStone(def) {
  if (!def || !def.key) throw new Error('石種定義には key が必要です');
  def.materialType = def.materialType || 'faceted-transparent';
  if (!MATERIAL_TYPES[def.materialType]) {
    throw new Error('未知の材質タイプです: ' + def.materialType);
  }
  if (def.materialType === 'faceted-transparent') {
    if (!def.absAlong || def.absAlong.length !== 8 ||
        !def.absAcross || def.absAcross.length !== 8) {
      throw new Error('透明ファセットの石種には8波長の吸収曲線が必要です');
    }
    if (!INCLUSION_RECIPES[def.inclusion || def.key]) {
      throw new Error('内包物レシピがありません: ' + (def.inclusion || def.key));
    }
  }
  // 不透明・半透明系の材質は吸収曲線や内包物レシピなしでも登録できる。
  // 描画側が参照する項目には既定値を補う
  if (def.shaderCode === undefined) {
    def.shaderCode = MATERIAL_CODE[def.materialType] || 0;
  }
  def.group = def.group
    || (def.materialType === 'faceted-transparent' ? 'transparent' : 'opaque');
  def.ior = def.ior || 1.50;
  def.dispersion = def.dispersion || 0.010;
  def.absAlong = def.absAlong || [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2];
  def.absAcross = def.absAcross || def.absAlong.slice();
  def.fluor = def.fluor || [0, 0, 0];
  def.gain = def.gain === undefined ? 1.0 : def.gain;
  def.edge = def.edge || 0;
  def.desat = def.desat || 0;
  def.halo = def.halo || [0.08, 0.08, 0.10];
  def.scatter = def.scatter || [0.45, 1.0, 1.0, 1.0];
  if (def.causticScale === undefined) {
    def.causticScale = def.materialType === 'faceted-transparent' ? 1.0 : 0.08;
  }
  for (var i = 0; i < STONES.length; i++) {
    if (STONES[i].key === def.key) { STONES[i] = def; return def; }
  }
  STONES.push(def);
  return def;
}

export {
  STONES,
  MATERIAL_CODE,
  MATERIAL_TYPES,
  registerMaterialType,
  registerStone
};
