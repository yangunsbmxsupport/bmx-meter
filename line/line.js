// 대세 라인 그리기: 경기장을 위에서 본 그림에 손가락으로 주행 라인을 그리면, 그 라인대로 탔을 때 시간을 계산해요.
// 트랙 모양은 대회 기록 크기에 맞춘 그림이에요 (실제 경기장 도면이 아니라 대략이에요).
// 계산은 간단한 물리예요: 페달로 빨라지고, 공기·흙 저항으로 느려지고, 코너는 반지름이 작을수록·버름이 낮을수록 느리게 돌아야 해요.
// 버름은 바깥(높은 쪽)으로 갈수록 더 많이 기울어 있어서 빨리 돌 수 있지만, 길이가 길어져요. 풀밭으로 나가면 확 느려져요.
// 이 파일 앞부분(엔진·그리기)은 브라우저 밖(노드)에서도 돌아가서 시험할 수 있어요. 화면 부분은 맨 아래에 있어요.
(function (root) {
  'use strict';
  const DS = 0.5;                 // 계산 간격 (m)
  const G = 9.81, MU = 0.5;       // 흙 트랙 마찰
  const BANK_IN = 2, BANK_OUT = 40;   // 버름 기울기 (도): 안쪽 낮은 곳 → 바깥 높은 곳 (그릇처럼 바깥으로 갈수록 확 가팔라져요)
  const RAMP = 6;                 // 코너 앞뒤로 버름이 시작·끝나는 길이 (m)
  const POW = 16, AMAX = 4, DRAG = 0.006, ROLL = 0.12, BRAKE = 5, HILL_A = 3.2;
  const GRASS_V = 3.5;
  const BERM_H = 1.6;             // 버름 맨 위 높이 (m). 높이 들어가면 속도를 높이로 바꿔 뒀다가, 내려오면서 다시 빨라져요 (하이-로우)
  const JUMP_LOSS = 1.6;          // 점프를 비스듬히 넘으면 느려져요 (곧게 넘어야 빨라요)            // 풀밭에서 낼 수 있는 속도 (m/s)

  // ---------- 경기장 ----------
  // hill: 출발 언덕, S: 직선(점프 위치들), T: 코너(각도, 반지름). hw = 트랙 반폭(m)
  // target = 추천 라인 기록(초). 우리 팀 대회 기록 크기에 맞췄어요 (강화가 가장 길고, 양양·세종은 조금 짧아요)
  const TRACKS = [
    { id: 'gh', name: '강화', note: '긴 트랙', target: 40.5, segs: [
      ['hill', 14, 5], ['S', 66, 5, [18, 32, 48]], ['T', 180, 9.5, 4.2], ['S', 70, 4, [10, 22, 34, 46, 58]],
      ['T', -180, 9, 4.2], ['S', 66, 4, [12, 26, 42, 54]], ['T', 180, 10, 4.2], ['S', 58, 4, [16, 34]]] },
    { id: 'yy', name: '양양', note: '두 번 꺾임', target: 36.5, segs: [
      ['hill', 12, 5], ['S', 56, 5, [16, 30, 42]], ['T', 180, 8.5, 4.2], ['S', 58, 4, [10, 21, 32, 44]],
      ['T', -90, 10, 4.2], ['S', 14, 4], ['T', -90, 10, 4.2], ['S', 52, 4, [10, 24, 38]], ['T', 180, 9, 4.2], ['S', 46, 4, [14, 28]]] },
    { id: 'sj', name: '세종', note: '비스듬한 직선', target: 36, segs: [
      ['hill', 12, 5], ['S', 54, 5, [16, 30, 42]], ['T', 150, 10, 4.2], ['S', 60, 4, [10, 22, 34, 46]],
      ['T', -150, 10, 4.2], ['S', 52, 4, [12, 24, 38]], ['T', 180, 9, 4.2], ['S', 44, 4, [14, 28]]] },
    { id: 'wd', name: '해외', note: '세계 대회 느낌', target: 42, hillA: 4.2, segs: [
      ['hill', 18, 5], ['S', 70, 5, [16, 28, 42, 56]], ['T', 180, 10, 4.4], ['S', 72, 4.2, [8, 17, 26, 35, 44, 56]],
      ['T', -180, 10, 4.4], ['S', 64, 4.2, [10, 20, 30, 44]], ['T', 90, 10, 4.4], ['S', 14, 4.2], ['T', 90, 10, 4.4], ['S', 56, 4.2, [14, 30]]] }
  ];

  /** 트랙 중심선을 0.5m마다 점으로 만들어요 */
  function build(def) {
    const X = [], Y = [], H = [], W = [], B = [], TS = [], TI = [], J = [], HL = [], R = [];
    let x = 0, y = 0, h = 0, turn = 0;
    const push = (w, hill, ts, ti, rad) => { X.push(x); Y.push(y); H.push(h); W.push(w); B.push(ti >= 0 ? 1 : 0); TS.push(ts); TI.push(ti); J.push(0); HL.push(hill); R.push(rad); };
    const turns = [];
    let prevW = def.segs[0][2];
    for (const sg of def.segs) {
      if (sg[0] === 'T') {
        const ang = sg[1] * Math.PI / 180, rad = sg[2], len = Math.abs(ang) * rad, n = Math.max(1, Math.round(len / DS)), sgn = Math.sign(ang);
        const w0 = prevW, w1 = sg[3], start = X.length;
        for (let i = 0; i < n; i++) {
          const k = (i + 0.5) / n;
          h += ang / n;
          x += Math.cos(h - ang / n / 2) * len / n; y += Math.sin(h - ang / n / 2) * len / n;
          push(w0 + (w1 - w0) * Math.min(1, k * 4), 0, sgn, turn, rad);
        }
        turns.push({ i0: start, i1: X.length - 1, sgn, rad, deg: Math.abs(sg[1]) });
        turn++; prevW = w1;
      } else {
        const len = sg[1], n = Math.round(len / DS), w1 = sg[2], hill = sg[0] === 'hill' ? 1 : 0, start = X.length;
        for (let i = 0; i < n; i++) {
          x += Math.cos(h) * DS; y += Math.sin(h) * DS;
          push(prevW + (w1 - prevW) * Math.min(1, (i + 1) / 16), hill, 0, -1, 0);
        }
        (sg[3] || []).forEach(p => { const k = start + Math.round(p / DS); if (k < X.length) J[k] = 1; });
        prevW = w1;
      }
    }
    // 코너 앞뒤로 버름이 조금씩 생기고 사라져요
    const nR = Math.round(RAMP / DS);
    turns.forEach((t, ti) => {
      for (let k = 1; k <= nR; k++) {
        const f = 1 - k / (nR + 1);
        for (const i of [t.i0 - k, t.i1 + k]) if (i >= 0 && i < X.length && TI[i] < 0 && B[i] < f) { B[i] = f; TS[i] = t.sgn; TI[i] = ti; R[i] = t.rad; }
      }
    });
    const n = X.length, S = X.map((_, i) => i * DS);
    // 모양 크기
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) { const w = W[i] + 6; x0 = Math.min(x0, X[i] - w); y0 = Math.min(y0, Y[i] - w); x1 = Math.max(x1, X[i] + w); y1 = Math.max(y1, Y[i] + w); }
    const hillEnd = HL.lastIndexOf(1) + 1;
    const JC = new Int32Array(n + 1); for (let i = 0; i < n; i++) JC[i + 1] = JC[i] + J[i];
    return { def, id: def.id, name: def.name, X, Y, H, W, B, TS, TI, J, HL, R, S, n, L: (n - 1) * DS, turns, hillEnd, JC, box: [x0, y0, x1, y1] };
  }

  const nx = h => -Math.sin(h), ny = h => Math.cos(h);
  /** 버름 기울기(라디안). d = 중심선에서 왼쪽(+)으로 떨어진 거리 */
  function bankAt(T, i, d) {
    if (!T.B[i]) return 0;
    const w = T.W[i], u = Math.max(0, Math.min(1, (w - T.TS[i] * d) / (2 * w)));   // 0 = 안쪽, 1 = 바깥쪽
    return T.B[i] * (BANK_IN + (BANK_OUT - BANK_IN) * u * u) * Math.PI / 180;
  }
  /** 버름 높이 (m): 바깥(높은 쪽)일수록 높아요 */
  const heightAt = (T, i, d) => { if (!T.B[i]) return 0; const u = Math.max(0, Math.min(1, (T.W[i] - T.TS[i] * d) / (2 * T.W[i]))); return T.B[i] * BERM_H * u * u; };
  const outside = (T, i, d) => Math.max(0, Math.min(1, (T.W[i] - T.TS[i] * d) / (2 * T.W[i])));

  /** 점을 트랙 위로 옮겨 봐요: 가장 가까운 중심선 점과 옆으로 떨어진 거리 */
  function project(T, x, y, from, to) {
    let best = -1, bd = 1e18;
    from = Math.max(0, from | 0); to = Math.min(T.n - 1, to == null ? T.n - 1 : to | 0);
    for (let i = from; i <= to; i++) { const dx = x - T.X[i], dy = y - T.Y[i], q = dx * dx + dy * dy; if (q < bd) { bd = q; best = i; } }
    const dx = x - T.X[best], dy = y - T.Y[best];
    return { i: best, d: dx * nx(T.H[best]) + dy * ny(T.H[best]), dist: Math.sqrt(bd) };
  }

  /** 세 점으로 지나는 원의 반지름 */
  function radius(ax, ay, bx, by, cx, cy) {
    const a = Math.hypot(bx - cx, by - cy), b = Math.hypot(ax - cx, ay - cy), c = Math.hypot(ax - bx, ay - by);
    const cr = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    return cr < 1e-6 ? 1e6 : a * b * c / (2 * cr);
  }

  /**
   * 라인 하나를 달려 봐요. P = [{x, y, i(트랙 점), d, off}] (대략 0.5m 간격)
   * 돌려주는 값: { t: 걸린 시간(초, 모델 그대로), v: 점마다 속도, tt: 점마다 그때까지 시간, len }
   */
  function ride(T, P) {
    const n = P.length, cap = new Float64Array(n), ds = new Float64Array(n), v = new Float64Array(n), K = 6;
    const hz = new Float64Array(n), jl = new Float64Array(n);
    for (let k = 1; k < n; k++) ds[k] = Math.max(0.05, Math.hypot(P[k].x - P[k - 1].x, P[k].y - P[k - 1].y));
    for (let k = 0; k < n; k++) {
      const p = P[k]; hz[k] = p.off ? 0 : heightAt(T, p.i, p.d);
      // 점프를 넘는 곳: 트랙 방향과 내 라인 방향이 얼마나 다른지
      const a0 = k ? P[k - 1].i : -1;
      if (!p.off && k && p.i > a0 && T.JC[p.i + 1] - T.JC[a0 + 1] > 0) {
        const a = P[Math.max(0, k - 3)], c = P[Math.min(n - 1, k + 3)], hd = T.H[p.i];
        const L = Math.hypot(c.x - a.x, c.y - a.y) || 1, cs = ((c.x - a.x) * Math.cos(hd) + (c.y - a.y) * Math.sin(hd)) / L;
        jl[k] = Math.max(0.55, 1 - JUMP_LOSS * (1 - Math.max(0, cs)));
      }
    }
    for (let k = 0; k < n; k++) {
      const p = P[k];
      if (p.off) { cap[k] = GRASS_V; continue; }
      const a = P[Math.max(0, k - K)], c = P[Math.min(n - 1, k + K)];
      const r = (k - K < 0 || k + K >= n) ? 1e6 : radius(a.x, a.y, p.x, p.y, c.x, c.y);
      const th = bankAt(T, p.i, p.d), s = Math.sin(th), co = Math.cos(th);
      cap[k] = Math.min(25, Math.sqrt(G * r * (s + MU * co) / Math.max(0.05, co - MU * s)));
    }
    const hillA = T.def.hillA || HILL_A;
    v[0] = 0;
    for (let k = 1; k < n; k++) {
      const p = P[k - 1], u = Math.max(v[k - 1], 1);
      let a = Math.min(AMAX, POW / u) - DRAG * v[k - 1] * v[k - 1] - ROLL;
      if (T.HL[p.i] && !p.off) a += hillA;
      if (p.off) a = Math.min(a, 0.8);
      v[k] = Math.min(cap[k], Math.sqrt(Math.max(0, v[k - 1] * v[k - 1] + 2 * a * ds[k] - 2 * G * (hz[k] - hz[k - 1]))));
      if (jl[k]) v[k] *= jl[k];
    }
    for (let k = n - 2; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(Math.max(0, v[k + 1] * v[k + 1] + 2 * BRAKE * ds[k + 1] + 2 * G * (hz[k + 1] - hz[k]))));
    const tt = new Float64Array(n); let len = 0;
    for (let k = 1; k < n; k++) { const avg = (v[k] + v[k - 1]) / 2; tt[k] = tt[k - 1] + ds[k] / Math.max(0.4, avg); len += ds[k]; }
    return { t: tt[n - 1], v, tt, len };
  }

  // ---------- 추천 라인 (가장 빠른 라인 찾기) ----------
  const CTRL = 4;   // 4m마다 조절점
  function lineFrom(T, c) {
    // 조절점 사이를 부드럽게 이어서 중심선 점마다 옆으로 얼마나 갈지 정해요
    const m = c.length, P = new Array(T.n), d = new Float64Array(T.n), step = CTRL / DS;
    for (let i = 0; i < T.n; i++) {
      const f = i / step, j = Math.min(m - 2, Math.floor(f)), t = Math.min(1, f - j);
      const p0 = c[Math.max(0, j - 1)], p1 = c[j], p2 = c[j + 1], p3 = c[Math.min(m - 1, j + 2)];
      const t2 = t * t, t3 = t2 * t;
      d[i] = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    for (let i = 0; i < T.n; i++) {
      const lim = T.W[i] - 0.6, dd = Math.max(-lim, Math.min(lim, d[i])), h = T.H[i];
      P[i] = { x: T.X[i] + nx(h) * dd, y: T.Y[i] + ny(h) * dd, i, d: dd, off: false };
    }
    return P;
  }
  /**
   * BMX 라인 모양을 숫자 몇 개로 만들어요 (인에서 아웃): 코너마다 [들어갈 때 안쪽 정도, 나올 때 바깥 정도, 바깥으로 벌리기 시작하는 곳, 벌리는 길이]
   * 직선에서는 앞 코너에서 나온 쪽을 지키다가 다음 코너 안쪽으로 부드럽게 옮겨요 (점프는 곧게 넘어요)
   */
  /** 같은 쪽으로 도는 코너 사이 직선이 짧으면 (양양 2·3번처럼) 하나의 큰 코너로 타요 */
  function groups(T) {
    const g = [];
    for (const t of T.turns) {
      const last = g[g.length - 1];
      if (last && last.sgn === t.sgn && (t.i0 - last.i1) * DS < 20) last.i1 = t.i1;
      else g.push({ i0: t.i0, i1: t.i1, sgn: t.sgn });
    }
    return g;
  }
  function bmxLine(T, prm) {
    const TG = T.groups || (T.groups = groups(T));
    const m = Math.ceil(T.L / CTRL) + 2, c = new Float64Array(m), lim = 4.6, nt = TG.length;
    const ss = x => x * x * (3 - 2 * x), cl = x => Math.max(0, Math.min(1, x));
    for (let q = 0; q < m; q++) {
      const i = Math.min(T.n - 1, q * CTRL / DS);
      let tk = 0; while (tk < nt && i > TG[tk].i1) tk++;
      if (tk >= nt) { const t = TG[nt - 1]; c[q] = -t.sgn * lim * prm[nt - 1][1]; continue; }   // 마지막 직선: 나온 쪽 그대로 결승까지
      const t = TG[tk], [inn, out, at, len] = prm[tk], entry = t.sgn * lim * inn;
      if (i < t.i0) {
        const prev = TG[tk - 1], from = prev ? -prev.sgn * lim * prm[tk - 1][1] : entry;
        const a = prev ? prev.i1 : T.hillEnd, f = cl((i - a) / Math.max(1, t.i0 - a));
        c[q] = from + (entry - from) * ss(f);
      } else {
        const f = (i - t.i0) / Math.max(1, t.i1 - t.i0), g = cl((f - at) / len);
        c[q] = entry + (-t.sgn * lim * out - entry) * ss(g);
      }
    }
    return c;
  }
  /** 가장 빠른 BMX 라인을 조금씩 찾아요. 한 번 부를 때마다 조금 하고, 다 찾으면 done = true */
  function solver(T) {
    const TG = T.groups || (T.groups = groups(T)), nt = TG.length, LO = [0.2, 0.2, 0, 0.15], HI = [0.6, 0.6, 0.85, 1];
    const prm = TG.map(() => [0.5, 0.5, 0.3, 0.6]);
    let c = bmxLine(T, prm), best = ride(T, lineFrom(T, c)).t;
    // 먼저 여러 모양을 모든 코너에 똑같이 써 보고 가장 빠른 것에서 시작해요
    for (const hi of [0.3, 0.45, 0.6]) for (const lo of [0.3, 0.45, 0.6]) for (const at of [0, 0.3, 0.6]) for (const len of [0.3, 0.6, 1]) {
      const p = TG.map(() => [hi, lo, at, len]), cc = bmxLine(T, p), t = ride(T, lineFrom(T, cc)).t;
      if (t < best) { best = t; c = cc; p.forEach((x, k) => { prm[k] = x.slice(); }); }
    }
    const steps = [0.2, 0.1, 0.05, 0.025];
    let si = 0, k = 0, improved = false, done = false;
    const out = { get best() { return best; }, get done() { return done; }, c,
      run(ms) {
        const end = Date.now() + ms;
        while (!done && Date.now() < end) {
          const tk = Math.floor(k / 4), pj = k % 4;
          for (const dir of [1, -1]) {
            const old = prm[tk][pj], nv = Math.max(LO[pj], Math.min(HI[pj], old + dir * steps[si]));
            if (nv === old) continue;
            prm[tk][pj] = nv;
            const cc = bmxLine(T, prm), t = ride(T, lineFrom(T, cc)).t;
            if (t < best - 1e-6) { best = t; c = cc; out.c = cc; improved = true; break; }
            prm[tk][pj] = old;
          }
          if (++k >= nt * 4) { k = 0; if (!improved) { si++; if (si >= steps.length) done = true; } improved = false; }
        }
        return done;
      } };
    out.c = c;
    return out;
  }

  // ---------- 아이가 그린 라인 ----------
  /** 그린 점들(트랙 m 단위)을 0.5m 간격으로 고르게 하고 손 떨림을 조금 다듬어요 */
  function resample(pts) {
    if (pts.length < 2) return pts.slice();
    const out = [{ x: pts[0].x, y: pts[0].y }];
    let carry = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], L = Math.hypot(b.x - a.x, b.y - a.y);
      let pos = DS - carry;
      while (pos <= L) { const f = pos / L; out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }); pos += DS; }
      carry = L - (pos - DS);
    }
    const last = pts[pts.length - 1]; out.push({ x: last.x, y: last.y });
    // 손 떨림 다듬기: 앞뒤 3m씩 평균, 두 번
    let p = out;
    for (let r = 0; r < 2; r++) {
      const q = p.map((pt, k) => {
        if (k === 0 || k === p.length - 1) return { x: pt.x, y: pt.y };
        let sx = 0, sy = 0, c = 0;
        for (let o = -6; o <= 6; o++) { const z = p[Math.max(0, Math.min(p.length - 1, k + o))]; sx += z.x; sy += z.y; c++; }
        return { x: sx / c, y: sy / c };
      });
      p = q;
    }
    return p;
  }
  /** 그린 라인이 트랙 어디를 지나는지: 앞으로 나간 거리, 풀밭, 건너뛰기 */
  function follow(T, pts) {
    const P = []; let prog = -1, skip = false, offM = 0;
    for (const pt of pts) {
      const loc = prog < 0 ? project(T, pt.x, pt.y, 0, Math.round(10 / DS)) : project(T, pt.x, pt.y, prog - 20, prog + 60);
      const off = loc.dist > T.W[loc.i] + 0.3;
      if (prog >= 0) {
        const g = project(T, pt.x, pt.y);
        if (g.dist <= T.W[g.i] && g.i - prog > 40 && g.dist + 1 < loc.dist) skip = true;   // 풀밭을 가로질러 다음 직선으로 건너뜀
      }
      if (!off) prog = Math.max(prog, loc.i); else if (prog < 0) prog = loc.i;
      P.push({ x: pt.x, y: pt.y, i: loc.i, d: loc.d, off });
      if (off && P.length > 1) offM += DS;
    }
    return { P, prog: Math.max(0, prog), skip, offM };
  }

  /** 그린 라인 점수 매기기 */
  function judge(T, raw, opt, scale) {
    const pts = resample(raw), f = follow(T, pts), r = ride(T, f.P), time = r.t * scale;
    const res = { time, len: r.len, offM: f.offM, skip: f.skip, P: f.P, v: r.v, tt: r.tt, scale, tips: [] };
    if (!opt) return res;
    // 코너마다 (코너 들어가기 전부터 다음 코너 전까지) 걸린 시간·길이·바깥 정도를 추천 라인과 비교
    const nR = Math.round(RAMP / DS), sec = T.turns.map((t, k) => [t.i0 - nR, k + 1 < T.turns.length ? T.turns[k + 1].i0 - nR : T.n]);
    const zone = (P, tt) => {
      const z = T.turns.map(() => ({ t: 0, len: 0, u: 0, n: 0, a: 0, na: 0, b: 0, nb: 0 }));
      for (let k = 1; k < P.length; k++) {
        const i = P[k].i, q = sec.findIndex(([a, b]) => i >= a && i < b); if (q < 0) continue;
        z[q].t += tt[k] - tt[k - 1]; z[q].len += Math.hypot(P[k].x - P[k - 1].x, P[k].y - P[k - 1].y);
        if (T.TI[i] === q && T.B[i] >= 0.99 && !P[k].off) {
          const o = outside(T, i, P[k].d), t = T.turns[q], f = (i - t.i0) / Math.max(1, t.i1 - t.i0);
          z[q].u += o; z[q].n++;
          if (f < 0.35) { z[q].a += o; z[q].na++; } else if (f > 0.65) { z[q].b += o; z[q].nb++; }
        }
      }
      z.forEach(q => { q.u = q.n ? q.u / q.n : 0.5; q.a = q.na ? q.a / q.na : 0.5; q.b = q.nb ? q.b / q.nb : 0.5; });
      return z;
    };
    const mine = zone(f.P, r.tt), best = zone(opt.P, opt.tt);
    let worst = -1, loss = 0.3 / scale;
    mine.forEach((q, i) => { const l = q.t - best[i].t; if (l > loss) { loss = l; worst = i; } });
    if (f.offM > 1) res.tips.push(`풀밭으로 ${Math.round(f.offM)}m 나갔어요. 트랙 안에서 달려야 빨라요`);
    if (worst >= 0) {
      const q = mine[worst], b = best[worst], sc = (loss * scale).toFixed(1), no = worst + 1;
      if (q.a > b.a + 0.2) res.tips.push(`${no}번 코너에 너무 바깥으로 들어가서 ${sc}초 늦었어요. 안쪽에 붙어서 들어가 봐요`);
      else if (q.b < b.b - 0.2) res.tips.push(`${no}번 코너에서 안쪽으로 나와서 ${sc}초 늦었어요. 나올 때 바깥(높은 쪽)으로 크게 빠져나가 봐요`);
      else if (q.len > b.len + 4) res.tips.push(`${no}번 코너 앞뒤에서 라인이 구불구불해서 ${sc}초 늦었어요. 부드럽게 한 번에 그려 봐요`);
      else res.tips.push(`${no}번 코너에서 ${sc}초 늦었어요. 안쪽으로 들어가서 바깥으로 빠져나가는 걸 생각해 봐요`);
    }
    res.gap = time - opt.time;
    return res;
  }

  // ---------- 그리기 ----------
  /** 트랙을 화면에 맞추는 방법: 돌릴지(90도)와 크기 */
  function fit(T, wpx, hpx, pad) {
    const [x0, y0, x1, y1] = T.box, bw = x1 - x0, bh = y1 - y0;
    const s0 = Math.min((wpx - 2 * pad) / bw, (hpx - 2 * pad) / bh), s1 = Math.min((wpx - 2 * pad) / bh, (hpx - 2 * pad) / bw);
    const rot = s1 > s0 * 1.05;
    const s = rot ? s1 : s0, cw = rot ? bh : bw, ch = rot ? bw : bh;
    const ox = (wpx - cw * s) / 2, oy = (hpx - ch * s) / 2;
    const toS = rot ? (x, y) => [ox + (y1 - y) * s, oy + (x - x0) * s] : (x, y) => [ox + (x - x0) * s, oy + (y - y0) * s];
    const toT = rot ? (px, py) => ({ x: x0 + (py - oy) / s, y: y1 - (px - ox) / s }) : (px, py) => ({ x: x0 + (px - ox) / s, y: y0 + (py - oy) / s });
    return { s, rot, toS, toT, w: wpx, h: hpx, need: (rot ? bw : bh) * s + 2 * pad, needW: (rot ? bh : bw) * s + 2 * pad };
  }

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /** 위에서 본 경기장 그림 */
  function drawTrack(g, T, V) {
    const { toS, s } = V;
    g.fillStyle = '#0c170e'; g.fillRect(0, 0, V.w, V.h);
    // 잔디 얼룩
    const R = rng(T.id.charCodeAt(0) * 99 + T.id.charCodeAt(1));
    for (let k = 0; k < 160; k++) { g.fillStyle = R() < 0.5 ? 'rgba(40,70,40,.35)' : 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(R() * V.w, R() * V.h, 4 + R() * 18, 0, 7); g.fill(); }
    const edge = (i, d) => toS(T.X[i] + nx(T.H[i]) * d, T.Y[i] + ny(T.H[i]) * d);
    // 트랙 바깥 테두리 그림자
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2 * 5.4 * s; g.beginPath();
    for (let i = 0; i < T.n; i += 2) { const p = toS(T.X[i], T.Y[i]); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
    g.stroke();
    // 흙 (버름은 바깥쪽이 밝아요 = 높아요)
    const STRIP = 6;
    for (let i = 0; i < T.n - 1; i++) {
      const w0 = T.W[i], w1 = T.W[i + 1];
      for (let k = 0; k < STRIP; k++) {
        const fa = -1 + 2 * k / STRIP, fb = -1 + 2 * (k + 1) / STRIP;
        const dm = (fa + fb) / 2 * w0, th = bankAt(T, i, dm) * 180 / Math.PI;
        const l = T.HL[i] ? 30 + 14 * (1 - i / Math.max(1, T.hillEnd)) : 27 + th * 0.55;
        g.fillStyle = `hsl(24,${T.HL[i] ? 30 : 33}%,${l}%)`;
        const a = edge(i, fa * w0), b = edge(i, fb * w0), c = edge(i + 1, fb * w1 * 1.0), d = edge(i + 1, fa * w1);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill();
        g.strokeStyle = g.fillStyle; g.lineWidth = 0.6; g.stroke();
      }
    }
    // 점프(언덕 꼭대기 줄)
    for (let i = 0; i < T.n; i++) if (T.J[i]) {
      const w = T.W[i] - 0.2;
      for (const [o, col, lw] of [[-1.4, 'rgba(0,0,0,.35)', 3], [0, '#c9a27a', 2.2], [1.1, 'rgba(255,230,200,.25)', 1.4]]) {
        const j = Math.max(0, Math.min(T.n - 1, i + Math.round(o / DS)));
        const a = edge(j, w), b = edge(j, -w);
        g.strokeStyle = col; g.lineWidth = Math.max(1, lw * s / 4); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
    }
    // 트랙 가장자리 (핑크)
    for (const side of [1, -1]) {
      g.strokeStyle = 'rgba(255,61,154,.75)'; g.lineWidth = Math.max(1.2, s * 0.35); g.beginPath();
      for (let i = 0; i < T.n; i++) { const p = edge(i, side * T.W[i]); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
      g.stroke();
    }
    // 방향 화살표 (흐리게)
    g.fillStyle = 'rgba(255,255,255,.16)';
    for (let i = T.hillEnd + 40; i < T.n - 30; i += 70) {
      const h = T.H[i], c = toS(T.X[i], T.Y[i]), f = toS(T.X[i] + Math.cos(h) * 2.2, T.Y[i] + Math.sin(h) * 2.2);
      const l = toS(T.X[i] + nx(h) * 1.4, T.Y[i] + ny(h) * 1.4), r = toS(T.X[i] - nx(h) * 1.4, T.Y[i] - ny(h) * 1.4);
      g.beginPath(); g.moveTo(f[0], f[1]); g.lineTo(l[0] + (c[0] - f[0]) * 0.2, l[1] + (c[1] - f[1]) * 0.2); g.lineTo(r[0] + (c[0] - f[0]) * 0.2, r[1] + (c[1] - f[1]) * 0.2); g.fill();
    }
    // 코너 번호
    g.font = `400 ${Math.max(14, s * 3.6)}px "Black Han Sans","Noto Sans KR",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    T.turns.forEach((t, k) => {
      const m = (t.i0 + t.i1) >> 1, h = T.H[m], d = t.sgn * (t.rad * 0.9 - T.W[m] - 0) > 0 ? t.sgn * Math.max(2, t.rad - T.W[m] - 2.5) : 0;
      const p = toS(T.X[m] + nx(h) * (t.sgn * (t.rad - 0.5)), T.Y[m] + ny(h) * (t.sgn * (t.rad - 0.5)));
      void d;
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText(String(k + 1), p[0], p[1]);
    });
    // 출발 게이트 (8줄)
    {
      const i = 0, w = T.W[i];
      const a = edge(i, w), b = edge(i, -w);
      g.strokeStyle = '#ff3d9a'; g.lineWidth = Math.max(3, s * 0.9); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
      for (let k = 1; k < 8; k++) {
        const d = w - 2 * w * k / 8, p = edge(0, d), q = edge(Math.round(5 / DS), d);
        g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
      }
      const lab = toS(T.X[0] - Math.cos(T.H[0]) * 4.6, T.Y[0] - Math.sin(T.H[0]) * 4.6);
      g.font = `400 ${Math.max(13, s * 2.6)}px "Black Han Sans","Noto Sans KR",sans-serif`; g.fillStyle = '#ff3d9a'; g.fillText('출발', lab[0], lab[1]);
    }
    // 결승선 (체크무늬)
    {
      const i = T.n - 1, w = T.W[i], N = 10;
      for (let k = 0; k < N; k++) for (let r = 0; r < 2; r++) {
        const da = w - 2 * w * k / N, db = w - 2 * w * (k + 1) / N, j0 = i - r * 2, j1 = i - r * 2 - 2;
        const a = edge(j0, da), b = edge(j0, db), c = edge(j1, db), d = edge(j1, da);
        g.fillStyle = (k + r) % 2 ? '#111' : '#f4f4f4';
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill();
      }
      const lab = toS(T.X[i] + Math.cos(T.H[i]) * 4.6, T.Y[i] + Math.sin(T.H[i]) * 4.6);
      g.font = `400 ${Math.max(13, s * 2.6)}px "Black Han Sans","Noto Sans KR",sans-serif`; g.fillStyle = '#f4f4f4'; g.fillText('결승', lab[0], lab[1]);
    }
  }

  /** 속도 색: 느림(주황) → 빠름(초록) */
  function speedCol(v) { const k = Math.max(0, Math.min(1, (v - 6) / 4.5)); return `hsl(${Math.round(12 + k * 118)},90%,${55 - k * 5}%)`; }

  function drawLine(g, V, P, opt) {
    if (!P || P.length < 2) return;
    const o = opt || {}, lw = o.lw || Math.max(3, V.s * 0.75);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (o.v) {
      g.lineWidth = lw + 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.setLineDash([]); g.beginPath();
      P.forEach((p, k) => { const q = V.toS(p.x, p.y); k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke();
      g.lineWidth = lw;
      for (let k = 1; k < P.length; k++) {
        const a = V.toS(P[k - 1].x, P[k - 1].y), b = V.toS(P[k].x, P[k].y);
        g.strokeStyle = P[k].off ? '#7a7a7a' : speedCol(o.v[k]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
      return;
    }
    g.setLineDash(o.dash || []); g.lineWidth = lw; g.strokeStyle = o.col || '#40d9ff'; g.beginPath();
    P.forEach((p, k) => { const q = V.toS(p.x, p.y); k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke(); g.setLineDash([]);
  }

  const API = { TRACKS, build, ride, solver, bmxLine, lineFrom, resample, follow, judge, fit, drawTrack, drawLine, project, speedCol, DS };
  root.DaeseLine = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
