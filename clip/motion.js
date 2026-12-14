/* 대세 영상 분석 — 그린 칸 안에서 처음 움직이는 장면 찾기
 * 화면을 다른 곳으로 보내지 않고, 이 기기에서 숫자 계산만 해요.
 * 브라우저(window.DaeseMotion)와 node(require) 둘 다에서 써요.
 */
(function (root) {
  'use strict';

  /** RGBA 픽셀을 밝기 배열로. 칸의 평균 밝기를 빼서, 조명이 깜빡여도(240장 슬로모션에서 흔해요) 움직임으로 안 봐요 */
  function gray(rgba) {
    const n = rgba.length >> 2, g = new Float32Array(n);
    let s = 0;
    for (let i = 0; i < n; i++) { const v = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]; g[i] = v; s += v; }
    const m = s / (n || 1);
    for (let i = 0; i < n; i++) g[i] -= m;
    return g;
  }

  /** 기준 장면과 얼마나 달라졌는지 (밝기 0~255 기준 평균 차이) */
  function diff(a, b) {
    const n = Math.min(a.length, b.length);
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
    return s / (n || 1);
  }

  function median(a) { const b = a.filter(Number.isFinite).sort((x, y) => x - y); if (!b.length) return NaN; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }

  /**
   * 처음 움직인 곳 찾기.
   * v: 기준 장면과의 차이 값들 (시간 순서). 앞쪽 base 개는 가만히 있는 부분으로 보고 잡음 크기를 재요.
   * 잡음보다 확실히 큰 값이 두 번 이어지면 거기서 움직였다고 봐요.
   * 돌려주는 값: { i: 처음 넘은 자리(없으면 -1), thr: 기준 값, noise: 잡음 크기 }
   */
  function onset(v, o) {
    o = o || {};
    const base = Math.max(3, Math.min(v.length - 2, o.base || Math.round(v.length * 0.12)));
    const head = v.slice(0, base).filter(Number.isFinite);
    const med = median(head);
    const mad = median(head.map(x => Math.abs(x - med))) * 1.4826;
    const thr = med + Math.max((o.k || 6) * mad, o.floor || 2.5);
    const need = o.need || 2;
    for (let i = (o.from || 0); i <= v.length - need; i++) {
      let ok = true;
      for (let j = 0; j < need; j++) if (!(v[i + j] > thr)) { ok = false; break; }
      if (ok) return { i, thr, noise: mad, base };
    }
    return { i: -1, thr, noise: mad, base };
  }

  /** 실제 시간으로 바꾸기: 파일 시간 차이 ÷ 느리게 저장된 배율 */
  function realSec(dtFile, factor) { return dtFile / (factor || 1); }

  /** 한 장 간격의 실제 시간 = 측정 정밀도 */
  function frameSec(fileFps, factor) { return 1 / ((fileFps || 30) * (factor || 1)); }

  const api = { gray, diff, onset, realSec, frameSec, median };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DaeseMotion = api;
})(typeof window !== 'undefined' ? window : this);
