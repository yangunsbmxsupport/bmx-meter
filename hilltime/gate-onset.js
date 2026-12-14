/* 대세 힐타임 — 게이트 소리 감지기
 * 마이크 소리를 한 샘플씩 보면서 "쾅" 하고 갑자기 커지는 순간을 찾아요.
 * 오디오 워클릿(소리 전용 스레드)에서 돌아서 화면이 바빠도 시각이 밀리지 않아요.
 * 워클릿을 못 쓰는 브라우저에서는 같은 GateOnset을 화면 스레드에서 써요.
 */
class GateOnset {
  constructor(sr) {
    this.sr = sr;
    this.af = 1 - Math.exp(-1 / (0.0007 * sr)); // 빠른 크기: 0.7ms
    this.as = 1 - Math.exp(-1 / (0.4 * sr));    // 배경 소리: 0.4초
    this.fast = 0;
    this.slow = 1e-7;
    this.peak = 0;
    this.armed = false;
    this.warm = 0;
    this.set({ thrDb: -28, jumpDb: 12, hp: true });
  }

  /** 설정 바꾸기: { arm, thrDb, jumpDb, hp } */
  set(o) {
    if (o.thrDb != null) this.thr = Math.pow(10, o.thrDb / 10);
    if (o.jumpDb != null) this.jump = Math.pow(10, o.jumpDb / 10);
    if (o.hp != null && o.hp !== this.hp) {
      this.hp = !!o.hp;
      // 고역 통과 필터 1.8kHz 두 번 (4차): 삐 소리(약 630Hz)와 웅웅 소리는 줄이고 쇠 부딪히는 소리는 살려요
      const w = 2 * Math.PI * 1800 / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al;
      this.b0 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.b2 = this.b0;
      this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
      this.x1 = this.x2 = this.y1 = this.y2 = 0;
      this.u1 = this.u2 = this.z1 = this.z2 = 0;
    }
    if (o.arm != null) {
      this.armed = !!o.arm;
      this.warm = Math.round(0.25 * this.sr); // 켠 뒤 0.25초는 배경 소리만 들어요
    }
  }

  /** 소리 한 덩어리. t0 = 첫 샘플의 오디오 시각(초). 출발 소리를 찾으면 그 시각을 돌려줘요. */
  process(x, t0) {
    let on = null;
    const n = x.length;
    for (let i = 0; i < n; i++) {
      let v = x[i];
      if (this.hp) {
        const y = this.b0 * v + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
        this.x2 = this.x1; this.x1 = v; this.y2 = this.y1; this.y1 = y;
        const z = this.b0 * y + this.b1 * this.u1 + this.b2 * this.u2 - this.a1 * this.z1 - this.a2 * this.z2;
        this.u2 = this.u1; this.u1 = y; this.z2 = this.z1; this.z1 = z; v = z;
      }
      const e = v * v;
      this.fast += (e - this.fast) * this.af;
      if (this.fast > this.peak) this.peak = this.fast;
      const loud = this.fast > this.slow * this.jump;
      // 갑자기 큰 소리는 배경에 거의 안 넣어요 (계속 시끄러우면 천천히 따라가요)
      this.slow += (e - this.slow) * (loud ? this.as * 0.05 : this.as);
      if (this.slow < 1e-9) this.slow = 1e-9;
      if (this.warm > 0) { this.warm--; continue; }
      if (this.armed && on === null && this.fast > this.thr && loud) {
        on = t0 + i / this.sr;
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
