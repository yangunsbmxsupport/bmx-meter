/* 대세 힐타임 — 출발 소리 감지기
 * 마이크 소리를 한 샘플씩 보면서 출발 순간을 찾아요. 두 가지 방식이 있어요.
 *  - beep: 출발 신호 "삐 삐 삐 삐———" 중 마지막 긴 삐가 시작되는 순간 (규정상 게이트가 떨어지는 신호)
 *  - slam: 게이트가 땅에 부딪히는 "쾅" 소리
 * 오디오 워클릿(소리 전용 스레드)에서 돌아서 화면이 바빠도 시각이 밀리지 않아요.
 * 워클릿을 못 쓰는 브라우저에서는 같은 GateOnset을 화면 스레드에서 써요.
 */
class Biquad {
  constructor(type, f, q, sr) {
    const w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === 'hp') { this.b0 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.b2 = this.b0; }
    else { this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; }   // 대역 통과 (가운데 0dB)
    this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

class GateOnset {
  constructor(sr) {
    this.sr = sr;
    const k = tau => 1 - Math.exp(-1 / (tau * sr));
    this.af = k(0.0007);   // 쾅: 빠른 크기 0.7ms
    this.ab = k(0.003);    // 삐: 소리 크기 3ms
    this.as = k(0.4);      // 배경 소리 0.4초
    this.fast = 0; this.slow = 1e-7; this.peak = 0;
    this.pB = this.pL = this.pH = this.pA = 0;
    this.armed = false; this.warm = 0; this.tone = false; this.shorts = [];
    this.mode = ''; this.hz = 0; this.hp = null;
    this.set({ mode: 'beep', hz: 632, thrDb: -28, jumpDb: 12, hp: true });
  }

  /** 설정 바꾸기: { arm, mode, hz, thrDb, jumpDb, hp } */
  set(o) {
    if (o.thrDb != null) this.thr = Math.pow(10, o.thrDb / 10);
    if (o.jumpDb != null) this.jump = Math.pow(10, o.jumpDb / 10);
    if (o.hp != null && o.hp !== this.hp) {
      this.hp = !!o.hp;
      // 쾅 소리용 고역 통과 1.8kHz 두 번: 삐 소리와 웅웅 소리는 줄이고 쇠 부딪히는 소리는 살려요
      this.h1 = new Biquad('hp', 1800, Math.SQRT1_2, this.sr); this.h2 = new Biquad('hp', 1800, Math.SQRT1_2, this.sr);
    }
    if ((o.hz != null && o.hz !== this.hz) || (o.mode && o.mode !== this.mode)) {
      if (o.hz != null) this.hz = o.hz;
      if (o.mode) this.mode = o.mode;
      // 삐 소리 높이와 양옆 높이. 양옆이 더 크면 다른 소리(멈춤 신호 680·740Hz, 말소리)로 봐요
      this.fB = new Biquad('bp', this.hz, 10, this.sr);
      this.fL = new Biquad('bp', this.hz * 0.88, 10, this.sr);
      this.fH = new Biquad('bp', this.hz * 1.12, 10, this.sr);
      this.pB = this.pL = this.pH = this.pA = 0;
      this.tone = false; this.slow = 1e-7;
    }
    if (o.arm != null) {
      this.armed = !!o.arm;
      this.warm = Math.round(0.25 * this.sr);   // 켠 뒤 0.25초는 배경 소리만 들어요
      this.tone = false; this.shorts = [];
    }
  }

  /** 소리 한 덩어리. t0 = 첫 샘플의 오디오 시각(초). 출발 순간을 찾으면 그 시각을 돌려줘요. */
  process(x, t0) {
    return this.mode === 'slam' ? this.slam(x, t0) : this.beep(x, t0);
  }

  slam(x, t0) {
    let on = null;
    for (let i = 0; i < x.length; i++) {
      let v = x[i];
      if (this.hp) v = this.h2.run(this.h1.run(v));
      const e = v * v;
      this.fast += (e - this.fast) * this.af;
      if (this.fast > this.peak) this.peak = this.fast;
      const loud = this.fast > this.slow * this.jump;
      // 갑자기 큰 소리는 배경에 거의 안 넣어요 (계속 시끄러우면 천천히 따라가요)
      this.slow += (e - this.slow) * (loud ? this.as * 0.05 : this.as);
      if (this.slow < 1e-9) this.slow = 1e-9;
      if (this.warm > 0) { this.warm--; continue; }
      if (this.armed && on === null && this.fast > this.thr && loud) { on = t0 + i / this.sr; this.armed = false; }
    }
    return on;
  }

