/* 대세 영상 분석 — 네모 없이 알아서 찾기
 * 소리: 출발 신호(짧은 삐 몇 번 + 마지막 긴 삐)와 게이트 쾅 소리 찾기
 * 화면: 장면을 작은 칸으로 나눠서, 어느 칸이 언제 움직였는지 보기
 * 모두 이 기기 안에서 숫자 계산만 해요. 브라우저(window.DaeseAuto)와 node(require) 둘 다에서 써요.
 */
(function (root) {
  'use strict';

  function median(a) { const b = Array.from(a).filter(Number.isFinite).sort((x, y) => x - y); if (!b.length) return NaN; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
  function mad(a, med) { return median(Array.from(a).filter(Number.isFinite).map(x => Math.abs(x - med))) * 1.4826; }

  // ---------- 소리 ----------
  /** 제자리 FFT (길이는 2의 거듭제곱) */
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const p = i + k, q = p + len / 2;
          const xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
          re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }

  /**
   * 소리를 짧게 잘라 보며, 한 높이만 크게 울리는 소리(삐)와 갑자기 커지는 소리(쾅)를 기록해요.
   * 느리게 저장된 영상은 소리도 낮아질 수 있어서, 높이를 정해 두지 않고 50~5000Hz에서 찾아요.
   * 돌려주는 값: { hop: 한 칸 길이(초, 파일 시간), t0, tone: [{f, ton}], flux: [], rms: [] }
   */
  function scan(x, sr, t0, t1, o) {
    o = o || {};
    const N = o.n || 1024, hop = o.hop || 256;
    const i0 = Math.max(0, Math.floor(t0 * sr)), i1 = Math.min(x.length - N, Math.floor(t1 * sr));
    const lo = Math.max(1, Math.floor(50 / sr * N)), hi = Math.min(N / 2 - 1, Math.ceil(5000 / sr * N));
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    const re = new Float32Array(N), im = new Float32Array(N), mag = new Float32Array(N / 2), prev = new Float32Array(N / 2);
    const tone = [], flux = [], rms = [];
    for (let s = i0; s <= i1; s += hop) {
      let e = 0;
      for (let i = 0; i < N; i++) { const v = x[s + i]; re[i] = v * win[i]; im[i] = 0; e += v * v; }
      fft(re, im);
      let pk = lo, fl = 0;
      for (let k = lo; k <= hi; k++) { const m = Math.hypot(re[k], im[k]); mag[k] = m; if (m > mag[pk]) pk = k; const d = m - prev[k]; if (d > 0) fl += d; prev[k] = m; }
      const band = Array.from(mag.subarray(lo, hi + 1)).sort((a, b) => a - b), med = band[band.length >> 1] || 1e-9;
      // 봉우리 주변 세 칸을 합쳐서, 한 높이에 소리가 몰렸는지 봐요
      const peak = mag[pk] + (mag[pk - 1] || 0) + (mag[pk + 1] || 0);
      // 봉우리 위치를 칸 사이까지 맞춰요
      const a = mag[pk - 1] || 0, b = mag[pk], c = mag[pk + 1] || 0, den = a - 2 * b + c;
      const off = den ? 0.5 * (a - c) / den : 0;
      tone.push({ f: (pk + Math.max(-0.5, Math.min(0.5, off))) * sr / N, ton: peak / (3 * med), amp: mag[pk] });
      flux.push(fl); rms.push(Math.sqrt(e / N));
    }
    return { hop: hop / sr, t0: i0 / sr + N / 2 / sr, n: N, tone, flux, rms };
  }

  /** 삐 소리 조각들: 한 높이로 크게 울린 구간 [{t0, t1, f}] (파일 시간) */
  function toneSegments(sc, o) {
    o = o || {};
    const minTon = o.minTon || 8;
    const amps = sc.tone.map(t => t.amp).sort((a, b) => a - b), floor = amps[Math.floor(amps.length * 0.15)] || 0;
    const segs = []; let cur = null;
    let loud = 0;
    sc.tone.forEach((t, i) => {
      const on = t.ton >= minTon && t.amp > floor * 3;
      if (on && cur && Math.abs(t.f - cur.f) / cur.f < 0.04) { cur.i1 = i; cur.fs.push(t.f); cur.rms += sc.rms[i]; cur.k++; loud = 0; return; }
      // 게이트 쾅 소리가 긴 삐를 덮으면 잠깐 삐가 안 보여요. 그때 소리가 삐보다 훨씬 크면 같은 삐로 이어 봐요
      if (cur && !on && sc.rms[i] > 2 * cur.rms / cur.k && loud < 40) { loud++; return; }
      // 한두 칸 끊긴 건 잡음 때문이라 이어 봐요
      if (cur && !on && i - cur.i1 <= 2) return;
      if (cur) { segs.push(cur); cur = null; }
      loud = 0;
      if (on) cur = { i0: i, i1: i, f: t.f, fs: [t.f], rms: sc.rms[i], k: 1 };
    });
    if (cur) segs.push(cur);
    return segs.map(s => ({ t0: sc.t0 + s.i0 * sc.hop, t1: sc.t0 + s.i1 * sc.hop, f: median(s.fs), frames: s.i1 - s.i0 + 1 }))
      .map(s => Object.assign(s, { dur: s.t1 - s.t0 + sc.hop }));
  }

  /**
   * 출발 신호 찾기: 마지막 긴 삐가 게이트가 떨어지는 신호예요 (대세 게이트·힐타임과 같아요).
   * factor: 느리게 저장된 배율. 길이는 실제 시간으로 바꿔서 봐요.
   * 돌려주는 값: { t: 긴 삐가 시작한 파일 시간, f, shorts: 앞의 짧은 삐 수 } 또는 null
   */
  function startTone(segs, factor) {
    factor = factor || 1;
    const real = s => s.dur / factor;
    const longs = segs.filter(s => real(s) >= 0.45);
    let best = null;
    for (const L of longs) {
      const shorts = segs.filter(s => s !== L && real(s) < 0.35 && real(s) > 0.02 && Math.abs(s.f - L.f) / L.f < 0.06 && s.t1 <= L.t0 + 0.01 && (L.t0 - s.t0) / factor < 1.2).length;
      const score = shorts * 10 + Math.min(real(L), 3);
      if (!best || score > best.score) best = { t: L.t0, f: L.f, shorts, score, dur: real(L) };
    }
    return best;
  }

  /**
   * 긴 삐가 시작한 곳을 더 정확하게: 그 높이의 소리 크기만 짧은 조각으로 재서, 꾸준한 크기의 절반을 처음 넘은 곳.
   * t: 대충 찾은 시작(초), f: 삐 높이, af: 소리 1초가 실제 몇 분의 1초인지(느린 배율)
   */
  function refineTone(x, sr, t, f, af) {
    const L = Math.max(128, Math.round(sr * 3 / f)), hop = Math.max(16, L >> 3);
    const w = 2 * Math.cos(2 * Math.PI * f / sr);
    const mag = s => { let a = 0, b = 0; for (let i = 0; i < L; i++) { const v = x[s + i] || 0; const c = v + w * a - b; b = a; a = c; } return Math.sqrt(Math.max(0, a * a + b * b - w * a * b)) / L; };
    const back = Math.round(0.15 * af * sr), fwd = Math.round(0.4 * af * sr), c = Math.round(t * sr);
    const from = Math.max(0, c - back), to = Math.min(x.length - L, c + fwd);
    const pts = [];
    for (let s = from; s <= to; s += hop) pts.push({ t: (s + L / 2) / sr, m: mag(s) });
    if (pts.length < 4) return t;
    const plateau = median(pts.filter(p => p.t > t + 0.1 * af).map(p => p.m));
    // 짧은 삐가 섞여 있을 수 있어서, 앞쪽에서 조용한 쪽(아래 20%)을 바닥으로 봐요
    const bs = pts.filter(p => p.t < t).map(p => p.m).sort((a, b) => a - b), before = bs.length ? bs[Math.floor(bs.length * 0.2)] : 0;
    if (!(plateau > (before || 0) * 3)) return t;
    const half = (plateau + (before || 0)) / 2;
    // 처음부터 넘은 곳이 아니라, 대충 찾은 곳 근처에서 마지막으로 아래였다가 넘은 곳
    let k = pts.findIndex(p => p.t >= t);
    if (k < 0) return t;
    while (k < pts.length - 1 && pts[k].m < half) k++;
    while (k > 0 && pts[k - 1].m >= half) k--;
    if (k === 0) return t;
    const p0 = pts[k - 1], p1 = pts[k], fr = (half - p0.m) / ((p1.m - p0.m) || 1);
    return p0.t + fr * (p1.t - p0.t);
  }

  /**
   * 게이트 쾅 소리: 소리가 갑자기 가장 크게 커진 곳 (파일 시간). after가 있으면 그 뒤에서만 봐요.
   */
  function slam(sc, after) {
    let bi = -1, bv = 0;
    const base = median(sc.flux) || 1e-9;
    sc.flux.forEach((v, i) => { const t = sc.t0 + i * sc.hop; if (after != null && t < after) return; if (v > bv) { bv = v; bi = i; } });
    if (bi < 0 || bv < base * 8) return null;
    // 봉우리 바로 앞에서 처음 크게 오르기 시작한 곳까지 돌아가요
    let i = bi; while (i > 0 && sc.flux[i - 1] > bv * 0.25) i--;
    return { t: sc.t0 + i * sc.hop, strength: bv / base };
  }

  // ---------- 화면 ----------
  /** 밝기 배열(가로 w, 세로 h)을 cs×cs 칸의 평균 밝기로 */
  function cells(g, w, h, cs) {
    const cols = Math.floor(w / cs), rows = Math.floor(h / cs), out = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let s = 0;
      for (let y = r * cs; y < (r + 1) * cs; y++) for (let x = c * cs; x < (c + 1) * cs; x++) s += g[y * w + x];
      out[r * cols + c] = s / (cs * cs);
    }
    return { v: out, cols, rows };
  }
  /** 두 장면의 칸마다 차이. 화면 전체가 같이 밝아지거나 어두워진 만큼(깜빡임, 구름)은 빼요 */
  function cellDiff(a, b) {
    const n = a.length, d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = a[i] - b[i];
    const shift = median(d);
    for (let i = 0; i < n; i++) d[i] = Math.abs(d[i] - shift);
    return d;
  }

  /**
   * 크게 움직인 칸들의 위아래 범위. 라이더 머리·어깨는 위쪽, 게이트는 아래쪽이에요.
   * diffs: 시간별 칸 차이 배열들, noiseN: 앞쪽 가만히 있는 장 수
   * 돌려주는 값: { top, bottom, moving: Uint8Array } 또는 null
   */
  function movingRows(diffs, cols, rows, noiseN, o) {
    o = o || {};
    const n = cols * rows, mx = new Float32Array(n), nz = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const head = [], all = [];
      diffs.forEach((d, t) => { (t < noiseN ? head : all).push(d[k]); });
      const md = median(head), sd = mad(head, md) || 0.5;
      nz[k] = md + Math.max(6 * sd, o.floor || 8);
      mx[k] = Math.max(...all.length ? all : [0]);
    }
    const moving = new Uint8Array(n);
    let top = -1, bottom = -1, cnt = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      if (mx[k] > nz[k]) {
        // 혼자 튀는 칸(나뭇잎, 잡음)은 빼요: 이웃 중 하나는 같이 움직여야 해요
        let nb = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && mx[rr * cols + cc] > nz[rr * cols + cc]) nb++;
        }
        if (nb >= 2) { moving[k] = 1; cnt++; if (top < 0) top = r; bottom = r; }
      }
    }
    return cnt >= 3 ? { top, bottom, moving, thr: nz } : null;
  }

  /** 고른 칸들(mask)의 시간별 평균 차이 */
  function maskSignal(diffs, mask) {
    let m = 0; for (let k = 0; k < mask.length; k++) m += mask[k];
    return diffs.map(d => { let s = 0; for (let k = 0; k < mask.length; k++) if (mask[k]) s += d[k]; return m ? s / m : NaN; });
  }
  /** 위아래 범위의 일부만 남긴 칸 묶음: from~to는 0(맨 위)~1(맨 아래) */
  function bandMask(mv, cols, rows, from, to) {
    const h = mv.bottom - mv.top + 1, r0 = mv.top + Math.floor(h * from), r1 = mv.top + Math.max(Math.floor(h * from), Math.ceil(h * to) - 1);
    const m = new Uint8Array(cols * rows);
    for (let r = r0; r <= r1; r++) for (let c = 0; c < cols; c++) if (mv.moving[r * cols + c]) m[r * cols + c] = 1;
    return m;
  }
  /** 세로선 근처 칸 묶음 (결승선). x는 0~1, 위쪽 skipTop만큼은 빼요(하늘·나무) */
  function lineMask(cols, rows, x, half, skipTop) {
    const m = new Uint8Array(cols * rows), c0 = Math.max(0, Math.round(x * cols - half)), c1 = Math.min(cols - 1, Math.round(x * cols + half) - 1);
    for (let r = Math.floor(rows * (skipTop || 0)); r < rows; r++) for (let c = c0; c <= Math.max(c0, c1); c++) m[r * cols + c] = 1;
    return m;
  }

  /**
   * 값이 기준을 넘은 구간들 (결승선을 지난 라이더마다 하나). 앞쪽 base 개로 잡음 크기를 재요.
   * gap보다 짧게 끊긴 건 한 구간으로 이어요.
   */
  function bursts(v, o) {
    o = o || {};
    const base = Math.max(3, Math.min(v.length - 1, o.base || 5));
    const head = v.slice(0, base).filter(Number.isFinite), md = median(head), sd = mad(head, md) || 0.5;
    const thr = md + Math.max((o.k || 6) * sd, o.floor || 3);
    const out = []; let cur = null, off = 0;
    for (let i = base; i < v.length; i++) {
      const on = v[i] > thr;
      if (on) { if (!cur) { if (out.length && i - out[out.length - 1].i1 <= (o.gap || 0)) { cur = out.pop(); } else cur = { i0: i, i1: i, peak: 0 }; } cur.i1 = i; cur.peak = Math.max(cur.peak, v[i]); off = 0; }
      else if (cur) { off++; if (off > (o.hold || 1)) { out.push(cur); cur = null; } }
    }
    if (cur) out.push(cur);
    return { list: out.filter(b => b.i1 - b.i0 + 1 >= (o.need || 2) || b.peak > thr * 2), thr };
  }

  /**
   * 혼자 출발한 게이트 영상: 움직인 칸 중 맨 위쪽(머리·어깨)은 라이더, 맨 아래쪽은 게이트·바퀴로 봐요.
   * 게이트 판은 라이더 머리 높이까지 올라오지 않아서, 위쪽 칸은 라이더만 움직여요.
   */
  function riderGate(diffs, cols, rows, noiseN) {
    const mv = movingRows(diffs, cols, rows, noiseN);
    if (!mv) return null;
    const top = bandMask(mv, cols, rows, 0, 0.34), low = bandMask(mv, cols, rows, 0.66, 1);
    return { mv, rider: maskSignal(diffs, top), gate: maskSignal(diffs, low), top, low };
  }


  /**
   * 소리 덩어리 찾기 (목소리 "준비, 출발", 호루라기, 다른 신호음 등). 높이와 상관없이 소리 크기만 봐요.
   * 조용하다가 커진 곳이 한 덩어리의 시작이에요. 실제 0.12초 넘게 조용하면 다음 덩어리로 나눠요.
   * af: 소리 1초가 실제 몇 분의 1초인지 (슬로모션으로 느려진 배율). 돌려주는 t는 소리 파일 시간이에요.
   */
  function soundEvents(x, sr, t0, t1, af) {
    af = af || 1;
    const hop = Math.max(8, Math.round(0.002 * af * sr)), win = hop * 2;
    const i0 = Math.max(0, Math.floor(t0 * sr)), i1 = Math.min(x.length, Math.floor(t1 * sr));
    if (i1 - i0 < win * 10) return [];
    // 낮은 웅웅거림(바람·차 소리)을 줄이는 아주 약한 거르기
    const a = Math.exp(-2 * Math.PI * 20 / sr);
    const y = new Float32Array(i1 - i0); let px = x[i0] || 0, py = 0;
    for (let i = i0; i < i1; i++) { const v = x[i]; py = a * (py + v - px); px = v; y[i - i0] = py; }
    const db = [];
    for (let j = 0; j + win <= y.length; j += hop) { let e = 0; for (let k = j; k < j + win; k++) e += y[k] * y[k]; db.push(10 * Math.log10(e / win + 1e-12)); }
    const sorted = db.slice().sort((p, q) => p - q);
    const floor = sorted[Math.floor(sorted.length * 0.2)], peak = sorted[sorted.length - 1];
    if (peak - floor < 15) return [];
    const on = floor + Math.max(10, 0.3 * (peak - floor)), off = floor + 6;
    const gap = Math.max(1, Math.round(0.12 * af * sr / hop));
    const ev = []; let cur = null, quiet = 0;
    for (let j = 0; j < db.length; j++) {
      if (cur) {
        if (db[j] < off) { if (++quiet >= gap) { cur.j1 = j - quiet; ev.push(cur); cur = null; } }
        else { quiet = 0; if (db[j] > cur.peak) cur.peak = db[j]; }
      } else if (db[j] >= on) {
        let s = j; while (s > 0 && db[s - 1] > off) s--; // 커지기 시작한 곳까지 거슬러 가요
        if (ev.length && s <= ev[ev.length - 1].j1) s = j;
        cur = { j0: s, peak: db[j] }; quiet = 0;
      }
    }
    if (cur) { cur.j1 = db.length - 1; ev.push(cur); }
    const at = j => (i0 + j * hop + hop) / sr;
    return ev.map(e => ({ t: at(e.j0), t1: at(e.j1), db: e.peak - floor }));
  }

  /**
   * 크게 움직이기 시작한 곳 (선수가 균형 잡느라 살짝 흔들리는 건 무시해요).
   * 확실히 크게 달라진 곳(가장 큰 변화의 절반)을 먼저 찾고, 거기서 거꾸로 가며
   * 가만히 있을 때 수준으로 돌아가는 곳까지 가요. 그 다음 장면이 움직이기 시작한 순간이에요.
   * v: 기준 장면과의 차이(시간 순), base: 앞쪽 몇 개가 가만히 있는 부분인지
   */
  function departure(v, base, o) {
    o = o || {};
    base = Math.max(3, Math.min(v.length - 3, base));
    const head = v.slice(0, base).filter(Number.isFinite);
    const md = median(head), sd = mad(head, md);
    const lo = md + Math.max(3 * sd, o.floor || 1.5);
    let mx = -Infinity, im = -1;
    for (let i = 0; i < v.length; i++) if (v[i] > mx) { mx = v[i]; im = i; }
    if (!(mx - md > Math.max(10 * sd, o.min || 6))) return { i: -1, thr: lo };
    const hi = md + 0.5 * (mx - md);
    let h = -1;
    for (let i = 0; i < v.length - 1; i++) if (v[i] > hi && v[i + 1] > hi) { h = i; break; }
    if (h < 0) h = im;
    let i = h;
    while (i > 0 && v[i - 1] > lo) i--;
    return { i, thr: lo, hi };
  }


  /**
   * 휴대폰이 움직인 곳 찾기: 화면 대부분의 칸이 같이 달라지면 휴대폰이 움직인 거예요(라이더는 화면 일부만 차지해요).
   * diffs 앞쪽 noiseN개는 가만히 있는 부분. 돌려주는 값: { cut: 휴대폰이 움직이기 시작한 자리(없으면 -1), still: 가만히 있을 때 흔들림 }
   */
  function cameraCut(diffs, noiseN) {
    const g = diffs.map(d => { const a = Array.from(d, Math.abs).sort((p, q) => p - q); return a[a.length >> 1]; });
    const still = median(g.slice(0, noiseN)), lim = Math.max(3, 3 * still);
    for (let i = noiseN; i < g.length - 1; i++) if (g[i] > lim && g[i + 1] > lim) return { cut: i, still, g };
    return { cut: -1, still, g };
  }

  const api = { cameraCut, soundEvents, departure, refineTone, riderGate, fft, scan, toneSegments, startTone, slam, cells, cellDiff, movingRows, maskSignal, bandMask, lineMask, bursts, median };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DaeseAuto = api;
})(typeof window !== 'undefined' ? window : this);
