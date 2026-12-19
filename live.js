/* 대세 실시간 — 아이들 폰(대세 페달)의 숫자를 단체 화면으로 바로 보내요.
 *
 * 구글 시트(기록장)는 한 번 올리는 데 1~3초 걸리고 하루 사용량 한도도 있어서 실시간에는 못 써요.
 * 그래서 무료 공개 중계 서버(MQTT, 웹소켓)로 0.5초마다 보내요. 단체 화면에는 0.1~0.3초 안에 떠요.
 *  - 같은 팀 코드를 쓰는 폰과 단체 화면끼리만 만나요 (팀 코드로 방 이름을 만들어요).
 *  - 보내는 내용은 팀 코드로 잠가서(AES-GCM) 보내요. 중계 서버나 다른 사람은 읽지 못해요.
 *  - 중계 서버가 하나 멈춰도 되게, 폰은 되는 서버 하나로 보내고 단체 화면은 세 곳을 다 들어요.
 *  - 기록장 저장은 지금처럼 따로 해요. 여기서 보낸 값은 어디에도 남지 않아요.
 */
(function () {
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  const te = new TextEncoder(), td = new TextDecoder();

  // ---------- 아주 작은 MQTT 3.1.1 (QoS 0만) ----------
  const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(type, body) {
    const len = []; let n = body.length;
    do { let x = n % 128; n = Math.floor(n / 128); if (n > 0) x |= 128; len.push(x); } while (n > 0);
    const out = new Uint8Array(1 + len.length + body.length);
    out[0] = type; out.set(len, 1); out.set(body, 1 + len.length);
    return out;
  }
  const cat = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

  /** 중계 서버 하나와 연결. 끊기면 다시 붙어요. */
  class Link {
    constructor(url, onMsg, onState) {
      this.url = url; this.onMsg = onMsg; this.onState = onState || (() => {});
      this.subs = []; this.ok = false; this.closed = false; this.buf = new Uint8Array(0); this.wait = 1000; this.fails = 0;
      this.open();
    }
    open() {
      if (this.closed) return;
      let ws;
      try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { this.retry(); return; }
      this.ws = ws; ws.binaryType = 'arraybuffer';
      const id = 'daese-' + Math.random().toString(36).slice(2, 12);
      ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 30, ...str(id)]));
      ws.onmessage = e => this.read(new Uint8Array(e.data));
      ws.onclose = () => { const was = this.ok; this.ok = false; clearInterval(this.ping); if (was) this.onState(); this.retry(); };
      ws.onerror = () => { try { ws.close(); } catch (e) {} };
      clearTimeout(this.giveUp);
      this.giveUp = setTimeout(() => { if (!this.ok) { try { ws.close(); } catch (e) {} } }, 6000);
    }
    retry() {
      if (this.closed) return;
      this.fails++;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.open(), this.wait);
      this.wait = Math.min(15000, this.wait * 1.6);
    }
    read(chunk) {
      this.buf = this.buf.length ? cat(this.buf, chunk) : chunk;
      for (;;) {
        const b = this.buf; if (b.length < 2) return;
        let len = 0, mul = 1, i = 1, byte;
        do { if (i >= b.length) return; byte = b[i++]; len += (byte & 127) * mul; mul *= 128; } while (byte & 128 && i < 5);
        if (b.length < i + len) return;
        const type = b[0], body = b.subarray(i, i + len);
        this.buf = b.subarray(i + len);
        this.handle(type, body);
      }
    }
    handle(type, body) {
      const t = type >> 4;
      if (t === 2) { // CONNACK
        if (body[1] !== 0) { try { this.ws.close(); } catch (e) {} return; }
        this.ok = true; this.wait = 1000; this.fails = 0; clearTimeout(this.giveUp);
        this.subs.forEach(s => this.sendSub(s));
        clearInterval(this.ping);
        this.ping = setInterval(() => this.raw(new Uint8Array([0xC0, 0])), 20000);
        this.onState();
      } else if (t === 3) { // PUBLISH
        const qos = (type >> 1) & 3, tl = (body[0] << 8) | body[1];
        const topic = td.decode(body.subarray(2, 2 + tl));
        let p = 2 + tl;
        if (qos) { // QoS 0으로만 구독하지만 혹시 오면 받았다고 알려 줘요
          const pid = [body[p], body[p + 1]]; p += 2;
          if (qos === 1) this.raw(new Uint8Array([0x40, 2, ...pid]));
        }
        this.onMsg(topic, body.slice(p));
      }
    }
    raw(bytes) { if (this.ws && this.ws.readyState === 1) { try { this.ws.send(bytes); return true; } catch (e) {} } return false; }
    sendSub(topic) { this.raw(packet(0x82, [0, 1, ...str(topic), 0])); }
    subscribe(topic) { this.subs.push(topic); if (this.ok) this.sendSub(topic); }
    publish(topic, data) { return this.ok && this.raw(packet(0x30, [...str(topic), ...data])); }
    close() { this.closed = true; clearTimeout(this.timer); clearTimeout(this.giveUp); clearInterval(this.ping); try { if (this.ok) this.raw(new Uint8Array([0xE0, 0])); this.ws && this.ws.close(); } catch (e) {} }
  }

  // ---------- 팀 코드로 방 이름과 자물쇠 만들기 ----------
  const roomCache = new Map();
  async function room(code) {
    if (!code) throw new Error('nocode');
    if (roomCache.has(code)) return roomCache.get(code);
    if (!(window.crypto && crypto.subtle)) throw new Error('nocrypto');
    const p = (async () => {
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('daese-live-room|' + code)));
      let hex = ''; for (let i = 0; i < 12; i++) hex += h[i].toString(16).padStart(2, '0');
      const raw = await crypto.subtle.digest('SHA-256', te.encode('daese-live-key|' + code));
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
      return { topic: 'daese/live/' + hex, key };
    })();
    roomCache.set(code, p);
    p.catch(() => roomCache.delete(code));
    return p;
  }
  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
    return cat(iv, ct);
  }
  async function open(key, bytes) {
    if (bytes.length < 29) return null;
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
      return JSON.parse(td.decode(pt));
    } catch (e) { return null; } // 다른 팀이 보냈거나 깨진 값: 버려요
  }

  // ---------- 폰: 보내기 ----------
  // 되는 중계 서버 하나로 보내요. 그 서버가 6초 안에 안 붙거나 끊기면 다음 서버로 옮겨요.
  let tx = null;
  function sender() {
    if (tx) return tx;
    let idx = 0, link = null, lastOk = 0, failAt = 0;
    const start = () => {
      if (link) link.close();
      link = new Link(BROKERS[idx], () => {}, () => { if (link.ok) lastOk = Date.now(); });
      failAt = Date.now();
    };
    const watch = setInterval(() => {
      if (!link) return;
      if (link.ok) { lastOk = Date.now(); return; }
      if (Date.now() - Math.max(lastOk, failAt) > 7000) { idx = (idx + 1) % BROKERS.length; start(); }
    }, 1000);
    tx = {
      /** 보내기. 연결 전이면 조용히 건너뛰어요 (0.5초 뒤 또 보내니까요). true면 보냈어요 */
      async send(code, obj) {
        if (!link) start();
        if (!link.ok) return false;
        try { const r = await room(code); return link.publish(r.topic, await seal(r.key, obj)); } catch (e) { return false; }
      },
      connected: () => !!(link && link.ok),
      stop() { clearInterval(watch); if (link) link.close(); link = null; tx = null; }
    };
    return tx;
  }

  // ---------- 단체 화면: 듣기 ----------
  // 세 중계 서버를 다 들어요. 같은 값이 두 번 와도 단체 화면이 시간(ts)으로 걸러요.
  async function listen(code, onData, onState) {
    const r = await room(code);
    const links = BROKERS.map(url => {
      const l = new Link(url, async (topic, bytes) => {
        if (topic !== r.topic) return;
        const d = await open(r.key, bytes);
        if (d && typeof d === 'object') onData(d);
      }, () => onState && onState(links.filter(x => x.ok).length));
      l.subscribe(r.topic);
      return l;
    });
    return { count: () => links.filter(x => x.ok).length, stop: () => links.forEach(l => l.close()) };
  }

  // ---------- 두 폰 짝 (랩타임 BMX 트랙: 출발 폰 ↔ 결승 폰) ----------
  // 두 폰이 세 중계 서버를 다 듣고, 보낼 때도 붙어 있는 서버 모두로 보내요. 같은 소식은 먼저 온 것만 써요.
  // 받은 쪽에 어느 서버로 왔는지(b)와 받은 순간(at)을 같이 알려 줘요. 시계 맞추기 답은 같은 서버로 돌려보내야
  // 가는 길·오는 길이 같아서 정확해요. 같은 팀 코드 + 같은 방 번호(보통 1)끼리만 만나요.
  const pairCache = new Map();
  async function pairRoom(code, no) {
    if (!code) throw new Error('nocode');
    const k = code + '|' + no;
    if (pairCache.has(k)) return pairCache.get(k);
    if (!(window.crypto && crypto.subtle)) throw new Error('nocrypto');
    const p = (async () => {
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('daese-track-room|' + code + '|' + no)));
      let hex = ''; for (let i = 0; i < 12; i++) hex += h[i].toString(16).padStart(2, '0');
      const raw = await crypto.subtle.digest('SHA-256', te.encode('daese-track-key|' + code));
      const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
      return { topic: 'daese/track/' + hex, key };
    })();
    pairCache.set(k, p);
    p.catch(() => pairCache.delete(k));
    return p;
  }
  /** onData(값, 서버 번호, 받은 순간 performance.now()) · send(값, 서버 번호?) → 보낸 서버 수 */
  async function pair(code, no, onData, onState) {
    const r = await pairRoom(code, no);
    const links = BROKERS.map((url, b) => {
      const l = new Link(url, async (topic, bytes) => {
        const at = performance.now();   // 풀기 전에 시각부터 적어요
        if (topic !== r.topic) return;
        const d = await open(r.key, bytes);
        if (d && typeof d === 'object') onData(d, b, at);
      }, () => onState && onState(links.filter(x => x.ok).length));
      l.subscribe(r.topic);
      return l;
    });
    return {
      count: () => links.filter(x => x.ok).length,
      ok: b => !!(links[b] && links[b].ok),
      /** obj를 만들어 주는 함수를 넘기면 서버마다 따로 만들어요 (보내는 순간 시각을 넣으려고요) */
      async send(obj, b) {
        let n = 0;
        for (let i = 0; i < links.length; i++) {
          if ((b != null && b !== i) || !links[i].ok) continue;
          const o = typeof obj === 'function' ? obj(i) : obj;
          try { if (links[i].publish(r.topic, await seal(r.key, o))) n++; } catch (e) {}
        }
        return n;
      },
      stop: () => links.forEach(l => l.close())
    };
  }

  window.DaeseLive = { sender, listen, room, pair, BROKERS };
})();
