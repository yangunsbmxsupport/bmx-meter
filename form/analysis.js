/* 대세 자세 — 계산 부분 (화면 없이 숫자만)
 * 옆에서 찍은 영상의 자세 점(MediaPipe 포즈 33점)으로
 *  1) 자세 각도(무릎·엉덩이·겨드랑이·팔꿈치·상체·발목)
 *  2) 크랭크 각도(발 위치가 그리는 원) → 크랭크가 어디서 빨라지고 느려지는지
 * 를 구해요. 브라우저(window.DaeseForm)와 node(require) 둘 다에서 돌아가요.
 *
 * 프레임 하나: { t: 영상 파일 안의 시간(초), lm: [{x,y,visibility}…33개, 0~1 비율] }
 * 옵션: { W, H: 영상 가로·세로 픽셀, factor: 슬로모션 배율(파일 1초 = 실제 1/factor초),
 *         bb: {x,y} 사용자가 누른 크랭크 가운데(픽셀, 없으면 자동) }
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, DEG = 180 / Math.PI;

  // MediaPipe 포즈 번호 [왼쪽, 오른쪽]
  const J = { ear: [7, 8], sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28], heel: [29, 30], toe: [31, 32] };

  // 판정 기준 (처음 정한 값 — 팀 영상으로 맞춰 가요)
  const TH = {
    swingSmall: 1.5,  // 위·아래에서 느려지는 정도(%)가 이보다 작으면 '조금'
    swingBig: 4,      // 이보다 크면 '많이'
    snr: 3,           // 신호가 오차의 3배는 넘어야 무늬가 있다고 봐요
    precise: 0.8      // 흔들림 오차(±%)가 이보다 작으면 '고르다'고 말할 수 있어요
  };

  // 로드 피팅에서 흔히 쓰는 범위 (참고만. BMX는 안장이 낮고 서서 타요)
  const REF = {
    kneeMax: [140, 150], kneeMin: [65, 75], hipMin: [45, 60],
    torso: [35, 45], armpit: [80, 95], elbow: [150, 165]
  };

  // 대세 기준 (처음 세운 값 — 팀 영상을 모아 맞춰 가요)
  // good: 좋아요 / ok: 보통이에요 / 그 밖: 고쳐 봐요. w: 점수에서 차지하는 몫
  const STD = {
    swing:   { name: '페달 고르기',     good: 2,  ok: 4,  w: 25, unit: '%', low: true },   // 한 바퀴 속도 흔들림(%)
    hipSway: { name: '골반 흔들림',     good: 4,  ok: 8,  w: 20, unit: '%', low: true },   // 한 바퀴 골반 위아래 폭 (허벅지 길이 대비 %)
    shSway:  { name: '상체 흔들림',     good: 6,  ok: 12, w: 15, unit: '%', low: true },   // 한 바퀴 어깨 위아래 폭 (허벅지 길이 대비 %)
    kneeRep: { name: '바퀴마다 같은 동작', good: 3, ok: 6, w: 15, unit: '°', low: true },  // 바퀴마다 무릎 펴짐 차이(°)
    kneeMax: { name: '무릎 펴짐',       good: [135, 165], ok: [120, 172], w: 15, unit: '°' },   // 서서 밟을 때 6시 근처
    ankle:   { name: '발목 쓰기',       good: [15, 35], ok: [10, 45], w: 10, unit: '°' }
  };
  const PTS = { good: 100, ok: 65, fix: 30 };

  // 크랭크 길이 맞춤 (처음 세운 값). 크랭크 ÷ 다리(엉덩이 관절~발목) 길이.
  // 로드 피팅에서 흔히 쓰는 값이 21~22% 근처라, BMX는 조금 더 길게 써도 돼서 23%까지 괜찮다고 봐요.
  const FIT = { good: [18, 23], long: 25, short: 16, kneeTop: 70, legPerH: 0.46 };

  const P = (f, name, side, o) => {
    const p = f.lm && f.lm[J[name][side]];
    if (!p) return null;
    return { x: p.x * o.W, y: p.y * o.H, v: p.visibility == null ? 1 : p.visibility };
  };
  const vis = p => (p ? p.v : 0);
  function ang(a, b, c) {
    if (!a || !b || !c) return NaN;
    const ux = a.x - b.x, uy = a.y - b.y, vx = c.x - b.x, vy = c.y - b.y;
    const d = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    if (!d) return NaN;
    return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / d))) * DEG;
  }
  const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mean = a => { const s = a.filter(Number.isFinite); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : NaN; };
  const pct = (a, q) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; };
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const lerp = (x, x0, x1, y0, y1) => y0 + (y1 - y0) * clamp01((x - x0) / (x1 - x0));

  /** 카메라 쪽 다리(더 잘 보이는 쪽): 0 왼쪽, 1 오른쪽 */
  function pickSide(frames, o) {
    const s = [0, 0];
    for (const f of frames) for (const side of [0, 1]) for (const n of ['hip', 'kn', 'an', 'heel', 'toe']) s[side] += vis(P(f, n, side, o));
    return s[1] > s[0] ? 1 : 0;
  }

  /** 앞쪽 방향: 화면 오른쪽으로 가면 +1, 왼쪽이면 -1 (발끝 방향, 안 되면 코와 귀) */
  function facing(frames, side, o) {
    const v = [];
    for (const f of frames) {
      const h = P(f, 'heel', side, o), t = P(f, 'toe', side, o);
      if (h && t && h.v > 0.4 && t.v > 0.4) v.push(Math.sign(t.x - h.x));
      else if (f.lm && f.lm[0]) { const e = P(f, 'ear', side, o); if (e && e.v > 0.4) v.push(Math.sign(f.lm[0].x * o.W - e.x)); }
    }
    const m = mean(v);
    return m < 0 ? -1 : 1;
  }

  /** 페달 축 근처 점: 발 앞꿈치(뒤꿈치→발끝 73%)에서 신발 바닥 쪽으로 조금. 발이 안 보이면 발목. */
  function pedalPoint(f, side, o, kind) {
    const a = P(f, 'an', side, o);
    if (kind === 'ankle') return a && a.v > 0.3 ? { x: a.x, y: a.y, v: a.v } : null;
    const h = P(f, 'heel', side, o), t = P(f, 'toe', side, o);
    if (!h || !t || !a || Math.min(h.v, t.v) < 0.3) return null;
    const dx = t.x - h.x, dy = t.y - h.y, len = Math.hypot(dx, dy);
    if (!len) return null;
    let nx = -dy / len, ny = dx / len;                       // 발 선에 수직
    if (nx * (a.x - h.x) + ny * (a.y - h.y) > 0) { nx = -nx; ny = -ny; } // 발목 반대쪽 = 바닥 쪽
    return { x: h.x + 0.73 * dx + 0.12 * len * nx, y: h.y + 0.73 * dy + 0.12 * len * ny, v: Math.min(h.v, t.v, a.v) };
  }

  /** 원 맞추기 (카사 방법). 가운데를 알면 반지름만. */
  function fitCircle(pts, fixed) {
    if (pts.length < 8) return null;
    let cx, cy, r;
    if (fixed) { cx = fixed.x; cy = fixed.y; r = mean(pts.map(p => Math.hypot(p.x - cx, p.y - cy))); }
    else {
      const mx = mean(pts.map(p => p.x)), my = mean(pts.map(p => p.y));
      let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
      for (const p of pts) {
        const u = p.x - mx, v = p.y - my;
        suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
      }
      const det = suu * svv - suv * suv;
      if (Math.abs(det) < 1e-9) return null;
      const b1 = (suuu + suvv) / 2, b2 = (svvv + svuu) / 2;
      const uc = (b1 * svv - b2 * suv) / det, vc = (suu * b2 - suv * b1) / det;
      cx = uc + mx; cy = vc + my; r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / pts.length);
    }
    const res = pts.map(p => Math.hypot(p.x - cx, p.y - cy) - r);
    const rms = Math.sqrt(mean(res.map(e => e * e)));
    // 원을 얼마나 고르게 돌았나 (각도가 모든 방향에 퍼져 있어야 해요)
    const bins = new Set(pts.map(p => Math.floor(((Math.atan2(p.y - cy, p.x - cx) + Math.PI) / TAU) * 12) % 12));
    return { x: cx, y: cy, r, rms, rel: rms / r, cover: bins.size / 12 };
  }

  /** 크랭크 각도 줄. 0 = 12시(보이는 다리 페달이 맨 위), 앞으로 돌수록 커져요. */
  function crank(frames, side, o) {
    const tries = [];
    for (const kind of ['ball', 'ankle']) {
      const pts = [];
      for (const f of frames) { const p = pedalPoint(f, side, o, kind); if (p) pts.push(Object.assign({ t: f.t }, p)); }
      if (pts.length < 0.5 * frames.length || pts.length < 20) continue;
      const c = fitCircle(pts, o.bb);
      if (c && c.cover >= 0.75) tries.push({ kind, pts, c });
    }
    if (!tries.length) return null;
    tries.sort((a, b) => a.c.rel - b.c.rel);
    const best = tries[0];
    // 원에서 너무 벗어난 점(잘못 찾은 발)은 빼요
    best.pts = best.pts.filter(p => Math.abs(Math.hypot(p.x - best.c.x, p.y - best.c.y) - best.c.r) <= 0.35 * best.c.r);
    let fwd = facing(frames, side, o);
    const build = fw => {
      const out = []; let prev = null, k = 0;
      for (const p of best.pts) {
        // 앞쪽을 +x, 위를 +y로 돌려놓고 12시부터 시계 방향(앞으로 페달질) 각도
        const X = (p.x - best.c.x) * fw, Y = -(p.y - best.c.y);
        let a = Math.atan2(X, Y); if (a < 0) a += TAU;
        if (prev != null) { const d = a - prev; if (d < -Math.PI) k++; else if (d > Math.PI) k--; }
        prev = a;
        out.push({ t: p.t, th: a + k * TAU, x: p.x, y: p.y, v: p.v });
      }
      return out;
    };
    let ser = build(fwd);
    if (ser.length > 1 && ser[ser.length - 1].th < ser[0].th) { fwd = -fwd; ser = build(fwd); } // 거꾸로 돌면 앞쪽을 잘못 본 거예요
    return { kind: best.kind, circle: best.c, fwd, ser };
  }

  // ---------- 최소제곱 ----------
  function solve(A, b) { // 작은 정사각 행렬 가우스 소거
    const n = b.length, M = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  function inverse(A) {
    const n = A.length, cols = [];
    for (let i = 0; i < n; i++) { const e = Array(n).fill(0); e[i] = 1; const x = solve(A, e); if (!x) return null; cols.push(x); }
    return A.map((_, i) => cols.map(c => c[i]));
  }

  const HM = 3; // 1·2·3번째 무늬까지
  /**
   * 실제 시간 t를 크랭크 각도 θ의 함수로 맞춰요:
   *   t = (천천히 바뀌는 3차 추세) + Σ (a_m cos mθ + b_m sin mθ)
   * 무늬 부분을 미분하면 각도마다 크랭크가 빨라지고 느려지는 정도가 나와요.
   */
  function timingFit(ser) {
    const n = ser.length; if (n < 30) return null;
    const th0 = ser[0].th, th1 = ser[n - 1].th, span = th1 - th0;
    if (span < 1.5 * TAU) return null;
    const u = th => (th - (th0 + th1) / 2) / (span / 2);
    const row = th => { const x = u(th), r = [1, x, x * x, x * x * x]; for (let m = 1; m <= HM; m++) r.push(Math.cos(m * th), Math.sin(m * th)); return r; };
    const p = 4 + 2 * HM;
    const XtX = Array.from({ length: p }, () => Array(p).fill(0)), Xty = Array(p).fill(0);
    const rows = ser.map(s => row(s.th));
    rows.forEach((r, i) => { for (let a = 0; a < p; a++) { Xty[a] += r[a] * ser[i].tr; for (let b = 0; b < p; b++) XtX[a][b] += r[a] * r[b]; } });
    const beta = solve(XtX, Xty); if (!beta) return null;
    const res = rows.map((r, i) => ser[i].tr - r.reduce((s, v, k) => s + v * beta[k], 0));
    const s2 = res.reduce((s, e) => s + e * e, 0) / Math.max(1, n - p);
    // 이웃 프레임 오차가 서로 닮으면(포즈 프로그램이 부드럽게 다듬어서) 불확실성을 키워요
    let num = 0, den = 0; for (let i = 1; i < n; i++) { num += res[i] * res[i - 1]; den += res[i] * res[i]; }
    const rho = den ? Math.max(0, Math.min(0.95, num / den)) : 0;
    const inflate = (1 + rho) / (1 - rho);
    const inv = inverse(XtX);
    const cov = inv ? inv.map(r => r.map(v => v * s2 * inflate)) : null;
    // 한 바퀴 평균 걸린 시간 (dt/dθ 평균)
    const slope = mean(ser.map(s => { const x = u(s.th); return (beta[1] + 2 * beta[2] * x + 3 * beta[3] * x * x) / (span / 2); }));
    return { beta, cov, slope, n, span, rho, resRms: Math.sqrt(s2) };
  }

  /** 맞춘 결과로 각도별 상대 속도 (1 = 평균). use = 쓸 무늬 번호들 */
  function speedAt(fit, th, use) {
    let d = 0;
    for (const m of use) { const a = fit.beta[4 + 2 * (m - 1)], b = fit.beta[5 + 2 * (m - 1)]; d += m * (-a * Math.sin(m * th) + b * Math.cos(m * th)); }
    return fit.slope / (fit.slope + d);
  }
  /** m번째 무늬의 속도 크기(평균 대비, %)와 그 오차 */
  function harmonic(fit, m) {
    const i = 4 + 2 * (m - 1), a = fit.beta[i], b = fit.beta[i + 1];
    const amp = Math.hypot(a, b) * m / fit.slope * 100;  // 속도가 평균에서 ±몇 % 움직이나
    let se = NaN;
    if (fit.cov) { const v = (fit.cov[i][i] + fit.cov[i + 1][i + 1]) / 2; se = Math.sqrt(v) * m / Math.abs(fit.slope) * 100; }
    return { a, b, amp, se, snr: se ? amp / se : 0 };
  }

  /** 자세 각도 한 프레임 */
  function poseAngles(f, side, o, fwd) {
    const g = n => P(f, n, side, o);
    const sh = g('sh'), el = g('el'), wr = g('wr'), hip = g('hip'), kn = g('kn'), an = g('an'), toe = g('toe');
    const ok = (...ps) => ps.every(p => p && p.v > 0.35);
    const a = {};
    a.knee = ok(hip, kn, an) ? ang(hip, kn, an) : NaN;
    a.hip = ok(sh, hip, kn) ? ang(sh, hip, kn) : NaN;
    a.armpit = ok(el, sh, hip) ? ang(el, sh, hip) : NaN;
    a.elbow = ok(sh, el, wr) ? ang(sh, el, wr) : NaN;
    a.ankle = ok(kn, an, toe) ? ang(kn, an, toe) : NaN;
    if (ok(sh, hip)) { // 상체가 땅과 이루는 각도 (0 = 납작, 90 = 꼿꼿)
      const dx = (sh.x - hip.x) * (fwd || 1), dy = hip.y - sh.y;
      a.torso = Math.atan2(dy, Math.abs(dx)) * DEG;
    } else a.torso = NaN;
    return a;
  }

  /** 전체 분석 */
  function analyze(frames, o) {
    o = Object.assign({ factor: 1 }, o);
    frames = frames.filter(f => f && f.lm && f.lm.length >= 33).sort((a, b) => a.t - b.t);
    const out = { frames: frames.length, ok: frames.length >= 10 };
    if (!out.ok) { out.why = '사람을 찾은 장면이 너무 적어요.'; return out; }
    const side = pickSide(frames, o); out.side = side;
    const ck = crank(frames, side, o);
    const fwd = ck ? ck.fwd : facing(frames, side, o);
    out.fwd = fwd;

    // 자세 각도
    const per = frames.map(f => Object.assign({ t: f.t }, poseAngles(f, side, o, fwd)));
    out.per = per;
    const keys = ['knee', 'hip', 'armpit', 'elbow', 'ankle', 'torso'];
    const visOk = keys.map(k => per.filter(p => Number.isFinite(p[k])).length / per.length);
    out.poseCover = mean(visOk);

    const real = t => (t - frames[0].t) / o.factor;
    let cyc = null;
    if (ck) {
      const ser = ck.ser.map(s => Object.assign({ tr: real(s.t) }, s));
      out.crank = { kind: ck.kind, circle: ck.circle, ser };
      const revs = (ser[ser.length - 1].th - ser[0].th) / TAU;
      out.revs = revs;
      out.framesPerRev = ser.length / Math.max(revs, 1e-9);
      const dur = ser[ser.length - 1].tr - ser[0].tr;
      out.rpm = dur > 0 ? revs / dur * 60 : NaN;
      // 바퀴마다 나누기 (12시를 지날 때)
      const thAt = new Map(); ser.forEach(s => thAt.set(s.t, s.th));
      cyc = t => { const th = thAt.get(t); return th == null ? null : Math.floor(th / TAU); };
      // 바퀴별 걸린 시간 → 케이던스 고른 정도
      const tops = [];
      let kmax = Math.floor(ser[0].th / TAU);
      for (let i = 1; i < ser.length; i++) {
        const k0 = Math.floor(ser[i - 1].th / TAU), k1 = Math.floor(ser[i].th / TAU);
        if (k1 > k0 && k1 > kmax) { // 흔들려서 12시를 왔다 갔다 해도 한 번만 세요
          kmax = k1; const th = k1 * TAU, f = (th - ser[i - 1].th) / (ser[i].th - ser[i - 1].th); tops.push(ser[i - 1].tr + f * (ser[i].tr - ser[i - 1].tr)); }
      }
      const periods = tops.slice(1).map((t, i) => t - tops[i]);
      out.periods = periods;
      out.cadCv = periods.length >= 2 ? Math.sqrt(mean(periods.map(p => (p - mean(periods)) ** 2))) / mean(periods) : NaN;

      const fit = timingFit(ser);
      if (fit) {
        out.fit = fit;
        const h = [1, 2, 3].map(m => harmonic(fit, m));
        out.h = h;
        // 그래프: 2·3번째 무늬만 (1번째는 발 각도 때문에 틀어지기 쉬워요)
        const use = [2, 3], N = 72;
        const prof = []; for (let i = 0; i < N; i++) { const th = i / N * TAU; prof.push({ th, s: speedAt(fit, th, use) }); }
        out.profile = prof;
        const smax = Math.max(...prof.map(p => p.s)), smin = Math.min(...prof.map(p => p.s));
        out.smooth = smin / smax * 100;                 // 페달 고르기(%)
        out.swing = (smax - smin) * 100;                // 속도 흔들림(%) (위아래 차이)
        // 힘(가속) 무늬: α ∝ s·ds/dθ
        out.push = prof.map((p, i) => { const a = prof[(i + 1) % N].s, b = prof[(i + N - 1) % N].s; return p.s * (a - b) / (2 * TAU / N); });
        // 2번째 무늬로 '어디서 힘이 빠지나'
        const h2 = h[1];
        // 시간 무늬 t ~ a cos2θ + b sin2θ → 속도가 가장 느린 각도 = dt/dθ 최대
        const slowAt = (Math.atan2(h2.a * -1, h2.b) / 2 + TAU) % Math.PI; // dt/dθ ∝ -a sin2θ + b cos2θ 최대 각도
        out.slowAt = slowAt;
        // 힘이 가장 약한 곳 = 속도가 줄어드는 한가운데 ≈ 가장 느린 곳보다 45° 앞
        let weakAt = (slowAt - Math.PI / 4 + TAU) % Math.PI;
        out.weakAt = weakAt;
        // 반으로 나눠 맞춰서 앞뒤가 같은 무늬인지
        if (revs >= 4) {
          const mid = ser[0].th + (ser[ser.length - 1].th - ser[0].th) / 2;
          const A = timingFit(ser.filter(s => s.th <= mid)), B = timingFit(ser.filter(s => s.th > mid));
          if (A && B) {
            const ha = harmonic(A, 2), hb = harmonic(B, 2);
            const pa = Math.atan2(ha.b, ha.a) / 2, pb = Math.atan2(hb.b, hb.a) / 2;
            let dp = Math.abs(pa - pb) % Math.PI; if (dp > Math.PI / 2) dp = Math.PI - dp;
            out.halves = { ampA: ha.amp, ampB: hb.amp, phaseDiff: dp * DEG };
          }
        }
      }
    }

    // 자세 대표값: 바퀴마다 가장 큰·작은 값의 가운데, 바퀴를 모르면 상위·하위 5%
    const byCycle = (k, fn) => {
      if (!cyc) return NaN;
      const g = new Map();
      for (const p of per) { const c = cyc(p.t); if (c == null || !Number.isFinite(p[k])) continue; if (!g.has(c)) g.set(c, []); g.get(c).push(p[k]); }
      const vals = [...g.values()].filter(a => a.length >= 6).map(fn);
      return vals.length >= 2 ? median(vals) : NaN;
    };
    const col = k => per.map(p => p[k]);
    const pick = (k, fn, q) => { const v = byCycle(k, fn); return Number.isFinite(v) ? v : pct(col(k), q); };
    out.pose = {
      kneeMax: pick('knee', a => Math.max(...a), 0.95),
      kneeMin: pick('knee', a => Math.min(...a), 0.05),
      hipMin: pick('hip', a => Math.min(...a), 0.05),
      torso: median(col('torso')),
      armpit: median(col('armpit')),
      elbow: median(col('elbow')),
      ankleRange: (() => { const v = byCycle('ankle', a => Math.max(...a) - Math.min(...a)); return Number.isFinite(v) ? v : pct(col('ankle'), 0.95) - pct(col('ankle'), 0.05); })()
    };
    // 발목 긁기: 뒤쪽(7~8시)에서 발끝이 앞쪽(2~3시)보다 더 내려가나 (발목 각도가 크면 발끝이 내려간 것)
    if (out.crank) {
      const thOf = new Map(out.crank.ser.map(s => [s.t, ((s.th % TAU) + TAU) % TAU]));
      const front = [], back = [];
      for (const p of per) {
        const th = thOf.get(p.t); if (th == null || !Number.isFinite(p.ankle)) continue;
        const d = th * DEG;
        if (d >= 60 && d <= 110) front.push(p.ankle); else if (d >= 200 && d <= 250) back.push(p.ankle);
      }
      out.ankling = front.length >= 5 && back.length >= 5 ? median(back) - median(front) : NaN;
    }

    // 흔들림: 한 바퀴 동안 골반·어깨가 위아래로 움직인 폭 (허벅지 길이 대비 %)
    const thigh = median(frames.map(f => { const h = P(f, 'hip', side, o), k = P(f, 'kn', side, o); return h && k && h.v > 0.35 && k.v > 0.35 ? Math.hypot(h.x - k.x, h.y - k.y) : NaN; }));
    out.thigh = thigh;
    const ys = n => frames.map(f => { const p = P(f, n, side, o); return { t: f.t, y: p && p.v > 0.35 ? p.y : NaN }; });
    const sm = (x, k) => x.map((_, i) => { let a = 0, c = 0; for (let j = i - k; j <= i + k; j++) if (j >= 0 && j < x.length) { a += x[j]; c++; } return a / c; });
    const sway = n => {
      const a = ys(n);
      if (!(thigh > 0)) return NaN;
      if (cyc) {
        const g = new Map();
        for (const q of a) { const c = cyc(q.t); if (c == null || !Number.isFinite(q.y)) continue; if (!g.has(c)) g.set(c, []); g.get(c).push(q.y); }
        // 점 흔들림(측정 잡음)을 줄이려고 살짝 고르게 한 뒤, 위아래 5%씩 빼고 폭을 재요
        const v = [...g.values()].filter(x => x.length >= 6).map(x => { const m = sm(x, Math.max(1, Math.round(x.length / 24))); return pct(m, 0.95) - pct(m, 0.05); });
        if (v.length >= 2) return median(v) / thigh * 100;
      }
      const y = a.map(q => q.y); return (pct(y, 0.95) - pct(y, 0.05)) / thigh * 100;
    };
    out.sway = { hip: sway('hip'), sh: sway('sh') };
    out.kneeRep = (() => {
      if (!cyc) return NaN;
      const g = new Map();
      for (const q of per) { const c = cyc(q.t); if (c == null || !Number.isFinite(q.knee)) continue; if (!g.has(c)) g.set(c, []); g.get(c).push(q.knee); }
      const v = [...g.values()].filter(x => x.length >= 6).map(x => Math.max(...x));
      if (v.length < 3) return NaN;
      const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2)));
    })();
    out.shin = median(frames.map(f => { const k = P(f, 'kn', side, o), a = P(f, 'an', side, o); return k && a && k.v > 0.35 && a.v > 0.35 ? Math.hypot(k.x - a.x, k.y - a.y) : NaN; }));
    out.fit = crankFit(out, o);
    out.reliability = reliability(out, frames, side, o);
    out.verdict = verdict(out);
    out.grade = grade(out);
    return out;
  }

  /** 믿을 만한 정도: 항목마다 0~1, 이유와 함께 */
  function reliability(r, frames, side, o) {
    const items = [];
    const add = (key, score, good, text) => items.push({ key, score: clamp01(score), good, text });
    // 자세
    const pv = mean(frames.map(f => mean(['sh', 'hip', 'kn', 'an'].map(n => vis(P(f, n, side, o))))));
    const pose = clamp01(lerp(pv, 0.4, 0.85, 0, 1) * lerp(r.poseCover, 0.3, 0.8, 0.3, 1));
    // 페달 구간
    if (!r.crank) {
      add('circle', 0, false, '발이 그리는 원을 찾지 못했어요. 평로라에 세운 자전거를 옆에서, 페달이 한 바퀴 넘게 돌게 찍어야 해요.');
      return { pose, phase: 0, items, level: 'low' };
    }
    const fpr = r.framesPerRev;
    add('fps', lerp(fpr, 15, 80, 0, 1), fpr >= 60, `한 바퀴에 ${Math.round(fpr)}장 (크랭크가 장마다 ${(360 / fpr).toFixed(1)}°씩 돌아요)`);
    add('revs', lerp(r.revs, 2, 8, 0.2, 1), r.revs >= 6, `${r.revs.toFixed(1)}바퀴 분석 (6바퀴 넘으면 좋아요)`);
    const rel = r.crank.circle.rel;
    add('circle', lerp(rel, 0.25, 0.06, 0, 1), rel <= 0.1, `발이 그린 원이 ${rel <= 0.1 ? '깔끔해요' : rel <= 0.18 ? '조금 흔들려요' : '많이 흔들려요'} (원에서 벗어난 정도 ${(rel * 100).toFixed(0)}%)`);
    const fv = mean(r.crank.ser.map(s => s.v));
    add('foot', lerp(fv, 0.4, 0.85, 0, 1), fv >= 0.7, `발 인식 ${Math.round(fv * 100)}%${r.crank.kind === 'ankle' ? ' · 발끝이 잘 안 보여서 발목으로 셌어요' : ''}${o.bb ? ' · 크랭크 가운데를 직접 찍었어요' : ''}`);
    if (Number.isFinite(r.cadCv)) add('cad', lerp(r.cadCv, 0.15, 0.04, 0.2, 1), r.cadCv <= 0.06, `케이던스 ${r.cadCv <= 0.06 ? '일정해요' : '바퀴마다 달라요'} (±${(r.cadCv * 100).toFixed(0)}%)`);
    if (r.h) {
      const h2 = r.h[1];
      const sig = h2.snr >= TH.snr || h2.se * 2 <= TH.precise;
      add('noise', h2.snr >= TH.snr ? lerp(h2.snr, TH.snr, 6, 0.5, 1) : lerp(h2.se * 2, TH.precise * 2, TH.precise, 0.1, 0.8), sig,
        `속도 무늬 오차 ±${(h2.se * 2).toFixed(1)}% (무늬 크기 ${(h2.amp * 2).toFixed(1)}%)`);
      if (r.halves) {
        const same = r.halves.phaseDiff <= 30 || h2.amp * 2 < TH.swingSmall;
        add('halves', same ? 1 : lerp(r.halves.phaseDiff, 60, 30, 0.1, 0.8), same, `앞쪽 절반과 뒤쪽 절반이 ${same ? '같은 무늬예요' : '다른 무늬예요'}`);
      }
    } else add('noise', 0, false, '바퀴 수가 모자라 속도 무늬를 못 구했어요 (1.5바퀴 넘게 필요해요).');
    const sc = items.map(i => i.score);
    const phase = Math.min(Math.pow(sc.reduce((a, b) => a * Math.max(b, 0.01), 1), 1 / sc.length), Math.min(...sc) + 0.35);
    const level = phase >= 0.7 ? 'high' : phase >= 0.45 ? 'mid' : 'low';
    return { pose, phase, items, level };
  }

  /** 크랭크가 다리 길이에 맞나: 영상 속 비율 + 몸이 보내는 신호 (12시 무릎, 골반·상체 들썩임) */
  function crankFit(r, o) {
    const crankPx = r.crank && r.crank.circle ? r.crank.circle.r : NaN;
    const legPx = r.thigh + r.shin;
    const ratioV = crankPx / legPx * 100;                                   // 영상으로 잰 비율
    const crankMm = o.crankMm > 0 ? o.crankMm : NaN, heightCm = o.heightCm > 0 ? o.heightCm : NaN;
    const legMmH = heightCm * 10 * FIT.legPerH;                             // 키로 어림한 다리 길이
    const ratioH = crankMm / legMmH * 100;                                  // 숫자로 잰 비율
    const legMmV = crankMm / crankPx * legPx;                               // 영상 속 다리를 크랭크 길이로 잰 것
    const ratio = Number.isFinite(ratioV) ? ratioV : ratioH;
    const legMm = Number.isFinite(legMmV) ? legMmV : legMmH;
    const signs = [];
    if (r.pose && r.pose.kneeMin < FIT.kneeTop) signs.push({ key: 'kneeTop', text: `12시에서 무릎이 ${Math.round(r.pose.kneeMin)}°까지 굽어요 (${FIT.kneeTop}°보다 작으면 위에서 다리가 많이 접혀요)` });
    if (r.sway && r.sway.hip > STD.hipSway.ok) signs.push({ key: 'hip', text: `골반이 한 바퀴에 허벅지 길이의 ${r.sway.hip.toFixed(1)}%만큼 들썩여요` });
    if (r.sway && r.sway.sh > STD.shSway.ok) signs.push({ key: 'sh', text: `상체가 한 바퀴에 허벅지 길이의 ${r.sway.sh.toFixed(1)}%만큼 출렁여요` });
    let key;
    if (!Number.isFinite(ratio)) key = signs.length ? 'signsOnly' : 'unknown';
    else if (ratio > FIT.long) key = signs.length ? 'long' : 'longOk';
    else if (ratio > FIT.good[1]) key = signs.length ? 'bitLong' : 'bitLongOk';
    else if (ratio < FIT.short) key = 'short';
    else key = signs.length ? 'okSigns' : 'ok';
    const TITLE = {
      long: '크랭크가 다리에 비해 길어 보여요', longOk: '크랭크가 긴 편이지만 몸은 잘 따라가요',
      bitLong: '크랭크가 조금 길고, 몸이 힘들어하는 신호가 있어요', bitLongOk: '크랭크가 조금 긴 편이에요',
      short: '크랭크가 다리에 비해 짧은 편이에요', okSigns: '크랭크 길이는 맞는데, 몸이 힘들어하는 신호가 있어요',
      ok: '크랭크 길이가 다리에 잘 맞아 보여요', signsOnly: '크랭크 길이는 못 쟀지만, 몸이 힘들어하는 신호가 있어요',
      unknown: '크랭크 길이를 재지 못했어요'
    };
    // 다리에 맞는 크랭크 범위 (mm)
    const suggest = Number.isFinite(legMm) ? [Math.round(legMm * 0.21 / 2.5) * 2.5, Math.round(legMm * FIT.good[1] / 100 / 2.5) * 2.5] : null;
    return { key, title: TITLE[key], ratio, ratioV, ratioH, legMm, crankMm, heightCm, signs, suggest, fromBB: !!o.bb };
  }

  /** 대세 기준으로 항목마다 좋아요·보통이에요·고쳐 봐요, 그리고 100점 만점 점수 */
  function grade(r) {
    const lv = (k, v) => {
      const c = STD[k];
      if (!Number.isFinite(v)) return null;
      if (c.low) return v <= c.good ? 'good' : v <= c.ok ? 'ok' : 'fix';
      const inR = (x, g) => x >= g[0] && x <= g[1];
      return inR(v, c.good) ? 'good' : inR(v, c.ok) ? 'ok' : 'fix';
    };
    const rel = r.reliability || { level: 'low', pose: 0 };
    const phaseOk = r.h && rel.level !== 'low' && (r.h[1].snr >= TH.snr || r.h[1].se * 2 <= TH.precise);
    const vals = {
      swing: phaseOk ? r.swing : NaN,
      hipSway: r.sway ? r.sway.hip : NaN,
      shSway: r.sway ? r.sway.sh : NaN,
      kneeRep: r.kneeRep,
      kneeMax: r.pose ? r.pose.kneeMax : NaN,
      ankle: r.pose ? r.pose.ankleRange : NaN
    };
    const items = [];
    let sw = 0, sp = 0;
    for (const k of Object.keys(STD)) {
      const level = lv(k, vals[k]);
      items.push({ key: k, name: STD[k].name, value: vals[k], unit: STD[k].unit, level, std: STD[k] });
      if (level) { sw += STD[k].w; sp += STD[k].w * PTS[level]; }
    }
    const counted = items.filter(i => i.level).length;
    const score = counted >= 3 ? Math.round(sp / sw) : NaN;
    const fix = items.filter(i => i.level === 'fix').map(i => i.key);
    return { items, score, fix, counted };
  }

  /** 시계 숫자 (영상에서 보이는 그대로). th: 0 = 12시, 앞쪽으로 커짐 */
  function clockHour(th, fwd) {
    let h = ((th / TAU) * 12) % 12; if (h < 0) h += 12;
    if (fwd < 0) h = (12 - h) % 12;
    const r = Math.round(h); return r === 0 ? 12 : r;
  }

  /** 판정 문장 */
  function verdict(r) {
    const front = r.fwd < 0 ? 9 : 3;
    const v = { front, key: 'unknown', title: '', lines: [] };
    if (!r.h) { v.title = '360도 힘 지도는 그리지 못했어요'; v.lines.push('크랭크가 도는 모습이 충분히 안 잡혔어요. 옆에서 발과 페달이 잘 보이게, 6바퀴 넘게 슬로모션으로 찍어 주세요.'); return v; }
    const h2 = r.h[1], swing = r.swing;
    const lowRel = r.reliability.level === 'low';
    if (h2.snr < TH.snr) {
      if (h2.se * 2 <= TH.precise && !lowRel) {
        v.key = 'even';
        v.title = '한 바퀴 내내 비교적 고르게 돌아요';
        v.lines.push(`12시·6시 근처에서도 크랭크가 거의 느려지지 않아요 (흔들림 ${swing.toFixed(1)}%).`);
      } else {
        v.key = 'unknown';
        v.title = '차이가 작아서 판단하기 어려워요';
        v.lines.push('흔들림이 측정 오차보다 작아요. 더 밝은 곳에서, 더 가까이, 더 많은 바퀴를 찍으면 나아져요.');
      }
      return v;
    }
    // 힘이 가장 약한 곳이 12시·6시(0°/180°) 근처인가
    let d = r.weakAt % Math.PI; if (d > Math.PI / 2) d = Math.PI - d;
    const nearDead = d * DEG <= 40;
    const wh = clockHour(r.weakAt, r.fwd), wh2 = clockHour(r.weakAt + Math.PI, r.fwd);
    if (nearDead) {
      if (swing >= TH.swingBig) { v.key = 'push'; v.title = `주로 아래로 밀 때만 힘이 들어가요 (12시→${front}시→6시)`; }
      else if (swing >= TH.swingSmall) { v.key = 'mostlyPush'; v.title = `아래로 밀 때 힘이 몰리고, 12시·6시에서 힘이 빠져요`; }
      else { v.key = 'evenish'; v.title = '거의 고르게 돌지만, 12시·6시에서 조금 느려져요'; }
      v.lines.push(`크랭크는 ${wh}시·${wh2}시 근처에서 가장 힘이 빠지고, 그 뒤 ${clockHour(r.slowAt, r.fwd)}시쯤 가장 느려요 (흔들림 ${swing.toFixed(1)}%).`);
      if (v.key !== 'evenish') v.lines.push(`위에서 앞으로 밀어 주고(11시→1시), 아래에서 뒤로 긁어 주면(5시→7시) 이 구간이 채워져요. ${front === 9 ? '이 영상은 자전거가 왼쪽으로 가서 앞쪽이 9시예요.' : ''}`.trim());
    } else {
      v.key = 'odd';
      v.title = `힘이 ${wh}시·${wh2}시 근처에서 빠져요`;
      v.lines.push('보통은 12시·6시에서 힘이 빠지는데 이 영상은 달라요. 끌어올리기를 세게 쓰거나, 발 인식이 흔들린 거예요. 다시 찍어서 같은 무늬가 나오는지 봐 주세요.');
    }
    if (Number.isFinite(r.ankling)) {
      if (r.ankling >= 6) v.lines.push(`6시 지나 뒤로 갈 때 발끝을 내려 긁는 동작이 보여요 (발목 ${r.ankling.toFixed(0)}° 더 펴짐, 참고만).`);
      else if (r.ankling <= 0) v.lines.push('6시 지나 뒤로 갈 때 발끝을 내리는 동작은 거의 안 보여요 (참고만).');
    }
    return v;
  }

  const api = { analyze, grade, STD, FIT, crankFit, fitCircle, timingFit, speedAt, harmonic, clockHour, poseAngles, pickSide, facing, pedalPoint, crank, ang, TH, REF, J, TAU };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DaeseForm = api;
})(typeof window !== 'undefined' ? window : globalThis);
