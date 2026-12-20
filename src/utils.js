/*
 * 共通ユーティリティ
 */
export const DEG = Math.PI / 180;

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function numOr(v, fallback) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

// キー文字列でも番号でも指定できるようにする。未指定なら既定値
export function findIndex(list, keyOrIndex, fallback, what) {
  if (keyOrIndex === undefined || keyOrIndex === null) return fallback;
  if (typeof keyOrIndex === 'number') {
    if (keyOrIndex >= 0 && keyOrIndex < list.length) return keyOrIndex;
    throw new Error(`${what}の番号が範囲外です: ${keyOrIndex}`);
  }
  for (let i = 0; i < list.length; i++) {
    if (list[i].key === keyOrIndex) return i;
  }
  throw new Error(`未知の${what}です: ${keyOrIndex}`);
}
