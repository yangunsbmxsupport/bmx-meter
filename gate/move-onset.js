/* 대세 게이트 — 카메라로 "움직이기 시작한 순간" 찾기
 *
 * 카메라 화면의 네모 칸(앞바퀴나 라이더) 사진을 계속 모아 둬요(최근 4초).
 * 출발 신호 시각(긴 삐 = 게이트가 떨어지는 신호)을 알려 주면,
 *  1) 짧은 삐가 나오기 전(신호 0.9~0.42초 전) 사진들을 평균 내서 "가만히 있는 모습"을 만들고
 *  2) 그때 사진들이 서로 얼마나 흔들리는지(잡음)를 재서 기준을 두 개 정해요.
 *     - 높은 기준(hi): 확실히 움직였다고 볼 만큼 (두 장 연속 넘어야 해요. 한 장 번쩍임은 무시)
 *     - 낮은 기준(lo): 잡음보다 조금 큰 정도
 *  3) 높은 기준을 넘은 뒤, 거꾸로 거슬러 올라가 낮은 기준을 처음 넘은 순간을
 *     두 장 사이에서 나눠 계산해요. 그게 움직이기 시작한 순간이에요.
 * 화면 밝기가 통째로 바뀌는 것(구름, 자동 노출)은 칸 평균을 빼서 무시해요.
 */
class MoveOnset {
  constructor() {
    this.keepMs = 4000;
    this.live = 0;
    this.reset();
  }

  reset() {
    this.last = null; this.first = null; this.n = 0;
    this.ema = null; this.live = 0;
    this.tg = null; this.o = null; this.prep = null; this.cursor = null; this.result = null;
  }

  static mean(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; }

  /** 밝기 차이를 뺀 평균 차이 (0~255) */
  static score(px, ref, mr) {
    const n = px.length; let mp = 0;
    for (let i = 0; i < n; i++) mp += px[i];
    mp /= n;
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.abs(px[i] - mp - (ref[i] - mr));
    return s / n;
  }

  /** 사진 한 장. t = 찍힌 시각(ms, performance.now 기준), px = 칸의 밝기 값들 */
  push(t, px) {
    if (this.last && (this.last.px.length !== px.length || t <= this.last.t)) {
      if (this.last.px.length !== px.length) { this.reset(); }   // 칸 크기가 바뀌면 처음부터
      else return;                                               // 같은 사진이 두 번 오면 무시
    }
    // 화면에 보여 줄 지금 움직임 (천천히 따라가는 평균과 비교)
    if (!this.ema || this.ema.length !== px.length) { this.ema = Float32Array.from(px); this.live = 0; }
    else {
      this.live = MoveOnset.score(px, this.ema, MoveOnset.mean(this.ema));
      for (let i = 0; i < px.length; i++) this.ema[i] += (px[i] - this.ema[i]) * 0.08;
    }
    const f = { t, px: Uint8Array.from(px), s: null, next: null };
    if (this.last) this.last.next = f; else this.first = f;
    this.last = f; this.n++;
    // 오래된 사진 버리기 (신호를 기다리는 중이면 신호 1.5초 전 것까지는 남겨요)
    const keepFrom = Math.min(t - this.keepMs, this.tg != null && !this.result ? this.tg - 1500 : Infinity);
    while (this.first && this.first.next && this.first.t < keepFrom) { this.first = this.first.next; this.n--; }
    if (this.tg != null && !this.result) this.scan();
  }


  /**
   * 출발 신호 시각 tg(ms)를 알려 주면 그 앞뒤 사진으로 움직임 시작을 찾아요.
   * o: { hiAbs: 확실한 움직임 최소값(밝기 차), until: 신호 뒤 몇 ms까지 기다릴지,
   *      refFrom/refTo: 가만히 있는 모습을 만들 구간(신호 기준 ms) }
   */
  anchor(tg, o) {
    this.tg = tg;
    this.o = Object.assign({ hiAbs: 6, until: 3000, refFrom: -900, refTo: -420 }, o || {});
    this.prep = null; this.cursor = null; this.result = null;
    this.scan();
    return this.result;
  }

  /** 신호 뒤 오래 기다렸는데 사진이 안 오면 끝내기 */
  check(now) {
    if (this.tg != null && !this.result && now > this.tg + this.o.until + 300) this.result = { state: 'none' };
    return this.result;
  }