  beep(x, t0) {
    let on = null;
    const ab = this.ab, sr = this.sr, LONG = Math.round(0.15 * sr), OFF = Math.round(0.006 * sr);
    for (let i = 0; i < x.length; i++) {
      const v = x[i], b = this.fB.run(v), l = this.fL.run(v), h = this.fH.run(v);
      // 대역 통과 출력의 제곱 평균 ×2 = 그 높이 소리의 크기 (사인파 기준)
      this.pB += (2 * b * b - this.pB) * ab;
      this.pL += (2 * l * l - this.pL) * ab;
      this.pH += (2 * h * h - this.pH) * ab;
      this.pA += (2 * v * v - this.pA) * ab;
      const pB = this.pB, side = Math.max(this.pL, this.pH);
      if (pB > this.peak) this.peak = pB;
      if (!this.tone) { this.slow += (pB - this.slow) * this.as; if (this.slow < 1e-9) this.slow = 1e-9; }
      if (this.warm > 0) { this.warm--; continue; }
      const t = t0 + i / sr;
      if (!this.tone) {
        if (pB > this.thr && pB > 2.5 * side && pB > 0.25 * this.pA && pB > this.slow * this.jump) {
          this.tone = true; this.toneT = t; this.toneN = 0; this.toneMax = pB; this.offN = 0;
        }
        continue;
      }
      // 삐 소리가 이어지는 중
      this.toneN++;
      if (pB > this.toneMax) this.toneMax = pB;
      if (pB < this.toneMax * 0.1 || !(pB > 2.5 * side)) {
        if (++this.offN >= OFF) {           // 끊겼어요: 짧은 삐
          this.tone = false;
          this.shorts.push(this.toneT);
          if (this.shorts.length > 6) this.shorts.shift();
        }
      } else this.offN = 0;
      if (this.armed && on === null && this.tone && this.toneN >= LONG) {
        // 0.15초 넘게 이어지면 마지막 긴 삐예요.
        // 바로 앞 짧은 삐들이 0.12초 간격이면, 그 간격으로 예상한 시각과 평균 내서 더 정확하게 잡아요
        let start = this.toneT;
        const s = this.shorts.filter(u => start - u < 0.6);
        const est = s.map((u, k) => u + 0.12 * (s.length - k)).filter(e => Math.abs(e - start) < 0.02);
        if (est.length) start = (est.reduce((a, c) => a + c, 0) + start) / (est.length + 1);
        // 필터가 삐 소리를 알아채는 데 걸리는 시간(높이에 따라 5~13ms)만큼 앞당겨요
        on = start - (5.325 / this.hz + 0.002);
        this.armed = false;
      }
    }
    return on;
  }

  /** 지금까지 가장 컸던 소리와 배경 소리 (dB). 읽으면 최고값은 비워요. */
  levels() {
    const db = p => 10 * Math.log10(Math.max(p, 1e-10));
    const r = { db: db(this.peak), bg: db(this.slow) };
    this.peak = 0;
    return r;
  }
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  class GateOnsetProcessor extends AudioWorkletProcessor {
    constructor() {
      super();
      this.d = new GateOnset(sampleRate);
      this.n = 0;
      this.port.onmessage = e => this.d.set(e.data || {});
    }
    process(inputs) {
      const ch = inputs[0] && inputs[0][0];
      if (ch) {
        const t0 = currentFrame / sampleRate;
        const on = this.d.process(ch, t0);
        if (on !== null) this.port.postMessage({ type: 'onset', t: on });
        if (++this.n % 8 === 0) this.port.postMessage(Object.assign({ type: 'lvl', t: t0 }, this.d.levels()));
      }
      return true;
    }
  }
  registerProcessor('gate-onset', GateOnsetProcessor);
}