  prepare() {
    const o = this.o, a = this.tg + o.refFrom, b = this.tg + o.refTo;
    let win = [];
    for (let f = this.first; f; f = f.next) if (f.t >= a && f.t <= b) win.push(f);
    if (win.length < 3) {   // 구간에 사진이 모자라면 신호 직전 사진을 써요
      const before = [];
      for (let f = this.first; f; f = f.next) if (f.t <= b) before.push(f);
      win = before.slice(-3);
    }
    if (!win.length) return null;
    const n = win[0].px.length, ref = new Float32Array(n);
    for (const f of win) for (let i = 0; i < n; i++) ref[i] += f.px[i];
    for (let i = 0; i < n; i++) ref[i] /= win.length;
    const mr = MoveOnset.mean(ref);
    const ss = win.map(f => MoveOnset.score(f.px, ref, mr));
    const m = ss.reduce((x, y) => x + y, 0) / ss.length;
    const sd = Math.sqrt(ss.reduce((x, y) => x + (y - m) * (y - m), 0) / ss.length);
    // 평균 낸 사진과 비교하면 잡음이 조금 작게 나와서 넉넉히 잡아요
    const lo = Math.max(m * 1.6 + 3 * sd, m + 0.8, 0.8);
    const hi = Math.max(o.hiAbs, m + 8 * sd, lo * 1.8);
    const lastRef = win[win.length - 1];
    // 가만히 있는 모습을 만드는 동안 이미 크게 움직였는지 (앞쪽 사진들 평균과 뒤쪽 사진들 평균 비교)
    let drift = 0;
    if (win.length >= 2) {
      const k = Math.max(1, Math.floor(win.length / 3)), avg = fs => { const r = new Float32Array(n); for (const f of fs) for (let i = 0; i < n; i++) r[i] += f.px[i] / fs.length; return r; };
      const A = avg(win.slice(0, k)), B = avg(win.slice(-k));
      drift = MoveOnset.score(B, A, MoveOnset.mean(A));
    }
    if (drift > o.hiAbs) { this.result = { state: 'moved', t: win[0].t, early: true, before: true, lo, hi, noise: m }; return null; }
    return { ref, mr, m, sd, lo, hi, lastRef, below: { t: lastRef.t, s: Math.min(ss[ss.length - 1], lo * 0.99), f: lastRef }, pend: null, early: true };
  }

  scan() {
    if (!this.prep) {
      this.prep = this.prepare();
      if (!this.prep || this.result) return;
      this.cursor = this.prep.lastRef;
    }
    const P = this.prep, until = this.tg + this.o.until;
    for (let f = this.cursor.next; f; f = f.next) {
      this.cursor = f;
      f.s = MoveOnset.score(f.px, P.ref, P.mr);
      if (f.t > until) { this.result = { state: 'none', lo: P.lo, hi: P.hi, noise: P.m }; return; }
      if (f.s <= P.lo) { P.below = { t: f.t, s: f.s, f }; P.pend = null; P.early = false; continue; }
      if (P.pend) {
        if (f.s >= P.hi * 0.7) { this.found(P); return; }
        P.pend = null;               // 한 장만 번쩍였어요
        continue;
      }
      if (f.s >= P.hi) P.pend = f;
    }
  }

  found(P) {
    const a = P.below, b = a.f.next;
    const sb = b.s == null ? MoveOnset.score(b.px, P.ref, P.mr) : b.s;
    const k = Math.max(0, Math.min(1, (P.lo - a.s) / Math.max(1e-6, sb - a.s)));
    const tLo = a.t + k * (b.t - a.t);
    // 바퀴는 멈춰 있다가 점점 빨라져서, 처음 몇 장은 아주 조금만 달라져요.
    // 그래서 낮은 기준을 넘는 순간도 실제 시작보다 조금 늦어요.
    // 움직인 거리 ∝ (시간)² 이고 칸의 차이 ∝ 움직인 거리라서, √(차이)는 시간에 곧게 늘어나요.
    // 그 직선을 거꾸로 이어서 차이가 0이 되는 순간을 시작으로 봐요.
    const pts = [];
    const stop = P.pend.next && P.pend.next.next ? P.pend.next.next.next : null;   // 확인한 사진 한 장 뒤까지
    for (let f = b; f && f !== stop && pts.length < 12; f = f.next) {
      const s = f.s == null ? MoveOnset.score(f.px, P.ref, P.mr) : f.s;
      if (s - P.m > 0 && s <= P.hi * 4) pts.push([f.t, Math.sqrt(s - P.m)]);
    }
    let t = tLo, fit = false;
    if (pts.length >= 3) {
      const n = pts.length, mt = pts.reduce((x, p) => x + p[0], 0) / n, my = pts.reduce((x, p) => x + p[1], 0) / n;
      let sxy = 0, sxx = 0;
      for (const [x, y] of pts) { sxy += (x - mt) * (y - my); sxx += (x - mt) * (x - mt); }
      const slope = sxx > 0 ? sxy / sxx : 0;
      if (slope > 0) {
        const t0 = mt - my / slope;
        // 낮은 기준을 넘기 0.15초 전 ~ 넘은 순간 사이, 그리고 가만히 있는 모습을 만든 뒤로만 믿어요
        if (t0 >= Math.max(tLo - 150, P.lastRef.t) && t0 <= tLo) { t = t0; fit = true; }
      }
    }
    // early: 짧은 삐 전부터 이미 움직이고 있었어요 (가만히 있는 순간이 없었어요)
    this.result = { state: 'moved', t, tLo, fit, tHi: P.pend.t, lo: P.lo, hi: P.hi, noise: P.m, early: P.early };
  }
}

if (typeof module !== 'undefined') module.exports = { MoveOnset };
